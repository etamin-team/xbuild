const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  type: {
    type: String,
    enum: ['budget_exceeded', 'material_critical', 'payment_overdue', 'stage_delay', 'worker_alert', 'material_request', 'reservation_expired', 'supplier_delay', 'cashflow_alert', 'plan_underperform', 'system', 'warehouse_receipt', 'warehouse_issue', 'warehouse_transfer', 'warehouse_writeoff', 'warehouse_adjustment', 'warehouse_update', 'material_create', 'material_update', 'material_delete', 'admin_created', 'admin_updated', 'subscription_updated', 'balance_topup', 'promo_created', 'promo_used'],
    required: true
  },
  title: { type: String, required: true },
  message: { type: String, required: true },
  severity: { type: String, enum: ['info', 'warning', 'error', 'success'], default: 'info' },
  isRead: { type: Boolean, default: false },
  readAt: { type: Date },
  link: { type: String },
  actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  warehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse' },
  data: { type: mongoose.Schema.Types.Mixed },
  expiresAt: { type: Date }
}, { timestamps: true });

notificationSchema.index({ tenantId: 1, userId: 1, isRead: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
