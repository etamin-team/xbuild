const mongoose = require('mongoose');

const payrollItemSchema = new mongoose.Schema({
  type: { type: String, enum: ['earning', 'deduction'], required: true },
  label: { type: String, required: true },
  amount: { type: Number, required: true },
}, { _id: true });

const hrmPayrollSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'HrmEmployee', required: true },
  period: { type: String, required: true },
  baseSalary: { type: Number, required: true },
  items: [payrollItemSchema],
  grossSalary: { type: Number, default: 0 },
  totalDeductions: { type: Number, default: 0 },
  netSalary: { type: Number, default: 0 },
  daysWorked: { type: Number, default: 0 },
  daysAbsent: { type: Number, default: 0 },
  overtimeHours: { type: Number, default: 0 },
  status: { type: String, enum: ['draft', 'approved', 'paid'], default: 'draft' },
  paidAt: { type: Date },
  notes: { type: String },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

hrmPayrollSchema.index({ tenantId: 1, employeeId: 1, period: 1 }, { unique: true });

module.exports = mongoose.model('HrmPayroll', hrmPayrollSchema);
