const mongoose = require('mongoose');

const documentSchema = new mongoose.Schema({
  name: { type: String, required: true },
  url: { type: String },
  type: { type: String },
  content: { type: String },
  saleId: { type: mongoose.Schema.Types.ObjectId, ref: 'DepartmentSale' },
  createdAt: { type: Date, default: Date.now }
}, { _id: true });

const clientSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  firstName: { type: String, required: true },
  lastName: { type: String, required: true },
  middleName: { type: String },
  phone: { type: String, required: true },
  phone2: { type: String },
  email: { type: String },
  address: { type: String },
  passportNumber: { type: String },
  passportIssued: { type: String },
  birthDate: { type: Date },
  type: { type: String, enum: ['individual', 'company'], default: 'individual' },
  companyName: { type: String },
  inn: { type: String },
  source: { type: String, enum: ['website', 'referral', 'instagram', 'telegram', 'call', 'walk_in', 'social_media', 'advertisement', 'cold_call', 'other'], default: 'other' },
  status: { type: String, enum: ['new', 'interested', 'meeting', 'reserved', 'sold', 'lost'], default: 'new' },
  kanbanOrder: { type: Number, default: 0 },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  tags: [String],
  notes: { type: String },
  pinfl: { type: String },
  documents: [documentSchema],
  activities: [{
    type: { type: String, enum: ['call', 'meeting', 'email', 'note', 'status_change'] },
    description: String,
    date: Date,
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  }],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

clientSchema.virtual('fullName').get(function() {
  return `${this.lastName} ${this.firstName}${this.middleName ? ' ' + this.middleName : ''}`;
});

module.exports = mongoose.model('SalesClient', clientSchema);
