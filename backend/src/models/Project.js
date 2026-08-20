const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');

function generateBlockQrCode() {
  // 8 uppercase hex chars, prefix BLK- for easy visual identification
  return `BLK-${uuidv4().replace(/-/g, '').slice(0, 8).toUpperCase()}`;
}

const projectSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  name: { type: String, required: true, trim: true },
  code: { type: String },
  address: { type: String, required: true },
  description: { type: String },
  blockName: { type: String, trim: true },
  floors: { type: Number, default: 0 },
  // Underground floors, typed explicitly. Podval levels come first (nearest the
  // ground: -1, -2, …), then parking levels below them. Legacy `basementFloors`
  // is kept for backward compatibility (total count) and used as a fallback when
  // the typed counts are unset.
  basementFloors: { type: Number, default: 0 }, // legacy total (podval + parking)
  podvalFloors:   { type: Number, default: 0 }, // # of Подвал levels
  parkingFloors:  { type: Number, default: 0 }, // # of Паркинг levels
  entrances: { type: Number, default: 0 },
  apartments: { type: Number, default: 0 },
  // totalArea = brutto (including corridors, stairs, lifts). livingArea = sellable
  // apartment area. Overall construction price / 1 m² uses livingArea only.
  totalArea: { type: Number, default: 0 },
  livingArea: { type: Number, default: 0 },
  status: {
    type: String,
    enum: ['planned', 'in_progress', 'on_hold', 'completed', 'cancelled'],
    default: 'planned'
  },
  startDate: { type: Date },
  endDate: { type: Date },
  actualEndDate: { type: Date },
  budget: {
    planned: { type: Number, default: 0 },
    actual: { type: Number, default: 0 }
  },
  responsibleUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  location: {
    lat: { type: Number },
    lng: { type: Number }
  },
  images: [{ type: String }],
  documents: [{
    name: String,
    url: String,
    type: String,
    uploadedAt: Date
  }],

  parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null, index: true },

  qrCode: { type: String, unique: true, sparse: true, index: true },

  isComplex: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

projectSchema.index({ tenantId: 1, status: 1 });
projectSchema.virtual('budgetVariance').get(function() {
  return this.budget.actual - this.budget.planned;
});

projectSchema.pre('validate', function() {
  // Auto-generate QR code for child projects (blocks) on create
  if (this.parentId && !this.qrCode) {
    this.qrCode = generateBlockQrCode();
  }
});

module.exports = mongoose.model('Project', projectSchema);
