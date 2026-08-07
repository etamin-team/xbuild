/**
 * Product / material cost visibility.
 * Foreman (prorab) and usta must not see catalog or stock unit prices.
 * Admin / super_admin / accountant may change catalog Нарх anytime.
 * Omborchi may set initial Нарх only when creating a new material by default;
 * admin can enable allowStorekeeperPriceEdit so omborchi may also edit prices.
 * кирим still takes price from Материаллар unless write roles (or flag) apply.
 */

const PRICE_HIDDEN_ROLES = new Set(['foreman', 'usta']);

const UNIT_COST_WRITE_ROLES = new Set(['admin', 'super_admin', 'accountant']);

/** Roles allowed to set Бошланғич нарх on material CREATE. */
const INITIAL_MATERIAL_PRICE_ROLES = new Set(['admin', 'super_admin', 'accountant', 'storekeeper']);

const MATERIAL_PRICE_KEYS = [
  'currentCost',
  'lastPurchasePrice',
  'currentCostUSD',
  'lastPurchasePriceUSD',
  'priceHistory',
  'unitPrice',
  'previousPrice',
  'stockValue',
  'totalValue',
  'inventoryAvgCost',
  'inventoryAvgCostUSD',
  'inventoryValue',
  'inventoryValueUZS',
  'inventoryValueUSD',
  'qtyUZS',
  'qtyUSD',
  'unitCost',
  'totalCost',
  'price',
];

const SUPPLIER_DETAIL_PRICE_KEYS = [
  'unitPrice',
  'lastPurchasePrice',
  'currentCost',
  'previousPrice',
  'priceChanged',
  'priceChangedAt',
];

function canViewProductPrices(user) {
  if (!user?.role) return false;
  return !PRICE_HIDDEN_ROLES.has(user.role);
}

/**
 * Who may set / change catalog unit cost.
 * @param {object} user
 * @param {object} [opts]
 * @param {boolean} [opts.allowStorekeeperPriceEdit] - tenant setting from admin toggle
 */
function canSetUnitCost(user, opts = {}) {
  if (!user?.role) return false;
  if (UNIT_COST_WRITE_ROLES.has(user.role)) return true;
  if (user.role === 'storekeeper' && opts.allowStorekeeperPriceEdit) return true;
  return false;
}

/** Create-time initial catalog price (includes omborchi). */
function canSetInitialMaterialPrice(user) {
  if (!user?.role) return false;
  return INITIAL_MATERIAL_PRICE_ROLES.has(user.role);
}

/** Helper: read flag from Express req (set by authenticate). */
function canSetUnitCostFromReq(req) {
  return canSetUnitCost(req.user, {
    allowStorekeeperPriceEdit: Boolean(req.allowStorekeeperPriceEdit),
  });
}

function toPlain(doc) {
  if (!doc) return doc;
  if (typeof doc.toObject === 'function') return doc.toObject();
  return { ...doc };
}

function stripMaterialPrices(doc) {
  const o = toPlain(doc);
  if (!o || typeof o !== 'object') return o;
  for (const key of MATERIAL_PRICE_KEYS) delete o[key];
  if (o.stats && typeof o.stats === 'object') {
    o.stats = { ...o.stats };
    delete o.stats.totalValue;
  }
  return o;
}

function stripCustodyPrices(rec) {
  const o = toPlain(rec);
  if (!o || typeof o !== 'object') return o;
  if (o.materialSnapshot) {
    const snap = { ...o.materialSnapshot };
    delete snap.unitCost;
    delete snap.totalCost;
    o.materialSnapshot = snap;
  }
  if (o.equipmentSnapshot) {
    const snap = { ...o.equipmentSnapshot };
    delete snap.unitCost;
    delete snap.totalCost;
    o.equipmentSnapshot = snap;
  }
  return o;
}

function stripMovementPrices(doc) {
  const o = toPlain(doc);
  if (!o || typeof o !== 'object') return o;
  delete o.unitCost;
  delete o.totalCost;
  return o;
}

function stripEquipmentPrices(doc) {
  const o = toPlain(doc);
  if (!o || typeof o !== 'object') return o;
  delete o.price;
  if (Array.isArray(o.fuelLog)) {
    o.fuelLog = o.fuelLog.map((row) => {
      const r = { ...row };
      delete r.cost;
      return r;
    });
  }
  if (Array.isArray(o.serviceLog)) {
    o.serviceLog = o.serviceLog.map((row) => {
      const r = { ...row };
      delete r.cost;
      return r;
    });
  }
  return o;
}

