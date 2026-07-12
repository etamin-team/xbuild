import { Loader2 } from 'lucide-react';
import { cn } from '../../utils/cn';
import { PageSkeleton, TableCardSkeleton } from './Skeleton';

export function Spinner({ size = 'md', className }) {
  const px = { sm: 14, md: 22, lg: 32 };
  return <Loader2 size={px[size]} className={cn('animate-spin text-blue-600', className)} />;
}

export function PageLoader() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-700 shadow-lg">
        <Spinner size="md" className="text-white" />
      </div>
      <p className="text-sm font-medium text-slate-500">Yuklanmoqda...</p>
    </div>
  );
}

/**
 * Page-shaped loading. Pass body/stats/filters to match the destination page.
 * body: table | list | grid | expandable | split | calendar | dashboard | spinner
 */
export function LoadingOverlay({
  body = 'table',
  stats = 0,
  filters = false,
  filterCount = 3,
  rows = 6,
  cols = 5,
  gridCols = 3,
  variant,
}) {
  const resolved = variant || body;
  if (resolved === 'spinner') {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-20">
        <Spinner size="lg" />
        <p className="text-sm text-slate-400">Yuklanmoqda...</p>
      </div>
    );
  }
  return (
    <PageSkeleton
      body={resolved}
      stats={stats}
      filters={filters}
      filterCount={filterCount}
      rows={rows}
      cols={cols}
      gridCols={gridCols}
    />
  );
}

export function TableSkeleton({ rows = 5, cols = 5 }) {
  return <TableCardSkeleton rows={rows} cols={cols} />;
}
