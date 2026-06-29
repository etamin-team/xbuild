import { X, Clock, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { formatDate } from '../../../utils/format';
import { TYPE_CONFIG, PRIORITY_CONFIG, STATUS_CONFIG } from '../constants';

export function TaskCard({ task, onEdit, onComplete, onDelete }) {
  const tc = TYPE_CONFIG[task.type]     || TYPE_CONFIG.other;
  const pc = PRIORITY_CONFIG[task.priority] || PRIORITY_CONFIG.medium;
  const sc = STATUS_CONFIG[task.status] || STATUS_CONFIG.pending;

  const isOverdue = task.status === 'pending' && new Date(task.dueDate) < new Date();
  const isDone    = task.status === 'completed' || task.status === 'cancelled';

  return (
    <div className={`relative bg-white rounded-2xl border overflow-hidden transition-shadow hover:shadow-md flex flex-col ${
      isOverdue ? 'border-red-200' : 'border-slate-200'
    }`}>
      <div className={`absolute left-0 top-0 bottom-0 w-1 ${pc.stripe}`} />

      <div className="pl-4 pr-4 pt-4 pb-3 flex flex-col gap-3 flex-1">

        <div className="flex items-center justify-between gap-2">
          <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-lg border ${tc.bg} ${tc.border} ${tc.color}`}>
            <tc.Icon size={11} />
            {tc.label}
          </span>
          <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-lg ${sc.bg} ${sc.text}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${sc.dot}`} />
            {sc.label}
          </span>
        </div>

        <p className={`text-sm font-semibold leading-snug line-clamp-2 ${isDone ? 'text-slate-400 line-through' : 'text-slate-800'}`}>
          {task.title}
        </p>

        {task.clientId && (
          <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2">
            <div className="w-6 h-6 rounded-full bg-slate-200 flex items-center justify-center shrink-0">
              <span className="text-[10px] font-bold text-slate-500">
                {(task.clientId.firstName?.[0] || '').toUpperCase()}
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-700 truncate">
                {task.clientId.firstName} {task.clientId.lastName}
              </p>
              <p className="text-[11px] text-slate-400">{task.clientId.phone}</p>
            </div>
          </div>
        )}

        {task.description && (
          <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">{task.description}</p>
        )}

        <div className="flex items-center justify-between mt-auto">
          <div className={`flex items-center gap-1.5 text-xs font-medium ${isOverdue ? 'text-red-600' : 'text-slate-400'}`}>
            {isOverdue ? <AlertTriangle size={11} /> : <Clock size={11} />}
            <span>{isOverdue ? 'Муддати ўтди · ' : ''}{formatDate(task.dueDate)}</span>
          </div>
          {task.priority && (
            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${pc.bg} ${pc.text}`}>
              {pc.label}
            </span>
          )}
        </div>
      </div>

      <div className="flex border-t border-slate-100">
        {!isDone && (
          <button onClick={() => onComplete(task)}
            className="flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 transition-colors">
            <CheckCircle2 size={13} />
            Тугатиш
          </button>
        )}
        <button onClick={() => onEdit(task)}
          className={`${isDone ? 'flex-1' : ''} flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors border-l border-slate-100`}>
          Таҳрир
        </button>
        <button onClick={() => onDelete(task._id)}
          className="flex items-center justify-center px-3 py-2.5 text-red-400 hover:bg-red-50 hover:text-red-600 transition-colors border-l border-slate-100">
          <X size={13} />
        </button>
      </div>
    </div>
  );
}
