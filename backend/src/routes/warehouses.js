const express = require('express');
const router = express.Router();
const { authenticate, checkPermission } = require('../middleware/auth');
const Warehouse = require('../models/Warehouse');
const WarehouseStock = require('../models/WarehouseStock');
const StockMovement = require('../models/StockMovement');
const StockLayer = require('../models/StockLayer');
const Material = require('../models/Material');
const Project = require('../models/Project');
const Stage = require('../models/Stage');
const User = require('../models/User');
const Supplier = require('../models/Supplier');
const CashRegister = require('../models/CashRegister');
const CashTransaction = require('../models/CashTransaction');
const ExchangeRate = require('../models/ExchangeRate');
const { success, created, paginated, notFound, error } = require('../utils/response');
const { createWarehouseNotifications, notifyMaterialCritical } = require('../utils/warehouseNotifications');
const {
  canViewProductPrices,
  canSetUnitCostFromReq,
  canSetSupplierPricing,
  stripPricesForUser,
} = require('../utils/priceVisibility');
const { upsertSupplierMaterialLink } = require('../utils/upsertSupplierMaterialLink');
const costing = require('../services/costing');
const { checkFloorLimitByStage } = require('../utils/floorLimit');
const { syncMaterialAggregate, activeStockFilter } = require('../utils/materialStock');
const { optionalObjectId, sanitizeObjectIds } = require('../utils/objectIds');
const { roundUnitCost } = require('../utils/roundUnitCost');

router.use(authenticate);

const MOVEMENT_TYPES = ['receipt', 'issue', 'transfer', 'adjustment', 'return', 'writeoff', 'supplier_return'];

/** Optional ObjectId keys commonly sent as "" from warehouse operation forms. */
const OPTIONAL_MOVEMENT_OBJECT_ID_KEYS = [
  'projectId', 'stageId', 'supplierId', 'toWarehouseId', 'materialId',
  'fromWarehouseId', 'clientId', 'cashRegisterId',
];

/** Optional ObjectId keys on warehouse create/update. */
const OPTIONAL_WAREHOUSE_OBJECT_ID_KEYS = ['manager'];

function isObjectId(value) {
  return !!optionalObjectId(value);
}

function normalizeNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

/** Unit costs / prices — keep 3 decimal places (0.75, 7.125). */
function normalizeUnitCost(value, fallback = 0) {
  return roundUnitCost(value, fallback);
}

async function usdToUzsRate(tenantId) {
  const rateDoc = await ExchangeRate.findOne({ tenantId }).sort({ date: -1 });
  return rateDoc?.usdToUzs || 12700;
}

/** Weighted FX of consumed FIFO lots; lots without a stored rate use fallback. */
function weightedReceiptRate(consumed, fallbackRate) {
  const segs = Array.isArray(consumed) ? consumed : [];
  let totalQty = 0;
  let weighted = 0;
  for (const c of segs) {
    const q = Number(c.qty) || 0;
    if (q <= 0) continue;
    totalQty += q;
    const stored = Number(c.exchangeRate);
    const rate = Number.isFinite(stored) && stored > 0 ? stored : fallbackRate;
    weighted += q * rate;
  }
  if (totalQty <= 0) return fallbackRate;
  return weighted / totalQty;
}

async function getAccessibleWarehouseFilter(req) {
  const filter = { tenantId: req.tenantId, isActive: true };
  if (['storekeeper', 'foreman'].includes(req.user.role) && Array.isArray(req.user.assignedWarehouses) && req.user.assignedWarehouses.length) {
    filter._id = { $in: req.user.assignedWarehouses };
  }
  return filter;
}

async function ensureWarehouseAccess(req, warehouseId) {
  const filter = await getAccessibleWarehouseFilter(req);
  const warehouse = await Warehouse.findOne({ ...filter, _id: warehouseId }).populate('manager', 'firstName lastName');
  return warehouse;
}

async function getOrCreateWarehouseStock({ tenantId, warehouseId, material, payload, userId }) {
  let stock = await WarehouseStock.findOne({ tenantId, warehouseId, materialId: material._id });
  if (stock) {
    // Soft-inactive rows still hold qty — revive so list/aggregate filters show them.
    if (stock.isActive === false) {
      stock.isActive = true;
      stock.updatedBy = userId;
      await stock.save();
    }
    return stock;
  }

  const unitCost = normalizeUnitCost(payload.unitCost, 0);
  const currency = payload.currency === 'USD' ? 'USD' : 'UZS';
  const uzsCost = currency === 'UZS'
    ? (unitCost || normalizeUnitCost(material.currentCost, 0))
    : 0;
  const usdCost = currency === 'USD'
    ? unitCost
    : normalizeUnitCost(material.currentCostUSD, 0);

  stock = await WarehouseStock.create({
    tenantId,
    warehouseId,
    materialId: material._id,
    name: material.name,
    sku: payload.sku || material.sku,
    category: payload.category || material.category,
    unit: payload.unit || material.unit,
    brand: payload.brand || material.brand,
    manufacturer: payload.manufacturer || material.manufacturer,
    description: payload.description || material.description,
    location: payload.location || material.location,
    minStock: normalizeNumber(payload.minStock, material.minStock || 0),
    currentStock: 0,
    currentCost: uzsCost,
    lastPurchasePrice: uzsCost,
    currentCostUZS: uzsCost,
    currentCostUSD: usdCost,
    lastPurchasePriceUZS: currency === 'UZS' ? uzsCost : 0,
    lastPurchasePriceUSD: currency === 'USD' ? usdCost : 0,
    isActive: true,
    createdBy: userId,
    updatedBy: userId,
  });

  return stock;
}

function buildMovementSnapshot(stock, material, payload = {}) {
  return {
    name: payload.name || stock?.name || material.name,
    sku: payload.sku || stock?.sku || material.sku,
    unit: payload.unit || stock?.unit || material.unit,
    category: payload.category || stock?.category || material.category,
    brand: payload.brand || stock?.brand || material.brand,
    manufacturer: payload.manufacturer || stock?.manufacturer || material.manufacturer,
  };
}

router.get('/reference-data', checkPermission('warehouse', 'view'), async (req, res, next) => {
  try {
    const warehouseFilter = await getAccessibleWarehouseFilter(req);
    const [materials, warehouses, projects, stages, users, suppliers, cashRegisters] = await Promise.all([
      Material.find({ tenantId: req.tenantId, isActive: true })
        .select('name sku unit category brand manufacturer minStock lastPurchasePrice currentCost')
        .sort({ name: 1 })
        .limit(1000),
      Warehouse.find(warehouseFilter).select('name type').sort({ name: 1 }),
      Project.find({ tenantId: req.tenantId, isActive: true }).select('name').sort({ name: 1 }).limit(200),
      Stage.find({ tenantId: req.tenantId }).select('name projectId').sort({ name: 1 }).limit(300),
      User.find({ tenantId: req.tenantId, isActive: true, role: { $in: ['storekeeper', 'foreman', 'admin', 'super_admin'] } }).select('firstName lastName role').sort({ firstName: 1 }).limit(100),
      Supplier.find({ tenantId: req.tenantId, isActive: true }).select('name phone materials.materialId').sort({ name: 1 }).limit(500),
      CashRegister.find({ tenantId: req.tenantId, isActive: true })
        .select('name branch currencies balanceUZS balanceUSD')
        .sort({ name: 1 })
        .limit(50),
    ]);

    return success(res, {
      materials: stripPricesForUser(req.user, materials, 'material'),
      warehouses,
      projects,
      stages,
      users,
      suppliers,
      cashRegisters,
    });
  } catch (err) { next(err); }
});

