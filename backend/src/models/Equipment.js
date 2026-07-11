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
  isActive: { type: Boolean, default: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

equipmentSchema.pre('validate', function syncCategory(next) {
  if (this.type && !this.isModified('category')) {
    this.category = categoryForType(this.type);
  } else if (this.type && this.isModified('type')) {
    this.category = categoryForType(this.type);
  }
  next();
});

module.exports = mongoose.model('Equipment', equipmentSchema);
