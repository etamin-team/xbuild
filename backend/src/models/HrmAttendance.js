const mongoose = require('mongoose');

const hrmAttendanceSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'HrmEmployee', required: true },
  date: { type: Date, required: true },
  checkIn: { type: String },
  checkOut: { type: String },
  hoursWorked: { type: Number, default: 0 },
  status: { type: String, enum: ['present', 'absent', 'half_day', 'holiday', 'leave', 'remote'], default: 'present' },
  overtime: { type: Number, default: 0 },
  note: { type: String },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

hrmAttendanceSchema.index({ tenantId: 1, employeeId: 1, date: 1 });

module.exports = mongoose.model('HrmAttendance', hrmAttendanceSchema);
