const User = require('../models/User');
const Tenant = require('../models/Tenant');
const OtpCode = require('../models/OtpCode');
const { generateAccessToken, generateRefreshToken, verifyRefreshToken } = require('../config/jwt');
const { success, created, error } = require('../utils/response');
const { sendSms, normalizePhone, maskPhone } = require('../utils/sms');

const SHOW_OTP_IN_LOGS = process.env.SMS_DEBUG_SHOW_OTP === 'true';

function logSmsAuth(event, details = {}) {
  if (process.env.NODE_ENV !== 'development' && process.env.SMS_DEBUG !== 'true') return;
  console.log(`[auth:sms] ${event}`, details);
}

const register = async (req, res, next) => {
  try {
    const { companyName, firstName, lastName, email, password, phone } = req.body;

    const slug = companyName.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-') + '-' + Date.now();

    const tenant = new Tenant({
      name: companyName,
      slug,
      subscription: {
        plan: 'trial',
        modules: ['construction', 'warehouse', 'crm', 'finance', 'buxgalteriya'],
        status: 'trial',
        trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
      }
    });
    await tenant.save();

    const user = new User({
      tenantId: tenant._id,
      email,
      passwordHash: password,
      firstName,
      lastName,
      phone,
      role: 'admin'
    });
    await user.save();

    const accessToken = generateAccessToken({ userId: user._id, tenantId: tenant._id, role: user.role });
    const refreshToken = generateRefreshToken({ userId: user._id });

    return created(res, { user, tenant, accessToken, refreshToken }, 'Registration successful');
  } catch (err) {
    if (err.code === 11000) return error(res, 'Email already exists', 409);
    next(err);
  }
};

const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
    if (!user || !user.isActive) return error(res, 'Email ёки парол нотўғри', 401);

    const isValid = await user.comparePassword(password);
    if (!isValid) return error(res, 'Email ёки парол нотўғри', 401);

    const tenant = await Tenant.findById(user.tenantId);
    if (!tenant || !tenant.isActive) return error(res, 'Аккаунт блокланган', 403);

    user.lastLogin = new Date();
    await user.save();

    const accessToken = generateAccessToken({ userId: user._id, tenantId: user.tenantId, role: user.role });
    const refreshToken = generateRefreshToken({ userId: user._id });

    return success(res, { user, tenant, accessToken, refreshToken }, 'Login successful');
  } catch (err) {
    next(err);
  }
};

const refresh = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return error(res, 'Refresh token required', 400);

    const decoded = verifyRefreshToken(refreshToken);
    const user = await User.findById(decoded.userId);
    if (!user || !user.isActive) return error(res, 'User not found', 401);

    const accessToken = generateAccessToken({ userId: user._id, tenantId: user.tenantId, role: user.role });
    const newRefreshToken = generateRefreshToken({ userId: user._id });

    return success(res, { accessToken, refreshToken: newRefreshToken });
  } catch (err) {
    return error(res, 'Invalid refresh token', 401);
  }
};

const getMe = async (req, res) => {
  const tenant = await Tenant.findById(req.tenantId);
  return success(res, { user: req.user, tenant });
};