function stripSupplierMaterialRow(row) {
  const o = toPlain(row);
  if (!o || typeof o !== 'object') return o;
  for (const key of SUPPLIER_DETAIL_PRICE_KEYS) delete o[key];
  return o;
}

function stripSupplierPrices(doc) {
  const o = toPlain(doc);
  if (!o || typeof o !== 'object') return o;
  // Single materialsDetailed row or nested detail payload.
  for (const key of SUPPLIER_DETAIL_PRICE_KEYS) delete o[key];
  if (Array.isArray(o.materialsDetailed)) {
    o.materialsDetailed = o.materialsDetailed.map(stripSupplierMaterialRow);
  }
  if (Array.isArray(o.materials)) {
    o.materials = o.materials.map((row) => {
      const r = toPlain(row);
      if (!r || typeof r !== 'object') return r;
      delete r.unitPrice;
      return r;
    });
  }
  if (Array.isArray(o.deliveryHistory)) {
    o.deliveryHistory = o.deliveryHistory.map(stripMovementPrices);
  }
  return o;
}

function stripAnalyticsDashboard(payload) {
  const o = toPlain(payload);
  if (!o || typeof o !== 'object') return o;
  if (o.summary && typeof o.summary === 'object') {
    o.summary = { ...o.summary };
    delete o.summary.totalValue;
  }
  if (Array.isArray(o.topByValue)) {
    o.topByValue = o.topByValue.map(stripMaterialPrices);
  }
  if (Array.isArray(o.byCategory)) {
    o.byCategory = o.byCategory.map((row) => {
      const r = toPlain(row);
      if (!r || typeof r !== 'object') return r;
      delete r.totalValue;
      return r;
    });
  }
  if (Array.isArray(o.movementChart)) {
    o.movementChart = o.movementChart.map((row) => {
      const r = toPlain(row);
      if (!r || typeof r !== 'object') return r;
      return { date: r.date, receipt: 0, issue: 0 };
    });
  }
  if (Array.isArray(o.recentMovements)) {
    o.recentMovements = o.recentMovements.map(stripMovementPrices);
  }
  return o;
}

function stripPriceHistoryPayload(payload) {
  const o = toPlain(payload);
  if (!o || typeof o !== 'object') return o;
  const out = { ...o, history: [], priceAlert: null };
  delete out.currentPrice;
  return out;
}

/** Materials page price-history modal payload. */
function stripMaterialPriceHistoryPayload(payload) {
  const o = toPlain(payload);
  if (!o || typeof o !== 'object') return o;
  return {
    material: o.material
      ? {
        _id: o.material._id,
        name: o.material.name,
        sku: o.material.sku,
        unit: o.material.unit,
      }
      : o.material,
    priceChanges: [],
    remainingByPrice: [],
    lots: [],
    summary: {
      remainingQty: o.summary?.remainingQty || 0,
      inventoryValue: 0,
      inventoryAvgCost: 0,
      catalogPrice: 0,
      lotCount: o.summary?.lotCount || 0,
    },
  };
}

function stripPricesForUser(user, payload, kind = 'material') {
  if (canViewProductPrices(user)) return payload;

  const stripOne = (row) => {
    switch (kind) {
      case 'custody':
        return stripCustodyPrices(row);
      case 'movement':
        return stripMovementPrices(row);
      case 'equipment':
        return stripEquipmentPrices(row);
      case 'supplier':
        return stripSupplierPrices(row);
      case 'analytics':
        return stripAnalyticsDashboard(row);
      case 'priceHistory':
        return stripPriceHistoryPayload(row);
      case 'materialPriceHistory':
        return stripMaterialPriceHistoryPayload(row);
      default:
        return stripMaterialPrices(row);
    }
  };

  if (Array.isArray(payload)) return payload.map(stripOne);
  return stripOne(payload);
}

module.exports = {
  PRICE_HIDDEN_ROLES,
  UNIT_COST_WRITE_ROLES,
  INITIAL_MATERIAL_PRICE_ROLES,
  canViewProductPrices,
  canSetUnitCost,
  canSetUnitCostFromReq,
  canSetInitialMaterialPrice,
  stripMaterialPrices,
  stripCustodyPrices,
  stripMovementPrices,
  stripEquipmentPrices,
  stripSupplierPrices,
  stripAnalyticsDashboard,
  stripPriceHistoryPayload,
  stripMaterialPriceHistoryPayload,
  stripPricesForUser,
};
