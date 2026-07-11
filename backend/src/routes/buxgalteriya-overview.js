const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { requireBuxgalteriyaRead } = require('../middleware/buxgalteriya');
const CashRegister = require('../models/CashRegister');
const CashTransaction = require('../models/CashTransaction');
const Debt = require('../models/Debt');
const BuxgalteriyaPayroll = require('../models/BuxgalteriyaPayroll');
const BuxgalteriyaCadenceItem = require('../models/BuxgalteriyaCadenceItem');
const { success } = require('../utils/response');

router.use(authenticate, requireBuxgalteriyaRead);

function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}
function endOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);
}
function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}
function shortMonth(date) {
  return date.toLocaleDateString('uz-UZ', { month: 'short' });
}
function daysBetween(later, earlier) {
  return Math.floor((new Date(later) - new Date(earlier)) / (1000 * 60 * 60 * 24));
}

router.get('/dashboard', async (req, res, next) => {
  try {
    const tenantId = req.tenantId;
    const now = new Date();
    const thisMonthStart = startOfMonth(now);
    const thisMonthEnd   = endOfMonth(now);
    const currentPeriod  = monthKey(now);

    const [
      registers,
      debts,
      payrollThisMonth,
      plannedPayrollCount,
      overdueCadence,
      paidCadenceThisMonth,
    ] = await Promise.all([
      CashRegister.find({ tenantId, isActive: true }).select('balanceUZS balanceUSD').lean(),
      Debt.find({ tenantId, status: { $in: ['active', 'overdue'] } }).lean(),
      BuxgalteriyaPayroll.find({ tenantId, period: currentPeriod }).select('amount status').lean(),
      BuxgalteriyaPayroll.countDocuments({ tenantId, status: 'planned' }),
      BuxgalteriyaCadenceItem.find({
        tenantId,
        type: 'expense',
        status: 'pending',
        dueDate: { $lt: now },
      }).countDocuments(),
      BuxgalteriyaCadenceItem.find({
        tenantId,
        type: 'expense',
        status: 'paid',
        dueDate: { $gte: thisMonthStart, $lte: thisMonthEnd },
      }).countDocuments(),
    ]);

    const cashBalanceUZS = registers.reduce((s, r) => s + (r.balanceUZS || 0), 0);
    const cashBalanceUSD = registers.reduce((s, r) => s + (r.balanceUSD || 0), 0);

    const receivableUZS = debts.reduce((s, d) => s + (d.remainingUZS || 0), 0);
    const receivableUSD = debts.reduce((s, d) => s + (d.remainingUSD || 0), 0);

    const overdueDebts = debts.filter(d => d.status === 'overdue' || (d.dueDate && new Date(d.dueDate) < now));
    const overdueUZS = overdueDebts.reduce((s, d) => s + (d.remainingUZS || 0), 0);
    const overdueUSD = overdueDebts.reduce((s, d) => s + (d.remainingUSD || 0), 0);

    const payrollPaidUZS = payrollThisMonth
      .filter(p => p.status === 'paid')
      .reduce((s, p) => s + (p.amount || 0), 0);
    const payrollPlannedUZS = payrollThisMonth
      .filter(p => p.status === 'planned')
      .reduce((s, p) => s + (p.amount || 0), 0);

    return success(res, {
      generatedAt: now,
      cash: {
        balanceUZS: cashBalanceUZS,
        balanceUSD: cashBalanceUSD,
        registerCount: registers.length,
      },
      receivables: {
        totalUZS: receivableUZS,
        totalUSD: receivableUSD,
        activeCount: debts.length,
      },
      overdue: {
        totalUZS: overdueUZS,
        totalUSD: overdueUSD,
        count: overdueDebts.length,
      },
      payroll: {
        currentPeriod,
        paidUZS: payrollPaidUZS,
        plannedUZS: payrollPlannedUZS,
        plannedCount: plannedPayrollCount,
      },
      cadence: {
        overdueCount: overdueCadence,
        paidThisMonth: paidCadenceThisMonth,
      },
    });
  } catch (err) { next(err); }
});

