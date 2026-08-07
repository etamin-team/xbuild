const Material = require('../models/Material');
const WarehouseStock = require('../models/WarehouseStock');
const StockLayer = require('../models/StockLayer');
const StockMovement = require('../models/StockMovement');
const MaterialRequest = require('../models/MaterialRequest');
const Purchase = require('../models/Purchase');
const Inventory = require('../models/Inventory');
const Custody = require('../models/Custody');
const Supplier = require('../models/Supplier');
const StageExpense = require('../models/StageExpense');
const FloorSmeta = require('../models/FloorSmeta');
const Notification = require('../models/Notification');

/**
 * Permanently remove a material and every tenant-scoped record linked to it.
 * Irreversible — admin-only callers should confirm in the UI first.
 */
async function hardDeleteMaterial({ tenantId, materialId }) {
  const material = await Material.findOne({ _id: materialId, tenantId });
  if (!material) return null;

  const filter = { tenantId, materialId };

  await Promise.all([
    StockMovement.deleteMany(filter),
    StockLayer.deleteMany(filter),
    WarehouseStock.deleteMany(filter),
    StageExpense.deleteMany(filter),
    Custody.deleteMany({ tenantId, itemType: 'material', itemId: materialId }),
  ]);

  await MaterialRequest.updateMany(
    { tenantId, 'items.materialId': materialId },
    { $pull: { items: { materialId } } },
  );
  await MaterialRequest.deleteMany({ tenantId, items: { $size: 0 } });

  await Purchase.updateMany(
    { tenantId, 'items.materialId': materialId },
    { $pull: { items: { materialId } } },
  );
  await Purchase.deleteMany({ tenantId, items: { $size: 0 } });

  await Inventory.updateMany(
    { tenantId, 'items.materialId': materialId },
    { $pull: { items: { materialId } } },
  );
  await Inventory.deleteMany({ tenantId, items: { $size: 0 } });

  await Supplier.updateMany(
    { tenantId, 'materials.materialId': materialId },
    { $pull: { materials: { materialId } } },
  );

  const smetas = await FloorSmeta.find({ tenantId, 'items.materialId': materialId });
  await Promise.all(smetas.map(async (smeta) => {
    smeta.items = (smeta.items || []).filter(
      (item) => String(item.materialId || '') !== String(materialId),
    );
    smeta.totalAmount = smeta.items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    await smeta.save();
  }));

  // Notifications store materialId inside Mixed `data` (string or ObjectId).
  await Notification.deleteMany({
    tenantId,
    $or: [
      { 'data.materialId': materialId },
      { 'data.materialId': String(materialId) },
    ],
  });

  await Material.deleteOne({ _id: materialId, tenantId });

  return material;
}

module.exports = { hardDeleteMaterial };