router.get('/', checkPermission('warehouse', 'view'), async (req, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const filter = await getAccessibleWarehouseFilter(req);
    const [warehouses, total] = await Promise.all([
      Warehouse.find(filter)
        .populate('manager', 'firstName lastName')
        .sort({ name: 1 })
        .skip((page - 1) * limit)
        .limit(parseInt(limit, 10)),
      Warehouse.countDocuments(filter),
    ]);

    const warehouseIds = warehouses.map((item) => item._id);
    const stockStats = await WarehouseStock.aggregate([
      { $match: { tenantId: req.tenantId, warehouseId: { $in: warehouseIds }, isActive: { $ne: false } } },
      {
        $group: {
          _id: '$warehouseId',
          totalItems: { $sum: 1 },
          totalQuantity: { $sum: '$currentStock' },
          // Dual-currency books — never blend UZS + USD into one number.
          totalValueUZS: { $sum: { $ifNull: ['$stockValueUZS', 0] } },
          totalValueUSD: { $sum: { $ifNull: ['$stockValueUSD', 0] } },
          lowStockCount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $gt: ['$minStock', 0] },
                    { $lte: ['$currentStock', '$minStock'] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]);

    const statsMap = new Map(stockStats.map((item) => [item._id.toString(), item]));
    const hidePrices = !canViewProductPrices(req.user);
    const data = warehouses.map((warehouse) => {
      const stats = statsMap.get(warehouse._id.toString()) || {
        totalItems: 0,
        totalQuantity: 0,
        totalValueUZS: 0,
        totalValueUSD: 0,
        lowStockCount: 0,
      };
      if (hidePrices) {
        const { totalValueUZS, totalValueUSD, totalValue, ...rest } = stats;
        return { ...warehouse.toObject(), stats: rest };
      }
      return { ...warehouse.toObject(), stats };
    });

    return paginated(res, data, total, page, limit);
  } catch (err) { next(err); }
});

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseDayBound(value, endOfDay) {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  if (endOfDay) d.setHours(23, 59, 59, 999);
  else d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * GET /api/v1/warehouses/receipts
 * Tenant-wide incoming stock: supplier receipts, usta returns, inbound transfers.
 * Must be registered before /:id so "receipts" is not treated as an ObjectId.
 */
router.get('/receipts', checkPermission('warehouse', 'view'), async (req, res, next) => {
  try {
    const { type = 'all', search = '', warehouseId, dateFrom, dateTo } = req.query;
    const isExport = req.query.export === '1' || req.query.export === 'true';
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = isExport
      ? 5000
      : Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));

    const warehouses = await Warehouse.find(await getAccessibleWarehouseFilter(req))
      .select('name')
      .sort({ name: 1 })
      .lean();
    const warehouseOptions = warehouses.map((w) => ({ id: w._id, name: w.name }));
    const accessibleIds = warehouses.map((w) => w._id);

    const blankStats = {
      total: 0, receipts: 0, returns: 0, transfers: 0, totalQty: 0,
    };
    const emptyPayload = (stats = blankStats) => success(res, {
      items: [],
      stats: canViewProductPrices(req.user)
        ? { ...stats, amountUZS: 0, amountUSD: 0 }
        : stats,
      warehouses: warehouseOptions,
      pagination: { total: 0, page: 1, limit, pages: 1 },
    });

    if (!accessibleIds.length) return emptyPayload();

    let destIds = accessibleIds;
    if (warehouseId && isObjectId(warehouseId)) {
      destIds = accessibleIds.filter((id) => String(id) === String(warehouseId));
      if (!destIds.length) return emptyPayload();
    }

    const typeKey = ['receipt', 'return', 'transfer'].includes(type) ? type : 'all';
    const incomingOr = [];
    if (typeKey === 'all' || typeKey === 'receipt') {
      incomingOr.push({ type: 'receipt', warehouseId: { $in: destIds } });
    }
    if (typeKey === 'all' || typeKey === 'return') {
      incomingOr.push({ type: 'return', warehouseId: { $in: destIds } });
    }
    if (typeKey === 'all' || typeKey === 'transfer') {
      incomingOr.push({ type: 'transfer', toWarehouseId: { $in: destIds } });
    }

    const match = { tenantId: req.tenantId, $or: incomingOr };

    const from = parseDayBound(dateFrom, false);
    const to = parseDayBound(dateTo, true);
    if (from || to) {
      match.createdAt = {};
      if (from) match.createdAt.$gte = from;
      if (to) match.createdAt.$lte = to;
    }

    const q = String(search || '').trim();
    const searchOr = q ? {
      $or: [
        { 'materialSnapshot.name': new RegExp(escapeRegex(q), 'i') },
        { 'materialSnapshot.sku': new RegExp(escapeRegex(q), 'i') },
        { invoiceNumber: new RegExp(escapeRegex(q), 'i') },
        { reference: new RegExp(escapeRegex(q), 'i') },
        { notes: new RegExp(escapeRegex(q), 'i') },
        { supplierName: new RegExp(escapeRegex(q), 'i') },
        { batchNumber: new RegExp(escapeRegex(q), 'i') },
      ],
    } : null;

    if (q) {
      const rx = new RegExp(escapeRegex(q), 'i');
      const [materials, suppliers, namedWarehouses, users] = await Promise.all([
        Material.find({
          tenantId: req.tenantId,
          $or: [{ name: rx }, { sku: rx }, { brand: rx }, { manufacturer: rx }],
        }).select('_id').lean(),
        Supplier.find({ tenantId: req.tenantId, name: rx }).select('_id').lean(),
        Warehouse.find({ tenantId: req.tenantId, name: rx }).select('_id').lean(),
        User.find({
          tenantId: req.tenantId,
          $or: [{ firstName: rx }, { lastName: rx }],
        }).select('_id').lean(),
      ]);
      searchOr.$or.push(
        { materialId: { $in: materials.map((m) => m._id) } },
        { supplierId: { $in: suppliers.map((s) => s._id) } },
        { warehouseId: { $in: namedWarehouses.map((w) => w._id) } },
        { toWarehouseId: { $in: namedWarehouses.map((w) => w._id) } },
        { createdBy: { $in: users.map((u) => u._id) } },
      );
      match.$and = [{ $or: incomingOr }, searchOr];
      delete match.$or;
    }

    const statsOr = [
      { type: 'receipt', warehouseId: { $in: destIds } },
      { type: 'return', warehouseId: { $in: destIds } },
      { type: 'transfer', toWarehouseId: { $in: destIds } },
    ];
    const statsMatch = { tenantId: req.tenantId, $or: statsOr };
    if (match.createdAt) statsMatch.createdAt = match.createdAt;
    if (searchOr) {
      statsMatch.$and = [{ $or: statsOr }, searchOr];
      delete statsMatch.$or;
    }

    const [items, total, statAgg] = await Promise.all([
      StockMovement.find(match)
        .populate('materialId', 'name sku unit brand manufacturer')
        .populate('createdBy', 'firstName lastName role')
        .populate('warehouseId', 'name')
        .populate('fromWarehouseId', 'name')
        .populate('toWarehouseId', 'name')
        .populate('supplierId', 'name')
        .populate('projectId', 'name')
        .sort({ createdAt: -1 })
        .skip(isExport ? 0 : (page - 1) * limit)
        .limit(limit)
        .lean(),
      StockMovement.countDocuments(match),
      StockMovement.aggregate([
        { $match: statsMatch },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            receipts: { $sum: { $cond: [{ $eq: ['$type', 'receipt'] }, 1, 0] } },
            returns: { $sum: { $cond: [{ $eq: ['$type', 'return'] }, 1, 0] } },
            transfers: { $sum: { $cond: [{ $eq: ['$type', 'transfer'] }, 1, 0] } },
            totalQty: { $sum: { $ifNull: ['$quantity', 0] } },
            amountUZS: {
              $sum: {
                $cond: [
                  { $eq: [{ $ifNull: ['$currency', 'UZS'] }, 'UZS'] },
                  { $ifNull: ['$totalCost', 0] },
                  0,
                ],
              },
            },
            amountUSD: {
              $sum: {
                $cond: [
                  { $eq: ['$currency', 'USD'] },
                  { $ifNull: ['$totalCost', 0] },
                  0,
                ],
              },
            },
          },
        },
      ]),
    ]);

    const rawStats = statAgg[0] || { ...blankStats, amountUZS: 0, amountUSD: 0 };
    delete rawStats._id;
    if (!canViewProductPrices(req.user)) {
      delete rawStats.amountUZS;
      delete rawStats.amountUSD;
    }

    return success(res, {
      items: stripPricesForUser(req.user, items, 'movement'),
      stats: rawStats,
      warehouses: warehouseOptions,
      pagination: { total, page, limit, pages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) { next(err); }
});

router.post('/', checkPermission('warehouse', 'create'), async (req, res, next) => {
  try {
    const body = { ...req.body };
    sanitizeObjectIds(body, OPTIONAL_WAREHOUSE_OBJECT_ID_KEYS);
    const warehouse = new Warehouse({ ...body, tenantId: req.tenantId, createdBy: req.user._id });
    await warehouse.save();
    return created(res, warehouse);
  } catch (err) { next(err); }
});

router.get('/:id', checkPermission('warehouse', 'view'), async (req, res, next) => {
  try {
    const warehouse = await ensureWarehouseAccess(req, req.params.id);
    if (!warehouse) return notFound(res);
    return success(res, warehouse);
  } catch (err) { next(err); }
});

router.put('/:id', checkPermission('warehouse', 'edit'), async (req, res, next) => {
  try {
    const accessible = await ensureWarehouseAccess(req, req.params.id);
    if (!accessible) return notFound(res);

    const body = { ...req.body };
    sanitizeObjectIds(body, OPTIONAL_WAREHOUSE_OBJECT_ID_KEYS);
    const warehouse = await Warehouse.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      body,
      { new: true }
    );

    await createWarehouseNotifications({
      tenantId: req.tenantId,
      actor: req.user,
      warehouse,
      operation: 'update',
      materialName: warehouse.name,
      notes: 'Warehouse details updated',
    });

    return success(res, warehouse);
  } catch (err) { next(err); }
});

