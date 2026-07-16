const express = require('express');
const router = express.Router();
const { authorize } = require('../middleware/auth');
const ExchangeRate = require('../models/ExchangeRate');
const { success, created, notFound, error } = require('../utils/response');

const CASH_ROLES = ['admin', 'super_admin', 'accountant'];

router.get('/current', authorize(...CASH_ROLES), async (req, res, next) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let rate = await ExchangeRate.findOne({
      tenantId: req.tenantId,
      date: { $lte: new Date() },
    }).sort({ date: -1 });

    return success(res, rate || { usdToUzs: 12700, source: 'default', date: new Date() });
  } catch (err) { next(err); }
});

router.get('/', authorize(...CASH_ROLES), async (req, res, next) => {
  try {
    const { limit = 30 } = req.query;
    const rates = await ExchangeRate.find({ tenantId: req.tenantId })
      .populate('setBy', 'firstName lastName')
      .sort({ date: -1 })
      .limit(Number(limit));
    return success(res, rates);
  } catch (err) { next(err); }
});

router.post('/', authorize('admin', 'super_admin', 'accountant'), async (req, res, next) => {
  try {
    const { usdToUzs, date, note } = req.body;
    if (!usdToUzs || usdToUzs <= 0) return error(res, 'Kurs noto\'g\'ri', 400);

    const rateDate = date ? new Date(date) : new Date();
    rateDate.setHours(0, 0, 0, 0);

    const rate = await ExchangeRate.findOneAndUpdate(
      { tenantId: req.tenantId, date: rateDate },
      {
        tenantId: req.tenantId,
        date: rateDate,
        usdToUzs: Number(usdToUzs),
        note: note || '',
        source: 'manual',
        setBy: req.user._id,
      },
      { upsert: true, new: true, runValidators: true },
    );

    return created(res, rate, 'Valyuta kursi saqlandi');
  } catch (err) { next(err); }
});

router.delete('/:id', authorize('admin', 'super_admin'), async (req, res, next) => {
  try {
    const rate = await ExchangeRate.findOneAndDelete({ _id: req.params.id, tenantId: req.tenantId });
    if (!rate) return notFound(res, 'Kurs topilmadi');
    return success(res, null, 'Kurs o\'chirildi');
  } catch (err) { next(err); }
});

module.exports = router;
