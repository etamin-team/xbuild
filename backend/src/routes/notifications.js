const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const Notification = require('../models/Notification');
const { success, paginated } = require('../utils/response');

router.use(authenticate);

router.get('/', async (req, res, next) => {
  try {
    const { page = 1, limit = 20, unread, type } = req.query;
    const filter = { tenantId: req.tenantId, userId: req.user._id };
    if (unread === 'true') filter.isRead = false;
    if (type) filter.type = type;
    const [data, total] = await Promise.all([
      Notification.find(filter)
        .populate('actorUserId', 'firstName lastName role')
        .populate('warehouseId', 'name')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(Number(limit)),
      Notification.countDocuments(filter),
    ]);
    return paginated(res, data, total, page, limit);
  } catch (err) { next(err); }
});

router.get('/unread-count', async (req, res, next) => {
  try {
    const count = await Notification.countDocuments({ tenantId: req.tenantId, userId: req.user._id, isRead: false });
    return success(res, { count });
  } catch (err) { next(err); }
});

router.put('/:id/read', async (req, res, next) => {
  try {
    await Notification.findOneAndUpdate({ _id: req.params.id, userId: req.user._id }, { isRead: true, readAt: new Date() });
    return success(res, null, 'Marked as read');
  } catch (err) { next(err); }
});

router.put('/read-all', async (req, res, next) => {
  try {
    await Notification.updateMany({ tenantId: req.tenantId, userId: req.user._id, isRead: false }, { isRead: true, readAt: new Date() });
    return success(res, null, 'All read');
  } catch (err) { next(err); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    await Notification.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    return success(res, null, 'Deleted');
  } catch (err) { next(err); }
});

module.exports = router;
