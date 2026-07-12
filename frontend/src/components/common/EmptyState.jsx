import { cn } from '../../utils/cn';

/**
 * Canonical empty state for list/table pages.
 * Fills the content area; create CTA lives in the page header (not duplicated here).
 * Pass `action` only for secondary/filter actions (e.g. "clear filters").
 */
export function EmptyState({ icon: Icon, title, description, action, className, bordered = true }) {
  return (
    <div
      className={cn(
        'flex w-full flex-1 flex-col items-center justify-center px-6 py-12 text-center',
        'min-h-[calc(100vh-11.5rem)]',
        bordered && 'rounded-2xl border border-slate-200/80 bg-white',
        className,
      )}
    >
      {Icon && (
        <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-50 ring-1 ring-slate-200/70">
          <Icon size={30} className="text-slate-400" strokeWidth={1.5} aria-hidden />
        </div>
      )}
      <h3 className="text-lg font-semibold tracking-tight text-slate-800">{title}</h3>
      {description && (
        <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-500">{description}</p>
      )}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
