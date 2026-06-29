import { Link } from 'react-router-dom';
import { AlertTriangle, Ban, Clock, FileText, Phone, User, X } from 'lucide-react';
import { formatCurrency, formatDate } from '../../../utils/format';

export function CancelledSaleDetailModal({ sale, routeBase, onClose }) {
  if (!sale) return null;

  const schedPaid = (sale.paymentSchedule || []).reduce((a, b) => a + (Number(b.paidAmount) || 0), 0);
  const totalPaid = Math.round(Number(sale.initialPayment || 0)) + schedPaid;
  const ptLabel = { cash: 'Нақд', installment: 'Муддатли', mortgage: 'Ипотека', mixed: 'Аралаш' }[sale.paymentType] || sale.paymentType;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="bg-linear-to-r from-red-600 to-rose-600 px-6 py-5 text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
                <Ban size={20} />
              </div>
              <div>
                <p className="text-xs font-medium text-red-200">Бекор қилинган шартнома</p>
                <p className="font-bold text-sm truncate max-w-56">{sale.contractNumber || '—'}</p>
              </div>
            </div>
            <button onClick={onClose} className="w-8 h-8 rounded-lg bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl bg-red-50 border border-red-200 p-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle size={16} className="text-red-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-red-700 mb-1">Бекор қилиш сабаби</p>
                <p className="text-sm text-red-800 leading-relaxed">{sale.cancellationReason || '—'}</p>
              </div>
            </div>
            {sale.cancelledAt && (
              <div className="flex items-center gap-1.5 mt-3 pt-3 border-t border-red-200">
                <Clock size={11} className="text-red-400" />
                <span className="text-[11px] text-red-500 font-medium">{formatDate(sale.cancelledAt)}</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-1.5">Мижоз</p>
              <div className="flex items-center gap-1.5">
                <User size={13} className="text-slate-400 shrink-0" />
                <p className="text-sm font-semibold text-slate-800 leading-tight">{sale.clientId?.firstName} {sale.clientId?.lastName}</p>
              </div>
              {sale.clientId?.phone && (
                <div className="flex items-center gap-1.5 mt-1">
                  <Phone size={11} className="text-slate-400 shrink-0" />
                  <p className="text-[11px] text-slate-500">{sale.clientId.phone}</p>
                </div>
              )}
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-1.5">Квартира</p>
              <p className="text-sm font-bold text-slate-800">Кв. {sale.apartmentId?.number || '—'}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">{sale.apartmentId?.floor}-қ · {sale.apartmentId?.area} м²</p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="grid grid-cols-3 divide-x divide-slate-200">
              <div className="p-3 text-center">
                <p className="text-[10px] text-slate-400 mb-1">Жами нарх</p>
                <p className="text-xs font-bold text-slate-700">{formatCurrency(sale.totalPrice)}</p>
              </div>
              <div className="p-3 text-center">
                <p className="text-[10px] text-slate-400 mb-1">Тўланган</p>
                <p className="text-xs font-bold text-emerald-600">{formatCurrency(totalPaid)}</p>
              </div>
              <div className="p-3 text-center">
                <p className="text-[10px] text-slate-400 mb-1">Тўлов тури</p>
                <p className="text-xs font-bold text-blue-600">{ptLabel}</p>
              </div>
            </div>
          </div>

          <Link
            to={`${routeBase}/${sale._id}`}
            onClick={onClose}
            className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold transition-colors"
          >
            <FileText size={14} /> Шартнома тафсилотларини кўриш
          </Link>
        </div>
      </div>
    </div>
  );
}
