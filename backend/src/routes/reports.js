const express = require('express');
const router = express.Router();
const { authenticate, checkPermission } = require('../middleware/auth');
const Project = require('../models/Project');
const Stage = require('../models/Stage');
const Sale = require('../models/Sale');
const Material = require('../models/Material');
const Worker = require('../models/Worker');
const Apartment = require('../models/Apartment');
const { success } = require('../utils/response');
const { computeTotalDebt } = require('../utils/finance');
const { attachAggregatedStock } = require('../utils/materialStock');

router.use(authenticate);

router.get('/summary', checkPermission('reports', 'view'), async (req, res, next) => {
  try {
    const t = req.tenantId;
    const [projectTotal, projectActive, sales, workers, materialsRaw, apts] = await Promise.all([
      Project.countDocuments({ tenantId: t }),
      Project.countDocuments({ tenantId: t, status: 'in_progress' }),
      Sale.find({ tenantId: t, status: { $ne: 'cancelled' } }),
      Worker.countDocuments({ tenantId: t, isActive: true }),
      Material.find({ tenantId: t }),
      Apartment.find({ tenantId: t }),
    ]);

    const materials = await attachAggregatedStock(t, materialsRaw, { persist: false });
    const totalRevenue = sales.reduce((s, x) => s + (x.totalPrice || 0), 0);
    const totalPaid    = sales.reduce((s, x) => s + (x.paidAmount  || 0), 0);
    const warehouseValue = materials.reduce((s, m) => s + ((m.currentStock || 0) * (m.currentCost || 0)), 0);

    return success(res, {
      projects: { total: projectTotal, active: projectActive },
      finance:  { totalRevenue, totalPaid, totalDebt: computeTotalDebt(totalRevenue, totalPaid) },
      warehouse: { totalValue: warehouseValue, totalMaterials: materials.length },
      workers:  { total: workers },
      apartments: {
        total:     apts.length,
        available: apts.filter(a => a.status === 'available').length,
        reserved:  apts.filter(a => a.status === 'reserved').length,
        sold:      apts.filter(a => a.status === 'sold').length,
      },
    });
  } catch (err) { next(err); }
});

router.get('/stages-progress', checkPermission('reports', 'view'), async (req, res, next) => {
  try {
    const { projectId } = req.query;
    const filter = { tenantId: req.tenantId };
    if (projectId) filter.projectId = projectId;
    const stages = await Stage.find(filter).populate('projectId', 'name').sort({ order: 1 });
    return success(res, stages.map(s => ({
      name:     s.name,
      progress: s.progress || 0,
      status:   s.status,
      type:     s.type,
      project:  s.projectId?.name || '',
    })));
  } catch (err) { next(err); }
});

module.exports = router;
