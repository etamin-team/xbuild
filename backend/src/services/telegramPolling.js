const axios = require('axios');
const Debt  = require('../models/Debt');

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const BASE  = TOKEN ? `https://api.telegram.org/bot${TOKEN}` : null;

async function tg(method, data = {}) {
  if (!BASE) return null;
  try {
    const r = await axios.post(`${BASE}/${method}`, data, { timeout: 10000 });
    return r.data;
  } catch {
    return null;
  }
}

function fmtNum(n) {
  return new Intl.NumberFormat('uz-UZ').format(Math.round(n || 0));
}
function fmtDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
function daysLabel(dueDate) {
  const diff = Math.ceil((new Date(dueDate) - new Date()) / 86400000);
  if (diff < 0)   return `🔴 ${Math.abs(diff)} kun kechikdi`;
  if (diff === 0) return '🔴 Bugun muddati!';
  if (diff <= 3)  return `🟠 ${diff} kun qoldi`;
  if (diff <= 7)  return `🟡 ${diff} kun qoldi`;
  return `🟢 ${diff} kun qoldi`;
}
function statusEmoji(s) {
  return s === 'paid' ? '✅' : s === 'overdue' ? '🔴' : '🔵';
}

const BTN = {
  debts:    '💳 Qarzlarim',
  history:  '📜 To\'lovlar tarixi',
  summary:  '📊 Umumiy holat',
  upcoming: '⏰ Yaqin muddatlar',
  refresh:  '🔄 Yangilash',
  back:     '🏠 Bosh sahifa',
};

function mainKeyboard() {
  return {
    keyboard: [
      [{ text: BTN.debts },    { text: BTN.history  }],
      [{ text: BTN.summary },  { text: BTN.upcoming }],
      [{ text: BTN.refresh }],
    ],
    resize_keyboard:  true,
    persistent:       true,
  };
}

function backKeyboard() {
  return {
    keyboard: [[{ text: BTN.back }]],
    resize_keyboard: true,
    persistent:      true,
  };
}

function contactKeyboard() {
  return {
    keyboard: [[{ text: '📱 Kontaktimni yuborish', request_contact: true }]],
    resize_keyboard: true,
    one_time_keyboard: true,
  };
}
function removeKeyboard() {
  return { remove_keyboard: true };
}

async function getDebts(chatId) {
  return Debt.find({ telegramChatId: String(chatId) });
}
async function isRegistered(chatId) {
  const c = await Debt.countDocuments({ telegramChatId: String(chatId) });
  return c > 0;
}

function buildMainText(debts) {
  const active  = debts.filter(d => d.status !== 'paid').length;
  const overdue = debts.filter(d => d.status === 'overdue').length;
  const paid    = debts.filter(d => d.status === 'paid').length;
  const name    = debts[0]?.fullName || '—';
  const phone   = debts[0]?.phone   || '—';

  return (
    `🏠 <b>Shaxsiy kabinet</b>\n` +
    `${'─'.repeat(24)}\n` +
    `👤 <b>${name}</b>\n` +
    `📱 <code>${phone}</code>\n` +
    `${'─'.repeat(24)}\n` +
    `🔵 Faol qarzlar:     <b>${active}</b> ta\n` +
    `🔴 Muddati o'tgan:  <b>${overdue}</b> ta\n` +
    `✅ To'langan:        <b>${paid}</b> ta\n` +
    `${'─'.repeat(24)}\n` +
    `Quyidagi tugmalardan foydalaning 👇`
  );
}

async function sendMainMenu(chatId, debts) {
  return send(chatId, buildMainText(debts), mainKeyboard());
}

function buildDebtText(debts) {
  const active = debts.filter(d => d.status !== 'paid');
  const paid   = debts.filter(d => d.status === 'paid');

  if (debts.length === 0) return '📭 Qarzlar topilmadi.';

  const lines = [`💳 <b>Qarzlarim (${debts.length} ta)</b>\n`];

  active.forEach((d, i) => {
    lines.push(`${i + 1}. ${statusEmoji(d.status)} <b>${d.fullName}</b>`);
    if (d.currency === 'UZS' || d.currency === 'BOTH') {
      lines.push(`   💰 Qoldiq: <b>${fmtNum(d.remainingUZS)} so'm</b>`);
    }
    if (d.currency === 'USD' || d.currency === 'BOTH') {
      lines.push(`   💵 Qoldiq: <b>$${fmtNum(d.remainingUSD)}</b>`);
    }
    lines.push(`   📅 Muddat: ${fmtDate(d.dueDate)}`);
    if (d.status !== 'paid') lines.push(`   ⏱ ${daysLabel(d.dueDate)}`);
    if (i < active.length - 1) lines.push('');
  });

  if (paid.length > 0) {
    lines.push(`\n✅ <b>To'langan (${paid.length} ta):</b>`);
    paid.forEach(d => {
      const parts = [];
      if (d.originalAmountUZS > 0) parts.push(`${fmtNum(d.originalAmountUZS)} so'm`);
      if (d.originalAmountUSD > 0) parts.push(`$${fmtNum(d.originalAmountUSD)}`);
      lines.push(`  • ${parts.join(' + ')} — ${fmtDate(d.dueDate)}`);
    });
  }

  return lines.join('\n');
}

