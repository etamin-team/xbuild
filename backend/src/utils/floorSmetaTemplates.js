const T = (category, description, unit, qty, unitPrice) => ({
  category, description, unit, qty, unitPrice,
  amount: qty * unitPrice,
});

/** Typical / residential floor finishing (windows, laminate, interior labor). */
const RESIDENTIAL_FLOOR_TEMPLATE = () => [
  T('materials', 'Монолит плита (перекрытие)',       'м²',   320, 1_500_000),
  T('materials', 'Арматура перекрытие D12-16',       'тн',     3, 9_800_000),
  T('materials', 'Газосиликат блок (ташки деворлар)', 'м²',  200,   350_000),
  T('materials', 'Гипс блок (ички перегородкалар)',  'м²',   150,   180_000),
  T('materials', 'Дераза ПВХ',                       'м²',    40, 1_200_000),
  T('materials', 'Ички эшиклар (ламинация)',         'дона',   8, 3_200_000),
  T('materials', 'Штукатурка (деворлар)',            'м²',   700,    28_000),
  T('materials', 'Стяжка (пол)',                     'м²',   320,    35_000),
  T('materials', 'Ламинат/плитка (пол)',             'м²',   300,   155_000),
  T('labor',     'Монолит ишлари меҳнати',           'н/с',  120,    30_000),
  T('labor',     'Ғиштчи ва уста меҳнати',          'н/с',  100,    28_000),
  T('labor',     'Отделочник меҳнати',               'н/с',  200,    30_000),
  T('labor',     'Электромонтаж',                    'н/с',   80,    32_000),
  T('labor',     'Сантехник ишлари',                 'н/с',   60,    32_000),
  T('equipment', 'Кран (материал кўтариш)',          'смена',  3, 1_800_000),
];

/** Podval / parking / technical: structure, waterproofing, MEP — no apartment finishing. */
const UNDERGROUND_FLOOR_TEMPLATE = () => [
  T('materials', 'Бетон пол / плита (техник қават)',     'м²',   400, 1_200_000),
  T('materials', 'Арматура D12-16',                      'тн',     4, 9_800_000),
  T('materials', 'Гидроизоляция (мембрана)',             'м²',   450,    65_000),
  T('materials', 'Дренаж лоток ва қувур',                'м',    80,    85_000),
  T('materials', 'Металл техник эшик',                   'дона',  4, 2_800_000),
  T('materials', 'Ёритиш кабели ва арматура',            'м',   200,    18_000),
  T('labor',     'Монолит / бетон ишлари',               'н/с',  80,    30_000),
  T('labor',     'Гидроизоляция меҳнати',                'н/с',  40,    32_000),
  T('labor',     'Электромонтаж (ёритиш)',               'н/с',  50,    32_000),
  T('equipment', 'Бетон помпа / кран',                   'смена', 2, 1_800_000),
];

const RESIDENTIAL_MARKERS = [
  'Дераза ПВХ',
  'Ички эшиклар',
  'Ламинат',
  'Отделочник',
];

function looksResidentialTemplate(items) {
  return (items || []).some((it) => {
    const d = String(it.description || '');
    return RESIDENTIAL_MARKERS.some((m) => d.includes(m));
  });
}

function templateForKind(kind) {
  if (kind === 'podval' || kind === 'parking' || kind === 'technical') {
    return UNDERGROUND_FLOOR_TEMPLATE();
  }
  return RESIDENTIAL_FLOOR_TEMPLATE();
}

function templateTotal(items) {
  return (items || []).reduce((s, i) => s + (i.amount || 0), 0);
}

module.exports = {
  RESIDENTIAL_FLOOR_TEMPLATE,
  UNDERGROUND_FLOOR_TEMPLATE,
  RESIDENTIAL_MARKERS,
  looksResidentialTemplate,
  templateForKind,
  templateTotal,
};
