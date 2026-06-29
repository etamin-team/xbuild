import { X, Save } from 'lucide-react';
import { Button } from '../../../components/common/Button';
import { formatCurrency, formatDate } from '../../../utils/format';
import { toWholeAmount, MONTH_NAMES_UZ } from '../utils';

export function PaymentModal({
  paymentModal, drafts, setDrafts, reserveBalance, updatePaymentMut, onClose,
}) {
  if (!paymentModal) return null;
  const { item, index } = paymentModal;
  const draft = drafts[item._id] || {};
  const rowPaidAmount     = toWholeAmount(item.paidAmount);
  const rowReserveApplied = toWholeAmount(item.reserveApplied || 0);
  const rowTotalAmount    = toWholeAmount(item.amount);
  const draftPaid    = toWholeAmount(draft.paidAmount ?? rowPaidAmount);
  const draftAmount  = toWholeAmount(draft.paymentAmount ?? rowTotalAmount);
  const cashNetNeeded = Math.max(0, draftAmount - rowReserveApplied);
  const fromBal  = Math.min(reserveBalance, cashNetNeeded);
  const cashFill = Math.max(0, cashNetNeeded - fromBal);
  const totalRes = rowReserveApplied + fromBal;
  const draftDiff = draftPaid - cashNetNeeded;
  const effectiveStatus =
    (draftPaid + rowReserveApplied) >= draftAmount && draftAmount > 0 ? 'paid'
    : (draftPaid + rowReserveApplied) > 0 ? 'partial' : 'unpaid';
  const dueD = new Date(item.dueDate);
  const monthName = MONTH_NAMES_UZ[dueD.getMonth()];
  const currentMethod = draft.paymentMethod ?? item.paymentMethod ?? '';
  const setField = (k, v) => setDrafts(prev => ({ ...prev, [item._id]: { ...(prev[item._id] || {}), [k]: v } }));

  return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden">
              <div className="bg-linear-to-br from-slate-900 to-slate-800 px-6 py-5">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-white/10 flex items-center justify-center shrink-0">
                      <span className="text-white text-lg font-bold">{index + 1}</span>
                    </div>
                    <div>
                      <p className="text-white font-bold text-base">{index + 1}-ой тўлови</p>
                      <p className="text-slate-400 text-xs mt-0.5">{monthName} {dueD.getFullYear()} · Муддат: {formatDate(item.dueDate)}</p>
                    </div>
                  </div>
                  <button
                    onClick={onClose}
                    className="w-8 h-8 flex items-center justify-center rounded-xl bg-white/10 text-slate-300 hover:bg-white/20 hover:text-white transition-colors mt-0.5"
                  >
                    <X size={16} />
                  </button>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2.5">
                  {[
                    { label: 'Жами тўлов',  value: formatCurrency(item.amount),         color: 'text-white' },
                    { label: 'Тўланган',    value: formatCurrency(item.paidAmount || 0), color: 'text-emerald-400' },
                    { label: 'Резерв',      value: formatCurrency(rowReserveApplied),    color: 'text-blue-400' },
                  ].map(({ label, value, color }) => (
                    <div key={label} className="bg-white/8 rounded-2xl px-3 py-2.5">
                      <p className="text-[10px] text-slate-400 uppercase tracking-wide">{label}</p>
                      <p className={`text-sm font-bold mt-0.5 ${color}`}>{value}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="px-6 py-5 space-y-4 max-h-[60vh] overflow-y-auto">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Тўланаётган сумма</label>
                    <input
                      type="number"
                      className="input w-full text-base font-semibold"
                      placeholder="0"
                      value={draft.paidAmount ?? rowPaidAmount}
                      onChange={(e) => setField('paidAmount', e.target.value)}
                      autoFocus
                    />
                    {draftDiff > 0 && <p className="text-[11px] text-blue-600 mt-1">+{formatCurrency(draftDiff)} резервга кетади</p>}
                    {draftDiff < 0 && <p className="text-[11px] text-rose-500 mt-1">Камомад: {formatCurrency(-draftDiff)}</p>}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Тўлов санаси</label>
                    <input
                      type="date"
                      className="input w-full"
                      value={draft.paymentDate ?? new Date().toISOString().slice(0, 10)}
                      onChange={(e) => setField('paymentDate', e.target.value)}
                    />
                  </div>
                </div>

                {cashNetNeeded > 0 && (
                  <button
                    type="button"
                    onClick={() => setField('paidAmount', cashFill)}
                    className="w-full rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-left hover:bg-emerald-100 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-emerald-700">
                        ↗ {cashFill === 0 ? 'Резервдан тўлиқ ёпиш (нақд керак эмас)' : `Тўлиқ ёпиш: ${formatCurrency(cashFill)}`}
                      </span>
                      {totalRes > 0 && <span className="text-xs text-emerald-500 shrink-0 ml-2">{formatCurrency(totalRes)} резерв</span>}
                    </div>
                  </button>
                )}
                {rowReserveApplied > 0 && (
                  <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-blue-50 border border-blue-100">
                    <span className="w-2 h-2 rounded-full bg-blue-400 shrink-0" />
                    <span className="text-xs text-blue-700">{formatCurrency(rowReserveApplied)} резерв аллақачон ишлатилган</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-2">Тўлов тури</label>
                  <div className="grid grid-cols-3 gap-2.5">
                    {[
                      { value: 'cash',          icon: '💵', label: 'Нақд пул',       active: 'border-emerald-400 bg-emerald-50 text-emerald-700 shadow-sm' },
                      { value: 'bank_transfer', icon: '🏦', label: 'Банк ўтказмаси', active: 'border-blue-400 bg-blue-50 text-blue-700 shadow-sm' },
                      { value: 'card',          icon: '💳', label: 'Пластик карта',  active: 'border-violet-400 bg-violet-50 text-violet-700 shadow-sm' },
                    ].map(({ value, icon, label, active }) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setField('paymentMethod', value)}
                        className={`flex flex-col items-center gap-1.5 rounded-2xl border-2 py-3.5 px-2 text-center font-semibold transition-all ${
                          currentMethod === value
                            ? `${active} scale-[1.03]`
                            : 'border-slate-200 bg-slate-50 text-slate-400 hover:border-slate-300 hover:bg-white hover:text-slate-600'
                        }`}
                      >
                        <span className="text-2xl">{icon}</span>
                        <span className="text-[11px] leading-tight">{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {currentMethod === 'bank_transfer' && (
                  <div className="grid grid-cols-2 gap-3 p-4 rounded-2xl bg-blue-50 border border-blue-100">
                    <div>
                      <label className="block text-xs font-semibold text-blue-700 mb-1.5">Банк номи</label>
                      <input
                        type="text"
                        className="input w-full"
                        placeholder="Masalan: Hamkorbank"
                        value={draft.bankName ?? ''}
                        onChange={(e) => setField('bankName', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-blue-700 mb-1.5">Ҳисоб рақами</label>
                      <input
                        type="text"
                        className="input w-full font-mono"
                        placeholder="2020 8000 ..."
                        value={draft.bankAccount ?? ''}
                        onChange={(e) => setField('bankAccount', e.target.value)}
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between px-4 py-3 rounded-2xl bg-slate-50 border border-slate-100">
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Ҳолат</span>
                  <span className={`badge ${
                    effectiveStatus === 'paid'    ? 'badge-green' :
                    effectiveStatus === 'partial' ? 'badge-amber' :
                    'badge-gray'
                  }`}>
                    {effectiveStatus === 'paid' ? 'Тўланган' : effectiveStatus === 'partial' ? 'Қисман тўланган' : 'Тўланмаган'}
                  </span>
                </div>
              </div>

              <div className="flex gap-3 px-6 pb-6 pt-2 border-t border-slate-100">
                <button
                  onClick={onClose}
                  className="flex-1 py-3 rounded-2xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-colors"
                >
                  Бекор
                </button>
                <Button
                  className="flex-1"
                  loading={updatePaymentMut.isPending}
                  icon={<Save size={14} />}
                  onClick={() => updatePaymentMut.mutate({
                    scheduleItemId: item._id,
                    payload: {
                      paymentDate: draft.paymentDate ?? new Date().toISOString().slice(0, 10),
                      paymentAmount: draftAmount,
                      paidAmount: draftPaid,
                      paymentStatus: effectiveStatus === 'partial' ? 'paid' : effectiveStatus,
                      paymentMethod: draft.paymentMethod || null,
                      bankName: draft.bankName || null,
                      bankAccount: draft.bankAccount || null,
                    },
                  })}
                >
                  Сақлаш
                </Button>
              </div>
            </div>
          </div>
        );
}
