const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const {
  requireBuxgalteriyaRead,
  requireBuxgalteriyaWrite,
} = require('../middleware/buxgalteriya');
const BuxgalteriyaCadenceItem = require('../models/BuxgalteriyaCadenceItem');
const { success, created, notFound, paginated } = require('../utils/response');

router.use(authenticate, requireBuxgalteriyaRead);

function buildFilter(req) {
  const { type, status, period, from, to } = req.query;
  const filter = { tenantId: req.tenantId };
  if (type)   filter.type   = type;
  if (status) filter.status = status;

  const periodRegex = /^\d{4}-\d{2}$/;
  if (period && periodRegex.test(period)) {
    const [year, month] = period.split('-').map(Number);
    const start = new Date(year, month - 1, 1);
    const end   = new Date(year, month, 1);
    filter.dueDate = { $gte: start, $lt: end };
  } else if (from || to) {
    filter.dueDate = {};
    if (from) filter.dueDate.$gte = new Date(from);
    if (to)   filter.dueDate.$lte = new Date(to);
  }
  return filter;
}

router.get('/', async (req, res, next) => {
  try {
    const { page = 1, limit = 200 } = req.query;
    const filter = buildFilter(req);
    const [data, total] = await Promise.all([
      BuxgalteriyaCadenceItem.find(filter)
        .sort({ dueDate: 1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(Number(limit)),
      BuxgalteriyaCadenceItem.countDocuments(filter),
    ]);
    return paginated(res, data, total, page, limit);
  } catch (err) { next(err); }
});

router.get('/summary', async (req, res, next) => {
  try {
    const { type, period } = req.query;
    const filter = buildFilter(req);
    const items = await BuxgalteriyaCadenceItem.find(filter).lean();

    const pendingItems = items.filter(item => item.status !== 'paid');
    const paidItems    = items.filter(item => item.status === 'paid');

    const sum = (list, currency) =>
      list.filter(item => item.currency === currency).reduce((s, item) => s + Number(item.amount || 0), 0);

    return success(res, {
      type: type || 'all',
      period: period || null,
      totalCount: items.length,
      pendingCount: pendingItems.length,
      paidCount: paidItems.length,
      stillToPayUZS: sum(pendingItems, 'UZS'),
      stillToPayUSD: sum(pendingItems, 'USD'),
      paidUZS: sum(paidItems, 'UZS'),
      paidUSD: sum(paidItems, 'USD'),
    });
  } catch (err) { next(err); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const item = await BuxgalteriyaCadenceItem.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!item) return notFound(res);
    return success(res, item);
  } catch (err) { next(err); }
});

router.post('/', requireBuxgalteriyaWrite, async (req, res, next) => {
  try {
    const body = { ...req.body, tenantId: req.tenantId };
    if (!body.name || !String(body.name).trim()) {
      return res.status(400).json({ success: false, message: 'Name is required' });
    }
    if (!body.type || !['expense', 'income'].includes(body.type)) {
      return res.status(400).json({ success: false, message: 'Type must be expense or income' });
    }
    if (body.amount == null || Number(body.amount) <= 0) {
      return res.status(400).json({ success: false, message: 'Amount must be greater than zero' });
    }
    if (!body.dueDate) {
      return res.status(400).json({ success: false, message: 'Due date is required' });
    }
    const item = await BuxgalteriyaCadenceItem.create({ ...body, createdBy: req.user._id });
    return created(res, item);
  } catch (err) { next(err); }
});

router.put('/:id', requireBuxgalteriyaWrite, async (req, res, next) => {
  try {
    const existing = await BuxgalteriyaCadenceItem.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!existing) return notFound(res);
    Object.assign(existing, req.body);
    await existing.save();
    return success(res, existing, 'Updated');
  } catch (err) { next(err); }
});

router.post('/:id/mark-paid', requireBuxgalteriyaWrite, async (req, res, next) => {
  try {
    const existing = await BuxgalteriyaCadenceItem.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!existing) return notFound(res);
    existing.status = 'paid';
    existing.paidAt = existing.paidAt || new Date();
    await existing.save();
    return success(res, existing, 'Paid');
  } catch (err) { next(err); }
});

router.delete('/:id', requireBuxgalteriyaWrite, async (req, res, next) => {
  try {
    const item = await BuxgalteriyaCadenceItem.findOneAndDelete({ _id: req.params.id, tenantId: req.tenantId });
    if (!item) return notFound(res);
    return success(res, null, 'Deleted');
  } catch (err) { next(err); }
});

module.exports = router;
