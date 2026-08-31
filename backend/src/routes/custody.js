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
const StockLayer = require('../models/StockLayer');
const Project = require('../models/Project');
const User = require('../models/User');
const { success, created, error, notFound } = require('../utils/response');
const { CATEGORIES, isToolCategory } = require('../constants/equipment');
const { floorLabel, floorLabelFor, computeUndergroundCount } = require('../utils/floors');
const { checkFloorSpendLimit, custodyRowCost } = require('../utils/floorLimit');
const { checkSmetaQtyCap, siteReturnBalance } = require('../utils/stageProgress');
const { canAccessBlock } = require('../utils/blockScope');
const { stripPricesForUser } = require('../utils/priceVisibility');
const costing = require('../services/costing');
const { syncMaterialAggregate } = require('../utils/materialStock');

router.use(authenticate);

const ISSUE_ROLES = ['admin', 'super_admin', 'storekeeper'];
const TRANSFER_ROLES = ['admin', 'super_admin', 'storekeeper', 'usta'];

function isObjectId(v) {
  return mongoose.Types.ObjectId.isValid(v);
}

async function getEquipmentIssuedQty(tenantId, equipmentId) {
  const rows = await Custody.aggregate([
    {
      $match: {
        tenantId: new mongoose.Types.ObjectId(String(tenantId)),
        itemType: 'equipment',
        itemId: new mongoose.Types.ObjectId(String(equipmentId)),
        status: 'active',
      },
    },
    { $group: { _id: null, qty: { $sum: '$quantity' } } },
  ]);
  return rows[0]?.qty || 0;
}

/**
 * Status only — uses issuedQuantity counter (atomic lock source), not a live recount.
 * Recalculating from custody here would race with in-flight $inc before Custody.create.
 * Status is patched via updateOne (never full-document save) so concurrent quota $inc is not overwritten.
 */
async function syncEquipmentAvailability(eq) {
  if (!eq) return { remaining: 0, issued: 0 };
  const issued = Math.max(0, Number(eq.issuedQuantity) || 0);
  const total = Math.max(1, Number(eq.quantity) || 1);
  const remaining = Math.max(0, total - issued);
  if (!['maintenance', 'broken', 'retired'].includes(eq.status)) {
    const next = remaining > 0 ? 'available' : 'in_use';
    if (eq.status !== next) {
      await Equipment.updateOne(
        { _id: eq._id, status: { $nin: ['maintenance', 'broken', 'retired'] } },
        { $set: { status: next } },
      );
      eq.status = next;
    }
  }
  return { remaining, issued, total };
}

/** One-time backfill for legacy docs missing issuedQuantity (field must not exist yet). */
async function ensureEquipmentIssuedQuantity(eq) {
  if (!eq) return;
  if (Object.prototype.hasOwnProperty.call(eq._doc || eq, 'issuedQuantity')
      && eq.issuedQuantity != null) {
    return;
  }
  const issued = await getEquipmentIssuedQty(eq.tenantId, eq._id);
  await Equipment.updateOne(
    { _id: eq._id, issuedQuantity: { $exists: false } },
    { $set: { issuedQuantity: issued } },
  );
  eq.issuedQuantity = issued;
}

/**
 * Atomically reserve issueQty against equipment.quantity (like WarehouseStock $gte).
 * Returns updated equipment doc, or null if insufficient / unavailable.
 */
async function claimEquipmentQuota(eq, issueQty) {
  await ensureEquipmentIssuedQuantity(eq);
  const claimed = await Equipment.findOneAndUpdate(
    {
      _id: eq._id,
      tenantId: eq.tenantId,
      isActive: true,
      status: { $nin: ['maintenance', 'broken', 'retired'] },
      $expr: {
        $lte: [
          { $add: [{ $ifNull: ['$issuedQuantity', 0] }, issueQty] },
          { $max: [{ $ifNull: ['$quantity', 1] }, 1] },
        ],
      },
    },
    { $inc: { issuedQuantity: issueQty } },
    { new: true },
  );
  return claimed;
}

async function releaseEquipmentQuota(equipmentId, tenantId, qty) {
  const n = Number(qty) || 0;
  if (n <= 0) return null;
  // Prefer plain $inc (no aggregation pipeline — Mongoose rejects array updates
  // unless updatePipeline is set). Clamp to 0 if issuedQuantity < n.
  const released = await Equipment.findOneAndUpdate(
    { _id: equipmentId, tenantId, issuedQuantity: { $gte: n } },
    { $inc: { issuedQuantity: -n } },
    { new: true },
  );
  if (released) return released;
  return Equipment.findOneAndUpdate(
    { _id: equipmentId, tenantId },
    { $set: { issuedQuantity: 0 } },
    { new: true },
  );
}

