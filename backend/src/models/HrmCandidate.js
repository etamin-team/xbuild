const mongoose = require('mongoose');

const hrmCandidateSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  vacancyId: { type: mongoose.Schema.Types.ObjectId, ref: 'HrmVacancy', required: true },
  firstName: { type: String, required: true },
  lastName: { type: String, required: true },
  phone: { type: String },
  email: { type: String },
  source: { type: String, enum: ['website', 'referral', 'linkedin', 'headhunter', 'walk_in', 'other'], default: 'other' },
  stage: { type: String, enum: ['new', 'screening', 'interview', 'test', 'offer', 'hired', 'rejected'], default: 'new' },
  expectedSalary: { type: Number },
  resumeUrl: { type: String },
  notes: { type: String },
  interviewDate: { type: Date },
  rating: { type: Number, min: 0, max: 5, default: 0 },
  responsibleId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

module.exports = mongoose.model('HrmCandidate', hrmCandidateSchema);
