const Notification = require('../models/Notification');
const User = require('../models/User');

const TYPE_MAP = {
  receipt: 'warehouse_receipt',
  issue: 'warehouse_issue',
  transfer: 'warehouse_transfer',
  writeoff: 'warehouse_writeoff',
  adjustment: 'warehouse_adjustment',
  update: 'warehouse_update',
};

const TITLE_MAP = {
  receipt: 'Приход материала',
  issue: 'Расход материала',
  transfer: 'Перенос материала',
  writeoff: 'Списание материала',
  adjustment: 'Корректировка остатка',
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

  const message = `${actorName} (${actor?.role || 'user'}) performed ${TITLE_MAP[operation].toLowerCase()} for "${materialName}"${qtyText} in ${warehouseName}${targetName}.${reasonText}${noteText}`.trim();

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

module.exports = { createWarehouseNotifications };
