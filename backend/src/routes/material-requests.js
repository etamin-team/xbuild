const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const { authenticate } = require('../middleware/auth');
const MaterialRequest = require('../models/MaterialRequest');
const Material = require('../models/Material');
const Project = require('../models/Project');
const Stage = require('../models/Stage');
const Warehouse = require('../models/Warehouse');
const User = require('../models/User');
const { success, created, notFound, error } = require('../utils/response');
const { floorLabelFor, computeUndergroundCount } = require('../utils/floors');
const { getStageFloorBinding } = require('../utils/stageFloorBinding');
const {
  notifyMaterialRequestCreated,
  notifyMaterialRequestStatus,
} = require('../utils/materialRequestNotifications');
const custodyIssue = require('./custody');

router.use(authenticate);

const STAFF_ROLES = ['admin', 'super_admin', 'storekeeper'];

function isObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id) && String(id).length === 24;
}

function populateRequest(q) {
  return q
    .populate('requestedBy', 'firstName lastName role')
    .populate('blockId', 'name code blockName floors podvalFloors parkingFloors basementFloors')
    .populate('stageId', 'name type status')
    .populate('warehouseId', 'name')
    .populate('fulfilledBy', 'firstName lastName')
    .populate('rejectedBy', 'firstName lastName');
}

/**
 * POST /api/v1/material-requests
 * Usta creates a material request (block required; floor only for floor-scoped stages).
 */
router.post('/', async (req, res, next) => {
  try {
    if (req.user.role !== 'usta' && !STAFF_ROLES.includes(req.user.role)) {
      return error(res, 'Фақат уста заявка юбора олади', 403);
    }

    const { items, blockId, stageId, floor, requestedFor, notes } = req.body;
    if (!isObjectId(blockId)) return error(res, 'Блокни танланг', 400);
    if (req.user.role === 'usta' && !isObjectId(stageId)) {
      return error(res, 'Босқични танланг', 400);
    }
    if (stageId && !isObjectId(stageId)) return error(res, 'Нотўғри босқич', 400);
    const requestedForDate = requestedFor ? new Date(requestedFor) : null;
    if (requestedFor && Number.isNaN(requestedForDate.getTime())) {
      return error(res, 'Керакли вақт нотўғри', 400);
    }
    if (requestedForDate && requestedForDate <= new Date()) {
      return error(res, 'Керакли вақт келажакда бўлиши керак', 400);
    }
    if (!Array.isArray(items) || items.length === 0) {
      return error(res, 'Камида битта материал қўшинг', 400);
    }

    const block = await Project.findOne({ _id: blockId, tenantId: req.tenantId })
      .select('_id name code blockName floors podvalFloors parkingFloors basementFloors')
      .lean();
    if (!block) return error(res, 'Блок топилмади', 400);

    if (req.user.role === 'usta') {
      const allowed = (req.user.assignedBlocks || []).map(String);
      if (!allowed.includes(String(blockId))) {
        return error(res, 'Бу блок сизга бириктирилмаган', 403);
      }
    }

    const stage = stageId
      ? await Stage.findOne({ _id: stageId, tenantId: req.tenantId, projectId: block._id }).select('_id type floorNumber').lean()
      : null;
    if (stageId && !stage) return error(res, 'Босқич ушбу блокка тегишли эмас', 400);

    const binding = getStageFloorBinding(stage?.type);
    let floorNum = null;
    if (floor !== undefined && floor !== null && floor !== '') {
      floorNum = Number(floor);
      if (!Number.isInteger(floorNum)) return error(res, 'Нотўғри қават', 400);
    }
    if (binding === 'general') {
      floorNum = null;
    } else if (binding === 'floor_required' && floorNum === null) {
      return error(res, 'Қаватли босқич учун қават танланиши шарт', 400);
    }

    const underCount = await computeUndergroundCount({
      tenantId: req.tenantId,
      projectId: block._id,
      basementFloors: block.basementFloors,
      podvalFloors: block.podvalFloors,
      parkingFloors: block.parkingFloors,
    });
    const maxFloor = Number(block.floors) || 0;
    if (floorNum !== null && maxFloor > 0 && (floorNum > maxFloor || floorNum < -underCount)) {
      return error(res, `Нотўғри қават: ${floorLabelFor(block, floorNum)}`, 400);
    }

    const normalized = [];
    for (const raw of items) {
      if (!isObjectId(raw.materialId)) return error(res, 'Нотўғри materialId', 400);
      const qty = Number(raw.quantity);
      if (!Number.isFinite(qty) || qty <= 0) return error(res, 'Миқдор 0 дан катта бўлсин', 400);
      const mat = await Material.findOne({ _id: raw.materialId, tenantId: req.tenantId, isActive: true })
        .select('name unit sku')
        .lean();
      if (!mat) return error(res, 'Материал топилмади', 400);
      normalized.push({
        materialId: mat._id,
        quantity: qty,
        name: mat.name,
        unit: mat.unit,
        sku: mat.sku,
      });
    }

    const request = await MaterialRequest.create({
      tenantId: req.tenantId,
      requestedBy: req.user.role === 'usta' ? req.user._id : (req.body.ustaId || req.user._id),
      items: normalized,
      blockId: block._id,
      stageId: stage?._id || null,
      floor: floorNum,
      floorLabel: floorNum !== null ? floorLabelFor(block, floorNum) : 'Умумий / қаватга боғланмаган',
      requestedFor: requestedForDate,
      notes: notes || '',
      status: 'pending',
    });

    await notifyMaterialRequestCreated({
      tenantId: req.tenantId,
      actor: req.user,
      request,
      materialNames: normalized.map((i) => i.name),
    });

    const populated = await populateRequest(MaterialRequest.findById(request._id));
    return created(res, populated, 'Заявка юборилди');
  } catch (err) { next(err); }
});

