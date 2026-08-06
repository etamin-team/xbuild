/**
 * Idempotent migration: stamp currency=UZS on legacy layers / movements /
 * priceHistory, and backfill WarehouseStock per-currency totals from layers.
 *
 * Usage:
 *   node scripts/migrate-dual-currency.js
 *   node scripts/migrate-dual-currency.js --execute
 */
require('dotenv').config();
const mongoose = require('mongoose');
const StockLayer = require('../src/models/StockLayer');
const StockMovement = require('../src/models/StockMovement');
const Material = require('../src/models/Material');
const WarehouseStock = require('../src/models/WarehouseStock');
const costing = require('../src/services/costing');

async function run() {
  const execute = process.argv.includes('--execute');
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27018/build-erp';
  await mongoose.connect(uri, { dbName: process.env.MONGODB_DB_NAME || 'build-erp' });

  console.log(`Mode: ${execute ? 'EXECUTE' : 'DRY RUN'}`);

  const layerMissing = await StockLayer.countDocuments({
    $or: [{ currency: { $exists: false } }, { currency: null }, { currency: '' }],
  });
  const movementMissing = await StockMovement.countDocuments({
    $or: [{ currency: { $exists: false } }, { currency: null }, { currency: '' }],
  });
  const materialsWithHistory = await Material.countDocuments({
    'priceHistory.0': { $exists: true },
  });

  console.log(`Layers missing currency: ${layerMissing}`);
  console.log(`Movements missing currency: ${movementMissing}`);
  console.log(`Materials with priceHistory: ${materialsWithHistory}`);

  if (!execute) {
    console.log('Dry-run done. Re-run with --execute to apply.');
    await mongoose.disconnect();
    return;
  }

  const layerRes = await StockLayer.updateMany(
    { $or: [{ currency: { $exists: false } }, { currency: null }, { currency: '' }] },
    { $set: { currency: 'UZS' } },
  );
  const movRes = await StockMovement.updateMany(
    { $or: [{ currency: { $exists: false } }, { currency: null }, { currency: '' }] },
    { $set: { currency: 'UZS' } },
  );

  // Stamp priceHistory entries without currency.
  const mats = await Material.find({ 'priceHistory.0': { $exists: true } })
    .select('priceHistory')
    .cursor();
  let historyFixed = 0;
  for await (const mat of mats) {
    let changed = false;
    for (const h of mat.priceHistory || []) {
      if (!h.currency) {
        h.currency = 'UZS';
        changed = true;
      }
    }
    if (changed) {
      mat.markModified('priceHistory');
      // eslint-disable-next-line no-await-in-loop
      await mat.save();
      historyFixed += 1;
    }
  }

  // Recalc all warehouse stocks that have layers.
  const stockKeys = await StockLayer.aggregate([
    { $group: { _id: { tenantId: '$tenantId', warehouseId: '$warehouseId', materialId: '$materialId' } } },
  ]);
  let recalc = 0;
  for (const row of stockKeys) {
    // eslint-disable-next-line no-await-in-loop
    await costing.recalcStockCost(row._id);
    recalc += 1;
  }

  // Legacy stocks with qty but no per-currency fields yet.
  await WarehouseStock.updateMany(
    { stockValueUZS: { $exists: false } },
    {
      $set: {
        currentCostUZS: 0,
        currentCostUSD: 0,
        stockValueUZS: 0,
        stockValueUSD: 0,
        lastPurchasePriceUZS: 0,
        lastPurchasePriceUSD: 0,
        qtyUZS: 0,
        qtyUSD: 0,
      },
    },
  );

  console.log(`Layers updated: ${layerRes.modifiedCount}`);
  console.log(`Movements updated: ${movRes.modifiedCount}`);
  console.log(`Materials priceHistory fixed: ${historyFixed}`);
  console.log(`WarehouseStock recalculated: ${recalc}`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
