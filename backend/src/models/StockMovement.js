const mongoose = require('mongoose');

const stockMovementSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  materialId: { type: mongoose.Schema.Types.ObjectId, ref: 'Material', required: true },
  warehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true },
  type: {
    type: String,
    enum: ['receipt', 'issue', 'transfer', 'adjustment', 'return', 'writeoff', 'supplier_return'],
    required: true,
  },
  quantity: { type: Number, required: true },
  unitCost: { type: Number, default: 0 },
  totalCost: { type: Number, default: 0 },
  /** Cost currency for this movement (separate UZS / USD books). */
  currency: { type: String, enum: ['UZS', 'USD'], default: 'UZS' },
  /** USD→UZS rate captured on a foreign-currency receipt. */
  exchangeRate: { type: Number, default: null },
  stockBefore: { type: Number, default: 0 },
  stockAfter: { type: Number, default: 0 },
  targetStockBefore: { type: Number, default: 0 },
  targetStockAfter: { type: Number, default: 0 },
  reference: { type: String },
  batchNumber: { type: String },
  expiryDate: { type: Date },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
  stageId: { type: mongoose.Schema.Types.ObjectId, ref: 'Stage' },
  fromWarehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse' },
  toWarehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse' },
  supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier' },
  clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client' },
  invoiceNumber: { type: String },
  supplierName: { type: String },
  reasonCode: { type: String },
  actionLabel: { type: String },
  actorRole: { type: String },
  notes: { type: String },
  materialSnapshot: {
    name: String,
    sku: String,
    unit: String,
    category: String,
    brand: String,
    manufacturer: String,
  },
  documents: [{ name: String, url: String }],
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedAt: { type: Date },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'approved' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

stockMovementSchema.index({ tenantId: 1, materialId: 1, createdAt: -1 });
stockMovementSchema.index({ tenantId: 1, warehouseId: 1, createdAt: -1 });
stockMovementSchema.index({ tenantId: 1, projectId: 1 });

module.exports = mongoose.model('StockMovement', stockMovementSchema);
