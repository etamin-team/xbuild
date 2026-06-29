import { useEffect, useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { X, FileText, Home, BadgeCheck, Wallet, Tag, CheckCircle, Loader2, Car, Warehouse } from 'lucide-react';
import api from '../../../api';
import { useApartmentsApi } from '../apiConfig';
import { formatCurrency, formatDate } from '../../../utils/format';
import { SumInput } from '../../../components/common/SumInput';
import { PAYMENT_TYPE_LABELS, DEAL_TYPE_META, DEFAULT_SELLER } from '../constants';
import { getTodayValue, getReservedUntilValue } from '../utils';
import { GeneratedContractSuccess } from './GeneratedContractSuccess';

export function DealModal({ apt, clients, user, onClose, onSaved }) {
  const cfg = useApartmentsApi();
  const [dealType, setDealType] = useState('purchase');
  const [clientId, setClientId] = useState('');
  const [paymentType, setPaymentType] = useState('cash');
  const [clientSearch, setClientSearch] = useState('');
  const [clientDropdownOpen, setClientDropdownOpen] = useState(false);
  const [initialPayment, setInitialPayment] = useState(apt?.totalPrice || 0);

  useEffect(() => {
    if (dealType === 'reservation') {
      setInitialPayment(0);
    } else {
      setInitialPayment(apt?.totalPrice || 0);
    }
  }, [dealType]);

  useEffect(() => {
    if (dealType !== 'purchase') return;
    const total = Number(apt?.totalPrice || 0);
    if (paymentType === 'cash') {
      setInitialPayment(total);
    } else if (['installment', 'mortgage', 'mixed'].includes(paymentType)) {
      setInitialPayment((curr) => {
        const currNum = Number(curr || 0);
        return currNum >= total ? Math.round(total * 0.3) : currNum;
      });
    }
  }, [paymentType, dealType, apt?.totalPrice]);
  const [paymentPlanMethod, setPaymentPlanMethod] = useState('monthly_amount');
  const [installmentMonths, setInstallmentMonths] = useState(12);
  const [installmentAmount, setInstallmentAmount] = useState('');
  const [interestRate, setInterestRate] = useState('');
  const [contractDate, setContractDate] = useState(getTodayValue());
  const [reservedUntil, setReservedUntil] = useState(getReservedUntilValue());
  const [notes, setNotes] = useState('');

  const [contractTemplateId, setContractTemplateId] = useState('');

  const [mixedCash, setMixedCash] = useState('');
  const [mixedMortgage, setMixedMortgage] = useState('');

  const [generatedContract, setGeneratedContract] = useState(null);
  const [clientData, setClientData] = useState({
    firstName: '', lastName: '', middleName: '', phone: '', address: '',
    passportNumber: '', passportIssued: '', pinfl: '',
  });
  const [contractData, setContractData] = useState({
    contractPlace: 'Namangan shahri',
    apartmentAddress: apt?.unitType === 'parking' ? `Тураргох №${apt?.number}` : `${apt?.floor}-қават, ${apt?.number}-хонадон`,
    apartmentCadastre: '',
    seller: { ...DEFAULT_SELLER },
  });
  const [isSaving, setIsSaving] = useState(false);

  const [promoInput, setPromoInput] = useState('');
  const [promoLoading, setPromoLoading] = useState(false);
  const [appliedPromo, setAppliedPromo] = useState(null);
  const [promoError, setPromoError] = useState('');

  const aptIsParking = apt?.floor <= -2 || apt?.unitType === 'parking';
  const aptIsBasement = apt?.floor === -1 || apt?.unitType === 'basement';
  const isRegularApt = !aptIsParking && !aptIsBasement;
  const linkedParking = isRegularApt && apt?.linkedUnitId ? apt.linkedUnitId : null;
  const linkedBasement = isRegularApt && apt?.linkedBasementId ? apt.linkedBasementId : null;
  const [extraParkingPrice, setExtraParkingPrice] = useState(linkedParking?.totalPrice || 0);
  const [extraBasementPrice, setExtraBasementPrice] = useState(linkedBasement?.totalPrice || 0);
  const addonsPrice = (linkedParking ? Number(extraParkingPrice) || 0 : 0)
    + (linkedBasement ? Number(extraBasementPrice) || 0 : 0);

  const effectiveAptPrice = appliedPromo ? appliedPromo.finalPrice : (apt?.totalPrice || 0);
  const effectivePrice = effectiveAptPrice + addonsPrice;

  const selectedClient = (clients || []).find((item) => item._id === clientId);
  const filteredClients = (clients || []).filter((client) => `${client.firstName || ''} ${client.lastName || ''} ${client.phone || ''}`.toLowerCase().includes(clientSearch.trim().toLowerCase()));

  useEffect(() => {
    if (!selectedClient) return;
    setClientSearch(`${selectedClient.firstName || ''} ${selectedClient.lastName || ''} (${selectedClient.phone || ''})`.trim());
    setClientDropdownOpen(false);
  }, [selectedClient]);

  useEffect(() => {
    if (!selectedClient) return;
    setClientData({
      firstName: selectedClient.firstName || '',
      lastName: selectedClient.lastName || '',
      middleName: selectedClient.middleName || '',
      phone: selectedClient.phone || '',
      address: selectedClient.address || '',
      passportNumber: selectedClient.passportNumber || '',
      passportIssued: selectedClient.passportIssued || '',
      pinfl: selectedClient.pinfl || '',
    });
  }, [selectedClient]);

  const setClientField = (key) => (e) => setClientData((prev) => ({ ...prev, [key]: e.target.value }));
  const setSellerField = (key) => (e) => setContractData((prev) => ({ ...prev, seller: { ...prev.seller, [key]: e.target.value } }));

  const showTemplateSelector = dealType === 'purchase' || dealType === 'reservation';
  const isFinancedPayment = ['installment', 'mortgage', 'mixed'].includes(paymentType);
  const { data: allTemplates = [], refetch: refetchTemplates, isFetching: tplFetching } = useQuery({
    queryKey: ['contract-templates'],
    queryFn: () => api.get(`${cfg.contractsApi}/templates`),
    select: (r) => r?.data || [],
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    enabled: cfg.enableContractTemplates && showTemplateSelector,
  });
  const availableTemplates = useMemo(() => {
    if (!cfg.enableContractTemplates) return [];
    const active = (allTemplates || []).filter(t => t.isActive !== false);
    if (dealType === 'reservation') return active;
    return active.filter(t => (t.paymentTypes || []).includes(paymentType));
  }, [allTemplates, paymentType, dealType, cfg.enableContractTemplates]);
  const requiresTemplate = cfg.enableContractTemplates && dealType === 'purchase' && (isFinancedPayment || availableTemplates.length > 0);

  useEffect(() => {
    if (!showTemplateSelector || availableTemplates.length === 0) {
      setContractTemplateId('');
      return;
    }
    if (!availableTemplates.find(t => t._id === contractTemplateId)) {
      setContractTemplateId(availableTemplates[0]?._id || '');
    }
  }, [showTemplateSelector, availableTemplates, contractTemplateId]);

  useEffect(() => {
    if (paymentType !== 'mixed') return;
    if (mixedCash === '' && mixedMortgage === '') {
      setMixedCash(Number(initialPayment || 0));
      setMixedMortgage(Math.max(0, effectivePrice - Number(initialPayment || 0)));
    }
  }, [paymentType]);

  const mixedRemainder = paymentType === 'mixed'
    ? Math.max(0, effectivePrice - Number(mixedCash || 0) - Number(mixedMortgage || 0))
    : 0;

  const applyPromo = async () => {
    if (!promoInput.trim()) return;
    setPromoError('');
    setPromoLoading(true);
    try {
      const res = await api.post(`${cfg.salesApi}/validate-promo`, {
        code: promoInput.trim().toUpperCase(),
        apartmentPrice: apt?.totalPrice || 0,
      });
      setAppliedPromo(res.data);
      if (paymentType === 'cash') setInitialPayment(res.data.finalPrice);
      toast.success(`Промокод ${res.data.code} қўлланилди! -${formatCurrency(res.data.discountAmount)}`);
    } catch (e) {
      setPromoError(e?.message || 'Промокод хато');
      setAppliedPromo(null);
    } finally {
      setPromoLoading(false);
    }
  };

  const removePromo = () => {
    setAppliedPromo(null);
    setPromoInput('');
    setPromoError('');
    if (paymentType === 'cash') setInitialPayment(apt?.totalPrice || 0);
  };

  const submit = async () => {
    if (!clientId) return toast.error('Мижозни танланг');
    if (!clientData.firstName || !clientData.lastName || !clientData.phone) {
      return toast.error('Мижознинг асосий маълумотларини тўлдиринг');
    }
    if (['installment', 'mortgage', 'mixed'].includes(paymentType) && Number(initialPayment || 0) >= effectivePrice) {
      return toast.error('Muddatli / ipoteka / aralash to`lov uchun boshlang`ich to`lov jami narxdan kichik bo`lishi kerak');
    }
    if (requiresTemplate && !contractTemplateId) {
      return toast.error('Шартнома шаблонини танланг');
    }
    if (paymentType === 'mixed') {
      const cash = Number(mixedCash || 0);
      const mort = Number(mixedMortgage || 0);
      if (cash + mort <= 0) return toast.error('Аралаш тўлов учун нақд ёки ипотека миқдорини киритинг');
      if (cash + mort > effectivePrice + 1) return toast.error('Нақд + Ипотека жами нархдан ошмаслиги керак');
    }

    setIsSaving(true);
    try {
      const res = await api.post(`${cfg.salesApi}`, {
        apartmentId: apt._id,
        projectId: apt.projectId,
        clientId,
        dealType,
        paymentType,
        paymentPlanMethod,
        installmentMonths: ['installment', 'mortgage', 'mixed'].includes(paymentType) ? Number(installmentMonths || 0) : 0,
        installmentAmount: ['installment', 'mortgage', 'mixed'].includes(paymentType) ? Number(installmentAmount || 0) : 0,
        interestRate: ['installment', 'mortgage', 'mixed'].includes(paymentType) ? Number(interestRate || 0) : 0,
        totalPrice: effectivePrice,
        initialPayment: Number(initialPayment || 0),
        ...(appliedPromo ? { promoCode: appliedPromo.code } : {}),
        ...(contractTemplateId ? { contractTemplateId } : {}),
        ...(paymentType === 'mixed' ? {
          mixedPayment: {
            cashAmount: Number(mixedCash || 0),
            mortgageAmount: Number(mixedMortgage || 0),
          },
        } : {}),
        contractDate,
        reservedUntil: dealType === 'reservation' ? reservedUntil : undefined,
        notes,
        clientData,
        contractData: {
          ...contractData,
          buyer: {
            fullName: [clientData.lastName, clientData.firstName, clientData.middleName].filter(Boolean).join(' '),
            address: clientData.address,
            phone: clientData.phone,
            passportNumber: clientData.passportNumber,
            passportIssued: clientData.passportIssued,
            pinfl: clientData.pinfl,
          },
        },
      });

      onSaved?.(res.data, {
        ...apt,
        status: DEAL_TYPE_META[dealType].nextStatus,
        clientId: {
          _id: clientId,
          firstName: clientData.firstName,
          lastName: clientData.lastName,
          phone: clientData.phone,
        },
        saleId: res.data._id,
      });
      toast.success(dealType === 'reservation' ? 'Брон яратилди' : 'Шартнома яратилди');

      if (res.data?.generatedContract) {
        setGeneratedContract(res.data.generatedContract);
      } else {
        onClose();
      }
    } catch (e) {
      toast.error(e?.message || 'Расмийлаштиришда хато юз берди');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-950/55 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-5xl rounded-[28px] bg-white shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-6 py-5 border-b border-slate-200 bg-gradient-to-r from-emerald-50 via-white to-blue-50">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-600">Квартира сотуви</p>
              <h2 className="mt-1 text-2xl font-bold text-slate-900">
                {apt.unitType === 'parking' ? 'Тураргох' : 'Квартира'} №{apt.number} бўйича расмийлаштириш
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {apt.unitType === 'parking' ? 'Тураргох' : `${apt.floor}-қават • ${apt.entrance}-подъезд`} • {formatCurrency(apt.totalPrice)}
              </p>
            </div>
            <button onClick={onClose} className="h-10 w-10 rounded-2xl bg-white text-slate-500 shadow-sm border border-slate-200 hover:bg-slate-50">
              <X size={16} className="mx-auto" />
            </button>
          </div>
        </div>

        {generatedContract ? (
          <GeneratedContractSuccess
            contract={generatedContract}
            onClose={onClose}
          />
        ) : (
        <div className="flex-1 overflow-y-auto px-6 py-6">
          <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="space-y-6">
              <section className="rounded-3xl border border-slate-200 p-5 bg-slate-50/70">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 mb-3">Битим тури</p>
                <div className="grid grid-cols-2 gap-3">
                  {Object.entries(DEAL_TYPE_META).map(([key, meta]) => (
                    <button key={key} type="button" onClick={() => setDealType(key)} className={`rounded-2xl px-4 py-4 text-left border transition-all ${dealType === key ? 'border-slate-900 bg-slate-900 text-white shadow-lg' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'}`}>
                      <p className="text-sm font-semibold">{meta.title}</p>
                    </button>
                  ))}
                </div>
              </section>

              <section className="rounded-3xl border border-slate-200 p-5">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 mb-4">Мижоз маълумотлари</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label className="label">Мижоз *</label>
                    <div className="relative">
                      <input
                        className="input pr-10"
                        placeholder="Танланг ёки қидиринг..."
                        value={clientSearch}
                        onChange={(e) => {
                          setClientSearch(e.target.value);
                          setClientDropdownOpen(true);
                          if (clientId) setClientId('');
                        }}
                        onFocus={() => setClientDropdownOpen(true)}
                      />
                      <button
                        type="button"
                        onClick={() => setClientDropdownOpen((prev) => !prev)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                          <path d="M5 7.5L10 12.5L15 7.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </button>

                      {clientDropdownOpen && (
                        <div className="absolute z-30 mt-2 w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
                          <button
                            type="button"
                            onClick={() => {
                              setClientId('');
                              setClientSearch('');
                              setClientDropdownOpen(false);
                            }}
                            className="w-full px-4 py-3 text-left text-sm text-slate-500 hover:bg-slate-50 border-b border-slate-100"
                          >
                            Танланг
                          </button>
                          <div className="max-h-60 overflow-y-auto">
                            {filteredClients.length ? filteredClients.map((client) => (
                              <button
                                key={client._id}
                                type="button"
                                onClick={() => {
                                  setClientId(client._id);
                                  setClientSearch(`${client.firstName} ${client.lastName} (${client.phone})`);
                                  setClientDropdownOpen(false);
                                }}
                                className="w-full px-4 py-3 text-left hover:bg-blue-50 transition-colors border-b border-slate-100 last:border-b-0"
                              >
                                <p className="text-sm font-medium text-slate-800">{client.firstName} {client.lastName}</p>
                                <p className="text-xs text-slate-400">{client.phone || 'Телефон йўқ'}</p>
                              </button>
                            )) : (
                              <div className="px-4 py-3 text-sm text-slate-400">Мижоз топилмади</div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                  <div><label className="label">Исм *</label><input className="input" value={clientData.firstName} onChange={setClientField('firstName')} /></div>
                  <div><label className="label">Фамилия *</label><input className="input" value={clientData.lastName} onChange={setClientField('lastName')} /></div>
                  <div><label className="label">Шариф</label><input className="input" value={clientData.middleName} onChange={setClientField('middleName')} /></div>
                  <div><label className="label">Телефон *</label><input className="input" value={clientData.phone} onChange={setClientField('phone')} /></div>
                  <div className="md:col-span-2"><label className="label">Манзил</label><input className="input" value={clientData.address} onChange={setClientField('address')} /></div>
                  <div><label className="label">Паспорт</label><input className="input" value={clientData.passportNumber} onChange={setClientField('passportNumber')} /></div>
                  <div><label className="label">Берилган жойи</label><input className="input" value={clientData.passportIssued} onChange={setClientField('passportIssued')} /></div>
                  <div><label className="label">ПИНФЛ</label><input className="input" value={clientData.pinfl} onChange={setClientField('pinfl')} /></div>
                </div>
              </section>
            </div>

            <div className="space-y-6">
              <section className="rounded-3xl border border-slate-200 p-5 bg-linear-to-br from-slate-900 via-slate-800 to-slate-900 text-white">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-300 mb-4">Нарх жамланмаси</p>
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-1.5 text-slate-300"><Home size={12} />Квартира</span>
                    <span className={`font-semibold ${appliedPromo ? 'line-through text-slate-400 text-xs' : 'text-emerald-300'}`}>{formatCurrency(apt.totalPrice)}</span>
                  </div>
                  {appliedPromo && (
                    <>
                      <div className="flex items-center justify-between text-sm">
                        <span className="flex items-center gap-1.5 text-violet-300"><Tag size={12} />Промокод ({appliedPromo.code})</span>
                        <span className="font-semibold text-red-300">-{formatCurrency(appliedPromo.discountAmount)}</span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-slate-300">Квартира (чегирма)</span>
                        <span className="font-semibold text-emerald-300">{formatCurrency(effectiveAptPrice)}</span>
                      </div>
                    </>
                  )}
                  {linkedParking && (
                    <div className="px-2.5 py-2 rounded-xl bg-teal-900/40 border border-teal-700/40 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-teal-300 text-xs font-semibold">
                        <Car size={12} />Паркинг №{linkedParking.number} ({linkedParking.area} м²)
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-slate-400 text-xs shrink-0">Нарх:</span>
                        <input
                          type="number"
                          min="0"
                          value={extraParkingPrice}
                          onChange={(e) => setExtraParkingPrice(e.target.value)}
                          className="flex-1 bg-white/10 border border-teal-600/40 rounded-lg px-2 py-1 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-400"
                          placeholder="0"
                        />
                        <span className="text-teal-300 text-xs font-semibold shrink-0">сўм</span>
                      </div>
                      {Number(extraParkingPrice) > 0 && (
                        <p className="text-teal-300 text-xs font-semibold text-right">+{formatCurrency(Number(extraParkingPrice))}</p>
                      )}
                    </div>
                  )}
                  {linkedBasement && (
                    <div className="px-2.5 py-2 rounded-xl bg-amber-900/40 border border-amber-700/40 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-amber-300 text-xs font-semibold">
                        <Warehouse size={12} />Подвал №{linkedBasement.number} ({linkedBasement.area} м²)
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-slate-400 text-xs shrink-0">Нарх:</span>
                        <input
                          type="number"
                          min="0"
                          value={extraBasementPrice}
                          onChange={(e) => setExtraBasementPrice(e.target.value)}
                          className="flex-1 bg-white/10 border border-amber-600/40 rounded-lg px-2 py-1 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                          placeholder="0"
                        />
                        <span className="text-amber-300 text-xs font-semibold shrink-0">сўм</span>
                      </div>
                      {Number(extraBasementPrice) > 0 && (
                        <p className="text-amber-300 text-xs font-semibold text-right">+{formatCurrency(Number(extraBasementPrice))}</p>
                      )}
                    </div>
                  )}
                  <div className="flex items-center justify-between border-t border-white/10 pt-2.5">
                    <span className="text-slate-200 font-semibold">Жами нарх</span>
                    <span className="font-bold text-emerald-300 text-base">{formatCurrency(effectivePrice)}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-300">{dealType === 'reservation' ? 'Аванс (ихтиёрий)' : 'Бошланғич тўлов'}</span>
                    <span className="font-semibold">{formatCurrency(initialPayment || 0)}</span>
                  </div>
                  {dealType === 'purchase' && (
                    <div className="flex items-center justify-between text-sm"><span className="text-slate-300">Қолдиқ</span><span className="font-semibold text-red-300">{formatCurrency(Math.max(0, effectivePrice - Number(initialPayment || 0)))}</span></div>
                  )}
                </div>
              </section>

              {dealType === 'purchase' && <section className="rounded-3xl border border-slate-200 p-5">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 mb-3 flex items-center gap-1.5">
                  <Tag size={12} />Промо-код
                </p>
                {appliedPromo ? (
                  <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3 flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <CheckCircle size={15} className="text-emerald-600 shrink-0" />
                        <span className="font-bold text-emerald-800 text-sm tracking-widest">{appliedPromo.code}</span>
                      </div>
                      {appliedPromo.description && <p className="text-xs text-emerald-700 ml-5">{appliedPromo.description}</p>}
                      <p className="text-xs text-emerald-600 font-semibold ml-5 mt-1">
                        {appliedPromo.type === 'percent' ? `${appliedPromo.value}%` : formatCurrency(appliedPromo.value)} чегирма
                        {' '}→ <span className="text-emerald-700">-{formatCurrency(appliedPromo.discountAmount)}</span>
                      </p>
                    </div>
                    <button type="button" onClick={removePromo} className="text-red-400 hover:text-red-600 shrink-0 mt-0.5">
                      <X size={15} />
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <input
                        className="input flex-1 uppercase tracking-widest placeholder:normal-case placeholder:tracking-normal"
                        placeholder="Промокод киритинг..."
                        value={promoInput}
                        onChange={(e) => { setPromoInput(e.target.value.toUpperCase()); setPromoError(''); }}
                        onKeyDown={(e) => e.key === 'Enter' && applyPromo()}
                      />
                      <button
                        type="button"
                        onClick={applyPromo}
                        disabled={!promoInput.trim() || promoLoading}
                        className="px-4 py-2 rounded-xl bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700 disabled:opacity-50 flex items-center gap-1.5 shrink-0"
                      >
                        {promoLoading ? <Loader2 size={14} className="animate-spin" /> : <Tag size={14} />}
                        Қўллаш
                      </button>
                    </div>
                    {promoError && <p className="text-xs text-red-500 flex items-center gap-1"><X size={12} />{promoError}</p>}
                  </div>
                )}
              </section>}

              {dealType === 'reservation' ? (
                <section className="rounded-3xl border border-amber-200 bg-amber-50/60 p-5">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-700 mb-4 flex items-center gap-1.5">
                    <BadgeCheck size={12} />Брон маълумотлари
                  </p>
                  <div className="space-y-4">
                    <div>
                      <label className="label">Аванс / олдиндан тўлов <span className="text-slate-400 font-normal">(ихтиёрий)</span></label>
                      <SumInput value={initialPayment} onChange={(raw) => setInitialPayment(raw === '' ? '' : raw)} placeholder="0" className="input" />
                    </div>
                    <div>
                      <label className="label">Брон муддати</label>
                      <input type="date" className="input" value={reservedUntil} onChange={(e) => setReservedUntil(e.target.value)} />
                    </div>
                    <div><label className="label">Шартнома санаси</label><input type="date" className="input" value={contractDate} onChange={(e) => setContractDate(e.target.value)} /></div>
                    <div>
                      <div className="px-3 py-3 rounded-2xl border-2 border-dashed border-violet-200 bg-violet-50/60 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-700 flex items-center gap-1.5">
                            <FileText size={12} />Брон шартномаси шаблони <span className="text-slate-400 font-normal normal-case tracking-normal">(ихтиёрий)</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => refetchTemplates()}
                            disabled={tplFetching}
                            className="text-[11px] text-violet-700 hover:text-violet-900 underline-offset-2 hover:underline disabled:opacity-50"
                          >
                            {tplFetching ? 'Янгиланмоқда…' : 'Янгилаш'}
                          </button>
                        </div>
                        {availableTemplates.length === 0 ? (
                          <p className="text-[11px] text-slate-500">
                            Шаблонлар йўқ — фақат брон ёзуви яратилади. Шаблон қўшиш учун{' '}
                            <a
                              href={cfg.contractTemplatesPath}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-violet-700 underline"
                            >
                              Шартнома шаблонлари
                            </a>{' '}
                            бўлимига ўтинг.
                          </p>
                        ) : (
                          <>
                            <select
                              value={contractTemplateId}
                              onChange={(e) => setContractTemplateId(e.target.value)}
                              className="input bg-white"
                            >
                              <option value="">— Шаблонсиз (фақат брон) —</option>
                              {availableTemplates.map(t => (
                                <option key={t._id} value={t._id}>{t.name}</option>
                              ))}
                            </select>
                            {(() => {
                              const sel = availableTemplates.find(t => t._id === contractTemplateId);
                              if (!sel) return null;
                              return sel.description ? (
                                <p className="text-xs text-slate-500">{sel.description}</p>
                              ) : null;
                            })()}
                          </>
                        )}
                      </div>
                    </div>
                    <div>
                      <label className="label">Изоҳ</label>
                      <textarea rows={3} className="input resize-none" value={notes} onChange={(e) => setNotes(e.target.value)} />
                    </div>
                  </div>
                </section>
              ) : (
                <section className="rounded-3xl border border-slate-200 p-5">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 mb-4">Шартнома реквизитлари</p>
                  <div className="space-y-4">
                    <div><label className="label">Тузилган жой</label><input className="input" value={contractData.contractPlace} onChange={(e) => setContractData((prev) => ({ ...prev, contractPlace: e.target.value }))} /></div>
                    <div><label className="label">Хонадон манзили</label><input className="input" value={contractData.apartmentAddress} onChange={(e) => setContractData((prev) => ({ ...prev, apartmentAddress: e.target.value }))} /></div>
                    <div><label className="label">Кадастр</label><input className="input" value={contractData.apartmentCadastre} onChange={(e) => setContractData((prev) => ({ ...prev, apartmentCadastre: e.target.value }))} /></div>
                    <div><label className="label">Сотувчи компания</label><input className="input" value={contractData.seller.fullName} onChange={setSellerField('fullName')} /></div>
                    <div><label className="label">Вакил</label><input className="input" value={contractData.seller.representative} onChange={setSellerField('representative')} /></div>
                    <div><label className="label">Асос</label><input className="input" value={contractData.seller.basis} onChange={setSellerField('basis')} /></div>
                    <div><label className="label">Тўлов тури</label><select value={paymentType} onChange={(e) => setPaymentType(e.target.value)} className="input">{Object.entries(PAYMENT_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
                    {cfg.enableContractTemplates && showTemplateSelector && (
                      <div className="px-3 py-3 rounded-2xl border-2 border-dashed border-violet-200 bg-violet-50/60 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-700 flex items-center gap-1.5">
                            <FileText size={12} />Шаблон шартнома {requiresTemplate ? '*' : ''}
                          </label>
                          <button
                            type="button"
                            onClick={() => refetchTemplates()}
                            disabled={tplFetching}
                            className="text-[11px] text-violet-700 hover:text-violet-900 underline-offset-2 hover:underline disabled:opacity-50"
                          >
                            {tplFetching ? 'Янгиланмоқда…' : 'Янгилаш'}
                          </button>
                        </div>
                        {availableTemplates.length === 0 ? (
                          <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 space-y-1">
                            <p>Бу тўлов тури учун шаблон топилмади.</p>
                            <p>
                              <a
                                href="/settings"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-semibold text-amber-900 underline hover:text-amber-950"
                              >
                                Созламалар → Шартнома шаблонлари
                              </a>{' '}
                              бўлимидан DOCX шаблон юкланг ва «Янгилаш» тугмасини босинг.
                            </p>
                            <p className="text-[10px] text-amber-700 pt-1 border-t border-amber-200 mt-1">
                              Сиз: <strong>{user?.role || '?'}</strong> • API қайтарди: <strong>{allTemplates.length}</strong> та шаблон
                              {allTemplates.length > 0 && ` (тўлов тури "${PAYMENT_TYPE_LABELS[paymentType] || paymentType}" учун мос келадигани йўқ)`}
                            </p>
                          </div>
                        ) : (
                          <>
                            <select
                              value={contractTemplateId}
                              onChange={(e) => setContractTemplateId(e.target.value)}
                              className="input bg-white"
                            >
                              {availableTemplates.map(t => (
                                <option key={t._id} value={t._id}>{t.name}</option>
                              ))}
                            </select>
                            {(() => {
                              const sel = availableTemplates.find(t => t._id === contractTemplateId);
                              if (!sel) return null;
                              const author = sel.createdBy
                                ? `${sel.createdBy.firstName || ''} ${sel.createdBy.lastName || ''}`.trim()
                                : '';
                              return (
                                <div className="space-y-0.5">
                                  {sel.description && <p className="text-xs text-slate-500">{sel.description}</p>}
                                  {author && (
                                    <p className="text-[11px] text-slate-400">
                                      Юклаган: <span className="font-medium text-slate-600">{author}</span>
                                      {sel.createdAt && ` • ${formatDate(sel.createdAt)}`}
                                    </p>
                                  )}
                                </div>
                              );
                            })()}
                          </>
                        )}
                      </div>
                    )}
                    {paymentType === 'mixed' && (
                      <div className="px-3 py-3 rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/60 space-y-3">
                        <label className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-700 flex items-center gap-1.5">
                          <Wallet size={12} />Аралаш тўлов тақсимоти
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="text-xs text-slate-600 mb-1 block">Нақд қисми</label>
                            <SumInput
                              value={mixedCash}
                              onChange={(raw) => setMixedCash(raw === '' ? '' : raw)}
                              placeholder="0"
                              className="input bg-white"
                            />
                          </div>
                          <div>
                            <label className="text-xs text-slate-600 mb-1 block">Ипотека қисми</label>
                            <SumInput
                              value={mixedMortgage}
                              onChange={(raw) => setMixedMortgage(raw === '' ? '' : raw)}
                              placeholder="0"
                              className="input bg-white"
                            />
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-xs px-1">
                          <span className="text-slate-600">Жами киритилди</span>
                          <span className="font-semibold text-slate-800">
                            {formatCurrency(Number(mixedCash || 0) + Number(mixedMortgage || 0))}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-xs px-1">
                          <span className="text-slate-600">Хонадон нархи</span>
                          <span className="font-semibold text-slate-800">{formatCurrency(effectivePrice)}</span>
                        </div>
                        <div className="flex items-center justify-between text-xs px-1 pt-2 border-t border-blue-200">
                          <span className="text-slate-600">Қолдиқ (бўлиб тўлаш)</span>
                          <span className={`font-bold ${mixedRemainder > 0 ? 'text-emerald-700' : 'text-slate-700'}`}>
                            {formatCurrency(mixedRemainder)}
                          </span>
                        </div>
                      </div>
                    )}
                    <div><label className="label">Шартнома санаси</label><input type="date" className="input" value={contractDate} onChange={(e) => setContractDate(e.target.value)} /></div>
                    <div>
                      <label className="label">Бошланғич тўлов</label>
                      <SumInput value={initialPayment} onChange={(raw) => setInitialPayment(raw === '' ? '' : raw)} placeholder="0" className="input" />
                      {['installment', 'mortgage', 'mixed'].includes(paymentType) && (() => {
                        const init = Number(initialPayment || 0);
                        const remain = effectivePrice - init;
                        const tooHigh = init >= effectivePrice;
                        return (
                          <p className={`text-[11px] mt-1 ${tooHigh ? 'text-rose-600 font-semibold' : 'text-slate-500'}`}>
                            {tooHigh
                              ? `⚠ Жами нархдан кам бўлиши керак (${formatCurrency(effectivePrice)})`
                              : `Қолдиқ бўлиб тўлаш учун: ${formatCurrency(remain)}`}
                          </p>
                        );
                      })()}
                    </div>
                    {['installment', 'mortgage', 'mixed'].includes(paymentType) && <div><label className="label">Режа тури</label><select value={paymentPlanMethod} onChange={(e) => setPaymentPlanMethod(e.target.value)} className="input"><option value="monthly_amount">Ойлик сумма</option><option value="percentage">Фоиз бўйича</option><option value="auto">Авто</option></select></div>}
                    {['installment', 'mortgage', 'mixed'].includes(paymentType) && <div><label className="label">Давр / ойлар</label><input type="number" min="1" className="input" value={installmentMonths} onChange={(e) => setInstallmentMonths(e.target.value)} /></div>}
                    {['installment', 'mortgage', 'mixed'].includes(paymentType) && <div><label className="label">Фоиз (%)</label><input type="number" min="0" step="0.01" className="input" value={interestRate} onChange={(e) => setInterestRate(e.target.value)} /></div>}
                    {['installment', 'mortgage', 'mixed'].includes(paymentType) && <div><label className="label">Ойлик / бўлиб тўлаш суммаси</label><SumInput value={installmentAmount} onChange={(raw) => setInstallmentAmount(raw === '' ? '' : raw)} placeholder="0" className="input" /></div>}
                    <div><label className="label">Изоҳ</label><textarea rows={3} className="input resize-none" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
                  </div>
                </section>
              )}
            </div>
          </div>
        </div>
        )}

        {!generatedContract && (
          <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
            <p className="text-xs text-slate-500">Менежер: {user?.firstName} {user?.lastName}</p>
            <div className="flex items-center gap-3">
              <button onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-600 hover:bg-slate-50">Бекор қилиш</button>
              <button onClick={submit} disabled={isSaving} className={`px-5 py-2.5 rounded-xl text-white text-sm font-semibold shadow-md disabled:opacity-60 ${dealType === 'reservation' ? 'bg-amber-500 hover:bg-amber-600' : 'bg-emerald-600 hover:bg-emerald-700'}`}>
                {isSaving ? 'Сақланмоқда...' : dealType === 'reservation' ? 'Бронлаш' : 'Шартнома тузиш'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}


