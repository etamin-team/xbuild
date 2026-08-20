const express      = require('express');
const router       = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const StageExpense  = require('../models/StageExpense');
const Stage         = require('../models/Stage');
const Material      = require('../models/Material');
const WarehouseStock = require('../models/WarehouseStock');
const StockMovement  = require('../models/StockMovement');
const Purchase       = require('../models/Purchase');
const { success, created, notFound, paginated, error } = require('../utils/response');
const { checkFloorLimitByStage } = require('../utils/floorLimit');
const costing = require('../services/costing');
const { syncMaterialAggregate } = require('../utils/materialStock');
const { canViewProductPrices, stripPricesForUser } = require('../utils/priceVisibility');
const { LABOR_FROM_NARYAD_ONLY } = require('../services/naryadLabor');
const { resolveSmetaItemId } = require('../utils/smetaMaterialCard');
const CATS_LIST = ['materials','labor','equipment','logistics','admin','other'];

router.use(authenticate);

async function checkFloorLimit({
  tenantId, stageId, addAmount, user, excludeAmount = 0, materialId = null, materialName = null,
}) {
  return checkFloorLimitByStage({
    tenantId, stageId, addAmount, user, excludeAmount, materialId, materialName,
  });
}

async function syncStageBudgetFromExpenses(stageId, tenantId) {
  const expenses = await StageExpense.find({ stageId, tenantId }).lean();
  const cats = { materials: 0, labor: 0, equipment: 0, logistics: 0, admin: 0 };
  let total = 0;
  expenses.forEach((e) => {
    if (cats[e.category] !== undefined) cats[e.category] += e.amount || 0;
    total += e.amount || 0;
  });
  await Stage.findOneAndUpdate(
    { _id: stageId, tenantId },
    {
      'budget.actual':    total,
      'budget.materials': cats.materials,
      'budget.labor':     cats.labor,
      'budget.equipment': cats.equipment,
      'budget.logistics': cats.logistics,
      'budget.admin':     cats.admin,
    }
  );
}

async function issueFromWarehouse({ tenantId, materialId, warehouseId, qty, stageId, projectId, description, user }) {
  const qtyN = Number(qty);
  if (!Number.isFinite(qtyN) || qtyN <= 0) {
    throw new Error('Миқдор 0 дан катта бўлсин');
  }

  // Atomic conditional decrement (same oversell guard as custody issue).
  const stock = await WarehouseStock.findOneAndUpdate(
    {
      tenantId, materialId, warehouseId, isActive: { $ne: false },
      currentStock: { $gte: qtyN },
    },
    {
      $inc: { currentStock: -qtyN, totalIssued: qtyN },
      $set: { lastMovementAt: new Date(), updatedBy: user._id, isActive: true },
    },
    { new: false },
  );
  if (!stock) {
    const existing = await WarehouseStock.findOne({
      tenantId, materialId, warehouseId, isActive: { $ne: false },
    }).select('currentStock unit name');
    if (!existing) throw new Error('Материал склад запасида топилмади');
    throw new Error(
      `Склад запаси етарли эмас: мавжуд ${existing.currentStock} ${existing.unit}, сўралган ${qtyN}`,
    );
  }

  const stockBefore = stock.currentStock;
  const stockAfter = stockBefore - qtyN;

  let consumption;
  let movement;
  try {
    await costing.ensureOpeningLayer({
      tenantId,
      warehouseId,
      materialId,
      openingQty: stockBefore,
      openingCost: stock.currentCost,
      userId: user._id,
    });
    consumption = await costing.consumeFIFO({
      tenantId,
      warehouseId,
      materialId,
      qty: qtyN,
      fallbackUnitCost: stock.currentCost,
      context: 'stage-expense',
    });
    await costing.recalcStockCost({ tenantId, warehouseId, materialId });
    await syncMaterialAggregate(tenantId, materialId);

    const mat = await Material.findById(materialId).select('name sku unit category brand manufacturer');

    const lastPurchase = await Purchase.findOne({
      tenantId,
      'items.materialId': materialId,
      type: 'receipt',
      status: 'received',
    }).sort({ date: -1 }).select('supplierId supplierName').lean();

    movement = await StockMovement.create({
      tenantId,
      materialId,
      warehouseId,
      type:       'issue',
      quantity:   qtyN,
      unitCost:   consumption.avgUnitCost,
      totalCost:  consumption.totalCost,
      stockBefore,
      stockAfter,
      projectId,
      stageId,
      actionLabel: 'Смета харажати',
      actorRole:   user.role,
      notes:       description,
      materialSnapshot: {
        name:         mat?.name,
        sku:          mat?.sku,
        unit:         mat?.unit,
        category:     mat?.category,
        brand:        mat?.brand,
        manufacturer: mat?.manufacturer,
      },
      approvedBy: user._id,
      approvedAt: new Date(),
      createdBy:  user._id,
      status:     'approved',
    });

    return {
      movement, stockBefore, stockAfter,
      avgUnitCost: consumption.avgUnitCost,
      totalCost: consumption.totalCost,
      manufacturer: mat?.manufacturer || mat?.brand || '',
      supplierId:   lastPurchase?.supplierId || null,
      supplierName: lastPurchase?.supplierName || '',
    };
  } catch (e) {
    await WarehouseStock.updateOne(
      { _id: stock._id },
      { $inc: { currentStock: qtyN, totalIssued: -qtyN } },
    );
    if (consumption) await costing.revertConsumption(consumption.consumed);
    // Heal layer gap + Material cache (sync ran mid-try and would otherwise
    // leave Material.currentStock at 0 while WarehouseStock was restored).
    await costing.ensureOpeningLayer({
      tenantId,
      warehouseId,
      materialId,
      openingQty: stockBefore,
      openingCost: stock.currentCost,
      userId: user._id,
    });
    await costing.recalcStockCost({ tenantId, warehouseId, materialId });
    if (movement) await StockMovement.deleteOne({ _id: movement._id });
    await syncMaterialAggregate(tenantId, materialId);
    throw e;
  }
}

