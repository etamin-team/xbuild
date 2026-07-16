const Sale = require('../models/Sale');
const DepartmentSale = require('../models/sales-department/DepartmentSale');
const Notification = require('../models/Notification');
const User = require('../models/User');


function clientLabel(sale) {
  const c = sale.clientId;
  if (!c) return 'Мижоз';
  return [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || c.companyName || 'Мижоз';
}

function formatMoney(amount) {
  return `${Number(amount || 0).toLocaleString('uz-UZ')} сўм`;
}

async function notifyPaymentOverdue(sale, item, { link, modelName }) {
  const roles = ['admin', 'super_admin', 'accountant', 'sales_manager'];
  const recipients = await User.find({
    tenantId: sale.tenantId,
    isActive: true,
    $or: [
      { role: { $in: roles } },
      ...(sale.salesManagerId ? [{ _id: sale.salesManagerId }] : []),
    ],
  }).select('_id');

  const uniqueIds = [...new Set(recipients.map((u) => u._id.toString()))];
  if (!uniqueIds.length) return;

  const owed = Math.max(0, (Number(item.amount) || 0) - (Number(item.paidAmount) || 0));
  const dueStr = item.dueDate
    ? new Date(item.dueDate).toLocaleDateString('uz-UZ')
    : '—';
  const message = `${clientLabel(sale)} — шартнома ${sale.contractNumber || '—'}: `
    + `${dueStr} муддатли тўлов (${formatMoney(owed)}) муддати ўтди.`;

  await Notification.insertMany(uniqueIds.map((userId) => ({
    tenantId: sale.tenantId,
    userId,
    type: 'payment_overdue',
    title: 'Тўлов муддати ўтди',
    message,
    severity: 'warning',
    link,
    data: {
      saleId: sale._id,
      saleModel: modelName,
      scheduleItemId: item._id,
      contractNumber: sale.contractNumber,
      dueDate: item.dueDate,
      amount: item.amount,
      paidAmount: item.paidAmount || 0,
      owed,
    },
  })));
}

async function markOverdueForModel(Model, { link, modelName }) {
  const now = new Date();
  const sales = await Model.find({
    status: 'active',
    paymentSchedule: {
      $elemMatch: {
        dueDate: { $lt: now },
        status: { $in: ['unpaid', 'partial'] },
      },
    },
  }).populate('clientId', 'firstName lastName companyName');

  let marked = 0;
  let notified = 0;

  for (const sale of sales) {
    const newlyOverdue = [];

    for (const item of sale.paymentSchedule || []) {
      if (item.status === 'paid' || item.status === 'overdue') continue;
      const owed = (Number(item.amount) || 0) - (Number(item.paidAmount) || 0);
      if (owed <= 0) continue;
      if (new Date(item.dueDate) >= now) continue;

      item.status = 'overdue';
      newlyOverdue.push(item);
    }

    if (!newlyOverdue.length) continue;

    await sale.save();
    marked += newlyOverdue.length;

    for (const item of newlyOverdue) {
      try {
        await notifyPaymentOverdue(sale, item, { link, modelName });
        notified += 1;
      } catch (e) {
        console.error(`[paymentOverdueCron] notify failed (${modelName}):`, e.message);
      }
    }
  }

  return { marked, notified, scanned: sales.length };
}

async function runPaymentOverdue() {
  const now = new Date();
  const main = await markOverdueForModel(Sale, {
    link: '/debts',
    modelName: 'Sale',
  });
  const dept = await markOverdueForModel(DepartmentSale, {
    link: '/sales-department/sales',
    modelName: 'DepartmentSale',
  });

  console.log(
    `[paymentOverdueCron] ${now.toISOString()} — `
    + `Sale marked=${main.marked} notified=${main.notified}; `
    + `DepartmentSale marked=${dept.marked} notified=${dept.notified}`,
  );
}

function startPaymentOverdueCron() {
  setInterval(async () => {
    try { await runPaymentOverdue(); }
    catch (e) { console.error('[paymentOverdueCron] Error:', e.message); }
  }, 30 * 60 * 1000); // same cadence as debtCron

  setTimeout(() => {
    runPaymentOverdue().catch((e) => console.error('[paymentOverdueCron] Initial error:', e.message));
  }, 8000);
}

module.exports = { startPaymentOverdueCron, runPaymentOverdue };
