const axios = require('axios');

const TEXTUP_EMAIL = process.env.TEXTUP_EMAIL || '';
const TEXTUP_PASSWORD = process.env.TEXTUP_PASSWORD || '';

const LEGACY_ESKIZ_EMAIL = 'ismoilkozokov.ytt@gmail.com';
const LEGACY_ESKIZ_PASSWORD = '8S12buTqYwuIjNYIJOcTFQAxU7bKAmP16aaY3JVJ';

const ESKIZ_EMAIL = process.env.ESKIZ_EMAIL || LEGACY_ESKIZ_EMAIL;
const ESKIZ_PASSWORD = process.env.ESKIZ_PASSWORD || LEGACY_ESKIZ_PASSWORD;
const ESKIZ_FROM = process.env.ESKIZ_FROM || '4546';
const SMS_DEBUG = process.env.SMS_DEBUG === 'true' || process.env.NODE_ENV === 'development';

let cachedToken = null;
let tokenExpiry = null;
let warnedLegacy = false;

let configCache = null;
let configCacheExp = 0;

let textupToken = null;
let textupUserId = null;
let textupTokenExpiry = 0;

function normalizePhone(phone) {
  return String(phone || '').replace(/\D/g, '');
}

function maskPhone(phone) {
  const n = normalizePhone(phone);
  if (!n) return 'unknown';
  if (n.length <= 5) return n;
  return `${n.slice(0, 3)}*****${n.slice(-2)}`;
}

function logSms(event, details = {}) {
  if (!SMS_DEBUG) return;
  console.log(`[sms] ${event}`, details);
}

function buildSmsError(message, meta = {}) {
  const err = new Error(message);
  err.meta = meta;
  return err;
}

async function readJsonSafe(response) {
  const rawText = await response.text();
  try { return { data: JSON.parse(rawText), rawText }; }
  catch { return { data: null, rawText }; }
}

async function getProviderConfig() {
  if (configCache && Date.now() < configCacheExp) return configCache;
  try {
    const SystemConfig = require('../models/SystemConfig');
    const cfg = await SystemConfig.getConfig();
    configCache = {
      provider: cfg.smsProvider || 'eskiz',
    };
    configCacheExp = Date.now() + 5 * 60 * 1000;
  } catch {
    configCache = { provider: 'eskiz' };
    configCacheExp = Date.now() + 60 * 1000;
  }
  return configCache;
}

function invalidateProviderCache() {
  configCache = null;
  configCacheExp = 0;
}

function warnIfUsingLegacyCredentials() {
  if (warnedLegacy) return;
  if (process.env.ESKIZ_EMAIL && process.env.ESKIZ_PASSWORD) return;
  warnedLegacy = true;
  console.warn('[sms] ESKIZ credentials not set in .env — using legacy fallback. Move them to environment variables.');
}

async function getEskizToken(forceRefresh = false) {
  warnIfUsingLegacyCredentials();
  if (!ESKIZ_EMAIL || !ESKIZ_PASSWORD) {
    throw buildSmsError('Eskiz credentials are not configured', { stage: 'config' });
  }
  if (!forceRefresh && cachedToken && tokenExpiry && Date.now() < tokenExpiry) {
    logSms('Using cached Eskiz token');
    return cachedToken;
  }
  logSms('Authenticating with Eskiz', { email: ESKIZ_EMAIL });
  const response = await fetch('https://notify.eskiz.uz/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: ESKIZ_EMAIL, password: ESKIZ_PASSWORD }),
  });
  const { data, rawText } = await readJsonSafe(response);
  const token = data?.data?.token;
  if (!response.ok || !token) {
    throw buildSmsError('Eskiz authentication failed', {
      stage: 'auth', httpStatus: response.status, response: data || rawText,
    });
  }
  cachedToken = token;
  tokenExpiry = Date.now() + 27 * 24 * 60 * 60 * 1000;
  logSms('Eskiz token received', { expiresInDays: 27 });
  return cachedToken;
}

