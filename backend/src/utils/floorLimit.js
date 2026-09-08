const mongoose = require('mongoose');
const Stage = require('../models/Stage');
const StageExpense = require('../models/StageExpense');
const FloorSmeta = require('../models/FloorSmeta');
const Custody = require('../models/Custody');
const { floorLabel } = require('./floors');
const { getStageFloorBinding } = require('./stageFloorBinding');

// Shared floor-smeta overspend logic (used by floor-smeta + stage-expenses + custody).

const DEFAULT_LIMIT_PCT = 105;
const MIN_LIMIT_PCT = 100;
const MAX_LIMIT_PCT = 500;

function fmtSum(n) {
  return `${Math.round(n || 0).toLocaleString('ru-RU')} сўм`;
}

function normalizeLimitPct(raw, fallback = DEFAULT_LIMIT_PCT) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(MAX_LIMIT_PCT, Math.max(MIN_LIMIT_PCT, Math.round(n)));
}

function itemLimitPct(item, floorDefault = DEFAULT_LIMIT_PCT) {
  return normalizeLimitPct(item?.limitPct, floorDefault);
}

const DEFAULT_EXTRA_PCT = DEFAULT_LIMIT_PCT - 100;

function extraFromLimitPct(limitPct, fallbackExtra = DEFAULT_EXTRA_PCT) {
  const n = Number(limitPct);
  if (!Number.isFinite(n)) return Math.max(0, Number(fallbackExtra) || 0);
  return Math.max(0, Math.min(MAX_LIMIT_PCT - 100, Math.round(n - 100)));
}

function limitPctFromExtra(extra) {
  const n = Number(extra);
  if (!Number.isFinite(n) || n < 0) return DEFAULT_LIMIT_PCT;
  return normalizeLimitPct(100 + n);
}

function roundQty(n) {
  return Math.round((Number(n) || 0) * 1000) / 1000;
}

/**
 * Qty vs plan (100%) and extra band (capPct, stored as 105 = +5%).
 * ≤ plan: ok. ≤ cap: warning, still allowed. > cap: block unless admin.
 */
function qtyCapDecision({
  planQty, usedQty, addQty, capPct, isAdmin, name,
} = {}) {
  const plan = Number(planQty) || 0;
  const used = Number(usedQty) || 0;
  const add = Number(addQty) || 0;
  const pct = normalizeLimitPct(capPct, DEFAULT_LIMIT_PCT);
  const extra = extraFromLimitPct(pct);
  const label = name ? `«${name}»` : 'Материал';

  if (!(plan > 0) || !(add > 0)) return { ok: true };

  const next = used + add;
  const hard = plan * (pct / 100);
  const EPS = 1e-9;

  if (next <= plan + EPS) return { ok: true };

  const overPlan = `${label}: режа ${roundQty(plan)} дан ошди (жойда ${roundQty(used)} + ${roundQty(add)}).`;

  if (next <= hard + EPS) {
    return {
      ok: true,
      warning: `${overPlan} Материал берилади (запас +${extra}%).`,
    };
  }

  const left = roundQty(Math.max(0, hard - used));
  const maxTxt = roundQty(hard);
  if (isAdmin) {
    return {
      ok: true,
      warning: `${overPlan} Запас +${extra}% ҳам оширилди (макс ${maxTxt}). Админ сифатида берилди.`,
    };
  }

  return {
    ok: false,
    message: `${overPlan} Рухсат максимум ${maxTxt} (запас +${extra}%). Қолган: ${left}. Фақат админ бера олади.`,
  };
}

