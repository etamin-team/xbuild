const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const { authenticate } = require('../middleware/auth');
const Custody = require('../models/Custody');
const Material = require('../models/Material');
const Equipment = require('../models/Equipment');
const WarehouseStock = require('../models/WarehouseStock');
const Warehouse = require('../models/Warehouse');
const StockMovement = require('../models/StockMovement');
const Project = require('../models/Project');
const User = require('../models/User');
const { success, created, error, notFound } = require('../utils/response');

router.use(authenticate);

const ISSUE_ROLES = ['admin', 'super_admin', 'storekeeper'];
const TRANSFER_ROLES = ['admin', 'super_admin', 'storekeeper', 'usta'];

function isObjectId(v) {
  return mongoose.Types.ObjectId.isValid(v);
}

/**
 * POST /api/v1/custody/issue
 * Omborchi issues material or equipment to a usta.
 * Body: { itemType, itemId, quantity, warehouseId, ustaId, notes }
 * - For material: decrements WarehouseStock + creates StockMovement('issue')
 * - For equipment: sets equipment.status='in_use'
 * - Creates Custody(status='active')
 */
router.post('/issue', async (req, res, next) => {
  try {
    if (!ISSUE_ROLES.includes(req.user.role)) {
      return error(res, 'Only admin, super_admin or storekeeper can issue', 403);
    }

    const { itemType, itemId, quantity, warehouseId, ustaId, notes } = req.body;
    if (!['material', 'equipment'].includes(itemType)) {
      return error(res, 'itemType must be material or equipment', 400);
    }
    if (!isObjectId(itemId)) return error(res, 'Valid itemId is required', 400);
    if (!isObjectId(ustaId))   return error(res, 'Valid ustaId is required', 400);

    const usta = await User.findOne({ _id: ustaId, tenantId: req.tenantId, role: 'usta', isActive: true })
      .select('firstName lastName email role');
    if (!usta) return notFound(res, 'Usta not found');

    let snap = {};
    let stockBefore = 0;
    let stockAfter = 0;
    let unitCost = 0;
    let warehouseDoc = null;

    if (itemType === 'material') {
      if (!isObjectId(warehouseId)) return error(res, 'warehouseId is required for material', 400);
      const qty = Number(quantity);
      if (!Number.isFinite(qty) || qty <= 0) return error(res, 'Quantity must be > 0', 400);

      const material = await Material.findOne({ _id: itemId, tenantId: req.tenantId, isActive: true });
      if (!material) return notFound(res, 'Material not found');

      const stock = await WarehouseStock.findOne({ tenantId: req.tenantId, warehouseId, materialId: itemId });
      if (!stock) return notFound(res, 'Stock not found in that warehouse');
      if (stock.currentStock < qty) {
        return error(res, `Омборда етарли материал йўқ (мавжуд: ${stock.currentStock})`, 400);
      }

      stockBefore = stock.currentStock;
      stockAfter = stockBefore - qty;
      unitCost = stock.currentCost;
      stock.currentStock = stockAfter;
      stock.totalIssued += qty;
      stock.lastMovementAt = new Date();
      stock.updatedBy = req.user._id;
      await stock.save();

      snap = {
        name: stock.name,
        sku: stock.sku,
        unit: stock.unit,
        category: stock.category,
        brand: stock.brand,
        manufacturer: stock.manufacturer,
        unitCost,
        totalCost: qty * unitCost,
      };

      warehouseDoc = await Warehouse.findById(warehouseId).select('name').lean();

      await StockMovement.create({
        tenantId: req.tenantId,
        materialId: itemId,
        warehouseId,
        type: 'issue',
        quantity: qty,
        unitCost,
        totalCost: qty * unitCost,
        stockBefore,
        stockAfter,
        actionLabel: 'Устага чиқариш',
        actorRole: req.user.role,
        notes,
        materialSnapshot: snap,
        approvedBy: req.user._id,
        approvedAt: new Date(),
        createdBy: req.user._id,
      });
    } else {
      // equipment — single unit, no quantity/warehouse
      if (quantity && Number(quantity) !== 1) {
        return error(res, 'Equipment is unit-tracked, quantity must be 1', 400);
      }
      const eq = await Equipment.findOne({ _id: itemId, tenantId: req.tenantId, isActive: true });
      if (!eq) return notFound(res, 'Equipment not found');
      if (eq.status === 'in_use') return error(res, 'Equipment already in use', 400);
      if (eq.status !== 'available') return error(res, `Equipment not available (status: ${eq.status})`, 400);

      eq.status = 'in_use';
      await eq.save();

      snap = {
        name: eq.name,
        type: eq.type,
        brand: eq.brand,
        model: eq.model,
        plateNumber: eq.plateNumber,
        unitCost: 0,
        totalCost: 0,
      };
    }

    const custody = await Custody.create({
      tenantId: req.tenantId,
      itemType,
      itemId,
      quantity: itemType === 'material' ? Number(quantity) : 1,
      warehouseId: itemType === 'material' ? warehouseId : undefined,
      issuedTo: ustaId,
      issuedBy: req.user._id,
      issuedAt: new Date(),
      status: 'active',
      ...(itemType === 'material' ? { materialSnapshot: snap } : { equipmentSnapshot: snap }),
      ...(notes ? { notes } : {}),
    });

    return created(res, {
      custody,
      itemType,
      item: { _id: itemId, ...snap },
      warehouse: warehouseDoc,
      usta: { _id: usta._id, firstName: usta.firstName, lastName: usta.lastName },
    }, 'Чиқарилди');
  } catch (err) { next(err); }
});

