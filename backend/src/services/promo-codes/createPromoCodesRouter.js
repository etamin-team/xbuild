const express = require('express');
const { authenticate, authorize } = require('../../middleware/auth');
const { success, created, paginated, notFound, error } = require('../../utils/response');

/**
 * @param {import('mongoose').Model} PromoCodeModel
 */
function createPromoCodesRouter(PromoCodeModel) {
  const router = express.Router();

  router.use(authenticate);

  router.get('/', authorize('admin', 'super_admin'), async (req, res, next) => {
    try {
      const { page = 1, limit = 50, own } = req.query;
      const filter = own === '1'
        ? { scope: 'tenant', tenantId: req.tenantId }
        : { $or: [{ scope: 'all' }, { scope: 'tenant', tenantId: req.tenantId }] };

      const [data, total] = await Promise.all([
        PromoCodeModel.find(filter)
          .sort({ createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(Number(limit))
          .populate('createdBy', 'firstName lastName'),
        PromoCodeModel.countDocuments(filter),
      ]);
      return paginated(res, data, total, page, limit);
    } catch (err) { next(err); }
  });

  router.post('/', authorize('admin', 'super_admin'), async (req, res, next) => {
    try {
      const { code, description, type, value, validUntil, maxUses } = req.body;
      if (!code || !type || value == null) return error(res, 'code, type va value majburiy', 400);
      if (!['percent', 'fixed'].includes(type)) return error(res, 'Admin faqat percent yoki fixed tur yarata oladi', 400);

      const promo = await PromoCodeModel.create({
        code: code.toUpperCase().trim(),
        description: description || '',
        type,
        value: Number(value),
        validUntil: validUntil || null,
        maxUses: Number(maxUses) || 1,
        scope: 'tenant',
        tenantId: req.tenantId,
        createdBy: req.user._id,
      });
      return created(res, promo, 'Promo kod yaratildi');
    } catch (err) {
      if (err.code === 11000) return error(res, 'Bu kod allaqachon mavjud', 409);
      next(err);
    }
  });

  router.put('/:id', authorize('admin', 'super_admin'), async (req, res, next) => {
    try {
      const promo = await PromoCodeModel.findOne({ _id: req.params.id, scope: 'tenant', tenantId: req.tenantId });
      if (!promo) return notFound(res, 'Promo kod topilmadi yoki sizga tegishli emas');

      const allowed = ['description', 'value', 'validUntil', 'maxUses', 'isActive'];
      allowed.forEach((field) => {
        if (req.body[field] !== undefined) promo[field] = req.body[field];
      });
      await promo.save();
      return success(res, promo, 'Yangilandi');
    } catch (err) { next(err); }
  });

  router.delete('/:id', authorize('admin', 'super_admin'), async (req, res, next) => {
    try {
      const promo = await PromoCodeModel.findOne({ _id: req.params.id, scope: 'tenant', tenantId: req.tenantId });
      if (!promo) return notFound(res, 'Promo kod topilmadi yoki sizga tegishli emas');
      if (promo.usedCount > 0) return error(res, 'Ishlatilgan promo kodni o\'chirish mumkin emas', 400);
      await promo.deleteOne();
      return success(res, null, 'O\'chirildi');
    } catch (err) { next(err); }
  });

  return router;
}

module.exports = { createPromoCodesRouter };
