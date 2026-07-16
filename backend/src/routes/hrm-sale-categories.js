const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const HrmSaleCategory = require('../models/HrmSaleCategory');
const { success, created, notFound } = require('../utils/response');

router.use(authenticate);
router.use(authorize('admin', 'super_admin'));

router.get('/', async (req, res, next) => {
  try {
    const filter = { tenantId: req.tenantId };
    if (req.query.activeOnly !== 'false') filter.isActive = true;
    const data = await HrmSaleCategory.find(filter).sort({ name: 1 }).lean();
    return success(res, data);
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    const cat = new HrmSaleCategory({
      ...req.body,
      tenantId:  req.tenantId,
      createdBy: req.user._id,
    });
    await cat.save();
    return created(res, cat);
  } catch (err) { next(err); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const cat = await HrmSaleCategory.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      req.body,
      { new: true },
    );
    if (!cat) return notFound(res);
    return success(res, cat);
  } catch (err) { next(err); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const cat = await HrmSaleCategory.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { isActive: false },
      { new: true },
    );
    if (!cat) return notFound(res);
    return success(res, null, 'Категория ўчирилди');
  } catch (err) { next(err); }
});

module.exports = router;
