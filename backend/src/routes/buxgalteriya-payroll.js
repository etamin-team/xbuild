const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const {
  requireBuxgalteriyaRead,
  requireBuxgalteriyaWrite,
} = require('../middleware/buxgalteriya');
const BuxgalteriyaPayroll = require('../models/BuxgalteriyaPayroll');
const HrmEmployee = require('../models/HrmEmployee');
require('../models/WorkJournalCell');
require('../models/WorkType');
require('../models/Apartment');
const { success, created, notFound, paginated } = require('../utils/response');

router.use(authenticate, requireBuxgalteriyaRead);

function buildFilter(req) {
  const { period, status, employeeId, search, dateFrom, dateTo } = req.query;
  const filter = { tenantId: req.tenantId };
  if (period) filter.period = period;
  if (status) filter.status = status;
  if (employeeId) filter.employeeId = employeeId;
  if (dateFrom || dateTo) {
    filter.paymentDate = {};
    if (dateFrom) filter.paymentDate.$gte = new Date(dateFrom);
    if (dateTo)   filter.paymentDate.$lte = new Date(dateTo);
  }
  if (search) {
    const regex = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ employeeName: regex }, { notes: regex }];
  }
  return filter;
}

router.get('/', async (req, res, next) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const filter = buildFilter(req);
    const [data, total] = await Promise.all([
      BuxgalteriyaPayroll.find(filter)
        .populate('employeeId', 'firstName lastName employeeCode position')
        .populate({
          path: 'naryadCellId',
          select: 'naryadQty naryadUnit workTypeId apartmentId',
          populate: [
            { path: 'workTypeId', select: 'name unit' },
            { path: 'apartmentId', select: 'number floor' },
          ],
        })
        .sort({ paymentDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(Number(limit)),
      BuxgalteriyaPayroll.countDocuments(filter),
    ]);
    return paginated(res, data, total, page, limit);
  } catch (err) { next(err); }
});

router.get('/summary', async (req, res, next) => {
  try {
    const tenantId = req.tenantId;
    const now = new Date();
    const currentPeriod = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const [byStatus, totals] = await Promise.all([
      BuxgalteriyaPayroll.aggregate([
        { $match: { tenantId, period: currentPeriod } },
        { $group: { _id: '$status', count: { $sum: 1 }, total: { $sum: '$amount' } } },
      ]),
      BuxgalteriyaPayroll.aggregate([
        { $match: { tenantId } },
        { $group: { _id: '$currency', total: { $sum: '$amount' } } },
      ]),
    ]);

    const summary = {
      thisMonth: currentPeriod,
      thisMonthTotal: 0,
      paidCount: 0,
      plannedCount: 0,
      byCurrency: {},
      lastRun: null,
    };
    byStatus.forEach(row => {
      if (row._id === 'paid') {
        summary.thisMonthTotal = row.total;
        summary.paidCount = row.count;
      } else if (row._id === 'planned') {
        summary.plannedCount = row.count;
      }
    });
    totals.forEach(row => { summary.byCurrency[row._id] = row.total; });

    const last = await BuxgalteriyaPayroll.findOne({ tenantId })
      .sort({ paymentDate: -1, createdAt: -1 })
      .select('paymentDate period status')
      .lean();
    if (last) summary.lastRun = { paymentDate: last.paymentDate, period: last.period, status: last.status };

    return success(res, summary);
  } catch (err) { next(err); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const record = await BuxgalteriyaPayroll.findOne({ _id: req.params.id, tenantId: req.tenantId })
      .populate('employeeId', 'firstName lastName employeeCode position');
    if (!record) return notFound(res);
    return success(res, record);
  } catch (err) { next(err); }
});

router.post('/', requireBuxgalteriyaWrite, async (req, res, next) => {
  try {
    const body = { ...req.body, tenantId: req.tenantId };
    if (body.employeeId) {
      const employee = await HrmEmployee.findOne({ _id: body.employeeId, tenantId: req.tenantId }).select('firstName lastName');
      if (!employee) return res.status(400).json({ success: false, message: 'Employee not found' });
      body.employeeName = `${employee.firstName || ''} ${employee.lastName || ''}`.trim();
    }
    if (!body.period && body.paymentDate) {
      const d = new Date(body.paymentDate);
      body.period = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    }
    if (body.status === 'paid' && !body.paidAt) {
      body.paidAt = body.paymentDate || new Date();
    }
    if (body.amount == null || Number(body.amount) <= 0) {
      return res.status(400).json({ success: false, message: 'Amount must be greater than zero' });
    }
    if (!body.paymentDate) {
      return res.status(400).json({ success: false, message: 'Payment date is required' });
    }
    const record = await BuxgalteriyaPayroll.create({ ...body, createdBy: req.user._id });
    return created(res, record);
  } catch (err) { next(err); }
});

router.put('/:id', requireBuxgalteriyaWrite, async (req, res, next) => {
  try {
    const existing = await BuxgalteriyaPayroll.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!existing) return notFound(res);

    const body = { ...req.body };
    if (body.employeeId) {
      const employee = await HrmEmployee.findOne({ _id: body.employeeId, tenantId: req.tenantId }).select('firstName lastName');
      if (employee) body.employeeName = `${employee.firstName || ''} ${employee.lastName || ''}`.trim();
    }
    if (body.paymentDate && !body.period) {
      const d = new Date(body.paymentDate);
      body.period = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    }
    if (body.status === 'paid' && !body.paidAt) {
      body.paidAt = body.paymentDate || existing.paidAt || new Date();
    }
    Object.assign(existing, body);
    await existing.save();
    return success(res, existing, 'Updated');
  } catch (err) { next(err); }
});

router.post('/:id/mark-paid', requireBuxgalteriyaWrite, async (req, res, next) => {
  try {
    const existing = await BuxgalteriyaPayroll.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!existing) return notFound(res);
    existing.status = 'paid';
    existing.paidAt = existing.paidAt || existing.paymentDate || new Date();
    if (!existing.paymentDate) existing.paymentDate = existing.paidAt;
    const body = req.body || {};
    if (body.paymentDate) existing.paymentDate = body.paymentDate;
    if (body.paymentMethod) existing.paymentMethod = body.paymentMethod;
    await existing.save();
    return success(res, existing.toObject(), 'Paid');
  } catch (err) { next(err); }
});

router.delete('/:id', requireBuxgalteriyaWrite, async (req, res, next) => {
  try {
    const record = await BuxgalteriyaPayroll.findOneAndDelete({ _id: req.params.id, tenantId: req.tenantId });
    if (!record) return notFound(res);
    return success(res, null, 'Deleted');
  } catch (err) { next(err); }
});

module.exports = router;
