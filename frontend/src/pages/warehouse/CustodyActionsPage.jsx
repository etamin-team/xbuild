import { useMemo, useState, useRef, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { QRCodeSVG } from 'qrcode.react';
import { Package, Wrench, Undo2, AlertCircle, CheckCircle2, ExternalLink, Plus, Trash2, ScanLine, Printer, User } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { LoadingOverlay } from '../../components/common/Spinner';
import { Combobox } from '../../components/common/Combobox';
import { cn } from '../../utils/cn';
import { formatDate, formatDateTime, formatNumber } from '../../utils/format';
import { floorLabelFor, undergroundConfig, printHtmlViaIframe } from '../../components/common/qrLabel';
import { useAuthStore } from '../../store/authStore';

const TABS = [
  { id: 'issue-material',   label: 'Материал чиқариш', icon: Package },
  { id: 'issue-equipment',  label: 'Ускуна чиқариш',   icon: Wrench },
  { id: 'return-material',  label: 'Материал қайтариш', icon: Undo2 },
  { id: 'return-equipment', label: 'Ускуна қайтариш',  icon: Undo2 },
];

export default function CustodyActionsPage() {
  const [tab, setTab] = useState('issue-material');

  return (
    <PageWrapper title="Чиқариш / қайтариш" subtitle="Устага материал ва ускуна чиқариш ёки омборга қайтариш">
      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-xl mb-5 max-w-4xl">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                'flex-1 min-w-[140px] flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all',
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
      {tab === 'return-material'  && <ReturnMaterialTab />}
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
  if (eq.brand) parts.push(eq.brand);
  if (eq.model) parts.push(eq.model);
  let s = parts.join(' · ');
  if (eq.plateNumber) s += ` (${eq.plateNumber})`;
  if (eq.availableQty != null) s += ` — ${eq.availableQty} қолди`;
  return s;
};

const custodyLabel = (c) => {
  const name = c.equipmentSnapshot?.name || c.materialSnapshot?.name || '';
  const plate = c.equipmentSnapshot?.plateNumber ? ` (${c.equipmentSnapshot.plateNumber})` : '';
  const qty = c.quantity && c.quantity > 1 ? ` ×${c.quantity}` : '';
  const unit = c.materialSnapshot?.unit ? ` ${c.materialSnapshot.unit}` : '';
  return `${name}${plate}${qty}${unit}`;
};
const custodySubLabel = (c) => {
  const bits = [];
  if (c.issuedAt) bits.push(`Олинган: ${formatDateTime(c.issuedAt)}`);
  if (c.dueAt) bits.push(`Қайтариш: ${formatDate(c.dueAt)}`);
  if (c.warehouseId?.name) bits.push(`Омбор: ${c.warehouseId.name}`);
  if (c.batchCode) bits.push(c.batchCode);
  return bits.join(' · ');
};
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function IssueMaterialTab() {
  const qc = useQueryClient();
  const { data: ref = {}, isLoading } = useReference();
  const scanRef = useRef(null);
  const tenant = useAuthStore((s) => s.tenant);
  const currentUser = useAuthStore((s) => s.user);

  const [ustaId, setUstaId] = useState('');
  const [blockId, setBlockId] = useState('');
  const [defaultFloor, setDefaultFloor] = useState(''); // applied when adding new lines
  const [warehouseId, setWarehouseId] = useState('');
  const [notes, setNotes] = useState('');
  // Each line has its own floor so one batch can serve multiple floors.
  const [items, setItems] = useState([]); // [{ key, materialId, name, unit, quantity, floor }]
  const [pickId, setPickId] = useState('');
  const [pickQty, setPickQty] = useState('');
  const [scanValue, setScanValue] = useState('');
  const [scanBusy, setScanBusy] = useState(false);
  const [errs, setErrs] = useState({});
  const [batch, setBatch] = useState(null); // { batchCode, count } after issue

  const scanReady = Boolean(ustaId && warehouseId);

  // When warehouse is chosen (and usta already set), jump focus to scan — counter flow.
  useEffect(() => {
    if (!scanReady || scanBusy) return;
    const t = setTimeout(() => scanRef.current?.focus(), 80);
    return () => clearTimeout(t);
  }, [scanReady, warehouseId, scanBusy]);

  const selectedBlock = useMemo(
    () => (ref.blocks || []).find((b) => String(b._id) === String(blockId)) || null,
    [ref.blocks, blockId],
  );
  const floorOptions = useMemo(() => buildFloorOptions(selectedBlock), [selectedBlock]);
  const floorOptionIds = useMemo(() => new Set(floorOptions.map((f) => f._id)), [floorOptions]);

  const itemKey = (materialId, floor) => `${materialId}::${floor || ''}`;

  const applyUstaDefaults = (nextUstaId) => {
    setUstaId(nextUstaId);
    const u = (ref.ustas || []).find((x) => String(x._id) === String(nextUstaId));
    const firstBlock = u?.assignedBlocks?.[0];
    const nextBlockId = firstBlock?._id ? String(firstBlock._id) : '';
    setBlockId(nextBlockId);
    setDefaultFloor('');
    setItems((prev) => prev.map((it) => ({ ...it, floor: '', key: itemKey(it.materialId, '') })));
  };

  const onBlockChange = (nextBlockId) => {
    setBlockId(nextBlockId);
    setDefaultFloor('');
    // Floors belong to a block — clear per-line floors when block changes.
    setItems((prev) => prev.map((it) => ({ ...it, floor: '', key: itemKey(it.materialId, '') })));
  };

  const {
    data: stock = [],
    isFetching: stockLoading,
    isError: stockError,
    error: stockErr,
  } = useQuery({
    // inStock=1 → server filters WarehouseStock.currentStock > 0 (not Material cache)
    queryKey: ['wh-stock', warehouseId, 'inStock'],
    queryFn: () => api.get(`/warehouses/${warehouseId}/stock?inStock=1`),
    select: (r) => (r?.data || []).filter((s) => Number(s.currentStock) > 0),
    enabled: !!warehouseId,
  });

  const stockById = useMemo(() => {
    const m = new Map();
    for (const s of stock) {
      // Never fall back to WarehouseStock._id — that breaks scan/issue by materialId.
      const mid = s.materialId?._id || s.materialId;
      if (mid) m.set(String(mid), { ...s, materialId: String(mid) });
    }
    return m;
  }, [stock]);

  const addItem = (materialId, qty, floorForLine) => {
    if (!warehouseId) { toast.error('Аввал омборни танланг'); return; }
    const s = stockById.get(String(materialId));
    if (!s) { toast.error('Бу материал ушбу омборда йўқ'); return; }
    const q = Number(qty) > 0 ? Number(qty) : 1;
    const floor = floorForLine !== undefined ? (floorForLine || '') : (defaultFloor || '');
    if (floor && !blockId) {
      toast.error('Қават танлаш учун аввал блокни танланг');
      return;
    }
    const key = itemKey(materialId, floor);
    setItems((prev) => {
      const idx = prev.findIndex((it) => it.key === key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + q };
        return next;
      }
      return [...prev, {
        key,
        materialId: String(materialId),
        name: s.name,
        unit: s.unit,
        quantity: q,
        floor,
      }];
    });
    setErrs((e) => ({ ...e, items: undefined }));
  };

  const removeItem = (key) => setItems((prev) => prev.filter((it) => it.key !== key));
  const setItemQty = (key, qty) => setItems((prev) => prev.map((it) => (
    it.key === key ? { ...it, quantity: qty } : it
  )));
  const setItemFloor = (key, nextFloor) => {
    if (nextFloor && !blockId) {
      toast.error('Қават танлаш учун аввал блокни танланг');
      return;
    }
    setItems((prev) => {
      const row = prev.find((it) => it.key === key);
      if (!row) return prev;
      const newKey = itemKey(row.materialId, nextFloor || '');
      // Merge into an existing same-material+floor line if present.
      const others = prev.filter((it) => it.key !== key);
      const existing = others.find((it) => it.key === newKey);
      if (existing) {
        return others.map((it) => (
          it.key === newKey
            ? { ...it, quantity: Number(it.quantity) + Number(row.quantity) }
            : it
        ));
      }
      return others.concat([{ ...row, floor: nextFloor || '', key: newKey }]);
    });
  };

  const onAddPicked = () => {
    if (!pickId) { toast.error('Материални танланг'); return; }
    addItem(pickId, pickQty);
    setPickId(''); setPickQty('');
  };

  const handleScan = async (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    const code = scanValue.trim();
    if (!code || scanBusy) return;
    if (!warehouseId) { toast.error('Аввал омборни танланг'); return; }
    setScanBusy(true);
    try {
      const res = await api.get(`/materials/lookup?code=${encodeURIComponent(code)}`);
      const mat = res?.data;
      if (!mat?._id) {
        toast.error('Материал топилмади');
        return;
      }
      const stockRow = stockById.get(String(mat._id));
      if (!stockRow) {
        toast.error(`"${mat.name}" ушбу омборда йўқ`);
        return;
      }
      if (!(stockRow.currentStock > 0)) {
        toast.error(`"${mat.name}" қолдиғи 0`);
        return;
      }
      addItem(String(mat._id), 1);
      toast.success(`${mat.name} қўшилди`);
    } catch (err) {
      toast.error(err?.message || 'Материал топилмади');
    } finally {
      setScanValue('');
      setScanBusy(false);
      setTimeout(() => scanRef.current?.focus(), 50);
    }
  };

  const issueMut = useMutation({
    mutationFn: () => api.post('/custody/issue-batch', {
      ustaId,
      warehouseId,
      blockId: blockId || undefined,
      items: items.map((it) => ({
        materialId: it.materialId,
        quantity: Number(it.quantity),
        ...(it.floor !== '' && it.floor != null ? { floor: Number(it.floor) } : {}),
      })),
      notes: notes || undefined,
    }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['custody-mine'] });
      qc.invalidateQueries({ queryKey: ['custody-reference'] });
      qc.invalidateQueries({ queryKey: ['wh-stock', warehouseId] });
      qc.invalidateQueries({ queryKey: ['warehouse-stock', warehouseId] });
      qc.invalidateQueries({ queryKey: ['materials'] });
      qc.invalidateQueries({ queryKey: ['custody-history'] });
      const data = res?.data || {};
      const nextBatch = {
        batchCode: data.batchCode,
        count: data.count,
        usta: data.usta,
        warehouse: data.warehouse,
        block: data.block,
        items: data.items || [],
        issuedAt: data.issuedAt || new Date().toISOString(),
        issuedBy: data.issuedBy || {
          firstName: currentUser?.firstName,
          lastName: currentUser?.lastName,
        },
      };
      setBatch(nextBatch);
      setItems([]); setNotes(''); setDefaultFloor(''); setErrs({});
      // Auto-print накладной right after successful issue.
      setTimeout(() => printNakladnoy(nextBatch), 150);
    },
    onError: (e) => toast.error(e?.message || 'Хато'),
  });

  const submit = (e) => {
    e.preventDefault();
    const e2 = {};
    if (!ustaId) e2.ustaId = 'Устани танланг';
    if (!warehouseId) e2.warehouseId = 'Омборни танланг';
    if (items.length === 0) e2.items = 'Камида битта материал қўшинг';
    // Same material can appear on multiple floors — sum qty vs stock.
    const qtyByMaterial = new Map();
    for (const it of items) {
      if (!it.quantity || Number(it.quantity) <= 0) { e2.items = 'Миқдорларни текширинг'; break; }
      if (it.floor && !blockId) { e2.items = 'Қават учун блок танланг'; break; }
      if (it.floor && floorOptionIds.size && !floorOptionIds.has(String(it.floor))) {
        e2.items = `"${it.name}" — нотўғри қават`; break;
      }
      qtyByMaterial.set(it.materialId, (qtyByMaterial.get(it.materialId) || 0) + Number(it.quantity));
    }
    if (!e2.items) {
      for (const [materialId, totalQty] of qtyByMaterial) {
        const s = stockById.get(String(materialId));
        const avail = s?.currentStock || 0;
        if (totalQty > avail) {
          e2.items = `"${s?.name || 'Материал'}" — омборда ${avail} ${s?.unit || ''} бор`;
          break;
        }
      }
    }
    if (Object.keys(e2).length) { setErrs(e2); return; }
    issueMut.mutate();
  };

  const batchUrl = batch?.batchCode ? `${window.location.origin}/custody/batch/${batch.batchCode}` : '';
  const ustaName = (ref.ustas || []).find((u) => String(u._id) === String(ustaId));
  const ustaLabelText = ustaName
    ? `${ustaName.firstName} ${ustaName.lastName}`
    : (batch?.usta ? `${batch.usta.firstName} ${batch.usta.lastName}` : '');
  const blockLabelText = batch?.block
    ? (batch.block.name || batch.block.blockName || batch.block.code || '')
    : (selectedBlock ? blockLabel(selectedBlock) : '');
  const warehouseLabelText = batch?.warehouse?.name
    || (ref.warehouses || []).find((w) => String(w._id) === String(warehouseId))?.name
    || '';
  const issuerLabelText = batch?.issuedBy
    ? `${batch.issuedBy.firstName || ''} ${batch.issuedBy.lastName || ''}`.trim()
    : `${currentUser?.firstName || ''} ${currentUser?.lastName || ''}`.trim();

  const printNakladnoy = (payload) => {
    const doc = payload || batch;
    if (!doc?.batchCode) return;
    const company = tenant?.name || 'XBuild';
    const ustaTxt = doc.usta
      ? `${doc.usta.firstName || ''} ${doc.usta.lastName || ''}`.trim()
      : ustaLabelText;
    const whTxt = doc.warehouse?.name || warehouseLabelText || '—';
    const blockTxt = doc.block
      ? (doc.block.name || doc.block.blockName || doc.block.code || '')
      : blockLabelText;
    const issuerTxt = doc.issuedBy
      ? `${doc.issuedBy.firstName || ''} ${doc.issuedBy.lastName || ''}`.trim()
      : issuerLabelText;
    const url = `${window.location.origin}/custody/batch/${doc.batchCode}`;
    const rows = (doc.items || []).map((it, i) => `
      <tr>
        <td class="n">${i + 1}</td>
        <td class="name">${escapeHtml(it.name || '—')}</td>
        <td class="unit">${escapeHtml(it.unit || '')}</td>
        <td class="qty">${formatNumber(it.quantity)}</td>
        <td class="floor">${escapeHtml(it.floorLabel || '—')}</td>
      </tr>
    `).join('');
    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8" />
<title>Накладной — ${escapeHtml(doc.batchCode)}</title>
<style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 11pt; color: #0f172a; margin: 0; }
  .page { max-width: 190mm; margin: 0 auto; }
  .header { text-align: center; padding-bottom: 10px; border-bottom: 2px solid #0f172a; margin-bottom: 12px; }
  .org { font-size: 16pt; font-weight: 800; letter-spacing: .02em; }
  .title { font-size: 13pt; font-weight: 700; margin-top: 4px; }
  .docnum { font-size: 9pt; color: #64748b; margin-top: 3px; }
  table.info { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
  table.info td { padding: 5px 6px; vertical-align: top; border-bottom: 1px solid #e2e8f0; font-size: 10pt; }
  table.info .lbl { width: 34%; color: #64748b; }
  table.info .val { font-weight: 600; }
  table.lines { width: 100%; border-collapse: collapse; margin-top: 6px; }
  table.lines th { background: #f1f5f9; text-align: left; font-size: 8.5pt; padding: 6px 5px; border: 1px solid #cbd5e1; text-transform: uppercase; letter-spacing: .04em; color: #475569; }
  table.lines td { padding: 6px 5px; border: 1px solid #e2e8f0; font-size: 10pt; vertical-align: top; }
  td.n { width: 28px; text-align: center; color: #64748b; }
  td.qty { text-align: right; font-weight: 700; white-space: nowrap; }
  td.unit, td.floor { white-space: nowrap; color: #334155; }
  .total { margin-top: 8px; font-size: 10pt; }
  .qr-wrap { display: flex; align-items: center; gap: 14px; margin-top: 14px; }
  .code { font-family: monospace; font-weight: 800; letter-spacing: .04em; }
  .foot { margin-top: 10px; font-size: 8.5pt; color: #64748b; line-height: 1.5; }
  .signs { display: flex; justify-content: space-between; margin-top: 28px; }
  .signs .col { width: 45%; text-align: center; font-size: 9pt; color: #475569; }
  .signs .line { border-top: 1px solid #94a3b8; margin: 28px auto 4px; width: 80%; }
  @media print { body { print-color-adjust: exact; -webkit-print-color-adjust: exact; } }
</style></head><body>
<div class="page">
  <div class="header">
    <div class="org">${escapeHtml(company)}</div>
    <div class="title">ЧИҚАРИШ НАКЛАДНОЙСИ</div>
    <div class="docnum">№ ${escapeHtml(doc.batchCode)} &nbsp;•&nbsp; ${escapeHtml(formatDateTime(doc.issuedAt || new Date()))}</div>
  </div>
  <table class="info">
    <tr><td class="lbl">Олувчи (уста)</td><td class="val">${escapeHtml(ustaTxt || '—')}</td></tr>
    <tr><td class="lbl">Омбор</td><td class="val">${escapeHtml(whTxt || '—')}</td></tr>
    ${blockTxt ? `<tr><td class="lbl">Блок / объект</td><td class="val">${escapeHtml(blockTxt)}</td></tr>` : ''}
    <tr><td class="lbl">Берган (омборчи)</td><td class="val">${escapeHtml(issuerTxt || '—')}</td></tr>
  </table>
  <table class="lines">
    <thead>
      <tr>
        <th>#</th>
        <th>Материал</th>
        <th>Ўлчов</th>
        <th>Миқдор</th>
        <th>Қават</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <p class="total"><b>Жами позиция:</b> ${(doc.items || []).length} тур</p>
  <div class="qr-wrap">
    <img id="receipt-qr" alt="QR" width="110" height="110" />
    <div>
      <div class="code">${escapeHtml(doc.batchCode)}</div>
      <p class="foot" style="margin:4px 0 0">QR сканерлаб партия таркибини кўринг. Ушбу накладной берилган материалларнинг расмий ҳужжатидир.</p>
    </div>
  </div>
  <div class="signs">
    <div class="col"><div class="line"></div>Омборчи имзоси</div>
    <div class="col"><div class="line"></div>Уста имзоси</div>
  </div>
</div>
<script src="https://cdn.jsdelivr.net/npm/qrcode@1.5.3/build/qrcode.min.js"><\/script>
<script>
  (function(){
    var url = ${JSON.stringify(url)};
    function draw() {
      if (window.QRCode && QRCode.toDataURL) {
        QRCode.toDataURL(url, { width: 110, margin: 1 }, function(err, dataUrl) {
          if (!err) {
            var el = document.getElementById('receipt-qr');
            if (el) el.src = dataUrl;
          }
        });
      }
    }
    draw();
    setTimeout(function(){ window.print(); }, 400);
  })();
<\/script>
</body></html>`;
    printHtmlViaIframe(html);
  };

  // Keep alias used by modal button
  const printIssueReceipt = () => printNakladnoy(batch);

  if (isLoading) return <LoadingOverlay />;

  return (
    <form onSubmit={submit} className="space-y-4 max-w-2xl">
      {/* Scan-first / usta-first affordance — light hint, not a redesign */}
      <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2.5">
        <ScanLine size={16} className="text-blue-600 mt-0.5 shrink-0" />
        <div className="min-w-0 text-xs text-blue-900 leading-relaxed">
          <p className="font-semibold">Тез чиқариш: аввал уста → омбор → QR</p>
          <p className="text-blue-800/90 mt-0.5">
            Устани танланг, омборни белгиланг — сўнг материал QR/штрих-кодини сканерланг.
          </p>
        </div>
      </div>

      <div className={cn(!ustaId && 'rounded-xl ring-2 ring-blue-200 ring-offset-1 p-3 -mx-1')}>
        <label className="label flex items-center gap-1.5">
          <User size={13} className="text-slate-500" />
          Уста * <span className="text-[11px] font-normal text-blue-600">(биринчи қадам)</span>
        </label>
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
        <p className="text-[11px] text-slate-400 mt-1">Уста блоки автоматик танланади — керак бўлса ўзгартиринг. Қават ҳар бир материалда алоҳида танланади.</p>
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

      {/* Scan input — primary after usta + warehouse (Urovo / USB) */}
      <div
        className={cn(
          'rounded-xl border p-3 transition-colors',
          scanReady
            ? 'border-blue-300 bg-blue-50/60'
            : 'border-slate-200 bg-slate-50/80',
        )}
      >
        <label className="label flex items-center gap-2 mb-1.5">
          <ScanLine size={14} className={scanReady ? 'text-blue-600' : 'text-slate-500'} />
          Штрих-код / QR сканерлаш
          {scanReady && (
            <span className="ml-auto text-[10px] font-semibold uppercase tracking-wide text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded">
              Тайёр
            </span>
          )}
        </label>
        <div className="flex gap-2">
          <input
            ref={scanRef}
            value={scanValue}
            onChange={(e) => setScanValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                handleScan(e);
              }
            }}
            disabled={!warehouseId || scanBusy}
            placeholder={
              !ustaId
                ? '— Аввал устани танланг —'
                : !warehouseId
                  ? '— Аввал омборни танланг —'
                  : 'Сканерланг ёки кодни ёзиб Enter босинг'
            }
            autoComplete="off"
            inputMode="none"
            className="input font-mono flex-1"
          />
          <Button
            type="button"
            variant={scanReady ? 'primary' : 'secondary'}
            icon={<ScanLine size={14} />}
            loading={scanBusy}
            disabled={!warehouseId || !scanValue.trim()}
            onClick={handleScan}
          >
            Топиш
          </Button>
        </div>
        <p className="text-[11px] text-slate-500 mt-1.5">
          {scanReady
            ? 'Материал этикеткасини сканерланг — рўйхатга қўшилади.'
            : 'Сканер фаол бўлиши учун уста ва омборни танланг.'}
        </p>
      </div>

      {/* Manual picker + default floor for new lines */}
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_8rem_5.5rem_auto] gap-2 items-end">
        <div>
          <label className="label">Материал қўшиш</label>
          <Combobox
            value={pickId}
            onChange={setPickId}
            options={stock}
            optionId={(s) => String(s.materialId?._id || s.materialId || '')}
            optionLabel={(s) => s.name}
            optionSubLabel={(s) => {
              const bits = [`${formatNumber(s.currentStock)} ${s.unit || ''}`];
              if (s.sku) bits.push(s.sku);
              return bits.join(' · ');
            }}
            placeholder={
              !warehouseId ? '— Аввал омборни танланг —'
                : stockLoading ? 'Юкланмоқда...'
                  : stockError ? '— Омбор қолдиғини юклаб бўлмади —'
                    : stock.length === 0 ? '— Бу омборда қолдиқ йўқ —'
                      : '— Материални қидиринг —'
            }
            searchPlaceholder={warehouseId ? 'Материал номи / артикул...' : 'Омборни танланг'}
            emptyMessage={stockError ? (stockErr?.message || 'Омбор қолдиғи юкланмади') : 'Материал топилмади'}
            disabled={!warehouseId}
          />
        </div>
        <div>
          <label className="label">Қават</label>
          <Combobox
            value={defaultFloor}
            onChange={setDefaultFloor}
            options={floorOptions}
            optionLabel={(f) => f.name}
            placeholder={
              !blockId
                ? '— Блок —'
                : floorOptions.length === 0
                  ? '— Йўқ —'
                  : '— Ихтиёрий —'
            }
            searchPlaceholder="Қават..."
            emptyMessage="Қават топилмади"
            disabled={!blockId || floorOptions.length === 0}
          />
        </div>
        <div>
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

      {warehouseId && !stockLoading && stockError && (
        <p className="text-xs text-red-600">
          Омбор қолдиғи юкланмади: {stockErr?.message || 'Хато'}. Омбор рухсатини текширинг.
        </p>
      )}
      {warehouseId && !stockLoading && !stockError && stock.length === 0 && (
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
            Ҳали материал йўқ — юқоридаги QR сканер ёки қўлда қўшиш орқали бошланг. Ҳар бир қаторга ўз қаватини белгиланг.
          </div>
        ) : (
          <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
            {items.map((it) => {
              const s = stockById.get(String(it.materialId));
              const avail = s?.currentStock || 0;
              const totalForMat = items
                .filter((x) => x.materialId === it.materialId)
                .reduce((sum, x) => sum + Number(x.quantity || 0), 0);
              const over = totalForMat > avail;
              return (
                <div key={it.key} className="flex flex-col sm:flex-row sm:items-center gap-2 p-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-800 truncate">{it.name}</p>
                    <p className={cn('text-xs', over ? 'text-red-500' : 'text-slate-400')}>
                      Мавжуд: {formatNumber(avail)} {it.unit}
                      {items.filter((x) => x.materialId === it.materialId).length > 1
                        ? ` · жами қўшилган: ${formatNumber(totalForMat)}`
                        : ''}
                    </p>
                  </div>
                  <div className="w-full sm:w-36 shrink-0">
                    <Combobox
                      value={it.floor || ''}
                      onChange={(v) => setItemFloor(it.key, v)}
                      options={floorOptions}
                      optionLabel={(f) => f.name}
                      placeholder={!blockId ? '— Блок —' : '— Қават —'}
                      searchPlaceholder="Қават..."
                      emptyMessage="Қават топилмади"
                      disabled={!blockId || floorOptions.length === 0}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number" min="0" step="0.01"
                      value={it.quantity}
                      onChange={(e) => setItemQty(it.key, e.target.value)}
                      className={cn('input w-24 py-1.5', over && 'border-red-400')}
                    />
                    <span className="text-xs text-slate-400 w-8">{it.unit}</span>
                    <button type="button" onClick={() => removeItem(it.key)}
                      className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors">
                      <Trash2 size={15} />
                    </button>
                  </div>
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

      {/* Full issue receipt: items + QR */}
      <Modal
        isOpen={!!batch}
        onClose={() => setBatch(null)}
        title="Чиқариш накладнойси"
        size="md"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setBatch(null)}>Ёпиш</Button>
            <Button icon={<Printer size={14} />} onClick={printIssueReceipt}>Накладной чоп этиш</Button>
          </>
        )}
      >
        {batch && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm space-y-1">
              <div className="flex justify-between gap-3">
                <span className="text-slate-500">Уста</span>
                <span className="font-semibold text-slate-900 text-right">{ustaLabelText || '—'}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-slate-500">Омбор</span>
                <span className="font-medium text-slate-800 text-right">{warehouseLabelText || '—'}</span>
              </div>
              {blockLabelText ? (
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Блок</span>
                  <span className="font-medium text-slate-800 text-right">{blockLabelText}</span>
                </div>
              ) : null}
              <div className="flex justify-between gap-3">
                <span className="text-slate-500">Сана</span>
                <span className="font-medium text-slate-800 text-right">{formatDateTime(batch.issuedAt || new Date())}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-slate-500">Партия</span>
                <code className="font-mono text-xs font-bold text-slate-800">{batch.batchCode}</code>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
                Берилган материаллар ({batch.items?.length || batch.count || 0})
              </p>
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="grid grid-cols-[1fr_auto_auto] gap-2 px-3 py-2 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                  <span>Материал</span>
                  <span>Қават</span>
                  <span className="text-right">Миқдор</span>
                </div>
                <ul className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                  {(batch.items || []).map((it) => (
                    <li key={it._id || `${it.name}-${it.floor}-${it.quantity}`} className="grid grid-cols-[1fr_auto_auto] gap-2 px-3 py-2.5 items-center">
                      <span className="text-sm font-medium text-slate-800 truncate">{it.name}</span>
                      <span className="text-xs text-slate-500 whitespace-nowrap">{it.floorLabel || '—'}</span>
                      <span className="text-sm font-bold text-blue-700 text-right whitespace-nowrap">
                        {formatNumber(it.quantity)} {it.unit}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2.5">
              <div className="shrink-0 p-1.5 border border-slate-200 rounded-lg">
                <QRCodeSVG value={batchUrl} size={72} level="M" />
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Накладной автоматик чоп этилади. Керак бўлса яна «Накладной чоп этиш»ни босинг.
              </p>
            </div>
          </div>
        )}
      </Modal>
    </form>
  );
}

function IssueEquipmentTab() {
  const qc = useQueryClient();
  const { data: ref = {}, isLoading } = useReference();
  const scanRef = useRef(null);
  const [ustaId, setUstaId] = useState('');
  const [equipmentId, setEquipmentId] = useState('');
  const [qty, setQty] = useState('1');
  const [dueAt, setDueAt] = useState('');
  const [notes, setNotes] = useState('');
  const [scanValue, setScanValue] = useState('');
  const [errs, setErrs] = useState({});

  const selectedEq = useMemo(
    () => (ref.equipment || []).find((e) => String(e._id) === String(equipmentId)) || null,
    [ref.equipment, equipmentId],
  );
  const maxQty = selectedEq?.availableQty ?? 1;
  const todayStr = useMemo(() => {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${m}-${day}`;
  }, []);

  const issueMut = useMutation({
    mutationFn: () => api.post('/custody/issue', {
      itemType: 'equipment',
      itemId: equipmentId,
      ustaId,
      quantity: Number(qty) || 1,
      dueAt,
      notes: notes || undefined,
    }),
    onSuccess: (res) => {
      toast.success(res?.message || 'Чиқарилди');
      qc.invalidateQueries({ queryKey: ['custody-reference'] });
      qc.invalidateQueries({ queryKey: ['custody-mine'] });
      qc.invalidateQueries({ queryKey: ['custody-history'] });
      qc.invalidateQueries({ queryKey: ['ombor-equipment'] });
      setUstaId(''); setEquipmentId(''); setQty('1'); setDueAt(''); setNotes(''); setScanValue(''); setErrs({});
    },
    onError: (e) => toast.error(e?.message || 'Хато'),
  });

  const onScan = async (e) => {
    e.preventDefault();
    const code = scanValue.trim();
    if (!code) return;
    try {
      const res = await api.get(`/equipment/lookup?code=${encodeURIComponent(code)}`);
      const eq = res?.data;
      if (!eq?._id) {
        toast.error('Ускуна топилмади');
        return;
      }
      const inList = (ref.equipment || []).find((x) => String(x._id) === String(eq._id));
      if (!inList) {
        toast.error('Бу ускуна ҳозир бериш учун мавжуд эмас');
        return;
      }
      setEquipmentId(String(eq._id));
      setQty('1');
      setScanValue('');
      toast.success(eq.name || 'Ускуна танланди');
      scanRef.current?.focus();
    } catch (err) {
      toast.error(err?.message || 'Ускуна топилмади');
    }
  };

  const submit = (e) => {
    e.preventDefault();
    const e2 = {};
    if (!ustaId) e2.ustaId = 'Устани танланг';
    if (!equipmentId) e2.equipmentId = 'Ускунани танланг';
    if (!dueAt) e2.dueAt = 'Қайтариш санасини танланг';
    const q = Number(qty);
    if (!Number.isFinite(q) || q <= 0) e2.qty = 'Миқдорни киритинг';
    else if (q > maxQty) e2.qty = `Максимум ${maxQty}`;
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
        <label className="label">QR сканер</label>
        <div className="flex gap-2">
          <input
            ref={scanRef}
            value={scanValue}
            onChange={(e) => setScanValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onScan(e);
              }
            }}
            className="input flex-1"
            placeholder="QR ёки инвентар рақамини сканерланг..."
          />
          <Button type="button" variant="secondary" icon={<ScanLine size={14} />} onClick={onScan}>
            Топиш
          </Button>
        </div>
      </div>

      <div>
        <label className="label">Ускуна *</label>
        <Combobox
          value={equipmentId}
          onChange={(id) => {
            setEquipmentId(id);
            setQty('1');
          }}
          options={ref.equipment || []}
          optionLabel={equipmentLabel}
          optionSubLabel={(eq) => `Жами: ${eq.quantity || 1} · қолди: ${eq.availableQty ?? '—'}`}
          placeholder="— Ускунани қидиринг —"
          searchPlaceholder="Ном, бренд, модель ёки давлат рақами бўйича..."
          emptyMessage="Ускуна топилмади"
          required
          error={errs.equipmentId}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="label">Миқдор (сони) *</label>
          <input
            type="number"
            min="1"
            max={maxQty}
            step="1"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            className={`input ${errs.qty ? 'border-red-400' : ''}`}
            disabled={!equipmentId}
          />
          {errs.qty && <p className="form-error">{errs.qty}</p>}
          {selectedEq && (
            <p className="text-[11px] text-slate-400 mt-1">Омборда қолган: {maxQty}</p>
          )}
        </div>
        <div>
          <label className="label">Қайтариш санаси *</label>
          <input
            type="date"
            min={todayStr}
            value={dueAt}
            onChange={(e) => setDueAt(e.target.value)}
            className={`input ${errs.dueAt ? 'border-red-400' : ''}`}
          />
          {errs.dueAt && <p className="form-error">{errs.dueAt}</p>}
          <p className="text-[11px] text-slate-400 mt-1">Календардан муддатни танланг — уста қолган кунни кўради</p>
        </div>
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

function ReturnMaterialTab() {
  const qc = useQueryClient();
  const { data: ref = {}, isLoading } = useReference();
  const [ustaId, setUstaId] = useState('');
  const [custodyId, setCustodyId] = useState('');
  const [notes, setNotes] = useState('');

  const custodyForUsta = useMemo(() => {
    return (ref.activeMaterialCustody || []).filter((c) => c.issuedTo?._id === ustaId);
  }, [ref.activeMaterialCustody, ustaId]);

  const returnMut = useMutation({
    mutationFn: () => api.post(`/custody/${custodyId}/return`, { notes: notes || undefined }),
    onSuccess: (res) => {
      toast.success(res?.message || 'Материал омборга қайтарилди');
      qc.invalidateQueries({ queryKey: ['custody-reference'] });
      qc.invalidateQueries({ queryKey: ['custody-mine'] });
      qc.invalidateQueries({ queryKey: ['custody-history'] });
      qc.invalidateQueries({ queryKey: ['materials'] });
      qc.invalidateQueries({ queryKey: ['wh-stock'] });
      qc.invalidateQueries({ queryKey: ['warehouse-stock'] });
      setUstaId(''); setCustodyId(''); setNotes('');
    },
    onError: (e) => toast.error(e?.message || 'Хато'),
  });

  if (isLoading) return <LoadingOverlay />;

  return (
    <div className="space-y-4 max-w-2xl">
      <div className="p-3 rounded-xl bg-blue-50 border border-blue-100 text-xs text-blue-800">
        Ишлатилмаган материални устадан омборга қайтариш — қолдиқ тикланади.
      </div>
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
          <p className="text-xs text-slate-500">Бу устада ҳозирча қайтариладиган материал йўқ</p>
        </div>
      )}

      {custodyForUsta.length > 0 && (
        <div>
          <label className="label">Материал *</label>
          <Combobox
            value={custodyId}
            onChange={setCustodyId}
            options={custodyForUsta}
            optionLabel={custodyLabel}
            optionSubLabel={custodySubLabel}
            placeholder="— Материални қидиринг —"
            searchPlaceholder="Ном бўйича..."
            emptyMessage="Материал топилмади"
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
          Омборга қайтариш
        </Button>
      </div>
    </div>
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
