import { useEffect, useState } from 'react';
import { Ruler, DollarSign, Home, Loader2, Car, Link2, Unlink2, Warehouse } from 'lucide-react';
import { formatCurrency } from '../../../utils/format';
import { STATUS_LABEL } from '../constants';

export function LinkedUnitSection({ apt, sectionType, linked, available, isAdmin, onLink, onUnlink }) {
  const [selectId, setSelectId] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { setSelectId(''); }, [apt?._id, sectionType]);

  const isParking = sectionType === 'parking';
  const fromParkingOrBasement = apt.floor <= -2 || apt.unitType === 'parking' || apt.floor === -1 || apt.unitType === 'basement';

  const headerIcon = fromParkingOrBasement
    ? <Home size={12} className="text-blue-500" />
    : isParking
      ? <Car size={12} className="text-teal-500" />
      : <Warehouse size={12} className="text-amber-500" />;
  const headerLabel = fromParkingOrBasement
    ? 'Боғлиқ квартира'
    : isParking
      ? 'Тураргох (паркинг)'
      : 'Подвал';

  const cardBorder = isParking ? 'border-teal-200' : 'border-amber-200';
  const cardBg = isParking ? 'bg-teal-50' : 'bg-amber-50';

  const iconBg = (unitType) => {
    if (unitType === 'parking') return 'bg-teal-500';
    if (unitType === 'basement') return 'bg-amber-500';
    return 'bg-blue-500';
  };
  const UnitIcon = ({ unitType }) => {
    if (unitType === 'parking') return <Car size={12} />;
    if (unitType === 'basement') return <Warehouse size={12} />;
    return <Home size={12} />;
  };
  const unitLabel = (u) => {
    if (u.unitType === 'parking') return 'Тураргох';
    if (u.unitType === 'basement') return 'Подвал';
    return `${u.floor}-қ • ${u.rooms}-хонали`;
  };

  const linkBtnCls = isParking
    ? 'bg-teal-600 hover:bg-teal-700'
    : 'bg-amber-600 hover:bg-amber-700';

  const emptyText = fromParkingOrBasement
    ? 'Квартира боғланмаган'
    : isParking ? 'Тураргох боғланмаган' : 'Подвал боғланмаган';

  const placeholderText = fromParkingOrBasement
    ? '— Квартира танланг —'
    : isParking ? '— Тураргох танланг —' : '— Подвал танланг —';

  return (
    <div className="px-5 py-4 border-b border-slate-100">
      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3 flex items-center gap-1.5">
        {headerIcon}{headerLabel}
      </p>

      {linked ? (
        <div className={`rounded-xl border ${cardBorder} ${cardBg} p-3 space-y-2`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-white ${iconBg(linked.unitType)}`}>
                <UnitIcon unitType={linked.unitType} />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-800">№{linked.number}</p>
                <p className="text-[11px] text-slate-500">{unitLabel(linked)}</p>
              </div>
            </div>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${linked.status === 'available' ? 'bg-emerald-100 text-emerald-700'
              : linked.status === 'sold' ? 'bg-blue-100 text-blue-700'
                : linked.status === 'reserved' ? 'bg-amber-100 text-amber-700'
                  : 'bg-red-100 text-red-700'
              }`}>{STATUS_LABEL[linked.status] || linked.status}</span>
          </div>
          {linked.area > 0 && (
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="flex items-center gap-1"><Ruler size={10} />Майдон</span>
              <span className="font-semibold">{linked.area} м²</span>
            </div>
          )}
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span className="flex items-center gap-1"><DollarSign size={10} />Нарх</span>
            {linked.totalPrice > 0
              ? <span className="font-semibold text-emerald-700">{formatCurrency(linked.totalPrice)}</span>
              : <span className="text-slate-400 italic">Белгиланмаган</span>
            }
          </div>
          {isAdmin && (
            <button
              onClick={async () => { setBusy(true); try { await onUnlink?.(); } finally { setBusy(false); } }}
              disabled={busy}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50 transition-colors disabled:opacity-50"
            >
              {busy ? <Loader2 size={11} className="animate-spin" /> : <Unlink2 size={11} />}
              Боғлиқни узиш
            </button>
          )}
        </div>
      ) : isAdmin ? (
        <div className="space-y-2">
          <select value={selectId} onChange={(e) => setSelectId(e.target.value)} className="input w-full text-xs">
            <option value="">{placeholderText}</option>
            {(available || []).map(u => (
              <option key={u._id} value={u._id}>
                №{u.number}
                {u.unitType === 'parking' ? ` • Тураргох • ${u.area}м²`
                  : u.unitType === 'basement' ? ` • Подвал • ${u.area}м²`
                    : ` • ${u.floor}-қ • ${u.rooms}-хонали`}
                {u.totalPrice > 0 ? ` • ${u.totalPrice.toLocaleString()} сўм` : ' • Нарх йўқ'}
                {' • '}{STATUS_LABEL[u.status] || u.status}
              </option>
            ))}
          </select>
          {selectId && (
            <button
              onClick={async () => { setBusy(true); try { await onLink?.(selectId); setSelectId(''); } finally { setBusy(false); } }}
              disabled={busy}
              className={`w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg ${linkBtnCls} text-white text-xs font-semibold transition-colors disabled:opacity-50`}
            >
              {busy ? <Loader2 size={11} className="animate-spin" /> : <Link2 size={11} />}
              Боғлаш
            </button>
          )}
        </div>
      ) : (
        <div className="flex items-center justify-center py-3 rounded-xl bg-slate-50 border border-dashed border-slate-200">
          <span className="text-xs text-slate-400">{emptyText}</span>
        </div>
      )}
    </div>
  );
}

