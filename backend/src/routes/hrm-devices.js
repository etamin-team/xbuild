const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const HrmDevice = require('../models/HrmDevice');
const { success, created, notFound, error } = require('../utils/response');

router.use(authenticate, authorize('admin', 'super_admin'));

const genToken = () => 'dev_' + crypto.randomBytes(24).toString('hex');

router.get('/', async (req, res, next) => {
  try {
    const devices = await HrmDevice.find({ tenantId: req.tenantId }).sort({ createdAt: -1 });
    return success(res, devices);
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    if (!req.body.name?.trim()) return error(res, 'name is required', 400);
    const device = new HrmDevice({
      tenantId:  req.tenantId,
      name:      req.body.name.trim(),
      location:  req.body.location || '',
      token:     genToken(),
      createdBy: req.user._id,
    });
    await device.save();
    return created(res, device);
  } catch (err) { next(err); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const update = {};
    ['name', 'location', 'active'].forEach((k) => { if (req.body[k] !== undefined) update[k] = req.body[k]; });
    const device = await HrmDevice.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId }, update, { new: true },
    );
    if (!device) return notFound(res);
    return success(res, device, 'Updated');
  } catch (err) { next(err); }
});

// Rotate the token (e.g. if a device is lost/compromised).
router.post('/:id/rotate-token', async (req, res, next) => {
  try {
    const device = await HrmDevice.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId }, { token: genToken() }, { new: true },
    );
    if (!device) return notFound(res);
    return success(res, device, 'Token rotated');
  } catch (err) { next(err); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const device = await HrmDevice.findOneAndDelete({ _id: req.params.id, tenantId: req.tenantId });
    if (!device) return notFound(res);
    return success(res, null, 'Deleted');
  } catch (err) { next(err); }
});

module.exports = router;
