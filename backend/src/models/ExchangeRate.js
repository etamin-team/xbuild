const mongoose = require('mongoose');

const exchangeRateSchema = new mongoose.Schema({
  tenantId:   { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  date:       { type: Date, required: true },
  usdToUzs:   { type: Number, required: true },
  source:     { type: String, enum: ['manual', 'api'], default: 'manual' },
  note:       { type: String, default: '' },
  setBy:      { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

exchangeRateSchema.index({ tenantId: 1, date: 1 }, { unique: true });

module.exports = mongoose.model('ExchangeRate', exchangeRateSchema);
