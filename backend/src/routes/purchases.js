const express = require('express');
const router = express.Router();
const { authenticate, checkPermission } = require('../middleware/auth');
const Purchase = require('../models/Purchase');
const Material = require('../models/Material');
const Warehouse = require('../models/Warehouse');
const WarehouseStock = require('../models/WarehouseStock');
const StockMovement = require('../models/StockMovement');
const StockLayer = require('../models/StockLayer');
const Supplier = require('../models/Supplier');
const { success, created, paginated, notFound, error } = require('../utils/response');
const costing = require('../services/costing');
const { syncMaterialAggregate } = require('../utils/materialStock');
const { optionalObjectId, sanitizeObjectIds } = require('../utils/objectIds');
const { roundUnitCost } = require('../utils/roundUnitCost');

router.use(authenticate);

function isObjectId(v) { return !!optionalObjectId(v); }
function normalizeNumber(v, fallback = 0) { const n = Number(v); return Number.isFinite(n) ? n : fallback; }
function normalizeUnitCost(v, fallback = 0) { return roundUnitCost(v, fallback); }

const OPTIONAL_PURCHASE_OBJECT_ID_KEYS = ['supplierId', 'warehouseId', 'responsibleId'];

async function generateNumber(tenantId, type) {
  const prefix = type === 'order' ? 'PO' : 'PR';
  const year = new Date().getFullYear();
  const count = await Purchase.countDocuments({ tenantId, type });
  return `${prefix}-${year}-${String(count + 1).padStart(4, '0')}`;
}

router.get('/', checkPermission('warehouse', 'view'), async (req, res, next) => {
  try {
    const { page = 1, limit = 20, type, status, supplierId, search } = req.query;
    const filter = { tenantId: req.tenantId };
    if (type) filter.type = type;
    if (status) filter.status = status;
    if (supplierId) filter.supplierId = supplierId;
    if (search) {
      filter.$or = [
        { number: { $regex: search, $options: 'i' } },
        { supplierName: { $regex: search, $options: 'i' } },
        { invoiceNumber: { $regex: search, $options: 'i' } },
      ];
    }

    const [docs, total] = await Promise.all([
      Purchase.find(filter)
        .populate('supplierId', 'name phone')
        .populate('warehouseId', 'name')
        .populate('responsibleId', 'firstName lastName')
        .populate('createdBy', 'firstName lastName')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(parseInt(limit)),
      Purchase.countDocuments(filter),
    ]);

    return paginated(res, docs, total, page, limit);
  } catch (err) { next(err); }
});

router.post('/', checkPermission('warehouse', 'edit'), async (req, res, next) => {
  try {
    const { type, supplierId, warehouseId, date, expectedDate, responsibleId, invoiceNumber, items, notes, supplierName } = req.body;

    if (!type || !['order', 'receipt'].includes(type)) return error(res, 'Ҳужжат тури нотўғри', 400);
    if (!items?.length) return error(res, 'Камида бир позиция қўшинг', 400);

    if (type === 'receipt' && (!warehouseId || !isObjectId(warehouseId))) {
      return error(res, 'Кирим учун омборни танланг', 400);
    }

    if (!supplierId && !supplierName?.trim()) {
      return error(res, 'Таъминотчини танланг ёки номини киритинг', 400);
    }

    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      const row = i + 1;
      if (!item.materialId || !isObjectId(item.materialId)) {
        return error(res, `${row}-позиция: материални танланг`, 400);
      }
      if (!item.unit?.trim()) {
        return error(res, `${row}-позиция: ўлчов бирлигини киритинг`, 400);
      }
      if (normalizeNumber(item.quantity) <= 0) {
        return error(res, `${row}-позиция: миқдор 0 дан катта бўлиши керак`, 400);
      }
      if (normalizeNumber(item.unitPrice) <= 0) {
        return error(res, `${row}-позиция: нархни киритинг (0 дан катта бўлиши керак)`, 400);
      }
    }

    const number = await generateNumber(req.tenantId, type);

    const materialIds = [...new Set(items.map((item) => String(item.materialId)))];
    const materials = await Material.find({
      _id: { $in: materialIds },
      tenantId: req.tenantId,
      isActive: true,
    }).select('name sku unit category');

    const materialMap = new Map(materials.map((m) => [String(m._id), m]));

    const processedItems = [];
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      const material = materialMap.get(String(item.materialId));
      if (!material) {
        return error(res, `${index + 1}-позиция: материал топилмади`, 400);
      }
      processedItems.push({
        materialId: material._id,
        name: material.name,
        sku: material.sku || item.sku || '',
        unit: item.unit?.trim() || material.unit || '',
        category: material.category || item.category || '',
        quantity: normalizeNumber(item.quantity),
        unitPrice: normalizeUnitCost(item.unitPrice),
        totalPrice: normalizeNumber(item.quantity) * normalizeNumber(item.unitPrice),
        batchNumber: item.batchNumber || '',
        receivedQuantity: 0,
      });
    }

    const totalAmount = processedItems.reduce((sum, i) => sum + i.totalPrice, 0);

    const resolvedSupplierName = supplierName || (
      supplierId && isObjectId(supplierId)
        ? (await Supplier.findById(supplierId).select('name'))?.name
        : null
    );

    const doc = new Purchase({
      tenantId: req.tenantId,
      number,
      type,
      status: 'draft',
      supplierId: supplierId && isObjectId(supplierId) ? supplierId : undefined,
      supplierName: resolvedSupplierName,
      warehouseId: warehouseId && isObjectId(warehouseId) ? warehouseId : undefined,
      date: date ? new Date(date) : new Date(),
      expectedDate: expectedDate ? new Date(expectedDate) : undefined,
      responsibleId: responsibleId && isObjectId(responsibleId) ? responsibleId : undefined,
      invoiceNumber,
      items: processedItems,
      totalAmount,
      notes,
      createdBy: req.user._id,
    });

    await doc.save();
    return created(res, doc);
  } catch (err) { next(err); }
});

