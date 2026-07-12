const mongoose = require('mongoose');

const hrmAttendanceSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'HrmEmployee', required: true },
  date: { type: Date, required: true },
  checkIn: { type: String },   // "HH:MM" (manual entry / display)
  checkOut: { type: String },  // "HH:MM"
  // Precise event timestamps (set by the Face ID / kiosk scanner).
  checkInAt: { type: Date },
  checkOutAt: { type: Date },
  hoursWorked: { type: Number, default: 0 },
  status: { type: String, enum: ['present', 'absent', 'half_day', 'holiday', 'leave', 'remote'], default: 'present' },
  overtime: { type: Number, default: 0 },
  note: { type: String },
  // How this record was created + which terminal recorded it.
  method: { type: String, enum: ['manual', 'face_id', 'qr'], default: 'manual' },
  deviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'HrmDevice', default: null },
  checkInPhoto: { type: String },   // proof-of-scan snapshot (optional)
  checkOutPhoto: { type: String },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

hrmAttendanceSchema.index({ tenantId: 1, employeeId: 1, date: 1 });

module.exports = mongoose.model('HrmAttendance', hrmAttendanceSchema);
