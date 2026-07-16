const mongoose = require('mongoose');

const paymentScheduleSchema = new mongoose.Schema({
  dueDate: { type: Date, required: true },
  amount: { type: Number, required: true },
  principalAmount: { type: Number, default: 0 },
  paidDate: { type: Date },
  paidAmount: { type: Number, default: 0 },
  reserveApplied: { type: Number, default: 0 },
  status: { type: String, enum: ['unpaid', 'paid', 'partial', 'overdue'], default: 'unpaid' },
  note: { type: String },
  paymentMethod: { type: String, enum: ['cash', 'bank_transfer', 'card'], default: null },
  bankName: { type: String },
  bankAccount: { type: String },
}, { _id: true });

const paymentHistorySchema = new mongoose.Schema({
  paymentScheduleId: { type: mongoose.Schema.Types.ObjectId },
  paidDate: { type: Date, default: Date.now },
  amount: { type: Number, required: true },
  status: { type: String, enum: ['paid', 'partial', 'unpaid', 'overdue'], default: 'paid' },
  note: { type: String },
  paymentMethod: { type: String, enum: ['cash', 'bank_transfer', 'card'], default: null },
  bankName: { type: String },
  bankAccount: { type: String },
  cashTransactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'CashTransaction' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { _id: true });

const documentSchema = new mongoose.Schema({
  name: { type: String, required: true },
  url: { type: String },
  type: { type: String },
  content: { type: String },
  saleId: { type: mongoose.Schema.Types.ObjectId, ref: 'DepartmentSale' },
  createdAt: { type: Date, default: Date.now }
}, { _id: true });

const contractPartySchema = new mongoose.Schema({
  fullName: { type: String },
  role: { type: String },
  representative: { type: String },
  basis: { type: String },
  address: { type: String },
  phone: { type: String },
  accountNumber: { type: String },
  bankName: { type: String },
  mfo: { type: String },
  inn: { type: String },
  oked: { type: String },
  passportNumber: { type: String },
  passportIssued: { type: String },
  pinfl: { type: String }
}, { _id: false });

const contractSnapshotSchema = new mongoose.Schema({
  dealType: { type: String, enum: ['reservation', 'purchase'], default: 'purchase' },
  contractTitle: { type: String },
  contractPlace: { type: String },
  apartmentAddress: { type: String },
  apartmentCadastre: { type: String },
  apartmentAreaText: { type: String },
  apartmentRoomsText: { type: String },
  apartmentFloorText: { type: String },
  saleDate: { type: Date },
  salesManager: {
    id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    fullName: { type: String },
  },
  seller: contractPartySchema,
  buyer: contractPartySchema,
  html: { type: String }
}, { _id: false });

const saleSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  contractNumber: { type: String, required: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'SalesProject', required: true },
  apartmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'SalesApartment', required: true },
  clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'SalesClient', required: true },
  salesManagerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  saleDate: { type: Date, default: Date.now },
  contractDate: { type: Date },
  totalPrice: { type: Number, required: true },
  initialPayment: { type: Number, default: 0 },
  remainingAmount: { type: Number, default: 0 },
  dealType: { type: String, enum: ['reservation', 'purchase'], default: 'purchase' },
  paymentType: { type: String, enum: ['cash', 'installment', 'mortgage', 'mixed'], default: 'cash' },
  paymentPlanMethod: { type: String, enum: ['auto', 'monthly_amount', 'percentage'], default: 'auto' },
  installmentMonths: { type: Number, default: 0 },
  installmentAmount: { type: Number, default: 0 },
  mixedPayment: {
    cashAmount:     { type: Number, default: 0 },
    mortgageAmount: { type: Number, default: 0 },
  },
  paymentSchedule: [paymentScheduleSchema],
  paymentHistory: [paymentHistorySchema],
  status: { type: String, enum: ['active', 'completed', 'cancelled', 'disputed'], default: 'active' },
  currency: { type: String, default: 'UZS' },
  notes: { type: String },
  reserveBalance: { type: Number, default: 0 },

  commissionRate: { type: Number, default: 0 },
  commissionAmount: { type: Number, default: 0 },

  promoCodeId:    { type: mongoose.Schema.Types.ObjectId, ref: 'SalesPromoCode' },
  promoCode:      { type: String },
  promoCodeType:  { type: String },
  promoCodeValue: { type: Number, default: 0 },
  promoDiscount:  { type: Number, default: 0 },
  originalPrice:  { type: Number, default: 0 },
  documents: [documentSchema],
  contractSnapshot: contractSnapshotSchema,
  contractUrl: { type: String },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },

  cancelledAt:         { type: Date },
  cancellationReason:  { type: String },
  cancelledBy:         { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

saleSchema.index({ tenantId: 1, contractNumber: 1 }, { unique: true });
saleSchema.virtual('totalPaid').get(function() {
  return this.paymentSchedule.reduce((sum, p) => sum + (p.paidAmount || 0), 0) + this.initialPayment;
});
saleSchema.virtual('totalDebt').get(function() {
  return this.totalPrice - this.totalPaid;
});

module.exports = mongoose.model('DepartmentSale', saleSchema);
