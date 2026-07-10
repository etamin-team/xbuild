/**
 * Buxgalteriya module access middleware.
 * Restricts access to users in accounting roles.
 */
const ROLES = ['super_admin', 'admin', 'accountant'];
const WRITE_ROLES = ['super_admin', 'admin', 'accountant'];

const canReadBuxgalteriya = (role) => ROLES.includes(role);
const canWriteBuxgalteriya = (role) => WRITE_ROLES.includes(role);

const requireBuxgalteriyaRead = (req, res, next) => {
  if (req.user?.role === 'super_admin') return next();
  if (!canReadBuxgalteriya(req.user?.role)) {
    return res.status(403).json({ success: false, message: 'Buxgalteriya bo\'limiga ruxsat yo\'q' });
  }
  next();
};

const requireBuxgalteriyaWrite = (req, res, next) => {
  if (req.user?.role === 'super_admin') return next();
  if (!canWriteBuxgalteriya(req.user?.role)) {
    return res.status(403).json({ success: false, message: 'Buxgalteriya bo\'limida yozish uchun ruxsat yo\'q' });
  }
  next();
};

module.exports = {
  ROLES,
  WRITE_ROLES,
  canReadBuxgalteriya,
  canWriteBuxgalteriya,
  requireBuxgalteriyaRead,
  requireBuxgalteriyaWrite,
};