function normName(s) {
  return String(s || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function asItemMaterialId(value) {
  if (!value) return '';
  if (typeof value === 'object') return String(value._id || value.id || '');
  return String(value);
}

/** Match smeta lines to a material (by materialId, else description ≈ name). */
function matchSmetaItems(floor, { materialId, materialName } = {}) {
  const items = Array.isArray(floor?.items) ? floor.items : [];
  if (!items.length) return [];

  if (materialId) {
    const want = String(materialId);
    const byId = items.filter((it) => asItemMaterialId(it.materialId) === want);
    if (byId.length) return byId;
  }

  const name = normName(materialName);
  if (!name) return [];

  const exact = items.filter((it) => normName(it.description) === name);
  if (exact.length) return exact;

  // Loose contains match (either direction) for free-text smeta lines.
  return items.filter((it) => {
    const d = normName(it.description);
    if (!d) return false;
    return d.includes(name) || name.includes(d);
  });
}

function lineAllowance(items, floorDefault = DEFAULT_LIMIT_PCT) {
  return items.reduce((sum, it) => {
    const amt = Number(it.amount) || 0;
    const pct = itemLimitPct(it, floorDefault);
    return sum + Math.round(amt * (pct / 100));
  }, 0);
}

/**
 * Effective spending cap for a floor.
 * When items exist: sum(item.amount × item.limitPct/100) + increments
 * (each line can be 105%, 110%, …). Else fall back to floor.totalAmount × floor.limitPct.
 */
function computeAllowance(floor) {
  const planned = (floor && floor.totalAmount) || 0;
  const floorDefault = normalizeLimitPct(floor?.limitPct, DEFAULT_LIMIT_PCT);
  const items = Array.isArray(floor?.items) ? floor.items : [];
  const approvedExtra = ((floor && floor.increments) || []).reduce((s, i) => s + (i.amount || 0), 0);

  let allowedFromItems = 0;
  let weightedPctSum = 0;

  if (items.length) {
    for (const it of items) {
      const amt = Number(it.amount) || 0;
      const pct = itemLimitPct(it, floorDefault);
      allowedFromItems += Math.round(amt * (pct / 100));
      weightedPctSum += amt * pct;
    }
  } else {
    allowedFromItems = Math.round(planned * (floorDefault / 100));
    weightedPctSum = planned * floorDefault;
  }

  const allowed = allowedFromItems + approvedExtra;
  // Display label: planned-weighted average of line limit percents.
  const limitPct = planned > 0 ? Math.round(weightedPctSum / planned) : floorDefault;

  return {
    planned,
    limitPct,
    floorDefaultPct: floorDefault,
    approvedExtra,
    allowedFromItems,
    allowed,
  };
}

// Traffic-light zone based on floor-attributed (direct) spend vs plan/allowance.
function spendZone(directActual, planned, allowed) {
  if (!planned) return 'none';
  if (directActual > allowed) return 'over'; // red — needs admin approval
  if (directActual > planned) return 'warn'; // yellow — within tolerance
  return 'ok'; // green
}

function custodyRowCost(c) {
  if (c?.materialSnapshot?.totalCost != null) return Number(c.materialSnapshot.totalCost) || 0;
  const unit = Number(c?.materialSnapshot?.unitCost) || 0;
  const qty = Number(c?.quantity) || 0;
  return unit * qty;
}

/**
 * Spend already committed to a block floor:
 * 1) StageExpense on stages for that floor
 * 2) Custody materials destined for / transferred to that floor
 */
async function getFloorDirectSpend(tenantId, projectId, floorNumber) {
  const tid = new mongoose.Types.ObjectId(String(tenantId));
  const pid = new mongoose.Types.ObjectId(String(projectId));
  const floorNum = Number(floorNumber);

  const floorStageIds = (await Stage.find({
    tenantId: tid,
    projectId: pid,
    floorNumber: floorNum,
  }).select('_id').lean()).map((s) => s._id);

  let expenseSpend = 0;
  if (floorStageIds.length) {
    const expenses = await StageExpense.find({
      tenantId: tid,
      stageId: { $in: floorStageIds },
    }).select('amount').lean();
    expenseSpend = expenses.reduce((s, e) => s + (e.amount || 0), 0);
  }

  const custodies = await Custody.find({
    tenantId: tid,
    itemType: 'material',
    transferredToBlock: pid,
    transferredToFloor: floorNum,
  }).select('quantity materialSnapshot').lean();

  const custodySpend = custodies.reduce((s, c) => s + custodyRowCost(c), 0);

  return {
    expenseSpend,
    custodySpend,
    current: expenseSpend + custodySpend,
  };
}

/** Spend for one material on a floor (custody by itemId + expenses by materialId). */
async function getMaterialFloorSpend(tenantId, projectId, floorNumber, materialId) {
  if (!materialId) return { expenseSpend: 0, custodySpend: 0, current: 0 };

  const tid = new mongoose.Types.ObjectId(String(tenantId));
  const pid = new mongoose.Types.ObjectId(String(projectId));
  const mid = new mongoose.Types.ObjectId(String(materialId));
  const floorNum = Number(floorNumber);

  const floorStageIds = (await Stage.find({
    tenantId: tid,
    projectId: pid,
    floorNumber: floorNum,
  }).select('_id').lean()).map((s) => s._id);

  let expenseSpend = 0;
  if (floorStageIds.length) {
    const expenses = await StageExpense.find({
      tenantId: tid,
      stageId: { $in: floorStageIds },
      materialId: mid,
    }).select('amount').lean();
    expenseSpend = expenses.reduce((s, e) => s + (e.amount || 0), 0);
  }

  const custodies = await Custody.find({
    tenantId: tid,
    itemType: 'material',
    itemId: mid,
    transferredToBlock: pid,
    transferredToFloor: floorNum,
  }).select('quantity materialSnapshot').lean();

  const custodySpend = custodies.reduce((s, c) => s + custodyRowCost(c), 0);

  return {
    expenseSpend,
    custodySpend,
    current: expenseSpend + custodySpend,
  };
}

/**
 * Enforce floor smeta cap (per-line limitPct sum + increments).
 * When materialId/materialName is provided and matches smeta lines, also enforce
 * that material's own line allowance (so 110% cement ≠ borrowing unused rebar %).
 * Admins/super_admins bypass. Draft smetas are not enforced.
 */
async function checkFloorSpendLimit({
  tenantId,
  projectId,
  floorNumber,
  addAmount,
  user,
  excludeAmount = 0,
  materialId = null,
  materialName = null,
}) {
  if (user && ['admin', 'super_admin'].includes(user.role)) return null;
  if (!projectId || floorNumber === null || floorNumber === undefined || floorNumber === '') return null;
  if (!(addAmount > 0)) return null;

  const floor = await FloorSmeta.findOne({
    tenantId,
    projectId,
    floorNumber: Number(floorNumber),
  }).lean();
  if (!floor || !(floor.totalAmount > 0)) return null;
  if (floor.status !== 'approved') return null;

  const { planned, limitPct, allowed, floorDefaultPct } = computeAllowance(floor);
  const { current } = await getFloorDirectSpend(tenantId, projectId, floorNumber);
  const baseline = Math.max(0, current - (Number(excludeAmount) || 0));
  const projected = baseline + addAmount;
  const label = floor.label || floorLabel(Number(floorNumber));

  if (projected > allowed) {
    return `${label} сметаси лимитидан ошди (режа: ${fmtSum(planned)}, рухсат ~${limitPct}%: ${fmtSum(allowed)}, `
      + `жорий: ${fmtSum(baseline)}, қўшилмоқда: ${fmtSum(addAmount)}). `
      + `Лимитдан ошиқ материал/харажат учун админ тасдиғи (лимитни ошириш) керак.`;
  }

  // Per-material line check (only when we can match smeta rows).
  const matched = matchSmetaItems(floor, { materialId, materialName });
  if (!matched.length || !materialId) return null;

  const linePlanned = matched.reduce((s, it) => s + (Number(it.amount) || 0), 0);
  const lineAllowed = lineAllowance(matched, floorDefaultPct);
  const linePct = linePlanned > 0
    ? Math.round((lineAllowed / linePlanned) * 100)
    : itemLimitPct(matched[0], floorDefaultPct);

  const { current: lineCurrent } = await getMaterialFloorSpend(
    tenantId, projectId, floorNumber, materialId,
  );
  const lineBaseline = Math.max(0, lineCurrent - (Number(excludeAmount) || 0));
  const lineProjected = lineBaseline + addAmount;

  if (lineProjected <= lineAllowed) return null;

  const matLabel = materialName || matched[0]?.description || 'материал';
  return `${label} — «${matLabel}» лимитидан ошди (режа: ${fmtSum(linePlanned)}, рухсат ${linePct}%: ${fmtSum(lineAllowed)}, `
    + `жорий: ${fmtSum(lineBaseline)}, қўшилмоқда: ${fmtSum(addAmount)}). `
    + `Бу позиция учун лимит% ни админ ошириши ёки лимитни ошириш керак.`;
}

/** Convenience wrapper used by stage-expense / warehouse routes (resolve floor via stage). */
async function checkFloorLimitByStage({
  tenantId, stageId, addAmount, user, excludeAmount = 0, materialId = null, materialName = null,
}) {
  if (!stageId) return null;
  const stage = await Stage.findOne({ _id: stageId, tenantId })
    .select('floorNumber projectId type smetaStatus budget smetaItems name limitPct increments')
    .lean();
  if (!stage) return null;

  const mode = getStageFloorBinding(stage.type);
  const unbound = stage.floorNumber === null || stage.floorNumber === undefined;

  if (mode === 'floor_required' && unbound) {
    return 'Қаватли босқич қаватга боғланмаган. Омбор чиқими қават лимитисиз ўтиб кетади — аввал /smeta да қаватни танланг.';
  }

  if (unbound) {
    return checkGeneralStageSpendLimit({ tenantId, stage, addAmount, user, excludeAmount });
  }

  return checkFloorSpendLimit({
    tenantId,
    projectId: stage.projectId,
    floorNumber: stage.floorNumber,
    addAmount,
    user,
    excludeAmount,
    materialId,
    materialName,
  });
}

/** Block-level cap for Умумий stages: per-line limitPct sum + increments. */
async function checkGeneralStageSpendLimit({ tenantId, stage, addAmount, user, excludeAmount = 0 }) {
  if (user && ['admin', 'super_admin'].includes(user.role)) return null;
  if (!(addAmount > 0)) return null;

  // TZ §4.1d: warehouse cap follows bosqich smeta approve (same switch as floor smeta).
  if (stage.smetaStatus !== 'approved') return null;

  const asFloor = {
    totalAmount: Number(stage.budget?.planned) > 0
      ? Number(stage.budget.planned)
      : (stage.smetaItems || []).reduce((s, it) => s + (Number(it.amount) || 0), 0),
    limitPct: stage.limitPct,
    items: stage.smetaItems || [],
    increments: stage.increments || [],
  };
  const { planned, limitPct, allowed } = computeAllowance(asFloor);
  if (!(planned > 0)) return null;

  const expenses = await StageExpense.find({ tenantId, stageId: stage._id }).select('amount').lean();
  const current = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const baseline = Math.max(0, current - (Number(excludeAmount) || 0));
  const projected = baseline + addAmount;
  if (projected <= allowed) return null;

  const label = stage.name || 'Умумий босқич';
  return `${label} — умумий смета лимитидан ошди (режа: ${fmtSum(planned)}, рухсат ~${limitPct}%: ${fmtSum(allowed)}, `
    + `жорий: ${fmtSum(baseline)}, қўшилмоқда: ${fmtSum(addAmount)}). `
    + `Қаватга боғлаш буни тузатмайди — умумий харажат блок даражасида қолади.`;
}

module.exports = {
  DEFAULT_LIMIT_PCT,
  DEFAULT_EXTRA_PCT,
  MIN_LIMIT_PCT,
  MAX_LIMIT_PCT,
  normalizeLimitPct,
  extraFromLimitPct,
  limitPctFromExtra,
  qtyCapDecision,
  itemLimitPct,
  matchSmetaItems,
  computeAllowance,
  spendZone,
  getFloorDirectSpend,
  getMaterialFloorSpend,
  checkFloorSpendLimit,
  checkFloorLimitByStage,
  checkGeneralStageSpendLimit,
  custodyRowCost,
  fmtSum,
};
