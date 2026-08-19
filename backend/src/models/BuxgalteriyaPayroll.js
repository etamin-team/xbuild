const mongoose = require('mongoose');

const buxgalteriyaPayrollSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'HrmEmployee', default: null, index: true },
  employeeName: { type: String, default: '', trim: true },

  period: { type: String, required: true, match: /^\d{4}-\d{2}$/ },

  amount: { type: Number, required: true, min: 0, default: 0 },
  currency: { type: String, enum: ['UZS', 'USD'], default: 'UZS' },

  status: { type: String, enum: ['paid', 'planned'], default: 'paid' },
  paymentDate: { type: Date, required: true },
  paidAt: { type: Date },

  paymentMethod: {
    type: String,
    enum: ['bank_transfer', 'cash', 'card', 'other'],
    default: 'bank_transfer',
  },

  notes: { type: String, default: '', trim: true },
  naryadCellId: { type: mongoose.Schema.Types.ObjectId, ref: 'WorkJournalCell' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

buxgalteriyaPayrollSchema.index({ tenantId: 1, period: -1, createdAt: -1 });
buxgalteriyaPayrollSchema.index({ tenantId: 1, status: 1, period: 1 });
buxgalteriyaPayrollSchema.index({ naryadCellId: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('BuxgalteriyaPayroll', buxgalteriyaPayrollSchema);
