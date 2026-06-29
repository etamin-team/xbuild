const mongoose = require('mongoose');

const saleHistorySchema = new mongoose.Schema({
  saleId:              { type: mongoose.Schema.Types.ObjectId, ref: 'DepartmentSale' },
  clientId:            { type: mongoose.Schema.Types.ObjectId, ref: 'SalesClient' },
  clientName:          { type: String },
  contractNumber:      { type: String },
  paymentType:         { type: String },
  totalPrice:          { type: Number, default: 0 },
  totalPaid:           { type: Number, default: 0 },
  soldAt:              { type: Date },
  cancelledAt:         { type: Date },
  cancellationReason:  { type: String },
  status:              { type: String, enum: ['sold', 'cancelled', 'completed'], default: 'sold' },
}, { _id: true, timestamps: false });

const apartmentSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  number: { type: String, required: true },
  floor: { type: Number, required: true },
  entrance: { type: Number, default: 1 },
  rooms: { type: Number, default: 1 },
  area: { type: Number, required: true },
  pricePerSqm: { type: Number, default: 0 },
  totalPrice: { type: Number, default: 0 },
  status: { type: String, enum: ['available', 'reserved', 'sold', 'blocked'], default: 'available' },
  type: { type: String, enum: ['studio', '1br', '2br', '3br', '4br+', 'commercial'], default: '1br' },
  unitType: { type: String, enum: ['apartment', 'basement', 'parking'], default: 'apartment' },
  features: [String],
  floor_plan_image: { type: String },
  floor_plan_images: { type: [String], default: [] },
  view: { type: String, enum: ['street', 'courtyard', 'both'] },
  clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client' },
  saleId: { type: mongoose.Schema.Types.ObjectId, ref: 'DepartmentSale' },
  reservedUntil: { type: Date },
  hasBalcony: { type: Boolean, default: false },
  balconyView: { type: String, enum: ['outside', 'inside'], default: null },
  costPrice: { type: Number, default: 0 },
  notes: { type: String },
  position: { type: Number },
  linkedUnitId: { type: mongoose.Schema.Types.ObjectId, ref: 'SalesApartment', default: null },
  linkedUnitAt: { type: Date, default: null },
  linkedBasementId: { type: mongoose.Schema.Types.ObjectId, ref: 'SalesApartment', default: null },
  linkedBasementAt: { type: Date, default: null },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  saleHistory: { type: [saleHistorySchema], default: [] },
}, { timestamps: true, collection: 'apartments' });

apartmentSchema.index({ tenantId: 1, projectId: 1, number: 1 }, { unique: true });
apartmentSchema.virtual('profit').get(function() {
  return this.totalPrice - this.costPrice;
});
apartmentSchema.virtual('margin').get(function() {
  if (!this.costPrice) return 0;
  return ((this.totalPrice - this.costPrice) / this.costPrice) * 100;
});

module.exports = mongoose.model('SalesApartment', apartmentSchema);
