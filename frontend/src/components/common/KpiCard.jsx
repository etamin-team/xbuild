import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { cn } from '../../utils/cn';
import { CompactAmount } from './CompactAmount';

function valueFontClass(value) {
  const len = String(value ?? '').length;
  if (len <= 8)  return 'text-2xl';
  if (len <= 12) return 'text-xl';
  if (len <= 16) return 'text-lg';
  return 'text-base';
}

export function KpiCard({
  title,
  amount,
  value,
  subtitle,
  icon: Icon,
  iconBg = 'bg-blue-50',
  iconColor = 'text-blue-600',
  trend,
  trendLabel,
  alert,
  className,
}) {
  const isUp    = trend > 0;
  const isZero  = trend === 0 || trend == null;
  const display = amount != null ? null : value;
  const fontCls = valueFontClass(amount != null ? '00.00 млрд сўм' : display);

  return (
    <div
      className={cn(
        'bg-white rounded-xl border p-5 hover:shadow-md transition-all duration-200',
        alert ? 'border-red-200 bg-red-50/30' : 'border-slate-200',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider leading-none">
            {title}
          </p>

          <div className={cn('font-bold text-slate-900 leading-tight mt-2 wrap-break-word', fontCls)}>
            {amount != null
              ? <CompactAmount amount={amount} />
              : (display ?? '—')
            }
          </div>

          {subtitle && (
            <p className="text-xs text-slate-400 mt-1 wrap-break-word leading-snug">
              {subtitle}
            </p>
          )}
        </div>

        {Icon && (
          <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0', iconBg)}>
            <Icon size={20} className={iconColor} />
          </div>
        )}
      </div>

      {trend !== undefined && (
        <div className="mt-3 flex items-center gap-1.5">
          {isZero
            ? <Minus size={13} className="text-slate-400" />
            : isUp
              ? <TrendingUp size={13} className="text-emerald-500" />
              : <TrendingDown size={13} className="text-red-500" />}
          <span className={cn('text-xs font-semibold', isZero ? 'text-slate-400' : isUp ? 'text-emerald-600' : 'text-red-500')}>
            {!isZero && (isUp ? '+' : '')}{trend}%
          </span>
          {trendLabel && <span className="text-xs text-slate-400">{trendLabel}</span>}
        </div>
      )}
    </div>
  );
}
