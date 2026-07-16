const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const { authenticate, checkPermission } = require('../middleware/auth');
const Supplier = require('../models/Supplier');
const Material = require('../models/Material');
const StockMovement = require('../models/StockMovement');
const { success, created, paginated, notFound, error } = require('../utils/response');
const { createMaterialPriceChangeNotifications } = require('../utils/materialNotifications');
const { stripPricesForUser } = require('../utils/priceVisibility');

router.use(authenticate);

/** Only admin / super_admin / supplier_head may create, edit, or delete suppliers. */
const SUPPLIER_MANAGE_ROLES = ['admin', 'super_admin', 'supplier_head'];
/** Omborchi may assign which materials a supplier delivers. */
const SUPPLIER_MATERIALS_ROLES = ['admin', 'super_admin', 'supplier_head', 'storekeeper'];
/** Price + min stock for кирим defaults — not only supplier_head (tenants often lack that role). */
// Omborchi does not set prices — catalog Нарх is admin / supplier_head / accountant only.
const SUPPLIER_PRICING_ROLES = ['admin', 'super_admin', 'supplier_head', 'accountant'];

function requireRoles(roles, message) {
  return (req, res, next) => {
    if (roles.includes(req.user.role)) return next();
    return res.status(403).json({ success: false, message });
  };
}

function isObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

async function populateSupplierMaterials(supplier) {
  const obj = supplier.toObject ? supplier.toObject() : { ...supplier };
  const ids = (obj.materials || []).map((m) => m.materialId).filter(Boolean);
  if (!ids.length) {
    obj.materialsDetailed = [];
    return obj;
  }
  const mats = await Material.find({
    _id: { $in: ids },
    tenantId: obj.tenantId,
    isActive: true,
  })
    .select('name sku unit brand manufacturer minStock lastPurchasePrice currentCost category priceHistory')
    .lean();
  const byId = new Map(mats.map((m) => [String(m._id), m]));
  obj.materialsDetailed = (obj.materials || [])
    .map((row) => {
      const mat = byId.get(String(row.materialId));
      if (!mat) return null;
      const history = Array.isArray(mat.priceHistory) ? mat.priceHistory : [];
      const prevEntry = history.length >= 2 ? history[history.length - 2] : null;
      const lastEntry = history.length >= 1 ? history[history.length - 1] : null;
      const previousPrice = prevEntry != null ? Number(prevEntry.price) || 0 : null;
      const latestHistoryPrice = lastEntry != null ? Number(lastEntry.price) || 0 : null;
      const unitPrice = row.unitPrice ?? 0;
      const priceChanged = previousPrice != null
        && latestHistoryPrice != null
        && previousPrice !== latestHistoryPrice
        && Number(unitPrice) === latestHistoryPrice;
      return {
        materialId: mat._id,
        name: mat.name,
        sku: mat.sku,
        unit: mat.unit,
        brand: mat.brand,
        manufacturer: mat.manufacturer,
        category: mat.category,
        unitPrice,
        minStock: row.minStock ?? mat.minStock ?? 0,
        lastPurchasePrice: mat.lastPurchasePrice ?? 0,
        currentCost: mat.currentCost ?? 0,
        previousPrice,
        priceChanged: Boolean(priceChanged),
        priceChangedAt: priceChanged ? (lastEntry?.date || null) : null,
      };
    })
    .filter(Boolean);
  return obj;
}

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
      Supplier.find(filter).sort({ name: 1 }).skip((page - 1) * limit).limit(parseInt(limit, 10)),
      Supplier.countDocuments(filter),
    ]);
    return paginated(res, suppliers, total, page, limit);
  } catch (err) { next(err); }
});

router.post('/', requireRoles(SUPPLIER_MANAGE_ROLES, 'Таъминотчиларни фақат админ ва таъминотчилар раҳбари таҳрирлай олади'), async (req, res, next) => {
  try {
    const { materials, ...rest } = req.body;
    const supplier = new Supplier({ ...rest, tenantId: req.tenantId, createdBy: req.user._id });
    await supplier.save();
    return created(res, supplier);
  } catch (err) { next(err); }
});

/**
 * GET /api/v1/suppliers/:id/materials
 * Materials assigned to this supplier (for kirim dropdown).
 */
router.get('/:id/materials', checkPermission('materials', 'view'), async (req, res, next) => {
  try {
    const supplier = await Supplier.findOne({ _id: req.params.id, tenantId: req.tenantId, isActive: true });
    if (!supplier) return notFound(res);
    const detailed = await populateSupplierMaterials(supplier);
    return success(res, stripPricesForUser(req.user, detailed.materialsDetailed || [], 'supplier'));
  } catch (err) { next(err); }
});

router.get('/:id', checkPermission('materials', 'view'), async (req, res, next) => {
  try {
    const supplier = await Supplier.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!supplier) return notFound(res);

    const [history, detailed] = await Promise.all([
      StockMovement.find({
        tenantId: req.tenantId,
        supplierId: req.params.id,
        type: 'receipt',
      })
        .populate('materialId', 'name unit')
        .populate('warehouseId', 'name')
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
      populateSupplierMaterials(supplier),
    ]);

    return success(res, stripPricesForUser(req.user, { ...detailed, deliveryHistory: history }, 'supplier'));
  } catch (err) { next(err); }
});

