const mongoose = require('mongoose');

const hrmSalesRecordSchema = new mongoose.Schema({
  tenantId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  employeeId:  { type: mongoose.Schema.Types.ObjectId, ref: 'HrmEmployee', required: true },
  categoryId:  { type: mongoose.Schema.Types.ObjectId, ref: 'HrmSaleCategory', default: null },
  date:        { type: Date, required: true },
  amount:      { type: Number, default: 0 },
  count:       { type: Number, default: 1 },
  description: { type: String },
  clientName:  { type: String },
  notes:       { type: String },

  sourceType:  { type: String, enum: ['apartment_sale', 'manual'], default: 'manual' },
  sourceId:    { type: mongoose.Schema.Types.ObjectId, default: null },
  status:      { type: String, enum: ['pending', 'confirmed', 'cancelled'], default: 'confirmed' },
  createdBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

hrmSalesRecordSchema.index({ tenantId: 1, employeeId: 1, date: 1 });
hrmSalesRecordSchema.index({ tenantId: 1, sourceType: 1, sourceId: 1 }, { sparse: true });

module.exports = mongoose.model('HrmSalesRecord', hrmSalesRecordSchema);
