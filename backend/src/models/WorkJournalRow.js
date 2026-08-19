const mongoose = require('mongoose');

const workJournalRowSchema = new mongoose.Schema({
  tenantId:      { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  projectId:     { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  apartmentId:   { type: mongoose.Schema.Types.ObjectId, ref: 'Apartment', required: true },
  seniorUstaId:  { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  inspectorId:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

workJournalRowSchema.index({ tenantId: 1, apartmentId: 1 }, { unique: true });

module.exports = mongoose.model('WorkJournalRow', workJournalRowSchema);
