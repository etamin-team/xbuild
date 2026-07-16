const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const HrmDocument = require('../models/HrmDocument');
const { success, created, paginated, notFound } = require('../utils/response');

router.use(authenticate);
router.use(authorize('admin', 'super_admin', 'supervisor'));

router.get('/', async (req, res, next) => {
  try {
    const { employeeId, type, page = 1, limit = 50 } = req.query;
    const filter = { tenantId: req.tenantId };
    if (employeeId) filter.employeeId = employeeId;
    if (type) filter.type = type;
    const [data, total] = await Promise.all([
      HrmDocument.find(filter)
        .populate('employeeId', 'firstName lastName employeeCode')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(Number(limit)),
      HrmDocument.countDocuments(filter),
    ]);
    return paginated(res, data, total, page, limit);
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    const doc = new HrmDocument({ ...req.body, tenantId: req.tenantId, createdBy: req.user._id });
    await doc.save();
    return created(res, doc);
  } catch (err) { next(err); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const doc = await HrmDocument.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      req.body,
      { new: true }
    );
    if (!doc) return notFound(res);
    return success(res, doc, 'Updated');
  } catch (err) { next(err); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const doc = await HrmDocument.findOneAndDelete({ _id: req.params.id, tenantId: req.tenantId });
    if (!doc) return notFound(res);
    return success(res, null, 'Deleted');
  } catch (err) { next(err); }
});

module.exports = router;
