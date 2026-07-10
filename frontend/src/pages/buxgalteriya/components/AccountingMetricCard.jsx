import { ArrowDownRight, ArrowUpRight } from 'lucide-react';

export function AccountingMetricCard({ label, value, detail, icon: Icon, tone = 'blue' }) {
  const tones = {
    emerald: 'border-emerald-200 bg-emerald-50/40 text-emerald-600',
    blue: 'border-blue-200 bg-blue-50/40 text-blue-600',
    red: 'border-red-200 bg-red-50/40 text-red-600',
    violet: 'border-violet-200 bg-violet-50/40 text-violet-600',
  };

  return (
    <section className={`rounded-2xl border p-5 ${tones[tone] || tones.blue}`}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/80">
          <Icon size={16} />
        </div>
      </div>
      <p className="mt-4 text-2xl font-extrabold leading-none tracking-tight text-slate-900">{value}</p>
      {detail && (
        <p className="mt-2 flex items-center gap-1 text-xs font-medium text-slate-500">
          {detail.direction === 'up' ? <ArrowUpRight size={13} className="text-emerald-500" /> : null}
          {detail.direction === 'down' ? <ArrowDownRight size={13} className="text-red-500" /> : null}
          {detail.label}
        </p>
      )}
    </section>
  );
}
