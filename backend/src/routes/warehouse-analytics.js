const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const { authenticate, checkPermission } = require('../middleware/auth');
const Material = require('../models/Material');
const WarehouseStock = require('../models/WarehouseStock');
const StockMovement = require('../models/StockMovement');
const Warehouse = require('../models/Warehouse');
const { success, error } = require('../utils/response');
const { stripPricesForUser } = require('../utils/priceVisibility');
const { stockTotalsByMaterialIds } = require('../utils/materialStock');

router.use(authenticate);

router.get('/dashboard', checkPermission('warehouse', 'view'), async (req, res, next) => {
  try {
    const [
      totalStockValue,
      totalItems,
      lowStockCount,
      warehouseCount,
      recentMovements,
      topByValue,
    ] = await Promise.all([

      WarehouseStock.aggregate([
        { $match: { tenantId: req.tenantId, isActive: { $ne: false } } },
        { $group: { _id: null, total: { $sum: { $multiply: ['$currentStock', '$currentCost'] } } } },
      ]),

      WarehouseStock.countDocuments({ tenantId: req.tenantId, isActive: { $ne: false }, currentStock: { $gt: 0 } }),

      WarehouseStock.countDocuments({
        tenantId: req.tenantId,
        isActive: { $ne: false },
        minStock: { $gt: 0 },
        $expr: { $lte: ['$currentStock', '$minStock'] },
      }),

      Warehouse.countDocuments({ tenantId: req.tenantId, isActive: true }),

      StockMovement.find({ tenantId: req.tenantId })
        .populate('materialId', 'name unit')
        .populate('warehouseId', 'name')
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),

      WarehouseStock.find({ tenantId: req.tenantId, isActive: { $ne: false }, currentStock: { $gt: 0 } })
        .lean()
        .then(items => items
          .map(i => ({ ...i, stockValue: i.currentStock * i.currentCost }))
          .sort((a, b) => b.stockValue - a.stockValue)
          .slice(0, 10)
        ),
    ]);

    const byCategory = await WarehouseStock.aggregate([
      { $match: { tenantId: req.tenantId, isActive: { $ne: false }, currentStock: { $gt: 0 } } },
      {
        $group: {
          _id: '$category',
          totalValue: { $sum: { $multiply: ['$currentStock', '$currentCost'] } },
          count: { $sum: 1 },
          totalQty: { $sum: '$currentStock' },
        },
      },
      { $sort: { totalValue: -1 } },
      { $limit: 8 },
    ]);

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const movementsByDay = await StockMovement.aggregate([
      {
        $match: {
          tenantId: req.tenantId,
          createdAt: { $gte: thirtyDaysAgo },
          type: { $in: ['receipt', 'issue'] },
        },
      },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            type: '$type',
          },
          totalCost: { $sum: '$totalCost' },
          totalQty: { $sum: '$quantity' },
        },
      },
      { $sort: { '_id.date': 1 } },
    ]);

    const movementMap = {};
    for (const item of movementsByDay) {
      const d = item._id.date;
      if (!movementMap[d]) movementMap[d] = { date: d, receipt: 0, issue: 0 };
      movementMap[d][item._id.type] = item.totalCost;
    }
    const movementChart = Object.values(movementMap).sort((a, b) => a.date.localeCompare(b.date));

    return success(res, stripPricesForUser(req.user, {
      summary: {
        totalValue: totalStockValue[0]?.total || 0,
        totalItems,
        lowStockCount,
        warehouseCount,
      },
      topByValue,
      byCategory,
      movementChart,
      recentMovements,
    }, 'analytics'));
  } catch (err) { next(err); }
});

