const mongoose = require('mongoose');
const Custody = require('../models/Custody');
const Stage = require('../models/Stage');
const StageExpense = require('../models/StageExpense');
const FloorSmeta = require('../models/FloorSmeta');
const { matchSmetaItems, itemLimitPct, DEFAULT_LIMIT_PCT } = require('./floorLimit');

const SMETA_QTY_CAP = DEFAULT_LIMIT_PCT / 100;
const LABOR_STEPS = new Set([0, 50, 100]);

function normalizeLaborPct(value) {
  const n = Number(value);
  return LABOR_STEPS.has(n) ? n : 0;
}

function projectIdOf(stage) {
  const raw = stage?.projectId;
  if (!raw) return '';
  if (typeof raw === 'object') return String(raw._id || raw.id || '');
  return String(raw);
}

function stageFloorKey(stage) {
  const n = stage?.floorNumber;
  if (n === null || n === undefined || n === '') return 'general';
  return String(Number(n));
}

function custodyFloorKey(row) {
  const n = row?.transferredToFloor;
  if (n === null || n === undefined || n === '') return 'general';
  return String(Number(n));
}

function asMaterialId(value) {
  if (!value) return '';
  if (typeof value === 'object') return String(value._id || value.id || '');
  return String(value);
}

function weightedPct(rows) {
  let weight = 0;
  let acc = 0;
  for (const row of rows) {
    const w = Number(row.amount) || 0;
    if (!(w > 0)) continue;
    weight += w;
    acc += w * (Number(row.pct) || 0);
  }
  if (!(weight > 0)) return null;
  return acc / weight;
}

function roundPct(value) {
  if (value == null || !Number.isFinite(value)) return null;
  return Math.round(value * 10) / 10;
}

function qtyMapsForStage(stage, rows) {
  const pid = projectIdOf(stage);
  const floor = stageFloorKey(stage);
  const transferred = {};
  const returned = {};
  const pendingReturn = {};
  for (const row of rows) {
    if (String(row.transferredToBlock) !== pid) continue;
    if (custodyFloorKey(row) !== floor) continue;
    const mid = asMaterialId(row.itemId);
    if (!mid) continue;
    const q = Number(row.quantity) || 0;
    if (row.closedReason === 'transferred') {
      transferred[mid] = (transferred[mid] || 0) + q;
    } else if (row.closedReason === 'site_returned') {
      if (row.confirmationStatus === 'pending') {
        pendingReturn[mid] = (pendingReturn[mid] || 0) + q;
      } else {
        returned[mid] = (returned[mid] || 0) + q;
      }
    }
  }
  return { transferred, returned, pendingReturn };
}

