const BLOCK_SCOPED_ROLES = ['usta', 'quality_inspector', 'naryadchik'];

function assignedBlockIds(user) {
  return (user?.assignedBlocks || []).map((b) => String(b._id || b));
}

function isBlockScopedRole(role) {
  return BLOCK_SCOPED_ROLES.includes(role);
}

function canAccessBlock(user, projectId) {
  if (!user) return false;
  if (user.role === 'admin' || user.role === 'super_admin' || user.role === 'foreman') return true;
  if (!isBlockScopedRole(user.role)) return true;
  const id = (projectId && typeof projectId === 'object')
    ? String(projectId._id || projectId.id || '')
    : String(projectId || '');
  return assignedBlockIds(user).includes(id);
}

module.exports = { BLOCK_SCOPED_ROLES, assignedBlockIds, isBlockScopedRole, canAccessBlock };
