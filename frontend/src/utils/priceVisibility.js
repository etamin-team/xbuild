/** Roles that must not see material / stock unit prices (prorab, usta). */
export const PRODUCT_PRICE_HIDDEN_ROLES = ['foreman', 'usta'];

export function canViewProductPrices(roleOrHasRole) {
  if (typeof roleOrHasRole === 'function') {
    return !roleOrHasRole(...PRODUCT_PRICE_HIDDEN_ROLES);
  }
  return roleOrHasRole && !PRODUCT_PRICE_HIDDEN_ROLES.includes(roleOrHasRole);
}
