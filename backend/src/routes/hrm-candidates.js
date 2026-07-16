const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const HrmCandidate = require('../models/HrmCandidate');
const HrmVacancy = require('../models/HrmVacancy');
const HrmEmployee = require('../models/HrmEmployee');
const { success, created, paginated, notFound } = require('../utils/response');
const { sanitizeObjectIds } = require('../utils/objectIds');

router.use(authenticate);
router.use(authorize('admin', 'super_admin', 'supervisor'));

const OPTIONAL_CANDIDATE_OBJECT_ID_KEYS = ['responsibleId'];

router.get('/', async (req, res, next) => {
  try {
    const { vacancyId, stage, page = 1, limit = 100 } = req.query;
    const filter = { tenantId: req.tenantId };
    if (vacancyId) filter.vacancyId = vacancyId;
    if (stage) filter.stage = stage;
    const [data, total] = await Promise.all([
      HrmCandidate.find(filter)
        .populate('vacancyId', 'title')
        .populate('responsibleId', 'firstName lastName')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(Number(limit)),
      HrmCandidate.countDocuments(filter),
    ]);
    return paginated(res, data, total, page, limit);
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    const body = { ...req.body };
    sanitizeObjectIds(body, OPTIONAL_CANDIDATE_OBJECT_ID_KEYS);
    const candidate = new HrmCandidate({ ...body, tenantId: req.tenantId, createdBy: req.user._id });
    await candidate.save();
    return created(res, candidate);
  } catch (err) { next(err); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const body = { ...req.body };
    sanitizeObjectIds(body, OPTIONAL_CANDIDATE_OBJECT_ID_KEYS);
    const candidate = await HrmCandidate.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      body,
      { new: true }
    );
    if (!candidate) return notFound(res);
    return success(res, candidate, 'Updated');
  } catch (err) { next(err); }
});

router.post('/:id/stage', async (req, res, next) => {
  try {
    const { stage } = req.body;
    const candidate = await HrmCandidate.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { stage },
      { new: true }
    );
    if (!candidate) return notFound(res);

    if (stage === 'hired' && req.body.createEmployee) {
      const emp = new HrmEmployee({
        tenantId: req.tenantId,
        firstName: candidate.firstName,
        lastName: candidate.lastName,
        phone: candidate.phone,
        email: candidate.email,
        status: 'active',
        hireDate: new Date(),
        createdBy: req.user._id,
      });
      await emp.save();
    }
    return success(res, candidate, 'Stage updated');
  } catch (err) { next(err); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const candidate = await HrmCandidate.findOneAndDelete({ _id: req.params.id, tenantId: req.tenantId });
    if (!candidate) return notFound(res);
    return success(res, null, 'Deleted');
  } catch (err) { next(err); }
});

module.exports = router;
