import { useState, useEffect } from 'react';

const NBSP = '\u00a0';

function roundToDecimals(num, decimals) {
  if (!Number.isFinite(num)) return num;
  if (decimals <= 0) return Math.trunc(num);
  const f = 10 ** decimals;
  return Math.round(num * f) / f;
}

function formatGroupedInt(intStr) {
  const clean = String(intStr || '0').replace(/\D/g, '') || '0';
  // Avoid leading zeros except single 0
  const normalized = clean.replace(/^0+(?=\d)/, '');
  return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
}

/** Format a numeric value for display (thousand separators + up to `decimals` places). */
function formatDisplay(raw, decimals) {
  if (raw === '' || raw === undefined || raw === null) return '';
  const num = Number(raw);
  if (Number.isNaN(num)) return '';

  if (decimals <= 0) {
    return formatGroupedInt(String(Math.trunc(num)));
  }

  const rounded = roundToDecimals(num, decimals);
  const negative = rounded < 0;
  const abs = Math.abs(rounded);
  const [intPart, decPart = ''] = abs.toFixed(decimals).replace(/\.?0+$/, '').split('.');
  const intFmt = formatGroupedInt(intPart);
  const withDec = decPart ? `${intFmt}.${decPart}` : intFmt;
  return negative ? `-${withDec}` : withDec;
}

/**
 * Money / quantity input.
 * @param {number} [decimals=0] - max digits after decimal. Use 3 for material unit prices.
 */
export function SumInput({
  value,
  onChange,
  placeholder = '0',
  className = 'input',
  decimals = 0,
  ...props
}) {
  const maxDecimals = Math.max(0, Number(decimals) || 0);
  const [display, setDisplay] = useState(() => formatDisplay(value, maxDecimals));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDisplay(formatDisplay(value, maxDecimals));
  }, [value, focused, maxDecimals]);

  const handleChange = (e) => {
    let raw = String(e.target.value || '')
      .replace(new RegExp(NBSP, 'g'), '')
      .replace(/,/g, '.')
      .replace(/[^\d.]/g, '');

    if (maxDecimals <= 0) {
      const digits = raw.replace(/\D/g, '');
      setDisplay(digits ? formatGroupedInt(digits) : '');
      onChange(digits ? Number(digits) : '');
      return;
    }

    const firstDot = raw.indexOf('.');
    if (firstDot !== -1) {
      raw = raw.slice(0, firstDot + 1) + raw.slice(firstDot + 1).replace(/\./g, '');
      const [a, b = ''] = raw.split('.');
      raw = `${a}.${b.slice(0, maxDecimals)}`;
    }

    const [intPart, decPart] = raw.split('.');
    const intFmt = formatGroupedInt(intPart || '0');
    // Preserve trailing dot / partial fraction while typing (e.g. "0.", "0.7")
    let nextDisplay;
    if (decPart !== undefined) {
      nextDisplay = `${intFmt}.${decPart}`;
    } else {
      nextDisplay = intPart === '' ? '' : intFmt;
    }
    // Empty input
    if (raw === '' || raw === '.') {
      setDisplay(raw === '.' ? '0.' : '');
      onChange(raw === '.' ? 0 : '');
      return;
    }

    setDisplay(nextDisplay);

    if (raw.endsWith('.')) {
      const n = Number(intPart || 0);
      onChange(Number.isFinite(n) ? n : '');
      return;
    }

    const num = Number(raw);
    onChange(Number.isFinite(num) ? roundToDecimals(num, maxDecimals) : '');
  };

  const { onFocus, onBlur, ...rest } = props;

  return (
    <input
      type="text"
      inputMode={maxDecimals > 0 ? 'decimal' : 'numeric'}
      placeholder={placeholder}
      className={className}
      value={display}
      onChange={handleChange}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        // Normalize display from committed value
        setDisplay(formatDisplay(value, maxDecimals));
        onBlur?.(e);
      }}
      {...rest}
    />
  );
}