router.delete('/:id', checkPermission('warehouse', 'edit'), async (req, res, next) => {
  try {
    const accessible = await ensureWarehouseAccess(req, req.params.id);
    if (!accessible) return notFound(res);

    const warehouse = await Warehouse.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { isActive: false },
      { new: true }
    );
    if (!warehouse) return notFound(res);
    return success(res, null, 'Deleted');
  } catch (err) { next(err); }
});

router.get('/:id/stock', checkPermission('warehouse', 'view'), async (req, res, next) => {
  try {
    const warehouse = await ensureWarehouseAccess(req, req.params.id);
    if (!warehouse) return notFound(res);

    const { search, lowStock, inStock } = req.query;
    // Legacy WarehouseStock rows may omit `isActive` — treat missing as active.
    const filter = activeStockFilter({ tenantId: req.tenantId, warehouseId: req.params.id });
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { sku: { $regex: search, $options: 'i' } },
        { brand: { $regex: search, $options: 'i' } },
        { manufacturer: { $regex: search, $options: 'i' } },
      ];
    }
    // Custody / issue pickers: only rows with on-hand qty (WarehouseStock, not Material cache).
    if (inStock === 'true' || inStock === '1') {
      filter.currentStock = { $gt: 0 };
    }

    const items = await WarehouseStock.find(filter).sort({ name: 1 });

    // Legacy rows may have qty but empty dual-currency books — rebuild from FIFO layers.
    const stale = items.filter((row) => {
      const qty = Number(row.currentStock) || 0;
      if (qty <= 0) return false;
      const hasBooks = (Number(row.qtyUZS) || 0) > 0
        || (Number(row.qtyUSD) || 0) > 0
        || (Number(row.stockValueUZS) || 0) > 0
        || (Number(row.stockValueUSD) || 0) > 0;
      return !hasBooks;
    });
    if (stale.length) {
      await Promise.all(stale.map((row) => costing.recalcStockCost({
        tenantId: req.tenantId,
        warehouseId: warehouse._id,
        materialId: row.materialId,
      })));
      const refreshed = await WarehouseStock.find({ _id: { $in: stale.map((s) => s._id) } });
      const byId = new Map(refreshed.map((r) => [String(r._id), r]));
      for (let i = 0; i < items.length; i += 1) {
        const next = byId.get(String(items[i]._id));
        if (next) items[i] = next;
      }
    }

    const hidePrices = !canViewProductPrices(req.user);
    const data = items.map((item) => {
      const row = item.toObject();
      const min = Number(row.minStock) || 0;
      const stockValueUZS = Number(row.stockValueUZS) || 0;
      const stockValueUSD = Number(row.stockValueUSD) || 0;
      const mapped = {
        ...row,
        // Always expose string materialId for frontend maps / Combobox keys.
        materialId: row.materialId ? String(row.materialId) : row.materialId,
        // Require positive minStock so empty rows with min=0 are not all "low".
        isLow: min > 0 && row.currentStock <= min,
        stockValueUZS,
        stockValueUSD,
        // Legacy blended field kept for older clients — prefer dual books above.
        stockValue: stockValueUZS + stockValueUSD,
      };
      return hidePrices ? stripPricesForUser(req.user, mapped, 'material') : mapped;
    });

    return success(res, lowStock === 'true' ? data.filter((item) => item.isLow) : data);
  } catch (err) { next(err); }
});

// Metadata-only edits — quantity/cost must go through receipt/issue/adjust movements.
const STOCK_METADATA_FIELDS = ['brand', 'manufacturer', 'location', 'minStock', 'description'];

router.put('/:id/stock/:stockId', checkPermission('warehouse', 'edit'), async (req, res, next) => {
  try {
    const warehouse = await ensureWarehouseAccess(req, req.params.id);
    if (!warehouse) return notFound(res);

    const update = { updatedBy: req.user._id };
    for (const key of STOCK_METADATA_FIELDS) {
      if (req.body[key] !== undefined) update[key] = req.body[key];
    }
    if (update.minStock !== undefined) {
      update.minStock = Math.max(0, normalizeNumber(update.minStock, 0));
    }

    const stock = await WarehouseStock.findOneAndUpdate(
      { _id: req.params.stockId, warehouseId: req.params.id, tenantId: req.tenantId },
      { $set: update },
      { new: true }
    );

    if (!stock) return notFound(res, 'Warehouse stock item not found');
    return success(res, stock, 'Stock item updated');
  } catch (err) { next(err); }
});

router.get('/:id/movements', checkPermission('warehouse', 'view'), async (req, res, next) => {
  try {
    const warehouse = await ensureWarehouseAccess(req, req.params.id);
    if (!warehouse) return notFound(res);

    const { page = 1, limit = 100, type, types, materialId, dateFrom, dateTo } = req.query;
    const filter = {
      tenantId: req.tenantId,
      $or: [{ warehouseId: req.params.id }, { toWarehouseId: req.params.id }],
    };
    if (types) {
      const list = String(types).split(',').map((t) => t.trim()).filter((t) => MOVEMENT_TYPES.includes(t));
      if (list.length === 1) filter.type = list[0];
      else if (list.length > 1) filter.type = { $in: list };
    } else if (type && MOVEMENT_TYPES.includes(type)) {
      filter.type = type;
    }
    if (materialId) filter.materialId = materialId;
    if (dateFrom || dateTo) {
      filter.createdAt = {};
      if (dateFrom) {
        const from = new Date(dateFrom);
        if (!Number.isNaN(from.getTime())) {
          from.setHours(0, 0, 0, 0);
          filter.createdAt.$gte = from;
        }
      }
      if (dateTo) {
        const to = new Date(dateTo);
        if (!Number.isNaN(to.getTime())) {
          to.setHours(23, 59, 59, 999);
          filter.createdAt.$lte = to;
        }
      }
      if (!Object.keys(filter.createdAt).length) delete filter.createdAt;
    }

    const [data, total] = await Promise.all([
      StockMovement.find(filter)
        .populate('materialId', 'name sku unit brand manufacturer')
        .populate('createdBy', 'firstName lastName role')
        .populate('warehouseId', 'name')
        .populate('toWarehouseId', 'name')
        .populate('projectId', 'name')
        .populate('stageId', 'name')
        .populate('supplierId', 'name')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(Number(limit)),
      StockMovement.countDocuments(filter),
    ]);

    return paginated(res, stripPricesForUser(req.user, data, 'movement'), total, page, limit);
  } catch (err) { next(err); }
});

