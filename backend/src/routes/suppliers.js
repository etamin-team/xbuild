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
const { roundUnitCost } = require('../utils/roundUnitCost');

router.use(authenticate);

/** Only admin / super_admin / supplier_head may create, edit, or delete suppliers. */
const SUPPLIER_MANAGE_ROLES = ['admin', 'super_admin', 'supplier_head'];
/** Omborchi may assign which materials a supplier delivers. */
const SUPPLIER_MATERIALS_ROLES = ['admin', 'super_admin', 'supplier_head', 'storekeeper'];
/** Prices on Таъминотчилар — admin, supplier_head, storekeeper, accountant. */
const SUPPLIER_PRICING_ROLES = ['admin', 'super_admin', 'supplier_head', 'storekeeper', 'accountant'];

function requireRoles(roles, message) {
  return (req, res, next) => {
    if (roles.includes(req.user.role)) return next();
    return res.status(403).json({ success: false, message });
  };
}

/** Admin / supplier_head only — no omborchi/accountant price writes. */
function requireSupplierPricing(message) {
  return (req, res, next) => {
    if (SUPPLIER_PRICING_ROLES.includes(req.user.role)) return next();
    return res.status(403).json({ success: false, message });
  };
}

function isObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

function uniqueIds(ids) {
  const seen = new Set();
  const out = [];
  for (const id of ids) {
    if (!id) continue;
    const key = String(id);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(id);
  }
  return out;
}

/**
 * All materials ever tied to this supplier: current catalog links PLUS
 * anything received from them in the past. Old links must not disappear
 * from кирим search just because the array was rewritten with recent items.
 */
async function historicalSupplierMaterialIds(tenantId, supplierId) {
  if (!tenantId || !supplierId) return [];
  return StockMovement.distinct('materialId', {
    tenantId,
    supplierId,
    type: { $in: ['receipt', 'supplier_return'] },
  });
}

async function populateSupplierMaterials(supplier) {
  const obj = supplier.toObject ? supplier.toObject() : { ...supplier };
  const linkedRows = obj.materials || [];
  const linkedIds = linkedRows.map((m) => m.materialId).filter(Boolean);
  const histIds = await historicalSupplierMaterialIds(obj.tenantId, obj._id);
  const ids = uniqueIds([...linkedIds, ...histIds]);
  if (!ids.length) {
    obj.materialsDetailed = [];
    return obj;
  }
  const mats = await Material.find({
    _id: { $in: ids },
    tenantId: obj.tenantId,
    $or: [{ isActive: true }, { isActive: { $exists: false } }],
  })
    .select('name sku unit brand manufacturer minStock lastPurchasePrice currentCost currentCostUSD lastPurchasePriceUSD category priceHistory')
    .lean();
  const byId = new Map(mats.map((m) => [String(m._id), m]));
  const rowById = new Map(linkedRows.map((row) => [String(row.materialId), row]));
  obj.materialsDetailed = ids
    .map((id) => {
      const mat = byId.get(String(id));
      if (!mat) return null;
      const row = rowById.get(String(id)) || {
        materialId: id,
        unitPrice: mat.lastPurchasePrice ?? 0,
        currency: 'UZS',
        minStock: mat.minStock ?? 0,
      };
      const history = Array.isArray(mat.priceHistory) ? mat.priceHistory : [];
      const prevEntry = history.length >= 2 ? history[history.length - 2] : null;
      const lastEntry = history.length >= 1 ? history[history.length - 1] : null;
      const previousPrice = prevEntry != null ? Number(prevEntry.price) || 0 : null;
      const latestHistoryPrice = lastEntry != null ? Number(lastEntry.price) || 0 : null;
      const unitPrice = row.unitPrice ?? 0;
      const currency = row.currency === 'USD' ? 'USD' : 'UZS';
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
        currency,
        minStock: row.minStock ?? mat.minStock ?? 0,
        lastPurchasePrice: mat.lastPurchasePrice ?? 0,
        currentCost: mat.currentCost ?? 0,
        currentCostUSD: mat.currentCostUSD ?? 0,
        lastPurchasePriceUSD: mat.lastPurchasePriceUSD ?? 0,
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
    return success(res, stripPricesForUser(req.user, detailed.materialsDetailed || [], 'supplierMaterial'));
  } catch (err) { next(err); }
});

