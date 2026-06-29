import { useState, useEffect } from 'react';

export function SumInput({ value, onChange, placeholder = '0', className = 'input', ...props }) {
  const fmt = (raw) =>
    raw !== '' && raw !== undefined && raw !== null && !Number.isNaN(Number(raw))
      ? String(Math.trunc(Number(raw))).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')
      : '';

  const [display, setDisplay] = useState(() => fmt(value));

  useEffect(() => {
    setDisplay(fmt(value));
  }, [value]);

  const handleChange = (e) => {
    const digits = e.target.value.replace(/\D/g, '');
    setDisplay(digits ? digits.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') : '');
    onChange(digits ? Number(digits) : '');
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      placeholder={placeholder}
      className={className}
      value={display}
      onChange={handleChange}
      {...props}
    />
  );
}
