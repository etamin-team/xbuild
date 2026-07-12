import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle, Clock, CheckCircle2, TrendingDown,
  Search, X, Phone, Calendar, ChevronDown, ChevronUp,
  ArrowRight, Banknote, User,
} from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { EmptyState } from '../../components/common/EmptyState';
import { PageSkeleton, ListSkeleton } from '../../components/common/Skeleton';
import { formatCurrency, formatDate, formatPercent } from '../../utils/format';

const STATUS = {
  overdue: {
    label: 'Муддати ўтган',
    icon: AlertTriangle,
    bar: 'bg-red-500',
    badge: 'bg-red-100 text-red-700 border border-red-200',
    row: 'border-l-red-500',
    bg: 'bg-red-50/60',
  },
  risk: {
    label: 'Риск',
    icon: Clock,
    bar: 'bg-amber-400',
    badge: 'bg-amber-100 text-amber-700 border border-amber-200',
    row: 'border-l-amber-400',
    bg: 'bg-amber-50/40',
  },
  normal: {
    label: 'Норма',
    icon: CheckCircle2,
    bar: 'bg-emerald-500',
    badge: 'bg-emerald-100 text-emerald-700 border border-emerald-200',
    row: 'border-l-slate-200',
    bg: '',
  },
};

function fmtShort(n) {
  if (!n && n !== 0) return '—';
  if (Math.abs(n) >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)} млрд`;
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)} млн`;
  return new Intl.NumberFormat('uz-UZ').format(Math.round(n));
}

