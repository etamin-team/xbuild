const Tenant = require('../models/Tenant');

const checkSubscription = (module) => async (req, res, next) => {
  try {
    const tenant = await Tenant.findById(req.tenantId);
    if (!tenant || !tenant.isActive) {
      return res.status(403).json({ success: false, message: 'Tenant not active' });
    }

    if (tenant.subscription.status === 'suspended') {
      return res.status(403).json({ success: false, message: 'Subscription suspended' });
    }

    const hasModule = tenant.subscription?.modules?.includes(module);
    const enterpriseFallback = tenant.subscription?.plan === 'enterprise';

    if (module && !hasModule && !enterpriseFallback) {
      return res.status(403).json({
        success: false,
        message: `Module '${module}' not included in your subscription`
      });
    }

    req.tenant = tenant;
    next();
  } catch (error) {
    next(error);
  }
};

const addTenantFilter = (req, res, next) => {
  req.tenantFilter = { tenantId: req.tenantId };
  next();
};

module.exports = { checkSubscription, addTenantFilter };