async function validateMaterialAndWarehouse(req, warehouseId, materialId) {
  const [warehouse, material] = await Promise.all([
    ensureWarehouseAccess(req, warehouseId),
    Material.findOne({ _id: materialId, tenantId: req.tenantId, isActive: true }),
  ]);

  return { warehouse, material };
}

router.post('/:id/receipt', checkPermission('warehouse', 'edit'), async (req, res, next) => {
  try {
    sanitizeObjectIds(req.body, OPTIONAL_MOVEMENT_OBJECT_ID_KEYS);
    const {
      materialId, quantity, unitCost, batchNumber, invoiceNumber, supplierId, supplierName,
      projectId, stageId, notes, brand, manufacturer, location, minStock, currency: rawCurrency,
    } = req.body;

    const qty = normalizeNumber(quantity);
    const currency = costing.normalizeCurrency(rawCurrency);
    if (!isObjectId(materialId)) return error(res, 'Valid materialId is required', 400);
    if (qty <= 0) return error(res, 'Quantity must be greater than 0', 400);
    if (!isObjectId(supplierId)) {
      return error(res, 'Кирим учун етказиб берувчини танланг', 400);
    }

    const { warehouse, material } = await validateMaterialAndWarehouse(req, req.params.id, materialId);
    if (!warehouse) return notFound(res, 'Warehouse not found');
    if (!material) return notFound(res, 'Material not found');

    const supplier = await Supplier.findOne({
      _id: supplierId,
      tenantId: req.tenantId,
      isActive: true,
    }).lean();
    if (!supplier) return error(res, 'Етказиб берувчи топилмади', 400);

    const catalogRow = (supplier.materials || []).find(
      (m) => String(m.materialId) === String(materialId),
    );

    // This receipt's price belongs to THIS supplier. Other suppliers keep their own.
    const catalogCurrency = costing.normalizeCurrency(catalogRow?.currency || 'UZS');
    const catalogCost = catalogRow && catalogCurrency === currency
      ? normalizeUnitCost(catalogRow.unitPrice || 0)
      : 0;

    const honorBodyCost = canSetSupplierPricing(req.user);
    const costFromBody = honorBodyCost && unitCost !== '' && unitCost != null
      ? normalizeUnitCost(unitCost)
      : null;
    const cost = (costFromBody != null && costFromBody > 0)
      ? costFromBody
      : catalogCost;
    if (cost <= 0) {
      return error(res, 'Нархни киритинг (0 дан катта бўлиши керак)', 400);
    }

    const documentRate = currency === 'USD' ? await usdToUzsRate(req.tenantId) : null;

    const honorBodyMinStock = honorBodyCost;
    const resolvedMinStock = !honorBodyMinStock || minStock == null || minStock === ''
      ? normalizeNumber(catalogRow?.minStock ?? material.minStock ?? 0)
      : normalizeNumber(minStock);
    const resolvedBrand = brand || material.brand;
    const resolvedManufacturer = manufacturer || material.manufacturer;
    const resolvedSupplierName = supplierName || supplier.name;
    const receiptPayload = {
      ...req.body,
      unitCost: cost,
      currency,
      supplierName: resolvedSupplierName,
      minStock: resolvedMinStock,
      brand: resolvedBrand,
      manufacturer: resolvedManufacturer,
    };

    const linkResult = await upsertSupplierMaterialLink({
      tenantId: req.tenantId,
      supplierId,
      materialId,
      unitPrice: cost,
      currency,
      minStock: resolvedMinStock,
      mirrorCatalog: false,
    });
    if (!linkResult.ok) return error(res, linkResult.message || 'Таъминотчи нархи сақланмади', 400);

    const stock = await getOrCreateWarehouseStock({
      tenantId: req.tenantId,
      warehouseId: warehouse._id,
      material,
      payload: receiptPayload,
      userId: req.user._id,
    });
    const stockBefore = stock.currentStock;
    const stockAfter = stockBefore + qty;
    const totalCost = qty * cost;

    // Migrate any pre-existing on-hand stock into an opening cost layer BEFORE
    // adding the new lot, so old stock keeps its old price (and currency book).
    const openingIsUsd = (Number(stock.qtyUSD) || 0) > 0 && !(Number(stock.qtyUZS) > 0);
    await costing.ensureOpeningLayer({
      tenantId: req.tenantId,
      warehouseId: warehouse._id,
      materialId,
      openingQty: stockBefore,
      openingCost: openingIsUsd
        ? (Number(stock.currentCostUSD) || Number(stock.currentCost) || 0)
        : (Number(stock.currentCostUZS) || Number(stock.currentCost) || 0),
      currency: openingIsUsd ? 'USD' : 'UZS',
      userId: req.user._id,
    });

    stock.currentStock = stockAfter;
    if (currency === 'USD') {
      stock.lastPurchasePriceUSD = cost;
    } else {
      stock.lastPurchasePriceUZS = cost;
      stock.lastPurchasePrice = cost;
    }
    stock.totalReceived += qty;
    stock.lastMovementAt = new Date();
    stock.updatedBy = req.user._id;
    if (resolvedBrand) stock.brand = resolvedBrand;
    if (resolvedManufacturer) stock.manufacturer = resolvedManufacturer;
    if (location) stock.location = location;
    stock.minStock = resolvedMinStock;
    await stock.save();

    const movement = await StockMovement.create({
      tenantId: req.tenantId,
      materialId,
      warehouseId: warehouse._id,
      type: 'receipt',
      quantity: qty,
      unitCost: cost,
      totalCost,
      currency,
      exchangeRate: documentRate,
      stockBefore,
      stockAfter,
      batchNumber,
      invoiceNumber,
      supplierId,
      supplierName: resolvedSupplierName,
      projectId: optionalObjectId(projectId),
      stageId: optionalObjectId(stageId),
      actionLabel: currency === 'USD' ? 'Приход (USD)' : 'Приход',
      actorRole: req.user.role,
      notes,
      materialSnapshot: buildMovementSnapshot(stock, material, receiptPayload),
      approvedBy: req.user._id,
      approvedAt: new Date(),
      createdBy: req.user._id,
    });

    // New receipt = its own FIFO cost layer at the new price + currency.
    await costing.addLayer({
      tenantId: req.tenantId,
      warehouseId: warehouse._id,
      materialId,
      qty,
      unitCost: cost,
      currency,
      movementId: movement._id,
      supplierId: isObjectId(supplierId) ? supplierId : undefined,
      batchNumber,
      userId: req.user._id,
      exchangeRate: documentRate,
    });
    // Display cost = weighted average of remaining layers (per currency).
    await costing.recalcStockCost({ tenantId: req.tenantId, warehouseId: warehouse._id, materialId });

    // Catalog Нарх follows this receipt in the SAME currency only.
    const catalogUpdate = {
      $push: {
        priceHistory: {
          price: cost,
          date: new Date(),
          currency,
          ...(isObjectId(supplierId) ? { supplierId } : {}),
        },
      },
    };
    if (currency === 'USD') {
      catalogUpdate.$set = {
        currentCostUSD: cost,
        lastPurchasePriceUSD: cost,
      };
    } else {
      catalogUpdate.$set = {
        currentCost: cost,
        lastPurchasePrice: cost,
      };
    }
    await Material.findOneAndUpdate(
      { _id: materialId, tenantId: req.tenantId },
      catalogUpdate,
    );

    await syncMaterialAggregate(req.tenantId, materialId);
    await createWarehouseNotifications({
      tenantId: req.tenantId,
      actor: req.user,
      warehouse,
      operation: 'receipt',
      materialName: stock.name,
      quantity: qty,
      unit: stock.unit,
      notes,
      movementId: movement._id,
      materialId,
    });

    return created(res, stripPricesForUser(req.user, movement, 'movement'), 'Приход сохранен');
  } catch (err) { next(err); }
});