router.get('/:id', checkPermission('materials', 'view'), async (req, res, next) => {
  try {
    const supplier = await Supplier.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!supplier) return notFound(res);

    const [history, detailed, equipmentDetailed] = await Promise.all([
      StockMovement.find({
        tenantId: req.tenantId,
        supplierId: req.params.id,
        type: { $in: ['receipt', 'supplier_return'] },
      })
        .populate('materialId', 'name unit')
        .populate('warehouseId', 'name')
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
      populateSupplierMaterials(supplier),
      populateSupplierEquipment(supplier),
    ]);

    return success(res, stripPricesForUser(req.user, {
      ...detailed,
      equipment: equipmentDetailed.equipment || supplier.equipment || [],
      equipmentDetailed: equipmentDetailed.equipmentDetailed || [],
      deliveryHistory: history,
    }, 'supplier'));
  } catch (err) { next(err); }
});

/**
 * PUT /api/v1/suppliers/:id/materials
 * Body: {
 *   materialIds: string[],
 *   prices?: { [materialId]: { unitPrice, currency, minStock } }
 * }
 * Omborchi / admin / supplier_head — assign catalog materials (keeps existing prices unless prices map provided).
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
      const pricesMap = req.body.prices && typeof req.body.prices === 'object' ? req.body.prices : {};
      const canPrice = SUPPLIER_PRICING_ROLES.includes(req.user.role);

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
      const priceUpdates = [];

      supplier.materials = uniqueIds.map((id) => {
        const prev = prevById.get(String(id));
        const incoming = canPrice ? pricesMap[id] || pricesMap[String(id)] : null;
        let unitPrice = prev?.unitPrice ?? 0;
        let currency = prev?.currency === 'USD' ? 'USD' : 'UZS';
        let minStock = prev?.minStock ?? 0;

        if (incoming && typeof incoming === 'object') {
          const nextPrice = roundUnitCost(incoming.unitPrice, NaN);
          const nextMin = Number(incoming.minStock);
          if (Number.isFinite(nextPrice) && nextPrice >= 0) unitPrice = nextPrice;
          if (incoming.currency === 'USD' || incoming.currency === 'UZS') currency = incoming.currency;
          if (!Number.isNaN(nextMin) && nextMin >= 0) minStock = nextMin;

          const prevPrice = Number(prev?.unitPrice) || 0;
          const prevCur = prev?.currency === 'USD' ? 'USD' : 'UZS';
          if (!prev || prevPrice !== unitPrice || prevCur !== currency || Number(prev?.minStock || 0) !== minStock) {
            priceUpdates.push({ materialId: id, unitPrice, currency, minStock, previousPrice: prevPrice });
          }
        }

        return {
          materialId: id,
          unitPrice,
          currency,
          minStock,
        };
      });
      await supplier.save();

      // Mirror supplier prices onto Material catalog display + history.
      for (const upd of priceUpdates) {
        const update = {
          $set: {
            minStock: upd.minStock,
            ...(upd.currency === 'USD'
              ? { lastPurchasePriceUSD: upd.unitPrice, currentCostUSD: upd.unitPrice }
              : { lastPurchasePrice: upd.unitPrice, currentCost: upd.unitPrice }),
          },
        };
        if (upd.unitPrice !== upd.previousPrice) {
          update.$push = {
            priceHistory: {
              price: upd.unitPrice,
              date: new Date(),
              currency: upd.currency,
              supplierId: supplier._id,
            },
          };
        }
        await Material.findOneAndUpdate(
          { _id: upd.materialId, tenantId: req.tenantId, isActive: true },
          update,
        );
      }

      const detailed = await populateSupplierMaterials(supplier);
      return success(res, detailed, 'Материаллар бириктирилди');
    } catch (err) { next(err); }
  },
);

/**
 * PUT /api/v1/suppliers/:id/materials/:materialId/pricing
 * Body: { unitPrice, minStock, currency }
 * Pricing: admin / supplier_head / accountant, or omborchi when allowStorekeeperPriceEdit is on.
 */
