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
const { CATEGORIES, isToolCategory } = require('../constants/equipment');
const { floorLabel, floorLabelFor, computeUndergroundCount } = require('../utils/floors');
const costing = require('../services/costing');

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

    const { itemType, itemId, quantity, warehouseId, ustaId, notes, blockId, floor } = req.body;
    if (!['material', 'equipment'].includes(itemType)) {
      return error(res, 'itemType must be material or equipment', 400);
    }
    if (!isObjectId(itemId)) return error(res, 'Valid itemId is required', 400);
    if (!isObjectId(ustaId))   return error(res, 'Valid ustaId is required', 400);

    let destBlockId = null;
    let destBlock = null;
    if (itemType === 'material' && blockId) {
      if (!isObjectId(blockId)) return error(res, 'Invalid blockId', 400);
      destBlock = await Project.findOne({ _id: blockId, tenantId: req.tenantId })
        .select('_id podvalFloors parkingFloors basementFloors').lean();
      if (!destBlock) return error(res, 'Манзил (блок) топилмади', 400);
      destBlockId = destBlock._id;
    }
    let destFloor = null;
    if (floor !== undefined && floor !== null && floor !== '') {
      destFloor = Number(floor);
      if (!Number.isInteger(destFloor)) return error(res, 'Invalid floor', 400);
    }
    const destFloorLabel = destFloor !== null ? floorLabelFor(destBlock, destFloor) : null;

    const usta = await User.findOne({ _id: ustaId, tenantId: req.tenantId, role: 'usta', isActive: true })
      .select('firstName lastName email role');
    if (!usta) return notFound(res, 'Usta not found');

    if (itemType === 'material') {
      // Atomic decrement + movement + custody, with rollback on failure.
      try {
        const r = await issueOneMaterial({
          tenantId: req.tenantId,
          user: req.user,
          itemId,
          quantity,
          warehouseId,
          ustaId,
          notes,
          blockId: destBlockId,
          floor: destFloor,
          floorLabel: destFloorLabel,
        });
        const warehouseDoc = await Warehouse.findById(warehouseId).select('name').lean();
        return created(res, {
          custody: r.custody,
          itemType,
          item: { _id: itemId, ...r.snap },
          warehouse: warehouseDoc,
          usta: { _id: usta._id, firstName: usta.firstName, lastName: usta.lastName },
        }, 'Чиқарилди');
      } catch (e) {
        if (e && e.httpError) return error(res, e.httpError, 400);
        throw e;
      }
    }

    // equipment — single unit, no quantity/warehouse
    if (quantity && Number(quantity) !== 1) {
      return error(res, 'Equipment is unit-tracked, quantity must be 1', 400);
    }
    const eq = await Equipment.findOne({ _id: itemId, tenantId: req.tenantId, isActive: true });
    if (!eq) return notFound(res, 'Equipment not found');
    if (!isToolCategory(eq.category)) {
      return error(res, 'Faqat usta uskunalari ustaga beriladi (avto texnika emas)', 400);
    }
    if (eq.status === 'in_use') return error(res, 'Equipment already in use', 400);
    if (eq.status !== 'available') return error(res, `Equipment not available (status: ${eq.status})`, 400);

    eq.status = 'in_use';
    await eq.save();

    const snap = {
      name: eq.name,
      category: eq.category,
      type: eq.type,
      brand: eq.brand,
      model: eq.model,
      plateNumber: eq.plateNumber,
      unitCost: 0,
      totalCost: 0,
    };

    const custody = await Custody.create({
      tenantId: req.tenantId,
      itemType,
      itemId,
      quantity: 1,
      issuedTo: ustaId,
      issuedBy: req.user._id,
      issuedAt: new Date(),
      status: 'active',
      equipmentSnapshot: snap,
      ...(notes ? { notes } : {}),
    });

    return created(res, {
      custody,
      itemType,
      item: { _id: itemId, ...snap },
      warehouse: null,
      usta: { _id: usta._id, firstName: usta.firstName, lastName: usta.lastName },
    }, 'Чиқарилди');
  } catch (err) { next(err); }
});

