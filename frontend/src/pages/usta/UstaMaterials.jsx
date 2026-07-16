import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Package, ScanLine, Inbox, User, Calendar, CheckCircle2, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { PageSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { formatDateTime } from '../../utils/format';

function isPending(r) {
  return r?.confirmationStatus === 'pending';
}

/** Confirm pending rows: prefer confirm-batch per batchCode, else single confirm. */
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

export default function UstaMaterials() {
  const qc = useQueryClient();
  const { data: records = [], isLoading } = useQuery({
    queryKey: ['custody-mine', 'material'],
    queryFn: () => api.get('/custody/mine?itemType=material'),
    select: (r) => r?.data || [],
  });

  const pending = useMemo(() => records.filter(isPending), [records]);
  const confirmed = useMemo(() => records.filter((r) => !isPending(r)), [records]);
  const totalQty = records.reduce((sum, r) => sum + (r.quantity || 0), 0);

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
      toast.success(`${n} та материал қабул қилинди`);
      qc.invalidateQueries({ queryKey: ['custody-mine'] });
    },
    onError: (e) => toast.error(e?.message || 'Хато юз берди'),
  });

  return (
    <PageWrapper
      title="Менинг материалларим"
      subtitle="Сизнинг номингиздаги материаллар"
      actions={
        <div className="flex gap-2">
          <Link to="/usta/requests">
            <Button variant="secondary" icon={<Package size={15} />}>Заявка</Button>
          </Link>
          <Link to="/usta/transfer">
            <Button icon={<ScanLine size={15} />}>QR сканерлаш</Button>
          </Link>
        </div>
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

      {!isLoading && pending.length > 0 && (
        <div className="card p-4 mb-4 bg-amber-50 border-amber-200">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
              <AlertCircle size={18} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-amber-900">
                {pending.length} та материал қабул қилишни кутмоқда
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                Омборчи берган материални олганингизни тасдиқланг. Тасдиқланмаган материални блокка ўтказа олмайсиз.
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
          title="Ҳозирча сизда материал йўқ"
          description="Омбордан заявка юборинг ёки омборчи чиқаришини кутинг"
          action={(
            <Link to="/usta/requests">
              <Button size="sm">Заявка юбориш</Button>
            </Link>
          )}
        />
      ) : (
        <div className="space-y-4">
          {pending.length > 0 && (
            <div className="card divide-y divide-amber-100 border-amber-200">
              <div className="px-4 py-2.5 bg-amber-50/80">
                <p className="text-xs font-semibold text-amber-800 uppercase tracking-wide">
                  Тасдиқлаш керак
                </p>
              </div>
              {pending.map((r) => (
                <MaterialRow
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
                <MaterialRow key={r._id} r={r} />
              ))}
            </div>
          )}
        </div>
      )}
    </PageWrapper>
  );
}

function MaterialRow({ r, pending = false, confirming = false, onConfirm }) {
  return (
    <div className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
          pending ? 'bg-amber-100' : 'bg-slate-100'
        }`}>
          <Package size={18} className={pending ? 'text-amber-600' : 'text-slate-500'} />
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
