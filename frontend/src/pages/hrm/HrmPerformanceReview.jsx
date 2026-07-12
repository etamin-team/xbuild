import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, useFieldArray } from 'react-hook-form';
import { Plus, Target, Check, Trash2, ChevronDown, ChevronUp, Pencil, Award, TrendingUp } from 'lucide-react';
import api from '../../api';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { StatusBadge } from '../../components/common/Badge';
import { EmptyState } from '../../components/common/EmptyState';
import { TableCardSkeleton } from '../../components/common/Skeleton';
import { useNotify } from '../../hooks/useNotify';
import { useConfirm } from '../../hooks/useConfirm';
import { useAuthStore } from '../../store/authStore';

const PERIOD_TYPE   = { monthly: 'Ойлик', quarterly: 'Чораклик', annual: 'Йиллик' };
const RATING_LABELS = { excellent: 'Аъло', good: 'Яхши', satisfactory: 'Қониқарли', needs_improvement: 'Яхшилаш керак', unsatisfactory: 'Қониқарсиз' };
const RATING_COLORS = { excellent: 'green', good: 'blue', satisfactory: 'yellow', needs_improvement: 'orange', unsatisfactory: 'red' };
const STATUS_LABELS = { draft: 'Қоралама', self_review: 'Ўз-баҳо', manager_review: 'Раҳбар баҳоси', completed: 'Тугалланди' };
const STATUS_COLORS = { draft: 'gray', self_review: 'yellow', manager_review: 'blue', completed: 'green' };

const DEFAULT_KPI = { name: '', target: '', actual: '', unit: '%', weight: 1, score: 0 };

function ScoreBar({ score }) {
  const color = score >= 80 ? 'bg-green-500' : score >= 60 ? 'bg-blue-500' : score >= 40 ? 'bg-yellow-500' : 'bg-red-500';
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
        <div className={color + ' h-full rounded-full transition-all'} style={{ width: Math.min(score, 100) + '%' }} />
      </div>
      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 w-8 text-right">{Math.round(score)}%</span>
    </div>
  );
}

