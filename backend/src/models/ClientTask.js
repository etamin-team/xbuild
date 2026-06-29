const mongoose = require('mongoose');

const clientTaskSchema = new mongoose.Schema({
  tenantId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  clientId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Client', required: true, index: true },
  saleId:      { type: mongoose.Schema.Types.ObjectId, ref: 'Sale' },
  type: {
    type: String,
    enum: ['call', 'meeting', 'payment_reminder', 'email', 'other'],
    default: 'call',
  },
  title:       { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  dueDate:     { type: Date, required: true },
  status: {
    type: String,
    enum: ['pending', 'in_progress', 'completed', 'cancelled'],
    default: 'pending',
  },
  priority:    { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
  assignedTo:  { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  completedAt: { type: Date },
  completedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  result:      { type: String, default: '' },
  createdBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

clientTaskSchema.index({ tenantId: 1, dueDate: 1, status: 1 });
clientTaskSchema.index({ tenantId: 1, assignedTo: 1, status: 1 });

module.exports = mongoose.model('ClientTask', clientTaskSchema);
