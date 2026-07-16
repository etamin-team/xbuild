const mongoose = require('mongoose');
const { CATEGORIES, categoryForType } = require('../constants/equipment');

const equipmentSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  name: { type: String, required: true },
  category: { type: String, enum: [CATEGORIES.VEHICLE, CATEGORIES.TOOL], default: CATEGORIES.VEHICLE, index: true },
  type: { type: String },
  brand: { type: String },
  model: { type: String },
  plateNumber: { type: String },
  year: { type: Number },
  status: { type: String, enum: ['available', 'in_use', 'maintenance', 'broken', 'retired'], default: 'available' },
  assignedProject: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
  currentLocation: { type: String },
  gps: { lat: Number, lng: Number },
  fuelType: { type: String, enum: ['diesel', 'petrol', 'electric', 'gas', 'none'], default: 'diesel' },
  fuelConsumptionNorm: { type: Number, default: 0 },
  lastServiceDate: { type: Date },
  nextServiceDate: { type: Date },
  serviceMotoHours: { type: Number, default: 0 },
  totalMotoHours: { type: Number, default: 0 },
  fuelLog: [{
    date: Date,
    liters: Number,
    motoHours: Number,
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
    cost: Number,
    note: String
  }],
  serviceLog: [{
    date: Date,
    type: String,
    description: String,
    cost: Number,
    motoHours: Number,
    provider: String
  }],
  documents: [{ name: String, url: String }],
  /** Purchase / catalog price — used when issuing to usta (custody snapshot). */
  price: { type: Number, default: 0, min: 0 },
  /** Total pieces on hand (lesa / опалубка often > 1). */
  quantity: { type: Number, default: 1, min: 1 },
  /**
   * Pieces currently issued (active custody). Atomic $inc on issue / $inc(-n) on return.
   * No default — missing means “needs backfill from custody” (legacy docs).
   */
  issuedQuantity: { type: Number, min: 0 },
  /** Scan code for QR labels (unique per tenant when set). */
  qrCode: { type: String, trim: true, uppercase: true },
  isActive: { type: Boolean, default: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

equipmentSchema.index({ tenantId: 1, qrCode: 1 }, {
  unique: true,
  partialFilterExpression: { qrCode: { $type: 'string' } },
});
equipmentSchema.index({ tenantId: 1, plateNumber: 1 });

equipmentSchema.pre('validate', function syncCategory() {
  if (this.type && !this.isModified('category')) {
    this.category = categoryForType(this.type);
  } else if (this.type && this.isModified('type')) {
    this.category = categoryForType(this.type);
  }
});

module.exports = mongoose.model('Equipment', equipmentSchema);
