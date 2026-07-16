const express = require('express');
const router = express.Router();
const { authenticate, authorize, checkPermission } = require('../middleware/auth');
const Equipment = require('../models/Equipment');
const { CATEGORIES, categoryForType } = require('../constants/equipment');
const { success, created, paginated, notFound, error } = require('../utils/response');
const { stripPricesForUser } = require('../utils/priceVisibility');
const { optionalObjectId, sanitizeObjectIds } = require('../utils/objectIds');

router.use(authenticate);

// Auto-техника (supervisor/foreman) + омбор ускуналари (storekeeper); lookup also used on custody batch (usta).
const EQUIPMENT_LOOKUP_ROLES = ['admin', 'super_admin', 'supervisor', 'foreman', 'storekeeper', 'usta'];
const OPTIONAL_EQUIPMENT_OBJECT_ID_KEYS = ['assignedProject'];
const OPTIONAL_FUEL_OBJECT_ID_KEYS = ['projectId'];

function qrCodeForId(id) {
  const hex = String(id).replace(/[^a-f0-9]/gi, '').slice(-8).toUpperCase() || 'EQ';
  return `EQ-${hex}`;
}

function isObjectId(value) {
  return !!optionalObjectId(value);
}

router.get('/', checkPermission('equipment', 'view'), async (req, res, next) => {
  try {
    const { page = 1, limit = 50, projectId, status, category } = req.query;
    const filter = { tenantId: req.tenantId, isActive: true };
    if (projectId) filter.assignedProject = projectId;
    if (status) filter.status = status;
    if (category === CATEGORIES.VEHICLE) {
      filter.$or = [{ category: CATEGORIES.VEHICLE }, { category: { $exists: false } }];
    } else if (category === CATEGORIES.TOOL) {
      filter.category = CATEGORIES.TOOL;
    }
    const [data, total] = await Promise.all([
      Equipment.find(filter).populate('assignedProject', 'name').sort({ name: 1 }).skip((page - 1) * limit).limit(Number(limit)),
      Equipment.countDocuments(filter),
    ]);
    return paginated(res, stripPricesForUser(req.user, data, 'equipment'), total, page, limit);
  } catch (err) { next(err); }
});

/**
 * GET /api/v1/equipment/lookup?code=
 * Resolve scanned QR / inventory / id to an equipment item.
 */
router.get('/lookup', authorize(...EQUIPMENT_LOOKUP_ROLES), async (req, res, next) => {
  try {
    let raw = String(req.query.code || '').trim();
    if (!raw) return error(res, 'code is required', 400);

    // Full QR URL: .../ombor/equipment?scan=EQ-XXXX
    try {
      if (/^https?:\/\//i.test(raw) || raw.includes('scan=')) {
        const u = new URL(raw, 'https://xbuild.uz');
        const scan = u.searchParams.get('scan');
        if (scan) raw = scan;
      }
    } catch { /* keep raw */ }

    const code = raw.toUpperCase();

    const or = [
      { qrCode: code },
      { plateNumber: raw },
      { plateNumber: code },
    ];
    if (isObjectId(raw)) or.push({ _id: raw });

    let eq = await Equipment.findOne({ tenantId: req.tenantId, isActive: true, $or: or });
    if (!eq) return notFound(res, 'Ускуна топилмади');

    if (!eq.qrCode) {
      eq.qrCode = qrCodeForId(eq._id);
      try { await eq.save(); } catch { /* unique race — ignore */ }
    }

    return success(res, stripPricesForUser(req.user, eq, 'equipment'));
  } catch (err) { next(err); }
});

