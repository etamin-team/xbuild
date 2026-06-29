const mongoose = require('mongoose');
const { Schema } = mongoose;
const ObjectId = Schema.Types.ObjectId;

const paymentSchema = new Schema({
  date:      { type: Date, default: Date.now },
  amountUZS: { type: Number, default: 0, min: 0 },
  amountUSD: { type: Number, default: 0, min: 0 },
  note:      { type: String },
  createdAt: { type: Date, default: Date.now },
}, { _id: true });

const debtSchema = new Schema({
  tenantId: { type: ObjectId, ref: 'Tenant', required: true },

  fullName:       { type: String, required: true, trim: true },
  phone:          { type: String, required: true, trim: true },
  telegramChatId: { type: String, default: null },

  creditorName:           { type: String, trim: true },
  creditorPhone:          { type: String, trim: true },
  creditorTelegramChatId: { type: String, default: null },

  type:      { type: String, enum: ['installment', 'debt', 'other'], default: 'debt' },
  typeLabel: { type: String },

  currency: { type: String, enum: ['UZS', 'USD', 'BOTH'], default: 'UZS' },

  originalAmountUZS: { type: Number, default: 0, min: 0 },
  remainingUZS:      { type: Number, default: 0, min: 0 },

  originalAmountUSD: { type: Number, default: 0, min: 0 },
  remainingUSD:      { type: Number, default: 0, min: 0 },

  issuedDate: { type: Date, default: Date.now },
  dueDate:    { type: Date, required: true },

  note:   { type: String },
  status: { type: String, enum: ['active', 'overdue', 'paid'], default: 'active' },

  payments:  [paymentSchema],
  createdBy: { type: ObjectId, ref: 'User' },

  lastNotifiedAt: { type: Date, default: null },
}, { timestamps: true });

debtSchema.index({ tenantId: 1, phone: 1 });
debtSchema.index({ tenantId: 1, status: 1 });

debtSchema.methods.updateStatus = function () {
  const fullyPaid =
    (this.currency === 'UZS'  && this.remainingUZS <= 0) ||
    (this.currency === 'USD'  && this.remainingUSD <= 0) ||
    (this.currency === 'BOTH' && this.remainingUZS <= 0 && this.remainingUSD <= 0);

  if (fullyPaid) {
    this.status = 'paid';
  } else if (this.dueDate && this.dueDate < new Date()) {
    this.status = 'overdue';
  } else {
    this.status = 'active';
  }
};

module.exports = mongoose.model('Debt', debtSchema);
