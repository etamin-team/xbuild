const mongoose = require('mongoose');

const EXPENSE_CATEGORIES = [
  'salary',
  'materials',
  'advertising',
  'rent',
  'utilities',
  'tax',
  'other',
];

const INCOME_CATEGORIES = [
  'client_payment',
  'initial_payment',
  'installment',
  'mortgage',
  'supplier_refund',
  'other_income',
];

const cashTransactionSchema = new mongoose.Schema({
  tenantId:         { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  cashRegisterId:   { type: mongoose.Schema.Types.ObjectId, ref: 'CashRegister', required: true },

  type:             { type: String, enum: ['cash_in', 'cash_out'], required: true },
  category: {
    type: String,
    enum: [...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES],
    required: true,
  },

  amount:         { type: Number, required: true, min: 0 },
  currency:       { type: String, enum: ['UZS', 'USD'], default: 'UZS' },
  exchangeRate:   { type: Number, default: 1 },
  amountUZS:      { type: Number, required: true },

  clientId:              { type: mongoose.Schema.Types.ObjectId, ref: 'Client' },
  saleId:                { type: mongoose.Schema.Types.ObjectId, ref: 'Sale' },
  apartmentId:           { type: mongoose.Schema.Types.ObjectId, ref: 'Apartment' },
  projectId:             { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
  paymentScheduleItemId: { type: mongoose.Schema.Types.ObjectId },
  /** Warehouse supplier-return / purchase link (optional). */
  stockMovementId:       { type: mongoose.Schema.Types.ObjectId, ref: 'StockMovement' },
  supplierId:            { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier' },

  description:    { type: String, default: '' },
  notes:          { type: String, default: '' },
  receiptNumber:  { type: String, default: '' },

  date:           { type: Date, required: true, default: Date.now },

  createdBy:      { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy:      { type: mongoose.Schema.Types.ObjectId, ref: 'User' },

  isCancelled:    { type: Boolean, default: false },
  cancelledAt:    { type: Date },
  cancelledBy:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  cancelReason:   { type: String, default: '' },
}, { timestamps: true });

cashTransactionSchema.index({ tenantId: 1, date: -1 });
cashTransactionSchema.index({ tenantId: 1, cashRegisterId: 1, date: -1 });
cashTransactionSchema.index({ tenantId: 1, clientId: 1 });
cashTransactionSchema.index({ tenantId: 1, saleId: 1 });

module.exports = mongoose.model('CashTransaction', cashTransactionSchema);
