import { MODULE_LABELS, formatModule } from '../../constants/plans';
import { cn } from '../../utils/cn';

/**
 * Renders subscription modules as human-readable chips.
 * Never show raw snake_case keys (construction, sales_department, …) to users.
 */
export function ModuleBadges({
  modules = [],
  empty = 'Модуллар йўқ',
  className,
  chipClassName,
  max,
}) {
  const list = Array.isArray(modules) ? modules.filter(Boolean) : [];
  if (!list.length) {
    return <span className="text-xs text-slate-400">{empty}</span>;
  }

  const visible = typeof max === 'number' ? list.slice(0, max) : list;
  const rest = typeof max === 'number' ? Math.max(0, list.length - visible.length) : 0;

  return (
    <div className={cn('flex flex-wrap gap-1.5', className)}>
      {visible.map((m) => (
        <span
          key={m}
          className={cn(
            'inline-flex items-center rounded-full border border-blue-100 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700',
            chipClassName,
          )}
        >
          {MODULE_LABELS[m] || formatModule(m)}
        </span>
      ))}
      {rest > 0 && (
        <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-500">
          +{rest}
        </span>
      )}
    </div>
  );
}

export { formatModule, MODULE_LABELS };