function ReviewCard({ review, onEdit, onDelete, onComplete, canManage }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-purple-100 dark:bg-purple-900/40 flex items-center justify-center text-purple-700 dark:text-purple-400 font-bold text-sm">
            {review.employeeId?.firstName?.[0]}{review.employeeId?.lastName?.[0]}
          </div>
          <div>
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              {review.employeeId?.lastName} {review.employeeId?.firstName}
            </div>
            <div className="text-xs text-slate-400">{review.period} · {PERIOD_TYPE[review.periodType]}</div>
            {review.employeeId?.position && (
              <div className="text-xs text-slate-400">{review.employeeId.position}</div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          {review.rating && <StatusBadge color={RATING_COLORS[review.rating]}>{RATING_LABELS[review.rating]}</StatusBadge>}
          <StatusBadge color={STATUS_COLORS[review.status]}>{STATUS_LABELS[review.status]}</StatusBadge>
          {canManage && review.status !== 'completed' && (
            <button onClick={() => onEdit(review)}
              className="p-1.5 text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg transition-colors">
              <Pencil className="w-4 h-4" />
            </button>
          )}
          {canManage && (
            <button onClick={() => onDelete(review._id)}
              className="p-1.5 text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-colors">
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          <button onClick={() => setExpanded(!expanded)}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition-colors">
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div className="mt-3">
        <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
          <span>Умумий балл</span>
          <span className="font-semibold">{Math.round(review.overallScore || 0)}/100</span>
        </div>
        <ScoreBar score={review.overallScore || 0} />
      </div>

      {expanded && (
        <div className="mt-4 space-y-3 pt-3 border-t border-slate-100 dark:border-slate-700">
          {(review.kpis || []).length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">KPI Кўрсаткичлари</div>
              {review.kpis.map((kpi, i) => (
                <div key={i} className="space-y-1 bg-slate-50 dark:bg-slate-700/30 rounded-lg p-2.5">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-700 dark:text-slate-300 font-medium">{kpi.name}</span>
                    <span className="text-slate-400 text-xs">
                      {kpi.actual !== undefined && kpi.actual !== '' ? kpi.actual : '—'} / {kpi.target || '—'} {kpi.unit}
                    </span>
                  </div>
                  <ScoreBar score={kpi.score || 0} />
                </div>
              ))}
            </div>
          )}
          {review.reviewerComment && (
            <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg text-sm text-blue-800 dark:text-blue-300">
              <span className="font-medium">Раҳбар изоҳи: </span>{review.reviewerComment}
            </div>
          )}
          {review.selfComment && (
            <div className="p-3 bg-slate-50 dark:bg-slate-700/40 rounded-lg text-sm text-slate-700 dark:text-slate-300">
              <span className="font-medium">Ходим изоҳи: </span>{review.selfComment}
            </div>
          )}
          {review.status !== 'completed' && canManage && onComplete && (
            <Button onClick={() => onComplete(review._id)} size="sm" icon={<Check size={14} />} variant="secondary">
              Тугатиш
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export default function HrmPerformanceReview({ employees = [] }) {
  const qc = useQueryClient();
  const notify = useNotify();
  const confirm = useConfirm();
  const { hasRole } = useAuthStore();
  const canManage = hasRole('admin', 'super_admin', 'supervisor');
  const [showModal, setShowModal] = useState(false);
  const [editingReview, setEditingReview] = useState(null);
  const [empFilter, setEmpFilter] = useState('');
  const [periodFilter, setPeriodFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['hrm-performance', empFilter, periodFilter, statusFilter],
    queryFn: () => api.get('/hrm/performance', {
      params: {
        employeeId: empFilter || undefined,
        period: periodFilter || undefined,
        status: statusFilter || undefined,
        limit: 200,
      },
    }),
    select: r => r.data?.data || r.data || [],
  });
  const reviews = data || [];

  const { register, handleSubmit, reset, control, formState: { isSubmitting } } = useForm({
    defaultValues: { employeeId: '', period: '', periodType: 'quarterly', rating: 'satisfactory', reviewerComment: '', selfComment: '', kpis: [{ ...DEFAULT_KPI }] },
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'kpis' });

  const saveMut = useMutation({
    mutationFn: p => editingReview
      ? api.put('/hrm/performance/' + editingReview._id, p)
      : api.post('/hrm/performance', p),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hrm-performance'] });
      notify.success(editingReview ? 'Янгиланди' : 'KPI баҳоси яратилди');
      setShowModal(false);
    },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const completeMut = useMutation({
    mutationFn: id => api.post('/hrm/performance/' + id + '/complete', { status: 'completed' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['hrm-performance'] }); notify.success('Баҳо тугалланди'); },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const deleteMut = useMutation({
    mutationFn: id => api.delete('/hrm/performance/' + id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['hrm-performance'] }); notify.success('Ўчирилди'); },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const openCreate = () => {
    setEditingReview(null);
    reset({ employeeId: '', period: new Date().toISOString().slice(0, 7), periodType: 'monthly', rating: 'satisfactory', reviewerComment: '', selfComment: '', kpis: [{ ...DEFAULT_KPI }] });
    setShowModal(true);
  };

  const openEdit = review => {
    setEditingReview(review);
    reset({
      employeeId: review.employeeId?._id || review.employeeId,
      period: review.period,
      periodType: review.periodType,
      rating: review.rating,
      reviewerComment: review.reviewerComment || '',
      selfComment: review.selfComment || '',
      kpis: review.kpis?.length ? review.kpis.map(k => ({ ...k })) : [{ ...DEFAULT_KPI }],
    });
    setShowModal(true);
  };

  const handleDelete = async id => {
    const ok = await confirm('Ушбу KPI баҳосини ўчиришни хоҳлайсизми?');
    if (ok) deleteMut.mutate(id);
  };

  const avgScore = reviews.length ? Math.round(reviews.reduce((s, r) => s + (r.overallScore || 0), 0) / reviews.length) : 0;
  const excellent = reviews.filter(r => r.rating === 'excellent').length;
  const completed = reviews.filter(r => r.status === 'completed').length;

  return (
    <div className="space-y-5">
      {reviews.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-purple-50 dark:bg-purple-900/20 rounded-xl p-4 flex items-center gap-3">
            <Target className="w-5 h-5 text-purple-600 shrink-0" />
            <div>
              <div className="text-2xl font-bold text-purple-700 dark:text-purple-400">{reviews.length}</div>
              <div className="text-xs text-slate-500">Жами баҳолар</div>
            </div>
          </div>
          <div className="bg-yellow-50 dark:bg-yellow-900/20 rounded-xl p-4 flex items-center gap-3">
            <TrendingUp className="w-5 h-5 text-yellow-600 shrink-0" />
            <div>
              <div className="text-2xl font-bold text-yellow-700 dark:text-yellow-400">{avgScore}%</div>
              <div className="text-xs text-slate-500">Ўртача балл</div>
            </div>
          </div>
          <div className="bg-green-50 dark:bg-green-900/20 rounded-xl p-4 flex items-center gap-3">
            <Award className="w-5 h-5 text-green-600 shrink-0" />
            <div>
              <div className="text-2xl font-bold text-green-700 dark:text-green-400">{excellent}</div>
              <div className="text-xs text-slate-500">Аъло баҳо</div>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-3 items-center">
        <select value={empFilter} onChange={e => setEmpFilter(e.target.value)}
          className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none">
          <option value="">Барча ходимлар</option>
          {employees.map(e => <option key={e._id} value={e._id}>{e.lastName} {e.firstName}</option>)}
        </select>
        <input
          type="month"
          value={periodFilter}
          onChange={e => setPeriodFilter(e.target.value)}
          placeholder="Давр"
          className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none"
        />
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
          className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none">
          <option value="">Барча ҳолатлар</option>
          {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        {canManage && (
          <Button onClick={openCreate} size="sm" icon={<Plus size={14} />}>KPI баҳо яратиш</Button>
        )}
      </div>

      {isLoading ? <TableCardSkeleton rows={6} cols={6} /> : reviews.length === 0 ? (
        <EmptyState
          icon={Target}
          title="KPI баҳолари йўқ"
          description="Ходимлар учун KPI/OKR баҳолаш яратинг"
          action={canManage ? <Button icon={<Plus size={14} />} onClick={openCreate}>KPI баҳо яратиш</Button> : null}
        />
      ) : (
        <div className="space-y-3">
          {reviews.map(r => (
            <ReviewCard
              key={r._id}
              review={r}
              canManage={canManage}
              onEdit={openEdit}
              onDelete={handleDelete}
              onComplete={id => completeMut.mutate(id)}
            />
          ))}
        </div>
      )}

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editingReview ? 'KPI Баҳосини таҳрирлаш' : 'KPI / OKR Баҳоси'} size="lg">
        <form onSubmit={handleSubmit(d => saveMut.mutate(d))} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Ходим *</label>
              <select {...register('employeeId', { required: true })}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none">
                <option value="">Танланг...</option>
                {employees.map(e => <option key={e._id} value={e._id}>{e.lastName} {e.firstName}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Давр *</label>
              <input {...register('period', { required: true })} type="month"
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Давр тури</label>
              <select {...register('periodType')}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none">
                {Object.entries(PERIOD_TYPE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">KPI кўрсаткичлари</label>
              <button type="button" onClick={() => append({ ...DEFAULT_KPI })}
                className="text-xs flex items-center gap-1 text-blue-600 hover:text-blue-700">
                <Plus className="w-3.5 h-3.5" /> Қўшиш
              </button>
            </div>
            <div className="space-y-2">
              {fields.map((field, i) => (
                <div key={field.id} className="grid grid-cols-12 gap-2 items-center bg-slate-50 dark:bg-slate-700/40 rounded-lg p-2.5">
                  <div className="col-span-3">
                    <input {...register('kpis.' + i + '.name', { required: true })} placeholder="Кўрсаткич" className="w-full px-2 py-1.5 border border-slate-300 dark:border-slate-600 rounded text-sm bg-white dark:bg-slate-800 focus:outline-none" />
                  </div>
                  <div className="col-span-2">
                    <input {...register('kpis.' + i + '.target')} placeholder="Мақсад" type="number" className="w-full px-2 py-1.5 border border-slate-300 dark:border-slate-600 rounded text-sm bg-white dark:bg-slate-800 focus:outline-none" />
                  </div>
                  <div className="col-span-2">
                    <input {...register('kpis.' + i + '.actual')} placeholder="Факт" type="number" className="w-full px-2 py-1.5 border border-slate-300 dark:border-slate-600 rounded text-sm bg-white dark:bg-slate-800 focus:outline-none" />
                  </div>
                  <div className="col-span-1">
                    <input {...register('kpis.' + i + '.unit')} placeholder="%" className="w-full px-2 py-1.5 border border-slate-300 dark:border-slate-600 rounded text-sm bg-white dark:bg-slate-800 focus:outline-none" />
                  </div>
                  <div className="col-span-2">
                    <input {...register('kpis.' + i + '.score')} placeholder="Балл 0-100" type="number" min="0" max="100" className="w-full px-2 py-1.5 border border-slate-300 dark:border-slate-600 rounded text-sm bg-white dark:bg-slate-800 focus:outline-none" />
                  </div>
                  <div className="col-span-1">
                    <input {...register('kpis.' + i + '.weight')} placeholder="Вазн" type="number" min="0.1" step="0.1" className="w-full px-2 py-1.5 border border-slate-300 dark:border-slate-600 rounded text-sm bg-white dark:bg-slate-800 focus:outline-none" />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    {fields.length > 1 && (
                      <button type="button" onClick={() => remove(i)} className="p-1 text-red-400 hover:text-red-600 rounded">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Умумий баҳо</label>
              <select {...register('rating')}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none">
                {Object.entries(RATING_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Раҳбар изоҳи</label>
            <textarea {...register('reviewerComment')} rows={2}
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none resize-none" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Ходим ўз-баҳоси</label>
            <textarea {...register('selfComment')} rows={2}
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none resize-none" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowModal(false)}>Бекор</Button>
            <Button type="submit" loading={isSubmitting || saveMut.isPending}>Сақлаш</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
