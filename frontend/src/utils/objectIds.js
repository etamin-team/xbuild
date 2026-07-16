/**
 * Forms often send "" for "Танланмаган" / "Not selected" optional dropdowns.
 * Strip those keys before create/update so Mongoose never sees ObjectId: "".
 */
export function omitEmptyObjectIds(obj, keys) {
  if (!obj || typeof obj !== 'object' || !Array.isArray(keys)) return obj;
  const out = { ...obj };
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(out, key)) continue;
    const v = out[key];
    if (v == null) {
      delete out[key];
      continue;
    }
    if (typeof v === 'string') {
      const trimmed = v.trim();
      if (trimmed === '' || trimmed === 'undefined' || trimmed === 'null') {
        delete out[key];
      }
    }
  }
  return out;
}