/** Sof used = QR transferred qty − accepted site returns. */
function computeStageProgress(stage, { custodyRows = [], usedByMaterial, expenseTotal = 0 } = {}) {
  const maps = Array.isArray(custodyRows) && custodyRows.length
    ? qtyMapsForStage(stage, custodyRows)
    : {
      transferred: usedByMaterial || {},
      returned: {},
      pendingReturn: {},
    };
  const items = Array.isArray(stage?.smetaItems) ? stage.smetaItems : [];
  const materialRows = [];
  const laborRows = [];

  for (const it of items) {
    const amount = Number(it.amount) || 0;
    if ((it.category || '') === 'materials') {
      const planQty = Number(it.qty) || 0;
      const mid = asMaterialId(it.materialId);
      const transferredQty = mid ? (Number(maps.transferred[mid]) || 0) : 0;
      const returnedQty = mid ? (Number(maps.returned[mid]) || 0) : 0;
      const pendingReturnQty = mid ? (Number(maps.pendingReturn[mid]) || 0) : 0;
      const used = Math.max(0, transferredQty - returnedQty);
      const pct = planQty > 0 ? (used / planQty) * 100 : 0;
      materialRows.push({
        itemId: it._id ? String(it._id) : '',
        materialId: mid,
        planQty,
        transferredQty,
        returnedQty,
        pendingReturnQty,
        usedQty: used,
        pct,
        amount,
        maxQty: planQty * SMETA_QTY_CAP,
        remainingQty: Math.max(0, planQty * SMETA_QTY_CAP - transferredQty),
        returnableQty: Math.max(0, used - pendingReturnQty),
      });
    }
    if ((it.category || '') === 'labor') {
      laborRows.push({
        itemId: it._id ? String(it._id) : '',
        amount,
        pct: normalizeLaborPct(it.laborPct),
      });
    }
  }

  const materialPlan = materialRows.reduce((s, r) => s + r.amount, 0);
  const laborPlan = laborRows.reduce((s, r) => s + r.amount, 0);
  const materialPct = weightedPct(materialRows);
  const laborPct = weightedPct(laborRows);

  let overallPct = null;
  if (materialPlan > 0 && laborPlan > 0) {
    overallPct = (
      materialPlan * (materialPct || 0) + laborPlan * (laborPct || 0)
    ) / (materialPlan + laborPlan);
  } else if (materialPlan > 0) {
    overallPct = materialPct || 0;
  } else if (laborPlan > 0) {
    overallPct = laborPct || 0;
  }

  const plannedMoney = items.reduce((s, it) => s + (Number(it.amount) || 0), 0)
    || Number(stage?.budget?.planned) || 0;
  const budgetPct = plannedMoney > 0 ? (Number(expenseTotal) || 0) / plannedMoney * 100 : null;

  return {
    materialPct: roundPct(materialPct),
    laborPct: roundPct(laborPct),
    overallPct: roundPct(overallPct),
    budgetPct: roundPct(budgetPct),
    materialPlan,
    laborPlan,
    materials: materialRows.map((r) => ({
      ...r,
      pct: roundPct(r.pct),
      remainingQty: Math.round(r.remainingQty * 1000) / 1000,
      maxQty: Math.round(r.maxQty * 1000) / 1000,
      returnableQty: Math.round(r.returnableQty * 1000) / 1000,
      transferredQty: Math.round(r.transferredQty * 1000) / 1000,
      returnedQty: Math.round(r.returnedQty * 1000) / 1000,
      pendingReturnQty: Math.round(r.pendingReturnQty * 1000) / 1000,
      usedQty: Math.round(r.usedQty * 1000) / 1000,
    })),
  };
}

function usedMapForStage(stage, transfers) {
  return qtyMapsForStage(stage, transfers).transferred;
}

async function loadProgressInputs(stages, tenantId) {
  const list = Array.isArray(stages) ? stages.filter(Boolean) : [];
  if (!list.length) return { transfers: [], expenseByStage: new Map() };

  const stageIds = list.map((s) => s._id).filter(Boolean);
  const projectIds = [...new Set(list.map(projectIdOf).filter(Boolean))]
    .map((id) => new mongoose.Types.ObjectId(String(id)));
  const tid = new mongoose.Types.ObjectId(String(tenantId));

  const [transfers, expenseAgg] = await Promise.all([
    projectIds.length
      ? Custody.find({
        tenantId: tid,
        itemType: 'material',
        status: 'closed',
        closedReason: { $in: ['transferred', 'site_returned'] },
        transferredToBlock: { $in: projectIds },
      }).select('itemId quantity transferredToBlock transferredToFloor closedReason confirmationStatus').lean()
      : [],
    stageIds.length
      ? StageExpense.aggregate([
        { $match: { tenantId: tid, stageId: { $in: stageIds } } },
        { $group: { _id: '$stageId', total: { $sum: '$amount' } } },
      ])
      : [],
  ]);

  const expenseByStage = new Map(expenseAgg.map((r) => [String(r._id), r.total || 0]));
  return { transfers, expenseByStage };
}

function attachProgressToStage(stage, transfers, expenseByStage) {
  const plain = typeof stage.toObject === 'function' ? stage.toObject() : { ...stage };
  const expenseTotal = expenseByStage.get(String(plain._id)) || 0;
  plain.smetaProgress = computeStageProgress(plain, { custodyRows: transfers, expenseTotal });
  return plain;
}

async function attachStagesProgress(stages, tenantId) {
  const { transfers, expenseByStage } = await loadProgressInputs(stages, tenantId);
  return stages.map((s) => attachProgressToStage(s, transfers, expenseByStage));
}

