import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Wrench, ScanLine, Inbox, User, Calendar, Clock, CheckCircle2, AlertCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { EmptyState } from '../../components/common/EmptyState';
import { PageSkeleton } from '../../components/common/Skeleton';
import { formatDate, formatDateTime, dueLabel, daysUntilDue } from '../../utils/format';
import { formatEquipmentType, EQUIPMENT_CATEGORIES } from '../../constants/equipment';
import { cn } from '../../utils/cn';

function isPending(r) {
  return r?.confirmationStatus === 'pending';
}

async function confirmPendingRecords(pending) {
  const batches = new Set();
  const singles = [];
  for (const r of pending) {
    if (r.batchCode) batches.add(r.batchCode);
    else singles.push(r._id);
  }
  let n = 0;
  for (const batchCode of batches) {
    const res = await api.post('/custody/confirm-batch', { batchCode });
    n += res?.data?.confirmed ?? 0;
  }
  for (const id of singles) {
    await api.post(`/custody/${id}/confirm`);
    n += 1;
  }
  return n;
}

export default function UstaEquipment() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: records = [], isLoading } = useQuery({
    queryKey: ['custody-mine', 'equipment'],
    queryFn: () => api.get('/custody/mine?itemType=equipment'),
    select: (r) => r?.data || [],
  });

  const pending = useMemo(() => records.filter(isPending), [records]);
  const confirmed = useMemo(() => records.filter((r) => !isPending(r)), [records]);

  const totalPieces = useMemo(
    () => records.reduce((sum, r) => sum + (Number(r.quantity) || 1), 0),
    [records],
  );

  const confirmMut = useMutation({
    mutationFn: (id) => api.post(`/custody/${id}/confirm`),
    onSuccess: (res) => {
      toast.success(res?.message || 'Қабул қилинди');
      qc.invalidateQueries({ queryKey: ['custody-mine'] });
    },
    onError: (e) => toast.error(e?.message || 'Хато юз берди'),
  });

  const confirmAllMut = useMutation({
    mutationFn: () => confirmPendingRecords(pending),
    onSuccess: (n) => {
      toast.success(`${n} та ускуна қабул қилинди`);
      qc.invalidateQueries({ queryKey: ['custody-mine'] });
    },
    onError: (e) => toast.error(e?.message || 'Хато юз берди'),
  });

  return (
    <PageWrapper
      title="Менинг ускуналарим"
      subtitle="Сизнинг номингиздаги ускуналар ва қайтариш муддати"
      actions={
        <Button
          icon={<ScanLine size={15} />}
          onClick={() => navigate('/usta/transfer')}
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
                {totalPieces} <span className="text-sm font-normal text-amber-700">дона</span>
              </p>
            </div>
          </div>
          <p className="text-[11px] text-amber-700 mt-2">
            Ускуналар блокка ўтказилмайди. Муддатда омборчига қайтаринг.
          </p>
        </div>
      )}

      {!isLoading && pending.length > 0 && (
        <div className="card p-4 mb-4 bg-orange-50 border-orange-200">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-500 text-white flex items-center justify-center shrink-0">
              <AlertCircle size={18} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-orange-900">
                {pending.length} та ускуна қабул қилишни кутмоқда
              </p>
              <p className="text-xs text-orange-800 mt-0.5">
                Омборчи берган ускунани олганингизни тасдиқланг.
              </p>
              <Button
                className="mt-3 w-full sm:w-auto"
                size="xl"
                icon={<CheckCircle2 size={20} />}
                loading={confirmAllMut.isPending}
                onClick={() => confirmAllMut.mutate()}
              >
                Барчасини қабул қилдим
              </Button>
            </div>
          </div>
        </div>
      )}

      {isLoading ? (
        <PageSkeleton stats={1} filters={false} body="list" rows={5} />
      ) : records.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="Ҳозирча сизда ускуна йўқ"
          description="Омборчига мурожаат қилинг — у сизга ускуна беради"
        />
      ) : (
        <div className="space-y-4">
          {pending.length > 0 && (
            <div className="card divide-y divide-orange-100 border-orange-200">
              <div className="px-4 py-2.5 bg-orange-50/80">
                <p className="text-xs font-semibold text-orange-800 uppercase tracking-wide">
                  Тасдиқлаш керак
                </p>
              </div>
              {pending.map((r) => (
                <EquipmentRow
                  key={r._id}
                  r={r}
                  pending
                  confirming={confirmMut.isPending && confirmMut.variables === r._id}
                  onConfirm={() => confirmMut.mutate(r._id)}
                />
              ))}
            </div>
          )}

          {confirmed.length > 0 && (
            <div className="card divide-y divide-slate-100">
              {pending.length > 0 && (
                <div className="px-4 py-2.5 bg-slate-50">
                  <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                    Қабул қилинган
                  </p>
                </div>
              )}
              {confirmed.map((r) => (
                <EquipmentRow key={r._id} r={r} />
              ))}
            </div>
          )}
        </div>
      )}
    </PageWrapper>
  );
}

function EquipmentRow({ r, pending = false, confirming = false, onConfirm }) {
  const days = daysUntilDue(r.dueAt);
  const label = dueLabel(r.dueAt);
  const overdue = days != null && days < 0;
  const soon = days != null && days >= 0 && days <= 2;

  return (
    <div className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
          pending ? 'bg-orange-100' : 'bg-slate-100'
        }`}>
          <Wrench size={18} className={pending ? 'text-orange-600' : 'text-slate-500'} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-semibold text-slate-900 truncate">
              {r.equipmentSnapshot?.name || '—'}
              {(r.quantity || 1) > 1 ? (
                <span className="ml-1.5 text-xs font-bold text-blue-700">×{r.quantity}</span>
              ) : null}
            </p>
            {label && !pending && (
              <span className={cn(
                'shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-full',
                overdue && 'bg-red-100 text-red-700',
                soon && !overdue && 'bg-amber-100 text-amber-800',
                !soon && !overdue && 'bg-emerald-100 text-emerald-700',
              )}>
                {label}
              </span>
            )}
          </div>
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
          <div className="flex items-center gap-3 mt-1.5 text-[11px] text-slate-400 flex-wrap">
            <span className="inline-flex items-center gap-1">
              <User size={10} />{r.issuedBy ? `${r.issuedBy.firstName} ${r.issuedBy.lastName}` : '—'}
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar size={10} />Берилган: {formatDateTime(r.issuedAt)}
            </span>
            {r.dueAt && (
              <span className="inline-flex items-center gap-1">
                <Clock size={10} />Қайтариш: {formatDate(r.dueAt)}
              </span>
            )}
          </div>
        </div>
      </div>
      {pending && (
        <Button
          className="w-full sm:w-auto shrink-0"
          size="xl"
          variant="primary"
          icon={<CheckCircle2 size={20} />}
          loading={confirming}
          onClick={onConfirm}
        >
          Қабул қилдим
        </Button>
      )}
    </div>
  );
}
