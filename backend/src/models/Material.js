const mongoose = require('mongoose');

const materialSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  name: { type: String, required: true, trim: true },
  sku: { type: String, trim: true },
  barcode: { type: String },
  category: { type: String, required: true },
  unit: { type: String, required: true, default: 'шт' },
  brand: { type: String, required: true, trim: true },
  manufacturer: { type: String, required: true, trim: true },
  description: { type: String },
  images: [{ type: String }],
  /** Attached files (photos, PDF, docs) uploaded via /storage/upload. */
  files: [{
    url: { type: String, required: true },
    name: { type: String, default: '' },
    mimeType: { type: String, default: '' },
    size: { type: Number, default: 0 },
  }],
  specifications: { type: mongoose.Schema.Types.Mixed },
  minStock: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
  warehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse' },
  location: { type: String },
  costingMethod: { type: String, enum: ['fifo', 'lifo', 'average'], default: 'fifo' },
  currentStock: { type: Number, default: 0 },
  currentCost: { type: Number, default: 0 },
  lastPurchasePrice: { type: Number, default: 0 },
  /** Catalog next-кирим price in USD (separate from UZS currentCost). */
  currentCostUSD: { type: Number, default: 0 },
  lastPurchasePriceUSD: { type: Number, default: 0 },
  priceHistory: [{
    price: Number,
    date: Date,
    currency: { type: String, enum: ['UZS', 'USD'], default: 'UZS' },
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier' }
  }],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

materialSchema.index({ tenantId: 1, sku: 1 });
materialSchema.index({ tenantId: 1, category: 1 });
// Enforce barcode uniqueness per tenant (only for docs that actually have a barcode).
materialSchema.index(
  { tenantId: 1, barcode: 1 },
  { unique: true, partialFilterExpression: { barcode: { $type: 'string' } } },
);

module.exports = mongoose.model('Material', materialSchema);
