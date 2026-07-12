import { useQuery } from '@tanstack/react-query';
import { Wrench, ScanLine, Inbox, User, Calendar } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { EmptyState } from '../../components/common/EmptyState';
import { ListSkeleton } from '../../components/common/Skeleton';
import { formatDateTime } from '../../utils/format';
import { formatEquipmentType, EQUIPMENT_CATEGORIES } from '../../constants/equipment';

export default function UstaEquipment() {
  const { data: records = [], isLoading } = useQuery({
    queryKey: ['custody-mine', 'equipment'],
    queryFn: () => api.get('/custody/mine?itemType=equipment'),
    select: (r) => r?.data || [],
  });

  return (
    <PageWrapper
      title="Менинг ускуналарим"
      subtitle="Сизнинг номингиздаги ускуналар"
      actions={
        <Button
          icon={<ScanLine size={15} />}
          onClick={() => window.location.assign('/usta/transfer')}
        >
          QR сканерлаш
        </Button>
      }
    >
      {!isLoading && records.length > 0 && (
        <div className="card p-4 mb-4 bg-amber-50 border-amber-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center">
              <Wrench size={18} />
            </div>
            <div className="flex-1">
              <p className="text-xs text-amber-700 font-semibold uppercase tracking-wide">Жами</p>
              <p className="text-2xl font-bold text-amber-900 leading-none mt-0.5">
                {records.length} <span className="text-sm font-normal text-amber-700">дона</span>
              </p>
            </div>
          </div>
          <p className="text-[11px] text-amber-700 mt-2">
            Ускуналар блокка ўтказилмайди. Қайтариш учун омборчига топширинг.
          </p>
        </div>
      )}

      {isLoading ? (
        <ListSkeleton rows={5} />
      ) : records.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="Ҳозирча сизда ускуна йўқ"
          description="Омборчига мурожаат қилинг — у сизга ускуна беради"
          action={
            <Button icon={<ScanLine size={15} />} onClick={() => window.location.assign('/usta/transfer')}>
              QR сканерлаш
            </Button>
          }
        />
      ) : (
        <div className="card divide-y divide-slate-100">
          {records.map((r) => (
            <div key={r._id} className="p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                <Wrench size={18} className="text-slate-500" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {r.equipmentSnapshot?.name || '—'}
                </p>
                <div className="flex items-center gap-3 mt-1 text-xs text-slate-500 flex-wrap">
                  {r.equipmentSnapshot?.type && (
                    <span className="px-1.5 py-0.5 bg-slate-100 rounded text-[10px] font-medium">
                      {formatEquipmentType(r.equipmentSnapshot.type, r.equipmentSnapshot.category || EQUIPMENT_CATEGORIES.TOOL)}
                    </span>
                  )}
                  {r.equipmentSnapshot?.brand && <span>{r.equipmentSnapshot.brand}</span>}
                  {r.equipmentSnapshot?.model && <span>{r.equipmentSnapshot.model}</span>}
                  {r.equipmentSnapshot?.plateNumber && (
                    <span className="font-mono text-[11px]">{r.equipmentSnapshot.plateNumber}</span>
                  )}
                </div>
                <div className="flex items-center gap-3 mt-1.5 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <User size={10} />{r.issuedBy ? `${r.issuedBy.firstName} ${r.issuedBy.lastName}` : '—'}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar size={10} />{formatDateTime(r.issuedAt)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </PageWrapper>
  );
}
