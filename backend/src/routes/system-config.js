const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const SystemConfig = require('../models/SystemConfig');
const { success } = require('../utils/response');
const { invalidateProviderCache } = require('../utils/sms');

router.use(authenticate, authorize('super_admin'));

router.get('/', async (req, res, next) => {
  try {
    const cfg = await SystemConfig.getConfig();
    return success(res, {
      smsProvider: cfg.smsProvider,

      textupConfigured: !!(process.env.TEXTUP_EMAIL && process.env.TEXTUP_PASSWORD),
      eskizConfigured:  !!(process.env.ESKIZ_EMAIL  && process.env.ESKIZ_PASSWORD),
    });
  } catch (err) { next(err); }
});

router.put('/', async (req, res, next) => {
  try {
    const { smsProvider } = req.body;
    if (!['eskiz', 'textup'].includes(smsProvider)) {
      return res.status(400).json({ success: false, message: 'Invalid smsProvider value' });
    }
    const cfg = await SystemConfig.findOneAndUpdate(
      { _key: 'global' },
      { $set: { smsProvider } },
      { new: true, upsert: true }
    );
    invalidateProviderCache();
    return success(res, { smsProvider: cfg.smsProvider }, 'SMS provider updated');
  } catch (err) { next(err); }
});

module.exports = router;
