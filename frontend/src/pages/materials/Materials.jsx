import { useEffect, useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { Plus, Package, AlertTriangle, Pencil, QrCode, Printer, ArrowDownWideNarrow, ArrowUpNarrowWide, History, Trash2 } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { PageSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { Spinner } from '../../components/common/Spinner';
import { formatCurrency, formatNumber, formatDateTime } from '../../utils/format';
import { useAuthStore } from '../../store/authStore';
import { SumInput } from '../../components/common/SumInput';
import { useLabelPrint } from '../../components/common/LabelPrint';
import { canSetUnitCost, canSetInitialMaterialPrice, canViewProductPrices } from '../../utils/priceVisibility';
import { useConfirm } from '../../hooks/useConfirm';

function materialLabel(item) {
  return {
    qrValue: item.barcode || item.sku || item._id,
    code: item.barcode || item.sku || '',
    title: item.name,
    lines: [
      item.sku ? `SKU: ${item.sku}` : null,
      [item.brand, item.manufacturer].filter(Boolean).join(' · ') || null,
      item.unit ? `Ўлчов: ${item.unit}` : null,
    ].filter(Boolean),
  };
}

const schema = z.object({
  name: z.string().min(2, 'Материал номи мажбурий'),
  category: z.string().min(1, 'Категория мажбурий'),
  unit: z.string().min(1, 'Ўлчов бирлиги мажбурий'),
  sku: z.string().optional(),
  location: z.string().optional(),
  manufacturer: z.string().min(1, 'Ишлаб чиқарувчи мажбурий'),
  brand: z.string().min(1, 'Марка мажбурий'),
  minStock: z.preprocess(
    (v) => (v === '' || v === undefined || (typeof v === 'number' && Number.isNaN(v)) ? undefined : Number(v)),
    z.number().min(0).optional()
  ),
  currentCost: z.preprocess(
    (v) => (v === '' || v === undefined || (typeof v === 'number' && Number.isNaN(v)) ? undefined : Number(v)),
    z.number().min(0).optional()
  ),
  currentCostUSD: z.preprocess(
    (v) => (v === '' || v === undefined || (typeof v === 'number' && Number.isNaN(v)) ? undefined : Number(v)),
    z.number().min(0).optional()
  ),
  priceCurrency: z.enum(['UZS', 'USD']).default('UZS'),
});

const defaultValues = {
  name: '',
  sku: '',
  category: '',
  unit: '',
  location: '',
  manufacturer: '',
  brand: '',
  minStock: '',
  currentCost: '',
  currentCostUSD: '',
  priceCurrency: 'UZS',
};

// Only flag when a positive min threshold is set — otherwise every empty catalog
// row (currentStock 0, minStock 0) falsely looks "low".
const isLowStock = (m) => {
  const min = Number(m.minStock) || 0;
  if (min <= 0) return false;
  return Number(m.currentStock) <= min;
};

function catalogPriceChange(item, currency = 'UZS') {
  const history = Array.isArray(item?.priceHistory) ? item.priceHistory : [];
  const sameCur = history.filter((h) => (h.currency === 'USD' ? 'USD' : 'UZS') === currency);
  if (sameCur.length < 2) return null;
  const prev = sameCur[sameCur.length - 2];
  const last = sameCur[sameCur.length - 1];
  const from = Number(prev?.price) || 0;
  const to = Number(last?.price) || 0;
  if (from === to) return null;
  return { from, to, date: last?.date, currency };
}

function MaterialPriceHistoryModal({ material, isOpen, onClose }) {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['material-price-history', material?._id],
    queryFn: () => api.get(`/materials/${material._id}/price-history`),
    select: (r) => r?.data || r,
    enabled: Boolean(isOpen && material?._id),
  });

  const unit = data?.material?.unit || material?.unit || '';
  const summary = data?.summary || {};
  const remainingByPrice = data?.remainingByPrice || [];
  const lots = data?.lots || [];
  const priceChanges = data?.priceChanges || [];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Нарх тарихи: ${material?.name || ''}`}
      size="lg"
      footer={<Button variant="secondary" onClick={onClose}>Ёпиш</Button>}
    >
      {isLoading && (
        <div className="flex flex-col items-center justify-center gap-3 py-12">
          <Spinner size="lg" />
          <p className="text-sm text-slate-400">Юкланмоқда...</p>
        </div>
      )}
      {isError && (
        <p className="text-sm text-red-600">{error?.message || 'Тарихни юклаб бўлмади'}</p>
      )}
      {!isLoading && !isError && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
              <p className="text-[11px] text-slate-500">Каталог (UZS)</p>
              <p className="text-sm font-semibold text-slate-900">{formatCurrency(summary.catalogPrice)}</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
              <p className="text-[11px] text-slate-500">Каталог (USD)</p>
              <p className="text-sm font-semibold text-slate-900">{formatCurrency(summary.catalogPriceUSD || 0, 'USD')}</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
              <p className="text-[11px] text-slate-500">Қолдиқ</p>
              <p className="text-sm font-semibold text-slate-900">
                {formatNumber(summary.remainingQty)}{unit ? ` ${unit}` : ''}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
              <p className="text-[11px] text-slate-500">Қиймат UZS</p>
              <p className="text-sm font-semibold text-slate-900">{formatCurrency(summary.inventoryValueUZS ?? summary.inventoryValue)}</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
              <p className="text-[11px] text-slate-500">Қиймат USD</p>
              <p className="text-sm font-semibold text-slate-900">{formatCurrency(summary.inventoryValueUSD || 0, 'USD')}</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
              <p className="text-[11px] text-slate-500">UZS / USD дона</p>
              <p className="text-sm font-semibold text-slate-900">
                {formatNumber(summary.qtyUZS || 0)} / {formatNumber(summary.qtyUSD || 0)}
              </p>
            </div>
          </div>

          <section>
            <h3 className="text-sm font-semibold text-slate-900 mb-2">Қолдиқ қайси нархда (FIFO)</h3>
            {remainingByPrice.length === 0 ? (
              <p className="text-xs text-slate-500">Омборда қолдиқ йўқ — нарх қатламлари йўқ.</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
                      <th className="px-3 py-2">Валюта</th>
                      <th className="px-3 py-2">Нарх</th>
                      <th className="px-3 py-2">Қолдиқ</th>
                      <th className="px-3 py-2">Жами</th>
                      <th className="px-3 py-2">Партия</th>
                    </tr>
                  </thead>
                  <tbody>
                    {remainingByPrice.map((row) => (
                      <tr key={`${row.currency}:${row.unitCost}`} className="border-t border-slate-100">
                        <td className="px-3 py-2 text-xs font-semibold text-slate-600">{row.currency || 'UZS'}</td>
                        <td className="px-3 py-2 font-medium text-slate-900">{formatCurrency(row.unitCost, row.currency || 'UZS')}</td>
                        <td className="px-3 py-2">
                          {formatNumber(row.remainingQty)}{unit ? ` ${unit}` : ''}
                        </td>
                        <td className="px-3 py-2">{formatCurrency(row.value, row.currency || 'UZS')}</td>
                        <td className="px-3 py-2 text-xs text-slate-500">{row.lotCount} та</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {lots.length > 0 && (
            <section>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">Партиялар бўйича</h3>
              <div className="overflow-x-auto rounded-xl border border-slate-200 max-h-56 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-slate-50">
                    <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                      <th className="px-3 py-2">Сана</th>
                      <th className="px-3 py-2">Валюта</th>
                      <th className="px-3 py-2">Нарх</th>
                      <th className="px-3 py-2">Қолдиқ</th>
                      <th className="px-3 py-2">Омбор</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lots.map((lot) => (
                      <tr key={lot._id} className="border-t border-slate-100">
                        <td className="px-3 py-2 text-xs text-slate-600 whitespace-nowrap">
                          {lot.receiptDate ? formatDateTime(lot.receiptDate) : '—'}
                          {lot.isOpening ? (
                            <span className="ml-1 text-[10px] text-amber-700">очилиш</span>
                          ) : null}
                        </td>
                        <td className="px-3 py-2 text-xs font-semibold">{lot.currency || 'UZS'}</td>
                        <td className="px-3 py-2">{formatCurrency(lot.unitCost, lot.currency || 'UZS')}</td>
                        <td className="px-3 py-2">
                          {formatNumber(lot.remainingQty)}{unit ? ` ${unit}` : ''}
                        </td>
                        <td className="px-3 py-2 text-xs text-slate-500">
                          {lot.warehouse || '—'}
                          {lot.supplierName ? ` · ${lot.supplierName}` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section>
            <h3 className="text-sm font-semibold text-slate-900 mb-2">Каталог нарх ўзгаришлари</h3>
            {priceChanges.length === 0 ? (
              <p className="text-xs text-slate-500">Ҳали нарх ўзгариши қайд этилмаган.</p>
            ) : (
              <ul className="space-y-2">
                {priceChanges.map((h, idx) => (
                  <li
                    key={`${h.date}-${h.price}-${h.currency}-${idx}`}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 px-3 py-2"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {formatCurrency(h.price, h.currency || 'UZS')}
                        <span className="ml-2 text-[10px] font-semibold text-slate-400">{h.currency || 'UZS'}</span>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {h.date ? formatDateTime(h.date) : '—'}
                        {h.previousPrice != null && (
                          <> · олдинги: {formatCurrency(h.previousPrice, h.currency || 'UZS')}</>
                        )}
                      </p>
                    </div>
                    {h.delta != null && h.delta !== 0 && (
                      <span className={`text-xs font-semibold shrink-0 ${h.delta > 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                        {h.delta > 0 ? '+' : ''}{formatCurrency(h.delta, h.currency || 'UZS')}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </Modal>
  );
}