/**
 * PUT /api/v1/suppliers/:id/materials
 * Body: { materialIds: string[] }
 * Omborchi / admin / supplier_head — assign catalog materials (keeps existing prices).
 */
router.put(
  '/:id/materials',
  requireRoles(SUPPLIER_MATERIALS_ROLES, 'Материалларни бириктириш учун рухсат йўқ'),
  async (req, res, next) => {
    try {
      const supplier = await Supplier.findOne({ _id: req.params.id, tenantId: req.tenantId, isActive: true });
      if (!supplier) return notFound(res);

      const rawIds = Array.isArray(req.body.materialIds) ? req.body.materialIds : [];
      const uniqueIds = [...new Set(rawIds.map(String).filter(isObjectId))];

      if (uniqueIds.length) {
        const count = await Material.countDocuments({
          _id: { $in: uniqueIds },
          tenantId: req.tenantId,
          isActive: true,
        });
        if (count !== uniqueIds.length) {
          return error(res, 'Баъзи материаллар топилмади', 400);
        }
      }

      const prevById = new Map(
        (supplier.materials || []).map((m) => [String(m.materialId), m]),
      );
      supplier.materials = uniqueIds.map((id) => {
        const prev = prevById.get(String(id));
        return {
          materialId: id,
          unitPrice: prev?.unitPrice ?? 0,
          minStock: prev?.minStock ?? 0,
        };
      });
      await supplier.save();

      const detailed = await populateSupplierMaterials(supplier);
      return success(res, detailed, 'Материаллар бириктирилди');
    } catch (err) { next(err); }
  },
);

/**
 * PUT /api/v1/suppliers/:id/materials/:materialId/pricing
 * Body: { unitPrice, minStock }
 * Admin / storekeeper / supplier_head assign materials; pricing is admin / supplier_head / accountant only (not omborchi).
 */
router.put(
  '/:id/materials/:materialId/pricing',
  requireRoles(SUPPLIER_PRICING_ROLES, 'Нарх ва мин. қолдиқни киритиш учун рухсат йўқ'),
  async (req, res, next) => {
    try {
      const { materialId } = req.params;
      if (!isObjectId(materialId)) return error(res, 'Нотўғри materialId', 400);

      const unitPrice = Number(req.body.unitPrice);
      const minStock = Number(req.body.minStock);
      if (Number.isNaN(unitPrice) || unitPrice < 0) return error(res, 'Нарх нотўғри', 400);
      if (Number.isNaN(minStock) || minStock < 0) return error(res, 'Мин. қолдиқ нотўғри', 400);

      const supplier = await Supplier.findOne({ _id: req.params.id, tenantId: req.tenantId, isActive: true });
      if (!supplier) return notFound(res);

      const row = (supplier.materials || []).find((m) => String(m.materialId) === String(materialId));
      if (!row) return error(res, 'Бу материал ушбу таъминотчига бириктирилмаган', 400);

      const previousPrice = Number(row.unitPrice) || 0;
      const priceChanged = previousPrice !== unitPrice;

      row.unitPrice = unitPrice;
      row.minStock = minStock;
      supplier.markModified('materials');
      await supplier.save();

      const update = {
        $set: {
          lastPurchasePrice: unitPrice,
          minStock,
        },
      };
      if (priceChanged) {
        update.$push = {
          priceHistory: {
            price: unitPrice,
            date: new Date(),
            supplierId: supplier._id,
          },
        };
      }

      const material = await Material.findOneAndUpdate(
        { _id: materialId, tenantId: req.tenantId, isActive: true },
        update,
        { new: true },
      );
      if (!material) return notFound(res, 'Material not found');

      if (priceChanged) {
        await createMaterialPriceChangeNotifications({
          tenantId: req.tenantId,
          actor: req.user,
          material,
          previousPrice,
          newPrice: unitPrice,
          supplierName: supplier.name,
        });
      }

      const detailed = await populateSupplierMaterials(supplier);
      const msg = priceChanged
        ? `Нарх ўзгарди: ${previousPrice.toLocaleString('uz-UZ')} → ${unitPrice.toLocaleString('uz-UZ')} сўм`
        : 'Нарх ва мин. қолдиқ сақланди';
      return success(res, {
        ...detailed,
        priceChange: {
          materialId,
          materialName: material.name,
          previousPrice,
          newPrice: unitPrice,
          changed: priceChanged,
        },
      }, msg);
    } catch (err) { next(err); }
  },
);

router.put('/:id', requireRoles(SUPPLIER_MANAGE_ROLES, 'Таъминотчиларни фақат админ ва таъминотчилар раҳбари таҳрирлай олади'), async (req, res, next) => {
  try {
    const { materials, ...rest } = req.body;
    const supplier = await Supplier.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      rest,
      { new: true },
    );
    if (!supplier) return notFound(res);
    return success(res, supplier);
  } catch (err) { next(err); }
});

router.delete('/:id', requireRoles(SUPPLIER_MANAGE_ROLES, 'Таъминотчиларни фақат админ ва таъминотчилар раҳбари таҳрирлай олади'), async (req, res, next) => {
  try {
    const supplier = await Supplier.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { isActive: false },
      { new: true },
    );
    if (!supplier) return notFound(res);
    return success(res, null, 'Deleted');
  } catch (err) { next(err); }
});

module.exports = router;
