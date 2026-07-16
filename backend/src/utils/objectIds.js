const mongoose = require('mongoose');

/**
 * Empty / placeholder values that must never be cast to ObjectId.
 * Forms often send "" for "Танланмаган" optional dropdowns.
 */
function isEmptyObjectIdValue(value) {
  if (value == null) return true;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' || trimmed === 'undefined' || trimmed === 'null';
  }
  return false;
}

/**
 * Coerce an optional ObjectId field: return a valid ObjectId (or hex string)
 * for Mongoose refs, or undefined so the field is omitted (not cast from "").
 */
function optionalObjectId(value) {
  if (isEmptyObjectIdValue(value)) return undefined;
  if (value instanceof mongoose.Types.ObjectId) return value;
  const str = String(value).trim();
  if (!mongoose.Types.ObjectId.isValid(str)) return undefined;
  return str;
}

/**
 * In-place: for each key, replace empty/invalid optional ObjectId values with undefined
 * (and delete the key so spreads / create payloads don't pass "").
 */
function sanitizeObjectIds(obj, keys) {
  if (!obj || typeof obj !== 'object' || !Array.isArray(keys)) return obj;
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(obj, key)) continue;
    const cleaned = optionalObjectId(obj[key]);
    if (cleaned === undefined) {
      delete obj[key];
    } else {
      obj[key] = cleaned;
    }
  }
  return obj;
}

/**
 * Filter an ObjectId array: drop empty / invalid entries (e.g. responsibleUsers: [""]).
 */
function sanitizeObjectIdArray(arr) {
  if (!Array.isArray(arr)) return arr;
  return arr.map(optionalObjectId).filter((id) => id !== undefined);
}

module.exports = {
  isEmptyObjectIdValue,
  optionalObjectId,
  sanitizeObjectIds,
  sanitizeObjectIdArray,
};
