import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { AlertTriangle, BadgeCheck, Ban, Download, FileText, FileSpreadsheet, Images, Lock, Printer } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { LoadingOverlay } from '../../components/common/Spinner';
import { Button } from '../../components/common/Button';
import { formatCurrency, formatDate } from '../../utils/format';
import { useSaleDetailQueries } from './hooks/useSaleDetailQueries';
import {
  toWholeAmount, getContractHtml, downloadContractDoc, paymentStatusLabel,
  exportScheduleXlsx, exportSchedulePdf, printPaymentReceipt,
} from './utils';
import { PaymentMethodBadge } from './components/PaymentMethodBadge';
import { PaymentModal } from './components/PaymentModal';
import { CancelSaleModal } from './components/CancelSaleModal';
import { SaleSummaryCards } from './components/SaleSummaryCards';

export default function SaleDetailPage({ apiConfig }) {
  const { id } = useParams();
  const user = useAuthStore((s) => s.user);
  const isAdmin = ['admin', 'super_admin'].includes(user?.role);

  const [paymentModal, setPaymentModal] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [activeGalleryIndex, setActiveGalleryIndex] = useState(0);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  const { sale, isLoading, updatePaymentMut, cancelMut } = useSaleDetailQueries(
    apiConfig,
    id,
    {
      onPaymentSuccess: () => setPaymentModal(null),
      onCancelSuccess: () => {
        setShowCancelModal(false);
        setCancelReason('');
      },
    },
  );

  const paymentHistory = useMemo(() => (sale?.paymentHistory || []).slice().reverse(), [sale?.paymentHistory]);

  const scheduleSummary = useMemo(() => {
    const schedule = sale?.paymentSchedule || [];
    const totalPayment   = schedule.reduce((sum, item) => sum + toWholeAmount(item.amount), 0);
    const totalPrincipal = schedule.reduce((sum, item) => sum + toWholeAmount(item.principalAmount), 0);
    const paidDirect     = schedule.reduce((sum, item) => sum + Math.min(toWholeAmount(item.paidAmount), toWholeAmount(item.amount)), 0);
    const reserveApplied = schedule.reduce((sum, item) => sum + toWholeAmount(item.reserveApplied || 0), 0);
    const reserveBal     = toWholeAmount(sale?.reserveBalance || 0);
    const unpaidAmount   = Math.max(0, totalPayment - paidDirect - reserveApplied - reserveBal);

    return { totalPayment, totalPrincipal, paidAmount: paidDirect, reserveApplied, unpaidAmount };
  }, [sale?.paymentSchedule, sale?.reserveBalance]);

  const apartmentImages = useMemo(() => {
    const multi = Array.isArray(sale?.apartmentId?.floor_plan_images)
      ? sale.apartmentId.floor_plan_images.filter(Boolean)
      : [];
    if (multi.length) return multi;
    return sale?.apartmentId?.floor_plan_image ? [sale.apartmentId.floor_plan_image] : [];
  }, [sale?.apartmentId?.floor_plan_images, sale?.apartmentId?.floor_plan_image]);

  if (isLoading) return <LoadingOverlay />;
  if (!sale) return <PageWrapper title="Сотув топилмади" subtitle="Маълумот мавжуд эмас" />;

  const contractHtml = getContractHtml(sale);
  const activeGalleryImage = apartmentImages[Math.min(activeGalleryIndex, apartmentImages.length - 1)] || '';
  const reserveBalance      = toWholeAmount(sale.reserveBalance || 0);
  const totalReserveApplied = scheduleSummary.reserveApplied;
  const totalOverpayment = (sale.paymentSchedule || []).reduce((sum, s) => {
    return sum + Math.max(0, toWholeAmount(s.paidAmount) - toWholeAmount(s.amount));
  }, 0);
  const hasReserveActivity  = totalOverpayment > 0 || totalReserveApplied > 0;

  const totalContractPayable = toWholeAmount(sale.initialPayment || 0) + scheduleSummary.totalPayment;
  const totalContractPaid = Math.min(
    totalContractPayable,
    toWholeAmount(sale.initialPayment || 0) + scheduleSummary.paidAmount + scheduleSummary.reserveApplied + reserveBalance,
  );
  const progressPercent = totalContractPayable > 0 ? Math.min(100, Math.round((totalContractPaid / totalContractPayable) * 100)) : 0;
  const detailRows = [
    ['Шартнома №', sale.contractNumber],
    ['Битим тури', sale.dealType],
    ['Тўлов тури', sale.paymentType],
    ...(sale.promoCode ? [['Асосий нарх', formatCurrency(sale.originalPrice || 0)]] : []),
    ...(sale.promoCode ? [['Промокод чегирма', `-${formatCurrency(sale.promoDiscount || 0)}`]] : []),
    ['Жами нарх', formatCurrency(sale.totalPrice)],
    ['Бошланғич тўлов', formatCurrency(sale.initialPayment || 0)],
    ['Ойлар сони', sale.installmentMonths || '—'],
    ['График жами', formatCurrency(scheduleSummary.totalPayment)],
    ['Сотув менежер ID', sale.salesManagerId?._id || '—'],
    ['Яратилган сана', formatDate(sale.contractDate || sale.createdAt)],
  ];

  const isCancelled = sale.status === 'cancelled';

  return (
    <PageWrapper
      title={`Shartnoma ${sale.contractNumber}`}
      subtitle={`${sale.clientId?.firstName || ''} ${sale.clientId?.lastName || ''} • Кв. ${sale.apartmentId?.number || '-'}`}
      actions={
        <div className="flex items-center gap-2">
          {contractHtml && (
            <Button variant="secondary" icon={<Download size={14} />} onClick={() => downloadContractDoc(sale)}>
              Word юклаш
            </Button>
          )}
          {isAdmin && !isCancelled && (
            <button
              onClick={() => setShowCancelModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold hover:bg-red-100 transition-colors"
            >
              <Ban size={14} /> Бекор қилиш
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-5">
        {isCancelled && (
          <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-4">
            <AlertTriangle size={18} className="text-red-600 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-red-800">Шартнома бекор қилинган</p>
              <p className="text-xs text-red-600 mt-0.5">
                {sale.cancelledAt ? formatDate(sale.cancelledAt) : ''}
                {sale.cancellationReason && ` — ${sale.cancellationReason}`}
              </p>
            </div>
          </div>
        )}
        <SaleSummaryCards sale={sale} />

        <div className="grid gap-5 xl:grid-cols-[420px_minmax(0,1fr)]">
          <div className="space-y-5">
            <div className="card p-5">
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-[28px] font-semibold leading-none text-slate-950">Маълумотлар</h3>
                  <p className="mt-2 max-w-55 text-sm leading-6 text-slate-400">Шартнома ва тўлов маълумотлари</p>
                </div>
                <span className="badge badge-blue mt-1">{sale.status}</span>
              </div>

              <div className="space-y-3">
                {detailRows.map(([label, value]) => (
                  <div key={label} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-4 rounded-2xl border border-slate-100 bg-slate-50/80 px-4 py-3 text-sm">
                    <span className="text-slate-500">{label}</span>
                    <span className="wrap-break-word text-right font-semibold text-slate-900">{value}</span>
                  </div>
                ))}
              </div>
            </div>

            {apartmentImages.length > 0 && (
              <div className="card p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Images size={15} className="text-blue-600" />
                    Квартира галереяси
                  </p>
                  <span className="text-xs text-slate-400">{apartmentImages.length} та расм</span>
                </div>

                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
                  <img
                    src={activeGalleryImage}
                    alt={`Apartment ${sale.apartmentId?.number || ''} photo`}
                    className="h-56 w-full object-cover sm:h-72"
                  />
                </div>

                {apartmentImages.length > 1 && (
                  <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
                    {apartmentImages.map((img, idx) => (
                      <button
                        key={`${img}-${idx}`}
                        type="button"
                        onClick={() => setActiveGalleryIndex(idx)}
                        className={`overflow-hidden rounded-lg border-2 transition-colors ${
                          idx === Math.min(activeGalleryIndex, apartmentImages.length - 1)
                            ? 'border-blue-500'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <img src={img} alt={`Apartment preview ${idx + 1}`} className="h-14 w-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="card p-5">
            <div className="mb-4 flex items-center gap-2">
              <FileText size={16} className="text-slate-700" />
              <h3 className="text-base font-semibold text-slate-900">Шартнома кўриниши</h3>
            </div>
            {contractHtml ? (
              <div className="overflow-hidden rounded-[28px] border border-slate-200 bg-slate-100 p-3 sm:p-4">
                <iframe title="contract-preview" srcDoc={contractHtml} className="h-155 w-full rounded-[22px] border border-slate-200 bg-white xl:h-215" />
              </div>
            ) : (
              <p className="text-sm text-slate-400">Шартнома топилмади.</p>
            )}
          </div>
        </div>

        <div className="card p-4 lg:p-5">
          <div className="mb-4 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Тўлов жадвали</h3>
              <p className="text-xs text-slate-400">Муддатли / ипотека / аралаш тўловлар автоматик яратилди.</p>
            </div>
            {sale.paymentSchedule?.length > 0 && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => { try { exportScheduleXlsx(sale); } catch { toast.error('Excel юклашда хато'); } }}
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 shadow-sm transition hover:bg-emerald-100 hover:border-emerald-400 active:scale-95"
                >
                  <FileSpreadsheet size={14} />
                  Excel юклаш
                </button>
                <button
                  onClick={() => exportSchedulePdf(sale).catch(() => toast.error('PDF юклашда хато'))}
                  className="inline-flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 shadow-sm transition hover:bg-rose-100 hover:border-rose-400 active:scale-95"
                >
                  <FileText size={14} />
                  PDF юклаш
                </button>
              </div>
            )}
          </div>

          {!sale.paymentSchedule?.length ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
              <p className="text-sm font-medium text-amber-800">Бу шартномада тўлов графиги яратилмаган.</p>
              <p className="mt-1 text-xs text-amber-700">
                Сабаб: бошланғич тўлов жами нархга тенг ёки ундан катта бўлиб қолган. Муддатли тўлов учун қолдиқ сумма бўлиши керак.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-3xl border border-slate-200 bg-linear-to-r from-slate-50 to-white p-4 sm:p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">Тўлов жараёни</p>
                    <div className="mt-2 flex items-end gap-3">
                      <span className="text-3xl font-semibold leading-none text-slate-950">{progressPercent}%</span>
                      <span className="pb-1 text-sm text-slate-500">якунланган</span>
                    </div>
                  </div>
                  <div className="grid gap-3 text-sm sm:grid-cols-3">
                    <div>
                      <p className="text-slate-400">Жами шартнома</p>
                      <p className="font-semibold text-slate-900">{formatCurrency(totalContractPayable)}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Тўланган</p>
                      <p className="font-semibold text-emerald-600">{formatCurrency(totalContractPaid)}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Қолган</p>
                      <p className="font-semibold text-rose-600">{formatCurrency(Math.max(0, totalContractPayable - totalContractPaid))}</p>
                    </div>
                  </div>
                </div>
                <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-linear-to-r from-emerald-500 via-emerald-400 to-blue-500 transition-all duration-500"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 min-w-50">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">График жами</p>
                  <p className="mt-2 text-xl font-semibold text-emerald-600">{formatCurrency(scheduleSummary.totalPayment)}</p>
                  <p className="text-xs text-slate-500">Графикдаги барча ойлик тўловлар</p>
                </div>
              </div>

              {hasReserveActivity && (() => {
                const sched = sale.paymentSchedule || [];
                const sources = sched
                  .map((s, i) => ({ i, s, overpayment: Math.max(0, toWholeAmount(s.paidAmount) - toWholeAmount(s.amount)) }))
                  .filter(x => x.overpayment > 0);
                const dests = sched
                  .map((s, i) => ({ i, applied: toWholeAmount(s.reserveApplied || 0), directPaid: toWholeAmount(s.paidAmount) }))
                  .filter(x => x.applied > 0);
                const destCount = sched.filter(s => (s.reserveApplied || 0) > 0).length;
                return (
                  <div className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                    <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/60">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-xl bg-blue-500 flex items-center justify-center shrink-0 shadow-sm">
                          <span className="text-white text-sm font-bold leading-none">↑</span>
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-slate-800">Ортиқча тўловлар ва резерв</p>
                          <p className="text-xs text-slate-400">Ортиқча тўланган суммалар кейинги ойларга автоматик кўчирилади</p>
                        </div>
                      </div>
                      {reserveBalance > 0 && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold text-violet-700">
                          <span className="w-1.5 h-1.5 rounded-full bg-violet-500" />
                          Резерв: {formatCurrency(reserveBalance)}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-3 divide-x divide-slate-100 px-0">
                      <div className="px-5 py-4">
                        <p className="text-xs text-slate-400 mb-1">Жами ортиқча тўланган</p>
                        <p className="text-lg font-bold text-blue-600">{formatCurrency(totalOverpayment)}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {sources.length} та ойда режадан ортиқча
                        </p>
                      </div>
                      <div className="px-5 py-4">
                        <p className="text-xs text-slate-400 mb-1">Ойларни ёпишга ишлатилган</p>
                        <p className="text-lg font-bold text-emerald-600">{formatCurrency(totalReserveApplied)}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {destCount} та ой резервдан қопланди
                        </p>
                      </div>
                      <div className="px-5 py-4">
                        <p className="text-xs text-slate-400 mb-1">Қолган резерв баланси</p>
                        <p className={`text-lg font-bold ${reserveBalance > 0 ? 'text-violet-600' : 'text-slate-300'}`}>
                          {formatCurrency(reserveBalance)}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {reserveBalance > 0 ? 'Кейинги тўловларга тайёр' : 'Тўлиқ ишлатилган'}
                        </p>
                      </div>
                    </div>

                    {(sources.length > 0 || dests.length > 0) && (
                      <div className="border-t border-slate-100 px-5 py-4">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400 mb-3">Резерв ҳаракати</p>
                        <div className="space-y-3">
                          {sources.map(src => {
                            const relatedDests = dests.filter(d => d.i > src.i);
                            return (
                              <div key={src.i} className="flex gap-3">
                                <div className="flex flex-col items-center shrink-0">
                                  <div className="w-8 h-8 rounded-full bg-blue-500 text-white text-xs font-bold flex items-center justify-center shadow-sm">
                                    {src.i + 1}
                                  </div>
                                  {relatedDests.length > 0 && <div className="w-0.5 flex-1 bg-slate-200 mt-1 min-h-4" />}
                                </div>
                                <div className="flex-1 pb-1">
                                  <div className="flex items-center justify-between mb-1.5">
                                    <div>
                                      <span className="text-sm font-semibold text-slate-800">{src.i + 1}-ой</span>
                                      <span className="text-xs text-slate-400 ml-2">ортиқча тўлов яратилди</span>
                                    </div>
                                    <span className="text-sm font-bold text-blue-600 bg-blue-50 border border-blue-100 rounded-lg px-2.5 py-0.5">
                                      +{formatCurrency(src.overpayment)}
                                    </span>
                                  </div>
                                  {relatedDests.map((dst, di) => (
                                    <div key={dst.i} className={`flex items-center justify-between py-1.5 px-3 rounded-lg ${di % 2 === 0 ? 'bg-slate-50' : 'bg-white'} border border-slate-100`}>
                                      <div className="flex items-center gap-2">
                                        <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold flex items-center justify-center shrink-0">
                                          {dst.i + 1}
                                        </span>
                                        <span className="text-xs text-slate-600">
                                          {dst.i + 1}-ой
                                          {dst.directPaid > 0 && (
                                            <span className="text-slate-400 ml-1">· {formatCurrency(dst.directPaid)} нақд</span>
                                          )}
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-[11px] text-slate-400">резервдан</span>
                                        <span className="text-xs font-semibold text-emerald-600">−{formatCurrency(dst.applied)}</span>
                                      </div>
                                    </div>
                                  ))}
                                  {relatedDests.length === 0 && reserveBalance > 0 && (
                                    <div className="flex items-center gap-2 py-1.5 px-3 rounded-lg bg-violet-50 border border-violet-100">
                                      <span className="text-xs text-violet-600">Ҳали бирор ойга тақсимланмаган — резерв сифатида сақланмоқда</span>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                          {sources.length === 0 && dests.map(dst => (
                            <div key={dst.i} className="flex items-center justify-between py-2 px-3 rounded-lg bg-emerald-50 border border-emerald-100">
                              <div className="flex items-center gap-2">
                                <span className="w-5 h-5 rounded-full bg-emerald-500 text-white text-[10px] font-bold flex items-center justify-center">{dst.i + 1}</span>
                                <span className="text-xs text-slate-700">{dst.i + 1}-ой · {dst.directPaid > 0 ? `${formatCurrency(dst.directPaid)} нақд` : 'нақд тўловсиз'}</span>
                              </div>
                              <span className="text-xs font-semibold text-emerald-700">резерв −{formatCurrency(dst.applied)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="min-w-260 w-full text-sm">
                    <thead className="bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-5 py-4 text-left font-semibold uppercase tracking-[0.16em]">Ой</th>
                        <th className="px-5 py-4 text-left font-semibold uppercase tracking-[0.16em]">Тўлов санаси</th>
                        <th className="px-5 py-4 text-left font-semibold uppercase tracking-[0.16em]">Жами тўлов</th>
                        <th className="px-5 py-4 text-left font-semibold uppercase tracking-[0.16em]">Асосий сумма</th>
                        <th className="px-5 py-4 text-left font-semibold uppercase tracking-[0.16em]">Тўланган</th>
                        <th className="px-5 py-4 text-left font-semibold uppercase tracking-[0.16em]">Тўлов тури</th>
                        <th className="px-5 py-4 text-left font-semibold uppercase tracking-[0.16em]">Ҳолат</th>
                        <th className="px-5 py-4 text-left font-semibold uppercase tracking-[0.16em]">Амал</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sale.paymentSchedule.map((item, index) => {
                        const rowPaidAmount     = toWholeAmount(item.paidAmount);
                        const rowReserveApplied = toWholeAmount(item.reserveApplied || 0);
                        const rowTotalAmount    = toWholeAmount(item.amount);
                        const rowDirectCovered  = Math.min(rowPaidAmount, rowTotalAmount);
                        const rowOverpayment    = Math.max(0, rowPaidAmount - rowTotalAmount);
                        const effectiveCoverage = rowDirectCovered + rowReserveApplied;
                        const remainingToClose  = Math.max(0, rowTotalAmount - effectiveCoverage);
                        const isFullyPaid       = effectiveCoverage >= rowTotalAmount && rowTotalAmount > 0;
                        const isPartiallyPaid   = effectiveCoverage > 0 && effectiveCoverage < rowTotalAmount;

                        const prevItem = index > 0 ? sale.paymentSchedule[index - 1] : null;
                        const prevCoverage = prevItem
                          ? Math.min(toWholeAmount(prevItem.paidAmount), toWholeAmount(prevItem.amount)) + toWholeAmount(prevItem.reserveApplied || 0)
                          : null;
                        const prevFullyPaid = prevItem ? prevCoverage >= toWholeAmount(prevItem.amount) && toWholeAmount(prevItem.amount) > 0 : true;
                        const isLocked = !isFullyPaid && !prevFullyPaid;

                        return (
                          <tr key={item._id} className={`border-t border-slate-100 align-middle transition-colors ${isFullyPaid ? 'bg-emerald-50/40' : isPartiallyPaid ? 'bg-amber-50/30' : isLocked ? 'opacity-50' : ''}`}>
                            <td className="px-5 py-3.5">
                              {isFullyPaid ? (
                                <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center">
                                  <BadgeCheck size={16} className="text-emerald-600" />
                                </div>
                              ) : isLocked ? (
                                <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center">
                                  <Lock size={13} className="text-slate-400" />
                                </div>
                              ) : (
                                <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center font-bold text-sm text-indigo-700">{index + 1}</div>
                              )}
                            </td>
                            <td className="px-5 py-3.5">
                              <div className="font-medium text-slate-900">{formatDate(item.dueDate)}</div>
                              {item.paidDate && <div className="text-xs text-emerald-600 mt-0.5">Тўланди: {formatDate(item.paidDate)}</div>}
                            </td>
                            <td className="px-5 py-3.5">
                              <div className="font-semibold text-slate-900">{formatCurrency(item.amount)}</div>
                            </td>
                            <td className="px-5 py-3.5">
                              <div className="font-semibold text-slate-900">{formatCurrency(item.principalAmount || 0)}</div>
                              <div className="text-xs text-slate-400">Тоза қарз</div>
                            </td>
                            <td className="px-5 py-3.5">
                              <div className={`font-semibold ${isPartiallyPaid ? 'text-amber-600' : 'text-slate-900'}`}>
                                {formatCurrency(effectiveCoverage)}
                              </div>
                              {rowOverpayment > 0 && (
                                <div className="text-[11px] text-blue-600 mt-0.5">{formatCurrency(rowTotalAmount)} + {formatCurrency(rowOverpayment)} ортиқча</div>
                              )}
                              {rowReserveApplied > 0 && rowOverpayment === 0 && (
                                <div className="text-[11px] text-blue-600 mt-0.5">{formatCurrency(rowDirectCovered)} нақд + {formatCurrency(rowReserveApplied)} резерв</div>
                              )}
                              {isPartiallyPaid && (
                                <div className="text-xs font-medium text-rose-500 mt-0.5">Қолди: {formatCurrency(remainingToClose)}</div>
                              )}
                            </td>
                            <td className="px-5 py-3.5">
                              <div className="space-y-1">
                                <PaymentMethodBadge method={item.paymentMethod} />
                                {item.paymentMethod === 'bank_transfer' && (item.bankName || item.bankAccount) && (
                                  <div className="text-[11px] text-slate-500 space-y-0.5">
                                    {item.bankName && <div className="truncate max-w-36">{item.bankName}</div>}
                                    {item.bankAccount && <div className="font-mono text-[10px] text-slate-400 truncate max-w-36">{item.bankAccount}</div>}
                                  </div>
                                )}
                              </div>
                            </td>
                            <td className="px-5 py-3.5">
                              <span className={`badge ${
                                item.status === 'paid'    ? 'badge-green' :
                                item.status === 'partial' ? 'badge-amber' :
                                item.status === 'overdue' ? 'badge-red'   :
                                'badge-gray'
                              }`}>
                                {item.status === 'paid'    ? 'Тўланган'     :
                                 item.status === 'partial' ? 'Қисман'       :
                                 item.status === 'overdue' ? 'Муддати ўтди' :
                                 'Тўланмаган'}
                              </span>
                            </td>
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-2">
                                {isFullyPaid && (
                                  <button
                                    type="button"
                                    onClick={() => printPaymentReceipt(sale, item, index)}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
                                    title="Чек чиқариш"
                                  >
                                    <Printer size={13} /> Чек
                                  </button>
                                )}
                                {!isFullyPaid && !isLocked && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDrafts((prev) => ({
                                        ...prev,
                                        [item._id]: {
                                          paymentDate: new Date().toISOString().slice(0, 10),
                                          paymentAmount: rowTotalAmount,
                                          paidAmount: rowPaidAmount,
                                          paymentMethod: item.paymentMethod ?? '',
                                          bankName: item.bankName ?? '',
                                          bankAccount: item.bankAccount ?? '',
                                        },
                                      }));
                                      setPaymentModal({ item, index });
                                    }}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors"
                                  >
                                    Тўлов
                                  </button>
                                )}
                                {isLocked && (
                                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                                    <Lock size={12} /> Блокланган
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-2xl border border-slate-200 px-4 py-3">
                  <p className="text-xs text-slate-500">Бошланғич тўлов</p>
                  <p className="mt-1 font-semibold text-slate-900">{formatCurrency(sale.initialPayment || 0)}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 px-4 py-3">
                  <p className="text-xs text-slate-500">Жами асосий сумма</p>
                  <p className="mt-1 font-semibold text-slate-900">{formatCurrency(scheduleSummary.totalPrincipal)}</p>
                </div>
                <div className={`rounded-2xl border px-4 py-3 ${hasReserveActivity ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200'}`}>
                  <p className="text-xs text-slate-500">Тўланган сумма</p>
                  <p className="mt-1 font-semibold text-emerald-600">
                    {formatCurrency((sale.initialPayment || 0) + scheduleSummary.paidAmount + totalReserveApplied)}
                  </p>
                  {hasReserveActivity && (
                    <p className="text-[10px] text-emerald-500 mt-0.5">
                      нақд + {formatCurrency(totalReserveApplied)} резерв
                    </p>
                  )}
                </div>
                <div className="rounded-2xl border border-slate-200 px-4 py-3">
                  <p className="text-xs text-slate-500">Қолган қарз</p>
                  <p className="mt-1 font-semibold text-rose-600">{formatCurrency(scheduleSummary.unpaidAmount)}</p>
                  {reserveBalance > 0 && (
                    <p className="text-[10px] text-violet-500 mt-0.5">{formatCurrency(reserveBalance)} резерв мавжуд</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {sale.notes && (
          <div className="card p-4 border-amber-200 bg-amber-50/40">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-amber-100 flex items-center justify-center shrink-0 mt-0.5">
                <FileText size={15} className="text-amber-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-amber-700 uppercase tracking-wide mb-1.5">Изоҳ</p>
                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">{sale.notes}</p>
              </div>
            </div>
          </div>
        )}

        <div className="card p-4">
          <h3 className="mb-4 text-base font-semibold text-slate-900">Тўлов тарихи</h3>
          {!paymentHistory.length ? (
            <p className="text-sm text-slate-400">Тўлов тарихи ҳали йўқ.</p>
          ) : (
            <div className="space-y-2">
              {paymentHistory.map((item, index) => (
                <div key={`${item._id || index}`} className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-medium text-slate-800">{formatCurrency(item.amount)}</p>
                      {item.paymentMethod && <PaymentMethodBadge method={item.paymentMethod} />}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">{formatDate(item.paidDate)} • {item.status}</p>
                    {item.paymentMethod === 'bank_transfer' && (item.bankName || item.bankAccount) && (
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {[item.bankName, item.bankAccount].filter(Boolean).join(' • ')}
                      </p>
                    )}
                  </div>
                  <BadgeCheck size={16} className="text-emerald-600 shrink-0 ml-3" />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>


      <PaymentModal
        paymentModal={paymentModal}
        drafts={drafts}
        setDrafts={setDrafts}
        reserveBalance={reserveBalance}
        updatePaymentMut={updatePaymentMut}
        onClose={() => setPaymentModal(null)}
      />

      {showCancelModal && (
        <CancelSaleModal
          sale={sale}
          cancelReason={cancelReason}
          setCancelReason={setCancelReason}
          onClose={() => { setShowCancelModal(false); setCancelReason(''); }}
          cancelMut={cancelMut}
        />
      )}

    </PageWrapper>
  );
}

