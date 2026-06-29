import { Search, User, X } from 'lucide-react';
import { Modal } from '../../../components/common/Modal';
import { Button } from '../../../components/common/Button';
import { formatCurrency } from '../../../utils/format';
import { SumInput } from '../../../components/common/SumInput';

export function CreateSaleModal({
  isOpen, onClose, onSubmit, isSubmitting,
  register, errors, watch, setValue,
  apartments, selectedApt, selectedPaymentType,
  selectedClient, clearClient, clientSearch, setClientSearch,
  showClientDropdown, setShowClientDropdown, filteredClients, selectClient,
  clientSearchRef,
}) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Янги Сотув"
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Бекор</Button>
          <Button loading={isSubmitting} onClick={onSubmit}>Сақлаш</Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">Квартира *</label>
          <select {...register('apartmentId')} className={`input ${errors.apartmentId ? 'border-red-400' : ''}`}>
            <option value="">Танланг</option>
            {(apartments || []).map((a) => (
              <option key={a._id} value={a._id}>Кв.{a.number} ({a.floor}-қ, {a.area}м²) — {formatCurrency(a.totalPrice)}</option>
            ))}
          </select>
          {errors.apartmentId && <p className="form-error">{errors.apartmentId.message}</p>}
        </div>

        <div>
          <label className="label">Нарх</label>
          <input readOnly value={selectedApt ? formatCurrency(selectedApt.totalPrice) : '—'} className="input bg-slate-50 text-slate-500 cursor-default" />
        </div>

        <div className="col-span-2">
          <label className="label">Мижоз *</label>
          <input type="hidden" {...register('clientId')} />
          <div className="relative">
            {selectedClient ? (
              <div className={`input flex items-center justify-between gap-2 pr-2 ${errors.clientId ? 'border-red-400' : 'border-emerald-300 bg-emerald-50/40'}`}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
                    <User size={14} className="text-blue-600" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800 text-sm truncate">{selectedClient.firstName} {selectedClient.lastName}</p>
                    <p className="text-[11px] text-slate-400">{selectedClient.phone}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearClient}
                  className="shrink-0 w-6 h-6 flex items-center justify-center rounded-full bg-red-100 hover:bg-red-200 text-red-500 hover:text-red-700 transition-colors"
                >
                  <X size={12} />
                </button>
              </div>
            ) : (
              <>
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none z-10" />
                <input
                  ref={clientSearchRef}
                  value={clientSearch}
                  onChange={(e) => { setClientSearch(e.target.value); setShowClientDropdown(true); }}
                  onFocus={() => setShowClientDropdown(true)}
                  onBlur={() => setTimeout(() => setShowClientDropdown(false), 150)}
                  placeholder="Исм, фамилия ёки телефон бўйича қидириш..."
                  className={`input pl-9 ${errors.clientId ? 'border-red-400' : ''}`}
                  autoComplete="off"
                />
                {showClientDropdown && filteredClients.length > 0 && (
                  <div className="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl max-h-52 overflow-y-auto">
                    {filteredClients.slice(0, 10).map((c) => (
                      <button
                        key={c._id}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => selectClient(c)}
                        className="w-full text-left px-3 py-2.5 hover:bg-slate-50 flex items-center gap-3 border-b border-slate-100 last:border-0 transition-colors"
                      >
                        <div className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
                          <User size={12} className="text-slate-500" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-slate-800">{c.firstName} {c.lastName}</p>
                          <p className="text-[11px] text-slate-400">{c.phone}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
                {showClientDropdown && clientSearch && filteredClients.length === 0 && (
                  <div className="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl px-4 py-3 text-sm text-slate-400 text-center">
                    Мижоз топилмади
                  </div>
                )}
              </>
            )}
          </div>
          {errors.clientId && <p className="form-error">{errors.clientId.message}</p>}
        </div>

        <div>
          <label className="label">Тўлов тури *</label>
          <select {...register('paymentType')} className={`input ${errors.paymentType ? 'border-red-400' : ''}`}>
            <option value="">Танланг</option>
            <option value="cash">Нақд</option>
            <option value="installment">Муддатли тўлов</option>
            <option value="mortgage">Ипотека</option>
            <option value="mixed">Аралаш</option>
          </select>
          {errors.paymentType && <p className="form-error">{errors.paymentType.message}</p>}
        </div>

        <div>
          <label className="label">Шартнома санаси</label>
          <input {...register('contractDate')} type="date" className="input" />
        </div>

        <div>
          <label className="label">Бошланғич тўлов</label>
          <SumInput
            value={watch('initialPayment') ?? ''}
            onChange={(raw) => setValue('initialPayment', raw === '' ? undefined : raw, { shouldValidate: true })}
            placeholder="0"
            className="input"
          />
        </div>

        {['installment', 'mortgage', 'mixed'].includes(selectedPaymentType) && (
          <>
            <div>
              <label className="label">Тўлов режаси</label>
              <select {...register('paymentPlanMethod')} className="input">
                <option value="monthly_amount">Ойма-ой сумма</option>
                <option value="percentage">Фоиз бўйича</option>
                <option value="auto">Автоматик тақсимлаш</option>
              </select>
            </div>
            <div>
              <label className="label">Давр / ойлар сони</label>
              <input {...register('installmentMonths', { valueAsNumber: true })} type="number" min="1" className="input" placeholder="12" />
            </div>
            <div>
              <label className="label">Ойма-ой / бўлиб тўлов суммаси</label>
              <SumInput
                value={watch('installmentAmount') ?? ''}
                onChange={(raw) => setValue('installmentAmount', raw === '' ? undefined : raw, { shouldValidate: true })}
                placeholder="5 000 000"
                className="input"
              />
            </div>
          </>
        )}

        <div className="col-span-2">
          <label className="label">Изоҳ</label>
          <textarea {...register('notes')} rows={2} className="input" />
        </div>
      </div>
    </Modal>
  );
}