router.get('/:id', checkPermission('warehouse', 'view'), async (req, res, next) => {
  try {
    const doc = await Purchase.findOne({ _id: req.params.id, tenantId: req.tenantId })
      .populate('supplierId', 'name phone email contactPerson')
      .populate('warehouseId', 'name address')
      .populate('responsibleId', 'firstName lastName')
      .populate('createdBy', 'firstName lastName')
      .populate('receivedBy', 'firstName lastName')
      .populate('items.materialId', 'name sku unit category');
    if (!doc) return notFound(res);
    return success(res, doc);
  } catch (err) { next(err); }
});

router.put('/:id', checkPermission('warehouse', 'edit'), async (req, res, next) => {
  try {
    const existing = await Purchase.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!existing) return notFound(res);
    if (existing.status === 'received' || existing.status === 'cancelled') {
      return error(res, 'Cannot edit a received or cancelled document', 400);
    }

    const { items, ...rest } = req.body;
    const update = { ...rest };
    sanitizeObjectIds(update, OPTIONAL_PURCHASE_OBJECT_ID_KEYS);

    if (items?.length) {
      const processedItems = items.map((item) => ({
        materialId: optionalObjectId(item.materialId),
        name: item.name || '',
        sku: item.sku || '',
        unit: item.unit || '',
        category: item.category || '',
        quantity: normalizeNumber(item.quantity),
        unitPrice: normalizeUnitCost(item.unitPrice),
        totalPrice: normalizeNumber(item.quantity) * normalizeNumber(item.unitPrice),
        batchNumber: item.batchNumber || '',
        receivedQuantity: item.receivedQuantity || 0,
      }));
      for (let i = 0; i < processedItems.length; i += 1) {
        if (!processedItems[i].materialId) {
          return error(res, `${i + 1}-позиция: материални танланг`, 400);
        }
      }
      update.items = processedItems;
      update.totalAmount = processedItems.reduce((sum, i) => sum + i.totalPrice, 0);
    }

    const doc = await Purchase.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      update,
      { new: true }
    );
    return success(res, doc);
  } catch (err) { next(err); }
});

router.post('/:id/confirm', checkPermission('warehouse', 'edit'), async (req, res, next) => {
  try {
    const doc = await Purchase.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!doc) return notFound(res);
    if (doc.status !== 'draft') return error(res, 'Only draft documents can be confirmed', 400);
    doc.status = 'confirmed';
    await doc.save();
    return success(res, doc);
  } catch (err) { next(err); }
});

