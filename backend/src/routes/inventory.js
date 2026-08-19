const express = require('express');
const router = express.Router();
const { authenticate, checkPermission } = require('../middleware/auth');
const Inventory = require('../models/Inventory');
const WarehouseStock = require('../models/WarehouseStock');
const StockMovement = require('../models/StockMovement');
const StockLayer = require('../models/StockLayer');
const Warehouse = require('../models/Warehouse');
const { success, created, paginated, notFound, error } = require('../utils/response');
const costing = require('../services/costing');
const { syncMaterialAggregate } = require('../utils/materialStock');
const { optionalObjectId } = require('../utils/objectIds');

router.use(authenticate);

async function generateInventoryNumber(tenantId) {
  const year = new Date().getFullYear();
  const count = await Inventory.countDocuments({ tenantId });
  return `INV-${year}-${String(count + 1).padStart(4, '0')}`;
}

function accumulatePeriodMovements(movements, warehouseId) {
  const wid = String(warehouseId);
  let received = 0;
  let issued = 0;
  for (const mv of movements) {
    const fromWh = mv.warehouseId && String(mv.warehouseId) === wid;
    const toWh = mv.toWarehouseId && String(mv.toWarehouseId) === wid;
    if (mv.type === 'receipt' && fromWh) received += mv.quantity;
    if (mv.type === 'return' && fromWh) received += mv.quantity;
    if (mv.type === 'issue' && fromWh) issued += mv.quantity;
    if (mv.type === 'writeoff' && fromWh) issued += mv.quantity;
    if (mv.type === 'transfer' && toWh) received += mv.quantity;
    if (mv.type === 'transfer' && fromWh) issued += mv.quantity;
    if (mv.type === 'adjustment' && fromWh) {
      const diff = (mv.stockAfter || 0) - (mv.stockBefore || 0);
      if (diff > 0) received += diff;
      else issued += Math.abs(diff);
    }
  }
  return { received, issued };
}

/**
 * Apply one inventory variance to live WarehouseStock + ledger.
 * Mirrors warehouse adjust semantics (FIFO layers + StockMovement).
 */
async function applyInventoryVariance({
  tenantId, warehouseId, item, userId, actorRole, inventoryNumber,
}) {
  const targetQty = Number(item.actualStock);
  if (!Number.isFinite(targetQty) || targetQty < 0) return null;

  const stock = await WarehouseStock.findOne({
    tenantId,
    warehouseId,
    materialId: item.materialId,
    isActive: true,
  });
  if (!stock) return null;

  const stockBefore = stock.currentStock;
  const stockAfter = targetQty;
  const delta = stockAfter - stockBefore;
  if (Math.abs(delta) < 1e-9) return null;

  let addedLayer = null;
  let consumption = null;
  try {
    await costing.ensureOpeningLayer({
      tenantId,
      warehouseId,
      materialId: item.materialId,
      openingQty: stockBefore,
      openingCost: stock.currentCost,
      userId,
    });
    if (delta > 0) {
      addedLayer = await costing.addLayer({
        tenantId,
        warehouseId,
        materialId: item.materialId,
        qty: delta,
        unitCost: stock.currentCost || item.unitCost || 0,
        userId,
      });
    } else {
      consumption = await costing.consumeFIFO({
        tenantId,
        warehouseId,
        materialId: item.materialId,
        qty: -delta,
        fallbackUnitCost: stock.currentCost,
        context: 'inventory',
      });
    }

    stock.currentStock = stockAfter;
    stock.totalAdjusted = (stock.totalAdjusted || 0) + Math.abs(delta);
    stock.lastMovementAt = new Date();
    stock.updatedBy = userId;
    await stock.save();
  } catch (e) {
    if (addedLayer) await StockLayer.deleteOne({ _id: addedLayer._id });
    if (consumption) await costing.revertConsumption(consumption.consumed);
    throw e;
  }

  const adjCost = await costing.recalcStockCost({ tenantId, warehouseId, materialId: item.materialId });
  const unitCost = adjCost.avg != null ? adjCost.avg : (stock.currentCost || item.unitCost || 0);

  let movement;
  try {
    movement = await StockMovement.create({
      tenantId,
      materialId: item.materialId,
      warehouseId,
      type: 'adjustment',
      quantity: Math.abs(delta),
      unitCost,
      totalCost: Math.abs(delta) * unitCost,
      stockBefore,
      stockAfter,
      reasonCode: 'inventory',
      actionLabel: 'Инвентаризация',
      actorRole,
      notes: `Инвентаризация ${inventoryNumber}`,
      reference: inventoryNumber,
      materialSnapshot: {
        name: item.name || stock.name,
        sku: item.sku || stock.sku,
        unit: item.unit || stock.unit,
        category: item.category || stock.category,
      },
      approvedBy: userId,
      approvedAt: new Date(),
      createdBy: userId,
    });
  } catch (e) {
    await WarehouseStock.updateOne(
      { _id: stock._id },
      { $set: { currentStock: stockBefore }, $inc: { totalAdjusted: -Math.abs(delta) } },
    );
    if (addedLayer) await StockLayer.deleteOne({ _id: addedLayer._id });
    if (consumption) await costing.revertConsumption(consumption.consumed);
    await costing.recalcStockCost({ tenantId, warehouseId, materialId: item.materialId });
    throw e;
  }

  await syncMaterialAggregate(tenantId, item.materialId);
  return {
    movementId: movement._id,
    delta,
    materialId: item.materialId,
    stockDocId: stock._id,
    addedLayerId: addedLayer?._id || null,
    consumed: consumption?.consumed || null,
  };
}

