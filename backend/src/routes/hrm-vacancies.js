const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const HrmVacancy = require('../models/HrmVacancy');
const HrmCandidate = require('../models/HrmCandidate');
const { success, created, paginated, notFound } = require('../utils/response');

router.use(authenticate);
router.use(authorize('admin', 'super_admin', 'supervisor'));

function normalizeVacancyPayload(body = {}) {
  const payload = { ...body };

  if (payload.departmentId === '') delete payload.departmentId;
  if (payload.responsibleId === '') delete payload.responsibleId;
  if (payload.deadline === '') delete payload.deadline;

  if (payload.salaryFrom !== undefined && payload.salaryFrom !== '') {
    payload.salaryFrom = Number(payload.salaryFrom) || 0;
  }
  if (payload.salaryTo !== undefined && payload.salaryTo !== '') {
    payload.salaryTo = Number(payload.salaryTo) || 0;
  }
  if (payload.salaryFrom === '') payload.salaryFrom = 0;
  if (payload.salaryTo === '') payload.salaryTo = 0;

  return payload;
}

router.get('/', async (req, res, next) => {
  try {
    const { status, departmentId, page = 1, limit = 50 } = req.query;
    const filter = { tenantId: req.tenantId };
    if (status) filter.status = status;
    if (departmentId) filter.departmentId = departmentId;
    const [data, total] = await Promise.all([
      HrmVacancy.find(filter)
        .populate('departmentId', 'name')
        .populate('responsibleId', 'firstName lastName')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(Number(limit)),
      HrmVacancy.countDocuments(filter),
    ]);

    const ids = data.map(v => v._id);
    const counts = await HrmCandidate.aggregate([
      { $match: { tenantId: req.tenantId, vacancyId: { $in: ids } } },
      { $group: { _id: '$vacancyId', count: { $sum: 1 } } },
    ]);
    const countMap = {};
    counts.forEach(c => { countMap[c._id.toString()] = c.count; });
    const enriched = data.map(v => ({ ...v.toObject(), candidatesCount: countMap[v._id.toString()] || 0 }));
    return paginated(res, enriched, total, page, limit);
  } catch (err) { next(err); }
});

router.get('/stats', async (req, res, next) => {
  try {
    const [open, inProgress, closed, totalCandidates] = await Promise.all([
      HrmVacancy.countDocuments({ tenantId: req.tenantId, status: 'open' }),
      HrmVacancy.countDocuments({ tenantId: req.tenantId, status: 'in_progress' }),
      HrmVacancy.countDocuments({ tenantId: req.tenantId, status: 'closed' }),
      HrmCandidate.countDocuments({ tenantId: req.tenantId }),
    ]);
    return success(res, { open, inProgress, closed, totalCandidates });
  } catch (err) { next(err); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const vacancy = await HrmVacancy.findOne({ _id: req.params.id, tenantId: req.tenantId })
      .populate('departmentId', 'name')
      .populate('responsibleId', 'firstName lastName');
    if (!vacancy) return notFound(res);
    const candidates = await HrmCandidate.find({ tenantId: req.tenantId, vacancyId: req.params.id }).sort({ createdAt: -1 });
    return success(res, { ...vacancy.toObject(), candidates });
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    const payload = normalizeVacancyPayload(req.body);
    const vacancy = new HrmVacancy({ ...payload, tenantId: req.tenantId, createdBy: req.user._id });
    await vacancy.save();
    return created(res, vacancy);
  } catch (err) { next(err); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const payload = normalizeVacancyPayload(req.body);
    const vacancy = await HrmVacancy.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      payload,
      { new: true }
    );
    if (!vacancy) return notFound(res);
    return success(res, vacancy, 'Updated');
  } catch (err) { next(err); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const vacancy = await HrmVacancy.findOneAndDelete({ _id: req.params.id, tenantId: req.tenantId });
    if (!vacancy) return notFound(res);
    return success(res, null, 'Deleted');
  } catch (err) { next(err); }
});

module.exports = router;
