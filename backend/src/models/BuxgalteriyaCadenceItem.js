const mongoose = require('mongoose');

const buxgalteriyaCadenceItemSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },

  type: { type: String, enum: ['expense', 'income'], required: true, index: true },
  name: { type: String, required: true, trim: true },
  category: { type: String, default: '', trim: true },

  amount: { type: Number, required: true, min: 0, default: 0 },
  currency: { type: String, enum: ['UZS', 'USD'], default: 'UZS' },

  cadence: {
    type: String,
    enum: ['monthly', 'quarterly', 'yearly', 'custom'],
    default: 'monthly',
  },

  dueDate: { type: Date, required: true, index: true },
  status: { type: String, enum: ['pending', 'paid', 'overdue'], default: 'pending', index: true },
  paidAt: { type: Date },

  notes: { type: String, default: '', trim: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

buxgalteriyaCadenceItemSchema.index({ tenantId: 1, type: 1, dueDate: 1 });
buxgalteriyaCadenceItemSchema.index({ tenantId: 1, status: 1, dueDate: 1 });

module.exports = mongoose.model('BuxgalteriyaCadenceItem', buxgalteriyaCadenceItemSchema);
