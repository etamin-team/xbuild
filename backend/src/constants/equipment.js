const CATEGORIES = {
  VEHICLE: 'vehicle',
  TOOL: 'tool',
};

const VEHICLE_TYPES = [
  'excavator', 'crane', 'bulldozer', 'concrete_mixer',
  'dump_truck', 'forklift', 'generator', 'compressor', 'other_vehicle', 'other',
];

const TOOL_TYPES = [
  'drill', 'angle_grinder', 'hammer', 'circular_saw',
  'welding', 'ladder', 'measuring', 'vacuum',
  'scaffolding', 'formwork', 'other_tool',
];

const ALL_TYPES = [...VEHICLE_TYPES, ...TOOL_TYPES];

function categoryForType(type) {
  if (TOOL_TYPES.includes(type)) return CATEGORIES.TOOL;
  if (VEHICLE_TYPES.includes(type)) return CATEGORIES.VEHICLE;
  return CATEGORIES.VEHICLE;
}

function isToolCategory(category) {
  return category === CATEGORIES.TOOL;
}

module.exports = {
  CATEGORIES,
  VEHICLE_TYPES,
  TOOL_TYPES,
  ALL_TYPES,
  categoryForType,
  isToolCategory,
};
