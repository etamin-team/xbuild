/**
 * Optional database seed — run once on empty MongoDB.
 * Usage: node scripts/seed.js
 */
require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const Tenant = require('../src/models/Tenant');
const User = require('../src/models/User');

const DEMO = {
  companyName: 'Demo Qurilish MChJ',
  email: 'admin@demo.uz',
  password: '123456',
  firstName: 'Demo',
  lastName: 'Admin',
  phone: '998901234567',
};

async function seed() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/build-erp';
  await mongoose.connect(uri, { dbName: process.env.MONGODB_DB_NAME || 'build-erp' });

  const existing = await User.findOne({ email: DEMO.email.toLowerCase() });
  if (existing) {
    console.log(`Seed skipped: ${DEMO.email} already exists`);
    await mongoose.disconnect();
    return;
  }

  const slug = `demo-${Date.now()}`;
  const tenant = await Tenant.create({
    name: DEMO.companyName,
    slug,
    subscription: {
      plan: 'trial',
      modules: ['construction', 'warehouse', 'crm', 'finance', 'cash', 'hrm', 'sales_department'],
      status: 'trial',
      trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
    },
  });

  const passwordHash = await bcrypt.hash(DEMO.password, 12);
  await User.create({
    tenantId: tenant._id,
    email: DEMO.email,
    passwordHash,
    firstName: DEMO.firstName,
    lastName: DEMO.lastName,
    phone: DEMO.phone,
    role: 'admin',
  });

  console.log('Seed complete:');
  console.log(`  Email:    ${DEMO.email}`);
  console.log(`  Password: ${DEMO.password}`);
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
