import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Plus, Building2, Phone, Mail, Pencil, Trash2, ChevronDown, ChevronUp, Package } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { LoadingOverlay } from '../../components/common/Spinner';
import { TableCardSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { formatDate, formatCurrency } from '../../utils/format';
import { useNotify } from '../../hooks/useNotify';
import { useAuthStore } from '../../store/authStore';
import { useConfirm } from '../../hooks/useConfirm';

const defaultValues = {
  name: '', contactPerson: '', phone: '', email: '',
  address: '', inn: '', bankAccount: '', notes: '',
};

export default function Suppliers() {
  const qc = useQueryClient();
  const notify = useNotify();
  const confirm = useConfirm();
  const { hasRole } = useAuthStore();
  const canManage = hasRole('admin', 'super_admin', 'storekeeper');

  const [showModal, setShowModal] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ['suppliers', search],
    queryFn: () => api.get(`/suppliers?search=${search}&limit=100`),
    select: r => r.data,
  });

  const { data: history, isLoading: historyLoading } = useQuery({
    queryKey: ['supplier-history', expandedId],
    queryFn: () => api.get(`/suppliers/${expandedId}`),
    select: r => r.data?.deliveryHistory || [],
    enabled: !!expandedId,
  });

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ defaultValues });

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
    mutationFn: payload => editingSupplier?._id
      ? api.put(`/suppliers/${editingSupplier._id}`, payload)
      : api.post('/suppliers', payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['suppliers'] });
      notify.success(editingSupplier ? 'Таъминотчи янгиланди' : 'Таъминотчи қўшилди');
      setShowModal(false);
    },
    onError: e => notify.error(e.message || 'Сақлашда хато юз берди'),
  });

  const deleteMut = useMutation({
    mutationFn: id => api.delete(`/suppliers/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['suppliers'] });
      notify.success('Таъминотчи ўчирилди');
    },
    onError: e => notify.error(e.message || 'Ўчиришда хато юз берди'),
  });

  const onSubmit = handleSubmit(data => saveMut.mutate(data));
  const toggleExpand = id => setExpandedId(prev => prev === id ? null : id);

  return (
    <PageWrapper
      title="Таъминотчилар"
      subtitle="Контрагентлар ва етказиб бериш тарихи"
      actions={canManage ? <Button icon={<Plus size={15} />} onClick={openCreate}>Қўшиш</Button> : null}
    >
      <div className="mb-4">
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Номи, алоқа шахси бўйича қидириш..."
          className="input max-w-sm"
        />
      </div>

      {isLoading ? <TableCardSkeleton rows={6} cols={6} /> : !data?.length ? (
        <EmptyState
          icon={Building2}
          title="Таъминотчилар топилмади"
          action={canManage ? <Button size="sm" onClick={openCreate}>Қўшиш</Button> : null}
        />
      ) : (
        <div className="space-y-3">
          {data.map(supplier => (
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
                      </div>
                      {supplier.address && (
                        <p className="text-xs text-slate-400 mt-1">{supplier.address}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button variant="ghost" size="sm" onClick={() => toggleExpand(supplier._id)}>
                      {expandedId === supplier._id ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      <span className="ml-1">Тарих</span>
                    </Button>
                    {canManage && (
                      <>
                        <button title="Таҳрирлаш" onClick={() => openEdit(supplier)}
                          className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors">
                          <Pencil size={15} />
                        </button>
                        <button title="Ўчириш"
                          onClick={async () => {
                            const ok = await confirm({ title: 'Таъминотчини ўчириш', message: `"${supplier.name}" тизимдан бутунлай ўчирилади. Барча боғлиқ маълумотлар сақланади.`, confirmText: 'Ҳа, ўчириш', variant: 'danger' });
                            if (ok) deleteMut.mutate(supplier._id);
                          }}
                          className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors">
                          <Trash2 size={15} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {expandedId === supplier._id && (
                <div className="border-t border-slate-100 px-4 pb-4 pt-3">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">
                    Етказиб бериш тарихи
                  </p>
                  {historyLoading ? (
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
                            {['Сана', 'Материал', 'Миқдор', 'Нарх', 'Сумма', 'Омбор'].map(h => <th key={h}>{h}</th>)}
                          </tr>
                        </thead>
                        <tbody>
                          {history.map(h => (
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
