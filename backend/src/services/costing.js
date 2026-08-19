/**
 * FIFO inventory costing service.
 *
 * The live WarehouseStock keeps `currentStock` (quantity) and per-currency
 * cost books (UZS / USD, never mixed / no FX). The source of truth for cost is
 * StockLayer documents: each receipt is a lot with its own price + currency,
 * consumed oldest-first across all currencies (physical FIFO).
 *
 * No MongoDB transactions are used (the deployment is a standalone mongod), so
 * consumption relies on atomic conditional `$inc` per layer plus application-level
 * revert helpers — mirroring the existing custody issue pattern.
 */
const StockLayer = require('../models/StockLayer');
const WarehouseStock = require('../models/WarehouseStock');
const { roundUnitCost } = require('../utils/roundUnitCost');

const EPS = 1e-9;
const CURRENCIES = ['UZS', 'USD'];

function normalizeCurrency(raw) {
  const c = String(raw || 'UZS').toUpperCase();
  return c === 'USD' ? 'USD' : 'UZS';
}

/** Create a new cost layer for a receipt. */
async function addLayer({
  tenantId, warehouseId, materialId, qty, unitCost, currency = 'UZS',
  movementId, supplierId, batchNumber, userId, receiptDate, isOpening = false,
  exchangeRate = null,
}) {
  return StockLayer.create({
    tenantId,
    warehouseId,
    materialId,
    unitCost: roundUnitCost(unitCost),
    currency: normalizeCurrency(currency),
    receivedQty: Number(qty) || 0,
    remainingQty: Number(qty) || 0,
    receiptDate: receiptDate || new Date(),
    sourceMovementId: movementId,
    supplierId,
    batchNumber,
    exchangeRate: Number.isFinite(Number(exchangeRate)) && Number(exchangeRate) > 0
      ? Number(exchangeRate)
      : null,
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
 */
async function ensureOpeningLayer({
  tenantId, warehouseId, materialId, openingQty, openingCost, currency = 'UZS', userId,
}) {
  const expected = Number(openingQty) || 0;
  if (expected <= EPS) return null;

  const cost = Number(openingCost) || 0;
  const cur = normalizeCurrency(currency);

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
      {
        $inc: { remainingQty: gap, receivedQty: gap },
        $set: { currency: cur },
      },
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
        currency: cur,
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
 * Consume `qty` from a material's layers, oldest-first.
 * Optional filters: supplierId (prefer matching layers), currency (restrict book).
 *
 * Returns segments with their true unit costs + currency, blended avg (only
 * meaningful when all segments share one currency), and totalCost.
 */
async function consumeFIFO({
  tenantId, warehouseId, materialId, qty, fallbackUnitCost = 0,
  fallbackCurrency = 'UZS', context = '', supplierId = null, currency = null,
}) {
  let need = Number(qty) || 0;
  const consumed = [];
  let totalCost = 0;
  let guard = 0;
  const filterCurrency = currency ? normalizeCurrency(currency) : null;
  const fbCurrency = normalizeCurrency(fallbackCurrency);

  while (need > EPS && guard < 10000) {
    guard += 1;
    const filter = {
      tenantId, warehouseId, materialId, remainingQty: { $gt: 0 },
    };
    if (filterCurrency) filter.currency = filterCurrency;
    if (supplierId) filter.supplierId = supplierId;

    // eslint-disable-next-line no-await-in-loop
    let layer = await StockLayer.findOne(filter).sort({ receiptDate: 1, _id: 1 });

    // Supplier-prefer: if no layers for this supplier, fall back to any layer
    // (same currency filter if set) so stock is still returnable.
    if (!layer && supplierId) {
      const loose = {
        tenantId, warehouseId, materialId, remainingQty: { $gt: 0 },
      };
      if (filterCurrency) loose.currency = filterCurrency;
      // eslint-disable-next-line no-await-in-loop
      layer = await StockLayer.findOne(loose).sort({ receiptDate: 1, _id: 1 });
    }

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

    const layerCurrency = normalizeCurrency(layer.currency);
    consumed.push({
      layerId: layer._id,
      qty: take,
      unitCost: layer.unitCost,
      currency: layerCurrency,
      supplierId: layer.supplierId || null,
      exchangeRate: layer.exchangeRate || null,
    });
    totalCost += take * layer.unitCost;
    need -= take;
  }

  // Shortfall — value the rest at the fallback so the op proceeds.
  if (need > EPS) {
    const fb = Number(fallbackUnitCost) || 0;
    // eslint-disable-next-line no-console
    console.warn(
      `[costing] layer shortfall${context ? ` (${context})` : ''}: material=${materialId} `
      + `warehouse=${warehouseId} short=${need} valued@${fb} ${fbCurrency}`,
    );
    consumed.push({
      layerId: null,
      qty: need,
      unitCost: fb,
      currency: fbCurrency,
      shortfall: true,
    });
    totalCost += need * fb;
    need = 0;
  }

  const totalQty = Number(qty) || 0;
  const avgUnitCost = totalQty > 0 ? totalCost / totalQty : 0;
  // Dominant currency by qty (for single-currency snapshots).
  const byCur = {};
  for (const c of consumed) {
    const cur = normalizeCurrency(c.currency);
    if (!byCur[cur]) byCur[cur] = { qty: 0, cost: 0 };
    byCur[cur].qty += c.qty;
    byCur[cur].cost += c.qty * c.unitCost;
  }
  let primaryCurrency = fbCurrency;
  let primaryQty = -1;
  for (const [cur, v] of Object.entries(byCur)) {
    if (v.qty > primaryQty) {
      primaryQty = v.qty;
      primaryCurrency = cur;
    }
  }

  return {
    consumed,
    totalCost,
    avgUnitCost,
    currency: primaryCurrency,
    byCurrency: byCur,
  };
}

/** Manually set the unit cost of all remaining layers in one currency (adjust). */
async function repriceLayers({ tenantId, warehouseId, materialId, unitCost, currency = 'UZS' }) {
  await StockLayer.updateMany(
    {
      tenantId,
      warehouseId,
      materialId,
      remainingQty: { $gt: 0 },
      currency: normalizeCurrency(currency),
    },
    { $set: { unitCost: roundUnitCost(unitCost) } },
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
 * Recompute stock display costs per currency from remaining layers.
 * Sets currentCost / currentCostUZS / currentCostUSD / stockValue* / qty*.
 */
async function recalcStockCost({ tenantId, warehouseId, materialId }) {
  const layers = await StockLayer.find({
    tenantId, warehouseId, materialId, remainingQty: { $gt: 0 },
  }).select('remainingQty unitCost currency');

  const books = {
    UZS: { qty: 0, value: 0 },
    USD: { qty: 0, value: 0 },
  };
  for (const l of layers) {
    const cur = normalizeCurrency(l.currency);
    books[cur].qty += l.remainingQty || 0;
    books[cur].value += (l.remainingQty || 0) * (l.unitCost || 0);
  }

  const avgUZS = books.UZS.qty > 0 ? books.UZS.value / books.UZS.qty : 0;
  const avgUSD = books.USD.qty > 0 ? books.USD.value / books.USD.qty : 0;
  // Legacy currentCost = UZS avg if any UZS stock, else USD avg (display fallback).
  const avg = books.UZS.qty > 0 ? avgUZS : (books.USD.qty > 0 ? avgUSD : null);

  const $set = {
    currentCostUZS: avgUZS,
    currentCostUSD: avgUSD,
    stockValueUZS: books.UZS.value,
    stockValueUSD: books.USD.value,
    qtyUZS: books.UZS.qty,
    qtyUSD: books.USD.qty,
  };
  if (avg !== null) $set.currentCost = avg;

  await WarehouseStock.updateOne(
    { tenantId, warehouseId, materialId },
    { $set },
  );

  return {
    qty: books.UZS.qty + books.USD.qty,
    value: books.UZS.value + books.USD.value,
    avg,
    books,
  };
}

/**
 * Merge any pre-existing duplicate opening layers into a single layer per
 * material/warehouse. Idempotent.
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
      { $set: { receivedQty: g.receivedQty, remainingQty: g.remainingQty, unitCost, currency: 'UZS' } },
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
        currency: 'UZS',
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
  CURRENCIES,
  normalizeCurrency,
  addLayer,
  ensureOpeningLayer,
  consumeFIFO,
  revertConsumption,
  recalcStockCost,
  repriceLayers,
  dedupeOpeningLayers,
  backfillOpeningLayers,
};