async function reverseStockIssue({ tenantId, stockMovementId, userId }) {
  if (!stockMovementId) return;
  const movement = await StockMovement.findOne({ _id: stockMovementId, tenantId, type: 'issue' });
  if (!movement) return;

  const qty = movement.quantity || 0;
  const stock = await WarehouseStock.findOne({
    tenantId,
    materialId: movement.materialId,
    warehouseId: movement.warehouseId,
  });
  if (stock) {
    await WarehouseStock.updateOne(
      { _id: stock._id },
      {
        $inc: { currentStock: qty, totalIssued: -qty },
        $set: { lastMovementAt: new Date(), updatedBy: userId },
      },
    );

    // Restore a cost layer at the issued blended cost (segments are not stored).
    await costing.ensureOpeningLayer({
      tenantId,
      warehouseId: movement.warehouseId,
      materialId: movement.materialId,
      openingQty: stock.currentStock,
      openingCost: stock.currentCost,
      userId,
    });
    await costing.addLayer({
      tenantId,
      warehouseId: movement.warehouseId,
      materialId: movement.materialId,
      qty,
      unitCost: movement.unitCost || 0,
      movementId: movement._id,
      userId,
    });
    await costing.recalcStockCost({
      tenantId,
      warehouseId: movement.warehouseId,
      materialId: movement.materialId,
    });

    await syncMaterialAggregate(tenantId, movement.materialId);
  }

  await StockMovement.findByIdAndDelete(stockMovementId);
}

