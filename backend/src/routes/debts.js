const express = require('express');
const router = express.Router();
const { authorize } = require('../middleware/auth');
const Sale = require('../models/Sale');
const Client = require('../models/Client');
const { success, paginated } = require('../utils/response');

const DEBT_ROLES = ['admin', 'super_admin', 'accountant', 'sales_manager'];
router.use(authorize(...DEBT_ROLES));

function debtStatus(overdueAmount, nextDueDays) {
  if (overdueAmount > 0) return 'overdue';
  if (nextDueDays !== null && nextDueDays <= 7) return 'risk';
  return 'normal';
}

router.get('/', async (req, res, next) => {
  try {
    const {
      page = 1, limit = 20,
      status, projectId, managerId, search,
      dateFrom, dateTo,
    } = req.query;

    const saleFilter = { tenantId: req.tenantId, status: 'active' };
    if (projectId) saleFilter.projectId = require('mongoose').Types.ObjectId.createFromHexString(projectId);
    if (managerId) saleFilter.salesManagerId = require('mongoose').Types.ObjectId.createFromHexString(managerId);

    const sales = await Sale.find(saleFilter)
      .populate('clientId', 'firstName lastName phone phone2 address')
      .populate('apartmentId', 'number floor entrance')
      .populate('projectId', 'name')
      .populate('salesManagerId', 'firstName lastName');

    const now = new Date();

    let debtors = sales.map(sale => {
      const schedule = sale.paymentSchedule || [];

      const totalPaid   = (sale.initialPayment || 0) + schedule.reduce((s, p) => s + (p.paidAmount || 0), 0);
      const totalDebt   = sale.totalPrice - totalPaid;
      const paidPercent = sale.totalPrice > 0 ? (totalPaid / sale.totalPrice) * 100 : 0;

      const overdueItems = schedule.filter(p => {
        if (p.status === 'paid') return false;
        const due = new Date(p.dueDate);
        return due < now && (p.paidAmount || 0) < p.amount;
      });
      const overdueAmount = overdueItems.reduce((s, p) => s + (p.amount - (p.paidAmount || 0)), 0);

      const upcoming = schedule
        .filter(p => p.status !== 'paid' && new Date(p.dueDate) >= now)
        .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));
      const nextPayment = upcoming[0] || null;
      const nextDueDays = nextPayment
        ? Math.ceil((new Date(nextPayment.dueDate) - now) / 86400000)
        : null;

      const st = debtStatus(overdueAmount, nextDueDays);

      return {
        saleId: sale._id,
        contractNumber: sale.contractNumber,
        client: sale.clientId,
        apartment: sale.apartmentId,
        project: sale.projectId,
        manager: sale.salesManagerId,
        totalPrice: sale.totalPrice,
        totalPaid,
        totalDebt,
        paidPercent,
        overdueAmount,
        overdueCount: overdueItems.length,
        nextPayment: nextPayment ? {
          dueDate: nextPayment.dueDate,
          amount: nextPayment.amount - (nextPayment.paidAmount || 0),
          daysLeft: nextDueDays,
        } : null,
        status: st,
        paymentType: sale.paymentType,
        currency: sale.currency,
        saleDate: sale.saleDate,
      };
    });

    if (status) debtors = debtors.filter(d => d.status === status);

    if (search) {
      const s = search.toLowerCase();
      debtors = debtors.filter(d => {
        const c = d.client;
        if (!c) return false;
        return (
          (c.firstName || '').toLowerCase().includes(s) ||
          (c.lastName  || '').toLowerCase().includes(s) ||
          (c.phone     || '').includes(s)
        );
      });
    }

    if (dateFrom || dateTo) {
      const from = dateFrom ? new Date(dateFrom) : null;
      const to   = dateTo   ? new Date(dateTo + 'T23:59:59.999') : null;
      debtors = debtors.filter(d => {
        const nd = d.nextPayment?.dueDate;
        if (!nd) return false;
        const dt = new Date(nd);
        if (from && dt < from) return false;
        if (to   && dt > to)   return false;
        return true;
      });
    }

    const ORDER = { overdue: 0, risk: 1, normal: 2 };
    debtors.sort((a, b) => {
      const od = ORDER[a.status] - ORDER[b.status];
      if (od !== 0) return od;
      return (b.overdueAmount || 0) - (a.overdueAmount || 0);
    });

    const total = debtors.length;
    const start = (page - 1) * limit;
    const pageData = debtors.slice(start, start + Number(limit));

    return paginated(res, pageData, total, page, limit);
  } catch (err) { next(err); }
});