/**
 * GET /api/v1/material-requests/mine — usta's own requests
 */
router.get('/mine', async (req, res, next) => {
  try {
    const filter = { tenantId: req.tenantId, requestedBy: req.user._id };
    if (req.query.status) filter.status = req.query.status;
    const rows = await populateRequest(
      MaterialRequest.find(filter).sort({ createdAt: -1 }).limit(100),
    );
    return success(res, rows);
  } catch (err) { next(err); }
});

/**
 * GET /api/v1/material-requests — storekeeper/admin queue
 */
router.get('/', async (req, res, next) => {
  try {
    if (!STAFF_ROLES.includes(req.user.role) && req.user.role !== 'foreman' && req.user.role !== 'supervisor') {
      return error(res, 'Forbidden', 403);
    }
    const filter = { tenantId: req.tenantId };
    if (req.query.status) filter.status = req.query.status;
    else if (!req.query.all) filter.status = 'pending';
    const rows = await populateRequest(
      MaterialRequest.find(filter).sort({ createdAt: -1 }).limit(200),
    );
    return success(res, rows);
  } catch (err) { next(err); }
});

/**
 * GET /api/v1/material-requests/:id
 */
router.get('/:id', async (req, res, next) => {
  try {
    if (!isObjectId(req.params.id)) return error(res, 'Invalid id', 400);
    const row = await populateRequest(
      MaterialRequest.findOne({ _id: req.params.id, tenantId: req.tenantId }),
    );
    if (!row) return notFound(res, 'Заявка топилмади');
    const isOwner = String(row.requestedBy?._id || row.requestedBy) === String(req.user._id);
    if (!isOwner && !STAFF_ROLES.includes(req.user.role) && !['foreman', 'supervisor'].includes(req.user.role)) {
      return error(res, 'Forbidden', 403);
    }
    return success(res, row);
  } catch (err) { next(err); }
});

/**
 * POST /api/v1/material-requests/:id/cancel — usta cancels pending
 */
router.post('/:id/cancel', async (req, res, next) => {
  try {
    if (!isObjectId(req.params.id)) return error(res, 'Invalid id', 400);
    const row = await MaterialRequest.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!row) return notFound(res, 'Заявка топилмади');
    if (String(row.requestedBy) !== String(req.user._id) && !STAFF_ROLES.includes(req.user.role)) {
      return error(res, 'Forbidden', 403);
    }
    if (!['pending', 'collecting', 'awaiting_stock'].includes(row.status)) {
      return error(res, 'Фақат очиқ заявкани бекор қилиш мумкин', 400);
    }
    row.status = 'cancelled';
    await row.save();
    return success(res, row, 'Заявка бекор қилинди');
  } catch (err) { next(err); }
});

