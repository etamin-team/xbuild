import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Banknote, CalendarClock, FileText, ListChecks, WalletCards } from 'lucide-react';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { AccountingInsightPanel } from './components/AccountingInsightPanel';
import { AccountingMetricCard } from './components/AccountingMetricCard';
import { CashFlowChart } from './components/CashFlowChart';
import { DashboardSkeleton } from '../../components/common/Skeleton';
import api from '../../api';
import { formatCurrency, formatNumber } from '../../utils/format';

function fmt(value) {
  return value ? formatNumber(value) : '0';
}

export default function BuxgalteriyaOverview() {
  const { data: dashboard, isLoading: dashboardLoading } = useQuery({
    queryKey: ['buxgalteriya-dashboard'],
    queryFn: () => api.get('/buxgalteriya/dashboard'),
    select: r => r.data,
  });

  const { data: cashflow, isLoading: cashflowLoading } = useQuery({
    queryKey: ['buxgalteriya-cashflow'],
    queryFn: () => api.get('/buxgalteriya/cashflow', { params: { months: 6 } }),
    select: r => r.data || [],
  });

  const { data: arAging } = useQuery({
    queryKey: ['buxgalteriya-ar-aging'],
    queryFn: () => api.get('/buxgalteriya/ar-aging'),
    select: r => r.data,
  });

  const { data: needsAttention } = useQuery({
    queryKey: ['buxgalteriya-needs-attention'],
    queryFn: () => api.get('/buxgalteriya/needs-attention'),
    select: r => r.data,
  });

  const isLoading = dashboardLoading || cashflowLoading;

  const cashBalanceLabel = useMemo(() => {
    const uzs = dashboard?.cash?.balanceUZS || 0;
    const usd = dashboard?.cash?.balanceUSD || 0;
    if (usd && uzs) return `${fmt(uzs)} сўм · $${fmt(usd)}`;
    if (usd) return `$${fmt(usd)}`;
    if (uzs) return `${fmt(uzs)} сўм`;
    return formatCurrency(0);
  }, [dashboard?.cash]);

  const receivableLabel = useMemo(() => {
    const uzs = dashboard?.receivables?.totalUZS || 0;
    const usd = dashboard?.receivables?.totalUSD || 0;
    if (usd && uzs) return `${fmt(uzs)} сўм · $${fmt(usd)}`;
    if (usd) return `$${fmt(usd)}`;
    if (uzs) return `${fmt(uzs)} сўм`;
    return formatCurrency(0);
  }, [dashboard?.receivables]);

  const overdueLabel = useMemo(() => {
    const uzs = dashboard?.overdue?.totalUZS || 0;
    const usd = dashboard?.overdue?.totalUSD || 0;
    if (usd && uzs) return `${fmt(uzs)} сўм · $${fmt(usd)}`;
    if (usd) return `$${fmt(usd)}`;
    if (uzs) return `${fmt(uzs)} сўм`;
    return formatCurrency(0);
  }, [dashboard?.overdue]);

  const hasOverdue = (dashboard?.overdue?.count || 0) > 0;
  const arBuckets = arAging?.buckets || [];
  const totalArCount = arBuckets.reduce((s, b) => s + b.count, 0);
  const attentionItems = needsAttention?.items || [];

  return (
    <PageWrapper
      title="Buxgalteriya"
      subtitle="Касса, қарздорлик ва маош бир назоратда"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <AccountingMetricCard
          label="Касса баланси"
          value={cashBalanceLabel}
          icon={WalletCards}
          tone="emerald"
          detail={dashboard?.cash?.registerCount ? { label: `${dashboard.cash.registerCount} та касса` } : null}
        />
        <AccountingMetricCard
          label="Дебиторлик қарз"
          value={receivableLabel}
          icon={FileText}
          tone="blue"
          detail={dashboard?.receivables?.activeCount ? { label: `${dashboard.receivables.activeCount} та қарз` } : null}
        />
        <AccountingMetricCard
          label="Муддати ўтган"
          value={overdueLabel}
          icon={CalendarClock}
          tone="red"
          detail={hasOverdue ? { label: `${dashboard.overdue.count} та инвойс`, direction: 'down' } : { label: '0 та инвойс' }}
        />
        <AccountingMetricCard
          label="Маош (бу ой)"
          value={formatCurrency(dashboard?.payroll?.paidUZS || 0)}
          icon={Banknote}
          tone="violet"
          detail={{ label: `${dashboard?.payroll?.plannedCount || 0} та кутилмоқда` }}
        />
      </div>

      {isLoading ? (
        <div className="mt-5">
          <DashboardSkeleton stats={0} />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
          <div className="xl:col-span-3">
            <CashFlowChart data={cashflow} />
          </div>

          <div className="space-y-5 xl:col-span-2">
            <AccountingInsightPanel title="Дебиторлик муддати" eyebrow="Муддат гуруҳлари бўйича қарздорлик">
              {totalArCount === 0 ? (
                <div className="flex min-h-20 items-center justify-center rounded-xl bg-slate-50 px-4 text-center">
                  <p className="text-sm text-slate-400">Қарздорликлар йўқ</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {arBuckets.map(bucket => (
                    <div key={bucket.key}>
                      <div className="flex items-center justify-between text-xs text-slate-600">
                        <span className="font-semibold">{bucket.label}</span>
                        <span className="text-slate-500">
                          {bucket.count} та · {fmt(bucket.totalUZS)} сўм
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full bg-blue-500 transition-all"
                          style={{ width: `${Math.min(100, bucket.totalUZS / 1_000_000)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </AccountingInsightPanel>

            <AccountingInsightPanel
              title="Диққат талаб қилади"
              action={(
                <button type="button" className="flex items-center gap-1 text-xs font-semibold text-blue-600 transition-colors hover:text-blue-800">
                  Барчасини кўриш <ArrowRight size={13} />
                </button>
              )}
            >
              {attentionItems.length === 0 ? (
                <div className="flex items-center gap-3 rounded-xl bg-emerald-50 px-4 py-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                    <ListChecks size={15} />
                  </div>
                  <p className="text-sm font-medium text-emerald-800">Барча ҳисоб-фактуралар жойида</p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {attentionItems.slice(0, 5).map((item, idx) => (
                    <li
                      key={`${item.kind}-${idx}`}
                      className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2.5"
                    >
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                        <Banknote size={13} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-800">{item.title}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">{item.detail}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </AccountingInsightPanel>
          </div>
        </div>
      )}
    </PageWrapper>
  );
}