function DebtorCard({ debtor }) {
  const [expanded, setExpanded] = useState(false);
  const st = STATUS[debtor.status] || STATUS.normal;
  const StIcon = st.icon;
  const pct = Math.min(debtor.paidPercent || 0, 100);

  return (
    <div className={`border-l-4 ${st.row} ${st.bg} bg-white hover:bg-slate-50/80 transition-colors`}>

      <div
        className="grid grid-cols-12 gap-3 px-4 py-3.5 cursor-pointer items-center"
        onClick={() => setExpanded(e => !e)}
      >
        <div className="col-span-12 sm:col-span-3 flex flex-col gap-0.5">
          <div className="flex items-center gap-1.5">
            <p className="text-sm font-bold text-slate-900 leading-tight">
              {debtor.client?.firstName} {debtor.client?.lastName}
            </p>
          </div>
          {debtor.client?.phone && (
            <p className="text-xs text-slate-500 flex items-center gap-1">
              <Phone size={10} className="text-slate-400" />
              {debtor.client.phone}
            </p>
          )}
          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
            <span className="text-[11px] font-mono text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
              {debtor.contractNumber}
            </span>
            <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${st.badge}`}>
              <StIcon size={10} />
              {st.label}
            </span>
          </div>
        </div>

        <div className="col-span-6 sm:col-span-2">
          <p className="text-xs font-semibold text-slate-700 truncate">{debtor.project?.name || '—'}</p>
          {debtor.apartment && (
            <p className="text-xs text-slate-400 mt-0.5">
              №{debtor.apartment.number} · {debtor.apartment.floor}-қ
            </p>
          )}
        </div>

        <div className="col-span-6 sm:col-span-3">
          <div className="flex justify-between text-[11px] font-medium mb-1.5">
            <span className="text-slate-500">Тўланган</span>
            <span className={`font-bold ${pct >= 100 ? 'text-emerald-600' : pct >= 50 ? 'text-blue-600' : 'text-slate-700'}`}>
              {pct.toFixed(0)}%
            </span>
          </div>
          <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${pct >= 100 ? 'bg-emerald-500' : pct >= 50 ? 'bg-blue-500' : 'bg-amber-400'
                }`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex justify-between text-[11px] mt-1 text-slate-400">
            <span>{fmtShort(debtor.totalPaid)}</span>
            <span>{fmtShort(debtor.totalPrice)}</span>
          </div>
        </div>

        <div className="col-span-6 sm:col-span-2 text-right sm:text-left">
          <p className="text-[11px] text-slate-400 mb-0.5">Қолган қарз</p>
          <p className="text-sm font-extrabold text-slate-800 leading-tight">
            {fmtShort(debtor.totalDebt)}
            <span className="text-[10px] font-medium text-slate-400 ml-0.5">сўм</span>
          </p>
          {debtor.overdueAmount > 0 && (
            <p className="text-xs font-bold text-red-600 flex items-center gap-0.5 mt-0.5">
              <AlertTriangle size={10} />
              {fmtShort(debtor.overdueAmount)} муддати ўтган
            </p>
          )}
        </div>

        <div className="col-span-6 sm:col-span-2 flex items-center justify-between gap-1">
          <div className="min-w-0">
            {debtor.nextPayment ? (
              <>
                <p className="text-[11px] text-slate-400 mb-0.5">Навбатдаги</p>
                <p className={`text-xs font-bold leading-tight ${debtor.nextPayment.daysLeft <= 3 ? 'text-amber-700' :
                  debtor.nextPayment.daysLeft <= 7 ? 'text-amber-600' : 'text-slate-700'
                  }`}>
                  {fmtShort(debtor.nextPayment.amount)} сўм
                </p>
                <p className={`text-[11px] mt-0.5 ${debtor.nextPayment.daysLeft <= 3 ? 'text-amber-600 font-semibold' : 'text-slate-400'
                  }`}>
                  {formatDate(debtor.nextPayment.dueDate)}
                  {debtor.nextPayment.daysLeft !== null && (
                    <span className="ml-1">({debtor.nextPayment.daysLeft}к)</span>
                  )}
                </p>
              </>
            ) : (
              <p className="text-xs text-slate-400">—</p>
            )}
          </div>
          <button className="text-slate-400 hover:text-slate-600 p-1 shrink-0">
            {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="px-4 pb-4 pt-0 border-t border-slate-100">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">
            <div className="bg-white rounded-xl border border-slate-200 p-3">
              <p className="text-[11px] text-slate-400 mb-1">Умумий сумма</p>
              <p className="text-sm font-bold text-slate-800">{formatCurrency(debtor.totalPrice)}</p>
            </div>
            <div className="bg-emerald-50 rounded-xl border border-emerald-200 p-3">
              <p className="text-[11px] text-emerald-600 mb-1">Тўланган</p>
              <p className="text-sm font-bold text-emerald-800">{formatCurrency(debtor.totalPaid)}</p>
            </div>
            <div className="bg-slate-50 rounded-xl border border-slate-200 p-3">
              <p className="text-[11px] text-slate-400 mb-1">Қолди</p>
              <p className="text-sm font-bold text-slate-800">{formatCurrency(debtor.totalDebt)}</p>
            </div>
            {debtor.overdueAmount > 0 ? (
              <div className="bg-red-50 rounded-xl border border-red-200 p-3">
                <p className="text-[11px] text-red-500 mb-1">Муддати ўтган ({debtor.overdueCount} та)</p>
                <p className="text-sm font-bold text-red-700">{formatCurrency(debtor.overdueAmount)}</p>
              </div>
            ) : (
              <div className="bg-white rounded-xl border border-slate-200 p-3">
                <p className="text-[11px] text-slate-400 mb-1">Менежер</p>
                <p className="text-sm font-semibold text-slate-700">
                  {debtor.manager ? `${debtor.manager.firstName} ${debtor.manager.lastName}` : '—'}
                </p>
              </div>
            )}
          </div>
          {debtor.manager && debtor.overdueAmount > 0 && (
            <p className="text-xs text-slate-500 mt-2 flex items-center gap-1.5">
              <User size={11} className="text-slate-400" />
              Менежер: <span className="font-medium">{debtor.manager.firstName} {debtor.manager.lastName}</span>
              <span className="text-slate-400 mx-1">·</span>
              Шартнома: {formatDate(debtor.saleDate)}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function SummaryStrip({ summary }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      <div className="lg:col-span-2 bg-gradient-to-br from-slate-700 to-slate-900 rounded-2xl p-4 text-white shadow-md">
        <p className="text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">Умумий Қарздорлик</p>
        <p className="text-2xl font-extrabold leading-tight">
          {fmtShort(summary?.totalDebt)}
          <span className="text-sm font-medium text-slate-400 ml-1.5">сўм</span>
        </p>
        <p className="text-xs text-slate-400 mt-1">{summary?.totalSales || 0} та фаол шартнома</p>
      </div>

      <div className="bg-red-600 rounded-2xl p-4 text-white shadow-md shadow-red-200">
        <p className="text-xs font-semibold text-red-200 uppercase tracking-wider mb-1">Муддати ўтган</p>
        <p className="text-xl font-extrabold leading-tight">{fmtShort(summary?.totalOverdue)}<span className="text-xs ml-1 text-red-200">сўм</span></p>
        <p className="text-xs text-red-200 mt-1 flex items-center gap-1"><AlertTriangle size={10} />{summary?.overdueCount || 0} та шартнома</p>
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4">
        <p className="text-xs font-semibold text-amber-600 uppercase tracking-wider mb-1">Риск зонаси</p>
        <p className="text-xl font-extrabold text-amber-800 leading-tight">{summary?.riskCount || 0}<span className="text-xs font-medium text-amber-500 ml-1">та</span></p>
        <p className="text-xs text-amber-600 mt-1">7 кун ичида тўлов</p>
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4">
        <p className="text-xs font-semibold text-blue-600 uppercase tracking-wider mb-1">Бугун</p>
        <p className="text-xl font-extrabold text-blue-800 leading-tight">
          {fmtShort(summary?.todayPaymentsTotal)}<span className="text-xs font-medium text-blue-400 ml-1">сўм</span>
        </p>
        <p className="text-xs text-blue-500 mt-1">{summary?.todayPayments?.length || 0} та тўлов</p>
      </div>

      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4">
        <p className="text-xs font-semibold text-emerald-600 uppercase tracking-wider mb-1">Норма</p>
        <p className="text-xl font-extrabold text-emerald-800 leading-tight">{summary?.normalCount || 0}<span className="text-xs font-medium text-emerald-500 ml-1">та</span></p>
        <p className="text-xs text-emerald-600 mt-1">Муаммосиз шартнома</p>
      </div>
    </div>
  );
}

function OverdueList({ items }) {
  if (!items.length) return (
    <div className="flex flex-col items-center justify-center py-16 text-slate-400">
      <CheckCircle2 size={40} className="mb-3 text-emerald-300" />
      <p className="text-sm font-medium text-slate-500">Муддати ўтган тўловлар йўқ</p>
    </div>
  );

  return (
    <div className="divide-y divide-slate-100">
      {items.map((item, i) => (
        <div key={i} className="grid grid-cols-12 gap-3 px-4 py-3.5 items-center hover:bg-red-50/40 transition-colors border-l-4 border-l-red-400">
          <div className="col-span-12 sm:col-span-4">
            <p className="text-sm font-bold text-slate-800">{item.client?.firstName} {item.client?.lastName}</p>
            <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1"><Phone size={10} />{item.client?.phone}</p>
            <span className="text-[11px] font-mono text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded mt-1 inline-block">{item.contractNumber}</span>
          </div>
          <div className="col-span-6 sm:col-span-2 text-xs text-slate-600">
            <p className="font-medium">{item.project?.name}</p>
            {item.apartment && <p className="text-slate-400 mt-0.5">№{item.apartment.number} · {item.apartment.floor}-қ</p>}
          </div>
          <div className="col-span-6 sm:col-span-2 text-right sm:text-left">
            <p className="text-[11px] text-slate-400 mb-0.5">Тўлов суммаси</p>
            <p className="text-sm font-bold text-slate-700">{fmtShort(item.amount)} сўм</p>
            {item.paidAmount > 0 && <p className="text-[11px] text-emerald-600">{fmtShort(item.paidAmount)} тўланган</p>}
          </div>
          <div className="col-span-6 sm:col-span-2">
            <p className="text-[11px] text-red-500 font-semibold mb-0.5">Қолган</p>
            <p className="text-base font-extrabold text-red-700">{fmtShort(item.remaining)}<span className="text-xs font-normal ml-0.5">сўм</span></p>
          </div>
          <div className="col-span-6 sm:col-span-2 flex flex-col items-end sm:items-start">
            <p className="text-[11px] text-slate-400 mb-0.5">Муддат: {formatDate(item.dueDate)}</p>
            <span className="inline-flex items-center gap-1 bg-red-100 text-red-700 text-xs font-bold px-2.5 py-1 rounded-full border border-red-200">
              <AlertTriangle size={10} />
              {item.daysOverdue} кун ўтди
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

function TodayList({ items }) {
  if (!items.length) return (
    <div className="flex flex-col items-center justify-center py-16 text-slate-400">
      <Calendar size={40} className="mb-3 opacity-30" />
      <p className="text-sm font-medium text-slate-500">Бугун тўловлар йўқ</p>
    </div>
  );

  return (
    <div className="divide-y divide-slate-100">
      {items.map((item, i) => (
        <div key={i} className="grid grid-cols-12 gap-3 px-4 py-3.5 items-center hover:bg-blue-50/30 transition-colors border-l-4 border-l-blue-400">
          <div className="col-span-12 sm:col-span-4">
            <p className="text-sm font-bold text-slate-800">{item.client?.firstName} {item.client?.lastName}</p>
            <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1"><Phone size={10} />{item.client?.phone}</p>
            <span className="text-[11px] font-mono text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded mt-1 inline-block">{item.contractNumber}</span>
          </div>
          <div className="col-span-6 sm:col-span-3 text-xs">
            <p className="font-semibold text-slate-700">{item.project?.name}</p>
            {item.apartment && <p className="text-slate-400 mt-0.5">№{item.apartment.number}</p>}
            {item.manager && <p className="text-slate-400 mt-0.5">{item.manager.firstName} {item.manager.lastName}</p>}
          </div>
          <div className="col-span-6 sm:col-span-5 flex items-center justify-end gap-3">
            {item.paidAmount > 0 && (
              <div className="text-right">
                <p className="text-[11px] text-slate-400">Тўланган</p>
                <p className="text-xs font-semibold text-emerald-600">{fmtShort(item.paidAmount)} сўм</p>
              </div>
            )}
            <div className="text-right">
              <p className="text-[11px] text-blue-500 font-semibold mb-0.5">Тўланиши керак</p>
              <p className="text-lg font-extrabold text-blue-800">{fmtShort(item.remaining)}<span className="text-xs font-normal ml-0.5">сўм</span></p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function Debts() {
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [activeTab, setActiveTab] = useState('list');

  const [pendingFrom, setPendingFrom] = useState('');
  const [pendingTo, setPendingTo] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const hasDateFilter = !!(dateFrom || dateTo);

  const handleDateSearch = () => {
    setDateFrom(pendingFrom);
    setDateTo(pendingTo);
    setPage(1);
  };

  const handleDateReset = () => {
    setPendingFrom('');
    setPendingTo('');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  const { data: summary } = useQuery({
    queryKey: ['debts-summary'],
    queryFn: () => api.get('/debts/summary'),
    select: r => r.data,
  });

  const { data: debtData, isLoading } = useQuery({
    queryKey: ['debts', page, statusFilter, search, dateFrom, dateTo],
    queryFn: () => api.get('/debts', {
      params: {
        page, limit: 20,
        status: statusFilter || undefined,
        search: search || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      },
    }),
    select: r => r,
    keepPreviousData: true,
    enabled: activeTab === 'list',
  });

  const { data: overdueList = [], isLoading: overdueLoading } = useQuery({
    queryKey: ['debts-overdue'],
    queryFn: () => api.get('/debts/overdue'),
    select: r => r.data,
    enabled: activeTab === 'overdue',
  });

  const { data: todayList = [], isLoading: todayLoading } = useQuery({
    queryKey: ['debts-today'],
    queryFn: () => api.get('/debts/today'),
    select: r => r.data,
    enabled: activeTab === 'today',
  });

  const debtors = debtData?.data || [];
  const pagination = debtData?.pagination || {};

  const TABS = [
    { id: 'list', label: 'Барча қарздорлар', count: null },
    { id: 'overdue', label: 'Муддати ўтган', count: summary?.overdueCount },
    { id: 'today', label: 'Бугун', count: summary?.todayPayments?.length },
  ];

  const STATUS_PILLS = [
    { val: '', label: 'Барчаси' },
    { val: 'overdue', label: 'Муддати ўтган' },
    { val: 'risk', label: 'Риск' },
    { val: 'normal', label: 'Норма' },
  ];

  return (
    <PageWrapper title="Қарздорлар" subtitle="Тўловлар ва қарздорликлар бошқаруви">

      <SummaryStrip summary={summary} />

      {(summary?.todayPayments?.length || 0) > 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 flex items-center gap-3">
          <Calendar size={16} className="text-blue-600 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-blue-800">
              Бугун {summary.todayPayments.length} та тўлов кутилмоқда
            </p>
            <p className="text-xs text-blue-500 mt-0.5">
              Жами: {fmtShort(summary.todayPaymentsTotal)} сўм
            </p>
          </div>
          <button onClick={() => setActiveTab('today')}
            className="text-xs font-semibold text-blue-700 bg-blue-100 hover:bg-blue-200 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1 shrink-0">
            Кўриш <ArrowRight size={12} />
          </button>
        </div>
      )}

      <div className="flex gap-1.5 bg-slate-100 rounded-xl p-1 w-fit flex-wrap">
        {TABS.map(tab => (
          <button key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all flex items-center gap-1.5 ${activeTab === tab.id
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-500 hover:text-slate-700'
              }`}>
            {tab.label}
            {tab.count > 0 && (
              <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded-full ${activeTab === tab.id
                ? tab.id === 'overdue' ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'
                : 'bg-slate-200 text-slate-500'
                }`}>
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {activeTab === 'list' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">

          <div className="flex flex-col gap-2.5 px-4 py-3.5 border-b border-slate-100">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex gap-1 bg-slate-100 rounded-lg p-0.5 flex-wrap">
                {STATUS_PILLS.map(p => (
                  <button key={p.val}
                    onClick={() => { setStatusFilter(p.val); setPage(1); }}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${statusFilter === p.val
                      ? p.val === 'overdue' ? 'bg-red-500 text-white shadow-sm'
                        : p.val === 'risk' ? 'bg-amber-500 text-white shadow-sm'
                          : p.val === 'normal' ? 'bg-emerald-500 text-white shadow-sm'
                            : 'bg-white text-slate-700 shadow-sm'
                      : 'text-slate-500 hover:text-slate-700'
                      }`}>
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  className="pl-8 pr-8 py-1.5 text-sm border border-slate-200 rounded-lg outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-100 w-44 transition-all"
                  placeholder="Исм ёки телефон..."
                  value={search}
                  onChange={e => { setSearch(e.target.value); setPage(1); }}
                />
                {search && (
                  <button onClick={() => { setSearch(''); setPage(1); }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 shrink-0">
                <Calendar size={13} className="text-slate-400" />
                <span>Муддат:</span>
              </div>
              <input
                type="date"
                value={pendingFrom}
                onChange={e => setPendingFrom(e.target.value)}
                className="py-1.5 px-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-100 transition-all w-36"
              />
              <span className="text-slate-400 text-xs font-medium">—</span>
              <input
                type="date"
                value={pendingTo}
                onChange={e => setPendingTo(e.target.value)}
                className="py-1.5 px-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-100 transition-all w-36"
              />
              <button
                onClick={handleDateSearch}
                disabled={!pendingFrom && !pendingTo}
                className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-sm font-semibold transition-all ${(pendingFrom || pendingTo)
                    ? 'bg-red-500 hover:bg-red-600 active:bg-red-700 text-white shadow-sm shadow-red-200'
                    : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  }`}
              >
                <Search size={13} />
                Қидириш
              </button>
              {hasDateFilter && (
                <button
                  onClick={handleDateReset}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-sm font-semibold bg-slate-100 hover:bg-slate-200 text-slate-600 transition-all"
                >
                  <X size={13} />
                  Тозалаш
                </button>
              )}
              {hasDateFilter && (
                <span className="text-xs text-slate-400 italic">
                  {dateFrom && dateTo
                    ? `${dateFrom} — ${dateTo}`
                    : dateFrom ? `${dateFrom} дан` : `${dateTo} гача`}
                </span>
              )}
            </div>
          </div>

          {!isLoading && debtors.length > 0 && (
            <div className="hidden sm:grid grid-cols-12 gap-3 px-4 py-2.5 bg-slate-50 border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              <div className="col-span-3">Мижоз</div>
              <div className="col-span-2">Лойиҳа / Квартира</div>
              <div className="col-span-3">Тўлов жараёни</div>
              <div className="col-span-2">Қолган қарз</div>
              <div className="col-span-2">Навбатдаги тўлов</div>
            </div>
          )}

          {isLoading ? (
            <div className="p-4"><PageSkeleton stats={0} filters={false} body="list" rows={5} /></div>
          ) : debtors.length === 0 ? (
            <div className="p-4">
              <EmptyState
                icon={CheckCircle2}
                title="Қарздорлар топилмади"
                description="Фильтрни ўзгартириб кўринг"
                bordered={false}
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {debtors.map(d => <DebtorCard key={d.saleId} debtor={d} />)}
            </div>
          )}

          {pagination.pages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 bg-slate-50/50">
              <p className="text-xs text-slate-500">Жами {pagination.total} та</p>
              <div className="flex items-center gap-1">
                <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}
                  className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition-colors text-sm">
                  ←
                </button>
                <span className="px-3 text-xs font-medium text-slate-600">{page} / {pagination.pages}</span>
                <button disabled={page >= pagination.pages} onClick={() => setPage(p => p + 1)}
                  className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition-colors text-sm">
                  →
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'overdue' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-100 bg-red-50/60 flex items-center gap-2">
            <AlertTriangle size={16} className="text-red-600" />
            <h3 className="text-sm font-bold text-red-800">
              Муддати ўтган тўловлар
              {overdueList.length > 0 && <span className="ml-2 text-red-600">({overdueList.length} та)</span>}
            </h3>
          </div>
          {overdueLoading ? <div className="p-4"><ListSkeleton rows={4} /></div> : <OverdueList items={overdueList} />}
        </div>
      )}

      {activeTab === 'today' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-100 bg-blue-50/60 flex items-center gap-2">
            <Calendar size={16} className="text-blue-600" />
            <h3 className="text-sm font-bold text-blue-800">
              Бугун тўланиши керак
              {todayList.length > 0 && <span className="ml-2 text-blue-600">({todayList.length} та)</span>}
            </h3>
          </div>
          {todayLoading ? <div className="p-4"><ListSkeleton rows={4} /></div> : <TodayList items={todayList} />}
        </div>
      )}
    </PageWrapper>
  );
}