router.get('/price-history/:materialId', checkPermission('warehouse', 'view'), async (req, res, next) => {
  try {
    const { materialId } = req.params;
    const { limit = 50 } = req.query;

    const material = await Material.findOne({ _id: materialId, tenantId: req.tenantId });
    if (!material) return error(res, 'Material not found', 404);

    const receipts = await StockMovement.find({
      tenantId: req.tenantId,
      materialId,
      type: 'receipt',
      unitCost: { $gt: 0 },
    })
      .populate('supplierId', 'name')
      .select('unitCost createdAt supplierName supplierId warehouseId batchNumber')
      .populate('warehouseId', 'name')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .lean();

    const historyFromReceipts = receipts.reverse().map(r => ({
      date: r.createdAt,
      price: r.unitCost,
      supplierName: r.supplierName || r.supplierId?.name || 'Неизвестно',
      warehouse: r.warehouseId?.name,
      batchNumber: r.batchNumber,
      source: 'receipt',
    }));

    const historyFromCatalog = (material.priceHistory || []).map((h) => ({
      date: h.date,
      price: h.price,
      supplierName: 'Каталог',
      warehouse: null,
      batchNumber: null,
      source: 'catalog',
    }));

    const history = [...historyFromCatalog, ...historyFromReceipts]
      .filter((h) => Number(h.price) > 0 && h.date)
      .sort((a, b) => new Date(a.date) - new Date(b.date));

    let priceAlert = null;
    if (history.length >= 2) {
      const latest = history[history.length - 1].price;
      const previous = history[history.length - 2].price;
      const change = previous > 0 ? ((latest - previous) / previous) * 100 : 0;
      if (Math.abs(change) >= 10) {
        priceAlert = {
          type: change >= 0 ? 'increase' : 'decrease',
          percent: Math.abs(change).toFixed(1),
          from: previous,
          to: latest,
        };
      }
    }

    return success(res, stripPricesForUser(req.user, {
      material: { _id: material._id, name: material.name, unit: material.unit, category: material.category },
      history,
      priceAlert,
      currentPrice: material.lastPurchasePrice || 0,
    }, 'priceHistory'));
  } catch (err) { next(err); }
});

router.get('/consumption', checkPermission('warehouse', 'view'), async (req, res, next) => {
  try {
    const { days = 30, warehouseId } = req.query;
    const since = new Date();
    since.setDate(since.getDate() - parseInt(days));
    const periodDays = parseInt(days, 10) || 30;

    const matchFilter = {
      tenantId: req.tenantId,
      type: 'issue',
      createdAt: { $gte: since },
    };
    if (warehouseId && mongoose.Types.ObjectId.isValid(warehouseId)) {
      matchFilter.warehouseId = new mongoose.Types.ObjectId(String(warehouseId));
    }

    const consumption = await StockMovement.aggregate([
      { $match: matchFilter },
      {
        $group: {
          _id: '$materialId',
          totalIssued: { $sum: '$quantity' },
          totalValue: { $sum: '$totalCost' },
          issueCount: { $sum: 1 },
        },
      },
      { $sort: { totalIssued: -1 } },
      { $limit: 20 },
      {
        $lookup: {
          from: 'materials',
          localField: '_id',
          foreignField: '_id',
          as: 'material',
        },
      },
      { $unwind: '$material' },
      {
        $project: {
          name: '$material.name',
          unit: '$material.unit',
          category: '$material.category',
          totalIssued: 1,
          totalValue: 1,
          issueCount: 1,
          dailyAvg: { $divide: ['$totalIssued', periodDays] },
        },
      },
    ]);

    // Overlay live WarehouseStock qty (not Material.currentStock cache).
    let stockByMaterial = await stockTotalsByMaterialIds(
      req.tenantId,
      consumption.map((c) => c._id),
    );
    if (warehouseId && mongoose.Types.ObjectId.isValid(warehouseId)) {
      const whOid = new mongoose.Types.ObjectId(String(warehouseId));
      const rows = await WarehouseStock.aggregate([
        {
          $match: {
            tenantId: req.tenantId,
            warehouseId: whOid,
            materialId: { $in: consumption.map((c) => c._id) },
            isActive: { $ne: false },
          },
        },
        { $group: { _id: '$materialId', currentStock: { $sum: '$currentStock' } } },
      ]);
      stockByMaterial = new Map(rows.map((r) => [String(r._id), { currentStock: r.currentStock || 0 }]));
    }

    const forecast = consumption.map((item) => {
      const currentStock = stockByMaterial.get(String(item._id))?.currentStock || 0;
      const daysLeft = item.dailyAvg > 0 ? Math.floor(currentStock / item.dailyAvg) : null;
      return {
        ...item,
        currentStock,
        daysLeft,
        willRunOutSoon: daysLeft !== null && daysLeft <= 14,
      };
    });

    return success(res, {
      period: periodDays,
      items: stripPricesForUser(req.user, forecast, 'material'),
    });
  } catch (err) { next(err); }
});

router.get('/low-stock', checkPermission('warehouse', 'view'), async (req, res, next) => {
  try {
    const items = await WarehouseStock.find({
      tenantId: req.tenantId,
      isActive: { $ne: false },
      minStock: { $gt: 0 },
      $expr: { $lte: ['$currentStock', '$minStock'] },
    })
      .populate('warehouseId', 'name')
      .sort({ currentStock: 1 })
      .lean();

    const result = items.map(i => ({
      ...i,
      stockValue: i.currentStock * i.currentCost,
      deficit: Math.max(0, i.minStock - i.currentStock),
    }));

    return success(res, stripPricesForUser(req.user, result, 'material'));
  } catch (err) { next(err); }
});

module.exports = router;
