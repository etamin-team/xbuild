import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Users, TrendingUp, Wallet, ShoppingBag, Target, Award,
  ChevronDown, ChevronUp, CalendarCheck, Clock, AlertCircle,
  CheckCircle2, XCircle, Search,
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell,
} from 'recharts';
import api from '../../api';
import { formatCurrency, formatCurrencyCompact } from '../../utils/format';
import { PageWrapper } from '../../components/layout/PageWrapper';

function getCurrentPeriod() {
  return new Date().toISOString().slice(0, 7);
}

const KPI_COLOR = (pct) =>
  pct >= 100 ? '#10b981' : pct >= 70 ? '#3b82f6' : '#f59e0b';

const KPI_BADGE = (level) =>
  level === 'excellent'
    ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300'
    : level === 'good'
    ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
    : level === 'low'
    ? 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300'
    : 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400';

const STATUS_COLORS = {
  active:    'bg-green-100 text-green-700',
  probation: 'bg-blue-100 text-blue-700',
  on_leave:  'bg-yellow-100 text-yellow-700',
};
const STATUS_LABELS = {
  active: 'Фаол', probation: 'Синов', on_leave: 'Таътилда',
};
const PAYROLL_BADGE = {
  draft:    'bg-slate-100 text-slate-600',
  approved: 'bg-blue-100 text-blue-700',
  paid:     'bg-green-100 text-green-700',
};
const PAYROLL_LABEL = { draft: 'Қоралама', approved: 'Тасдиқ', paid: 'Тўланди' };

function ProgressBar({ value, max, color = '#3b82f6', height = 6 }) {
  const pct = max > 0 ? Math.min((value / max) * 100, 100) : 0;
  return (
    <div
      className="w-full rounded-full overflow-hidden bg-slate-100 dark:bg-slate-700"
      style={{ height }}
    >
      <div
        className="h-full rounded-full transition-all"
        style={{ width: `${pct}%`, backgroundColor: color }}
      />
    </div>
  );
}