router.get('/', checkPermission('warehouse', 'view'), async (req, res, next) => {
  try {
    const { page = 1, limit = 20, warehouseId, status } = req.query;
    const filter = { tenantId: req.tenantId };
    if (warehouseId) filter.warehouseId = warehouseId;
    if (status) filter.status = status;

    const [docs, total] = await Promise.all([
      Inventory.find(filter)
        .populate('warehouseId', 'name')
        .populate('responsibleId', 'firstName lastName')
        .populate('createdBy', 'firstName lastName')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(parseInt(limit, 10)),
      Inventory.countDocuments(filter),
    ]);

    return paginated(res, docs, total, page, limit);
  } catch (err) { next(err); }
});

router.post('/', checkPermission('warehouse', 'edit'), async (req, res, next) => {
  try {
    const { warehouseId, periodStart, periodEnd, responsibleId, notes } = req.body;

    if (!warehouseId) return error(res, 'warehouseId is required', 400);
    if (!periodStart || !periodEnd) return error(res, 'periodStart and periodEnd are required', 400);

    const warehouse = await Warehouse.findOne({ _id: warehouseId, tenantId: req.tenantId, isActive: true });
    if (!warehouse) return notFound(res, 'Warehouse not found');

    const start = new Date(periodStart);
    const end = new Date(periodEnd);
    end.setHours(23, 59, 59, 999);

    const stockItems = await WarehouseStock.find({
      tenantId: req.tenantId,
      warehouseId,
      isActive: { $ne: false },
    });

    const items = [];
    for (const stockItem of stockItems) {
      // eslint-disable-next-line no-await-in-loop
      const movementsInPeriod = await StockMovement.find({
        tenantId: req.tenantId,
        materialId: stockItem.materialId,
        $or: [{ warehouseId }, { toWarehouseId: warehouseId }],
        createdAt: { $gte: start, $lte: end },
      });

      const { received, issued } = accumulatePeriodMovements(movementsInPeriod, warehouseId);
      const openingStock = stockItem.currentStock - received + issued;
      const expectedStock = openingStock + received - issued;

      items.push({
        materialId: stockItem.materialId,
        name: stockItem.name,
        sku: stockItem.sku,
        unit: stockItem.unit,
        category: stockItem.category,
        brand: stockItem.brand || '',
        openingStock: Math.max(0, openingStock),
        received,
        issued,
        expectedStock: Math.max(0, expectedStock),
        actualStock: null,
        difference: 0,
        unitCost: stockItem.currentCost || 0,
        totalValue: 0,
      });
    }

    const number = await generateInventoryNumber(req.tenantId);

    const doc = new Inventory({
      tenantId: req.tenantId,
      number,
      warehouseId,
      status: 'in_progress',
      periodStart: start,
      periodEnd: end,
      responsibleId: optionalObjectId(responsibleId),
      items,
      notes,
      createdBy: req.user._id,
    });

    await doc.save();
    return created(res, doc);
  } catch (err) { next(err); }
});

