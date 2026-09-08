const mongoose = require('mongoose');

const smetaItemSchema = new mongoose.Schema({
  category: { type: String, enum: ['materials','labor','equipment','logistics','admin','other'], default: 'other' },
  description: { type: String, required: true, trim: true },
  unit:      { type: String, default: '' },
  qty:       { type: Number, default: 1, min: 0 },
  unitPrice: { type: Number, default: 0, min: 0 },
  amount:    { type: Number, default: 0, min: 0 },
  notes:     { type: String },
  // Warehouse catalog card — required for category=materials on save/approve.
  materialId: { type: mongoose.Schema.Types.ObjectId, ref: 'Material', default: null },
  // Smeta labor progress only: 0 / 50 / 100. Not used for materials.
  laborPct:  { type: Number, enum: [0, 50, 100], default: 0 },
  // Overspend tolerance for this line (admin-editable). Default 105 (= +5%).
  limitPct:  { type: Number, default: 105, min: 100, max: 500 },
}, { _id: true });

// Admin-approved extra budget beyond the line limitPct band.
const incrementSchema = new mongoose.Schema({
  amount:     { type: Number, required: true, min: 0 },
  reason:     { type: String, default: '' },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedAt: { type: Date, default: Date.now },
}, { _id: true });

const stageSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  name: { type: String, required: true },
  type: {
    type: String,
    enum: ['site_preparation', 'foundation', 'frame', 'walls', 'roofing', 'engineering', 'finishing', 'handover', 'custom'],
    default: 'custom'
  },
  // Free-text label when type === 'custom' (Бошқа).
  customTypeName: { type: String, default: '', trim: true },
  order: { type: Number, default: 0 },
  description: { type: String },
  status: { type: String, enum: ['pending', 'in_progress', 'completed', 'delayed', 'cancelled'], default: 'pending' },
  progress: { type: Number, min: 0, max: 100, default: 0 },
  plannedStart: { type: Date },
  plannedEnd: { type: Date },
  actualStart: { type: Date },
  actualEnd: { type: Date },
  budget: {
    planned: { type: Number, default: 0 },
    actual: { type: Number, default: 0 },
    materials: { type: Number, default: 0 },
    labor: { type: Number, default: 0 },
    equipment: { type: Number, default: 0 },
    logistics: { type: Number, default: 0 },
    admin: { type: Number, default: 0 }
  },
  contractors: [{ type: String }],
  photos: [{
    url: String,
    caption: String,
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    uploadedAt: { type: Date, default: Date.now }
  }],
  notes: { type: String },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },

  floorNumber: { type: Number, default: null },

  smetaItems:       { type: [smetaItemSchema], default: [] },
  smetaStatus:      { type: String, enum: ['draft', 'approved'], default: 'draft' },
  smetaApprovedBy:  { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  smetaApprovedAt:  { type: Date },
  // Stage-level default tolerance + admin money increments (same idea as floor smeta).
  limitPct:         { type: Number, default: 105, min: 100, max: 500 },
  increments:       { type: [incrementSchema], default: [] },
}, { timestamps: true });

stageSchema.virtual('delayDays').get(function() {
  if (!this.plannedEnd) return 0;
  const compareDate = this.actualEnd || new Date();
  const diff = compareDate - this.plannedEnd;
  return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)));
});

stageSchema.virtual('budgetVariance').get(function() {
  return ((this.budget.actual - this.budget.planned) / (this.budget.planned || 1)) * 100;
});

module.exports = mongoose.model('Stage', stageSchema);
