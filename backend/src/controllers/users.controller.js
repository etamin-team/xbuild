const User = require('../models/User');
const { success, created, paginated, error, notFound } = require('../utils/response');
const { syncUstaAssignedBlocks } = require('../services/syncUstaJournal');

function ustaBlockError(role, assignedBlocks) {
  if (role !== 'usta') return null;
  const ids = (assignedBlocks || []).filter(Boolean);
  if (!ids.length) return 'Устага камида 1 та блок бириктириш шарт';
  return null;
}

const getAll = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, role, search, isActive, onlyUstas } = req.query;
    const filter = { tenantId: req.tenantId };

    if (role) filter.role = role;
    if (onlyUstas === 'true') filter.role = 'usta';
    if (isActive !== undefined) filter.isActive = isActive === 'true';
    if (search) filter.$or = [
      { firstName: { $regex: search, $options: 'i' } },
      { lastName: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } }
    ];

    const [users, total] = await Promise.all([
      User.find(filter)
        .populate('assignedBlocks', 'name blockName qrCode')
        .sort({ createdAt: -1 }).skip((page - 1) * limit).limit(parseInt(limit)),
      User.countDocuments(filter)
    ]);

    return paginated(res, users, total, page, limit);
  } catch (err) { next(err); }
};

const getOne = async (req, res, next) => {
  try {
    const user = await User.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!user) return notFound(res);
    return success(res, user);
  } catch (err) { next(err); }
};

const create = async (req, res, next) => {
  try {
    const existingUser = await User.findOne({ email: req.body.email.toLowerCase() });
    if (existingUser) return error(res, 'Email already in use', 409);

    const blockMsg = ustaBlockError(req.body.role, req.body.assignedBlocks);
    if (blockMsg) return error(res, blockMsg, 400);

    const user = new User({ ...req.body, tenantId: req.tenantId, passwordHash: req.body.password, createdBy: req.user._id });
    await user.save();
    if (user.role === 'usta') {
      await syncUstaAssignedBlocks(req.tenantId, user._id, [], user.assignedBlocks);
    }

    return created(res, user, 'User created');
  } catch (err) { next(err); }
};

const update = async (req, res, next) => {
  try {
    const updateData = { ...req.body };
    if (updateData.password) {
      updateData.passwordHash = updateData.password;
      delete updateData.password;
    }

    const existing = await User.findOne({ _id: req.params.id, tenantId: req.tenantId })
      .select('role assignedBlocks isActive').lean();
    if (!existing) return notFound(res);

    if (updateData.assignedBlocks !== undefined || updateData.role === 'usta') {
      const role = updateData.role || existing.role;
      const assigned = updateData.assignedBlocks !== undefined
        ? updateData.assignedBlocks
        : existing.assignedBlocks;
      const blockMsg = ustaBlockError(role, assigned);
      if (blockMsg) return error(res, blockMsg, 400);
    }

    const user = await User.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      updateData,
      { new: true, runValidators: true }
    );
    if (!user) return notFound(res);
    if (existing.role === 'usta' || user.role === 'usta') {
      const wasActiveUsta = existing.role === 'usta' && existing.isActive !== false;
      const isActiveUsta = user.role === 'usta' && user.isActive !== false;
      const prev = wasActiveUsta ? existing.assignedBlocks : [];
      const next = isActiveUsta ? user.assignedBlocks : [];
      await syncUstaAssignedBlocks(req.tenantId, user._id, prev, next);
    }
    return success(res, user, 'User updated');
  } catch (err) { next(err); }
};

const remove = async (req, res, next) => {
  try {
    if (req.params.id === req.user._id.toString()) return error(res, 'Cannot delete yourself', 400);
    const user = await User.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { isActive: false },
      { new: true }
    );
    if (!user) return notFound(res);
    if (user.role === 'usta') {
      await syncUstaAssignedBlocks(req.tenantId, user._id, user.assignedBlocks, []);
    }
    return success(res, null, 'User deactivated');
  } catch (err) { next(err); }
};

const updatePermissions = async (req, res, next) => {
  try {
    const user = await User.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { customPermissions: req.body.permissions, role: req.body.role || undefined },
      { new: true }
    );
    if (!user) return notFound(res);
    return success(res, user, 'Permissions updated');
  } catch (err) { next(err); }
};

module.exports = { getAll, getOne, create, update, remove, updatePermissions };
