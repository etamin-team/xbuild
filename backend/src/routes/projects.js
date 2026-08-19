const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/projects.controller');
const { authenticate, checkPermission } = require('../middleware/auth');

router.use(authenticate);
router.get('/', checkPermission('projects', 'view'), ctrl.getAll);
router.post('/', checkPermission('projects', 'create'), ctrl.create);
router.get('/:id', checkPermission('projects', 'view'), ctrl.getOne);
router.get('/:id/floor-occupancy', checkPermission('projects', 'view'), ctrl.getFloorOccupancy);
router.put('/:id', checkPermission('projects', 'edit'), ctrl.update);
router.delete('/:id', checkPermission('projects', 'delete'), ctrl.remove);
router.post('/:id/qr-code', checkPermission('projects', 'edit'), ctrl.ensureQrCode);
router.get('/:id/finance', checkPermission('finance', 'view'), ctrl.getFinance);

module.exports = router;
