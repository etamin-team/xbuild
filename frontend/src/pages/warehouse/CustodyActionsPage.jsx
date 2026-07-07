import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Package, Wrench, Undo2, AlertCircle, CheckCircle2, ExternalLink } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { LoadingOverlay } from '../../components/common/Spinner';
import { Combobox } from '../../components/common/Combobox';
import { cn } from '../../utils/cn';
import { formatDateTime, formatNumber } from '../../utils/format';

const TABS = [
  { id: 'issue-material',   label: 'Материал чиқариш', icon: Package },
  { id: 'issue-equipment',  label: 'Ускуна чиқариш',   icon: Wrench },
  { id: 'return-equipment', label: 'Ускуна қайтариш',  icon: Undo2 },
];

export default function CustodyActionsPage() {
  const [tab, setTab] = useState('issue-material');

  return (
    <PageWrapper title="Чиқариш / қайтариш" subtitle="Устага материал ва ускуна чиқариш ёки ускунани қайтариш">
      <div className="flex gap-1 p-1 bg-slate-100 rounded-xl mb-5 max-w-2xl">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                'flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all',
                active
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700',
              )}
            >
              <Icon size={15} />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'issue-material'   && <IssueMaterialTab />}
      {tab === 'issue-equipment'  && <IssueEquipmentTab />}
      {tab === 'return-equipment' && <ReturnEquipmentTab />}
    </PageWrapper>
  );
}

function useReference() {
  return useQuery({
    queryKey: ['custody-reference'],
    queryFn: () => api.get('/custody/reference'),
    select: (r) => r?.data || {},
    staleTime: 30_000,
  });
}

// ---- Shared combobox helpers ----------------------------------------------

const ustaLabel = (u) => `${u.firstName} ${u.lastName}`;
const ustaSubLabel = (u) =>
  u.assignedBlocks?.length
    ? u.assignedBlocks.map((b) => b.name || b.blockName).join(', ')
    : '';

const equipmentLabel = (eq) => {
  const parts = [eq.name];
  if (eq.brand)  parts.push(eq.brand);
  if (eq.model)  parts.push(eq.model);
  let s = parts.join(' · ');
  if (eq.plateNumber) s += ` (${eq.plateNumber})`;
  return s;
};

const custodyLabel = (c) => {
  const name = c.equipmentSnapshot?.name || '';
  const plate = c.equipmentSnapshot?.plateNumber ? ` (${c.equipmentSnapshot.plateNumber})` : '';
  return `${name}${plate}`;
};
const custodySubLabel = (c) => (c.issuedAt ? `Олинган: ${formatDateTime(c.issuedAt)}` : '');

