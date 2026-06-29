import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from './Button';
import { LoadingOverlay } from './Spinner';
import { EmptyState } from './EmptyState';

/**
 * Standard loading / error / empty handling for useQuery results.
 */
export function QueryState({
  isLoading,
  isError,
  error,
  isEmpty,
  emptyIcon,
  emptyTitle = 'Маълумот йўқ',
  emptyDescription,
  onRetry,
  children,
}) {
  if (isLoading) return <LoadingOverlay />;

  if (isError) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-red-100 bg-red-50/50 px-6 py-12 text-center">
        <AlertTriangle className="text-red-500" size={32} />
        <div>
          <p className="font-semibold text-slate-900">Маълумотни юклаб бўлмади</p>
          <p className="mt-1 text-sm text-slate-600">{error?.message || 'Сервер билан алоқада хатолик'}</p>
        </div>
        {onRetry && (
          <Button variant="secondary" icon={<RefreshCw size={15} />} onClick={onRetry}>
            Қайта уриниш
          </Button>
        )}
      </div>
    );
  }

  if (isEmpty) {
    return <EmptyState icon={emptyIcon} title={emptyTitle} description={emptyDescription} />;
  }

  return children;
}
