const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const Project = require('../models/Project');
const Stage = require('../models/Stage');
const Sale = require('../models/Sale');
const Apartment = require('../models/Apartment');
const { success } = require('../utils/response');
const { computeTotalDebt, sumSalePaid } = require('../utils/finance');

router.use(authenticate);
router.use(authorize('admin', 'super_admin', 'accountant'));

router.get('/dashboard', async (req, res, next) => {
  try {
    const tenantId = req.tenantId;
    const [projects, stages, sales, apartments] = await Promise.all([
      Project.find({ tenantId, isActive: true }),
      Stage.find({ tenantId }),
      Sale.find({ tenantId, status: { $ne: 'cancelled' } }),
      Apartment.find({ tenantId }),
    ]);

    const totalBudgetPlanned = projects.reduce((s, p) => s + (p.budget?.planned || 0), 0);
    const totalBudgetActual = stages.reduce((s, st) => s + (st.budget?.actual || 0), 0);
    const totalRevenue = sales.reduce((s, x) => s + (x.totalPrice || 0), 0);
    const totalPaid = sales.reduce((s, x) => s + sumSalePaid(x), 0);
    const totalDebt = computeTotalDebt(totalRevenue, totalPaid);
    const grossProfit = totalRevenue - totalBudgetActual;
    const roi = totalBudgetActual > 0 ? (grossProfit / totalBudgetActual) * 100 : 0;
    const margin = totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0;

    const aptStats = {
      total: apartments.length,
      available: apartments.filter(a => a.status === 'available').length,
      reserved: apartments.filter(a => a.status === 'reserved').length,
      sold: apartments.filter(a => a.status === 'sold').length,
    };

    return success(res, {
      totalBudgetPlanned, totalBudgetActual, totalRevenue, totalPaid, totalDebt,
      grossProfit, roi, margin,
      activeProjects: projects.filter(p => p.status === 'in_progress').length,
      completedProjects: projects.filter(p => p.status === 'completed').length,
      totalProjects: projects.length,
      totalSales: sales.length,
      apartmentStats: aptStats,
      budgetVariance: totalBudgetActual - totalBudgetPlanned,
      budgetVariancePct: totalBudgetPlanned > 0 ? ((totalBudgetActual - totalBudgetPlanned) / totalBudgetPlanned) * 100 : 0,
    });
  } catch (err) { next(err); }
});

router.get('/cashflow', async (req, res, next) => {
  try {
    const { months = 6 } = req.query;
    const tenantId = req.tenantId;
    const result = [];
    const now = new Date();

    for (let i = Number(months) - 1; i >= 0; i--) {
      const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);

      const [income, expense] = await Promise.all([
        Sale.aggregate([
          { $match: { tenantId, status: { $ne: 'cancelled' }, createdAt: { $gte: start, $lte: end } } },
          { $group: { _id: null, total: { $sum: '$initialPayment' } } },
        ]),
        Stage.aggregate([
          { $match: { tenantId, updatedAt: { $gte: start, $lte: end } } },
          { $group: { _id: null, total: { $sum: '$budget.actual' } } },
        ]),
      ]);

      result.push({
        month: start.toLocaleDateString('uz-UZ', { month: 'short', year: '2-digit' }),
        income: income[0]?.total || 0,
        expense: expense[0]?.total || 0,
        balance: (income[0]?.total || 0) - (expense[0]?.total || 0),
      });
    }

    return success(res, result);
  } catch (err) { next(err); }
});

router.get('/budget-analysis', async (req, res, next) => {
  try {
    const stages = await Stage.find({ tenantId: req.tenantId }).populate('projectId', 'name');
    const data = stages.map(s => ({
      id: s._id,
      stage: s.name,
      project: s.projectId?.name || '—',
      planned: s.budget.planned,
      actual: s.budget.actual,
      variance: s.budget.actual - s.budget.planned,
      variancePct: s.budget.planned > 0 ? ((s.budget.actual - s.budget.planned) / s.budget.planned) * 100 : 0,
      status: s.status,
    }));
    return success(res, data);
  } catch (err) { next(err); }
});

router.get('/profit-by-project', async (req, res, next) => {
  try {
    const projects = await Project.find({ tenantId: req.tenantId, isActive: true });
    const result = await Promise.all(projects.map(async (p) => {
      const [stages, sales] = await Promise.all([
        Stage.find({ projectId: p._id }),
        Sale.find({ projectId: p._id }),
      ]);
      const cost = stages.reduce((s, st) => s + (st.budget.actual || 0), 0);
      const revenue = sales.reduce((s, x) => s + (x.totalPrice || 0), 0);
      const profit = revenue - cost;
      return {
        project: p.name, cost, revenue, profit,
        roi: cost > 0 ? (profit / cost) * 100 : 0,
        margin: revenue > 0 ? (profit / revenue) * 100 : 0,
        status: p.status,
      };
    }));
    return success(res, result);
  } catch (err) { next(err); }
});

module.exports = router;
