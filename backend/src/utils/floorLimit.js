// Shared floor-smeta overspend logic (used by floor-smeta + stage-expenses routes).

// Effective spending cap for a floor: planned × limit% + admin-approved increments.
function computeAllowance(floor) {
  const planned  = (floor && floor.totalAmount) || 0;
  const limitPct = (floor && floor.limitPct) || 105;
  const approvedExtra = ((floor && floor.increments) || []).reduce((s, i) => s + (i.amount || 0), 0);
  const allowed = Math.round(planned * (limitPct / 100)) + approvedExtra;
  return { planned, limitPct, approvedExtra, allowed };
}

// Traffic-light zone based on floor-attributed (direct) spend vs plan/allowance.
function spendZone(directActual, planned, allowed) {
  if (!planned) return 'none';
  if (directActual > allowed) return 'over';   // red — needs admin approval
  if (directActual > planned) return 'warn';   // yellow — within tolerance
  return 'ok';                                  // green
}

module.exports = { computeAllowance, spendZone };
