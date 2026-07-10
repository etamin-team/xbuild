const mongoose = require('mongoose');

const buxgalteriyaInvoiceSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },

  invoiceNumber: { type: String, required: true, trim: true },
  clientName: { type: String, required: true, trim: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null },

  amount: { type: Number, required: true, min: 0 },
  paidAmount: { type: Number, default: 0, min: 0 },
  currency: { type: String, enum: ['UZS', 'USD'], default: 'UZS' },

  issueDate: { type: Date, required: true },
  dueDate: { type: Date, required: true },
  status: { type: String, enum: ['draft', 'sent', 'paid', 'void'], default: 'draft', index: true },
  notes: { type: String, default: '', trim: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

buxgalteriyaInvoiceSchema.index({ tenantId: 1, invoiceNumber: 1 }, { unique: true });
buxgalteriyaInvoiceSchema.index({ tenantId: 1, dueDate: 1, status: 1 });

module.exports = mongoose.model('BuxgalteriyaInvoice', buxgalteriyaInvoiceSchema);
