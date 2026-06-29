const mongoose = require('mongoose');

const warehouseSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  name: { type: String, required: true, trim: true },
  code: { type: String },
  address: { type: String },
  description: { type: String },
  manager: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  type: { type: String, enum: ['main', 'site', 'virtual'], default: 'main' },
  isActive: { type: Boolean, default: true },
  zones: [{
    name: String,
    code: String,
    description: String
  }],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

module.exports = mongoose.model('Warehouse', warehouseSchema);
