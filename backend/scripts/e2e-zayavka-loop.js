#!/usr/bin/env node
/**
 * Live E2E: usta → zayavka → ombor fulfill → confirm → transfer
 *
 * Usage:
 *   1. Copy scripts/e2e.env.example → backend/.env.e2e and fill credentials
 *   2. Ensure API is running (local default PORT 5090)
 *   3. node scripts/e2e-zayavka-loop.js
 *
 * Env:
 *   E2E_BASE_URL   default http://localhost:5090/api/v1
 *   E2E_USTA_EMAIL / E2E_USTA_PASSWORD
 *   E2E_OMBOR_EMAIL / E2E_OMBOR_PASSWORD  (storekeeper|admin)
 *   E2E_MATERIAL_ID, E2E_WAREHOUSE_ID, E2E_BLOCK_ID, E2E_FLOOR (optional — auto-discovered)
 *   E2E_BLOCK_QR   optional qrCode for transfer (else uses block.qrCode from API)
 *
 * Exit codes: 0 ok, 1 failure, 2 skipped (missing env / no local API)
 */
const fs = require('fs');
const path = require('path');

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const text = fs.readFileSync(filePath, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq < 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

loadEnvFile(path.join(__dirname, '..', '.env.e2e'));
loadEnvFile(path.join(__dirname, 'e2e.env'));

const BASE = (process.env.E2E_BASE_URL || 'http://localhost:5090/api/v1').replace(/\/$/, '');
const steps = [];

function log(step, detail = '') {
  const line = detail ? `[E2E] ${step}: ${detail}` : `[E2E] ${step}`;
  console.log(line);
  steps.push(line);
}

function fail(msg, extra) {
  console.error(`[E2E] FAIL: ${msg}`);
  if (extra) console.error(extra);
  console.error('\n--- step log ---\n' + steps.join('\n'));
  process.exit(1);
}

function skip(msg) {
  console.warn(`[E2E] SKIP: ${msg}`);
  process.exit(2);
}

async function req(method, urlPath, { token, body, expectStatus } = {}) {
  const url = urlPath.startsWith('http') ? urlPath : `${BASE}${urlPath.startsWith('/') ? '' : '/'}${urlPath}`;
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let json = null;
  const text = await res.text();
  try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text }; }
  if (expectStatus != null && res.status !== expectStatus) {
    const err = new Error(`Expected ${expectStatus}, got ${res.status} ${method} ${urlPath}: ${json?.message || text}`);
    err.status = res.status;
    err.json = json;
    throw err;
  }
  return { status: res.status, json, ok: res.ok };
}

async function login(email, password, label) {
  const { json, status } = await req('POST', '/auth/login', { body: { email, password } });
  if (status !== 200 || !json?.data?.accessToken) {
    fail(`${label} login failed`, JSON.stringify(json));
  }
  log('login', `${label} ok (${json.data.user?.role})`);
  return {
    token: json.data.accessToken,
    user: json.data.user,
    tenant: json.data.tenant,
  };
}

function unwrapList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.data)) return data.data;
  return [];
}