function endOfDay(dateInput) {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return null;
  d.setHours(23, 59, 59, 999);
  return d;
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

    // equipment — quantity + optional return deadline
    const eq = await Equipment.findOne({ _id: itemId, tenantId: req.tenantId, isActive: true });
    if (!eq) return notFound(res, 'Equipment not found');
    if (!isToolCategory(eq.category)) {
      return error(res, 'Faqat usta uskunalari ustaga beriladi (avto texnika emas)', 400);
    }
    if (['maintenance', 'broken', 'retired'].includes(eq.status)) {
      return error(res, `Equipment not available (status: ${eq.status})`, 400);
    }

    const issueQty = quantity == null || quantity === '' ? 1 : Number(quantity);
    if (!Number.isFinite(issueQty) || issueQty <= 0) {
      return error(res, 'Миқдор 0 дан катта бўлсин', 400);
    }

    let dueAt = null;
    if (req.body.dueAt) {
      dueAt = endOfDay(req.body.dueAt);
      if (!dueAt) return error(res, 'Қайтариш санаси нотўғри', 400);
      const startToday = new Date();
      startToday.setHours(0, 0, 0, 0);
      if (dueAt < startToday) {
        return error(res, 'Қайтариш санаси ўтган бўлмаслиги керак', 400);
      }
    } else {
      return error(res, 'Қайтариш санасини танланг', 400);
    }

    // Atomic quota claim (same idea as WarehouseStock currentStock: { $gte: qty }).
    const claimed = await claimEquipmentQuota(eq, issueQty);
    if (!claimed) {
      await ensureEquipmentIssuedQuantity(eq);
      const fresh = await Equipment.findById(eq._id).select('quantity issuedQuantity');
      const total = Math.max(1, Number(fresh?.quantity) || 1);
      const issued = Math.max(0, Number(fresh?.issuedQuantity) || 0);
      const remaining = Math.max(0, total - issued);
      return error(res, `Етарли ускуна йўқ (мавжуд: ${remaining} / ${total})`, 400);
    }

    const unitCost = Number(claimed.price) || 0;
    const snap = {
      name: claimed.name,
      category: claimed.category,
      type: claimed.type,
      brand: claimed.brand,
      model: claimed.model,
      plateNumber: claimed.plateNumber,
      unitCost,
      totalCost: unitCost * issueQty,
    };

    let custody;
    try {
      custody = await Custody.create({
        tenantId: req.tenantId,
        itemType,
        itemId,
        quantity: issueQty,
        issuedTo: ustaId,
        issuedBy: req.user._id,
        issuedAt: new Date(),
        dueAt,
        status: 'active',
        confirmationStatus: 'pending',
        equipmentSnapshot: snap,
        ...(notes ? { notes } : {}),
      });
    } catch (createErr) {
      await releaseEquipmentQuota(itemId, req.tenantId, issueQty);
      throw createErr;
    }

    await syncEquipmentAvailability(claimed);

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
async function revertStock(stockDocId, qty, { tenantId, materialId } = {}) {
  await WarehouseStock.updateOne(
    { _id: stockDocId },
    { $inc: { currentStock: qty, totalIssued: -qty } },
  );
  if (tenantId && materialId) {
    await syncMaterialAggregate(tenantId, materialId);
  }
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

  // Peek WarehouseStock (authoritative) — never Material.currentStock.
  // `isActive: { $ne: false }` keeps legacy rows that omit the flag.
  const stockPeek = await WarehouseStock.findOne({
    tenantId,
    warehouseId,
    materialId: itemId,
    isActive: { $ne: false },
  })
    .select('name currentStock unit currentCost sku category brand manufacturer')
    .lean();
  if (!stockPeek) {
    const anyRow = await WarehouseStock.findOne({ tenantId, warehouseId, materialId: itemId })
      .select('isActive')
      .lean();
    if (anyRow && anyRow.isActive === false) {
      throw { httpError: `Омборда "${material.name}" нофаол` };
    }
    throw { httpError: `Омборда "${material.name}" топилмади` };
  }
  if (stockPeek.currentStock < qty) {
    throw { httpError: `Омборда етарли "${stockPeek.name}" йўқ (мавжуд: ${stockPeek.currentStock} ${stockPeek.unit || ''})` };
  }

  // Cheap pre-check with display avg cost (fail-fast). Authoritative re-check
  // runs after FIFO with the true consumed totalCost (see below).
  if (blockId && floor !== null && floor !== undefined && floor !== '') {
    const estCost = (Number(stockPeek.currentCost) || 0) * qty;
    const limitMsg = await checkFloorSpendLimit({
      tenantId,
      projectId: blockId,
      floorNumber: floor,
      addAmount: estCost,
      user,
      materialId: itemId,
      materialName: stockPeek.name || material.name,
    });
    if (limitMsg) throw { httpError: limitMsg };
  }

  // Atomic conditional decrement — returns the PRE-update doc (new:false).
  // Match the same warehouse + material; allow legacy docs without isActive.
  const stock = await WarehouseStock.findOneAndUpdate(
    {
      tenantId,
      warehouseId,
      materialId: itemId,
      isActive: { $ne: false },
      currentStock: { $gte: qty },
    },
    {
      $inc: { currentStock: -qty, totalIssued: qty },
      $set: { lastMovementAt: new Date(), updatedBy: user._id, isActive: true },
    },
    { new: false },
  );
  if (!stock) {
    const existing = await WarehouseStock.findOne({
      tenantId, warehouseId, materialId: itemId, isActive: { $ne: false },
    }).select('name currentStock unit');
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

    // Post-FIFO floor re-check with actual cost. If over limit, throw so the
    // catch reverts stock + restore FIFO layers (TOCTOU / estimate drift).
    if (blockId && floor !== null && floor !== undefined && floor !== '') {
      const actualCost = Number(consumption.totalCost) || 0;
      const limitMsg = await checkFloorSpendLimit({
        tenantId,
        projectId: blockId,
        floorNumber: floor,
        addAmount: actualCost,
        user,
        materialId: itemId,
        materialName: stock.name || material.name,
      });
      if (limitMsg) throw { httpError: limitMsg };
    }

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
      currency: consumption.currency || 'UZS',
    };

    movement = await StockMovement.create({
      tenantId,
      materialId: itemId,
      warehouseId,
      type: 'issue',
      quantity: qty,
      unitCost,
      totalCost: consumption.totalCost,
      currency: consumption.currency || 'UZS',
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
      confirmationStatus: 'pending',
      materialSnapshot: snap,
      // Destination recorded at issue time (defaults to usta's block, changeable).
      ...(blockId ? { transferredToBlock: blockId } : {}),
      ...(floor !== null && floor !== undefined ? { transferredToFloor: floor } : {}),
      ...(floorLbl ? { transferredToFloorLabel: floorLbl } : {}),
      ...(notes ? { notes } : {}),
    });

    // Refresh display cost = weighted average of remaining layers.
    await costing.recalcStockCost({ tenantId, warehouseId, materialId: itemId });
    // Keep Material.currentStock in sync (Materials low-stock filter depends on it).
    await syncMaterialAggregate(tenantId, itemId);

    return { custody, snap, movementId: movement._id, stockDocId: stock._id, qty, consumed: consumption.consumed };
  } catch (e) {
    await revertStock(stock._id, qty, { tenantId, materialId: itemId });
    if (consumption) await costing.revertConsumption(consumption.consumed);
    if (movement) await StockMovement.deleteOne({ _id: movement._id });
    // Heal layer↔stock gap (concurrent undersized opening / shortfall segments
    // are not restored by revertConsumption). Critical after floor-limit abort.
    await costing.ensureOpeningLayer({
      tenantId, warehouseId, materialId: itemId,
      openingQty: stockBefore, openingCost: stock.currentCost, userId: user._id,
    });
    await costing.recalcStockCost({ tenantId, warehouseId, materialId: itemId });
    throw e;
  }
}

