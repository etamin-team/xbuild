import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ClipboardList, Package, CheckCircle2, XCircle, Inbox, User, Building2, CalendarClock, Printer, LoaderCircle, Clock3,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import toast from 'react-hot-toast';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { Combobox } from '../../components/common/Combobox';
import { PageSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { formatDateTime, formatNumber } from '../../utils/format';
import { useAuthStore } from '../../store/authStore';
import { cn } from '../../utils/cn';
import { printIssueThermalReceipt } from '../../utils/printIssueThermalReceipt';

const TABS = [
  { key: 'pending', label: 'Янги' },
  { key: 'collecting', label: 'Йиғиляпти' },
  { key: 'awaiting_stock', label: 'Кутилмоқда' },
  { key: 'fulfilled', label: 'Бажарилган' },
  { key: 'rejected', label: 'Рад этилган' },
];

const STATUS = {
  collecting: { label: 'Йиғиляпти', cls: 'bg-blue-50 text-blue-700' },
  awaiting_stock: { label: 'Кутилмоқда', cls: 'bg-amber-50 text-amber-700' },
};

export default function OmborRequests() {
  const qc = useQueryClient();
  const hasRole = useAuthStore((s) => s.hasRole);
  const tenant = useAuthStore((s) => s.tenant);
  const canFulfill = hasRole('admin', 'super_admin', 'storekeeper');
  const [tab, setTab] = useState('pending');
  const [fulfillId, setFulfillId] = useState(null);
  const [warehouseId, setWarehouseId] = useState('');
  const [rejectId, setRejectId] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [awaitStockId, setAwaitStockId] = useState(null);
  const [expectedStockAt, setExpectedStockAt] = useState('');

  const { data: requests = [], isLoading } = useQuery({
    queryKey: ['material-requests', tab],
    queryFn: () => api.get(`/material-requests?status=${tab}`),
    select: (r) => r?.data || [],
  });

  const { data: warehouses = [] } = useQuery({
    queryKey: ['warehouses-for-requests'],
    queryFn: () => api.get('/warehouses?limit=100'),
    select: (r) => r?.data || [],
    enabled: canFulfill,
  });

  const fulfillMut = useMutation({
    mutationFn: ({ id, warehouseId: wh }) => api.post(`/material-requests/${id}/fulfill`, { warehouseId: wh }),
    onSuccess: (res) => {
      const result = res?.data;
      const request = result?.request;
      if (result?.batchCode && request) {
        setReceipt({
          batchCode: result.batchCode,
          issuedAt: request.fulfilledAt,
          items: (result.items || []).map((item) => ({ ...item, floorLabel: request.floorLabel })),
          usta: request.requestedBy,
          warehouse: request.warehouseId,
          block: request.blockId,
          issuedBy: request.fulfilledBy,
        });
      }
      toast.success(res?.message || 'Чиқарилди');
      qc.invalidateQueries({ queryKey: ['material-requests'] });
      qc.invalidateQueries({ queryKey: ['custody-mine'] });
      setFulfillId(null);
      setWarehouseId('');
    },
    onError: (e) => toast.error(e?.message || 'Хато'),
  });

  const startCollectingMut = useMutation({
    mutationFn: (id) => api.post(`/material-requests/${id}/start-collecting`),
    onSuccess: (res) => {
      toast.success(res?.message || 'Заявка йиғишга олинди');
      qc.invalidateQueries({ queryKey: ['material-requests'] });
    },
    onError: (e) => toast.error(e?.message || 'Хато'),
  });

  const awaitStockMut = useMutation({
    mutationFn: ({ id, expectedAt }) => api.post(`/material-requests/${id}/await-stock`, { expectedStockAt: new Date(expectedAt).toISOString() }),
    onSuccess: (res) => {
      toast.success(res?.message || 'Кутиш вақти сақланди');
      qc.invalidateQueries({ queryKey: ['material-requests'] });
      setAwaitStockId(null);
      setExpectedStockAt('');
    },
    onError: (e) => toast.error(e?.message || 'Хато'),
  });

  const rejectMut = useMutation({
    mutationFn: ({ id, reason }) => api.post(`/material-requests/${id}/reject`, { reason }),
    onSuccess: () => {
      toast.success('Рад этилди');
      qc.invalidateQueries({ queryKey: ['material-requests'] });
      setRejectId(null);
      setRejectReason('');
    },
    onError: (e) => toast.error(e?.message || 'Хато'),
  });

  const active = requests.find((r) => r._id === fulfillId) || null;
  const receiptUrl = receipt ? `${window.location.origin}/custody/batch/${receipt.batchCode}` : '';

  const printReceipt = () => {
    if (!receipt) return;
    printIssueThermalReceipt(receipt, { companyName: tenant?.name || 'XBuild' });
  };

  return (
    <PageWrapper
      title="Материал заявкалари"
      subtitle="Усталардан келган сўровлар"
    >
      <div className="flex gap-2 mb-4 flex-wrap">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={cn(
              'px-3 py-1.5 rounded-lg text-sm font-medium transition-colors',
              tab === t.key ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <PageSkeleton filters={false} body="list" rows={5} />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="Заявка йўқ"
          description={tab === 'pending' ? 'Ҳозирча кутилаётган сўров йўқ' : 'Ёзувлар топилмади'}
        />
      ) : (
        <div className="space-y-3">
          {requests.map((r) => {
            const usta = r.requestedBy
              ? `${r.requestedBy.firstName || ''} ${r.requestedBy.lastName || ''}`.trim()
              : '—';
            return (
              <div key={r._id} className="card p-4">
                <div className="flex flex-col sm:flex-row sm:items-start gap-3 justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <User size={12} />{usta}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Building2 size={12} />
                        {r.blockId?.name || r.blockId?.blockName || 'Блок'}
                        {' · '}
                        {r.floorLabel || r.floor}
                      </span>
                      {r.stageId?.name && <span>Босқич: {r.stageId.name}</span>}
                      <span>{formatDateTime(r.createdAt)}</span>
                    </div>
                    <ul className="mt-2 space-y-1">
                      {(r.items || []).map((it, i) => (
                        <li key={i} className="flex items-center gap-2 text-sm">
                          <Package size={14} className="text-slate-400 shrink-0" />
                          <span className="font-medium text-slate-900 truncate">{it.name}</span>
                          <span className="font-bold text-blue-700 shrink-0">
                            {formatNumber(it.quantity)} {it.unit || ''}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {STATUS[r.status] && <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', STATUS[r.status].cls)}>{STATUS[r.status].label}</span>}
                      {r.requestedFor && (
                        <p className="text-sm font-semibold text-violet-700 inline-flex items-center gap-1">
                          <CalendarClock size={14} /> Тайёрлаш вақти: {formatDateTime(r.requestedFor)}
                        </p>
                      )}
                      {r.expectedStockAt && (
                        <p className="text-sm font-semibold text-amber-700 inline-flex items-center gap-1">
                          <Clock3 size={14} /> Келиши: {formatDateTime(r.expectedStockAt)}
                        </p>
                      )}
                    </div>
                    {r.notes && <p className="text-xs text-slate-500 mt-2">Изоҳ: {r.notes}</p>}
                    {r.rejectReason && <p className="text-xs text-rose-600 mt-2">Сабаб: {r.rejectReason}</p>}
                    {r.custodyBatchCode && (
                      <p className="text-xs text-emerald-700 mt-2 font-mono">Партия: {r.custodyBatchCode}</p>
                    )}
                  </div>
                  {canFulfill && ['pending', 'collecting', 'awaiting_stock'].includes(r.status) && (
                    <div className="flex flex-wrap gap-2 shrink-0">
                      {['pending', 'awaiting_stock'].includes(r.status) && (
                        <Button
                          size="sm"
                          icon={<LoaderCircle size={14} />}
                          loading={startCollectingMut.isPending}
                          onClick={() => startCollectingMut.mutate(r._id)}
                        >
                          Йиғишга олиш
                        </Button>
                      )}
                      {r.status === 'collecting' && (
                        <Button size="sm" icon={<CheckCircle2 size={14} />} onClick={() => { setFulfillId(r._id); setWarehouseId(''); }}>
                          Чиқариш
                        </Button>
                      )}
                      {r.status !== 'awaiting_stock' && (
                        <Button size="sm" variant="secondary" icon={<Clock3 size={14} />} onClick={() => { setAwaitStockId(r._id); setExpectedStockAt(''); }}>
                          Йўқ
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={<XCircle size={14} />}
                        onClick={() => { setRejectId(r._id); setRejectReason(''); }}
                      >
                        Рад
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={!!awaitStockId}
        onClose={() => setAwaitStockId(null)}
        title="Материал келиши кутилмоқда"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setAwaitStockId(null)}>Ёпиш</Button>
            <Button
              icon={<Clock3 size={14} />}
              loading={awaitStockMut.isPending}
              onClick={() => {
                if (!expectedStockAt) return toast.error('Келиш сана ва вақтини киритинг');
                awaitStockMut.mutate({ id: awaitStockId, expectedAt: expectedStockAt });
              }}
            >
              Сақлаш
            </Button>
          </>
        )}
      >
        <label className="label">Келиш сана ва вақти *</label>
        <input
          type="datetime-local"
          className="input w-full"
          min={new Date().toISOString().slice(0, 16)}
          value={expectedStockAt}
          onChange={(e) => setExpectedStockAt(e.target.value)}
        />
        <p className="mt-2 text-xs text-slate-500">Заявка «Кутилмоқда» табига ўтади.</p>
      </Modal>

      <Modal
        isOpen={!!fulfillId}
        onClose={() => setFulfillId(null)}
        title="Заявкани чиқариш"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setFulfillId(null)}>Бекор</Button>
            <Button
              loading={fulfillMut.isPending}
              icon={<CheckCircle2 size={14} />}
              onClick={() => {
                if (!warehouseId) return toast.error('Омборни танланг');
                fulfillMut.mutate({ id: fulfillId, warehouseId });
              }}
            >
              Чиқариш
            </Button>
          </>
        )}
      >
        {active && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              {(active.items || []).length} тур материал
              {' · '}
              {active.blockId?.name || 'Блок'}
              {' · '}
              {active.floorLabel}
            </p>
            <div>
              <label className="label">Омбор *</label>
              <Combobox
                value={warehouseId}
                onChange={setWarehouseId}
                options={warehouses}
                optionLabel={(w) => w.name}
                placeholder="Омборни танланг"
              />
            </div>
            <p className="text-xs text-slate-400">
              Чиқарилгач уста профилида «Қабул қилдим» билан тасдиқлайди.
            </p>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={!!receipt}
        onClose={() => setReceipt(null)}
        title="Чиқариш квитанцияси"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setReceipt(null)}>Ёпиш</Button>
            <Button icon={<Printer size={14} />} onClick={printReceipt}>Квитанция чоп этиш</Button>
          </>
        )}
      >
        {receipt && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm space-y-1">
              <div className="flex justify-between gap-3"><span className="text-slate-500">Партия</span><code className="font-mono font-bold text-slate-800">{receipt.batchCode}</code></div>
              <div className="flex justify-between gap-3"><span className="text-slate-500">Уста</span><span className="font-medium text-right">{`${receipt.usta?.firstName || ''} ${receipt.usta?.lastName || ''}`.trim() || '—'}</span></div>
              <div className="flex justify-between gap-3"><span className="text-slate-500">Омбор</span><span className="font-medium text-right">{receipt.warehouse?.name || '—'}</span></div>
              <div className="flex justify-between gap-3"><span className="text-slate-500">Блок</span><span className="font-medium text-right">{receipt.block?.name || receipt.block?.blockName || '—'}</span></div>
              <div className="flex justify-between gap-3"><span className="text-slate-500">Сана</span><span className="font-medium text-right">{formatDateTime(receipt.issuedAt)}</span></div>
            </div>
            <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {receipt.items.map((item) => (
                <li key={item._id || item.name} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0 truncate font-medium text-slate-800">{item.name}</span>
                  <span className="shrink-0 font-bold text-blue-700">{formatNumber(item.quantity)} {item.unit || ''}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-col items-center text-center">
              <QRCodeSVG value={receiptUrl} size={120} level="M" />
              <p className="mt-2 text-xs text-slate-500">QR кодни сканерлаб партия таркибини очинг.</p>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={!!rejectId}
        onClose={() => setRejectId(null)}
        title="Заявкани рад этиш"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setRejectId(null)}>Ёпиш</Button>
            <Button
              variant="danger"
              loading={rejectMut.isPending}
              onClick={() => rejectMut.mutate({ id: rejectId, reason: rejectReason })}
            >
              Рад этиш
            </Button>
          </>
        )}
      >
        <label className="label">Сабаб</label>
        <input
          className="input"
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          placeholder="Масалан: омборда йўқ"
        />
      </Modal>
    </PageWrapper>
  );
}
