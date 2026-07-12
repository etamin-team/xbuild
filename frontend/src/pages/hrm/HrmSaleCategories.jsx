import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Plus, Pencil, Tag, ToggleLeft, ToggleRight } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { EmptyState } from '../../components/common/EmptyState';
import { CardGridSkeleton } from '../../components/common/Skeleton';
import { useNotify } from '../../hooks/useNotify';

const PRESET_COLORS = [
  '#3b82f6','#8b5cf6','#10b981','#f59e0b','#ef4444',
  '#06b6d4','#ec4899','#84cc16','#f97316','#6366f1',
];

export default function HrmSaleCategories() {
  const qc     = useQueryClient();
  const notify = useNotify();

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing]     = useState(null);
  const [selectedColor, setSelectedColor] = useState(PRESET_COLORS[0]);

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm();

  const { data: categories = [], isLoading } = useQuery({
    queryKey: ['hrm-sale-categories-all'],
    queryFn:  () => api.get('/hrm/sale-categories', { params: { activeOnly: 'false' } }),
    select:   r => r.data?.data || r.data || [],
  });

  const saveMut = useMutation({
    mutationFn: d => editing
      ? api.put(`/hrm/sale-categories/${editing._id}`, d)
      : api.post('/hrm/sale-categories', d),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hrm-sale-categories'] });
      qc.invalidateQueries({ queryKey: ['hrm-sale-categories-all'] });
      notify.success(editing ? 'Янгиланди' : 'Категория қўшилди');
      setShowModal(false);
    },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const toggleMut = useMutation({
    mutationFn: cat => api.put(`/hrm/sale-categories/${cat._id}`, { isActive: !cat.isActive }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hrm-sale-categories'] });
      qc.invalidateQueries({ queryKey: ['hrm-sale-categories-all'] });
    },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const openCreate = () => {
    setEditing(null);
    setSelectedColor(PRESET_COLORS[0]);
    reset({ name: '', code: '', description: '', unit: 'amount' });
    setShowModal(true);
  };

  const openEdit = (cat) => {
    setEditing(cat);
    setSelectedColor(cat.color || PRESET_COLORS[0]);
    reset({ name: cat.name, code: cat.code || '', description: cat.description || '', unit: cat.unit || 'amount' });
    setShowModal(true);
  };

  return (
    <PageWrapper
      title="Сотиш категориялари"
      actions={<Button icon={<Plus size={14} />} onClick={openCreate}>Категория қўшиш</Button>}
    >
      {isLoading ? (
        <CardGridSkeleton count={6} />
      ) : categories.length === 0 ? (
        <EmptyState
          icon={Tag}
          title="Категориялар йўқ"
          description="Биринчи категорияни қўшинг"
          action={<Button icon={<Plus size={14} />} onClick={openCreate}>Категория қўшиш</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories.map(cat => (
            <div
              key={cat._id}
              className={`bg-white dark:bg-slate-800 rounded-2xl border ${
                cat.isActive
                  ? 'border-slate-200 dark:border-slate-700'
                  : 'border-slate-100 dark:border-slate-800 opacity-60'
              } p-4 flex items-start gap-3`}
            >
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white text-lg shrink-0 font-bold"
                style={{ backgroundColor: cat.color || '#3b82f6' }}
              >
                {cat.name?.[0]}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-slate-900 dark:text-slate-100 text-sm">{cat.name}</span>
                  {cat.code && (
                    <span className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-700 text-slate-500 text-xs rounded font-mono">{cat.code}</span>
                  )}
                  <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${
                    cat.unit === 'amount'
                      ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300'
                      : 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                  }`}>
                    {cat.unit === 'amount' ? 'Сумма' : 'Сон'}
                  </span>
                </div>
                {cat.description && (
                  <p className="text-xs text-slate-400 mt-1 line-clamp-2">{cat.description}</p>
                )}
              </div>
              <div className="flex flex-col gap-1 shrink-0">
                <button
                  onClick={() => openEdit(cat)}
                  className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => toggleMut.mutate(cat)}
                  className="p-1.5 text-slate-400 hover:text-green-600 hover:bg-green-50 dark:hover:bg-green-900/30 rounded-lg transition-colors"
                  title={cat.isActive ? 'Ўчириш' : 'Фаоллаштириш'}
                >
                  {cat.isActive
                    ? <ToggleRight className="w-3.5 h-3.5 text-green-500" />
                    : <ToggleLeft className="w-3.5 h-3.5" />
                  }
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Категорияни таҳрирлаш' : 'Янги категория'} size="sm">
        <form
          onSubmit={handleSubmit(d => saveMut.mutate({ ...d, color: selectedColor }))}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Номи *</label>
            <input
              {...register('name', { required: 'Номини киритинг' })}
              placeholder="Масалан: Квартира сотиш"
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {errors.name && <p className="text-red-500 text-xs mt-1">{errors.name.message}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Код</label>
              <input
                {...register('code')}
                placeholder="APARTMENT"
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 uppercase"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">KPI ўлчов</label>
              <select
                {...register('unit')}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="amount">Сумма (сўм)</option>
                <option value="count">Сони (дона)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Ранг</label>
            <div className="flex flex-wrap gap-2">
              {PRESET_COLORS.map(c => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setSelectedColor(c)}
                  className={`w-7 h-7 rounded-full transition-all ${selectedColor === c ? 'ring-2 ring-offset-2 ring-slate-400 scale-110' : 'hover:scale-105'}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Тавсиф</label>
            <textarea
              {...register('description')}
              rows={2}
              placeholder="Иқтиёрий..."
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" onClick={() => setShowModal(false)}>Бекор</Button>
            <Button type="submit" loading={isSubmitting || saveMut.isPending}>
              {editing ? 'Сақлаш' : 'Қўшиш'}
            </Button>
          </div>
        </form>
      </Modal>
    </PageWrapper>
  );
}
