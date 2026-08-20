const mongoose = require('mongoose');

const stageExpenseSchema = new mongoose.Schema({
  tenantId:        { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant',        required: true, index: true },
  stageId:         { type: mongoose.Schema.Types.ObjectId, ref: 'Stage',         required: true, index: true },
  projectId:       { type: mongoose.Schema.Types.ObjectId, ref: 'Project',       index: true },
  date:            { type: Date, required: true, default: Date.now },
  category:        { type: String, enum: ['materials','labor','equipment','logistics','admin','other'], default: 'other' },
  description:     { type: String, required: true, trim: true },
  unit:            { type: String, default: '' },
  qty:             { type: Number, default: 1, min: 0 },
  unitPrice:       { type: Number, default: 0, min: 0 },
  amount:          { type: Number, required: true, min: 0 },
  notes:           { type: String, trim: true },

  materialId:      { type: mongoose.Schema.Types.ObjectId, ref: 'Material' },
  warehouseId:     { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse' },
  stockMovementId: { type: mongoose.Schema.Types.ObjectId, ref: 'StockMovement' },
  stockBefore:     { type: Number },
  stockAfter:      { type: Number },

  manufacturer:    { type: String, default: '' },
  supplierId:      { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier' },
  supplierName:    { type: String, default: '' },
  naryadCellId:    { type: mongoose.Schema.Types.ObjectId, ref: 'WorkJournalCell' },
  /** Linked smeta plan row. Empty = «Сметасиз харажат». */
  smetaItemId:     { type: mongoose.Schema.Types.ObjectId },
  createdBy:       { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

stageExpenseSchema.pre('validate', function omitNullNaryad() {
  if (this.naryadCellId == null) this.set('naryadCellId', undefined);
});

stageExpenseSchema.index({ tenantId: 1, stageId: 1, date: -1 });
stageExpenseSchema.index({ tenantId: 1, projectId: 1, date: -1 });
stageExpenseSchema.index({ naryadCellId: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('StageExpense', stageExpenseSchema);
