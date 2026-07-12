import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Plus, Briefcase, Users, ChevronRight, X, Pencil, Star } from 'lucide-react';
import api from '../../api';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { StatusBadge } from '../../components/common/Badge';
import { EmptyState } from '../../components/common/EmptyState';
import { CardGridSkeleton } from '../../components/common/Skeleton';
import { formatCurrency, formatDate } from '../../utils/format';
import { useNotify } from '../../hooks/useNotify';
import { useConfirm } from '../../hooks/useConfirm';
import { SumInput } from '../../components/common/SumInput';

const VAC_STATUS   = { open: 'Очиқ', in_progress: 'Жараёнда', closed: 'Ёпиқ', on_hold: 'Тўхтатилган' };
const VAC_COLORS   = { open: 'green', in_progress: 'blue', closed: 'gray', on_hold: 'yellow' };
const CONTRACT_MAP = { full_time: 'Штат', part_time: 'Ярим штат', contract: 'Шартнома', intern: 'Стажёр' };
const STAGES       = ['new', 'screening', 'interview', 'test', 'offer', 'hired', 'rejected'];
const STAGE_LABELS = { new: 'Янги', screening: 'Скрининг', interview: 'Суҳбат', test: 'Тест', offer: 'Таклиф', hired: 'Қабул', rejected: 'Рад' };
const STAGE_COLORS = { new: '#94a3b8', screening: '#3b82f6', interview: '#8b5cf6', test: '#f59e0b', offer: '#10b981', hired: '#059669', rejected: '#ef4444' };
const SOURCE_LABELS = { website: 'Сайт', referral: 'Тавсия', linkedin: 'LinkedIn', headhunter: 'HeadHunter', walk_in: 'Юзма-юз', other: 'Бошқа' };

