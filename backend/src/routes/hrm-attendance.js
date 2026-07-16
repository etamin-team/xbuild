const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const HrmAttendance = require('../models/HrmAttendance');
const { success, created, paginated, notFound } = require('../utils/response');

router.use(authenticate);
router.use(authorize('admin', 'super_admin', 'supervisor'));

router.get('/', async (req, res, next) => {
  try {
    const { employeeId, month, page = 1, limit = 200 } = req.query;
    const filter = { tenantId: req.tenantId };
    if (employeeId) filter.employeeId = employeeId;
    if (month) {
      const [year, m] = month.split('-').map(Number);
      const start = new Date(year, m - 1, 1);
      const end = new Date(year, m, 1);
      filter.date = { $gte: start, $lt: end };
    }
    const [data, total] = await Promise.all([
      HrmAttendance.find(filter)
        .populate('employeeId', 'firstName lastName employeeCode departmentId')
        .sort({ date: -1 })
        .skip((page - 1) * limit)
        .limit(Number(limit)),
      HrmAttendance.countDocuments(filter),
    ]);
    return paginated(res, data, total, page, limit);
  } catch (err) { next(err); }
});

router.get('/summary', async (req, res, next) => {
  try {
    const { month } = req.query;
    if (!month) return success(res, []);
    const [year, m] = month.split('-').map(Number);
    const start = new Date(year, m - 1, 1);
    const end = new Date(year, m, 1);
    const summary = await HrmAttendance.aggregate([
      { $match: { tenantId: req.tenantId, date: { $gte: start, $lt: end } } },
      {
        $group: {
          _id: '$employeeId',
          present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
          absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
          leave: { $sum: { $cond: [{ $eq: ['$status', 'leave'] }, 1, 0] } },
          halfDay: { $sum: { $cond: [{ $eq: ['$status', 'half_day'] }, 1, 0] } },
          totalHours: { $sum: '$hoursWorked' },
          overtime: { $sum: '$overtime' },
        }
      }
    ]);
    return success(res, summary);
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    const { employeeId, date } = req.body;
    const existing = await HrmAttendance.findOne({ tenantId: req.tenantId, employeeId, date: new Date(date) });
    if (existing) {
      Object.assign(existing, req.body);
      await existing.save();
      return success(res, existing, 'Updated');
    }
    const record = new HrmAttendance({ ...req.body, tenantId: req.tenantId, createdBy: req.user._id });
    await record.save();
    return created(res, record);
  } catch (err) { next(err); }
});

router.post('/bulk', async (req, res, next) => {
  try {
    const { records } = req.body;
    if (!Array.isArray(records) || !records.length) return success(res, { count: 0 });
    const docs = records.map(r => ({ ...r, tenantId: req.tenantId, createdBy: req.user._id }));
    const result = await HrmAttendance.insertMany(docs, { ordered: false });
    return success(res, { count: result.length });
  } catch (err) { next(err); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const record = await HrmAttendance.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      req.body,
      { new: true }
    );
    if (!record) return notFound(res);
    return success(res, record, 'Updated');
  } catch (err) { next(err); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const record = await HrmAttendance.findOneAndDelete({ _id: req.params.id, tenantId: req.tenantId });
    if (!record) return notFound(res);
    return success(res, null, 'Deleted');
  } catch (err) { next(err); }
});

module.exports = router;
