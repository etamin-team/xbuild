import { useState } from 'react';
import { Users } from 'lucide-react';

function PeopleLine({ label, names }) {
  if (!names || names.length === 0) return null;
  return (
    <p className="text-[10px] leading-snug text-slate-600 truncate" title={`${label}: ${names.join(', ')}`}>
      <span className="font-semibold text-slate-500">{label}:</span> {names.join(', ')}
    </p>
  );
}

export function FloorOccupancy({ occupancy, compact = false }) {
  const [emptyOnly, setEmptyOnly] = useState(false);
  const floors = occupancy?.floors || [];
  if (!floors.length) return null;

  const emptyCount = occupancy.emptyCount ?? floors.filter((f) => f.empty).length;
  const occupiedCount = occupancy.occupiedCount ?? floors.length - emptyCount;
  const visible = emptyOnly ? floors.filter((f) => f.empty) : floors;

  const body = (
    <>
      <div className={`flex items-start justify-between gap-2 ${compact ? 'mb-2' : 'mb-3'}`}>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Users size={compact ? 12 : 16} className={compact ? 'text-slate-400' : 'text-indigo-600'} />
            <h3 className={compact ? 'text-xs font-semibold text-slate-600' : 'text-sm font-semibold text-slate-900'}>
              Қаватлар (иш)
            </h3>
          </div>
          <p className={`mt-0.5 ${compact ? 'text-[10px] text-slate-400' : 'text-xs text-slate-400'}`}>
            <span className="font-semibold text-emerald-600">{emptyCount} бўш</span>
            <span className="text-slate-300 mx-1">·</span>
            <span className="font-semibold text-indigo-600">{occupiedCount} банд</span>
          </p>
        </div>
        <label className="inline-flex items-center gap-1.5 shrink-0 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={emptyOnly}
            onChange={(e) => setEmptyOnly(e.target.checked)}
            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          <span className="text-[10px] font-semibold text-slate-500">Фақат бўшлар</span>
        </label>
      </div>

      <div className={compact ? 'max-h-44 overflow-y-auto space-y-1 pr-0.5' : 'space-y-1.5 max-h-[28rem] overflow-y-auto'}>
        {visible.length === 0 ? (
          <p className="text-[11px] text-slate-400 py-1">Бўш қават йўқ</p>
        ) : visible.map((f) => (
          <div
            key={f.floor}
            className={`flex items-start justify-between gap-2 rounded-lg border px-2.5 ${compact ? 'py-1.5' : 'py-2'} ${
              f.empty
                ? 'border-emerald-100 bg-emerald-50/70'
                : 'border-indigo-100 bg-indigo-50/60'
            }`}
          >
            <div className="min-w-0">
              <p className={`font-semibold text-slate-800 ${compact ? 'text-[11px]' : 'text-sm'}`}>{f.label}</p>
              {!f.empty && (
                <div className="mt-0.5 space-y-0.5">
                  <PeopleLine label="Уста" names={f.ustas} />
                  <PeopleLine label="Назоратчи" names={f.inspectors} />
                  {f.ustas.length === 0 && f.inspectors.length === 0 && (
                    <p className="text-[10px] text-indigo-600">Иш бор</p>
                  )}
                </div>
              )}
            </div>
            {f.empty ? (
              <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded-md">
                Бўш
              </span>
            ) : (
              <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide text-indigo-700 bg-indigo-100 px-1.5 py-0.5 rounded-md">
                Банд
              </span>
            )}
          </div>
        ))}
      </div>
    </>
  );

  if (compact) return <div>{body}</div>;
  return <div className="bg-white rounded-xl border border-slate-200 p-5">{body}</div>;
}
