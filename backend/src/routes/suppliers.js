const express = require('express');
const router = express.Router();
const { authenticate, checkPermission } = require('../middleware/auth');
const Supplier = require('../models/Supplier');
const StockMovement = require('../models/StockMovement');
const { success, created, paginated, notFound } = require('../utils/response');

router.use(authenticate);

router.get('/', checkPermission('materials', 'view'), async (req, res, next) => {
  try {
    const { page = 1, limit = 50, search } = req.query;
    const filter = { tenantId: req.tenantId, isActive: true };
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { contactPerson: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
      ];
    }
    const [suppliers, total] = await Promise.all([
      Supplier.find(filter).sort({ name: 1 }).skip((page - 1) * limit).limit(parseInt(limit)),
      Supplier.countDocuments(filter),
    ]);
    return paginated(res, suppliers, total, page, limit);
  } catch (err) { next(err); }
});

router.post('/', checkPermission('materials', 'create'), async (req, res, next) => {
  try {
    const supplier = new Supplier({ ...req.body, tenantId: req.tenantId, createdBy: req.user._id });
    await supplier.save();
    return created(res, supplier);
  } catch (err) { next(err); }
});

router.get('/:id', checkPermission('materials', 'view'), async (req, res, next) => {
  try {
    const supplier = await Supplier.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!supplier) return notFound(res);

    const history = await StockMovement.find({
      tenantId: req.tenantId,
      supplierId: req.params.id,
      type: 'receipt',
    })
      .populate('materialId', 'name unit')
      .populate('warehouseId', 'name')
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    return success(res, { ...supplier.toObject(), deliveryHistory: history });
  } catch (err) { next(err); }
});

router.put('/:id', checkPermission('materials', 'edit'), async (req, res, next) => {
  try {
    const supplier = await Supplier.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      req.body,
      { new: true }
    );
    if (!supplier) return notFound(res);
    return success(res, supplier);
  } catch (err) { next(err); }
});

router.delete('/:id', checkPermission('materials', 'delete'), async (req, res, next) => {
  try {
    const supplier = await Supplier.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { isActive: false },
      { new: true }
    );
    if (!supplier) return notFound(res);
    return success(res, null, 'Deleted');
  } catch (err) { next(err); }
});

module.exports = router;