/**
 * POST /api/v1/custody/issue-batch
 * Issue several materials to one usta in a single handover; all share a batchCode.
 * Body: { ustaId, warehouseId, items: [{ materialId, quantity, floor? }], notes, blockId?, floor? }
 * Each item may carry its own floor; top-level floor is a legacy fallback.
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
        .select('_id name floors podvalFloors parkingFloors basementFloors').lean();
      if (!destBlock) return error(res, 'Манзил (блок) топилмади', 400);
      destBlockId = destBlock._id;
    }

    // Legacy top-level floor (applied when an item omits its own floor).
    let batchFloor = null;
    if (floor !== undefined && floor !== null && floor !== '') {
      batchFloor = Number(floor);
      if (!Number.isInteger(batchFloor)) return error(res, 'Invalid floor', 400);
    }

    const underCount = destBlock
      ? await computeUndergroundCount({
        tenantId: req.tenantId,
        projectId: destBlock._id,
        basementFloors: destBlock.basementFloors,
        podvalFloors: destBlock.podvalFloors,
        parkingFloors: destBlock.parkingFloors,
      })
      : 0;
    const maxFloor = destBlock ? (Number(destBlock.floors) || 0) : 0;

    const parseItemFloor = (raw) => {
      if (raw === undefined || raw === null || raw === '') return null;
      const n = Number(raw);
      if (!Number.isInteger(n)) throw { httpError: 'Invalid floor' };
      if (!destBlockId) throw { httpError: 'Қават танлаш учун аввал блокни танланг' };
      if (maxFloor > 0 && (n > maxFloor || n < -underCount)) {
        throw { httpError: `Нотўғри қават: ${floorLabelFor(destBlock, n)}` };
      }
      return n;
    };

    const batchCode = `BATCH-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

    // Pre-parse floors + require floor when block is set (smeta limit attribution).
    const normalized = [];
    for (const it of items) {
      let itemFloor;
      try {
        itemFloor = parseItemFloor(it.floor !== undefined ? it.floor : batchFloor);
      } catch (pe) {
        if (pe && pe.httpError) return error(res, pe.httpError, 400);
        throw pe;
      }
      if (destBlockId && itemFloor === null) {
        return error(res, 'Смета лимити учун ҳар бир материалга қаватни танланг', 400);
      }
      normalized.push({ ...it, itemFloor, itemFloorLabel: itemFloor !== null ? floorLabelFor(destBlock, itemFloor) : null });
    }

    // Preflight: floor-total + per-material line limits (item.limitPct, e.g. 110%).
    if (destBlockId) {
      const costByFloor = new Map();
      const costByFloorMat = new Map(); // `${floor}|${materialId}` → { addAmount, name }
      for (const it of normalized) {
        const qty = Number(it.quantity);
        if (!Number.isFinite(qty) || qty <= 0) continue;
        // eslint-disable-next-line no-await-in-loop
        const stock = await WarehouseStock.findOne({
          tenantId: req.tenantId,
          warehouseId,
          materialId: it.materialId,
          isActive: { $ne: false },
        }).select('currentCost name').lean();
        const est = (Number(stock?.currentCost) || 0) * qty;
        costByFloor.set(it.itemFloor, (costByFloor.get(it.itemFloor) || 0) + est);
        const mk = `${it.itemFloor}|${it.materialId}`;
        const prev = costByFloorMat.get(mk) || { addAmount: 0, name: stock?.name || '', materialId: it.materialId, floor: it.itemFloor };
        prev.addAmount += est;
        if (stock?.name) prev.name = stock.name;
        costByFloorMat.set(mk, prev);
      }
      for (const [fl, addAmount] of costByFloor.entries()) {
        // eslint-disable-next-line no-await-in-loop
        const limitMsg = await checkFloorSpendLimit({
          tenantId: req.tenantId,
          projectId: destBlockId,
          floorNumber: fl,
          addAmount,
          user: req.user,
        });
        if (limitMsg) return error(res, limitMsg, 403);
      }
      for (const row of costByFloorMat.values()) {
        // eslint-disable-next-line no-await-in-loop
        const limitMsg = await checkFloorSpendLimit({
          tenantId: req.tenantId,
          projectId: destBlockId,
          floorNumber: row.floor,
          addAmount: row.addAmount,
          user: req.user,
          materialId: row.materialId,
          materialName: row.name,
        });
        if (limitMsg) return error(res, limitMsg, 403);
      }
    }

    // All-or-nothing: if any item fails, undo every item already issued in this batch.
    const applied = [];
    const createdRows = [];
    try {
      for (const it of normalized) {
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
          floor: it.itemFloor,
          floorLabel: it.itemFloorLabel,
        });
        applied.push({ stockDocId: r.stockDocId, qty: r.qty, movementId: r.movementId, custodyId: r.custody._id, consumed: r.consumed, materialId: it.materialId });
        createdRows.push(r.custody);
      }
    } catch (e) {
      const rollbackFailures = [];
      for (const a of applied) {
        try {
          await revertStock(a.stockDocId, a.qty, { tenantId: req.tenantId, materialId: a.materialId });
          await costing.revertConsumption(a.consumed);
          const ws = await WarehouseStock.findById(a.stockDocId).select('currentStock currentCost').lean();
          if (ws) {
            await costing.ensureOpeningLayer({
              tenantId: req.tenantId,
              warehouseId,
              materialId: a.materialId,
              openingQty: ws.currentStock,
              openingCost: ws.currentCost,
              userId: req.user._id,
            });
          }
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
    let blockDoc = null;
    if (destBlockId) {
      blockDoc = await Project.findById(destBlockId).select('name code blockName').lean();
    }
    const receiptItems = createdRows.map((c) => ({
      _id: c._id,
      name: c.materialSnapshot?.name || '—',
      quantity: c.quantity,
      unit: c.materialSnapshot?.unit || '',
      floor: c.transferredToFloor ?? null,
      floorLabel: c.transferredToFloorLabel || null,
    }));
    return created(res, {
      batchCode,
      count: createdRows.length,
      items: receiptItems,
      warehouse: warehouseDoc,
      block: blockDoc,
      usta: { _id: usta._id, firstName: usta.firstName, lastName: usta.lastName },
      issuedAt: createdRows[0]?.issuedAt || new Date(),
      issuedBy: {
        _id: req.user._id,
        firstName: req.user.firstName,
        lastName: req.user.lastName,
      },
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
      .populate('transferredToBlock', 'name code blockName')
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
      confirmationStatus: r.confirmationStatus || 'confirmed',
      floor: r.transferredToFloor ?? null,
      floorLabel: r.transferredToFloorLabel || null,
      transferredToBlock: r.transferredToBlock || null,
    }));

    const pendingCount = items.filter(
      (it) => it.status === 'active' && it.confirmationStatus === 'pending',
    ).length;

    return success(res, {
      batchCode,
      issuedAt: first.issuedAt,
      usta: first.issuedTo || null,
      issuedBy: first.issuedBy || null,
      warehouse: first.warehouseId || null,
      block: first.transferredToBlock || null,
      totalItems: items.length,
      pendingConfirmCount: pendingCount,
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

    return success(res, stripPricesForUser(req.user, records, 'custody'));
  } catch (err) { next(err); }
});

const SITE_RETURN_CREATE_ROLES = ['admin', 'super_admin', 'usta'];
const SITE_RETURN_ACCEPT_ROLES = ['admin', 'super_admin', 'storekeeper'];

/**
 * GET /api/v1/custody/site-returns
 * Pending (and accepted) excess returns from the object back to warehouse.
 */
