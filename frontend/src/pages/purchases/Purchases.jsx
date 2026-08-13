import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Plus, FileText, Trash2, CheckCircle, XCircle, PackageCheck,
  ChevronDown, ChevronUp, AlertCircle,
} from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { PageSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { formatDate, formatCurrency } from '../../utils/format';
import { omitEmptyObjectIds } from '../../utils/objectIds';
import { useNotify } from '../../hooks/useNotify';
import { useAuthStore } from '../../store/authStore';
import { useConfirm } from '../../hooks/useConfirm';
import { SumInput } from '../../components/common/SumInput';

const STATUS_LABELS = {
  draft: { label: 'Қоралама', cls: 'badge-gray' },
  confirmed: { label: 'Тасдиқланган', cls: 'badge-blue' },
  received: { label: 'Қабул қилинган', cls: 'badge-green' },
  cancelled: { label: 'Бекор қилинган', cls: 'badge-red' },
};

const TYPE_LABELS = {
  order: 'Таъминотчига буюртма',
  receipt: 'Кирим',
};

const purchaseItemSchema = z.object({
  materialId: z.string().min(1, 'Материални танланг'),
  name: z.string().optional(),
  sku: z.string().optional(),
  unit: z.string().min(1, 'Ўлчов бирлигини киритинг'),
  category: z.string().optional(),
  quantity: z.union([z.string(), z.number()]),
  unitPrice: z.union([z.string(), z.number()]).optional(),
  batchNumber: z.string().optional(),
}).superRefine((item, ctx) => {
  const qty = Number(item.quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    ctx.addIssue({ code: 'custom', message: 'Миқдор 0 дан катта бўлиши керак', path: ['quantity'] });
  }
  const price = Number(item.unitPrice);
  if (!Number.isFinite(price) || price <= 0) {
    ctx.addIssue({ code: 'custom', message: 'Нархни киритинг (0 дан катта)', path: ['unitPrice'] });
  }
});

const purchaseFormSchema = z.object({
  supplierId: z.string().optional(),
  supplierName: z.string().optional(),
  warehouseId: z.string().optional(),
  date: z.string().min(1, 'Санани киритинг'),
  invoiceNumber: z.string().optional(),
  notes: z.string().optional(),
  items: z.array(purchaseItemSchema).min(1, 'Камида бир позиция қўшинг'),
}).superRefine((data, ctx) => {
  if (!data.supplierId && !data.supplierName?.trim()) {
    ctx.addIssue({
      code: 'custom',
      message: 'Таъминотчини танланг ёки номини киритинг',
      path: ['supplierId'],
    });
  }
});

export default function Purchases() {
  const qc = useQueryClient();
  const notify = useNotify();
  const confirm = useConfirm();
  const { hasRole } = useAuthStore();
  const canManage = hasRole('admin', 'super_admin', 'storekeeper');

  const [showModal, setShowModal] = useState(false);
  const [docType, setDocType] = useState('receipt');
  const [expandedId, setExpandedId] = useState(null);
  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['purchases', filterType, filterStatus],
    queryFn: () => api.get(`/purchases?limit=50${filterType ? `&type=${filterType}` : ''}${filterStatus ? `&status=${filterStatus}` : ''}`),
    select: r => r.data,
  });

  const { data: refData } = useQuery({
    queryKey: ['warehouse-reference-data'],
    queryFn: () => api.get('/warehouses/reference-data'),
    select: r => r.data,
  });

  const { data: suppliers } = useQuery({
    queryKey: ['suppliers'],
    queryFn: () => api.get('/suppliers?limit=200'),
    select: r => r.data,
  });

  const { data: expandedDoc, isLoading: expandedLoading } = useQuery({
    queryKey: ['purchase-detail', expandedId],
    queryFn: () => api.get(`/purchases/${expandedId}`),
    select: r => r.data,
    enabled: !!expandedId,
  });

  const materials = refData?.materials || [];
  const warehouses = refData?.warehouses || [];

  const { register, handleSubmit, control, watch, reset, setValue, setError, formState: { isSubmitting, errors } } = useForm({
    resolver: zodResolver(purchaseFormSchema),
    defaultValues: {
      supplierId: '',
      supplierName: '',
      warehouseId: '',
      date: new Date().toISOString().slice(0, 10),
      invoiceNumber: '',
      notes: '',
      items: [{ materialId: '', name: '', sku: '', unit: '', category: '', quantity: '', unitPrice: '', batchNumber: '' }],
    },
  });

  const { fields, append, remove } = useFieldArray({ control, name: 'items' });

  const watchedItems = watch('items');

  const totalAmount = watchedItems.reduce((sum, item) => {
    const qty = parseFloat(item.quantity) || 0;
    const price = parseFloat(item.unitPrice) || 0;
    return sum + qty * price;
  }, 0);

  const handleMaterialChange = (index, materialId) => {
    const mat = materials.find(m => m._id === materialId);
    if (mat) {
      setValue(`items.${index}.name`, mat.name);
      setValue(`items.${index}.sku`, mat.sku || '');
      setValue(`items.${index}.unit`, mat.unit || '');
      setValue(`items.${index}.category`, mat.category || '');
      const prefill = Number(mat.lastPurchasePrice || mat.currentCost || 0);
      if (prefill > 0) {
        setValue(`items.${index}.unitPrice`, prefill);
      }
    }
  };

  const createMut = useMutation({
    mutationFn: payload => api.post('/purchases', payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['purchases'] });
      notify.success('Ҳужжат яратилди');
      setShowModal(false);
      reset();
    },
    onError: e => notify.error(e.message || 'Яратишда хато юз берди'),
  });

  const confirmMut = useMutation({
    mutationFn: id => api.post(`/purchases/${id}/confirm`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['purchases'] }); qc.invalidateQueries({ queryKey: ['purchase-detail', expandedId] }); notify.success('Ҳужжат тасдиқланди'); },
    onError: e => notify.error(e.message || 'Хато юз берди'),
  });

  const receiveMut = useMutation({
    mutationFn: id => api.post(`/purchases/${id}/receive`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['purchases'] });
      qc.invalidateQueries({ queryKey: ['purchase-detail', expandedId] });
      qc.invalidateQueries({ queryKey: ['materials'] });
      qc.invalidateQueries({ queryKey: ['warehouses'] });
      qc.invalidateQueries({ queryKey: ['warehouse-stock'] });
      notify.success('Кирим ўтказилди — товар омборга қабул қилинди');
    },
    onError: e => notify.error(e.message || 'Ўтказишда хато юз берди'),
  });

  const cancelMut = useMutation({
    mutationFn: id => api.post(`/purchases/${id}/cancel`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['purchases'] }); qc.invalidateQueries({ queryKey: ['purchase-detail', expandedId] }); notify.success('Ҳужжат бекор қилинди'); },
    onError: e => notify.error(e.message || 'Хато юз берди'),
  });

  const onSubmit = handleSubmit((formData) => {
    if (docType === 'receipt' && !formData.warehouseId) {
      setError('warehouseId', { message: 'Кирим учун омборни танланг' });
      return;
    }
    const payload = omitEmptyObjectIds({
      ...formData,
      type: docType,
      items: formData.items.map(item => ({
        ...item,
        quantity: parseFloat(item.quantity) || 0,
        unitPrice: parseFloat(item.unitPrice) || 0,
      })),
    }, ['supplierId', 'warehouseId', 'responsibleId']);
    createMut.mutate(payload);
  });

  const openCreate = (type) => {
    setDocType(type);
    reset({
      supplierId: '', supplierName: '', warehouseId: '',
      date: new Date().toISOString().slice(0, 10),
      invoiceNumber: '', notes: '',
      items: [{ materialId: '', name: '', sku: '', unit: '', category: '', quantity: '', unitPrice: '', batchNumber: '' }],
    });
    setShowModal(true);
  };

  const toggleExpand = id => setExpandedId(prev => prev === id ? null : id);

  return (
    <PageWrapper
      title="Харидлар"
      subtitle="Таъминотчиларга буюртмалар ва материалларнинг кириши"
      actions={canManage ? (
        <div className="flex gap-2">
          <Button variant="secondary" icon={<FileText size={15} />} onClick={() => openCreate('order')}>Буюртма</Button>
          <Button icon={<Plus size={15} />} onClick={() => openCreate('receipt')}>Кирим</Button>
        </div>
      ) : null}
    >
      <div className="flex flex-wrap gap-3 mb-4">
        <select value={filterType} onChange={e => setFilterType(e.target.value)} className="input w-auto">
          <option value="">Барча турлар</option>
          <option value="order">Буюртмалар</option>
          <option value="receipt">Киримлар</option>
        </select>
        <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className="input w-auto">
          <option value="">Барча ҳолатлар</option>
          <option value="draft">Қоралама</option>
          <option value="confirmed">Тасдиқланган</option>
          <option value="received">Қабул қилинган</option>
          <option value="cancelled">Бекор қилинган</option>
        </select>
      </div>

      {isLoading ? <PageSkeleton filters body="expandable" rows={6} /> : !data?.length ? (
        <EmptyState
          icon={FileText}
          title="Ҳужжатлар топилмади"
        />
      ) : (
        <div className="space-y-3">
          {data.map(doc => {
            const st = STATUS_LABELS[doc.status] || { label: doc.status, cls: 'badge-gray' };
            const isExpanded = expandedId === doc._id;
            return (
              <div key={doc._id} className="card">
                <div
                  className="p-4 cursor-pointer hover:bg-slate-50 rounded-xl transition-colors"
                  onClick={() => toggleExpand(doc._id)}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center shrink-0">
                        <FileText size={18} className="text-indigo-600" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-slate-900 font-mono">{doc.number}</p>
                          <span className={`badge ${st.cls}`}>{st.label}</span>
                          <span className="badge badge-gray">{TYPE_LABELS[doc.type]}</span>
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1">
                          <span className="text-xs text-slate-500">{doc.supplierName || doc.supplierId?.name || 'Таъминотчи кўрсатилмаган'}</span>
                          <span className="text-xs text-slate-400">{doc.warehouseId?.name || 'Омбор кўрсатилмаган'}</span>
                          <span className="text-xs text-slate-400">{formatDate(doc.date)}</span>
                        </div>
                        <p className="text-xs font-semibold text-slate-700 mt-1">
                          {doc.items?.length || 0} позиция • {formatCurrency(doc.totalAmount)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {canManage && doc.status === 'draft' && (
                        <Button size="sm" variant="secondary" icon={<CheckCircle size={13} />}
                          onClick={e => { e.stopPropagation(); confirmMut.mutate(doc._id); }}
                          loading={confirmMut.isPending}>
                          Тасдиқ.
                        </Button>
                      )}
                      {canManage && doc.status === 'confirmed' && (
                        <Button size="sm" icon={<PackageCheck size={13} />}
                          onClick={async e => { e.stopPropagation(); const ok = await confirm({ title: 'Киримни ўтказиш', message: 'Материаллар омборга қабул қилинади ва қолдиқлар янгиланади. Бу амални қайтариб бўлмайди.', confirmText: 'Ҳа, ўтказиш', variant: 'warning' }); if (ok) receiveMut.mutate(doc._id); }}
                          loading={receiveMut.isPending}>
                          Ўтказиш
                        </Button>
                      )}
                      {canManage && (doc.status === 'draft' || doc.status === 'confirmed') && (
                        <Button size="sm" variant="ghost" icon={<XCircle size={13} />}
                          onClick={async e => { e.stopPropagation(); const ok = await confirm({ title: 'Ҳужжатни бекор қилиш', message: `"${doc.number}" ҳужжати бекор қилинади. Бу амални қайтариб бўлмайди.`, confirmText: 'Ҳа, бекор қилиш', variant: 'danger' }); if (ok) cancelMut.mutate(doc._id); }}>
                          Бекор
                        </Button>
                      )}
                      {isExpanded ? <ChevronUp size={16} className="text-slate-400 ml-1" /> : <ChevronDown size={16} className="text-slate-400 ml-1" />}
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-slate-100 px-4 pb-4 pt-3">
                    {expandedLoading ? (
                      <p className="text-sm text-slate-400">Юкланмоқда...</p>
                    ) : expandedDoc ? (
                      <>
                        {expandedDoc.invoiceNumber && (
                          <p className="text-xs text-slate-500 mb-2">Накладной №: <span className="font-medium">{expandedDoc.invoiceNumber}</span></p>
                        )}
                        {expandedDoc.notes && (
                          <p className="text-xs text-slate-500 mb-3 italic">{expandedDoc.notes}</p>
                        )}
                        <div className="overflow-x-auto">
                          <table className="table text-xs">
                            <thead>
                              <tr>
                                {['Материал', 'Миқдор', 'Ўлчов', 'Нарх', 'Сумма', 'Партия'].map(h => <th key={h}>{h}</th>)}
                              </tr>
                            </thead>
                            <tbody>
                              {expandedDoc.items?.map((item, i) => (
                                <tr key={i}>
                                  <td className="font-medium">{item.name || item.materialId?.name || '—'}</td>
                                  <td>{item.quantity}</td>
                                  <td className="text-slate-500">{item.unit}</td>
                                  <td>{formatCurrency(item.unitPrice)}</td>
                                  <td className="font-semibold">{formatCurrency(item.totalPrice)}</td>
                                  <td className="text-slate-400">{item.batchNumber || '—'}</td>
                                </tr>
                              ))}
                            </tbody>
                            <tfoot>
                              <tr>
                                <td colSpan={4} className="text-right font-semibold text-slate-700">Жами:</td>
                                <td className="font-bold text-slate-900">{formatCurrency(expandedDoc.totalAmount)}</td>
                                <td />
                              </tr>
                            </tfoot>
                          </table>
                        </div>
                      </>
                    ) : null}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={docType === 'order' ? 'Таъминотчига янги буюртма' : 'Янги кирим'}
        size="xl"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setShowModal(false)}>Бекор қилиш</Button>
            <Button loading={isSubmitting || createMut.isPending} onClick={onSubmit}>Яратиш</Button>
          </>
        )}
      >
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="label">Таъминотчи</label>
              <select {...register('supplierId')} className={`input ${errors.supplierId ? 'border-red-400' : ''}`}>
                <option value="">Таъминотчини танланг</option>
                {(suppliers || []).map(s => (
                  <option key={s._id} value={s._id}>{s.name}</option>
                ))}
              </select>
              {errors.supplierId && <p className="form-error">{errors.supplierId.message}</p>}
            </div>
            <div>
              <label className="label">Ёки таъминотчи номини киритинг</label>
              <input {...register('supplierName')} className="input" placeholder="ООО Beton Trade" />
            </div>
            <div>
              <label className="label">Омбор {docType === 'receipt' ? '*' : ''}</label>
              <select {...register('warehouseId')} className={`input ${errors.warehouseId ? 'border-red-400' : ''}`}>
                <option value="">Омборни танланг</option>
                {warehouses.map(w => (
                  <option key={w._id} value={w._id}>{w.name}</option>
                ))}
              </select>
              {errors.warehouseId && <p className="form-error">{errors.warehouseId.message}</p>}
            </div>
            <div>
              <label className="label">Сана</label>
              <input {...register('date')} type="date" className="input" />
            </div>
            <div>
              <label className="label">Накладной №</label>
              <input {...register('invoiceNumber')} className="input" placeholder="INV-2026-001" />
            </div>
            <div>
              <label className="label">Изоҳ</label>
              <input {...register('notes')} className="input" placeholder="Ихтиёрий" />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-semibold text-slate-700">Позициялар</p>
              <Button
                size="sm"
                variant="secondary"
                icon={<Plus size={13} />}
                onClick={() => append({ materialId: '', name: '', sku: '', unit: '', category: '', quantity: '', unitPrice: '', batchNumber: '' })}
              >
                Қўшиш
              </Button>
            </div>

            {fields.length === 0 && (
              <div className="flex items-center gap-2 p-3 bg-amber-50 rounded-lg text-amber-700 text-sm">
                <AlertCircle size={15} />
                <span>Камида бир позиция қўшинг</span>
              </div>
            )}

            {errors.items?.message && (
              <p className="form-error mb-2">{errors.items.message}</p>
            )}

            <div className="space-y-3">
              {fields.map((field, index) => {
                const itemErrors = errors.items?.[index];
                const qty = parseFloat(watchedItems[index]?.quantity) || 0;
                const price = parseFloat(watchedItems[index]?.unitPrice) || 0;
                const rowTotal = qty * price;
                return (
                  <div key={field.id} className="border border-slate-200 rounded-xl p-3 bg-slate-50">
                    <div className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end">
                      <div className="md:col-span-2">
                        <label className="label text-xs">Материал</label>
                        <select
                          {...register(`items.${index}.materialId`)}
                          className={`input text-sm ${itemErrors?.materialId ? 'border-red-400' : ''}`}
                          onChange={e => { register(`items.${index}.materialId`).onChange(e); handleMaterialChange(index, e.target.value); }}
                        >
                          <option value="">Танланг</option>
                          {materials.map(m => (
                            <option key={m._id} value={m._id}>{m.name} {m.sku ? `(${m.sku})` : ''}</option>
                          ))}
                        </select>
                        {itemErrors?.materialId && <p className="form-error text-xs mt-1">{itemErrors.materialId.message}</p>}
                      </div>
                      <div>
                        <label className="label text-xs">Миқдор</label>
                        <input {...register(`items.${index}.quantity`)} type="number" min="0" step="0.001" className={`input text-sm ${itemErrors?.quantity ? 'border-red-400' : ''}`} placeholder="0" />
                        {itemErrors?.quantity && <p className="form-error text-xs mt-1">{itemErrors.quantity.message}</p>}
                      </div>
                      <div>
                        <label className="label text-xs">Ўлч. ({watchedItems[index]?.unit || '—'})</label>
                        <input {...register(`items.${index}.unit`)} className={`input text-sm ${itemErrors?.unit ? 'border-red-400' : ''}`} placeholder="дона" />
                        {itemErrors?.unit && <p className="form-error text-xs mt-1">{itemErrors.unit.message}</p>}
                      </div>
                      <div>
                        <label className="label text-xs">Нарх *</label>
                        <SumInput
                          value={watch(`items.${index}.unitPrice`) ?? ''}
                          onChange={(raw) => setValue(`items.${index}.unitPrice`, raw === '' ? '' : raw, { shouldValidate: true })}
                          placeholder="0"
                          className={`input text-sm ${itemErrors?.unitPrice ? 'border-red-400' : ''}`}
                         decimals={3} />
                        {itemErrors?.unitPrice && <p className="form-error text-xs mt-1">{itemErrors.unitPrice.message}</p>}
                      </div>
                      <div className="flex items-end gap-2">
                        <div className="flex-1">
                          <label className="label text-xs">Сумма</label>
                          <p className="input bg-slate-100 text-sm font-semibold text-slate-700">{formatCurrency(rowTotal)}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => remove(index)}
                          className="mb-0.5 p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                    <div className="mt-2">
                      <label className="label text-xs">Партия</label>
                      <input {...register(`items.${index}.batchNumber`)} className="input text-sm" placeholder="BATCH-001 (ихтиёрий)" />
                    </div>
                  </div>
                );
              })}
            </div>

            {fields.length > 0 && (
              <div className="flex justify-end mt-3">
                <div className="bg-slate-800 text-white px-4 py-2 rounded-xl text-sm font-semibold">
                  Жами: {formatCurrency(totalAmount)}
                </div>
              </div>
            )}
          </div>
        </div>
      </Modal>
    </PageWrapper>
  );
}
