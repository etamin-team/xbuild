import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar, ChevronDown, FileText, LayoutGrid, List, Plus, Search, X,
} from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { EmptyState } from '../../components/common/EmptyState';
import { PageSkeleton } from '../../components/common/Skeleton';
import { useNotify } from '../../hooks/useNotify';
import { NewInvoiceModal } from './components/NewInvoiceModal';
import { formatCurrency, formatDate, formatNumber } from '../../utils/format';
import { cn } from '../../utils/cn';

const STATUS_TABS = [
  { value: '',        label: 'Ҳаммаси' },
  { value: 'sent',    label: 'Тўлов кутилмоқда' },
  { value: 'draft',   label: 'Лойиҳа' },
  { value: 'paid',    label: 'Тўланган' },
  { value: 'void',    label: 'Бекор қилинган' },
  { value: 'overdue', label: 'Муддати ўтган' },
];

const STATUS_BADGES = {
  draft: 'bg-slate-100 text-slate-600 ring-slate-200',
  sent:  'bg-blue-50 text-blue-700 ring-blue-200',
  paid:  'bg-emerald-50 text-emerald-700 ring-emerald-200',
  void:  'bg-rose-50 text-rose-600 ring-rose-200',
};

const STATUS_DOT = {
  draft: 'bg-slate-400',
  sent:  'bg-blue-500',
  paid:  'bg-emerald-500',
  void:  'bg-rose-500',
};

const STATUS_LABEL = {
  draft: 'Лойиҳа',
  sent:  'Тўлов кутилмоқда',
  paid:  'Тўланган',
  void:  'Бекор қилинган',
};

function buildStatus({ status, dueDate, now }) {
  if (status === 'overdue') return 'overdue';
  if (status === 'sent' && dueDate && new Date(dueDate) < now) return 'overdue';
  return status;
}

function InvoiceRow({ invoice, now, onMarkPaid, onVoid, onDelete, busy }) {
  const projectName = invoice.projectId?.name || invoice.projectName || '—';
  const derived = buildStatus({ status: invoice.status, dueDate: invoice.dueDate, now });
  const isOverdue = derived === 'overdue';
  const balance = Math.max(Number(invoice.amount || 0) - Number(invoice.paidAmount || 0), 0);
  const balanceLabel = `${formatNumber(balance)} ${invoice.currency === 'USD' ? '$' : 'сўм'}`;

  return (
    <li className="grid grid-cols-12 items-center gap-3 border-b border-slate-100 px-4 py-3 text-sm transition-colors hover:bg-slate-50/60">
      <div className="col-span-12 sm:col-span-2">
        <p className="font-semibold text-slate-800">{invoice.invoiceNumber}</p>
        <p className="text-[11px] text-slate-400">ID · {invoice._id.slice(-6).toUpperCase()}</p>
      </div>
      <div className="col-span-12 sm:col-span-2">
        <p className="font-medium text-slate-700 truncate">{invoice.clientName}</p>
        <p className="text-[11px] text-slate-400 truncate">{projectName}</p>
      </div>
      <div className="col-span-6 sm:col-span-2 text-right tabular-nums text-slate-800">
        {formatNumber(invoice.amount)} {invoice.currency === 'USD' ? '$' : 'сўм'}
      </div>
      <div className="col-span-6 sm:col-span-1 text-right tabular-nums text-slate-500">
        {Number(invoice.paidAmount || 0) > 0 ? `${formatNumber(invoice.paidAmount)} ${invoice.currency === 'USD' ? '$' : 'сўм'}` : '—'}
      </div>
      <div className={cn('col-span-6 sm:col-span-1 text-right tabular-nums', isOverdue ? 'font-bold text-rose-600' : 'text-slate-700')}>
        {balanceLabel}
      </div>
      <div className="col-span-6 sm:col-span-1 text-slate-500 text-[12px]">
        {formatDate(invoice.dueDate)}
      </div>
      <div className="col-span-6 sm:col-span-1">
        <span className={cn(
          'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
          isOverdue ? 'bg-rose-50 text-rose-700 ring-rose-200' : STATUS_BADGES[derived] || STATUS_BADGES.draft,
        )}>
          <span className={cn('h-1.5 w-1.5 rounded-full', isOverdue ? 'bg-rose-500' : STATUS_DOT[derived])} />
          {derived === 'overdue' ? 'Муддати ўтган' : STATUS_LABEL[derived] || derived}
        </span>
      </div>
      <div className="col-span-6 sm:col-span-2 flex items-center justify-end gap-1.5">
        {derived !== 'paid' && derived !== 'void' && derived !== 'overdue' && (
          <button
            type="button"
            onClick={() => onMarkPaid(invoice)}
            disabled={busy}
            className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 disabled:opacity-50"
          >
            Тўланди
          </button>
        )}
        {derived !== 'void' && derived !== 'paid' && (
          <button
            type="button"
            onClick={() => onVoid(invoice)}
            disabled={busy}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
          >
            Бекор
          </button>
        )}
        <button
          type="button"
          onClick={() => onDelete(invoice)}
          disabled={busy}
          className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-400 transition-colors hover:border-rose-200 hover:text-rose-600 disabled:opacity-50"
          aria-label="Ўчириш"
        >
          <X size={12} />
        </button>
      </div>
    </li>
  );
}

