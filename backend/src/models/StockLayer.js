const mongoose = require('mongoose');

/**
 * A cost layer / lot for FIFO inventory valuation.
 *
 * One document is created per goods receipt (Kirim) into a warehouse. It keeps
 * the ACTUAL price paid for that specific batch of goods, so old stock retains
 * its old price and new stock carries its own new price. Outgoing operations
 * (issue / writeoff / transfer / usta handover) consume layers oldest-first and
 * value each unit at the true price of the physical goods it came from.
 */
const stockLayerSchema = new mongoose.Schema({
  tenantId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  warehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true, index: true },
  materialId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Material', required: true, index: true },

  unitCost:     { type: Number, required: true, default: 0 },
  /** Money book for this lot — UZS and USD never mix (no FX). */
  currency:     { type: String, enum: ['UZS', 'USD'], default: 'UZS', index: true },
  receivedQty:  { type: Number, required: true, default: 0 }, // original quantity of this lot
  remainingQty: { type: Number, required: true, default: 0 }, // what's left on hand from this lot

  // FIFO ordering key — oldest layer is consumed first.
  receiptDate:  { type: Date, default: Date.now, index: true },

  // Traceability back to the receipt that created this lot.
  sourceMovementId: { type: mongoose.Schema.Types.ObjectId, ref: 'StockMovement' },
  supplierId:       { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier' },
  batchNumber:      { type: String },

  /** USD→UZS rate of the receipt document. Used on return of this lot. */
  exchangeRate:     { type: Number, default: null },

  // Marks a layer synthesised from pre-existing stock during migration.
  isOpening:  { type: Boolean, default: false },

  createdBy:  { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

// Fast lookup of a material's non-empty layers in FIFO order.
stockLayerSchema.index({ tenantId: 1, warehouseId: 1, materialId: 1, receiptDate: 1, _id: 1 });
stockLayerSchema.index({ tenantId: 1, warehouseId: 1, materialId: 1, remainingQty: 1 });

// A material may have at most ONE opening layer per warehouse. This makes the
// lazy opening-layer migration race-safe: two concurrent first-movements can't
// both insert an opening layer — the loser hits E11000 and no-ops.
stockLayerSchema.index(
  { tenantId: 1, warehouseId: 1, materialId: 1 },
  { unique: true, partialFilterExpression: { isOpening: true } },
);

module.exports = mongoose.model('StockLayer', stockLayerSchema);