async function sendViaEskiz(phone, message) {
  let token = await getEskizToken();
  let result = await eskizSendRequest(token, phone, message);

  const tokenExpired =
    result.providerStatus === 'error' &&
    JSON.stringify(result.data || result.rawText || '').toLowerCase().includes('token');

  if (tokenExpired) {
    logSms('Eskiz token expired, retrying', { phone: maskPhone(phone) });
    cachedToken = null;
    tokenExpiry = null;
    token = await getEskizToken(true);
    result = await eskizSendRequest(token, phone, message);
  }

  logSms('Eskiz response', {
    phone: maskPhone(phone),
    httpStatus: result.httpStatus,
    providerStatus: result.providerStatus,
    requestId: result.requestId,
  });

  if (!result.success) {
    throw buildSmsError('Eskiz rejected the request', {
      stage: 'send', phone,
      httpStatus: result.httpStatus,
      providerStatus: result.providerStatus,
      response: result.data || result.rawText,
    });
  }
  return { provider: 'eskiz', phone, httpStatus: result.httpStatus, providerStatus: result.providerStatus, requestId: result.requestId, response: result.data };
}

async function eskizSendRequest(token, phone, message) {
  const response = await fetch('https://notify.eskiz.uz/api/message/sms/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ mobile_phone: phone, message, from: ESKIZ_FROM }),
  });
  const { data, rawText } = await readJsonSafe(response);
  const providerStatus = data?.status || (response.ok ? 'unknown' : 'error');
  return {
    success: response.ok && providerStatus !== 'error',
    httpStatus: response.status, providerStatus, data, rawText,
    requestId: data?.data?.id || data?.id || null,
  };
}

async function getTextupToken(email, password, forceRefresh = false) {
  if (!forceRefresh && textupToken && Date.now() < textupTokenExpiry) {
    logSms('Using cached Textup token');
    return { token: textupToken, userId: textupUserId };
  }

  logSms('Authenticating with Textup', { email });

  try {
    const res = await axios.post('https://api-auth.textup.uz/v1/login', { email, password });
    const token = res.data?.accessToken;
    const userId = res.data?.user?.id;

    if (!token) throw buildSmsError('Textup: no accessToken in response', { stage: 'auth', response: res.data });

    textupToken = token;
    textupUserId = userId;
    textupTokenExpiry = Date.now() + 50 * 60 * 1000;

    logSms('Textup token received', { userId });
    return { token, userId };
  } catch (err) {
    const status = err.response?.status;
    const body = err.response?.data;
    throw buildSmsError('Textup authentication failed', { stage: 'auth', httpStatus: status, response: body || err.message });
  }
}

async function textupSendRequest(token, userId, phone, message) {
  const normalizedPhone = phone.startsWith('+') ? phone : `+${phone}`;
  const payload = {
    message,
    userId,
    name: process.env.TEXTUP_SENDER || '',
    templateId: process.env.TEXTUP_TEMPLATE_ID || 'a2813437-6fcc-44a5-ad56-0a9808f8af4c',
    recipients: [normalizedPhone],
  };

  logSms('Sending via Textup', {
    phone: maskPhone(phone),
    body: { ...payload, message },
  });

  const res = await axios.post('https://sms-api.textup.uz/v1/send', payload, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });

  logSms('Textup send response', {
    phone: maskPhone(phone),
    httpStatus: res.status,
    response: res.data,
  });

  return {
    provider: 'textup',
    phone: normalizedPhone,
    httpStatus: res.status,
    providerStatus: 'sent',
    requestId: res.data?.smsId || null,
    response: res.data,
  };
}

async function sendViaTextup(phone, message, email, password) {
  if (!email || !password) {
    throw buildSmsError('Textup credentials are not configured', { stage: 'config' });
  }

  let { token, userId } = await getTextupToken(email, password);

  try {
    return await textupSendRequest(token, userId, phone, message);
  } catch (err) {

    if (err.response?.status === 401) {
      logSms('Textup token expired, retrying with fresh token', { phone: maskPhone(phone) });
      textupToken = null;
      textupTokenExpiry = 0;
      const fresh = await getTextupToken(email, password, true);
      return await textupSendRequest(fresh.token, fresh.userId, phone, message);
    }
    throw buildSmsError('Textup rejected the request', {
      stage: 'send',
      phone,
      httpStatus: err.response?.status,
      response: err.response?.data || err.message,
    });
  }
}

async function sendSms(phone, message) {
  const normalizedPhone = normalizePhone(phone);
  const cfg = await getProviderConfig();

  logSms('Preparing SMS', {
    phone: maskPhone(normalizedPhone),
    provider: cfg.provider,
    messageLength: message.length,
  });

  if (cfg.provider === 'textup') {
    return sendViaTextup(normalizedPhone, message, TEXTUP_EMAIL, TEXTUP_PASSWORD);
  }
  return sendViaEskiz(normalizedPhone, message);
}

module.exports = { sendSms, normalizePhone, maskPhone, invalidateProviderCache };
