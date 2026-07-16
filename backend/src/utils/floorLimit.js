const mongoose = require('mongoose');
const Stage = require('../models/Stage');
const StageExpense = require('../models/StageExpense');
const FloorSmeta = require('../models/FloorSmeta');
const Custody = require('../models/Custody');
const { floorLabel } = require('./floors');

// Shared floor-smeta overspend logic (used by floor-smeta + stage-expenses + custody).

const DEFAULT_LIMIT_PCT = 105;

function fmtSum(n) {
  return `${Math.round(n || 0).toLocaleString('ru-RU')} сўм`;
}

// Effective spending cap for a floor: planned × limit% + admin-approved increments.
function computeAllowance(floor) {
  const planned = (floor && floor.totalAmount) || 0;
  const limitPct = (floor && floor.limitPct) || DEFAULT_LIMIT_PCT;
  const approvedExtra = ((floor && floor.increments) || []).reduce((s, i) => s + (i.amount || 0), 0);
  const allowed = Math.round(planned * (limitPct / 100)) + approvedExtra;
  return { planned, limitPct, approvedExtra, allowed };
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

/**
 * Enforce floor smeta cap (planned × limitPct + increments).
 * Admins/super_admins bypass (they approve overruns via increments).
 * Draft smetas are not enforced — only status === 'approved' applies a cap.
 * Returns error message string when over cap, else null.
 */
async function checkFloorSpendLimit({
  tenantId,
  projectId,
  floorNumber,
  addAmount,
  user,
  // When checking an update that replaces existing amount, pass excludeAmount
  // so it is subtracted from current spend first.
  excludeAmount = 0,
}) {
  if (user && ['admin', 'super_admin'].includes(user.role)) return null;
  if (!projectId || floorNumber === null || floorNumber === undefined || floorNumber === '') return null;
  if (!(addAmount > 0)) return null;

  const floor = await FloorSmeta.findOne({
    tenantId,
    projectId,
    floorNumber: Number(floorNumber),
  }).lean();
  if (!floor || !(floor.totalAmount > 0)) return null; // nothing planned → no cap
  // Draft budgets are planning-only; enforcement starts once the smeta is approved.
  if (floor.status !== 'approved') return null;

  const { planned, limitPct, allowed } = computeAllowance(floor);
  const { current } = await getFloorDirectSpend(tenantId, projectId, floorNumber);
  const baseline = Math.max(0, current - (Number(excludeAmount) || 0));
  const projected = baseline + addAmount;

  if (projected <= allowed) return null;

  const label = floor.label || floorLabel(Number(floorNumber));
  return `${label} сметаси лимитидан ошди (режа: ${fmtSum(planned)}, рухсат ${limitPct}%: ${fmtSum(allowed)}, `
    + `жорий: ${fmtSum(baseline)}, қўшилмоқда: ${fmtSum(addAmount)}). `
    + `Лимитдан ошиқ материал/харажат учун админ тасдиғи (лимитни ошириш) керак.`;
}

/** Convenience wrapper used by stage-expense routes (resolve floor via stage). */
async function checkFloorLimitByStage({ tenantId, stageId, addAmount, user, excludeAmount = 0 }) {
  if (!stageId) return null;
  const stage = await Stage.findOne({ _id: stageId, tenantId }).select('floorNumber projectId').lean();
  if (!stage || stage.floorNumber === null || stage.floorNumber === undefined) return null;
  return checkFloorSpendLimit({
    tenantId,
    projectId: stage.projectId,
    floorNumber: stage.floorNumber,
    addAmount,
    user,
    excludeAmount,
  });
}

module.exports = {
  DEFAULT_LIMIT_PCT,
  computeAllowance,
  spendZone,
  getFloorDirectSpend,
  checkFloorSpendLimit,
  checkFloorLimitByStage,
  custodyRowCost,
  fmtSum,
};
