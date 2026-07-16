const CashTransaction = require('../models/CashTransaction');
const CashRegister = require('../models/CashRegister');
const ExchangeRate = require('../models/ExchangeRate');
const AppError = require('./AppError');

const INCOME_CATEGORIES = new Set([
  'client_payment',
  'initial_payment',
  'installment',
  'mortgage',
  'other_income',
]);

async function getCurrentRate(tenantId) {
  const rate = await ExchangeRate.findOne({ tenantId }).sort({ date: -1 });
  return rate?.usdToUzs || 12700;
}

async function updateBalance(cashRegisterId, type, currency, amount, amountUZS, isCancelled = false) {
  const sign = (type === 'cash_in' ? 1 : -1) * (isCancelled ? -1 : 1);
  const inc = {};
  if (currency === 'UZS') {
    inc.balanceUZS = sign * amount;
  } else {
    inc.balanceUSD = sign * amount;
    inc.balanceUZS = sign * amountUZS;
  }
  await CashRegister.findByIdAndUpdate(cashRegisterId, { $inc: inc });
}

/**
 * Resolve cash register: explicit id, else first active register supporting currency (prefer UZS).
 */
async function resolveCashRegister(tenantId, cashRegisterId, currency = 'UZS') {
  if (cashRegisterId) {
    const reg = await CashRegister.findOne({
      _id: cashRegisterId,
      tenantId,
      isActive: true,
    });
    if (!reg) {
      throw new AppError('Касса топилмади ёки фаол эмас', 400);
    }
    return reg;
  }

  const cur = currency || 'UZS';
  let reg = await CashRegister.findOne({
    tenantId,
    isActive: true,
    currencies: cur,
  }).sort({ createdAt: 1 });

  if (!reg) {
    reg = await CashRegister.findOne({ tenantId, isActive: true }).sort({ createdAt: 1 });
  }

  if (!reg) {
    throw new AppError(
      'Фаол касса топилмади. Аввал касса яратинг ёки cashRegisterId юборинг',
      400,
    );
  }
  return reg;
}

function mapPaymentCategory(sale, { category, isInitial } = {}) {
  if (category && INCOME_CATEGORIES.has(category)) return category;
  if (isInitial) return 'initial_payment';
  switch (sale.paymentType) {
    case 'installment':
      return 'installment';
    case 'mortgage':
      return 'mortgage';
    case 'mixed':
      return 'installment';
    case 'cash':
    default:
      return 'client_payment';
  }
}

/** Deterministic receipt for idempotent sale-payment cash rows. */
function buildSalePaymentReceiptNumber({ saleId, scheduleItemId, amount, paidDate }) {
  const day = new Date(paidDate || Date.now()).toISOString().slice(0, 10);
  const sched = scheduleItemId ? String(scheduleItemId) : 'none';
  return `SALE-${saleId}-SCH-${sched}-AMT-${Number(amount)}-D-${day}`;
}

/**
 * Create cash_in linked to a sale payment. Idempotent via receiptNumber
 * (and existing cashTransactionId on history when present).
 *
 * @returns {Promise<{ tx: import('mongoose').Document|null, created: boolean }>}
 */
async function createCashFromSalePayment({
  tenantId,
  userId,
  sale,
  scheduleItem,
  amount,
  paidDate,
  cashRegisterId,
  currency,
  exchangeRate,
  category,
  isInitial,
  description,
  notes,
  existingCashTransactionId,
}) {
  const paidAmount = Number(amount);
  if (!Number.isFinite(paidAmount) || paidAmount <= 0) {
    return { tx: null, created: false };
  }

  if (existingCashTransactionId) {
    const existing = await CashTransaction.findOne({
      _id: existingCashTransactionId,
      tenantId,
      isCancelled: false,
    });
    if (existing) return { tx: existing, created: false };
  }

  const cur = currency || sale.currency || 'UZS';
  const reg = await resolveCashRegister(tenantId, cashRegisterId, cur);

  const scheduleItemId = scheduleItem?._id || undefined;
  const receiptNumber = buildSalePaymentReceiptNumber({
    saleId: sale._id,
    scheduleItemId,
    amount: paidAmount,
    paidDate,
  });

  const existingByReceipt = await CashTransaction.findOne({
    tenantId,
    receiptNumber,
    isCancelled: false,
  });
  if (existingByReceipt) {
    return { tx: existingByReceipt, created: false };
  }

  // Secondary lookup: same sale + schedule item + amount on same calendar day
  const dayStart = new Date(paidDate || Date.now());
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(dayStart);
  dayEnd.setHours(23, 59, 59, 999);

  const dupFilter = {
    tenantId,
    saleId: sale._id,
    amount: paidAmount,
    isCancelled: false,
    date: { $gte: dayStart, $lte: dayEnd },
  };
  if (scheduleItemId) dupFilter.paymentScheduleItemId = scheduleItemId;

  const existingByFields = await CashTransaction.findOne(dupFilter);
  if (existingByFields) {
    return { tx: existingByFields, created: false };
  }

  let rate = exchangeRate;
  if (!rate) rate = cur === 'USD' ? await getCurrentRate(tenantId) : 1;
  const amountUZS = cur === 'USD' ? paidAmount * rate : paidAmount;

  const mappedCategory = mapPaymentCategory(sale, { category, isInitial });
  const contractLabel = sale.contractNumber ? ` (${sale.contractNumber})` : '';

  const tx = await CashTransaction.create({
    tenantId,
    cashRegisterId: reg._id,
    type: 'cash_in',
    category: mappedCategory,
    amount: paidAmount,
    currency: cur,
    exchangeRate: rate,
    amountUZS,
    clientId: sale.clientId || undefined,
    saleId: sale._id,
    apartmentId: sale.apartmentId || undefined,
    projectId: sale.projectId || undefined,
    paymentScheduleItemId: scheduleItemId,
    description: description || `Савдо тўлови${contractLabel}`,
    notes: notes || '',
    receiptNumber,
    date: paidDate ? new Date(paidDate) : new Date(),
    createdBy: userId,
  });

  await updateBalance(reg._id, 'cash_in', cur, paidAmount, amountUZS);

  return { tx, created: true };
}

/**
 * If cash was created after payment save failed consistency — cancel cash and reverse balance.
 */
async function cancelSalePaymentCash(tx, userId, reason = 'Payment rollback') {
  if (!tx || tx.isCancelled) return;
  tx.isCancelled = true;
  tx.cancelledAt = new Date();
  tx.cancelledBy = userId;
  tx.cancelReason = reason;
  await tx.save();
  await updateBalance(tx.cashRegisterId, tx.type, tx.currency, tx.amount, tx.amountUZS, true);
}

module.exports = {
  resolveCashRegister,
  mapPaymentCategory,
  buildSalePaymentReceiptNumber,
  createCashFromSalePayment,
  cancelSalePaymentCash,
};
