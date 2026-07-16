/**
 * Material.currentStock / currentCost are rolled-up caches.
 * WarehouseStock is authoritative for on-hand quantity.
 */
const mongoose = require('mongoose');
const WarehouseStock = require('../models/WarehouseStock');
const Material = require('../models/Material');

function toObjectId(id) {
  if (id instanceof mongoose.Types.ObjectId) return id;
  const s = String(id);
  if (!mongoose.Types.ObjectId.isValid(s)) return null;
  return new mongoose.Types.ObjectId(s);
}

/**
 * Treat missing `isActive` as active (legacy rows predate the flag).
 * `{ isActive: true }` incorrectly hides those documents in MongoDB.
 */
function activeStockFilter(extra = {}) {
  return { isActive: { $ne: false }, ...extra };
}

/**
 * Recompute one material's catalog aggregate from live warehouse rows.
 */
async function syncMaterialAggregate(tenantId, materialId) {
  if (!tenantId || !materialId) return { currentStock: 0, currentCost: 0 };

  const stocks = await WarehouseStock.find(activeStockFilter({
    tenantId,
    materialId,
  })).select('currentStock currentCost lastPurchasePrice brand manufacturer');

  const totalStock = stocks.reduce((sum, item) => sum + (item.currentStock || 0), 0);
  const totalValue = stocks.reduce(
    (sum, item) => sum + ((item.currentStock || 0) * (item.currentCost || 0)),
    0,
  );
  const weightedCost = totalStock > 0 ? totalValue / totalStock : 0;
  const latest = stocks[stocks.length - 1];

  await Material.findOneAndUpdate(
    { _id: materialId, tenantId },
    {
      currentStock: totalStock,
      currentCost: weightedCost,
      ...(latest?.lastPurchasePrice ? { lastPurchasePrice: latest.lastPurchasePrice } : {}),
      ...(latest?.brand ? { brand: latest.brand } : {}),
      ...(latest?.manufacturer ? { manufacturer: latest.manufacturer } : {}),
    },
  );

  return { currentStock: totalStock, currentCost: weightedCost };
}

/**
 * Sum WarehouseStock qty/cost for many materials in one aggregation.
 * Returns Map<string, { currentStock, currentCost }>.
 */
async function stockTotalsByMaterialIds(tenantId, materialIds, { warehouseId } = {}) {
  const oids = [...new Set((materialIds || []).map(toObjectId).filter(Boolean))];
  const map = new Map();
  if (!tenantId || oids.length === 0) return map;

  const tenantOid = toObjectId(tenantId);
  const match = {
    tenantId: tenantOid,
    materialId: { $in: oids },
    isActive: { $ne: false },
  };
  const warehouseOid = warehouseId ? toObjectId(warehouseId) : null;
  if (warehouseOid) match.warehouseId = warehouseOid;

  const rows = await WarehouseStock.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$materialId',
        currentStock: { $sum: '$currentStock' },
        totalValue: { $sum: { $multiply: ['$currentStock', '$currentCost'] } },
      },
    },
  ]);

  for (const row of rows) {
    const qty = row.currentStock || 0;
    map.set(String(row._id), {
      currentStock: qty,
      currentCost: qty > 0 ? (row.totalValue || 0) / qty : 0,
    });
  }
  return map;
}

/**
 * Overlay authoritative WarehouseStock totals onto Material docs/plain objects.
 * Also writes back to Material when the cached qty differs (self-heal on read).
 */
async function attachAggregatedStock(tenantId, materials, { persist = true, warehouseId = null } = {}) {
  const list = Array.isArray(materials) ? materials : (materials ? [materials] : []);
  if (list.length === 0) return materials;

  const ids = list.map((m) => m && (m._id || m.id)).filter(Boolean);
  // When scoped to one warehouse, show that WH qty — never persist (catalog cache is global).
  const scoped = Boolean(warehouseId);
  const totals = await stockTotalsByMaterialIds(tenantId, ids, { warehouseId });

  const stale = [];
  const out = list.map((doc) => {
    const plain = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
    const id = String(plain._id || plain.id);
    const agg = totals.get(id) || { currentStock: 0, currentCost: plain.currentCost || 0 };
    const cachedQty = Number(plain.currentStock) || 0;
    if (persist && !scoped && cachedQty !== agg.currentStock) {
      stale.push({ id, ...agg });
    }
    plain.currentStock = agg.currentStock;
    // Keep catalog cost when warehouse has no rows; otherwise use weighted WH cost.
    if (totals.has(id)) plain.currentCost = agg.currentCost;
    return plain;
  });

  if (persist && !scoped && stale.length > 0) {
    await Promise.all(stale.map((s) => Material.updateOne(
      { _id: s.id, tenantId },
      { currentStock: s.currentStock, currentCost: s.currentCost },
    )));
  }

  return Array.isArray(materials) ? out : out[0];
}

/**
 * Repair Material.currentStock for every material that has warehouse rows
 * (and zero out catalog stock when no active WarehouseStock remains).
 * Safe + idempotent — suitable for startup.
 */
async function repairAllMaterialAggregates() {
  // Heal legacy rows that predate the isActive flag (Mongo `{isActive:true}` hid them).
  await WarehouseStock.updateMany(
    { isActive: { $exists: false } },
    { $set: { isActive: true } },
  );

  const grouped = await WarehouseStock.aggregate([
    { $match: { isActive: { $ne: false } } },
    {
      $group: {
        _id: { tenantId: '$tenantId', materialId: '$materialId' },
        currentStock: { $sum: '$currentStock' },
        totalValue: { $sum: { $multiply: ['$currentStock', '$currentCost'] } },
      },
    },
  ]);

  let updated = 0;
  const touched = new Set();
  for (const row of grouped) {
    const tenantId = row._id.tenantId;
    const materialId = row._id.materialId;
    const qty = row.currentStock || 0;
    const cost = qty > 0 ? (row.totalValue || 0) / qty : 0;
    touched.add(`${tenantId}:${materialId}`);
    // eslint-disable-next-line no-await-in-loop
    const res = await Material.updateOne(
      { _id: materialId, tenantId },
      { currentStock: qty, currentCost: cost },
    );
    if (res.modifiedCount) updated += 1;
  }

  // Materials with no active warehouse rows but non-zero catalog stock → zero.
  const staleMats = await Material.find({
    isActive: true,
    currentStock: { $ne: 0 },
  }).select('_id tenantId').lean();

  for (const m of staleMats) {
    if (touched.has(`${m.tenantId}:${m._id}`)) continue;
    // eslint-disable-next-line no-await-in-loop
    const res = await Material.updateOne(
      { _id: m._id, tenantId: m.tenantId },
      { currentStock: 0 },
    );
    if (res.modifiedCount) updated += 1;
  }

  return { materialsChecked: grouped.length + staleMats.length, updated };
}

module.exports = {
  activeStockFilter,
  syncMaterialAggregate,
  stockTotalsByMaterialIds,
  attachAggregatedStock,
  repairAllMaterialAggregates,
};
