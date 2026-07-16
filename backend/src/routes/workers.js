const express = require('express');
const router = express.Router();
const { authenticate, checkPermission } = require('../middleware/auth');
const Worker = require('../models/Worker');
const { success, created, paginated, notFound } = require('../utils/response');
const { sanitizeObjectIds } = require('../utils/objectIds');

router.use(authenticate);

const OPTIONAL_WORKER_OBJECT_ID_KEYS = ['assignedProject'];
const OPTIONAL_ATTENDANCE_OBJECT_ID_KEYS = ['stageId'];

router.get('/', checkPermission('workers', 'view'), async (req, res, next) => {
  try {
    const { page = 1, limit = 50, projectId, specialty, isActive, search } = req.query;
    const filter = { tenantId: req.tenantId };
    if (projectId) filter.assignedProject = projectId;
    if (specialty) filter.specialty = { $regex: specialty, $options: 'i' };
    if (isActive !== undefined) filter.isActive = isActive === 'true';
    if (search) filter.$or = [{ firstName: { $regex: search, $options: 'i' } }, { lastName: { $regex: search, $options: 'i' } }, { phone: { $regex: search, $options: 'i' } }];
    const [data, total] = await Promise.all([
      Worker.find(filter).populate('assignedProject', 'name').sort({ firstName: 1 }).skip((page - 1) * limit).limit(Number(limit)),
      Worker.countDocuments(filter),
    ]);
    return paginated(res, data, total, page, limit);
  } catch (err) { next(err); }
});

router.post('/', checkPermission('workers', 'create'), async (req, res, next) => {
  try {
    const body = { ...req.body };
    sanitizeObjectIds(body, OPTIONAL_WORKER_OBJECT_ID_KEYS);
    const worker = new Worker({ ...body, tenantId: req.tenantId, createdBy: req.user._id });
    await worker.save();
    return created(res, worker);
  } catch (err) { next(err); }
});

router.get('/:id', checkPermission('workers', 'view'), async (req, res, next) => {
  try {
    const worker = await Worker.findOne({ _id: req.params.id, tenantId: req.tenantId }).populate('assignedProject', 'name');
    if (!worker) return notFound(res);
    return success(res, worker);
  } catch (err) { next(err); }
});

router.put('/:id', checkPermission('workers', 'edit'), async (req, res, next) => {
  try {
    const body = { ...req.body };
    sanitizeObjectIds(body, OPTIONAL_WORKER_OBJECT_ID_KEYS);
    const worker = await Worker.findOneAndUpdate({ _id: req.params.id, tenantId: req.tenantId }, body, { new: true });
    if (!worker) return notFound(res);
    return success(res, worker, 'Updated');
  } catch (err) { next(err); }
});

router.delete('/:id', checkPermission('workers', 'delete'), async (req, res, next) => {
  try {
    await Worker.findOneAndUpdate({ _id: req.params.id, tenantId: req.tenantId }, { isActive: false });
    return success(res, null, 'Deactivated');
  } catch (err) { next(err); }
});

router.post('/:id/attendance', checkPermission('workers', 'edit'), async (req, res, next) => {
  try {
    const entry = { ...req.body, date: req.body.date || new Date() };
    sanitizeObjectIds(entry, OPTIONAL_ATTENDANCE_OBJECT_ID_KEYS);
    const worker = await Worker.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { $push: { attendance: entry } },
      { new: true }
    );
    if (!worker) return notFound(res);
    return success(res, worker, 'Attendance logged');
  } catch (err) { next(err); }
});

module.exports = router;
