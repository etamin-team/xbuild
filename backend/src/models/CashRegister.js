const mongoose = require('mongoose');

const cashRegisterSchema = new mongoose.Schema({
  tenantId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  name:        { type: String, required: true, trim: true },
  branch:      { type: String, trim: true, default: '' },
  description: { type: String, default: '' },
  currencies:  { type: [String], enum: ['UZS', 'USD'], default: ['UZS'] },
  balanceUZS:  { type: Number, default: 0 },
  balanceUSD:  { type: Number, default: 0 },
  isActive:    { type: Boolean, default: true },
  createdBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

cashRegisterSchema.index({ tenantId: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('CashRegister', cashRegisterSchema);
