import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Users, Pencil, Trash2 } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { StatusBadge } from '../../components/common/Badge';
import { TableCardSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { formatCurrency, formatDate, getInitials } from '../../utils/format';
import { useNotify } from '../../hooks/useNotify';
import { useAuthStore } from '../../store/authStore';
import { useConfirm } from '../../hooks/useConfirm';
import { SumInput } from '../../components/common/SumInput';

const SPECIALTIES = ['Гиштчи','Бетончи','Арматурачи','Дурадгор','Электрик','Сантехник','Крановщик','Ҳаммол','Бошқа'];

const schema = z.object({
  firstName:  z.string().min(2, 'Исмни киритинг'),
  lastName:   z.string().min(2, 'Фамилияни киритинг'),
  specialty:  z.string().min(1, 'Касбни танланг'),
  phone:      z.string().optional(),
  dailyRate:  z.preprocess(v => (v === '' || v === undefined || (typeof v === 'number' && isNaN(v))) ? undefined : Number(v), z.number().min(0).optional()),
  passportId: z.string().optional(),
  address:    z.string().optional(),
  isActive:   z.boolean().optional(),
});

export default function Workers() {
  const qc = useQueryClient();
  const notify = useNotify();
  const confirm = useConfirm();
  const { hasRole } = useAuthStore();
  const canManage = hasRole('admin', 'super_admin', 'supervisor', 'foreman');

  const [showModal, setShowModal] = useState(false);
  const [editingWorker, setEditingWorker] = useState(null);
  const [search, setSearch] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['workers', search],
    queryFn: () => api.get(`/workers?search=${search}&limit=100`),
    select: r => r.data,
  });

  const { register, handleSubmit, reset, watch, setValue, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
  });

  const saveMut = useMutation({
    mutationFn: payload => editingWorker?._id
      ? api.put(`/workers/${editingWorker._id}`, payload)
      : api.post('/workers', payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['workers'] });
      notify.success(editingWorker ? 'Ишчи янгиланди' : 'Ишчи қўшилди');
      closeModal();
    },
    onError: e => notify.error(e.message || 'Сақлашда хато'),
  });

  const deleteMut = useMutation({
    mutationFn: id => api.delete(`/workers/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['workers'] });
      notify.success('Ишчи ўчирилди');
    },
    onError: e => notify.error(e.message || 'Ўчиришда хато'),
  });

  const openCreate = () => {
    setEditingWorker(null);
    reset({ firstName: '', lastName: '', specialty: '', phone: '', dailyRate: '', passportId: '', address: '', isActive: true });
    setShowModal(true);
  };

  const openEdit = (worker) => {
    setEditingWorker(worker);
    reset({
      firstName: worker.firstName || '',
      lastName: worker.lastName || '',
      specialty: worker.specialty || '',
      phone: worker.phone || '',
      dailyRate: worker.dailyRate ?? '',
      passportId: worker.passportId || '',
      address: worker.address || '',
      isActive: worker.isActive ?? true,
    });
    setShowModal(true);
  };

  const closeModal = () => { setShowModal(false); setEditingWorker(null); reset(); };

  const onSubmit = handleSubmit(data => saveMut.mutate(data));

  return (
    <PageWrapper title="Ишчилар" subtitle="Ишчи кучи ва ҳузур назорати"
      actions={canManage ? <Button icon={<Plus size={15} />} onClick={openCreate}>Ишчи қўшиш</Button> : null}
    >
      {!isLoading && !!data?.length && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
          <div className="card p-4"><p className="text-xs text-slate-500 mb-1">Жами ишчилар</p><p className="text-2xl font-bold text-slate-900">{data.length}</p></div>
          <div className="card p-4"><p className="text-xs text-slate-500 mb-1">Фаол</p><p className="text-2xl font-bold text-emerald-600">{data.filter(w => w.isActive)?.length || 0}</p></div>
        </div>
      )}

      {!isLoading && !!data?.length && (
        <div className="flex gap-3 mb-4">
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Исм бўйича қидириш..." className="input max-w-xs" />
        </div>
      )}

      {isLoading ? <TableCardSkeleton rows={6} cols={6} /> : !data?.length ? (
        <EmptyState
          icon={Users}
          title="Ишчилар йўқ"
          description="Биринчи ишчини қўшинг"
          action={canManage ? <Button icon={<Plus size={15} />} onClick={openCreate}>Ишчи қўшиш</Button> : null}
        />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>{['Ишчи','Касб','Телефон','Иш ҳақи','Ҳолат','Қўшилган', canManage ? 'Амал' : ''].map(h => h && <th key={h}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {data.map(w => (
                <tr key={w._id}>
                  <td>
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 bg-amber-100 rounded-full flex items-center justify-center shrink-0">
                        <span className="text-amber-700 text-xs font-bold">{getInitials(w.firstName, w.lastName)}</span>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-900">{w.firstName} {w.lastName}</p>
                        {w.passportId && <p className="text-xs text-slate-400">{w.passportId}</p>}
                      </div>
                    </div>
                  </td>
                  <td><span className="badge badge-blue">{w.specialty}</span></td>
                  <td className="text-slate-500 text-sm">{w.phone || '—'}</td>
                  <td className="text-sm font-medium">{formatCurrency(w.dailyRate)}<span className="text-xs text-slate-400">/кун</span></td>
                  <td><StatusBadge status={w.isActive ? 'active' : 'inactive'} /></td>
                  <td className="text-slate-400 text-xs">{formatDate(w.createdAt)}</td>
                  {canManage && (
                    <td>
                      <div className="flex items-center gap-0.5">
                        <button title="Таҳрирлаш" onClick={() => openEdit(w)}
                          className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors">
                          <Pencil size={15} />
                        </button>
                        <button title="Ўчириш"
                          onClick={async () => {
                            const ok = await confirm({ title: 'Ишчини ўчириш', message: `${w.firstName} ${w.lastName} рўйхатдан бутунлай ўчирилади. Бу амални қайтариб бўлмайди.`, confirmText: 'Ҳа, ўчириш', variant: 'danger' });
                            if (ok) deleteMut.mutate(w._id);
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
        title={editingWorker ? 'Ишчини таҳрирлаш' : 'Янги ишчи'}
        footer={(
          <>
            <Button variant="secondary" onClick={closeModal}>Бекор қилиш</Button>
            <Button loading={isSubmitting || saveMut.isPending} onClick={onSubmit}>Сақлаш</Button>
          </>
        )}
      >
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">Исм *</label>
            <input {...register('firstName')} className={`input ${errors.firstName ? 'border-red-400' : ''}`} placeholder="Sardor" />
            {errors.firstName && <p className="form-error">{errors.firstName.message}</p>}
          </div>
          <div>
            <label className="label">Фамилия *</label>
            <input {...register('lastName')} className={`input ${errors.lastName ? 'border-red-400' : ''}`} placeholder="Toshmatov" />
            {errors.lastName && <p className="form-error">{errors.lastName.message}</p>}
          </div>
          <div>
            <label className="label">Касб *</label>
            <select {...register('specialty')} className={`input ${errors.specialty ? 'border-red-400' : ''}`}>
              <option value="">— Танланг —</option>
              {SPECIALTIES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            {errors.specialty && <p className="form-error">{errors.specialty.message}</p>}
          </div>
          <div>
            <label className="label">Телефон</label>
            <input {...register('phone')} className="input" placeholder="+998901234567" />
          </div>
          <div>
            <label className="label">Кунлик иш ҳақи (so'm)</label>
            <SumInput
              value={watch('dailyRate') ?? ''}
              onChange={(raw) => setValue('dailyRate', raw === '' ? undefined : raw, { shouldValidate: true })}
              placeholder="150 000"
              className="input"
            />
          </div>
          <div>
            <label className="label">Паспорт ID</label>
            <input {...register('passportId')} className="input" placeholder="AA1234567" />
          </div>
          <div className="col-span-2">
            <label className="label">Манзил</label>
            <input {...register('address')} className="input" placeholder="Toshkent, Chilonzor" />
          </div>
          {editingWorker && (
            <div className="col-span-2 flex items-center gap-3">
              <input type="checkbox" id="isActive" {...register('isActive')} className="w-4 h-4 rounded" />
              <label htmlFor="isActive" className="text-sm text-slate-700">Фаол ишчи</label>
            </div>
          )}
        </div>
      </Modal>
    </PageWrapper>
  );
}
