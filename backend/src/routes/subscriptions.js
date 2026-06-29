const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const Tenant = require('../models/Tenant');
const { success } = require('../utils/response');

router.use(authenticate);

const PLANS = {
  trial: { name: 'Sinov', price: 0, modules: ['construction', 'warehouse', 'crm', 'finance'], limits: { projects: 2, users: 5, warehouses: 1, skus: 100 } },
  starter: { name: 'Starter', price: 49, modules: ['construction'], limits: { projects: 2, users: 5, warehouses: 1, skus: 100 } },
  professional: { name: 'Professional', price: 149, modules: ['construction', 'warehouse', 'crm', 'finance'], limits: { projects: 10, users: 20, warehouses: 5, skus: 2000 } },
  enterprise: { name: 'Enterprise', price: 399, modules: ['construction', 'warehouse', 'crm', 'finance', 'equipment', 'hrm', 'ai'], limits: { projects: 9999, users: 9999, warehouses: 9999, skus: 9999 } },
};

router.get('/plans', (req, res) => success(res, PLANS));

router.get('/current', async (req, res, next) => {
  try {
    const tenant = await Tenant.findById(req.tenantId).select('subscription name');
    const plan = PLANS[tenant.subscription.plan] || PLANS.trial;
    return success(res, { ...tenant.subscription.toObject(), planDetails: plan });
  } catch (err) { next(err); }
});

module.exports = router;
