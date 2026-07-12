import { cn } from '../../utils/cn';

/**
 * Canonical empty state for list/table pages.
 * Always centered in a white panel so every page looks the same when empty.
 */
export function EmptyState({ icon: Icon, title, description, action, className, bordered = true }) {
  return (
    <div
      className={cn(
        'flex min-h-[320px] flex-col items-center justify-center px-4 py-16 text-center',
        bordered && 'rounded-xl border border-slate-200 bg-white shadow-sm',
        className,
      )}
    >
      {Icon && (
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 ring-1 ring-slate-200/80">
          <Icon size={26} className="text-slate-400" strokeWidth={1.75} />
        </div>
      )}
      <h3 className="text-base font-semibold text-slate-700">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-400">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
