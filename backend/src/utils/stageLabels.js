const STAGE_TYPE_LABELS = {
  site_preparation: 'Майдон тайёрлаш',
  foundation: 'Пойдевор',
  frame: 'Каркас',
  walls: 'Деворлар',
  roofing: 'Том ёпиш',
  engineering: 'Инженерлик',
  finishing: 'Таъмир/безак',
  handover: 'Топшириш',
  custom: 'Бошқа',
};

function stageTypeLabelOf(stage) {
  if (!stage) return '';
  const type = stage.type || 'custom';
  const custom = String(stage.customTypeName || '').trim();
  if (type === 'custom' && custom) return custom;
  return STAGE_TYPE_LABELS[type] || type;
}

module.exports = { STAGE_TYPE_LABELS, stageTypeLabelOf };