router.post('/:id/issue', checkPermission('warehouse', 'edit'), async (req, res, next) => {
  try {
    // Direct warehouse issue (омборчи расход). Materials handed to usta with
    // floor tracking should use POST /custody/issue — that path creates Custody
    // and enforces the floor 105% smeta cap. When stageId is set here we still
    // apply the floor check so site-attributed расход cannot bypass the cap.
    sanitizeObjectIds(req.body, OPTIONAL_MOVEMENT_OBJECT_ID_KEYS);
    const { materialId, quantity, projectId, stageId, notes } = req.body;
    const qty = normalizeNumber(quantity);
    if (!isObjectId(materialId)) return error(res, 'Valid materialId is required', 400);
    if (qty <= 0) return error(res, 'Quantity must be greater than 0', 400);

    const { warehouse, material } = await validateMaterialAndWarehouse(req, req.params.id, materialId);
    if (!warehouse) return notFound(res, 'Warehouse not found');
    if (!material) return notFound(res, 'Material not found');

    const stageScoped = stageId && isObjectId(stageId);
    // Cheap pre-check with display avg cost (fail-fast). Authoritative re-check
    // runs after FIFO with the true consumed totalCost.
    if (stageScoped) {
      const peek = await WarehouseStock.findOne({
        tenantId: req.tenantId, warehouseId: warehouse._id, materialId,
      }).select('currentCost').lean();
      const estCost = (Number(peek?.currentCost) || 0) * qty;
      const limitMsg = await checkFloorLimitByStage({
        tenantId: req.tenantId,
        stageId,
        addAmount: estCost,
        user: req.user,
        materialId,
        materialName: material.name,
      });
      if (limitMsg) return error(res, limitMsg, 403);
    }

    // Atomic conditional decrement is the real oversell guard: it only succeeds
    // when currentStock >= qty, so concurrent issues can't drive stock negative.
    const stock = await WarehouseStock.findOneAndUpdate(
      {
        tenantId: req.tenantId,
        warehouseId: warehouse._id,
        materialId,
        isActive: { $ne: false },
        currentStock: { $gte: qty },
      },
      {
        $inc: { currentStock: -qty, totalIssued: qty },
        $set: { lastMovementAt: new Date(), updatedBy: req.user._id, isActive: true },
      },
      { new: false },
    );
    if (!stock) {
      const exists = await WarehouseStock.findOne({
        tenantId: req.tenantId, warehouseId: warehouse._id, materialId, isActive: { $ne: false },
      }).select('currentStock');
      if (!exists) return notFound(res, 'Warehouse stock item not found');
      return error(res, `Not enough stock. Available: ${exists.currentStock}`, 400);
    }

    const stockBefore = stock.currentStock; // pre-update snapshot (new: false)
    const stockAfter = stockBefore - qty;

    // Migrate pre-existing stock into layers, then consume oldest-first at true
    // cost. Movement create stays inside the try so a late failure still restores
    // WarehouseStock + layers (floor-limit abort used to leave stock at 0).
    let consumption;
    let movement;
    try {
      await costing.ensureOpeningLayer({
        tenantId: req.tenantId,
        warehouseId: warehouse._id,
        materialId,
        openingQty: stockBefore,
        openingCost: stock.currentCost,
        userId: req.user._id,
      });
      consumption = await costing.consumeFIFO({
        tenantId: req.tenantId, warehouseId: warehouse._id, materialId, qty, fallbackUnitCost: stock.currentCost, context: 'issue',
      });

      // Post-FIFO floor re-check with actual cost (TOCTOU / estimate drift).
      if (stageScoped) {
        const actualCost = Number(consumption.totalCost) || 0;
        const limitMsg = await checkFloorLimitByStage({
          tenantId: req.tenantId,
          stageId,
          addAmount: actualCost,
          user: req.user,
          materialId,
          materialName: material.name,
        });
        if (limitMsg) {
          const err = new Error(limitMsg);
          err.statusCode = 403;
          throw err;
        }
      }

      movement = await StockMovement.create({
        tenantId: req.tenantId,
        materialId,
        warehouseId: warehouse._id,
        type: 'issue',
        quantity: qty,
        unitCost: consumption.avgUnitCost,
        totalCost: consumption.totalCost,
        currency: consumption.currency || 'UZS',
        stockBefore,
        stockAfter,
        projectId: optionalObjectId(projectId),
        stageId: optionalObjectId(stageId),
        actionLabel: 'Расход',
        actorRole: req.user.role,
        notes,
        materialSnapshot: buildMovementSnapshot(stock, material, req.body),
        approvedBy: req.user._id,
        approvedAt: new Date(),
        createdBy: req.user._id,
      });

      await costing.recalcStockCost({ tenantId: req.tenantId, warehouseId: warehouse._id, materialId });
    } catch (e) {
      await WarehouseStock.updateOne({ _id: stock._id }, { $inc: { currentStock: qty, totalIssued: -qty } });
      if (consumption) await costing.revertConsumption(consumption.consumed);
      if (movement) await StockMovement.deleteOne({ _id: movement._id });
      await costing.ensureOpeningLayer({
        tenantId: req.tenantId,
        warehouseId: warehouse._id,
        materialId,
        openingQty: stockBefore,
        openingCost: stock.currentCost,
        userId: req.user._id,
      });
      await costing.recalcStockCost({ tenantId: req.tenantId, warehouseId: warehouse._id, materialId });
      await syncMaterialAggregate(req.tenantId, materialId);
      throw e;
    }

    await syncMaterialAggregate(req.tenantId, materialId);
    await createWarehouseNotifications({
      tenantId: req.tenantId,
      actor: req.user,
      warehouse,
      operation: 'issue',
      materialName: stock.name,
      quantity: qty,
      unit: stock.unit,
      notes,
      movementId: movement._id,
      materialId,
    });
    await notifyMaterialCritical({
      tenantId: req.tenantId,
      actor: req.user,
      warehouse,
      materialName: stock.name,
      materialId,
      stockBefore,
      stockAfter,
      minStock: stock.minStock,
      unit: stock.unit,
    });

    return created(res, movement, 'Расход сохранен');
  } catch (err) { next(err); }
});

