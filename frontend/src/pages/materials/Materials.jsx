import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { Plus, Package, AlertTriangle, Pencil, QrCode, Printer } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { LoadingOverlay } from '../../components/common/Spinner';
import { TableCardSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { formatCurrency, formatNumber } from '../../utils/format';
import { useAuthStore } from '../../store/authStore';
import { SumInput } from '../../components/common/SumInput';
import { useLabelPrint } from '../../components/common/LabelPrint';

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
};

const isLowStock = (m) => Number(m.currentStock) <= Number(m.minStock || 0);

export default function Materials() {
  const qc = useQueryClient();
  const { hasRole } = useAuthStore();
  const canManageMaterials = hasRole('admin', 'super_admin', 'storekeeper');
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState('');
  const [editingMaterial, setEditingMaterial] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [lowOnly, setLowOnly] = useState(false);
  const { printLabels, labelPrinterNode } = useLabelPrint();
  const tableHeaders = canManageMaterials
    ? ['Материал', 'SKU', 'Категория', 'Ўлчов', 'Ишлаб чиқарувчи', 'Марка', 'Жойлашув', 'Қолдиқ', 'Мин. захира', 'Нарх', 'Жами', 'Амал']
    : ['Материал', 'SKU', 'Категория', 'Ўлчов', 'Ишлаб чиқарувчи', 'Марка', 'Жойлашув', 'Қолдиқ', 'Мин. захира', 'Нарх', 'Жами'];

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
    });
  }, [editingMaterial, reset]);

  const saveMut = useMutation({
    mutationFn: (payload) => {
      if (editingMaterial?._id) return api.put(`/materials/${editingMaterial._id}`, payload);
      return api.post('/materials', payload);
    },
  });

  const onSubmit = handleSubmit(async (formData) => {
    await toast.promise(saveMut.mutateAsync(formData), {
      loading: editingMaterial ? 'Материал янгиланмоқда...' : 'Материал сақланмоқда...',
      success: editingMaterial ? 'Материал муваффақиятли янгиланди' : 'Материал муваффақиятли қўшилди',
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
  const visibleRows = lowOnly ? rows.filter(isLowStock) : rows;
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
        {canManageMaterials && selected.size > 0 && (
          <Button variant="secondary" size="sm" icon={<Printer size={14} />} onClick={printSelected}>
            Yorliq chop etish ({selected.size})
          </Button>
        )}
      </div>
      {labelPrinterNode}

      {isLoading ? <TableCardSkeleton rows={6} cols={6} /> : !data?.length ? (
        <EmptyState
          icon={Package}
          title="Материаллар топилмади"
          action={canManageMaterials ? <Button size="sm" onClick={() => setShowModal(true)}>Қўшиш</Button> : null}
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
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((item) => {
                const isLow = isLowStock(item);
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
                    <td className="text-xs">{formatCurrency(item.currentCost)}</td>
                    <td className="text-xs font-medium">{formatCurrency(item.currentStock * item.currentCost)}</td>
                    {canManageMaterials && (
                      <td>
                        <div className="flex items-center gap-0.5">
                          <button title="QR yorliq chop etish"
                            onClick={() => printLabels([materialLabel(item)])}
                            className="p-2 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 transition-colors">
                            <QrCode size={15} />
                          </button>
                          <button title="Таҳрирлаш"
                            onClick={() => { setEditingMaterial(item); setShowModal(true); }}
                            className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors">
                            <Pencil size={15} />
                          </button>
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
            <label className="label">Бошланғич нарх</label>
            <SumInput
              value={watch('currentCost') ?? ''}
              onChange={(raw) => setValue('currentCost', raw === '' ? undefined : raw, { shouldValidate: true })}
              placeholder="65 000"
              className="input"
            />
          </div>
        </div>
      </Modal>
    </PageWrapper>
  );
}
