import { cn } from '../../utils/cn';
import { statusConfig } from '../../utils/format';

const variants = {
  blue:   'bg-blue-100 text-blue-800',
  green:  'bg-emerald-100 text-emerald-800',
  red:    'bg-red-100 text-red-800',
  yellow: 'bg-amber-100 text-amber-800',
  gray:   'bg-slate-100 text-slate-700',
  purple: 'bg-purple-100 text-purple-800',
  orange: 'bg-orange-100 text-orange-800',
};

export function Badge({ children, variant = 'gray', className }) {
  return (
    <span className={cn('inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium', variants[variant], className)}>
      {children}
    </span>
  );
}

export function StatusBadge({ status }) {
  const cfg = statusConfig[status];
  const colorMap = {
    'badge-blue':   'blue',
    'badge-green':  'green',
    'badge-red':    'red',
    'badge-yellow': 'yellow',
    'badge-gray':   'gray',
    'badge-purple': 'purple',
  };
  return (
    <Badge variant={colorMap[cfg?.color] || 'gray'}>
      {cfg?.label || status}
    </Badge>
  );
}
