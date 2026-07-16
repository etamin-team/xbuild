const Notification = require('../models/Notification');
const User = require('../models/User');

function actorName(user) {
  return [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() || 'Фойдаланувчи';
}

/**
 * Notify storekeepers/admins when usta submits a material request.
 */
async function notifyMaterialRequestCreated({ tenantId, actor, request, materialNames }) {
  const users = await User.find({
    tenantId,
    isActive: true,
    role: { $in: ['admin', 'super_admin', 'storekeeper'] },
  }).select('_id');
  if (!users.length) return;

  const who = actorName(actor);
  const names = (materialNames || []).slice(0, 3).join(', ');
  const more = (materialNames || []).length > 3 ? ` (+${materialNames.length - 3})` : '';
  const message = `${who} материал сўради: ${names}${more}. Блок/қават: ${request.floorLabel || request.floor}.`;

  await Notification.insertMany(users.map((u) => ({
    tenantId,
    userId: u._id,
    actorUserId: actor._id,
    type: 'material_request',
    title: 'Янги материал заявкаси',
    message,
    severity: 'info',
    link: '/ombor/requests',
    data: {
      requestId: request._id,
      status: request.status,
      itemCount: (request.items || []).length,
    },
  })));
}

async function notifyMaterialRequestStatus({ tenantId, actor, request, statusLabel }) {
  if (!request.requestedBy) return;
  const who = actorName(actor);
  await Notification.create({
    tenantId,
    userId: request.requestedBy._id || request.requestedBy,
    actorUserId: actor._id,
    type: 'material_request',
    title: `Заявка ${statusLabel}`,
    message: `${who} сизнинг заявкаингизни ${statusLabel}.`,
    severity: statusLabel === 'рад этилди' ? 'warning' : 'success',
    link: '/usta/requests',
    data: { requestId: request._id, status: request.status },
  });
}

module.exports = {
  notifyMaterialRequestCreated,
  notifyMaterialRequestStatus,
};
