
function Sk({ className }) {
  return <div className={`bg-slate-200 rounded-lg animate-pulse ${className}`} />;
}

function Divider() {
  return <div className="h-px bg-slate-100 mx-5" />;
}

export function ProjectCardSkeleton() {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden border-t-[3px] border-t-slate-200 flex flex-col">
      <div className="px-5 pt-4 pb-3.5 space-y-2.5">
        <div className="flex items-start justify-between gap-3">
          <Sk className="h-4 w-3/4" />
          <Sk className="h-5 w-20 rounded-full shrink-0" />
        </div>
        <Sk className="h-3 w-1/2" />
        <Sk className="h-5 w-24 rounded-lg" />
        <div className="flex gap-1.5">
          <Sk className="h-4 w-10 rounded-full" />
          <Sk className="h-4 w-12 rounded-full" />
          <Sk className="h-4 w-16 rounded-full" />
          <Sk className="h-4 w-20 rounded-full" />
        </div>
      </div>

      <Divider />

      <div className="px-5 py-3 space-y-2">
        <div className="flex items-center justify-between">
          <Sk className="h-3 w-28" />
          <Sk className="h-3 w-14" />
        </div>
        <Sk className="h-2 w-full rounded-full" />
        <div className="flex gap-3">
          <Sk className="h-2.5 w-20" />
          <Sk className="h-2.5 w-16" />
          <Sk className="h-2.5 w-14" />
        </div>
      </div>

      <Divider />

      <div className="px-5 py-3 grid grid-cols-3 gap-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col items-center gap-1.5">
            <Sk className="h-2.5 w-12" />
            <Sk className="h-3.5 w-10" />
          </div>
        ))}
      </div>

      <Divider />

      <div className="px-5 py-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <Sk className="h-3 w-28" />
          <Sk className="h-3 w-8" />
        </div>
        <Sk className="h-2 w-full rounded-full" />
        <div className="flex items-center justify-between">
          <Sk className="h-2.5 w-32" />
          <Sk className="h-4 w-20 rounded-full" />
        </div>
      </div>

      <Divider />

      <div className="px-5 py-3 space-y-2">
        <div className="flex items-center justify-between">
          <Sk className="h-3 w-16" />
          <Sk className="h-3 w-14" />
        </div>
        <Sk className="h-1.5 w-full rounded-full" />
        <div className="flex items-center justify-between">
          <Sk className="h-2.5 w-28" />
          <Sk className="h-2.5 w-24" />
        </div>
      </div>

      <Divider />

      <div className="px-5 py-3 flex-1 flex items-center gap-2.5">
        <Sk className="h-7 w-7 rounded-lg shrink-0" />
        <div className="space-y-1.5 flex-1">
          <Sk className="h-3 w-32" />
          <Sk className="h-2.5 w-24" />
        </div>
      </div>

      <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
        <Sk className="h-3.5 w-20" />
        <div className="flex gap-1">
          <Sk className="h-6 w-6 rounded-lg" />
          <Sk className="h-6 w-6 rounded-lg" />
        </div>
      </div>
    </div>
  );
}

export function ProjectsPageSkeleton() {
  return (
    <div className="flex min-h-full flex-col">
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4 shadow-sm">
        <div className="space-y-1.5">
          <Sk className="h-5 w-36" />
          <Sk className="h-3 w-52" />
        </div>
        <Sk className="h-9 w-32 rounded-xl" />
      </div>

      <div className="flex-1 p-5 space-y-5">
        <div className="flex gap-2.5 flex-wrap">
          {[80, 72, 88, 96, 108].map((w, i) => (
            <div key={i} style={{ width: w }} className="h-10 bg-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {Array.from({ length: 3 }).map((_, i) => (
            <ProjectCardSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function ProjectDetailSkeleton() {
  return (
    <div className="flex min-h-full flex-col">
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 bg-slate-200 rounded-xl animate-pulse shrink-0" />
          <div className="h-3 w-20 bg-slate-200 rounded animate-pulse hidden sm:block" />
          <div className="h-3 w-3 bg-slate-100 rounded animate-pulse hidden sm:block" />
          <div className="h-4 w-44 bg-slate-200 rounded animate-pulse" />
        </div>
        <div className="h-9 w-40 bg-slate-200 rounded-xl animate-pulse" />
      </div>

      <div className="flex-1 p-5 space-y-5">

        <div className="relative rounded-2xl overflow-hidden h-52 bg-linear-to-br from-slate-300 via-slate-200 to-slate-300 animate-pulse">
          <div className="absolute inset-0 bg-linear-to-r from-transparent via-white/10 to-transparent" />

          <div className="absolute top-3 left-3">
            <div className="h-5 w-20 bg-white/25 rounded-full animate-pulse" />
          </div>
          <div className="absolute top-3 right-3">
            <div className="h-8 w-8 bg-white/20 rounded-xl animate-pulse" />
          </div>

          <div className="absolute bottom-0 left-0 right-0 px-5 pb-5 space-y-2.5">
            <div className="h-6 w-52 bg-white/25 rounded-lg animate-pulse" />
            <div className="h-3 w-36 bg-white/20 rounded animate-pulse" />
            <div className="flex gap-2 mt-1">
              <div className="h-5 w-16 bg-white/20 rounded-md animate-pulse" />
              <div className="h-5 w-20 bg-white/20 rounded-md animate-pulse" />
              <div className="h-5 w-28 bg-white/20 rounded-md animate-pulse" />
            </div>
          </div>
        </div>

        <div className="flex gap-2.5 flex-wrap">
          {[80, 76, 96, 116, 116].map((w, i) => (
            <div
              key={i}
              style={{ width: w }}
              className="h-10 bg-slate-200 rounded-xl animate-pulse"
            />
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          <ProjectCardSkeleton />
          <ProjectCardSkeleton />
          <div className="border-2 border-dashed border-slate-200 rounded-2xl min-h-48 bg-slate-50/60 animate-pulse" />
        </div>

      </div>
    </div>
  );
}