router.get('/dashboard', async (req, res, next) => {
  try {

    let dateFrom, dateTo;
    if (req.query.dateFrom) {
      dateFrom = new Date(req.query.dateFrom);
      dateFrom.setHours(0, 0, 0, 0);
    } else {
      const days = Math.min(365, Math.max(1, parseInt(req.query.days) || 30));
      dateFrom = new Date();
      dateFrom.setDate(dateFrom.getDate() - days + 1);
      dateFrom.setHours(0, 0, 0, 0);
    }
    if (req.query.dateTo) {
      dateTo = new Date(req.query.dateTo);
      dateTo.setHours(23, 59, 59, 999);
    } else {
      dateTo = new Date();
      dateTo.setHours(23, 59, 59, 999);
    }
    const days = Math.round((dateTo - dateFrom) / 86400000) + 1;

    const expenses = await StageExpense.find({
      tenantId: req.tenantId,
      date: { $gte: dateFrom, $lte: dateTo },
    }).lean();

    const allExpenses = await StageExpense.find({ tenantId: req.tenantId }).lean();

    const stages = await Stage.find({ tenantId: req.tenantId })
      .populate('projectId', 'name')
      .lean();

    const totalPlanned = stages.reduce((s, st) => s + (st.budget?.planned || 0), 0);
    const periodActual = expenses.reduce((s, e) => s + (e.amount || 0), 0);
    const allTimeActual = allExpenses.reduce((s, e) => s + (e.amount || 0), 0);

    const byCat = Object.fromEntries(CATS_LIST.map(c => [c, 0]));
    expenses.forEach(e => { if (byCat[e.category] !== undefined) byCat[e.category] += e.amount || 0; });
    const byCategory = CATS_LIST
      .map(cat => ({ category: cat, amount: byCat[cat] }))
      .filter(c => c.amount > 0);

    const dailyMap = {};
    expenses.forEach(e => {
      const dk = new Date(e.date).toISOString().slice(0, 10);
      if (!dailyMap[dk]) dailyMap[dk] = { date: dk, total: 0, materials: 0, labor: 0, equipment: 0, logistics: 0, admin: 0, other: 0 };
      dailyMap[dk][e.category] = (dailyMap[dk][e.category] || 0) + (e.amount || 0);
      dailyMap[dk].total += e.amount || 0;
    });

    const dailySeries = [];
    let cumulative = 0;
    for (let i = 0; i < days; i++) {
      const d = new Date(dateFrom);
      d.setDate(d.getDate() + i);
      const dk = d.toISOString().slice(0, 10);
      const day = dailyMap[dk] || { date: dk, total: 0, materials: 0, labor: 0, equipment: 0, logistics: 0, admin: 0, other: 0 };
      cumulative += day.total;
      dailySeries.push({ ...day, cumulative });
    }

    const dailyPlannedAvg = totalPlanned > 0 ? +(totalPlanned / days).toFixed(0) : 0;

    const stageExpMap = {};
    allExpenses.forEach(e => {
      const sid = String(e.stageId);
      stageExpMap[sid] = (stageExpMap[sid] || 0) + (e.amount || 0);
    });
    const topStages = stages
      .map(st => ({
        stageName:   st.name,
        projectName: typeof st.projectId === 'object' ? (st.projectId?.name || '—') : '—',
        planned:     st.budget?.planned  || 0,
        actual:      stageExpMap[String(st._id)] || 0,
        smetaStatus: st.smetaStatus || 'draft',
      }))
      .filter(s => s.planned > 0 || s.actual > 0)
      .map(s => ({ ...s, variance: s.actual - s.planned }))
      .sort((a, b) => b.actual - a.actual)
      .slice(0, 6);

    return success(res, {
      period: days,
      totalPlanned,
      periodActual,
      allTimeActual,
      totalVariance: allTimeActual - totalPlanned,
      pct: totalPlanned > 0 ? Math.round((allTimeActual / totalPlanned) * 100) : 0,
      remaining: Math.max(0, totalPlanned - allTimeActual),
      byCategory,
      dailySeries,
      dailyPlannedAvg,
      topStages,
    });
  } catch (err) { next(err); }
});

router.get('/stock', async (req, res, next) => {
  try {
    const stocks = await WarehouseStock.find({
      tenantId: req.tenantId,
      isActive: { $ne: false },
      currentStock: { $gt: 0 },
    })
      .populate('warehouseId', 'name')
      .sort({ name: 1 })
      .lean();

    const result = stocks.map((s) => ({

      materialId:       s.materialId.toString(),
      warehouseId:      s.warehouseId?._id?.toString() || s.warehouseId?.toString(),
      warehouseName:    s.warehouseId?.name || 'Склад',
      name:             s.name,
      sku:              s.sku,
      unit:             s.unit,
      category:         s.category,
      brand:            s.brand || '',
      manufacturer:     s.manufacturer || s.brand || '',
      currentStock:     s.currentStock,
      currentCost:      s.currentCost,
      lastPurchasePrice: s.lastPurchasePrice,
    }));

    return success(res, stripPricesForUser(req.user, result, 'material'));
  } catch (err) { next(err); }
});

