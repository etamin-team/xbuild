import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import {
  Plus, Package, AlertTriangle, Pencil, QrCode, Printer, ArrowDownWideNarrow,
  ArrowUpNarrowWide, History, Trash2, Paperclip, X, FileText, Image as ImageIcon,
} from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { PageSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { Spinner } from '../../components/common/Spinner';
import { formatCurrency, formatNumber, formatDateTime } from '../../utils/format';
import { useAuthStore } from '../../store/authStore';
import { useLabelPrint } from '../../components/common/LabelPrint';
import { canSetSupplierPricing, canViewProductPrices } from '../../utils/priceVisibility';
import { useConfirm } from '../../hooks/useConfirm';
import { Link } from 'react-router-dom';
import { Combobox } from '../../components/common/Combobox';
import { SumInput } from '../../components/common/SumInput';

function isImageMime(mime, name = '') {
  if (typeof mime === 'string' && mime.startsWith('image/')) return true;
  return /\.(jpe?g|png|gif|webp)$/i.test(name || '');
}

function normalizeMaterialFiles(material) {
  const fromFiles = Array.isArray(material?.files)
    ? material.files
      .filter((f) => f?.url)
      .map((f) => ({
        url: f.url,
        name: f.name || 'file',
        mimeType: f.mimeType || '',
        size: Number(f.size) || 0,
      }))
    : [];
  if (fromFiles.length) return fromFiles;
  // Legacy: images[] only
  return (Array.isArray(material?.images) ? material.images : [])
    .filter(Boolean)
    .map((url, i) => ({
      url,
      name: `image-${i + 1}`,
      mimeType: 'image/*',
      size: 0,
    }));
}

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
  supplierId: z.string().optional(),
  unitPrice: z.preprocess(
    (v) => (v === '' || v === undefined || v === null ? undefined : Number(v)),
    z.number().positive('Нарх 0 дан катта бўлсин').optional()
  ),
  currency: z.enum(['UZS', 'USD']).optional(),
}).superRefine((data, ctx) => {
  const hasSupplier = Boolean(data.supplierId);
  const hasPrice = data.unitPrice != null && Number(data.unitPrice) > 0;
  if (hasSupplier && !hasPrice) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Таъминотчи танланса нархни киритинг', path: ['unitPrice'] });
  }
  if (hasPrice && !hasSupplier) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Нарх учун таъминотчини танланг', path: ['supplierId'] });
  }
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
  supplierId: '',
  unitPrice: '',
  currency: 'UZS',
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
  const receipts = data?.receipts || [];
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
              <p className="text-[11px] text-slate-500">Кўрсатилган (UZS)</p>
              <p className="text-sm font-semibold text-slate-900">{formatCurrency(summary.catalogPrice)}</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
              <p className="text-[11px] text-slate-500">Кўрсатилган (USD)</p>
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

          <p className="text-xs text-slate-500">
            Нархни фақат{' '}
            <Link to="/suppliers" className="text-blue-600 underline underline-offset-2" onClick={onClose}>
              Таъминотчилар
            </Link>
            {' '}саҳифасида ўзгартириш мумкин.
          </p>

          <section>
            <h3 className="text-sm font-semibold text-slate-900 mb-2">Таъминотчидан киримлар</h3>
            {receipts.length === 0 ? (
              <p className="text-xs text-slate-500">Ҳали кирим қайд этилмаган.</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 max-h-56 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-slate-50">
                    <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                      <th className="px-3 py-2">Сана</th>
                      <th className="px-3 py-2">Таъминотчи</th>
                      <th className="px-3 py-2">Нарх</th>
                      <th className="px-3 py-2">Миқдор</th>
                      <th className="px-3 py-2">Омбор</th>
                    </tr>
                  </thead>
                  <tbody>
                    {receipts.map((row) => (
                      <tr key={row._id} className="border-t border-slate-100">
                        <td className="px-3 py-2 text-xs text-slate-600 whitespace-nowrap">
                          {row.date ? formatDateTime(row.date) : '—'}
                        </td>
                        <td className="px-3 py-2 text-xs text-slate-800">{row.supplierName || '—'}</td>
                        <td className="px-3 py-2 font-medium">
                          {formatCurrency(row.unitCost, row.currency || 'UZS')}
                          <span className="ml-1 text-[10px] text-slate-400">{row.currency || 'UZS'}</span>
                        </td>
                        <td className="px-3 py-2">
                          {formatNumber(row.quantity)}{unit ? ` ${unit}` : ''}
                        </td>
                        <td className="px-3 py-2 text-xs text-slate-500">{row.warehouse || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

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
                      <th className="px-3 py-2">Омбор / таъминотчи</th>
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
            <h3 className="text-sm font-semibold text-slate-900 mb-2">Нарх ўзгаришлари</h3>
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
                        {h.supplierName ? ` · ${h.supplierName}` : ''}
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
  const { hasRole } = useAuthStore();
  const canManageMaterials = hasRole('admin', 'super_admin', 'storekeeper');
  /** Hard delete (cascade) — admin only. */
  const canDeleteMaterials = hasRole('admin', 'super_admin');
  const canSeePrice = canViewProductPrices(hasRole);
  const canSetCreateSupplierPrice = canSetSupplierPricing(hasRole);
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState('');
  const [editingMaterial, setEditingMaterial] = useState(null);
  const [historyMaterial, setHistoryMaterial] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [lowOnly, setLowOnly] = useState(false);
  const [materialFiles, setMaterialFiles] = useState([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const fileInputRef = useRef(null);
  const isEditing = Boolean(editingMaterial?._id);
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
    queryFn: () => api.get(`/materials?search=${encodeURIComponent(search)}&limit=100`),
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

  const createUnitPrice = watch('unitPrice');
  const createCurrency = watch('currency') || 'UZS';

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers', 'material-create'],
    queryFn: () => api.get('/suppliers?limit=200'),
    select: (r) => r?.data || [],
    enabled: showModal && !isEditing && canSetCreateSupplierPrice,
  });

  useEffect(() => {
    if (!editingMaterial) {
      reset(defaultValues);
      setMaterialFiles([]);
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
      supplierId: '',
      unitPrice: '',
      currency: 'UZS',
    });
    setMaterialFiles(normalizeMaterialFiles(editingMaterial));
  }, [editingMaterial, reset]);

  const uploadMaterialFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setUploadingFiles(true);
    try {
      const uploaded = [];
      for (const file of files) {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('folder', 'materials');
        const res = await api.post('/storage/upload', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        const data = res?.data || res;
        if (!data?.url) throw new Error('Файл URL қайтмади');
        uploaded.push({
          url: data.url,
          name: data.originalName || file.name,
          mimeType: data.mimeType || file.type || '',
          size: data.size || file.size || 0,
        });
      }
      setMaterialFiles((prev) => [...prev, ...uploaded]);
      toast.success(uploaded.length > 1 ? `${uploaded.length} та файл юкланди` : 'Файл юкланди');
    } catch (e) {
      toast.error(e?.message || 'Файл юклашда хато');
    } finally {
      setUploadingFiles(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const removeMaterialFile = (idx) => {
    setMaterialFiles((prev) => prev.filter((_, i) => i !== idx));
  };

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

  const onSubmit = handleSubmit(async (formData) => {
    const payload = { ...formData };
    delete payload.currentCost;
    delete payload.currentCostUSD;
    delete payload.lastPurchasePrice;
    delete payload.lastPurchasePriceUSD;
    delete payload.priceHistory;
    delete payload.priceCurrency;

    const files = materialFiles.map((f) => ({
      url: f.url,
      name: f.name || '',
      mimeType: f.mimeType || '',
      size: Number(f.size) || 0,
    }));
    payload.files = files;
    payload.images = files
      .filter((f) => isImageMime(f.mimeType, f.name))
      .map((f) => f.url);

    if (editingMaterial?._id) {
      delete payload.supplierId;
      delete payload.unitPrice;
      delete payload.currency;
    } else if (!payload.supplierId || !(Number(payload.unitPrice) > 0)) {
      delete payload.supplierId;
      delete payload.unitPrice;
      delete payload.currency;
    }

    await toast.promise(saveMut.mutateAsync(payload), {
      loading: editingMaterial ? 'Материал янгиланмоқда...' : 'Материал сақланмоқда...',
      success: editingMaterial ? 'Материал муваффақиятли янгиланди' : 'Материал муваффақиятли қўшилди',
      error: (e) => e?.message || 'Материални сақлашда хато юз берди',
    });

    qc.invalidateQueries({ queryKey: ['materials'] });
    qc.invalidateQueries({ queryKey: ['notifications'] });
    qc.invalidateQueries({ queryKey: ['notif-count'] });
    qc.invalidateQueries({ queryKey: ['notif-dropdown'] });
    qc.invalidateQueries({ queryKey: ['suppliers'] });
    setShowModal(false);
    setEditingMaterial(null);
    setMaterialFiles([]);
    reset(defaultValues);
  });

  const closeModal = () => {
    setShowModal(false);
    setEditingMaterial(null);
    setMaterialFiles([]);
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
      actions={canManageMaterials ? (
        <Button
          icon={<Plus size={15} />}
          onClick={() => {
            setEditingMaterial(null);
            setMaterialFiles([]);
            reset(defaultValues);
            setShowModal(true);
          }}
        >
          Материал қўшиш
        </Button>
      ) : null}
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
                        <button
                          type="button"
                          title="Нарх тарихини очиш"
                          onClick={() => setHistoryMaterial(item)}
                          className="text-left w-full rounded-lg px-1 py-0.5 -mx-1 hover:bg-violet-50 transition-colors group"
                        >
                          <div className="space-y-0.5">
                            <div>
                              <span className="text-[10px] font-semibold text-slate-400 mr-1">UZS</span>
                              <span className="font-medium text-slate-900 group-hover:text-violet-700 group-hover:underline underline-offset-2">{formatCurrency(catalogUZS)}</span>
                            </div>
                            <div>
                              <span className="text-[10px] font-semibold text-slate-400 mr-1">USD</span>
                              <span className="font-medium text-slate-900 group-hover:text-violet-700 group-hover:underline underline-offset-2">{formatCurrency(catalogUSD, 'USD')}</span>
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
                        </button>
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
          {!isEditing && canSetCreateSupplierPrice && (
            <div className="col-span-2 rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-3">
              <p className="text-sm font-semibold text-slate-800">Биринчи таъминотчи нархи</p>
              <p className="text-xs text-slate-500 -mt-1">
                Ихтиёрий. Қўймасангиз — Омбор киримда таъминотчи танлаб нарх ёзилади. Ҳар таъминотчида алоҳида нарх.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label">Таъминотчи</label>
                  <Combobox
                    value={watch('supplierId') || ''}
                    onChange={(id) => setValue('supplierId', id || '', { shouldValidate: true })}
                    options={suppliers}
                    optionLabel={(s) => s.name}
                    optionSubLabel={(s) => s.phone || ''}
                    placeholder="Кейинроқ (киримда)"
                    searchPlaceholder="Таъминотчи номи..."
                    emptyMessage="Таъминотчи топилмади"
                  />
                  {errors.supplierId && <p className="form-error">{errors.supplierId.message}</p>}
                </div>
                <div>
                  <label className="label">Нарх ({createCurrency === 'USD' ? 'USD' : 'сўм'})</label>
                  <div className="flex gap-2">
                    <SumInput
                      value={createUnitPrice ?? ''}
                      onChange={(raw) => setValue('unitPrice', raw === '' ? '' : raw, { shouldValidate: true })}
                      placeholder="Масалан 12 500"
                      className={`input flex-1 ${errors.unitPrice ? 'border-red-400' : ''}`}
                      decimals={3}
                    />
                    <select {...register('currency')} className="input w-24 shrink-0">
                      <option value="UZS">UZS</option>
                      <option value="USD">USD</option>
                    </select>
                  </div>
                  {errors.unitPrice && <p className="form-error">{errors.unitPrice.message}</p>}
                </div>
              </div>
            </div>
          )}
          {isEditing && canSeePrice && (
            <div className="col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Ҳозирги кўрсаткич:{' '}
              {formatCurrency(Number(editingMaterial?.currentCost) || 0)}
              {' · '}
              {formatCurrency(Number(editingMaterial?.currentCostUSD) || 0, 'USD')}
              {' · '}
              нархни{' '}
              <Link to="/suppliers" className="text-blue-600 underline underline-offset-2">Таъминотчилар</Link>
              {' '}ёки Омбор киримда ўзгартиринг.
            </div>
          )}

          <div className="col-span-2">
            <label className="label">Файллар / расмлар</label>
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  icon={<Paperclip size={14} />}
                  loading={uploadingFiles}
                  onClick={() => fileInputRef.current?.click()}
                >
                  Файл қўшиш
                </Button>
                <span className="text-[11px] text-slate-400">
                  Расм, PDF, Word, Excel (макс. 100MB)
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,.pdf,.doc,.docx,.xls,.xlsx"
                  className="hidden"
                  onChange={(e) => uploadMaterialFiles(e.target.files)}
                />
              </div>
              {materialFiles.length === 0 ? (
                <p className="text-xs text-slate-400">Ҳали файл қўшилмаган</p>
              ) : (
                <ul className="space-y-2">
                  {materialFiles.map((file, idx) => (
                    <li
                      key={`${file.url}-${idx}`}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2"
                    >
                      {isImageMime(file.mimeType, file.name) ? (
                        <img
                          src={file.url}
                          alt={file.name}
                          className="w-10 h-10 rounded object-cover shrink-0 bg-slate-100"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded bg-slate-100 flex items-center justify-center shrink-0">
                          <FileText size={16} className="text-slate-500" />
                        </div>
                      )}
                      <a
                        href={file.url}
                        target="_blank"
                        rel="noreferrer"
                        className="min-w-0 flex-1 text-xs font-medium text-blue-600 hover:underline truncate"
                      >
                        {file.name || 'Файл'}
                      </a>
                      <button
                        type="button"
                        title="Олиб ташлаш"
                        onClick={() => removeMaterialFile(idx)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50"
                      >
                        <X size={14} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </Modal>
    </PageWrapper>
  );
}
