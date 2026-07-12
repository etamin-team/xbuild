import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Plus, Check, X, CalendarOff, Clock, CheckCircle2, XCircle, Trash2, Pencil, AlertCircle } from 'lucide-react';
import api from '../../api';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { StatusBadge } from '../../components/common/Badge';
import { EmptyState } from '../../components/common/EmptyState';
import { LoadingOverlay } from '../../components/common/Spinner';
import { TableCardSkeleton } from '../../components/common/Skeleton';
import { formatDate } from '../../utils/format';
import { useNotify } from '../../hooks/useNotify';
import { useConfirm } from '../../hooks/useConfirm';
import { useAuthStore } from '../../store/authStore';

const TYPE_LABELS   = { annual: 'Йиллик', sick: 'Касаллик', unpaid: 'Ҳақсиз', maternity: 'Декрет', paternity: 'Оталик', study: 'Ўқиш', other: 'Бошқа' };
const STATUS_LABELS = { pending: 'Кутилмоқда', approved: 'Тасдиқланди', rejected: 'Рад этилди', cancelled: 'Бекор' };
const STATUS_COLORS = { pending: 'yellow', approved: 'green', rejected: 'red', cancelled: 'gray' };

export default function HrmLeaves({ employees = [] }) {
  const qc = useQueryClient();
  const notify = useNotify();
  const confirm = useConfirm();
  const { hasRole } = useAuthStore();
  const canApprove = hasRole('admin', 'super_admin', 'supervisor');
  const [showModal, setShowModal] = useState(false);
  const [editingLeave, setEditingLeave] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const currentYear = new Date().getFullYear();

  const { data: stats } = useQuery({
    queryKey: ['hrm-leaves-stats', currentYear],
    queryFn: () => api.get('/hrm/leaves/stats', { params: { year: currentYear } }),
    select: r => r.data?.data || r.data,
  });

  const { data: balance = [] } = useQuery({
    queryKey: ['hrm-leaves-balance', currentYear],
    queryFn: () => api.get('/hrm/leaves/balance', { params: { year: currentYear } }),
    select: r => r.data?.data || r.data || [],
  });

  const { data, isLoading } = useQuery({
    queryKey: ['hrm-leaves', statusFilter],
    queryFn: () => api.get('/hrm/leaves', { params: { status: statusFilter || undefined, limit: 200 } }),
    select: r => r.data?.data || r.data || [],
  });
  const leaves = data || [];

  const { register, handleSubmit, reset, formState: { isSubmitting } } = useForm();

  const saveMut = useMutation({
    mutationFn: p => editingLeave
      ? api.put('/hrm/leaves/' + editingLeave._id, p)
      : api.post('/hrm/leaves', p),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hrm-leaves'] });
      qc.invalidateQueries({ queryKey: ['hrm-leaves-stats'] });
      qc.invalidateQueries({ queryKey: ['hrm-leaves-balance'] });
      notify.success(editingLeave ? 'Янгиланди' : 'Таътил сўрови қўшилди');
      setShowModal(false);
    },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const approveMut = useMutation({
    mutationFn: id => api.post('/hrm/leaves/' + id + '/approve'),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hrm-leaves'] });
      qc.invalidateQueries({ queryKey: ['hrm-leaves-stats'] });
      qc.invalidateQueries({ queryKey: ['hrm-leaves-balance'] });
      notify.success('Тасдиқланди');
    },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const rejectMut = useMutation({
    mutationFn: ({ id, reason }) => api.post('/hrm/leaves/' + id + '/reject', { rejectionReason: reason }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hrm-leaves'] });
      qc.invalidateQueries({ queryKey: ['hrm-leaves-stats'] });
      notify.success('Рад этилди');
      setRejectTarget(null);
      setRejectReason('');
    },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const deleteMut = useMutation({
    mutationFn: id => api.delete('/hrm/leaves/' + id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hrm-leaves'] });
      qc.invalidateQueries({ queryKey: ['hrm-leaves-stats'] });
      notify.success('Ўчирилди');
    },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const openCreate = () => {
    setEditingLeave(null);
    reset({ employeeId: '', type: 'annual', startDate: '', endDate: '', reason: '' });
    setShowModal(true);
  };

  const openEdit = l => {
    setEditingLeave(l);
    reset({
      employeeId: l.employeeId?._id || l.employeeId,
      type: l.type,
      startDate: l.startDate?.slice(0, 10) || '',
      endDate: l.endDate?.slice(0, 10) || '',
      reason: l.reason || '',
    });
    setShowModal(true);
  };

  const handleDelete = async id => {
    const ok = await confirm('Ушбу таътил сўровини ўчиришни хоҳлайсизми?');
    if (ok) deleteMut.mutate(id);
  };

  const statsCards = [
    { label: 'Кутилмоқда', value: stats?.pending ?? '—', icon: Clock, color: 'text-yellow-600', bg: 'bg-yellow-50 dark:bg-yellow-900/20' },
    { label: 'Тасдиқланди', value: stats?.approved ?? '—', icon: CheckCircle2, color: 'text-green-600', bg: 'bg-green-50 dark:bg-green-900/20' },
    { label: 'Рад этилди', value: stats?.rejected ?? '—', icon: XCircle, color: 'text-red-600', bg: 'bg-red-50 dark:bg-red-900/20' },
    { label: `Жами кун (${currentYear})`, value: stats?.totalDays ?? '—', icon: CalendarOff, color: 'text-blue-600', bg: 'bg-blue-50 dark:bg-blue-900/20' },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {statsCards.map(({ label, value, icon: Icon, color, bg }) => (
          <div key={label} className={`${bg} rounded-xl p-4 flex items-center gap-3`}>
            <Icon className={`w-5 h-5 ${color} shrink-0`} />
            <div>
              <div className={`text-2xl font-bold ${color}`}>{value}</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{label}</div>
            </div>
          </div>
        ))}
      </div>

      {balance.length > 0 && (
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-3">
            Йиллик таътил баланси ({currentYear})
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {balance.map(b => {
              const emp = employees.find(e => e._id === b.employeeId);
              const pct = Math.round((b.annualUsed / b.annualAllowance) * 100);
              return (
                <div key={b.employeeId} className="flex flex-col gap-1.5 p-3 bg-slate-50 dark:bg-slate-700/40 rounded-lg">
                  <div className="flex justify-between items-center">
                    <span className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                      {emp ? `${emp.lastName} ${emp.firstName}` : b.employeeId}
                    </span>
                    <span className="text-xs text-slate-500 shrink-0 ml-2">
                      {b.annualUsed}/{b.annualAllowance} кун
                    </span>
                  </div>
                  <div className="h-2 bg-slate-200 dark:bg-slate-600 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${pct >= 90 ? 'bg-red-500' : pct >= 70 ? 'bg-yellow-500' : 'bg-green-500'}`}
                      style={{ width: `${Math.min(pct, 100)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-xs text-slate-400">
                    <span>Ишлатилди: {b.annualUsed}</span>
                    <span className={b.annualRemaining < 3 ? 'text-red-500 font-semibold' : 'text-green-600'}>
                      Қолди: {b.annualRemaining}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <div className="flex flex-wrap gap-3 items-center mb-3">
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none">
            <option value="">Барча ҳолатлар</option>
            {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <Button onClick={openCreate} size="sm" icon={<Plus size={14} />}>Таътил сўрови</Button>
        </div>

        {isLoading ? <TableCardSkeleton rows={6} cols={6} /> : leaves.length === 0 ? (
          <EmptyState icon={CalendarOff} title="Таътил сўровлари йўқ" description="Ходимларнинг таътил сўровлари бу ерда кўринади" />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-slate-500">Ходим</th>
                  <th className="px-4 py-3 text-left font-medium text-slate-500">Тури</th>
                  <th className="px-4 py-3 text-left font-medium text-slate-500">Бошланиш</th>
                  <th className="px-4 py-3 text-left font-medium text-slate-500">Тугаш</th>
                  <th className="px-4 py-3 text-center font-medium text-slate-500">Кунлар</th>
                  <th className="px-4 py-3 text-left font-medium text-slate-500">Ҳолат</th>
                  <th className="px-4 py-3 text-center font-medium text-slate-500">Амаллар</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {leaves.map(l => (
                  <tr key={l._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                      {l.employeeId?.lastName} {l.employeeId?.firstName}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{TYPE_LABELS[l.type] || l.type}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{formatDate(l.startDate)}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{formatDate(l.endDate)}</td>
                    <td className="px-4 py-3 text-center font-medium text-slate-700 dark:text-slate-300">{l.days}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        <StatusBadge color={STATUS_COLORS[l.status]}>{STATUS_LABELS[l.status] || l.status}</StatusBadge>
                        {l.status === 'rejected' && l.rejectionReason && (
                          <span className="text-xs text-red-500">{l.rejectionReason}</span>
                        )}
                        {l.reason && l.status === 'pending' && (
                          <span className="text-xs text-slate-400 italic">"{l.reason}"</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-center gap-1">
                        {l.status === 'pending' && (
                          <>
                            <button onClick={() => openEdit(l)}
                              className="p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors" title="Таҳрирлаш">
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {canApprove && (
                              <>
                                <button onClick={() => approveMut.mutate(l._id)}
                                  className="p-1.5 text-green-600 hover:bg-green-50 dark:hover:bg-green-900/30 rounded-lg transition-colors" title="Тасдиқлаш">
                                  <Check className="w-4 h-4" />
                                </button>
                                <button onClick={() => { setRejectTarget(l._id); setRejectReason(''); }}
                                  className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-colors" title="Рад этиш">
                                  <X className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </>
                        )}
                        {(l.status === 'pending' || l.status === 'rejected') && (
                          <button onClick={() => handleDelete(l._id)}
                            className="p-1.5 text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-colors" title="Ўчириш">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editingLeave ? 'Таътилни таҳрирлаш' : 'Таътил сўрови'}>
        <form onSubmit={handleSubmit(d => saveMut.mutate(d))} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Ходим *</label>
            <select {...register('employeeId', { required: true })}
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500">
              <option value="">Танланг...</option>
              {employees.map(e => <option key={e._id} value={e._id}>{e.lastName} {e.firstName}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Таътил тури</label>
            <select {...register('type')}
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500">
              {Object.entries(TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Бошланиш *</label>
              <input {...register('startDate', { required: true })} type="date"
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Тугаш *</label>
              <input {...register('endDate', { required: true })} type="date"
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Сабаб</label>
            <textarea {...register('reason')} rows={2}
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowModal(false)}>Бекор</Button>
            <Button type="submit" loading={isSubmitting || saveMut.isPending}>Юбориш</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!rejectTarget} onClose={() => setRejectTarget(null)} title="Рад этиш сабаби">
        <div className="space-y-4">
          <div className="flex items-start gap-3 p-3 bg-red-50 dark:bg-red-900/20 rounded-lg">
            <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
            <p className="text-sm text-red-700 dark:text-red-300">
              Таътил сўровини рад этиш учун сабаб кўрсатинг (ихтиёрий).
            </p>
          </div>
          <textarea
            value={rejectReason}
            onChange={e => setRejectReason(e.target.value)}
            rows={3}
            placeholder="Рад этиш сабаби..."
            className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500 resize-none"
          />
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setRejectTarget(null)}>Бекор</Button>
            <Button
              variant="danger"
              loading={rejectMut.isPending}
              onClick={() => rejectMut.mutate({ id: rejectTarget, reason: rejectReason })}
            >
              Рад этиш
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
