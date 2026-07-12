import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell,
} from 'recharts';
import {
  TrendingUp, Award, ShoppingBag, Wallet, Target, Users,
  ChevronLeft, ChevronRight, ChevronDown, ChevronUp,
  Building2, Home, Trophy, Medal, PenLine,
} from 'lucide-react';
import api from '../../api';
import { formatCurrency } from '../../utils/format';
import { PageWrapper } from '../../components/layout/PageWrapper';

const MONTHS = [
  'Январ','Феврал','Март','Апрел','Май','Июн',
  'Июл','Август','Сентябр','Октябр','Ноябр','Декабр',
];
function parseMonth(m) {
  const [y, mo] = m.split('-').map(Number);
  return { year: y, month: mo };
}
function prevMonth(m) {
  const { year, month } = parseMonth(m);
  const d = new Date(year, month - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
}
function nextMonth(m) {
  const { year, month } = parseMonth(m);
  const d = new Date(year, month, 1);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
}
function monthLabel(m) {
  const { year, month } = parseMonth(m);
  return `${MONTHS[month-1]} ${year}`;
}
function formatDate(d) {
  if (!d) return '—';
  const dt = new Date(d);
  return `${dt.getDate()} ${MONTHS[dt.getMonth()]}`;
}

function kpiColor(pct) {
  if (pct === null) return '#94a3b8';
  return pct >= 100 ? '#10b981' : pct >= 70 ? '#3b82f6' : '#f59e0b';
}
function kpiBg(pct) {
  if (pct === null) return 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400';
  return pct >= 100
    ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300'
    : pct >= 70
    ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
    : 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300';
}

function KpiBar({ percent, height = 'h-2.5' }) {
  const pct = Math.min(percent ?? 0, 150);
  const color = kpiColor(percent);
  return (
    <div className="flex items-center gap-2">
      <div className={`flex-1 ${height} bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden`}>
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${Math.min(pct, 100)}%`, backgroundColor: color }}
        />
      </div>
      <span className="text-xs font-bold w-10 text-right tabular-nums" style={{ color }}>
        {percent !== null ? `${percent}%` : '—'}
      </span>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, sub, color = 'blue' }) {
  const palettes = {
    blue:   'bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400',
    green:  'bg-green-100 dark:bg-green-900/40 text-green-600 dark:text-green-400',
    purple: 'bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-400',
    amber:  'bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400',
  };
  return (
    <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5">
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm text-slate-500 dark:text-slate-400">{label}</span>
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${palettes[color]}`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
      <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-400">{sub}</div>}
    </div>
  );
}

function Podium({ employees }) {
  const top = employees.slice(0, 3);
  if (top.length < 1) return null;

  const order = top.length >= 3 ? [top[1], top[0], top[2]] : top.length === 2 ? [top[1], top[0]] : [top[0]];
  const heights = ['h-20', 'h-28', 'h-14'];
  const medals  = [
    <Medal className="w-5 h-5 text-slate-400" />,
    <Trophy className="w-6 h-6 text-yellow-500" />,
    <Medal className="w-5 h-5 text-amber-600" />,
  ];
  const ranks = top.length >= 3 ? [2, 1, 3] : top.length === 2 ? [2, 1] : [1];

  return (
    <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6">
      <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-6 text-center">
        🏆 Ойнинг энг яхши сотувчилари
      </h3>
      <div className="flex items-end justify-center gap-4">
        {order.map((emp, i) => {
          const rank = ranks[i];
          const h    = heights[i];
          return (
            <div key={emp.employeeId} className="flex flex-col items-center gap-2 min-w-22.5">
              <div className={`relative`}>
                <div className="w-12 h-12 rounded-full bg-linear-to-br from-blue-400 to-purple-500 flex items-center justify-center text-white font-bold text-lg shadow-md">
                  {emp.lastName?.[0]}{emp.firstName?.[0]}
                </div>
                <div className="absolute -top-2 -right-2">{medals[i]}</div>
              </div>
              <div className="text-center">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate max-w-22.5">
                  {emp.lastName} {emp.firstName?.[0]}.
                </div>
                <div className={`text-xs px-1.5 py-0.5 rounded-full font-bold mt-0.5 ${kpiBg(emp.kpiPercent)}`}>
                  {emp.kpiPercent !== null ? `${emp.kpiPercent}%` : '—'}
                </div>
              </div>
              <div
                className={`w-20 ${h} rounded-t-xl flex items-end justify-center pb-2 font-bold text-white text-lg
                  ${rank === 1
                    ? 'bg-linear-to-t from-yellow-500 to-yellow-400'
                    : rank === 2
                    ? 'bg-linear-to-t from-slate-400 to-slate-300'
                    : 'bg-linear-to-t from-amber-600 to-amber-500'
                  }`}
              >
                {rank}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function nextTierInfo(emp) {
  if (!emp.bonusTiers || emp.bonusTiers.length === 0) return null;
  const pct = emp.kpiPercent ?? 0;
  const sorted = [...emp.bonusTiers].sort((a, b) => a.minPercent - b.minPercent);
  const next = sorted.find(t => t.minPercent > pct);
  if (!next) return null;
  const plan   = emp.kpiPlan || 0;
  const needed = plan > 0 ? Math.round(plan * (next.minPercent - pct) / 100) : 0;
  return { minPercent: next.minPercent, bonusAmount: next.bonusAmount, needed };
}

function EmployeeRow({ emp, rank }) {
  const [open, setOpen] = useState(false);
  const hasItems = emp.salesItems?.length > 0;

  return (
    <>
      <tr
        className={`hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors ${hasItems ? 'cursor-pointer' : ''}`}
        onClick={() => hasItems && setOpen(o => !o)}
      >
        <td className="px-4 py-3">
          <span className={`w-7 h-7 inline-flex items-center justify-center rounded-full text-xs font-bold
            ${rank <= 3
              ? 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300'
              : 'text-slate-400'
            }`}>
            {rank}
          </span>
        </td>

        <td className="px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-linear-to-br from-blue-400 to-indigo-500 flex items-center justify-center text-white font-bold text-xs shrink-0">
              {emp.lastName?.[0]}{emp.firstName?.[0]}
            </div>
            <div>
              <div className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
                {emp.lastName} {emp.firstName}
              </div>
              <div className="text-xs text-slate-400">{emp.position || emp.department}</div>
            </div>
          </div>
        </td>

        <td className="px-4 py-3 text-center">
          <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold
            ${emp.salesCount > 0
              ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300'
              : 'bg-slate-100 text-slate-400 dark:bg-slate-700 dark:text-slate-500'
            }`}>
            <Home className="w-3 h-3" />
            {emp.salesCount} та
          </span>
        </td>

        <td className="px-4 py-3 text-right">
          <div className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {formatCurrency(emp.salesAmount)}
          </div>
          {emp.kpiPlan > 0 && (
            <div className="text-xs text-slate-400">
              Режа: {formatCurrency(emp.kpiPlan)}
            </div>
          )}
          {(emp.aptAmount > 0 || emp.manualAmount > 0) && (
            <div className="flex items-center gap-1.5 justify-end mt-0.5 flex-wrap">
              {emp.aptAmount > 0 && (
                <span className="text-xs px-1.5 py-0.5 rounded bg-purple-100 text-purple-600 dark:bg-purple-900/30 dark:text-purple-300 tabular-nums">
                  🏠 {formatCurrency(emp.aptAmount)}
                </span>
              )}
              {emp.manualAmount > 0 && (
                <span className="text-xs px-1.5 py-0.5 rounded bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-300 tabular-nums">
                  <PenLine className="w-2.5 h-2.5 inline" /> {formatCurrency(emp.manualAmount)}
                </span>
              )}
            </div>
          )}
        </td>

        <td className="px-4 py-3 min-w-44">
          <div className="flex items-center gap-2 mb-1">
            <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${kpiBg(emp.kpiPercent)}`}>
              {emp.kpiPercent !== null ? `${emp.kpiPercent}%` : 'Режа йўқ'}
            </span>
          </div>
          <KpiBar percent={emp.kpiPercent} />
          {(() => {
            const next = nextTierInfo(emp);
            if (!next) return null;
            return (
              <div className="text-xs text-slate-400 mt-1">
                {next.minPercent}% га {formatCurrency(next.needed)} керак → +{formatCurrency(next.bonusAmount)}
              </div>
            );
          })()}
        </td>

        <td className="px-4 py-3 text-right">
          {emp.commission > 0
            ? <span className="text-green-600 dark:text-green-400 font-semibold tabular-nums">+{formatCurrency(emp.commission)}</span>
            : <span className="text-slate-300 dark:text-slate-600">—</span>
          }
          {emp.commissionPercent > 0 && (
            <div className="text-xs text-slate-400">{emp.commissionPercent}%</div>
          )}
        </td>

        <td className="px-4 py-3 text-right">
          {emp.kpiBonus > 0
            ? <span className="text-blue-600 dark:text-blue-400 font-semibold tabular-nums">+{formatCurrency(emp.kpiBonus)}</span>
            : <span className="text-slate-300 dark:text-slate-600">—</span>
          }
        </td>

        <td className="px-4 py-3 text-right">
          <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {formatCurrency(emp.estimatedTotal)}
          </span>
        </td>

        <td className="px-3 py-3 w-8 text-slate-300">
          {hasItems && (open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />)}
        </td>
      </tr>

      {open && hasItems && (
        <tr className="bg-blue-50/50 dark:bg-blue-900/10">
          <td colSpan={9} className="px-6 py-3">
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
              Сотилган объектлар
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
              {emp.salesItems.map((item, i) => {
                const isManual = item.sourceType === 'manual';
                return (
                  <div
                    key={item.saleId || i}
                    className="flex items-start gap-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-100 dark:border-slate-700 p-3"
                  >
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      isManual
                        ? 'bg-blue-100 dark:bg-blue-900/40'
                        : 'bg-purple-100 dark:bg-purple-900/40'
                    }`}>
                      {isManual
                        ? <PenLine className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        : <Building2 className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                      }
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        {isManual ? (
                          <>
                            <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                              {item.description || item.category?.name || 'Қўлда сотиш'}
                            </span>
                            {item.category && (
                              <span className="px-1.5 py-0.5 rounded text-xs font-medium text-white" style={{ backgroundColor: item.category.color || '#3b82f6' }}>
                                {item.category.name}
                              </span>
                            )}
                          </>
                        ) : (
                          <>
                            <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                              {item.project || '—'}
                            </span>
                            {item.apartment && (
                              <span className="px-1.5 py-0.5 bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 rounded text-xs font-mono">
                                №{item.apartment.number}
                              </span>
                            )}
                          </>
                        )}
                      </div>
                      {!isManual && item.apartment && (
                        <div className="text-xs text-slate-400 mt-0.5">
                          {item.apartment.floor}-қават · {item.apartment.rooms} хона · {item.apartment.area} м²
                        </div>
                      )}
                      {(item.client || item.clientName) && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          👤 {item.client || item.clientName}
                        </div>
                      )}
                      <div className="flex items-center justify-between mt-1">
                        <span className="text-xs text-slate-400">{formatDate(item.saleDate)}</span>
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatCurrency(item.totalPrice)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

export default function HrmSalesAnalytics() {
  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7));
  const isFuture = period > new Date().toISOString().slice(0, 7);

  const { data, isLoading } = useQuery({
    queryKey: ['hrm-analytics-sales', period],
    queryFn:  () => api.get('/hrm/analytics/sales', { params: { period } }),
    select:   r => r.data?.data || r.data,
  });

  const { data: kpiData } = useQuery({
    queryKey: ['hrm-analytics-kpi', period],
    queryFn:  () => api.get('/hrm/analytics/kpi-summary', { params: { period } }),
    select:   r => r.data?.data || r.data,
  });

  const employees = data?.employees || [];
  const totals    = data?.totals    || {};

  const chartData = employees.slice(0, 8).map(e => ({
    name:   `${e.lastName} ${e.firstName?.[0]}.`,
    amount: e.salesAmount,
    kpi:    e.kpiPercent,
  }));

  return (
    <PageWrapper title="Сотишлар ва KPI">

      <div className="flex flex-wrap items-center gap-3 mb-6">
        <div className="flex items-center gap-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-sm overflow-hidden">
          <button
            onClick={() => setPeriod(prevMonth(period))}
            className="px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
          >
            <ChevronLeft className="w-4 h-4 text-slate-500" />
          </button>
          <span className="px-5 py-2 text-sm font-semibold text-slate-800 dark:text-slate-100 min-w-44 text-center border-x border-slate-100 dark:border-slate-700">
            {monthLabel(period)}
          </span>
          <button
            onClick={() => setPeriod(nextMonth(period))}
            disabled={isFuture}
            className="px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-30"
          >
            <ChevronRight className="w-4 h-4 text-slate-500" />
          </button>
        </div>

        {kpiData?.avgKpi > 0 && (
          <div className="ml-auto flex items-center gap-2 px-4 py-2 bg-blue-50 dark:bg-blue-900/20 rounded-xl border border-blue-100 dark:border-blue-800">
            <Target className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span className="text-sm font-semibold text-blue-700 dark:text-blue-300">
              Ўртача KPI: {kpiData.avgKpi}%
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard icon={Users}       label="Сотувчилар"    value={employees.length}                          color="blue"   />
        <StatCard icon={Home}        label="Сотилган объект" value={`${totals.totalSales || 0} та`}          color="purple" />
        <StatCard icon={TrendingUp}  label="Умумий тушум"  value={formatCurrency(totals.totalAmount || 0)}   color="green"  />
        <StatCard
          icon={Wallet}
          label="Комиссия + Бонус"
          value={formatCurrency((totals.totalCommission || 0) + (totals.totalKpiBonus || 0))}
          sub={`Ком: ${formatCurrency(totals.totalCommission || 0)} · Бонус: ${formatCurrency(totals.totalKpiBonus || 0)}`}
          color="amber"
        />
      </div>

      {isLoading ? (
        <div className="py-20 text-center text-slate-400 text-sm">Юкланмоқда...</div>
      ) : employees.length === 0 ? (
        <div className="py-20 text-center">
          <ShoppingBag className="w-12 h-12 text-slate-200 dark:text-slate-700 mx-auto mb-3" />
          <div className="text-slate-500 font-medium">Маълумот топилмади</div>
          <div className="text-slate-400 text-sm mt-1">
            Ходим профилида userId ва KPI режасини белгиланг
          </div>
        </div>
      ) : (
        <>
          {employees.filter(e => e.salesCount > 0).length >= 1 && (
            <div className="mb-6">
              <Podium employees={employees.filter(e => e.salesCount > 0)} />
            </div>
          )}

          {chartData.some(d => d.amount > 0) && (
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 mb-6">
              <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Сотувчилар рейтинги
              </h3>
              <p className="text-xs text-slate-400 mb-4">Сотилган объектларнинг умумий суммаси бўйича</p>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={chartData} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    tickFormatter={v =>
                      v >= 1e9 ? `${(v/1e9).toFixed(1)}млрд`
                      : v >= 1e6 ? `${(v/1e6).toFixed(0)}M`
                      : v
                    }
                  />
                  <Tooltip formatter={v => formatCurrency(v)} />
                  <Bar dataKey="amount" name="Сотиш суммаси" radius={[6, 6, 0, 0]}>
                    {chartData.map((e, i) => (
                      <Cell key={i} fill={kpiColor(e.kpi)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <div className="flex items-center gap-5 mt-3 text-xs text-slate-400 justify-center">
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-green-500 inline-block" /> 100%+ KPI
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-blue-500 inline-block" /> 70–100%
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-yellow-400 inline-block" /> &lt;70%
                </span>
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">Сотувчилар жадвали</h3>
                <p className="text-xs text-slate-400 mt-0.5">Қаторни босиб сотилган объектларни кўринг</p>
              </div>
              <Award className="w-5 h-5 text-amber-400" />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/60">
                  <tr>
                    <th className="px-4 py-3 text-left font-medium text-slate-500 w-12">#</th>
                    <th className="px-4 py-3 text-left font-medium text-slate-500">Сотувчи</th>
                    <th className="px-4 py-3 text-center font-medium text-slate-500">Объект</th>
                    <th className="px-4 py-3 text-right font-medium text-slate-500">Сумма / Режа</th>
                    <th className="px-4 py-3 text-left font-medium text-slate-500 min-w-40">KPI</th>
                    <th className="px-4 py-3 text-right font-medium text-slate-500">Комиссия</th>
                    <th className="px-4 py-3 text-right font-medium text-slate-500">Бонус</th>
                    <th className="px-4 py-3 text-right font-medium text-slate-500">Жами маош</th>
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {employees.map((e, idx) => (
                    <EmployeeRow key={e.employeeId} emp={e} rank={idx + 1} />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </PageWrapper>
  );
}
