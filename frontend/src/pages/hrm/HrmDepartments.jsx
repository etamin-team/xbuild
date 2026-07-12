import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Plus, Pencil, Trash2, Building2 } from 'lucide-react';
import api from '../../api';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { EmptyState } from '../../components/common/EmptyState';
import { CardGridSkeleton } from '../../components/common/Skeleton';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { useNotify } from '../../hooks/useNotify';
import { useConfirm } from '../../hooks/useConfirm';

export default function HrmDepartmentsPage() {
  const qc = useQueryClient();
  const notify = useNotify();
  const confirm = useConfirm();
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);

  const { data: departments = [], isLoading } = useQuery({
    queryKey: ['hrm-departments'],
    queryFn: () => api.get('/hrm/departments'),
    select: r => r.data || [],
  });

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm();

  const saveMut = useMutation({
    mutationFn: p => editing ? api.put('/hrm/departments/' + editing._id, p) : api.post('/hrm/departments', p),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hrm-departments'] });
      notify.success(editing ? 'Янгиланди' : 'Бўлим қўшилди');
      setShowModal(false);
    },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const deleteMut = useMutation({
    mutationFn: id => api.delete('/hrm/departments/' + id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['hrm-departments'] }); notify.success('Ўчирилди'); },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const openCreate = () => { setEditing(null); reset({ name: '', code: '', description: '' }); setShowModal(true); };
  const openEdit = d => { setEditing(d); reset({ name: d.name, code: d.code || '', description: d.description || '' }); setShowModal(true); };

  return (
    <PageWrapper title="Бўлимлар" actions={<Button icon={<Plus size={15} />} onClick={openCreate}>Бўлим қўшиш</Button>}>
      {isLoading ? <CardGridSkeleton count={6} /> : departments.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="Бўлимлар йўқ"
          description="Ташкилот структурасини яратинг"
          action={<Button icon={<Plus size={15} />} onClick={openCreate}>Бўлим қўшиш</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {departments.map(dept => (
            <div key={dept._id} className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center">
                    <Building2 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">{dept.name}</div>
                    {dept.code && <div className="text-xs text-slate-400">{dept.code}</div>}
                  </div>
                </div>
                <div className="flex gap-1 shrink-0">
                  <button onClick={() => openEdit(dept)} className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg transition-colors">
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button onClick={() => confirm({ title: 'Бўлимни ўчиришни тасдиқлайсизми?', onConfirm: () => deleteMut.mutate(dept._id) })}
                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              {dept.description && <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{dept.description}</p>}
              {dept.managerId && (
                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-700 text-xs text-slate-500">
                  Бўлим раҳбари: {dept.managerId.lastName} {dept.managerId.firstName}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Бўлимни таҳрирлаш' : 'Янги бўлим'}>
        <form onSubmit={handleSubmit(d => saveMut.mutate(d))} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Бўлим номи *</label>
            <input {...register('name', { required: 'Мажбурий' })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500" />
            {errors.name && <p className="text-red-500 text-xs mt-1">{errors.name.message}</p>}
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Код</label>
            <input {...register('code')} placeholder="HR, IT, FIN..." className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Тавсиф</label>
            <textarea {...register('description')} rows={2} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowModal(false)}>Бекор</Button>
            <Button type="submit" loading={isSubmitting || saveMut.isPending}>Сақлаш</Button>
          </div>
        </form>
      </Modal>
    </PageWrapper>
  );
}
