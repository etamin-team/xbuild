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

export function canSetUnitCost(roleOrHasRole) {
  if (typeof roleOrHasRole === 'function') {
    return roleOrHasRole(...UNIT_COST_WRITE_ROLES);
  }
  return roleOrHasRole && UNIT_COST_WRITE_ROLES.includes(roleOrHasRole);
}

export function canSetInitialMaterialPrice(roleOrHasRole) {
  if (typeof roleOrHasRole === 'function') {
    return roleOrHasRole(...INITIAL_MATERIAL_PRICE_ROLES);
  }
  return roleOrHasRole && INITIAL_MATERIAL_PRICE_ROLES.includes(roleOrHasRole);
}
