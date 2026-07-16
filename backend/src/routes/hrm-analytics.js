const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const HrmEmployee = require('../models/HrmEmployee');
const HrmAttendance = require('../models/HrmAttendance');
const HrmPayroll = require('../models/HrmPayroll');
const HrmPerformance = require('../models/HrmPerformance');
const HrmSalesRecord = require('../models/HrmSalesRecord');
const Sale = require('../models/Sale');
const { success } = require('../utils/response');

function countWorkingDays(from, to) {
  let count = 0;
  const d = new Date(from);
  while (d < to) {
    const day = d.getDay();
    if (day !== 0 && day !== 6) count++;
    d.setDate(d.getDate() + 1);
  }
  return count;
}

function calcKpiBonus(kpiPercent, emp) {
  if (kpiPercent === null || kpiPercent === undefined) return 0;
  if (emp.bonusTiers && emp.bonusTiers.length > 0) {
    const sorted = [...emp.bonusTiers].sort((a, b) => b.minPercent - a.minPercent);
    for (const tier of sorted) {
      if (kpiPercent >= tier.minPercent) return tier.bonusAmount;
    }
    return 0;
  }
  if (kpiPercent >= 100 && emp.bonusAt100 > 0) return emp.bonusAt100;
  if (kpiPercent >= 70  && emp.bonusAt70  > 0) return emp.bonusAt70;
  return 0;
}

function mergeSales(aptSalesByUserId, manualByEmpId, emp) {
  const aptKey    = emp.userId?.toString();
  const empKey    = emp._id.toString();
  const aptData   = (aptKey && aptSalesByUserId[aptKey]) || { totalAmount: 0, count: 0, items: [] };
  const manData   = manualByEmpId[empKey] || { totalAmount: 0, totalCount: 0 };
  return {
    totalAmount: aptData.totalAmount + manData.totalAmount,
    count:       aptData.count + manData.totalCount,
    aptAmount:   aptData.totalAmount,
    aptCount:    aptData.count,
    manualAmount: manData.totalAmount,
    manualCount:  manData.totalCount,
    items:       aptData.items || [],
  };
}

router.use(authenticate);
router.use(authorize('admin', 'super_admin'));

