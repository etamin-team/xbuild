const mongoose = require('mongoose');

const materialRequestSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  items: [{
    materialId: { type: mongoose.Schema.Types.ObjectId, ref: 'Material', required: true },
    quantity: { type: Number, required: true, min: 0.001 },
    name: String,
    unit: String,
    sku: String,
  }],
  blockId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
  stageId: { type: mongoose.Schema.Types.ObjectId, ref: 'Stage', default: null },
  floor: { type: Number, required: true },
  floorLabel: { type: String, default: null },
  requestedFor: { type: Date, default: null },
  notes: { type: String, default: '' },
  status: {
    type: String,
    enum: ['pending', 'collecting', 'awaiting_stock', 'rejected', 'fulfilled', 'cancelled'],
    default: 'pending',
    index: true,
  },
  warehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', default: null },
  collectingBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  collectingAt: { type: Date, default: null },
  awaitingStockBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  awaitingStockAt: { type: Date, default: null },
  expectedStockAt: { type: Date, default: null },
  rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  rejectedAt: { type: Date, default: null },
  rejectReason: { type: String, default: '' },
  fulfilledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  fulfilledAt: { type: Date, default: null },
  custodyBatchCode: { type: String, default: null },
}, { timestamps: true });

materialRequestSchema.index({ tenantId: 1, status: 1, createdAt: -1 });
materialRequestSchema.index({ tenantId: 1, requestedBy: 1, createdAt: -1 });

module.exports = mongoose.model('MaterialRequest', materialRequestSchema);
