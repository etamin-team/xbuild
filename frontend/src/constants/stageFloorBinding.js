// TZ §4.1a — keep in sync with backend/src/utils/stageFloorBinding.js
export const STAGE_FLOOR_BINDING = {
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

export const GENERAL_FLOOR_LABEL = 'Умумий / қаватга боғланмаган';

export function getStageFloorBinding(type) {
  return STAGE_FLOOR_BINDING[type] || 'user_choice';
}
