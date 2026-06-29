const Notification = require('../models/Notification');
const User = require('../models/User');

function actorName(user) {
  return [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() || 'Unknown user';
}

function formatValue(value) {
  if (value === undefined || value === null || value === '') return '—';
  return String(value);
}

function buildChangeLines(previous, next) {
  const fields = [
    ['name', 'номи'],
    ['manufacturer', 'ишлаб чиқарувчи'],
    ['brand', 'марка'],
    ['category', 'категория'],
    ['unit', 'ўлчов'],
    ['minStock', 'мин. захира'],
    ['currentCost', 'нарх'],
    ['sku', 'SKU'],
  ];

  return fields
    .filter(([key]) => formatValue(previous?.[key]) !== formatValue(next?.[key]))
    .map(([key, label]) => `${label}: ${formatValue(previous?.[key])} -> ${formatValue(next?.[key])}`);
}

async function createMaterialNotifications({
  tenantId,
  actor,
  type,
  material,
  previous = null,
  next = null,
}) {
  const users = await User.find({
    tenantId,
    isActive: true,
    $or: [
      { role: { $in: ['admin', 'super_admin'] } },
      { _id: actor._id },
    ],
  }).select('_id');

  if (!users.length) return;

  const who = actorName(actor);
  const changeLines = type === 'material_update' ? buildChangeLines(previous, next) : [];
  const message = type === 'material_create'
    ? `${who} материал қўшди: "${material.name}". Ишлаб чиқарувчи: ${formatValue(material.manufacturer)}, марка: ${formatValue(material.brand)}.`
    : type === 'material_delete'
    ? `${who} материални нофаол қилди: "${material.name}".`
    : `${who} "${material.name}" материалини ўзгартирди. ${changeLines.join('; ')}`;

  const uniqueUsers = [...new Set(users.map((user) => user._id.toString()))];

  await Notification.insertMany(uniqueUsers.map((userId) => ({
    tenantId,
    userId,
    actorUserId: actor._id,
    type,
    title:
      type === 'material_create' ? 'Материал қўшилди' :
      type === 'material_delete' ? 'Материал ўчирилди' :
      'Материал ўзгартирилди',
    message,
    severity: type === 'material_delete' ? 'warning' : 'info',
    link: '/materials',
    data: {
      materialId: material._id,
      materialName: material.name,
      previous,
      next,
      changes: changeLines,
      actorName: who,
    },
  })));
}

module.exports = { createMaterialNotifications, buildChangeLines };
