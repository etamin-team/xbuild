import { useState } from 'react';
import { createPortal } from 'react-dom';
import { formatCurrency, formatCurrencyCompact } from '../../utils/format';

export function CompactAmount({ amount, prefix = '', className = '' }) {
  if (amount == null) return <span className={className}>—</span>;

  const compact = formatCurrencyCompact(amount);
  const full    = formatCurrency(amount);
  const needTip = Math.abs(amount) >= 1_000_000;

  const [mouse, setMouse] = useState(null);

  if (!needTip) return <span className={className}>{prefix}{compact}</span>;

  return (
    <>
      <span
        className={className}
        onMouseMove={e => setMouse({ x: e.clientX, y: e.clientY })}
        onMouseLeave={() => setMouse(null)}
      >
        {prefix}{compact}
      </span>

      {mouse && createPortal(
        <div
          style={{
            position: 'fixed',
            left: mouse.x + 12,
            top:  mouse.y + 16,
            zIndex: 999999,
            pointerEvents: 'none',
          }}
          className="bg-slate-900 text-white text-xs px-2 py-1 rounded shadow-md whitespace-nowrap flex items-baseline gap-1"
        >
          <span className="font-medium tabular-nums">
            {new Intl.NumberFormat('uz-UZ').format(Math.round(Math.abs(amount)))}
          </span>
          <span className="text-slate-400 text-[10px]">сўм</span>
        </div>,
        document.body,
      )}
    </>
  );
}
