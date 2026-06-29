const axios = require('axios');

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const BASE_URL  = BOT_TOKEN ? `https://api.telegram.org/bot${BOT_TOKEN}` : null;

function fmtNum(n) {
  return new Intl.NumberFormat('uz-UZ').format(Math.round(n || 0));
}
function fmtDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function fmtRemaining(debt) {
  const parts = [];
  if ((debt.currency === 'UZS' || debt.currency === 'BOTH') && debt.remainingUZS > 0) {
    parts.push(`<b>${fmtNum(debt.remainingUZS)} so'm</b>`);
  }
  if ((debt.currency === 'USD' || debt.currency === 'BOTH') && debt.remainingUSD > 0) {
    parts.push(`<b>$${fmtNum(debt.remainingUSD)}</b>`);
  }
  return parts.length ? parts.join(' + ') : '<b>0</b>';
}

async function sendMsg(chatId, text) {
  if (!BASE_URL || !chatId) return;
  try {
    await axios.post(`${BASE_URL}/sendMessage`, {
      chat_id:    chatId,
      text,
      parse_mode: 'HTML',
    }, { timeout: 8000 });
  } catch (e) {
    console.warn(`[debtTelegram] sendMsg to ${chatId} failed:`, e.message);
  }
}

async function notifyUpcoming(debt, daysLeft) {
  if (!debt) return;

  const remaining = fmtRemaining(debt);

  if (debt.telegramChatId) {
    await sendMsg(debt.telegramChatId,
      `📋 <b>Xurmatli ${debt.fullName},</b>\n\n` +
      `Qarzingiz bo'yicha eslatma:\n\n` +
      `💰 To'lash kerak:  ${remaining}\n` +
      `📅 To'lov muddati: <b>${fmtDate(debt.dueDate)}</b>\n` +
      `⏰ <b>${daysLeft} kun qoldi</b>\n\n` +
      `Iltimos, o'z vaqtida to'lang.`
    );
  }

  if (debt.creditorTelegramChatId) {
    await sendMsg(debt.creditorTelegramChatId,
      `📢 <b>${debt.fullName}</b> uchun to'lov muddati yaqinlashmoqda\n\n` +
      `💰 Qoldiq: ${remaining}\n` +
      `📅 Muddat: <b>${fmtDate(debt.dueDate)}</b>\n` +
      `⏰ <b>${daysLeft} kun qoldi</b>`
    );
  }
}

async function notifyOverdue(debt) {
  if (!debt) return;

  const daysOverdue = debt.dueDate
    ? Math.floor((Date.now() - new Date(debt.dueDate)) / 86400000)
    : 0;

  const remaining = fmtRemaining(debt);

  if (debt.telegramChatId) {
    await sendMsg(debt.telegramChatId,
      `⚠️ <b>Xurmatli ${debt.fullName},</b>\n\n` +
      `Qarzingiz <b>muddatidan o'tgan!</b>\n\n` +
      `💰 To'lash kerak:  ${remaining}\n` +
      `📅 To'lov muddati: <b>${fmtDate(debt.dueDate)}</b>\n` +
      `🔴 <b>${daysOverdue} kun kechikdi</b>\n\n` +
      `Iloji boricha tezroq to'lovni amalga oshiring.`
    );
  }

  if (debt.creditorTelegramChatId) {
    await sendMsg(debt.creditorTelegramChatId,
      `🔴 <b>${debt.fullName}</b> — to'lov muddati o'tdi!\n\n` +
      `💰 Qoldiq: ${remaining}\n` +
      `📅 Muddat: <b>${fmtDate(debt.dueDate)}</b>\n` +
      `⏳ <b>${daysOverdue} kun kechikdi</b>`
    );
  }
}

async function notifyDueToday(debt) {
  if (!debt) return;

  const remaining = fmtRemaining(debt);

  if (debt.telegramChatId) {
    await sendMsg(debt.telegramChatId,
      `🔔 <b>Xurmatli ${debt.fullName},</b>\n\n` +
      `Bugun to'lov kuni!\n\n` +
      `💰 To'lash kerak: ${remaining}\n` +
      `📅 Muddat: <b>${fmtDate(debt.dueDate)}</b>\n\n` +
      `Bugun to'lovni amalga oshiring.`
    );
  }

  if (debt.creditorTelegramChatId) {
    await sendMsg(debt.creditorTelegramChatId,
      `🔔 <b>${debt.fullName}</b> — bugun to'lov kuni!\n\n` +
      `💰 Summa: ${remaining}`
    );
  }
}

async function notifyPaid(debt, paidUZS = 0, paidUSD = 0) {
  if (!debt) return;

  const today     = new Date().toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const isPaidOff = debt.status === 'paid';
  const remaining = fmtRemaining(debt);

  const paidParts = [];
  if (paidUZS > 0) paidParts.push(`<b>${fmtNum(paidUZS)} so'm</b>`);
  if (paidUSD > 0) paidParts.push(`<b>$${fmtNum(paidUSD)}</b>`);
  const paidStr = paidParts.join(' + ') || '—';

  if (debt.telegramChatId) {
    const text = isPaidOff
      ? `✅ <b>Xurmatli ${debt.fullName},</b>\n\n` +
        `Qarzingiz to'liq to'landi!\n\n` +
        `📅 Sana:     <b>${today}</b>\n` +
        `💰 To'landi: ${paidStr}\n\n` +
        `🎉 Tabriklaymiz! Qarz yopildi.`
      : `✅ <b>Xurmatli ${debt.fullName},</b>\n\n` +
        `To'lovingiz qabul qilindi.\n\n` +
        `📅 Sana:         <b>${today}</b>\n` +
        `💸 To'landi:     ${paidStr}\n` +
        `💳 Qoldiq:       ${remaining}\n` +
        `📆 To'lov mudd.: <b>${fmtDate(debt.dueDate)}</b>`;
    await sendMsg(debt.telegramChatId, text);
  }

  if (debt.creditorTelegramChatId) {
    const text = isPaidOff
      ? `✅ <b>${debt.fullName}</b> qarzni to'liq to'ladi!\n` +
        `📅 ${today}   💰 ${paidStr}`
      : `💸 <b>${debt.fullName}</b> to'lov amalga oshirdi\n` +
        `📅 ${today}\n` +
        `💰 To'landi: ${paidStr}\n` +
        `💳 Qoldiq:   ${remaining}`;
    await sendMsg(debt.creditorTelegramChatId, text);
  }
}

module.exports = { sendMsg, notifyUpcoming, notifyOverdue, notifyDueToday, notifyPaid };
