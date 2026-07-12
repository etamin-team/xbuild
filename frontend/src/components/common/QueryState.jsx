import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { TableCardSkeleton, ListSkeleton, CardGridSkeleton } from './Skeleton';

/**
 * Canonical loading / error / empty handling for list pages.
 * Prefer this over ad-hoc LoadingOverlay + custom empty markup.
 *
 * skeleton: 'table' | 'list' | 'grid'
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
  skeletonRows = 6,
  children,
}) {
  if (isLoading) {
    if (skeleton === 'list') return <ListSkeleton rows={skeletonRows} />;
    if (skeleton === 'grid') return <CardGridSkeleton count={skeletonRows} />;
    return <TableCardSkeleton rows={skeletonRows} cols={6} />;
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
