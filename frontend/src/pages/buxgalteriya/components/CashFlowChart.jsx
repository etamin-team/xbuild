import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const EMPTY_DATA = [
  { month: '—', expenses: 0, income: 0 },
];

const formatAmount = (value) => {
  if (value == null) return '—';
  const n = new Intl.NumberFormat('uz-UZ').format(Math.round(value));
  return `${n} сўм`;
};

const compactLabel = (value) => {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${Math.round(value / 1_000_000_000)} млрд`;
  if (abs >= 1_000_000)     return `${Math.round(value / 1_000_000)} млн`;
  if (abs >= 1_000)         return `${Math.round(value / 1_000)} минг`;
  return String(value);
};

export function CashFlowChart({ data }) {
  const series = Array.isArray(data) && data.length > 0 ? data : EMPTY_DATA;

  return (
    <section className="card p-5">
      <div className="mb-4">
        <h2 className="text-sm font-bold text-slate-900">Пул оқими</h2>
        <p className="mt-1 text-xs text-slate-400">Тўланган даромад ва харажатлар, сўнгги 6 ой</p>
      </div>

      <ResponsiveContainer width="100%" height={250}>
        <LineChart data={series} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
          <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }} tickFormatter={compactLabel} />
          <Tooltip
            formatter={(value, name) => [formatAmount(value), name === 'income' ? 'Даромад' : 'Харажатлар']}
            contentStyle={{ border: '1px solid #e2e8f0', borderRadius: 10, fontSize: 12 }}
          />
          <Line type="monotone" dataKey="expenses" stroke="#ef4444" strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} />
          <Line type="monotone" dataKey="income"   stroke="#16a34a" strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} />
        </LineChart>
      </ResponsiveContainer>

      <div className="mt-1 flex items-center justify-center gap-5 text-xs">
        <span className="flex items-center gap-1.5 text-red-500"><i className="h-2 w-2 rounded-full bg-red-500" />Харажатлар</span>
        <span className="flex items-center gap-1.5 text-emerald-600"><i className="h-2 w-2 rounded-full bg-emerald-600" />Даромад</span>
      </div>
    </section>
  );
}
