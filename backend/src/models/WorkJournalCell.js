const mongoose = require('mongoose');

const workJournalCellSchema = new mongoose.Schema({
  tenantId:          { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  projectId:         { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  apartmentId:       { type: mongoose.Schema.Types.ObjectId, ref: 'Apartment', required: true, index: true },
  workTypeId:        { type: mongoose.Schema.Types.ObjectId, ref: 'WorkType', required: true, index: true },
  floorNumber:       { type: Number, default: null },
  ustaPercent:       { type: Number, default: null },
  inspectorPercent:  { type: Number, default: null },
  percentChangedAt:  { type: Date, default: null },
  closedAt:          { type: Date, default: null },
  closedBy:          { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  naryadQty:         { type: Number, default: null },
  naryadUnit:        { type: String, default: 'м²' },
  naryadAt:          { type: Date, default: null },
  naryadBy:          { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

workJournalCellSchema.index(
  { tenantId: 1, apartmentId: 1, workTypeId: 1 },
  { unique: true }
);
workJournalCellSchema.index({ tenantId: 1, projectId: 1, closedAt: 1, naryadAt: 1 });

module.exports = mongoose.model('WorkJournalCell', workJournalCellSchema);
