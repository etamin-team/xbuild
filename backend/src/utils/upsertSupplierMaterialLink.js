const Supplier = require('../models/Supplier');
const Material = require('../models/Material');
const { roundUnitCost } = require('./roundUnitCost');

/**
 * Attach a material to a supplier (if missing) and set THIS supplier's unit price.
 * Other suppliers keep their own prices. Catalog display is a mirror of the last write.
 */
async function upsertSupplierMaterialLink({
  tenantId,
  supplierId,
  materialId,
  unitPrice,
  currency = 'UZS',
  minStock,
  mirrorCatalog = true,
}) {
  const price = roundUnitCost(unitPrice, NaN);
  if (!Number.isFinite(price) || price < 0) {
    return { ok: false, message: 'Нарх нотўғри' };
  }

  const cur = currency === 'USD' ? 'USD' : 'UZS';
  const supplier = await Supplier.findOne({ _id: supplierId, tenantId, isActive: true });
  if (!supplier) return { ok: false, message: 'Етказиб берувчи топилмади' };

  const idStr = String(materialId);
  let row = (supplier.materials || []).find((m) => String(m.materialId) === idStr);
  const previousPrice = Number(row?.unitPrice) || 0;
  const previousCurrency = row?.currency === 'USD' ? 'USD' : 'UZS';
  const attached = !row;
  const nextMin = minStock == null || minStock === ''
    ? (row?.minStock ?? 0)
    : Number(minStock);
  const safeMin = Number.isFinite(nextMin) && nextMin >= 0 ? nextMin : 0;

  if (!row) {
    supplier.materials.push({
      materialId,
      unitPrice: price,
      currency: cur,
      minStock: safeMin,
    });
  } else {
    row.unitPrice = price;
    row.currency = cur;
    row.minStock = safeMin;
  }
  supplier.markModified('materials');
  await supplier.save();

  if (mirrorCatalog) {
    const priceChanged = attached || previousPrice !== price || previousCurrency !== cur;
    const update = {
      $set: {
        minStock: safeMin,
        ...(cur === 'USD'
          ? { lastPurchasePriceUSD: price, currentCostUSD: price }
          : { lastPurchasePrice: price, currentCost: price }),
      },
    };
    if (priceChanged && price > 0) {
      update.$push = {
        priceHistory: {
          price,
          date: new Date(),
          currency: cur,
          supplierId: supplier._id,
        },
      };
    }
    await Material.findOneAndUpdate(
      { _id: materialId, tenantId, isActive: true },
      update,
    );
  }

  return { ok: true, attached, previousPrice };
}

module.exports = { upsertSupplierMaterialLink };
