const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const Equipment = require('../models/Equipment');
const { success, created, paginated, notFound } = require('../utils/response');

router.use(authenticate);

router.get('/', async (req, res, next) => {
  try {
    const { page = 1, limit = 50, projectId, status } = req.query;
    const filter = { tenantId: req.tenantId, isActive: true };
    if (projectId) filter.assignedProject = projectId;
    if (status) filter.status = status;
    const [data, total] = await Promise.all([
      Equipment.find(filter).populate('assignedProject', 'name').sort({ name: 1 }).skip((page - 1) * limit).limit(Number(limit)),
      Equipment.countDocuments(filter),
    ]);
    return paginated(res, data, total, page, limit);
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    const eq = new Equipment({ ...req.body, tenantId: req.tenantId, createdBy: req.user._id });
    await eq.save();
    return created(res, eq);
  } catch (err) { next(err); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const eq = await Equipment.findOne({ _id: req.params.id, tenantId: req.tenantId }).populate('assignedProject', 'name');
    if (!eq) return notFound(res);
    return success(res, eq);
  } catch (err) { next(err); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const eq = await Equipment.findOneAndUpdate({ _id: req.params.id, tenantId: req.tenantId }, req.body, { new: true });
    if (!eq) return notFound(res);
    return success(res, eq, 'Updated');
  } catch (err) { next(err); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    await Equipment.findOneAndUpdate({ _id: req.params.id, tenantId: req.tenantId }, { isActive: false });
    return success(res, null, 'Deactivated');
  } catch (err) { next(err); }
});

router.post('/:id/fuel', async (req, res, next) => {
  try {
    const eq = await Equipment.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { $push: { fuelLog: { ...req.body, date: req.body.date || new Date() } }, $inc: { totalMotoHours: req.body.motoHours || 0 } },
      { new: true }
    );
    if (!eq) return notFound(res);
    return success(res, eq, 'Fuel logged');
  } catch (err) { next(err); }
});

router.post('/:id/service', async (req, res, next) => {
  try {
    const eq = await Equipment.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { $push: { serviceLog: { ...req.body, date: req.body.date || new Date() } }, lastServiceDate: new Date() },
      { new: true }
    );
    if (!eq) return notFound(res);
    return success(res, eq, 'Service logged');
  } catch (err) { next(err); }
});

module.exports = router;
