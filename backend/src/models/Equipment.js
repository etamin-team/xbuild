const mongoose = require('mongoose');

const equipmentSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  name: { type: String, required: true },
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

module.exports = mongoose.model('Equipment', equipmentSchema);