function IssueMaterialTab() {
  const qc = useQueryClient();
  const { data: ref = {}, isLoading } = useReference();
  const [ustaId, setUstaId] = useState('');
  const [materialId, setMaterialId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [notes, setNotes] = useState('');
  const [errs, setErrs] = useState({});

  const { data: stock = [], isFetching: stockLoading } = useQuery({
    queryKey: ['wh-stock', warehouseId],
    queryFn: () => api.get(`/warehouses/${warehouseId}/stock`),
    select: (r) => r?.data || [],
    enabled: !!warehouseId,
  });

  const selectedStock = stock.find((s) => s.materialId === materialId);
  const available = selectedStock?.currentStock || 0;
  const unit = selectedStock?.unit || '';

  const issueMut = useMutation({
    mutationFn: () => api.post('/custody/issue', {
      itemType: 'material',
      itemId: materialId,
      quantity: Number(quantity),
      warehouseId,
      ustaId,
      notes: notes || undefined,
    }),
    onSuccess: (res) => {
      toast.success(res?.message || 'Чиқарилди');
      qc.invalidateQueries({ queryKey: ['custody-mine'] });
      qc.invalidateQueries({ queryKey: ['custody-reference'] });
      qc.invalidateQueries({ queryKey: ['wh-stock', warehouseId] });
      qc.invalidateQueries({ queryKey: ['warehouse-stock', warehouseId] });
      qc.invalidateQueries({ queryKey: ['custody-history'] });
      setUstaId(''); setMaterialId(''); setQuantity(''); setNotes(''); setErrs({});
    },
    onError: (e) => toast.error(e?.message || 'Хато'),
  });

  const submit = (e) => {
    e.preventDefault();
    const e2 = {};
    if (!ustaId) e2.ustaId = 'Устани танланг';
    if (!materialId) e2.materialId = 'Материални танланг';
    if (!warehouseId) e2.warehouseId = 'Омборни танланг';
    if (!quantity || Number(quantity) <= 0) e2.quantity = 'Миқдорни киритинг';
    if (quantity && Number(quantity) > available) e2.quantity = `Омборда ${available} ${unit} бор`;
    if (Object.keys(e2).length) { setErrs(e2); return; }
    issueMut.mutate();
  };

  if (isLoading) return <LoadingOverlay />;

  return (
    <form onSubmit={submit} className="space-y-4 max-w-2xl">
      <div>
        <label className="label">Уста *</label>
        <Combobox
          value={ustaId}
          onChange={setUstaId}
          options={ref.ustas || []}
          optionLabel={ustaLabel}
          optionSubLabel={ustaSubLabel}
          placeholder="— Устани қидиринг —"
          searchPlaceholder="Исм бўйича қидиринг..."
          emptyMessage="Уста топилмади"
          required
          error={errs.ustaId}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label">Омбор *</label>
          <Combobox
            value={warehouseId}
            onChange={(v) => { setWarehouseId(v); setMaterialId(''); }}
            options={ref.warehouses || []}
            optionLabel={(w) => w.name}
            optionSubLabel={(w) => w.address}
            placeholder="— Омборни қидиринг —"
            searchPlaceholder="Омбор номи бўйича..."
            emptyMessage="Омбор топилмади"
            required
            error={errs.warehouseId}
          />
        </div>
        <div>
          <label className="label">Материал *</label>
          <Combobox
            value={materialId}
            onChange={setMaterialId}
            options={stock}
            optionId={(s) => s.materialId}
            optionLabel={(s) => s.name}
            optionSubLabel={(s) => `${formatNumber(s.currentStock)} ${s.unit}`}
            placeholder={
              !warehouseId
                ? '— Аввал омборни танланг —'
                : stockLoading
                  ? 'Юкланмоқда...'
                  : stock.length === 0
                    ? '— Бу омбор бўш —'
                    : '— Материални қидиринг —'
            }
            searchPlaceholder={warehouseId ? 'Материал номи бўйича...' : 'Омборни танланг'}
            emptyMessage="Материал топилмади"
            disabled={!warehouseId}
            required
            error={errs.materialId}
          />
          {warehouseId && !stockLoading && stock.length === 0 && (
            <a
              href="/warehouse"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 mt-2 text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              <ExternalLink size={11} />
              Омборга материал қабул қилиш
            </a>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label flex items-center justify-between gap-2">
            <span>Миқдор *</span>
            {selectedStock && (
              <span className="text-xs font-normal text-slate-400">
                Мавжуд: <strong className="font-semibold text-slate-600">{available}</strong> {unit}
              </span>
            )}
          </label>
          <input
            type="number"
            min="0"
            step="0.01"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className={cn('input', errs.quantity && 'border-red-400')}
            placeholder="0"
          />
          {errs.quantity && <p className="form-error">{errs.quantity}</p>}
        </div>
        <div>
          <label className="label">Изоҳ</label>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="input"
            placeholder="Ихтиёрий"
          />
        </div>
      </div>

      <div className="pt-3 border-t border-slate-100 flex items-center justify-end">
        <Button type="submit" icon={<CheckCircle2 size={15} />} loading={issueMut.isPending}>
          Чиқариш
        </Button>
      </div>
    </form>
  );
}

function IssueEquipmentTab() {
  const qc = useQueryClient();
  const { data: ref = {}, isLoading } = useReference();
  const [ustaId, setUstaId] = useState('');
  const [equipmentId, setEquipmentId] = useState('');
  const [notes, setNotes] = useState('');
  const [errs, setErrs] = useState({});

  const issueMut = useMutation({
    mutationFn: () => api.post('/custody/issue', {
      itemType: 'equipment',
      itemId: equipmentId,
      ustaId,
      notes: notes || undefined,
    }),
    onSuccess: (res) => {
      toast.success(res?.message || 'Чиқарилди');
      qc.invalidateQueries({ queryKey: ['custody-reference'] });
      qc.invalidateQueries({ queryKey: ['custody-mine'] });
      qc.invalidateQueries({ queryKey: ['custody-history'] });
      setUstaId(''); setEquipmentId(''); setNotes(''); setErrs({});
    },
    onError: (e) => toast.error(e?.message || 'Хато'),
  });

  const submit = (e) => {
    e.preventDefault();
    const e2 = {};
    if (!ustaId) e2.ustaId = 'Устани танланг';
    if (!equipmentId) e2.equipmentId = 'Ускунани танланг';
    if (Object.keys(e2).length) { setErrs(e2); return; }
    issueMut.mutate();
  };

  if (isLoading) return <LoadingOverlay />;

  return (
    <form onSubmit={submit} className="space-y-4 max-w-2xl">
      <div>
        <label className="label">Уста *</label>
        <Combobox
          value={ustaId}
          onChange={setUstaId}
          options={ref.ustas || []}
          optionLabel={ustaLabel}
          optionSubLabel={ustaSubLabel}
          placeholder="— Устани қидиринг —"
          searchPlaceholder="Исм бўйича қидиринг..."
          emptyMessage="Уста топилмади"
          required
          error={errs.ustaId}
        />
      </div>

      <div>
        <label className="label">Ускуна *</label>
        <Combobox
          value={equipmentId}
          onChange={setEquipmentId}
          options={ref.equipment || []}
          optionLabel={equipmentLabel}
          optionSubLabel={(eq) => eq.status}
          placeholder="— Ускунани қидиринг —"
          searchPlaceholder="Ном, бренд, модель ёки давлат рақами бўйича..."
          emptyMessage="Ускуна топилмади"
          required
          error={errs.equipmentId}
        />
        <p className="text-[11px] text-slate-400 mt-1">Фақат "мавжуд" (available) ускуналар кўрсатилади</p>
      </div>

      <div>
        <label className="label">Изоҳ</label>
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="input"
          placeholder="Ихтиёрий"
        />
      </div>

      <div className="pt-3 border-t border-slate-100 flex items-center justify-end">
        <Button type="submit" icon={<CheckCircle2 size={15} />} loading={issueMut.isPending}>
          Чиқариш
        </Button>
      </div>
    </form>
  );
}

function ReturnEquipmentTab() {
  const qc = useQueryClient();
  const { data: ref = {}, isLoading } = useReference();
  const [ustaId, setUstaId] = useState('');
  const [custodyId, setCustodyId] = useState('');
  const [notes, setNotes] = useState('');

  const custodyForUsta = useMemo(() => {
    return (ref.activeEquipmentCustody || []).filter((c) => c.issuedTo?._id === ustaId);
  }, [ref.activeEquipmentCustody, ustaId]);

  const returnMut = useMutation({
    mutationFn: () => api.post(`/custody/${custodyId}/return`, { notes: notes || undefined }),
    onSuccess: (res) => {
      toast.success(res?.message || 'Қайтарилди');
      qc.invalidateQueries({ queryKey: ['custody-reference'] });
      qc.invalidateQueries({ queryKey: ['custody-mine'] });
      qc.invalidateQueries({ queryKey: ['custody-history'] });
      setUstaId(''); setCustodyId(''); setNotes('');
    },
    onError: (e) => toast.error(e?.message || 'Хато'),
  });

  if (isLoading) return <LoadingOverlay />;

  return (
    <div className="space-y-4 max-w-2xl">
      <div>
        <label className="label">Уста *</label>
        <Combobox
          value={ustaId}
          onChange={(v) => { setUstaId(v); setCustodyId(''); }}
          options={ref.ustas || []}
          optionLabel={ustaLabel}
          optionSubLabel={ustaSubLabel}
          placeholder="— Устани қидиринг —"
          searchPlaceholder="Исм бўйича қидиринг..."
          emptyMessage="Уста топилмади"
          required
        />
      </div>

      {ustaId && custodyForUsta.length === 0 && (
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2">
          <AlertCircle size={14} className="text-slate-400" />
          <p className="text-xs text-slate-500">Бу устада ҳозирча ускуна йўқ</p>
        </div>
      )}

      {custodyForUsta.length > 0 && (
        <div>
          <label className="label">Ускуна *</label>
          <Combobox
            value={custodyId}
            onChange={setCustodyId}
            options={custodyForUsta}
            optionLabel={custodyLabel}
            optionSubLabel={custodySubLabel}
            placeholder="— Ускунани қидиринг —"
            searchPlaceholder="Ном ёки давлат рақами бўйича..."
            emptyMessage="Ускуна топилмади"
            required
          />
        </div>
      )}

      <div>
        <label className="label">Изоҳ</label>
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="input"
          placeholder="Ихтиёрий"
        />
      </div>

      <div className="pt-3 border-t border-slate-100 flex items-center justify-end">
        <Button
          icon={<Undo2 size={15} />}
          loading={returnMut.isPending}
          disabled={!custodyId}
          onClick={() => returnMut.mutate()}
        >
          Қайтариш
        </Button>
      </div>
    </div>
  );
}
