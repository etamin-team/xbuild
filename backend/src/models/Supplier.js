const mongoose = require('mongoose');

const supplierMaterialSchema = new mongoose.Schema({
  materialId: { type: mongoose.Schema.Types.ObjectId, ref: 'Material', required: true },
  /** Default unit cost on warehouse кирим (admin / storekeeper / supplier_head) */
  unitPrice: { type: Number, default: 0, min: 0 },
  currency: { type: String, enum: ['UZS', 'USD'], default: 'UZS' },
  /** Synced to Material.minStock when pricing is saved */
  minStock: { type: Number, default: 0, min: 0 },
}, { _id: false });

const supplierEquipmentSchema = new mongoose.Schema({
  equipmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Equipment', required: true },
  unitPrice: { type: Number, default: 0, min: 0 },
  currency: { type: String, enum: ['UZS', 'USD'], default: 'UZS' },
}, { _id: false });

const supplierSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  name: { type: String, required: true, trim: true },
  contactPerson: { type: String, trim: true },
  phone: { type: String, trim: true },
  email: { type: String, trim: true },
  address: { type: String, trim: true },
  inn: { type: String, trim: true },
  bankAccount: { type: String, trim: true },
  notes: { type: String },
  /** Materials this supplier can deliver; omborchi assigns + prices with admin/supplier_head */
  materials: { type: [supplierMaterialSchema], default: [] },
  /** Equipment / uskunalar linked to this supplier */
  equipment: { type: [supplierEquipmentSchema], default: [] },
  isActive: { type: Boolean, default: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

supplierSchema.index({ tenantId: 1, name: 1 });
supplierSchema.index({ tenantId: 1, 'materials.materialId': 1 });
supplierSchema.index({ tenantId: 1, 'equipment.equipmentId': 1 });

module.exports = mongoose.model('Supplier', supplierSchema);
