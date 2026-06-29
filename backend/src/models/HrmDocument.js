const mongoose = require('mongoose');

const hrmDocumentSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'HrmEmployee', required: true },
  type: { type: String, enum: ['contract', 'id_card', 'diploma', 'certificate', 'order', 'other'], default: 'other' },
  title: { type: String, required: true },
  fileUrl: { type: String },
  fileName: { type: String },
  fileSize: { type: Number },
  expiresAt: { type: Date },
  notes: { type: String },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

module.exports = mongoose.model('HrmDocument', hrmDocumentSchema);
