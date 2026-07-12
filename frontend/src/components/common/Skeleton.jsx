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

export function FilterBarSkeleton({ count = 3, className }) {
  const widths = ['min-w-[180px] flex-1', 'w-40', 'w-36', 'w-28', 'w-32'];
  return (
    <div className={cn('flex flex-wrap gap-2.5', className)}>
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className={cn('h-10', widths[i % widths.length])} rounded="rounded-lg" />
      ))}
    </div>
  );
}

/** Row of KPI / stat cards. */
export function StatCardsSkeleton({ count = 4, cols, className }) {
  const resolvedCols = cols || Math.min(Math.max(count, 2), 5);
  const grid = {
    2: 'grid-cols-2',
    3: 'grid-cols-2 sm:grid-cols-3',
    4: 'grid-cols-2 lg:grid-cols-4',
    5: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5',
    6: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6',
  }[resolvedCols] || 'grid-cols-2 lg:grid-cols-4';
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
  const colClass = {
    2: 'sm:grid-cols-2',
    3: 'sm:grid-cols-2 lg:grid-cols-3',
    4: 'sm:grid-cols-2 lg:grid-cols-4',
  }[cols] || 'sm:grid-cols-2 lg:grid-cols-3';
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
          <div className="flex gap-2 pt-1">
            <Skeleton className="h-6 w-16" rounded="rounded-md" />
            <Skeleton className="h-6 w-20" rounded="rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Stacked list rows (avatar + two lines + trailing value). */
export function ListSkeleton({ rows = 6, className }) {
  return (
    <div className={cn('overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm divide-y divide-slate-50', className)}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 p-3.5">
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

/** Expandable document / purchase-style cards. */
export function ExpandableListSkeleton({ rows = 5, className }) {
  return (
    <div className={cn('space-y-3', className)}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <SkeletonCircle size={36} rounded="rounded-lg" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="h-3 w-1/4" rounded="rounded-full" />
              </div>
            </div>
            <Skeleton className="h-6 w-20" rounded="rounded-full" />
          </div>
          <div className="flex gap-4">
            <Skeleton className="h-3 w-24" rounded="rounded-full" />
            <Skeleton className="h-3 w-20" rounded="rounded-full" />
            <Skeleton className="h-3 w-16" rounded="rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Table card matching `.table-wrap`. */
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

/** Master list + detail panel (Stages / Warehouse). */
export function SplitPageSkeleton({ filters = true, className }) {
  return (
    <div className={cn('space-y-4', className)}>
      {filters && <FilterBarSkeleton count={2} />}
      <div className="flex gap-5 items-start">
        <div className="min-w-0 flex-1 space-y-4">
          {Array.from({ length: 2 }).map((_, g) => (
            <div key={g} className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-24" rounded="rounded-full" />
                </div>
                <Skeleton className="h-3 w-16" rounded="rounded-full" />
              </div>
              <div className="divide-y divide-slate-50">
                {Array.from({ length: 3 }).map((_, r) => (
                  <div key={r} className="flex items-center gap-3 px-5 py-3">
                    <SkeletonCircle size={32} rounded="rounded-lg" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-3.5 w-2/5" />
                      <Skeleton className="h-3 w-1/4" rounded="rounded-full" />
                    </div>
                    <Skeleton className="h-5 w-16" rounded="rounded-full" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="hidden w-[360px] shrink-0 space-y-3 rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm lg:block">
          <Skeleton className="h-5 w-3/5" />
          <Skeleton className="h-3 w-2/5" rounded="rounded-full" />
          <div className="space-y-2 pt-2">
            <Skeleton className="h-24 w-full" rounded="rounded-lg" />
            <SkeletonText lines={4} />
          </div>
        </div>
      </div>
    </div>
  );
}

/** Month calendar grid (Attendance). */
export function CalendarSkeleton({ stats = 6, className }) {
  return (
    <div className={cn('space-y-4', className)}>
      {stats > 0 && <StatCardsSkeleton count={stats} cols={Math.min(stats, 6)} />}
      <FilterBarSkeleton count={3} />
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <Skeleton className="h-5 w-36" />
          <div className="flex gap-2">
            <Skeleton className="h-8 w-8" rounded="rounded-lg" />
            <Skeleton className="h-8 w-8" rounded="rounded-lg" />
          </div>
        </div>
        <div className="mb-2 grid grid-cols-7 gap-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="mx-auto h-3 w-8" rounded="rounded-full" />
          ))}
        </div>
        <div className="grid grid-cols-7 gap-2">
          {Array.from({ length: 35 }).map((_, i) => (
            <Skeleton key={i} className="aspect-square w-full" rounded="rounded-lg" />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Dashboard / analytics: KPIs + chart + side panel. */
export function DashboardSkeleton({ stats = 4, className }) {
  return (
    <div className={cn('space-y-5', className)}>
      {stats > 0 && <StatCardsSkeleton count={stats} cols={Math.min(stats, 4)} />}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
        <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm xl:col-span-3">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-56 w-full" rounded="rounded-xl" />
        </div>
        <div className="space-y-3 xl:col-span-2">
          <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <Skeleton className="h-4 w-32" />
            <SkeletonText lines={5} />
          </div>
          <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <Skeleton className="h-4 w-28" />
            <ListSkeleton rows={3} />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Compose a page-shaped skeleton.
 * body: 'table' | 'list' | 'grid' | 'expandable' | 'split' | 'calendar' | 'dashboard'
 */
export function PageSkeleton({
  stats = 0,
  filters = true,
  filterCount = 3,
  body = 'table',
  rows = 6,
  cols = 5,
  gridCols = 3,
  className,
}) {
  if (body === 'calendar') return <CalendarSkeleton stats={stats} className={className} />;
  if (body === 'dashboard') return <DashboardSkeleton stats={stats || 4} className={className} />;
  if (body === 'split') {
    return (
      <div className={cn(className)}>
        {stats > 0 && <div className="mb-4"><StatCardsSkeleton count={stats} /></div>}
        <SplitPageSkeleton filters={filters} />
      </div>
    );
  }

  return (
    <div className={cn('space-y-4', className)}>
      {stats > 0 && <StatCardsSkeleton count={stats} cols={Math.min(stats, 5)} />}
      {filters && <FilterBarSkeleton count={filterCount} />}
      {body === 'table' && <TableCardSkeleton rows={rows} cols={cols} />}
      {body === 'list' && <ListSkeleton rows={rows} />}
      {body === 'expandable' && <ExpandableListSkeleton rows={rows} />}
      {body === 'grid' && <CardGridSkeleton count={rows} cols={gridCols} />}
    </div>
  );
}

/** Content-area skeleton while lazy route chunks load (never covers sidebar). */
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
