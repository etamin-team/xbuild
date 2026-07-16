import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import { TrendingUp, TrendingDown, AlertTriangle, Package, Warehouse, BarChart3, Zap } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { PageSkeleton, TableCardSkeleton } from '../../components/common/Skeleton';
import { formatCurrency, formatNumber, formatDate } from '../../utils/format';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#f97316', '#84cc16'];

function KpiCard({ label, value, icon: Icon, tone = 'blue', sub }) {
  const tones = {
    blue: 'bg-blue-50 text-blue-600',
    green: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    red: 'bg-red-50 text-red-600',
  };
  return (
    <div className="card p-4 flex items-start gap-4">
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${tones[tone]}`}>
        <Icon size={22} />
      </div>
      <div>
        <p className="text-xs text-slate-500 uppercase tracking-wide">{label}</p>
        <p className="text-lg font-bold text-slate-900 mt-0.5">{value}</p>
        {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

export default function WarehouseAnalytics() {
  const [selectedMaterial, setSelectedMaterial] = useState('');
  const [consumptionDays, setConsumptionDays] = useState(30);

  const { data: dashboard, isLoading: dashLoading } = useQuery({
    queryKey: ['wa-dashboard'],
    queryFn: () => api.get('/warehouse-analytics/dashboard'),
    select: r => r.data,
  });

  const { data: lowStock, isLoading: lowLoading } = useQuery({
    queryKey: ['wa-low-stock'],
    queryFn: () => api.get('/warehouse-analytics/low-stock'),
    select: r => r.data,
  });

  const { data: consumption, isLoading: consLoading } = useQuery({
    queryKey: ['wa-consumption', consumptionDays],
    queryFn: () => api.get(`/warehouse-analytics/consumption?days=${consumptionDays}`),
    select: r => r.data,
  });

  const { data: priceHistory, isLoading: priceLoading } = useQuery({
    queryKey: ['wa-price-history', selectedMaterial],
    queryFn: () => api.get(`/warehouse-analytics/price-history/${selectedMaterial}`),
    select: r => r.data,
    enabled: !!selectedMaterial,
  });

  const { data: materials } = useQuery({
    queryKey: ['materials'],
    queryFn: () => api.get('/materials?limit=200'),
    select: r => r.data,
  });

  const summary = dashboard?.summary || {};
  const movementChart = (dashboard?.movementChart || []).map(d => ({
    ...d,
    date: d.date.slice(5),
    receipt: Math.round(d.receipt / 1000),
    issue: Math.round(d.issue / 1000),
  }));

  const categoryData = (dashboard?.byCategory || []).map(c => ({
    name: c._id || 'Бошқалар',
    value: Math.round(c.totalValue),
    count: c.count,
  }));

  const topByValue = (dashboard?.topByValue || []);

  return (
    <PageWrapper
      title="Омбор аналитикаси"
      subtitle="Қолдиқлар, ҳаракатлар, сарф ва нарх динамикаси"
    >
      {dashLoading ? <PageSkeleton body="dashboard" stats={4} /> : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <KpiCard label="Омбор қиймати" value={formatCurrency(summary.totalValue)} icon={BarChart3} tone="blue" />
            <KpiCard label="Омбордаги позициялар" value={formatNumber(summary.totalItems)} icon={Package} tone="green" />
            <KpiCard label="Минимумдан паст" value={formatNumber(summary.lowStockCount)} icon={AlertTriangle} tone="amber"
              sub="тўлдириш талаб этилади" />
            <KpiCard label="Омборлар сони" value={formatNumber(summary.warehouseCount)} icon={Warehouse} tone="blue" />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 mb-5">
            <div className="card p-5">
              <h3 className="text-sm font-semibold text-slate-800 mb-4">Кирим / Чиқим 30 кун (минг сўм)</h3>
              {movementChart.length ? (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={movementChart} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip formatter={v => `${v} минг`} />
                    <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="receipt" name="Кирим" fill="#10b981" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="issue" name="Чиқим" fill="#ef4444" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : <p className="text-sm text-slate-400 text-center py-10">Давр учун маълумот йўқ</p>}
            </div>

            <div className="card p-5">
              <h3 className="text-sm font-semibold text-slate-800 mb-4">Категориялар бўйича (қиймат)</h3>
              {categoryData.length ? (
                <div className="flex items-center gap-4">
                  <ResponsiveContainer width="50%" height={200}>
                    <PieChart>
                      <Pie data={categoryData} cx="50%" cy="50%" innerRadius={50} outerRadius={80}
                        dataKey="value" nameKey="name">
                        {categoryData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                      </Pie>
                      <Tooltip formatter={v => formatCurrency(v)} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="flex-1 space-y-1.5">
                    {categoryData.map((cat, i) => (
                      <div key={cat.name} className="flex items-center gap-2">
                        <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                        <span className="text-xs text-slate-600 truncate flex-1">{cat.name}</span>
                        <span className="text-xs font-semibold text-slate-800">{cat.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : <p className="text-sm text-slate-400 text-center py-10">Маълумот йўқ</p>}
            </div>
          </div>

          {topByValue.length > 0 && (
            <div className="card p-5 mb-5">
              <h3 className="text-sm font-semibold text-slate-800 mb-4">Қиймат бўйича топ-10</h3>
              <div className="space-y-2">
                {topByValue.map((item, i) => {
                  const pct = topByValue[0]?.stockValue > 0 ? (item.stockValue / topByValue[0].stockValue) * 100 : 0;
                  return (
                    <div key={item._id} className="flex items-center gap-3">
                      <span className="text-xs text-slate-400 w-4 text-right shrink-0">{i + 1}</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <p className="text-sm font-medium text-slate-800 truncate">{item.name}</p>
                          <p className="text-xs font-semibold text-slate-700 shrink-0">{formatCurrency(item.stockValue)}</p>
                        </div>
                        <div className="w-full bg-slate-100 rounded-full h-1.5">
                          <div className="bg-blue-500 h-1.5 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      <div className="card p-5 mb-5">
        <h3 className="text-sm font-semibold text-slate-800 mb-1">Минимумдан паст материаллар</h3>
        <p className="text-xs text-slate-400 mb-4">Зудлик билан тўлдириш талаб этилади</p>
        {lowLoading ? <TableCardSkeleton rows={5} cols={5} /> : !lowStock?.length ? (
          <p className="text-sm text-emerald-600 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
            Барча материаллар минимал қолдиқдан юқори
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="table text-xs">
              <thead>
                <tr>{['Материал', 'Омбор', 'Факт', 'Минимум', 'Камчилик', 'Қиймат'].map(h => <th key={h}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {lowStock.map(item => (
                  <tr key={item._id}>
                    <td>
                      <div className="flex items-center gap-2">
                        <AlertTriangle size={12} className="text-amber-500 shrink-0" />
                        <div>
                          <p className="font-medium text-slate-800">{item.name}</p>
                          <p className="text-slate-400">{item.category}</p>
                        </div>
                      </div>
                    </td>
                    <td className="text-slate-500">{item.warehouseId?.name || '—'}</td>
                    <td className="text-red-600 font-semibold">{formatNumber(item.currentStock)} {item.unit}</td>
                    <td className="text-slate-500">{formatNumber(item.minStock)}</td>
                    <td className="text-amber-600 font-semibold">{formatNumber(item.deficit)}</td>
                    <td>{formatCurrency(item.stockValue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card p-5 mb-5">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-800">Сарф таҳлили ва прогноз</h3>
            <p className="text-xs text-slate-400">Сарф бўйича топ материаллар + қачон тугаши</p>
          </div>
          <select
            value={consumptionDays}
            onChange={e => setConsumptionDays(Number(e.target.value))}
            className="input w-auto text-sm"
          >
            <option value={7}>7 кун</option>
            <option value={30}>30 кун</option>
            <option value={60}>60 кун</option>
            <option value={90}>90 кун</option>
          </select>
        </div>
        {consLoading ? <TableCardSkeleton rows={5} cols={5} /> : !consumption?.items?.length ? (
          <p className="text-sm text-slate-400">Давр учун сарф маълумоти йўқ</p>
        ) : (
          <>
            <div className="overflow-x-auto mb-4">
              <table className="table text-xs">
                <thead>
                  <tr>{['Материал', 'Давр сарфи', 'Ўрт./кун', 'Қолдиқ', 'Прогноз (кун)', 'Ҳолат'].map(h => <th key={h}>{h}</th>)}</tr>
                </thead>
                <tbody>
                  {consumption.items.map(item => (
                    <tr key={item._id}>
                      <td>
                        <p className="font-medium text-slate-800">{item.name}</p>
                        <p className="text-slate-400">{item.category}</p>
                      </td>
                      <td className="font-semibold">{formatNumber(item.totalIssued)} {item.unit}</td>
                      <td className="text-slate-500">{item.dailyAvg?.toFixed(2)} {item.unit}</td>
                      <td>{formatNumber(item.currentStock)}</td>
                      <td>
                        {item.daysLeft != null ? (
                          <span className={`font-semibold ${item.daysLeft <= 7 ? 'text-red-600' : item.daysLeft <= 14 ? 'text-amber-600' : 'text-slate-700'}`}>
                            {item.daysLeft} кун
                          </span>
                        ) : '—'}
                      </td>
                      <td>
                        {item.willRunOutSoon ? (
                          <span className="flex items-center gap-1 text-amber-600">
                            <AlertTriangle size={11} /> Тугаяпти
                          </span>
                        ) : (
                          <span className="text-emerald-600 flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" /> Норм
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ResponsiveContainer width="100%" height={180}>
              <BarChart
                data={consumption.items.slice(0, 8).map(i => ({ name: i.name.slice(0, 18), value: i.totalIssued }))}
                margin={{ top: 0, right: 0, left: -20, bottom: 0 }}
                layout="vertical"
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis type="number" tick={{ fontSize: 10 }} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 10 }} width={100} />
                <Tooltip />
                <Bar dataKey="value" name="Сарф" fill="#3b82f6" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </>
        )}
      </div>

      <div className="card p-5">
        <h3 className="text-sm font-semibold text-slate-800 mb-1">Нарх динамикаси</h3>
        <p className="text-xs text-slate-400 mb-4">Харид нархлари тарихини кўриш учун материал танланг</p>
        <select
          value={selectedMaterial}
          onChange={e => setSelectedMaterial(e.target.value)}
          className="input max-w-sm mb-4"
        >
          <option value="">Материал танланг...</option>
          {(materials || []).map(m => (
            <option key={m._id} value={m._id}>{m.name}</option>
          ))}
        </select>

        {selectedMaterial && (
          priceLoading ? <TableCardSkeleton rows={4} cols={4} /> : priceHistory ? (
            <>
              {priceHistory.priceAlert && (
                <div className="flex items-start gap-3 p-3 bg-amber-50 border border-amber-200 rounded-xl mb-4 text-sm text-amber-800">
                  <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      Нарх {priceHistory.priceAlert.type === 'decrease' ? 'камайди' : 'кескин ошди'}{' '}
                      {priceHistory.priceAlert.type === 'decrease' ? '−' : '+'}
                      {priceHistory.priceAlert.percent}%
                    </p>
                    <p className="text-xs mt-0.5">
                      {formatCurrency(priceHistory.priceAlert.from)} → {formatCurrency(priceHistory.priceAlert.to)}
                    </p>
                  </div>
                </div>
              )}
              {!priceHistory.history?.length ? (
                <p className="text-sm text-slate-400">Ушбу материал учун кирим тарихи мавжуд эмас</p>
              ) : (
                <>
                  <ResponsiveContainer width="100%" height={220}>
                    <LineChart
                      data={priceHistory.history.map(h => ({
                        date: formatDate(h.date),
                        price: h.price,
                        supplier: h.supplierName,
                      }))}
                      margin={{ top: 5, right: 10, left: -10, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} tickFormatter={v => `${Math.round(v / 1000)}м`} />
                      <Tooltip
                        formatter={(v, _, props) => [formatCurrency(v), 'Нарх']}
                        labelFormatter={l => `Сана: ${l}`}
                      />
                      <Line
                        type="monotone"
                        dataKey="price"
                        name="Нарх"
                        stroke="#3b82f6"
                        strokeWidth={2}
                        dot={{ r: 4, fill: '#3b82f6' }}
                        activeDot={{ r: 6 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>

                  <div className="overflow-x-auto mt-4">
                    <table className="table text-xs">
                      <thead>
                        <tr>{['Сана', 'Таъминотчи', 'Нарх', 'Партия'].map(h => <th key={h}>{h}</th>)}</tr>
                      </thead>
                      <tbody>
                        {[...priceHistory.history].reverse().map((h, i) => {
                          const prev = priceHistory.history[priceHistory.history.length - i - 2];
                          const change = prev ? ((h.price - prev.price) / prev.price) * 100 : 0;
                          return (
                            <tr key={i}>
                              <td className="text-slate-500">{formatDate(h.date)}</td>
                              <td>{h.supplierName}</td>
                              <td>
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold">{formatCurrency(h.price)}</span>
                                  {change !== 0 && (
                                    <span className={`flex items-center gap-0.5 text-[10px] font-medium ${change > 0 ? 'text-red-500' : 'text-emerald-500'}`}>
                                      {change > 0 ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                                      {Math.abs(change).toFixed(1)}%
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="text-slate-400">{h.batchNumber || '—'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          ) : null
        )}
      </div>
    </PageWrapper>
  );
}