router.get('/:id', checkPermission('warehouse', 'view'), async (req, res, next) => {
  try {
    const doc = await Inventory.findOne({ _id: req.params.id, tenantId: req.tenantId })
      .populate('warehouseId', 'name address')
      .populate('responsibleId', 'firstName lastName')
      .populate('createdBy', 'firstName lastName')
      .populate('completedBy', 'firstName lastName')
      .populate('items.materialId', 'name brand');
    if (!doc) return notFound(res);
    return success(res, doc);
  } catch (err) { next(err); }
});

router.put('/:id', checkPermission('warehouse', 'edit'), async (req, res, next) => {
  try {
    const doc = await Inventory.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!doc) return notFound(res);
    if (doc.status === 'completed') return error(res, 'Cannot edit a completed inventory', 400);

    const { items, notes } = req.body;

    if (items?.length) {
      for (const update of items) {
        const existing = doc.items.id(update._id);
        if (!existing) continue;
        existing.actualStock = update.actualStock != null ? Number(update.actualStock) : null;
        if (existing.actualStock != null) {
          existing.difference = existing.actualStock - existing.expectedStock;
          existing.totalValue = existing.actualStock * existing.unitCost;
        }
      }
    }
    if (notes !== undefined) doc.notes = notes;

    await doc.save();
    return success(res, doc);
  } catch (err) { next(err); }
});

router.post('/:id/complete', checkPermission('warehouse', 'edit'), async (req, res, next) => {
  try {
    // Atomic claim — concurrent completes must not double-apply variances.
    const doc = await Inventory.findOneAndUpdate(
      {
        _id: req.params.id,
        tenantId: req.tenantId,
        status: { $ne: 'completed' },
      },
      {
        $set: {
          status: 'completed',
          completedAt: new Date(),
          completedBy: req.user._id,
        },
      },
      { new: false },
    );
    if (!doc) {
      const existing = await Inventory.findOne({ _id: req.params.id, tenantId: req.tenantId });
      if (!existing) return notFound(res);
      return error(res, 'Already completed', 400);
    }

    const applied = [];
    try {
      for (const item of doc.items) {
        if (item.actualStock == null) continue;
        // eslint-disable-next-line no-await-in-loop
        const result = await applyInventoryVariance({
          tenantId: req.tenantId,
          warehouseId: doc.warehouseId,
          item,
          userId: req.user._id,
          actorRole: req.user.role,
          inventoryNumber: doc.number,
        });
        if (result) applied.push(result);
      }
    } catch (e) {
      // Roll back applied stock mutations + reopen inventory for retry.
      for (const a of applied.reverse()) {
        try {
          // eslint-disable-next-line no-await-in-loop
          await WarehouseStock.updateOne(
            { _id: a.stockDocId },
            {
              $inc: {
                currentStock: -a.delta,
                totalAdjusted: -Math.abs(a.delta),
              },
            },
          );
          if (a.addedLayerId) {
            // eslint-disable-next-line no-await-in-loop
            await StockLayer.deleteOne({ _id: a.addedLayerId });
          }
          if (a.consumed) {
            // eslint-disable-next-line no-await-in-loop
            await costing.revertConsumption(a.consumed);
          }
          // eslint-disable-next-line no-await-in-loop
          await costing.recalcStockCost({
            tenantId: req.tenantId,
            warehouseId: doc.warehouseId,
            materialId: a.materialId,
          });
          if (a.movementId) {
            // eslint-disable-next-line no-await-in-loop
            await StockMovement.deleteOne({ _id: a.movementId });
          }
          // eslint-disable-next-line no-await-in-loop
          await syncMaterialAggregate(req.tenantId, a.materialId);
        } catch (rbErr) {
          // eslint-disable-next-line no-console
          console.error('[inventory-complete] rollback failed', a, rbErr);
        }
      }
      await Inventory.updateOne(
        { _id: doc._id },
        { $set: { status: doc.status || 'in_progress' }, $unset: { completedAt: 1, completedBy: 1 } },
      );
      throw e;
    }

    const completed = await Inventory.findById(doc._id)
      .populate('warehouseId', 'name')
      .populate('completedBy', 'firstName lastName');
    return success(
      res,
      completed,
      applied.length
        ? `Инвентаризация якунланди (${applied.length} та қолдиқ тузатилди)`
        : 'Инвентаризация якунланди',
    );
  } catch (err) { next(err); }
});

module.exports = router;
