const mongoose = require('mongoose');

const kpiSchema = new mongoose.Schema({
  name: { type: String, required: true },
  target: { type: Number },
  actual: { type: Number },
  unit: { type: String },
  weight: { type: Number, default: 1 },
  score: { type: Number, min: 0, max: 100, default: 0 },
}, { _id: true });

const hrmPerformanceSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'HrmEmployee', required: true },
  period: { type: String, required: true },
  periodType: { type: String, enum: ['monthly', 'quarterly', 'annual'], default: 'quarterly' },
  kpis: [kpiSchema],
  overallScore: { type: Number, min: 0, max: 100, default: 0 },
  rating: { type: String, enum: ['excellent', 'good', 'satisfactory', 'needs_improvement', 'unsatisfactory'], default: 'satisfactory' },
  reviewerComment: { type: String },
  selfComment: { type: String },
  status: { type: String, enum: ['draft', 'self_review', 'manager_review', 'completed'], default: 'draft' },
  reviewerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reviewedAt: { type: Date },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

module.exports = mongoose.model('HrmPerformance', hrmPerformanceSchema);
