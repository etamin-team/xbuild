import { Car, Home, Tag, UserRound, Warehouse } from 'lucide-react';
import { formatCurrency, formatDate } from '../../../utils/format';

export function SaleSummaryCards({ sale }) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <div className="card p-4">
        <p className="mb-1 text-xs text-slate-500">Мижоз</p>
        <p className="font-semibold text-slate-900">{sale.clientId?.firstName} {sale.clientId?.lastName}</p>
        <p className="text-xs text-slate-400">{sale.clientId?.phone || '—'}</p>
      </div>
      <div className="card p-4">
        <p className="mb-1 text-xs text-slate-500">Квартира</p>
        <p className="flex items-center gap-2 font-semibold text-slate-900"><Home size={14} />Кв. {sale.apartmentId?.number}</p>
        <p className="text-xs text-slate-400">{sale.apartmentId?.floor}-қават, {sale.apartmentId?.area} м²</p>
        {(sale.projectId?.name) && (
          <div className="flex items-center gap-1.5 mt-1.5 px-2 py-1 rounded-md bg-indigo-50 border border-indigo-100">
            <Tag size={11} className="text-indigo-400 shrink-0" />
            <span className="text-[11px] font-semibold text-indigo-700 truncate">{sale.projectId.name}</span>
          </div>
        )}
        {(sale.apartmentId?.linkedUnitId || sale.apartmentId?.linkedBasementId) && (
          <div className="flex flex-col gap-1.5 mt-2 pt-2 border-t border-slate-100">
            {sale.apartmentId?.linkedUnitId && (
              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-teal-50 border border-teal-200">
                <Car size={12} className="text-teal-600 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-bold text-teal-700 whitespace-nowrap">Паркинг №{sale.apartmentId.linkedUnitId.number}</p>
                    {sale.apartmentId.linkedUnitId.totalPrice > 0 && (
                      <p className="text-[10px] font-semibold text-teal-600 whitespace-nowrap">{formatCurrency(sale.apartmentId.linkedUnitId.totalPrice)}</p>
                    )}
                  </div>
                  <p className="text-[9px] text-teal-500 leading-tight">{sale.apartmentId.linkedUnitId.floor}-қ · {sale.apartmentId.linkedUnitId.area} м²</p>
                </div>
              </div>
            )}
            {sale.apartmentId?.linkedBasementId && (
              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200">
                <Warehouse size={12} className="text-amber-600 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-bold text-amber-700 whitespace-nowrap">Подвал №{sale.apartmentId.linkedBasementId.number}</p>
                    {sale.apartmentId.linkedBasementId.totalPrice > 0 && (
                      <p className="text-[10px] font-semibold text-amber-600 whitespace-nowrap">{formatCurrency(sale.apartmentId.linkedBasementId.totalPrice)}</p>
                    )}
                  </div>
                  <p className="text-[9px] text-amber-500 leading-tight">{sale.apartmentId.linkedBasementId.floor}-қ · {sale.apartmentId.linkedBasementId.area} м²</p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      <div className="card p-4">
        <p className="mb-1 text-xs text-slate-500">Жами нарх</p>
        {sale.promoCode && sale.originalPrice > 0 && (
          <p className="text-xs text-slate-400 line-through">{formatCurrency(sale.originalPrice)}</p>
        )}
        <p className="font-semibold text-emerald-600">{formatCurrency(sale.totalPrice)}</p>
        <p className="text-xs text-slate-400">Қолдиқ: {formatCurrency(sale.remainingAmount || 0)}</p>
        {sale.apartmentId?.area > 0 && sale.totalPrice > 0 && (
          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between">
            <span className="text-[11px] text-slate-400">1 м² нархи</span>
            <span className="text-[11px] font-semibold text-slate-700">
              {formatCurrency(Math.round(sale.totalPrice / sale.apartmentId.area))}
            </span>
          </div>
        )}
      </div>
      {sale.promoCode && (
        <div className="card p-4 border-violet-200 bg-violet-50">
          <p className="mb-2 text-xs text-violet-500 font-semibold flex items-center gap-1.5">
            <Tag size={11} />Промо-код
          </p>
          <p className="font-bold text-violet-800 tracking-widest text-sm">{sale.promoCode}</p>
          <p className="text-xs text-violet-600 mt-0.5">
            {sale.promoCodeType === 'percent'
              ? `${sale.promoCodeValue}% чегирма`
              : `${formatCurrency(sale.promoCodeValue)} чегирма`}
          </p>
          <p className="text-sm font-bold text-emerald-600 mt-1">
            Тежалди: -{formatCurrency(sale.promoDiscount)}
          </p>
        </div>
      )}
      <div className="card p-4 lg:col-span-3">
        <p className="mb-1 text-xs text-slate-500">Сотув менежер</p>
        <p className="flex items-center gap-2 font-semibold text-slate-900"><UserRound size={14} />{sale.salesManagerId?.firstName} {sale.salesManagerId?.lastName}</p>
        <p className="text-xs text-slate-400">Сотув санаси: {formatDate(sale.saleDate || sale.contractDate || sale.createdAt)}</p>
      </div>
    </div>
  );
}
