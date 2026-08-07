/** Roles that must not see material / stock unit prices (prorab, usta). */
export const PRODUCT_PRICE_HIDDEN_ROLES = ['foreman', 'usta'];

/** Roles that may change catalog Нарх on existing materials. */
export const UNIT_COST_WRITE_ROLES = ['admin', 'super_admin', 'accountant'];

/** Roles that may set Бошланғич нарх when creating a new material (includes omborchi). */
export const INITIAL_MATERIAL_PRICE_ROLES = ['admin', 'super_admin', 'accountant', 'storekeeper'];

export function canViewProductPrices(roleOrHasRole) {
  if (typeof roleOrHasRole === 'function') {
    return !roleOrHasRole(...PRODUCT_PRICE_HIDDEN_ROLES);
  }
  return roleOrHasRole && !PRODUCT_PRICE_HIDDEN_ROLES.includes(roleOrHasRole);
}

/**
 * Who may change catalog unit cost on existing materials / кирим override.
 * @param {string|function} roleOrHasRole
 * @param {boolean} [allowStorekeeperPriceEdit] - tenant setting from admin toggle
 */
export function canSetUnitCost(roleOrHasRole, allowStorekeeperPriceEdit = false) {
  if (typeof roleOrHasRole === 'function') {
    if (roleOrHasRole(...UNIT_COST_WRITE_ROLES)) return true;
    if (allowStorekeeperPriceEdit && roleOrHasRole('storekeeper')) return true;
    return false;
  }
  if (roleOrHasRole && UNIT_COST_WRITE_ROLES.includes(roleOrHasRole)) return true;
  if (allowStorekeeperPriceEdit && roleOrHasRole === 'storekeeper') return true;
  return false;
}

export function canSetInitialMaterialPrice(roleOrHasRole) {
  if (typeof roleOrHasRole === 'function') {
    return roleOrHasRole(...INITIAL_MATERIAL_PRICE_ROLES);
  }
  return roleOrHasRole && INITIAL_MATERIAL_PRICE_ROLES.includes(roleOrHasRole);
}
