/**
 * FIFO inventory costing service.
 *
 * The live WarehouseStock keeps `currentStock` (quantity) and `currentCost`
 * (weighted average of remaining layers, for display / valuation). The source of
 * truth for cost is the set of StockLayer documents: each receipt is a lot with
 * its own price, consumed oldest-first.
 *
 * No MongoDB transactions are used (the deployment is a standalone mongod), so
 * consumption relies on atomic conditional `$inc` per layer plus application-level
 * revert helpers — mirroring the existing custody issue pattern.
 */
const StockLayer = require('../models/StockLayer');
const WarehouseStock = require('../models/WarehouseStock');

const EPS = 1e-9;

/** Create a new cost layer for a receipt. */
async function addLayer({
  tenantId, warehouseId, materialId, qty, unitCost,
  movementId, supplierId, batchNumber, userId, receiptDate, isOpening = false,
}) {
  return StockLayer.create({
    tenantId,
    warehouseId,
    materialId,
    unitCost: Number(unitCost) || 0,
    receivedQty: Number(qty) || 0,
    remainingQty: Number(qty) || 0,
    receiptDate: receiptDate || new Date(),
    sourceMovementId: movementId,
    supplierId,
    batchNumber,
    isOpening,
    createdBy: userId,
  });
}

/**
 * Ensure FIFO layers cover `openingQty` on hand.
 *
 * Callers pass the pre-decrement WarehouseStock qty (or current on-hand for
 * receipts / reverses). We ONLY top up a deficit — never reduce surplus layers
 * (that would wipe real lots under concurrency).
 *
 * Why not `countDocuments > 0 → no-op`?
 * Exhausted layers (remainingQty=0) still count, and concurrent first-movements
 * can create an undersized opening layer. Both leave Σ(remainingQty) < stock
 * and cause consumeFIFO shortfalls / stuck issues after failed reverts.
 */
async function ensureOpeningLayer({ tenantId, warehouseId, materialId, openingQty, openingCost, userId }) {
  const expected = Number(openingQty) || 0;
  if (expected <= EPS) return null;

  const cost = Number(openingCost) || 0;

  // Up to 2 attempts: create-or-inc, then re-measure after a unique-index race.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    // eslint-disable-next-line no-await-in-loop
    const layers = await StockLayer.find({ tenantId, warehouseId, materialId })
      .select('remainingQty')
      .lean();
    const have = layers.reduce((s, l) => s + (l.remainingQty || 0), 0);
    const gap = expected - have;
    if (gap <= EPS) return null;

    // Prefer bumping the existing opening layer (unique partial index).
    // eslint-disable-next-line no-await-in-loop
    const bumped = await StockLayer.findOneAndUpdate(
      { tenantId, warehouseId, materialId, isOpening: true },
      { $inc: { remainingQty: gap, receivedQty: gap } },
      { new: true },
    );
    if (bumped) return bumped;

    try {
      // eslint-disable-next-line no-await-in-loop
      return await addLayer({
        tenantId,
        warehouseId,
        materialId,
        qty: gap,
        unitCost: cost,
        userId,
        // Very old date so opening / repair stock is consumed before new receipts.
        receiptDate: new Date(0),
        isOpening: true,
      });
    } catch (err) {
      // Concurrent first-movement won the unique index — retry to $inc the gap.
      if (err && err.code === 11000) continue;
      throw err;
    }
  }
  return null;
}

/**
 * Consume `qty` from a material's layers, oldest-first. Returns the segments
 * consumed (with their true unit costs), the blended unit cost and total cost.
 *
 * If layers fall short of `qty` (data drift), the remainder is valued at
 * `fallbackUnitCost` so the outgoing operation is never blocked — the aggregate
 * `currentStock` gate upstream is the real availability guard.
 */
async function consumeFIFO({ tenantId, warehouseId, materialId, qty, fallbackUnitCost = 0, context = '' }) {
  let need = Number(qty) || 0;
  const consumed = [];
  let totalCost = 0;
  let guard = 0;

  while (need > EPS && guard < 10000) {
    guard += 1;
    // eslint-disable-next-line no-await-in-loop
    const layer = await StockLayer.findOne({
      tenantId, warehouseId, materialId, remainingQty: { $gt: 0 },
    }).sort({ receiptDate: 1, _id: 1 });
    if (!layer) break;

    const take = Math.min(need, layer.remainingQty);
    // Atomic conditional decrement — retry if a concurrent op took from it.
    // eslint-disable-next-line no-await-in-loop
    const upd = await StockLayer.findOneAndUpdate(
      { _id: layer._id, remainingQty: { $gte: take } },
      { $inc: { remainingQty: -take } },
      { new: true },
    );
    if (!upd) continue;

    consumed.push({ layerId: layer._id, qty: take, unitCost: layer.unitCost });
    totalCost += take * layer.unitCost;
    need -= take;
  }

  // Shortfall — value the rest at the fallback so the op proceeds. After the
  // ensure-opening-layer guard runs in every consuming path this should not
  // happen; if it does it signals real layer/stock drift worth investigating.
  if (need > EPS) {
    const fb = Number(fallbackUnitCost) || 0;
    // eslint-disable-next-line no-console
    console.warn(
      `[costing] layer shortfall${context ? ` (${context})` : ''}: material=${materialId} `
      + `warehouse=${warehouseId} short=${need} valued@${fb}`,
    );
    consumed.push({ layerId: null, qty: need, unitCost: fb, shortfall: true });
    totalCost += need * fb;
    need = 0;
  }

  const totalQty = Number(qty) || 0;
  const avgUnitCost = totalQty > 0 ? totalCost / totalQty : 0;
  return { consumed, totalCost, avgUnitCost };
}

