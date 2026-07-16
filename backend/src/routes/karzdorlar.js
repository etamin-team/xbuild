const express = require('express');
const router = express.Router();
const { authorize } = require('../middleware/auth');
const Debt = require('../models/Debt');
const { success, created, paginated, error, notFound } = require('../utils/response');
const { notifyPaid } = require('../services/debtTelegram');

const DEBT_ROLES = ['admin', 'super_admin', 'accountant', 'sales_manager'];
router.use(authorize(...DEBT_ROLES));

router.get('/summary', async (req, res, next) => {
  try {
    const debts = await Debt.find({ tenantId: req.tenantId });
    const now = new Date();
    const in7days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const totals = { activeCount: 0, overdueCount: 0, paidCount: 0, nearDueCount: 0 };
    const UZS = { totalActive: 0, totalOverdue: 0 };
    const USD = { totalActive: 0, totalOverdue: 0 };

    for (const d of debts) {
      d.updateStatus();
      if (d.status === 'active') {
        totals.activeCount++;
        UZS.totalActive += d.remainingUZS || 0;
        USD.totalActive += d.remainingUSD || 0;
        if (d.dueDate && d.dueDate <= in7days) totals.nearDueCount++;
      } else if (d.status === 'overdue') {
        totals.overdueCount++;
        UZS.totalOverdue += d.remainingUZS || 0;
        USD.totalOverdue += d.remainingUSD || 0;
      } else {
        totals.paidCount++;
      }
    }

    return success(res, { total: totals, UZS, USD });
  } catch (err) { next(err); }
});

router.get('/', async (req, res, next) => {
  try {
    const { status, search, dateFrom, dateTo, page = 1, limit = 100 } = req.query;

    const filter = { tenantId: req.tenantId };
    if (status) filter.status = status;
    if (search) {
      const re = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ fullName: re }, { phone: re }];
    }
    if (dateFrom || dateTo) {
      filter.dueDate = {};
      if (dateFrom) filter.dueDate.$gte = new Date(dateFrom);
      if (dateTo) {
        const to = new Date(dateTo);
        to.setHours(23, 59, 59, 999);
        filter.dueDate.$lte = to;
      }
    }

    const debts = await Debt.find(filter).sort({ createdAt: -1 });

    const saves = [];
    for (const d of debts) {
      const old = d.status;
      d.updateStatus();
      if (d.status !== old) saves.push(d.save());
    }
    if (saves.length) await Promise.all(saves);

    const ORDER = { overdue: 0, active: 1, paid: 2 };
    debts.sort((a, b) => {
      const od = (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9);
      if (od !== 0) return od;
      if (a.status !== 'paid' && b.status !== 'paid')
        return new Date(a.dueDate) - new Date(b.dueDate);
      return new Date(b.createdAt) - new Date(a.createdAt);
    });

    const total = debts.length;
    const start = (Number(page) - 1) * Number(limit);
    return paginated(res, debts.slice(start, start + Number(limit)), total, page, limit);
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    const {
      fullName, phone, type, typeLabel, currency,
      originalAmountUZS, originalAmountUSD,
      issuedDate, dueDate, note,
      creditorName, creditorPhone,
    } = req.body;

    if (!fullName) return error(res, 'fullName majburiy');
    if (!phone)    return error(res, 'phone majburiy');
    if (!dueDate)  return error(res, 'dueDate majburiy');

    const cur = currency || 'UZS';
    const uzs = Number(originalAmountUZS) || 0;
    const usd = Number(originalAmountUSD) || 0;

    if (cur === 'UZS' && uzs <= 0) return error(res, 'UZS summasi 0 dan katta bo\'lishi kerak');
    if (cur === 'USD' && usd <= 0) return error(res, 'USD summasi 0 dan katta bo\'lishi kerak');
    if (cur === 'BOTH' && uzs <= 0 && usd <= 0) return error(res, 'Kamida bitta summa 0 dan katta bo\'lishi kerak');

    const debt = new Debt({
      tenantId: req.tenantId,
      fullName, phone,
      type: type || 'debt', typeLabel,
      currency: cur,
      originalAmountUZS: uzs, remainingUZS: uzs,
      originalAmountUSD: usd, remainingUSD: usd,
      issuedDate: issuedDate ? new Date(issuedDate) : new Date(),
      dueDate: new Date(dueDate),
      note, creditorName, creditorPhone,
      createdBy: req.user?._id,
    });

    debt.updateStatus();
    await debt.save();
    return created(res, debt, 'Qarz qo\'shildi');
  } catch (err) { next(err); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const debt = await Debt.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!debt) return notFound(res, 'Qarz topilmadi');

    const fields = ['fullName', 'phone', 'type', 'typeLabel', 'currency',
                    'issuedDate', 'dueDate', 'note', 'creditorName', 'creditorPhone'];
    for (const f of fields) {
      if (req.body[f] !== undefined) debt[f] = req.body[f];
    }

    const paidUZS = (debt.payments || []).reduce((s, p) => s + (p.amountUZS || 0), 0);
    const paidUSD = (debt.payments || []).reduce((s, p) => s + (p.amountUSD || 0), 0);
    if (req.body.originalAmountUZS !== undefined) {
      debt.originalAmountUZS = Number(req.body.originalAmountUZS) || 0;
      debt.remainingUZS = Math.max(0, debt.originalAmountUZS - paidUZS);
    }
    if (req.body.originalAmountUSD !== undefined) {
      debt.originalAmountUSD = Number(req.body.originalAmountUSD) || 0;
      debt.remainingUSD = Math.max(0, debt.originalAmountUSD - paidUSD);
    }

    debt.updateStatus();
    await debt.save();
    return success(res, debt, 'Qarz yangilandi');
  } catch (err) { next(err); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const debt = await Debt.findOneAndDelete({ _id: req.params.id, tenantId: req.tenantId });
    if (!debt) return notFound(res, 'Qarz topilmadi');
    return success(res, { deleted: true });
  } catch (err) { next(err); }
});

