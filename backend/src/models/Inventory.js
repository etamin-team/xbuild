const mongoose = require('mongoose');

const inventoryItemSchema = new mongoose.Schema({
  materialId: { type: mongoose.Schema.Types.ObjectId, ref: 'Material', required: true },
  name: { type: String, required: true },
  sku: { type: String },
  unit: { type: String },
  category: { type: String },
  brand: { type: String },
  openingStock: { type: Number, default: 0 },
  received: { type: Number, default: 0 },
  issued: { type: Number, default: 0 },
  expectedStock: { type: Number, default: 0 },
  actualStock: { type: Number, default: null },
  difference: { type: Number, default: 0 },
  unitCost: { type: Number, default: 0 },
  totalValue: { type: Number, default: 0 },
}, { _id: true });

const inventorySchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  number: { type: String, required: true },
  warehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true },
  status: { type: String, enum: ['draft', 'in_progress', 'completed'], default: 'draft' },
  periodStart: { type: Date, required: true },
  periodEnd: { type: Date, required: true },
  responsibleId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  items: [inventoryItemSchema],
  notes: { type: String },
  completedAt: { type: Date },
  completedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

inventorySchema.index({ tenantId: 1, warehouseId: 1, createdAt: -1 });

module.exports = mongoose.model('Inventory', inventorySchema);
