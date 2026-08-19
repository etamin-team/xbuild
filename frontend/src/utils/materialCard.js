export function materialCardLabel(material) {
  if (!material) return '';
  return [material.name, material.brand, material.manufacturer].filter(Boolean).join(' · ');
}

export function materialCardSubLabel(material) {
  if (!material) return '';
  return [material.unit, material.sku].filter(Boolean).join(' · ');
}

export function materialIdFromSmetaItem(item) {
  if (!item) return '';
  const mid = item.materialId;
  if (!mid) return '';
  if (typeof mid === 'object') return String(mid._id || '');
  return String(mid);
}

export function materialFromSmetaItem(item) {
  if (!item) return null;
  if (item.materialCard && typeof item.materialCard === 'object') return item.materialCard;
  if (item.materialId && typeof item.materialId === 'object' && item.materialId.name) return item.materialId;
  return null;
}

export function smetaItemDisplayName(item) {
  if (!item) return '';
  if ((item.category || '') === 'materials') {
    const card = materialFromSmetaItem(item);
    const label = materialCardLabel(card);
    if (label) return label;
  }
  return item.description || '';
}

export function hasUnlinkedSmetaMaterials(items) {
  return (items || []).some((it) => (
    (it.category || '') === 'materials' && !materialIdFromSmetaItem(it)
  ));
}
