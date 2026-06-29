const express = require('express');
const router = express.Router();
const { authenticate, checkPermission } = require('../middleware/auth');
const Inventory = require('../models/Inventory');
const WarehouseStock = require('../models/WarehouseStock');
const StockMovement = require('../models/StockMovement');
const Warehouse = require('../models/Warehouse');
const { success, created, paginated, notFound, error } = require('../utils/response');

router.use(authenticate);

async function generateInventoryNumber(tenantId) {
  const year = new Date().getFullYear();
  const count = await Inventory.countDocuments({ tenantId });
  return `INV-${year}-${String(count + 1).padStart(4, '0')}`;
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
        .limit(parseInt(limit)),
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

    const stockItems = await WarehouseStock.find({ tenantId: req.tenantId, warehouseId, isActive: true });

    const items = [];
    for (const stockItem of stockItems) {

      const movementsInPeriod = await StockMovement.find({
        tenantId: req.tenantId,
        materialId: stockItem.materialId,
        $or: [{ warehouseId }, { toWarehouseId: warehouseId }],
        createdAt: { $gte: start, $lte: end },
      });

      let received = 0;
      let issued = 0;
      for (const mv of movementsInPeriod) {
        if (mv.type === 'receipt' && mv.warehouseId.toString() === warehouseId.toString()) received += mv.quantity;
        if (mv.type === 'issue' && mv.warehouseId.toString() === warehouseId.toString()) issued += mv.quantity;
        if (mv.type === 'transfer' && mv.toWarehouseId?.toString() === warehouseId.toString()) received += mv.quantity;
        if (mv.type === 'transfer' && mv.warehouseId.toString() === warehouseId.toString()) issued += mv.quantity;
        if (mv.type === 'writeoff' && mv.warehouseId.toString() === warehouseId.toString()) issued += mv.quantity;
        if (mv.type === 'adjustment' && mv.warehouseId.toString() === warehouseId.toString()) {

          const diff = mv.stockAfter - mv.stockBefore;
          if (diff > 0) received += diff;
          else issued += Math.abs(diff);
        }
      }

      const openingStock = stockItem.currentStock - received + issued;
      const expectedStock = openingStock + received - issued;

      items.push({
        materialId: stockItem.materialId,
        name: stockItem.name,
        sku: stockItem.sku,
        unit: stockItem.unit,
        category: stockItem.category,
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
      responsibleId,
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
      .populate('completedBy', 'firstName lastName');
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
    const doc = await Inventory.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!doc) return notFound(res);
    if (doc.status === 'completed') return error(res, 'Already completed', 400);

    doc.status = 'completed';
    doc.completedAt = new Date();
    doc.completedBy = req.user._id;
    await doc.save();
    return success(res, doc);
  } catch (err) { next(err); }
});

module.exports = router;
