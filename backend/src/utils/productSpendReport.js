const mongoose = require('mongoose');
const FloorSmeta = require('../models/FloorSmeta');
const Stage = require('../models/Stage');
const StageExpense = require('../models/StageExpense');
const Custody = require('../models/Custody');
const Project = require('../models/Project');
const { floorLabelFor } = require('./floors');
const { attachStagesProgress } = require('./stageProgress');
const { custodyRowCost } = require('./floorLimit');
const { MATERIAL_CARD_SELECT } = require('./smetaMaterialCard');

function asId(value) {
  if (!value) return '';
  if (typeof value === 'object') return String(value._id || value.id || '');
  return String(value);
}

function roundQty(n) {
  return Math.round((Number(n) || 0) * 1000) / 1000;
}

function roundMoney(n) {
  return Math.round(Number(n) || 0);
}

function productKey(materialId, name) {
  const id = asId(materialId);
  if (id) return `id:${id}`;
  return `name:${String(name || '').trim().toLowerCase()}`;
}

function materialName(it) {
  const mat = it?.materialId;
  if (mat && typeof mat === 'object' && mat.name) return mat.name;
  return String(it?.description || '').trim() || 'Маҳсулот';
}

function emptyProduct(partial = {}) {
  return {
    key: '',
    materialId: null,
    name: 'Маҳсулот',
    sku: '',
    unit: '',
    planQty: 0,
    planAmount: 0,
    usedQty: 0,
    spentAmount: 0,
    leftoverQty: 0,
    leftoverAmount: 0,
    pct: 0,
    unplanned: false,
    ...partial,
  };
}

function finishProduct(row) {
  const leftoverQty = roundQty(Math.max(0, (Number(row.planQty) || 0) - (Number(row.usedQty) || 0)));
  const leftoverAmount = roundMoney(Math.max(0, (Number(row.planAmount) || 0) - (Number(row.spentAmount) || 0)));
  const planAmount = Number(row.planAmount) || 0;
  const spentAmount = Number(row.spentAmount) || 0;
  const planQty = Number(row.planQty) || 0;
  const usedQty = Number(row.usedQty) || 0;
  const pct = planAmount > 0
    ? Math.round((spentAmount / planAmount) * 100)
    : (planQty > 0 ? Math.round((usedQty / planQty) * 100) : (spentAmount > 0 || usedQty > 0 ? 999 : 0));
  return {
    ...row,
    planQty: roundQty(row.planQty),
    planAmount: roundMoney(row.planAmount),
    usedQty: roundQty(row.usedQty),
    spentAmount: roundMoney(row.spentAmount),
    leftoverQty,
    leftoverAmount,
    pct,
    unplanned: !(planAmount > 0 || planQty > 0) && (spentAmount > 0 || usedQty > 0),
  };
}

function totalsOf(products) {
  return {
    planQty: roundQty(products.reduce((s, p) => s + (Number(p.planQty) || 0), 0)),
    planAmount: roundMoney(products.reduce((s, p) => s + (Number(p.planAmount) || 0), 0)),
    usedQty: roundQty(products.reduce((s, p) => s + (Number(p.usedQty) || 0), 0)),
    spentAmount: roundMoney(products.reduce((s, p) => s + (Number(p.spentAmount) || 0), 0)),
  };
}

function addPlan(map, it) {
  if ((it.category || 'materials') !== 'materials') return;
  const name = materialName(it);
  const key = productKey(it.materialId, name);
  const row = map.get(key) || emptyProduct({
    key,
    materialId: asId(it.materialId) || null,
    name,
    sku: (it.materialId && it.materialId.sku) || '',
    unit: it.unit || (it.materialId && it.materialId.unit) || '',
  });
  row.planQty += Number(it.qty) || 0;
  row.planAmount += Number(it.amount) || 0;
  if (!row.unit && it.unit) row.unit = it.unit;
  map.set(key, row);
}

function addActual(map, { materialId, name, sku, unit, qty, amount }) {
  const label = String(name || '').trim() || 'Маҳсулот';
  const key = productKey(materialId, label);
  const row = map.get(key) || emptyProduct({
    key,
    materialId: asId(materialId) || null,
    name: label,
    sku: sku || '',
    unit: unit || '',
  });
  row.usedQty += Number(qty) || 0;
  row.spentAmount += Number(amount) || 0;
  if (!row.unit && unit) row.unit = unit;
  if (!row.sku && sku) row.sku = sku;
  if (row.name === 'Маҳсулот' && label) row.name = label;
  map.set(key, row);
}

