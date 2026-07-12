import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Package, ScanLine, Inbox, User, Calendar } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { PageSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { formatDateTime } from '../../utils/format';

export default function UstaMaterials() {
  const { data: records = [], isLoading } = useQuery({
    queryKey: ['custody-mine', 'material'],
    queryFn: () => api.get('/custody/mine?itemType=material'),
    select: (r) => r?.data || [],
  });

  const totalQty = records.reduce((sum, r) => sum + (r.quantity || 0), 0);

  return (
    <PageWrapper
      title="Менинг материалларим"
      subtitle="Сизнинг номингиздаги материаллар"
      actions={
        <Link to="/usta/transfer">
          <Button icon={<ScanLine size={15} />}>QR сканерлаш</Button>
        </Link>
      }
    >
      <div className="card p-4 mb-4 bg-blue-50 border-blue-200">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center">
            <Package size={18} />
          </div>
          <div className="flex-1">
            <p className="text-xs text-blue-700 font-semibold uppercase tracking-wide">Жами</p>
            <p className="text-2xl font-bold text-blue-900 leading-none mt-0.5">
              {totalQty} <span className="text-sm font-normal text-blue-700">позиция</span>
            </p>
          </div>
        </div>
      </div>

      {isLoading ? (
        <PageSkeleton stats={1} filters={false} body="list" rows={5} />
      ) : records.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="Ҳозирча сизда материал йўқ"
          description="Омборчига мурожаат қилинг — у сизга материал чиқариб беради"
        />
      ) : (
        <div className="card divide-y divide-slate-100">
          {records.map((r) => (
            <div key={r._id} className="p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                <Package size={18} className="text-slate-500" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {r.materialSnapshot?.name || '—'}
                </p>
                <div className="flex items-center gap-3 mt-1 text-xs text-slate-500">
                  <span className="font-bold text-blue-700 text-base">
                    {r.quantity} <span className="text-xs font-normal text-slate-500">{r.materialSnapshot?.unit || ''}</span>
                  </span>
                  {r.materialSnapshot?.brand && (
                    <span className="truncate">{r.materialSnapshot.brand}</span>
                  )}
                </div>
                <div className="flex items-center gap-3 mt-1.5 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <User size={10} />{r.issuedBy ? `${r.issuedBy.firstName} ${r.issuedBy.lastName}` : '—'}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar size={10} />{formatDateTime(r.issuedAt)}
                  </span>
                  {r.warehouseId?.name && (
                    <span>· {r.warehouseId.name}</span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </PageWrapper>
  );
}
