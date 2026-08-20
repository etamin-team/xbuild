export const LIVING_AREA_MISSING = 'Яшаш м² киритилмаган';

export function hasLivingArea(livingArea) {
  return Number(livingArea) > 0;
}

/** Construction cost per 1 living m². Never falls back to brutto totalArea. */
export function costPerLivingSqm(totalCost, livingArea) {
  if (!hasLivingArea(livingArea)) {
    return { missing: true, value: null };
  }
  return { missing: false, value: (Number(totalCost) || 0) / Number(livingArea) };
}
