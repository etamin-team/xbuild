const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const HrmDepartment = require('../models/HrmDepartment');
const HrmEmployee = require('../models/HrmEmployee');
const { success, created, notFound } = require('../utils/response');

router.use(authenticate);

const HRM_VIEW = authorize('admin', 'super_admin', 'supervisor', 'accountant');
const HRM_MUTATE = authorize('admin', 'super_admin', 'supervisor');

router.get('/', HRM_VIEW, async (req, res, next) => {
  try {
    const depts = await HrmDepartment.find({ tenantId: req.tenantId, isActive: true })
      .populate('managerId', 'firstName lastName position')
      .sort({ name: 1 });
    return success(res, depts);
  } catch (err) { next(err); }
});

router.get('/:id', HRM_VIEW, async (req, res, next) => {
  try {
    const dept = await HrmDepartment.findOne({ _id: req.params.id, tenantId: req.tenantId })
      .populate('managerId', 'firstName lastName position')
      .populate('parentId', 'name');
    if (!dept) return notFound(res);

    const employeeCount = await HrmEmployee.countDocuments({ tenantId: req.tenantId, departmentId: dept._id, status: { $ne: 'terminated' } });
    return success(res, { ...dept.toObject(), employeeCount });
  } catch (err) { next(err); }
});

router.post('/', HRM_MUTATE, async (req, res, next) => {
  try {
    const dept = new HrmDepartment({ ...req.body, tenantId: req.tenantId, createdBy: req.user._id });
    await dept.save();
    return created(res, dept);
  } catch (err) { next(err); }
});

router.put('/:id', HRM_MUTATE, async (req, res, next) => {
  try {
    const dept = await HrmDepartment.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      req.body,
      { new: true }
    );
    if (!dept) return notFound(res);
    return success(res, dept, 'Updated');
  } catch (err) { next(err); }
});

router.delete('/:id', HRM_MUTATE, async (req, res, next) => {
  try {
    const dept = await HrmDepartment.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { isActive: false },
      { new: true }
    );
    if (!dept) return notFound(res);
    return success(res, null, 'Deleted');
  } catch (err) { next(err); }
});

module.exports = router;