function custodyFloorMaps(custodies) {
  const byFloor = new Map();
  for (const c of custodies) {
    const floorKey = c.transferredToFloor == null || c.transferredToFloor === ''
      ? 'general'
      : String(Number(c.transferredToFloor));
    if (!byFloor.has(floorKey)) {
      byFloor.set(floorKey, { transferred: {}, returned: {}, cost: {}, snap: {} });
    }
    const bucket = byFloor.get(floorKey);
    const mid = asId(c.itemId);
    if (!mid) continue;
    const q = Number(c.quantity) || 0;
    const cost = custodyRowCost(c);
    if (c.closedReason === 'transferred') {
      bucket.transferred[mid] = (bucket.transferred[mid] || 0) + q;
      bucket.cost[mid] = (bucket.cost[mid] || 0) + cost;
    } else if (c.closedReason === 'site_returned' && c.confirmationStatus !== 'pending') {
      bucket.returned[mid] = (bucket.returned[mid] || 0) + q;
      bucket.cost[mid] = (bucket.cost[mid] || 0) - cost;
    }
    if (!bucket.snap[mid]) {
      bucket.snap[mid] = {
        name: c.materialSnapshot?.name || '',
        sku: c.materialSnapshot?.sku || '',
        unit: c.materialSnapshot?.unit || '',
      };
    }
  }
  return byFloor;
}

function applyCustody(map, bucket) {
  if (!bucket) return;
  const ids = new Set([
    ...Object.keys(bucket.transferred || {}),
    ...Object.keys(bucket.returned || {}),
  ]);
  for (const mid of ids) {
    const used = Math.max(0, (bucket.transferred[mid] || 0) - (bucket.returned[mid] || 0));
    const snap = bucket.snap[mid] || {};
    addActual(map, {
      materialId: mid,
      name: snap.name,
      sku: snap.sku,
      unit: snap.unit,
      qty: used,
      amount: Math.max(0, bucket.cost[mid] || 0),
    });
  }
}

function applyExpenses(map, expenses) {
  for (const e of expenses) {
    const mid = asId(e.materialId);
    if ((e.category || '') !== 'materials' && !mid) continue;
    if (mid) {
      const existing = map.get(`id:${mid}`);
      if (existing && ((Number(existing.usedQty) || 0) > 0 || (Number(existing.spentAmount) || 0) > 0)) {
        continue;
      }
    }
    addActual(map, {
      materialId: mid,
      name: e.description,
      unit: e.unit || '',
      qty: Number(e.qty) || 0,
      amount: Number(e.amount) || 0,
    });
  }
}

async function loadProject(tenantId, projectId) {
  return Project.findOne({ _id: projectId, tenantId })
    .select('name blockName floors basementFloors podvalFloors parkingFloors')
    .lean();
}

/**
 * Floor / block mahsulot otchyoti: smeta reja × ombor (custody) + material xarajat.
 */
async function buildFloorProductReport(tenantId, projectId, { floorNumber } = {}) {
  const tid = new mongoose.Types.ObjectId(String(tenantId));
  const pid = new mongoose.Types.ObjectId(String(projectId));
  const floorFilter = { tenantId: tid, projectId: pid };
  const floorNum = floorNumber == null || floorNumber === '' ? null : Number(floorNumber);
  const oneFloor = floorNum != null && Number.isFinite(floorNum);
  if (oneFloor) floorFilter.floorNumber = floorNum;

  const [project, floors, stages, custodies] = await Promise.all([
    loadProject(tenantId, projectId),
    FloorSmeta.find(floorFilter).populate('items.materialId', MATERIAL_CARD_SELECT).lean(),
    Stage.find({
      tenantId: tid,
      projectId: pid,
      ...(oneFloor ? { floorNumber: floorNum } : {}),
    }).select('_id floorNumber').lean(),
    Custody.find({
      tenantId: tid,
      itemType: 'material',
      status: 'closed',
      closedReason: { $in: ['transferred', 'site_returned'] },
      transferredToBlock: pid,
      ...(oneFloor ? { transferredToFloor: floorNum } : {}),
    }).select('itemId quantity transferredToFloor closedReason confirmationStatus materialSnapshot').lean(),
  ]);

  const stageIds = stages.map((s) => s._id);
  const expenses = stageIds.length
    ? await StageExpense.find({
      tenantId: tid,
      stageId: { $in: stageIds },
    }).select('amount qty unit materialId description category stageId').lean()
    : [];

  const expensesByFloor = new Map();
  const stageFloor = Object.fromEntries(stages.map((s) => [String(s._id), s.floorNumber]));
  for (const e of expenses) {
    const fn = stageFloor[String(e.stageId)];
    const key = fn == null || fn === '' ? 'general' : String(Number(fn));
    if (!expensesByFloor.has(key)) expensesByFloor.set(key, []);
    expensesByFloor.get(key).push(e);
  }

  const custodyByFloor = custodyFloorMaps(custodies);
  const floorDocs = [...floors];
  const seenFloors = new Set(floorDocs.map((f) => String(Number(f.floorNumber))));

  for (const key of [...custodyByFloor.keys(), ...expensesByFloor.keys()]) {
    if (key === 'general') continue;
    if (seenFloors.has(key)) continue;
    const n = Number(key);
    if (!Number.isFinite(n)) continue;
    floorDocs.push({ floorNumber: n, items: [], label: '' });
    seenFloors.add(key);
  }

  const floorRows = floorDocs
    .sort((a, b) => a.floorNumber - b.floorNumber)
    .map((floor) => {
      const map = new Map();
      (floor.items || []).forEach((it) => addPlan(map, it));
      const fk = String(Number(floor.floorNumber));
      applyCustody(map, custodyByFloor.get(fk));
      applyExpenses(map, expensesByFloor.get(fk) || []);
      const products = [...map.values()].map(finishProduct)
        .filter((p) => p.planAmount > 0 || p.spentAmount > 0 || p.usedQty > 0)
        .sort((a, b) => b.spentAmount - a.spentAmount || a.name.localeCompare(b.name, 'uz'));
      return {
        floorNumber: floor.floorNumber,
        label: floor.label || floorLabelFor(project, floor.floorNumber),
        products,
        totals: totalsOf(products),
      };
    });

  const generalMap = new Map();
  applyCustody(generalMap, custodyByFloor.get('general'));
  applyExpenses(generalMap, expensesByFloor.get('general') || []);
  const generalProducts = [...generalMap.values()].map(finishProduct)
    .filter((p) => p.spentAmount > 0 || p.usedQty > 0)
    .sort((a, b) => b.spentAmount - a.spentAmount || a.name.localeCompare(b.name, 'uz'));

  const allProducts = [
    ...floorRows.flatMap((f) => f.products),
    ...generalProducts,
  ];

  return {
    project: project
      ? { _id: project._id, name: project.name || project.blockName || '' }
      : null,
    floors: floorRows,
    general: {
      label: 'Умумий / қаватга боғланмаган',
      products: generalProducts,
      totals: totalsOf(generalProducts),
    },
    totals: totalsOf(allProducts),
  };
}

