import { X, Ban, AlertTriangle } from 'lucide-react';

export function CancelSaleModal({ sale, cancelReason, setCancelReason, onClose, cancelMut }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-red-100 rounded-xl flex items-center justify-center">
              <Ban size={15} className="text-red-600" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">Шартномани бекор қилиш</p>
              <p className="text-xs text-slate-400">{sale.contractNumber}</p>
            </div>
          </div>
          <button onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors">
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4">
          <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
            <AlertTriangle size={15} className="text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-800 space-y-1">
              <p className="font-semibold">Диққат! Бу амал қайтарилмайди:</p>
              <ul className="list-disc list-inside space-y-0.5 text-amber-700">
                <li>Квартира "Бўш" статусга ўтади</li>
                <li>Тўлов тарихи сақланиб қолади</li>
                <li>Шартнома "Бекор" деб белгиланади</li>
              </ul>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5">
              <p className="text-slate-400 mb-0.5">Мижоз</p>
              <p className="font-semibold text-slate-800">{sale.clientId?.firstName} {sale.clientId?.lastName}</p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5">
              <p className="text-slate-400 mb-0.5">Квартира</p>
              <p className="font-semibold text-slate-800">Кв. {sale.apartmentId?.number}</p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Бекор қилиш сабаби <span className="text-red-500">*</span>
            </label>
            <textarea
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              rows={3}
              placeholder="Масалан: Мижоз рад этди, молиявий муаммо..."
              className="w-full input text-sm resize-none"
              autoFocus
            />
          </div>
        </div>

        <div className="flex gap-2.5 px-5 pb-5">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-colors"
          >
            Орқага
          </button>
          <button
            disabled={!cancelReason.trim() || cancelMut.isPending}
            onClick={() => cancelMut.mutate(cancelReason)}
            className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-bold transition-colors"
          >
            {cancelMut.isPending ? 'Юборилмоқда...' : 'Ҳа, бекор қилиш'}
          </button>
        </div>
      </div>
    </div>
  );
}
