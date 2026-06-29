const Debt = require('../models/Debt');
const { notifyUpcoming, notifyOverdue, notifyDueToday } = require('./debtTelegram');

const MS  = { h: 60 * 60 * 1000, d: 24 * 60 * 60 * 1000 };

function daysDiff(now, dueDate) {
  const a = new Date(now);     a.setHours(0, 0, 0, 0);
  const b = new Date(dueDate); b.setHours(0, 0, 0, 0);
  return Math.round((b - a) / MS.d);
}

function msSinceLast(debt) {
  if (!debt.lastNotifiedAt) return Infinity;
  return Date.now() - new Date(debt.lastNotifiedAt).getTime();
}

function shouldNotify(debt, diff) {
  if (debt.status === 'paid') return false;

  const elapsed = msSinceLast(debt);

  if (debt.status === 'overdue')  return elapsed >= 1 * MS.h;
  if (diff <= 7)                  return elapsed >= 2 * MS.h;
  return                                 elapsed >= 24 * MS.h;
}

async function runNotifications() {
  const now = new Date();

  const debts = await Debt.find({
    status: { $in: ['active', 'overdue'] },
    $or: [
      { telegramChatId:         { $ne: null } },
      { creditorTelegramChatId: { $ne: null } },
    ],
  });

  const saves = [];

  for (const debt of debts) {
    const diff = daysDiff(now, debt.dueDate);

    if (!shouldNotify(debt, diff)) continue;

    if (diff < 0) {
      notifyOverdue(debt).catch(() => {});
    } else if (diff === 0) {
      notifyDueToday(debt).catch(() => {});
    } else {
      notifyUpcoming(debt, diff).catch(() => {});
    }

    debt.lastNotifiedAt = now;
    saves.push(debt.save());
  }

  const allActive = await Debt.find({ status: { $in: ['active', 'overdue'] } });
  for (const d of allActive) {
    const prev = d.status;
    d.updateStatus();
    if (d.status !== prev) saves.push(d.save());
  }

  if (saves.length) await Promise.allSettled(saves);
  console.log(`[debtCron] ${now.toISOString()} — ${saves.length} ta yangilandi`);
}

function startDebtCron() {

  setInterval(async () => {
    try { await runNotifications(); }
    catch (e) { console.error('[debtCron] Error:', e.message); }
  }, 30 * 60 * 1000);

  setTimeout(() => {
    runNotifications().catch(e => console.error('[debtCron] Initial error:', e.message));
  }, 5000);
}

module.exports = { startDebtCron, runNotifications };
