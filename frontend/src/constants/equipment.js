export const EQUIPMENT_CATEGORIES = {
  VEHICLE: 'vehicle',
  TOOL: 'tool',
};

export const VEHICLE_TYPES = [
  'excavator', 'crane', 'bulldozer', 'concrete_mixer',
  'dump_truck', 'forklift', 'generator', 'compressor', 'other_vehicle', 'other',
];

export const TOOL_TYPES = [
  'drill', 'angle_grinder', 'hammer', 'circular_saw',
  'welding', 'ladder', 'measuring', 'vacuum',
  'scaffolding', 'formwork', 'other_tool',
];

export const VEHICLE_TYPE_LABELS = {
  excavator: 'Экскаватор',
  crane: 'Кран',
  bulldozer: 'Бульдозер',
  concrete_mixer: 'Бетономешалка',
  dump_truck: 'Самосвал',
  forklift: 'Погрузчик',
  generator: 'Генератор',
  compressor: 'Компрессор',
  other_vehicle: 'Бошқа',
  other: 'Бошқа',
};

export const TOOL_TYPE_LABELS = {
  drill: 'Дрель / перфоратор',
  angle_grinder: 'Болгарка',
  hammer: 'Болғич',
  circular_saw: 'Варонка',
  welding: 'Сварка аппарати',
  ladder: 'Нарвон',
  measuring: 'Ўлчов асбоби',
  vacuum: 'Чангютгич',
  scaffolding: 'Леса',
  formwork: 'Опалубка',
  other_tool: 'Бошқа ускуна',
};

export const TYPE_LABELS = { ...VEHICLE_TYPE_LABELS, ...TOOL_TYPE_LABELS };

export function formatEquipmentType(type, category) {
  if (!type) return '—';
  if (category === EQUIPMENT_CATEGORIES.TOOL) {
    return TOOL_TYPE_LABELS[type] || type;
  }
  return VEHICLE_TYPE_LABELS[type] || TYPE_LABELS[type] || type;
}

export const STATUS_OPTIONS = [
  { value: 'available', label: 'Бўш' },
  { value: 'in_use', label: 'Ишда' },
  { value: 'maintenance', label: 'ТО / Таъмир' },
  { value: 'broken', label: 'Бузилган' },
];

export const STATUS_COLORS = {
  available: 'badge-green',
  in_use: 'badge-blue',
  maintenance: 'badge-yellow',
  broken: 'badge-red',
};

export const STATUS_LABELS = {
  available: 'Бўш',
  in_use: 'Ишда',
  maintenance: 'ТО',
  broken: 'Бузилган',
};