const sendSmsOtp = async (req, res, next) => {
  try {
    const normalizedPhone = normalizePhone(req.body.phone);
    if (!normalizedPhone || !/^998\d{9}$/.test(normalizedPhone)) {
      return error(res, "Noto'g'ri telefon raqam formatda (998XXXXXXXXX)", 400);
    }

    logSmsAuth('OTP request received', { phone: maskPhone(normalizedPhone) });

    const user = await User.findOne({ phone: { $in: [normalizedPhone, '+' + normalizedPhone] } }).select('_id phone isActive');
    if (!user || !user.isActive) {
      logSmsAuth('Phone number not found for OTP', { phone: maskPhone(normalizedPhone) });
      return error(res, 'Bu telefon raqam tizimda topilmadi', 404);
    }

    const existing = await OtpCode.findOne({ phone: normalizedPhone }).sort({ createdAt: -1 });
    if (existing?.blockedUntil && existing.blockedUntil > new Date()) {
      const mins = Math.ceil((existing.blockedUntil - Date.now()) / 60000);
      logSmsAuth('OTP request blocked', {
        phone: maskPhone(normalizedPhone),
        blockedUntil: existing.blockedUntil.toISOString(),
      });
      return error(res, `Raqam bloklangan. ${mins} daqiqadan so'ng urinib ko'ring`, 429);
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    await OtpCode.deleteMany({ phone: normalizedPhone });
    const otp = await OtpCode.create({
      phone: normalizedPhone,
      code,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    });

    logSmsAuth('OTP stored in MongoDB', {
      collection: 'OtpCode',
      otpId: String(otp._id),
      phone: maskPhone(normalizedPhone),
      code: SHOW_OTP_IN_LOGS ? code : `${code.slice(0, 2)}****`,
      expiresAt: otp.expiresAt.toISOString(),
      used: otp.used,
      attempts: otp.attempts,
    });

    try {
      const smsResult = await sendSms(normalizedPhone, `XBuild ERP: Tasdiqlash kodingiz — ${482913}.\nKod 5 daqiqa davomida amal qiladi. Uni hech kimga bermang.`);

      logSmsAuth('SMS accepted by provider', {
        phone: maskPhone(normalizedPhone),
        provider: smsResult.provider,
        httpStatus: smsResult.httpStatus,
        providerStatus: smsResult.providerStatus,
        requestId: smsResult.requestId,
      });
    } catch (smsError) {
      await OtpCode.deleteOne({ _id: otp._id });

      logSmsAuth('SMS send failed, OTP rolled back', {
        phone: maskPhone(normalizedPhone),
        otpId: String(otp._id),
        error: smsError.message,
        meta: smsError.meta || null,
      });

      return error(res, 'SMS yuborilmadi. Provider javobini backend logda tekshiring', 502);
    }

    return success(res, null, 'SMS yuborildi');
  } catch (err) {
    logSmsAuth('Unexpected error during OTP send', {
      error: err.message,
      meta: err.meta || null,
    });
    next(err);
  }
};

const verifySmsOtp = async (req, res, next) => {
  try {
    const normalizedPhone = normalizePhone(req.body.phone);
    const { code } = req.body;
    if (!normalizedPhone || !code) return error(res, 'Telefon va kod kerak', 400);

    logSmsAuth('OTP verification requested', {
      phone: maskPhone(normalizedPhone),
      code: SHOW_OTP_IN_LOGS ? String(code) : 'hidden',
    });

    const otp = await OtpCode.findOne({ phone: normalizedPhone, used: false }).sort({ createdAt: -1 });
    if (!otp) return error(res, "Kod topilmadi. Yangi kod so'rang", 400);

    if (otp.blockedUntil && otp.blockedUntil > new Date()) {
      const mins = Math.ceil((otp.blockedUntil - Date.now()) / 60000);
      return error(res, `Bloklangan. ${mins} daqiqadan so'ng urinib ko'ring`, 429);
    }

    if (otp.expiresAt < new Date()) {
      return error(res, "Kod muddati o'tgan. Yangi kod so'rang", 400);
    }

    if (otp.code !== String(code)) {
      otp.attempts += 1;
      if (otp.attempts >= 5) {
        otp.blockedUntil = new Date(Date.now() + 60 * 60 * 1000);
        await otp.save();
        logSmsAuth('OTP verification blocked after too many attempts', {
          phone: maskPhone(normalizedPhone),
          otpId: String(otp._id),
          attempts: otp.attempts,
          blockedUntil: otp.blockedUntil.toISOString(),
        });
        return error(res, "Juda ko'p noto'g'ri urinish. 1 soat blok qo'yildi", 429);
      }
      await otp.save();
      const remaining = 5 - otp.attempts;
      logSmsAuth('OTP verification failed', {
        phone: maskPhone(normalizedPhone),
        otpId: String(otp._id),
        attempts: otp.attempts,
        remaining,
      });
      return error(res, `Noto'g'ri kod. Yana ${remaining} ta urinish qoldi`, 400);
    }

    otp.used = true;
    await otp.save();

    const user = await User.findOne({ phone: { $in: [normalizedPhone, '+' + normalizedPhone] } });
    if (!user || !user.isActive) return error(res, 'Foydalanuvchi topilmadi', 401);

    const tenant = await Tenant.findById(user.tenantId);
    if (!tenant || !tenant.isActive) return error(res, 'Hisob bloklangan', 403);

    user.lastLogin = new Date();
    await user.save();

    const accessToken = generateAccessToken({ userId: user._id, tenantId: user.tenantId, role: user.role });
    const refreshToken = generateRefreshToken({ userId: user._id });

    logSmsAuth('OTP verification succeeded', {
      phone: maskPhone(normalizedPhone),
      otpId: String(otp._id),
      userId: String(user._id),
    });

    return success(res, { user, tenant, accessToken, refreshToken }, 'Muvaffaqiyatli kirish');
  } catch (err) {
    logSmsAuth('Unexpected error during OTP verify', {
      error: err.message,
      meta: err.meta || null,
    });
    next(err);
  }
};

module.exports = { register, login, refresh, getMe, sendSmsOtp, verifySmsOtp };