async function main() {
  const ustaEmail = process.env.E2E_USTA_EMAIL;
  const ustaPass = process.env.E2E_USTA_PASSWORD;
  const omborEmail = process.env.E2E_OMBOR_EMAIL;
  const omborPass = process.env.E2E_OMBOR_PASSWORD;

  if (!ustaEmail || !ustaPass || !omborEmail || !omborPass) {
    skip(
      'Missing E2E_* credentials. Copy backend/scripts/e2e.env.example → backend/.env.e2e and fill usta + ombor logins.',
    );
  }

  // Health / reachability
  try {
    await fetch(BASE.replace(/\/api\/v1$/, '') + '/api/v1/auth/login', { method: 'OPTIONS' }).catch(() => null);
    const probe = await fetch(BASE + '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: '__probe__', password: 'x' }),
    });
    if (probe.status === 0) skip(`API unreachable at ${BASE}`);
    log('reachability', `${BASE} responded HTTP ${probe.status}`);
  } catch (e) {
    skip(`API unreachable at ${BASE}: ${e.message}`);
  }

  const usta = await login(ustaEmail, ustaPass, 'usta');
  if (usta.user.role !== 'usta') fail(`E2E_USTA must be role usta, got ${usta.user.role}`);

  const ombor = await login(omborEmail, omborPass, 'ombor');
  if (!['admin', 'super_admin', 'storekeeper'].includes(ombor.user.role)) {
    fail(`E2E_OMBOR must be admin/storekeeper, got ${ombor.user.role}`);
  }

  // Discover warehouse + stock material
  let warehouseId = process.env.E2E_WAREHOUSE_ID;
  let materialId = process.env.E2E_MATERIAL_ID;
  let blockId = process.env.E2E_BLOCK_ID;
  let floor = process.env.E2E_FLOOR != null && process.env.E2E_FLOOR !== ''
    ? Number(process.env.E2E_FLOOR)
    : 1;
  let blockQr = process.env.E2E_BLOCK_QR;

  if (!warehouseId || !materialId) {
    const whRes = await req('GET', '/warehouses?limit=50', { token: ombor.token, expectStatus: 200 });
    const warehouses = unwrapList(whRes.json?.data);
    if (!warehouses.length) fail('No warehouses found for ombor user');
    for (const wh of warehouses) {
      const stockRes = await req('GET', `/warehouses/${wh._id}/stock?limit=100`, { token: ombor.token });
      const stocks = unwrapList(stockRes.json?.data);
      const row = stocks.find((s) => Number(s.currentStock) >= 1 && (s.materialId?._id || s.materialId));
      if (row) {
        warehouseId = String(wh._id);
        materialId = String(row.materialId?._id || row.materialId);
        log('discover', `warehouse=${warehouseId} material=${materialId} stock=${row.currentStock}`);
        break;
      }
    }
  }
  if (!warehouseId || !materialId) fail('Could not find warehouse stock with qty >= 1');

  if (!blockId) {
    const assigned = usta.user.assignedBlocks || [];
    if (assigned.length) {
      blockId = String(assigned[0]._id || assigned[0]);
    } else {
      const proj = await req('GET', '/projects?blocks=true&limit=50', { token: usta.token, expectStatus: 200 });
      const blocks = unwrapList(proj.json?.data);
      if (!blocks.length) fail('No blocks for usta');
      blockId = String(blocks[0]._id);
      blockQr = blockQr || blocks[0].qrCode;
    }
    log('discover', `block=${blockId}`);
  }

  if (!blockQr) {
    const one = await req('GET', `/projects/${blockId}`, { token: ombor.token });
    blockQr = one.json?.data?.qrCode;
  }
  if (!blockQr) fail('Block has no qrCode — set E2E_BLOCK_QR');

  // Stock before
  const stockBeforeRes = await req('GET', `/warehouses/${warehouseId}/stock?limit=200`, { token: ombor.token, expectStatus: 200 });
  const stockBeforeRow = unwrapList(stockBeforeRes.json?.data)
    .find((s) => String(s.materialId?._id || s.materialId) === String(materialId));
  const stockBefore = Number(stockBeforeRow?.currentStock) || 0;
  const qty = Math.min(1, stockBefore);
  if (qty < 1) fail(`Insufficient stock before test (${stockBefore})`);

  // 1) Usta creates request
  const createRes = await req('POST', '/material-requests', {
    token: usta.token,
    body: {
      blockId,
      floor,
      notes: `E2E ${new Date().toISOString()}`,
      items: [{ materialId, quantity: qty }],
    },
    expectStatus: 201,
  });
  const requestId = createRes.json?.data?._id;
  if (!requestId) fail('No request id', JSON.stringify(createRes.json));
  log('create request', requestId);

  // Negative: unauthorized role cannot fulfill — already tested later with usta

  // 2) Ombor lists pending + fulfill
  const listRes = await req('GET', '/material-requests?status=pending', { token: ombor.token, expectStatus: 200 });
  const pending = unwrapList(listRes.json?.data);
  if (!pending.some((r) => String(r._id) === String(requestId))) {
    fail('Created request not in pending queue');
  }

  // Negative: usta cannot fulfill
  const ustaFulfill = await req('POST', `/material-requests/${requestId}/fulfill`, {
    token: usta.token,
    body: { warehouseId },
  });
  if (ustaFulfill.status !== 403) {
    fail(`Expected usta fulfill 403, got ${ustaFulfill.status}`);
  }
  log('negative', 'usta fulfill → 403');

  const fulfillRes = await req('POST', `/material-requests/${requestId}/fulfill`, {
    token: ombor.token,
    body: { warehouseId },
    expectStatus: 200,
  });
  const fulfillData = fulfillRes.json?.data || {};
  const batchCode = fulfillData.batchCode
    || fulfillData.request?.custodyBatchCode
    || fulfillData.custodyBatchCode;
  const custodyList = Array.isArray(fulfillData.items) ? fulfillData.items : [];
  log('fulfill', `batch=${batchCode || 'n/a'} items=${custodyList.length || fulfillData.count || 0}`);

  // Double-fulfill must fail
  const double = await req('POST', `/material-requests/${requestId}/fulfill`, {
    token: ombor.token,
    body: { warehouseId },
  });
  if (double.status < 400) fail(`Expected double-fulfill 4xx, got ${double.status}`);
  log('negative', `double fulfill → ${double.status}`);

  // 3) Assert custody pending + stock decremented
  const mineRes = await req('GET', '/custody/mine', { token: usta.token, expectStatus: 200 });
  const mine = unwrapList(mineRes.json?.data);
  const pendingRows = mine.filter((c) => c.confirmationStatus === 'pending' && c.itemType === 'material');
  if (!pendingRows.length) fail('No pending custody after fulfill');
  log('custody', `pending confirm count=${pendingRows.length}`);

  const stockAfterRes = await req('GET', `/warehouses/${warehouseId}/stock?limit=200`, { token: ombor.token, expectStatus: 200 });
  const stockAfterRow = unwrapList(stockAfterRes.json?.data)
    .find((s) => String(s.materialId?._id || s.materialId) === String(materialId));
  const stockAfter = Number(stockAfterRow?.currentStock) || 0;
  if (stockAfter !== stockBefore - qty) {
    fail(`Stock expected ${stockBefore - qty}, got ${stockAfter}`);
  }
  log('stock', `${stockBefore} → ${stockAfter}`);

  // 4) Transfer before confirm must fail
  const earlyTransfer = await req('POST', '/custody/transfer-to-block', {
    token: usta.token,
    body: { blockCode: blockQr, floor },
  });
  if (earlyTransfer.status < 400 && (earlyTransfer.json?.data?.transferred?.length || 0) > 0) {
    fail('Transfer succeeded before confirm — should be blocked');
  }
  log('negative', `transfer before confirm → status ${earlyTransfer.status} msg=${earlyTransfer.json?.message || ''}`);

  // 5) Confirm (batch preferred)
  if (batchCode) {
    await req('POST', '/custody/confirm-batch', {
      token: usta.token,
      body: { batchCode },
      expectStatus: 200,
    });
    log('confirm-batch', batchCode);
  } else {
    for (const row of pendingRows) {
      await req('POST', `/custody/${row._id}/confirm`, {
        token: usta.token,
        body: {},
        expectStatus: 200,
      });
    }
    log('confirm', `${pendingRows.length} rows`);
  }

  // 6) Transfer after confirm
  const transferRes = await req('POST', '/custody/transfer-to-block', {
    token: usta.token,
    body: { blockCode: blockQr, floor },
    expectStatus: 200,
  });
  const transferred = transferRes.json?.data?.transferred || transferRes.json?.data || [];
  const transferredCount = Array.isArray(transferred) ? transferred.length : (transferRes.json?.data?.count || 0);
  log('transfer', `ok transferred≈${transferredCount}`);

  console.log('\n[E2E] PASS — usta→zayavka→fulfill→confirm→transfer');
  console.log(steps.join('\n'));
  process.exit(0);
}

main().catch((err) => {
  fail(err.message, err.json ? JSON.stringify(err.json) : err.stack);
});
