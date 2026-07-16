import { useEffect, useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import {
  Plus, Building2, Phone, Mail, Pencil, Trash2, ChevronDown, ChevronUp,
  Package, X, Save,
} from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { Combobox } from '../../components/common/Combobox';
import { PageSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { formatDate, formatCurrency, formatNumber } from '../../utils/format';
import { useNotify } from '../../hooks/useNotify';
import { useAuthStore } from '../../store/authStore';
import { useConfirm } from '../../hooks/useConfirm';
import { SumInput } from '../../components/common/SumInput';

const defaultValues = {
  name: '', contactPerson: '', phone: '', email: '',
  address: '', inn: '', bankAccount: '', notes: '',
};

export default function Suppliers() {
  const qc = useQueryClient();
  const notify = useNotify();
  const confirm = useConfirm();
  const { hasRole } = useAuthStore();
  // Edit/add/delete: admin or suppliers head only. Storekeepers and others can view.
  const canManage = hasRole('admin', 'super_admin', 'supplier_head');
  // Omborchi can assign materials to a supplier.
  const canAssignMaterials = hasRole('admin', 'super_admin', 'supplier_head', 'storekeeper');
  // Price + min stock: supplier head / admin.
  const canSetPricing = hasRole('admin', 'super_admin', 'supplier_head');

  const [showModal, setShowModal] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [pickMaterialId, setPickMaterialId] = useState('');
  const [pricingDraft, setPricingDraft] = useState({}); // materialId -> { unitPrice, minStock }

  const { data, isLoading } = useQuery({
    queryKey: ['suppliers', search],
    queryFn: () => api.get(`/suppliers?search=${search}&limit=100`),
    select: (r) => r.data,
  });

  const { data: supplierDetail, isLoading: detailLoading } = useQuery({
    queryKey: ['supplier-detail', expandedId],
    queryFn: () => api.get(`/suppliers/${expandedId}`),
    select: (r) => r.data,
    enabled: !!expandedId,
  });

  const { data: allMaterials = [] } = useQuery({
    queryKey: ['materials-for-supplier-assign'],
    queryFn: () => api.get('/materials?limit=500'),
    select: (r) => r?.data || [],
    enabled: canAssignMaterials,
  });

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ defaultValues });

  const assignedMaterials = supplierDetail?.materialsDetailed || [];
  const history = supplierDetail?.deliveryHistory || [];

  useEffect(() => {
    if (!expandedId || !supplierDetail?.materialsDetailed?.length) {
      setPricingDraft({});
      return;
    }
    const next = {};
    for (const m of supplierDetail.materialsDetailed) {
      next[String(m.materialId)] = {
        unitPrice: m.unitPrice ?? 0,
        minStock: m.minStock ?? 0,
      };
    }
    setPricingDraft(next);
  }, [expandedId, supplierDetail]);

  const availableMaterials = useMemo(() => {
    const taken = new Set(assignedMaterials.map((m) => String(m.materialId)));
    return allMaterials.filter((m) => !taken.has(String(m._id)));
  }, [allMaterials, assignedMaterials]);

  const openCreate = () => {
    setEditingSupplier(null);
    reset(defaultValues);
    setShowModal(true);
  };

  const openEdit = (supplier) => {
    setEditingSupplier(supplier);
    reset({
      name: supplier.name || '',
      contactPerson: supplier.contactPerson || '',
      phone: supplier.phone || '',
      email: supplier.email || '',
      address: supplier.address || '',
      inn: supplier.inn || '',
      bankAccount: supplier.bankAccount || '',
      notes: supplier.notes || '',
    });
    setShowModal(true);
  };

  const saveMut = useMutation({
    mutationFn: (payload) => (editingSupplier?._id
      ? api.put(`/suppliers/${editingSupplier._id}`, payload)
      : api.post('/suppliers', payload)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['suppliers'] });
      notify.success(editingSupplier ? 'Таъминотчи янгиланди' : 'Таъминотчи қўшилди');
      setShowModal(false);
    },
    onError: (e) => notify.error(e.message || 'Сақлашда хато юз берди'),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => api.delete(`/suppliers/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['suppliers'] });
      notify.success('Таъминотчи ўчирилди');
    },
    onError: (e) => notify.error(e.message || 'Ўчиришда хато юз берди'),
  });

  const assignMut = useMutation({
    mutationFn: (materialIds) => api.put(`/suppliers/${expandedId}/materials`, { materialIds }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['supplier-detail', expandedId] });
      qc.invalidateQueries({ queryKey: ['suppliers'] });
      qc.invalidateQueries({ queryKey: ['supplier-materials', expandedId] });
      notify.success('Материаллар янгиланди');
      setPickMaterialId('');
    },
    onError: (e) => notify.error(e.message || 'Материални бириктиришда хато'),
  });

  const pricingMut = useMutation({
    mutationFn: ({ materialId, unitPrice, minStock }) => api.put(
      `/suppliers/${expandedId}/materials/${materialId}/pricing`,
      { unitPrice, minStock },
    ),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['supplier-detail', expandedId] });
      qc.invalidateQueries({ queryKey: ['supplier-materials', expandedId] });
      qc.invalidateQueries({ queryKey: ['materials'] });
      const change = res?.data?.priceChange;
      if (change?.changed) {
        notify.success(
          `"${change.materialName}" нархи: ${formatCurrency(change.previousPrice)} → ${formatCurrency(change.newPrice)}`,
        );
      } else {
        notify.success(res?.message || 'Нарх ва мин. қолдиқ сақланди');
      }
    },
    onError: (e) => notify.error(e.message || 'Нархни сақлашда хато'),
  });

  const onSubmit = handleSubmit((formData) => saveMut.mutate(formData));
  const toggleExpand = (id) => setExpandedId((prev) => (prev === id ? null : id));

  const addMaterial = () => {
    if (!pickMaterialId || !expandedId) return;
    const ids = [...assignedMaterials.map((m) => String(m.materialId)), String(pickMaterialId)];
    assignMut.mutate(ids);
  };

  const removeMaterial = async (materialId, name) => {
    const ok = await confirm({
      title: 'Материални олиб ташлаш',
      message: `"${name}" ушбу таъминотчидан олиб ташланади.`,
      confirmText: 'Олиб ташлаш',
      variant: 'danger',
    });
    if (!ok) return;
    const ids = assignedMaterials
      .map((m) => String(m.materialId))
      .filter((id) => id !== String(materialId));
    assignMut.mutate(ids);
  };

  const savePricing = (materialId) => {
    const draft = pricingDraft[String(materialId)] || { unitPrice: 0, minStock: 0 };
    pricingMut.mutate({
      materialId,
      unitPrice: Number(draft.unitPrice) || 0,
      minStock: Number(draft.minStock) || 0,
    });
  };

  return (
    <PageWrapper
      title="Таъминотчилар"
      subtitle="Контрагентлар, материаллар ва етказиб бериш тарихи"
      actions={canManage ? <Button icon={<Plus size={15} />} onClick={openCreate}>Қўшиш</Button> : null}
    >
      <div className="mb-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Номи, алоқа шахси бўйича қидириш..."
          className="input max-w-sm"
        />
      </div>

      {isLoading ? <PageSkeleton filters body="expandable" rows={6} /> : !data?.length ? (
        <EmptyState icon={Building2} title="Таъминотчилар топилмади" />
      ) : (
        <div className="space-y-3">
          {data.map((supplier) => (
            <div key={supplier._id} className="card">
              <div className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center shrink-0">
                      <Building2 size={18} className="text-blue-600" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900">{supplier.name}</p>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1">
                        {supplier.contactPerson && (
                          <span className="text-xs text-slate-500">{supplier.contactPerson}</span>
                        )}
                        {supplier.phone && (
                          <span className="flex items-center gap-1 text-xs text-slate-500">
                            <Phone size={11} />{supplier.phone}
                          </span>
                        )}
                        {supplier.email && (
                          <span className="flex items-center gap-1 text-xs text-slate-500">
                            <Mail size={11} />{supplier.email}
                          </span>
                        )}
                        {supplier.inn && (
                          <span className="text-xs text-slate-400">СТИР: {supplier.inn}</span>
                        )}
                        <span className="text-xs text-slate-400">
                          Материаллар: {supplier.materials?.length || 0}
                        </span>
                      </div>
                      {supplier.address && (
                        <p className="text-xs text-slate-400 mt-1">{supplier.address}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button variant="ghost" size="sm" onClick={() => toggleExpand(supplier._id)}>
                      {expandedId === supplier._id ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      <span className="ml-1">Материаллар</span>
                    </Button>
                    {canManage && (
                      <>
                        <button
                          title="Таҳрирлаш"
                          onClick={() => openEdit(supplier)}
                          className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          title="Ўчириш"
                          onClick={async () => {
                            const ok = await confirm({
                              title: 'Таъминотчини ўчириш',
                              message: `"${supplier.name}" тизимдан бутунлай ўчирилади. Барча боғлиқ маълумотлар сақланади.`,
                              confirmText: 'Ҳа, ўчириш',
                              variant: 'danger',
                            });
                            if (ok) deleteMut.mutate(supplier._id);
                          }}
                          className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                        >
                          <Trash2 size={15} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {expandedId === supplier._id && (
                <div className="border-t border-slate-100 px-4 pb-4 pt-3 space-y-5">
                  <div>
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">
                      Бириктирилган материаллар
                    </p>
                    {detailLoading ? (
                      <p className="text-sm text-slate-400">Юкланмоқда...</p>
                    ) : (
                      <>
                        {canAssignMaterials && (
                          <div className="flex flex-col sm:flex-row gap-2 mb-3">
                            <div className="flex-1 min-w-0">
                              <Combobox
                                value={pickMaterialId}
                                onChange={setPickMaterialId}
                                options={availableMaterials}
                                optionLabel={(m) => m.name}
                                optionSubLabel={(m) => [m.sku, m.brand].filter(Boolean).join(' · ')}
                                placeholder={availableMaterials.length ? 'Материал қўшиш...' : 'Барча материаллар бириктирилган'}
                                searchPlaceholder="Қидириш..."
                                emptyMessage="Материал топилмади"
                                disabled={!availableMaterials.length}
                              />
                            </div>
                            <Button
                              icon={<Plus size={14} />}
                              onClick={addMaterial}
                              disabled={!pickMaterialId}
                              loading={assignMut.isPending}
                            >
                              Қўшиш
                            </Button>
                          </div>
                        )}

                        {!assignedMaterials.length ? (
                          <div className="flex items-center gap-2 text-sm text-slate-400">
                            <Package size={14} />
                            <span>Ҳали материал бириктирилмаган</span>
                          </div>
                        ) : (
                          <div className="overflow-x-auto rounded-xl border border-slate-200">
                            <table className="table text-xs">
                              <thead>
                                <tr>
                                  <th>Материал</th>
                                  <th>Марка</th>
                                  {canSetPricing ? <th>Бирлик нархи</th> : <th>Нарх</th>}
                                  {canSetPricing ? <th>Мин. қолдиқ</th> : <th>Мин. қолдиқ</th>}
                                  {(canSetPricing || canAssignMaterials) && <th />}
                                </tr>
                              </thead>
                              <tbody>
                                {assignedMaterials.map((m) => {
                                  const id = String(m.materialId);
                                  const draft = pricingDraft[id] || { unitPrice: m.unitPrice, minStock: m.minStock };
                                  return (
                                    <tr key={id}>
                                      <td className="font-medium">
                                        {m.name}
                                        {m.sku ? <span className="text-slate-400 ml-1">({m.sku})</span> : null}
                                      </td>
                                      <td className="text-slate-500">{m.brand || '—'}</td>
                                      {canSetPricing ? (
                                        <>
                                          <td className="min-w-[140px]">
                                            <SumInput
                                              value={draft.unitPrice ?? ''}
                                              onChange={(raw) => setPricingDraft((prev) => ({
                                                ...prev,
                                                [id]: { ...draft, unitPrice: raw === '' ? '' : raw },
                                              }))}
                                              placeholder="0"
                                              className="input text-xs py-1.5"
                                            />
                                            {m.priceChanged && m.previousPrice != null && (
                                              <p className="text-[10px] text-amber-700 mt-1 font-medium">
                                                Ўзгарди: {formatCurrency(m.previousPrice)} → {formatCurrency(m.unitPrice || 0)}
                                              </p>
                                            )}
                                          </td>
                                          <td className="min-w-[100px]">
                                            <input
                                              type="number"
                                              min="0"
                                              className="input text-xs py-1.5"
                                              value={draft.minStock ?? ''}
                                              onChange={(e) => setPricingDraft((prev) => ({
                                                ...prev,
                                                [id]: { ...draft, minStock: e.target.value },
                                              }))}
                                            />
                                          </td>
                                        </>
                                      ) : (
                                        <>
                                          <td>
                                            <span>{formatCurrency(m.unitPrice || 0)}</span>
                                            {m.priceChanged && m.previousPrice != null && (
                                              <p className="text-[10px] text-amber-700 mt-0.5 font-medium">
                                                Олдинги: {formatCurrency(m.previousPrice)}
                                              </p>
                                            )}
                                          </td>
                                          <td>{formatNumber(m.minStock ?? 0)}</td>
                                        </>
                                      )}
                                      {(canSetPricing || canAssignMaterials) && (
                                        <td className="text-right whitespace-nowrap">
                                          {canSetPricing && (
                                            <button
                                              type="button"
                                              title="Нархни сақлаш"
                                              onClick={() => savePricing(m.materialId)}
                                              disabled={pricingMut.isPending}
                                              className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 inline-flex"
                                            >
                                              <Save size={14} />
                                            </button>
                                          )}
                                          {canAssignMaterials && (
                                            <button
                                              type="button"
                                              title="Олиб ташлаш"
                                              onClick={() => removeMaterial(m.materialId, m.name)}
                                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 inline-flex"
                                            >
                                              <X size={14} />
                                            </button>
                                          )}
                                        </td>
                                      )}
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                        {canSetPricing && (
                          <p className="text-[11px] text-slate-400 mt-2">
                            Нарх ва мин. қолдиқни киритиб сақланг — омборчи киримда шу нарх ишлатилади ва материалда сақланади.
                          </p>
                        )}
                      </>
                    )}
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">
                      Етказиб бериш тарихи
                    </p>
                    {detailLoading ? (
                      <p className="text-sm text-slate-400">Юкланмоқда...</p>
                    ) : !history?.length ? (
                      <div className="flex items-center gap-2 text-sm text-slate-400">
                        <Package size={14} />
                        <span>Бу таъминотчидан ҳали етказиб бериш йўқ</span>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="table text-xs">
                          <thead>
                            <tr>
                              {['Сана', 'Материал', 'Миқдор', 'Нарх', 'Сумма', 'Омбор'].map((h) => <th key={h}>{h}</th>)}
                            </tr>
                          </thead>
                          <tbody>
                            {history.map((h) => (
                              <tr key={h._id}>
                                <td className="text-slate-500">{formatDate(h.createdAt)}</td>
                                <td className="font-medium">{h.materialSnapshot?.name || h.materialId?.name || '—'}</td>
                                <td>{h.quantity} {h.materialSnapshot?.unit || h.materialId?.unit || ''}</td>
                                <td>{formatCurrency(h.unitCost)}</td>
                                <td className="font-medium">{formatCurrency(h.totalCost)}</td>
                                <td className="text-slate-500">{h.warehouseId?.name || '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editingSupplier ? 'Таъминотчини таҳрирлаш' : 'Янги таъминотчи'}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setShowModal(false)}>Бекор қилиш</Button>
            <Button loading={isSubmitting || saveMut.isPending} onClick={onSubmit}>Сақлаш</Button>
          </>
        )}
      >
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="label">Компания номи *</label>
            <input
              {...register('name', { required: 'Мажбурий майдон' })}
              className={`input ${errors.name ? 'border-red-400' : ''}`}
              placeholder="ООО Beton Trade"
            />
            {errors.name && <p className="form-error">{errors.name.message}</p>}
          </div>
          <div>
            <label className="label">Алоқа шахси</label>
            <input {...register('contactPerson')} className="input" placeholder="Акрам Турдиев" />
          </div>
          <div>
            <label className="label">Телефон</label>
            <input {...register('phone')} className="input" placeholder="+998 90 000 00 00" />
          </div>
          <div>
            <label className="label">Электрон почта</label>
            <input {...register('email')} type="email" className="input" placeholder="info@supplier.uz" />
          </div>
          <div>
            <label className="label">СТИР / ИНН</label>
            <input {...register('inn')} className="input" placeholder="123456789" />
          </div>
          <div className="col-span-2">
            <label className="label">Манзил</label>
            <input {...register('address')} className="input" placeholder="Тошкент ш., Чиланзар тумани..." />
          </div>
          <div className="col-span-2">
            <label className="label">Ҳисоб рақами</label>
            <input {...register('bankAccount')} className="input" placeholder="20208000..." />
          </div>
          <div className="col-span-2">
            <label className="label">Изоҳ</label>
            <textarea {...register('notes')} className="input" rows={2} placeholder="Қўшимча маълумот" />
          </div>
        </div>
      </Modal>
    </PageWrapper>
  );
}