export default function Materials() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { hasRole, tenant } = useAuthStore();
  const canManageMaterials = hasRole('admin', 'super_admin', 'storekeeper');
  /** Hard delete (cascade) — admin only. */
  const canDeleteMaterials = hasRole('admin', 'super_admin');
  const allowStorekeeperPriceEdit = Boolean(tenant?.settings?.allowStorekeeperPriceEdit);
  /** Change Нарх on existing material — admin/accountant, or omborchi when admin enabled toggle. */
  const canEditPrice = canSetUnitCost(hasRole, allowStorekeeperPriceEdit);
  /** Set Бошланғич нарх when creating — includes omborchi. */
  const canSetCreatePrice = canSetInitialMaterialPrice(hasRole);
  const canSeePrice = canViewProductPrices(hasRole);
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState('');
  const [editingMaterial, setEditingMaterial] = useState(null);
  const [historyMaterial, setHistoryMaterial] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [lowOnly, setLowOnly] = useState(false);
  const isEditing = Boolean(editingMaterial?._id);
  const canWritePriceNow = isEditing ? canEditPrice : canSetCreatePrice;
  /** null = default API order; 'desc' = қолдиқ катта → кичик; 'asc' = кичик → катта */
  const [stockSort, setStockSort] = useState(null);
  const { printLabels, labelPrinterNode } = useLabelPrint();
  const baseHeaders = ['Материал', 'SKU', 'Категория', 'Ўлчов', 'Ишлаб чиқарувчи', 'Марка', 'Жойлашув', 'Қолдиқ', 'Мин. захира'];
  const priceHeaders = canSeePrice ? ['Нарх', 'Жами'] : [];
  const tableHeaders = canManageMaterials
    ? [...baseHeaders, ...priceHeaders, 'Амал']
    : [...baseHeaders, ...priceHeaders];

  const { data, isLoading } = useQuery({
    queryKey: ['materials', search],
    queryFn: () => api.get(`/materials?search=${search}&limit=100`),
    select: (r) => r.data,
  });

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues,
  });

  useEffect(() => {
    if (!editingMaterial) {
      reset(defaultValues);
      return;
    }

    reset({
      name: editingMaterial.name || '',
      sku: editingMaterial.sku || '',
      category: editingMaterial.category || '',
      unit: editingMaterial.unit || '',
      location: editingMaterial.location || '',
      manufacturer: editingMaterial.manufacturer || '',
      brand: editingMaterial.brand || '',
      minStock: editingMaterial.minStock ?? '',
      currentCost: editingMaterial.currentCost ?? '',
      currentCostUSD: editingMaterial.currentCostUSD ?? '',
      priceCurrency: Number(editingMaterial.currentCostUSD) > 0 && !(Number(editingMaterial.currentCost) > 0)
        ? 'USD'
        : 'UZS',
    });
  }, [editingMaterial, reset]);

  const saveMut = useMutation({
    mutationFn: (payload) => {
      if (editingMaterial?._id) return api.put(`/materials/${editingMaterial._id}`, payload);
      return api.post('/materials', payload);
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id) => api.delete(`/materials/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['materials'] });
      qc.invalidateQueries({ queryKey: ['warehouse'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
      qc.invalidateQueries({ queryKey: ['notif-count'] });
      qc.invalidateQueries({ queryKey: ['notif-dropdown'] });
      toast.success('Материал ва боғлиқ маълумотлар бутунлай ўчирилди');
    },
    onError: (e) => toast.error(e?.message || 'Ўчиришда хато юз берди'),
  });

  const handleDeleteMaterial = async (item) => {
    if (!canDeleteMaterials || !item?._id) return;

    const step1 = await confirm({
      title: 'Материални ўчириш?',
      message:
        `"${item.name}" материали бутунлай ўчирилади.\n\n` +
        'Қуйидагилар ҳам ўчирилади:\n' +
        '• омбор қолдиғи\n' +
        '• кирим / чиқим / қайтариш ҳаракатлари\n' +
        '• нарх тарихи, сўровлар, харидлар, инвентаризация ва бошқа боғлиқ ёзувлар\n\n' +
        'Бу амални кейин қайтариб бўлмайди.',
      confirmText: 'Давом этиш',
      cancelText: 'Бекор қилиш',
      variant: 'danger',
    });
    if (!step1) return;

    const step2 = await confirm({
      title: 'Якуний тасдиқ',
      message:
        `Сиз ростдан ҳам "${item.name}" материалини ва унга боғлиқ БАРЧА маълумотни ўчирмоқчимисиз?\n\n` +
        'Иккинчи тасдиқ: ўчирилгандан кейин тиклаб бўлмайди.',
      confirmText: 'Ҳа, бутунлай ўчириш',
      cancelText: 'Бекор қилиш',
      variant: 'danger',
    });
    if (!step2) return;

    deleteMut.mutate(item._id);
  };

  const priceCurrency = watch('priceCurrency') || 'UZS';
  const activePriceField = priceCurrency === 'USD' ? 'currentCostUSD' : 'currentCost';

  const onSubmit = handleSubmit(async (formData) => {
    const { priceCurrency: _cur, ...rest } = formData;
    const payload = { ...rest };
    if (!canWritePriceNow) {
      delete payload.currentCost;
      delete payload.currentCostUSD;
    } else {
      // Keep the other currency's existing value on edit when only one side is being edited.
      if (payload.currentCost === undefined && editingMaterial) {
        payload.currentCost = Number(editingMaterial.currentCost) || 0;
      }
      if (payload.currentCostUSD === undefined && editingMaterial) {
        payload.currentCostUSD = Number(editingMaterial.currentCostUSD) || 0;
      }
      if (payload.currentCost !== undefined) {
        payload.lastPurchasePrice = Number(payload.currentCost) || 0;
      }
      if (payload.currentCostUSD !== undefined) {
        payload.lastPurchasePriceUSD = Number(payload.currentCostUSD) || 0;
      }
    }

    const oldUZS = Number(editingMaterial?.currentCost) || Number(editingMaterial?.lastPurchasePrice) || 0;
    const newUZS = payload.currentCost !== undefined ? Number(payload.currentCost) || 0 : oldUZS;
    const oldUSD = Number(editingMaterial?.currentCostUSD) || Number(editingMaterial?.lastPurchasePriceUSD) || 0;
    const newUSD = payload.currentCostUSD !== undefined ? Number(payload.currentCostUSD) || 0 : oldUSD;
    const uzsChanged = canEditPrice && editingMaterial && oldUZS !== newUZS;
    const usdChanged = canEditPrice && editingMaterial && oldUSD !== newUSD;

    let successMsg = editingMaterial ? 'Материал муваффақиятли янгиланди' : 'Материал муваффақиятли қўшилди';
    if (uzsChanged && usdChanged) {
      successMsg = `Нарх ўзгарди: ${formatCurrency(oldUZS)} → ${formatCurrency(newUZS)}; ${formatCurrency(oldUSD, 'USD')} → ${formatCurrency(newUSD, 'USD')}`;
    } else if (uzsChanged) {
      successMsg = `Нарх ўзгарди: ${formatCurrency(oldUZS)} → ${formatCurrency(newUZS)}`;
    } else if (usdChanged) {
      successMsg = `Нарх ўзгарди: ${formatCurrency(oldUSD, 'USD')} → ${formatCurrency(newUSD, 'USD')}`;
    }

    await toast.promise(saveMut.mutateAsync(payload), {
      loading: editingMaterial ? 'Материал янгиланмоқда...' : 'Материал сақланмоқда...',
      success: successMsg,
      error: (e) => e?.message || 'Материални сақлашда хато юз берди',
    });

    qc.invalidateQueries({ queryKey: ['materials'] });
    qc.invalidateQueries({ queryKey: ['notifications'] });
    qc.invalidateQueries({ queryKey: ['notif-count'] });
    qc.invalidateQueries({ queryKey: ['notif-dropdown'] });
    setShowModal(false);
    setEditingMaterial(null);
    reset(defaultValues);
  });

  const closeModal = () => {
    setShowModal(false);
    setEditingMaterial(null);
    reset(defaultValues);
  };

  const rows = data || [];
  const lowCount = rows.filter(isLowStock).length;
  const visibleRows = useMemo(() => {
    let list = lowOnly ? rows.filter(isLowStock) : [...rows];
    if (stockSort === 'desc') {
      list = [...list].sort((a, b) => (Number(b.currentStock) || 0) - (Number(a.currentStock) || 0));
    } else if (stockSort === 'asc') {
      list = [...list].sort((a, b) => (Number(a.currentStock) || 0) - (Number(b.currentStock) || 0));
    }
    return list;
  }, [rows, lowOnly, stockSort]);

  const cycleStockSort = () => {
    setStockSort((prev) => {
      if (prev === null) return 'desc';
      if (prev === 'desc') return 'asc';
      return null;
    });
  };
  const toggleOne = (id) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const allSelected = visibleRows.length > 0 && visibleRows.every((m) => selected.has(m._id));
  const toggleAll = () => setSelected(() => (allSelected ? new Set() : new Set(visibleRows.map((m) => m._id))));
  const printSelected = () => {
    const chosen = rows.filter((m) => selected.has(m._id));
    printLabels(chosen.map(materialLabel));
  };

  return (
    <PageWrapper
      title="Материаллар"
      subtitle="Ишлаб чиқарувчи ва маркаси мажбурий бўлган материаллар рўйхати"
      actions={canManageMaterials ? <Button icon={<Plus size={15} />} onClick={() => setShowModal(true)}>Материал қўшиш</Button> : null}
    >
      <div className="flex flex-col sm:flex-row gap-3 mb-2 sm:items-center">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Қидириш..." className="input max-w-xs w-full sm:w-auto" />
        <button
          type="button"
          onClick={() => setLowOnly((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${
            lowOnly
              ? 'bg-amber-50 border-amber-300 text-amber-700'
              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          <AlertTriangle size={14} />
          Кам қолдиқ{lowCount > 0 ? ` (${lowCount})` : ''}
        </button>
        <button
          type="button"
          onClick={cycleStockSort}
          title="Қолдиқ бўйича саралаш"
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${
            stockSort
              ? 'bg-blue-50 border-blue-300 text-blue-700'
              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          {stockSort === 'asc' ? <ArrowUpNarrowWide size={14} /> : <ArrowDownWideNarrow size={14} />}
          {stockSort === 'desc' && 'Қолдиқ: катта → кичик'}
          {stockSort === 'asc' && 'Қолдиқ: кичик → катта'}
          {stockSort === null && 'Қолдиқ бўйича'}
        </button>
        {canManageMaterials && selected.size > 0 && (
          <Button variant="secondary" size="sm" icon={<Printer size={14} />} onClick={printSelected}>
            Yorliq chop etish ({selected.size})
          </Button>
        )}
      </div>
      {labelPrinterNode}

      {isLoading ? <PageSkeleton filters body="table" rows={6} cols={8} /> : !data?.length ? (
        <EmptyState
          icon={Package}
          title="Материаллар топилмади"
          description="Юқоридаги «Материал қўшиш» тугмаси орқали қўшинг"
        />
      ) : visibleRows.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="Кам қолдиқли материал йўқ"
          description="Барча материаллар лимитдан юқори"
          action={<Button size="sm" variant="secondary" onClick={() => setLowOnly(false)}>Барчасини кўрсатиш</Button>}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 shadow-sm">
          <table className="table">
            <thead>
              <tr>
                {canManageMaterials && (
                  <th className="w-8">
                    <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Ҳаммаси" />
                  </th>
                )}
                {tableHeaders.map((label) => (
                  <th key={label}>
                    {label === 'Қолдиқ' ? (
                      <button
                        type="button"
                        onClick={cycleStockSort}
                        className="inline-flex items-center gap-1 font-semibold uppercase tracking-wide hover:text-blue-700"
                        title="Қолдиқ бўйича саралаш"
                      >
                        Қолдиқ
                        {stockSort === 'desc' && <ArrowDownWideNarrow size={13} className="text-blue-600" />}
                        {stockSort === 'asc' && <ArrowUpNarrowWide size={13} className="text-blue-600" />}
                        {stockSort === null && <ArrowDownWideNarrow size={13} className="opacity-30" />}
                      </button>
                    ) : (
                      label
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((item) => {
                const isLow = isLowStock(item);
                const priceChangeUZS = catalogPriceChange(item, 'UZS');
                const priceChangeUSD = catalogPriceChange(item, 'USD');
                const catalogUZS = Number(item.currentCost) || Number(item.lastPurchasePrice) || 0;
                const catalogUSD = Number(item.currentCostUSD) || Number(item.lastPurchasePriceUSD) || 0;
                const valueUZS = Number(item.inventoryValueUZS != null ? item.inventoryValueUZS : item.inventoryValue) || 0;
                const valueUSD = Number(item.inventoryValueUSD) || 0;
                return (
                  <tr key={item._id}>
                    {canManageMaterials && (
                      <td className="w-8">
                        <input
                          type="checkbox"
                          checked={selected.has(item._id)}
                          onChange={() => toggleOne(item._id)}
                          aria-label={`Танлаш: ${item.name}`}
                        />
                      </td>
                    )}
                    <td>
                      <div className="flex items-center gap-2">
                        {isLow && <AlertTriangle size={13} className="text-amber-500" />}
                        <span className="font-medium text-slate-900">{item.name}</span>
                      </div>
                    </td>
                    <td className="font-mono text-xs text-slate-500">{item.sku || '—'}</td>
                    <td className="text-xs text-slate-500">{item.category}</td>
                    <td className="text-xs text-slate-500">{item.unit}</td>
                    <td className="text-xs text-slate-600">{item.manufacturer || '—'}</td>
                    <td className="text-xs text-slate-600">{item.brand || '—'}</td>
                    <td className="text-xs text-slate-600">{item.location || '—'}</td>
                    <td className={`font-semibold ${isLow ? 'text-red-600' : 'text-slate-900'}`}>{formatNumber(item.currentStock)}</td>
                    <td className="text-slate-400 text-xs">{formatNumber(item.minStock)}</td>
                    {canSeePrice && (
                      <td className="text-xs">
                        <div className="space-y-0.5">
                          <div>
                            <span className="text-[10px] font-semibold text-slate-400 mr-1">UZS</span>
                            <span className="font-medium text-slate-900">{formatCurrency(catalogUZS)}</span>
                          </div>
                          <div>
                            <span className="text-[10px] font-semibold text-slate-400 mr-1">USD</span>
                            <span className="font-medium text-slate-900">{formatCurrency(catalogUSD, 'USD')}</span>
                          </div>
                        </div>
                        {priceChangeUZS && (
                          <div className="text-[10px] text-amber-700 font-semibold mt-0.5">
                            UZS: {formatCurrency(priceChangeUZS.from)} → {formatCurrency(priceChangeUZS.to)}
                          </div>
                        )}
                        {priceChangeUSD && (
                          <div className="text-[10px] text-amber-700 font-semibold mt-0.5">
                            USD: {formatCurrency(priceChangeUSD.from, 'USD')} → {formatCurrency(priceChangeUSD.to, 'USD')}
                          </div>
                        )}
                        {!priceChangeUZS && item.inventoryAvgCost > 0
                          && Math.abs(Number(item.inventoryAvgCost) - catalogUZS) > 0.0001 && (
                          <div className="text-[10px] text-slate-400 mt-0.5" title="Қолдиқдаги UZS кирим нархларининг ўртачаси (FIFO)">
                            UZS ўртача: {formatCurrency(item.inventoryAvgCost)}
                          </div>
                        )}
                        {!priceChangeUSD && item.inventoryAvgCostUSD > 0
                          && Math.abs(Number(item.inventoryAvgCostUSD) - catalogUSD) > 0.0001 && (
                          <div className="text-[10px] text-slate-400 mt-0.5" title="Қолдиқдаги USD кирим нархларининг ўртачаси (FIFO)">
                            USD ўртача: {formatCurrency(item.inventoryAvgCostUSD, 'USD')}
                          </div>
                        )}
                      </td>
                    )}
                    {canSeePrice && (
                      <td className="text-xs font-medium">
                        <div className="space-y-0.5">
                          <div>
                            <span className="text-[10px] font-semibold text-slate-400 mr-1">UZS</span>
                            {formatCurrency(valueUZS)}
                          </div>
                          <div>
                            <span className="text-[10px] font-semibold text-slate-400 mr-1">USD</span>
                            {formatCurrency(valueUSD, 'USD')}
                          </div>
                        </div>
                      </td>
                    )}
                    {canManageMaterials && (
                      <td>
                        <div className="flex items-center gap-0.5">
                          <button title="QR yorliq chop etish"
                            onClick={() => printLabels([materialLabel(item)])}
                            className="p-2 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 transition-colors">
                            <QrCode size={15} />
                          </button>
                          {canSeePrice && (
                            <button
                              title="Нарх тарихи"
                              onClick={() => setHistoryMaterial(item)}
                              className="p-2 rounded-lg text-slate-400 hover:text-violet-600 hover:bg-violet-50 transition-colors"
                            >
                              <History size={15} />
                            </button>
                          )}
                          <button title="Таҳрирлаш"
                            onClick={() => { setEditingMaterial(item); setShowModal(true); }}
                            className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors">
                            <Pencil size={15} />
                          </button>
                          {canDeleteMaterials && (
                            <button
                              title="Ўчириш"
                              disabled={deleteMut.isPending}
                              onClick={() => handleDeleteMaterial(item)}
                              className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors disabled:opacity-50"
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <MaterialPriceHistoryModal
        material={historyMaterial}
        isOpen={Boolean(historyMaterial)}
        onClose={() => setHistoryMaterial(null)}
      />

      <Modal
        isOpen={showModal}
        onClose={closeModal}
        title={editingMaterial ? 'Материални ўзгартириш' : 'Материал қўшиш'}
        footer={(
          <>
            <Button variant="secondary" onClick={closeModal}>Бекор қилиш</Button>
            <Button loading={isSubmitting || saveMut.isPending} onClick={onSubmit}>Сақлаш</Button>
          </>
        )}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="label">Материал номи *</label>
            <input {...register('name')} placeholder="Семент М400" className={`input ${errors.name ? 'border-red-400' : ''}`} />
            {errors.name && <p className="form-error">{errors.name.message}</p>}
          </div>
          <div>
            <label className="label">SKU</label>
            <input {...register('sku')} placeholder="CEM-001" className="input" />
          </div>
          <div>
            <label className="label">Категория *</label>
            <input {...register('category')} placeholder="Қурилиш материаллари" className={`input ${errors.category ? 'border-red-400' : ''}`} />
            {errors.category && <p className="form-error">{errors.category.message}</p>}
          </div>
          <div>
            <label className="label">Ўлчов бирлиги *</label>
            <select {...register('unit')} className={`input ${errors.unit ? 'border-red-400' : ''}`}>
              <option value="">Танланг</option>
              {['дона', 'кг', 'тонна', 'м', 'м2', 'м3', 'литр', 'қоп', 'рулон'].map((unit) => (
                <option key={unit} value={unit}>{unit}</option>
              ))}
            </select>
            {errors.unit && <p className="form-error">{errors.unit.message}</p>}
          </div>
          <div>
            <label className="label">Ишлаб чиқарувчи *</label>
            <input {...register('manufacturer')} placeholder="Bekabad Cement" className={`input ${errors.manufacturer ? 'border-red-400' : ''}`} />
            {errors.manufacturer && <p className="form-error">{errors.manufacturer.message}</p>}
          </div>
          <div>
            <label className="label">Марка *</label>
            <input {...register('brand')} placeholder="М400" className={`input ${errors.brand ? 'border-red-400' : ''}`} />
            {errors.brand && <p className="form-error">{errors.brand.message}</p>}
          </div>
          <div className="col-span-2">
            <label className="label">Жойлашув (омбордаги ўрни)</label>
            <input {...register('location')} placeholder="Масалан: А қатор, 3-текча" className="input" />
          </div>
          <div>
            <label className="label">Мин. захира</label>
            <input {...register('minStock')} type="number" min="0" placeholder="100" className="input" />
          </div>
          <div>
            <label className="label">Валюта</label>
            <div className="flex gap-2">
              {['UZS', 'USD'].map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setValue('priceCurrency', cur)}
                  disabled={!canSeePrice}
                  className={`flex-1 px-3 py-2 rounded-lg text-sm font-semibold border transition-colors disabled:opacity-50 ${
                    priceCurrency === cur
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {cur === 'UZS' ? 'сўм (UZS)' : 'доллар (USD)'}
                </button>
              ))}
            </div>
          </div>
          <div className="col-span-2">
            <label className="label">
              {isEditing ? 'Нарх' : 'Бошланғич нарх'}
              {' '}({priceCurrency === 'USD' ? 'USD' : 'сўм'})
              {canWritePriceNow && !isEditing ? ' *' : ''}
            </label>
            {canSeePrice ? (
              canWritePriceNow ? (
                <>
                  <SumInput
                    value={watch(activePriceField) ?? ''}
                    onChange={(raw) => setValue(activePriceField, raw === '' ? undefined : raw, { shouldValidate: true })}
                    placeholder={priceCurrency === 'USD' ? '100' : '65 000'}
                    className="input"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    UZS ва USD алоҳида сақланади — конвертация йўқ.
                    {!isEditing ? ' Кейинчалик ўзгартириш админ рухсатига боғлиқ.' : ''}
                  </p>
                  {isEditing && (
                    <p className="mt-1 text-[11px] text-slate-400">
                      Ҳозирги: {formatCurrency(Number(editingMaterial?.currentCost) || 0)}
                      {' · '}
                      {formatCurrency(Number(editingMaterial?.currentCostUSD) || 0, 'USD')}
                    </p>
                  )}
                </>
              ) : (
                <>
                  <input
                    className="input bg-slate-50"
                    readOnly
                    value={
                      priceCurrency === 'USD'
                        ? (editingMaterial?.currentCostUSD != null
                          ? formatCurrency(editingMaterial.currentCostUSD, 'USD')
                          : '—')
                        : (editingMaterial?.currentCost != null
                          ? formatCurrency(editingMaterial.currentCost)
                          : (watch('currentCost') || '—'))
                    }
                  />
                  {isEditing && !canEditPrice && (
                    <p className="mt-1 text-[11px] text-amber-700">
                      Нархни ўзгартириш учун рухсат йўқ. Админ Созламаларда омборчига рухсат бериши мумкин.
                    </p>
                  )}
                </>
              )
            ) : (
              <input className="input bg-slate-50" readOnly value="—" />
            )}
          </div>
        </div>
      </Modal>
    </PageWrapper>
  );
}