router.get('/sales', async (req, res, next) => {
  try {
    const { period } = req.query;
    const tenantId = req.tenantId;

    const [year, month] = period
      ? period.split('-').map(Number)
      : [new Date().getFullYear(), new Date().getMonth() + 1];
    const from = new Date(year, month - 1, 1);
    const to   = new Date(year, month, 1);

    const employees = await HrmEmployee.find({
      tenantId,
      status: { $in: ['active', 'probation'] },
    }).populate('departmentId', 'name').lean();

    const userIdMap = {};
    employees.forEach(e => { if (e.userId) userIdMap[e.userId.toString()] = e; });

    const salesRaw = await Sale.find({
      tenantId,
      saleDate: { $gte: from, $lt: to },
      status: { $ne: 'cancelled' },
    })
      .populate('apartmentId', 'number floor rooms area')
      .populate('projectId', 'name')
      .populate('clientId', 'fullName phone')
      .lean();

    const aptByUserId = {};
    salesRaw.forEach(s => {
      const key = s.salesManagerId?.toString();
      if (!key) return;
      if (!aptByUserId[key]) aptByUserId[key] = { count: 0, totalAmount: 0, items: [] };
      aptByUserId[key].count += 1;
      aptByUserId[key].totalAmount += s.totalPrice || 0;
      aptByUserId[key].items.push({
        saleId:         s._id,
        saleDate:       s.saleDate,
        totalPrice:     s.totalPrice,
        contractNumber: s.contractNumber || null,
        sourceType:     'apartment_sale',
        apartment: s.apartmentId ? {
          number: s.apartmentId.number,
          floor:  s.apartmentId.floor,
          rooms:  s.apartmentId.rooms,
          area:   s.apartmentId.area,
        } : null,
        project: s.projectId?.name || null,
        client:  s.clientId?.fullName || null,
      });
    });

    const manualAgg = await HrmSalesRecord.aggregate([
      {
        $match: {
          tenantId,
          date: { $gte: from, $lt: to },
          status: { $ne: 'cancelled' },
          sourceType: 'manual',
        },
      },
      {
        $group: {
          _id: '$employeeId',
          totalAmount: { $sum: '$amount' },
          totalCount:  { $sum: '$count' },
        },
      },
    ]);
    const manualByEmpId = {};
    manualAgg.forEach(a => { manualByEmpId[a._id.toString()] = a; });

    const manualItems = await HrmSalesRecord.find({
      tenantId,
      date: { $gte: from, $lt: to },
      status: { $ne: 'cancelled' },
      sourceType: 'manual',
    }).populate('categoryId', 'name color').lean();

    const manualItemsByEmpId = {};
    manualItems.forEach(r => {
      const key = r.employeeId.toString();
      if (!manualItemsByEmpId[key]) manualItemsByEmpId[key] = [];
      manualItemsByEmpId[key].push({
        saleId:      r._id,
        saleDate:    r.date,
        totalPrice:  r.amount,
        count:       r.count,
        description: r.description,
        clientName:  r.clientName,
        sourceType:  'manual',
        category:    r.categoryId ? { name: r.categoryId.name, color: r.categoryId.color } : null,
      });
    });

    const result = employees
      .filter(e => e.kpiPlan > 0 || (e.userId && aptByUserId[e.userId?.toString()]) || manualByEmpId[e._id.toString()])
      .map(e => {
        const merged  = mergeSales(aptByUserId, manualByEmpId, e);
        const plan    = e.kpiPlan || 0;
        const actual  = merged.totalAmount;
        const kpiPercent = plan > 0 ? Math.round((actual / plan) * 100) : null;

        const commission = e.commissionPercent > 0
          ? Math.round(actual * e.commissionPercent / 100)
          : 0;

        const kpiBonus = calcKpiBonus(kpiPercent, e);

        const allItems = [
          ...(aptByUserId[e.userId?.toString()]?.items || []),
          ...(manualItemsByEmpId[e._id.toString()] || []),
        ].sort((a, b) => new Date(b.saleDate) - new Date(a.saleDate));

        return {
          employeeId:        e._id,
          firstName:         e.firstName,
          lastName:          e.lastName,
          position:          e.position,
          department:        e.departmentId?.name || '',
          salaryType:        e.salaryType,
          baseSalary:        e.baseSalary,
          commissionPercent: e.commissionPercent,
          kpiPlan:           plan,
          kpiType:           e.kpiType,
          bonusTiers:        e.bonusTiers || [],
          salesCount:        merged.count,
          salesAmount:       actual,
          aptAmount:         merged.aptAmount,
          aptCount:          merged.aptCount,
          manualAmount:      merged.manualAmount,
          manualCount:       merged.manualCount,
          kpiPercent,
          commission,
          kpiBonus,
          estimatedTotal: (e.salaryType === 'fixed' ? e.baseSalary : 0) + commission + kpiBonus,
          userId:  e.userId,
          salesItems: allItems,
        };
      });

    result.sort((a, b) => b.salesAmount - a.salesAmount);

    return success(res, {
      period: `${year}-${String(month).padStart(2, '0')}`,
      from, to,
      employees: result,
      totals: {
        totalSales:      result.reduce((s, r) => s + r.salesCount, 0),
        totalAmount:     result.reduce((s, r) => s + r.salesAmount, 0),
        totalCommission: result.reduce((s, r) => s + r.commission, 0),
        totalKpiBonus:   result.reduce((s, r) => s + r.kpiBonus, 0),
      },
    });
  } catch (err) { next(err); }
});

router.get('/kpi-summary', async (req, res, next) => {
  try {
    const { period } = req.query;
    const tenantId = req.tenantId;

    const [year, month] = period
      ? period.split('-').map(Number)
      : [new Date().getFullYear(), new Date().getMonth() + 1];
    const from = new Date(year, month - 1, 1);
    const to   = new Date(year, month, 1);

    const employees = await HrmEmployee.find({
      tenantId,
      kpiPlan: { $gt: 0 },
      status: { $in: ['active', 'probation'] },
    }).populate('departmentId', 'name').lean();

    const userIds = employees.filter(e => e.userId).map(e => e.userId);
    const empIds  = employees.map(e => e._id);

    const aptAgg = await Sale.aggregate([
      {
        $match: {
          tenantId,
          saleDate: { $gte: from, $lt: to },
          salesManagerId: { $in: userIds },
          status: { $ne: 'cancelled' },
        },
      },
      { $group: { _id: '$salesManagerId', totalAmount: { $sum: '$totalPrice' }, count: { $sum: 1 } } },
    ]);
    const aptByUser = {};
    aptAgg.forEach(s => { aptByUser[s._id.toString()] = s.totalAmount; });

    const manualAgg = await HrmSalesRecord.aggregate([
      {
        $match: {
          tenantId,
          date: { $gte: from, $lt: to },
          employeeId: { $in: empIds },
          status: { $ne: 'cancelled' },
          sourceType: 'manual',
        },
      },
      { $group: { _id: '$employeeId', totalAmount: { $sum: '$amount' } } },
    ]);
    const manualByEmp = {};
    manualAgg.forEach(s => { manualByEmp[s._id.toString()] = s.totalAmount; });

    const kpiData = employees.map(e => {
      const apt    = aptByUser[e.userId?.toString()] || 0;
      const manual = manualByEmp[e._id.toString()] || 0;
      const actual = apt + manual;
      const kpiPercent = Math.round((actual / e.kpiPlan) * 100);
      const level = kpiPercent >= 100 ? 'excellent' : kpiPercent >= 70 ? 'good' : 'low';
      const kpiBonus = calcKpiBonus(kpiPercent, e);
      return {
        employeeId: e._id,
        name:       `${e.lastName} ${e.firstName}`,
        department: e.departmentId?.name || '',
        kpiPlan:    e.kpiPlan,
        kpiActual:  actual,
        kpiPercent,
        level,
        kpiBonus,
        bonusTiers: e.bonusTiers || [],
      };
    });

    kpiData.sort((a, b) => b.kpiPercent - a.kpiPercent);

    return success(res, {
      period: `${year}-${String(month).padStart(2, '0')}`,
      kpi: kpiData,
      avgKpi: kpiData.length
        ? Math.round(kpiData.reduce((s, k) => s + k.kpiPercent, 0) / kpiData.length)
        : 0,
      top: kpiData.slice(0, 5),
    });
  } catch (err) { next(err); }
});

