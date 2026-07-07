const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const Tenant = require('../models/Tenant');
const { success } = require('../utils/response');

router.use(authenticate);

const { PLANS } = require('../config/plans');

router.get('/plans', (req, res) => success(res, PLANS));

router.get('/current', async (req, res, next) => {
  try {
    const tenant = await Tenant.findById(req.tenantId).select('subscription name');
    const plan = PLANS[tenant.subscription.plan] || PLANS.trial;
    return success(res, { ...tenant.subscription.toObject(), planDetails: plan });
  } catch (err) { next(err); }
});

module.exports = router;
