const mongoose = require('mongoose');

const promoCodeSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true },
  description: { type: String, default: '' },
  type: {
    type: String,
    enum: ['percent', 'fixed', 'days'],
    required: true,
  },
  value: { type: Number, required: true, min: 0 },
  validUntil: { type: Date, default: null },
  maxUses: { type: Number, default: 1 },
  usedCount: { type: Number, default: 0 },
  usedBy: [{
    tenantId:      { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant' },
    tenantName:    { type: String },
    usedAt:        { type: Date, default: Date.now },

    saleId:        { type: mongoose.Schema.Types.ObjectId, ref: 'DepartmentSale' },
    apartmentId:   { type: mongoose.Schema.Types.ObjectId, ref: 'SalesApartment' },
    apartmentNumber: { type: String },
    clientId:      { type: mongoose.Schema.Types.ObjectId, ref: 'SalesClient' },
    clientName:    { type: String },
    appliedById:   { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    appliedByName: { type: String },
    appliedByRole: { type: String },
    discountAmount:{ type: Number },
    originalPrice: { type: Number },
  }],

  scope:    { type: String, enum: ['all', 'tenant'], default: 'all' },
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', default: null },
  isActive: { type: Boolean, default: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

module.exports = mongoose.model('SalesPromoCode', promoCodeSchema);