/**
 * Bosqich smeta mahsulotlari: reja qatori × QR ishlatilgan miqdor × xarajat puli.
 */
async function buildStageProductReport(tenantId, stage) {
  const [withProgress] = await attachStagesProgress([stage], tenantId);
  const expenses = await StageExpense.find({ tenantId, stageId: stage._id })
    .select('amount qty unit materialId description category smetaItemId')
    .lean();

  const progress = withProgress?.smetaProgress?.materials || [];
  const progressByItem = new Map(progress.map((m) => [String(m.itemId), m]));
  const claimed = new Set();
  const products = [];

  const takeExpenses = (it) => {
    const id = String(it._id);
    const mid = asId(it.materialId);
    const byItem = expenses.filter((e) => (
      !claimed.has(String(e._id)) && e.smetaItemId && String(e.smetaItemId) === id
    ));
    if (byItem.length) {
      byItem.forEach((e) => claimed.add(String(e._id)));
      return byItem;
    }
    if (!mid) return [];
    const byMat = expenses.filter((e) => (
      !claimed.has(String(e._id)) && asId(e.materialId) === mid && !e.smetaItemId
    ));
    byMat.forEach((e) => claimed.add(String(e._id)));
    return byMat;
  };

  for (const it of (stage.smetaItems || [])) {
    if ((it.category || '') !== 'materials') continue;
    const id = String(it._id);
    const mid = asId(it.materialId);
    const prog = progressByItem.get(id);
    const linked = takeExpenses(it);
    const linkedAmount = linked.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const linkedQty = linked.reduce((s, e) => s + (Number(e.qty) || 0), 0);
    const usedQty = prog?.usedQty != null ? Number(prog.usedQty) : linkedQty;
    products.push(finishProduct(emptyProduct({
      key: `item:${id}`,
      materialId: mid || null,
      name: materialName(it),
      sku: (it.materialId && it.materialId.sku) || '',
      unit: it.unit || (it.materialId && it.materialId.unit) || '',
      planQty: Number(it.qty) || 0,
      planAmount: Number(it.amount) || 0,
      usedQty,
      spentAmount: linkedAmount,
    })));
  }

  for (const e of expenses) {
    if (claimed.has(String(e._id))) continue;
    if ((e.category || '') !== 'materials' && !e.materialId) continue;
    products.push(finishProduct(emptyProduct({
      key: `exp:${e._id}`,
      materialId: asId(e.materialId) || null,
      name: e.description || 'Маҳсулот',
      unit: e.unit || '',
      usedQty: Number(e.qty) || 0,
      spentAmount: Number(e.amount) || 0,
    })));
  }

  const list = products.filter((p) => p.planAmount > 0 || p.spentAmount > 0 || p.usedQty > 0);
  return {
    stageId: String(stage._id),
    stageName: stage.name,
    floorNumber: stage.floorNumber ?? null,
    products: list,
    totals: totalsOf(list),
  };
}

module.exports = {
  buildFloorProductReport,
  buildStageProductReport,
};
