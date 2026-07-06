const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const ctrl = require('../controllers/users.controller');
const { authenticate, authorize } = require('../middleware/auth');
const User = require('../models/User');
const Tenant = require('../models/Tenant');
const { error } = require('../utils/response');

router.use(authenticate);

// Roles that can manage usta (create/edit) — constrained to role='usta' only
const USTA_MANAGER_ROLES = ['admin', 'super_admin', 'supervisor', 'foreman'];

// Middleware: block non-admins from creating non-usta users
const requireUstaOnly = async (req, res, next) => {
  if (['admin', 'super_admin'].includes(req.user.role)) return next();
  // For create: reject if body.role is set to something other than 'usta'
  if (req.method === 'POST') {
    if (req.body.role && req.body.role !== 'usta') {
      return error(res, 'Фақат "usta" ролини яратиш/таҳрирлаш мумкин', 403);
    }
    // Force role=usta for non-admins
    req.body.role = 'usta';
    return next();
  }
  // For update: verify the target user is a usta
  if (req.params.id && !mongoose.Types.ObjectId.isValid(req.params.id)) {
    return error(res, 'Invalid user id', 400);
  }
  const target = await User.findOne({ _id: req.params.id, tenantId: req.tenantId }).select('role').lean();
  if (!target) return error(res, 'User not found', 404);
  if (target.role !== 'usta') {
    return error(res, 'Фақат "usta" фойдаланувчиларини таҳрирлаш мумкин', 403);
  }
  // Strip role from body so non-admins can't escalate
  delete req.body.role;
  return next();
};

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

router.get('/', authorize(...USTA_MANAGER_ROLES), ctrl.getAll);
router.post('/', authorize(...USTA_MANAGER_ROLES), requireUstaOnly, ctrl.create);
router.get('/:id', ctrl.getOne);
router.put('/:id', authorize(...USTA_MANAGER_ROLES), requireUstaOnly, ctrl.update);
router.delete('/:id', authorize('admin', 'super_admin'), ctrl.remove);
router.put('/:id/permissions', authorize('admin', 'super_admin'), ctrl.updatePermissions);

module.exports = router;
