const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const Tenant = require('../models/Tenant');
const User = require('../models/User');
const { success, created, paginated } = require('../utils/response');
const { pickAllowedFields, TENANT_PROFILE_FIELDS } = require('../utils/pickFields');
const { invalidateTenantCache } = require('../middleware/auth');
const Notification = require('../models/Notification');
const PromoCode    = require('../models/PromoCode');

router.use(authenticate);

router.get('/profile', async (req, res, next) => {
  try {
    const tenant = await Tenant.findById(req.tenantId);
    return success(res, tenant);
  } catch (err) { next(err); }
});

router.put('/profile', async (req, res, next) => {
  try {
    const updates = pickAllowedFields(req.body, TENANT_PROFILE_FIELDS);
    // Price-edit toggle is admin-only via PUT /settings — strip from profile mass-assign.
    if (updates.settings && typeof updates.settings === 'object') {
      const { allowStorekeeperPriceEdit: _ignored, ...safeSettings } = updates.settings;
      updates.settings = safeSettings;
      if (Object.keys(safeSettings).length === 0) delete updates.settings;
    }
    const tenant = await Tenant.findByIdAndUpdate(
      req.tenantId,
      updates,
      { new: true },
    );
    if (tenant) invalidateTenantCache(tenant._id);
    return success(res, tenant, 'Profile updated');
  } catch (err) { next(err); }
});

/**
 * PUT /api/v1/tenants/settings
 * Admin toggle: when on, all storekeepers may edit material/supplier catalog prices.
 */
router.put('/settings', authorize('admin', 'super_admin'), async (req, res, next) => {
  try {
    if (typeof req.body.allowStorekeeperPriceEdit !== 'boolean') {
      return res.status(400).json({
        success: false,
        message: 'allowStorekeeperPriceEdit (boolean) required',
      });
    }
    const tenant = await Tenant.findById(req.tenantId);
    if (!tenant) return res.status(404).json({ success: false, message: 'Topilmadi' });

    if (!tenant.settings) tenant.settings = {};
    tenant.settings.allowStorekeeperPriceEdit = req.body.allowStorekeeperPriceEdit;
    tenant.markModified('settings');
    await tenant.save();
    invalidateTenantCache(tenant._id);

    return success(
      res,
      tenant,
      req.body.allowStorekeeperPriceEdit
        ? 'Омборчиларга нарх ўзгартириш рухсат этилди'
        : 'Омборчиларга нарх ўзгартириш ёпилди',
    );
  } catch (err) { next(err); }
});

router.get('/my-billing', async (req, res, next) => {
  try {
    const tenant = await Tenant.findById(req.tenantId).select('name subscription balance');
    if (!tenant) return res.status(404).json({ success: false, message: 'Topilmadi' });

    const history = await Notification.find({
      tenantId: req.tenantId,
      type: { $in: ['balance_topup', 'promo_used'] },
    }).sort({ createdAt: -1 }).limit(30).select('type title message data createdAt');

    const usedPromos = await PromoCode.find({ 'usedBy.tenantId': req.tenantId })
      .select('code type value usedBy description').lean();
    const myPromos = usedPromos.map(p => {
      const usage = p.usedBy.find(u => u.tenantId?.toString() === req.tenantId.toString());
      return {
        code:            p.code,
        type:            p.type,
        value:           p.value,
        description:     p.description,
        usedAt:          usage?.usedAt,
        appliedByName:   usage?.appliedByName || null,
        appliedByRole:   usage?.appliedByRole || null,
        clientName:      usage?.clientName    || null,
        apartmentNumber: usage?.apartmentNumber || null,
        discountAmount:  usage?.discountAmount  || 0,
        originalPrice:   usage?.originalPrice   || 0,
      };
    }).sort((a, b) => new Date(b.usedAt) - new Date(a.usedAt));

    return success(res, { subscription: tenant.subscription, balance: tenant.balance, history, usedPromos: myPromos });
  } catch (err) { next(err); }
});