router.post('/', checkPermission('equipment', 'create'), async (req, res, next) => {
  try {
    const body = { ...req.body };
    if (!body.category && body.type) {
      body.category = categoryForType(body.type);
    }
    if (!body.category) {
      body.category = CATEGORIES.VEHICLE;
    }
    if (body.price != null && body.price !== '') {
      body.price = Number(body.price);
      if (!Number.isFinite(body.price) || body.price < 0) {
        return error(res, 'Нарх нотўғри', 400);
      }
    } else {
      body.price = 0;
    }
    if (body.quantity != null && body.quantity !== '') {
      body.quantity = Number(body.quantity);
      if (!Number.isFinite(body.quantity) || body.quantity < 1) {
        return error(res, 'Миқдор камида 1 бўлсин', 400);
      }
    } else {
      body.quantity = 1;
    }
    if (body.qrCode) body.qrCode = String(body.qrCode).trim().toUpperCase();
    sanitizeObjectIds(body, OPTIONAL_EQUIPMENT_OBJECT_ID_KEYS);

    const eq = new Equipment({ ...body, tenantId: req.tenantId, createdBy: req.user._id });
    if (!eq.qrCode) eq.qrCode = qrCodeForId(eq._id);
    await eq.save();
    return created(res, eq);
  } catch (err) {
    if (err && err.code === 11000) {
      return error(res, 'Бу QR / инвентар коди банд', 400);
    }
    next(err);
  }
});

router.get('/:id', checkPermission('equipment', 'view'), async (req, res, next) => {
  try {
    const eq = await Equipment.findOne({ _id: req.params.id, tenantId: req.tenantId }).populate('assignedProject', 'name');
    if (!eq) return notFound(res);
    if (!eq.qrCode) {
      eq.qrCode = qrCodeForId(eq._id);
      try { await eq.save(); } catch { /* ignore */ }
    }
    return success(res, stripPricesForUser(req.user, eq, 'equipment'));
  } catch (err) { next(err); }
});

router.put('/:id', checkPermission('equipment', 'edit'), async (req, res, next) => {
  try {
    const body = { ...req.body };
    if (body.type) {
      body.category = categoryForType(body.type);
    }
    if (body.price != null && body.price !== '') {
      body.price = Number(body.price);
      if (!Number.isFinite(body.price) || body.price < 0) {
        return error(res, 'Нарх нотўғри', 400);
      }
    }
    if (body.quantity != null && body.quantity !== '') {
      body.quantity = Number(body.quantity);
      if (!Number.isFinite(body.quantity) || body.quantity < 1) {
        return error(res, 'Миқдор камида 1 бўлсин', 400);
      }
    }
    if (body.qrCode != null && body.qrCode !== '') {
      body.qrCode = String(body.qrCode).trim().toUpperCase();
    }
    sanitizeObjectIds(body, OPTIONAL_EQUIPMENT_OBJECT_ID_KEYS);
    const eq = await Equipment.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      body,
      { new: true },
    );
    if (!eq) return notFound(res);
    if (!eq.qrCode) {
      eq.qrCode = qrCodeForId(eq._id);
      await eq.save();
    }
    return success(res, eq, 'Updated');
  } catch (err) {
    if (err && err.code === 11000) {
      return error(res, 'Бу QR / инвентар коди банд', 400);
    }
    next(err);
  }
});

router.delete('/:id', checkPermission('equipment', 'delete'), async (req, res, next) => {
  try {
    await Equipment.findOneAndUpdate({ _id: req.params.id, tenantId: req.tenantId }, { isActive: false });
    return success(res, null, 'Deactivated');
  } catch (err) { next(err); }
});

router.post('/:id/fuel', checkPermission('equipment', 'edit'), async (req, res, next) => {
  try {
    const fuelEntry = { ...req.body, date: req.body.date || new Date() };
    sanitizeObjectIds(fuelEntry, OPTIONAL_FUEL_OBJECT_ID_KEYS);
    const eq = await Equipment.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { $push: { fuelLog: fuelEntry }, $inc: { totalMotoHours: req.body.motoHours || 0 } },
      { new: true }
    );
    if (!eq) return notFound(res);
    return success(res, eq, 'Fuel logged');
  } catch (err) { next(err); }
});

router.post('/:id/service', checkPermission('equipment', 'edit'), async (req, res, next) => {
  try {
    const eq = await Equipment.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { $push: { serviceLog: { ...req.body, date: req.body.date || new Date() } }, lastServiceDate: new Date() },
      { new: true }
    );
    if (!eq) return notFound(res);
    return success(res, eq, 'Service logged');
  } catch (err) { next(err); }
});

module.exports = router;
