const mongoose = require('mongoose');

const projectSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  name: { type: String, required: true, trim: true },
  code: { type: String },
  address: { type: String, required: true },
  description: { type: String },
  blockName: { type: String, trim: true },
  floors: { type: Number, default: 0 },
  entrances: { type: Number, default: 0 },
  apartments: { type: Number, default: 0 },
  totalArea: { type: Number, default: 0 },
  status: {
    type: String,
    enum: ['planned', 'in_progress', 'on_hold', 'completed', 'cancelled'],
    default: 'planned'
  },
  startDate: { type: Date },
  endDate: { type: Date },
  actualEndDate: { type: Date },
  budget: {
    planned: { type: Number, default: 0 },
    actual: { type: Number, default: 0 }
  },
  responsibleUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  location: {
    lat: { type: Number },
    lng: { type: Number }
  },
  images: [{ type: String }],
  documents: [{
    name: String,
    url: String,
    type: String,
    uploadedAt: Date
  }],

  parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'SalesProject', default: null, index: true },

  isComplex: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

projectSchema.index({ tenantId: 1, status: 1 });
projectSchema.virtual('budgetVariance').get(function() {
  return this.budget.actual - this.budget.planned;
});

module.exports = mongoose.model('SalesProject', projectSchema);