router.get('/payroll-trend', async (req, res, next) => {
  try {
    const months = Math.min(Number(req.query.months) || 6, 12);
    const result = [];
    for (let i = months - 1; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const period = d.toISOString().slice(0, 7);
      const agg = await HrmPayroll.aggregate([
        { $match: { tenantId: req.tenantId, period } },
        { $group: { _id: null, net: { $sum: '$netSalary' }, gross: { $sum: '$grossSalary' }, count: { $sum: 1 } } },
      ]);
      result.push({ period, net: agg[0]?.net || 0, gross: agg[0]?.gross || 0, count: agg[0]?.count || 0 });
    }
    return success(res, result);
  } catch (err) { next(err); }
});

router.get('/overview', async (req, res, next) => {
  try {
    const { period } = req.query;
    const tenantId = req.tenantId;

    const [year, month] = period
      ? period.split('-').map(Number)
      : [new Date().getFullYear(), new Date().getMonth() + 1];
    const from = new Date(year, month - 1, 1);
    const to   = new Date(year, month, 1);
    const periodStr = `${year}-${String(month).padStart(2, '0')}`;
    const workingDays = countWorkingDays(from, to);

    const employees = await HrmEmployee.find({
      tenantId,
      status: { $in: ['active', 'probation', 'on_leave'] },
    }).populate('departmentId', 'name').lean();

    const empIds  = employees.map(e => e._id);
    const userIds = employees.filter(e => e.userId).map(e => e.userId);

    const attAgg = await HrmAttendance.aggregate([
      { $match: { tenantId, employeeId: { $in: empIds }, date: { $gte: from, $lt: to } } },
      {
        $group: {
          _id: '$employeeId',
          present:    { $sum: { $cond: [{ $in: ['$status', ['present', 'remote']] }, 1, 0] } },
          halfDay:    { $sum: { $cond: [{ $eq: ['$status', 'half_day'] }, 1, 0] } },
          absent:     { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
          leave:      { $sum: { $cond: [{ $eq: ['$status', 'leave'] }, 1, 0] } },
          overtime:   { $sum: '$overtime' },
          totalHours: { $sum: '$hoursWorked' },
        },
      },
    ]);
    const attByEmp = {};
    attAgg.forEach(a => { attByEmp[a._id.toString()] = a; });

    const aptAgg = await Sale.aggregate([
      {
        $match: {
          tenantId,
          saleDate: { $gte: from, $lt: to },
          status: { $ne: 'cancelled' },
          ...(userIds.length ? { salesManagerId: { $in: userIds } } : {}),
        },
      },
      { $group: { _id: '$salesManagerId', count: { $sum: 1 }, totalAmount: { $sum: '$totalPrice' } } },
    ]);
    const aptByUser = {};
    aptAgg.forEach(s => { if (s._id) aptByUser[s._id.toString()] = s; });

    const manualAgg = await HrmSalesRecord.aggregate([
      {
        $match: {
          tenantId,
          date: { $gte: from, $lt: to },
          employeeId: { $in: empIds },
          status: { $ne: 'cancelled' },
          sourceType: 'manual',
        },
      },
      { $group: { _id: '$employeeId', count: { $sum: '$count' }, totalAmount: { $sum: '$amount' } } },
    ]);
    const manualByEmp = {};
    manualAgg.forEach(s => { manualByEmp[s._id.toString()] = s; });

    const payrolls = await HrmPayroll.find({ tenantId, employeeId: { $in: empIds }, period: periodStr }).lean();
    const payrollByEmp = {};
    payrolls.forEach(p => { payrollByEmp[p.employeeId.toString()] = p; });

    const performances = await HrmPerformance.find({ tenantId, employeeId: { $in: empIds }, period: periodStr }).lean();
    const perfByEmp = {};
    performances.forEach(p => { perfByEmp[p.employeeId.toString()] = p; });

    const result = employees.map(e => {
      const empKey  = e._id.toString();
      const userKey = e.userId?.toString();

      const att     = attByEmp[empKey] || {};
      const apt     = (userKey && aptByUser[userKey]) || {};
      const manual  = manualByEmp[empKey] || {};
      const payroll = payrollByEmp[empKey] || null;
      const perf    = perfByEmp[empKey] || null;

      const daysPresent  = (att.present || 0) + Math.round((att.halfDay || 0) * 0.5);
      const attendancePct = workingDays > 0 ? Math.round((daysPresent / workingDays) * 100) : 0;

      const salesAmount = (apt.totalAmount || 0) + (manual.totalAmount || 0);
      const salesCount  = (apt.count || 0) + (manual.count || 0);
      const plan    = e.kpiPlan || 0;
      const kpiPct  = plan > 0 ? Math.round((salesAmount / plan) * 100) : null;
      const kpiLevel = kpiPct !== null
        ? (kpiPct >= 100 ? 'excellent' : kpiPct >= 70 ? 'good' : 'low')
        : null;

      const commission = (e.commissionPercent > 0 && salesAmount > 0)
        ? Math.round(salesAmount * e.commissionPercent / 100) : 0;

      const kpiBonus = calcKpiBonus(kpiPct, e);
      const estimatedSalary = (e.salaryType === 'percent' ? 0 : e.baseSalary) + commission + kpiBonus;

      return {
        employeeId:        e._id,
        employeeCode:      e.employeeCode,
        firstName:         e.firstName,
        lastName:          e.lastName,
        photo:             e.photo || null,
        position:          e.position,
        department:        e.departmentId?.name || '',
        status:            e.status,
        contractType:      e.contractType,
        salaryType:        e.salaryType,
        baseSalary:        e.baseSalary,
        commissionPercent: e.commissionPercent,
        userId:            e.userId,
        attendance: {
          present: att.present || 0, halfDay: att.halfDay || 0,
          absent: att.absent || 0, leave: att.leave || 0,
          overtime: att.overtime || 0, totalHours: att.totalHours || 0,
          daysPresent, workingDays, attendancePct,
        },
        sales: { count: salesCount, amount: salesAmount, aptAmount: apt.totalAmount || 0, manualAmount: manual.totalAmount || 0 },
        kpi: { plan, actual: salesAmount, percent: kpiPct, level: kpiLevel, commission, kpiBonus },
        payroll: payroll ? {
          id: payroll._id, status: payroll.status,
          baseSalary: payroll.baseSalary, grossSalary: payroll.grossSalary,
          totalDeductions: payroll.totalDeductions, netSalary: payroll.netSalary,
          daysWorked: payroll.daysWorked, paidAt: payroll.paidAt,
        } : null,
        performance: perf ? { score: perf.overallScore, rating: perf.rating, status: perf.status } : null,
        estimatedSalary,
      };
    });

    result.sort((a, b) => {
      if (a.department < b.department) return -1;
      if (a.department > b.department) return 1;
      return (b.kpi.percent ?? -1) - (a.kpi.percent ?? -1);
    });

    const withKpi = result.filter(e => e.kpi.percent !== null);

    return success(res, {
      period: periodStr,
      workingDays,
      employees: result,
      summary: {
        total:           result.length,
        active:          result.filter(e => e.status === 'active').length,
        totalSalesCount: result.reduce((s, e) => s + e.sales.count, 0),
        totalSalesAmt:   result.reduce((s, e) => s + e.sales.amount, 0),
        totalCommission: result.reduce((s, e) => s + e.kpi.commission, 0),
        avgKpi: withKpi.length
          ? Math.round(withKpi.reduce((s, e) => s + e.kpi.percent, 0) / withKpi.length)
          : 0,
        payrollGenerated: result.filter(e => e.payroll).length,
        payrollPaid:      result.filter(e => e.payroll?.status === 'paid').length,
      },
    });
  } catch (err) { next(err); }
});

module.exports = router;
