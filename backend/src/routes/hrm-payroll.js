const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const HrmPayroll = require('../models/HrmPayroll');
const HrmEmployee = require('../models/HrmEmployee');
const HrmAttendance = require('../models/HrmAttendance');
const HrmSalesRecord = require('../models/HrmSalesRecord');
const Sale = require('../models/Sale');
const { success, created, paginated, notFound } = require('../utils/response');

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

router.use(authenticate);

const HRM_VIEW = authorize('admin', 'super_admin', 'supervisor', 'accountant');
const HRM_MUTATE = authorize('admin', 'super_admin', 'accountant');

router.get('/', HRM_VIEW, async (req, res, next) => {
  try {
    const { period, employeeId, status, page = 1, limit = 50 } = req.query;
    const filter = { tenantId: req.tenantId };
    if (period) filter.period = period;
    if (employeeId) filter.employeeId = employeeId;
    if (status) filter.status = status;
    const [data, total] = await Promise.all([
      HrmPayroll.find(filter)
        .populate('employeeId', 'firstName lastName employeeCode position departmentId')
        .sort({ period: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(Number(limit)),
      HrmPayroll.countDocuments(filter),
    ]);
    return paginated(res, data, total, page, limit);
  } catch (err) { next(err); }
});

router.get('/export', HRM_VIEW, async (req, res, next) => {
  try {
    const { period } = req.query;
    if (!period) return res.status(400).json({ success: false, message: 'period required' });
    const data = await HrmPayroll.find({ tenantId: req.tenantId, period })
      .populate('employeeId', 'firstName lastName employeeCode position departmentId')
      .sort({ createdAt: 1 })
      .lean();
    return success(res, data);
  } catch (err) { next(err); }
});

router.get('/summary', HRM_VIEW, async (req, res, next) => {
  try {
    const { period } = req.query;
    if (!period) return success(res, null);
    const summary = await HrmPayroll.aggregate([
      { $match: { tenantId: req.tenantId, period } },
      { $group: { _id: '$status', count: { $sum: 1 }, totalNet: { $sum: '$netSalary' }, totalGross: { $sum: '$grossSalary' } } },
    ]);
    return success(res, summary);
  } catch (err) { next(err); }
});

router.post('/generate', HRM_MUTATE, async (req, res, next) => {
  try {
    const {
      period,
      includeTaxes    = true,
      prorateSalary   = true,
      includeOvertime = true,
    } = req.body;
    if (!period) return res.status(400).json({ success: false, message: 'period required (YYYY-MM)' });

    const [yr, mo] = period.split('-').map(Number);
    const from = new Date(yr, mo - 1, 1);
    const to   = new Date(yr, mo, 1);
    const workingDays = countWorkingDays(from, to);

    const employees = await HrmEmployee.find({
      tenantId: req.tenantId,
      status: { $in: ['active', 'probation'] },
    });

    const attAgg = await HrmAttendance.aggregate([
      { $match: { tenantId: req.tenantId, date: { $gte: from, $lt: to } } },
      {
        $group: {
          _id: '$employeeId',
          present:  { $sum: { $cond: [{ $in: ['$status', ['present', 'remote']] }, 1, 0] } },
          halfDay:  { $sum: { $cond: [{ $eq: ['$status', 'half_day'] }, 1, 0] } },
          absent:   { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
          overtime: { $sum: '$overtime' },
        },
      },
    ]);
    const attByEmp = {};
    attAgg.forEach(a => { attByEmp[a._id.toString()] = a; });

    const aptAgg = await Sale.aggregate([
      {
        $match: {
          tenantId: req.tenantId,
          saleDate: { $gte: from, $lt: to },
          status: { $ne: 'cancelled' },
        },
      },
      { $group: { _id: '$salesManagerId', totalAmount: { $sum: '$totalPrice' }, count: { $sum: 1 } } },
    ]);
    const aptByUser = {};
    aptAgg.forEach(s => { if (s._id) aptByUser[s._id.toString()] = s; });

    const manualAgg = await HrmSalesRecord.aggregate([
      {
        $match: {
          tenantId: req.tenantId,
          date: { $gte: from, $lt: to },
          status: { $ne: 'cancelled' },
          sourceType: 'manual',
        },
      },
      { $group: { _id: '$employeeId', totalAmount: { $sum: '$amount' }, count: { $sum: '$count' } } },
    ]);
    const manualByEmp = {};
    manualAgg.forEach(s => { manualByEmp[s._id.toString()] = s; });

    const created_docs = [];
    for (const emp of employees) {
      const exists = await HrmPayroll.findOne({ tenantId: req.tenantId, employeeId: emp._id, period });
      if (exists) continue;

      const att         = attByEmp[emp._id.toString()] || {};
      const daysPresent = (att.present || 0) + Math.round((att.halfDay || 0) * 0.5);
      const daysAbsent  = att.absent || 0;
      const overtimeHrs = att.overtime || 0;

      const aptAmt    = aptByUser[emp.userId?.toString()]?.totalAmount || 0;
      const manualAmt = manualByEmp[emp._id.toString()]?.totalAmount   || 0;
      const aptCount  = aptByUser[emp.userId?.toString()]?.count || 0;
      const manualCnt = manualByEmp[emp._id.toString()]?.count   || 0;
      const totalSalesAmt   = aptAmt + manualAmt;
      const totalSalesCount = aptCount + manualCnt;

      const items = [];

      let baseSalary = emp.salaryType === 'percent' ? 0 : emp.baseSalary;
      if (prorateSalary && baseSalary > 0 && workingDays > 0 && daysPresent < workingDays && daysPresent > 0) {
        const prorated = Math.round(baseSalary * daysPresent / workingDays);
        const deducted = baseSalary - prorated;
        baseSalary = prorated;
        if (deducted > 0) {
          items.push({ type: 'deduction', label: `Давомат учун ушлама (${daysPresent}/${workingDays} кун)`, amount: deducted });
        }
      }

      if (includeOvertime && overtimeHrs > 0 && emp.baseSalary > 0 && workingDays > 0) {
        const hourlyRate  = emp.baseSalary / workingDays / 8;
        const overtimePay = Math.round(hourlyRate * overtimeHrs * 1.5);
        if (overtimePay > 0) {
          items.push({ type: 'earning', label: `Ортиқча иш вақти ${overtimeHrs}ч (1.5×)`, amount: overtimePay });
        }
      }

      if ((emp.salaryType === 'percent' || emp.salaryType === 'mixed') && emp.commissionPercent > 0 && totalSalesAmt > 0) {
        const commission = Math.round(totalSalesAmt * emp.commissionPercent / 100);
        const parts = [];
        if (aptAmt > 0 && aptCount > 0)    parts.push(`квартира: ${aptCount} та`);
        if (manualAmt > 0 && manualCnt > 0) parts.push(`қўлда: ${manualCnt} та`);
        items.push({
          type: 'earning',
          label: `Комиссия ${emp.commissionPercent}% (${parts.join(', ')})`,
          amount: commission,
        });
      }

      if (emp.kpiPlan > 0 && totalSalesAmt >= 0) {
        const kpiPct   = Math.round((totalSalesAmt / emp.kpiPlan) * 100);
        const kpiBonus = calcKpiBonus(kpiPct, emp);
        if (kpiBonus > 0) {

          let label;
          if (emp.bonusTiers && emp.bonusTiers.length > 0) {
            const usedTier = [...emp.bonusTiers]
              .sort((a, b) => b.minPercent - a.minPercent)
              .find(t => kpiPct >= t.minPercent);
            label = `KPI бонус ${usedTier?.minPercent}%+ (${kpiPct}%)`;
          } else {
            label = kpiPct >= 100 ? `KPI бонус 100%+ (${kpiPct}%)` : `KPI бонус 70–100% (${kpiPct}%)`;
          }
          items.push({ type: 'earning', label, amount: kpiBonus });
        }
      }

      const earningsSum    = items.filter(i => i.type === 'earning').reduce((s, i) => s + i.amount, 0);
      const grossBeforeTax = baseSalary + earningsSum;
      if (includeTaxes && grossBeforeTax > 0) {
        const inps      = Math.round(grossBeforeTax * 0.08);
        const incomeTax = Math.round((grossBeforeTax - inps) * 0.12);
        items.push({ type: 'deduction', label: 'ИНПС (8%)',          amount: inps });
        items.push({ type: 'deduction', label: 'Даромад солиғи (12%)', amount: incomeTax });
      }

      const allEarnings   = items.filter(i => i.type === 'earning').reduce((s, i) => s + i.amount, 0);
      const allDeductions = items.filter(i => i.type === 'deduction').reduce((s, i) => s + i.amount, 0);
      const grossSalary   = baseSalary + allEarnings;
      const netSalary     = grossSalary - allDeductions;

      const doc = new HrmPayroll({
        tenantId:        req.tenantId,
        employeeId:      emp._id,
        period,
        baseSalary,
        items,
        grossSalary,
        totalDeductions: allDeductions,
        netSalary:       Math.max(netSalary, 0),
        daysWorked:      daysPresent,
        daysAbsent,
        overtimeHours:   overtimeHrs,
        status:          'draft',
        createdBy:       req.user._id,
      });
      await doc.save();
      created_docs.push(doc);
    }
    return success(res, { count: created_docs.length }, `${created_docs.length} та маош яратилди`);
  } catch (err) { next(err); }
});

router.post('/', HRM_MUTATE, async (req, res, next) => {
  try {
    const body = { ...req.body };
    const earnings    = (body.items || []).filter(i => i.type === 'earning').reduce((s, i) => s + Number(i.amount), 0);
    const deductions  = (body.items || []).filter(i => i.type === 'deduction').reduce((s, i) => s + Number(i.amount), 0);
    body.grossSalary  = (Number(body.baseSalary) || 0) + earnings;
    body.totalDeductions = deductions;
    body.netSalary    = body.grossSalary - deductions;
    const payroll = new HrmPayroll({ ...body, tenantId: req.tenantId, createdBy: req.user._id });
    await payroll.save();
    return created(res, payroll);
  } catch (err) { next(err); }
});

router.put('/:id', HRM_MUTATE, async (req, res, next) => {
  try {
    const body = { ...req.body };
    if (body.items !== undefined) {
      const earnings   = body.items.filter(i => i.type === 'earning').reduce((s, i) => s + Number(i.amount), 0);
      const deductions = body.items.filter(i => i.type === 'deduction').reduce((s, i) => s + Number(i.amount), 0);
      body.grossSalary  = (Number(body.baseSalary) || 0) + earnings;
      body.totalDeductions = deductions;
      body.netSalary    = body.grossSalary - deductions;
    }
    const payroll = await HrmPayroll.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      body,
      { new: true },
    );
    if (!payroll) return notFound(res);
    return success(res, payroll, 'Updated');
  } catch (err) { next(err); }
});

router.post('/bulk-approve', HRM_MUTATE, async (req, res, next) => {
  try {
    const { period } = req.body;
    if (!period) return res.status(400).json({ success: false, message: 'period required' });
    const result = await HrmPayroll.updateMany(
      { tenantId: req.tenantId, period, status: 'draft' },
      { $set: { status: 'approved' } },
    );
    return success(res, { modified: result.modifiedCount }, `${result.modifiedCount} та тасдиқланди`);
  } catch (err) { next(err); }
});

router.post('/bulk-pay', HRM_MUTATE, async (req, res, next) => {
  try {
    const { period } = req.body;
    if (!period) return res.status(400).json({ success: false, message: 'period required' });
    const result = await HrmPayroll.updateMany(
      { tenantId: req.tenantId, period, status: 'approved' },
      { $set: { status: 'paid', paidAt: new Date() } },
    );
    return success(res, { modified: result.modifiedCount }, `${result.modifiedCount} та тўланди`);
  } catch (err) { next(err); }
});

router.post('/:id/approve', HRM_MUTATE, async (req, res, next) => {
  try {
    const payroll = await HrmPayroll.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { status: 'approved' },
      { new: true },
    );
    if (!payroll) return notFound(res);
    return success(res, payroll, 'Approved');
  } catch (err) { next(err); }
});

router.post('/:id/pay', HRM_MUTATE, async (req, res, next) => {
  try {
    const payroll = await HrmPayroll.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { status: 'paid', paidAt: new Date() },
      { new: true },
    );
    if (!payroll) return notFound(res);
    return success(res, payroll, 'Paid');
  } catch (err) { next(err); }
});

router.delete('/:id', HRM_MUTATE, async (req, res, next) => {
  try {
    const payroll = await HrmPayroll.findOneAndDelete({ _id: req.params.id, tenantId: req.tenantId });
    if (!payroll) return notFound(res);
    return success(res, null, 'Deleted');
  } catch (err) { next(err); }
});

module.exports = router;
