import { useQuery } from '@tanstack/react-query';
import { Users, CalendarOff, Wallet, Briefcase, TrendingUp, Target, Award, ShoppingBag, CheckCircle2, XCircle, Clock } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend, LineChart, Line } from 'recharts';
import api from '../../api';
import { formatCurrency } from '../../utils/format';

const COLORS = ['#3b82f6','#10b981','#f59e0b','#ef4444','#8b5cf6','#06b6d4'];

export default function HrmDashboard() {
  const { data: empStats } = useQuery({
    queryKey: ['hrm-stats'],
    queryFn: () => api.get('/hrm/employees/stats'),
    select: r => r.data?.data || r.data,
  });

  const { data: vacStats } = useQuery({
    queryKey: ['hrm-vacancy-stats'],
    queryFn: () => api.get('/hrm/vacancies/stats'),
    select: r => r.data?.data || r.data,
  });

  const { data: leaveData } = useQuery({
    queryKey: ['hrm-leaves-pending'],
    queryFn: () => api.get('/hrm/leaves', { params: { status: 'pending', limit: 5 } }),
    select: r => r.data?.data || r.data || [],
  });

  const { data: payrollData } = useQuery({
    queryKey: ['hrm-payroll-current'],
    queryFn: () => {
      const period = new Date().toISOString().slice(0, 7);
      return api.get('/hrm/payroll', { params: { period, limit: 200 } });
    },
    select: r => r.data?.data || r.data || [],
  });

  const { data: deptData } = useQuery({
    queryKey: ['hrm-departments'],
    queryFn: () => api.get('/hrm/departments'),
    select: r => r.data?.data || r.data || [],
  });

  const { data: empList } = useQuery({
    queryKey: ['hrm-employees', '', ''],
    queryFn: () => api.get('/hrm/employees', { params: { limit: 200 } }),
    select: r => r.data?.data || r.data || [],
  });

  const today = new Date().toISOString().slice(0, 10);
  const currentPeriod = new Date().toISOString().slice(0, 7);

  const { data: todayAttendance = [] } = useQuery({
    queryKey: ['hrm-attendance-today', today],
    queryFn: () => api.get('/hrm/attendance', { params: { month: currentPeriod, limit: 500 } }),
    select: r => {
      const all = r.data?.data || r.data || [];
      return all.filter(a => a.date?.slice(0, 10) === today);
    },
  });

  const { data: salesAnalytics } = useQuery({
    queryKey: ['hrm-analytics-sales-dash', currentPeriod],
    queryFn: () => api.get('/hrm/analytics/sales', { params: { period: currentPeriod } }),
    select: r => r.data?.data || r.data,
  });

  const { data: payrollTrend } = useQuery({
    queryKey: ['hrm-payroll-trend'],
    queryFn: () => api.get('/hrm/analytics/payroll-trend', { params: { months: 6 } }),
    select: r => r.data?.data || r.data || [],
  });

  const { data: kpiSummary } = useQuery({
    queryKey: ['hrm-kpi-summary-dash', currentPeriod],
    queryFn: () => api.get('/hrm/analytics/kpi-summary', { params: { period: currentPeriod } }),
    select: r => r.data?.data || r.data,
  });

  const deptChartData = (deptData || []).map(d => ({
    name: d.name,
    count: (empList || []).filter(e => e.departmentId?._id === d._id || e.departmentId === d._id).length,
  })).filter(d => d.count > 0);

  const contractChartData = (() => {
    const map = {};
    (empList || []).forEach(e => {
      const k = e.contractType || 'other';
      map[k] = (map[k] || 0) + 1;
    });
    const labels = { full_time: 'Штат', part_time: 'Ярим штат', contract: 'Шартнома', intern: 'Стажёр' };
    return Object.entries(map).map(([k, v]) => ({ name: labels[k] || k, value: v }));
  })();

  const currentMonth = new Date().toLocaleDateString('uz-UZ', { month: 'long', year: 'numeric' });
  const totalPayroll = (payrollData || []).reduce((s, r) => s + (r.netSalary || 0), 0);
  const paidCount = (payrollData || []).filter(r => r.status === 'paid').length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-slate-500">Жами ходимлар</span>
            <div className="w-9 h-9 bg-blue-100 dark:bg-blue-900/40 rounded-lg flex items-center justify-center">
              <Users className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            </div>
          </div>
          <div className="text-3xl font-bold text-slate-900 dark:text-slate-100">{empStats?.total ?? '—'}</div>
          <div className="mt-1 text-xs text-green-600 dark:text-green-400">Фаол: {empStats?.active ?? 0}</div>
        </div>
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-slate-500">Очиқ вакансиялар</span>
            <div className="w-9 h-9 bg-purple-100 dark:bg-purple-900/40 rounded-lg flex items-center justify-center">
              <Briefcase className="w-5 h-5 text-purple-600 dark:text-purple-400" />
            </div>
          </div>
          <div className="text-3xl font-bold text-slate-900 dark:text-slate-100">{vacStats?.open ?? '—'}</div>
          <div className="mt-1 text-xs text-slate-500">Номзодлар: {vacStats?.totalCandidates ?? 0}</div>
        </div>
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-slate-500">Таътил сўровлари</span>
            <div className="w-9 h-9 bg-yellow-100 dark:bg-yellow-900/40 rounded-lg flex items-center justify-center">
              <CalendarOff className="w-5 h-5 text-yellow-600 dark:text-yellow-400" />
            </div>
          </div>
          <div className="text-3xl font-bold text-slate-900 dark:text-slate-100">{leaveData?.length ?? '—'}</div>
          <div className="mt-1 text-xs text-yellow-600 dark:text-yellow-400">Кутилмоқда</div>
        </div>
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-slate-500">Маош ({currentMonth})</span>
            <div className="w-9 h-9 bg-green-100 dark:bg-green-900/40 rounded-lg flex items-center justify-center">
              <Wallet className="w-5 h-5 text-green-600 dark:text-green-400" />
            </div>
          </div>
          <div className="text-xl font-bold text-slate-900 dark:text-slate-100">{formatCurrency(totalPayroll)}</div>
          <div className="mt-1 text-xs text-slate-500">Тўланди: {paidCount} та</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-4">Бўлимлар кесимида ходимлар</h3>
          {deptChartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={deptChartData} margin={{ top: 0, right: 0, bottom: 0, left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" name="Ходимлар" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[220px] flex items-center justify-center text-slate-400 text-sm">Маълумот йўқ</div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-4">Шартнома турлари</h3>
          {contractChartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={contractChartData} cx="50%" cy="50%" outerRadius={80} dataKey="value" nameKey="name" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                  {contractChartData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[220px] flex items-center justify-center text-slate-400 text-sm">Маълумот йўқ</div>
          )}
        </div>
      </div>

      {todayAttendance.length > 0 && (() => {
        const present = todayAttendance.filter(a => a.status === 'present').length;
        const absent  = todayAttendance.filter(a => a.status === 'absent').length;
        const leave   = todayAttendance.filter(a => a.status === 'leave').length;
        const remote  = todayAttendance.filter(a => a.status === 'remote').length;
        return (
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5">
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-4 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-green-500" />
              Бугунги давомат ({new Date().toLocaleDateString('uz-UZ')})
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Келди', value: present, icon: CheckCircle2, color: 'text-green-600', bg: 'bg-green-50 dark:bg-green-900/20' },
                { label: 'Келмади', value: absent,  icon: XCircle,       color: 'text-red-600',   bg: 'bg-red-50 dark:bg-red-900/20' },
                { label: 'Таътил', value: leave,   icon: CalendarOff,   color: 'text-blue-600',  bg: 'bg-blue-50 dark:bg-blue-900/20' },
                { label: 'Масофадан', value: remote, icon: Clock,        color: 'text-purple-600',bg: 'bg-purple-50 dark:bg-purple-900/20' },
              ].map(({ label, value, icon: Icon, color, bg }) => (
                <div key={label} className={`${bg} rounded-xl p-3 flex items-center gap-3`}>
                  <Icon className={`w-5 h-5 ${color} shrink-0`} />
                  <div>
                    <div className={`text-2xl font-bold ${color}`}>{value}</div>
                    <div className="text-xs text-slate-500">{label}</div>
                  </div>
                </div>
              ))}
            </div>
            {todayAttendance.filter(a => a.status === 'present').length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-700">
                <div className="flex flex-wrap gap-2">
                  {todayAttendance.filter(a => a.status === 'present').slice(0, 8).map(a => (
                    <div key={a._id} className="flex items-center gap-1.5 px-2 py-1 bg-green-50 dark:bg-green-900/20 rounded-lg text-xs text-green-700 dark:text-green-400">
                      <CheckCircle2 className="w-3 h-3" />
                      {a.employeeId?.lastName} {a.employeeId?.firstName?.[0]}.
                      {a.checkIn && <span className="text-green-500">({a.checkIn})</span>}
                    </div>
                  ))}
                  {todayAttendance.filter(a => a.status === 'present').length > 8 && (
                    <span className="text-xs text-slate-400">+{todayAttendance.filter(a => a.status === 'present').length - 8} та</span>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-4">Ходимлар ҳолати</h3>
          <div className="space-y-3">
            {[
              { label: 'Фаол', value: empStats?.active || 0, color: 'bg-green-500', total: empStats?.total || 1 },
              { label: 'Таътилда', value: empStats?.onLeave || 0, color: 'bg-yellow-500', total: empStats?.total || 1 },
              { label: 'Синов давр', value: (empList || []).filter(e => e.status === 'probation').length, color: 'bg-blue-500', total: empStats?.total || 1 },
              { label: 'Ишдан кетган', value: empStats?.terminated || 0, color: 'bg-red-500', total: empStats?.total || 1 },
            ].map(item => (
              <div key={item.label}>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-slate-600 dark:text-slate-400">{item.label}</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">{item.value}</span>
                </div>
                <div className="h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div className={item.color + ' h-full rounded-full transition-all'} style={{ width: item.total > 0 ? (item.value / item.total * 100) + '%' : '0%' }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-4">Кутилаётган таътил сўровлари</h3>
          {(leaveData || []).length === 0 ? (
            <div className="text-center py-8 text-slate-400 text-sm">Сўровлар йўқ</div>
          ) : (
            <div className="space-y-3">
              {leaveData.map(l => {
                const typeLabels = { annual: 'Йиллик', sick: 'Касаллик', unpaid: 'Ҳақсиз', maternity: 'Декрет', other: 'Бошқа' };
                return (
                  <div key={l._id} className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-700/40 rounded-lg">
                    <div className="w-8 h-8 rounded-full bg-yellow-100 dark:bg-yellow-900/40 flex items-center justify-center text-yellow-700 dark:text-yellow-400 text-xs font-bold">
                      {l.employeeId?.firstName?.[0]}{l.employeeId?.lastName?.[0]}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {l.employeeId?.lastName} {l.employeeId?.firstName}
                      </div>
                      <div className="text-xs text-slate-500">{typeLabels[l.type] || l.type} · {l.days} кун</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {(payrollTrend || []).some(p => p.net > 0) && (
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-4 flex items-center gap-2">
            <Wallet className="w-4 h-4 text-green-500" /> Маош тренди (сўнги 6 ой)
          </h3>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={payrollTrend || []} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis dataKey="period" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={v => v >= 1e9 ? `${(v/1e9).toFixed(1)}млрд` : v >= 1e6 ? `${(v/1e6).toFixed(0)}M` : v} />
              <Tooltip formatter={v => formatCurrency(v)} />
              <Line type="monotone" dataKey="net" name="Нетто маош" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} />
              <Line type="monotone" dataKey="gross" name="Брутто маош" stroke="#3b82f6" strokeWidth={2} dot={{ r: 3 }} strokeDasharray="4 2" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {(kpiSummary?.top || []).length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5">
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-4 flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-500" /> Топ KPI ({currentPeriod})
            </h3>
            <div className="space-y-3">
              {(kpiSummary.top || []).map((k, i) => {
                const pct = Math.min(k.kpiPercent, 150);
                const color = k.kpiPercent >= 100 ? '#10b981' : k.kpiPercent >= 70 ? '#3b82f6' : '#f59e0b';
                return (
                  <div key={k.employeeId}>
                    <div className="flex items-center justify-between text-sm mb-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-400 w-4">{i + 1}</span>
                        <span className="font-medium text-slate-900 dark:text-slate-100">{k.name}</span>
                      </div>
                      <span className="font-bold text-xs" style={{ color }}>{k.kpiPercent}%</span>
                    </div>
                    <div className="h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(pct, 100)}%`, backgroundColor: color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5">
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-4 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-blue-500" /> Топ сотувчилар ({currentPeriod})
            </h3>
            {(salesAnalytics?.employees || []).length === 0 ? (
              <div className="text-center py-8 text-slate-400 text-sm">Маълумот йўқ</div>
            ) : (
              <div className="space-y-2">
                {(salesAnalytics.employees || []).slice(0, 5).map((e, i) => (
                  <div key={e.employeeId} className="flex items-center gap-3 p-2.5 bg-slate-50 dark:bg-slate-700/30 rounded-lg">
                    <div className="w-7 h-7 rounded-full bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center text-blue-700 dark:text-blue-400 font-bold text-xs">
                      {i + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {e.lastName} {e.firstName}
                      </div>
                      <div className="text-xs text-slate-400 flex items-center gap-2">
                        <ShoppingBag className="w-3 h-3" />
                        <span>{e.salesCount} та</span>
                        {e.kpiPercent !== null && (
                          <span className={`px-1.5 py-0.5 rounded-full font-semibold ${
                            e.kpiPercent >= 100
                              ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300'
                              : e.kpiPercent >= 70
                              ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                              : 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300'
                          }`}>KPI {e.kpiPercent}%</span>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100">{formatCurrency(e.salesAmount)}</div>
                      {e.commission > 0 && <div className="text-xs text-green-600 dark:text-green-400">+{formatCurrency(e.commission)}</div>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
