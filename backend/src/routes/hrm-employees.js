const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const HrmEmployee = require('../models/HrmEmployee');
const { success, created, paginated, notFound, error } = require('../utils/response');

router.use(authenticate);

const HRM_VIEW = authorize('admin', 'super_admin', 'supervisor', 'accountant');
const HRM_MUTATE = authorize('admin', 'super_admin', 'supervisor');

function normalizeEmployeePayload(body = {}) {
  const payload = { ...body };
  const isEmptyLike = (value) => {
    if (value === null || value === undefined) return true;
    if (typeof value !== 'string') return false;
    const normalized = value.trim().toLowerCase();
    return normalized === '' || normalized === 'null' || normalized === 'undefined';
  };

  if (isEmptyLike(payload.departmentId)) delete payload.departmentId;
  if (isEmptyLike(payload.userId)) delete payload.userId;

  if (isEmptyLike(payload.hireDate)) delete payload.hireDate;
  if (isEmptyLike(payload.birthDate)) delete payload.birthDate;
  if (isEmptyLike(payload.terminationDate)) delete payload.terminationDate;

  if (isEmptyLike(payload.phoneSecondary)) delete payload.phoneSecondary;
  if (isEmptyLike(payload.photo)) delete payload.photo;

  if (payload.baseSalary === '' || payload.baseSalary === null || payload.baseSalary === undefined) {
    payload.baseSalary = 0;
  } else {
    payload.baseSalary = Number(payload.baseSalary) || 0;
  }

  ['commissionPercent', 'kpiPlan', 'bonusAt70', 'bonusAt100'].forEach(field => {
    if (payload[field] === '' || payload[field] === null || payload[field] === undefined) {
      payload[field] = 0;
    } else {
      payload[field] = Number(payload[field]) || 0;
    }
  });

  if (Array.isArray(payload.employeeFiles)) {
    payload.employeeFiles = payload.employeeFiles
      .filter(f => f && f.url && f.name)
      .map(f => ({
        name: f.name,
        url: f.url,
        mimeType: f.mimeType || '',
        size: Number(f.size) || 0,
        category: f.category || 'other',
        uploadedAt: f.uploadedAt || new Date(),
      }));
  }

  return payload;
}

router.get('/', HRM_VIEW, async (req, res, next) => {
  try {
    const { page = 1, limit = 50, status, departmentId, search } = req.query;
    const filter = { tenantId: req.tenantId };
    if (status) filter.status = status;
    if (departmentId) filter.departmentId = departmentId;
    if (search) {
      filter.$or = [
        { firstName: { $regex: search, $options: 'i' } },
        { lastName: { $regex: search, $options: 'i' } },
        { position: { $regex: search, $options: 'i' } },
        { employeeCode: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
        { phoneSecondary: { $regex: search, $options: 'i' } },
      ];
    }
    const [data, total] = await Promise.all([
      HrmEmployee.find(filter)
        .populate('departmentId', 'name')
        .sort({ lastName: 1, firstName: 1 })
        .skip((page - 1) * limit)
        .limit(Number(limit)),
      HrmEmployee.countDocuments(filter),
    ]);
    return paginated(res, data, total, page, limit);
  } catch (err) { next(err); }
});

router.get('/stats', HRM_VIEW, async (req, res, next) => {
  try {
    const [total, active, onLeave, terminated, byDept] = await Promise.all([
      HrmEmployee.countDocuments({ tenantId: req.tenantId }),
      HrmEmployee.countDocuments({ tenantId: req.tenantId, status: 'active' }),
      HrmEmployee.countDocuments({ tenantId: req.tenantId, status: 'on_leave' }),
      HrmEmployee.countDocuments({ tenantId: req.tenantId, status: 'terminated' }),
      HrmEmployee.aggregate([
        { $match: { tenantId: req.tenantId, status: { $ne: 'terminated' } } },
        { $group: { _id: '$departmentId', count: { $sum: 1 } } },
      ]),
    ]);
    return success(res, { total, active, onLeave, terminated, byDept });
  } catch (err) { next(err); }
});

router.get('/:id', HRM_VIEW, async (req, res, next) => {
  try {
    const emp = await HrmEmployee.findOne({ _id: req.params.id, tenantId: req.tenantId })
      .populate('departmentId', 'name code')
      .populate('userId', 'firstName lastName email role');
    if (!emp) return notFound(res);
    return success(res, emp);
  } catch (err) { next(err); }
});

router.post('/', HRM_MUTATE, async (req, res, next) => {
  try {
    const payload = normalizeEmployeePayload(req.body);
    const emp = new HrmEmployee({ ...payload, tenantId: req.tenantId, createdBy: req.user._id });

    if (!emp.employeeCode) {
      const count = await HrmEmployee.countDocuments({ tenantId: req.tenantId });
      emp.employeeCode = `EMP-${String(count + 1).padStart(4, '0')}`;
    }

    if (emp.hireDate) {
      emp.history.push({
        date: emp.hireDate,
        type: 'hire',
        toPosition: emp.position,
        toDepartment: emp.departmentId,
        toSalary: emp.baseSalary,
        note: 'Ишга қабул',
        createdBy: req.user._id,
      });
    }
    await emp.save();
    return created(res, emp);
  } catch (err) { next(err); }
});

router.put('/:id', HRM_MUTATE, async (req, res, next) => {
  try {
    const payload = normalizeEmployeePayload(req.body);
    const emp = await HrmEmployee.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      payload,
      { new: true }
    ).populate('departmentId', 'name');
    if (!emp) return notFound(res);
    return success(res, emp, 'Updated');
  } catch (err) { next(err); }
});

router.post('/:id/history', HRM_MUTATE, async (req, res, next) => {
  try {
    const emp = await HrmEmployee.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!emp) return notFound(res);
    emp.history.push({ ...req.body, createdBy: req.user._id });
    await emp.save();
    return success(res, emp, 'History added');
  } catch (err) { next(err); }
});

router.delete('/:id', HRM_MUTATE, async (req, res, next) => {
  try {
    const emp = await HrmEmployee.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { status: 'terminated', terminationDate: new Date() },
      { new: true }
    );
    if (!emp) return notFound(res);
    return success(res, null, 'Terminated');
  } catch (err) { next(err); }
});

// Enroll a face descriptor for Face ID attendance (descriptor computed on-device).
router.post('/:id/face-enroll', HRM_MUTATE, async (req, res, next) => {
  try {
    const { descriptor, photo } = req.body;
    if (!Array.isArray(descriptor) || !descriptor.length) {
      return error(res, 'descriptor (number array) is required', 400);
    }
    const update = { faceDescriptor: descriptor.map(Number), faceEnrolledAt: new Date() };
    if (photo) update.photo = photo;
    const emp = await HrmEmployee.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId }, update, { new: true }
    ).select('firstName lastName faceEnrolledAt photo');
    if (!emp) return notFound(res);
    return success(res, emp, 'Face enrolled');
  } catch (err) { next(err); }
});

// Remove Face ID enrollment.
router.delete('/:id/face-enroll', HRM_MUTATE, async (req, res, next) => {
  try {
    const emp = await HrmEmployee.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { $unset: { faceDescriptor: '' }, faceEnrolledAt: null },
      { new: true }
    );
    if (!emp) return notFound(res);
    return success(res, null, 'Face enrollment removed');
  } catch (err) { next(err); }
});

module.exports = router;
