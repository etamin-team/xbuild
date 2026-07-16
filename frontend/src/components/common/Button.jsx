import { createElement, isValidElement } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../../utils/cn';

const variants = {
  primary:   'bg-blue-600 text-white hover:bg-blue-700 shadow-sm shadow-blue-600/20',
  secondary: 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 shadow-sm',
  danger:    'bg-red-600 text-white hover:bg-red-700 shadow-sm shadow-red-600/15',
  success:   'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm',
  ghost:     'text-slate-600 hover:bg-slate-100',
  outline:   'border border-slate-300 text-slate-700 hover:bg-slate-50 hover:border-slate-400',
};
const sizes = {
  sm: 'px-3 py-1.5 text-xs gap-1.5',
  md: 'px-4 py-2 text-sm gap-2',
  lg: 'px-5 py-2.5 text-sm gap-2',
  /** Glove-friendly tap target (~56px) for field / usta mobile flows */
  xl: 'px-6 py-3.5 text-base gap-2.5 min-h-14 rounded-xl',
};

export function Button({ children, variant = 'primary', size = 'md', loading = false, icon, className, ...props }) {
  const renderIcon = () => {
    if (!icon) return null;
    if (isValidElement(icon)) return icon;
    if (typeof icon === 'function' || typeof icon === 'object') {
      return createElement(icon, { size: 14 });
    }
    return icon;
  };

  return (
    <button
      className={cn(
        'inline-flex items-center justify-center rounded-lg font-medium transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap',
        variants[variant], sizes[size], className
      )}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading ? <Loader2 size={14} className="animate-spin" /> : renderIcon()}
      {children}
    </button>
  );
}
