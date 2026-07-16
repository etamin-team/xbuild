const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const HrmPerformance = require('../models/HrmPerformance');
const { success, created, paginated, notFound } = require('../utils/response');

router.use(authenticate);
router.use(authorize('admin', 'super_admin', 'supervisor'));

router.get('/', async (req, res, next) => {
  try {
    const { employeeId, period, status, page = 1, limit = 50 } = req.query;
    const filter = { tenantId: req.tenantId };
    if (employeeId) filter.employeeId = employeeId;
    if (period) filter.period = period;
    if (status) filter.status = status;
    const [data, total] = await Promise.all([
      HrmPerformance.find(filter)
        .populate('employeeId', 'firstName lastName employeeCode position departmentId')
        .populate('reviewerId', 'firstName lastName')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(Number(limit)),
      HrmPerformance.countDocuments(filter),
    ]);
    return paginated(res, data, total, page, limit);
  } catch (err) { next(err); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const review = await HrmPerformance.findOne({ _id: req.params.id, tenantId: req.tenantId })
      .populate('employeeId', 'firstName lastName position departmentId')
      .populate('reviewerId', 'firstName lastName');
    if (!review) return notFound(res);
    return success(res, review);
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    const review = new HrmPerformance({ ...req.body, tenantId: req.tenantId, createdBy: req.user._id });

    if (review.kpis && review.kpis.length > 0) {
      const totalWeight = review.kpis.reduce((s, k) => s + (k.weight || 1), 0);
      review.overallScore = review.kpis.reduce((s, k) => s + ((k.score || 0) * (k.weight || 1)), 0) / totalWeight;
    }
    await review.save();
    return created(res, review);
  } catch (err) { next(err); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const body = { ...req.body };
    if (body.kpis && body.kpis.length > 0) {
      const totalWeight = body.kpis.reduce((s, k) => s + (k.weight || 1), 0);
      body.overallScore = body.kpis.reduce((s, k) => s + ((k.score || 0) * (k.weight || 1)), 0) / totalWeight;
    }
    const review = await HrmPerformance.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      body,
      { new: true }
    );
    if (!review) return notFound(res);
    return success(res, review, 'Updated');
  } catch (err) { next(err); }
});

router.post('/:id/complete', async (req, res, next) => {
  try {
    const review = await HrmPerformance.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { status: 'completed', reviewerId: req.user._id, reviewedAt: new Date(), ...req.body },
      { new: true }
    );
    if (!review) return notFound(res);
    return success(res, review, 'Completed');
  } catch (err) { next(err); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const review = await HrmPerformance.findOneAndDelete({ _id: req.params.id, tenantId: req.tenantId });
    if (!review) return notFound(res);
    return success(res, null, 'Deleted');
  } catch (err) { next(err); }
});

module.exports = router;
