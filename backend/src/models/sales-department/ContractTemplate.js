const mongoose = require('mongoose');

const contractTemplateSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },

  isGlobal: { type: Boolean, default: false, index: true },
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  paymentTypes: {
    type: [String],
    enum: ['cash', 'installment', 'mortgage', 'mixed'],
    default: ['installment', 'mortgage', 'mixed'],
  },

  fileUrl: { type: String, required: true },
  fileKey: { type: String, required: true },

  originalFileUrl: { type: String, default: '' },
  originalFileKey: { type: String, default: '' },

  previewPdfUrl: { type: String, default: '' },
  previewPdfKey: { type: String, default: '' },
  originalName: { type: String, required: true },
  size: { type: Number, default: 0 },
  placeholders: { type: [String], default: [] },

  mappings: {
    type: [{
      _id: false,
      search: { type: String, required: true },
      placeholder: { type: String, required: true },
    }],
    default: [],
  },
  isActive: { type: Boolean, default: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

contractTemplateSchema.index({ tenantId: 1, isActive: 1, paymentTypes: 1 });
contractTemplateSchema.index({ isGlobal: 1, isActive: 1 });

module.exports = mongoose.model('ContractTemplate', contractTemplateSchema);
