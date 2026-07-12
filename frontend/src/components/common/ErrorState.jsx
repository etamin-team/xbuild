import { AlertTriangle, RefreshCw, Home } from 'lucide-react';
import { cn } from '../../utils/cn';

/**
 * Branded error panel. Used by the top-level error boundary and as a
 * react-query error fallback inside pages.
 *
 * `fullscreen` centers it in the viewport (boundary use); otherwise it renders
 * as an inline block that fits inside a page's content area.
 */
export function ErrorState({
  title = 'Хатолик юз берди',
  description = 'Кутилмаган хатолик рўй берди. Илтимос, саҳифани қайта юкланг.',
  onRetry,
  onHome,
  retryLabel = 'Қайта уриниш',
  homeLabel = 'Бош саҳифа',
  fullscreen = false,
  className,
}) {
  return (
    <div
      className={cn(
        'flex items-center justify-center',
        fullscreen ? 'min-h-screen bg-slate-50 p-6' : 'py-16 px-4',
        className,
      )}
    >
      <div className="w-full max-w-sm text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 ring-1 ring-red-100">
          <AlertTriangle className="h-7 w-7 text-red-500" />
        </div>
        <h2 className="text-base font-bold text-slate-900">{title}</h2>
        <p className="mt-1.5 text-sm text-slate-500 leading-relaxed">{description}</p>
        <div className="mt-5 flex items-center justify-center gap-2.5">
          {onRetry && (
            <button
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700"
            >
              <RefreshCw size={15} />
              {retryLabel}
            </button>
          )}
          {onHome && (
            <button
              onClick={onHome}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50"
            >
              <Home size={15} />
              {homeLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
