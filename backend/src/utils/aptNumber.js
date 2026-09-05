/**
 * Apartment numbers in journal/CRM: 1, 12b, B1, B-01.
 * Increment the numeric part, keep prefix/suffix.
 */

function parseAptStart(raw) {
  const str = String(raw == null ? '' : raw).trim();
  if (!str) return { prefix: '', num: 1, suffix: '', padLen: 1 };

  const withSuffix = str.match(/^(\d+)([A-Za-zА-Яа-яЁё]+)$/);
  if (withSuffix) {
    return {
      prefix: '',
      num: parseInt(withSuffix[1], 10),
      suffix: withSuffix[2],
      padLen: withSuffix[1].length,
    };
  }

  const withPrefix = str.match(/^(.*?)(\d+)$/);
  if (withPrefix) {
    return {
      prefix: withPrefix[1],
      num: parseInt(withPrefix[2], 10),
      suffix: '',
      padLen: withPrefix[2].length,
    };
  }

  return { prefix: str, num: 1, suffix: '', padLen: 1 };
}

function formatAptNum(parts, n) {
  const pad = Math.max(1, Number(parts?.padLen) || 1);
  return `${parts?.prefix || ''}${String(n).padStart(pad, '0')}${parts?.suffix || ''}`;
}

function sequenceFrom(start, count) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  const parts = parseAptStart(start);
  const out = [];
  for (let i = 0; i < n; i += 1) out.push(formatAptNum(parts, parts.num + i));
  return out;
}

function shiftAptNumber(raw, delta) {
  const str = String(raw || '').trim();
  const d = Number(delta);
  if (!Number.isInteger(d) || d === 0) return null;

  const withSuffix = str.match(/^(\d+)([A-Za-zА-Яа-яЁё]+)$/);
  if (withSuffix) {
    const next = parseInt(withSuffix[1], 10) + d;
    if (!Number.isFinite(next) || next < 0) return null;
    return String(next).padStart(withSuffix[1].length, '0') + withSuffix[2];
  }

  const m = str.match(/^(.*?)(\d+)$/);
  if (!m) return null;
  const next = parseInt(m[2], 10) + d;
  if (!Number.isFinite(next) || next < 0) return null;
  return m[1] + String(next).padStart(m[2].length, '0');
}

function aptSortKey(raw) {
  const p = parseAptStart(raw);
  return [p.num, p.prefix, p.suffix];
}

module.exports = {
  parseAptStart,
  formatAptNum,
  sequenceFrom,
  shiftAptNumber,
  aptSortKey,
};
