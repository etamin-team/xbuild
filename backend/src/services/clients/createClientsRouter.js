const express = require('express');
const User = require('../../models/User');
const { checkPermission } = require('../../middleware/auth');
const { success, created, paginated, notFound, error } = require('../../utils/response');
const { pickAllowedFields, CLIENT_UPDATE_FIELDS } = require('../../utils/pickFields');
const { sanitizeObjectIds, optionalObjectId } = require('../../utils/objectIds');

const SOURCE_LABELS = {
  website: 'Sayt', referral: 'Tavsiya', instagram: 'Instagram',
  telegram: 'Telegram', call: "Qo'ng'iroq", walk_in: 'Bevosita',
  social_media: 'Ijtimoiy', advertisement: 'Reklama',
  cold_call: 'Sovuq qo\'ng\'iroq', other: 'Boshqa',
};

/**
 * Shared CRM / sales-department client routes.
 * @param {{ Client: import('mongoose').Model, Sale: import('mongoose').Model, clientLookupCollection: string, salesDept: boolean }} options
 */
function createClientsRouter({ Client, Sale, clientLookupCollection, salesDept = false }) {
  const router = express.Router();

  async function buildListFilter(req) {
    const { status, search, assignedTo } = req.query;
    const filter = { tenantId: req.tenantId };
    if (status) filter.status = status;

    if (salesDept && req.user.role === 'sales_manager') {
      const admins = await User.find({
        tenantId: req.tenantId,
        role: { $in: ['admin', 'super_admin'] },
      }).select('_id').lean();
      const allowedIds = [req.user._id, ...admins.map((u) => u._id)];
      const andConditions = [{ assignedTo: { $in: allowedIds } }];
      if (search) {
        andConditions.push({
          $or: [
            { firstName: { $regex: search, $options: 'i' } },
            { lastName: { $regex: search, $options: 'i' } },
            { phone: { $regex: search, $options: 'i' } },
          ],
        });
      }
      filter.$and = andConditions;
      return filter;
    }

    if (assignedTo) filter.assignedTo = assignedTo;
    if (!salesDept && req.user.role === 'sales_manager') filter.assignedTo = req.user._id;
    if (search) {
      filter.$or = [
        { firstName: { $regex: search, $options: 'i' } },
        { lastName: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
      ];
    }
    return filter;
  }

  router.get('/', checkPermission('clients', 'view'), async (req, res, next) => {
    try {
      const { page = 1, limit = 20 } = req.query;
      const filter = await buildListFilter(req);
      const [data, total] = await Promise.all([
        Client.find(filter)
          .populate('assignedTo', 'firstName lastName')
          .sort({ kanbanOrder: 1, createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(Number(limit)),
        Client.countDocuments(filter),
      ]);

      const clientIds = data.map((client) => client._id);
      const purchases = clientIds.length
        ? await Sale.aggregate([
          { $match: { tenantId: req.tenantId, dealType: 'purchase', clientId: { $in: clientIds } } },
          { $group: { _id: '$clientId', count: { $sum: 1 } } },
        ])
        : [];

      const purchaseMap = new Map(purchases.map((item) => [String(item._id), Number(item.count || 0)]));
      const enrichedData = data.map((client) => {
        const purchaseCount = purchaseMap.get(String(client._id)) || 0;
        const plain = client.toObject();
        return {
          ...plain,
          status: purchaseCount > 0 ? 'sold' : client.status,
          purchasedApartments: purchaseCount,
        };
      });

      return paginated(res, enrichedData, total, page, limit);
    } catch (err) { next(err); }
  });

  router.get('/source-stats', checkPermission('clients', 'view'), async (req, res, next) => {
    try {
      const tenantId = req.tenantId;
      const clientsBySource = await Client.aggregate([
        { $match: { tenantId } },
        { $group: { _id: '$source', total: { $sum: 1 } } },
      ]);

      const buyersBySource = await Sale.aggregate([
        { $match: { tenantId } },
        { $lookup: { from: clientLookupCollection, localField: 'clientId', foreignField: '_id', as: 'client' } },
        { $unwind: { path: '$client', preserveNullAndEmptyArrays: false } },
        { $group: { _id: '$client.source', buyers: { $addToSet: '$clientId' } } },
        { $project: { _id: 1, buyers: { $size: '$buyers' } } },
      ]);

      const buyersMap = {};
      for (const b of buyersBySource) buyersMap[b._id] = b.buyers;

      const stats = clientsBySource
        .map((c) => ({
          source: c._id || 'other',
          label: SOURCE_LABELS[c._id] || c._id || 'Boshqa',
          total: c.total,
          buyers: buyersMap[c._id] || 0,
          conversion: c.total > 0 ? Math.round(((buyersMap[c._id] || 0) / c.total) * 100) : 0,
        }))
        .sort((a, b) => b.total - a.total);

      return success(res, { stats, total: stats.reduce((s, r) => s + r.total, 0) });
    } catch (err) { next(err); }
  });

  router.patch('/reorder', checkPermission('clients', 'edit'), async (req, res, next) => {
    try {
      const updates = req.body;
      if (!Array.isArray(updates) || !updates.length) return success(res, null);
      await Promise.all(
        updates.map(({ _id, status, kanbanOrder }) =>
          Client.updateOne(
            { _id, tenantId: req.tenantId },
            { ...(status !== undefined && { status }), ...(kanbanOrder !== undefined && { kanbanOrder }) },
          ),
        ),
      );
      return success(res, null, 'Reordered');
    } catch (err) { next(err); }
  });

  router.post('/', checkPermission('clients', 'create'), async (req, res, next) => {
    try {
      const body = { ...req.body };
      sanitizeObjectIds(body, ['assignedTo']);
      const client = new Client({
        ...body,
        tenantId: req.tenantId,
        assignedTo: optionalObjectId(body.assignedTo) || req.user._id,
        createdBy: req.user._id,
      });
      await client.save();
      return created(res, client);
    } catch (err) { next(err); }
  });

  router.get('/:id', checkPermission('clients', 'view'), async (req, res, next) => {
    try {
      const client = await Client.findOne({ _id: req.params.id, tenantId: req.tenantId })
        .populate('assignedTo', 'firstName lastName');
      if (!client) return notFound(res);
      return success(res, client);
    } catch (err) { next(err); }
  });

  router.put('/:id', checkPermission('clients', 'edit'), async (req, res, next) => {
    try {
      const existing = await Client.findOne({ _id: req.params.id, tenantId: req.tenantId });
      if (!existing) return notFound(res);

      const purchaseCount = await Sale.countDocuments({
        tenantId: req.tenantId,
        clientId: existing._id,
        dealType: 'purchase',
      });
      const isLockedByPurchase = purchaseCount > 0;
      const isAdmin = ['admin', 'super_admin'].includes(req.user.role);
      if (isLockedByPurchase && !isAdmin) {
        return error(res, 'Sold client can only be edited by admin', 403);
      }

      const updates = pickAllowedFields(req.body, CLIENT_UPDATE_FIELDS);
      sanitizeObjectIds(updates, ['assignedTo']);
      const client = await Client.findOneAndUpdate(
        { _id: req.params.id, tenantId: req.tenantId },
        updates,
        { new: true },
      );
      if (!client) return notFound(res);
      return success(res, client, 'Updated');
    } catch (err) { next(err); }
  });

  router.delete('/:id', checkPermission('clients', 'delete'), async (req, res, next) => {
    try {
      await Client.findOneAndDelete({ _id: req.params.id, tenantId: req.tenantId });
      return success(res, null, 'Deleted');
    } catch (err) { next(err); }
  });

  router.post('/:id/activities', checkPermission('clients', 'edit'), async (req, res, next) => {
    try {
      const client = await Client.findOneAndUpdate(
        { _id: req.params.id, tenantId: req.tenantId },
        { $push: { activities: { ...req.body, date: new Date(), createdBy: req.user._id } } },
        { new: true },
      );
      if (!client) return notFound(res);
      return success(res, client);
    } catch (err) { next(err); }
  });

  return router;
}

module.exports = { createClientsRouter };