function DateRangeField({ value, onChange, placeholder }) {
  return (
    <div className="relative">
      <input
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 pr-10 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
      />
      <Calendar size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
    </div>
  );
}

function ProjectSelect({ value, onChange, projects, isLoading }) {
  const [open, setOpen] = useState(false);
  const selected = projects.find((p) => p.value === value);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    const onClick = (e) => { if (!e.target.closest('[data-project-root]')) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [open]);
  return (
    <div data-project-root className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={isLoading}
        className={cn(
          'flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm transition-colors',
          open ? 'border-blue-400 ring-2 ring-blue-100' : 'hover:border-slate-300',
          isLoading && 'opacity-60',
        )}
      >
        <span className={cn('truncate text-left', !selected && 'text-slate-400')}>
          {selected ? selected.label : 'Барча лойиҳалар'}
        </span>
        <ChevronDown size={14} className={cn('shrink-0 text-slate-400 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div data-project-root className="t-dropdown is-open absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-xl">
          {projects.map((opt) => (
            <button
              key={opt.value ?? 'all'}
              type="button"
              onClick={() => { onChange(opt.value); setOpen(false); }}
              className={cn(
                'flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors',
                opt.value === value ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-700 hover:bg-slate-50',
              )}
            >
              <span className="truncate">{opt.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function BuxgalteriyaInvoices() {
  const notify = useNotify();
  const qc = useQueryClient();

  const [activeTab, setActiveTab] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [viewMode, setViewMode] = useState('list');
  const [isModalOpen, setModalOpen] = useState(false);

  const queryParams = useMemo(() => {
    const params = { limit: 200, project: 'true' };
    if (search) params.search = search;
    if (from)   params.from = from;
    if (to)     params.to = to;
    if (projectFilter) params.projectId = projectFilter;
    return params;
  }, [search, from, to, projectFilter]);

  const { data: invoicesData, isLoading } = useQuery({
    queryKey: ['buxgalteriya-invoices', queryParams],
    queryFn: () => api.get('/buxgalteriya/invoices', { params: queryParams }),
    select: (r) => r.data?.data || [],
    keepPreviousData: true,
  });

  const { data: projectsData, isLoading: projectsLoading } = useQuery({
    queryKey: ['buxgalteriya-invoice-projects-list'],
    queryFn: () => api.get('/projects?limit=200'),
    select: (r) => r.data?.data || r.data || [],
    staleTime: 60_000,
  });

  const projectOptions = useMemo(() => ([
    { value: '', label: 'Барча лойиҳалар' },
    ...(projectsData || []).map((p) => ({ value: p._id, label: p.name })),
  ]), [projectsData]);

  const invoices = useMemo(() => {
    const now = new Date();
    return (invoicesData || []).map((inv) => ({
      ...inv,
      derivedStatus: buildStatus({ status: inv.status, dueDate: inv.dueDate, now }),
    }));
  }, [invoicesData]);

  const filteredInvoices = useMemo(() => {
    if (!activeTab) return invoices;
    if (activeTab === 'overdue') return invoices.filter((i) => i.derivedStatus === 'overdue');
    return invoices.filter((i) => i.derivedStatus === activeTab);
  }, [invoices, activeTab]);

  const tabCounts = useMemo(() => {
    const counts = { all: invoices.length, draft: 0, sent: 0, paid: 0, void: 0, overdue: 0 };
    invoices.forEach((i) => {
      const s = i.derivedStatus;
      counts[s] = (counts[s] || 0) + 1;
    });
    return counts;
  }, [invoices]);

  const totals = useMemo(() => {
    let uzs = 0;
    let usd = 0;
    let outstandingUzs = 0;
    let outstandingUsd = 0;
    invoices.forEach((i) => {
      const amount = Number(i.amount || 0);
      const paid = Number(i.paidAmount || 0);
      const balance = Math.max(amount - paid, 0);
      if (i.currency === 'UZS') {
        uzs += amount;
        if (i.derivedStatus !== 'paid' && i.derivedStatus !== 'void') outstandingUzs += balance;
      } else if (i.currency === 'USD') {
        usd += amount;
        if (i.derivedStatus !== 'paid' && i.derivedStatus !== 'void') outstandingUsd += balance;
      }
    });
    return { uzs, usd, outstandingUzs, outstandingUsd };
  }, [invoices]);

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['buxgalteriya-invoices'] });
  };

  const createMut = useMutation({
    mutationFn: (payload) => api.post('/buxgalteriya/invoices', payload),
    onSuccess: () => {
      invalidateAll();
      setModalOpen(false);
      notify.success('Инвойс яратилди');
    },
    onError: (error) => {
      notify.error(error?.message || 'Инвойсни яратиб бўлмади');
    },
  });

  const markPaidMut = useMutation({
    mutationFn: (id) => api.post(`/buxgalteriya/invoices/${id}/record-payment`, { amount: null }),
    onSuccess: () => {
      invalidateAll();
      notify.success('Тўлов қайд этилди');
    },
    onError: (error) => notify.error(error?.message || 'Тўловни қайд этиб бўлмади'),
  });

  const voidMut = useMutation({
    mutationFn: (id) => api.post(`/buxgalteriya/invoices/${id}/void`),
    onSuccess: () => {
      invalidateAll();
      notify.success('Инвойс бекор қилинди');
    },
    onError: (error) => notify.error(error?.message || 'Инвойсни бекор қилиб бўлмади'),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => api.delete(`/buxgalteriya/invoices/${id}`),
    onSuccess: () => {
      invalidateAll();
      notify.success('Инвойс ўчирилди');
    },
    onError: (error) => notify.error(error?.message || 'Инвойсни ўчириб бўлмади'),
  });

  const handleMarkPaid = (inv) => markPaidMut.mutate(inv._id);
  const handleVoid = (inv) => {
    if (window.confirm(`"${inv.invoiceNumber}" инвойсини бекор қиласизми?`)) {
      voidMut.mutate(inv._id);
    }
  };
  const handleDelete = (inv) => {
    if (window.confirm(`"${inv.invoiceNumber}" инвойсини ўчирасизми?`)) {
      deleteMut.mutate(inv._id);
    }
  };

  const isMutating = createMut.isPending || markPaidMut.isPending || voidMut.isPending || deleteMut.isPending;

  const headerSummary = [
    {
      label: 'Чиқарилган (UZS)',
      value: `${formatNumber(totals.uzs)} сўм`,
      tone: 'slate',
    },
    {
      label: 'Чиқарилган (USD)',
      value: totals.usd ? `$${formatNumber(totals.usd)}` : formatCurrency(0),
      tone: 'slate',
    },
    {
      label: 'Қарздорлик (UZS)',
      value: `${formatNumber(totals.outstandingUzs)} сўм`,
      tone: totals.outstandingUzs ? 'amber' : 'slate',
    },
    {
      label: 'Қарздорлик (USD)',
      value: totals.outstandingUsd ? `$${formatNumber(totals.outstandingUsd)}` : formatCurrency(0),
      tone: totals.outstandingUsd ? 'amber' : 'slate',
    },
  ];

  return (
    <PageWrapper
      title="Инвойслар"
      subtitle="Инвойс яратинг, мижозларга юборинг, тўловларни қайд этиб боринг"
      actions={(
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            {[
              { value: 'list',  icon: <List size={15} />,        label: 'Рўйхат' },
              { value: 'board', icon: <LayoutGrid size={15} />, label: 'Лойиҳалар' },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setViewMode(opt.value)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all',
                  viewMode === opt.value ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800',
                )}
              >
                {opt.icon}
                <span className="hidden sm:inline">{opt.label}</span>
              </button>
            ))}
          </div>
          <Button onClick={() => setModalOpen(true)} icon={<Plus size={15} />}>
            Инвойс
          </Button>
        </div>
      )}
    >
      <div className="space-y-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-blue-600">Бухгалтерия · Инвойслар</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {headerSummary.map((stat) => (
          <div
            key={stat.label}
            className={cn(
              'rounded-2xl border p-4',
              stat.tone === 'amber'
                ? 'border-amber-200 bg-amber-50/40'
                : 'border-slate-200 bg-white',
            )}
          >
            <p className={cn(
              'text-[11px] font-semibold uppercase tracking-wider',
              stat.tone === 'amber' ? 'text-amber-700' : 'text-slate-500',
            )}>
              {stat.label}
            </p>
            <p className={cn(
              'mt-2 text-lg font-extrabold tabular-nums leading-none',
              stat.tone === 'amber' ? 'text-amber-700' : 'text-slate-900',
            )}>
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => {
          const countKey = tab.value || 'all';
          const count = tabCounts[countKey] || 0;
          const active = activeTab === tab.value;
          return (
            <button
              key={tab.value || 'all'}
              type="button"
              onClick={() => setActiveTab(tab.value)}
              className={cn(
                'inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors',
                active
                  ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300',
              )}
            >
              {tab.label}
              <span className={cn(
                'rounded-full px-1.5 text-[10px] font-bold',
                active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500',
              )}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <div className="relative flex-1">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Инвойс рақами, мижоз номи ёки лойиҳа..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:text-slate-600"
              aria-label="Қидирувни тозалаш"
            >
              <X size={12} />
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:max-w-md sm:grid-cols-2">
          <DateRangeField value={from} onChange={setFrom} placeholder="Бошланиш" />
          <DateRangeField value={to}   onChange={setTo}   placeholder="Тугаш" />
        </div>
        <div className="lg:max-w-xs lg:flex-1">
          <ProjectSelect
            value={projectFilter}
            onChange={setProjectFilter}
            projects={projectOptions}
            isLoading={projectsLoading}
          />
        </div>
      </div>

      {isLoading ? (
        <PageSkeleton stats={4} filters body="list" rows={6} />
      ) : filteredInvoices.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={invoices.length === 0 ? 'Ҳали инвойслар йўқ' : 'Ушбу филтр бўйича инвойс топилмади'}
          description={invoices.length === 0 ? 'Биринчи инвойсни яратиш учун «Инвойс» тугмасини босинг.' : 'Бошқа ҳолат ёки санани танлаб кўринг.'}
        />
      ) : viewMode === 'list' ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200">
          <div className="hidden border-b border-slate-200 bg-slate-50 px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 sm:grid sm:grid-cols-12 sm:gap-3">
            <div className="col-span-2">Инвойс #</div>
            <div className="col-span-2">Мижоз / Лойиҳа</div>
            <div className="col-span-2 text-right">Сумма</div>
            <div className="col-span-1 text-right">Тўланган</div>
            <div className="col-span-1 text-right">Қолдиқ</div>
            <div className="col-span-1">Муддат</div>
            <div className="col-span-1">Ҳолат</div>
            <div className="col-span-2 text-right">Амаллар</div>
          </div>
          <ul className="divide-y divide-slate-100">
            {filteredInvoices.map((inv) => (
              <InvoiceRow
                key={inv._id}
                invoice={inv}
                now={new Date()}
                onMarkPaid={handleMarkPaid}
                onVoid={handleVoid}
                onDelete={handleDelete}
                busy={isMutating}
              />
            ))}
          </ul>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredInvoices.map((inv) => {
            const projectName = inv.projectId?.name || inv.projectName || 'Лойиҳасиз';
            const isOverdue = inv.derivedStatus === 'overdue';
            return (
              <div
                key={inv._id}
                className="rounded-2xl border border-slate-200 bg-white p-5 transition-all hover:border-blue-300 hover:shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Инвойс</p>
                    <p className="mt-1 font-bold text-slate-900">{inv.invoiceNumber}</p>
                  </div>
                  <span className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
                    isOverdue ? 'bg-rose-50 text-rose-700 ring-rose-200' : STATUS_BADGES[inv.derivedStatus] || STATUS_BADGES.draft,
                  )}>
                    <span className={cn('h-1.5 w-1.5 rounded-full', isOverdue ? 'bg-rose-500' : STATUS_DOT[inv.derivedStatus])} />
                    {isOverdue ? 'Муддати ўтган' : STATUS_LABEL[inv.derivedStatus] || inv.derivedStatus}
                  </span>
                </div>
                <div className="mt-4 space-y-1">
                  <p className="text-sm font-semibold text-slate-700 truncate">{inv.clientName}</p>
                  <p className="text-[12px] text-slate-400 truncate">{projectName}</p>
                </div>
                <div className="mt-4 flex items-end justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Сумма</p>
                    <p className="mt-1 text-lg font-extrabold tabular-nums text-slate-900">
                      {formatNumber(inv.amount)} {inv.currency === 'USD' ? '$' : 'сўм'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Муддат</p>
                    <p className={cn('mt-1 text-sm font-semibold tabular-nums', isOverdue ? 'text-rose-600' : 'text-slate-700')}>
                      {formatDate(inv.dueDate)}
                    </p>
                  </div>
                </div>
                {inv.derivedStatus !== 'paid' && inv.derivedStatus !== 'void' && (
                  <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => handleMarkPaid(inv)}
                      disabled={isMutating}
                      className="flex-1 rounded-md border border-emerald-200 bg-emerald-50 py-1.5 text-[11px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 disabled:opacity-50"
                    >
                      Тўланди
                    </button>
                    <button
                      type="button"
                      onClick={() => handleVoid(inv)}
                      disabled={isMutating}
                      className="rounded-md border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                    >
                      Бекор
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <NewInvoiceModal
        isOpen={isModalOpen}
        onClose={() => setModalOpen(false)}
        onSubmit={(payload) => createMut.mutate(payload)}
        isSaving={createMut.isPending}
      />
    </PageWrapper>
  );
}
