const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const {
  requireBuxgalteriyaRead,
  requireBuxgalteriyaWrite,
} = require('../middleware/buxgalteriya');
const BuxgalteriyaInvoice = require('../models/BuxgalteriyaInvoice');
const { success, created, notFound, paginated } = require('../utils/response');

router.use(authenticate, requireBuxgalteriyaRead);

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}
function endOfDay(date) {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

function buildFilter(req) {
  const { status, from, to, projectId, search } = req.query;
  const filter = { tenantId: req.tenantId };
  if (status)   filter.status   = status;
  if (projectId) filter.projectId = projectId;
  if (from || to) {
    filter.issueDate = {};
    if (from) filter.issueDate.$gte = startOfDay(from);
    if (to)   filter.issueDate.$lte = endOfDay(to);
  }
  if (search) {
    const regex = { $regex: String(search), $options: 'i' };
    filter.$or = [{ invoiceNumber: regex }, { clientName: regex }];
  }
  return filter;
}

async function nextInvoiceNumber(tenantId) {
  const now = new Date();
  const year = now.getFullYear();
  const prefix = `INV-${year}-`;
  const latest = await BuxgalteriyaInvoice.findOne({ tenantId, invoiceNumber: { $regex: `^${prefix}` } })
    .sort({ invoiceNumber: -1 })
    .select('invoiceNumber')
    .lean();
  let n = 1;
  if (latest?.invoiceNumber) {
    const tail = latest.invoiceNumber.slice(prefix.length);
    const parsed = parseInt(tail, 10);
    if (!Number.isNaN(parsed)) n = parsed + 1;
  }
  return `${prefix}${String(n).padStart(3, '0')}`;
}

router.get('/', async (req, res, next) => {
  try {
    const { page = 1, limit = 200, project = 'false' } = req.query;
    const filter = buildFilter(req);
    let q = BuxgalteriyaInvoice.find(filter).sort({ issueDate: -1, createdAt: -1 });
    if (String(project) === 'true') {
      q = q.populate('projectId', 'name');
    }
    const [data, total] = await Promise.all([
      q.skip((page - 1) * limit).limit(Number(limit)),
      BuxgalteriyaInvoice.countDocuments(filter),
    ]);
    return paginated(res, data, total, page, limit);
  } catch (err) { next(err); }
});

router.get('/summary', async (req, res, next) => {
  try {
    const filter = buildFilter(req);
    const invoices = await BuxgalteriyaInvoice.find(filter).lean();
    const counts = { all: invoices.length, draft: 0, sent: 0, paid: 0, void: 0, overdue: 0 };
    const now = new Date();
    let totalUZS = 0;
    let totalUSD = 0;
    let outstandingUZS = 0;
    let outstandingUSD = 0;
    invoices.forEach(inv => {
      counts[inv.status] = (counts[inv.status] || 0) + 1;
      const amount = Number(inv.amount || 0);
      const paid = Number(inv.paidAmount || 0);
      if (inv.currency === 'UZS') {
        totalUZS += amount;
        if (inv.status !== 'paid' && inv.status !== 'void') outstandingUZS += Math.max(amount - paid, 0);
      } else if (inv.currency === 'USD') {
        totalUSD += amount;
        if (inv.status !== 'paid' && inv.status !== 'void') outstandingUSD += Math.max(amount - paid, 0);
      }
      if (inv.status === 'sent' && inv.dueDate && new Date(inv.dueDate) < now) {
        counts.overdue += 1;
      }
    });
    return success(res, { counts, totalUZS, totalUSD, outstandingUZS, outstandingUSD });
  } catch (err) { next(err); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const item = await BuxgalteriyaInvoice.findOne({ _id: req.params.id, tenantId: req.tenantId })
      .populate('projectId', 'name');
    if (!item) return notFound(res);
    return success(res, item);
  } catch (err) { next(err); }
});

router.post('/', requireBuxgalteriyaWrite, async (req, res, next) => {
  try {
    const body = { ...req.body, tenantId: req.tenantId };
    if (!body.clientName || !String(body.clientName).trim()) {
      return res.status(400).json({ success: false, message: 'Client name is required' });
    }
    if (body.amount == null || Number(body.amount) < 0) {
      return res.status(400).json({ success: false, message: 'Amount must be zero or greater' });
    }
    if (!body.issueDate || !body.dueDate) {
      return res.status(400).json({ success: false, message: 'Issue and due dates are required' });
    }
    if (!body.invoiceNumber || !String(body.invoiceNumber).trim()) {
      body.invoiceNumber = await nextInvoiceNumber(req.tenantId);
    } else {
      const dupe = await BuxgalteriyaInvoice.findOne({ tenantId: req.tenantId, invoiceNumber: body.invoiceNumber });
      if (dupe) return res.status(409).json({ success: false, message: 'Invoice number already exists' });
    }
    if (body.projectId === '') body.projectId = null;
    if (body.status === 'sent' && !body.paidAmount) body.paidAmount = 0;
    const item = await BuxgalteriyaInvoice.create({ ...body, createdBy: req.user._id });
    return created(res, item);
  } catch (err) { next(err); }
});

router.put('/:id', requireBuxgalteriyaWrite, async (req, res, next) => {
  try {
    const existing = await BuxgalteriyaInvoice.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!existing) return notFound(res);
    const update = { ...req.body };
    if (update.invoiceNumber && update.invoiceNumber !== existing.invoiceNumber) {
      const dupe = await BuxgalteriyaInvoice.findOne({
        tenantId: req.tenantId,
        invoiceNumber: update.invoiceNumber,
        _id: { $ne: existing._id },
      });
      if (dupe) return res.status(409).json({ success: false, message: 'Invoice number already exists' });
    }
    if (update.projectId === '') update.projectId = null;
    if (update.status === 'paid') update.paidAmount = update.paidAmount ?? existing.amount;
    if (update.status && update.status !== 'paid') {
      update.paidAmount = Math.min(Number(update.paidAmount ?? existing.paidAmount ?? 0), Number(existing.amount || 0));
    }
    Object.assign(existing, update);
    await existing.save();
    return success(res, existing, 'Updated');
  } catch (err) { next(err); }
});

router.post('/:id/void', requireBuxgalteriyaWrite, async (req, res, next) => {
  try {
    const existing = await BuxgalteriyaInvoice.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!existing) return notFound(res);
    existing.status = 'void';
    await existing.save();
    return success(res, existing, 'Voided');
  } catch (err) { next(err); }
});

router.post('/:id/record-payment', requireBuxgalteriyaWrite, async (req, res, next) => {
  try {
    const existing = await BuxgalteriyaInvoice.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!existing) return notFound(res);
    const amount = Number(req.body?.amount || 0);
    if (amount <= 0) {
      return res.status(400).json({ success: false, message: 'Payment amount must be greater than zero' });
    }
    const next = Math.min(Number(existing.amount || 0), Number(existing.paidAmount || 0) + amount);
    existing.paidAmount = next;
    if (next >= Number(existing.amount || 0)) existing.status = 'paid';
    else if (existing.status === 'draft') existing.status = 'sent';
    await existing.save();
    return success(res, existing, 'Payment recorded');
  } catch (err) { next(err); }
});

router.delete('/:id', requireBuxgalteriyaWrite, async (req, res, next) => {
  try {
    const item = await BuxgalteriyaInvoice.findOneAndDelete({ _id: req.params.id, tenantId: req.tenantId });
    if (!item) return notFound(res);
    return success(res, null, 'Deleted');
  } catch (err) { next(err); }
});

module.exports = router;
