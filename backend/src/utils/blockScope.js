const BLOCK_SCOPED_ROLES = ['usta', 'quality_inspector', 'naryadchik'];

function assignedBlockIds(user) {
  return (user?.assignedBlocks || []).map((b) => String(b._id || b));
}

function isBlockScopedRole(role) {
  return BLOCK_SCOPED_ROLES.includes(role);
}

function blockIdOf(projectId) {
  if (projectId && typeof projectId === 'object') {
    return String(projectId._id || projectId.id || '');
  }
  return String(projectId || '');
}

function isAssignedToBlock(user, projectId) {
  const id = blockIdOf(projectId);
  if (!id) return false;
  return assignedBlockIds(user).includes(id);
}

function canAccessBlock(user, projectId) {
  if (!user) return false;
  if (user.role === 'admin' || user.role === 'super_admin' || user.role === 'foreman') return true;
  if (!isBlockScopedRole(user.role)) return true;
  return isAssignedToBlock(user, projectId);
}

function inJournalPicker(user, projectId) {
  if (!user) return false;
  if (user.role === 'usta') return isAssignedToBlock(user, projectId);
  const ids = assignedBlockIds(user);
  if (!ids.length) return true;
  return isAssignedToBlock(user, projectId);
}

module.exports = {
  BLOCK_SCOPED_ROLES,
  assignedBlockIds,
  isBlockScopedRole,
  canAccessBlock,
  isAssignedToBlock,
  inJournalPicker,
  blockIdOf,
};
