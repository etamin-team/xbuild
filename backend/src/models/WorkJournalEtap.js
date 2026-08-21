const mongoose = require('mongoose');

const workJournalEtapSchema = new mongoose.Schema({
  tenantId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  name:      { type: String, required: true, trim: true },
  sortOrder: { type: Number, default: 0 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

workJournalEtapSchema.index({ tenantId: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('WorkJournalEtap', workJournalEtapSchema);
