import { useQuery } from '@tanstack/react-query';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, PieChart, Pie, Cell, Legend, LabelList,
} from 'recharts';
import {
  Building2, DollarSign, TrendingUp, TrendingDown, Activity,
  AlertTriangle, Home,
} from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { KpiCard } from '../../components/common/KpiCard';
import { PageSkeleton } from '../../components/common/Skeleton';
import { StatusBadge } from '../../components/common/Badge';
import { formatCurrency, formatPercent, formatDate } from '../../utils/format';
import { CompactAmount } from '../../components/common/CompactAmount';
import { costPerLivingSqm, LIVING_AREA_MISSING } from '../../utils/livingArea';
import { DashboardConfigContext } from './context';
import { PIE_COLORS } from './constants';
import { fmtM } from './utils';
import { ApartmentStatsWidget } from './components/ApartmentStatsWidget';
import { SmetaWidget } from './components/SmetaWidget';

export default function DashboardPage({ apiConfig, actions, apartmentStatsFooter }) {
  const { data: fin, isLoading } = useQuery({
    queryKey: [apiConfig.queryKeyFinance],
    queryFn: () => api.get(apiConfig.financeDashboardApi),
    select: r => r.data,
  });

  const { data: cashflowQuery } = useQuery({
    queryKey: [apiConfig.queryKeyCashflow, 6],
    queryFn: () => api.get(apiConfig.cashflowApi),
    select: r => r.data,
    enabled: !apiConfig.cashflowEmbedded && !!apiConfig.cashflowApi,
  });

  const cashflow = apiConfig.cashflowEmbedded ? (fin?.cashflow || []) : (cashflowQuery || []);

  const { data: projects } = useQuery({
    queryKey: [apiConfig.queryKeyProjectsDash],
    queryFn: () => api.get(`${apiConfig.projectsApi}${apiConfig.projectsDashParams}`),
    select: r => r.data,
  });

  const { data: sourceStats } = useQuery({
    queryKey: [apiConfig.queryKeySourceStats],
    queryFn: () => api.get(apiConfig.clientsSourceStatsApi),
    select: r => r.data,
  });

  if (isLoading) return <PageWrapper title="Бош саҳифа"><PageSkeleton body="dashboard" stats={6} /></PageWrapper>;

  const kpis = [
    { title: 'Актив Объектлар', value: fin?.activeProjects ?? 0,   icon: Building2,    iconBg: 'bg-blue-50',    iconColor: 'text-blue-600',    trend: 2 },
    { title: 'Умумий Даромад',  amount: fin?.totalRevenue,         icon: DollarSign,   iconBg: 'bg-emerald-50', iconColor: 'text-emerald-600', trend: 12 },
    ...(apiConfig.showExtendedKpis ? [
      { title: 'Умумий Харажат',  amount: fin?.totalBudgetActual,    icon: TrendingDown, iconBg: 'bg-amber-50',   iconColor: 'text-amber-600',   trend: -3 },
      { title: 'Соф Фойда',       amount: fin?.grossProfit,          icon: TrendingUp,   iconBg: 'bg-green-50',   iconColor: 'text-green-600',   trend: 8 },
      { title: 'ROI',             value: formatPercent(fin?.roi),    icon: Activity,     iconBg: 'bg-purple-50',  iconColor: 'text-purple-600',  trend: 5 },
    ] : []),
    { title: 'Дебиторлик',      amount: fin?.totalDebt,            icon: AlertTriangle,iconBg: 'bg-red-50',     iconColor: 'text-red-500',     alert: (fin?.totalDebt || 0) > 0 },
    { title: 'Квартиралар',     value: fin?.apartmentStats?.total ?? 0, icon: Home,   iconBg: 'bg-sky-50',     iconColor: 'text-sky-600' },
    { title: 'Сотилган',        value: fin?.apartmentStats?.sold  ?? 0, icon: Home,   iconBg: 'bg-emerald-50', iconColor: 'text-emerald-600' },
  ];

  const aptPieData = fin?.apartmentStats ? [
    { name: 'Сотилган', value: fin.apartmentStats.sold },
    { name: 'Банд', value: fin.apartmentStats.reserved },
    { name: 'Бўш', value: fin.apartmentStats.available },
  ].filter(d => d.value > 0) : [];

  return (
    <DashboardConfigContext.Provider value={apiConfig}>
    <PageWrapper title="Бош саҳифа" subtitle="Умумий кўрсаткичлар — реал вақт" actions={actions}>
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-4 gap-4">
        {kpis.map((k, i) => <KpiCard key={i} {...k} />)}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 card p-5">
          <h3 className="text-sm font-semibold text-slate-800 mb-4">Пул Оқими</h3>
          {cashflow?.length ? (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={cashflow} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="gIncome" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1B4FD8" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="#1B4FD8" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gExpense" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#DC2626" stopOpacity={0.1} />
                    <stop offset="95%" stopColor="#DC2626" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#94A3B8' }} axisLine={false} tickLine={false} tickFormatter={fmtM} />
                <Tooltip
                  formatter={(v, name) => [formatCurrency(v), name === 'income' ? 'Даромад' : 'Харажат']}
                  contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                />
                <Area type="monotone" dataKey="income" name="Даромад" stroke="#1B4FD8" strokeWidth={2} fill="url(#gIncome)" />
                <Area type="monotone" dataKey="expense" name="Харажат" stroke="#DC2626" strokeWidth={2} fill="url(#gExpense)" />
              </AreaChart>
            </ResponsiveContainer>
          ) : <p className="text-sm text-slate-400 text-center py-10">Маълумот йўқ</p>}
        </div>

        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-800 mb-4">Квартира Ҳолати</h3>
          {aptPieData.length ? (
            <>
              <ResponsiveContainer width="100%" height={160}>
                <PieChart>
                  <Pie data={aptPieData} cx="50%" cy="50%" innerRadius={48} outerRadius={68} paddingAngle={3} dataKey="value">
                    {aptPieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2 mt-2">
                {aptPieData.map((item, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: PIE_COLORS[i] }} />
                      <span className="text-xs text-slate-600">{item.name}</span>
                    </div>
                    <span className="text-xs font-bold text-slate-800">{item.value}</span>
                  </div>
                ))}
              </div>
            </>
          ) : <p className="text-sm text-slate-400 text-center py-10">Маълумот йўқ</p>}
        </div>
      </div>

      {sourceStats?.stats?.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 card p-5">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-sm font-semibold text-slate-800">Мижозлар Манбаи Таҳлили</h3>
              <span className="text-xs text-slate-400">Жами: <span className="font-semibold text-slate-600">{sourceStats.total}</span> мижоз</span>
            </div>
            <p className="text-xs text-slate-400 mb-4">Қайси манбадан келган ва қанчаси квартира сотиб олган</p>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={sourceStats.stats} margin={{ top: 5, right: 5, left: 0, bottom: 0 }} barCategoryGap="30%">
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#94A3B8' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                  formatter={(value, name) => [value, name === 'total' ? 'Жами мижозлар' : 'Квартира харидорлари']}
                />
                <Legend
                  formatter={name => name === 'total' ? 'Жами мижозлар' : 'Квартира харидорлари'}
                  wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                />
                <Bar dataKey="total" name="total" fill="#BFDBFE" radius={[4, 4, 0, 0]}>
                  <LabelList dataKey="total" position="top" style={{ fontSize: '10px', fill: '#64748B' }} />
                </Bar>
                <Bar dataKey="buyers" name="buyers" fill="#1B4FD8" radius={[4, 4, 0, 0]}>
                  <LabelList dataKey="buyers" position="top" style={{ fontSize: '10px', fill: '#1B4FD8' }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-800 mb-4">Конверсия Кўрсаткичлари</h3>
            <div className="space-y-3">
              {sourceStats.stats.slice(0, 7).map((s, i) => (
                <div key={s.source}>
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold flex items-center justify-center">{i + 1}</span>
                      <span className="text-xs font-medium text-slate-700">{s.label}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-slate-400">{s.buyers}/{s.total}</span>
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${s.conversion >= 50 ? 'bg-emerald-50 text-emerald-700' :
                          s.conversion >= 25 ? 'bg-amber-50 text-amber-700' :
                            'bg-slate-100 text-slate-500'
                        }`}>{s.conversion}%</span>
                    </div>
                  </div>
                  <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${s.conversion >= 50 ? 'bg-emerald-500' :
                          s.conversion >= 25 ? 'bg-amber-400' :
                            'bg-blue-400'
                        }`}
                      style={{ width: `${s.conversion}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <ApartmentStatsWidget footer={apartmentStatsFooter} />

      {apiConfig.showSmeta && (
      <div className="grid grid-cols-1 gap-4">
        <SmetaWidget />
      </div>
      )}

      <div className="table-wrap">
        <div className="card-header">
          <h3 className="text-sm font-semibold text-slate-800">Жараёндаги Объектлар</h3>
          <a href={apiConfig.projectsLink} className="text-xs text-blue-600 font-medium hover:underline">Барчасини кўриш →</a>
        </div>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                {(apiConfig.showSmeta
                  ? ['Объект', 'Манзил', 'Ҳолат', 'Режа бюджет', 'Амалий бюджет', 'Таннарх 1 м²', 'Тугаш санаси']
                  : ['Объект', 'Манзил', 'Ҳолат', 'Режа бюджет', 'Амалий бюджет', 'Тугаш санаси']
                ).map(h => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(projects || []).map(p => {
                const used = p.budget?.planned > 0 ? (p.budget.actual / p.budget.planned) * 100 : 0;
                const perM2 = costPerLivingSqm(p.budget?.planned, p.livingArea);
                return (
                  <tr key={p._id}>
                    <td className="font-medium text-slate-900">{p.name}</td>
                    <td className="text-slate-400 text-xs max-w-35 truncate">{p.address}</td>
                    <td><StatusBadge status={p.status} /></td>
                    <td><CompactAmount amount={p.budget?.planned} /></td>
                    <td>
                      <div>
                        <div className="text-xs text-slate-700 mb-1"><CompactAmount amount={p.budget?.actual} /></div>
                        <div className="progress-track w-24">
                          <div className={`progress-fill ${used > 100 ? 'bg-red-500' : used > 80 ? 'bg-amber-500' : 'bg-blue-500'}`} style={{ width: `${Math.min(used, 100)}%` }} />
                        </div>
                      </div>
                    </td>
                    {apiConfig.showSmeta && (
                      <td>
                        {perM2.missing
                          ? <span className="text-xs font-semibold text-amber-600">{LIVING_AREA_MISSING}</span>
                          : <CompactAmount amount={perM2.value} />}
                      </td>
                    )}
                    <td className="text-slate-400 text-xs">{formatDate(p.endDate)}</td>
                  </tr>
                );
              })}
              {(!projects?.length) && (
                <tr><td colSpan={apiConfig.showSmeta ? 7 : 6} className="py-10 text-center text-slate-400 text-sm">Актив объектлар йўқ</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </PageWrapper>
    </DashboardConfigContext.Provider>
  );
}

