import { CalendarDays, Pencil, Trash2 } from 'lucide-react';
import { formatCurrency } from '../../../utils/format';

const STATUS_STYLES = {
  pending:  'border-amber-300 text-amber-600',
  paid:     'border-emerald-300 text-emerald-600',
  overdue:  'border-red-300 text-red-600',
};

const STATUS_LABEL = {
  pending: 'Кутилмоқда',
  paid: 'Тўланди',
  overdue: 'Муддати ўтган',
};

function monthShort(month) {
  if (!month) return '';
  return new Date(`${month}-01T00:00:00`).toLocaleDateString('uz-UZ', { month: 'short' });
}

export function CadenceItemRow({ item, tab, onMarkPaid, onEdit, onDelete }) {
  const sign = tab === 'expense' ? '−' : '+';
  const accent = tab === 'expense' ? 'text-red-500' : 'text-emerald-600';
  const badgeStyle = STATUS_STYLES[item.status] || STATUS_STYLES.pending;

  return (
    <div className="grid grid-cols-12 items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-b-0">
      <div className="col-span-4 sm:col-span-2 flex items-center gap-2">
        <div className="flex h-12 w-12 flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-center">
          <span className="text-sm font-bold text-slate-800">{item.dueDay}</span>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {monthShort(item.month) || '—'}
          </span>
        </div>
        <div className="hidden sm:block">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {item.dueDay} {monthShort(item.month) || ''}
          </p>
        </div>
      </div>

      <div className="col-span-8 sm:col-span-2">
        <p className="text-sm font-semibold text-blue-600">{item.name}</p>
      </div>

      <div className="col-span-6 sm:col-span-2 text-sm text-slate-500">{item.category || '—'}</div>

      <div className="col-span-6 sm:col-span-2 text-right text-sm font-bold">
        <span className={accent}>{sign}{formatCurrency(item.amount, item.currency)}</span>
      </div>

      <div className="col-span-6 sm:col-span-1">
        <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badgeStyle}`}>
          <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
          {STATUS_LABEL[item.status] || 'Кутилмоқда'}
        </span>
      </div>

      <div className="col-span-6 sm:col-span-3 flex flex-wrap items-center justify-end gap-2">
        {tab === 'expense' && item.status !== 'paid' && (
          <button
            type="button"
            onClick={() => onMarkPaid?.(item)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
          >
            <CalendarDays size={13} /> Тўланди
          </button>
        )}
        <button
          type="button"
          onClick={() => onEdit?.(item)}
          aria-label="Таҳрирлаш"
          className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
        >
          <Pencil size={14} />
        </button>
        <button
          type="button"
          onClick={() => onDelete?.(item)}
          aria-label="Ўчириш"
          className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
}
