const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/users.controller');
const { authenticate, authorize } = require('../middleware/auth');
const User = require('../models/User');
const Tenant = require('../models/Tenant');

router.use(authenticate);

router.get('/me', async (req, res, next) => {
  try {
    const tenant = await Tenant.findById(req.tenantId);
    return res.json({
      success: true,
      message: 'Current user fetched successfully',
      data: {
        user: req.user,
        tenant,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.put('/me/profile', async (req, res, next) => {
  try {
    const { firstName, lastName, phone, avatar } = req.body;
    const fields = {};
    if (firstName)          fields.firstName = firstName;
    if (lastName)           fields.lastName  = lastName;
    if (phone  !== undefined) fields.phone   = phone;
    if (avatar !== undefined) fields.avatar  = avatar;
    const user = await User.findByIdAndUpdate(req.user._id, fields, { new: true });
    return res.json({ success: true, message: 'Профил янгиланди', data: user });
  } catch (err) { next(err); }
});

router.put('/change-password', async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) return res.status(400).json({ success: false, message: 'Current password is incorrect' });
    user.passwordHash = newPassword;
    await user.save();
    return res.json({ success: true, message: 'Password changed' });
  } catch (err) { next(err); }
});

router.get('/', authorize('admin', 'super_admin'), ctrl.getAll);
router.post('/', authorize('admin', 'super_admin'), ctrl.create);
router.get('/:id', ctrl.getOne);
router.put('/:id', authorize('admin', 'super_admin'), ctrl.update);
router.delete('/:id', authorize('admin', 'super_admin'), ctrl.remove);
router.put('/:id/permissions', authorize('admin', 'super_admin'), ctrl.updatePermissions);

module.exports = router;
