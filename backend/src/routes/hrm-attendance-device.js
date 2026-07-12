const express = require('express');
const router = express.Router();
const { deviceAuth } = require('../middleware/deviceAuth');
const HrmEmployee = require('../models/HrmEmployee');
const HrmAttendance = require('../models/HrmAttendance');
const { success, error } = require('../utils/response');

// All endpoints here are called by a registered attendance terminal / Face ID
// kiosk, authenticated by its device token (x-device-token header).
router.use(deviceAuth);

const hhmm = (d) => {
  const dt = new Date(d);
  return `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
};
const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };

// Enrolled employees + their face descriptors, so the scanner can match faces
// locally (recognition happens on-device; the server only stores/records).
router.get('/roster', async (req, res, next) => {
  try {
    const employees = await HrmEmployee.find({
      tenantId: req.tenantId,
      status: { $ne: 'terminated' },
    }).select('firstName lastName employeeCode photo faceDescriptor faceEnrolledAt').lean();
    return success(res, employees);
  } catch (err) { next(err); }
});

// Records a scan. First scan of the day = check-in, next = check-out.
// Body: { employeeId, at?, photo?, method? }
router.post('/checkin', async (req, res, next) => {
  try {
    const { employeeId, at, photo, method } = req.body;
    if (!employeeId) return error(res, 'employeeId is required', 400);

    const employee = await HrmEmployee.findOne({ _id: employeeId, tenantId: req.tenantId }).select('_id firstName lastName');
    if (!employee) return error(res, 'Employee not found', 404);

    const when = at ? new Date(at) : new Date();
    const day  = startOfDay(when);
    const src  = method || 'face_id';

    let record = await HrmAttendance.findOne({ tenantId: req.tenantId, employeeId, date: day });
    let action;

    if (!record) {
      record = new HrmAttendance({
        tenantId: req.tenantId,
        employeeId,
        date: day,
        checkIn: hhmm(when),
        checkInAt: when,
        status: 'present',
        method: src,
        deviceId: req.device._id,
        checkInPhoto: photo || undefined,
      });
      action = 'checkin';
    } else if (!record.checkInAt && !record.checkIn) {
      record.checkIn = hhmm(when);
      record.checkInAt = when;
      record.method = src;
      record.deviceId = req.device._id;
      if (photo) record.checkInPhoto = photo;
      action = 'checkin';
    } else {
      // Subsequent scan(s) → set/refresh check-out.
      record.checkOut = hhmm(when);
      record.checkOutAt = when;
      record.deviceId = req.device._id;
      if (photo) record.checkOutPhoto = photo;
      const inAt = record.checkInAt ? new Date(record.checkInAt) : null;
      if (inAt) record.hoursWorked = Math.max(0, +((when - inAt) / 3600000).toFixed(2));
      action = 'checkout';
    }

    await record.save();
    return success(res, {
      action,
      employee: { id: employee._id, name: `${employee.firstName} ${employee.lastName}`.trim() },
      record,
    }, action === 'checkin' ? 'Кириш қайд этилди' : 'Чиқиш қайд этилди');
  } catch (err) { next(err); }
});

module.exports = router;