router.get('/site-returns', async (req, res, next) => {
  try {
    const allowed = [...SITE_RETURN_CREATE_ROLES, ...SITE_RETURN_ACCEPT_ROLES];
    if (!allowed.includes(req.user.role)) return error(res, 'Forbidden', 403);
    const filter = {
      tenantId: req.tenantId,
      itemType: 'material',
      status: 'closed',
      closedReason: 'site_returned',
    };
    if (req.query.status === 'pending') filter.confirmationStatus = 'pending';
    if (req.query.status === 'accepted') filter.confirmationStatus = 'confirmed';
    if (req.user.role === 'usta') filter.issuedTo = req.user._id;
    const rows = await Custody.find(filter)
      .populate('issuedTo', 'firstName lastName')
      .populate('warehouseId', 'name')
      .populate('transferredToBlock', 'name blockName')
      .sort({ closedAt: -1, createdAt: -1 })
      .lean();
    return success(res, stripPricesForUser(req.user, rows, 'custody'));
  } catch (err) { next(err); }
});

/**
 * POST /api/v1/custody/site-return
 * Brigadir marks leftover qty on the object. Omborchi later accepts → stock up.
 * Body: { projectId, materialId, qty, floor?, warehouseId?, notes? }
 */
router.post('/site-return', async (req, res, next) => {
  try {
    if (!SITE_RETURN_CREATE_ROLES.includes(req.user.role)) {
      return error(res, 'Forbidden', 403);
    }
    const { projectId, materialId, qty, floor, warehouseId, notes } = req.body;
    if (!isObjectId(projectId) || !isObjectId(materialId)) {
      return error(res, 'projectId ва materialId шарт', 400);
    }
    const addQty = Number(qty);
    if (!Number.isFinite(addQty) || addQty <= 0) {
      return error(res, 'Миқдор 0 дан катта бўлиши керак', 400);
    }
    if (!canAccessBlock(req.user, projectId)) {
      return error(res, 'Бу блок сизга бириктирилмаган', 403);
    }

    let floorNum = null;
    if (floor !== undefined && floor !== null && floor !== '') {
      floorNum = Number(floor);
      if (!Number.isInteger(floorNum)) return error(res, 'Invalid floor', 400);
    }

    const bal = await siteReturnBalance({
      tenantId: req.tenantId, projectId, floorNumber: floorNum, materialId,
    });
    if (addQty > bal.returnable + 1e-9) {
      return error(
        res,
        `Қайтариш QR дан ошмаслиги керак: жойда ${bal.transferred}, қайтарилган ${bal.accepted}`
        + (bal.pending ? `, кутилмоқда ${bal.pending}` : '')
        + `. Қолган: ${Math.round(bal.returnable * 1000) / 1000}.`,
        400,
      );
    }

    const src = await Custody.findOne({
      tenantId: req.tenantId,
      itemType: 'material',
      itemId: materialId,
      status: 'closed',
      closedReason: 'transferred',
      transferredToBlock: projectId,
      transferredToFloor: floorNum,
    }).sort({ closedAt: -1 }).lean();
    if (!src) return error(res, 'Бу материал QR билан объектга ўтказилмаган', 400);

    const whId = warehouseId && isObjectId(warehouseId) ? warehouseId : src.warehouseId;
    if (!whId) return error(res, 'Омбор кўрсатилмаган', 400);

    const snap = src.materialSnapshot || {};
    const row = await Custody.create({
      tenantId: req.tenantId,
      itemType: 'material',
      itemId: materialId,
      quantity: addQty,
      warehouseId: whId,
      issuedTo: req.user._id,
      issuedBy: req.user._id,
      issuedAt: new Date(),
      status: 'closed',
      closedAt: new Date(),
      closedReason: 'site_returned',
      confirmationStatus: 'pending',
      transferredToBlock: projectId,
      transferredToFloor: floorNum,
      transferredToFloorLabel: src.transferredToFloorLabel || null,
      materialSnapshot: snap,
      ...(notes ? { notes: String(notes).trim() } : { notes: 'Ортиқча материал — объектдан' }),
    });
    return created(res, row, 'Ортиқча қайтариш омборчига юборилди');
  } catch (err) { next(err); }
});

/**
 * POST /api/v1/custody/:id/accept-site-return
 * Storekeeper accepts leftover from site → warehouse stock increases.
 */
