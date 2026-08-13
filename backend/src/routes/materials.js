const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const { authenticate, checkPermission, authorize } = require('../middleware/auth');
const Material = require('../models/Material');
const StockLayer = require('../models/StockLayer');
const { success, created, paginated, notFound, error } = require('../utils/response');
const { createMaterialNotifications } = require('../utils/materialNotifications');
const {
  canViewProductPrices,
  canSetSupplierPricing,
  stripPricesForUser,
} = require('../utils/priceVisibility');
const { upsertSupplierMaterialLink } = require('../utils/upsertSupplierMaterialLink');
const WarehouseStock = require('../models/WarehouseStock');
const StockMovement = require('../models/StockMovement');
const Supplier = require('../models/Supplier');
const { attachAggregatedStock, activeStockFilter } = require('../utils/materialStock');
const { sanitizeObjectIds } = require('../utils/objectIds');
const { hardDeleteMaterial } = require('../utils/hardDeleteMaterial');

router.use(authenticate);

const OPTIONAL_MATERIAL_OBJECT_ID_KEYS = ['warehouseId', 'supplierId'];

/** Catalog stock is a rolled-up cache of WarehouseStock — never accept client writes. */
const STOCK_CACHE_KEYS = ['currentStock', 'totalReceived', 'totalIssued'];

/** Prices are set only on Таъминотчилар — always strip from Materials create/update. */
function applyMaterialPricePolicy(_req, body) {
  const next = { ...body };
  for (const key of STOCK_CACHE_KEYS) delete next[key];
  delete next.currentCost;
  delete next.lastPurchasePrice;
  delete next.currentCostUSD;
  delete next.lastPurchasePriceUSD;
  delete next.priceHistory;
  delete next.unitPrice;
  delete next.supplierId;

  if (Array.isArray(next.images)) {
    next.images = next.images.filter((u) => typeof u === 'string' && u.trim()).map((u) => u.trim());
  } else {
    delete next.images;
  }

  if (Array.isArray(next.files)) {
    next.files = next.files
      .filter((f) => f && typeof f.url === 'string' && f.url.trim())
      .map((f) => ({
        url: String(f.url).trim(),
        name: String(f.name || '').trim(),
        mimeType: String(f.mimeType || '').trim(),
        size: Number(f.size) || 0,
      }));
  } else {
    delete next.files;
  }

  return next;
}

// Build a stable, human-scannable code from a material's ObjectId.
function barcodeForId(id) {
  const tail = String(id).slice(-8);
  return `MAT-${parseInt(tail, 16).toString(36).toUpperCase().padStart(6, '0')}`;
}

