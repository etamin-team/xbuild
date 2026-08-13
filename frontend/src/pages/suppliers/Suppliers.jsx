import { useEffect, useMemo, useState, useDeferredValue } from 'react';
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
  // Нарх — admin / supplier_head / storekeeper / accountant on Таъминотчилар.
  const canSetPricing = hasRole('admin', 'super_admin', 'supplier_head', 'storekeeper', 'accountant');

  const [showModal, setShowModal] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [pickMaterialId, setPickMaterialId] = useState('');
  const [pickedMaterial, setPickedMaterial] = useState(null);
  const [assignMaterialQuery, setAssignMaterialQuery] = useState('');
  const deferredAssignMaterialQuery = useDeferredValue(assignMaterialQuery);
  const [addUnitPrice, setAddUnitPrice] = useState('');
  const [addCurrency, setAddCurrency] = useState('UZS');
  const [addMinStock, setAddMinStock] = useState('');
  const [pricingDraft, setPricingDraft] = useState({}); // materialId -> { unitPrice, minStock, currency }
  const [pickEquipmentId, setPickEquipmentId] = useState('');
  const [addEqUnitPrice, setAddEqUnitPrice] = useState('');
  const [addEqCurrency, setAddEqCurrency] = useState('UZS');
  const [eqPricingDraft, setEqPricingDraft] = useState({});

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
    queryKey: ['materials-for-supplier-assign', deferredAssignMaterialQuery],
    queryFn: () => api.get(`/materials?search=${encodeURIComponent(deferredAssignMaterialQuery)}&limit=100`),
    select: (r) => r?.data || [],
    enabled: canAssignMaterials,
    placeholderData: (prev) => prev,
  });

  const { data: allEquipment = [] } = useQuery({
    queryKey: ['equipment-for-supplier-assign'],
    queryFn: () => api.get('/equipment?limit=500'),
    select: (r) => r?.data || [],
    enabled: canAssignMaterials,
  });

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ defaultValues });

  const assignedMaterials = supplierDetail?.materialsDetailed || [];
  const assignedEquipment = supplierDetail?.equipmentDetailed || [];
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
        currency: m.currency === 'USD' ? 'USD' : 'UZS',
      };
    }
    setPricingDraft(next);
  }, [expandedId, supplierDetail]);

  useEffect(() => {
    if (!expandedId || !supplierDetail?.equipmentDetailed?.length) {
      setEqPricingDraft({});
      return;
    }
    const next = {};
    for (const e of supplierDetail.equipmentDetailed) {
      next[String(e.equipmentId)] = {
        unitPrice: e.unitPrice ?? 0,
        currency: e.currency === 'USD' ? 'USD' : 'UZS',
      };
    }
    setEqPricingDraft(next);
  }, [expandedId, supplierDetail]);

  const availableMaterials = useMemo(() => {
    const taken = new Set(assignedMaterials.map((m) => String(m.materialId)));
    const list = allMaterials.filter((m) => !taken.has(String(m._id)));
    if (
      pickMaterialId
      && pickedMaterial
      && String(pickedMaterial._id) === String(pickMaterialId)
      && !taken.has(String(pickMaterialId))
      && !list.some((m) => String(m._id) === String(pickMaterialId))
    ) {
      return [pickedMaterial, ...list];
    }
    return list;
  }, [allMaterials, assignedMaterials, pickMaterialId, pickedMaterial]);

  const availableEquipment = useMemo(() => {
    const taken = new Set(assignedEquipment.map((e) => String(e.equipmentId)));
    return allEquipment.filter((e) => !taken.has(String(e._id)));
  }, [allEquipment, assignedEquipment]);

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
    mutationFn: ({ materialIds, prices }) => api.put(`/suppliers/${expandedId}/materials`, {
      materialIds,
      ...(prices ? { prices } : {}),
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['supplier-detail', expandedId] });
      qc.invalidateQueries({ queryKey: ['suppliers'] });
      qc.invalidateQueries({ queryKey: ['supplier-materials', expandedId] });
      qc.invalidateQueries({ queryKey: ['materials'] });
      notify.success('Материаллар янгиланди');
      setPickMaterialId('');
      setPickedMaterial(null);
      setAssignMaterialQuery('');
      setAddUnitPrice('');
      setAddCurrency('UZS');
      setAddMinStock('');
    },
    onError: (e) => notify.error(e.message || 'Материални бириктиришда хато'),
  });

  const pricingMut = useMutation({
    mutationFn: ({ materialId, unitPrice, minStock, currency }) => api.put(
      `/suppliers/${expandedId}/materials/${materialId}/pricing`,
      { unitPrice, minStock, currency },
    ),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['supplier-detail', expandedId] });
      qc.invalidateQueries({ queryKey: ['supplier-materials', expandedId] });
      qc.invalidateQueries({ queryKey: ['materials'] });
      const change = res?.data?.priceChange;
      if (change?.changed) {
        notify.success(
          `"${change.materialName}" нархи: ${formatCurrency(change.previousPrice, change.currency || 'UZS')} → ${formatCurrency(change.newPrice, change.currency || 'UZS')}`,
        );
      } else {
        notify.success(res?.message || 'Нарх ва мин. қолдиқ сақланди');
      }
    },
    onError: (e) => notify.error(e.message || 'Нархни сақлашда хато'),
  });

  const assignEqMut = useMutation({
    mutationFn: (equipmentIds) => api.put(`/suppliers/${expandedId}/equipment`, { equipmentIds }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['supplier-detail', expandedId] });
      qc.invalidateQueries({ queryKey: ['suppliers'] });
      notify.success('Ускуналар янгиланди');
      setPickEquipmentId('');
      setAddEqUnitPrice('');
      setAddEqCurrency('UZS');
    },
    onError: (e) => notify.error(e.message || 'Ускунани бириктиришда хато'),
  });

  const eqPricingMut = useMutation({
    mutationFn: ({ equipmentId, unitPrice, currency }) => api.put(
      `/suppliers/${expandedId}/equipment/${equipmentId}/pricing`,
      { unitPrice, currency },
    ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['supplier-detail', expandedId] });
      notify.success('Ускуна нархи сақланди');
    },
    onError: (e) => notify.error(e.message || 'Нархни сақлашда хато'),
  });

  const onSubmit = handleSubmit((formData) => saveMut.mutate(formData));
  const toggleExpand = (id) => {
    setExpandedId((prev) => (prev === id ? null : id));
    setPickMaterialId('');
    setPickedMaterial(null);
    setAssignMaterialQuery('');
    setAddUnitPrice('');
    setAddCurrency('UZS');
    setAddMinStock('');
    setPickEquipmentId('');
    setAddEqUnitPrice('');
    setAddEqCurrency('UZS');
  };

  const addMaterial = async () => {
    if (!pickMaterialId || !expandedId) return;
    const priceNum = Number(addUnitPrice);
    const hasPrice = addUnitPrice !== '' && !Number.isNaN(priceNum) && priceNum > 0;

    if (canSetPricing && !hasPrice) {
      notify.error('Бирлик нархини киритинг (0 дан катта)');
      return;
    }

    const materialId = String(pickMaterialId);
    const ids = [...assignedMaterials.map((m) => String(m.materialId)), materialId];
    const minStockNum = addMinStock === '' ? 0 : Number(addMinStock) || 0;
    const currency = addCurrency === 'USD' ? 'USD' : 'UZS';

    try {
      await assignMut.mutateAsync({
        materialIds: ids,
        prices: canSetPricing
          ? {
            [materialId]: {
              unitPrice: hasPrice ? priceNum : 0,
              currency,
              minStock: minStockNum,
            },
          }
          : undefined,
      });
    } catch {
      /* mutations already notify */
    }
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
    assignMut.mutate({ materialIds: ids });
  };

  const savePricing = async (materialId) => {
    const draft = pricingDraft[String(materialId)] || { unitPrice: 0, minStock: 0, currency: 'UZS' };
    const unitPrice = Number(draft.unitPrice) || 0;
    const minStock = Number(draft.minStock) || 0;
    const currency = draft.currency === 'USD' ? 'USD' : 'UZS';
    if (unitPrice <= 0) {
      const ok = await confirm({
        title: 'Нарх 0',
        message: 'Нарх 0 бўлса омбор кирим ушбу материал учун нархсиз қолади. Сақлайсизми?',
        confirmText: 'Сақлаш',
        variant: 'danger',
      });
      if (!ok) return;
    }
    pricingMut.mutate({ materialId, unitPrice, minStock, currency });
  };

  const addEquipment = async () => {
    if (!pickEquipmentId || !expandedId) return;
    const equipmentId = String(pickEquipmentId);
    const ids = [...assignedEquipment.map((e) => String(e.equipmentId)), equipmentId];
    const priceNum = Number(addEqUnitPrice);
    const hasPrice = addEqUnitPrice !== '' && !Number.isNaN(priceNum) && priceNum >= 0;
    try {
      await assignEqMut.mutateAsync(ids);
      if (canSetPricing && hasPrice) {
        await eqPricingMut.mutateAsync({
          equipmentId,
          unitPrice: priceNum,
          currency: addEqCurrency === 'USD' ? 'USD' : 'UZS',
        });
      }
    } catch {
      /* mutations already notify */
    }
  };

  const removeEquipment = async (equipmentId, name) => {
    const ok = await confirm({
      title: 'Ускунани олиб ташлаш',
      message: `"${name}" ушбу таъминотчидан олиб ташланади.`,
      confirmText: 'Олиб ташлаш',
      variant: 'danger',
    });
    if (!ok) return;
    const ids = assignedEquipment
      .map((e) => String(e.equipmentId))
      .filter((id) => id !== String(equipmentId));
    assignEqMut.mutate(ids);
  };

  const saveEqPricing = (equipmentId) => {
    const draft = eqPricingDraft[String(equipmentId)] || { unitPrice: 0, currency: 'UZS' };
    eqPricingMut.mutate({
      equipmentId,
      unitPrice: Number(draft.unitPrice) || 0,
      currency: draft.currency === 'USD' ? 'USD' : 'UZS',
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
                          {' · '}
                          Ускуналар: {supplier.equipment?.length || 0}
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
                          <div className="mb-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                            <div className="flex flex-col sm:flex-row gap-2">
                              <div className="flex-1 min-w-0">
                                <label className="label text-[11px] mb-1">Материал</label>
                                <Combobox
                                  value={pickMaterialId}
                                  onChange={(id) => {
                                    setPickMaterialId(id || '');
                                    if (!id) {
                                      setPickedMaterial(null);
                                      return;
                                    }
                                    const found = availableMaterials.find((m) => String(m._id) === String(id));
                                    setPickedMaterial(found || null);
                                  }}
                                  options={availableMaterials}
                                  optionId={(m) => String(m._id)}
                                  optionLabel={(m) => m.name}
                                  optionSubLabel={(m) => [m.sku, m.manufacturer, m.brand].filter(Boolean).join(' · ')}
                                  optionSearchText={(m) => [m.name, m.sku, m.brand, m.manufacturer, m.category]
                                    .filter(Boolean)
                                    .join(' ')}
                                  onQueryChange={setAssignMaterialQuery}
                                  filterLocal={false}
                                  placeholder={availableMaterials.length || pickMaterialId ? 'Материал танланг...' : 'Материал топилмади — қидиринг'}
                                  searchPlaceholder="Номи, SKU, марка, ишлаб чиқарувчи..."
                                  emptyMessage="Материал топилмади"
                                />
                              </div>
                              {canSetPricing && (
                                <>
                                  <div className="sm:w-28">
                                    <label className="label text-[11px] mb-1">Валюта</label>
                                    <select
                                      className="input text-xs py-1.5"
                                      value={addCurrency}
                                      onChange={(e) => setAddCurrency(e.target.value === 'USD' ? 'USD' : 'UZS')}
                                    >
                                      <option value="UZS">UZS</option>
                                      <option value="USD">USD</option>
                                    </select>
                                  </div>
                                  <div className="sm:w-40">
                                    <label className="label text-[11px] mb-1">
                                      Бирлик нархи <span className="text-amber-600">*</span>
                                    </label>
                                    <SumInput
                                      value={addUnitPrice}
                                      onChange={(raw) => setAddUnitPrice(raw === '' ? '' : raw)}
                                      placeholder="Мажбурий"
                                      className={`input text-xs py-1.5 ${pickMaterialId && !(Number(addUnitPrice) > 0) ? 'border-amber-400' : ''}`}
                                     decimals={3} />
                                  </div>
                                  <div className="sm:w-28">
                                    <label className="label text-[11px] mb-1">Мин. қолдиқ</label>
                                    <input
                                      type="number"
                                      min="0"
                                      className="input text-xs py-1.5"
                                      value={addMinStock}
                                      onChange={(e) => setAddMinStock(e.target.value)}
                                      placeholder="0"
                                    />
                                  </div>
                                </>
                              )}
                              <div className="flex items-end">
                                <Button
                                  icon={<Plus size={14} />}
                                  onClick={addMaterial}
                                  disabled={!pickMaterialId}
                                  loading={assignMut.isPending || pricingMut.isPending}
                                >
                                  Қўшиш
                                </Button>
                              </div>
                            </div>
                            {canSetPricing && pickMaterialId && !(Number(addUnitPrice) > 0) && (
                              <p className="text-[11px] text-amber-700 font-medium">
                                Кирим учун бирлик нархини киритинг — 0 қолса омборда нарх топилмайди.
                              </p>
                            )}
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
                                  <th>Валюта</th>
                                  <th>Бирлик нархи</th>
                                  <th>Мин. қолдиқ</th>
                                  {(canSetPricing || canAssignMaterials) && <th />}
                                </tr>
                              </thead>
                              <tbody>
                                {assignedMaterials.map((m) => {
                                  const id = String(m.materialId);
                                  const draft = pricingDraft[id] || {
                                    unitPrice: m.unitPrice,
                                    minStock: m.minStock,
                                    currency: m.currency === 'USD' ? 'USD' : 'UZS',
                                  };
                                  const priceMissing = !(Number(m.unitPrice) > 0);
                                  const draftCur = draft.currency === 'USD' ? 'USD' : 'UZS';
                                  return (
                                    <tr key={id} className={priceMissing ? 'bg-amber-50/50' : undefined}>
                                      <td className="font-medium">
                                        {m.name}
                                        {m.sku ? <span className="text-slate-400 ml-1">({m.sku})</span> : null}
                                        {priceMissing && (
                                          <span className="ml-1.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                            Нарх йўқ
                                          </span>
                                        )}
                                      </td>
                                      <td className="text-slate-500">{m.brand || '—'}</td>
                                      {canSetPricing ? (
                                        <>
                                          <td className="min-w-[88px]">
                                            <select
                                              className="input text-xs py-1.5"
                                              value={draftCur}
                                              onChange={(e) => setPricingDraft((prev) => ({
                                                ...prev,
                                                [id]: {
                                                  ...draft,
                                                  currency: e.target.value === 'USD' ? 'USD' : 'UZS',
                                                },
                                              }))}
                                            >
                                              <option value="UZS">UZS</option>
                                              <option value="USD">USD</option>
                                            </select>
                                          </td>
                                          <td className="min-w-[140px]">
                                            <SumInput
                                              value={draft.unitPrice ?? ''}
                                              onChange={(raw) => setPricingDraft((prev) => ({
                                                ...prev,
                                                [id]: { ...draft, unitPrice: raw === '' ? '' : raw },
                                              }))}
                                              placeholder="Нарх киритинг"
                                              className={`input text-xs py-1.5 ${priceMissing ? 'border-amber-400' : ''}`}
                                             decimals={3} />
                                            {m.priceChanged && m.previousPrice != null && (
                                              <p className="text-[10px] text-amber-700 mt-1 font-medium">
                                                Ўзгарди: {formatCurrency(m.previousPrice, m.currency || 'UZS')} → {formatCurrency(m.unitPrice || 0, m.currency || 'UZS')}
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
                                          <td className="text-slate-500">{m.currency === 'USD' ? 'USD' : 'UZS'}</td>
                                          <td>
                                            <span className={priceMissing ? 'text-amber-700 font-medium' : ''}>
                                              {formatCurrency(m.unitPrice || 0, m.currency || 'UZS')}
                                            </span>
                                            {m.priceChanged && m.previousPrice != null && (
                                              <p className="text-[10px] text-amber-700 mt-0.5 font-medium">
                                                Олдинги: {formatCurrency(m.previousPrice, m.currency || 'UZS')}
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
                            Нарх ва мин. қолдиқни киритиб сақланг — омбор киримда шу нарх ишлатилади ва материалда сақланади.
                          </p>
                        )}
                      </>
                    )}
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">
                      Бириктирилган ускуналар
                    </p>
                    {detailLoading ? (
                      <p className="text-sm text-slate-400">Юкланмоқда...</p>
                    ) : (
                      <>
                        {canAssignMaterials && (
                          <div className="mb-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                            <div className="flex flex-col sm:flex-row gap-2">
                              <div className="flex-1 min-w-0">
                                <label className="label text-[11px] mb-1">Ускуна</label>
                                <Combobox
                                  value={pickEquipmentId}
                                  onChange={setPickEquipmentId}
                                  options={availableEquipment}
                                  optionLabel={(e) => e.name}
                                  optionSubLabel={(e) => [e.category, e.brand, e.model].filter(Boolean).join(' · ')}
                                  placeholder={availableEquipment.length ? 'Ускуна танланг...' : 'Барча ускуналар бириктирилган'}
                                  searchPlaceholder="Қидириш..."
                                  emptyMessage="Ускуна топилмади"
                                  disabled={!availableEquipment.length}
                                />
                              </div>
                              {canSetPricing && (
                                <>
                                  <div className="sm:w-28">
                                    <label className="label text-[11px] mb-1">Валюта</label>
                                    <select
                                      className="input text-xs py-1.5"
                                      value={addEqCurrency}
                                      onChange={(e) => setAddEqCurrency(e.target.value)}
                                    >
                                      <option value="UZS">UZS</option>
                                      <option value="USD">USD</option>
                                    </select>
                                  </div>
                                  <div className="sm:w-36">
                                    <label className="label text-[11px] mb-1">Нарх</label>
                                    <SumInput
                                      value={addEqUnitPrice}
                                      onChange={(raw) => setAddEqUnitPrice(raw === '' ? '' : raw)}
                                      placeholder="0"
                                      className="input text-xs py-1.5"
                                     decimals={3} />
                                  </div>
                                </>
                              )}
                              <div className="flex items-end">
                                <Button
                                  icon={<Plus size={14} />}
                                  onClick={addEquipment}
                                  disabled={!pickEquipmentId}
                                  loading={assignEqMut.isPending || eqPricingMut.isPending}
                                >
                                  Қўшиш
                                </Button>
                              </div>
                            </div>
                          </div>
                        )}

                        {!assignedEquipment.length ? (
                          <div className="flex items-center gap-2 text-sm text-slate-400">
                            <Package size={14} />
                            <span>Ҳали ускуна бириктирилмаган</span>
                          </div>
                        ) : (
                          <div className="overflow-x-auto rounded-xl border border-slate-200">
                            <table className="table text-xs">
                              <thead>
                                <tr>
                                  <th>Ускуна</th>
                                  <th>Тури</th>
                                  <th>Валюта</th>
                                  <th>Нарх</th>
                                  {(canSetPricing || canAssignMaterials) && <th />}
                                </tr>
                              </thead>
                              <tbody>
                                {assignedEquipment.map((eq) => {
                                  const id = String(eq.equipmentId);
                                  const draft = eqPricingDraft[id] || {
                                    unitPrice: eq.unitPrice,
                                    currency: eq.currency || 'UZS',
                                  };
                                  return (
                                    <tr key={id}>
                                      <td className="font-medium">{eq.name}</td>
                                      <td className="text-slate-500">
                                        {[eq.category, eq.brand].filter(Boolean).join(' · ') || '—'}
                                      </td>
                                      {canSetPricing ? (
                                        <>
                                          <td className="min-w-[90px]">
                                            <select
                                              className="input text-xs py-1.5"
                                              value={draft.currency || 'UZS'}
                                              onChange={(e) => setEqPricingDraft((prev) => ({
                                                ...prev,
                                                [id]: { ...draft, currency: e.target.value },
                                              }))}
                                            >
                                              <option value="UZS">UZS</option>
                                              <option value="USD">USD</option>
                                            </select>
                                          </td>
                                          <td className="min-w-[120px]">
                                            <SumInput
                                              value={draft.unitPrice ?? ''}
                                              onChange={(raw) => setEqPricingDraft((prev) => ({
                                                ...prev,
                                                [id]: { ...draft, unitPrice: raw === '' ? '' : raw },
                                              }))}
                                              placeholder="0"
                                              className="input text-xs py-1.5"
                                             decimals={3} />
                                          </td>
                                        </>
                                      ) : (
                                        <>
                                          <td>{eq.currency || 'UZS'}</td>
                                          <td>{formatCurrency(eq.unitPrice || 0, eq.currency || 'UZS')}</td>
                                        </>
                                      )}
                                      {(canSetPricing || canAssignMaterials) && (
                                        <td className="text-right whitespace-nowrap">
                                          {canSetPricing && (
                                            <button
                                              type="button"
                                              title="Нархни сақлаш"
                                              onClick={() => saveEqPricing(eq.equipmentId)}
                                              disabled={eqPricingMut.isPending}
                                              className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 inline-flex"
                                            >
                                              <Save size={14} />
                                            </button>
                                          )}
                                          {canAssignMaterials && (
                                            <button
                                              type="button"
                                              title="Олиб ташлаш"
                                              onClick={() => removeEquipment(eq.equipmentId, eq.name)}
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
