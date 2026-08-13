const Apartment = require('../models/Apartment');

/**
 * Resolve a project's underground layout into explicit podval / parking counts.
 * Prefers the typed fields; falls back to the legacy `basementFloors` total
 * (mapped to 1 podval + the rest parking, matching the old sign-based labels).
 */
function undergroundConfig(project) {
  const podval  = Math.max(0, Math.floor(Number(project && project.podvalFloors) || 0));
  const parking = Math.max(0, Math.floor(Number(project && project.parkingFloors) || 0));
  if (podval > 0 || parking > 0) {
    return { podval, parking, total: podval + parking };
  }
  // Legacy fallback: one podval, the remainder parking.
  const legacy = Math.max(0, Math.floor(Number(project && project.basementFloors) || 0));
  if (legacy <= 0) return { podval: 0, parking: 0, total: 0 };
  return { podval: 1, parking: legacy - 1, total: legacy };
}

/**
 * Human label for a floor number, WITHOUT project context. Assumes the legacy
 * convention (-1 = Подвал, deeper = Паркинг). Use `floorLabelFor` when a project
 * is available so podval/parking counts are honored.
 *  0  → Тех. қават,  -1 → Подвал,  -2 → Паркинг,  -3 → Паркинг-2,  N → N-қават
 */
function floorLabel(n) {
  if (n === 0) return 'Тех. қават';
  if (n === -1) return 'Подвал';
  if (n <= -2) return n === -2 ? 'Паркинг' : `Паркинг-${Math.abs(n) - 1}`;
  return `${n}-қават`;
}

/**
 * Project-aware floor label. Underground levels are typed by the project's
 * podval/parking counts: the first `podval` levels are Подвал, the rest Паркинг.
 */
function floorLabelFor(project, n) {
  if (n === 0) return 'Тех. қават';
  if (n > 0) return `${n}-қават`;
  const { podval } = undergroundConfig(project);
  const k = Math.abs(n); // depth: 1 = -1, 2 = -2, …
  if (k <= podval) return k === 1 ? 'Подвал' : `Подвал-${k}`;
  const parkIdx = k - podval;
  return parkIdx === 1 ? 'Паркинг' : `Паркинг-${parkIdx}`;
}

/**
 * How many underground (podval/parking) floors a project has.
 * "Both" strategy: the greater of the manually-set count on the project and
 * the deepest basement level that already exists in the sales apartments.
 */
async function computeUndergroundCount({ tenantId, projectId, basementFloors, podvalFloors, parkingFloors }) {
  const manual = undergroundConfig({ basementFloors, podvalFloors, parkingFloors }).total;
  let salesDeep = 0;
  try {
    const deepest = await Apartment.findOne({ tenantId, projectId, floor: { $lt: 0 } })
      .sort({ floor: 1 })
      .select('floor')
      .lean();
    if (deepest && Number.isFinite(deepest.floor)) salesDeep = Math.abs(deepest.floor);
  } catch {
    salesDeep = 0;
  }
  return Math.max(manual, salesDeep);
}

/**
 * Real floor numbers for a project: underground (-U … -1) then 1…N.
 * Used for stage linking so the picker matches floor-smeta (podval/parking included).
 */
function listProjectFloorNumbers(project) {
  const above = Math.max(0, Math.floor(Number(project && project.floors) || 0));
  const { total: under } = undergroundConfig(project);
  const nums = [];
  for (let i = under; i >= 1; i -= 1) nums.push(-i);
  for (let i = 1; i <= above; i += 1) nums.push(i);
  return nums;
}

/** residential | podval | parking | technical */
function floorKind(project, n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return 'residential';
  if (num === 0) return 'technical';
  if (num > 0) return 'residential';
  const { podval } = undergroundConfig(project || {});
  const k = Math.abs(num);
  if (k <= podval) return 'podval';
  return 'parking';
}

function isUndergroundFloor(project, n) {
  const kind = floorKind(project, n);
  return kind === 'podval' || kind === 'parking' || kind === 'technical';
}

module.exports = {
  floorLabel,
  floorLabelFor,
  undergroundConfig,
  computeUndergroundCount,
  listProjectFloorNumbers,
  floorKind,
  isUndergroundFloor,
};
