import { useMemo, useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { QRCodeSVG } from 'qrcode.react';
import { Package, Wrench, Undo2, AlertCircle, CheckCircle2, ExternalLink, Plus, Trash2, ScanLine, Printer } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { LoadingOverlay } from '../../components/common/Spinner';
import { Combobox } from '../../components/common/Combobox';
import { useLabelPrint } from '../../components/common/LabelPrint';
import { cn } from '../../utils/cn';
import { formatDateTime, formatNumber } from '../../utils/format';
import { floorLabelFor, undergroundConfig } from '../../components/common/qrLabel';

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

const blockLabel = (b) => b.name || b.blockName || b.code || 'Блок';
const blockSubLabel = (b) => (b.blockName && b.blockName !== b.name ? b.blockName : (b.code || ''));

/** Build selectable floor options for a block (optional destination). */
function buildFloorOptions(block) {
  if (!block) return [];
  const above = Math.max(0, Number(block.floors) || 0);
  const under = undergroundConfig(block).total;
  const nums = [
    ...Array.from({ length: above }, (_, i) => i + 1),
    ...Array.from({ length: under }, (_, i) => -(i + 1)),
  ];
  return nums.map((n) => ({
    _id: String(n),
    value: n,
    name: floorLabelFor(block, n),
  }));
}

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
  const { printLabels, labelPrinterNode } = useLabelPrint();
  const scanRef = useRef(null);

  const [ustaId, setUstaId] = useState('');
  const [blockId, setBlockId] = useState('');
  const [floor, setFloor] = useState(''); // string key of floor number, '' = none
  const [warehouseId, setWarehouseId] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState([]); // [{ materialId, name, unit, quantity }]
  const [pickId, setPickId] = useState('');
  const [pickQty, setPickQty] = useState('');
  const [scanValue, setScanValue] = useState('');
  const [errs, setErrs] = useState({});
  const [batch, setBatch] = useState(null); // { batchCode, count } after issue

  const selectedBlock = useMemo(
    () => (ref.blocks || []).find((b) => String(b._id) === String(blockId)) || null,
    [ref.blocks, blockId],
  );
  const floorOptions = useMemo(() => buildFloorOptions(selectedBlock), [selectedBlock]);

  const applyUstaDefaults = (nextUstaId) => {
    setUstaId(nextUstaId);
    const u = (ref.ustas || []).find((x) => String(x._id) === String(nextUstaId));
    const firstBlock = u?.assignedBlocks?.[0];
    const nextBlockId = firstBlock?._id ? String(firstBlock._id) : '';
    setBlockId(nextBlockId);
    setFloor(''); // floor stays optional; user picks after block is known
  };

  const onBlockChange = (nextBlockId) => {
    setBlockId(nextBlockId);
    // Reset floor when block changes — previous floor may not exist on the new block.
    setFloor('');
  };

  const { data: stock = [], isFetching: stockLoading } = useQuery({
    queryKey: ['wh-stock', warehouseId],
    queryFn: () => api.get(`/warehouses/${warehouseId}/stock`),
    select: (r) => r?.data || [],
    enabled: !!warehouseId,
  });

  const stockById = useMemo(() => {
    const m = new Map();
    for (const s of stock) m.set(String(s.materialId), s);
    return m;
  }, [stock]);

  const addItem = (materialId, qty) => {
    if (!warehouseId) { toast.error('Аввал омборни танланг'); return; }
    const s = stockById.get(String(materialId));
    if (!s) { toast.error('Бу материал ушбу омборда йўқ'); return; }
    const q = Number(qty) > 0 ? Number(qty) : 1;
    setItems((prev) => {
      const idx = prev.findIndex((it) => it.materialId === materialId);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + q };
        return next;
      }
      return [...prev, { materialId, name: s.name, unit: s.unit, quantity: q }];
    });
    setErrs((e) => ({ ...e, items: undefined }));
  };

  const removeItem = (materialId) => setItems((prev) => prev.filter((it) => it.materialId !== materialId));
  const setItemQty = (materialId, qty) => setItems((prev) => prev.map((it) => (
    it.materialId === materialId ? { ...it, quantity: qty } : it
  )));

  const onAddPicked = () => {
    if (!pickId) { toast.error('Материални танланг'); return; }
    addItem(pickId, pickQty);
    setPickId(''); setPickQty('');
  };

  const handleScan = async (e) => {
    e.preventDefault();
    const code = scanValue.trim();
    if (!code) return;
    if (!warehouseId) { toast.error('Аввал омборни танланг'); return; }
    try {
      const res = await api.get(`/materials/lookup?code=${encodeURIComponent(code)}`);
      const mat = res?.data;
      if (!mat?._id) { toast.error('Материал топилмади'); }
      else { addItem(String(mat._id), 1); toast.success(`${mat.name} қўшилди`); }
    } catch (err) {
      toast.error(err?.message || 'Материал топилмади');
    } finally {
      setScanValue('');
      scanRef.current?.focus();
    }
  };

  const issueMut = useMutation({
    mutationFn: () => api.post('/custody/issue-batch', {
      ustaId,
      warehouseId,
      blockId: blockId || undefined,
      floor: floor !== '' && floor !== null && floor !== undefined ? Number(floor) : undefined,
      items: items.map((it) => ({ materialId: it.materialId, quantity: Number(it.quantity) })),
      notes: notes || undefined,
    }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['custody-mine'] });
      qc.invalidateQueries({ queryKey: ['custody-reference'] });
      qc.invalidateQueries({ queryKey: ['wh-stock', warehouseId] });
      qc.invalidateQueries({ queryKey: ['warehouse-stock', warehouseId] });
      qc.invalidateQueries({ queryKey: ['custody-history'] });
      const data = res?.data || {};
      setBatch({ batchCode: data.batchCode, count: data.count, usta: data.usta });
      setItems([]); setNotes(''); setErrs({});
    },
    onError: (e) => toast.error(e?.message || 'Хато'),
  });

  const submit = (e) => {
    e.preventDefault();
    const e2 = {};
    if (!ustaId) e2.ustaId = 'Устани танланг';
    if (!warehouseId) e2.warehouseId = 'Омборни танланг';
    if (items.length === 0) e2.items = 'Камида битта материал қўшинг';
    for (const it of items) {
      const s = stockById.get(String(it.materialId));
      const avail = s?.currentStock || 0;
      if (!it.quantity || Number(it.quantity) <= 0) { e2.items = 'Миқдорларни текширинг'; break; }
      if (Number(it.quantity) > avail) { e2.items = `"${it.name}" — омборда ${avail} ${it.unit} бор`; break; }
    }
    if (Object.keys(e2).length) { setErrs(e2); return; }
    issueMut.mutate();
  };

  const batchUrl = batch?.batchCode ? `${window.location.origin}/custody/batch/${batch.batchCode}` : '';
  const ustaName = (ref.ustas || []).find((u) => String(u._id) === String(ustaId));
  const ustaLabelText = ustaName ? `${ustaName.firstName} ${ustaName.lastName}` : (batch?.usta ? `${batch.usta.firstName} ${batch.usta.lastName}` : '');

  const printBatchLabel = () => {
    printLabels([{
      qrValue: batchUrl,
      title: ustaLabelText || 'Партия',
      code: batch.batchCode,
      lines: [
        `${batch.count} тур материал`,
        formatDateTime(new Date()),
      ],
    }]);
  };

  if (isLoading) return <LoadingOverlay />;

  return (
    <form onSubmit={submit} className="space-y-4 max-w-2xl">
      {labelPrinterNode}
      <div>
        <label className="label">Уста *</label>
        <Combobox
          value={ustaId}
          onChange={applyUstaDefaults}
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

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="label">Манзил (блок)</label>
          <Combobox
            value={blockId}
            onChange={onBlockChange}
            options={ref.blocks || []}
            optionLabel={blockLabel}
            optionSubLabel={blockSubLabel}
            placeholder="— Ихтиёрий —"
            searchPlaceholder="Блок номи бўйича..."
            emptyMessage="Блок топилмади"
          />
          <p className="text-[11px] text-slate-400 mt-1">Уста блоки автоматик танланади — керак бўлса ўзгартиринг</p>
        </div>
        <div>
          <label className="label">Қават</label>
          <Combobox
            value={floor}
            onChange={setFloor}
            options={floorOptions}
            optionLabel={(f) => f.name}
            placeholder={
              !blockId
                ? '— Аввал блокни танланг —'
                : floorOptions.length === 0
                  ? '— Қават маълумоти йўқ —'
                  : '— Ихтиёрий —'
            }
            searchPlaceholder="Қават бўйича..."
            emptyMessage="Қават топилмади"
            disabled={!blockId || floorOptions.length === 0}
          />
          <p className="text-[11px] text-slate-400 mt-1">Ихтиёрий — блок танлангандан кейин</p>
        </div>
      </div>

      <div>
        <label className="label">Омбор *</label>
        <Combobox
          value={warehouseId}
          onChange={(v) => { setWarehouseId(v); setItems([]); setPickId(''); }}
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

      {/* Scan input — Urovo DT50P types the code here, Enter adds the material */}
      <div>
        <label className="label flex items-center gap-2">
          <ScanLine size={14} className="text-slate-500" />
          Штрих-код / QR сканерлаш
        </label>
        <input
          ref={scanRef}
          value={scanValue}
          onChange={(e) => setScanValue(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') handleScan(e); }}
          disabled={!warehouseId}
          placeholder={warehouseId ? 'Сканерланг ёки кодни ёзиб Enter босинг' : '— Аввал омборни танланг —'}
          autoComplete="off"
          className="input font-mono"
        />
      </div>

      {/* Manual picker */}
      <div className="grid grid-cols-[1fr_auto_auto] gap-2 items-end">
        <div>
          <label className="label">Материал қўшиш</label>
          <Combobox
            value={pickId}
            onChange={setPickId}
            options={stock}
            optionId={(s) => s.materialId}
            optionLabel={(s) => s.name}
            optionSubLabel={(s) => `${formatNumber(s.currentStock)} ${s.unit}`}
            placeholder={
              !warehouseId ? '— Аввал омборни танланг —'
                : stockLoading ? 'Юкланмоқда...'
                  : stock.length === 0 ? '— Бу омбор бўш —'
                    : '— Материални қидиринг —'
            }
            searchPlaceholder={warehouseId ? 'Материал номи бўйича...' : 'Омборни танланг'}
            emptyMessage="Материал топилмади"
            disabled={!warehouseId}
          />
        </div>
        <div className="w-24">
          <label className="label">Миқдор</label>
          <input
            type="number" min="0" step="0.01"
            value={pickQty}
            onChange={(e) => setPickQty(e.target.value)}
            className="input"
            placeholder="1"
          />
        </div>
        <Button type="button" variant="secondary" icon={<Plus size={15} />} onClick={onAddPicked} disabled={!pickId}>
          Қўшиш
        </Button>
      </div>

      {warehouseId && !stockLoading && stock.length === 0 && (
        <a href="/warehouse" target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700">
          <ExternalLink size={11} />
          Омборга материал қабул қилиш
        </a>
      )}

      {/* Batch list */}
      <div>
        <label className="label">Чиқариладиган материаллар ({items.length})</label>
        {items.length === 0 ? (
          <div className="text-sm text-slate-400 border border-dashed border-slate-200 rounded-lg p-4 text-center">
            Сканерланг ёки юқоридан материал қўшинг
          </div>
        ) : (
          <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
            {items.map((it) => {
              const s = stockById.get(String(it.materialId));
              const avail = s?.currentStock || 0;
              const over = Number(it.quantity) > avail;
              return (
                <div key={it.materialId} className="flex items-center gap-3 p-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-800 truncate">{it.name}</p>
                    <p className={cn('text-xs', over ? 'text-red-500' : 'text-slate-400')}>
                      Мавжуд: {formatNumber(avail)} {it.unit}
                    </p>
                  </div>
                  <input
                    type="number" min="0" step="0.01"
                    value={it.quantity}
                    onChange={(e) => setItemQty(it.materialId, e.target.value)}
                    className={cn('input w-24 py-1.5', over && 'border-red-400')}
                  />
                  <span className="text-xs text-slate-400 w-8">{it.unit}</span>
                  <button type="button" onClick={() => removeItem(it.materialId)}
                    className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors">
                    <Trash2 size={15} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
        {errs.items && <p className="form-error">{errs.items}</p>}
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
        <Button type="submit" icon={<CheckCircle2 size={15} />} loading={issueMut.isPending} disabled={items.length === 0}>
          Чиқариш ({items.length})
        </Button>
      </div>

      {/* Batch QR result */}
      <Modal
        isOpen={!!batch}
        onClose={() => setBatch(null)}
        title="Партия QR коди"
        size="sm"
        footer={(
          <>
            <Button variant="secondary" className="flex-1" onClick={() => setBatch(null)}>Ёпиш</Button>
            <Button className="flex-1" icon={<Printer size={14} />} onClick={printBatchLabel}>40x60 чоп этиш</Button>
          </>
        )}
      >
        {batch && (
          <div className="text-center space-y-3">
            <p className="text-sm text-slate-600">
              <strong>{ustaLabelText}</strong> учун <strong>{batch.count}</strong> тур материал чиқарилди.
            </p>
            <div className="inline-block p-4 bg-white border-2 border-slate-900 rounded-2xl">
              <QRCodeSVG value={batchUrl} size={200} level="M" />
            </div>
            <div>
              <code className="px-3 py-1.5 rounded-lg bg-slate-100 font-mono font-bold text-slate-800 text-sm">
                {batch.batchCode}
              </code>
            </div>
            <p className="text-xs text-slate-500 max-w-xs mx-auto">
              Бу QR ни 40x60 этикеткага чоп этиб материаллар устига ёпиштиринг. Сканерланганда партия таркиби кўринади.
            </p>
          </div>
        )}
      </Modal>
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
