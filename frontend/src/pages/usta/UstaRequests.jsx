import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import {
  ClipboardList, Plus, Package, Inbox, X, Send, Ban, CalendarClock, ReceiptText,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { IssueReceiptModal } from '../../components/common/IssueReceiptModal';
import { Combobox } from '../../components/common/Combobox';
import { PageSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { formatDateTime, formatNumber } from '../../utils/format';
import { floorLabelFor, undergroundConfig } from '../../components/common/qrLabel';
import { getStageFloorBinding, GENERAL_FLOOR_LABEL } from '../../constants/stageFloorBinding';
import { useAuthStore } from '../../store/authStore';
import { cn } from '../../utils/cn';

const STATUS = {
  pending: { label: 'Янги', cls: 'bg-slate-100 text-slate-700' },
  collecting: { label: 'Йиғиляпти', cls: 'bg-blue-100 text-blue-800' },
  awaiting_stock: { label: 'Кутилмоқда', cls: 'bg-amber-100 text-amber-800' },
  fulfilled: { label: 'Берилди', cls: 'bg-emerald-100 text-emerald-800' },
  rejected: { label: 'Рад этилди', cls: 'bg-rose-100 text-rose-800' },
  cancelled: { label: 'Бекор', cls: 'bg-slate-100 text-slate-600' },
};

function buildFloorOptions(block) {
  if (!block) return [];
  const above = Math.max(0, Number(block.floors) || 0);
  const { total: under } = undergroundConfig(block);
  const opts = [];
  for (let n = -under; n <= above; n += 1) {
    opts.push({ _id: String(n), name: floorLabelFor(block, n) });
  }
  return opts;
}

export default function UstaRequests() {
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const [showCreate, setShowCreate] = useState(false);
  const [blockId, setBlockId] = useState('');
  const [stageId, setStageId] = useState('');
  const [floor, setFloor] = useState('');
  const [requestedFor, setRequestedFor] = useState(null);
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState([]); // { materialId, name, unit, quantity }
  const [pickMaterialId, setPickMaterialId] = useState('');
  const [pickQty, setPickQty] = useState('');
  const [receiptRequest, setReceiptRequest] = useState(null);

  const { data: requests = [], isLoading } = useQuery({
    queryKey: ['material-requests-mine'],
    queryFn: () => api.get('/material-requests/mine'),
    select: (r) => r?.data || [],
  });

  const { data: materials = [] } = useQuery({
    queryKey: ['materials-for-request'],
    queryFn: () => api.get('/materials?limit=500'),
    select: (r) => r?.data || [],
  });

  const assignedIds = useMemo(
    () => (user?.assignedBlocks || []).map((b) => String(b._id || b)),
    [user],
  );

  const { data: allBlocks = [] } = useQuery({
    queryKey: ['projects', 'blocks-list'],
    queryFn: () => api.get('/projects?blocks=true&limit=500'),
    select: (r) => r?.data || [],
  });

  const blocks = useMemo(() => {
    if (!assignedIds.length) return allBlocks;
    return allBlocks.filter((b) => assignedIds.includes(String(b._id)));
  }, [allBlocks, assignedIds]);

  const selectedBlock = blocks.find((b) => String(b._id) === String(blockId));
  const floorOptions = useMemo(() => buildFloorOptions(selectedBlock), [selectedBlock]);

  const { data: stages = [] } = useQuery({
    queryKey: ['material-request-stages', blockId],
    queryFn: () => api.get(`/stages?projectId=${encodeURIComponent(blockId)}&limit=200`),
    select: (r) => r?.data || [],
    enabled: Boolean(blockId),
  });

  const selectedStage = stages.find((s) => String(s._id) === String(stageId));
  const floorBinding = getStageFloorBinding(selectedStage?.type);
  const needsFloor = floorBinding === 'floor_required';

  const createMut = useMutation({
    mutationFn: (payload) => api.post('/material-requests', payload),
    onSuccess: (res) => {
      toast.success(res?.message || 'Заявка юборилди');
      qc.invalidateQueries({ queryKey: ['material-requests-mine'] });
      setShowCreate(false);
      setLines([]);
      setNotes('');
      setStageId('');
      setFloor('');
      setRequestedFor(null);
      setPickMaterialId('');
      setPickQty('');
    },
    onError: (e) => toast.error(e?.message || 'Хато'),
  });

  const cancelMut = useMutation({
    mutationFn: (id) => api.post(`/material-requests/${id}/cancel`),
    onSuccess: () => {
      toast.success('Бекор қилинди');
      qc.invalidateQueries({ queryKey: ['material-requests-mine'] });
    },
    onError: (e) => toast.error(e?.message || 'Хато'),
  });

  const addLine = () => {
    if (!pickMaterialId) return toast.error('Материални танланг');
    const qty = Number(pickQty);
    if (!Number.isFinite(qty) || qty <= 0) return toast.error('Миқдорни киритинг');
    const mat = materials.find((m) => String(m._id) === String(pickMaterialId));
    if (!mat) return;
    setLines((prev) => {
      const existing = prev.find((l) => String(l.materialId) === String(pickMaterialId));
      if (existing) {
        return prev.map((l) => (String(l.materialId) === String(pickMaterialId)
          ? { ...l, quantity: l.quantity + qty }
          : l));
      }
      return [...prev, {
        materialId: mat._id,
        name: mat.name,
        unit: mat.unit,
        quantity: qty,
      }];
    });
    setPickMaterialId('');
    setPickQty('');
  };

  const submit = () => {
    if (!blockId) return toast.error('Блокни танланг');
    if (!stageId) return toast.error('Босқични танланг');
    if (needsFloor && (floor === '' || floor == null)) return toast.error('Қаватни танланг');
    if (!lines.length) return toast.error('Материал қўшинг');
    createMut.mutate({
      blockId,
      stageId,
      ...(needsFloor || (floorBinding === 'user_choice' && floor !== '' && floor != null)
        ? { floor: Number(floor) }
        : {}),
      requestedFor: requestedFor?.toISOString() || undefined,
      notes,
      items: lines.map((l) => ({ materialId: l.materialId, quantity: l.quantity })),
    });
  };

  return (
    <PageWrapper
      title="Заявкалар"
      subtitle="Омбордан материал сўраш"
      actions={(
        <Button icon={<Plus size={15} />} onClick={() => setShowCreate(true)}>
          Янги заявка
        </Button>
      )}
    >
      <div className="mb-4">
        <Link to="/usta/materials" className="text-sm text-blue-600 hover:underline">
          ← Менинг материалларим
        </Link>
      </div>

      {isLoading ? (
        <PageSkeleton filters={false} body="list" rows={4} />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="Ҳали заявка йўқ"
          description="Керакли материални сўраш учун «Янги заявка» босинг"
          action={<Button size="sm" onClick={() => setShowCreate(true)}>Янги заявка</Button>}
        />
      ) : (
        <div className="space-y-3">
          {requests.map((r) => {
            const st = STATUS[r.status] || STATUS.pending;
            return (
              <div key={r._id} className="card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={cn('text-[11px] font-semibold px-2 py-0.5 rounded-full', st.cls)}>
                        {st.label}
                      </span>
                      <span className="text-xs text-slate-400">{formatDateTime(r.createdAt)}</span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 mt-1.5">
                      {r.blockId?.name || r.blockId?.blockName || 'Блок'}
                      {' · '}
                      {r.floorLabel || `${r.floor}-қават`}
                    </p>
                    {r.stageId?.name && <p className="text-xs text-slate-500 mt-1">Босқич: {r.stageId.name}</p>}
                    <ul className="mt-2 space-y-1">
                      {(r.items || []).map((it, i) => (
                        <li key={i} className="text-sm text-slate-700 flex items-center gap-2">
                          <Package size={14} className="text-slate-400 shrink-0" />
                          <span className="truncate">{it.name}</span>
                          <span className="font-bold text-blue-700 shrink-0">
                            {formatNumber(it.quantity)} {it.unit || ''}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {r.requestedFor && (
                      <p className="text-xs text-violet-700 mt-2 inline-flex items-center gap-1">
                        <CalendarClock size={13} /> Керакли вақт: {formatDateTime(r.requestedFor)}
                      </p>
                    )}
                    {r.expectedStockAt && (
                      <p className="text-xs text-amber-700 mt-2 inline-flex items-center gap-1">
                        <CalendarClock size={13} /> Материал келиши: {formatDateTime(r.expectedStockAt)}
                      </p>
                    )}
                    {r.rejectReason && (
                      <p className="text-xs text-rose-600 mt-2">Сабаб: {r.rejectReason}</p>
                    )}
                    {r.custodyBatchCode && (
                      <p className="text-xs text-emerald-700 mt-2">Партия: {r.custodyBatchCode}</p>
                    )}
                  </div>
                  <div className="flex gap-2 shrink-0">
                    {r.status === 'fulfilled' && r.custodyBatchCode && (
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={<ReceiptText size={14} />}
                        onClick={() => setReceiptRequest(r)}
                      >
                        Квитанция
                      </Button>
                    )}
                    {['pending', 'collecting', 'awaiting_stock'].includes(r.status) && (
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={<Ban size={14} />}
                        loading={cancelMut.isPending}
                        onClick={() => cancelMut.mutate(r._id)}
                      >
                        Бекор
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <IssueReceiptModal
        isOpen={Boolean(receiptRequest)}
        onClose={() => setReceiptRequest(null)}
        batchCode={receiptRequest?.custodyBatchCode}
        record={receiptRequest}
      />

      <Modal
        isOpen={showCreate}
        onClose={() => setShowCreate(false)}
        title="Янги заявка"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setShowCreate(false)}>Ёпиш</Button>
            <Button icon={<Send size={14} />} loading={createMut.isPending} onClick={submit}>
              Юбориш
            </Button>
          </>
        )}
      >
        <div className="space-y-4">
          <div>
            <label className="label">Блок *</label>
            <Combobox
              value={blockId}
              onChange={(id) => { setBlockId(id); setStageId(''); setFloor(''); }}
              options={blocks}
              optionLabel={(b) => b.name || b.blockName || 'Блок'}
              placeholder="Блокни танланг"
            />
          </div>
          <div>
            <label className="label">Босқич *</label>
            <Combobox
              value={stageId}
              onChange={(id) => { setStageId(id); setFloor(''); }}
              options={stages}
              optionLabel={(stage) => stage.name}
              optionSubLabel={(stage) => stage.type || ''}
              placeholder={!blockId ? 'Аввал блок' : 'Босқични танланг'}
              disabled={!blockId}
            />
          </div>
          {floorBinding === 'general' ? (
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
              <p className="text-xs font-semibold text-slate-600">{GENERAL_FLOOR_LABEL}</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Бу босқич қаватга боғланмайди</p>
            </div>
          ) : (
          <div>
            <label className="label">{needsFloor ? 'Қават *' : 'Қават'}</label>
            <Combobox
              value={floor === '' || floor == null ? '' : String(floor)}
              onChange={setFloor}
              options={floorOptions}
              placeholder={!blockId ? 'Аввал блок' : 'Қаватни танланг'}
              disabled={!blockId || floorOptions.length === 0}
            />
          </div>
          )}

          <div className="rounded-xl border border-slate-200 p-3 space-y-2">
            <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Материаллар</p>
            <Combobox
              value={pickMaterialId}
              onChange={setPickMaterialId}
              options={materials}
              optionLabel={(m) => m.name}
              optionSubLabel={(m) => [m.sku, m.unit].filter(Boolean).join(' · ')}
              placeholder="Материал танланг"
            />
            <div className="flex gap-2">
              <input
                type="number"
                min="0.001"
                step="any"
                className="input flex-1"
                placeholder="Миқдор"
                value={pickQty}
                onChange={(e) => setPickQty(e.target.value)}
              />
              <Button type="button" variant="secondary" onClick={addLine}>Қўшиш</Button>
            </div>
            {lines.length > 0 && (
              <ul className="divide-y divide-slate-100">
                {lines.map((l) => (
                  <li key={l.materialId} className="py-2 flex items-center justify-between gap-2 text-sm">
                    <span className="truncate">{l.name}</span>
                    <span className="font-semibold shrink-0">
                      {formatNumber(l.quantity)} {l.unit || ''}
                    </span>
                    <button
                      type="button"
                      className="p-1 text-slate-400 hover:text-rose-600"
                      onClick={() => setLines((prev) => prev.filter((x) => x.materialId !== l.materialId))}
                    >
                      <X size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <label className="label">Керакли сана ва вақт</label>
            <DatePicker
              selected={requestedFor}
              onChange={setRequestedFor}
              showTimeSelect
              timeFormat="HH:mm"
              timeIntervals={15}
              timeCaption="Вақт"
              dateFormat="dd.MM.yyyy HH:mm"
              minDate={new Date()}
              placeholderText="Сана ва вақтни танланг"
              isClearable
              className="input w-full"
              wrapperClassName="w-full"
            />
            <p className="text-xs text-slate-400 mt-1">Ихтиёрий — календар ва соатдан танланг.</p>
          </div>

          <div>
            <label className="label">Изоҳ</label>
            <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ихтиёрий" />
          </div>
        </div>
      </Modal>
    </PageWrapper>
  );
}
