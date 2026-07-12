const express = require('express');
const router = express.Router();
const { authenticate, authorize, invalidateTenantCache } = require('../middleware/auth');
const Tenant = require('../models/Tenant');
const User = require('../models/User');
const Project = require('../models/Project');
const Notification = require('../models/Notification');
const PromoCode = require('../models/PromoCode');
const { success, created, paginated, error } = require('../utils/response');

router.use(authenticate, authorize('super_admin'));

async function logNotif(req, type, title, message, data = {}) {
  try {
    await Notification.create({
      tenantId: req.tenantId,
      userId: req.user._id,
      type,
      title,
      message,
      severity: 'info',
      actorUserId: req.user._id,
      data,
    });
  } catch (_) {}
}

router.get('/stats', async (req, res, next) => {
  try {
    const now = new Date();

    const [
      totalTenants,
      activeTenants,
      trialTenants,
      expiredTenants,
      totalAdmins,
      totalProjects,
      totalUsers,
      recentTenants,
      promoCodes,
    ] = await Promise.all([
      Tenant.countDocuments({ isActive: true, _id: { $ne: req.tenantId } }),
      Tenant.countDocuments({
        isActive: true,
        _id: { $ne: req.tenantId },
        $or: [
          { 'subscription.status': 'active', 'subscription.currentPeriodEnd': { $gt: now } },
          { 'subscription.status': 'trial', 'subscription.trialEndsAt': { $gt: now } },
        ],
      }),
      Tenant.countDocuments({ isActive: true, _id: { $ne: req.tenantId }, 'subscription.plan': 'trial' }),
      Tenant.countDocuments({
        isActive: true,
        _id: { $ne: req.tenantId },
        $or: [
          { 'subscription.status': 'active', 'subscription.currentPeriodEnd': { $lt: now } },
          { 'subscription.status': 'trial', 'subscription.trialEndsAt': { $lt: now } },
        ],
      }),
      User.countDocuments({ role: 'admin', tenantId: { $ne: req.tenantId } }),
      Project.countDocuments({}),
      User.countDocuments({ tenantId: { $ne: req.tenantId } }),
      Tenant.find({ isActive: true, _id: { $ne: req.tenantId } })
        .sort({ createdAt: -1 }).limit(5)
        .select('name subscription.plan subscription.status createdAt balance'),
      PromoCode.countDocuments({ isActive: true }),
    ]);

    const projectsPerTenant = await Project.aggregate([
      { $group: { _id: '$tenantId', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 5 },
    ]);
    const tenantIds = projectsPerTenant.map(p => p._id);
    const topTenants = await Tenant.find({ _id: { $in: tenantIds } }).select('name');
    const tenantNameMap = Object.fromEntries(topTenants.map(t => [t._id.toString(), t.name]));
    const topProjects = projectsPerTenant.map(p => ({
      tenantName: tenantNameMap[p._id?.toString()] || 'Unknown',
      count: p.count,
    }));

    const planDist = await Tenant.aggregate([
      { $match: { isActive: true, _id: { $ne: req.tenantId } } },
      { $group: { _id: '$subscription.plan', count: { $sum: 1 } } },
    ]);

    const balanceAgg = await Tenant.aggregate([
      { $match: { isActive: true, _id: { $ne: req.tenantId } } },
      { $group: { _id: null, total: { $sum: '$balance' } } },
    ]);
    const totalBalance = balanceAgg[0]?.total || 0;

    return success(res, {
      totals: { tenants: totalTenants, active: activeTenants, trial: trialTenants, expired: expiredTenants, admins: totalAdmins, projects: totalProjects, users: totalUsers, balance: totalBalance, promoCodes },
      recentTenants,
      topProjects,
      planDistribution: planDist,
    });
  } catch (err) { next(err); }
});

router.get('/admins', async (req, res, next) => {
  try {
    const { page = 1, limit = 20, search, status } = req.query;
    const filter = { _id: { $ne: req.tenantId }, isActive: true };
    if (search) filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
    ];
    if (status === 'active') filter['subscription.status'] = 'active';
    if (status === 'trial') filter['subscription.plan'] = 'trial';
    if (status === 'expired') {
      const now = new Date();
      filter.$or = [
        { 'subscription.status': 'active', 'subscription.currentPeriodEnd': { $lt: now } },
        { 'subscription.plan': 'trial', 'subscription.trialEndsAt': { $lt: now } },
      ];
    }

    const [data, total] = await Promise.all([
      Tenant.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(Number(limit)),
      Tenant.countDocuments(filter),
    ]);

    const ids = data.map(t => t._id);
    const [adminUsers, projectCounts] = await Promise.all([
      User.find({ tenantId: { $in: ids }, role: 'admin' }).select('firstName lastName email avatar phone isActive tenantId'),
      Project.aggregate([
        { $match: { tenantId: { $in: ids } } },
        { $group: { _id: '$tenantId', count: { $sum: 1 } } },
      ]),
    ]);

    const adminMap = {};
    adminUsers.forEach(u => { adminMap[u.tenantId.toString()] = u; });
    const projMap = {};
    projectCounts.forEach(p => { projMap[p._id.toString()] = p.count; });

    const result = data.map(t => ({
      ...t.toObject(),
      adminUser: adminMap[t._id.toString()] || null,
      projectCount: projMap[t._id.toString()] || 0,
    }));

    return paginated(res, result, total, page, limit);
  } catch (err) { next(err); }
});