function buildHistoryText(debts) {
  const allPayments = [];

  for (const d of debts) {
    for (const p of (d.payments || [])) {
      allPayments.push({ ...p._doc || p, debtorName: d.fullName });
    }
  }

  if (allPayments.length === 0) {
    return `📜 <b>To'lovlar tarixi</b>\n\n<i>Hozircha to'lovlar yo'q.</i>`;
  }

  allPayments.sort((a, b) => new Date(b.date) - new Date(a.date));

  const lines = [`📜 <b>To'lovlar tarixi (${allPayments.length} ta)</b>\n`];

  allPayments.slice(0, 10).forEach((p, i) => {
    const parts = [];
    if (p.amountUZS > 0) parts.push(`${fmtNum(p.amountUZS)} so'm`);
    if (p.amountUSD > 0) parts.push(`$${fmtNum(p.amountUSD)}`);
    lines.push(
      `${i + 1}. 📅 ${fmtDate(p.date)}\n` +
      `   💸 <b>${parts.join(' + ')}</b>` +
      (p.note ? `\n   📝 <i>${p.note}</i>` : '')
    );
    if (i < Math.min(allPayments.length, 10) - 1) lines.push('');
  });

  if (allPayments.length > 10) {
    lines.push(`\n<i>... va yana ${allPayments.length - 10} ta to'lov</i>`);
  }

  return lines.join('\n');
}

function buildSummaryText(debts) {
  const active  = debts.filter(d => d.status === 'active');
  const overdue = debts.filter(d => d.status === 'overdue');
  const paid    = debts.filter(d => d.status === 'paid');

  function sumLine(list) {
    let uzs = 0, usd = 0;
    list.forEach(d => { uzs += d.remainingUZS || 0; usd += d.remainingUSD || 0; });
    const parts = [];
    if (uzs > 0) parts.push(`${fmtNum(uzs)} so'm`);
    if (usd > 0) parts.push(`$${fmtNum(usd)}`);
    return parts.length ? parts.join(' + ') : '0';
  }

  return (
    `📊 <b>Umumiy holat</b>\n` +
    `${'─'.repeat(26)}\n\n` +
    `🔵 <b>Faol qarzlar</b>  —  ${active.length} ta\n` +
    (active.length ? `   💰 Qoldiq: <b>${sumLine(active)}</b>\n` : '') +
    `\n🔴 <b>Muddati o'tgan</b>  —  ${overdue.length} ta\n` +
    (overdue.length ? `   💰 Qoldiq: <b>${sumLine(overdue)}</b>\n` : '') +
    `\n✅ <b>To'langan</b>  —  ${paid.length} ta\n` +
    `${'─'.repeat(26)}\n` +
    `📋 Jami: <b>${debts.length}</b> ta qarz`
  );
}

function buildUpcomingText(debts) {
  const now = new Date();
  const relevant = debts
    .filter(d => d.status !== 'paid')
    .map(d => ({ ...d._doc, diff: Math.ceil((new Date(d.dueDate) - now) / 86400000) }))
    .sort((a, b) => a.diff - b.diff);

  if (!relevant.length) return `⏰ <b>Yaqin muddatlar</b>\n\n<i>Faol qarzlar yo'q.</i>`;

  const lines = [`⏰ <b>Yaqin muddatlar</b>\n`];
  relevant.forEach((d, i) => {
    const parts = [];
    if (d.remainingUZS > 0) parts.push(`${fmtNum(d.remainingUZS)} so'm`);
    if (d.remainingUSD > 0) parts.push(`$${fmtNum(d.remainingUSD)}`);
    lines.push(
      `${i + 1}. ${statusEmoji(d.status)} <b>${d.fullName}</b>\n` +
      `   💰 ${parts.join(' + ')}\n` +
      `   📅 ${fmtDate(d.dueDate)}  ${daysLabel(d.dueDate)}`
    );
    if (i < relevant.length - 1) lines.push('');
  });
  return lines.join('\n');
}

async function send(chatId, text, keyboard) {
  await tg('sendMessage', {
    chat_id:      chatId,
    parse_mode:   'HTML',
    reply_markup: keyboard,
    text,
  });
}

