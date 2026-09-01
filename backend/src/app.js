const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const path = require('path');
const rateLimit = require('express-rate-limit');
const { authenticate } = require('./middleware/auth');
const { checkSubscription } = require('./middleware/tenant');

const app = express();

// Required when behind nginx/Docker proxy (fixes rate-limit X-Forwarded-For errors)
if (process.env.TRUST_PROXY === 'true' || process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
}));

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  message: { success: false, message: 'Too many requests' }
});
app.use('/api/', limiter);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(compression());

if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

const salesDept = [authenticate, checkSubscription('sales_department')];
const crm = [authenticate, checkSubscription('crm')];
const cash = [authenticate, checkSubscription('cash')];

app.use('/api/v1/auth', require('./routes/auth'));
app.use('/api/v1/users', require('./routes/users'));
app.use('/api/v1/tenants', require('./routes/tenants'));
app.use('/api/v1/projects', require('./routes/projects'));
app.use('/api/v1/sales-department/projects', ...salesDept, require('./routes/sales-projects'));
app.use('/api/v1/stages', require('./routes/stages'));
app.use('/api/v1/work-journal', require('./routes/work-journal'));
app.use('/api/v1/stage-expenses', require('./routes/stage-expenses'));
app.use('/api/v1/materials', require('./routes/materials'));
app.use('/api/v1/warehouses', require('./routes/warehouses'));
app.use('/api/v1/apartments', ...crm, require('./routes/apartments'));
app.use('/api/v1/sales-department/apartments', ...salesDept, require('./routes/sales-apartments'));
app.use('/api/v1/clients', ...crm, require('./routes/clients'));
app.use('/api/v1/sales-department/clients', ...salesDept, require('./routes/sales-clients'));
app.use('/api/v1/sales', ...crm, require('./routes/sales'));
app.use('/api/v1/sales-department/sales', ...salesDept, require('./routes/department-sales'));
app.use('/api/v1/sales-department/contracts', ...salesDept, require('./routes/sales-contracts'));
app.use('/api/v1/sales-department/kpi', ...salesDept, require('./routes/sales-department-kpi'));
app.use('/api/v1/promo-codes', ...crm, require('./routes/promo-codes'));
app.use('/api/v1/sales-department/promo-codes', ...salesDept, require('./routes/sales-promo-codes'));
app.use('/api/v1/workers', require('./routes/workers'));
app.use('/api/v1/equipment', require('./routes/equipment'));
app.use('/api/v1/custody', require('./routes/custody'));
app.use('/api/v1/material-requests', require('./routes/material-requests'));
app.use('/api/v1/finance', require('./routes/finance'));
app.use('/api/v1/notifications', require('./routes/notifications'));
app.use('/api/v1/reports', require('./routes/reports'));
app.use('/api/v1/subscriptions', require('./routes/subscriptions'));
app.use('/api/v1/storage', require('./routes/storage'));
app.use('/api/v1/suppliers', require('./routes/suppliers'));
app.use('/api/v1/purchases', require('./routes/purchases'));
app.use('/api/v1/inventory', require('./routes/inventory'));
app.use('/api/v1/warehouse-analytics', require('./routes/warehouse-analytics'));
app.use('/api/v1/system-config',       require('./routes/system-config'));
app.use('/api/v1/super-admin',         require('./routes/super-admin'));
app.use('/api/v1/floor-smeta',         require('./routes/floor-smeta'));
app.use('/api/v1/cash-registers',    ...cash, require('./routes/cash-registers'));
app.use('/api/v1/cash-transactions', ...cash, require('./routes/cash-transactions'));
app.use('/api/v1/exchange-rates',    ...cash, require('./routes/exchange-rates'));
app.use('/api/v1/debts',             ...cash, require('./routes/debts'));
const buxgalteriya = [authenticate, checkSubscription('buxgalteriya')];
app.use('/api/v1/buxgalteriya/payroll',  ...buxgalteriya, require('./routes/buxgalteriya-payroll'));
app.use('/api/v1/buxgalteriya/cadence',  ...buxgalteriya, require('./routes/buxgalteriya-cadence'));
app.use('/api/v1/buxgalteriya/invoices', ...buxgalteriya, require('./routes/buxgalteriya-invoices'));
app.use('/api/v1/buxgalteriya/brigade-contracts', ...buxgalteriya, require('./routes/buxgalteriya-brigade-contracts'));
app.use('/api/v1/buxgalteriya',          ...buxgalteriya, require('./routes/buxgalteriya-overview'));
app.use('/api/v1/karzdorlar',        ...cash, require('./routes/karzdorlar'));
app.use('/api/v1/crm-tasks',         ...crm, require('./routes/crm-tasks'));
app.use('/api/v1/sales-department/crm-tasks', ...salesDept, require('./routes/sales-crm-tasks'));
app.use('/api/v1/hrm/analytics',       authenticate, checkSubscription('hrm'), require('./routes/hrm-analytics'));
app.use('/api/v1/hrm/departments',     authenticate, checkSubscription('hrm'), require('./routes/hrm-departments'));
app.use('/api/v1/hrm/employees',       authenticate, checkSubscription('hrm'), require('./routes/hrm-employees'));
app.use('/api/v1/hrm/attendance',      authenticate, checkSubscription('hrm'), require('./routes/hrm-attendance'));
app.use('/api/v1/hrm/leaves',          authenticate, checkSubscription('hrm'), require('./routes/hrm-leaves'));
app.use('/api/v1/hrm/payroll',         authenticate, checkSubscription('hrm'), require('./routes/hrm-payroll'));
app.use('/api/v1/hrm/vacancies',       authenticate, checkSubscription('hrm'), require('./routes/hrm-vacancies'));
app.use('/api/v1/hrm/candidates',      authenticate, checkSubscription('hrm'), require('./routes/hrm-candidates'));
app.use('/api/v1/hrm/performance',     authenticate, checkSubscription('hrm'), require('./routes/hrm-performance'));
app.use('/api/v1/hrm/documents',       authenticate, checkSubscription('hrm'), require('./routes/hrm-documents'));
app.use('/api/v1/hrm/sale-categories', authenticate, checkSubscription('hrm'), require('./routes/hrm-sale-categories'));
app.use('/api/v1/hrm/sales-records',   authenticate, checkSubscription('hrm'), require('./routes/hrm-sales-records'));
app.use('/api/v1/hrm/devices',         require('./routes/hrm-devices'));            // admin kiosk registry (self-auth)
app.use('/api/v1/hrm/scanner',         require('./routes/hrm-attendance-device'));  // Face ID terminal (device token)

app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` });
});

app.use((err, req, res, next) => {
  console.error(err.stack);
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    success: false,
    message: err.message || 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

// One-time startup backfill: generate QR codes for any existing blocks missing one
// (safe + idempotent — runs on every boot, generates only for blocks without qrCode)
const { backfillMissingQrCodes } = require('./controllers/projects.controller');
backfillMissingQrCodes();

// One-time startup backfill: create opening FIFO cost layers for any existing
// stock that predates layer tracking (safe + idempotent).
const { backfillOpeningLayers } = require('./services/costing');
backfillOpeningLayers();

module.exports = app;