// Reverse a material issue's stock effect (used for batch rollback).
async function revertStock(stockDocId, qty) {
  await WarehouseStock.updateOne(
    { _id: stockDocId },
    { $inc: { currentStock: qty, totalIssued: -qty } },
  );
}

// Shared material-issue step: atomically decrement stock, log movement, create custody.
// The stock decrement is a single conditional update (decrement only if enough stock),
// which makes overselling impossible even under concurrent requests.
// Returns { custody, movementId, stockDocId, qty } so a batch caller can roll back.
// Throws { httpError } for the caller to translate to a 400.
async function issueOneMaterial({ tenantId, user, itemId, quantity, warehouseId, ustaId, batchCode, notes, blockId, floor, floorLabel: floorLbl }) {
  const qty = Number(quantity);
  if (!isObjectId(itemId)) throw { httpError: 'Valid materialId is required' };
  if (!isObjectId(warehouseId)) throw { httpError: 'warehouseId is required' };
  if (!Number.isFinite(qty) || qty <= 0) throw { httpError: 'Quantity must be > 0' };

  const material = await Material.findOne({ _id: itemId, tenantId, isActive: true }).select('_id name');
  if (!material) throw { httpError: 'Material not found' };

  // Atomic conditional decrement — returns the PRE-update doc (new:false).
  const stock = await WarehouseStock.findOneAndUpdate(
    { tenantId, warehouseId, materialId: itemId, currentStock: { $gte: qty } },
    { $inc: { currentStock: -qty, totalIssued: qty }, $set: { lastMovementAt: new Date(), updatedBy: user._id } },
    { new: false },
  );
  if (!stock) {
    const existing = await WarehouseStock.findOne({ tenantId, warehouseId, materialId: itemId })
      .select('name currentStock unit');
    if (!existing) throw { httpError: `Омборда "${material.name}" топилмади` };
    throw { httpError: `Омборда етарли "${existing.name}" йўқ (мавжуд: ${existing.currentStock} ${existing.unit || ''})` };
  }

  const stockBefore = stock.currentStock;
  const stockAfter = stockBefore - qty;

  // Everything after the atomic decrement is wrapped so that ANY failure —
  // including the FIFO layer migration/consumption — reverts the decrement.
  let consumption;
  let movement;
  try {
    // FIFO: migrate pre-existing stock into layers, then consume oldest-first at
    // the true price of the physical goods being issued.
    await costing.ensureOpeningLayer({
      tenantId, warehouseId, materialId: itemId,
      openingQty: stockBefore, openingCost: stock.currentCost, userId: user._id,
    });
    consumption = await costing.consumeFIFO({
      tenantId, warehouseId, materialId: itemId, qty, fallbackUnitCost: stock.currentCost, context: 'custody-issue',
    });
    const unitCost = consumption.avgUnitCost;
    const snap = {
      name: stock.name,
      sku: stock.sku,
      unit: stock.unit,
      category: stock.category,
      brand: stock.brand,
      manufacturer: stock.manufacturer,
      unitCost,
      totalCost: consumption.totalCost,
    };

    movement = await StockMovement.create({
      tenantId,
      materialId: itemId,
      warehouseId,
      type: 'issue',
      quantity: qty,
      unitCost,
      totalCost: consumption.totalCost,
      stockBefore,
      stockAfter,
      actionLabel: 'Устага чиқариш',
      actorRole: user.role,
      notes,
      materialSnapshot: snap,
      approvedBy: user._id,
      approvedAt: new Date(),
      createdBy: user._id,
    });

    const custody = await Custody.create({
      tenantId,
      itemType: 'material',
      itemId,
      batchCode,
      quantity: qty,
      warehouseId,
      issuedTo: ustaId,
      issuedBy: user._id,
      issuedAt: new Date(),
      status: 'active',
      materialSnapshot: snap,
      // Destination recorded at issue time (defaults to usta's block, changeable).
      ...(blockId ? { transferredToBlock: blockId } : {}),
      ...(floor !== null && floor !== undefined ? { transferredToFloor: floor } : {}),
      ...(floorLbl ? { transferredToFloorLabel: floorLbl } : {}),
      ...(notes ? { notes } : {}),
    });

    // Refresh display cost = weighted average of remaining layers.
    await costing.recalcStockCost({ tenantId, warehouseId, materialId: itemId });

    return { custody, snap, movementId: movement._id, stockDocId: stock._id, qty, consumed: consumption.consumed };
  } catch (e) {
    await revertStock(stock._id, qty);
    if (consumption) await costing.revertConsumption(consumption.consumed);
    if (movement) await StockMovement.deleteOne({ _id: movement._id });
    // Restore display cost to reflect the reverted layers.
    await costing.recalcStockCost({ tenantId, warehouseId, materialId: itemId });
    throw e;
  }
}

