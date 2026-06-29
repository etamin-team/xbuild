import { useQuery } from '@tanstack/react-query';
import { X, BadgeCheck, UserRound, Loader2, History, Ban, AlertTriangle, Phone } from 'lucide-react';
import api from '../../../api';
import { useApartmentsApi } from '../apiConfig';
import { formatDate } from '../../../utils/format';
import { PAYMENT_TYPE_LABELS } from '../constants';

export function ApartmentHistoryModal({ aptId, aptNumber, onClose }) {
  const cfg = useApartmentsApi();
  const { data: history = [], isLoading } = useQuery({
    queryKey: ['sales-apt-history', aptId],
    queryFn: () => api.get(`${cfg.apartmentsApi}/${aptId}/history`),
    select: (r) => r.data,
    enabled: !!aptId,
  });

  const fmtMoney = (n) => new Intl.NumberFormat('uz-UZ').format(Math.round(n || 0));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-blue-100 rounded-xl flex items-center justify-center">
              <History size={15} className="text-blue-600" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">Сотув тарихи</p>
              <p className="text-xs text-slate-400">Квартира №{aptNumber}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors">
            <X size={16} />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 px-5 py-4">
          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 size={24} className="animate-spin text-slate-400" />
            </div>
          ) : !history.length ? (
            <div className="flex flex-col items-center justify-center py-12 text-slate-400">
              <History size={36} className="mb-3 opacity-30" />
              <p className="text-sm font-medium text-slate-500">Сотув тарихи мавжуд эмас</p>
              <p className="text-xs text-slate-400 mt-1">Бу квартира ҳали сотилмаган</p>
            </div>
          ) : (
            <div className="space-y-3">
              {history.map((item, idx) => {
                const isCancelled = item.status === 'cancelled';
                const isCompleted = item.status === 'completed';
                return (
                  <div
                    key={item.saleId || idx}
                    className={`rounded-2xl border p-4 ${
                      isCancelled ? 'border-red-200 bg-red-50/50'
                      : isCompleted ? 'border-emerald-200 bg-emerald-50/40'
                      : 'border-blue-200 bg-blue-50/40'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <span className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full ${
                        isCancelled ? 'bg-red-100 text-red-700'
                        : isCompleted ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-blue-100 text-blue-700'
                      }`}>
                        {isCancelled && <Ban size={10} />}
                        {isCompleted && <BadgeCheck size={10} />}
                        {!isCancelled && !isCompleted && <History size={10} />}
                        {isCancelled ? 'Бекор қилинган' : isCompleted ? 'Тўланган' : 'Фаол'}
                      </span>
                      <span className="text-xs font-mono text-slate-500">{item.contractNumber}</span>
                    </div>

                    <div className="flex items-center gap-2 mb-3">
                      <div className="w-8 h-8 rounded-xl bg-slate-200 flex items-center justify-center shrink-0">
                        <UserRound size={14} className="text-slate-500" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          {item.client?.firstName} {item.client?.lastName}
                        </p>
                        {item.client?.phone && (
                          <p className="text-xs text-slate-400 flex items-center gap-1">
                            <Phone size={9} /> {item.client.phone}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 mb-3">
                      <div className="bg-white/80 rounded-xl border border-slate-100 px-3 py-2">
                        <p className="text-[10px] text-slate-400 mb-0.5">Жами нарх</p>
                        <p className="text-xs font-bold text-slate-800">{fmtMoney(item.totalPrice)} сўм</p>
                      </div>
                      <div className={`rounded-xl border px-3 py-2 ${item.totalPaid > 0 ? 'bg-emerald-50/80 border-emerald-100' : 'bg-white/80 border-slate-100'}`}>
                        <p className="text-[10px] text-slate-400 mb-0.5">Тўланган</p>
                        <p className="text-xs font-bold text-emerald-700">{fmtMoney(item.totalPaid)} сўм</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 border-t border-black/5 pt-2.5">
                      <span>Сотилган: <strong className="text-slate-700">{formatDate(item.soldAt)}</strong></span>
                      {item.totalPayments > 0 && (
                        <span>Тўловлар: <strong className="text-slate-700">{item.paidPayments}/{item.totalPayments}</strong></span>
                      )}
                      {item.paymentType && (
                        <span>{PAYMENT_TYPE_LABELS[item.paymentType] || item.paymentType}</span>
                      )}
                    </div>

                    {isCancelled && item.cancellationReason && (
                      <div className="mt-2.5 flex items-start gap-2 bg-red-100/70 rounded-xl px-3 py-2.5">
                        <AlertTriangle size={12} className="text-red-600 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-[10px] font-semibold text-red-700 mb-0.5">Бекор қилиш сабаби</p>
                          <p className="text-xs text-red-800">{item.cancellationReason}</p>
                          {item.cancelledAt && (
                            <p className="text-[10px] text-red-500 mt-0.5">{formatDate(item.cancelledAt)}</p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-5 pb-5 pt-3 border-t border-slate-100 shrink-0">
          <button onClick={onClose} className="w-full py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-colors">
            Ёпиш
          </button>
        </div>
      </div>
    </div>
  );
}