/**
 * GET /api/v1/custody/mine
 * Usta: see their own active custody
 * Admin/storekeeper: pass ?userId= to see someone else's
 * Optional ?itemType=material|equipment to filter
 */
router.get('/mine', async (req, res, next) => {
  try {
    const { itemType, userId } = req.query;

    // If no explicit userId, default to current user
    const targetUserId = (userId && isObjectId(userId) && ['admin', 'super_admin', 'storekeeper'].includes(req.user.role))
      ? userId
      : req.user._id;

    const filter = { tenantId: req.tenantId, issuedTo: targetUserId, status: 'active' };
    if (itemType) filter.itemType = itemType;

    const records = await Custody.find(filter)
      .populate('issuedBy', 'firstName lastName role')
      .populate('warehouseId', 'name')
      .sort({ issuedAt: -1 })
      .lean();

    return success(res, records);
  } catch (err) { next(err); }
});

/**
 * GET /api/v1/custody
 * Admin/storekeeper: list all custody with filters
 */
router.get('/', async (req, res, next) => {
  try {
    if (!['admin', 'super_admin', 'storekeeper'].includes(req.user.role)) {
      return error(res, 'Forbidden', 403);
    }
    const { status, itemType, userId, blockId } = req.query;
    const filter = { tenantId: req.tenantId };
    // 'all' or missing → no status filter (return both active + closed)
    if (status && status !== 'all') filter.status = status;
    if (itemType) filter.itemType = itemType;
    if (userId && isObjectId(userId)) filter.issuedTo = userId;
    if (blockId && isObjectId(blockId)) filter.transferredToBlock = blockId;

    const records = await Custody.find(filter)
      .populate('issuedTo', 'firstName lastName email role')
      .populate('issuedBy', 'firstName lastName role')
      .populate('transferredToBlock', 'name code blockName')
      .populate('warehouseId', 'name')
      .sort({ issuedAt: -1 })
      .limit(500)
      .lean();
    return success(res, records);
  } catch (err) { next(err); }
});

/**
 * POST /api/v1/custody/transfer-to-block
 * Body: { blockCode, ustaId? }
 * - Closes ALL active custody for the usta
 * - Sets transferredToBlock = block resolved from qrCode
 * - ustaId defaults to req.user._id
 */