router.post('/admins', async (req, res, next) => {
  try {
    const {

      name, slug, phone, email, address, industry,

      plan = 'trial', modules = [], subscriptionDays = 30,

      adminFirstName, adminLastName, adminEmail, adminPassword, adminPhone, adminAvatar,
    } = req.body;

    const exists = await Tenant.findOne({ slug: slug?.toLowerCase() });
    if (exists) return error(res, 'Bu slug allaqachon mavjud', 409);

    const now = new Date();
    const periodEnd = new Date(now.getTime() + subscriptionDays * 24 * 60 * 60 * 1000);

    const subscriptionData = {
      plan,
      modules,
      status: plan === 'trial' ? 'trial' : 'active',
      trialEndsAt: plan === 'trial' ? periodEnd : null,
      currentPeriodStart: plan !== 'trial' ? now : null,
      currentPeriodEnd: plan !== 'trial' ? periodEnd : null,
      limits: {
        projects: plan === 'trial' ? 2 : plan === 'starter' ? 3 : plan === 'professional' ? 20 : 9999,
        users: plan === 'trial' ? 5 : plan === 'starter' ? 10 : plan === 'professional' ? 50 : 9999,
        warehouses: plan === 'trial' ? 1 : plan === 'starter' ? 2 : plan === 'professional' ? 10 : 9999,
        skus: plan === 'trial' ? 100 : plan === 'starter' ? 500 : plan === 'professional' ? 5000 : 9999,
      },
    };

    const tenant = await Tenant.create({ name, slug: slug?.toLowerCase(), phone, email, address, industry: industry || 'construction', subscription: subscriptionData });

    if (!adminEmail || !adminPassword) return error(res, 'Admin email va parol kerak', 400);
    const adminUser = await User.create({
      tenantId: tenant._id,
      email: adminEmail,
      passwordHash: adminPassword,
      firstName: adminFirstName || 'Admin',
      lastName: adminLastName || '',
      phone: adminPhone || '',
      avatar: adminAvatar || '',
      role: 'admin',
      createdBy: req.user._id,
    });

    await logNotif(req, 'admin_created', 'Yangi admin yaratildi', `${name} kompaniyasi uchun admin yaratildi: ${adminEmail}`, { tenantId: tenant._id, adminEmail });

    return created(res, { tenant, adminUser }, 'Admin kompaniya yaratildi');
  } catch (err) { next(err); }
});

router.get('/admins/:tenantId', async (req, res, next) => {
  try {
    const tenant = await Tenant.findById(req.params.tenantId);
    if (!tenant) return error(res, 'Topilmadi', 404);
    const [adminUser, projectCount, userCount] = await Promise.all([
      User.findOne({ tenantId: tenant._id, role: 'admin' }).select('firstName lastName email avatar phone isActive createdAt'),
      Project.countDocuments({ tenantId: tenant._id }),
      User.countDocuments({ tenantId: tenant._id }),
    ]);
    return success(res, { ...tenant.toObject(), adminUser, projectCount, userCount });
  } catch (err) { next(err); }
});

