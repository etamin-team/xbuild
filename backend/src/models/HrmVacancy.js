const mongoose = require('mongoose');

const hrmVacancySchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  title: { type: String, required: true },
  departmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'HrmDepartment' },
  description: { type: String },
  requirements: { type: String },
  salaryFrom: { type: Number, default: 0 },
  salaryTo: { type: Number, default: 0 },
  contractType: { type: String, enum: ['full_time', 'part_time', 'contract', 'intern'], default: 'full_time' },
  status: { type: String, enum: ['open', 'in_progress', 'closed', 'on_hold'], default: 'open' },
  deadline: { type: Date },
  openedAt: { type: Date, default: Date.now },
  closedAt: { type: Date },
  responsibleId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  candidatesCount: { type: Number, default: 0 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

module.exports = mongoose.model('HrmVacancy', hrmVacancySchema);
