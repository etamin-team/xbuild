import { Loader2, Link2, AlertTriangle } from 'lucide-react';
import { getStageFloorBinding, GENERAL_FLOOR_LABEL } from '../../constants/stageFloorBinding';
import { floorLabelFor, listProjectFloorNumbers } from '../../components/common/qrLabel';

export function StageFloorAssign({
  stage,
  project,
  canAssign,
  assigning,
  onAssign,
}) {
  const mode = getStageFloorBinding(stage?.type);
  const floors = listProjectFloorNumbers(project);
  const current = stage?.floorNumber;
  const hasFloor = current != null && current !== '';
  const wrongGeneralLink = mode === 'general' && hasFloor;

  if (mode === 'general' && !wrongGeneralLink) {
    return (
      <div className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-100">
        <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-lg">
          {GENERAL_FLOOR_LABEL}
        </span>
      </div>
    );
  }

  if (!canAssign) {
    return (
      <div className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-100">
        {hasFloor ? (
          <span className="text-[11px] font-bold text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-lg flex items-center gap-1">
            <Link2 size={9} /> {floorLabelFor(project, current)}
          </span>
        ) : (
          <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-lg">
            {mode === 'floor_required' ? 'Қават танланмаган' : GENERAL_FLOOR_LABEL}
          </span>
        )}
      </div>
    );
  }

  if (wrongGeneralLink) {
    return (
      <div className="flex items-start gap-2 mt-3 pt-3 border-t border-slate-100">
        <AlertTriangle size={13} className="text-amber-500 shrink-0 mt-0.5" />
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-amber-800 font-medium">
            Бу босқич қаватга боғланмаслиги керак. Ҳозир: {floorLabelFor(project, current)}.
          </span>
          <button
            type="button"
            disabled={assigning}
            onClick={() => onAssign('')}
            className="text-[11px] font-bold text-amber-800 bg-amber-100 hover:bg-amber-200 px-2 py-1 rounded-lg"
          >
            Қаватдан ажратиш
          </button>
          {assigning && <Loader2 size={13} className="text-amber-500 animate-spin" />}
        </div>
      </div>
    );
  }

  if (!floors.length && mode === 'floor_required') {
    return (
      <div className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-100">
        <AlertTriangle size={13} className="text-amber-500" />
        <span className="text-xs text-amber-800">Лойиҳада қаватлар йўқ — аввал қаватларни киритинг</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-100 flex-wrap">
      <Link2 size={13} className="text-indigo-400 shrink-0" />
      <span className="text-xs text-slate-500 font-medium">
        {mode === 'floor_required' ? 'Қават:' : 'Қаватга боғлаш:'}
      </span>
      <select
        value={hasFloor ? String(current) : ''}
        onChange={(e) => onAssign(e.target.value)}
        disabled={assigning}
        className="text-xs border border-slate-200 rounded-xl px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-300 bg-white font-semibold text-slate-700 disabled:opacity-60"
      >
        {mode !== 'floor_required' && (
          <option value="">— {GENERAL_FLOOR_LABEL} —</option>
        )}
        {mode === 'floor_required' && !hasFloor && (
          <option value="" disabled>Қават танланг</option>
        )}
        {floors.map((n) => (
          <option key={n} value={n}>{floorLabelFor(project, n)}</option>
        ))}
      </select>
      {assigning && <Loader2 size={13} className="text-indigo-400 animate-spin" />}
      {hasFloor ? (
        <span className="text-[11px] font-bold text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-lg flex items-center gap-1">
          <Link2 size={9} /> {floorLabelFor(project, current)}
        </span>
      ) : mode === 'floor_required' ? (
        <span className="text-[11px] font-semibold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-lg">
          Қават танлаш шарт
        </span>
      ) : (
        <span className="text-[11px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded-lg">
          {GENERAL_FLOOR_LABEL}
        </span>
      )}
    </div>
  );
}