router.post('/:id/accept-site-return', async (req, res, next) => {
  try {
    if (!SITE_RETURN_ACCEPT_ROLES.includes(req.user.role)) {
      return error(res, 'Forbidden', 403);
    }
    if (!isObjectId(req.params.id)) return error(res, 'Invalid id', 400);
    const row = await Custody.findOne({
      _id: req.params.id,
      tenantId: req.tenantId,
      closedReason: 'site_returned',
    });
    if (!row) return notFound(res, 'Қайтариш топилмади');
    if (row.confirmationStatus !== 'pending') {
      return success(res, row, 'Аллақачон қабул қилинган');
    }

    try {
      await restoreMaterialFromCustody({
        custody: row,
        user: req.user,
        notes: row.notes,
        qty: row.quantity,
      });
    } catch (e) {
      if (e && e.httpError) return error(res, e.httpError, 400);
      throw e;
    }

    row.confirmationStatus = 'confirmed';
    row.confirmedAt = new Date();
    row.confirmedBy = req.user._id;
    await row.save();
    return success(res, row, 'Ортиқча омборга қабул қилинди');
  } catch (err) { next(err); }
});

/**
 * GET /api/v1/custody
 * Admin/storekeeper/foreman/supervisor: list all custody with filters.
 * Prices stripped for roles in priceVisibility (foreman, usta).
 */
