/**
 * Inspect + add 'buxgalteriya' to tenants whose plan includes it.
 *
 * Usage:
 *   node scripts/fix-buxgalteriya-modules.js              # dry run
 *   node scripts/fix-buxgalteriya-modules.js --execute    # apply
 *   node scripts/fix-buxgalteriya-modules.js demo --execute
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Tenant = require('../src/models/Tenant');
const User = require('../src/models/User');
const { PLANS } = require('../src/config/plans');

const MODULE = 'buxgalteriya';

function planIncludesModule(plan) {
  return Array.isArray(PLANS[plan]?.modules) && PLANS[plan].modules.includes(MODULE);
}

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
  let added = 0;
  let skipped = 0;

  for (const tenant of tenants) {
    const sub = tenant.subscription || {};
    const modules = Array.isArray(sub.modules) ? [...sub.modules] : [];
    const hasModule = modules.includes(MODULE);
    const shouldHave = planIncludesModule(sub.plan);

    console.log(`Tenant: ${tenant.name} (${tenant.slug})`);
    console.log(`  Plan:    ${sub.plan}`);
    console.log(`  Status:  ${sub.status}`);
    console.log(`  Modules: [${modules.join(', ') || '∅'}]`);
    console.log(`  ${MODULE}: ${hasModule ? 'present' : 'missing'} | plan should include: ${shouldHave ? 'yes' : 'no'}`);

    const users = await User.find({ tenantId: tenant._id, role: 'admin' })
      .select('email firstName lastName role')
      .lean();
    if (users.length) {
      console.log(`  Admins:  ${users.map(u => `${u.firstName} ${u.lastName} <${u.email}>`).join(', ')}`);
    }

    if (!shouldHave) {
      skipped += 1;
      console.log('  → skip (plan does not include module)\n');
      continue;
    }

    if (!hasModule && execute) {
      tenant.subscription = { ...(sub.toObject?.() || sub), modules: [...modules, MODULE] };
      await tenant.save();
      added += 1;
      console.log(`  → added '${MODULE}' to modules\n`);
    } else if (!hasModule) {
      console.log(`  → would add '${MODULE}'\n`);
    } else {
      console.log('  → already ok\n');
    }
  }

  console.log(`Summary: added=${added}, skipped(plan)=${skipped}, tenants=${tenants.length}`);
  if (!execute) console.log('Run with --execute to apply changes.\n');
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