router.post('/:id/pay', async (req, res, next) => {
  try {
    const { amountUZS, amountUSD, note, date } = req.body;
    const uzs = Number(amountUZS) || 0;
    const usd = Number(amountUSD) || 0;

    if (uzs <= 0 && usd <= 0) return error(res, 'Kamida bitta summa 0 dan katta bo\'lishi kerak');

    const debt = await Debt.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!debt) return notFound(res, 'Qarz topilmadi');
    if (debt.status === 'paid') return error(res, 'Qarz allaqachon to\'langan');

    debt.payments.push({
      amountUZS: uzs,
      amountUSD: usd,
      note: note || '',
      date: date ? new Date(date) : new Date(),
    });

    debt.remainingUZS = Math.max(0, (debt.remainingUZS || 0) - uzs);
    debt.remainingUSD = Math.max(0, (debt.remainingUSD || 0) - usd);
    debt.updateStatus();
    await debt.save();

    if (debt.telegramChatId) {
      notifyPaid(debt, uzs, usd).catch(() => {});
    }

    return success(res, debt, 'To\'lov amalga oshirildi');
  } catch (err) { next(err); }
});

router.get('/:id/payments', async (req, res, next) => {
  try {
    const debt = await Debt.findOne({ _id: req.params.id, tenantId: req.tenantId })
      .select('payments currency fullName remainingUZS remainingUSD');
    if (!debt) return notFound(res, 'Qarz topilmadi');

    const payments = [...(debt.payments || [])].sort((a, b) => new Date(b.date) - new Date(a.date));
    return success(res, payments);
  } catch (err) { next(err); }
});

router.post('/bot/start', async (req, res, next) => {
  try {
    const { chatId, phone } = req.body;
    if (!chatId || !phone) return error(res, 'chatId va phone majburiy');
    const result = await Debt.updateMany(
      { tenantId: req.tenantId, phone },
      { $set: { telegramChatId: String(chatId) } }
    );
    return success(res, { linked: result.modifiedCount });
  } catch (err) { next(err); }
});

module.exports = router;