router.post('/:id/transfer', checkPermission('warehouse', 'edit'), async (req, res, next) => {
  try {
    sanitizeObjectIds(req.body, OPTIONAL_MOVEMENT_OBJECT_ID_KEYS);
    const { materialId, quantity, toWarehouseId, notes } = req.body;
    const qty = normalizeNumber(quantity);
    if (!isObjectId(materialId) || !isObjectId(toWarehouseId)) return error(res, 'Valid materialId and toWarehouseId are required', 400);
    if (req.params.id === toWarehouseId) return error(res, 'Source and target warehouses must be different', 400);
    if (qty <= 0) return error(res, 'Quantity must be greater than 0', 400);

    const { warehouse: sourceWarehouse, material } = await validateMaterialAndWarehouse(req, req.params.id, materialId);
    const targetWarehouse = await ensureWarehouseAccess(req, toWarehouseId);
    if (!sourceWarehouse || !targetWarehouse) return notFound(res, 'Warehouse not found');
    if (!material) return notFound(res, 'Material not found');

    const sourceStockRead = await WarehouseStock.findOne({ tenantId: req.tenantId, warehouseId: sourceWarehouse._id, materialId });
    if (!sourceStockRead) return notFound(res, 'Source warehouse stock item not found');
    if (sourceStockRead.currentStock < qty) return error(res, `Not enough stock. Available: ${sourceStockRead.currentStock}`, 400);

    const targetStock = await getOrCreateWarehouseStock({
      tenantId: req.tenantId,
      warehouseId: targetWarehouse._id,
      material,
      payload: {
        brand: sourceStockRead.brand,
        manufacturer: sourceStockRead.manufacturer,
        location: sourceStockRead.location,
        minStock: sourceStockRead.minStock,
        unitCost: sourceStockRead.currentCost,
      },
      userId: req.user._id,
    });

    // Atomic source decrement — oversell guard (see issue handler).
    const sourceStock = await WarehouseStock.findOneAndUpdate(
      { tenantId: req.tenantId, warehouseId: sourceWarehouse._id, materialId, currentStock: { $gte: qty } },
      { $inc: { currentStock: -qty, totalTransferredOut: qty }, $set: { lastMovementAt: new Date(), updatedBy: req.user._id } },
      { new: false },
    );
    if (!sourceStock) {
      const exists = await WarehouseStock.findOne({ tenantId: req.tenantId, warehouseId: sourceWarehouse._id, materialId }).select('currentStock');
      return error(res, `Not enough stock. Available: ${exists ? exists.currentStock : 0}`, 400);
    }

    const stockBefore = sourceStock.currentStock; // pre-update snapshot (new: false)
    const stockAfter = stockBefore - qty;
    const targetStockBefore = targetStock.currentStock;
    const targetStockAfter = targetStockBefore + qty;

    // Source is decremented once above. Do NOT assign sourceStock.currentStock again.
    // Everything after the source decrement is compensated on failure so a
    // transfer is all-or-nothing even without multi-doc transactions.
    let consumption;
    let targetTouched = false;
    let movement;
    const createdTargetLayerIds = [];
    try {
      // Consume source layers FIFO (migrating pre-existing stock first).
      await costing.ensureOpeningLayer({
        tenantId: req.tenantId,
        warehouseId: sourceWarehouse._id,
        materialId,
        openingQty: stockBefore,
        openingCost: sourceStock.currentCost,
        userId: req.user._id,
      });
      consumption = await costing.consumeFIFO({
        tenantId: req.tenantId, warehouseId: sourceWarehouse._id, materialId, qty, fallbackUnitCost: sourceStock.currentCost, context: 'transfer',
      });
      await costing.recalcStockCost({ tenantId: req.tenantId, warehouseId: sourceWarehouse._id, materialId });

      // Migrate the target's pre-existing stock into an opening layer first.
      await costing.ensureOpeningLayer({
        tenantId: req.tenantId,
        warehouseId: targetWarehouse._id,
        materialId,
        openingQty: targetStockBefore,
        openingCost: targetStock.currentCost,
        userId: req.user._id,
      });

      await WarehouseStock.updateOne(
        { _id: targetStock._id },
        {
          $inc: { currentStock: qty, totalTransferredIn: qty },
          $set: { lastMovementAt: new Date(), updatedBy: req.user._id, isActive: true },
        },
      );
      targetTouched = true;

      // Recreate the consumed lots in the target warehouse, preserving each price.
      for (const seg of consumption.consumed) {
        // eslint-disable-next-line no-await-in-loop
        const layer = await costing.addLayer({
          tenantId: req.tenantId,
          warehouseId: targetWarehouse._id,
          materialId,
          qty: seg.qty,
          unitCost: seg.unitCost,
          userId: req.user._id,
        });
        createdTargetLayerIds.push(layer._id);
      }
      await costing.recalcStockCost({ tenantId: req.tenantId, warehouseId: targetWarehouse._id, materialId });

      movement = await StockMovement.create({
        tenantId: req.tenantId,
        materialId,
        warehouseId: sourceWarehouse._id,
        toWarehouseId: targetWarehouse._id,
        type: 'transfer',
        quantity: qty,
        unitCost: consumption.avgUnitCost,
        totalCost: consumption.totalCost,
        stockBefore,
        stockAfter,
        targetStockBefore,
        targetStockAfter,
        actionLabel: 'Перенос',
        actorRole: req.user.role,
        notes,
        materialSnapshot: buildMovementSnapshot(sourceStock, material, req.body),
        approvedBy: req.user._id,
        approvedAt: new Date(),
        createdBy: req.user._id,
      });
    } catch (e) {
      // Revert source side (single atomic undo — no second decrement path).
      await WarehouseStock.updateOne({ _id: sourceStock._id }, { $inc: { currentStock: qty, totalTransferredOut: -qty } });
      if (consumption) await costing.revertConsumption(consumption.consumed);
      await costing.recalcStockCost({ tenantId: req.tenantId, warehouseId: sourceWarehouse._id, materialId });
      // Revert target side.
      if (targetTouched) {
        await WarehouseStock.updateOne(
          { _id: targetStock._id },
          { $inc: { currentStock: -qty, totalTransferredIn: -qty } },
        );
      }
      if (createdTargetLayerIds.length) await StockLayer.deleteMany({ _id: { $in: createdTargetLayerIds } });
      await costing.recalcStockCost({ tenantId: req.tenantId, warehouseId: targetWarehouse._id, materialId });
      await syncMaterialAggregate(req.tenantId, materialId);
      throw e;
    }

    await syncMaterialAggregate(req.tenantId, materialId);
    await createWarehouseNotifications({
      tenantId: req.tenantId,
      actor: req.user,
      warehouse: sourceWarehouse,
      targetWarehouse,
      operation: 'transfer',
      materialName: sourceStock.name,
      quantity: qty,
      unit: sourceStock.unit,
      notes,
      movementId: movement._id,
      materialId,
    });
    await notifyMaterialCritical({
      tenantId: req.tenantId,
      actor: req.user,
      warehouse: sourceWarehouse,
      materialName: sourceStock.name,
      materialId,
      stockBefore,
      stockAfter,
      minStock: sourceStock.minStock,
      unit: sourceStock.unit,
    });

    return created(res, movement, 'Перенос сохранен');
  } catch (err) { next(err); }
});