router.post('/transfer-to-block', async (req, res, next) => {
  try {
    if (!TRANSFER_ROLES.includes(req.user.role)) {
      return error(res, 'Forbidden', 403);
    }
    const { blockCode, ustaId } = req.body;
    if (!blockCode || typeof blockCode !== 'string') {
      return error(res, 'blockCode is required', 400);
    }
    const targetUstaId = (ustaId && isObjectId(ustaId) && ['admin', 'super_admin', 'storekeeper'].includes(req.user.role))
      ? ustaId
      : req.user._id;

    const block = await Project.findOne({ qrCode: blockCode.trim().toUpperCase(), tenantId: req.tenantId, parentId: { $ne: null } })
      .select('_id name code blockName parentId')
      .lean();
    if (!block) return notFound(res, 'Блок QR коди топилмади');

    // Scan only closes MATERIAL custody. Equipment is returned via omborchi (not via scan).
    const active = await Custody.find({ tenantId: req.tenantId, issuedTo: targetUstaId, status: 'active', itemType: 'material' });
    if (active.length === 0) return error(res, 'Сизда ҳеч қандай материал йўқ', 400);

    const now = new Date();
    const ids = active.map((c) => c._id);
    await Custody.updateMany(
      { _id: { $in: ids } },
      {
        $set: {
          status: 'closed',
          closedAt: now,
          closedReason: 'transferred',
          transferredToBlock: block._id,
        },
      },
    );

    const closed = await Custody.find({ _id: { $in: ids } }).lean();
    return success(res, {
      block,
      transferredCount: closed.length,
      items: closed,
    }, `${block.name} га ${closed.length} та материал ўтказилди`);
  } catch (err) { next(err); }
});

/**
 * POST /api/v1/custody/:id/return
 * Omborchi marks a single custody as returned (equipment only).
 */
router.post('/:id/return', async (req, res, next) => {
  try {
    if (!ISSUE_ROLES.includes(req.user.role)) {
      return error(res, 'Only admin, super_admin or storekeeper can process returns', 403);
    }
    if (!isObjectId(req.params.id)) return error(res, 'Invalid custody id', 400);

    const custody = await Custody.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!custody) return notFound(res, 'Custody not found');
    if (custody.status !== 'active') return error(res, 'Custody is not active', 400);
    if (custody.itemType !== 'equipment') {
      return error(res, 'Only equipment can be returned to warehouse', 400);
    }

    custody.status = 'closed';
    custody.closedAt = new Date();
    custody.closedReason = 'returned';
    if (req.body.notes) custody.notes = req.body.notes;
    await custody.save();

    await Equipment.findByIdAndUpdate(custody.itemId, { status: 'available' });

    return success(res, custody, 'Ускуна омборга қайтарилди');
  } catch (err) { next(err); }
});

/**
 * GET /api/v1/custody/reference
 * Frontend bootstrap data for the omborchi page:
 * - list of ustas (with their assignedBlocks populated)
 * - list of available equipment
 * - list of warehouses
 * - for return flow: active equipment custody grouped by usta
 */
router.get('/reference', async (req, res, next) => {
  try {
    if (!['admin', 'super_admin', 'storekeeper'].includes(req.user.role)) {
      return error(res, 'Forbidden', 403);
    }
    const [ustas, equipment, warehouses, activeEquipmentCustody] = await Promise.all([
      User.find({ tenantId: req.tenantId, role: 'usta', isActive: true })
        .select('firstName lastName email assignedBlocks')
        .populate('assignedBlocks', 'name code blockName qrCode')
        .sort({ firstName: 1 })
        .lean(),
      Equipment.find({ tenantId: req.tenantId, isActive: true, status: 'available' })
        .select('name type brand model plateNumber')
        .sort({ name: 1 })
        .lean(),
      Warehouse.find({ tenantId: req.tenantId, isActive: true })
        .select('name type')
        .sort({ name: 1 })
        .lean(),
      Custody.find({ tenantId: req.tenantId, status: 'active', itemType: 'equipment' })
        .select('itemType itemId equipmentSnapshot issuedTo issuedAt')
        .populate('issuedTo', 'firstName lastName')
        .lean(),
    ]);
    return success(res, { ustas, equipment, warehouses, activeEquipmentCustody });
  } catch (err) { next(err); }
});

module.exports = router;
