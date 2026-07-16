/** Roles that must not see material / stock unit prices (prorab, usta). */
export const PRODUCT_PRICE_HIDDEN_ROLES = ['foreman', 'usta'];

/** Roles that may set unitCost / catalog Нарх. Omborchi never edits price — takes from Материаллар. */
export const UNIT_COST_WRITE_ROLES = ['admin', 'super_admin', 'accountant'];

export function canViewProductPrices(roleOrHasRole) {
  if (typeof roleOrHasRole === 'function') {
    return !roleOrHasRole(...PRODUCT_PRICE_HIDDEN_ROLES);
  }
  return roleOrHasRole && !PRODUCT_PRICE_HIDDEN_ROLES.includes(roleOrHasRole);
}

export function canSetUnitCost(roleOrHasRole) {
  if (typeof roleOrHasRole === 'function') {
    return roleOrHasRole(...UNIT_COST_WRITE_ROLES);
  }
  return roleOrHasRole && UNIT_COST_WRITE_ROLES.includes(roleOrHasRole);
}