/**
 * POST /api/v1/custody/issue-batch
 * Issue several materials to one usta in a single handover; all share a batchCode.
 * Body: { ustaId, warehouseId, items: [{ materialId, quantity }], notes }
 */
router.post('/issue-batch', async (req, res, next) => {
  try {
    if (!ISSUE_ROLES.includes(req.user.role)) {
      return error(res, 'Only admin, super_admin or storekeeper can issue', 403);
    }
    const { ustaId, warehouseId, items, notes, blockId, floor } = req.body;
    if (!isObjectId(ustaId)) return error(res, 'Valid ustaId is required', 400);
    if (!isObjectId(warehouseId)) return error(res, 'warehouseId is required', 400);
    if (!Array.isArray(items) || items.length === 0) {
      return error(res, 'items must be a non-empty array', 400);
    }

    const usta = await User.findOne({ _id: ustaId, tenantId: req.tenantId, role: 'usta', isActive: true })
      .select('firstName lastName email role');
    if (!usta) return notFound(res, 'Usta not found');

    // Optional destination block (default = usta's block, changeable on the form).
    let destBlockId = null;
    let destBlock = null;
    if (blockId) {
      if (!isObjectId(blockId)) return error(res, 'Invalid blockId', 400);
      destBlock = await Project.findOne({ _id: blockId, tenantId: req.tenantId })
        .select('_id podvalFloors parkingFloors basementFloors').lean();
      if (!destBlock) return error(res, 'Манзил (блок) топилмади', 400);
      destBlockId = destBlock._id;
    }
    let destFloor = null;
    if (floor !== undefined && floor !== null && floor !== '') {
      destFloor = Number(floor);
      if (!Number.isInteger(destFloor)) return error(res, 'Invalid floor', 400);
    }
    const destFloorLabel = destFloor !== null ? floorLabelFor(destBlock, destFloor) : null;

    const batchCode = `BATCH-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

    // All-or-nothing: if any item fails, undo every item already issued in this batch.
    const applied = [];
    const createdRows = [];
    try {
      for (const it of items) {
        const r = await issueOneMaterial({
          tenantId: req.tenantId,
          user: req.user,
          itemId: it.materialId,
          quantity: it.quantity,
          warehouseId,
          ustaId,
          batchCode,
          notes,
          blockId: destBlockId,
          floor: destFloor,
          floorLabel: destFloorLabel,
        });
        applied.push({ stockDocId: r.stockDocId, qty: r.qty, movementId: r.movementId, custodyId: r.custody._id, consumed: r.consumed, materialId: it.materialId });
        createdRows.push(r.custody);
      }
    } catch (e) {
      const rollbackFailures = [];
      for (const a of applied) {
        try {
          await revertStock(a.stockDocId, a.qty);
          await costing.revertConsumption(a.consumed);
          await costing.recalcStockCost({ tenantId: req.tenantId, warehouseId, materialId: a.materialId });
          await StockMovement.deleteOne({ _id: a.movementId });
          await Custody.deleteOne({ _id: a.custodyId });
        } catch (rollbackErr) {
          rollbackFailures.push({ custodyId: a.custodyId, materialId: a.materialId });
          console.error('[issue-batch] rollback failed for', a, rollbackErr);
        }
      }
      // A failed rollback leaves inconsistent stock — surface it loudly (500)
      // instead of masking it behind the original 400, so it can't pass silently.
      if (rollbackFailures.length > 0) {
        return error(
          res,
          `Партияни бекор қилишда хатолик. Омбор қолдиғини текширинг (batch: ${batchCode}). `
          + `Тикланмаган: ${rollbackFailures.length} та.`,
          500,
        );
      }
      if (e && e.httpError) return error(res, e.httpError, 400);
      throw e;
    }

    const warehouseDoc = await Warehouse.findById(warehouseId).select('name').lean();
    return created(res, {
      batchCode,
      count: createdRows.length,
      items: createdRows,
      warehouse: warehouseDoc,
      usta: { _id: usta._id, firstName: usta.firstName, lastName: usta.lastName },
    }, `${createdRows.length} та материал чиқарилди`);
  } catch (err) { next(err); }
});

/**
 * GET /api/v1/custody/batch/:batchCode
 * Scan target: show all materials in a handover batch. Any authenticated user.
 */
router.get('/batch/:batchCode', async (req, res, next) => {
  try {
    const batchCode = String(req.params.batchCode || '').trim().toUpperCase();
    if (!batchCode) return error(res, 'batchCode is required', 400);

    const rows = await Custody.find({ tenantId: req.tenantId, batchCode })
      .populate('issuedTo', 'firstName lastName')
      .populate('issuedBy', 'firstName lastName role')
      .populate('warehouseId', 'name')
      .sort({ issuedAt: 1 })
      .lean();

    if (rows.length === 0) return notFound(res, 'Batch not found');

    const first = rows[0];
    const items = rows.map((r) => ({
      _id: r._id,
      name: r.materialSnapshot?.name || '—',
      quantity: r.quantity,
      unit: r.materialSnapshot?.unit || '',
      status: r.status,
      transferredToBlock: r.transferredToBlock || null,
    }));

    return success(res, {
      batchCode,
      issuedAt: first.issuedAt,
      usta: first.issuedTo || null,
      issuedBy: first.issuedBy || null,
      warehouse: first.warehouseId || null,
      totalItems: items.length,
      items,
    });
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
    const { status, itemType, userId, blockId, search } = req.query;
    const isExport = req.query.export === '1' || req.query.export === 'true';
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = isExport
      ? 5000 // hard safety cap for a single export
      : Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));

    // Base filter shared by everything except the status tab (so the stat cards
    // stay stable regardless of which status is being viewed).
    const base = { tenantId: req.tenantId };
    if (itemType && itemType !== 'all') base.itemType = itemType;
    if (userId && isObjectId(userId)) base.issuedTo = userId;
    if (blockId && isObjectId(blockId)) base.transferredToBlock = blockId;

    if (search && search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      // Resolve users matching the term so we can search by usta / issuer name too.
      const users = await User.find({
        tenantId: req.tenantId,
        $or: [{ firstName: rx }, { lastName: rx }, { email: rx }],
      }).select('_id').lean();
      const userIds = users.map((u) => u._id);
      base.$or = [
        { 'materialSnapshot.name': rx },
        { 'equipmentSnapshot.name': rx },
        { batchCode: rx },
        { notes: rx },
        ...(userIds.length ? [{ issuedTo: { $in: userIds } }, { issuedBy: { $in: userIds } }] : []),
      ];
    }

    // The paged query additionally honors the status tab.
    const pageFilter = { ...base };
    if (status && status !== 'all') pageFilter.status = status;

    const [items, total, statAgg, blockAgg] = await Promise.all([
      Custody.find(pageFilter)
        .populate('issuedTo', 'firstName lastName email role')
        .populate('issuedBy', 'firstName lastName role')
        .populate('transferredToBlock', 'name code blockName')
        .populate('warehouseId', 'name')
        .sort({ issuedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Custody.countDocuments(pageFilter),
      // Stats over the base filter (ignoring the status tab + pagination).
      Custody.aggregate([
        { $match: base },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
            transferred: { $sum: { $cond: [{ $eq: ['$closedReason', 'transferred'] }, 1, 0] } },
            returned: { $sum: { $cond: [{ $eq: ['$closedReason', 'returned'] }, 1, 0] } },
          },
        },
      ]),
      // Distinct blocks used across ALL of this tenant's custody (for the dropdown,
      // independent of the current page/filter).
      Custody.aggregate([
        { $match: { tenantId: req.tenantId, transferredToBlock: { $ne: null } } },
        { $group: { _id: '$transferredToBlock' } },
        { $lookup: { from: 'projects', localField: '_id', foreignField: '_id', as: 'block' } },
        { $unwind: '$block' },
        { $project: { _id: 1, name: { $ifNull: ['$block.name', '$block.blockName'] }, code: '$block.code' } },
        { $sort: { name: 1 } },
      ]),
    ]);

    const stats = statAgg[0] || { total: 0, active: 0, transferred: 0, returned: 0 };
    delete stats._id;
    const blocks = blockAgg.map((b) => ({ id: b._id, name: b.name || b.code || 'Блок' }));

    return success(res, {
      items,
      stats,
      blocks,
      pagination: { total, page, limit, pages: Math.ceil(total / limit) || 1 },
    });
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
    const { blockCode, ustaId, floor } = req.body;
    if (!blockCode || typeof blockCode !== 'string') {
      return error(res, 'blockCode is required', 400);
    }
    // Optional floor (from a floor QR): must be a finite integer when provided.
    let floorNum = null;
    if (floor !== undefined && floor !== null && floor !== '') {
      floorNum = Number(floor);
      if (!Number.isInteger(floorNum)) return error(res, 'Invalid floor', 400);
    }
    const targetUstaId = (ustaId && isObjectId(ustaId) && ['admin', 'super_admin', 'storekeeper'].includes(req.user.role))
      ? ustaId
      : req.user._id;

    const block = await Project.findOne({ qrCode: blockCode.trim().toUpperCase(), tenantId: req.tenantId })
      .select('_id name code blockName parentId floors basementFloors podvalFloors parkingFloors')
      .lean();
    if (!block) return notFound(res, 'Блок QR коди топилмади');

    // Defensive floor-range check: reject a floor that can't exist in this block.
    // Only enforced when the block's floor count is known (skip if unset/0).
    if (floorNum !== null) {
      const maxFloor = Number(block.floors) || 0;
      const underCount = await computeUndergroundCount({
        tenantId: req.tenantId, projectId: block._id,
        basementFloors: block.basementFloors, podvalFloors: block.podvalFloors, parkingFloors: block.parkingFloors,
      });
      if (maxFloor > 0 && (floorNum > maxFloor || floorNum < -underCount)) {
        return error(res, `Нотўғри қават: ${floorLabelFor(block, floorNum)} (${block.name})`, 400);
      }
    }
    const floorLbl = floorNum !== null ? floorLabelFor(block, floorNum) : null;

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
          transferredToFloor: floorNum,
          transferredToFloorLabel: floorLbl,
        },
      },
    );

    const closed = await Custody.find({ _id: { $in: ids } }).lean();
    const floorText = floorLbl ? `, ${floorLbl}` : '';
    return success(res, {
      block,
      floor: floorNum,
      transferredCount: closed.length,
      items: closed,
    }, `${block.name}${floorText} га ${closed.length} та материал ўтказилди`);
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
    const [ustas, equipment, warehouses, activeEquipmentCustody, blocks] = await Promise.all([
      User.find({ tenantId: req.tenantId, role: 'usta', isActive: true })
        .select('firstName lastName email assignedBlocks')
        .populate('assignedBlocks', 'name code blockName qrCode floors basementFloors podvalFloors parkingFloors')
        .sort({ firstName: 1 })
        .lean(),
      Equipment.find({
        tenantId: req.tenantId,
        isActive: true,
        status: 'available',
        category: CATEGORIES.TOOL,
      })
        .select('name category type brand model plateNumber')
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
      // All blocks/objects — destination options for the issue form.
      Project.find({ tenantId: req.tenantId, isComplex: { $ne: true } })
        .select('name code blockName parentId floors basementFloors podvalFloors parkingFloors qrCode')
        .sort({ name: 1 })
        .lean(),
    ]);
    return success(res, { ustas, equipment, warehouses, activeEquipmentCustody, blocks });
  } catch (err) { next(err); }
});

module.exports = router;
