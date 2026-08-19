/** Starter finishing work types (Excel «Этап» groups), seeded per tenant on first use. */
const DEFAULT_WORK_TYPES = [
  { groupName: '1-Этап', name: 'Шахта тункаси', unit: 'м²',   sortOrder: 10 },
  { groupName: '1-Этап', name: 'Акфа ромлар',   unit: 'м²',   sortOrder: 20 },
  { groupName: '1-Этап', name: 'МДФ эшик',      unit: 'дона', sortOrder: 30 },
  { groupName: '2-Этап', name: 'Гипс картон',   unit: 'м²',   sortOrder: 40 },
  { groupName: '2-Этап', name: 'Штукатурка',    unit: 'м²',   sortOrder: 50 },
  { groupName: '3-Этап', name: 'Шпаклёвка',     unit: 'м²',   sortOrder: 60 },
  { groupName: '3-Этап', name: 'Бўёқ',          unit: 'м²',   sortOrder: 70 },
];

module.exports = { DEFAULT_WORK_TYPES };
