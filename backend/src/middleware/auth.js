const { verifyAccessToken } = require('../config/jwt');
const User = require('../models/User');
const Tenant = require('../models/Tenant');

const tenantCache = new Map();
const CACHE_TTL = 5 * 60 * 1000;

async function getTenantCached(tenantId) {
  const key = tenantId.toString();
  const cached = tenantCache.get(key);
  if (cached && Date.now() - cached.ts < CACHE_TTL) return cached.data;
  const tenant = await Tenant.findById(tenantId).select('isActive subscription settings');
  const data = tenant ? tenant.toObject() : null;
  tenantCache.set(key, { data, ts: Date.now() });
  return data;
}

function invalidateTenantCache(tenantId) {
  tenantCache.delete(tenantId.toString());
}

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'No token provided' });
    }

    const token = authHeader.substring(7);
    const decoded = verifyAccessToken(token);

    const user = await User.findById(decoded.userId).select('-passwordHash -refreshTokens');
    if (!user || !user.isActive) {
      return res.status(401).json({ success: false, message: 'User not found or inactive' });
    }

    if (user.role !== 'super_admin') {
      const tenant = await getTenantCached(user.tenantId);
      if (!tenant || !tenant.isActive) {
        return res.status(403).json({ success: false, message: 'Company is inactive', code: 'COMPANY_INACTIVE' });
      }
      const sub = tenant.subscription;
      const now = new Date();
      if (sub.plan === 'trial' && sub.trialEndsAt && new Date(sub.trialEndsAt) < now) {
        return res.status(402).json({ success: false, message: 'Trial period has expired', code: 'TRIAL_EXPIRED' });
      }
      if (sub.plan !== 'trial' && sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) < now) {
        return res.status(402).json({ success: false, message: 'Subscription has expired', code: 'SUBSCRIPTION_EXPIRED' });
      }
      if (sub.status === 'suspended' || sub.status === 'cancelled') {
        return res.status(402).json({ success: false, message: 'Subscription is inactive', code: 'SUBSCRIPTION_INACTIVE' });
      }
    }

    req.user = user;
    req.tenantId = user.tenantId;
    req.allowStorekeeperPriceEdit = false;
    if (user.role !== 'super_admin' && user.tenantId) {
      const tenant = await getTenantCached(user.tenantId);
      req.allowStorekeeperPriceEdit = Boolean(tenant?.settings?.allowStorekeeperPriceEdit);
    } else if (user.role === 'super_admin' && user.tenantId) {
      const tenant = await getTenantCached(user.tenantId);
      req.allowStorekeeperPriceEdit = Boolean(tenant?.settings?.allowStorekeeperPriceEdit);
    }
    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token' });
  }
};

const authorize = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ success: false, message: 'Insufficient permissions' });
  }
  next();
};

const checkPermission = (resource, action) => (req, res, next) => {
  const { role, customPermissions } = req.user;

  if (role === 'super_admin' || role === 'admin') return next();

  const customPerm = customPermissions?.find(p => p.resource === resource);
  if (customPerm && customPerm.actions.includes(action)) return next();

  const defaultPermissions = {
    supervisor: {
      projects: ['view'], stages: ['view', 'edit'], materials: ['view'], workers: ['view', 'create', 'edit', 'delete'],
      equipment: ['view', 'create', 'edit', 'delete'], finance: ['view'], reports: ['view', 'export'], notifications: ['view'],
      warehouse: ['view'],
    },
    foreman: {
      projects: ['view'], stages: ['view', 'edit', 'create'], materials: ['view'],
      workers: ['view', 'create', 'edit', 'delete'], equipment: ['view', 'create', 'edit', 'delete'], reports: ['view', 'export'],
      warehouse: ['view', 'create', 'edit']
    },
    storekeeper: {
      materials: ['view', 'create', 'edit'], warehouse: ['view', 'create', 'edit'],
      equipment: ['view', 'create', 'edit', 'delete'],
      projects: ['view'], reports: ['view', 'export']
    },
    // Can manage suppliers; warehouse materials view for related history
    supplier_head: {
      materials: ['view', 'create', 'edit'], warehouse: ['view'],
      projects: ['view'], reports: ['view', 'export']
    },
    sales_manager: {
      clients: ['view', 'create', 'edit'], sales: ['view', 'create', 'edit'],
      apartments: ['view', 'edit'], projects: ['view'], reports: ['view', 'export']
    },
    accountant: {
      finance: ['view', 'create', 'edit'], reports: ['view', 'export'],
      sales: ['view', 'create', 'edit'], clients: ['view'], apartments: ['view'], projects: ['view']
    },
    // Usta can view the request form's material catalog and assigned blocks only.
    usta: {
      projects: ['view'], materials: ['view']
    },
    quality_inspector: {
      projects: ['view'], stages: ['view']
    },
    naryadchik: {
      projects: ['view']
    },
    // Кузатувчи — read-only: projects / materials / warehouse / reports
    viewer: {
      projects: ['view'], stages: ['view'], materials: ['view'],
      warehouse: ['view'], reports: ['view'], notifications: ['view'],
    }
  };

  const perms = defaultPermissions[role]?.[resource] || [];
  if (perms.includes(action)) return next();

  return res.status(403).json({ success: false, message: `No permission: ${action} on ${resource}` });
};

module.exports = { authenticate, authorize, checkPermission, invalidateTenantCache };
