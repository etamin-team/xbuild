const mongoose = require('mongoose');

const itemSchema = new mongoose.Schema({
  category:    { type: String, enum: ['materials','labor','equipment','logistics','admin','other'], default: 'materials' },
  description: { type: String, required: true, trim: true },
  unit:        { type: String, default: '' },
  qty:         { type: Number, default: 1, min: 0 },
  unitPrice:   { type: Number, default: 0, min: 0 },
  amount:      { type: Number, default: 0, min: 0 },
  notes:       { type: String, default: '' },
}, { _id: true });

const floorSmetaSchema = new mongoose.Schema({
  tenantId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  projectId:   { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
  floorNumber: { type: Number, required: true },
  label:       { type: String, default: '' },
  items:       { type: [itemSchema], default: [] },
  status:      { type: String, enum: ['draft','approved'], default: 'draft' },
  approvedBy:  { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedAt:  { type: Date },
  totalAmount: { type: Number, default: 0 },
  notes:       { type: String, default: '' },
}, { timestamps: true });

floorSmetaSchema.index({ tenantId: 1, projectId: 1, floorNumber: 1 }, { unique: true });

module.exports = mongoose.model('FloorSmeta', floorSmetaSchema);
