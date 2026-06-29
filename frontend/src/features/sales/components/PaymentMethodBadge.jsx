export function PaymentMethodBadge({ method }) {
  if (!method) return <span className="text-xs text-slate-300">—</span>;
  const cfg = {
    cash:          { label: 'Нақд',    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    bank_transfer: { label: 'Банк',    cls: 'bg-blue-50 text-blue-700 border-blue-200' },
    card:          { label: 'Карта',   cls: 'bg-violet-50 text-violet-700 border-violet-200' },
  };
  const { label, cls } = cfg[method] || { label: method, cls: 'bg-slate-50 text-slate-600 border-slate-200' };
  return <span className={`inline-flex items-center rounded-lg border px-2.5 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>;
}

