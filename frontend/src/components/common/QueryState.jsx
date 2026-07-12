import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { PageSkeleton } from './Skeleton';

/**
 * Canonical loading / error / empty handling for list pages.
 * skeleton / body: table | list | grid | expandable | split | calendar | dashboard
 */
export function QueryState({
  isLoading,
  isError,
  error,
  isEmpty,
  emptyIcon,
  emptyTitle = 'Маълумот йўқ',
  emptyDescription,
  emptyAction,
  onRetry,
  skeleton = 'table',
  body,
  stats = 0,
  filters = false,
  skeletonRows = 6,
  cols = 6,
  gridCols = 3,
  children,
}) {
  if (isLoading) {
    return (
      <PageSkeleton
        body={body || skeleton}
        stats={stats}
        filters={filters}
        rows={skeletonRows}
        cols={cols}
        gridCols={gridCols}
      />
    );
  }

  if (isError) {
    return (
      <ErrorState
        title="Маълумотни юклаб бўлмади"
        description={error?.message || 'Сервер билан алоқада хатолик'}
        onRetry={onRetry}
        retryLabel="Қайта уриниш"
      />
    );
  }

  if (isEmpty) {
    return (
      <EmptyState
        icon={emptyIcon}
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    );
  }

  return children;
}
