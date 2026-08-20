const mongoose = require('mongoose');

const custodySchema = new mongoose.Schema({
  tenantId:     { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant',  required: true, index: true },
  itemType:     { type: String, enum: ['material', 'equipment'], required: true },
  itemId:       { type: mongoose.Schema.Types.ObjectId, required: true },

  batchCode:    { type: String, index: true },

  quantity:     { type: Number, required: true, min: 0, default: 1 },
  warehouseId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse' },

  issuedTo:     { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  issuedBy:     { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  issuedAt:     { type: Date, default: Date.now },
  /** Equipment return deadline (end of day). Null = no deadline. */
  dueAt:        { type: Date, default: null },

  /**
   * Usta must confirm receipt from their profile.
   * Legacy rows without this field are treated as confirmed.
   */
  confirmationStatus: {
    type: String,
    enum: ['pending', 'confirmed'],
    default: 'confirmed',
    index: true,
  },
  confirmedAt: { type: Date, default: null },
  confirmedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },

  status:       { type: String, enum: ['active', 'closed'], default: 'active', index: true },
  closedAt:     { type: Date },
  closedReason: { type: String, enum: ['transferred', 'returned', 'site_returned'], default: null },
  transferredToBlock: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
  transferredToFloor: { type: Number, default: null },
  // Human floor label resolved from the block's podval/parking config at write
  // time, so history/exports display correctly without re-deriving the type.
  transferredToFloorLabel: { type: String, default: null },

  materialSnapshot: {
    name: String,
    sku: String,
    unit: String,
    category: String,
    brand: String,
    manufacturer: String,
    unitCost: Number,
    totalCost: Number,
    currency: { type: String, enum: ['UZS', 'USD'], default: 'UZS' },
  },
  equipmentSnapshot: {
    name: String,
    category: String,
    type: { type: String },
    brand: String,
    model: String,
    plateNumber: String,
    unitCost: Number,
    totalCost: Number,
  },
  notes: { type: String },
}, { timestamps: true });

custodySchema.index({ tenantId: 1, issuedTo: 1, status: 1 });
custodySchema.index({ tenantId: 1, itemType: 1, itemId: 1, status: 1 });

module.exports = mongoose.model('Custody', custodySchema);
