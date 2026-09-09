const mongoose = require('mongoose');

/**
 * Two brigade contracts on the same finishing work:
 * draft = planned qty before work, hard = naryad fact.
 * Not a sales-apartment DOCX.
 */
const brigadeContractSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  cellId: { type: mongoose.Schema.Types.ObjectId, ref: 'WorkJournalCell' },
  apartmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Apartment', default: undefined },
  workTypeId: { type: mongoose.Schema.Types.ObjectId, ref: 'WorkType', required: true },
  corridorFloor: { type: Number, default: undefined },
  floorNumber: { type: Number, default: null },
  unit: { type: String, default: 'м²', trim: true },
  ustaName: { type: String, default: '', trim: true },
  ustaId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },

  draftQty: { type: Number, default: null },
  draftAt: { type: Date, default: null },
  draftBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },

  hardQty: { type: Number, default: null },
  hardAt: { type: Date, default: null },
  hardBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },

  notes: { type: String, default: '', trim: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

brigadeContractSchema.pre('save', function dropEmptyKeys() {
  if (this.cellId == null) this.set('cellId', undefined);
  if (this.apartmentId == null) this.set('apartmentId', undefined);
  if (this.corridorFloor == null) this.set('corridorFloor', undefined);
});

brigadeContractSchema.index({ cellId: 1 }, { unique: true, sparse: true });
brigadeContractSchema.index(
  { tenantId: 1, apartmentId: 1, workTypeId: 1 },
  { unique: true, partialFilterExpression: { apartmentId: { $type: 'objectId' } } }
);
brigadeContractSchema.index(
  { tenantId: 1, projectId: 1, corridorFloor: 1, workTypeId: 1 },
  { unique: true, partialFilterExpression: { corridorFloor: { $type: 'number' } } }
);
brigadeContractSchema.index({ tenantId: 1, projectId: 1, createdAt: -1 });
brigadeContractSchema.index({ tenantId: 1, projectId: 1, ustaId: 1 });

module.exports = mongoose.model('BrigadeContract', brigadeContractSchema);
