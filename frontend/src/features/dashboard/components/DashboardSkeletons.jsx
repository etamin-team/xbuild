export function SkLine({ w, h = 'h-3', variant = 'dark', extra = '' }) {
  return <div className={`${h} ${w} rounded-lg ${variant === 'light' ? 'skeleton-light' : 'skeleton-dark'} ${extra}`} />;
}

export function AptKpiSkeletonCard({ variant }) {
  const skin = {
    blue:  { wrap: 'bg-gradient-to-br from-blue-600  to-blue-500  shadow-sm', v: 'light' },
    green: { wrap: 'bg-gradient-to-br from-emerald-600 to-emerald-500 shadow-sm', v: 'light' },
    amber: { wrap: 'bg-white border border-amber-200 shadow-sm', v: 'dark'  },
    slate: { wrap: 'bg-white border border-slate-200 shadow-sm',  v: 'dark'  },
  }[variant];
  return (
    <div className={`rounded-2xl p-4 ${skin.wrap}`}>
      <div className="flex items-center gap-2 mb-3">
        <SkLine w="w-7" h="h-7" variant={skin.v} extra="rounded-lg shrink-0" />
        <SkLine w="w-24" variant={skin.v} />
      </div>
      <SkLine w="w-20" h="h-8" variant={skin.v} extra="rounded-xl mb-2" />
      <SkLine w="w-28" variant={skin.v} />
    </div>
  );
}