router.get('/', authorize('super_admin'), async (req, res, next) => {
  try {
    const { page = 1, limit = 20, search } = req.query;
    const filter = {};
    if (search) filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
    ];
    const [data, total] = await Promise.all([
      Tenant.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(Number(limit)),
      Tenant.countDocuments(filter),
    ]);

    const ids = data.map(t => t._id);
    const counts = await User.aggregate([
      { $match: { tenantId: { $in: ids } } },
      { $group: { _id: '$tenantId', count: { $sum: 1 } } },
    ]);
    const countMap = Object.fromEntries(counts.map(c => [c._id.toString(), c.count]));
    const result = data.map(t => ({ ...t.toObject(), userCount: countMap[t._id.toString()] || 0 }));
    return paginated(res, result, total, page, limit);
  } catch (err) { next(err); }
});

router.post('/', authorize('super_admin'), async (req, res, next) => {
  try {
    const { adminFirstName, adminLastName, adminEmail, adminPassword, ...tenantData } = req.body;

    if (tenantData.subscription?.plan === 'trial') {
      tenantData.subscription.trialEndsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      tenantData.subscription.status = 'trial';
    } else {
      tenantData.subscription.status = 'active';
      tenantData.subscription.currentPeriodStart = new Date();
      tenantData.subscription.currentPeriodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    }

    const tenant = await Tenant.create(tenantData);

    if (adminEmail && adminPassword) {
      await User.create({
        tenantId: tenant._id,
        email: adminEmail,
        passwordHash: adminPassword,
        firstName: adminFirstName || 'Admin',
        lastName: adminLastName || '',
        role: 'admin',
      });
    }
    return created(res, tenant, 'Company created');
  } catch (err) { next(err); }
});

router.get('/:id', authorize('super_admin'), async (req, res, next) => {
  try {
    const tenant = await Tenant.findById(req.params.id);
    if (!tenant) return res.status(404).json({ success: false, message: 'Not found' });
    const users = await User.find({ tenantId: tenant._id }).select('firstName lastName email role isActive');
    return success(res, { ...tenant.toObject(), users });
  } catch (err) { next(err); }
});

router.put('/:id', authorize('super_admin'), async (req, res, next) => {
  try {
    const { adminPassword, subscription, ...rest } = req.body;
    const tenant = await Tenant.findById(req.params.id);
    if (!tenant) return res.status(404).json({ success: false, message: 'Not found' });

    // Assign top-level fields without clobbering nested subscription metadata.
    for (const key of ['name', 'phone', 'address', 'email', 'website', 'logo', 'industry', 'notes', 'isActive']) {
      if (rest[key] !== undefined) tenant[key] = rest[key];
    }

    if (subscription) {
      if (subscription.plan !== undefined) {
        tenant.subscription.plan = subscription.plan;
        if (!subscription.status) {
          tenant.subscription.status = subscription.plan === 'trial' ? 'trial' : 'active';
        }
      }
      if (subscription.status !== undefined) tenant.subscription.status = subscription.status;
      if (Array.isArray(subscription.modules)) {
        tenant.subscription.modules = subscription.modules;
        tenant.markModified('subscription.modules');
      }
      if (subscription.limits) {
        tenant.subscription.limits = { ...tenant.subscription.limits?.toObject?.() || tenant.subscription.limits || {}, ...subscription.limits };
      }
      if (subscription.trialEndsAt !== undefined) tenant.subscription.trialEndsAt = subscription.trialEndsAt;
      if (subscription.currentPeriodEnd !== undefined) tenant.subscription.currentPeriodEnd = subscription.currentPeriodEnd;
    }

    await tenant.save();
    invalidateTenantCache(tenant._id);

    if (adminPassword && adminPassword.trim().length >= 6) {
      const adminUser = await User.findOne({ tenantId: req.params.id, role: 'admin' });
      if (adminUser) {
        adminUser.passwordHash = adminPassword.trim();
        await adminUser.save();
      }
    }
    return success(res, tenant, 'Updated');
  } catch (err) { next(err); }
});

router.put('/:id/toggle', authorize('super_admin'), async (req, res, next) => {
  try {
    const tenant = await Tenant.findById(req.params.id);
    if (!tenant) return res.status(404).json({ success: false, message: 'Not found' });
    tenant.isActive = !tenant.isActive;
    await tenant.save();
    invalidateTenantCache(tenant._id);
    return success(res, tenant, `Company ${tenant.isActive ? 'activated' : 'deactivated'}`);
  } catch (err) { next(err); }
});

module.exports = router;
