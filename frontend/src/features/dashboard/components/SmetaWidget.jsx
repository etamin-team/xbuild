import { useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell,
} from 'recharts';
import {
  AlertTriangle, TrendingUp, TrendingDown, Receipt, Package, Layers, ShieldCheck,
} from 'lucide-react';
import api from '../../../api';
import { CompactAmount } from '../../../components/common/CompactAmount';
import { formatCurrency } from '../../../utils/format';
import { SMETA_CAT } from '../constants';
import { aggregateSeries, fmtM, todayStr, daysAgoStr } from '../utils';

export function SmetaWidget() {
  const [from, setFrom] = useState(daysAgoStr(30));
  const [to, setTo] = useState(todayStr);
  const [applied, setApplied] = useState({ from: daysAgoStr(30), to: todayStr() });

  const apply = () => {
    if (!from || !to || from > to) return;
    setApplied({ from, to });
  };

  const quickSet = (f, t) => { setFrom(f); setTo(t); setApplied({ from: f, to: t }); };

  const days = Math.round((new Date(applied.to) - new Date(applied.from)) / 86400000) + 1;

  const { data: stats, isLoading, isFetching } = useQuery({
    queryKey: ['smeta-dashboard', applied.from, applied.to],
    queryFn: () => api.get(`/stage-expenses/dashboard?dateFrom=${applied.from}&dateTo=${applied.to}`),
    select: r => r.data,
    placeholderData: keepPreviousData,
  });

  const { totalPlanned, periodActual, allTimeActual, totalVariance, pct, remaining, byCategory, dailySeries, dailyPlannedAvg, topStages } = stats || {};
  const isOver = (totalVariance || 0) > 0;

  const tickInterval = days <= 14 ? 0 : days <= 30 ? 4 : days <= 90 ? 6 : 30;

  const catPieData = (byCategory || []).map(c => ({
    name: SMETA_CAT[c.category]?.label || c.category,
    value: c.amount,
    color: SMETA_CAT[c.category]?.color || '#6B7280',
  }));

  const chartData = aggregateSeries(dailySeries, days, dailyPlannedAvg);
  const periodLabel = days <= 30 ? 'кун' : days <= 90 ? 'ҳафта' : 'ой';

  const maxChartVal = chartData.reduce((m, d) => Math.max(m, d.total || 0, d.planned || 0), 0) * 1.08;
  const planTopPct = maxChartVal > 0 && (dailyPlannedAvg || 0) > 0
    ? Math.round((1 - dailyPlannedAvg / maxChartVal) * 100)
    : 100;

  const AreaTooltip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    const planned = payload.find(p => p.dataKey === 'planned')?.value || 0;
    const actual = payload.find(p => p.dataKey === 'total')?.value || 0;
    const over = planned > 0 && actual > planned;
    return (
      <div className="bg-white border border-slate-200 rounded-xl shadow-lg p-3 text-xs min-w-44">
        <p className="font-bold text-slate-700 mb-2.5">{label}</p>
        {planned > 0 && (
          <div className="flex items-center justify-between gap-3 mb-1.5">
            <div className="flex items-center gap-1.5">
              <svg width="16" height="8"><line x1="0" y1="4" x2="16" y2="4" stroke="#6366F1" strokeWidth="2" strokeDasharray="4 2" /></svg>
              <span className="text-slate-500">Режа</span>
            </div>
            <span className="font-semibold text-indigo-700">{fmtM(planned)}</span>
          </div>
        )}
        <div className="flex items-center justify-between gap-3 mb-1">
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-0.5 rounded-full" style={{ backgroundColor: over ? '#EF4444' : '#10B981' }} />
            <span className="text-slate-500">Амалий</span>
          </div>
          <span className={`font-bold ${over ? 'text-red-600' : 'text-emerald-700'}`}>{fmtM(actual)}</span>
        </div>
        {over ? (
          <div className="mt-2 pt-2 border-t border-red-100 flex items-center justify-between text-red-500 font-bold">
            <span className="flex items-center gap-1">
              <TrendingUp size={10} /> Ошиқ
            </span>
            <span>+{fmtM(actual - planned)}</span>
          </div>
        ) : planned > 0 && actual > 0 ? (
          <div className="mt-2 pt-2 border-t border-emerald-50 flex items-center justify-between text-emerald-600 text-[10px]">
            <span>Тежалди</span>
            <span className="font-semibold">-{fmtM(planned - actual)}</span>
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div className="col-span-full space-y-4">
      <div className="card px-5 py-3.5">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-slate-800">Смета Таҳлили</h3>
            <span className="text-xs text-slate-400 font-medium">Режа / Амалий харажат</span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1 bg-slate-100 rounded-xl p-1">
              {[
                { label: '7к', from: daysAgoStr(7), to: todayStr() },
                { label: '30к', from: daysAgoStr(30), to: todayStr() },
                { label: '90к', from: daysAgoStr(90), to: todayStr() },
                { label: 'Йил', from: `${new Date().getFullYear()}-01-01`, to: todayStr() },
              ].map(p => {
                const active = applied.from === p.from && applied.to === p.to;
                return (
                  <button key={p.label} onClick={() => quickSet(p.from, p.to)}
                    className={`text-xs font-semibold px-2.5 py-1.5 rounded-lg transition-all ${active
                        ? 'bg-white text-indigo-700 shadow-sm'
                        : 'text-slate-500 hover:bg-white hover:text-indigo-700 hover:shadow-sm'
                      }`}>
                    {p.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-3 py-1.5">
              <input type="date" value={from} onChange={e => setFrom(e.target.value)}
                className="text-xs text-slate-700 focus:outline-none bg-transparent w-27.5" />
              <span className="text-slate-300 text-xs font-medium">—</span>
              <input type="date" value={to} onChange={e => setTo(e.target.value)}
                min={from}
                className="text-xs text-slate-700 focus:outline-none bg-transparent w-27.5" />
            </div>

            {(from !== applied.from || to !== applied.to) && from && to && from <= to && (
              <button onClick={apply}
                className="text-xs font-semibold bg-indigo-600 text-white px-3.5 py-1.5 rounded-xl hover:bg-indigo-700 transition-colors">
                Қўллаш
              </button>
            )}

            {from === applied.from && to === applied.to && (
              <span className="text-[11px] text-indigo-600 bg-indigo-50 border border-indigo-100 px-2.5 py-1 rounded-lg font-semibold">
                {days} кун
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-indigo-600 rounded-2xl p-4 text-white">
          <p className="text-xs text-indigo-300 mb-1 flex items-center gap-1"><ShieldCheck size={11} />Тасдиқланган бюджет</p>
          <div className="text-xl font-bold leading-tight mt-1"><CompactAmount amount={totalPlanned} /></div>
          <p className="text-xs text-indigo-300 mt-0.5">{topStages?.length || 0} та этап</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-400 mb-1">Давр харажати ({days}к)</p>
          <div className="text-xl font-bold text-slate-900 leading-tight mt-1"><CompactAmount amount={periodActual} /></div>
          <p className="text-xs text-slate-400 mt-0.5">Жами: <CompactAmount amount={allTimeActual} className="font-medium text-slate-500" /></p>
        </div>
        <div className={`rounded-2xl p-4 border-2 shadow-sm ${isOver ? 'bg-red-50 border-red-200' : 'bg-emerald-50 border-emerald-200'}`}>
          <p className={`text-xs mb-1 flex items-center gap-1 ${isOver ? 'text-red-500' : 'text-emerald-600'}`}>
            {isOver ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
            {isOver ? 'Ошиқ харажат' : 'Қолдиқ бюджет'}
          </p>
          <div className={`text-xl font-bold leading-tight mt-1 ${isOver ? 'text-red-600' : 'text-emerald-600'}`}>
            <CompactAmount amount={isOver ? totalVariance : remaining} prefix={isOver ? '+' : ''} />
          </div>
          <p className={`text-xs mt-0.5 ${isOver ? 'text-red-400' : 'text-emerald-500'}`}>
            {isOver ? 'Режадан ошди!' : 'Режада қолган'}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-400 mb-1">Бюджет ишлатилган</p>
          <div className="flex items-end gap-2">
            <p className={`text-xl font-bold ${pct > 100 ? 'text-red-600' : pct > 80 ? 'text-amber-600' : 'text-slate-900'}`}>{pct}%</p>
          </div>
          <div className="mt-2 h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div className={`h-full rounded-full transition-all ${pct > 100 ? 'bg-red-500' : pct > 80 ? 'bg-amber-500' : 'bg-emerald-500'}`}
              style={{ width: `${Math.min(100, pct)}%` }} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 card p-5">
          <div className="flex items-start justify-between mb-3 gap-3">
            <div>
              <h4 className="text-sm font-semibold text-slate-800">Кунлик харажат динамикаси</h4>
              <p className="text-xs text-slate-400">{days} кун ({periodLabel} бўйича) — Режа vs Амалий</p>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 justify-end items-center">
              {totalPlanned > 0 && (
                <div className="flex items-center gap-1.5 text-[10px] text-indigo-500 font-semibold">
                  <svg width="20" height="10"><line x1="0" y1="5" x2="20" y2="5" stroke="#6366F1" strokeWidth="2" strokeDasharray="5 3" /></svg>
                  Режа
                </div>
              )}
              <div className="flex items-center gap-1.5 text-[10px] text-emerald-600 font-semibold">
                <svg width="20" height="10"><line x1="0" y1="5" x2="20" y2="5" stroke="#10B981" strokeWidth="2.5" /></svg>
                Амалий
              </div>
              <div className="flex items-center gap-1.5 text-[10px] text-red-500 font-semibold">
                <div className="w-4 h-2.5 rounded-sm bg-red-400 opacity-60" />
                {totalPlanned === 0 ? 'Режасиз' : 'Ошиқ харажат'}
              </div>
            </div>
          </div>

          {totalPlanned === 0 && chartData.some(d => d.total > 0) && (
            <div className="flex items-center gap-2 px-3 py-2.5 bg-red-50 border border-red-200 rounded-xl mb-3 text-xs">
              <AlertTriangle size={14} className="text-red-500 shrink-0" />
              <div className="flex-1">
                <span className="font-bold text-red-700">Тасдиқланган Смета мавжуд эмас</span>
                <span className="text-red-500"> — барча харажатлар режасиз қилинмоқда!</span>
              </div>
              <a href="/smeta" className="text-red-600 font-semibold hover:underline whitespace-nowrap">Смета яратиш →</a>
            </div>
          )}

          <div className="relative">
            {isFetching && (
              <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-white/60 backdrop-blur-[2px]">
                <div className="flex items-center gap-2.5 bg-white border border-slate-200 shadow-md rounded-2xl px-4 py-2.5">
                  <svg className="animate-spin w-4 h-4 text-indigo-500" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                  </svg>
                  <span className="text-xs font-semibold text-slate-600">Юкланмоқда...</span>
                </div>
              </div>
            )}
            {chartData.some(d => d.total > 0 || d.planned > 0) ? (
              <ResponsiveContainer width="100%" height={230}>
                <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="sg-plan" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366F1" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="#6366F1" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="sg-actual" x1="0" y1="0" x2="0" y2="1">
                      <stop offset={`${Math.max(0, planTopPct - 3)}%`} stopColor="#EF4444" stopOpacity={0.38} />
                      <stop offset={`${planTopPct}%`} stopColor="#EF4444" stopOpacity={0.2} />
                      <stop offset={`${planTopPct}%`} stopColor="#10B981" stopOpacity={0.25} />
                      <stop offset="100%" stopColor="#10B981" stopOpacity={0.03} />
                    </linearGradient>
                    <linearGradient id="sg-noplan" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#EF4444" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#EF4444" stopOpacity={0.04} />
                    </linearGradient>
                  </defs>

                  <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#94A3B8' }} axisLine={false} tickLine={false}
                    interval={days <= 30 ? tickInterval : 0} />
                  <YAxis tick={{ fontSize: 10, fill: '#94A3B8' }} axisLine={false} tickLine={false} tickFormatter={fmtM} />
                  <Tooltip content={<AreaTooltip />} />

                  {totalPlanned > 0 && (
                    <Area type="monotone" dataKey="planned" name="Режа"
                      stroke="#6366F1" strokeWidth={2} strokeDasharray="7 4"
                      fill="url(#sg-plan)" dot={false} activeDot={false} />
                  )}

                  <Area type="monotone" dataKey="total" name="Амалий"
                    stroke={totalPlanned === 0 ? '#EF4444' : '#10B981'} strokeWidth={2.5}
                    fill={totalPlanned === 0 ? 'url(#sg-noplan)' : 'url(#sg-actual)'}
                    dot={false}
                    activeDot={{ r: 5, fill: totalPlanned === 0 ? '#EF4444' : '#10B981', stroke: '#fff', strokeWidth: 2 }} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex flex-col items-center justify-center h-48 text-slate-300">
                <Receipt size={32} className="mb-2" />
                <p className="text-sm">Бу даврда харажат йўқ</p>
              </div>
            )}
          </div>
        </div>

        <div className="card p-5">
          <h4 className="text-sm font-semibold text-slate-800 mb-1">Тоифа бўйича</h4>
          <p className="text-xs text-slate-400 mb-3">Давр харажати тақсимоти</p>
          {catPieData.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={160}>
                <PieChart>
                  <Pie data={catPieData} cx="50%" cy="50%" innerRadius={46} outerRadius={66} paddingAngle={2} dataKey="value">
                    {catPieData.map((c, i) => <Cell key={i} fill={c.color} />)}
                  </Pie>
                  <Tooltip formatter={(v, name) => [formatCurrency(v), name]} contentStyle={{ borderRadius: '8px', fontSize: '11px', border: '1px solid #E2E8F0' }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2 mt-1">
                {catPieData.map((c, i) => {
                  const pct2 = periodActual > 0 ? Math.round((c.value / periodActual) * 100) : 0;
                  return (
                    <div key={i} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                        <span className="text-xs text-slate-600 truncate">{c.name}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] text-slate-400">{pct2}%</span>
                        <span className="text-xs font-bold text-slate-800">{fmtM(c.value)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center h-40 text-slate-300">
              <Package size={28} className="mb-2" />
              <p className="text-xs">Маълумот йўқ</p>
            </div>
          )}
        </div>
      </div>

      {topStages?.length > 0 && (
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h4 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
              <Layers size={13} className="text-indigo-500" />Этаплар бўйича бюджет ҳолати
            </h4>
            <a href="/smeta" className="text-xs text-indigo-600 font-medium hover:underline">Тўлиқ Смета →</a>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-100">
                  <th className="text-left pb-2 text-[10px] font-bold text-slate-400 uppercase tracking-wide">Лойиҳа босқичи</th>
                  <th className="text-right pb-2 text-[10px] font-bold text-slate-400 uppercase tracking-wide px-3">Режа</th>
                  <th className="text-right pb-2 text-[10px] font-bold text-slate-400 uppercase tracking-wide px-3">Амалий</th>
                  <th className="text-right pb-2 text-[10px] font-bold text-slate-400 uppercase tracking-wide px-3">Фарқ</th>
                  <th className="pb-2 text-[10px] font-bold text-slate-400 uppercase tracking-wide w-35 px-3">Бажарилиш</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {topStages.map((s, i) => {
                  const used = s.planned > 0 ? Math.round((s.actual / s.planned) * 100) : (s.actual > 0 ? 999 : 0);
                  const over = s.variance > 0 && s.planned > 0;
                  const under = s.variance < 0;
                  return (
                    <tr key={i} className={`${over ? 'bg-red-50/30' : ''} hover:bg-slate-50/40 transition-colors`}>
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-2">
                          {s.smetaStatus === 'approved'
                            ? <ShieldCheck size={11} className="text-emerald-500 shrink-0" />
                            : <Layers size={11} className="text-slate-400 shrink-0" />}
                          <div>
                            <p className="font-semibold text-slate-800">{s.stageName}</p>
                            <p className="text-[10px] text-slate-400">{s.projectName}</p>
                          </div>
                        </div>
                      </td>
                      <td className="text-right px-3 py-2.5 text-slate-500">
                        {s.planned > 0 ? <CompactAmount amount={s.planned} /> : <span className="text-slate-300">—</span>}
                      </td>
                      <td className="text-right px-3 py-2.5 font-semibold text-slate-800">
                        {s.actual > 0 ? <CompactAmount amount={s.actual} /> : <span className="text-slate-300">—</span>}
                      </td>
                      <td className={`text-right px-3 py-2.5 font-bold ${over ? 'text-red-600' : under ? 'text-emerald-600' : 'text-slate-400'}`}>
                        {s.variance !== 0 ? <CompactAmount amount={s.variance} prefix={over ? '+' : ''} /> : '—'}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div className={`h-full rounded-full ${over ? 'bg-red-400' : used > 80 ? 'bg-amber-400' : 'bg-emerald-400'}`}
                              style={{ width: `${Math.min(100, used)}%` }} />
                          </div>
                          <span className={`text-[10px] font-bold w-8 text-right ${over ? 'text-red-600' : 'text-slate-500'}`}>
                            {s.planned > 0 ? `${used}%` : '—'}
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
