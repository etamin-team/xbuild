/**
 * One-time cleanup: remove ALL Savdo bo'limi (sales-department) sales data for a tenant.
 * Keeps projects, apartments inventory, clients, users, CRM, warehouse, etc.
 *
 * Usage:
 *   node scripts/clear-sales-department-sales.js --tenant-email=afsona@erp.com
 *   node scripts/clear-sales-department-sales.js --tenant-email=afsona@erp.com --execute
 *
 * Options:
 *   --tenant-email=...   Admin user email (default: afsona@erp.com)
 *   --tenant-name=...    Or match tenant name (case-insensitive partial)
 *   --dry-run            Preview only (default)
 *   --execute            Actually delete / reset data
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Tenant = require('../src/models/Tenant');
const User = require('../src/models/User');
const DepartmentSale = require('../src/models/sales-department/DepartmentSale');
const SalesApartment = require('../src/models/sales-department/SalesApartment');
const SalesClient = require('../src/models/sales-department/SalesClient');
const SalesClientTask = require('../src/models/sales-department/SalesClientTask');
const GeneratedContract = require('../src/models/sales-department/GeneratedContract');
const SalesPromoCode = require('../src/models/sales-department/SalesPromoCode');

function parseArgs(argv) {
  const args = {
    tenantEmail: 'afsona@erp.com',
    tenantName: '',
    dryRun: true,
  };

  for (const raw of argv) {
    if (raw === '--execute') args.dryRun = false;
    else if (raw === '--dry-run') args.dryRun = true;
    else if (raw.startsWith('--tenant-email=')) args.tenantEmail = raw.split('=')[1].trim().toLowerCase();
    else if (raw.startsWith('--tenant-name=')) args.tenantName = raw.split('=')[1].trim();
  }

  return args;
}

async function resolveTenant({ tenantEmail, tenantName }) {
  if (tenantEmail) {
    const user = await User.findOne({ email: tenantEmail.toLowerCase() });
    if (!user) throw new Error(`User not found: ${tenantEmail}`);
    const tenant = await Tenant.findById(user.tenantId);
    if (!tenant) throw new Error(`Tenant not found for user: ${tenantEmail}`);
    return { tenant, user };
  }

  if (tenantName) {
    const tenant = await Tenant.findOne({ name: new RegExp(tenantName, 'i') });
    if (!tenant) throw new Error(`Tenant not found by name: ${tenantName}`);
    return { tenant, user: null };
  }

  throw new Error('Provide --tenant-email or --tenant-name');
}

async function clearSalesDepartmentSales() {
  const args = parseArgs(process.argv.slice(2));
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27018/build-erp';

  await mongoose.connect(uri, { dbName: process.env.MONGODB_DB_NAME || 'build-erp' });

  const { tenant, user } = await resolveTenant(args);
  const tenantId = tenant._id;

  console.log('\n=== Savdo bo\'limi sotuvlarini tozalash ===');
  console.log(`  Tenant:  ${tenant.name} (${tenant._id})`);
  if (user) console.log(`  Admin:   ${user.email}`);
  console.log(`  Mode:    ${args.dryRun ? 'DRY RUN (hech narsa o\'chirilmaydi)' : 'EXECUTE'}\n`);

  const sales = await DepartmentSale.find({ tenantId }).select('_id apartmentId clientId contractNumber status').lean();
  if (!sales.length) {
    console.log('Sotuvlar topilmadi — hech narsa qilinmaydi.');
    await mongoose.disconnect();
    return;
  }

  const saleIds = sales.map((s) => s._id);
  const apartmentIds = [...new Set(sales.map((s) => String(s.apartmentId)).filter(Boolean))];
  const clientIds = [...new Set(sales.map((s) => String(s.clientId)).filter(Boolean))];

  const [contracts, tasks, apartmentsToReset] = await Promise.all([
    GeneratedContract.countDocuments({ tenantId, saleId: { $in: saleIds } }),
    SalesClientTask.countDocuments({ tenantId, saleId: { $in: saleIds } }),
    SalesApartment.countDocuments({
      tenantId,
      $or: [
        { _id: { $in: apartmentIds } },
        { saleId: { $in: saleIds } },
      ],
    }),
  ]);

  const statusCounts = sales.reduce((acc, sale) => {
    acc[sale.status] = (acc[sale.status] || 0) + 1;
    return acc;
  }, {});

  console.log('Topildi:');
  console.log(`  Sotuvlar (DepartmentSale):     ${sales.length}`);
  console.log(`    status: ${JSON.stringify(statusCounts)}`);
  console.log(`  Shartnomalar (GeneratedContract): ${contracts}`);
  console.log(`  CRM vazifalar (SalesClientTask): ${tasks}`);
  console.log(`  Kvartiralar qayta ochiladi:       ${apartmentsToReset}`);
  console.log(`  Mijozlar (saqlandi, status yangilanadi): ${clientIds.length}`);
  console.log('');

  if (args.dryRun) {
    console.log('Dry-run tugadi. Haqiqiy tozalash uchun --execute qo\'shing.\n');
    await mongoose.disconnect();
    return;
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const contractDelete = await GeneratedContract.deleteMany(
      { tenantId, saleId: { $in: saleIds } },
      { session }
    );

    const taskDelete = await SalesClientTask.deleteMany(
      { tenantId, saleId: { $in: saleIds } },
      { session }
    );

    const apartmentUpdate = await SalesApartment.updateMany(
      {
        tenantId,
        $or: [
          { _id: { $in: apartmentIds } },
          { saleId: { $in: saleIds } },
        ],
      },
      {
        $set: {
          status: 'available',
          clientId: null,
          saleId: null,
          reservedUntil: null,
          saleHistory: [],
        },
      },
      { session }
    );

    const promoCodes = await SalesPromoCode.find({
      'usedBy.saleId': { $in: saleIds },
    }).session(session);

    let promoUpdates = 0;
    for (const promo of promoCodes) {
      const before = promo.usedBy.length;
      promo.usedBy = promo.usedBy.filter((entry) => !saleIds.some((id) => String(entry.saleId) === String(id)));
      const removed = before - promo.usedBy.length;
      if (removed > 0) {
        promo.usedCount = Math.max(0, (promo.usedCount || 0) - removed);
        await promo.save({ session });
        promoUpdates += 1;
      }
    }

    const saleDelete = await DepartmentSale.deleteMany({ tenantId }, { session });

    const clientsToReset = await SalesClient.find({
      tenantId,
      _id: { $in: clientIds },
      status: { $in: ['sold', 'reserved'] },
    }).session(session);

    let clientUpdates = 0;
    for (const client of clientsToReset) {
      const remainingSales = await DepartmentSale.countDocuments({
        tenantId,
        clientId: client._id,
      }).session(session);
      if (remainingSales === 0) {
        client.status = 'new';
        await client.save({ session });
        clientUpdates += 1;
      }
    }

    await session.commitTransaction();

    console.log('Bajarildi:');
    console.log(`  O'chirilgan sotuvlar:        ${saleDelete.deletedCount}`);
    console.log(`  O'chirilgan shartnomalar:    ${contractDelete.deletedCount}`);
    console.log(`  O'chirilgan vazifalar:       ${taskDelete.deletedCount}`);
    console.log(`  Yangilangan kvartiralar:     ${apartmentUpdate.modifiedCount}`);
    console.log(`  Yangilangan promo kodlar:    ${promoUpdates}`);
    console.log(`  Yangilangan mijozlar:        ${clientUpdates}`);
    console.log('\nSavdo bo\'limi → Sotuvlar bo\'sh bo\'lishi kerak. Kvartiralar "bo\'sh" holatda.\n');
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    session.endSession();
    await mongoose.disconnect();
  }
}

clearSalesDepartmentSales().catch((err) => {
  console.error(err);
  process.exit(1);
});
