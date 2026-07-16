import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Truck, Pencil, Trash2 } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { PageSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { formatCurrency, formatDate } from '../../utils/format';
import { useAuthStore } from '../../store/authStore';
import { canViewProductPrices } from '../../utils/priceVisibility';
import { useNotify } from '../../hooks/useNotify';
import { useConfirm } from '../../hooks/useConfirm';
import { SumInput } from '../../components/common/SumInput';
import {
  EQUIPMENT_CATEGORIES,
  VEHICLE_TYPES,
  VEHICLE_TYPE_LABELS,
  STATUS_OPTIONS,
  STATUS_COLORS,
  STATUS_LABELS,
  formatEquipmentType,
} from '../../constants/equipment';

const schema = z.object({
  name:        z.string().min(2, 'Номини киритинг'),
  type:        z.string().min(1, 'Турини танланг'),
  brand:       z.string().optional(),
  model:       z.string().optional(),
  plateNumber: z.string().optional(),
  year:        z.preprocess(v => (v === '' || v === undefined || (typeof v === 'number' && isNaN(v))) ? undefined : Number(v), z.number().int().min(1990).max(2030).optional()),
  hourlyRate:  z.preprocess(v => (v === '' || v === undefined || (typeof v === 'number' && isNaN(v))) ? undefined : Number(v), z.number().min(0).optional()),
  status:      z.string().optional(),
});

export default function Equipment() {
  const qc = useQueryClient();
  const notify = useNotify();
  const confirm = useConfirm();
  const { hasRole } = useAuthStore();
  const canManage = hasRole('admin', 'super_admin', 'supervisor', 'foreman');
  const canSeePrice = canViewProductPrices(hasRole);

  const [showModal, setShowModal] = useState(false);
  const [editingEq, setEditingEq] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ['equipment', EQUIPMENT_CATEGORIES.VEHICLE],
    queryFn: () => api.get(`/equipment?limit=100&category=${EQUIPMENT_CATEGORIES.VEHICLE}`),
    select: r => r.data,
  });

  const { register, handleSubmit, reset, watch, setValue, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
  });

  const saveMut = useMutation({
    mutationFn: (formData) => {
      const payload = { ...formData };
      if (!canSeePrice) delete payload.hourlyRate;
      return editingEq?._id
        ? api.put(`/equipment/${editingEq._id}`, payload)
        : api.post('/equipment', { ...payload, category: EQUIPMENT_CATEGORIES.VEHICLE });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['equipment'] });
      notify.success(editingEq ? 'Авто техника янгиланди' : 'Авто техника қўшилди');
      closeModal();
    },
    onError: e => notify.error(e.message || 'Сақлашда хато'),
  });

  const deleteMut = useMutation({
    mutationFn: id => api.delete(`/equipment/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['equipment'] });
      notify.success('Авто техника ўчирилди');
    },
    onError: e => notify.error(e.message || 'Ўчиришда хато'),
  });

  const openCreate = () => {
    setEditingEq(null);
    reset({ name: '', type: '', brand: '', model: '', plateNumber: '', year: '', hourlyRate: '', status: 'available' });
    setShowModal(true);
  };

  const openEdit = (eq) => {
    setEditingEq(eq);
    reset({
      name: eq.name || '',
      type: eq.type || '',
      brand: eq.brand || '',
      model: eq.model || '',
      plateNumber: eq.plateNumber || '',
      year: eq.year ?? '',
      hourlyRate: eq.hourlyRate ?? '',
      status: eq.status || 'available',
    });
    setShowModal(true);
  };

  const closeModal = () => { setShowModal(false); setEditingEq(null); reset(); };
  const onSubmit = handleSubmit(data => saveMut.mutate(data));

  return (
    <PageWrapper title="Авто техника" subtitle="Экскаватор, кран, самосвал ва бошқа қурилиш техникаси"
      actions={canManage ? <Button icon={<Plus size={15} />} onClick={openCreate}>Авто техника қўшиш</Button> : null}
    >
      {!isLoading && !!data?.length && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
          <div className="card p-4"><p className="text-xs text-slate-500 mb-1">Жами авто техника</p><p className="text-2xl font-bold text-slate-900">{data.length}</p></div>
          <div className="card p-4"><p className="text-xs text-slate-500 mb-1">Ишда</p><p className="text-2xl font-bold text-blue-600">{data.filter(e => e.status === 'in_use')?.length || 0}</p></div>
          <div className="card p-4"><p className="text-xs text-slate-500 mb-1">Бўш</p><p className="text-2xl font-bold text-emerald-600">{data.filter(e => e.status === 'available')?.length || 0}</p></div>
          <div className="card p-4"><p className="text-xs text-slate-500 mb-1">ТО/Таъмир</p><p className="text-2xl font-bold text-amber-600">{data.filter(e => ['maintenance','broken'].includes(e.status))?.length || 0}</p></div>
        </div>
      )}

      {isLoading ? <PageSkeleton stats={4} filters={false} body="table" rows={6} cols={8} /> : !data?.length ? (
        <EmptyState
          icon={Truck}
          title="Авто техника йўқ"
          description="Юқоридаги «Авто техника қўшиш» тугмаси орқали қўшинг"
        />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                {['Авто техника','Тури','Давлат рақами','Йили', ...(canSeePrice ? ['Соатбай нарх'] : []), 'Ҳолат','Қўшилган', canManage ? 'Амал' : ''].map(h => h && <th key={h}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {data.map(eq => (
                <tr key={eq._id}>
                  <td>
                    <p className="font-semibold text-slate-900">{eq.name}</p>
                    {eq.brand && <p className="text-xs text-slate-400">{eq.brand} {eq.model}</p>}
                  </td>
                  <td><span className="badge badge-purple">{formatEquipmentType(eq.type, EQUIPMENT_CATEGORIES.VEHICLE)}</span></td>
                  <td className="font-mono text-sm text-slate-600">{eq.plateNumber || '—'}</td>
                  <td className="text-slate-500 text-sm">{eq.year || '—'}</td>
                  {canSeePrice && (
                    <td className="text-sm">{formatCurrency(eq.hourlyRate)}<span className="text-xs text-slate-400">/соат</span></td>
                  )}
                  <td><span className={`badge ${STATUS_COLORS[eq.status] || 'badge-gray'}`}>{STATUS_LABELS[eq.status] || eq.status}</span></td>
                  <td className="text-slate-400 text-xs">{formatDate(eq.createdAt)}</td>
                  {canManage && (
                    <td>
                      <div className="flex items-center gap-0.5">
                        <button title="Таҳрирлаш" onClick={() => openEdit(eq)}
                          className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors">
                          <Pencil size={15} />
                        </button>
                        <button title="Ўчириш"
                          onClick={async () => {
                            const ok = await confirm({ title: 'Техникани ўчириш', message: `"${eq.name}" тизимдан бутунлай ўчирилади. Бу амални қайтариб бўлмайди.`, confirmText: 'Ҳа, ўчириш', variant: 'danger' });
                            if (ok) deleteMut.mutate(eq._id);
                          }}
                          className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors">
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        isOpen={showModal}
        onClose={closeModal}
        title={editingEq ? 'Авто техникани таҳрирлаш' : 'Янги авто техника'}
        footer={(
          <>
            <Button variant="secondary" onClick={closeModal}>Бекор қилиш</Button>
            <Button loading={isSubmitting || saveMut.isPending} onClick={onSubmit}>Сақлаш</Button>
          </>
        )}
      >
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="label">Номи *</label>
            <input {...register('name')} className={`input ${errors.name ? 'border-red-400' : ''}`} placeholder="Komatsu PC200" />
            {errors.name && <p className="form-error">{errors.name.message}</p>}
          </div>
          <div>
            <label className="label">Тури *</label>
            <select {...register('type')} className={`input ${errors.type ? 'border-red-400' : ''}`}>
              <option value="">— Танланг —</option>
              {VEHICLE_TYPES.map(t => <option key={t} value={t}>{VEHICLE_TYPE_LABELS[t]}</option>)}
            </select>
            {errors.type && <p className="form-error">{errors.type.message}</p>}
          </div>
          <div>
            <label className="label">Ҳолат</label>
            <select {...register('status')} className="input">
              {STATUS_OPTIONS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Брэнд</label>
            <input {...register('brand')} className="input" placeholder="Komatsu" />
          </div>
          <div>
            <label className="label">Модел</label>
            <input {...register('model')} className="input" placeholder="PC200-8" />
          </div>
          <div>
            <label className="label">Давлат рақами</label>
            <input {...register('plateNumber')} className="input" placeholder="01 A 123 AA" />
          </div>
          <div>
            <label className="label">Йили</label>
            <input {...register('year', { valueAsNumber: true })} type="number" min="1990" max="2030" className="input" placeholder="2020" />
            {errors.year && <p className="form-error">{errors.year.message}</p>}
          </div>
          {canSeePrice && (
            <div className="col-span-2">
              <label className="label">Соатбай нарх (so'm)</label>
              <SumInput
                value={watch('hourlyRate') ?? ''}
                onChange={(raw) => setValue('hourlyRate', raw === '' ? undefined : raw, { shouldValidate: true })}
                placeholder="500 000"
                className="input"
              />
            </div>
          )}
        </div>
      </Modal>
    </PageWrapper>
  );
}
