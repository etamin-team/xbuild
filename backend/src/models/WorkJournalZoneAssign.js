const mongoose = require('mongoose');

/** People on a floor for a stage (bosqich). Legacy zone field kept for old rows. */
const schema = new mongoose.Schema({
  tenantId:      { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  projectId:     { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  stageId:       { type: mongoose.Schema.Types.ObjectId, ref: 'Stage', default: null, index: true },
  zone:          { type: String, enum: ['ichki', 'tashqi', 'koridor'], default: null },
  floorNumber:   { type: Number, default: null },
  seniorUstaId:  { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  inspectorId:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

schema.index(
  { tenantId: 1, projectId: 1, stageId: 1, floorNumber: 1 },
  { unique: true, partialFilterExpression: { stageId: { $type: 'objectId' } } },
);
schema.index(
  { tenantId: 1, projectId: 1, zone: 1, floorNumber: 1 },
  { unique: true, partialFilterExpression: { zone: { $type: 'string' }, stageId: null } },
);

module.exports = mongoose.model('WorkJournalZoneAssign', schema);
