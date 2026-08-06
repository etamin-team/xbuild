const Notification = require('../models/Notification');
const User = require('../models/User');

const TYPE_MAP = {
  receipt: 'warehouse_receipt',
  issue: 'warehouse_issue',
  transfer: 'warehouse_transfer',
  writeoff: 'warehouse_writeoff',
  adjustment: 'warehouse_adjustment',
  supplier_return: 'warehouse_supplier_return',
  update: 'warehouse_update',
};

const TITLE_MAP = {
  receipt: 'Приход материала',
  issue: 'Расход материала',
  transfer: 'Перенос материала',
  writeoff: 'Списание материала',
  adjustment: 'Корректировка остатка',
  supplier_return: 'Возврат поставщику',
  update: 'Изменение склада',
};

function formatActorName(user) {
  return [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() || 'Unknown user';
}

function formatQuantity(quantity, unit) {
  return `${quantity} ${unit || 'ед.'}`.trim();
}

async function createWarehouseNotifications({
  tenantId,
  actor,
  warehouse,
  operation,
  materialName,
  quantity,
  unit,
  notes,
  targetWarehouse,
  movementId,
  materialId,
  reasonCode,
}) {
  const actorName = formatActorName(actor);
  const roleFilter = actor?.role === 'storekeeper' || actor?.role === 'foreman'
    ? { role: actor.role }
    : null;

  const audience = await User.find({
    tenantId,
    isActive: true,
    $or: [
      { role: { $in: ['admin', 'super_admin'] } },
      ...(roleFilter ? [roleFilter] : []),
      ...(warehouse?.manager ? [{ _id: warehouse.manager._id || warehouse.manager }] : []),
    ],
  }).select('_id');

  const uniqueUserIds = [...new Set(audience.map((user) => user._id.toString()))];
  if (!uniqueUserIds.length) return;

  const warehouseName = warehouse?.name || 'Warehouse';
  const targetName = targetWarehouse?.name ? ` -> ${targetWarehouse.name}` : '';
  const qtyText = quantity != null ? ` ${formatQuantity(quantity, unit)}` : '';
  const noteText = notes ? ` Note: ${notes}` : '';
  const reasonText = reasonCode ? ` Reason: ${reasonCode}.` : '';

  const message = `${actorName} (${actor?.role || 'user'}) performed ${(TITLE_MAP[operation] || 'Warehouse update').toLowerCase()} for "${materialName}"${qtyText} in ${warehouseName}${targetName}.${reasonText}${noteText}`.trim();

  await Notification.insertMany(uniqueUserIds.map((userId) => ({
    tenantId,
    userId,
    actorUserId: actor._id,
    warehouseId: warehouse?._id,
    type: TYPE_MAP[operation] || 'warehouse_update',
    title: TITLE_MAP[operation] || 'Warehouse update',
    message,
    severity: operation === 'writeoff' ? 'warning' : 'info',
    link: '/warehouse',
    data: {
      movementId,
      materialId,
      warehouseId: warehouse?._id,
      targetWarehouseId: targetWarehouse?._id,
      actorName,
      actorRole: actor?.role,
      operation,
      materialName,
      quantity,
      unit,
      reasonCode,
    },
  })));
}

/**
 * Notify when warehouse stock crosses at/below minStock after a decrease.
 * Fires only on the threshold crossing to avoid repeat spam while already critical.
 */
async function notifyMaterialCritical({
  tenantId,
  actor,
  warehouse,
  materialName,
  materialId,
  stockBefore,
  stockAfter,
  minStock,
  unit,
}) {
  const min = Number(minStock) || 0;
  if (min <= 0) return;

  const before = Number(stockBefore);
  const after = Number(stockAfter);
  if (!Number.isFinite(after) || after > min) return;
  if (Number.isFinite(before) && before <= min) return;

  const audience = await User.find({
    tenantId,
    isActive: true,
    role: { $in: ['admin', 'super_admin', 'storekeeper', 'supplier_head'] },
  }).select('_id');

  const uniqueUserIds = [...new Set(audience.map((user) => user._id.toString()))];
  if (!uniqueUserIds.length) return;

  const actorName = formatActorName(actor);
  const warehouseName = warehouse?.name || 'Омбор';
  const qtyText = formatQuantity(after, unit);
  const minText = formatQuantity(min, unit);

  await Notification.insertMany(uniqueUserIds.map((userId) => ({
    tenantId,
    userId,
    actorUserId: actor?._id,
    warehouseId: warehouse?._id,
    type: 'material_critical',
    title: 'Материал захираси критик',
    message: `"${materialName}" қолдиғи ${qtyText} (мин. ${minText}) — ${warehouseName}. ${actorName} амалиётидан кейин.`,
    severity: after <= 0 ? 'error' : 'warning',
    link: '/warehouse',
    data: {
      materialId,
      materialName,
      warehouseId: warehouse?._id,
      stockBefore: before,
      stockAfter: after,
      minStock: min,
      unit,
    },
  })));
}

module.exports = { createWarehouseNotifications, notifyMaterialCritical };
