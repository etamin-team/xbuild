import { CheckCircle2, XCircle, AlertTriangle, Info, X } from 'lucide-react';
import { useUIStore } from '../../store/uiStore';
import { cn } from '../../utils/cn';

const CONFIG = {
  success: { icon: CheckCircle2, border: 'border-l-emerald-500', text: 'text-emerald-600' },
  error:   { icon: XCircle,       border: 'border-l-red-500',     text: 'text-red-600'     },
  warning: { icon: AlertTriangle, border: 'border-l-amber-500',   text: 'text-amber-600'   },
  info:    { icon: Info,          border: 'border-l-blue-500',    text: 'text-blue-600'    },
};

export function ToastContainer() {
  const { toasts, removeToast } = useUIStore();
  return (
    <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2 w-80 pointer-events-none">
      {toasts.map((t) => {
        const c = CONFIG[t.type] || CONFIG.info;
        const Icon = c.icon;
        return (
          <div key={t.id} className={cn('bg-white rounded-lg shadow-xl border border-l-4 p-4 pointer-events-auto', c.border)}>
            <div className="flex items-start gap-3">
              <Icon size={18} className={cn('mt-0.5 flex-shrink-0', c.text)} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-800">{t.title}</p>
                {t.message && <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{t.message}</p>}
              </div>
              <button onClick={() => removeToast(t.id)} className="text-slate-300 hover:text-slate-600 flex-shrink-0">
                <X size={14} />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
