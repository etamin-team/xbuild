import { useQuery } from '@tanstack/react-query';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { DollarSign, TrendingUp, TrendingDown, Activity, AlertCircle } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { KpiCard } from '../../components/common/KpiCard';
import { PageSkeleton } from '../../components/common/Skeleton';
import { formatCurrency, formatPercent } from '../../utils/format';

export default function Finance() {
  const { data: fin, isLoading } = useQuery({
    queryKey: ['finance-dashboard'],
    queryFn: () => api.get('/finance/dashboard'),
    select: r => r.data,
  });

  const { data: budget } = useQuery({
    queryKey: ['budget-analysis'],
    queryFn: () => api.get('/finance/budget-analysis'),
    select: r => r.data,
  });

  const { data: profitProj } = useQuery({
    queryKey: ['profit-by-project'],
    queryFn: () => api.get('/finance/profit-by-project'),
    select: r => r.data,
  });

  if (isLoading) return <PageWrapper title="Молия"><PageSkeleton body="dashboard" stats={8} /></PageWrapper>;

  const kpis = [
    { title: 'Режа Бюджет',    value: formatCurrency(fin?.totalBudgetPlanned), icon: DollarSign, iconBg: 'bg-slate-50',   iconColor: 'text-slate-600' },
    { title: 'Амал Бюджет',    value: formatCurrency(fin?.totalBudgetActual),  icon: DollarSign, iconBg: 'bg-amber-50',   iconColor: 'text-amber-600' },
    { title: 'Умумий Даромад', value: formatCurrency(fin?.totalRevenue),       icon: TrendingUp, iconBg: 'bg-emerald-50', iconColor: 'text-emerald-600' },
    { title: 'Соф Фойда',      value: formatCurrency(fin?.grossProfit),        icon: TrendingUp, iconBg: 'bg-green-50',   iconColor: 'text-green-600' },
    { title: 'Маржа',          value: formatPercent(fin?.margin),             icon: Activity,   iconBg: 'bg-purple-50',  iconColor: 'text-purple-600' },
    { title: 'ROI',            value: formatPercent(fin?.roi),                icon: Activity,   iconBg: 'bg-blue-50',    iconColor: 'text-blue-600', trend: fin?.roi > 0 ? Math.round(fin.roi) : 0 },
    { title: 'Дебиторлик',     value: formatCurrency(fin?.totalDebt),         icon: AlertCircle,iconBg: 'bg-red-50',     iconColor: 'text-red-500', alert: fin?.totalDebt > 0 },
    { title: 'Бюджет Фарқи',   value: formatPercent(fin?.budgetVariancePct),  icon: TrendingDown,iconBg: fin?.budgetVariancePct > 0 ? 'bg-red-50' : 'bg-emerald-50', iconColor: fin?.budgetVariancePct > 0 ? 'text-red-500' : 'text-emerald-600' },
  ];

  return (
    <PageWrapper title="Молия" subtitle="Молиявий таҳлил ва кўрсаткичлар">
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-4 gap-4">
        {kpis.map((k, i) => <KpiCard key={i} {...k} />)}
      </div>

      {budget?.length > 0 && (
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-800 mb-4">Бюджет: Режа vs Амал (Босқичлар)</h3>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={budget.slice(0, 10)} margin={{ top: 5, right: 5, left: 0, bottom: 40 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
              <XAxis dataKey="stage" tick={{ fontSize: 10, fill: '#94A3B8' }} angle={-35} textAnchor="end" interval={0} />
              <YAxis tick={{ fontSize: 10, fill: '#94A3B8' }} tickFormatter={v => `${(v / 1e9).toFixed(1)}B`} />
              <Tooltip formatter={v => [formatCurrency(v)]} contentStyle={{ borderRadius: '8px', fontSize: '12px' }} />
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '20px' }} />
              <Bar dataKey="planned" name="Режа" fill="#E2E8F0" radius={[4, 4, 0, 0]} />
              <Bar dataKey="actual"  name="Амал" fill="#1B4FD8" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {profitProj?.length > 0 && (
        <div className="table-wrap">
          <div className="card-header"><h3 className="text-sm font-semibold text-slate-800">Лойиҳа Бўйича Фойда</h3></div>
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr>{['Лойиҳа','Харажат','Даромад','Фойда','ROI','Маржа'].map(h=><th key={h}>{h}</th>)}</tr></thead>
              <tbody>
                {profitProj.map((p, i) => (
                  <tr key={i}>
                    <td className="font-medium text-slate-900">{p.project}</td>
                    <td>{formatCurrency(p.cost)}</td>
                    <td>{formatCurrency(p.revenue)}</td>
                    <td className={`font-semibold ${p.profit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>{formatCurrency(p.profit)}</td>
                    <td className={p.roi >= 0 ? 'text-emerald-600 font-medium' : 'text-red-600 font-medium'}>{formatPercent(p.roi)}</td>
                    <td className="text-slate-600">{formatPercent(p.margin)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </PageWrapper>
  );
}
