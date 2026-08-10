/** Roles that must not see material / stock unit prices (prorab, usta). */
export const PRODUCT_PRICE_HIDDEN_ROLES = ['foreman', 'usta'];

/** Roles that may override unitCost on warehouse кирим / adjust. */
export const UNIT_COST_WRITE_ROLES = ['admin', 'super_admin', 'accountant'];

/** Who may set prices on Таъминотчилар (supplier+material link). */
export const SUPPLIER_PRICING_ROLES = ['admin', 'super_admin', 'supplier_head', 'storekeeper', 'accountant'];

/** @deprecated Material create/edit no longer accepts catalog prices. */
export const INITIAL_MATERIAL_PRICE_ROLES = [];

export function canViewProductPrices(roleOrHasRole) {
  if (typeof roleOrHasRole === 'function') {
    return !roleOrHasRole(...PRODUCT_PRICE_HIDDEN_ROLES);
  }
  return roleOrHasRole && !PRODUCT_PRICE_HIDDEN_ROLES.includes(roleOrHasRole);
}

/**
 * Who may override unit cost on warehouse operations.
 * Catalog Нарх is set only on Таъминотчилар.
 */
export function canSetUnitCost(roleOrHasRole) {
  if (typeof roleOrHasRole === 'function') {
    return roleOrHasRole(...UNIT_COST_WRITE_ROLES);
  }
  return roleOrHasRole && UNIT_COST_WRITE_ROLES.includes(roleOrHasRole);
}

/** Always false — prices come from supplier links only. */
export function canSetInitialMaterialPrice() {
  return false;
}

export function canSetSupplierPricing(roleOrHasRole) {
  if (typeof roleOrHasRole === 'function') {
    return roleOrHasRole(...SUPPLIER_PRICING_ROLES);
  }
  return roleOrHasRole && SUPPLIER_PRICING_ROLES.includes(roleOrHasRole);
}