router.put('/admins/:tenantId', async (req, res, next) => {
  try {
    const {
      name, phone, email, address, industry,
      plan, modules, subscriptionDays, status, isActive,
      adminFirstName, adminLastName, adminPhone, adminAvatar, adminPassword, adminIsActive,
    } = req.body;

    const tenant = await Tenant.findById(req.params.tenantId);
    if (!tenant) return error(res, 'Topilmadi', 404);

    if (name) tenant.name = name;
    if (phone !== undefined) tenant.phone = phone;
    if (email !== undefined) tenant.email = email;
    if (address !== undefined) tenant.address = address;
    if (industry) tenant.industry = industry;
    if (isActive !== undefined) tenant.isActive = isActive;

    if (plan) {
      tenant.subscription.plan = plan;
      tenant.subscription.status = plan === 'trial' ? 'trial' : (status || 'active');
    }
    if (status) tenant.subscription.status = status;
    if (modules) tenant.subscription.modules = modules;
    if (subscriptionDays) {
      const now = new Date();
      const end = new Date(now.getTime() + Number(subscriptionDays) * 24 * 60 * 60 * 1000);
      if (plan === 'trial' || tenant.subscription.plan === 'trial') {
        tenant.subscription.trialEndsAt = end;
      } else {
        tenant.subscription.currentPeriodStart = now;
        tenant.subscription.currentPeriodEnd = end;
      }
    }
    await tenant.save();
    invalidateTenantCache(tenant._id);

    let adminUser = null;
    if (adminFirstName || adminLastName || adminPhone !== undefined || adminAvatar !== undefined || adminPassword || adminIsActive !== undefined) {
      const updateFields = {};
      if (adminFirstName) updateFields.firstName = adminFirstName;
      if (adminLastName) updateFields.lastName = adminLastName;
      if (adminPhone !== undefined) updateFields.phone = adminPhone;
      if (adminAvatar !== undefined) updateFields.avatar = adminAvatar;
      if (adminIsActive !== undefined) updateFields.isActive = adminIsActive;
      if (adminPassword) updateFields.passwordHash = adminPassword;
      adminUser = await User.findOneAndUpdate({ tenantId: tenant._id, role: 'admin' }, updateFields, { new: true }).select('-passwordHash -refreshTokens');
      if (adminPassword && adminUser) {

        const userDoc = await User.findById(adminUser._id).select('+passwordHash');
        if (userDoc) { userDoc.passwordHash = adminPassword; await userDoc.save(); }
      }
    }

    await logNotif(req, 'admin_updated', 'Admin yangilandi', `${tenant.name} kompaniyasi ma'lumotlari yangilandi`, { tenantId: tenant._id });

    return success(res, { tenant, adminUser }, 'Yangilandi');
  } catch (err) { next(err); }
});

router.put('/admins/:tenantId/toggle', async (req, res, next) => {
  try {
    const tenant = await Tenant.findById(req.params.tenantId);
    if (!tenant) return error(res, 'Topilmadi', 404);
    tenant.isActive = !tenant.isActive;
    await tenant.save();
    await logNotif(req, 'admin_updated', `Kompaniya ${tenant.isActive ? 'faollashtirildi' : 'o\'chirildi'}`, `${tenant.name}: isActive = ${tenant.isActive}`, { tenantId: tenant._id });
    return success(res, tenant);
  } catch (err) { next(err); }
});

router.post('/admins/:tenantId/topup', async (req, res, next) => {
  try {
    const { amount, description = '' } = req.body;
    if (!amount || Number(amount) <= 0) return error(res, 'Summa noto\'g\'ri', 400);
    const tenant = await Tenant.findByIdAndUpdate(
      req.params.tenantId,
      { $inc: { balance: Number(amount) } },
      { new: true }
    );
    if (!tenant) return error(res, 'Topilmadi', 404);
    await logNotif(req, 'balance_topup', 'Balans to\'ldirildi', `${tenant.name}: +${Number(amount).toLocaleString()} so'm. ${description}`, { tenantId: tenant._id, amount: Number(amount) });

    const adminUser = await User.findOne({ tenantId: tenant._id, role: 'admin' }).select('_id');
    if (adminUser) {
      await Notification.create({
        tenantId: tenant._id, userId: adminUser._id,
        type: 'balance_topup', severity: 'success',
        title: 'Balansingiz to\'ldirildi',
        message: `+${Number(amount).toLocaleString()} so'm qo'shildi. Joriy balans: ${tenant.balance.toLocaleString()} so'm. ${description}`,
        data: { amount: Number(amount), balance: tenant.balance },
      });
    }
    return success(res, { balance: tenant.balance }, 'Balans to\'ldirildi');
  } catch (err) { next(err); }
});