/**
 * POST /api/v1/material-requests/:id/start-collecting
 * Storekeeper starts picking the request. A waiting request can resume here.
 */
router.post('/:id/start-collecting', async (req, res, next) => {
  try {
    if (!STAFF_ROLES.includes(req.user.role)) return error(res, 'Forbidden', 403);
    if (!isObjectId(req.params.id)) return error(res, 'Invalid id', 400);
    const row = await MaterialRequest.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId, status: { $in: ['pending', 'awaiting_stock'] } },
      { $set: { status: 'collecting', collectingBy: req.user._id, collectingAt: new Date() } },
      { new: true },
    );
    if (!row) return error(res, 'Заявка топилмади ёки статусни ўзгартириб бўлмайди', 400);
    await notifyMaterialRequestStatus({ tenantId: req.tenantId, actor: req.user, request: row, statusLabel: 'йиғиляпти' });
    return success(res, await populateRequest(MaterialRequest.findById(row._id)), 'Заявка йиғишга олинди');
  } catch (err) { next(err); }
});

/**
 * POST /api/v1/material-requests/:id/await-stock
 * Body: { expectedStockAt } — material is unavailable and an expected arrival is required.
 */
router.post('/:id/await-stock', async (req, res, next) => {
  try {
    if (!STAFF_ROLES.includes(req.user.role)) return error(res, 'Forbidden', 403);
    if (!isObjectId(req.params.id)) return error(res, 'Invalid id', 400);
    const expectedStockAt = new Date(req.body.expectedStockAt);
    if (Number.isNaN(expectedStockAt.getTime()) || expectedStockAt <= new Date()) {
      return error(res, 'Келиш сана ва вақти келажакда бўлиши керак', 400);
    }
    const row = await MaterialRequest.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId, status: { $in: ['pending', 'collecting'] } },
      { $set: { status: 'awaiting_stock', awaitingStockBy: req.user._id, awaitingStockAt: new Date(), expectedStockAt } },
      { new: true },
    );
    if (!row) return error(res, 'Заявка топилмади ёки статусни ўзгартириб бўлмайди', 400);
    await notifyMaterialRequestStatus({ tenantId: req.tenantId, actor: req.user, request: row, statusLabel: 'материал келиши кутилмоқда' });
    return success(res, await populateRequest(MaterialRequest.findById(row._id)), 'Кутиш вақти сақланди');
  } catch (err) { next(err); }
});

/**
 * POST /api/v1/material-requests/:id/reject
 */
router.post('/:id/reject', async (req, res, next) => {
  try {
    if (!STAFF_ROLES.includes(req.user.role)) return error(res, 'Forbidden', 403);
    if (!isObjectId(req.params.id)) return error(res, 'Invalid id', 400);

    const row = await MaterialRequest.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId, status: { $in: ['pending', 'collecting', 'awaiting_stock'] } },
      {
        $set: {
          status: 'rejected',
          rejectedBy: req.user._id,
          rejectedAt: new Date(),
          rejectReason: String(req.body.reason || '').trim(),
        },
      },
      { new: true },
    );
    if (!row) return error(res, 'Заявка топилмади ёки аллақачон кўриб чиқилган', 400);

    await notifyMaterialRequestStatus({
      tenantId: req.tenantId,
      actor: req.user,
      request: row,
      statusLabel: 'рад этилди',
    });

    const populated = await populateRequest(MaterialRequest.findById(row._id));
    return success(res, populated, 'Заявка рад этилди');
  } catch (err) { next(err); }
});

/**
 * POST /api/v1/material-requests/:id/fulfill
 * Body: { warehouseId, notes? }
 * Issues materials via custody and marks request fulfilled.
 */