router.get('/', async (req, res, next) => {
  try {
    if (!['admin', 'super_admin', 'storekeeper', 'foreman', 'supervisor'].includes(req.user.role)) {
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
      items: stripPricesForUser(req.user, items, 'custody'),
      stats,
      blocks,
      pagination: { total, page, limit, pages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) { next(err); }
});

/**
 * POST /api/v1/custody/confirm-batch
 * Body: { batchCode } — confirm all pending items in a handover batch for this usta.
 */
router.post('/confirm-batch', async (req, res, next) => {
  try {
    const batchCode = String(req.body.batchCode || '').trim().toUpperCase();
    if (!batchCode) return error(res, 'batchCode is required', 400);

    const filter = {
      tenantId: req.tenantId,
      batchCode,
      status: 'active',
      confirmationStatus: 'pending',
    };
    if (req.user.role === 'usta') {
      filter.issuedTo = req.user._id;
    } else if (!['admin', 'super_admin', 'storekeeper'].includes(req.user.role)) {
      return error(res, 'Forbidden', 403);
    }

    const result = await Custody.updateMany(filter, {
      $set: {
        confirmationStatus: 'confirmed',
        confirmedAt: new Date(),
        confirmedBy: req.user._id,
      },
    });

    return success(res, { confirmed: result.modifiedCount || 0, batchCode }, 'Партия тасдиқланди');
  } catch (err) { next(err); }
});

/**
 * POST /api/v1/custody/:id/confirm
 * Usta confirms they received the issued material/equipment.
 */
router.post('/:id/confirm', async (req, res, next) => {
  try {
    if (!isObjectId(req.params.id)) return error(res, 'Invalid custody id', 400);

    const custody = await Custody.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!custody) return notFound(res, 'Ёзув топилмади');
    if (custody.status !== 'active') return error(res, 'Бу ёзув фаол эмас', 400);

    const isOwner = String(custody.issuedTo) === String(req.user._id);
    const isAdmin = ['admin', 'super_admin', 'storekeeper'].includes(req.user.role);
    if (!isOwner && !isAdmin) return error(res, 'Фақат олувчи уста тасдиқлай олади', 403);

    if (custody.confirmationStatus !== 'pending') {
      return success(res, custody, 'Аллақачон тасдиқланган');
    }

    custody.confirmationStatus = 'confirmed';
    custody.confirmedAt = new Date();
    custody.confirmedBy = req.user._id;
    await custody.save();

    return success(res, custody, 'Қабул қилинди');
  } catch (err) { next(err); }
});

/**
 * POST /api/v1/custody/transfer-to-block
 * Body: { blockCode, ustaId?, floor? }
 * Closes matching active MATERIAL custody for the usta.
 * - Items issued for a different block are blocked.
 * - Items issued for a different floor are blocked when a floor QR is scanned.
 * - Unassigned (no intended floor/block) items may transfer to the scanned target.
 * - Unconfirmed receipt items are blocked until usta confirms.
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

    // Scan only closes MATERIAL custody. Equipment is returned via omborchi (not via scan).
    const active = await Custody.find({
      tenantId: req.tenantId,
      issuedTo: targetUstaId,
      status: 'active',
      itemType: 'material',
    });
    if (active.length === 0) return error(res, 'Сизда ҳеч қандай материал йўқ', 400);

    const now = new Date();
    const transferred = [];
    const blocked = [];

    // Materials that had no floor at issue but get one now — must fit smeta limit.
    const newlyAttributed = [];
    for (const c of active) {
      if (c.confirmationStatus === 'pending') continue;

      const intendedBlockId = c.transferredToBlock ? String(c.transferredToBlock) : null;
      const intendedFloor = (c.transferredToFloor !== null && c.transferredToFloor !== undefined)
        ? Number(c.transferredToFloor)
        : null;

      if (intendedBlockId && intendedBlockId !== String(block._id)) continue;
      if (floorNum !== null && intendedFloor !== null && intendedFloor !== floorNum) continue;

      const finalFloor = floorNum !== null ? floorNum : intendedFloor;
      if (finalFloor !== null && intendedFloor === null) {
        newlyAttributed.push({ custody: c, floor: finalFloor });
      }
    }

    if (newlyAttributed.length > 0) {
      const byFloor = new Map();
      const byFloorMat = new Map();
      for (const row of newlyAttributed) {
        const cost = custodyRowCost(row.custody);
        byFloor.set(row.floor, (byFloor.get(row.floor) || 0) + cost);
        const mk = `${row.floor}|${row.custody.itemId}`;
        const prev = byFloorMat.get(mk) || {
          floor: row.floor,
          materialId: row.custody.itemId,
          name: row.custody.materialSnapshot?.name || '',
          addAmount: 0,
        };
        prev.addAmount += cost;
        byFloorMat.set(mk, prev);
      }
      for (const [fl, addAmount] of byFloor.entries()) {
        // eslint-disable-next-line no-await-in-loop
        const limitMsg = await checkFloorSpendLimit({
          tenantId: req.tenantId,
          projectId: block._id,
          floorNumber: fl,
          addAmount,
          user: req.user,
        });
        if (limitMsg) return error(res, limitMsg, 403);
      }
      for (const row of byFloorMat.values()) {
        // eslint-disable-next-line no-await-in-loop
        const limitMsg = await checkFloorSpendLimit({
          tenantId: req.tenantId,
          projectId: block._id,
          floorNumber: row.floor,
          addAmount: row.addAmount,
          user: req.user,
          materialId: row.materialId,
          materialName: row.name,
        });
        if (limitMsg) return error(res, limitMsg, 403);
      }
    }

    const qtyAdds = new Map();
    for (const c of active) {
      if (c.confirmationStatus === 'pending') continue;
      const intendedBlockId = c.transferredToBlock ? String(c.transferredToBlock) : null;
      const intendedFloor = (c.transferredToFloor !== null && c.transferredToFloor !== undefined)
        ? Number(c.transferredToFloor)
        : null;
      if (intendedBlockId && intendedBlockId !== String(block._id)) continue;
      if (floorNum !== null && intendedFloor !== null && intendedFloor !== floorNum) continue;
      const finalFloor = floorNum !== null ? floorNum : intendedFloor;
      const mid = String(c.itemId);
      const key = `${mid}|${finalFloor === null || finalFloor === undefined ? 'g' : finalFloor}`;
      const prev = qtyAdds.get(key) || {
        materialId: c.itemId,
        floorNumber: finalFloor,
        addQty: 0,
        name: c.materialSnapshot?.name || '',
      };
      prev.addQty += Number(c.quantity) || 0;
      qtyAdds.set(key, prev);
    }
    const qtyWarnings = [];
    for (const row of qtyAdds.values()) {
      // eslint-disable-next-line no-await-in-loop
      const decision = await checkSmetaQtyCap({
        tenantId: req.tenantId,
        projectId: block._id,
        floorNumber: row.floorNumber,
        materialId: row.materialId,
        addQty: row.addQty,
        user: req.user,
      });
      if (typeof decision === 'string') return error(res, decision, 403);
      if (decision && decision.ok === false) {
        return error(res, decision.message || 'Смета миқдор лимитидан ошди', 403);
      }
      if (decision && decision.warning) qtyWarnings.push(decision.warning);
    }

    for (const c of active) {
      const intendedBlockId = c.transferredToBlock ? String(c.transferredToBlock) : null;
      const intendedFloor = (c.transferredToFloor !== null && c.transferredToFloor !== undefined)
        ? Number(c.transferredToFloor)
        : null;

      if (c.confirmationStatus === 'pending') {
        blocked.push({
          _id: c._id,
          name: c.materialSnapshot?.name || 'Материал',
          quantity: c.quantity,
          unit: c.materialSnapshot?.unit,
          reason: 'unconfirmed',
          intendedFloor,
          intendedFloorLabel: c.transferredToFloorLabel || (intendedFloor !== null ? floorLabel(intendedFloor) : null),
        });
        continue;
      }

      if (intendedBlockId && intendedBlockId !== String(block._id)) {
        blocked.push({
          _id: c._id,
          name: c.materialSnapshot?.name || 'Материал',
          quantity: c.quantity,
          unit: c.materialSnapshot?.unit,
          reason: 'block',
          intendedFloor,
          intendedFloorLabel: c.transferredToFloorLabel || (intendedFloor !== null ? floorLabel(intendedFloor) : null),
        });
        continue;
      }

      if (floorNum !== null && intendedFloor !== null && intendedFloor !== floorNum) {
        blocked.push({
          _id: c._id,
          name: c.materialSnapshot?.name || 'Материал',
          quantity: c.quantity,
          unit: c.materialSnapshot?.unit,
          reason: 'floor',
          intendedFloor,
          intendedFloorLabel: c.transferredToFloorLabel || floorLabel(intendedFloor),
        });
        continue;
      }

      // Floor QR: assign scanned floor. Block-only QR: keep issue-time floor if any.
      const finalFloor = floorNum !== null ? floorNum : intendedFloor;
      const finalFloorLbl = finalFloor !== null ? floorLabelFor(block, finalFloor) : null;

      await Custody.updateOne(
        { _id: c._id },
        {
          $set: {
            status: 'closed',
            closedAt: now,
            closedReason: 'transferred',
            transferredToBlock: block._id,
            transferredToFloor: finalFloor,
            transferredToFloorLabel: finalFloorLbl,
          },
        },
      );
      transferred.push({
        _id: c._id,
        name: c.materialSnapshot?.name,
        quantity: c.quantity,
        unit: c.materialSnapshot?.unit,
        floor: finalFloor,
        floorLabel: finalFloorLbl,
      });
    }

    if (transferred.length === 0) {
      const floorHint = floorNum !== null ? ` (${floorLabelFor(block, floorNum)})` : '';
      const unconfirmed = blocked.filter((b) => b.reason === 'unconfirmed').length;
      const otherBlocked = blocked.length - unconfirmed;
      const parts = [];
      if (unconfirmed) parts.push(`${unconfirmed} та қабул қилиниши кутилмоқда (профилдан тасдиқланг)`);
      if (otherBlocked) parts.push(`${otherBlocked} та бошқа блок/қаватга мўлжалланган`);
      return error(
        res,
        `Бу жойга мос материал йўқ${floorHint}. ${parts.join('. ') || 'Материаллар ўтказилмади'}.`,
        400,
      );
    }

    const floorText = floorNum !== null ? `, ${floorLabelFor(block, floorNum)}` : '';
    const unconfirmedN = blocked.filter((b) => b.reason === 'unconfirmed').length;
    const otherBlockedN = blocked.length - unconfirmedN;
    const blockedBits = [];
    if (unconfirmedN) blockedBits.push(`${unconfirmedN} та тасдиқланмаган`);
    if (otherBlockedN) blockedBits.push(`${otherBlockedN} та бошқа қават/блок`);
    const blockedText = blockedBits.length ? ` (${blockedBits.join(', ')} қолдирилди)` : '';
    return success(res, {
      block,
      floor: floorNum,
      transferredCount: transferred.length,
      blockedCount: blocked.length,
      items: transferred,
      blocked,
      qtyWarnings,
    }, `${block.name}${floorText} га ${transferred.length} та материал ўтказилди${blockedText}`);
  } catch (err) { next(err); }
});

/**
 * Restore material qty to WarehouseStock after a custody return.
 * Creates StockMovement(type='return') + FIFO layer so ledger stays consistent.
 * `qty` may be a partial amount (used material stays with the usta).
 */
async function restoreMaterialFromCustody({ custody, user, notes, qty: qtyArg }) {
  const qty = Number(qtyArg != null ? qtyArg : custody.quantity) || 0;
  if (qty <= 0) throw { httpError: 'Миқдор нотўғри' };
  if (!custody.warehouseId) throw { httpError: 'Омбор кўрсатилмаган — қайтариб бўлмайди' };

  const material = await Material.findOne({
    _id: custody.itemId,
    tenantId: custody.tenantId,
    isActive: true,
  });
  if (!material) throw { httpError: 'Материал топилмади' };

  let stock = await WarehouseStock.findOne({
    tenantId: custody.tenantId,
    warehouseId: custody.warehouseId,
    materialId: custody.itemId,
  });
  if (!stock) {
    const snap = custody.materialSnapshot || {};
    stock = await WarehouseStock.create({
      tenantId: custody.tenantId,
      warehouseId: custody.warehouseId,
      materialId: custody.itemId,
      name: snap.name || material.name,
      sku: snap.sku || material.sku,
      category: snap.category || material.category,
      unit: snap.unit || material.unit,
      brand: snap.brand || material.brand,
      manufacturer: snap.manufacturer || material.manufacturer,
      minStock: material.minStock || 0,
      currentStock: 0,
      currentCost: Number(snap.unitCost) || material.currentCost || 0,
      createdBy: user._id,
      updatedBy: user._id,
    });
  }

  const unitCost = Number(custody.materialSnapshot?.unitCost) || Number(stock.currentCost) || 0;
  const stockBefore = stock.currentStock;
  const stockAfter = stockBefore + qty;

  await costing.ensureOpeningLayer({
    tenantId: custody.tenantId,
    warehouseId: custody.warehouseId,
    materialId: custody.itemId,
    openingQty: stockBefore,
    openingCost: stock.currentCost,
    userId: user._id,
  });

  await WarehouseStock.updateOne(
    { _id: stock._id },
    {
      $inc: { currentStock: qty, totalIssued: -qty },
      $set: { lastMovementAt: new Date(), updatedBy: user._id },
    },
  );

  let movement;
  let layer;
  try {
    movement = await StockMovement.create({
      tenantId: custody.tenantId,
      materialId: custody.itemId,
      warehouseId: custody.warehouseId,
      type: 'return',
      quantity: qty,
      unitCost,
      totalCost: qty * unitCost,
      stockBefore,
      stockAfter,
      actionLabel: 'Устадан қайтариш',
      actorRole: user.role,
      notes: notes || custody.notes,
      reference: String(custody._id),
      materialSnapshot: {
        name: stock.name,
        sku: stock.sku,
        unit: stock.unit,
        category: stock.category,
        brand: stock.brand,
        manufacturer: stock.manufacturer,
      },
      approvedBy: user._id,
      approvedAt: new Date(),
      createdBy: user._id,
    });

    layer = await costing.addLayer({
      tenantId: custody.tenantId,
      warehouseId: custody.warehouseId,
      materialId: custody.itemId,
      qty,
      unitCost,
      movementId: movement._id,
      userId: user._id,
    });
    await costing.recalcStockCost({
      tenantId: custody.tenantId,
      warehouseId: custody.warehouseId,
      materialId: custody.itemId,
    });
    await syncMaterialAggregate(custody.tenantId, custody.itemId);
  } catch (e) {
    await WarehouseStock.updateOne(
      { _id: stock._id },
      { $inc: { currentStock: -qty, totalIssued: qty } },
    );
    if (layer) await StockLayer.deleteOne({ _id: layer._id });
    if (movement) await StockMovement.deleteOne({ _id: movement._id });
    await costing.recalcStockCost({
      tenantId: custody.tenantId,
      warehouseId: custody.warehouseId,
      materialId: custody.itemId,
    });
    await syncMaterialAggregate(custody.tenantId, custody.itemId);
    throw e;
  }

  return { stockAfter, movementId: movement._id };
}

/**
 * POST /api/v1/custody/:id/return
 * Omborchi returns equipment OR unused material custody to the warehouse.
 * Materials restore WarehouseStock + StockMovement(type='return').
 *
 * Body:
 *   quantity? — optional partial return amount (materials). Omit = full remaining.
 *   notes?
 */
router.post('/:id/return', async (req, res, next) => {
  try {
    if (!ISSUE_ROLES.includes(req.user.role)) {
      return error(res, 'Only admin, super_admin or storekeeper can process returns', 403);
    }
    if (!isObjectId(req.params.id)) return error(res, 'Invalid custody id', 400);

    const notes = req.body.notes;
    const active = await Custody.findOne({
      _id: req.params.id,
      tenantId: req.tenantId,
      status: 'active',
    });
    if (!active) {
      const existing = await Custody.findOne({ _id: req.params.id, tenantId: req.tenantId });
      if (!existing) return notFound(res, 'Custody not found');
      return error(res, 'Custody is not active', 400);
    }

    const remaining = Number(active.quantity) || 0;
    if (remaining <= 0) return error(res, 'Қайтариладиган қолдиқ йўқ', 400);

    const rawQty = req.body.quantity;
    let returnQty = remaining;
    if (rawQty !== undefined && rawQty !== null && rawQty !== '') {
      returnQty = Number(rawQty);
      if (!Number.isFinite(returnQty) || returnQty <= 0) {
        return error(res, 'Қайтариш миқдори 0 дан катта бўлиши керак', 400);
      }
      if (returnQty > remaining + 1e-9) {
        return error(
          res,
          `Қайтариш миқдори устадаги қолдиқдан ошмаслиги керак (қолдиқ: ${remaining})`,
          400,
        );
      }
      // Clamp tiny float overshoot.
      if (returnQty > remaining) returnQty = remaining;
    }

    const isFullReturn = returnQty >= remaining - 1e-9;

    // ---- Equipment: still full-return only (quota release by custody qty) ----
    if (active.itemType === 'equipment') {
      if (!isFullReturn) {
        return error(res, 'Ускунани қисман қайтариб бўлмайди', 400);
      }
      const custody = await Custody.findOneAndUpdate(
        { _id: active._id, tenantId: req.tenantId, status: 'active' },
        {
          $set: {
            status: 'closed',
            closedAt: new Date(),
            closedReason: 'returned',
            ...(notes ? { notes } : {}),
          },
        },
        { new: false },
      );
      if (!custody) return error(res, 'Custody is not active', 400);
      const eq = await releaseEquipmentQuota(custody.itemId, req.tenantId, custody.quantity);
      if (eq) await syncEquipmentAvailability(eq);
      const closed = await Custody.findById(custody._id);
      return success(res, closed, 'Ускуна омборга қайтарилди');
    }

    if (active.itemType !== 'material') {
      return error(res, 'Unknown itemType', 400);
    }

    // ---- Material: full or partial return ----
    let custody;
    if (isFullReturn) {
      // Atomic close so concurrent returns cannot both restore stock.
      custody = await Custody.findOneAndUpdate(
        { _id: active._id, tenantId: req.tenantId, status: 'active', quantity: { $gte: returnQty } },
        {
          $set: {
            status: 'closed',
            closedAt: new Date(),
            closedReason: 'returned',
            quantity: 0,
            ...(notes ? { notes } : {}),
          },
        },
        { new: false },
      );
      if (!custody) return error(res, 'Custody is not active', 400);
      returnQty = Number(custody.quantity) || returnQty;
    } else {
      // Atomic decrement of remaining qty; leave custody active for the used portion.
      custody = await Custody.findOneAndUpdate(
        {
          _id: active._id,
          tenantId: req.tenantId,
          status: 'active',
          quantity: { $gte: returnQty },
        },
        {
          $inc: { quantity: -returnQty },
          ...(notes ? { $set: { notes } } : {}),
        },
        { new: false },
      );
      if (!custody) return error(res, 'Custody is not active ёки миқдор ўзгарди', 400);
    }

    try {
      await restoreMaterialFromCustody({
        custody,
        user: req.user,
        notes,
        qty: returnQty,
      });
    } catch (e) {
      // Undo custody mutation so the operator can retry.
      if (isFullReturn) {
        await Custody.updateOne(
          { _id: custody._id },
          {
            $set: { status: 'active', quantity: Number(custody.quantity) || returnQty },
            $unset: { closedAt: 1, closedReason: 1 },
          },
        );
      } else {
        await Custody.updateOne(
          { _id: custody._id, status: 'active' },
          { $inc: { quantity: returnQty } },
        );
      }
      if (e && e.httpError) return error(res, e.httpError, 400);
      throw e;
    }

    const latest = await Custody.findById(custody._id);
    const left = Number(latest?.quantity) || 0;
    const unit = custody.materialSnapshot?.unit || '';
    if (isFullReturn || left <= 1e-9) {
      return success(res, latest, 'Материал омборга қайтарилди');
    }
    return success(
      res,
      latest,
      `Қисман қайтарилди: ${returnQty}${unit ? ` ${unit}` : ''}. Устада қолди: ${left}${unit ? ` ${unit}` : ''}`,
    );
  } catch (err) { next(err); }
});

/**
 * GET /api/v1/custody/reference
 * Frontend bootstrap data for the omborchi page:
 * - list of ustas (with their assignedBlocks populated)
 * - list of available equipment
 * - list of warehouses
 * - for return flow: active equipment + material custody by usta
 */
router.get('/reference', async (req, res, next) => {
  try {
    if (!['admin', 'super_admin', 'storekeeper'].includes(req.user.role)) {
      return error(res, 'Forbidden', 403);
    }
    // Same warehouse scope as GET /warehouses/:id/stock — otherwise storekeepers
    // pick an unassigned warehouse and see an empty stock list ("no stock").
    const warehouseFilter = { tenantId: req.tenantId, isActive: true };
    if (
      req.user.role === 'storekeeper'
      && Array.isArray(req.user.assignedWarehouses)
      && req.user.assignedWarehouses.length
    ) {
      warehouseFilter._id = { $in: req.user.assignedWarehouses };
    }

    const [ustas, equipmentRaw, warehouses, activeEquipmentCustody, activeMaterialCustody, blocks] = await Promise.all([
      User.find({ tenantId: req.tenantId, role: 'usta', isActive: true })
        .select('firstName lastName email assignedBlocks')
        .populate('assignedBlocks', 'name code blockName qrCode floors basementFloors podvalFloors parkingFloors')
        .sort({ firstName: 1 })
        .lean(),
      Equipment.find({
        tenantId: req.tenantId,
        isActive: true,
        category: CATEGORIES.TOOL,
        status: { $nin: ['maintenance', 'broken', 'retired'] },
      })
        .select('name category type brand model plateNumber price quantity status qrCode')
        .sort({ name: 1 })
        .lean(),
      Warehouse.find(warehouseFilter)
        .select('name type')
        .sort({ name: 1 })
        .lean(),
      Custody.find({ tenantId: req.tenantId, status: 'active', itemType: 'equipment' })
        .select('itemType itemId equipmentSnapshot issuedTo issuedAt dueAt quantity')
        .populate('issuedTo', 'firstName lastName')
        .lean(),
      Custody.find({ tenantId: req.tenantId, status: 'active', itemType: 'material' })
        .select('itemType itemId materialSnapshot warehouseId issuedTo issuedAt quantity batchCode')
        .populate('issuedTo', 'firstName lastName')
        .populate('warehouseId', 'name')
        .lean(),
      Project.find({ tenantId: req.tenantId, isComplex: { $ne: true } })
        .select('name code blockName parentId floors basementFloors podvalFloors parkingFloors qrCode')
        .sort({ name: 1 })
        .lean(),
    ]);

    const issuedByItem = new Map();
    for (const c of activeEquipmentCustody) {
      const id = String(c.itemId);
      issuedByItem.set(id, (issuedByItem.get(id) || 0) + (Number(c.quantity) || 1));
    }
    const equipment = equipmentRaw
      .map((eq) => {
        const total = Math.max(1, Number(eq.quantity) || 1);
        const issued = issuedByItem.get(String(eq._id)) || 0;
        const availableQty = Math.max(0, total - issued);
        return { ...eq, availableQty, issuedQty: issued };
      })
      .filter((eq) => eq.availableQty > 0);

    return success(res, {
      ustas,
      equipment,
      warehouses,
      activeEquipmentCustody,
      activeMaterialCustody,
      blocks,
    });
  } catch (err) { next(err); }
});

module.exports = router;
module.exports.issueOneMaterial = issueOneMaterial;
module.exports.revertStock = revertStock;
