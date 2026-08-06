const mongoose = require('mongoose');

const warehouseStockSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  warehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true, index: true },
  materialId: { type: mongoose.Schema.Types.ObjectId, ref: 'Material', required: true, index: true },
  name: { type: String, required: true, trim: true },
  sku: { type: String, trim: true },
  category: { type: String, trim: true },
  unit: { type: String, trim: true },
  brand: { type: String, trim: true },
  manufacturer: { type: String, trim: true },
  description: { type: String, trim: true },
  location: { type: String, trim: true },
  minStock: { type: Number, default: 0 },
  currentStock: { type: Number, default: 0 },
  /** Display avg of remaining UZS layers (legacy / primary display). */
  currentCost: { type: Number, default: 0 },
  lastPurchasePrice: { type: Number, default: 0 },
  /** Per-currency inventory books — never blended across currencies. */
  currentCostUZS: { type: Number, default: 0 },
  currentCostUSD: { type: Number, default: 0 },
  stockValueUZS: { type: Number, default: 0 },
  stockValueUSD: { type: Number, default: 0 },
  lastPurchasePriceUZS: { type: Number, default: 0 },
  lastPurchasePriceUSD: { type: Number, default: 0 },
  qtyUZS: { type: Number, default: 0 },
  qtyUSD: { type: Number, default: 0 },
  totalReceived: { type: Number, default: 0 },
  totalIssued: { type: Number, default: 0 },
  totalTransferredIn: { type: Number, default: 0 },
  totalTransferredOut: { type: Number, default: 0 },
  totalWrittenOff: { type: Number, default: 0 },
  totalAdjusted: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
  lastMovementAt: { type: Date },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

warehouseStockSchema.index({ tenantId: 1, warehouseId: 1, materialId: 1 }, { unique: true });
warehouseStockSchema.index({ tenantId: 1, warehouseId: 1, name: 1 });

module.exports = mongoose.model('WarehouseStock', warehouseStockSchema);