router.get('/promo-codes', async (req, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const [data, total] = await Promise.all([
      PromoCode.find().sort({ createdAt: -1 }).skip((page - 1) * limit).limit(Number(limit))
        .populate('createdBy', 'firstName lastName')
        .populate('tenantId', 'name'),
      PromoCode.countDocuments(),
    ]);
    return paginated(res, data, total, page, limit);
  } catch (err) { next(err); }
});

router.post('/promo-codes', async (req, res, next) => {
  try {
    const { code, description, type, value, validUntil, maxUses, scope, tenantId } = req.body;
    const promoScope = scope === 'tenant' ? 'tenant' : 'all';
    const promo = await PromoCode.create({
      code: code?.toUpperCase(),
      description,
      type,
      value: Number(value),
      validUntil: validUntil || null,
      maxUses: Number(maxUses) || 1,
      scope: promoScope,
      tenantId: promoScope === 'tenant' ? (tenantId || null) : null,
      createdBy: req.user._id,
    });
    await logNotif(req, 'promo_created', 'Promo kod yaratildi', `Kod: ${promo.code}, tur: ${type}, qiymat: ${value}, scope: ${promoScope}`, { promoId: promo._id });
    return created(res, promo, 'Promo kod yaratildi');
  } catch (err) {
    if (err.code === 11000) return error(res, 'Bu kod allaqachon mavjud', 409);
    next(err);
  }
});

router.put('/promo-codes/:id', async (req, res, next) => {
  try {
    const promo = await PromoCode.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!promo) return error(res, 'Topilmadi', 404);
    return success(res, promo, 'Yangilandi');
  } catch (err) { next(err); }
});

router.delete('/promo-codes/:id', async (req, res, next) => {
  try {
    await PromoCode.findByIdAndDelete(req.params.id);
    return success(res, null, 'O\'chirildi');
  } catch (err) { next(err); }
});

router.post('/promo-codes/apply', async (req, res, next) => {
  try {
    const { code, tenantId } = req.body;
    const promo = await PromoCode.findOne({ code: code?.toUpperCase(), isActive: true });
    if (!promo) return error(res, 'Promo kod topilmadi yoki nofaol', 404);
    if (promo.validUntil && new Date(promo.validUntil) < new Date()) return error(res, 'Promo kodning muddati tugagan', 400);
    if (promo.usedCount >= promo.maxUses) return error(res, 'Promo kod tugagan', 400);
    const alreadyUsed = promo.usedBy.some(u => u.tenantId?.toString() === tenantId);
    if (alreadyUsed) return error(res, 'Bu kompaniya promo kodni allaqachon ishlatgan', 400);

    const tenant = await Tenant.findById(tenantId);
    if (!tenant) return error(res, 'Kompaniya topilmadi', 404);

    if (promo.type === 'days') {
      const base = tenant.subscription.currentPeriodEnd || tenant.subscription.trialEndsAt || new Date();
      const newEnd = new Date(Math.max(base.getTime(), Date.now()) + promo.value * 24 * 60 * 60 * 1000);
      if (tenant.subscription.plan === 'trial') tenant.subscription.trialEndsAt = newEnd;
      else tenant.subscription.currentPeriodEnd = newEnd;
      await tenant.save();
    } else if (promo.type === 'fixed') {
      tenant.balance = (tenant.balance || 0) + promo.value;
      await tenant.save();
    }

    promo.usedCount += 1;
    promo.usedBy.push({ tenantId: tenant._id, tenantName: tenant.name, usedAt: new Date() });
    await promo.save();

    await logNotif(req, 'promo_used', 'Promo kod ishlatildi', `${tenant.name} kompaniyasi "${promo.code}" kodini ishlatdi`, { promoId: promo._id, tenantId });

    const adminU = await User.findOne({ tenantId: tenant._id, role: 'admin' }).select('_id');
    if (adminU) {
      const effect = promo.type === 'days' ? `+${promo.value} kun uzaytirish` : promo.type === 'fixed' ? `+${promo.value.toLocaleString()} so'm balans` : `${promo.value}% chegirma`;
      await Notification.create({
        tenantId: tenant._id, userId: adminU._id,
        type: 'promo_used', severity: 'success',
        title: `Promo kod qo'llanildi: ${promo.code}`,
        message: `${effect} — ${promo.description || ''}`,
        data: { code: promo.code, type: promo.type, value: promo.value },
      });
    }
    return success(res, { promo, tenant }, 'Promo kod muvaffaqiyatli qo\'llanildi');
  } catch (err) { next(err); }
});

module.exports = router;