router.put(
  '/:id/materials/:materialId/pricing',
  requireSupplierPricing('Нарх ва мин. қолдиқни киритиш учун рухсат йўқ'),
  async (req, res, next) => {
    try {
      const { materialId } = req.params;
      if (!isObjectId(materialId)) return error(res, 'Нотўғри materialId', 400);

      const unitPrice = roundUnitCost(req.body.unitPrice, NaN);
      const minStock = Number(req.body.minStock);
      const currency = req.body.currency === 'USD' ? 'USD' : 'UZS';
      if (!Number.isFinite(unitPrice) || unitPrice < 0) return error(res, 'Нарх нотўғри', 400);
      if (Number.isNaN(minStock) || minStock < 0) return error(res, 'Мин. қолдиқ нотўғри', 400);

      const supplier = await Supplier.findOne({ _id: req.params.id, tenantId: req.tenantId, isActive: true });
      if (!supplier) return notFound(res);

      const row = (supplier.materials || []).find((m) => String(m.materialId) === String(materialId));
      if (!row) return error(res, 'Бу материал ушбу таъминотчига бириктирилмаган', 400);

      const previousPrice = Number(row.unitPrice) || 0;
      const previousCurrency = row.currency === 'USD' ? 'USD' : 'UZS';
      const priceChanged = previousPrice !== unitPrice || previousCurrency !== currency;

      row.unitPrice = unitPrice;
      row.currency = currency;
      row.minStock = minStock;
      supplier.markModified('materials');
      await supplier.save();

      const update = {
        $set: {
          minStock,
          ...(currency === 'USD'
            ? { lastPurchasePriceUSD: unitPrice, currentCostUSD: unitPrice }
            : { lastPurchasePrice: unitPrice, currentCost: unitPrice }),
        },
      };
      if (priceChanged) {
        update.$push = {
          priceHistory: {
            price: unitPrice,
            date: new Date(),
            currency,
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
      const unitLabel = currency === 'USD' ? 'USD' : 'сўм';
      const msg = priceChanged
        ? `Нарх ўзгарди: ${previousPrice.toLocaleString('uz-UZ')} → ${unitPrice.toLocaleString('uz-UZ')} ${unitLabel}`
        : 'Нарх ва мин. қолдиқ сақланди';
      return success(res, {
        ...detailed,
        priceChange: {
          materialId,
          materialName: material.name,
          previousPrice,
          newPrice: unitPrice,
          currency,
          changed: priceChanged,
        },
      }, msg);
    } catch (err) { next(err); }
  },
);

async function populateSupplierEquipment(supplier) {
  const Equipment = require('../models/Equipment');
  const obj = supplier.toObject ? supplier.toObject() : { ...supplier };
  const ids = (obj.equipment || []).map((e) => e.equipmentId).filter(Boolean);
  if (!ids.length) {
    obj.equipmentDetailed = [];
    return obj;
  }
  const items = await Equipment.find({
    _id: { $in: ids },
    tenantId: obj.tenantId,
  })
    .select('name category type brand model plateNumber status price quantity')
    .lean();
  const byId = new Map(items.map((e) => [String(e._id), e]));
  obj.equipmentDetailed = (obj.equipment || [])
    .map((row) => {
      const eq = byId.get(String(row.equipmentId));
      if (!eq) return null;
      return {
        equipmentId: eq._id,
        name: eq.name,
        category: eq.category,
        type: eq.type,
        brand: eq.brand,
        model: eq.model,
        plateNumber: eq.plateNumber,
        status: eq.status,
        unitPrice: row.unitPrice ?? 0,
        currency: row.currency === 'USD' ? 'USD' : 'UZS',
      };
    })
    .filter(Boolean);
  return obj;
}

/**
 * GET /api/v1/suppliers/:id/equipment
 */
router.get('/:id/equipment', checkPermission('materials', 'view'), async (req, res, next) => {
  try {
    const supplier = await Supplier.findOne({ _id: req.params.id, tenantId: req.tenantId, isActive: true });
    if (!supplier) return notFound(res);
    const detailed = await populateSupplierEquipment(supplier);
    return success(res, detailed.equipmentDetailed || []);
  } catch (err) { next(err); }
});

/**
 * PUT /api/v1/suppliers/:id/equipment
 * Body: { equipmentIds: string[] }
 */
router.put(
  '/:id/equipment',
  requireRoles(SUPPLIER_MATERIALS_ROLES, 'Ускуналарни бириктириш учун рухсат йўқ'),
  async (req, res, next) => {
    try {
      const Equipment = require('../models/Equipment');
      const supplier = await Supplier.findOne({ _id: req.params.id, tenantId: req.tenantId, isActive: true });
      if (!supplier) return notFound(res);

      const rawIds = Array.isArray(req.body.equipmentIds) ? req.body.equipmentIds : [];
      const uniqueIds = [...new Set(rawIds.map(String).filter(isObjectId))];

      if (uniqueIds.length) {
        const count = await Equipment.countDocuments({
          _id: { $in: uniqueIds },
          tenantId: req.tenantId,
        });
        if (count !== uniqueIds.length) {
          return error(res, 'Баъзи ускуналар топилмади', 400);
        }
      }

      const prevById = new Map(
        (supplier.equipment || []).map((e) => [String(e.equipmentId), e]),
      );
      supplier.equipment = uniqueIds.map((id) => {
        const prev = prevById.get(String(id));
        return {
          equipmentId: id,
          unitPrice: prev?.unitPrice ?? 0,
          currency: prev?.currency === 'USD' ? 'USD' : 'UZS',
        };
      });
      await supplier.save();

      const detailed = await populateSupplierEquipment(supplier);
      return success(res, detailed, 'Ускуналар бириктирилди');
    } catch (err) { next(err); }
  },
);

/**
 * PUT /api/v1/suppliers/:id/equipment/:equipmentId/pricing
 * Body: { unitPrice, currency }
 */
router.put(
  '/:id/equipment/:equipmentId/pricing',
  requireSupplierPricing('Нархни киритиш учун рухсат йўқ'),
  async (req, res, next) => {
    try {
      const { equipmentId } = req.params;
      if (!isObjectId(equipmentId)) return error(res, 'Нотўғри equipmentId', 400);

      const unitPrice = roundUnitCost(req.body.unitPrice, NaN);
      const currency = req.body.currency === 'USD' ? 'USD' : 'UZS';
      if (!Number.isFinite(unitPrice) || unitPrice < 0) return error(res, 'Нарх нотўғри', 400);

      const supplier = await Supplier.findOne({ _id: req.params.id, tenantId: req.tenantId, isActive: true });
      if (!supplier) return notFound(res);

      const row = (supplier.equipment || []).find((e) => String(e.equipmentId) === String(equipmentId));
      if (!row) return error(res, 'Бу ускуна ушбу таъминотчига бириктирилмаган', 400);

      row.unitPrice = unitPrice;
      row.currency = currency;
      supplier.markModified('equipment');
      await supplier.save();

      const detailed = await populateSupplierEquipment(supplier);
      return success(res, detailed, 'Ускуна нархи сақланди');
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
