const mongoose = require('mongoose');

const tenantSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true, lowercase: true },
  logo: { type: String },
  address: { type: String },
  phone: { type: String },
  email: { type: String },
  website: { type: String },
  industry: {
    type: String,
    enum: ['construction', 'warehouse', 'mixed'],
    default: 'construction'
  },
  settings: {
    currency: { type: String, default: 'UZS' },
    language: { type: String, default: 'uz' },
    timezone: { type: String, default: 'Asia/Tashkent' },
    dateFormat: { type: String, default: 'DD.MM.YYYY' },
    fiscalYearStart: { type: Number, default: 1 },
    /** When true, storekeepers (omborchi) may edit material / supplier catalog prices. */
    allowStorekeeperPriceEdit: { type: Boolean, default: false },
  },
  subscription: {
    plan: { type: String, enum: ['trial', 'starter', 'warehouse_pro', 'professional', 'enterprise', 'sales_pro'], default: 'trial' },
    modules: [{ type: String, enum: ['construction', 'warehouse', 'crm', 'finance', 'equipment', 'hrm', 'ai', 'cash', 'sales_department', 'buxgalteriya'] }],
    trialEndsAt: { type: Date },
    currentPeriodStart: { type: Date },
    currentPeriodEnd: { type: Date },
    status: { type: String, enum: ['active', 'suspended', 'cancelled', 'trial'], default: 'trial' },
    limits: {
      projects: { type: Number, default: 2 },
      users: { type: Number, default: 5 },
      warehouses: { type: Number, default: 1 },
      skus: { type: Number, default: 100 }
    }
  },
  isActive: { type: Boolean, default: true },
  balance: { type: Number, default: 0 },
  notes: { type: String },
}, { timestamps: true });

module.exports = mongoose.model('Tenant', tenantSchema);
