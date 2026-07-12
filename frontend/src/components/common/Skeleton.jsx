import { cn } from '../../utils/cn';

/**
 * Base shimmer block. Everything else is composed from this.
 * Uses a subtle pulse so it reads as "content loading" without being noisy.
 */
export function Skeleton({ className, rounded = 'rounded-md', ...rest }) {
  return <div className={cn('animate-pulse bg-slate-200/80', rounded, className)} {...rest} />;
}

export function SkeletonCircle({ size = 40, className }) {
  return (
    <Skeleton
      rounded="rounded-full"
      className={cn('shrink-0', className)}
      style={{ width: size, height: size }}
    />
  );
}

/** A few text lines of varied width. */
export function SkeletonText({ lines = 3, className }) {
  return (
    <div className={cn('space-y-2', className)}>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton
          key={i}
          className="h-3.5"
          style={{ width: i === lines - 1 ? '60%' : `${85 - (i % 3) * 8}%` }}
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
        <div key={i} className="rounded-xl border border-slate-200 bg-white p-4 flex items-center gap-3">
          <SkeletonCircle size={38} rounded="rounded-lg" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3 w-2/3" />
            <Skeleton className="h-5 w-1/2" />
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
        <div key={i} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex items-center gap-3">
            <SkeletonCircle size={40} rounded="rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="h-3 w-2/5" />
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
        <div key={i} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
          <SkeletonCircle size={40} rounded="rounded-lg" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
          <Skeleton className="h-5 w-14" />
        </div>
      ))}
    </div>
  );
}

/**
 * A full table card skeleton (header row + body rows) that matches the app's
 * `.table-wrap` styling. Use when a page shows a data table while loading.
 */
export function TableCardSkeleton({ rows = 6, cols = 5, className }) {
  return (
    <div className={cn('overflow-hidden rounded-xl border border-slate-200 bg-white', className)}>
      <div className="flex gap-4 border-b border-slate-200 bg-slate-50 px-4 py-3">
        {Array.from({ length: cols }).map((_, c) => (
          <Skeleton key={c} className="h-3.5 flex-1" style={{ maxWidth: c === 0 ? '40%' : undefined }} />
        ))}
      </div>
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="flex items-center gap-4 px-4 py-3.5">
            {Array.from({ length: cols }).map((_, c) => (
              <Skeleton key={c} className="h-4 flex-1" style={{ width: `${55 + ((r + c) % 4) * 10}%` }} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Generic page skeleton: optional stat cards, an optional filter bar, then a
 * table or a list/grid body. Good default for most list/detail pages.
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
          <Skeleton className="h-10 flex-1 min-w-[180px]" rounded="rounded-lg" />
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
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4 -mx-0">
        <div className="space-y-2">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-3.5 w-56" />
        </div>
        <Skeleton className="h-9 w-32" rounded="rounded-lg" />
      </div>
      <PageSkeleton stats={0} filters body="table" rows={6} cols={5} />
    </div>
  );
}