// Save, retrying with a random-suffixed barcode on the (astronomically rare)
// unique-index collision so a create never 500s over a duplicate code.
async function saveWithUniqueBarcode(material, tries = 3) {
  for (let i = 0; i < tries; i += 1) {
    try {
      return await material.save();
    } catch (e) {
      const dupBarcode = e && e.code === 11000 && e.keyPattern && e.keyPattern.barcode;
      if (!dupBarcode || i === tries - 1) throw e;
      material.barcode = `${barcodeForId(material._id)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    }
  }
  return undefined;
}

router.get('/', checkPermission('materials', 'view'), async (req, res, next) => {
  try {
    const { page = 1, limit = 50, category, search, warehouseId } = req.query;
    const filter = { tenantId: req.tenantId, isActive: true };
    if (category) filter.category = category;
    // Filter by live WarehouseStock rows — NOT Material.warehouseId (stale catalog field).
    if (warehouseId) {
      const stockMatIds = await WarehouseStock.find(activeStockFilter({
        tenantId: req.tenantId,
        warehouseId,
      })).distinct('materialId');
      filter._id = { $in: stockMatIds };
    }
    if (search) {
      const q = String(search).trim();
      if (q) {
        const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        filter.$or = [
          { name: { $regex: escaped, $options: 'i' } },
          { sku: { $regex: escaped, $options: 'i' } },
          { brand: { $regex: escaped, $options: 'i' } },
          { manufacturer: { $regex: escaped, $options: 'i' } },
          { barcode: { $regex: escaped, $options: 'i' } },
          { category: { $regex: escaped, $options: 'i' } },
        ];
      }
    }
    const [materials, total] = await Promise.all([
      Material.find(filter).sort({ name: 1 }).skip((page - 1) * limit).limit(parseInt(limit)),
      Material.countDocuments(filter)
    ]);
    // WarehouseStock is authoritative — overlay sums (and self-heal Material cache).
    // When ?warehouseId= is set, overlay that warehouse's qty only (do not persist).
    const withStock = await attachAggregatedStock(req.tenantId, materials, {
      warehouseId: warehouseId || null,
    });
    const rows = canViewProductPrices(req.user)
      ? withStock
      : stripPricesForUser(req.user, withStock, 'material');
    return paginated(res, rows, total, page, limit);
  } catch (err) { next(err); }
});

router.post('/', checkPermission('materials', 'create'), async (req, res, next) => {
  try {
    const { manufacturer, brand } = req.body;
    if (!manufacturer?.trim()) return error(res, 'manufacturer is required', 400);
    if (!brand?.trim()) return error(res, 'brand is required', 400);

    const payload = applyMaterialPricePolicy(req, req.body);
    sanitizeObjectIds(payload, OPTIONAL_MATERIAL_OBJECT_ID_KEYS);
    const material = new Material({
      ...payload,
      manufacturer: manufacturer.trim(),
      brand: brand.trim(),
      tenantId: req.tenantId,
      createdBy: req.user._id,
      currentCost: 0,
      lastPurchasePrice: 0,
      currentCostUSD: 0,
      lastPurchasePriceUSD: 0,
      priceHistory: [],
    });
    material.currentStock = 0;
    if (!material.barcode) material.barcode = barcodeForId(material._id);
    await saveWithUniqueBarcode(material);

    const createSupplierId = mongoose.Types.ObjectId.isValid(req.body.supplierId)
      ? req.body.supplierId
      : null;
    const createPrice = Number(req.body.unitPrice);
    if (
      createSupplierId
      && canSetSupplierPricing(req.user)
      && Number.isFinite(createPrice)
      && createPrice > 0
    ) {
      await upsertSupplierMaterialLink({
        tenantId: req.tenantId,
        supplierId: createSupplierId,
        materialId: material._id,
        unitPrice: createPrice,
        currency: req.body.currency === 'USD' ? 'USD' : 'UZS',
        minStock: material.minStock,
        mirrorCatalog: true,
      });
    }

    await createMaterialNotifications({
      tenantId: req.tenantId,
      actor: req.user,
      type: 'material_create',
      material,
    });

    return created(res, material);
  } catch (err) { next(err); }
});

// Scan-to-select: resolve a scanned code (barcode, sku, or _id) to a material.
router.get('/lookup', checkPermission('materials', 'view'), async (req, res, next) => {
  try {
    let raw = String(req.query.code || '').trim();
    if (!raw) return error(res, 'code is required', 400);

    // Hardware scanners / QR labels may encode a full URL.
    try {
      if (/^https?:\/\//i.test(raw) || raw.includes('scan=') || raw.includes('/materials')) {
        const u = new URL(raw, 'https://xbuild.uz');
        const scan = u.searchParams.get('scan') || u.searchParams.get('code') || u.searchParams.get('barcode');
        if (scan) raw = scan.trim();
        else {
          const parts = u.pathname.split('/').filter(Boolean);
          const maybeId = parts[parts.length - 1];
          if (/^[0-9a-fA-F]{24}$/.test(maybeId)) raw = maybeId;
        }
      }
    } catch { /* keep raw */ }

    const code = raw.toUpperCase();
    const escaped = raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const or = [
      { barcode: code },
      { barcode: raw },
      { barcode: { $regex: `^${escaped}$`, $options: 'i' } },
      { sku: raw },
      { sku: code },
      { sku: { $regex: `^${escaped}$`, $options: 'i' } },
    ];
    if (/^[0-9a-fA-F]{24}$/.test(raw)) or.push({ _id: raw });

    let material = await Material.findOne({ tenantId: req.tenantId, isActive: true, $or: or });

    // Backfill a barcode if this material never had one (older records).
    if (material && !material.barcode) {
      material.barcode = barcodeForId(material._id);
      try { await material.save(); } catch { /* ignore unique race */ }
    }
    if (!material) return notFound(res, 'Материал топилмади');
    const withStock = await attachAggregatedStock(req.tenantId, material);
    return success(res, stripPricesForUser(req.user, withStock, 'material'));
  } catch (err) { next(err); }
});

/**
 * GET /materials/:id/price-history
 * Receipt timeline (supplier + date + price) + catalog changes + FIFO lots.
 */
router.get('/:id/price-history', checkPermission('materials', 'view'), async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return error(res, 'Invalid material id', 400);
    }
    const material = await Material.findOne({
      _id: req.params.id,
      tenantId: req.tenantId,
      isActive: true,
    }).lean();
    if (!material) return notFound(res, 'Material not found');

    const [layers, receiptMovements] = await Promise.all([
      StockLayer.find({
        tenantId: req.tenantId,
        materialId: material._id,
        remainingQty: { $gt: 0 },
      })
        .populate('warehouseId', 'name')
        .populate('supplierId', 'name')
        .sort({ receiptDate: 1, _id: 1 })
        .lean(),
      StockMovement.find({
        tenantId: req.tenantId,
        materialId: material._id,
        type: 'receipt',
      })
        .populate('supplierId', 'name')
        .populate('warehouseId', 'name')
        .sort({ createdAt: -1 })
        .limit(200)
        .lean(),
    ]);

    const lots = layers.map((l) => ({
      _id: l._id,
      unitCost: Number(l.unitCost) || 0,
      currency: l.currency === 'USD' ? 'USD' : 'UZS',
      remainingQty: Number(l.remainingQty) || 0,
      receivedQty: Number(l.receivedQty) || 0,
      receiptDate: l.receiptDate,
      isOpening: Boolean(l.isOpening),
      batchNumber: l.batchNumber || null,
      warehouse: l.warehouseId?.name || null,
      warehouseId: l.warehouseId?._id || l.warehouseId || null,
      supplierName: l.supplierId?.name || null,
      value: (Number(l.remainingQty) || 0) * (Number(l.unitCost) || 0),
    }));

    const byPriceMap = new Map();
    for (const lot of lots) {
      const key = `${lot.currency}:${lot.unitCost}`;
      const prev = byPriceMap.get(key) || {
        unitCost: lot.unitCost,
        currency: lot.currency,
        remainingQty: 0,
        value: 0,
        lotCount: 0,
        oldestReceiptDate: lot.receiptDate,
      };
      prev.remainingQty += lot.remainingQty;
      prev.value += lot.value;
      prev.lotCount += 1;
      if (lot.receiptDate && (!prev.oldestReceiptDate || lot.receiptDate < prev.oldestReceiptDate)) {
        prev.oldestReceiptDate = lot.receiptDate;
      }
      byPriceMap.set(key, prev);
    }
    const remainingByPrice = [...byPriceMap.values()].sort((a, b) => {
      if (a.currency !== b.currency) return a.currency.localeCompare(b.currency);
      return a.unitCost - b.unitCost;
    });

    const supplierIds = [
      ...new Set(
        (material.priceHistory || [])
          .map((h) => (h?.supplierId ? String(h.supplierId) : null))
          .filter(Boolean),
      ),
    ];
    const suppliers = supplierIds.length
      ? await Supplier.find({ _id: { $in: supplierIds }, tenantId: req.tenantId }).select('name').lean()
      : [];
    const supplierNameById = new Map(suppliers.map((s) => [String(s._id), s.name]));

    const priceChanges = (material.priceHistory || [])
      .filter((h) => h && h.date != null && Number(h.price) >= 0)
      .map((h, i, arr) => {
        const price = Number(h.price) || 0;
        const currency = h.currency === 'USD' ? 'USD' : 'UZS';
        let prev = null;
        for (let j = i - 1; j >= 0; j -= 1) {
          const pc = arr[j].currency === 'USD' ? 'USD' : 'UZS';
          if (pc === currency) {
            prev = Number(arr[j].price) || 0;
            break;
          }
        }
        const sid = h.supplierId ? String(h.supplierId) : null;
        return {
          price,
          currency,
          date: h.date,
          previousPrice: prev,
          delta: prev == null ? null : price - prev,
          supplierId: sid,
          supplierName: sid ? (supplierNameById.get(sid) || null) : null,
          source: 'catalog',
        };
      })
      .sort((a, b) => new Date(b.date) - new Date(a.date));

    const receipts = receiptMovements.map((m) => ({
      _id: m._id,
      date: m.createdAt,
      supplierId: m.supplierId?._id || m.supplierId || null,
      supplierName: m.supplierName || m.supplierId?.name || null,
      unitCost: Number(m.unitCost) || 0,
      totalCost: Number(m.totalCost) || 0,
      currency: m.currency === 'USD' ? 'USD' : 'UZS',
      quantity: Number(m.quantity) || 0,
      warehouse: m.warehouseId?.name || null,
      warehouseId: m.warehouseId?._id || m.warehouseId || null,
      source: 'receipt',
    }));

    const timeline = [
      ...receipts.map((r) => ({
        kind: 'receipt',
        date: r.date,
        supplierName: r.supplierName,
        unitCost: r.unitCost,
        currency: r.currency,
        quantity: r.quantity,
        warehouse: r.warehouse,
        totalCost: r.totalCost,
      })),
      ...priceChanges.map((c) => ({
        kind: 'price_change',
        date: c.date,
        supplierName: c.supplierName,
        unitCost: c.price,
        currency: c.currency,
        previousPrice: c.previousPrice,
        delta: c.delta,
        quantity: null,
        warehouse: null,
        totalCost: null,
      })),
    ].sort((a, b) => new Date(b.date) - new Date(a.date));

    const remainingQty = lots.reduce((s, l) => s + l.remainingQty, 0);
    const inventoryValueUZS = lots
      .filter((l) => l.currency === 'UZS')
      .reduce((s, l) => s + l.value, 0);
    const inventoryValueUSD = lots
      .filter((l) => l.currency === 'USD')
      .reduce((s, l) => s + l.value, 0);
    const qtyUZS = lots.filter((l) => l.currency === 'UZS').reduce((s, l) => s + l.remainingQty, 0);
    const qtyUSD = lots.filter((l) => l.currency === 'USD').reduce((s, l) => s + l.remainingQty, 0);

    const payload = {
      material: {
        _id: material._id,
        name: material.name,
        sku: material.sku,
        unit: material.unit,
        currentCost: material.currentCost || 0,
        lastPurchasePrice: material.lastPurchasePrice || 0,
        currentCostUSD: material.currentCostUSD || 0,
        lastPurchasePriceUSD: material.lastPurchasePriceUSD || 0,
      },
      priceChanges,
      receipts,
      timeline,
      remainingByPrice,
      lots,
      summary: {
        remainingQty,
        inventoryValue: inventoryValueUZS,
        inventoryValueUZS,
        inventoryValueUSD,
        qtyUZS,
        qtyUSD,
        inventoryAvgCost: qtyUZS > 0 ? inventoryValueUZS / qtyUZS : 0,
        inventoryAvgCostUSD: qtyUSD > 0 ? inventoryValueUSD / qtyUSD : 0,
        catalogPrice: Number(material.currentCost) || Number(material.lastPurchasePrice) || 0,
        catalogPriceUSD: Number(material.currentCostUSD) || Number(material.lastPurchasePriceUSD) || 0,
        lotCount: lots.length,
      },
    };

    return success(res, stripPricesForUser(req.user, payload, 'materialPriceHistory'));
  } catch (err) { next(err); }
});

router.get('/:id', checkPermission('materials', 'view'), async (req, res, next) => {
  try {
    const material = await Material.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!material) return notFound(res);
    if (!material.barcode) {
      material.barcode = barcodeForId(material._id);
      await material.save();
    }
    const withStock = await attachAggregatedStock(req.tenantId, material);
    return success(res, stripPricesForUser(req.user, withStock, 'material'));
  } catch (err) { next(err); }
});

router.put('/:id', checkPermission('materials', 'edit'), async (req, res, next) => {
  try {
    const existing = await Material.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!existing) return notFound(res);

    const nextManufacturer = req.body.manufacturer ?? existing.manufacturer;
    const nextBrand = req.body.brand ?? existing.brand;
    if (!nextManufacturer?.trim()) return error(res, 'manufacturer is required', 400);
    if (!nextBrand?.trim()) return error(res, 'brand is required', 400);

    const payload = applyMaterialPricePolicy(req, req.body);
    sanitizeObjectIds(payload, OPTIONAL_MATERIAL_OBJECT_ID_KEYS);
    const previous = existing.toObject();

    const setPayload = { ...payload };
    if (req.body.manufacturer != null) setPayload.manufacturer = req.body.manufacturer.trim();
    if (req.body.brand != null) setPayload.brand = req.body.brand.trim();

    const material = await Material.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { $set: setPayload },
      { new: true },
    );
    if (!material) return notFound(res);

    await createMaterialNotifications({
      tenantId: req.tenantId,
      actor: req.user,
      type: 'material_update',
      material,
      previous,
      next: material.toObject(),
    });

    const withStock = await attachAggregatedStock(req.tenantId, material);
    return success(res, withStock);
  } catch (err) { next(err); }
});

/** Admin-only hard delete: material + stock, кирим/чиқим, and other linked records. */
router.delete('/:id', authorize('admin', 'super_admin'), async (req, res, next) => {
  try {
    const material = await hardDeleteMaterial({
      tenantId: req.tenantId,
      materialId: req.params.id,
    });
    if (!material) return notFound(res);
    return success(res, null, 'Deleted');
  } catch (err) { next(err); }
});

module.exports = router;
