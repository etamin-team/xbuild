const mongoose = require('mongoose');

const purchaseItemSchema = new mongoose.Schema({
  materialId: { type: mongoose.Schema.Types.ObjectId, ref: 'Material', required: true },
  name: { type: String, required: true },
  sku: { type: String },
  unit: { type: String, required: true },
  category: { type: String },
  quantity: { type: Number, required: true, min: 0 },
  unitPrice: { type: Number, required: true, min: 0 },
  totalPrice: { type: Number, default: 0 },
  batchNumber: { type: String },
  receivedQuantity: { type: Number, default: 0 },
}, { _id: true });

const purchaseSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  number: { type: String, required: true },
  type: { type: String, enum: ['order', 'receipt'], required: true },
  status: {
    type: String,
    enum: ['draft', 'confirmed', 'received', 'cancelled'],
    default: 'draft',
  },
  supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier' },
  supplierName: { type: String },
  warehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse' },
  date: { type: Date, default: Date.now },
  expectedDate: { type: Date },
  responsibleId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  invoiceNumber: { type: String },
  items: [purchaseItemSchema],
  totalAmount: { type: Number, default: 0 },
  notes: { type: String },
  receivedAt: { type: Date },
  receivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

purchaseSchema.index({ tenantId: 1, createdAt: -1 });
purchaseSchema.index({ tenantId: 1, type: 1, status: 1 });

module.exports = mongoose.model('Purchase', purchaseSchema);
