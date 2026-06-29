const mongoose = require('mongoose');

const generatedContractSchema = new mongoose.Schema({
  tenantId:   { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant',           required: true, index: true },
  saleId:     { type: mongoose.Schema.Types.ObjectId, ref: 'DepartmentSale',   required: true, index: true },
  templateId: { type: mongoose.Schema.Types.ObjectId, ref: 'ContractTemplate', required: true },
  templateName: { type: String, default: '' },

  fileName:    { type: String, default: '' },
  docxUrl:     { type: String, default: '' },
  docxKey:     { type: String, default: '' },
  pdfUrl:      { type: String, default: '' },
  pdfKey:      { type: String, default: '' },
  pdfSkipped:  { type: Boolean, default: false },
  pdfError:    { type: String, default: '' },

  fields:        { type: mongoose.Schema.Types.Mixed, default: {} },
  mixedPayment:  {
    cashAmount:     { type: Number, default: 0 },
    mortgageAmount: { type: Number, default: 0 },
  },

  generatedBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  generatedByName: { type: String, default: '' },
}, { timestamps: true });

generatedContractSchema.index({ tenantId: 1, saleId: 1, createdAt: -1 });

module.exports = mongoose.model('GeneratedContract', generatedContractSchema);
