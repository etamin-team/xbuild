const express = require('express');
const { authenticate } = require('../middleware/auth');
const Client = require('../models/Client');
const Sale = require('../models/Sale');
const { createClientsRouter } = require('../services/clients/createClientsRouter');

const router = express.Router();
router.use(authenticate);
router.use(createClientsRouter({
  Client,
  Sale,
  clientLookupCollection: 'clients',
  salesDept: false,
}));

module.exports = router;
