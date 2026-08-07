/**
 * Material.currentStock is a rolled-up qty cache (WarehouseStock is authoritative).
 *
 * Material.currentCost / lastPurchasePrice = catalog Нарх for the *next* кирим.
 * They must NOT be overwritten by inventory weighted average — FIFO lots keep their
 * own prices on StockLayer; WH.currentCost is only the display avg of remaining lots.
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
 * Recompute Material.currentStock from live warehouse rows.
 * Never rewrites catalog currentCost (that would collapse FIFO lots into one price).
 */
async function syncMaterialAggregate(tenantId, materialId) {
  if (!tenantId || !materialId) {
    return { currentStock: 0, inventoryAvgCost: 0, inventoryValue: 0 };
  }

  const stocks = await WarehouseStock.find(activeStockFilter({
    tenantId,
    materialId,
  })).select('currentStock currentCost lastPurchasePrice brand manufacturer');

  const totalStock = stocks.reduce((sum, item) => sum + (item.currentStock || 0), 0);
  const totalValue = stocks.reduce(
    (sum, item) => sum + ((item.currentStock || 0) * (item.currentCost || 0)),
    0,
  );
  const inventoryAvgCost = totalStock > 0 ? totalValue / totalStock : 0;
  // Prefer the highest lastPurchasePrice among WH rows (latest buy signal).
  const latestBuy = stocks.reduce((max, item) => {
    const p = Number(item.lastPurchasePrice) || 0;
    return p > max ? p : max;
  }, 0);
  const latest = stocks[stocks.length - 1];

  await Material.findOneAndUpdate(
    { _id: materialId, tenantId },
    {
      currentStock: totalStock,
      // Catalog Нарх stays as admin/last-receipt set it — do not set currentCost here.
      ...(latestBuy > 0 ? { lastPurchasePrice: latestBuy } : {}),
      ...(latest?.brand ? { brand: latest.brand } : {}),
      ...(latest?.manufacturer ? { manufacturer: latest.manufacturer } : {}),
    },
  );

  return { currentStock: totalStock, inventoryAvgCost, inventoryValue: totalValue };
}

/**
 * Sum WarehouseStock qty / FIFO inventory value for many materials.
 * Returns Map<string, { currentStock, inventoryAvgCost, inventoryValue }>.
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
        stockValueUZS: { $sum: { $ifNull: ['$stockValueUZS', 0] } },
        stockValueUSD: { $sum: { $ifNull: ['$stockValueUSD', 0] } },
        qtyUZS: { $sum: { $ifNull: ['$qtyUZS', 0] } },
        qtyUSD: { $sum: { $ifNull: ['$qtyUSD', 0] } },
      },
    },
  ]);

  for (const row of rows) {
    const qty = row.currentStock || 0;
    const inventoryValueUZS = row.stockValueUZS || 0;
    const inventoryValueUSD = row.stockValueUSD || 0;
    // Prefer per-currency books; fall back to legacy blended totalValue for old rows.
    const inventoryValue = (inventoryValueUZS > 0 || inventoryValueUSD > 0)
      ? inventoryValueUZS
      : (row.totalValue || 0);
    const qtyUZS = row.qtyUZS || 0;
    const qtyUSD = row.qtyUSD || 0;
    map.set(String(row._id), {
      currentStock: qty,
      inventoryValue,
      inventoryValueUZS,
      inventoryValueUSD,
      qtyUZS,
      qtyUSD,
      inventoryAvgCost: qtyUZS > 0 ? inventoryValueUZS / qtyUZS : (qty > 0 ? inventoryValue / qty : 0),
      inventoryAvgCostUSD: qtyUSD > 0 ? inventoryValueUSD / qtyUSD : 0,
    });
  }
  return map;
}

/**
 * Overlay authoritative WarehouseStock qty + FIFO inventory value onto Material docs.
 * Keeps Material.currentCost as catalog Нарх (next-receipt price).
 * Also writes back currentStock when the cached qty differs (self-heal on read).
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
    const agg = totals.get(id) || {
      currentStock: 0,
      inventoryAvgCost: 0,
      inventoryValue: 0,
      inventoryValueUZS: 0,
      inventoryValueUSD: 0,
      inventoryAvgCostUSD: 0,
      qtyUZS: 0,
      qtyUSD: 0,
    };
    const cachedQty = Number(plain.currentStock) || 0;
    if (persist && !scoped && cachedQty !== agg.currentStock) {
      stale.push({ id, currentStock: agg.currentStock });
    }
    plain.currentStock = agg.currentStock;
    plain.inventoryAvgCost = totals.has(id) ? agg.inventoryAvgCost : (Number(plain.currentCost) || 0);
    plain.inventoryAvgCostUSD = totals.has(id) ? (agg.inventoryAvgCostUSD || 0) : (Number(plain.currentCostUSD) || 0);
    plain.inventoryValueUZS = totals.has(id) ? (agg.inventoryValueUZS || 0) : 0;
    plain.inventoryValueUSD = totals.has(id) ? (agg.inventoryValueUSD || 0) : 0;
    plain.qtyUZS = totals.has(id) ? (agg.qtyUZS || 0) : 0;
    plain.qtyUSD = totals.has(id) ? (agg.qtyUSD || 0) : 0;
    // Legacy inventoryValue = UZS book (do not blend USD into сўм).
    plain.inventoryValue = totals.has(id)
      ? (agg.inventoryValueUZS || agg.inventoryValue || 0)
      : (agg.currentStock * (Number(plain.currentCost) || 0));
    // currentCost / lastPurchasePrice remain catalog — never overwrite with FIFO avg.
    return plain;
  });

  if (persist && !scoped && stale.length > 0) {
    await Promise.all(stale.map((s) => Material.updateOne(
      { _id: s.id, tenantId },
      { currentStock: s.currentStock },
    )));
  }

  return Array.isArray(materials) ? out : out[0];
}

/**
 * Repair Material.currentStock for every material that has warehouse rows
 * (and zero out catalog stock when no active WarehouseStock remains).
 * Does not touch catalog currentCost (FIFO-safe).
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
      },
    },
  ]);

  let updated = 0;
  const touched = new Set();
  for (const row of grouped) {
    const tenantId = row._id.tenantId;
    const materialId = row._id.materialId;
    const qty = row.currentStock || 0;
    touched.add(`${tenantId}:${materialId}`);
    // eslint-disable-next-line no-await-in-loop
    const res = await Material.updateOne(
      { _id: materialId, tenantId },
      { currentStock: qty },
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
