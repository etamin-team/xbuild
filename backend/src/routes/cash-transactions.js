const express = require('express');
const router = express.Router();
const { authorize } = require('../middleware/auth');
const CashTransaction = require('../models/CashTransaction');
const CashRegister = require('../models/CashRegister');
const ExchangeRate = require('../models/ExchangeRate');
const { success, created, paginated, notFound, error } = require('../utils/response');

const CASH_ROLES = ['admin', 'super_admin', 'accountant'];
router.use(authorize(...CASH_ROLES));

async function getCurrentRate(tenantId) {
  const rate = await ExchangeRate.findOne({ tenantId }).sort({ date: -1 });
  return rate?.usdToUzs || 12700;
}

async function updateBalance(cashRegisterId, type, currency, amount, amountUZS, isCancelled = false) {
  const sign = (type === 'cash_in' ? 1 : -1) * (isCancelled ? -1 : 1);
  const update = {};
  if (currency === 'UZS') {
    update.balanceUZS = sign * amount;
  } else {
    update.balanceUSD = sign * amount;
    update.balanceUZS = sign * amountUZS;
  }
  const inc = {};
  Object.entries(update).forEach(([k, v]) => { inc[k] = v; });
  await CashRegister.findByIdAndUpdate(cashRegisterId, { $inc: inc });
}

router.get('/', async (req, res, next) => {
  try {
    const {
      page = 1, limit = 20,
      type, category, cashRegisterId,
      clientId, saleId, projectId,
      dateFrom, dateTo,
      currency, search,
    } = req.query;

    const filter = { tenantId: req.tenantId, isCancelled: false };
    if (type) filter.type = type;
    if (category) filter.category = category;
    if (cashRegisterId) filter.cashRegisterId = cashRegisterId;
    if (clientId) filter.clientId = clientId;
    if (saleId) filter.saleId = saleId;
    if (projectId) filter.projectId = projectId;
    if (currency) filter.currency = currency;
    if (dateFrom || dateTo) {
      filter.date = {};
      if (dateFrom) filter.date.$gte = new Date(dateFrom);
      if (dateTo) {
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        filter.date.$lte = end;
      }
    }
    if (search) {
      filter.$or = [
        { description: { $regex: search, $options: 'i' } },
        { receiptNumber: { $regex: search, $options: 'i' } },
      ];
    }

    const [data, total] = await Promise.all([
      CashTransaction.find(filter)
        .populate('cashRegisterId', 'name branch')
        .populate('clientId', 'firstName lastName phone')
        .populate('saleId', 'contractNumber')
        .populate('apartmentId', 'number floor entrance')
        .populate('projectId', 'name')
        .populate('createdBy', 'firstName lastName')
        .sort({ date: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(Number(limit)),
      CashTransaction.countDocuments(filter),
    ]);

    return paginated(res, data, total, page, limit);
  } catch (err) { next(err); }
});

router.get('/summary', async (req, res, next) => {
  try {
    const { dateFrom, dateTo, cashRegisterId } = req.query;
    const match = { tenantId: req.tenantId, isCancelled: false };
    if (cashRegisterId) match.cashRegisterId = require('mongoose').Types.ObjectId.createFromHexString(cashRegisterId);
    if (dateFrom || dateTo) {
      match.date = {};
      if (dateFrom) match.date.$gte = new Date(dateFrom);
      if (dateTo) { const e = new Date(dateTo); e.setHours(23,59,59,999); match.date.$lte = e; }
    }

    const agg = await CashTransaction.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$type',
          totalUZS: { $sum: '$amountUZS' },
          count: { $sum: 1 },
        },
      },
    ]);

    const inData  = agg.find(x => x._id === 'cash_in')  || { totalUZS: 0, count: 0 };
    const outData = agg.find(x => x._id === 'cash_out') || { totalUZS: 0, count: 0 };

    const byCategory = await CashTransaction.aggregate([
      { $match: match },
      {
        $group: {
          _id: { type: '$type', category: '$category' },
          totalUZS: { $sum: '$amountUZS' },
          count: { $sum: 1 },
        },
      },
      { $sort: { totalUZS: -1 } },
    ]);

    const registers = await CashRegister.find({ tenantId: req.tenantId, isActive: true });

    return success(res, {
      totalIn: inData.totalUZS,
      totalOut: outData.totalUZS,
      balance: inData.totalUZS - outData.totalUZS,
      countIn: inData.count,
      countOut: outData.count,
      byCategory,
      registers: registers.map(r => ({
        _id: r._id, name: r.name, branch: r.branch,
        balanceUZS: r.balanceUZS, balanceUSD: r.balanceUSD,
      })),
    });
  } catch (err) { next(err); }
});

