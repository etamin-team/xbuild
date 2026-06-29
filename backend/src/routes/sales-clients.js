const express = require('express');
const { authenticate } = require('../middleware/auth');
const Client = require('../models/sales-department/SalesClient');
const Sale = require('../models/sales-department/DepartmentSale');
const { createClientsRouter } = require('../services/clients/createClientsRouter');

const router = express.Router();
router.use(authenticate);
router.use(createClientsRouter({
  Client,
  Sale,
  clientLookupCollection: 'salesclients',
  salesDept: true,
}));

module.exports = router;
