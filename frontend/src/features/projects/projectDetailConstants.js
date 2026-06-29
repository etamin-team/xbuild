import { CheckCircle2, Clock, PauseCircle, XCircle } from 'lucide-react';

export const stageStatusIcon = {
  planned: <Clock size={14} className="text-slate-400" />,
  in_progress: <div className="w-3.5 h-3.5 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />,
  completed: <CheckCircle2 size={14} className="text-emerald-500" />,
  on_hold: <PauseCircle size={14} className="text-amber-500" />,
  cancelled: <XCircle size={14} className="text-red-400" />,
};

export const aptStatusColor = {
  available: 'bg-emerald-100 text-emerald-800',
  reserved: 'bg-amber-100 text-amber-800',
  sold: 'bg-blue-100 text-blue-800',
  blocked: 'bg-red-100 text-red-800',
};

export const aptStatusLabel = {
  available: 'Бўш', reserved: 'Банд', sold: 'Сотилган', blocked: 'Блокланган',
};
