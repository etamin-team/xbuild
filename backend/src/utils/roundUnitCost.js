/** Round money / unit cost to 3 decimal places (e.g. 0.75, 7.125). */
function roundUnitCost(value, fallback = 0) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(num * 1000) / 1000;
}

module.exports = { roundUnitCost };
