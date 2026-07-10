/**
 * Inspect + add 'buxgalteriya' to a tenant's subscription.modules.
 *
 * Usage:
 *   node scripts/fix-buxgalteriya-modules.js              # dry run, lists tenants
 *   node scripts/fix-buxgalteriya-modules.js --execute    # apply to all tenants
 *   node scripts/fix-buxgalteriya-modules.js demo --execute
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Tenant = require('../src/models/Tenant');
const User = require('../src/models/User');

const MODULE = 'buxgalteriya';

async function findTenants(slug) {
  if (slug) return Tenant.find({ slug });
  return Tenant.find({});
}

async function main() {
  const args = process.argv.slice(2);
  const execute = args.includes('--execute');
  const slugArg = args.find(a => !a.startsWith('--'));

  await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB_NAME || 'build-erp' });

  const tenants = await findTenants(slugArg);
  if (!tenants.length) {
    console.log(slugArg ? `No tenant found with slug "${slugArg}".` : 'No tenants found.');
    await mongoose.disconnect();
    return;
  }

  console.log(`\n=== ${execute ? 'APPLY' : 'DRY RUN'} ===\n`);

  for (const tenant of tenants) {
    const sub = tenant.subscription || {};
    const modules = sub.modules || [];
    const hasModule = modules.includes(MODULE);

    console.log(`Tenant: ${tenant.name} (${tenant.slug})`);
    console.log(`  Plan:    ${sub.plan}`);
    console.log(`  Status:  ${sub.status}`);
    console.log(`  Modules: [${modules.join(', ') || '∅'}]`);
    console.log(`  ${MODULE}: ${hasModule ? '✓ present' : '✗ missing'}`);

    const users = await User.find({ tenantId: tenant._id, role: 'admin' })
      .select('email firstName lastName role')
      .lean();
    if (users.length) {
      console.log(`  Admins:  ${users.map(u => `${u.firstName} ${u.lastName} <${u.email}>`).join(', ')}`);
    }

    if (!hasModule && execute) {
      tenant.subscription = { ...sub.toObject?.() || sub, modules: [...modules, MODULE] };
      await tenant.save();
      console.log(`  → added '${MODULE}' to modules`);
    }
    console.log('');
  }

  if (!execute) console.log('Run with --execute to apply changes.\n');
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
