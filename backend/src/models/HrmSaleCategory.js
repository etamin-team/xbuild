const mongoose = require('mongoose');

const hrmSaleCategorySchema = new mongoose.Schema({
  tenantId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  name:        { type: String, required: true },
  code:        { type: String },
  description: { type: String },
  unit:        { type: String, enum: ['amount', 'count'], default: 'amount' },
  color:       { type: String, default: '#3b82f6' },
  isActive:    { type: Boolean, default: true },
  createdBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

hrmSaleCategorySchema.index({ tenantId: 1, name: 1 });

module.exports = mongoose.model('HrmSaleCategory', hrmSaleCategorySchema);