router.get('/', async (req, res, next) => {
  try {
    const { stageId, projectId, dateFrom, dateTo, page = 1, limit = 500 } = req.query;
    const filter = { tenantId: req.tenantId };
    if (stageId)   filter.stageId   = stageId;
    if (projectId) filter.projectId = projectId;
    if (dateFrom || dateTo) {
      filter.date = {};
      if (dateFrom) filter.date.$gte = new Date(dateFrom);
      if (dateTo)   filter.date.$lte = new Date(dateTo + 'T23:59:59.999Z');
    }
    const [data, total] = await Promise.all([
      StageExpense.find(filter)
        .populate('createdBy',   'firstName lastName role')
        .populate('materialId',  'name unit')
        .populate('warehouseId', 'name')
        .populate('stageId',     'name')
        .populate('supplierId',  'name contactPerson phone')
        .sort({ date: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(Number(limit)),
      StageExpense.countDocuments(filter),
    ]);
    return paginated(res, data, total, page, limit);
  } catch (err) { next(err); }
});

router.post('/batch', authorize('admin', 'super_admin', 'foreman'), async (req, res, next) => {
  try {
    const { stageId, projectId, date, items } = req.body;
    if (!stageId) return error(res, 'stageId is required', 400);
    if (!Array.isArray(items) || !items.length) return error(res, 'items array is required', 400);
    if (items.some((item) => item.category === 'labor')) {
      return error(res, LABOR_FROM_NARYAD_ONLY, 400);
    }

    const expDate = date ? new Date(date) : new Date();

    for (const item of items) {
      if (item.category === 'materials' && item.materialId && item.warehouseId) {
        const stock = await WarehouseStock.findOne({
          tenantId: req.tenantId,
          materialId: item.materialId,
          warehouseId: item.warehouseId,
          isActive: { $ne: false },
        });
        if (!stock) return error(res, `Материал склад запасида топилмади: ${item.description || item.materialId}`, 400);
        const qty = Number(item.qty) || 1;
        if (stock.currentStock < qty) {
          return error(res, `Склад запаси етарли эмас "${item.description}": мавжуд ${stock.currentStock} ${stock.unit}, сўралган ${qty}`, 400);
        }
      }
    }

    const batchAmount = items.reduce((s, it) => {
      const qty = Number(it.qty) || 1;
      const price = Number(it.unitPrice) || 0;
      const amount = Number(it.amount) || (qty * price);
      return (it.description?.trim() && amount > 0) ? s + amount : s;
    }, 0);
    const limitMsg = await checkFloorLimit({ tenantId: req.tenantId, stageId, addAmount: batchAmount, user: req.user });
    if (limitMsg) return error(res, limitMsg, 403);

    const created = [];
    const stageDoc = await Stage.findOne({ _id: stageId, tenantId: req.tenantId }).select('smetaItems').lean();
    if (!stageDoc) return notFound(res, 'Stage not found');

    for (const item of items) {
      const qty = Number(item.qty) || 1;
      let price = Number(item.unitPrice) || 0;
      let amount = Number(item.amount) || (qty * price);
      if (!item.description?.trim()) continue;

      let stockMovementId, stockBefore, stockAfter;

      let manufacturer = '', supplierId, supplierName = '';
      if (item.category === 'materials' && item.materialId && item.warehouseId) {
        try {
          const result = await issueFromWarehouse({
            tenantId:    req.tenantId,
            materialId:  item.materialId,
            warehouseId: item.warehouseId,
            qty,
            stageId,
            projectId,
            description: item.description,
            user:        req.user,
          });
          stockMovementId = result.movement._id;
          stockBefore     = result.stockBefore;
          stockAfter      = result.stockAfter;
          manufacturer    = result.manufacturer;
          supplierId      = result.supplierId;
          supplierName    = result.supplierName;
          if (!canViewProductPrices(req.user) || !(price > 0)) {
            price = Number(result.avgUnitCost) || 0;
            amount = Number(result.totalCost) || (qty * price);
          }
        } catch (e) {
          return error(res, e.message, 400);
        }
      }

      if (!(amount > 0)) continue;

      let smetaItemId;
      try {
        smetaItemId = resolveSmetaItemId(stageDoc, {
          smetaItemId: item.smetaItemId,
          materialId: item.materialId,
          category: item.category,
        });
      } catch (e) {
        if (e.status) return error(res, e.message, e.status);
        throw e;
      }

      const exp = await StageExpense.create({
        tenantId:        req.tenantId,
        stageId,
        projectId:       projectId || undefined,
        date:            expDate,
        category:        item.category || 'other',
        description:     item.description.trim(),
        unit:            item.unit || '',
        qty,
        unitPrice:       price,
        amount,
        notes:           item.notes || '',
        materialId:      item.materialId || undefined,
        warehouseId:     item.warehouseId || undefined,
        stockMovementId: stockMovementId || undefined,
        stockBefore,
        stockAfter,
        manufacturer,
        supplierId:      supplierId || undefined,
        supplierName,
        smetaItemId:     smetaItemId || undefined,
        createdBy:       req.user._id,
      });
      created.push(exp);
    }

    await syncStageBudgetFromExpenses(stageId, req.tenantId);
    return res.status(201).json({ success: true, data: created, count: created.length });
  } catch (err) { next(err); }
});

router.post('/', authorize('admin', 'super_admin', 'foreman'), async (req, res, next) => {
  try {
    const { stageId, projectId, date, category, description, unit, qty, unitPrice, amount, notes, materialId, warehouseId, smetaItemId: bodySmetaItemId } = req.body;
    if (!stageId) return error(res, 'stageId is required', 400);
    if (category === 'labor') return error(res, LABOR_FROM_NARYAD_ONLY, 400);

    const qtyN = Number(qty) || 1;
    let priceN = Number(unitPrice) || 0;
    let amtN = Number(amount) || (qtyN * priceN);

    let stockMovementId, stockBefore, stockAfter, manufacturer = '', supplierId, supplierName = '';
    if (category === 'materials' && materialId && warehouseId) {
      try {
        const result = await issueFromWarehouse({
          tenantId: req.tenantId, materialId, warehouseId, qty: qtyN,
          stageId, projectId, description, user: req.user,
        });
        stockMovementId = result.movement._id;
        stockBefore     = result.stockBefore;
        stockAfter      = result.stockAfter;
        manufacturer    = result.manufacturer;
        supplierId      = result.supplierId;
        supplierName    = result.supplierName;
        // Foreman/usta (and empty form price): lock expense to FIFO warehouse cost.
        if (!canViewProductPrices(req.user) || !(priceN > 0)) {
          priceN = Number(result.avgUnitCost) || 0;
          amtN = Number(result.totalCost) || (qtyN * priceN);
        }
      } catch (e) {
        return error(res, e.message, 400);
      }
    }

    if (!(amtN > 0)) {
      return error(res, 'Сумма 0 дан катта бўлиши керак (нархни киритинг)', 400);
    }

    const limitMsg = await checkFloorLimit({
      tenantId: req.tenantId,
      stageId,
      addAmount: amtN,
      user: req.user,
      materialId: materialId || null,
      materialName: description || null,
    });
    if (limitMsg) return error(res, limitMsg, 403);

    const stageDoc = await Stage.findOne({ _id: stageId, tenantId: req.tenantId }).select('smetaItems').lean();
    if (!stageDoc) return notFound(res, 'Stage not found');
    let smetaItemId;
    try {
      smetaItemId = resolveSmetaItemId(stageDoc, {
        smetaItemId: bodySmetaItemId,
        materialId,
        category,
      });
    } catch (e) {
      if (e.status) return error(res, e.message, e.status);
      throw e;
    }

    const expense = await StageExpense.create({
      tenantId: req.tenantId, stageId, projectId: projectId || undefined,
      date: date ? new Date(date) : new Date(),
      category: category || 'other', description, unit: unit || '',
      qty: qtyN, unitPrice: priceN, amount: amtN, notes: notes || '',
      materialId: materialId || undefined, warehouseId: warehouseId || undefined,
      stockMovementId: stockMovementId || undefined, stockBefore, stockAfter,
      manufacturer, supplierId: supplierId || undefined, supplierName,
      smetaItemId: smetaItemId || undefined,
      createdBy: req.user._id,
    });
    await syncStageBudgetFromExpenses(stageId, req.tenantId);
    await expense.populate('createdBy', 'firstName lastName role');
    return created(res, expense);
  } catch (err) { next(err); }
});

router.put('/:id', authorize('admin', 'super_admin', 'foreman'), async (req, res, next) => {
  try {
    const locked = await StageExpense.findOne({ _id: req.params.id, tenantId: req.tenantId }).select('naryadCellId').lean();
    if (locked?.naryadCellId && (req.body.qty != null || req.body.unitPrice != null || req.body.amount != null || req.body.category)) {
      return error(res, 'Наряд меҳнатини шу ердан ўзгартириб бўлмайди', 409);
    }

    const { description, notes, date, qty, unitPrice, amount, unit, smetaItemId } = req.body;
    const update = {};
    if (description !== undefined) update.description = description;
    if (notes       !== undefined) update.notes       = notes;
    if (date        !== undefined) update.date        = new Date(date);
    if (unit        !== undefined) update.unit        = unit;
    if (qty         !== undefined) update.qty         = Number(qty);
    if (unitPrice   !== undefined) update.unitPrice   = Number(unitPrice);
    if (amount      !== undefined) update.amount      = Number(amount);
    else if (update.qty != null || update.unitPrice != null) {
      const existing = await StageExpense.findOne({ _id: req.params.id, tenantId: req.tenantId });
      if (existing) {
        update.amount = (update.qty ?? existing.qty) * (update.unitPrice ?? existing.unitPrice);
      }
    }

    if (smetaItemId !== undefined) {
      if (!smetaItemId) update.smetaItemId = null;
      else {
        const existing = await StageExpense.findOne({ _id: req.params.id, tenantId: req.tenantId }).select('stageId').lean();
        const stageDoc = existing
          ? await Stage.findOne({ _id: existing.stageId, tenantId: req.tenantId }).select('smetaItems').lean()
          : null;
        try {
          update.smetaItemId = resolveSmetaItemId(stageDoc, { smetaItemId });
        } catch (e) {
          if (e.status) return error(res, e.message, e.status);
          throw e;
        }
      }
    }

    if (update.amount !== undefined) {
      const existing = await StageExpense.findOne({ _id: req.params.id, tenantId: req.tenantId }).select('amount stageId').lean();
      if (existing) {
        const delta = Number(update.amount) - (existing.amount || 0);
        if (delta > 0) {
          const limitMsg = await checkFloorLimit({ tenantId: req.tenantId, stageId: existing.stageId, addAmount: delta, user: req.user });
          if (limitMsg) return error(res, limitMsg, 403);
        }
      }
    }

    const expense = await StageExpense.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      update,
      { new: true }
    ).populate('createdBy', 'firstName lastName role');

    if (!expense) return notFound(res);
    await syncStageBudgetFromExpenses(expense.stageId, req.tenantId);
    return success(res, expense);
  } catch (err) { next(err); }
});

router.delete('/:id', authorize('admin', 'super_admin', 'foreman'), async (req, res, next) => {
  try {
    const existing = await StageExpense.findOne({ _id: req.params.id, tenantId: req.tenantId }).select('naryadCellId').lean();
    if (existing?.naryadCellId) return error(res, 'Наряд меҳнатини шу ердан ўчириб бўлмайди', 409);

    const expense = await StageExpense.findOneAndDelete({ _id: req.params.id, tenantId: req.tenantId });
    if (!expense) return notFound(res);

    if (expense.stockMovementId) {
      await reverseStockIssue({ tenantId: req.tenantId, stockMovementId: expense.stockMovementId, userId: req.user._id });
    }

    await syncStageBudgetFromExpenses(expense.stageId, req.tenantId);
    return success(res, null, 'Deleted');
  } catch (err) { next(err); }
});

module.exports = router;
