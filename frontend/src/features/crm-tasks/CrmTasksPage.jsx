import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CheckSquare, Plus, Calendar, AlertTriangle, ChevronLeft, ChevronRight,
} from 'lucide-react';
import api from '../../api';
import { CRM_TASKS_CONFIG } from './apiConfig';
import { TYPE_CONFIG, STATUS_TABS } from './constants';
import { TaskModal } from './components/TaskModal';
import { TaskCard } from './components/TaskCard';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { LoadingOverlay } from '../../components/common/Spinner';

export default function CrmTasksPage({ apiConfig = CRM_TASKS_CONFIG }) {
  const { clientsApi, tasksApi, queryKey } = apiConfig;
  const qc = useQueryClient();
  const [showModal, setShowModal]     = useState(false);
  const [editTask, setEditTask]       = useState(null);
  const [statusFilter, setStatusFilter] = useState('pending');
  const [typeFilter, setTypeFilter]   = useState('');
  const [page, setPage]               = useState(1);

  const { data: taskData, isLoading } = useQuery({
    queryKey: [queryKey, page, statusFilter, typeFilter],
    queryFn: () => api.get(tasksApi, {
      params: {
        page, limit: 24,
        status: statusFilter || undefined,
        type:   typeFilter   || undefined,
      },
    }),
    select: r => r,
    keepPreviousData: true,
  });

  const { data: todayTasks = [] } = useQuery({
    queryKey: [`${queryKey}-today`],
    queryFn: () => api.get(`${tasksApi}/today`),
    select: r => r.data,
  });

  const { data: overdueTasks = [] } = useQuery({
    queryKey: [`${queryKey}-overdue`],
    queryFn: () => api.get(`${tasksApi}/overdue`),
    select: r => r.data,
  });

  const tasks      = taskData?.data       || [];
  const pagination = taskData?.pagination || {};

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: [queryKey] });
    qc.invalidateQueries({ queryKey: [`${queryKey}-today`] });
    qc.invalidateQueries({ queryKey: [`${queryKey}-overdue`] });
  };

  const completeMut = useMutation({
    mutationFn: (task) => api.put(`${tasksApi}/${task._id}`, { status: 'completed' }),
    onSuccess: invalidate,
  });

  const deleteMut = useMutation({
    mutationFn: (id) => api.delete(`${tasksApi}/${id}`),
    onSuccess: invalidate,
  });

  const openCreate = () => { setEditTask(null); setShowModal(true); };

  return (
    <PageWrapper
      title="CRM Вазифалар"
      subtitle="Мижозлар билан ишлаш ва вазифалар"
      actions={
        <button onClick={openCreate} className="btn-primary flex items-center gap-2">
          <Plus size={16} /> Вазифа қўшиш
        </button>
      }
    >

      {(overdueTasks.length > 0 || todayTasks.length > 0) && (
        <div className="flex flex-col sm:flex-row gap-2">
          {overdueTasks.length > 0 && (
            <div className="flex items-center gap-3 flex-1 rounded-2xl bg-red-50 border border-red-200 px-4 py-3">
              <div className="w-8 h-8 rounded-xl bg-red-100 flex items-center justify-center shrink-0">
                <AlertTriangle size={15} className="text-red-600" />
              </div>
              <div>
                <p className="text-sm font-bold text-red-800">Муддати ўтган</p>
                <p className="text-xs text-red-600">{overdueTasks.length} та вазифа бажарилмади</p>
              </div>
            </div>
          )}
          {todayTasks.length > 0 && (
            <div className="flex items-center gap-3 flex-1 rounded-2xl bg-blue-50 border border-blue-200 px-4 py-3">
              <div className="w-8 h-8 rounded-xl bg-blue-100 flex items-center justify-center shrink-0">
                <Calendar size={15} className="text-blue-600" />
              </div>
              <div>
                <p className="text-sm font-bold text-blue-800">Бугун</p>
                <p className="text-xs text-blue-600">{todayTasks.length} та вазифа бажарилиши керак</p>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">

        <div className="flex gap-1 bg-slate-100 rounded-2xl p-1 self-start">
          {STATUS_TABS.map(tab => (
            <button key={tab.id}
              onClick={() => { setStatusFilter(tab.id); setPage(1); }}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}>
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex gap-1.5 flex-wrap">
          <button
            onClick={() => { setTypeFilter(''); setPage(1); }}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
              typeFilter === ''
                ? 'bg-slate-800 text-white border-slate-800'
                : 'bg-white text-slate-500 border-slate-200 hover:border-slate-300'
            }`}>
            Барчаси
          </button>
          {Object.entries(TYPE_CONFIG).map(([k, v]) => (
            <button key={k}
              onClick={() => { setTypeFilter(k); setPage(1); }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                typeFilter === k
                  ? `${v.bg} ${v.border} ${v.color}`
                  : 'bg-white text-slate-500 border-slate-200 hover:border-slate-300'
              }`}>
              <v.Icon size={11} />
              {v.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20"><LoadingOverlay /></div>
      ) : tasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <div className="w-16 h-16 rounded-3xl bg-slate-100 flex items-center justify-center mb-4">
            <CheckSquare size={28} className="text-slate-300" />
          </div>
          <p className="text-base font-semibold text-slate-600 mb-1">Вазифалар топилмади</p>
          <p className="text-sm text-slate-400 mb-5">Янги вазифа қўшинг ёки фильтрни ўзгартиринг</p>
          <button onClick={openCreate} className="btn-primary flex items-center gap-2 text-sm">
            <Plus size={14} /> Биринчи вазифани яратиш
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {tasks.map(task => (
              <TaskCard
                key={task._id}
                task={task}
                onEdit={t   => { setEditTask(t); setShowModal(true); }}
                onComplete={t => completeMut.mutate(t)}
                onDelete={id  => deleteMut.mutate(id)}
              />
            ))}
          </div>

          {pagination.pages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-slate-500">Жами <span className="font-semibold text-slate-700">{pagination.total}</span> та вазифа</p>
              <div className="flex items-center gap-1">
                <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}
                  className="w-8 h-8 rounded-xl border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-50 disabled:opacity-40 transition">
                  <ChevronLeft size={14} />
                </button>
                <span className="px-3 py-1.5 text-xs font-semibold text-slate-700 min-w-12 text-center">
                  {page} / {pagination.pages}
                </span>
                <button disabled={page >= pagination.pages} onClick={() => setPage(p => p + 1)}
                  className="w-8 h-8 rounded-xl border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-50 disabled:opacity-40 transition">
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {showModal && (
        <TaskModal
          task={editTask}
          onClose={() => { setShowModal(false); setEditTask(null); }}
          onSuccess={invalidate}
          clientsApi={clientsApi}
          tasksApi={tasksApi}
        />
      )}
    </PageWrapper>
  );
}
