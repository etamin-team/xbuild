const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const { authenticate, authorize } = require('../middleware/auth');
const HrmSalesRecord = require('../models/HrmSalesRecord');
const HrmEmployee = require('../models/HrmEmployee');
const HrmSaleCategory = require('../models/HrmSaleCategory');
const Sale = require('../models/Sale');
const { success, created, paginated, notFound } = require('../utils/response');

router.use(authenticate);
router.use(authorize('admin', 'super_admin'));

router.get('/', async (req, res, next) => {
  try {
    const { period, employeeId, categoryId, status, page = 1, limit = 50 } = req.query;
    const filter = { tenantId: req.tenantId };

    if (period) {
      const [y, m] = period.split('-').map(Number);
      filter.date = { $gte: new Date(y, m - 1, 1), $lt: new Date(y, m, 1) };
    }
    if (employeeId) filter.employeeId = employeeId;
    if (categoryId) filter.categoryId = categoryId;
    if (status) filter.status = status;
    else filter.status = { $ne: 'cancelled' };

    const [data, total] = await Promise.all([
      HrmSalesRecord.find(filter)
        .populate('employeeId', 'firstName lastName employeeCode position departmentId')
        .populate('categoryId', 'name color unit')
        .sort({ date: -1 })
        .skip((page - 1) * limit)
        .limit(Number(limit))
        .lean(),
      HrmSalesRecord.countDocuments(filter),
    ]);
    return paginated(res, data, total, page, limit);
  } catch (err) { next(err); }
});

router.get('/stats', async (req, res, next) => {
  try {
    const { period } = req.query;
    const tenantId = req.tenantId;
    const [y, m] = period
      ? period.split('-').map(Number)
      : [new Date().getFullYear(), new Date().getMonth() + 1];

    const from = new Date(y, m - 1, 1);
    const to   = new Date(y, m, 1);

    const agg = await HrmSalesRecord.aggregate([
      {
        $match: {
          tenantId,
          date: { $gte: from, $lt: to },
          status: { $ne: 'cancelled' },
        },
      },
      {
        $group: {
          _id: { employeeId: '$employeeId', categoryId: '$categoryId' },
          totalAmount: { $sum: '$amount' },
          totalCount:  { $sum: '$count' },
        },
      },
    ]);

    return success(res, { period: `${y}-${String(m).padStart(2, '0')}`, stats: agg });
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    const record = new HrmSalesRecord({
      ...req.body,
      tenantId:   req.tenantId,
      sourceType: 'manual',
      createdBy:  req.user._id,
    });
    await record.save();
    const populated = await HrmSalesRecord.findById(record._id)
      .populate('employeeId', 'firstName lastName employeeCode')
      .populate('categoryId', 'name color unit')
      .lean();
    return created(res, populated);
  } catch (err) { next(err); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const record = await HrmSalesRecord.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      req.body,
      { new: true },
    )
      .populate('employeeId', 'firstName lastName employeeCode')
      .populate('categoryId', 'name color unit');
    if (!record) return notFound(res);
    return success(res, record);
  } catch (err) { next(err); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const record = await HrmSalesRecord.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { status: 'cancelled' },
      { new: true },
    );
    if (!record) return notFound(res);
    return success(res, null, 'Ёзув бекор қилинди');
  } catch (err) { next(err); }
});

router.post('/sync-apartments', async (req, res, next) => {
  try {
    const period = req.body.period || req.query.period;
    if (!period) return res.status(400).json({ success: false, message: 'period required (YYYY-MM)' });

    const [y, m] = period.split('-').map(Number);
    const from = new Date(y, m - 1, 1);
    const to   = new Date(y, m, 1);
    const tenantId = req.tenantId;

    let aptCat = await HrmSaleCategory.findOne({ tenantId, code: 'APARTMENT' });
    if (!aptCat) {
      aptCat = await HrmSaleCategory.create({
        tenantId,
        name: 'Квартира сотиш',
        code: 'APARTMENT',
        unit: 'amount',
        color: '#8b5cf6',
        createdBy: req.user._id,
      });
    }

    const employees = await HrmEmployee.find({
      tenantId,
      userId: { $ne: null },
      status: { $in: ['active', 'probation'] },
    }).lean();

    const userIdToEmpId = {};
    employees.forEach(e => { userIdToEmpId[e.userId.toString()] = e._id; });

    const sales = await Sale.find({
      tenantId,
      saleDate: { $gte: from, $lt: to },
      status: { $ne: 'cancelled' },
      salesManagerId: { $in: Object.keys(userIdToEmpId).map(id => new mongoose.Types.ObjectId(id)) },
    })
      .populate('clientId', 'fullName')
      .lean();

    const existingSourceIds = await HrmSalesRecord.find({
      tenantId,
      sourceType: 'apartment_sale',
      sourceId: { $in: sales.map(s => s._id) },
    }).distinct('sourceId');
    const existingSet = new Set(existingSourceIds.map(id => id.toString()));

    const toCreate = [];
    for (const sale of sales) {
      if (existingSet.has(sale._id.toString())) continue;
      const empId = userIdToEmpId[sale.salesManagerId?.toString()];
      if (!empId) continue;
      toCreate.push({
        tenantId,
        employeeId:  empId,
        categoryId:  aptCat._id,
        date:        sale.saleDate,
        amount:      sale.totalPrice || 0,
        count:       1,
        description: `Квартира сотиш #${sale.contractNumber || '—'}`,
        clientName:  sale.clientId?.fullName || '',
        sourceType:  'apartment_sale',
        sourceId:    sale._id,
        status:      'confirmed',
        createdBy:   req.user._id,
      });
    }

    if (toCreate.length > 0) {
      await HrmSalesRecord.insertMany(toCreate);
    }

    return success(res, { synced: toCreate.length, skipped: sales.length - toCreate.length }, `${toCreate.length} та сотиш синхронлашди`);
  } catch (err) { next(err); }
});

module.exports = router;