router.post('/:id/fulfill', async (req, res, next) => {
  try {
    if (!STAFF_ROLES.includes(req.user.role)) return error(res, 'Forbidden', 403);
    if (!isObjectId(req.params.id)) return error(res, 'Invalid id', 400);
    const warehouseId = req.body.warehouseId;
    if (!isObjectId(warehouseId)) return error(res, 'warehouseId is required', 400);

    const warehouse = await Warehouse.findOne({ _id: warehouseId, tenantId: req.tenantId, isActive: true });
    if (!warehouse) return notFound(res, 'Омбор топилмади');

    const claimed = await MaterialRequest.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId, status: { $in: ['pending', 'collecting'] } },
      { $set: { status: 'fulfilled', fulfilledBy: req.user._id, fulfilledAt: new Date(), warehouseId } },
      { new: false },
    );
    if (!claimed) return error(res, 'Заявка топилмади ёки аллақачон кўриб чиқилган', 400);

    const usta = await User.findOne({
      _id: claimed.requestedBy,
      tenantId: req.tenantId,
      role: 'usta',
      isActive: true,
    }).select('firstName lastName');
    if (!usta) {
      await MaterialRequest.updateOne({ _id: claimed._id }, { $set: { status: claimed.status, fulfilledBy: null, fulfilledAt: null, warehouseId: null } });
      return error(res, 'Уста топилмади', 400);
    }

    const block = await Project.findById(claimed.blockId)
      .select('_id name floors podvalFloors parkingFloors basementFloors')
      .lean();

    const batchCode = `BATCH-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    const createdRows = [];
    const applied = [];

    try {
      for (const it of claimed.items) {
        const r = await custodyIssue.issueOneMaterial({
          tenantId: req.tenantId,
          user: req.user,
          itemId: it.materialId,
          quantity: it.quantity,
          warehouseId,
          ustaId: usta._id,
          batchCode,
          notes: req.body.notes || claimed.notes || `Заявка #${String(claimed._id).slice(-6)}`,
          blockId: claimed.blockId,
          floor: claimed.floor,
          floorLabel: claimed.floorLabel || (block ? floorLabelFor(block, claimed.floor) : null),
        });
        createdRows.push(r.custody);
        applied.push(r);
      }
    } catch (e) {
      for (const a of applied) {
        try {
          const materialId = a.custody?.itemId;
          await custodyIssue.revertStock(a.stockDocId, a.qty, {
            tenantId: req.tenantId,
            materialId,
          });
          if (a.consumed) {
            const costing = require('../services/costing');
            await costing.revertConsumption(a.consumed);
            if (materialId) {
              await costing.recalcStockCost({
                tenantId: req.tenantId,
                warehouseId,
                materialId,
              });
            }
          }
          if (a.movementId) {
            const StockMovement = require('../models/StockMovement');
            await StockMovement.deleteOne({ _id: a.movementId });
          }
          if (a.custody?._id) {
            const Custody = require('../models/Custody');
            await Custody.deleteOne({ _id: a.custody._id });
          }
        } catch (rollbackErr) {
          console.error('[material-request fulfill] rollback failed', rollbackErr);
        }
      }
      await MaterialRequest.updateOne(
        { _id: claimed._id },
        { $set: { status: claimed.status, fulfilledBy: null, fulfilledAt: null, warehouseId: null } },
      );
      if (e && e.httpError) return error(res, e.httpError, 400);
      throw e;
    }

    claimed.status = 'fulfilled';
    claimed.fulfilledBy = req.user._id;
    claimed.fulfilledAt = new Date();
    claimed.warehouseId = warehouseId;
    claimed.custodyBatchCode = batchCode;
    await MaterialRequest.findByIdAndUpdate(claimed._id, {
      $set: {
        status: 'fulfilled',
        fulfilledBy: req.user._id,
        fulfilledAt: new Date(),
        warehouseId,
        custodyBatchCode: batchCode,
      },
    });

    await notifyMaterialRequestStatus({
      tenantId: req.tenantId,
      actor: req.user,
      request: claimed,
      statusLabel: 'бажарилди',
    });

    const populated = await populateRequest(MaterialRequest.findById(claimed._id));
    return success(res, {
      request: populated,
      batchCode,
      count: createdRows.length,
      items: createdRows.map((c) => ({
        _id: c._id,
        name: c.materialSnapshot?.name,
        quantity: c.quantity,
        unit: c.materialSnapshot?.unit,
      })),
    }, `${createdRows.length} та материал чиқарилди`);
  } catch (err) { next(err); }
});

module.exports = router;