router.post('/:id/receive', checkPermission('warehouse', 'edit'), async (req, res, next) => {
  try {
    // Validate warehouse before claiming so a bad doc is not left as received.
    const peek = await Purchase.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!peek) return notFound(res);
    if (peek.status === 'received') return error(res, 'Document already received', 400);
    if (peek.status === 'cancelled') return error(res, 'Document is cancelled', 400);
    if (!peek.warehouseId) return error(res, 'Warehouse is not set', 400);

    const warehouse = await Warehouse.findOne({ _id: peek.warehouseId, tenantId: req.tenantId, isActive: true });
    if (!warehouse) return notFound(res, 'Warehouse not found');

    // Atomic status claim BEFORE stock mutations — concurrent receives cannot both win.
    const doc = await Purchase.findOneAndUpdate(
      {
        _id: req.params.id,
        tenantId: req.tenantId,
        status: { $nin: ['received', 'cancelled'] },
      },
      {
        $set: {
          status: 'received',
          receivedAt: new Date(),
          receivedBy: req.user._id,
        },
      },
      { new: false },
    );
    if (!doc) {
      const existing = await Purchase.findOne({ _id: req.params.id, tenantId: req.tenantId }).select('status');
      if (!existing) return notFound(res);
      if (existing.status === 'received') return error(res, 'Document already received', 400);
      if (existing.status === 'cancelled') return error(res, 'Document is cancelled', 400);
      return error(res, 'Document already received', 400);
    }
    const previousStatus = doc.status;

    // Track each applied item so a mid-way failure can be fully undone, leaving
    // the document un-received and clean for a retry (no double-counting).
    const applied = [];
    const rollbackAll = async () => {
      for (const a of applied.reverse()) {
        try {
          if (a.movementId) await StockMovement.deleteOne({ _id: a.movementId });
          if (a.layerId) await StockLayer.deleteOne({ _id: a.layerId });
          // Always decrement — never deleteOne. Concurrent receives can land qty on a
          // row we created; wiping the doc would erase their stock too.
          await WarehouseStock.updateOne(
            { _id: a.stockDocId },
            { $inc: { currentStock: -a.qty, totalReceived: -a.qty } },
          );
          await costing.recalcStockCost({ tenantId: req.tenantId, warehouseId: warehouse._id, materialId: a.materialId });
          if (a.pushedPriceHistory) {
            await Material.updateOne({ _id: a.materialId, tenantId: req.tenantId }, { $pop: { priceHistory: 1 } });
          }
          await syncMaterialAggregate(req.tenantId, a.materialId);
        } catch (rbErr) {
          // eslint-disable-next-line no-console
          console.error('[purchase-receive] rollback failed for', a, rbErr);
        }
      }
      try {
        await Purchase.updateOne(
          { _id: doc._id, tenantId: req.tenantId },
          { $set: { status: previousStatus }, $unset: { receivedAt: 1, receivedBy: 1 } },
        );
      } catch (rbErr) {
        // eslint-disable-next-line no-console
        console.error('[purchase-receive] status rollback failed', rbErr);
      }
    };

    try {
      for (const item of doc.items) {
        // eslint-disable-next-line no-await-in-loop
        const material = await Material.findOne({ _id: item.materialId, tenantId: req.tenantId, isActive: true });
        if (!material) {
          const err = new Error('Қабул қилишда материал топилмади ёки нофаол');
          err.statusCode = 400;
          throw err;
        }

        const qty = item.quantity;
        let cost = normalizeUnitCost(item.unitPrice);
        if (cost <= 0) {
          cost = normalizeUnitCost(material.currentCost || material.lastPurchasePrice || 0);
        }
        if (cost <= 0) {
          const err = new Error(
            `"${material.name}" учун нарх киритилмаган. Ҳужжатда нархни кўрсатинг`,
          );
          err.statusCode = 400;
          throw err;
        }

        // eslint-disable-next-line no-await-in-loop
        let stock = await WarehouseStock.findOne({ tenantId: req.tenantId, warehouseId: warehouse._id, materialId: material._id });
        if (!stock) {
          // eslint-disable-next-line no-await-in-loop
          stock = await WarehouseStock.create({
            tenantId: req.tenantId,
            warehouseId: warehouse._id,
            materialId: material._id,
            name: material.name,
            sku: item.sku || material.sku,
            category: item.category || material.category,
            unit: item.unit || material.unit,
            brand: material.brand,
            manufacturer: material.manufacturer,
            minStock: material.minStock || 0,
            currentStock: 0,
            currentCost: cost || material.currentCost || 0,
            lastPurchasePrice: cost || 0,
            isActive: true,
            createdBy: req.user._id,
            updatedBy: req.user._id,
          });
        } else if (stock.isActive === false) {
          stock.isActive = true;
        }

        const stockBefore = stock.currentStock;
        const stockAfter = stockBefore + qty;

        // Migrate pre-existing stock to an opening layer before adding the new lot.
        // eslint-disable-next-line no-await-in-loop
        await costing.ensureOpeningLayer({
          tenantId: req.tenantId,
          warehouseId: warehouse._id,
          materialId: material._id,
          openingQty: stockBefore,
          openingCost: stock.currentCost,
          userId: req.user._id,
        });

        stock.currentStock = stockAfter;
        stock.lastPurchasePrice = cost;
        stock.totalReceived += qty;
        stock.lastMovementAt = new Date();
        stock.updatedBy = req.user._id;
        // eslint-disable-next-line no-await-in-loop
        await stock.save();

        // Register this item as applied BEFORE the remaining writes so a failure
        // in any of them is still compensated.
        const entry = { materialId: material._id, stockDocId: stock._id, qty, movementId: null, layerId: null, pushedPriceHistory: false };
        applied.push(entry);

        // eslint-disable-next-line no-await-in-loop
        const receiptMovement = await StockMovement.create({
          tenantId: req.tenantId,
          materialId: material._id,
          warehouseId: warehouse._id,
          type: 'receipt',
          quantity: qty,
          unitCost: cost,
          totalCost: qty * cost,
          stockBefore,
          stockAfter,
          batchNumber: item.batchNumber,
          invoiceNumber: doc.invoiceNumber,
          supplierId: doc.supplierId,
          supplierName: doc.supplierName,
          reference: doc.number,
          actionLabel: 'Приход',
          actorRole: req.user.role,
          notes: doc.notes,
          materialSnapshot: {
            name: material.name,
            sku: material.sku,
            unit: material.unit,
            category: material.category,
            brand: material.brand,
            manufacturer: material.manufacturer,
          },
          approvedBy: req.user._id,
          approvedAt: new Date(),
          createdBy: req.user._id,
        });
        entry.movementId = receiptMovement._id;

        // New receipt = its own FIFO cost layer; refresh display cost.
        // eslint-disable-next-line no-await-in-loop
        const layer = await costing.addLayer({
          tenantId: req.tenantId,
          warehouseId: warehouse._id,
          materialId: material._id,
          qty,
          unitCost: cost,
          movementId: receiptMovement._id,
          supplierId: isObjectId(doc.supplierId) ? doc.supplierId : undefined,
          batchNumber: item.batchNumber,
          userId: req.user._id,
        });
        entry.layerId = layer._id;
        // eslint-disable-next-line no-await-in-loop
        await costing.recalcStockCost({ tenantId: req.tenantId, warehouseId: warehouse._id, materialId: material._id });

        // eslint-disable-next-line no-await-in-loop
        await Material.findOneAndUpdate(
          { _id: material._id, tenantId: req.tenantId },
          {
            currentCost: cost,
            lastPurchasePrice: cost,
            $push: { priceHistory: { price: cost, date: new Date(), supplierId: doc.supplierId } },
          },
        );
        entry.pushedPriceHistory = true;
        // eslint-disable-next-line no-await-in-loop
        await syncMaterialAggregate(req.tenantId, material._id);
      }
    } catch (e) {
      await rollbackAll();
      throw e;
    }

    const received = await Purchase.findById(doc._id)
      .populate('supplierId', 'name')
      .populate('warehouseId', 'name')
      .populate('receivedBy', 'firstName lastName');
    return success(res, received, 'Поступление проведено');
  } catch (err) { next(err); }
});

router.post('/:id/cancel', checkPermission('warehouse', 'edit'), async (req, res, next) => {
  try {
    const doc = await Purchase.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!doc) return notFound(res);
    if (doc.status === 'received') return error(res, 'Cannot cancel a received document', 400);
    doc.status = 'cancelled';
    await doc.save();
    return success(res, doc);
  } catch (err) { next(err); }
});

module.exports = router;
