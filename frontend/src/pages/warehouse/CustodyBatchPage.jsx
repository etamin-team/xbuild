import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Package, User, Calendar, Warehouse, ArrowLeft, CheckCircle2 } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { LoadingOverlay } from '../../components/common/Spinner';
import { EmptyState } from '../../components/common/EmptyState';
import { formatDateTime, formatNumber } from '../../utils/format';

export default function CustodyBatchPage() {
  const { code } = useParams();
  const navigate = useNavigate();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['custody-batch', code],
    queryFn: () => api.get(`/custody/batch/${encodeURIComponent(code)}`),
    select: (r) => r?.data || null,
    retry: false,
  });

  if (isLoading) {
    return (
      <PageWrapper title="Партия">
        <LoadingOverlay />
      </PageWrapper>
    );
  }

  if (isError || !data) {
    return (
      <PageWrapper title="Партия">
        <EmptyState
          icon={Package}
          title="Партия топилмади"
          description={`"${code}" коди бўйича партия мавжуд эмас`}
          action={<Button variant="secondary" onClick={() => navigate('/ombor')}><ArrowLeft size={14} className="mr-1.5" />Орқага</Button>}
        />
      </PageWrapper>
    );
  }

  const usta = data.usta ? `${data.usta.firstName} ${data.usta.lastName}` : '—';
  const issuedBy = data.issuedBy ? `${data.issuedBy.firstName} ${data.issuedBy.lastName}` : '—';

  return (
    <PageWrapper title="Партия таркиби" subtitle={data.batchCode}>
      <div className="card p-4 mb-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <User size={16} />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">Уста</p>
            <p className="text-sm font-semibold text-slate-800 truncate">{usta}</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <Warehouse size={16} />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">Омбор</p>
            <p className="text-sm font-semibold text-slate-800 truncate">{data.warehouse?.name || '—'}</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
            <Calendar size={16} />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">Сана</p>
            <p className="text-sm font-semibold text-slate-800 truncate">{formatDateTime(data.issuedAt)}</p>
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
          <p className="text-sm font-semibold text-slate-800">Материаллар ({data.totalItems})</p>
          <p className="text-xs text-slate-400">Берган: {issuedBy}</p>
        </div>
        <ul className="divide-y divide-slate-100">
          {data.items.map((it) => (
            <li key={it._id} className="px-4 py-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-slate-50 text-slate-500 flex items-center justify-center shrink-0">
                <Package size={15} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900 truncate">{it.name}</p>
                {it.status === 'closed' && (
                  <p className="text-[11px] text-emerald-600 inline-flex items-center gap-1">
                    <CheckCircle2 size={11} /> Блокка ўтказилган
                  </p>
                )}
              </div>
              <span className="font-bold text-blue-700 text-sm shrink-0">
                {formatNumber(it.quantity)} {it.unit}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-4">
        <Button variant="secondary" onClick={() => navigate('/ombor')}>
          <ArrowLeft size={14} className="mr-1.5" />Орқага
        </Button>
      </div>
    </PageWrapper>
  );
}
