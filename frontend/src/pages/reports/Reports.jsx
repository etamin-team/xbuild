import { useQuery } from '@tanstack/react-query';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell, Legend } from 'recharts';
import { BarChart2, TrendingUp, Package, Users } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { PageSkeleton } from '../../components/common/Skeleton';
import { formatCurrency, formatPercent } from '../../utils/format';

const COLORS = ['#1B4FD8','#10B981','#F59E0B','#EF4444','#8B5CF6','#06B6D4'];

export default function Reports() {
  const { data: summary, isLoading } = useQuery({
    queryKey: ['reports-summary'],
    queryFn: () => api.get('/reports/summary'),
    select: r => r.data,
  });

  const { data: stagesProgress } = useQuery({
    queryKey: ['reports-stages'],
    queryFn: () => api.get('/reports/stages-progress'),
    select: r => r.data,
  });

  if (isLoading) return <PageWrapper title="Ҳисоботлар"><PageSkeleton body="dashboard" stats={4} /></PageWrapper>;

  const aptStatusData = summary ? [
    { name: 'Бўш',     value: summary.apartments?.available || 0 },
    { name: 'Банд',    value: summary.apartments?.reserved  || 0 },
    { name: 'Сотилган',value: summary.apartments?.sold      || 0 },
  ] : [];

  return (
    <PageWrapper title="Ҳисоботлар" subtitle="Умумий таҳлил ва статистика">
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
          <div className="card p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-50 rounded-lg flex items-center justify-center"><BarChart2 size={18} className="text-blue-600" /></div>
              <div><p className="text-xs text-slate-500">Лойиҳалар</p><p className="text-xl font-bold text-slate-900">{summary.projects?.total || 0}</p></div>
            </div>
          </div>
          <div className="card p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-emerald-50 rounded-lg flex items-center justify-center"><TrendingUp size={18} className="text-emerald-600" /></div>
              <div><p className="text-xs text-slate-500">Умумий даромад</p><p className="text-base font-bold text-emerald-600">{formatCurrency(summary.finance?.totalRevenue)}</p></div>
            </div>
          </div>
          <div className="card p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-purple-50 rounded-lg flex items-center justify-center"><Package size={18} className="text-purple-600" /></div>
              <div><p className="text-xs text-slate-500">Материал захира</p><p className="text-base font-bold text-slate-900">{formatCurrency(summary.warehouse?.totalValue)}</p></div>
            </div>
          </div>
          <div className="card p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-amber-50 rounded-lg flex items-center justify-center"><Users size={18} className="text-amber-600" /></div>
              <div><p className="text-xs text-slate-500">Ишчилар</p><p className="text-xl font-bold text-slate-900">{summary.workers?.total || 0}</p></div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {stagesProgress?.length > 0 && (
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-800 mb-4">Босқичлар Прогресси</h3>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={stagesProgress} layout="vertical" margin={{ left: 80, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10, fill: '#94A3B8' }} tickFormatter={v => `${v}%`} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 10, fill: '#64748B' }} width={80} />
                <Tooltip formatter={v => [`${v}%`, 'Прогресс']} contentStyle={{ borderRadius: '8px', fontSize: '12px' }} />
                <Bar dataKey="progress" name="Прогресс" fill="#1B4FD8" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {aptStatusData.some(d => d.value > 0) && (
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-800 mb-4">Квартиралар Ҳолати</h3>
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie data={aptStatusData} cx="50%" cy="50%" outerRadius={80} dataKey="value" label={({ name, percent }) => `${name} ${formatPercent(percent * 100, 0)}`} labelLine={false}>
                  {aptStatusData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Tooltip formatter={v => [v, 'та']} contentStyle={{ borderRadius: '8px', fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </PageWrapper>
  );
}