router.post('/:id/writeoff', checkPermission('warehouse', 'edit'), async (req, res, next) => {
  try {
    sanitizeObjectIds(req.body, OPTIONAL_MOVEMENT_OBJECT_ID_KEYS);
    const { materialId, quantity, reasonCode, notes } = req.body;
    const qty = normalizeNumber(quantity);
    if (!isObjectId(materialId)) return error(res, 'Valid materialId is required', 400);
    if (qty <= 0) return error(res, 'Quantity must be greater than 0', 400);
    if (!reasonCode) return error(res, 'reasonCode is required', 400);

    const { warehouse, material } = await validateMaterialAndWarehouse(req, req.params.id, materialId);
    if (!warehouse) return notFound(res, 'Warehouse not found');
    if (!material) return notFound(res, 'Material not found');

    // Atomic conditional decrement — oversell guard (see issue handler).
    const stock = await WarehouseStock.findOneAndUpdate(
      { tenantId: req.tenantId, warehouseId: warehouse._id, materialId, currentStock: { $gte: qty } },
      { $inc: { currentStock: -qty, totalWrittenOff: qty }, $set: { lastMovementAt: new Date(), updatedBy: req.user._id } },
      { new: false },
    );
    if (!stock) {
      const exists = await WarehouseStock.findOne({ tenantId: req.tenantId, warehouseId: warehouse._id, materialId }).select('currentStock');
      if (!exists) return notFound(res, 'Warehouse stock item not found');
      return error(res, `Not enough stock. Available: ${exists.currentStock}`, 400);
    }

    const stockBefore = stock.currentStock; // pre-update snapshot (new: false)
    const stockAfter = stockBefore - qty;

    let consumption;
    let movement;
    try {
      await costing.ensureOpeningLayer({
        tenantId: req.tenantId,
        warehouseId: warehouse._id,
        materialId,
        openingQty: stockBefore,
        openingCost: stock.currentCost,
        userId: req.user._id,
      });
      consumption = await costing.consumeFIFO({
        tenantId: req.tenantId, warehouseId: warehouse._id, materialId, qty, fallbackUnitCost: stock.currentCost, context: 'writeoff',
      });

      movement = await StockMovement.create({
        tenantId: req.tenantId,
        materialId,
        warehouseId: warehouse._id,
        type: 'writeoff',
        quantity: qty,
        unitCost: consumption.avgUnitCost,
        totalCost: consumption.totalCost,
        stockBefore,
        stockAfter,
        reasonCode,
        actionLabel: 'Списание',
        actorRole: req.user.role,
        notes,
        materialSnapshot: buildMovementSnapshot(stock, material, req.body),
        approvedBy: req.user._id,
        approvedAt: new Date(),
        createdBy: req.user._id,
      });

      await costing.recalcStockCost({ tenantId: req.tenantId, warehouseId: warehouse._id, materialId });
    } catch (e) {
      await WarehouseStock.updateOne({ _id: stock._id }, { $inc: { currentStock: qty, totalWrittenOff: -qty } });
      if (consumption) await costing.revertConsumption(consumption.consumed);
      if (movement) await StockMovement.deleteOne({ _id: movement._id });
      await costing.ensureOpeningLayer({
        tenantId: req.tenantId,
        warehouseId: warehouse._id,
        materialId,
        openingQty: stockBefore,
        openingCost: stock.currentCost,
        userId: req.user._id,
      });
      await costing.recalcStockCost({ tenantId: req.tenantId, warehouseId: warehouse._id, materialId });
      await syncMaterialAggregate(req.tenantId, materialId);
      throw e;
    }

    await syncMaterialAggregate(req.tenantId, materialId);
    await createWarehouseNotifications({
      tenantId: req.tenantId,
      actor: req.user,
      warehouse,
      operation: 'writeoff',
      materialName: stock.name,
      quantity: qty,
      unit: stock.unit,
      notes,
      reasonCode,
      movementId: movement._id,
      materialId,
    });
    await notifyMaterialCritical({
      tenantId: req.tenantId,
      actor: req.user,
      warehouse,
      materialName: stock.name,
      materialId,
      stockBefore,
      stockAfter,
      minStock: stock.minStock,
      unit: stock.unit,
    });

    return created(res, movement, 'Списание сохранено');
  } catch (err) { next(err); }
});

/**
 * POST /warehouses/:id/supplier-return
 * Return stock from warehouse back to a supplier (vazvrat).
 * Reduces qty + inventory value, and records cash_in (supplier_refund) in Kassa.
 */
router.post('/:id/supplier-return', checkPermission('warehouse', 'edit'), async (req, res, next) => {
  try {
    sanitizeObjectIds(req.body, OPTIONAL_MOVEMENT_OBJECT_ID_KEYS);
    const {
      materialId, quantity, supplierId, batchNumber, notes, currency: rawCurrency,
      cashRegisterId,
    } = req.body;
    const qty = normalizeNumber(quantity);
    const currencyFilter = rawCurrency ? costing.normalizeCurrency(rawCurrency) : null;

    if (!isObjectId(materialId)) return error(res, 'Valid materialId is required', 400);
    if (!isObjectId(supplierId)) return error(res, 'Етказиб берувчини танланг', 400);
    if (!isObjectId(cashRegisterId)) {
      return error(res, 'Кассани танланг — қайтарилган қиймат кассага кирим бўлади', 400);
    }
    if (qty <= 0) return error(res, 'Quantity must be greater than 0', 400);

    const { warehouse, material } = await validateMaterialAndWarehouse(req, req.params.id, materialId);
    if (!warehouse) return notFound(res, 'Warehouse not found');
    if (!material) return notFound(res, 'Material not found');

    const supplier = await Supplier.findOne({
      _id: supplierId,
      tenantId: req.tenantId,
      isActive: true,
    }).lean();
    if (!supplier) return error(res, 'Етказиб берувчи топилмади', 400);

    const inCatalog = (supplier.materials || []).some(
      (m) => String(m.materialId) === String(materialId),
    );
    if (!inCatalog) {
      return error(res, 'Бу материал танланган етказиб берувчига бириктирилмаган', 400);
    }

    const cashRegister = await CashRegister.findOne({
      _id: cashRegisterId,
      tenantId: req.tenantId,
      isActive: true,
    });
    if (!cashRegister) return error(res, 'Касса топилмади', 400);

    const stock = await WarehouseStock.findOne(activeStockFilter({
      tenantId: req.tenantId,
      warehouseId: warehouse._id,
      materialId,
    }));
    if (!stock) return error(res, 'Омборда бу материал йўқ', 400);
    if ((stock.currentStock || 0) < qty) {
      return error(res, `Қолдиқ етарли эмас (бор: ${stock.currentStock})`, 400);
    }

    const stockBefore = stock.currentStock;
    const updated = await WarehouseStock.findOneAndUpdate(
      {
        _id: stock._id,
        tenantId: req.tenantId,
        currentStock: { $gte: qty },
      },
      {
        $inc: { currentStock: -qty },
        $set: { lastMovementAt: new Date(), updatedBy: req.user._id },
      },
      { new: true },
    );
    if (!updated) return error(res, 'Қолдиқ етарли эмас (параллел амал)', 409);

    const stockAfter = updated.currentStock;
    let consumption;
    try {
      await costing.ensureOpeningLayer({
        tenantId: req.tenantId,
        warehouseId: warehouse._id,
        materialId,
        openingQty: stockBefore,
        openingCost: stock.currentCost,
        currency: 'UZS',
        userId: req.user._id,
      });
      consumption = await costing.consumeFIFO({
        tenantId: req.tenantId,
        warehouseId: warehouse._id,
        materialId,
        qty,
        fallbackUnitCost: stock.currentCost,
        fallbackCurrency: currencyFilter || 'UZS',
        context: 'supplier-return',
        supplierId,
        currency: currencyFilter,
      });
    } catch (e) {
      await WarehouseStock.updateOne(
        { _id: stock._id },
        { $inc: { currentStock: qty } },
      );
      throw e;
    }

    const returnedCurrency = consumption.currency || currencyFilter || 'UZS';
    const returnedValue = Number(consumption.totalCost) || 0;
    let documentRate = 1;
    if (returnedCurrency === 'USD') {
      const todayRate = await usdToUzsRate(req.tenantId);
      documentRate = weightedReceiptRate(consumption.consumed, todayRate);
    }
    const regCurrencies = Array.isArray(cashRegister.currencies) && cashRegister.currencies.length
      ? cashRegister.currencies
      : ['UZS'];
    if (!regCurrencies.includes(returnedCurrency)) {
      await costing.revertConsumption(consumption.consumed);
      await WarehouseStock.updateOne(
        { _id: stock._id },
        { $inc: { currentStock: qty } },
      );
      return error(
        res,
        `"${cashRegister.name}" кассаси ${returnedCurrency} қабул қилмайди. Бошқа касса танланг.`,
        400,
      );
    }

    let movement;
    try {
      movement = await StockMovement.create({
        tenantId: req.tenantId,
        materialId,
        warehouseId: warehouse._id,
        type: 'supplier_return',
        quantity: qty,
        unitCost: consumption.avgUnitCost,
        totalCost: returnedValue,
        currency: returnedCurrency,
        exchangeRate: returnedCurrency === 'USD' ? documentRate : null,
        stockBefore,
        stockAfter,
        supplierId,
        supplierName: supplier.name,
        batchNumber,
        actionLabel: 'Таъминотчига қайтариш',
        actorRole: req.user.role,
        notes,
        materialSnapshot: buildMovementSnapshot(updated, material, {}),
        approvedBy: req.user._id,
        approvedAt: new Date(),
        createdBy: req.user._id,
      });
    } catch (e) {
      await costing.revertConsumption(consumption.consumed);
      await WarehouseStock.updateOne(
        { _id: stock._id },
        { $inc: { currentStock: qty } },
      );
      throw e;
    }

    await costing.recalcStockCost({
      tenantId: req.tenantId,
      warehouseId: warehouse._id,
      materialId,
    });
    await syncMaterialAggregate(req.tenantId, materialId);

    let cashTx = null;
    if (returnedValue > 0) {
      const rate = returnedCurrency === 'USD' ? documentRate : 1;
      const amountUZS = returnedCurrency === 'USD' ? returnedValue * rate : returnedValue;
      const unitLabel = updated.unit || 'дона';
      const desc = `Таъминотчига қайтариш: ${updated.name} × ${qty} ${unitLabel} (${supplier.name})`;

      try {
        cashTx = await CashTransaction.create({
          tenantId: req.tenantId,
          cashRegisterId: cashRegister._id,
          type: 'cash_in',
          category: 'supplier_refund',
          amount: returnedValue,
          currency: returnedCurrency,
          exchangeRate: rate,
          amountUZS,
          supplierId: supplier._id,
          stockMovementId: movement._id,
          description: desc,
          notes: notes || '',
          receiptNumber: batchNumber || '',
          date: new Date(),
          createdBy: req.user._id,
        });

        const balanceInc = returnedCurrency === 'UZS'
          ? { balanceUZS: returnedValue }
          : { balanceUSD: returnedValue, balanceUZS: amountUZS };
        await CashRegister.findByIdAndUpdate(cashRegister._id, { $inc: balanceInc });
      } catch (cashErr) {
        console.error('[warehouse] supplier-return cash_in failed:', cashErr.message);
        // Stock return already committed — do not roll back inventory; surface warning to client.
        cashTx = { error: cashErr.message };
      }
    }

    const cashOk = cashTx && !cashTx.error && cashTx._id;
    const notifyExtra = cashOk
      ? ` Кассага кирим: ${returnedValue} ${returnedCurrency} (${cashRegister.name}).`
      : (returnedValue > 0 ? ' Диққат: кассага кирим ёзилмади.' : '');

    await createWarehouseNotifications({
      tenantId: req.tenantId,
      actor: req.user,
      warehouse,
      operation: 'supplier_return',
      materialName: updated.name,
      quantity: qty,
      unit: updated.unit,
      notes: `${notes || ''}${notifyExtra}`.trim(),
      movementId: movement._id,
      materialId,
    }).catch((notifyErr) => {
      console.error('[warehouse] supplier-return notify failed:', notifyErr.message);
    });

    const moneyText = returnedValue > 0
      ? `${returnedValue.toLocaleString('uz-UZ')} ${returnedCurrency}`
      : '0';

    return created(
      res,
      stripPricesForUser(req.user, {
        ...movement.toObject(),
        returnedValue,
        returnedCurrency,
        cashRegistered: Boolean(cashOk),
        cashTransactionId: cashOk ? cashTx._id : null,
        cashRegister: {
          _id: cashRegister._id,
          name: cashRegister.name,
          branch: cashRegister.branch,
        },
        cashWarning: cashTx?.error || null,
      }, 'movement'),
      cashOk
        ? `Қайтарилди. Кассага ${moneyText} кирим қилинди (${cashRegister.name})`
        : (returnedValue > 0
          ? `Қайтарилди, лекин кассага ёзишда хато: ${cashTx?.error || 'номаълум'}`
          : 'Таъминотчига қайтарилди'),
    );
  } catch (err) { next(err); }
});

