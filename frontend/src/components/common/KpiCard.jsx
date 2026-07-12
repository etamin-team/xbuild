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

const TONES = {
  default: {
    card: 'bg-white border-slate-200',
    title: 'text-slate-500',
    value: 'text-slate-900',
    subtitle: 'text-slate-400',
    iconWrap: 'bg-blue-50',
    icon: 'text-blue-600',
  },
  blue: {
    card: 'bg-linear-to-br from-blue-500 to-blue-600 border-blue-500 text-white shadow-sm shadow-blue-500/20',
    title: 'text-blue-100',
    value: 'text-white',
    subtitle: 'text-blue-100/90',
    iconWrap: 'bg-white/20',
    icon: 'text-white',
  },
  red: {
    card: 'bg-linear-to-br from-red-500 to-rose-600 border-red-500 text-white shadow-sm shadow-red-500/20',
    title: 'text-red-100',
    value: 'text-white',
    subtitle: 'text-red-100/90',
    iconWrap: 'bg-white/20',
    icon: 'text-white',
  },
  amber: {
    card: 'bg-linear-to-br from-amber-400 to-orange-500 border-amber-400 text-white shadow-sm shadow-amber-400/20',
    title: 'text-amber-50',
    value: 'text-white',
    subtitle: 'text-amber-50/90',
    iconWrap: 'bg-white/20',
    icon: 'text-white',
  },
  emerald: {
    card: 'bg-linear-to-br from-emerald-500 to-teal-600 border-emerald-500 text-white shadow-sm shadow-emerald-500/20',
    title: 'text-emerald-100',
    value: 'text-white',
    subtitle: 'text-emerald-100/90',
    iconWrap: 'bg-white/20',
    icon: 'text-white',
  },
};

export function KpiCard({
  title,
  amount,
  value,
  subtitle,
  icon: Icon,
  iconBg,
  iconColor,
  tone = 'default',
  trend,
  trendLabel,
  alert,
  className,
}) {
  const isUp    = trend > 0;
  const isZero  = trend === 0 || trend == null;
  const display = amount != null ? null : value;
  const fontCls = valueFontClass(amount != null ? '00.00 млрд сўм' : display);
  const t = TONES[tone] || TONES.default;

  return (
    <div
      className={cn(
        'rounded-xl border p-5 hover:shadow-md transition-all duration-200',
        alert && tone === 'default' ? 'border-red-200 bg-red-50/30' : t.card,
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className={cn('text-xs font-semibold uppercase tracking-wider leading-none', t.title)}>
            {title}
          </p>

          <div className={cn('mt-2 font-bold leading-tight wrap-break-word', fontCls, t.value)}>
            {amount != null
              ? <CompactAmount amount={amount} />
              : (display ?? '—')}
          </div>

          {subtitle && (
            <p className={cn('mt-1 text-xs leading-snug wrap-break-word', t.subtitle)}>
              {subtitle}
            </p>
          )}
        </div>

        {Icon && (
          <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', iconBg || t.iconWrap)}>
            <Icon size={20} className={iconColor || t.icon} />
          </div>
        )}
      </div>

      {trend !== undefined && (
        <div className="mt-3 flex items-center gap-1.5">
          {isZero
            ? <Minus size={13} className={tone === 'default' ? 'text-slate-400' : 'text-white/70'} />
            : isUp
              ? <TrendingUp size={13} className={tone === 'default' ? 'text-emerald-500' : 'text-white'} />
              : <TrendingDown size={13} className={tone === 'default' ? 'text-red-500' : 'text-white'} />}
          <span className={cn(
            'text-xs font-semibold',
            tone === 'default'
              ? (isZero ? 'text-slate-400' : isUp ? 'text-emerald-600' : 'text-red-500')
              : 'text-white/90',
          )}>
            {!isZero && (isUp ? '+' : '')}{trend}%
          </span>
          {trendLabel && (
            <span className={cn('text-xs', tone === 'default' ? 'text-slate-400' : 'text-white/70')}>
              {trendLabel}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
