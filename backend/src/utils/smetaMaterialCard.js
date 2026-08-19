const mongoose = require('mongoose');
const Material = require('../models/Material');

const MATERIAL_CARD_SELECT = 'name brand manufacturer unit sku';

function asMaterialId(value) {
  if (value == null || value === '') return '';
  if (typeof value === 'object') {
    const id = value._id || value.id;
    return id ? String(id) : '';
  }
  const str = String(value).trim();
  if (!str || str === 'undefined' || str === 'null') return '';
  return mongoose.Types.ObjectId.isValid(str) ? str : '';
}

function isFilledSmetaRow(item) {
  if (!item) return false;
  return Boolean(
    asMaterialId(item.materialId)
    || String(item.description || '').trim()
    || Number(item.qty) > 0
    || Number(item.unitPrice) > 0
    || Number(item.amount) > 0,
  );
}

function httpError(message, status = 400) {
  const err = new Error(message);
  err.status = status;
  return err;
}

/**
 * Planned smeta material rows must point at a tenant warehouse catalog card.
 * Description is taken from the card name so the line and the ombor card stay the same.
 * Non-material rows are returned unchanged.
 */
async function bindSmetaMaterialCards(tenantId, items) {
  const list = Array.isArray(items) ? items : [];
  const ids = [...new Set(
    list
      .filter((it) => (it.category || '') === 'materials')
      .map((it) => asMaterialId(it.materialId))
      .filter(Boolean),
  )];

  const mats = ids.length
    ? await Material.find({
      _id: { $in: ids },
      tenantId,
      isActive: { $ne: false },
    }).select(MATERIAL_CARD_SELECT).lean()
    : [];
  const byId = new Map(mats.map((m) => [String(m._id), m]));

  return list.map((it) => {
    if ((it.category || '') !== 'materials') return it;
    const mid = asMaterialId(it.materialId);
    if (!mid) {
      throw httpError(
        `Материал қатори омбор карточкасисиз сақланмайди: ${String(it.description || '').trim() || 'номсиз'}`,
      );
    }
    const mat = byId.get(mid);
    if (!mat) {
      throw httpError(
        `Омбор карточкаси топилмади: ${String(it.description || '').trim() || mid}`,
      );
    }
    const unit = String(it.unit || '').trim() || mat.unit || '';
    return {
      ...it,
      materialId: mat._id,
      description: mat.name,
      unit,
    };
  });
}

function findUnlinkedMaterialRow(items) {
  return (items || []).find((it) => (
    (it.category || '') === 'materials' && !asMaterialId(it.materialId)
  ));
}

function assertSmetaMaterialsLinked(items, { action = 'сақланмайди' } = {}) {
  const bad = findUnlinkedMaterialRow(items);
  if (!bad) return;
  throw httpError(
    `Материал қатори омбор карточкасисиз ${action}: ${String(bad.description || '').trim() || 'номсиз'}`,
  );
}

module.exports = {
  MATERIAL_CARD_SELECT,
  asMaterialId,
  isFilledSmetaRow,
  bindSmetaMaterialCards,
  findUnlinkedMaterialRow,
  assertSmetaMaterialsLinked,
};
