import { cn } from '../../utils/cn';

/**
 * Base shimmer block — smooth sliding gradient (see .skeleton-shimmer in index.css).
 */
export function Skeleton({ className, rounded = 'rounded-md', ...rest }) {
  return <div className={cn('skeleton-shimmer', rounded, className)} {...rest} />;
}

export function SkeletonCircle({ size = 40, rounded = 'rounded-full', className, style, ...rest }) {
  return (
    <Skeleton
      rounded={rounded}
      className={cn('shrink-0', className)}
      style={{ width: size, height: size, ...style }}
      {...rest}
    />
  );
}

/** A few text lines of varied width. */
export function SkeletonText({ lines = 3, className }) {
  return (
    <div className={cn('space-y-2.5', className)}>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton
          key={i}
          className="h-3.5"
          style={{ width: i === lines - 1 ? '58%' : `${88 - (i % 3) * 10}%` }}
        />
      ))}
    </div>
  );
}

/** Row of KPI / stat cards. */
export function StatCardsSkeleton({ count = 4, cols = 4, className }) {
  const grid = {
    2: 'grid-cols-2',
    3: 'grid-cols-2 sm:grid-cols-3',
    4: 'grid-cols-2 lg:grid-cols-4',
    5: 'grid-cols-2 sm:grid-cols-5',
  }[cols] || 'grid-cols-2 lg:grid-cols-4';
  return (
    <div className={cn('grid gap-3', grid, className)}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <SkeletonCircle size={40} rounded="rounded-xl" />
          <div className="flex-1 space-y-2.5">
            <Skeleton className="h-3 w-2/3" rounded="rounded-full" />
            <Skeleton className="h-5 w-1/2" rounded="rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Grid of content cards. */
export function CardGridSkeleton({ count = 6, cols = 3, className }) {
  const colClass = { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-2 lg:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4' }[cols] || 'sm:grid-cols-2 lg:grid-cols-3';
  return (
    <div className={cn('grid grid-cols-1 gap-4', colClass, className)}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <SkeletonCircle size={42} rounded="rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="h-3 w-2/5" rounded="rounded-full" />
            </div>
          </div>
          <SkeletonText lines={2} />
        </div>
      ))}
    </div>
  );
}

/** Stacked list rows (avatar + two lines + trailing value). */
export function ListSkeleton({ rows = 6, className }) {
  return (
    <div className={cn('space-y-2.5', className)}>
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-sm"
        >
          <SkeletonCircle size={40} rounded="rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4" style={{ width: `${42 + (i % 3) * 8}%` }} />
            <Skeleton className="h-3 rounded-full" style={{ width: `${55 + (i % 4) * 6}%` }} />
          </div>
          <Skeleton className="h-5 w-14" rounded="rounded-md" />
        </div>
      ))}
    </div>
  );
}

/**
 * A full table card skeleton that matches `.table-wrap`.
 */
export function TableCardSkeleton({ rows = 6, cols = 5, className }) {
  const widths = [38, 22, 18, 16, 14, 20, 12];
  return (
    <div className={cn('overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm', className)}>
      <div className="flex gap-4 border-b border-slate-100 bg-slate-50/90 px-4 py-3.5">
        {Array.from({ length: cols }).map((_, c) => (
          <Skeleton
            key={c}
            className="h-3 flex-1"
            rounded="rounded-full"
            style={{ maxWidth: `${widths[c % widths.length]}%`, minWidth: 48 }}
          />
        ))}
      </div>
      <div className="divide-y divide-slate-50">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="flex items-center gap-4 px-4 py-3.5">
            {Array.from({ length: cols }).map((_, c) => (
              <Skeleton
                key={c}
                className="h-3.5 flex-1"
                rounded={c === 0 ? 'rounded-md' : 'rounded-full'}
                style={{ maxWidth: `${48 + ((r + c) % 5) * 8}%`, minWidth: 40 }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Generic page skeleton: optional stats, filters, then table/list/grid.
 */
export function PageSkeleton({
  stats = 0,
  filters = true,
  body = 'table',
  rows = 6,
  cols = 5,
}) {
  return (
    <div className="space-y-4">
      {stats > 0 && <StatCardsSkeleton count={stats} />}
      {filters && (
        <div className="flex flex-wrap gap-2.5">
          <Skeleton className="h-10 min-w-[180px] flex-1" rounded="rounded-lg" />
          <Skeleton className="h-10 w-40" rounded="rounded-lg" />
          <Skeleton className="h-10 w-36" rounded="rounded-lg" />
        </div>
      )}
      {body === 'table' && <TableCardSkeleton rows={rows} cols={cols} />}
      {body === 'list' && <ListSkeleton rows={rows} />}
      {body === 'grid' && <CardGridSkeleton count={rows} />}
    </div>
  );
}

/** Content-area only skeleton while lazy route chunks load (never covers sidebar). */
export function PageContentSkeleton() {
  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4">
        <div className="space-y-2.5">
          <Skeleton className="h-6 w-44" rounded="rounded-md" />
          <Skeleton className="h-3.5 w-60" rounded="rounded-full" />
        </div>
        <Skeleton className="h-9 w-36" rounded="rounded-lg" />
      </div>
      <div className="px-5 pb-5">
        <PageSkeleton stats={0} filters body="table" rows={7} cols={5} />
      </div>
    </div>
  );
}
