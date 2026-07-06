/**
 * Pull tenant data from production API (xbuild.uz) and import into local MongoDB.
 *
 * Usage:
 *   node scripts/pull-from-production.js
 *   node scripts/pull-from-production.js --execute
 *   node scripts/pull-from-production.js --execute --local-password=afsona123
 *
 * Env:
 *   PROD_API_URL=https://xbuild.uz/api/v1
 *   PROD_EMAIL=afsona@erp.com
 *   PROD_PASSWORD=afsona123
 *   MONGODB_URI=mongodb://127.0.0.1:27018/build-erp   (host)
 *   MONGODB_URI=mongodb://mongodb:27017/build-erp     (inside docker network)
 *
 * If host Mongo on :27018 fails on Windows, import via container:
 *   docker cp backend/data/production-dump/. xbuild-backend:/app/data/production-dump/
 *   docker exec -e MONGODB_URI=mongodb://mongodb:27017/build-erp xbuild-backend node scripts/pull-from-production.js --import-only
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const mongoose = require('mongoose');
const Tenant = require('../src/models/Tenant');
const User = require('../src/models/User');
const SalesProject = require('../src/models/sales-department/SalesProject');
const SalesApartment = require('../src/models/sales-department/SalesApartment');
const SalesClient = require('../src/models/sales-department/SalesClient');
const DepartmentSale = require('../src/models/sales-department/DepartmentSale');
const SalesPromoCode = require('../src/models/sales-department/SalesPromoCode');
const ContractTemplate = require('../src/models/sales-department/ContractTemplate');
const GeneratedContract = require('../src/models/sales-department/GeneratedContract');
const SalesClientTask = require('../src/models/sales-department/SalesClientTask');

const API_BASE = (process.env.PROD_API_URL || 'https://xbuild.uz/api/v1').replace(/\/$/, '');
const DUMP_DIR = path.join(__dirname, '../data/production-dump');

function parseArgs(argv) {
  const args = { execute: false, importOnly: false, localPassword: process.env.IMPORT_LOCAL_PASSWORD || 'afsona123' };
  for (const raw of argv) {
    if (raw === '--execute') args.execute = true;
    else if (raw === '--import-only') { args.importOnly = true; args.execute = true; }
    else if (raw.startsWith('--local-password=')) args.localPassword = raw.split('=')[1];
    else if (raw.startsWith('--email=')) args.email = raw.split('=')[1];
    else if (raw.startsWith('--password=')) args.password = raw.split('=')[1];
  }
  args.email = args.email || process.env.PROD_EMAIL || 'afsona@erp.com';
  args.password = args.password || process.env.PROD_PASSWORD || 'afsona123';
  return args;
}

function refId(value) {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (value._id) return value._id;
  return value;
}

function stripDoc(doc, refFields = []) {
  if (!doc || typeof doc !== 'object') return doc;
  const copy = JSON.parse(JSON.stringify(doc));
  for (const field of refFields) {
    if (copy[field]) copy[field] = refId(copy[field]);
  }
  delete copy.__v;
  return copy;
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function saveJson(name, data) {
  ensureDir(DUMP_DIR);
  const file = path.join(DUMP_DIR, `${name}.json`);
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
  return file;
}

async function login(email, password) {
  const res = await axios.post(`${API_BASE}/auth/login`, { email, password }, { timeout: 60000 });
  const payload = res.data?.data;
  if (!payload?.accessToken) throw new Error(res.data?.message || 'Login failed');
  return payload;
}

function apiClient(token) {
  return axios.create({
    baseURL: API_BASE,
    timeout: 120000,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
}

async function fetchPaginated(client, url, params = {}, pageSize = 100) {
  const raw = [];
  let page = 1;
  let total = Infinity;

  while (raw.length < total) {
    const res = await client.get(url, { params: { ...params, page, limit: pageSize } });
    const body = res.data || {};
    const chunk = Array.isArray(body.data) ? body.data : [];
    total = body.pagination?.total ?? chunk.length;
    raw.push(...chunk);
    if (!chunk.length || raw.length >= total) break;
    page += 1;
  }

  const seen = new Set();
  const items = [];
  for (const doc of raw) {
    const id = String(doc._id || doc.id || '');
    if (!id || seen.has(id)) continue;
    seen.add(id);
    items.push(doc);
  }
  if (raw.length !== items.length) {
    console.warn(`  Warning: ${raw.length - items.length} duplicate row(s) dropped from ${url} (pagination bug on server — redeploy backend with stable sort)`);
  }
  return items;
}

async function fetchOne(client, url) {
  const res = await client.get(url);
  return res.data?.data ?? null;
}

function normalizeApartment(doc) {
  const apt = stripDoc(doc, ['clientId', 'saleId', 'projectId', 'linkedUnitId', 'linkedBasementId', 'createdBy']);
  if (apt.linkedUnitId && typeof apt.linkedUnitId === 'object') apt.linkedUnitId = refId(apt.linkedUnitId);
  if (apt.linkedBasementId && typeof apt.linkedBasementId === 'object') apt.linkedBasementId = refId(apt.linkedBasementId);
  return apt;
}

function normalizeClient(doc) {
  return stripDoc(doc, ['assignedTo', 'createdBy']);
}

function normalizeProject(doc) {
  const p = stripDoc(doc, ['createdBy', 'parentId']);
  if (Array.isArray(p.responsibleUsers)) {
    p.responsibleUsers = p.responsibleUsers.map(refId).filter(Boolean);
  }
  return p;
}

function normalizeSale(doc) {
  const sale = stripDoc(doc, [
    'tenantId', 'projectId', 'apartmentId', 'clientId', 'salesManagerId',
    'promoCodeId', 'createdBy', 'cancelledBy',
  ]);
  if (Array.isArray(sale.paymentHistory)) {
    sale.paymentHistory = sale.paymentHistory.map((row) => stripDoc(row, ['createdBy']));
  }
  if (Array.isArray(sale.documents)) {
    sale.documents = sale.documents.map((row) => stripDoc(row, ['saleId']));
  }
  return sale;
}

function mergeById(into, rows) {
  for (const row of rows) {
    const id = String(row._id || row.id || '');
    if (id) into.set(id, row);
  }
}

async function fetchAllApartments(client, projects, salesList = []) {
  const byId = new Map();

  for (const project of projects) {
    const projectId = project._id || project.id;
    const rows = await fetchPaginated(
      client,
      '/sales-department/apartments',
      { projectId },
      5000,
    );
    mergeById(byId, rows);
  }

  mergeById(byId, await fetchPaginated(client, '/sales-department/apartments', {}, 5000));

  const stats = await fetchOne(client, '/sales-department/apartments/stats');
  const expected = stats?.total?.count;

  if (expected && byId.size < expected) {
    console.warn(`  Apartments: ${byId.size}/${expected} — fetching linked sale units...`);
    for (const sale of salesList) {
      const aid = refId(sale.apartmentId);
      if (!aid || byId.has(String(aid))) continue;
      const apt = await fetchOne(client, `/sales-department/apartments/${aid}`);
      if (apt) byId.set(String(aid), apt);
    }
  }

  if (expected && byId.size < expected) {
    console.warn(`  Apartments: still ${byId.size}/${expected} after sale links`);
  }

  return [...byId.values()];
}

async function pullAll(client) {
  console.log('Fetching production data...\n');

  const me = await fetchOne(client, '/users/me');
  const users = await fetchPaginated(client, '/users', {}, 50);
  const projects = await fetchPaginated(client, '/sales-department/projects', { limit: 200 }, 200);
  const salesList = await fetchPaginated(client, '/sales-department/sales', {}, 100);
  const apartments = await fetchAllApartments(client, projects, salesList);
  const clients = await fetchPaginated(client, '/sales-department/clients', {}, 100);
  const promoCodes = await fetchPaginated(client, '/sales-department/promo-codes', {}, 100);
  const tasks = await fetchPaginated(client, '/sales-department/crm-tasks', {}, 100);
  const templates = await fetchPaginated(client, '/sales-department/contracts/templates', {}, 100);

  console.log(`  Users:            ${users.length}`);
  console.log(`  Sales projects:   ${projects.length}`);
  console.log(`  Apartments:       ${apartments.length}`);
  console.log(`  Clients:          ${clients.length}`);
  console.log(`  Sales (list):     ${salesList.length}`);
  console.log(`  Promo codes:      ${promoCodes.length}`);
  console.log(`  CRM tasks:        ${tasks.length}`);
  console.log(`  Contract templates: ${templates.length}`);

  const sales = [];
  for (let i = 0; i < salesList.length; i += 1) {
    const id = salesList[i]._id;
    const detail = await fetchOne(client, `/sales-department/sales/${id}`);
    if (detail) sales.push(detail);
    if ((i + 1) % 5 === 0 || i === salesList.length - 1) {
      process.stdout.write(`\r  Sales (detail):   ${i + 1}/${salesList.length}`);
    }
  }
  console.log('');

  const generatedContracts = [];
  for (let i = 0; i < sales.length; i += 1) {
    const saleId = sales[i]._id;
    try {
      const res = await client.get(`/sales-department/contracts/by-sale/${saleId}`);
      const rows = Array.isArray(res.data?.data) ? res.data.data : [];
      generatedContracts.push(...rows);
    } catch {
      // no contracts for this sale
    }
  }
  console.log(`  Generated contracts: ${generatedContracts.length}\n`);

  const dump = {
    pulledAt: new Date().toISOString(),
    apiBase: API_BASE,
    me,
    users,
    projects: projects.map(normalizeProject),
    apartments: apartments.map(normalizeApartment),
    clients: clients.map(normalizeClient),
    sales: sales.map(normalizeSale),
    promoCodes: promoCodes.map((row) => stripDoc(row, ['createdBy', 'tenantId'])),
    tasks: tasks.map((row) => stripDoc(row, ['clientId', 'saleId', 'assignedTo', 'completedBy', 'createdBy'])),
    templates: templates.map((row) => stripDoc(row, ['createdBy', 'tenantId'])),
    generatedContracts: generatedContracts.map((row) => stripDoc(row, ['saleId', 'templateId', 'generatedBy', 'tenantId'])),
  };

  saveJson('manifest', {
    pulledAt: dump.pulledAt,
    apiBase: dump.apiBase,
    tenant: dump.me?.tenant,
    counts: {
      users: dump.users.length,
      projects: dump.projects.length,
      apartments: dump.apartments.length,
      clients: dump.clients.length,
      sales: dump.sales.length,
      promoCodes: dump.promoCodes.length,
      tasks: dump.tasks.length,
      templates: dump.templates.length,
      generatedContracts: dump.generatedContracts.length,
    },
  });
  saveJson('full-dump', dump);

  return dump;
}

function applyLocalDevSubscription(tenant) {
  const modules = tenant.subscription?.modules || [];
  tenant.subscription = {
    ...tenant.subscription,
    plan: tenant.subscription?.plan === 'trial' ? 'professional' : (tenant.subscription?.plan || 'professional'),
    status: 'active',
    modules,
    currentPeriodStart: new Date(),
    currentPeriodEnd: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    trialEndsAt: null,
    limits: {
      projects: 50,
      users: 50,
      warehouses: 10,
      skus: 10000,
    },
  };
  return tenant;
}

async function upsertMany(Model, docs, label) {
  if (!docs.length) return 0;
  const ops = docs.map((doc) => ({
    replaceOne: { filter: { _id: doc._id }, replacement: doc, upsert: true },
  }));
  const result = await Model.bulkWrite(ops, { ordered: false });
  const count = (result.upsertedCount || 0) + (result.modifiedCount || 0) + (result.matchedCount || 0);
  console.log(`  Imported ${label}: ${docs.length}`);
  return count;
}

async function importToLocal(dump, localPassword) {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27018/build-erp';
  await mongoose.connect(uri, {
    dbName: process.env.MONGODB_DB_NAME || 'build-erp',
    serverSelectionTimeoutMS: 15000,
    directConnection: true,
  });

  const tenant = applyLocalDevSubscription(stripDoc(dump.me.tenant));
  const tenantId = tenant._id;

  await Tenant.replaceOne({ _id: tenantId }, tenant, { upsert: true });
  console.log(`  Imported tenant: ${tenant.name}`);

  for (const rawUser of dump.users) {
    const userData = stripDoc(rawUser, ['tenantId', 'createdBy']);
    userData.tenantId = tenantId;
    userData.refreshTokens = [];

    let user = await User.findById(userData._id);
    if (user) {
      Object.assign(user, userData);
    } else {
      user = new User(userData);
    }
    user.passwordHash = localPassword;
    await user.save();
  }
  console.log(`  Imported users: ${dump.users.length} (local password set)`);

  const withTenant = (rows) => rows.map((row) => ({ ...row, tenantId }));

  await upsertMany(SalesProject, withTenant(dump.projects), 'sales projects');
  await upsertMany(SalesApartment, withTenant(dump.apartments), 'apartments');
  await upsertMany(SalesClient, withTenant(dump.clients), 'sales clients');
  await upsertMany(DepartmentSale, withTenant(dump.sales), 'department sales');
  await upsertMany(SalesPromoCode, dump.promoCodes, 'promo codes');
  await upsertMany(ContractTemplate, withTenant(dump.templates), 'contract templates');
  await upsertMany(GeneratedContract, withTenant(dump.generatedContracts), 'generated contracts');
  await upsertMany(SalesClientTask, withTenant(dump.tasks), 'crm tasks');

  await mongoose.disconnect();
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  console.log('\n=== Pull from production ===');
  console.log(`  API:   ${API_BASE}`);
  console.log(`  User:  ${args.email}`);
  console.log(`  Mode:  ${args.importOnly ? 'IMPORT ONLY' : args.execute ? 'PULL + IMPORT' : 'PULL ONLY (JSON dump)'}\n`);

  let dump;
  if (args.importOnly) {
    const file = path.join(DUMP_DIR, 'full-dump.json');
    if (!fs.existsSync(file)) throw new Error(`Dump not found: ${file}. Run pull first.`);
    dump = JSON.parse(fs.readFileSync(file, 'utf8'));
    console.log(`Loaded dump from ${file} (${dump.pulledAt})\n`);
  } else {
    const session = await login(args.email, args.password);
    const client = apiClient(session.accessToken);
    dump = await pullAll(client);
    console.log(`JSON saved to: ${DUMP_DIR}`);
  }

  if (!args.execute) {
    console.log('\nDry pull done. Import to local Docker Mongo with --execute\n');
    return;
  }

  console.log('\nImporting into local MongoDB...');
  await importToLocal(dump, args.localPassword);
  console.log('\nDone. Local login:');
  console.log(`  http://localhost:3020/login`);
  console.log(`  ${args.email} / ${args.localPassword}\n`);
}

main().catch((err) => {
  console.error('\nFailed:', err.response?.data || err.message || err);
  process.exit(1);
});
