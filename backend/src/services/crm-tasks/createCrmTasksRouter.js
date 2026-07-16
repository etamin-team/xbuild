const express = require('express');
const { success, created, paginated, notFound, error } = require('../../utils/response');
const { optionalObjectId } = require('../../utils/objectIds');

/**
 * Shared CRM tasks router for CRM and Sales Department modules.
 *
 * @param {object} options
 * @param {import('mongoose').Model} options.TaskModel
 * @param {boolean} [options.useAuthenticate=false]
 * @param {(req: object, filter: object, query: { assignedTo?: string }) => Promise<void>|void} [options.applyListFilter]
 * @param {(req: object, filter: object) => Promise<void>|void} [options.applyTaskFilter]
 */
function createCrmTasksRouter({
  TaskModel,
  useAuthenticate = false,
  applyListFilter,
  applyTaskFilter,
}) {
  const router = express.Router();

  const { authenticate, authorize } = require('../../middleware/auth');
  const CRM_TASK_ROLES = ['admin', 'super_admin', 'sales_manager', 'accountant'];
  if (useAuthenticate) {
    router.use(authenticate);
  }
  router.use(authorize(...CRM_TASK_ROLES));

  const defaultListFilter = (req, filter, { assignedTo }) => {
    if (assignedTo) filter.assignedTo = assignedTo;
    else if (req.user.role === 'sales_manager') filter.assignedTo = req.user._id;
  };

  const defaultTaskFilter = (req, filter) => {
    if (req.user.role === 'sales_manager') filter.assignedTo = req.user._id;
  };

  router.get('/', async (req, res, next) => {
    try {
      const {
        page = 1, limit = 20,
        status, type, priority,
        clientId, assignedTo, dueDateFrom, dueDateTo,
      } = req.query;

      const filter = { tenantId: req.tenantId };
      if (status) filter.status = status;
      if (type) filter.type = type;
      if (priority) filter.priority = priority;
      if (clientId) filter.clientId = clientId;

      if (applyListFilter) {
        await applyListFilter(req, filter, { assignedTo });
      } else {
        defaultListFilter(req, filter, { assignedTo });
      }

      if (dueDateFrom || dueDateTo) {
        filter.dueDate = {};
        if (dueDateFrom) filter.dueDate.$gte = new Date(dueDateFrom);
        if (dueDateTo) { const e = new Date(dueDateTo); e.setHours(23, 59, 59, 999); filter.dueDate.$lte = e; }
      }

      const [data, total] = await Promise.all([
        TaskModel.find(filter)
          .populate('clientId', 'firstName lastName phone')
          .populate('saleId', 'contractNumber')
          .populate('assignedTo', 'firstName lastName')
          .populate('createdBy', 'firstName lastName')
          .sort({ dueDate: 1, priority: -1 })
          .skip((page - 1) * limit)
          .limit(Number(limit)),
        TaskModel.countDocuments(filter),
      ]);

      return paginated(res, data, total, page, limit);
    } catch (err) { next(err); }
  });

  router.get('/today', async (req, res, next) => {
    try {
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const end = new Date(start.getTime() + 86400000 - 1);

      const filter = {
        tenantId: req.tenantId,
        dueDate: { $gte: start, $lte: end },
        status: { $in: ['pending', 'in_progress'] },
      };

      if (applyTaskFilter) await applyTaskFilter(req, filter);
      else defaultTaskFilter(req, filter);

      const tasks = await TaskModel.find(filter)
        .populate('clientId', 'firstName lastName phone')
        .populate('assignedTo', 'firstName lastName')
        .sort({ priority: -1, dueDate: 1 });

      return success(res, tasks);
    } catch (err) { next(err); }
  });

  router.get('/overdue', async (req, res, next) => {
    try {
      const filter = {
        tenantId: req.tenantId,
        dueDate: { $lt: new Date() },
        status: { $in: ['pending', 'in_progress'] },
      };

      if (applyTaskFilter) await applyTaskFilter(req, filter);
      else defaultTaskFilter(req, filter);

      const tasks = await TaskModel.find(filter)
        .populate('clientId', 'firstName lastName phone')
        .populate('assignedTo', 'firstName lastName')
        .sort({ dueDate: 1 });

      return success(res, tasks);
    } catch (err) { next(err); }
  });

  router.post('/', async (req, res, next) => {
    try {
      const { clientId, saleId, type, title, description, dueDate, priority, assignedTo } = req.body;
      if (!clientId) return error(res, 'Мижоз танланмаган', 400);
      if (!optionalObjectId(clientId)) return error(res, 'Мижоз танланмаган', 400);
      if (!title) return error(res, 'Вазифа номи талаб қилинади', 400);
      if (!dueDate) return error(res, 'Сана талаб қилинади', 400);

      const task = await TaskModel.create({
        tenantId: req.tenantId,
        clientId,
        saleId: optionalObjectId(saleId),
        type: type || 'call',
        title,
        description: description || '',
        dueDate: new Date(dueDate),
        priority: priority || 'medium',
        assignedTo: optionalObjectId(assignedTo) || req.user._id,
        createdBy: req.user._id,
      });

      const populated = await task.populate([
        { path: 'clientId', select: 'firstName lastName phone' },
        { path: 'assignedTo', select: 'firstName lastName' },
      ]);

      return created(res, populated, 'Вазифа яратилди');
    } catch (err) { next(err); }
  });

  router.put('/:id', async (req, res, next) => {
    try {
      const { type, title, description, dueDate, priority, assignedTo, status, result } = req.body;
      const update = {};
      if (type) update.type = type;
      if (title) update.title = title;
      if (description !== undefined) update.description = description;
      if (dueDate) update.dueDate = new Date(dueDate);
      if (priority) update.priority = priority;
      if (assignedTo !== undefined) {
        const cleaned = optionalObjectId(assignedTo);
        if (cleaned) update.assignedTo = cleaned;
      }
      if (result !== undefined) update.result = result;

      if (status) {
        update.status = status;
        if (status === 'completed') {
          update.completedAt = new Date();
          update.completedBy = req.user._id;
        }
      }

      const task = await TaskModel.findOneAndUpdate(
        { _id: req.params.id, tenantId: req.tenantId },
        update,
        { new: true, runValidators: true },
      )
        .populate('clientId', 'firstName lastName phone')
        .populate('assignedTo', 'firstName lastName');

      if (!task) return notFound(res, 'Вазифа топилмади');
      return success(res, task, 'Вазифа янгиланди');
    } catch (err) { next(err); }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const task = await TaskModel.findOneAndDelete({ _id: req.params.id, tenantId: req.tenantId });
      if (!task) return notFound(res, 'Вазифа топилмади');
      return success(res, null, 'Вазифа ўчирилди');
    } catch (err) { next(err); }
  });

  return router;
}

module.exports = { createCrmTasksRouter };