function Card({ icon: Icon, label, value, sub, color = 'blue' }) {
  const bg = {
    blue:   'bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400',
    green:  'bg-green-100 dark:bg-green-900/40 text-green-600 dark:text-green-400',
    purple: 'bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-400',
    amber:  'bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400',
    rose:   'bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400',
  };
  return (
    <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs text-slate-500">{label}</span>
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${bg[color]}`}>
          <Icon className="w-4 h-4" />
        </div>
      </div>
      <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">{value}</div>
      {sub && <div className="text-xs text-slate-400 mt-1">{sub}</div>}
    </div>
  );
}

function EmployeeRow({ emp, rank }) {
  const [open, setOpen] = useState(false);

  const kpiPct     = emp.kpi?.percent ?? null;
  const kpiLevel   = emp.kpi?.level ?? null;
  const attPct     = emp.attendance?.attendancePct ?? null;
  const attColor   = attPct >= 90 ? '#10b981' : attPct >= 70 ? '#3b82f6' : '#f59e0b';

  return (
    <>
      <tr
        className="hover:bg-slate-50 dark:hover:bg-slate-800/30 cursor-pointer select-none"
        onClick={() => setOpen(o => !o)}
      >
        <td className="px-3 py-3 text-xs text-slate-400 font-bold">{rank}</td>

        <td className="px-3 py-3">
          <div className="flex items-center gap-2">
            {emp.photo ? (
              <img src={emp.photo} alt="" className="w-8 h-8 rounded-full object-cover flex-shrink-0" />
            ) : (
              <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center text-blue-700 dark:text-blue-300 font-bold text-xs flex-shrink-0">
                {emp.lastName?.[0]}{emp.firstName?.[0]}
              </div>
            )}
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {emp.lastName} {emp.firstName}
              </div>
              <div className="text-xs text-slate-400">{emp.employeeCode}</div>
            </div>
          </div>
        </td>

        <td className="px-3 py-3 hidden md:table-cell">
          <div className="text-sm text-slate-700 dark:text-slate-300">{emp.position || '—'}</div>
          <div className="text-xs text-slate-400">{emp.department || '—'}</div>
        </td>

        <td className="px-3 py-3 hidden lg:table-cell">
          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[emp.status] || 'bg-slate-100 text-slate-500'}`}>
            {STATUS_LABELS[emp.status] || emp.status}
          </span>
        </td>

        <td className="px-3 py-3 hidden sm:table-cell">
          <div className="text-xs text-slate-600 dark:text-slate-400 mb-1">
            {emp.attendance.daysPresent}/{emp.attendance.workingDays} кун
            {emp.attendance.overtime > 0 && (
              <span className="ml-1 text-amber-500">+{emp.attendance.overtime}ч</span>
            )}
          </div>
          <ProgressBar
            value={emp.attendance.daysPresent}
            max={emp.attendance.workingDays}
            color={attColor}
            height={5}
          />
          <div className="text-xs mt-0.5 font-medium" style={{ color: attColor }}>
            {attPct !== null ? `${attPct}%` : '—'}
          </div>
        </td>

        <td className="px-3 py-3 hidden md:table-cell">
          {emp.sales.count > 0 ? (
            <div>
              <div className="text-sm font-semibold text-purple-700 dark:text-purple-300">
                {emp.sales.count} та
              </div>
              <div className="text-xs text-slate-400">{formatCurrencyCompact(emp.sales.amount)}</div>
            </div>
          ) : (
            <span className="text-xs text-slate-300">—</span>
          )}
        </td>

        <td className="px-3 py-3 min-w-[130px]">
          {kpiPct !== null ? (
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className={`text-xs px-1.5 py-0.5 rounded-full font-bold ${KPI_BADGE(kpiLevel)}`}>
                  {kpiPct}%
                </span>
              </div>
              <ProgressBar value={kpiPct} max={100} color={KPI_COLOR(kpiPct)} height={5} />
              <div className="text-xs text-slate-400 mt-0.5">
                {formatCurrencyCompact(emp.kpi.actual)} / {formatCurrencyCompact(emp.kpi.plan)}
              </div>
            </div>
          ) : (
            <span className="text-xs text-slate-300">Режа йўқ</span>
          )}
        </td>

        <td className="px-3 py-3 text-right hidden lg:table-cell">
          {emp.kpi.commission > 0 ? (
            <div className="text-sm font-semibold text-green-600 dark:text-green-400">
              +{formatCurrencyCompact(emp.kpi.commission)}
            </div>
          ) : (
            <span className="text-xs text-slate-300">—</span>
          )}
          {emp.kpi.kpiBonus > 0 && (
            <div className="text-xs text-blue-500">+{formatCurrencyCompact(emp.kpi.kpiBonus)}</div>
          )}
        </td>

        <td className="px-3 py-3 text-right hidden xl:table-cell">
          {emp.payroll ? (
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {formatCurrencyCompact(emp.payroll.netSalary)}
              </div>
              <span className={`text-xs px-1.5 py-0.5 rounded-full ${PAYROLL_BADGE[emp.payroll.status]}`}>
                {PAYROLL_LABEL[emp.payroll.status]}
              </span>
            </div>
          ) : (
            <div>
              <div className="text-xs text-slate-400">{formatCurrencyCompact(emp.estimatedSalary)}</div>
              <span className="text-xs text-slate-300">Ҳисобланмади</span>
            </div>
          )}
        </td>

        <td className="px-3 py-3 text-slate-400">
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </td>
      </tr>

      {open && (
        <tr className="bg-blue-50/50 dark:bg-blue-900/10">
          <td colSpan={10} className="px-6 py-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 text-sm">

              <div className="space-y-1">
                <div className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1 mb-2">
                  <CalendarCheck className="w-4 h-4 text-blue-500" /> Давомат
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Иш кунлари:</span>
                  <span className="font-medium">{emp.attendance.workingDays}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Келди:</span>
                  <span className="font-medium text-green-600">{emp.attendance.present}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Ярим кун:</span>
                  <span className="font-medium text-blue-600">{emp.attendance.halfDay}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Келмади:</span>
                  <span className="font-medium text-red-500">{emp.attendance.absent}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Таътил:</span>
                  <span className="font-medium text-yellow-600">{emp.attendance.leave}</span>
                </div>
                {emp.attendance.overtime > 0 && (
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">Сверхурочные:</span>
                    <span className="font-medium text-amber-600">{emp.attendance.overtime}ч</span>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <div className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1 mb-2">
                  <ShoppingBag className="w-4 h-4 text-purple-500" /> Сотишлар
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Сони:</span>
                  <span className="font-bold text-purple-700 dark:text-purple-300">{emp.sales.count} та</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Жами:</span>
                  <span className="font-medium">{formatCurrency(emp.sales.amount)}</span>
                </div>
                {emp.kpi.plan > 0 && (
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">Режа:</span>
                    <span className="font-medium">{formatCurrency(emp.kpi.plan)}</span>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <div className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1 mb-2">
                  <Target className="w-4 h-4 text-green-500" /> KPI
                </div>
                {emp.kpi.percent !== null ? (
                  <>
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">Бажариш:</span>
                      <span className="font-bold" style={{ color: KPI_COLOR(emp.kpi.percent) }}>
                        {emp.kpi.percent}%
                      </span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">Комиссия:</span>
                      <span className="font-medium text-green-600">{formatCurrency(emp.kpi.commission)}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">Бонус:</span>
                      <span className="font-medium text-blue-600">{formatCurrency(emp.kpi.kpiBonus)}</span>
                    </div>
                  </>
                ) : (
                  <div className="text-xs text-slate-400">KPI режа белгиланмаган</div>
                )}
              </div>

              <div className="space-y-1">
                <div className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1 mb-2">
                  <Wallet className="w-4 h-4 text-amber-500" /> Маош
                </div>
                {emp.payroll ? (
                  <>
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">Асосий:</span>
                      <span className="font-medium">{formatCurrency(emp.payroll.baseSalary)}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">Брутто:</span>
                      <span className="font-medium">{formatCurrency(emp.payroll.grossSalary)}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">Ушламалар:</span>
                      <span className="font-medium text-red-500">−{formatCurrency(emp.payroll.totalDeductions)}</span>
                    </div>
                    <div className="flex justify-between text-xs border-t border-slate-200 dark:border-slate-700 pt-1 mt-1">
                      <span className="text-slate-700 dark:text-slate-300 font-semibold">Нетто:</span>
                      <span className="font-bold text-slate-900 dark:text-slate-100">{formatCurrency(emp.payroll.netSalary)}</span>
                    </div>
                    <div className="text-xs mt-1">
                      <span className={`px-1.5 py-0.5 rounded-full ${PAYROLL_BADGE[emp.payroll.status]}`}>
                        {PAYROLL_LABEL[emp.payroll.status]}
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-xs text-slate-400">Маош ҳисобланмаган</div>
                    <div className="flex justify-between text-xs mt-1">
                      <span className="text-slate-500">Тахмин:</span>
                      <span className="font-medium">{formatCurrency(emp.estimatedSalary)}</span>
                    </div>
                  </>
                )}
              </div>

              <div className="space-y-1">
                <div className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1 mb-2">
                  <Award className="w-4 h-4 text-rose-500" /> Баҳолаш
                </div>
                {emp.performance ? (
                  <>
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">Балл:</span>
                      <span className="font-bold">{emp.performance.score}/100</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">Рейтинг:</span>
                      <span className="font-medium capitalize">{emp.performance.rating}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">Ҳолат:</span>
                      <span className="font-medium capitalize">{emp.performance.status}</span>
                    </div>
                  </>
                ) : (
                  <div className="text-xs text-slate-400">Баҳолов ўтказилмаган</div>
                )}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

export default function HrmOverview() {
  const [period, setPeriod] = useState(getCurrentPeriod());
  const [search, setSearch] = useState('');
  const [kpiFilter, setKpi] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['hrm-overview', period],
    queryFn: () => api.get('/hrm/analytics/overview', { params: { period } }),
    select: r => r.data?.data || r.data,
  });

  const employees = data?.employees || [];
  const summary   = data?.summary   || {};

  const filtered = useMemo(() => {
    return employees.filter(e => {
      if (search) {
        const q = search.toLowerCase();
        if (
          !e.firstName?.toLowerCase().includes(q) &&
          !e.lastName?.toLowerCase().includes(q) &&
          !e.position?.toLowerCase().includes(q) &&
          !e.employeeCode?.toLowerCase().includes(q)
        ) return false;
      }
      if (kpiFilter === 'none' && e.kpi.percent !== null) return false;
      if (kpiFilter && kpiFilter !== 'none' && e.kpi.level !== kpiFilter) return false;
      return true;
    });
  }, [employees, search, kpiFilter]);

  const chartData = useMemo(() =>
    employees
      .filter(e => e.sales.amount > 0)
      .slice(0, 8)
      .map(e => ({
        name: `${e.lastName} ${e.firstName?.[0]}.`,
        amount: e.sales.amount,
        kpi: e.kpi.percent,
      })),
    [employees]
  );

  return (
    <PageWrapper title="Ходимлар KPI — умумий кўриниш">
      <div className="flex flex-wrap gap-3 items-center mb-6">
        <div className="flex items-center gap-2">
          <label className="text-sm text-slate-600 dark:text-slate-400 font-medium">Давр:</label>
          <input
            type="month"
            value={period}
            onChange={e => setPeriod(e.target.value)}
            className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Қидириш..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-8 pr-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none w-44"
          />
        </div>
        <select
          value={kpiFilter}
          onChange={e => setKpi(e.target.value)}
          className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none"
        >
          <option value="">Барча KPI</option>
          <option value="excellent">100%+ (Аъло)</option>
          <option value="good">70–100% (Яхши)</option>
          <option value="low">&lt;70% (Паст)</option>
          <option value="none">Режа йўқ</option>
        </select>
        <div className="ml-auto flex items-center gap-2 px-4 py-2 bg-blue-50 dark:bg-blue-900/20 rounded-xl border border-blue-100 dark:border-blue-800">
          <Target className="w-4 h-4 text-blue-500" />
          <span className="text-sm font-semibold text-blue-700 dark:text-blue-300">
            Ўртача KPI: {summary.avgKpi ?? '—'}%
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-6">
        <Card icon={Users}       label="Ходимлар"        value={summary.total ?? '—'}                         color="blue" />
        <Card icon={CalendarCheck} label="Давомат"        value={`${summary.total ?? 0} та`}                  color="green"
              sub={`${data?.workingDays ?? 0} иш куни`} />
        <Card icon={ShoppingBag} label="Жами сотишлар"   value={`${summary.totalSalesCount ?? 0} та`}         color="purple"
              sub={formatCurrencyCompact(summary.totalSalesAmt ?? 0)} />
        <Card icon={TrendingUp}  label="Жами комиссия"   value={formatCurrencyCompact(summary.totalCommission ?? 0)} color="amber" />
        <Card icon={Wallet}      label="Маош тайёр"
              value={`${summary.payrollGenerated ?? 0}/${summary.total ?? 0}`}
              sub={`Тўланди: ${summary.payrollPaid ?? 0} та`}
              color="rose" />
      </div>

      {chartData.length > 0 && (
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5 mb-6">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-4">
            Топ сотувчилар рейтинги
          </h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={chartData} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} />
              <YAxis
                tick={{ fontSize: 10 }}
                tickFormatter={v =>
                  v >= 1e9 ? `${(v / 1e9).toFixed(1)}млрд`
                  : v >= 1e6 ? `${(v / 1e6).toFixed(0)}M`
                  : v
                }
              />
              <Tooltip formatter={v => formatCurrency(v)} />
              <Bar dataKey="amount" name="Сотиш суммаси" radius={[4, 4, 0, 0]}>
                {chartData.map((e, i) => (
                  <Cell key={i} fill={KPI_COLOR(e.kpi ?? 0)} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <div className="flex items-center gap-4 mt-2 text-xs text-slate-400">
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-green-500 inline-block" />100%+</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-blue-500 inline-block" />70–100%</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-yellow-400 inline-block" />&lt;70%</span>
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            Ходимлар ({filtered.length})
          </h3>
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span className="flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-green-500" /> Аъло (100%+)
            </span>
            <span className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-blue-500" /> Яхши (70–100%)
            </span>
            <span className="flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5 text-yellow-500" /> Паст (&lt;70%)
            </span>
          </div>
        </div>

        {isLoading ? (
          <div className="py-16 text-center text-slate-400 text-sm">Юкланмоқда...</div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center">
            <XCircle className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <div className="text-slate-400 text-sm">Ходимлар топилмади</div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs">
                <tr>
                  <th className="px-3 py-3 text-left text-slate-400 font-medium w-8">#</th>
                  <th className="px-3 py-3 text-left text-slate-400 font-medium">Ходим</th>
                  <th className="px-3 py-3 text-left text-slate-400 font-medium hidden md:table-cell">Лавозим</th>
                  <th className="px-3 py-3 text-left text-slate-400 font-medium hidden lg:table-cell">Ҳолат</th>
                  <th className="px-3 py-3 text-left text-slate-400 font-medium hidden sm:table-cell">Давомат</th>
                  <th className="px-3 py-3 text-left text-slate-400 font-medium hidden md:table-cell">Сотишлар</th>
                  <th className="px-3 py-3 text-left text-slate-400 font-medium">KPI</th>
                  <th className="px-3 py-3 text-right text-slate-400 font-medium hidden lg:table-cell">Комиссия</th>
                  <th className="px-3 py-3 text-right text-slate-400 font-medium hidden xl:table-cell">Маош</th>
                  <th className="px-3 py-3 w-8" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((emp, idx) => (
                  <EmployeeRow key={emp.employeeId} emp={emp} rank={idx + 1} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </PageWrapper>
  );
}
