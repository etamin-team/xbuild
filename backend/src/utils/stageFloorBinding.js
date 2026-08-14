const { listProjectFloorNumbers } = require('./floors');

// TZ §4.1a — stage type drives whether a floor link is forbidden, required, or optional.
const STAGE_FLOOR_BINDING = {
  site_preparation: 'general',
  foundation: 'general',
  frame: 'floor_required',
  walls: 'floor_required',
  roofing: 'general',
  engineering: 'general',
  finishing: 'floor_required',
  handover: 'general',
  custom: 'user_choice',
};

const GENERAL_FLOOR_LABEL = 'Умумий / қаватга боғланмаган';

function getStageFloorBinding(type) {
  return STAGE_FLOOR_BINDING[type] || 'user_choice';
}

/**
 * TZ §4.1d — warehouse 105% cap follows one approved budget:
 * general / unbound stage → bosqich smeta approve
 * floor-linked stage → Қават сметаси approve
 */
function omborLimitSourceForStage(stage) {
  const mode = getStageFloorBinding(stage && stage.type);
  const unbound = !stage || stage.floorNumber === null || stage.floorNumber === undefined;
  if (mode === 'general' || unbound) return 'stage';
  return 'floor';
}

function resolveStageFloorNumber({ type, floorNumber, project }) {
  const mode = getStageFloorBinding(type);
  const hasValue = floorNumber !== null && floorNumber !== undefined && floorNumber !== '';
  const num = hasValue ? Number(floorNumber) : null;

  if (hasValue && !Number.isFinite(num)) {
    return { ok: false, message: 'Қават рақами нотўғри' };
  }

  if (mode === 'general') {
    if (hasValue) {
      return {
        ok: false,
        message: `Бу босқич қаватга боғланмайди (${GENERAL_FLOOR_LABEL})`,
      };
    }
    return { ok: true, floorNumber: null };
  }

  if (!hasValue) {
    return { ok: true, floorNumber: null };
  }

  const allowed = listProjectFloorNumbers(project);
  if (!allowed.includes(num)) {
    return { ok: false, message: 'Бу лойиҳада бундай қават йўқ' };
  }
  return { ok: true, floorNumber: num };
}

module.exports = {
  STAGE_FLOOR_BINDING,
  GENERAL_FLOOR_LABEL,
  getStageFloorBinding,
  omborLimitSourceForStage,
  resolveStageFloorNumber,
};
