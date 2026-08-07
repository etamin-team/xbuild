import { createContext, useContext, useState, useCallback } from 'react';
import { AlertTriangle, Trash2, CheckCircle, XCircle } from 'lucide-react';

const ConfirmContext = createContext(null);

function ConfirmDialog({ title, message, confirmText, cancelText, variant, onConfirm, onCancel }) {
  const variants = {
    danger:  { bg: 'bg-red-50',   icon: Trash2,         iconCls: 'text-red-500',   btn: 'bg-red-600 hover:bg-red-700 text-white' },
    warning: { bg: 'bg-amber-50', icon: AlertTriangle,   iconCls: 'text-amber-500', btn: 'bg-amber-500 hover:bg-amber-600 text-white' },
    success: { bg: 'bg-emerald-50', icon: CheckCircle,   iconCls: 'text-emerald-500', btn: 'bg-emerald-600 hover:bg-emerald-700 text-white' },
    default: { bg: 'bg-blue-50',  icon: AlertTriangle,   iconCls: 'text-blue-500',  btn: 'bg-blue-600 hover:bg-blue-700 text-white' },
  };
  const v = variants[variant] || variants.default;
  const Icon = v.icon;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(15,23,42,0.55)', backdropFilter: 'blur(4px)' }}
      onMouseDown={e => { if (e.target === e.currentTarget) onCancel(); }}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden"
        style={{ animation: 'confirmPop .18s cubic-bezier(.34,1.56,.64,1)' }}
      >
        <div className={`flex flex-col items-center pt-7 pb-5 px-6 ${v.bg}`}>
          <div className={`w-14 h-14 rounded-full bg-white shadow-sm flex items-center justify-center mb-3`}>
            <Icon size={26} className={v.iconCls} />
          </div>
          <h2 className="text-[17px] font-bold text-slate-900 text-center leading-snug">{title}</h2>
        </div>

        {message && (
          <div className="text-sm text-slate-500 text-center px-6 pt-4 pb-2 leading-relaxed whitespace-pre-line">
            {message}
          </div>
        )}

        <div className="flex gap-3 px-6 py-5">
          <button
            onClick={onCancel}
            className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
          >
            {cancelText || 'Бекор қилиш'}
          </button>
          <button
            onClick={onConfirm}
            className={`flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors ${v.btn}`}
          >
            {confirmText || 'Тасдиқлаш'}
          </button>
        </div>
      </div>

      <style>{`
        @keyframes confirmPop {
          from { opacity: 0; transform: scale(.92) translateY(8px); }
          to   { opacity: 1; transform: scale(1) translateY(0); }
        }
      `}</style>
    </div>
  );
}

export function ConfirmProvider({ children }) {
  const [dialog, setDialog] = useState(null);

  const confirm = useCallback((options) =>
    new Promise(resolve => setDialog({ ...options, resolve }))
  , []);

  const handleConfirm = () => { dialog?.resolve(true);  setDialog(null); };
  const handleCancel  = () => { dialog?.resolve(false); setDialog(null); };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {dialog && (
        <ConfirmDialog
          title={dialog.title}
          message={dialog.message}
          confirmText={dialog.confirmText}
          cancelText={dialog.cancelText}
          variant={dialog.variant || (dialog.danger ? 'danger' : 'default')}
          onConfirm={handleConfirm}
          onCancel={handleCancel}
        />
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  return useContext(ConfirmContext);
}
