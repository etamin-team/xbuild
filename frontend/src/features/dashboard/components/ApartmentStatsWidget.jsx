import { useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { Home, ChevronDown, X, Building2, BadgeCheck, Lock, LockOpen } from 'lucide-react';
import api from '../../../api';
import { CompactAmount } from '../../../components/common/CompactAmount';
import { useDashboardConfig } from '../context';
import { APT_TYPES, APT_STATUSES } from '../constants';
import { AptKpiSkeletonCard } from './DashboardSkeletons';

export function ApartmentStatsWidget({ footer }) {
  const cfg = useDashboardConfig();
  const [projectId, setProjectId] = useState('');
  const [aptType,   setAptType]   = useState('');

  const { data: allProjects } = useQuery({
    queryKey: [cfg.queryKeyProjectsFilter],
    queryFn: () => api.get(`${cfg.projectsApi}${cfg.projectsFilterParams}`),
    select: r => r.data,
  });

  const { data: stats, isFetching, isLoading } = useQuery({
    queryKey: [cfg.queryKeyApartmentStats, projectId, aptType],
    queryFn: () => {
      const p = new URLSearchParams();
      if (projectId) p.append('projectId', projectId);
      if (aptType)   p.append('type', aptType);
      const qs = p.toString();
      return api.get(`${cfg.apartmentsStatsApi}${qs ? '?' + qs : ''}`);
    },
    select: r => r.data,
    placeholderData: keepPreviousData,
  });

  const hasFilter   = projectId || aptType;
  const selectedProject  = allProjects?.find(p => p._id === projectId);
  const selectedTypeMeta = APT_TYPES.find(t => t.value === aptType);

  const showSkeleton = isFetching;

  const total     = stats?.total     || { count: 0, sum: 0 };
  const sold      = stats?.sold      || { count: 0, sum: 0 };
  const reserved  = stats?.reserved  || { count: 0, sum: 0 };
  const available = stats?.available || { count: 0, sum: 0 };

  const statusRows = APT_STATUSES.map(s => ({
    ...s,
    ...(stats?.[s.key] || { count: 0, sum: 0 }),
  })).filter(s => s.count > 0);

  const byTypeRows = APT_TYPES.map(t => ({
    ...t,
    ...(stats?.byType?.[t.value] || { count: 0, sum: 0 }),
  })).filter(r => r.count > 0);

  const kpis = [
    {
      label: 'Жами квартира', count: total.count, sum: total.sum,
      Icon: Building2,  skVariant: 'blue',
      bg: 'bg-gradient-to-br from-blue-600 to-blue-500',
      iconBg: 'bg-white/20', iconColor: 'text-white',
      text: 'text-white', sub: 'text-blue-100',
    },
    {
      label: 'Сотилган', count: sold.count, sum: sold.sum,
      Icon: BadgeCheck, skVariant: 'green',
      bg: 'bg-gradient-to-br from-emerald-600 to-emerald-500',
      iconBg: 'bg-white/20', iconColor: 'text-white',
      text: 'text-white', sub: 'text-emerald-100',
    },
    {
      label: 'Банд', count: reserved.count, sum: reserved.sum,
      Icon: Lock,       skVariant: 'amber',
      bg: 'bg-white border border-amber-200 shadow-sm',
      iconBg: 'bg-amber-50', iconColor: 'text-amber-500',
      text: 'text-amber-700', sub: 'text-amber-400',
    },
    {
      label: 'Бўш', count: available.count, sum: available.sum,
      Icon: LockOpen,   skVariant: 'slate',
      bg: 'bg-white border border-slate-200 shadow-sm',
      iconBg: 'bg-slate-50', iconColor: 'text-slate-400',
      text: 'text-slate-700', sub: 'text-slate-400',
    },
  ];

  return (
    <div className="card p-5 space-y-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
            <Home size={15} className="text-sky-500" />
            Квартиралар Таҳлили
          </h3>
          <p className="text-xs text-slate-400 mt-0.5 transition-all duration-300">
            {selectedProject ? selectedProject.name : 'Барча объектлар'}
            {selectedTypeMeta ? ` · ${selectedTypeMeta.label}` : ''}
            {!hasFilter && ' — умумий кўрсаткичлар'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <select
              value={projectId}
              onChange={e => setProjectId(e.target.value)}
              className="text-xs border border-slate-200 rounded-xl pl-3 pr-7 py-2 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-200 cursor-pointer appearance-none min-w-40 shadow-sm transition-colors hover:border-sky-300"
            >
              <option value="">Барча объектлар</option>
              {(allProjects || []).map(p => (
                <option key={p._id} value={p._id}>{p.name}</option>
              ))}
            </select>
            <ChevronDown size={12} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          </div>

          <div className="relative">
            <select
              value={aptType}
              onChange={e => setAptType(e.target.value)}
              className="text-xs border border-slate-200 rounded-xl pl-3 pr-7 py-2 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-200 cursor-pointer appearance-none min-w-32 shadow-sm transition-colors hover:border-sky-300"
            >
              <option value="">Барча тур</option>
              {APT_TYPES.map(t => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
            <ChevronDown size={12} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          </div>

          {hasFilter && (
            <button
              onClick={() => { setProjectId(''); setAptType(''); }}
              className="flex items-center gap-1 text-xs text-slate-400 hover:text-red-500 px-2.5 py-2 rounded-xl hover:bg-red-50 border border-slate-200 transition-all font-medium"
            >
              <X size={11} /> Тозалаш
            </button>
          )}

          {isFetching && (
            <svg className="animate-spin w-3.5 h-3.5 text-sky-400 shrink-0" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
            </svg>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {showSkeleton
          ? kpis.map((k, i) => <AptKpiSkeletonCard key={i} variant={k.skVariant} />)
          : kpis.map((k, i) => {
              const { Icon } = k;
              return (
                <div key={i} className={`rounded-2xl p-4 ${k.bg}`}>
                  <div className="flex items-center gap-2 mb-3">
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${k.iconBg}`}>
                      <Icon size={14} className={k.iconColor} />
                    </div>
                    <p className={`text-xs font-semibold ${k.sub}`}>{k.label}</p>
                  </div>
                  <div className={`text-[1.75rem] font-extrabold leading-none tracking-tight ${k.text}`}>
                    {k.count}
                    <span className={`text-sm font-semibold ml-1 ${k.sub}`}>та</span>
                  </div>
                  <div className={`text-xs mt-2 font-semibold ${k.sub}`}>
                    <CompactAmount amount={k.sum} />
                  </div>
                </div>
              );
            })
        }
      </div>

      {showSkeleton ? (
        <div className="space-y-2.5">
          <div className="h-2.5 w-full rounded-full skeleton-dark" />
          <div className="flex gap-4 flex-wrap">
            <div className="h-3 w-32 rounded skeleton-dark" />
            <div className="h-3 w-28 rounded skeleton-dark" />
            <div className="h-3 w-24 rounded skeleton-dark" />
          </div>
        </div>
      ) : total.count > 0 && statusRows.length > 0 && (
        <div className="space-y-2">
          <div className="flex rounded-full overflow-hidden h-2.5 gap-px bg-slate-100">
            {statusRows.map(s => (
              <div
                key={s.key}
                className="h-full transition-all duration-500"
                style={{ width: `${(s.count / total.count) * 100}%`, backgroundColor: s.color }}
                title={`${s.label}: ${s.count}`}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
            {statusRows.map(s => (
              <div key={s.key} className="flex items-center gap-1.5">
                <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                <span className="text-xs text-slate-600">{s.label}:</span>
                <span className="text-xs font-bold text-slate-800">{s.count} та</span>
                <span className="text-xs text-slate-400">·</span>
                <span className="text-xs text-slate-500 font-medium"><CompactAmount amount={s.sum} /></span>
                <span className="text-[10px] text-slate-300">({Math.round((s.count / total.count) * 100)}%)</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {showSkeleton ? (
        <div>
          <div className="h-3 w-24 rounded skeleton-dark mb-3" />
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="rounded-xl p-3 bg-slate-100 border border-slate-200 space-y-2">
                <div className="h-3 w-16 rounded skeleton-dark" />
                <div className="h-7 w-10 rounded-lg skeleton-dark" />
                <div className="h-2.5 w-20 rounded skeleton-dark" />
              </div>
            ))}
          </div>
        </div>
      ) : byTypeRows.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2.5">Тоифа бўйича</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {byTypeRows.map(t => {
              const pct    = total.count > 0 ? Math.round((t.count / total.count) * 100) : 0;
              const active = aptType === t.value;
              return (
                <div
                  key={t.value}
                  onClick={() => setAptType(active ? '' : t.value)}
                  className={`rounded-xl px-3 py-2.5 border cursor-pointer select-none transition-all duration-200 ${
                    active
                      ? 'bg-sky-600 border-sky-600 shadow-md shadow-sky-200 scale-[1.02]'
                      : 'bg-slate-50 border-slate-200 hover:border-sky-300 hover:bg-sky-50 hover:shadow-sm'
                  }`}
                >
                  <p className={`text-xs font-semibold truncate ${active ? 'text-sky-100' : 'text-slate-500'}`}>{t.label}</p>
                  <p className={`text-lg font-extrabold leading-none mt-1 ${active ? 'text-white' : 'text-slate-900'}`}>{t.count}</p>
                  <p className={`text-[10px] mt-0.5 ${active ? 'text-sky-200' : 'text-slate-400'}`}>
                    {pct}% · <CompactAmount amount={t.sum} />
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!showSkeleton && total.count === 0 && (
        <div className="flex flex-col items-center justify-center py-10 text-slate-300">
          <Home size={32} className="mb-2" />
          <p className="text-sm">
            {hasFilter ? 'Бу фильтр бўйича квартира йўқ' : 'Квартиралар мавжуд эмас'}
          </p>
        </div>
      )}

      {footer && (
        <div className="pt-4 border-t border-slate-100 flex items-center justify-end">
          {footer}
        </div>
      )}
    </div>
  );
}