export default function HrmRecruitment({ departments = [] }) {
  const qc = useQueryClient();
  const notify = useNotify();
  const confirm = useConfirm();
  const [view, setView] = useState('vacancies');
  const [selectedVacancy, setSelectedVacancy] = useState(null);
  const [showVacModal, setShowVacModal] = useState(false);
  const [showCandModal, setShowCandModal] = useState(false);
  const [editingVac, setEditingVac] = useState(null);

  const { data: vacData, isLoading: vacLoading } = useQuery({
    queryKey: ['hrm-vacancies'],
    queryFn: () => api.get('/hrm/vacancies', { params: { limit: 100 } }),
    select: r => r.data?.data || r.data || [],
  });
  const vacancies = vacData || [];

  const { data: candData, isLoading: candLoading } = useQuery({
    queryKey: ['hrm-candidates', selectedVacancy],
    queryFn: () => api.get('/hrm/candidates', { params: { vacancyId: selectedVacancy || '', limit: 300 } }),
    select: r => r.data?.data || r.data || [],
    enabled: view === 'pipeline',
  });
  const candidates = candData || [];

  const vacForm = useForm();
  const { watch: vacWatch, setValue: vacSetValue } = vacForm;
  const candForm = useForm();
  const { watch: candWatch, setValue: candSetValue } = candForm;

  const normalizeVacancyPayload = (payload) => {
    const next = { ...payload };
    if (!next.departmentId) delete next.departmentId;
    if (!next.salaryFrom) next.salaryFrom = 0;
    if (!next.salaryTo) next.salaryTo = 0;
    return next;
  };

  const saveVacMut = useMutation({
    mutationFn: p => {
      const payload = normalizeVacancyPayload(p);
      return editingVac
        ? api.put('/hrm/vacancies/' + editingVac._id, payload)
        : api.post('/hrm/vacancies', payload);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['hrm-vacancies'] }); qc.invalidateQueries({ queryKey: ['hrm-vacancy-stats'] }); notify.success('Сақланди'); setShowVacModal(false); },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const deleteVacMut = useMutation({
    mutationFn: id => api.delete('/hrm/vacancies/' + id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['hrm-vacancies'] }); notify.success('Ўчирилди'); },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const saveCandMut = useMutation({
    mutationFn: p => api.post('/hrm/candidates', p),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['hrm-candidates', selectedVacancy] }); notify.success('Номзод қўшилди'); setShowCandModal(false); },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const stageMut = useMutation({
    mutationFn: ({ id, stage }) => api.post('/hrm/candidates/' + id + '/stage', { stage }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['hrm-candidates', selectedVacancy] }); },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const openVacCreate = () => { setEditingVac(null); vacForm.reset({ title: '', departmentId: '', contractType: 'full_time', salaryFrom: '', salaryTo: '', status: 'open', description: '', requirements: '' }); setShowVacModal(true); };
  const openVacEdit = v => { setEditingVac(v); vacForm.reset({ title: v.title, departmentId: v.departmentId?._id || '', contractType: v.contractType || 'full_time', salaryFrom: v.salaryFrom || '', salaryTo: v.salaryTo || '', status: v.status, description: v.description || '', requirements: v.requirements || '' }); setShowVacModal(true); };

  const openPipeline = vac => { setSelectedVacancy(vac._id); setView('pipeline'); };

  const groupByStage = stage => candidates.filter(c => c.stage === stage);
  const getNextStages = (currentStage) => {
    const currentIdx = STAGES.indexOf(currentStage);
    if (currentIdx === -1) return [];
    return STAGES.slice(currentIdx + 1).filter(s => s !== 'rejected');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 items-center">
        <div className="flex gap-1 bg-slate-100 dark:bg-slate-800/60 rounded-lg p-1">
          <button onClick={() => setView('vacancies')} className={['px-3 py-1.5 rounded-md text-sm font-medium transition-all', view === 'vacancies' ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm' : 'text-slate-500'].join(' ')}>
            Вакансиялар
          </button>
          <button onClick={() => { setView('pipeline'); }} className={['px-3 py-1.5 rounded-md text-sm font-medium transition-all', view === 'pipeline' ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm' : 'text-slate-500'].join(' ')}>
            Номзодлар
          </button>
        </div>
        {view === 'vacancies' && <Button onClick={openVacCreate} size="sm" icon={Plus}>Вакансия қўшиш</Button>}
        {view === 'pipeline' && (
          <>
            <select value={selectedVacancy || ''} onChange={e => setSelectedVacancy(e.target.value || null)}
              className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none">
              <option value="">Барча вакансиялар</option>
              {vacancies.map(v => <option key={v._id} value={v._id}>{v.title}</option>)}
            </select>
            <Button onClick={() => { candForm.reset({ vacancyId: selectedVacancy || '', firstName: '', lastName: '', phone: '', email: '', source: 'other', expectedSalary: '', notes: '' }); setShowCandModal(true); }} size="sm" icon={Plus}>Номзод қўшиш</Button>
          </>
        )}
      </div>

      {view === 'vacancies' && (
        vacLoading ? <CardGridSkeleton count={6} /> : vacancies.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title="Вакансиялар йўқ"
            description="Рекрутинг учун вакансия яратинг"
            action={<Button icon={<Plus size={15} />} onClick={openVacCreate}>Вакансия қўшиш</Button>}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {vacancies.map(v => (
              <div key={v._id} className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">{v.title}</div>
                    <div className="text-xs text-slate-400 mt-0.5">{v.departmentId?.name || 'Бўлим белгиланмаган'}</div>
                  </div>
                  <StatusBadge color={VAC_COLORS[v.status]}>{VAC_STATUS[v.status]}</StatusBadge>
                </div>
                <div className="flex flex-wrap gap-2 text-xs text-slate-500">
                  <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-700 rounded">{CONTRACT_MAP[v.contractType]}</span>
                  {v.salaryFrom > 0 && <span className="px-2 py-0.5 bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-400 rounded">{formatCurrency(v.salaryFrom)} — {formatCurrency(v.salaryTo)}</span>}
                </div>
                {v.deadline && <div className="text-xs text-slate-400">Муддат: {formatDate(v.deadline)}</div>}
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-700">
                  <div className="flex items-center gap-1 text-sm text-slate-600 dark:text-slate-400">
                    <Users className="w-4 h-4" />
                    <span>{v.candidatesCount || 0} номзод</span>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => openVacEdit(v)} className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg transition-colors"><Pencil className="w-4 h-4" /></button>
                    <button onClick={() => confirm({ title: 'Вакансияни ўчиришни тасдиқлайсизми?', onConfirm: () => deleteVacMut.mutate(v._id) })} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-colors"><X className="w-4 h-4" /></button>
                    <button onClick={() => openPipeline(v)} className="flex items-center gap-1 px-2 py-1 text-xs bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-lg hover:bg-blue-100 transition-colors">
                      Номзодлар <ChevronRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {view === 'pipeline' && (
        candLoading ? <CardGridSkeleton count={6} /> : (
          <div className="overflow-x-auto pb-4">
            <div className="flex gap-4 min-w-max">
              {STAGES.map(stage => {
                const stageCands = groupByStage(stage);
                return (
                  <div key={stage} className="w-60 flex-shrink-0">
                    <div className="flex items-center gap-2 mb-3 px-1">
                      <div className="w-2.5 h-2.5 rounded-full" style={{ background: STAGE_COLORS[stage] }} />
                      <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">{STAGE_LABELS[stage]}</span>
                      <span className="ml-auto text-xs text-slate-400 bg-slate-100 dark:bg-slate-700 rounded-full px-2 py-0.5">{stageCands.length}</span>
                    </div>
                    <div className="space-y-2 min-h-[120px]">
                      {stageCands.map(c => (
                        <div key={c._id} className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3">
                          <div className="font-medium text-sm text-slate-900 dark:text-slate-100">{c.lastName} {c.firstName}</div>
                          <div className="text-xs text-slate-400 mt-0.5">{c.vacancyId?.title || '—'}</div>
                          {c.phone && <div className="text-xs text-slate-500 mt-1">{c.phone}</div>}
                          <div className="flex items-center gap-1 mt-2">
                            {[1,2,3,4,5].map(s => <Star key={s} className={['w-3 h-3', s <= (c.rating || 0) ? 'text-yellow-400 fill-yellow-400' : 'text-slate-200 dark:text-slate-600'].join(' ')} />)}
                          </div>
                          <div className="flex gap-1 mt-2 flex-wrap">
                            {getNextStages(stage).map(s => (
                              <button key={s} onClick={() => stageMut.mutate({ id: c._id, stage: s })}
                                className="text-[10px] px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-600 text-slate-500 hover:border-blue-400 hover:text-blue-600 transition-colors">
                                → {STAGE_LABELS[s]}
                              </button>
                            ))}
                            {stage !== 'rejected' && stage !== 'hired' && (
                              <button onClick={() => stageMut.mutate({ id: c._id, stage: 'rejected' })}
                                className="text-[10px] px-1.5 py-0.5 rounded border border-red-200 text-red-400 hover:border-red-400 hover:text-red-600 transition-colors">Рад</button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )
      )}

      <Modal isOpen={showVacModal} onClose={() => setShowVacModal(false)} title={editingVac ? 'Вакансияни таҳрирлаш' : 'Янги вакансия'} size="lg">
        <form onSubmit={vacForm.handleSubmit(d => saveVacMut.mutate(d))} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Номи *</label>
            <input {...vacForm.register('title', { required: true })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Бўлим</label>
              <select {...vacForm.register('departmentId')} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none">
                <option value="">Танланмаган</option>
                {departments.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Шартнома</label>
              <select {...vacForm.register('contractType')} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none">
                {Object.entries(CONTRACT_MAP).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Маош дан (сўм)</label>
              <SumInput
                value={vacWatch('salaryFrom') ?? ''}
                onChange={(raw) => vacSetValue('salaryFrom', raw === '' ? '' : raw)}
                placeholder="0"
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Маош гача (сўм)</label>
              <SumInput
                value={vacWatch('salaryTo') ?? ''}
                onChange={(raw) => vacSetValue('salaryTo', raw === '' ? '' : raw)}
                placeholder="0"
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Ҳолат</label>
            <select {...vacForm.register('status')} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none">
              {Object.entries(VAC_STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Тавсиф</label>
            <textarea {...vacForm.register('description')} rows={2} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none resize-none" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Талаблар</label>
            <textarea {...vacForm.register('requirements')} rows={3} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none resize-none" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowVacModal(false)}>Бекор</Button>
            <Button type="submit" loading={saveVacMut.isPending}>Сақлаш</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={showCandModal} onClose={() => setShowCandModal(false)} title="Номзод қўшиш">
        <form onSubmit={candForm.handleSubmit(d => saveCandMut.mutate(d))} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Вакансия *</label>
            <select {...candForm.register('vacancyId', { required: true })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none">
              <option value="">Танланг...</option>
              {vacancies.map(v => <option key={v._id} value={v._id}>{v.title}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Фамилия *</label>
              <input {...candForm.register('lastName', { required: true })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Исм *</label>
              <input {...candForm.register('firstName', { required: true })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Телефон</label>
              <input {...candForm.register('phone')} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Манба</label>
              <select {...candForm.register('source')} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none">
                {Object.entries(SOURCE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Кутилаётган маош</label>
            <SumInput
              value={candWatch('expectedSalary') ?? ''}
              onChange={(raw) => candSetValue('expectedSalary', raw === '' ? '' : raw)}
              placeholder="0"
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Изоҳ</label>
            <textarea {...candForm.register('notes')} rows={2} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none resize-none" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowCandModal(false)}>Бекор</Button>
            <Button type="submit" loading={saveCandMut.isPending}>Сақлаш</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
