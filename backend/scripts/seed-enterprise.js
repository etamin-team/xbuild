/**
 * Create or refresh a premium Enterprise tenant + admin user.
 * Usage: node scripts/seed-enterprise.js
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Tenant = require('../src/models/Tenant');
const User = require('../src/models/User');

const PREMIUM = {
  companyName: 'XBuild Premium MChJ',
  slug: 'xbuild-premium',
  email: 'premium@xbuild.uz',
  password: 'Xbuild@2026',
  firstName: 'Premium',
  lastName: 'Admin',
  phone: '998901112233',
};

const ALL_MODULES = [
  'construction',
  'warehouse',
  'crm',
  'finance',
  'equipment',
  'hrm',
  'ai',
  'cash',
  'sales_department',
];

const ENTERPRISE_SUBSCRIPTION = {
  plan: 'enterprise',
  modules: ALL_MODULES,
  status: 'active',
  currentPeriodStart: new Date(),
  currentPeriodEnd: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
  trialEndsAt: undefined,
  limits: {
    projects: 9999,
    users: 9999,
    warehouses: 9999,
    skus: 9999,
  },
};

async function seedEnterprise() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27018/build-erp';
  await mongoose.connect(uri, { dbName: process.env.MONGODB_DB_NAME || 'build-erp' });

  let tenant = await Tenant.findOne({ slug: PREMIUM.slug });
  if (tenant) {
    tenant.name = PREMIUM.companyName;
    tenant.subscription = { ...tenant.subscription?.toObject?.() || tenant.subscription, ...ENTERPRISE_SUBSCRIPTION };
    tenant.isActive = true;
    await tenant.save();
    console.log('Updated existing tenant to Enterprise');
  } else {
    tenant = await Tenant.create({
      name: PREMIUM.companyName,
      slug: PREMIUM.slug,
      email: PREMIUM.email,
      phone: PREMIUM.phone,
      subscription: ENTERPRISE_SUBSCRIPTION,
      isActive: true,
    });
    console.log('Created new Enterprise tenant');
  }

  const email = PREMIUM.email.toLowerCase();

  let user = await User.findOne({ email }).select('+passwordHash');
  if (user) {
    user.tenantId = tenant._id;
    user.passwordHash = PREMIUM.password;
    user.firstName = PREMIUM.firstName;
    user.lastName = PREMIUM.lastName;
    user.phone = PREMIUM.phone;
    user.role = 'admin';
    user.isActive = true;
    await user.save();
    console.log('Updated existing admin user');
  } else {
    await User.create({
      tenantId: tenant._id,
      email,
      passwordHash: PREMIUM.password,
      firstName: PREMIUM.firstName,
      lastName: PREMIUM.lastName,
      phone: PREMIUM.phone,
      role: 'admin',
      isActive: true,
    });
    console.log('Created new admin user');
  }

  console.log('\n=== Enterprise account ready ===');
  console.log(`  Company:  ${PREMIUM.companyName}`);
  console.log(`  Plan:     enterprise (active, 1 year)`);
  console.log(`  Modules:  ${ALL_MODULES.join(', ')}`);
  console.log(`  Login:    http://localhost:3020/login`);
  console.log(`  Email:    ${PREMIUM.email}`);
  console.log(`  Password: ${PREMIUM.password}`);
  console.log('================================\n');

  await mongoose.disconnect();
}

seedEnterprise().catch((err) => {
  console.error(err);
  process.exit(1);
});
