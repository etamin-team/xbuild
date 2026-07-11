const express = require('express');
const router = express.Router();
const { authenticate, checkPermission } = require('../middleware/auth');
const Material = require('../models/Material');
const { success, created, paginated, notFound, error } = require('../utils/response');
const { createMaterialNotifications } = require('../utils/materialNotifications');

router.use(authenticate);

// Build a stable, human-scannable code from a material's ObjectId.
function barcodeForId(id) {
  const tail = String(id).slice(-8);
  return `MAT-${parseInt(tail, 16).toString(36).toUpperCase().padStart(6, '0')}`;
}

// Save, retrying with a random-suffixed barcode on the (astronomically rare)
// unique-index collision so a create never 500s over a duplicate code.
async function saveWithUniqueBarcode(material, tries = 3) {
  for (let i = 0; i < tries; i += 1) {
    try {
      return await material.save();
    } catch (e) {
      const dupBarcode = e && e.code === 11000 && e.keyPattern && e.keyPattern.barcode;
      if (!dupBarcode || i === tries - 1) throw e;
      material.barcode = `${barcodeForId(material._id)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    }
  }
  return undefined;
}

router.get('/', checkPermission('materials', 'view'), async (req, res, next) => {
  try {
    const { page = 1, limit = 50, category, search, warehouseId } = req.query;
    const filter = { tenantId: req.tenantId, isActive: true };
    if (category) filter.category = category;
    if (warehouseId) filter.warehouseId = warehouseId;
    if (search) filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { sku: { $regex: search, $options: 'i' } }
    ];
    const [materials, total] = await Promise.all([
      Material.find(filter).sort({ name: 1 }).skip((page - 1) * limit).limit(parseInt(limit)),
      Material.countDocuments(filter)
    ]);
    return paginated(res, materials, total, page, limit);
  } catch (err) { next(err); }
});

router.post('/', checkPermission('materials', 'create'), async (req, res, next) => {
  try {
    const { manufacturer, brand } = req.body;
    if (!manufacturer?.trim()) return error(res, 'manufacturer is required', 400);
    if (!brand?.trim()) return error(res, 'brand is required', 400);

    const material = new Material({
      ...req.body,
      manufacturer: manufacturer.trim(),
      brand: brand.trim(),
      tenantId: req.tenantId,
      createdBy: req.user._id,
    });
    if (!material.barcode) material.barcode = barcodeForId(material._id);
    await saveWithUniqueBarcode(material);

    await createMaterialNotifications({
      tenantId: req.tenantId,
      actor: req.user,
      type: 'material_create',
      material,
    });

    return created(res, material);
  } catch (err) { next(err); }
});

// Scan-to-select: resolve a scanned code (barcode, sku, or _id) to a material.
router.get('/lookup', checkPermission('materials', 'view'), async (req, res, next) => {
  try {
    const raw = String(req.query.code || '').trim();
    if (!raw) return error(res, 'code is required', 400);
    const code = raw.toUpperCase();

    const or = [{ barcode: code }, { sku: raw }, { sku: code }];
    if (/^[0-9a-fA-F]{24}$/.test(raw)) or.push({ _id: raw });

    let material = await Material.findOne({ tenantId: req.tenantId, isActive: true, $or: or });

    // Backfill a barcode if this material never had one (older records).
    if (material && !material.barcode) {
      material.barcode = barcodeForId(material._id);
      await material.save();
    }
    if (!material) return notFound(res, 'Material not found');
    return success(res, material);
  } catch (err) { next(err); }
});

router.get('/:id', checkPermission('materials', 'view'), async (req, res, next) => {
  try {
    const material = await Material.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!material) return notFound(res);
    if (!material.barcode) {
      material.barcode = barcodeForId(material._id);
      await material.save();
    }
    return success(res, material);
  } catch (err) { next(err); }
});

router.put('/:id', checkPermission('materials', 'edit'), async (req, res, next) => {
  try {
    const existing = await Material.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!existing) return notFound(res);

    const nextManufacturer = req.body.manufacturer ?? existing.manufacturer;
    const nextBrand = req.body.brand ?? existing.brand;
    if (!nextManufacturer?.trim()) return error(res, 'manufacturer is required', 400);
    if (!nextBrand?.trim()) return error(res, 'brand is required', 400);

    const previous = existing.toObject();
    const material = await Material.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      {
        ...req.body,
        ...(req.body.manufacturer != null ? { manufacturer: req.body.manufacturer.trim() } : {}),
        ...(req.body.brand != null ? { brand: req.body.brand.trim() } : {}),
      },
      { new: true }
    );
    if (!material) return notFound(res);

    await createMaterialNotifications({
      tenantId: req.tenantId,
      actor: req.user,
      type: 'material_update',
      material,
      previous,
      next: material.toObject(),
    });

    return success(res, material);
  } catch (err) { next(err); }
});

router.delete('/:id', checkPermission('materials', 'delete'), async (req, res, next) => {
  try {
    const material = await Material.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { isActive: false },
      { new: true }
    );
    if (!material) return notFound(res);

    await createMaterialNotifications({
      tenantId: req.tenantId,
      actor: req.user,
      type: 'material_delete',
      material,
    });

    return success(res, null, 'Deleted');
  } catch (err) { next(err); }
});

module.exports = router;
