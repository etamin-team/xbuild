const express = require('express');
const router = express.Router();
const { authorize } = require('../middleware/auth');
const CashRegister = require('../models/CashRegister');
const CashTransaction = require('../models/CashTransaction');
const { success, created, paginated, notFound, error } = require('../utils/response');

router.get('/', authorize('admin', 'super_admin', 'accountant'), async (req, res, next) => {
  try {
    const { includeInactive } = req.query;
    const filter = { tenantId: req.tenantId };
    if (!includeInactive) filter.isActive = true;

    const registers = await CashRegister.find(filter)
      .populate('createdBy', 'firstName lastName')
      .sort({ createdAt: 1 });

    return success(res, registers);
  } catch (err) { next(err); }
});

router.post('/', authorize('admin', 'super_admin', 'accountant'), async (req, res, next) => {
  try {
    const { name, branch, description, currencies } = req.body;
    if (!name) return error(res, 'Касса номи талаб қилинади', 400);

    const reg = await CashRegister.create({
      tenantId: req.tenantId,
      name, branch, description,
      currencies: currencies || ['UZS'],
      createdBy: req.user._id,
    });
    return created(res, reg, 'Касса яратилди');
  } catch (err) {
    if (err.code === 11000) return error(res, 'Бундай номли касса аллақачон мавжуд', 400);
    next(err);
  }
});

router.get('/:id', authorize('admin', 'super_admin', 'accountant'), async (req, res, next) => {
  try {
    const reg = await CashRegister.findOne({ _id: req.params.id, tenantId: req.tenantId })
      .populate('createdBy', 'firstName lastName');
    if (!reg) return notFound(res, 'Касса топилмади');

    const recent = await CashTransaction.find({
      tenantId: req.tenantId,
      cashRegisterId: reg._id,
      isCancelled: false,
    })
      .populate('clientId', 'firstName lastName phone')
      .populate('createdBy', 'firstName lastName')
      .sort({ date: -1 })
      .limit(10);

    return success(res, { ...reg.toObject(), recentTransactions: recent });
  } catch (err) { next(err); }
});

router.put('/:id', authorize('admin', 'super_admin', 'accountant'), async (req, res, next) => {
  try {
    const { name, branch, description, currencies, isActive } = req.body;
    const reg = await CashRegister.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { name, branch, description, currencies, isActive },
      { new: true, runValidators: true },
    );
    if (!reg) return notFound(res, 'Касса топилмади');
    return success(res, reg, 'Касса янгиланди');
  } catch (err) { next(err); }
});

router.delete('/:id', authorize('admin', 'super_admin'), async (req, res, next) => {
  try {
    const txCount = await CashTransaction.countDocuments({
      cashRegisterId: req.params.id, tenantId: req.tenantId,
    });
    if (txCount > 0) {

      await CashRegister.findOneAndUpdate(
        { _id: req.params.id, tenantId: req.tenantId },
        { isActive: false },
      );
      return success(res, null, 'Касса ўчирилди (операциялар мавжудлиги сабабли архивланди)');
    }
    await CashRegister.findOneAndDelete({ _id: req.params.id, tenantId: req.tenantId });
    return success(res, null, 'Касса ўчирилди');
  } catch (err) { next(err); }
});

module.exports = router;
