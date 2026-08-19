/** Starter finishing work types (Excel «Этап» groups), seeded per tenant on first use. */
const DEFAULT_WORK_TYPES = [
  { groupName: '1-Этап', name: 'Шахта тункаси', sortOrder: 10 },
  { groupName: '1-Этап', name: 'Акфа ромлар',   sortOrder: 20 },
  { groupName: '1-Этап', name: 'МДФ эшик',      sortOrder: 30 },
  { groupName: '2-Этап', name: 'Гипс картон',   sortOrder: 40 },
  { groupName: '2-Этап', name: 'Штукатурка',    sortOrder: 50 },
  { groupName: '3-Этап', name: 'Шпаклёвка',     sortOrder: 60 },
  { groupName: '3-Этап', name: 'Бўёқ',          sortOrder: 70 },
];

module.exports = { DEFAULT_WORK_TYPES };