router.get('/cashflow', async (req, res, next) => {
  try {
    const { months = 6 } = req.query;
    const result = [];
    const now = new Date();

    for (let i = Number(months) - 1; i >= 0; i--) {
      const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const end   = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59);

      const agg = await CashTransaction.aggregate([
        {
          $match: {
            tenantId: req.tenantId,
            isCancelled: false,
            date: { $gte: start, $lte: end },
          },
        },
        {
          $group: {
            _id: '$type',
            total: { $sum: '$amountUZS' },
          },
        },
      ]);

      const income  = agg.find(x => x._id === 'cash_in')?.total  || 0;
      const expense = agg.find(x => x._id === 'cash_out')?.total || 0;

      result.push({
        month: start.toLocaleDateString('uz-UZ', { month: 'short', year: '2-digit' }),
        income,
        expense,
        balance: income - expense,
      });
    }

    return success(res, result);
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    const {
      cashRegisterId, type, category,
      amount, currency, exchangeRate,
      clientId, saleId, apartmentId, projectId, paymentScheduleItemId,
      description, notes, receiptNumber, date,
    } = req.body;

    if (!cashRegisterId) return error(res, 'Касса танланмаган', 400);
    if (!type || !['cash_in', 'cash_out'].includes(type)) return error(res, 'Тур нотўғри', 400);
    if (!category) return error(res, 'Категория танланмаган', 400);
    if (!amount || amount <= 0) return error(res, 'Сумма нотўғри', 400);

    const reg = await CashRegister.findOne({ _id: cashRegisterId, tenantId: req.tenantId, isActive: true });
    if (!reg) return notFound(res, 'Касса топилмади');

    const cur = currency || 'UZS';
    let rate = exchangeRate;
    if (!rate) rate = cur === 'USD' ? await getCurrentRate(req.tenantId) : 1;

    const amountUZS = cur === 'USD' ? amount * rate : amount;

    const tx = await CashTransaction.create({
      tenantId: req.tenantId,
      cashRegisterId,
      type, category,
      amount: Number(amount),
      currency: cur,
      exchangeRate: rate,
      amountUZS,
      clientId: clientId || undefined,
      saleId: saleId || undefined,
      apartmentId: apartmentId || undefined,
      projectId: projectId || undefined,
      paymentScheduleItemId: paymentScheduleItemId || undefined,
      description: description || '',
      notes: notes || '',
      receiptNumber: receiptNumber || '',
      date: date ? new Date(date) : new Date(),
      createdBy: req.user._id,
    });

    await updateBalance(cashRegisterId, type, cur, Number(amount), amountUZS);

    const populated = await tx.populate([
      { path: 'cashRegisterId', select: 'name branch' },
      { path: 'clientId', select: 'firstName lastName phone' },
      { path: 'createdBy', select: 'firstName lastName' },
    ]);

    return created(res, populated, 'Операция қайд этилди');
  } catch (err) { next(err); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const tx = await CashTransaction.findOne({ _id: req.params.id, tenantId: req.tenantId })
      .populate('cashRegisterId', 'name branch')
      .populate('clientId', 'firstName lastName phone')
      .populate('saleId', 'contractNumber totalPrice')
      .populate('apartmentId', 'number floor entrance')
      .populate('projectId', 'name')
      .populate('createdBy', 'firstName lastName');
    if (!tx) return notFound(res, 'Операция топилмади');
    return success(res, tx);
  } catch (err) { next(err); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const { reason } = req.body;
    const tx = await CashTransaction.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!tx) return notFound(res, 'Операция топилмади');
    if (tx.isCancelled) return error(res, 'Операция аллақачон бекор қилинган', 400);

    tx.isCancelled  = true;
    tx.cancelledAt  = new Date();
    tx.cancelledBy  = req.user._id;
    tx.cancelReason = reason || '';
    await tx.save();

    await updateBalance(tx.cashRegisterId, tx.type, tx.currency, tx.amount, tx.amountUZS, true);

    return success(res, null, 'Операция бекор қилинди');
  } catch (err) { next(err); }
});

module.exports = router;
