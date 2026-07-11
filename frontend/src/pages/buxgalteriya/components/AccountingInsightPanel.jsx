export function AccountingInsightPanel({ title, eyebrow, children, action }) {
  return (
    <section className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">{title}</h2>
          {eyebrow && <p className="mt-2 text-sm text-slate-500">{eyebrow}</p>}
        </div>
        {action}
      </div>
      <div className="mt-7">{children}</div>
    </section>
  );
}
