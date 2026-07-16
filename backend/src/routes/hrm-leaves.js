const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const HrmLeave = require('../models/HrmLeave');
const { success, created, paginated, notFound } = require('../utils/response');

router.use(authenticate);
router.use(authorize('admin', 'super_admin', 'supervisor'));

router.get('/stats', async (req, res, next) => {
  try {
    const { year } = req.query;
    const filter = { tenantId: req.tenantId };
    if (year) {
      const start = new Date(Number(year), 0, 1);
      const end   = new Date(Number(year) + 1, 0, 1);
      filter.startDate = { $gte: start, $lt: end };
    }
    const agg = await HrmLeave.aggregate([
      { $match: filter },
      { $group: { _id: '$status', count: { $sum: 1 }, totalDays: { $sum: '$days' } } },
    ]);
    const stats = { pending: 0, approved: 0, rejected: 0, cancelled: 0, totalDays: 0 };
    agg.forEach(g => {
      if (g._id in stats) stats[g._id] = g.count;
      stats.totalDays += g.totalDays || 0;
    });
    return success(res, stats);
  } catch (err) { next(err); }
});

router.get('/balance', async (req, res, next) => {
  try {
    const year = Number(req.query.year) || new Date().getFullYear();
    const start = new Date(year, 0, 1);
    const end   = new Date(year + 1, 0, 1);
    const filter = {
      tenantId: req.tenantId,
      status: 'approved',
      startDate: { $gte: start, $lt: end },
    };
    if (req.query.employeeId) filter.employeeId = req.query.employeeId;

    const ANNUAL_ALLOWANCE = 21;

    const agg = await HrmLeave.aggregate([
      { $match: filter },
      {
        $group: {
          _id: { employeeId: '$employeeId', type: '$type' },
          usedDays: { $sum: '$days' },
        },
      },
    ]);

    const map = {};
    agg.forEach(g => {
      const eid = String(g._id.employeeId);
      if (!map[eid]) map[eid] = { annual: 0, sick: 0, unpaid: 0, maternity: 0, paternity: 0, study: 0, other: 0 };
      map[eid][g._id.type] = (map[eid][g._id.type] || 0) + g.usedDays;
    });

    const result = Object.entries(map).map(([employeeId, used]) => ({
      employeeId,
      year,
      annualAllowance: ANNUAL_ALLOWANCE,
      annualUsed: used.annual || 0,
      annualRemaining: Math.max(0, ANNUAL_ALLOWANCE - (used.annual || 0)),
      sickUsed: used.sick || 0,
      unpaidUsed: used.unpaid || 0,
      otherUsed: (used.maternity || 0) + (used.paternity || 0) + (used.study || 0) + (used.other || 0),
    }));

    return success(res, result);
  } catch (err) { next(err); }
});

router.get('/', async (req, res, next) => {
  try {
    const { employeeId, status, page = 1, limit = 50 } = req.query;
    const filter = { tenantId: req.tenantId };
    if (employeeId) filter.employeeId = employeeId;
    if (status) filter.status = status;
    const [data, total] = await Promise.all([
      HrmLeave.find(filter)
        .populate('employeeId', 'firstName lastName employeeCode departmentId')
        .populate('approvedBy', 'firstName lastName')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(Number(limit)),
      HrmLeave.countDocuments(filter),
    ]);
    return paginated(res, data, total, page, limit);
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    const leave = new HrmLeave({ ...req.body, tenantId: req.tenantId, createdBy: req.user._id });
    if (leave.startDate && leave.endDate) {
      const ms = new Date(leave.endDate) - new Date(leave.startDate);
      leave.days = Math.ceil(ms / (1000 * 60 * 60 * 24)) + 1;
    }
    await leave.save();
    return created(res, leave);
  } catch (err) { next(err); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const body = { ...req.body };
    if (body.startDate && body.endDate) {
      const ms = new Date(body.endDate) - new Date(body.startDate);
      body.days = Math.ceil(ms / (1000 * 60 * 60 * 24)) + 1;
    }
    const leave = await HrmLeave.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      body,
      { new: true }
    );
    if (!leave) return notFound(res);
    return success(res, leave, 'Updated');
  } catch (err) { next(err); }
});

router.post('/:id/approve', async (req, res, next) => {
  try {
    const leave = await HrmLeave.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { status: 'approved', approvedBy: req.user._id, approvedAt: new Date() },
      { new: true }
    );
    if (!leave) return notFound(res);
    return success(res, leave, 'Approved');
  } catch (err) { next(err); }
});

router.post('/:id/reject', async (req, res, next) => {
  try {
    const { rejectionReason } = req.body;
    const leave = await HrmLeave.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { status: 'rejected', rejectionReason, approvedBy: req.user._id, approvedAt: new Date() },
      { new: true }
    );
    if (!leave) return notFound(res);
    return success(res, leave, 'Rejected');
  } catch (err) { next(err); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const leave = await HrmLeave.findOneAndDelete({ _id: req.params.id, tenantId: req.tenantId });
    if (!leave) return notFound(res);
    return success(res, null, 'Deleted');
  } catch (err) { next(err); }
});

module.exports = router;
