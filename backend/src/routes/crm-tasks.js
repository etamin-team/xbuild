const ClientTask = require('../models/ClientTask');
const { createCrmTasksRouter } = require('../services/crm-tasks/createCrmTasksRouter');

module.exports = createCrmTasksRouter({ TaskModel: ClientTask });
