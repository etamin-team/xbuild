const Project = require('../models/Project');
const Stage = require('../models/Stage');

async function calculateProjectActualBudget(projectId, tenantId) {
  const result = await Stage.aggregate([
    { $match: { tenantId, projectId } },
    {
      $group: {
        _id: '$projectId',
        totalActual: { $sum: '$budget.actual' },
        totalPlanned: { $sum: '$budget.planned' },
        stageCount: { $sum: 1 },
      },
    },
  ]);

  return {
    actual: result[0]?.totalActual || 0,
    planned: result[0]?.totalPlanned || 0,
    stageCount: result[0]?.stageCount || 0,
  };
}

async function syncProjectActualBudget(projectId, tenantId) {
  const totals = await calculateProjectActualBudget(projectId, tenantId);
  const project = await Project.findOne({ _id: projectId, tenantId }).select('budget');
  if (!project) return { actual: 0, planned: 0 };

  const nextPlanned = totals.planned > 0 ? totals.planned : (project.budget?.planned || 0);

  await Project.updateOne(
    { _id: projectId, tenantId },
    {
      $set: {
        'budget.actual': totals.actual,
        'budget.planned': nextPlanned,
      },
    }
  );

  return { actual: totals.actual, planned: nextPlanned };
}

async function mapProjectActualBudgets(projectIds, tenantId) {
  if (!projectIds.length) return new Map();

  const rows = await Stage.aggregate([
    { $match: { tenantId, projectId: { $in: projectIds } } },
    {
      $group: {
        _id: '$projectId',
        totalActual: { $sum: '$budget.actual' },
        totalPlanned: { $sum: '$budget.planned' },
      },
    },
  ]);

  return new Map(rows.map((row) => [
    String(row._id),
    {
      actual: row.totalActual || 0,
      planned: row.totalPlanned || 0,
    },
  ]));
}

module.exports = {
  calculateProjectActualBudget,
  syncProjectActualBudget,
  mapProjectActualBudgets,
};
