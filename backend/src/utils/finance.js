/**
 * Compute outstanding debt from revenue and paid amounts (never negative).
 */
function computeTotalDebt(totalRevenue, totalPaid) {
  return Math.max(0, (totalRevenue || 0) - (totalPaid || 0));
}

/**
 * Sum paid amount from a sale document (initial + schedule).
 */
function sumSalePaid(sale) {
  const schedulePaid = (sale.paymentSchedule || []).reduce(
    (s, p) => s + (p.paidAmount || 0),
    0,
  );
  return (sale.initialPayment || 0) + schedulePaid;
}

module.exports = { computeTotalDebt, sumSalePaid };
