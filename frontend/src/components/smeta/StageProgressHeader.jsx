export function overallPct(stage) {
  const n = stage?.smetaProgress?.overallPct;
  return n == null ? null : n;
}

export function formatPct(n) {
  if (n == null || !Number.isFinite(Number(n))) return '—';
  const v = Number(n);
  return Number.isInteger(v) ? `${v}%` : `${v}%`;
}

export function StageProgressHeader({ progress, size = 'md' }) {
  const p = progress || {};
  const big = size === 'lg';
  return (
    <div className={`flex items-end gap-3 flex-wrap ${big ? '' : 'gap-2'}`}>
      <div>
        <p className="text-[10px] text-slate-400 mb-0.5">Умумий %</p>
        <p className={`font-bold text-slate-900 leading-none ${big ? 'text-3xl' : 'text-xl'}`}>
          {formatPct(p.overallPct)}
        </p>
      </div>
      <div className="flex items-center gap-1.5 flex-wrap pb-0.5">
        <span className="text-[10px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-lg">
          Материал {formatPct(p.materialPct)}
        </span>
        <span className="text-[10px] font-semibold text-violet-700 bg-violet-50 px-2 py-0.5 rounded-lg">
          Меҳнат {formatPct(p.laborPct)}
        </span>
        <span className="text-[10px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-lg">
          Бюджет / харажат {formatPct(p.budgetPct)}
        </span>
      </div>
    </div>
  );
}

export function LaborPctButtons({ value, onChange, disabled }) {
  const current = value === 50 || value === 100 ? value : 0;
  return (
    <div className="inline-flex rounded-lg border border-violet-200 overflow-hidden">
      {[0, 50, 100].map((n) => (
        <button
          key={n}
          type="button"
          disabled={disabled}
          onClick={() => onChange(n)}
          className={`px-2 py-1 text-[10px] font-bold transition-colors ${
            current === n
              ? 'bg-violet-600 text-white'
              : 'bg-white text-violet-700 hover:bg-violet-50'
          } disabled:opacity-50`}
        >
          {n}
        </button>
      ))}
    </div>
  );
}