router.post('/:id/adjust', checkPermission('warehouse', 'edit'), async (req, res, next) => {
  try {
    sanitizeObjectIds(req.body, OPTIONAL_MOVEMENT_OBJECT_ID_KEYS);
    const { materialId, quantity, reasonCode, notes, unitCost } = req.body;
    const targetQuantity = normalizeNumber(quantity, NaN);
    if (!isObjectId(materialId)) return error(res, 'Valid materialId is required', 400);
    if (!Number.isFinite(targetQuantity) || targetQuantity < 0) return error(res, 'Quantity must be 0 or greater', 400);

    const { warehouse, material } = await validateMaterialAndWarehouse(req, req.params.id, materialId);
    if (!warehouse) return notFound(res, 'Warehouse not found');
    if (!material) return notFound(res, 'Material not found');

    // Foreman/usta (and other non-write roles) must not set cost via body —
    // use stock.currentCost / catalog cost instead.
    const honorBodyCost = canSetUnitCostFromReq(req);
    const adjustPayload = honorBodyCost ? req.body : { ...req.body, unitCost: undefined };

    const stock = await getOrCreateWarehouseStock({
      tenantId: req.tenantId,
      warehouseId: warehouse._id,
      material,
      payload: adjustPayload,
      userId: req.user._id,
    });
    const stockBefore = stock.currentStock;
    const stockAfter = targetQuantity;
    const delta = stockAfter - stockBefore;
    const layerUnitCost = honorBodyCost && unitCost != null
      ? normalizeUnitCost(unitCost, stock.currentCost)
      : stock.currentCost;

    // Migrate pre-existing stock into layers, then apply the delta to layers.
    // The layer mutation + stock save are compensated together on failure.
    let addedLayer = null;
    let consumption = null;
    try {
      await costing.ensureOpeningLayer({
        tenantId: req.tenantId,
        warehouseId: warehouse._id,
        materialId,
        openingQty: stockBefore,
        openingCost: stock.currentCost,
        userId: req.user._id,
      });
      if (delta > 0) {
        addedLayer = await costing.addLayer({
          tenantId: req.tenantId,
          warehouseId: warehouse._id,
          materialId,
          qty: delta,
          unitCost: layerUnitCost,
          userId: req.user._id,
        });
      } else if (delta < 0) {
        consumption = await costing.consumeFIFO({
          tenantId: req.tenantId, warehouseId: warehouse._id, materialId, qty: -delta, fallbackUnitCost: stock.currentCost, context: 'adjust',
        });
      }

      stock.currentStock = stockAfter;
      stock.totalAdjusted += Math.abs(delta);
      stock.lastMovementAt = new Date();
      stock.updatedBy = req.user._id;
      await stock.save();
    } catch (e) {
      if (addedLayer) await StockLayer.deleteOne({ _id: addedLayer._id });
      if (consumption) await costing.revertConsumption(consumption.consumed);
      throw e;
    }
    // FIFO-safe: a provided unitCost prices ONLY the newly added quantity (the
    // layer created above). Existing stock keeps its original cost for a clean
    // audit trail — we intentionally do NOT reprice old layers here.
    const adjCost = await costing.recalcStockCost({ tenantId: req.tenantId, warehouseId: warehouse._id, materialId });
    const adjUnitCost = adjCost.avg != null ? adjCost.avg : layerUnitCost;

    const movement = await StockMovement.create({
      tenantId: req.tenantId,
      materialId,
      warehouseId: warehouse._id,
      type: 'adjustment',
      quantity: Math.abs(delta),
      unitCost: adjUnitCost,
      totalCost: Math.abs(delta) * adjUnitCost,
      stockBefore,
      stockAfter,
      reasonCode,
      actionLabel: 'Корректировка',
      actorRole: req.user.role,
      notes,
      materialSnapshot: buildMovementSnapshot(stock, material, adjustPayload),
      approvedBy: req.user._id,
      approvedAt: new Date(),
      createdBy: req.user._id,
    });

    await syncMaterialAggregate(req.tenantId, materialId);
    await createWarehouseNotifications({
      tenantId: req.tenantId,
      actor: req.user,
      warehouse,
      operation: 'adjustment',
      materialName: stock.name,
      quantity: Math.abs(stockAfter - stockBefore),
      unit: stock.unit,
      notes,
      reasonCode,
      movementId: movement._id,
      materialId,
    });
    if (delta < 0) {
      await notifyMaterialCritical({
        tenantId: req.tenantId,
        actor: req.user,
        warehouse,
        materialName: stock.name,
        materialId,
        stockBefore,
        stockAfter,
        minStock: stock.minStock,
        unit: stock.unit,
      });
    }

    return created(res, stripPricesForUser(req.user, movement, 'movement'), 'Корректировка сохранена');
  } catch (err) { next(err); }
});

module.exports = router;