router.get('/cashflow', async (req, res, next) => {
  try {
    const { months = 6 } = req.query;
    const tenantId = req.tenantId;
    const count = Math.max(1, Math.min(24, Number(months) || 6));
    const now = new Date();
    const monthsArr = [];
    for (let i = count - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      monthsArr.push({ start: startOfMonth(d), end: endOfMonth(d), label: shortMonth(d) });
    }

    const from = monthsArr[0].start;
    const aggregate = await CashTransaction.aggregate([
      {
        $match: {
          tenantId,
          isCancelled: false,
          date: { $gte: from, $lte: endOfMonth(now) },
        },
      },
      {
        $group: {
          _id: { y: { $year: '$date' }, m: { $month: '$date' }, type: '$type' },
          total: { $sum: '$amountUZS' },
        },
      },
    ]);

    const series = monthsArr.map(m => {
      const y = m.start.getFullYear();
      const mo = m.start.getMonth() + 1;
      const inRow  = aggregate.find(r => r._id.y === y && r._id.m === mo && r._id.type === 'cash_in');
      const outRow = aggregate.find(r => r._id.y === y && r._id.m === mo && r._id.type === 'cash_out');
      return {
        month: m.label,
        income:   inRow  ? inRow.total  : 0,
        expenses: outRow ? outRow.total : 0,
      };
    });

    return success(res, series);
  } catch (err) { next(err); }
});

router.get('/ar-aging', async (req, res, next) => {
  try {
    const tenantId = req.tenantId;
    const now = new Date();
    const debts = await Debt.find({ tenantId, status: { $ne: 'paid' } }).lean();

    const buckets = [
      { key: 'current',   label: '0-30 кун',  min: -Infinity, max: 30,  totalUZS: 0, count: 0 },
      { key: '31-60',     label: '31-60 кун', min: 31,         max: 60,  totalUZS: 0, count: 0 },
      { key: '61-90',     label: '61-90 кун', min: 61,         max: 90,  totalUZS: 0, count: 0 },
      { key: '90+',       label: '90+ кун',   min: 91,         max: Infinity, totalUZS: 0, count: 0 },
    ];

    debts.forEach(d => {
      const days = d.dueDate ? daysBetween(now, d.dueDate) : 0;
      const amount = d.remainingUZS || 0;
      if (amount <= 0) return;
      const bucket = buckets.find(b => days >= b.min && days <= b.max) || buckets[buckets.length - 1];
      bucket.totalUZS += amount;
      bucket.count += 1;
    });

    return success(res, { buckets, totalCount: debts.length });
  } catch (err) { next(err); }
});

router.get('/needs-attention', async (req, res, next) => {
  try {
    const tenantId = req.tenantId;
    const now = new Date();
    const [overdueDebts, overdueCadence, plannedPayroll] = await Promise.all([
      Debt.find({ tenantId, status: { $in: ['overdue'] } })
        .select('fullName remainingUZS remainingUSD dueDate')
        .sort({ dueDate: 1 })
        .limit(5)
        .lean(),
      BuxgalteriyaCadenceItem.find({
        tenantId, type: 'expense', status: 'pending', dueDate: { $lt: now },
      })
        .select('name amount currency dueDate')
        .sort({ dueDate: 1 })
        .limit(5)
        .lean(),
      BuxgalteriyaPayroll.find({ tenantId, status: 'planned' })
        .populate('employeeId', 'firstName lastName')
        .sort({ paymentDate: 1 })
        .limit(5)
        .lean(),
    ]);

    const items = [
      ...overdueDebts.map(d => ({
        kind: 'overdue_debt',
        title: `${d.fullName} — қарздорлик`,
        detail: `${d.remainingUZS?.toLocaleString('uz-UZ') || 0} сўм`,
        link: '/debts',
        dueDate: d.dueDate,
      })),
      ...overdueCadence.map(c => ({
        kind: 'overdue_cadence',
        title: `${c.name} — муддати ўтган`,
        detail: `${(c.amount || 0).toLocaleString('uz-UZ')} ${c.currency}`,
        link: '/buxgalteriya/cadence',
        dueDate: c.dueDate,
      })),
      ...plannedPayroll.map(p => ({
        kind: 'planned_payroll',
        title: `${p.employeeName || 'Ходим'} — маош`,
        detail: `${(p.amount || 0).toLocaleString('uz-UZ')} сўм`,
        link: '/buxgalteriya/payroll',
        dueDate: p.paymentDate,
      })),
    ];

    items.sort((a, b) => new Date(a.dueDate || 0) - new Date(b.dueDate || 0));

    return success(res, {
      count: items.length,
      items: items.slice(0, 8),
    });
  } catch (err) { next(err); }
});

module.exports = router;
