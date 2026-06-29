import { forwardRef } from 'react';
import { Ruler, DoorOpen, Wind, ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import { STATUS_SOLID, STATUS_LABEL, roomDotColor } from '../constants';

export const AptTooltip = forwardRef(function AptTooltip({ apt }, ref) {
  return (
    <div
      ref={ref}
      style={{
        position: 'fixed',
        transform: 'translate(-50%, -100%)',
        zIndex: 99999,
        pointerEvents: 'none',
        display: apt ? 'block' : 'none',
      }}
      className="w-52 bg-slate-900 text-white rounded-2xl shadow-2xl p-3.5 text-xs"
    >
      {apt && <>
        <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-slate-900 rotate-45 rounded-sm" />

        <div className="flex items-center gap-2 mb-2.5">
          <div className={`w-7 h-7 rounded-lg flex items-center justify-center text-white text-[10px] font-bold ${STATUS_SOLID[apt.status] || 'bg-slate-600'}`}>
            {apt.number}
          </div>
          <div>
            <p className="font-bold text-sm leading-tight">№{apt.number}</p>
            <p className="text-slate-400 text-[10px]">
              {apt.unitType === 'parking' ? 'Тураргох' : apt.unitType === 'basement' ? 'Подвал' : `${apt.floor}-қ • ${apt.entrance}-подъезд`}
            </p>
          </div>
          <span className={`ml-auto px-2 py-0.5 rounded-full text-[10px] font-semibold ${apt.status === 'available' ? 'bg-emerald-500/30 text-emerald-300'
            : apt.status === 'sold' ? 'bg-blue-500/30 text-blue-300'
              : apt.status === 'reserved' ? 'bg-amber-500/30 text-amber-300'
                : 'bg-red-500/30 text-red-300'
            }`}>
            {STATUS_LABEL[apt.status]}
          </span>
        </div>

        <div className="space-y-1.5 border-t border-white/10 pt-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-slate-400">
              <DoorOpen size={11} />Хоналар
            </span>
            <span className={`font-semibold px-1.5 py-0.5 rounded-md text-[10px] text-white ${roomDotColor(apt.rooms || 1)}`}>
              {apt.rooms || 1}-хонали
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-slate-400"><Ruler size={11} />Майдон</span>
            <span className="font-semibold">{apt.area} м²</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-slate-400"><Wind size={11} />Балкон</span>
            {apt.hasBalcony ? (
              <span className="flex items-center gap-1 font-semibold text-[11px] px-1.5 py-0.5 rounded-md bg-cyan-500/30 text-cyan-300">
                {apt.balconyView === 'outside' && <ArrowUpRight size={10} />}
                {apt.balconyView === 'inside' && <ArrowDownLeft size={10} />}
                {apt.balconyView === 'outside' ? 'Ташқарига' : apt.balconyView === 'inside' ? 'Ичкарига' : 'Бор'}
              </span>
            ) : (
              <span className="font-semibold text-[11px] text-slate-500">Йўқ</span>
            )}
          </div>
          {apt.view && (
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-slate-400">
                {apt.view === 'courtyard' ? <ArrowDownLeft size={11} /> : <ArrowUpRight size={11} />}
                Кўриниш
              </span>
              {apt.view === 'street' && (
                <span className="flex items-center gap-1 font-semibold text-[11px] px-1.5 py-0.5 rounded-md bg-rose-500/30 text-rose-300">
                  <ArrowUpRight size={10} />Ташқари
                </span>
              )}
              {apt.view === 'courtyard' && (
                <span className="flex items-center gap-1 font-semibold text-[11px] px-1.5 py-0.5 rounded-md bg-purple-500/30 text-purple-300">
                  <ArrowDownLeft size={10} />Ичкари
                </span>
              )}
              {apt.view === 'both' && (
                <span className="flex items-center gap-1 font-semibold text-[11px] px-1.5 py-0.5 rounded-md bg-slate-500/30 text-slate-300">
                  <ArrowUpRight size={9} /><ArrowDownLeft size={9} />Икки томон
                </span>
              )}
            </div>
          )}
          {(apt.pricePerSqm > 0 || apt.totalPrice > 0) && (
            <div className="border-t border-white/10 pt-1.5 mt-1.5 space-y-1.5">
              {apt.pricePerSqm > 0 && (
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-slate-400">
                    1 м² нархи
                  </span>
                  <span className="font-semibold text-slate-200 text-[11px]">
                    {new Intl.NumberFormat('uz-UZ').format(apt.pricePerSqm)} сўм
                  </span>
                </div>
              )}
              {apt.totalPrice > 0 && (
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-slate-400">
                    Жами нарх
                  </span>
                  <span className="font-bold text-emerald-400 text-[11px]">
                    {new Intl.NumberFormat('uz-UZ').format(apt.totalPrice)} сўм
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </>}
    </div>
  );
});