async function handleStart(msg) {
  const chatId    = msg.chat.id;
  const firstName = msg.chat.first_name || 'Foydalanuvchi';

  const registered = await isRegistered(chatId);
  if (registered) {
    const debts = await getDebts(chatId);
    await sendMainMenu(chatId, debts);
    return;
  }

  await send(chatId,
    `👋 Assalomu alaykum, <b>${firstName}</b>!\n\n` +
    `Bu bot qarz eslatmalari uchun.\n\n` +
    `📱 Pastdagi tugmani bosib kontaktingizni yuboring — ` +
    `tizim sizi avtomatik topib ulaydi.`,
    contactKeyboard()
  );
}

async function handleContact(msg) {
  const chatId  = msg.chat.id;
  const contact = msg.contact;

  if (String(contact.user_id) !== String(chatId)) {
    await send(chatId, "❌ Iltimos, faqat <b>o'z</b> kontaktingizni yuboring.", contactKeyboard());
    return;
  }

  const digits = (contact.phone_number || '').replace(/\D/g, '');
  const last9  = digits.slice(-9);

  await Debt.updateMany(
    { phone: { $regex: last9, $options: 'i' } },
    { $set: { telegramChatId: String(chatId) } }
  );

  const debts = await getDebts(chatId);

  if (debts.length === 0) {
    await send(chatId,
      `🚫 <b>Kirish taqiqlandi</b>\n\n` +
      `<code>+${digits}</code> raqami tizimda mavjud emas.\n\n` +
      `Siz ushbu botdan foydalanish huquqiga ega emassiz.\n` +
      `Qo'shimcha ma'lumot uchun administrator bilan bog'laning.`,
      removeKeyboard()
    );
    return;
  }

  await send(chatId,
    `✅ <b>Muvaffaqiyatli ulandi!</b>\n` +
    `📱 <code>+${digits}</code>   📋 <b>${debts.length}</b> ta qarz`,
    removeKeyboard()
  );
  await sendMainMenu(chatId, debts);
}

async function handleMessage(msg) {
  if (!msg?.chat?.id) return;
  const chatId = msg.chat.id;
  const text   = msg.text || '';

  if (msg.contact)             { await handleContact(msg); return; }
  if (text.startsWith('/start')){ await handleStart(msg);  return; }

  const registered = await isRegistered(chatId);
  if (!registered) {
    await send(chatId,
      `🚫 <b>Kirish taqiqlandi</b>\n\n` +
      `Siz tizimda ro'yxatdan o'tmadingiz.\n` +
      `/start orqali ro'yxatdan o'ting.`,
      removeKeyboard()
    );
    return;
  }

  const debts = await getDebts(chatId);

  if (text === BTN.debts)    { await send(chatId, buildDebtText(debts),     backKeyboard()); return; }
  if (text === BTN.history)  { await send(chatId, buildHistoryText(debts),  backKeyboard()); return; }
  if (text === BTN.summary)  { await send(chatId, buildSummaryText(debts),  backKeyboard()); return; }
  if (text === BTN.upcoming) { await send(chatId, buildUpcomingText(debts), backKeyboard()); return; }
  if (text === BTN.back || text === BTN.refresh) { await sendMainMenu(chatId, debts); return; }

  await sendMainMenu(chatId, debts);
}

let offset     = 0;
let running    = false;
let intervalId = null;

async function poll() {
  if (!BASE) return;
  try {
    const res = await axios.get(`${BASE}/getUpdates`, {
      params: { offset, timeout: 5, allowed_updates: ['message'] },
      timeout: 10000,
    });
    const updates = res.data?.result || [];
    for (const upd of updates) {
      offset = upd.update_id + 1;
      if (upd.message) handleMessage(upd.message).catch(() => {});
    }
  } catch {

  }
}

function startTelegramPolling() {
  if (!TOKEN) {
    console.log('[telegram] TELEGRAM_BOT_TOKEN not set — polling disabled');
    return;
  }
  if (running) return;
  running = true;

  tg('deleteWebhook', { drop_pending_updates: true }).then(async () => {

    try {
      const res = await axios.get(`${BASE}/getUpdates`, {
        params: { offset: -1, limit: 1 },
        timeout: 5000,
      });
      const last = res.data?.result?.[0];
      if (last) offset = last.update_id + 1;
    } catch {  }

    console.log('[telegram] Polling started (offset:', offset, ')');
    intervalId = setInterval(poll, 3000);
  });
}

function stopTelegramPolling() {
  if (intervalId) clearInterval(intervalId);
  running = false;
}

module.exports = { startTelegramPolling, stopTelegramPolling };
