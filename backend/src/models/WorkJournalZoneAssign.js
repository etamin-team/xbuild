const mongoose = require('mongoose');

/** People on a floor for ички/ташқи, or one pair for the whole block (коридор). */
const schema = new mongoose.Schema({
  tenantId:      { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  projectId:     { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  zone:          { type: String, enum: ['ichki', 'tashqi', 'koridor'], required: true },
  floorNumber:   { type: Number, default: null },
  seniorUstaId:  { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  inspectorId:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

schema.index({ tenantId: 1, projectId: 1, zone: 1, floorNumber: 1 }, { unique: true });

module.exports = mongoose.model('WorkJournalZoneAssign', schema);
