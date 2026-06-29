const User = require('../models/User');
const SalesClientTask = require('../models/sales-department/SalesClientTask');
const { createCrmTasksRouter } = require('../services/crm-tasks/createCrmTasksRouter');

const buildScopeFilter = async (req) => {
  if (req.user.role !== 'sales_manager') return null;
  const admins = await User.find({
    tenantId: req.tenantId,
    role: { $in: ['admin', 'super_admin'] },
  }).select('_id').lean();
  const allowedIds = [req.user._id, ...admins.map((u) => u._id)];
  return { assignedTo: { $in: allowedIds } };
};

module.exports = createCrmTasksRouter({
  TaskModel: SalesClientTask,
  applyListFilter: async (req, filter, { assignedTo }) => {
    const scope = await buildScopeFilter(req);
    if (scope) Object.assign(filter, scope);
    else if (assignedTo) filter.assignedTo = assignedTo;
  },
  applyTaskFilter: async (req, filter) => {
    const scope = await buildScopeFilter(req);
    if (scope) Object.assign(filter, scope);
  },
});
