const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const DepartmentSale = require('../models/sales-department/DepartmentSale');
const User = require('../models/User');
const { success, error } = require('../utils/response');

router.use(authenticate);
router.use(authorize('admin', 'super_admin', 'sales_manager', 'accountant'));

router.get('/', async (req, res, next) => {
  try {
    const { startDate, endDate, projectId } = req.query;

    const filter = {
      tenantId: req.tenantId,
      status: { $ne: 'cancelled' }
    };

    if (projectId) filter.projectId = projectId;

    if (startDate || endDate) {
      filter.saleDate = {};
      if (startDate) filter.saleDate.$gte = new Date(startDate);
      if (endDate) filter.saleDate.$lte = new Date(endDate);
    }

    const sales = await DepartmentSale.find(filter).populate('salesManagerId', 'firstName lastName role');

    let totalRevenue = 0;
    let totalCommissions = 0;
    const managerStats = {};
    const timelineData = {};

    sales.forEach(sale => {
      const amount = sale.totalPrice || 0;
      const commission = sale.commissionAmount || 0;
      totalRevenue += amount;
      totalCommissions += commission;

      const mId = sale.salesManagerId ? sale.salesManagerId._id.toString() : 'unassigned';
      const mName = sale.salesManagerId ? `${sale.salesManagerId.firstName} ${sale.salesManagerId.lastName}` : 'Tiktiktilmagan (No Manager)';

      if (!managerStats[mId]) {
        managerStats[mId] = {
          _id: mId,
          name: mName,
          salesCount: 0,
          revenue: 0,
          commission: 0
        };
      }
      managerStats[mId].salesCount += 1;
      managerStats[mId].revenue += amount;
      managerStats[mId].commission += commission;

      const dateKey = new Date(sale.saleDate || sale.createdAt).toISOString().split('T')[0];
      if (!timelineData[dateKey]) {
        timelineData[dateKey] = { date: dateKey, revenue: 0, count: 0 };
      }
      timelineData[dateKey].revenue += amount;
      timelineData[dateKey].count += 1;
    });

    const managersArray = Object.values(managerStats).sort((a, b) => b.revenue - a.revenue);
    const averageCheck = sales.length > 0 ? (totalRevenue / sales.length) : 0;

    const timelineArray = Object.values(timelineData).sort((a, b) => a.date.localeCompare(b.date));

    return success(res, {
      summary: {
        totalRevenue,
        totalSales: sales.length,
        totalCommissions,
        averageCheck,
        activeManagers: managersArray.length
      },
      managers: managersArray,
      timeline: timelineArray
    });

  } catch (err) {
    next(err);
  }
});

router.get('/:managerId', async (req, res, next) => {
  try {
    const { startDate, endDate, projectId } = req.query;
    const { managerId } = req.params;

    const filter = {
      tenantId: req.tenantId,
      status: { $ne: 'cancelled' },
      salesManagerId: managerId === 'unassigned' ? null : managerId
    };

    if (projectId) filter.projectId = projectId;

    if (startDate || endDate) {
      filter.saleDate = {};
      if (startDate) filter.saleDate.$gte = new Date(startDate);
      if (endDate) filter.saleDate.$lte = new Date(endDate);
    }

    const sales = await DepartmentSale.find(filter)
      .populate('apartmentId', 'number floor')
      .populate('clientId', 'firstName lastName phone')
      .populate('projectId', 'name')
      .sort({ saleDate: -1, createdAt: -1 });

    return success(res, sales);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
