/**
 * Upsert demo tenants + role accounts for production/staging.
 *
 * Usage:
 *   node scripts/seed-demo-accounts.js
 *   node scripts/seed-demo-accounts.js --execute
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Tenant = require('../src/models/Tenant');
const User = require('../src/models/User');

const PASSWORD = 'admin123';
const SUPER_PASSWORD = 'super123';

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

const ACTIVE_SUBSCRIPTION = {
  plan: 'enterprise',
  modules: ALL_MODULES,
  status: 'active',
  currentPeriodStart: new Date(),
  currentPeriodEnd: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
  trialEndsAt: null,
  limits: { projects: 9999, users: 9999, warehouses: 9999, skus: 9999 },
};

const TENANTS = [
  {
    slug: 'demo',
    name: 'Demo Company',
    email: 'admin@demo.com',
    users: [
      { email: 'admin@demo.com', role: 'admin', firstName: 'Demo', lastName: 'Admin' },
      { email: 'supervisor@demo.com', role: 'supervisor', firstName: 'Demo', lastName: 'Supervisor' },
      { email: 'foreman@demo.com', role: 'foreman', firstName: 'Demo', lastName: 'Foreman' },
      { email: 'storekeeper@demo.com', role: 'storekeeper', firstName: 'Demo', lastName: 'Storekeeper' },
      { email: 'sales@demo.com', role: 'sales_manager', firstName: 'Demo', lastName: 'Sales' },
      { email: 'acc@demo.com', role: 'accountant', firstName: 'Demo', lastName: 'Accountant' },
    ],
  },
  {
    slug: 'alphastroy',
    name: 'AlphaStroy LLC',
    email: 'admin@alphastroy.uz',
    address: 'Самарқанд',
    users: [
      { email: 'admin@alphastroy.uz', role: 'admin', firstName: 'Alpha', lastName: 'Admin' },
      { email: 'foreman@alphastroy.uz', role: 'foreman', firstName: 'Alpha', lastName: 'Foreman' },
      { email: 'store@alphastroy.uz', role: 'storekeeper', firstName: 'Alpha', lastName: 'Storekeeper' },
      { email: 'sales@alphastroy.uz', role: 'sales_manager', firstName: 'Alpha', lastName: 'Sales' },
    ],
  },
  {
    slug: 'xbuild-platform',
    name: 'XBuild Platform',
    email: 'super@erp.com',
    users: [
      { email: 'super@erp.com', role: 'super_admin', firstName: 'Super', lastName: 'Admin', password: SUPER_PASSWORD },
    ],
  },
];

function parseArgs(argv) {
  return { execute: argv.includes('--execute') };
}

async function upsertTenant(def) {
  let tenant = await Tenant.findOne({ slug: def.slug });
  if (tenant) {
    tenant.name = def.name;
    tenant.email = def.email;
    if (def.address) tenant.address = def.address;
    tenant.subscription = { ...tenant.subscription?.toObject?.() || tenant.subscription, ...ACTIVE_SUBSCRIPTION };
    tenant.isActive = true;
    await tenant.save();
    return { tenant, created: false };
  }

  tenant = await Tenant.create({
    name: def.name,
    slug: def.slug,
    email: def.email,
    address: def.address,
    subscription: ACTIVE_SUBSCRIPTION,
    isActive: true,
  });
  return { tenant, created: true };
}

async function upsertUser(tenantId, spec, dryRun) {
  const email = spec.email.toLowerCase();
  const password = spec.password || PASSWORD;

  if (dryRun) {
    const exists = await User.findOne({ email });
    console.log(`  ${exists ? 'update' : 'create'} ${email} (${spec.role})`);
    return;
  }

  let user = await User.findOne({ email }).select('+passwordHash');
  if (user) {
    user.tenantId = tenantId;
    user.passwordHash = password;
    user.firstName = spec.firstName;
    user.lastName = spec.lastName;
    user.role = spec.role;
    user.isActive = true;
    await user.save();
    console.log(`  updated ${email} (${spec.role})`);
    return;
  }

  await User.create({
    tenantId,
    email,
    passwordHash: password,
    firstName: spec.firstName,
    lastName: spec.lastName,
    role: spec.role,
    isActive: true,
  });
  console.log(`  created ${email} (${spec.role})`);
}

async function main() {
  const { execute } = parseArgs(process.argv.slice(2));
  const dryRun = !execute;

  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27018/build-erp';
  await mongoose.connect(uri, { dbName: process.env.MONGODB_DB_NAME || 'build-erp' });

  console.log(`\n=== Seed demo accounts (${dryRun ? 'DRY RUN' : 'EXECUTE'}) ===\n`);

  for (const def of TENANTS) {
    console.log(`Tenant: ${def.name} (${def.slug})`);
    const { tenant, created } = dryRun
      ? { tenant: await Tenant.findOne({ slug: def.slug }), created: false }
      : await upsertTenant(def);
    if (dryRun && !tenant) console.log('  tenant: would create');
    else if (!dryRun) console.log(`  tenant: ${created ? 'created' : 'updated'} (${tenant._id})`);

    for (const userSpec of def.users) {
      await upsertUser(tenant?._id || new mongoose.Types.ObjectId(), userSpec, dryRun);
    }
    console.log('');
  }

  if (dryRun) {
    console.log('Dry run done. Re-run with --execute to apply.\n');
  } else {
    console.log('Done. All demo accounts ready.\n');
  }

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