/** Manually set the unit cost of all remaining layers (explicit reprice via adjust). */
async function repriceLayers({ tenantId, warehouseId, materialId, unitCost }) {
  await StockLayer.updateMany(
    { tenantId, warehouseId, materialId, remainingQty: { $gt: 0 } },
    { $set: { unitCost: Number(unitCost) || 0 } },
  );
}

/** Undo a consumption (restore remainingQty to each real layer). */
async function revertConsumption(consumed) {
  if (!Array.isArray(consumed)) return;
  for (const c of consumed) {
    if (!c.layerId) continue;
    // eslint-disable-next-line no-await-in-loop
    await StockLayer.updateOne({ _id: c.layerId }, { $inc: { remainingQty: c.qty } });
  }
}

/**
 * Recompute a stock's display cost = weighted average of remaining layers, and
 * persist it directly (updateOne, so it won't clash with an in-memory doc the
 * caller already saved). Leaves currentCost untouched when nothing remains.
 */
async function recalcStockCost({ tenantId, warehouseId, materialId }) {
  const layers = await StockLayer.find({
    tenantId, warehouseId, materialId, remainingQty: { $gt: 0 },
  }).select('remainingQty unitCost');

  const qty = layers.reduce((s, l) => s + (l.remainingQty || 0), 0);
  const value = layers.reduce((s, l) => s + (l.remainingQty || 0) * (l.unitCost || 0), 0);
  const avg = qty > 0 ? value / qty : null;

  if (avg !== null) {
    await WarehouseStock.updateOne(
      { tenantId, warehouseId, materialId },
      { $set: { currentCost: avg } },
    );
  }
  return { qty, value, avg };
}

/**
 * Merge any pre-existing duplicate opening layers (created by the first-movement
 * race before the unique partial index existed) into a single layer per
 * material/warehouse. Runs before the unique index is built so the build won't
 * fail on legacy duplicates. Idempotent.
 */
async function dedupeOpeningLayers() {
  const dups = await StockLayer.aggregate([
    { $match: { isOpening: true } },
    {
      $group: {
        _id: { tenantId: '$tenantId', warehouseId: '$warehouseId', materialId: '$materialId' },
        ids: { $push: '$_id' },
        receivedQty: { $sum: '$receivedQty' },
        remainingQty: { $sum: '$remainingQty' },
        value: { $sum: { $multiply: ['$remainingQty', '$unitCost'] } },
        count: { $sum: 1 },
      },
    },
    { $match: { count: { $gt: 1 } } },
  ]);

  for (const g of dups) {
    const [keepId, ...dropIds] = g.ids;
    const unitCost = g.remainingQty > 0 ? g.value / g.remainingQty : 0;
    // eslint-disable-next-line no-await-in-loop
    await StockLayer.updateOne(
      { _id: keepId },
      { $set: { receivedQty: g.receivedQty, remainingQty: g.remainingQty, unitCost } },
    );
    // eslint-disable-next-line no-await-in-loop
    await StockLayer.deleteMany({ _id: { $in: dropIds } });
  }

  if (dups.length > 0) {
    // eslint-disable-next-line no-console
    console.log(`[costing] Merged duplicate opening layers for ${dups.length} material(s)`);
  }
}

/**
 * One-time (idempotent) startup backfill: every WarehouseStock that has stock on
 * hand but no cost layers gets an opening layer at its current cost. Safe to run
 * on every boot.
 */
async function backfillOpeningLayers() {
  try {
    // Clean up legacy duplicate opening layers, then ensure the unique partial
    // index exists before we start relying on it for race-safety.
    await dedupeOpeningLayers();
    try {
      await StockLayer.createIndexes();
    } catch (idxErr) {
      // eslint-disable-next-line no-console
      console.error('[costing] StockLayer index build failed:', idxErr.message);
    }
    const cursor = WarehouseStock.find({ currentStock: { $gt: 0 } })
      .select('tenantId warehouseId materialId currentStock currentCost createdBy createdAt')
      .cursor();

    let count = 0;
    for await (const s of cursor) {
      // eslint-disable-next-line no-await-in-loop
      const created = await ensureOpeningLayer({
        tenantId: s.tenantId,
        warehouseId: s.warehouseId,
        materialId: s.materialId,
        openingQty: s.currentStock,
        openingCost: s.currentCost || 0,
        userId: s.createdBy,
      });
      if (created) count += 1;
    }
    if (count > 0) {
      // eslint-disable-next-line no-console
      console.log(`[costing] Backfilled/healed ${count} opening cost layer(s) for existing stock`);
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[costing] backfillOpeningLayers failed:', err.message);
  }
}

module.exports = {
  addLayer,
  ensureOpeningLayer,
  consumeFIFO,
  revertConsumption,
  recalcStockCost,
  repriceLayers,
  dedupeOpeningLayers,
  backfillOpeningLayers,
};
