const mongoose = require('mongoose');

const workerSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  firstName: { type: String, required: true },
  lastName: { type: String, required: true },
  phone: { type: String },
  specialty: { type: String, required: true },
  skillLevel: { type: String, enum: ['junior', 'mid', 'senior', 'master'], default: 'mid' },
  dailyRate: { type: Number, default: 0 },
  contractType: { type: String, enum: ['daily', 'monthly', 'project'], default: 'daily' },
  assignedProject: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
  isActive: { type: Boolean, default: true },
  documents: [{ name: String, url: String }],
  attendance: [{
    date: Date,
    hoursWorked: Number,
    stageId: { type: mongoose.Schema.Types.ObjectId, ref: 'Stage' },
    task: String,
    efficiency: { type: Number, min: 0, max: 100 },
    notes: String
  }],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

module.exports = mongoose.model('Worker', workerSchema);