async function checkSmetaQtyCap({
  tenantId, projectId, floorNumber, materialId, addQty, user,
}) {
  if (user && ['admin', 'super_admin'].includes(user.role)) return null;
  if (!projectId || !materialId || !(addQty > 0)) return null;

  const floorFilter = (floorNumber === null || floorNumber === undefined || floorNumber === '')
    ? { $in: [null] }
    : Number(floorNumber);

  const stages = await Stage.find({
    tenantId,
    projectId,
    floorNumber: floorFilter,
    'smetaItems.materialId': materialId,
  }).select('smetaItems floorNumber projectId').lean();

  let planQty = 0;
  for (const st of stages) {
    for (const it of st.smetaItems || []) {
      if ((it.category || '') !== 'materials') continue;
      if (asMaterialId(it.materialId) !== String(materialId)) continue;
      planQty += Number(it.qty) || 0;
    }
  }
  if (!(planQty > 0)) return null;

  let materialName = '';
  for (const st of stages) {
    for (const it of st.smetaItems || []) {
      if (asMaterialId(it.materialId) !== String(materialId)) continue;
      materialName = it.description || it.name || '';
      break;
    }
    if (materialName) break;
  }

  const numericFloor = (floorNumber === null || floorNumber === undefined || floorNumber === '')
    ? null
    : Number(floorNumber);
  const floorSmeta = numericFloor == null
    ? null
    : await FloorSmeta.findOne({ tenantId, projectId, floorNumber: numericFloor }).select('items limitPct').lean();
  const matched = floorSmeta ? matchSmetaItems(floorSmeta, { materialId, materialName }) : [];
  const capPct = matched.length
    ? itemLimitPct(matched[0], floorSmeta?.limitPct || DEFAULT_LIMIT_PCT)
    : DEFAULT_LIMIT_PCT;
  const cap = capPct / 100;

  const used = (await Custody.aggregate([
    {
      $match: {
        tenantId: new mongoose.Types.ObjectId(String(tenantId)),
        itemType: 'material',
        status: 'closed',
        closedReason: 'transferred',
        itemId: new mongoose.Types.ObjectId(String(materialId)),
        transferredToBlock: new mongoose.Types.ObjectId(String(projectId)),
        transferredToFloor: (floorNumber === null || floorNumber === undefined || floorNumber === '')
          ? null
          : Number(floorNumber),
      },
    },
    { $group: { _id: null, qty: { $sum: '$quantity' } } },
  ]))[0]?.qty || 0;

  const maxQty = planQty * cap;
  const projected = used + addQty;
  if (projected <= maxQty + 1e-9) return null;

  const left = Math.max(0, Math.round((maxQty - used) * 1000) / 1000);
  return `Смета қатори лимити ${capPct}%: режа ${planQty}, максимум ${Math.round(maxQty * 1000) / 1000}, `
    + `жойда ${used}, қўшилмоқда ${addQty}. Қолган рухсат: ${left}.`;
}

async function siteReturnBalance({ tenantId, projectId, floorNumber, materialId }) {
  const floor = (floorNumber === null || floorNumber === undefined || floorNumber === '')
    ? null
    : Number(floorNumber);
  const matchBase = {
    tenantId: new mongoose.Types.ObjectId(String(tenantId)),
    itemType: 'material',
    status: 'closed',
    itemId: new mongoose.Types.ObjectId(String(materialId)),
    transferredToBlock: new mongoose.Types.ObjectId(String(projectId)),
    transferredToFloor: floor,
  };
  const [transferred, accepted, pending] = await Promise.all([
    Custody.aggregate([
      { $match: { ...matchBase, closedReason: 'transferred' } },
      { $group: { _id: null, qty: { $sum: '$quantity' } } },
    ]),
    Custody.aggregate([
      { $match: { ...matchBase, closedReason: 'site_returned', confirmationStatus: { $ne: 'pending' } } },
      { $group: { _id: null, qty: { $sum: '$quantity' } } },
    ]),
    Custody.aggregate([
      { $match: { ...matchBase, closedReason: 'site_returned', confirmationStatus: 'pending' } },
      { $group: { _id: null, qty: { $sum: '$quantity' } } },
    ]),
  ]);
  const t = transferred[0]?.qty || 0;
  const a = accepted[0]?.qty || 0;
  const p = pending[0]?.qty || 0;
  return {
    transferred: t,
    accepted: a,
    pending: p,
    returnable: Math.max(0, t - a - p),
  };
}

module.exports = {
  SMETA_QTY_CAP,
  normalizeLaborPct,
  computeStageProgress,
  attachStagesProgress,
  attachProgressToStage,
  loadProgressInputs,
  checkSmetaQtyCap,
  siteReturnBalance,
  qtyMapsForStage,
};