router.get('/summary', async (req, res, next) => {
  try {
    const sales = await Sale.find({ tenantId: req.tenantId, status: 'active' });
    const now = new Date();

    let totalDebt = 0, totalOverdue = 0;
    let normalCount = 0, riskCount = 0, overdueCount = 0;
    let todayPayments = [];

    for (const sale of sales) {
      const schedule = sale.paymentSchedule || [];
      const paid = (sale.initialPayment || 0) + schedule.reduce((s, p) => s + (p.paidAmount || 0), 0);
      const debt = sale.totalPrice - paid;
      totalDebt += debt;

      const overdueAmt = schedule
        .filter(p => p.status !== 'paid' && new Date(p.dueDate) < now)
        .reduce((s, p) => s + (p.amount - (p.paidAmount || 0)), 0);
      totalOverdue += overdueAmt;

      const upcoming = schedule
        .filter(p => p.status !== 'paid' && new Date(p.dueDate) >= now)
        .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));
      const next = upcoming[0];
      const nextDays = next ? Math.ceil((new Date(next.dueDate) - now) / 86400000) : null;

      const st = debtStatus(overdueAmt, nextDays);
      if (st === 'normal') normalCount++;
      else if (st === 'risk') riskCount++;
      else overdueCount++;

      if (next && nextDays === 0) {
        todayPayments.push({ saleId: sale._id, contractNumber: sale.contractNumber, amount: next.amount - (next.paidAmount || 0) });
      }
    }

    return success(res, {
      totalDebt,
      totalOverdue,
      totalSales: sales.length,
      normalCount,
      riskCount,
      overdueCount,
      overduePercent: sales.length > 0 ? (overdueCount / sales.length) * 100 : 0,
      todayPayments,
      todayPaymentsTotal: todayPayments.reduce((s, p) => s + p.amount, 0),
    });
  } catch (err) { next(err); }
});

router.get('/overdue', async (req, res, next) => {
  try {
    const { projectId } = req.query;
    const filter = { tenantId: req.tenantId, status: 'active' };
    if (projectId) filter.projectId = require('mongoose').Types.ObjectId.createFromHexString(projectId);

    const sales = await Sale.find(filter)
      .populate('clientId', 'firstName lastName phone')
      .populate('apartmentId', 'number floor')
      .populate('projectId', 'name');

    const now = new Date();
    const result = [];

    for (const sale of sales) {
      const overdueItems = (sale.paymentSchedule || []).filter(p =>
        p.status !== 'paid' && new Date(p.dueDate) < now && (p.paidAmount || 0) < p.amount
      );

      for (const item of overdueItems) {
        const daysOverdue = Math.floor((now - new Date(item.dueDate)) / 86400000);
        result.push({
          saleId: sale._id,
          contractNumber: sale.contractNumber,
          client: sale.clientId,
          apartment: sale.apartmentId,
          project: sale.projectId,
          scheduleItemId: item._id,
          dueDate: item.dueDate,
          amount: item.amount,
          paidAmount: item.paidAmount || 0,
          remaining: item.amount - (item.paidAmount || 0),
          daysOverdue,
        });
      }
    }

    result.sort((a, b) => b.daysOverdue - a.daysOverdue);

    return success(res, result);
  } catch (err) { next(err); }
});

router.get('/today', async (req, res, next) => {
  try {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayEnd   = new Date(todayStart.getTime() + 86400000 - 1);

    const sales = await Sale.find({ tenantId: req.tenantId, status: 'active' })
      .populate('clientId', 'firstName lastName phone')
      .populate('apartmentId', 'number floor')
      .populate('projectId', 'name')
      .populate('salesManagerId', 'firstName lastName');

    const result = [];
    for (const sale of sales) {
      const items = (sale.paymentSchedule || []).filter(p => {
        if (p.status === 'paid') return false;
        const d = new Date(p.dueDate);
        return d >= todayStart && d <= todayEnd;
      });
      for (const item of items) {
        result.push({
          saleId: sale._id,
          contractNumber: sale.contractNumber,
          client: sale.clientId,
          apartment: sale.apartmentId,
          project: sale.projectId,
          manager: sale.salesManagerId,
          scheduleItemId: item._id,
          dueDate: item.dueDate,
          amount: item.amount,
          paidAmount: item.paidAmount || 0,
          remaining: item.amount - (item.paidAmount || 0),
        });
      }
    }

    return success(res, result);
  } catch (err) { next(err); }
});

router.get('/by-project', async (req, res, next) => {
  try {
    const sales = await Sale.find({ tenantId: req.tenantId, status: 'active' })
      .populate('projectId', 'name');

    const now = new Date();
    const map = {};

    for (const sale of sales) {
      const pid = String(sale.projectId?._id || 'unknown');
      const name = sale.projectId?.name || 'Номаълум';
      if (!map[pid]) map[pid] = { project: name, totalDebt: 0, totalOverdue: 0, count: 0 };

      const paid = (sale.initialPayment || 0) + (sale.paymentSchedule || []).reduce((s, p) => s + (p.paidAmount || 0), 0);
      map[pid].totalDebt += sale.totalPrice - paid;
      map[pid].totalOverdue += (sale.paymentSchedule || [])
        .filter(p => p.status !== 'paid' && new Date(p.dueDate) < now)
        .reduce((s, p) => s + (p.amount - (p.paidAmount || 0)), 0);
      map[pid].count++;
    }

    return success(res, Object.values(map).sort((a, b) => b.totalOverdue - a.totalOverdue));
  } catch (err) { next(err); }
});

module.exports = router;
