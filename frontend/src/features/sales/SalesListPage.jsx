import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { AlertTriangle, Award, Ban, BadgeCheck, CalendarDays, Car, Clock, FileText, Phone, Plus, Search, ShoppingCart, Tag, Banknote, Calendar, CreditCard, Layers, Building2, User, Warehouse, X } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { LoadingOverlay } from '../../components/common/Spinner';
import { EmptyState } from '../../components/common/EmptyState';
import { formatCurrency, formatDate } from '../../utils/format';
import { SumInput } from '../../components/common/SumInput';
import { useSalesListQueries } from './hooks/useSalesListQueries';


import { PAYMENT_TYPE_LABELS, PAYMENT_FILTERS, saleCreateSchema } from './constants';
import { CancelledSaleDetailModal } from './components/CancelledSaleDetailModal';
import { CreateSaleModal } from './components/CreateSaleModal';
export default function SalesListPage({ apiConfig }) {
  const {
    salesApi,
    queryKey,
    apartmentsQueryKey,
    routeBase,
    showManagerFilter,
  } = apiConfig;
  const qc = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [clientSearch, setClientSearch] = useState('');
  const [selectedClient, setSelectedClient] = useState(null);
  const [showClientDropdown, setShowClientDropdown] = useState(false);
  const clientSearchRef = useRef(null);
  const [filterPayment, setFilterPayment] = useState('');
  const [filterManagerId, setFilterManagerId] = useState('');
  const [cancelDetailSale, setCancelDetailSale] = useState(null);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(t);
  }, [search]);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [appliedDateFrom, setAppliedDateFrom] = useState('');
  const [appliedDateTo, setAppliedDateTo] = useState('');
  const [selectedProject, setSelectedProject] = useState(() => {
    try { return localStorage.getItem('sales_selected_project') || ''; } catch { return ''; }
  });

  const handleProjectChange = (id) => {
    setSelectedProject(id);
    try {
      if (id) localStorage.setItem('sales_selected_project', id);
      else localStorage.removeItem('sales_selected_project');
    } catch { }
  };

  const { projects, sales, apartments, clients, isLoading } = useSalesListQueries(apiConfig, {
    selectedProject,
    appliedDateFrom,
    appliedDateTo,
    debouncedSearch,
  });

  const allSales = sales || [];

  const activeSales = useMemo(() => allSales.filter(s => s.status !== 'cancelled'), [allSales]);
  const cancelledSales = useMemo(() => allSales.filter(s => s.status === 'cancelled'), [allSales]);

  const filteredSales = useMemo(() => {
    let base;
    if (filterPayment === '__cancelled__') base = cancelledSales;
    else if (!filterPayment) base = activeSales;
    else base = activeSales.filter((s) => s.paymentType === filterPayment);
    if (showManagerFilter && filterManagerId) {
      return base.filter((s) => String(s.salesManagerId?._id || s.salesManagerId || '') === filterManagerId);
    }
    return base;
  }, [activeSales, cancelledSales, filterPayment, filterManagerId, showManagerFilter]);

  const managerStats = useMemo(() => {
    if (!showManagerFilter) return [];
    const map = new Map();
    activeSales.forEach((s) => {
      const m = s.salesManagerId;
      const id = m?._id ? String(m._id) : (typeof m === 'string' ? m : '');
      if (!id) return;
      if (!map.has(id)) {
        map.set(id, {
          id,
          name: m && typeof m === 'object'
            ? (`${m.firstName || ''} ${m.lastName || ''}`.trim() || 'Номаълум')
            : 'Номаълум',
          count: 0,
          totalRevenue: 0,
        });
      }
      const entry = map.get(id);
      entry.count += 1;
      entry.totalRevenue += Number(s.totalPrice || 0);
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [activeSales, showManagerFilter]);

  const filteredStats = useMemo(() => {
    const base = activeSales;
    const totalSales = base.length;
    const totalRevenue = base.reduce((sum, s) => sum + (s.totalPrice || 0), 0);
    const totalPaid = base.reduce((sum, s) => {
      const schedPaid = (s.paymentSchedule || []).reduce((a, b) => a + (Number(b.paidAmount) || 0), 0);
      return sum + (Number(s.initialPayment) || 0) + schedPaid;
    }, 0);
    const totalDebt = base.reduce((sum, s) => sum + (Number(s.remainingAmount) || 0), 0);
    return { totalSales, totalRevenue, totalPaid, totalDebt };
  }, [activeSales]);

  const paymentCounts = useMemo(() => {
    const counts = { cash: 0, installment: 0, mortgage: 0, mixed: 0 };
    activeSales.forEach((s) => { if (s.paymentType in counts) counts[s.paymentType]++; });
    return { ...counts, __cancelled__: cancelledSales.length };
  }, [activeSales, cancelledSales]);

  const hasAppliedDate = appliedDateFrom || appliedDateTo;
  const hasActiveFilters = filterPayment || hasAppliedDate || selectedProject || debouncedSearch || (showManagerFilter && filterManagerId);

  const applyDateSearch = () => {
    setAppliedDateFrom(dateFrom);
    setAppliedDateTo(dateTo);
  };

  const resetFilters = () => {
    setFilterPayment('');
    setFilterManagerId('');
    setSearch('');
    setDateFrom(''); setDateTo('');
    setAppliedDateFrom(''); setAppliedDateTo('');
    handleProjectChange('');
  };

  const { register, handleSubmit, control, reset, watch, setValue, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(saleCreateSchema) });
  const selectedAptId = useWatch({ control, name: 'apartmentId' });
  const selectedPaymentType = useWatch({ control, name: 'paymentType' });
  const selectedApt = (apartments || []).find((a) => a._id === selectedAptId);

  const filteredClients = useMemo(() => {
    const term = clientSearch.trim().toLowerCase();
    if (!term) return clients || [];
    return (clients || []).filter((c) => `${c.firstName} ${c.lastName} ${c.phone}`.toLowerCase().includes(term));
  }, [clientSearch, clients]);

  const selectClient = (c) => {
    setSelectedClient(c);
    setValue('clientId', c._id, { shouldValidate: true });
    setClientSearch('');
    setShowClientDropdown(false);
  };
  const clearClient = () => {
    setSelectedClient(null);
    setValue('clientId', '', { shouldValidate: false });
    setClientSearch('');
    setTimeout(() => clientSearchRef.current?.focus(), 50);
  };

  const createMut = useMutation({ mutationFn: (payload) => api.post(salesApi, payload) });

  const onSubmit = handleSubmit(async (data) => {
    if (!selectedApt) return toast.error('Квартира танланмади');
    if (['installment', 'mortgage', 'mixed'].includes(data.paymentType) && Number(data.initialPayment ?? 0) >= Number(selectedApt.totalPrice || 0)) {
      return toast.error('Муддатли / ипотека / аралаш тўлов учун бошланғич тўлов жами нархдан кичик бўлиши керак');
    }
    const payload = {
      ...data,
      totalPrice: selectedApt.totalPrice,
      projectId: selectedApt.projectId,
      initialPayment: data.initialPayment ?? 0,
      dealType: 'purchase',
      paymentPlanMethod: data.paymentPlanMethod || (['installment', 'mortgage', 'mixed'].includes(data.paymentType) ? 'monthly_amount' : 'auto'),
    };
    await toast.promise(createMut.mutateAsync(payload), {
      loading: 'Сотув яратилмоқда...',
      success: 'Сотув муваффақиятли яратилди!',
      error: (e) => e?.response?.data?.message || e?.message || 'Хато юз берди',
    });
    qc.invalidateQueries({ queryKey: [queryKey] });
    qc.invalidateQueries({ queryKey: [apartmentsQueryKey] });
    setShowModal(false);
    setClientSearch('');
    setSelectedClient(null);
    reset();
  });

  const closeModal = () => { setShowModal(false); setClientSearch(''); setSelectedClient(null); setShowClientDropdown(false); reset(); };

  const selectedProjectName = projects?.find((p) => p._id === selectedProject)?.name || '';

  return (
    <PageWrapper
      title="Сотувлар"
      subtitle={selectedProjectName ? `Лойиҳа: ${selectedProjectName}` : 'Квартира сотиш ва шартномалар'}
      actions={<Button icon={<Plus size={15} />} onClick={() => setShowModal(true)}>Янги Сотув</Button>}
    >
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
        <div className="card p-4">
          <p className="text-xs text-slate-500 mb-1">Жами сотувлар</p>
          <p className="text-2xl font-bold text-slate-900">{filteredStats.totalSales}</p>
          {selectedProject && <p className="text-[10px] text-slate-400 mt-0.5">{selectedProjectName}</p>}
        </div>
        <div className="card p-4">
          <p className="text-xs text-slate-500 mb-1">Умумий даромад</p>
          <p className="text-lg font-bold text-emerald-600">{formatCurrency(filteredStats.totalRevenue)}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-slate-500 mb-1">Тўланган</p>
          <p className="text-lg font-bold text-blue-600">{formatCurrency(filteredStats.totalPaid)}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-slate-500 mb-1">Қолдиқ қарз</p>
          <p className="text-lg font-bold text-red-500">{formatCurrency(filteredStats.totalDebt)}</p>
        </div>
      </div>

      {showManagerFilter && managerStats.length > 0 && (
        <div className="card p-4 mb-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-semibold text-slate-700 flex items-center gap-1.5">
              <Award size={14} className="text-amber-500" /> Менежер бўйича сотувлар
            </p>
            {filterManagerId && (
              <button
                onClick={() => setFilterManagerId('')}
                className="text-[11px] font-semibold text-red-600 hover:text-red-700 flex items-center gap-1"
              >
                <X size={11} /> Фильтрни тозалаш
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5">
            {managerStats.map((m) => {
              const isActive = filterManagerId === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => setFilterManagerId(isActive ? '' : m.id)}
                  className={`text-left rounded-xl border p-3 transition-all ${
                    isActive
                      ? 'bg-blue-50 border-blue-400 ring-2 ring-blue-200'
                      : 'bg-slate-50 border-slate-200 hover:bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${isActive ? 'bg-blue-200' : 'bg-blue-100'}`}>
                      <User size={13} className="text-blue-600" />
                    </div>
                    <p className="text-xs font-semibold text-slate-800 truncate">{m.name}</p>
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-xl font-bold text-emerald-600">{m.count}</span>
                    <span className="text-[10px] text-slate-500 font-medium">сотув</span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-0.5 truncate">{formatCurrency(m.totalRevenue)}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="card p-3 mb-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {PAYMENT_FILTERS.map(({ key, label, icon, active, idle }) => {
              const isActive = filterPayment === key;
              const count = key === '' ? activeSales.length : (paymentCounts[key] || 0);
              return (
                <button
                  key={key}
                  onClick={() => setFilterPayment(key)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all duration-150 ${isActive ? active : idle}`}
                >
                  {icon}{label}
                  <span className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${isActive ? 'bg-white/25' : 'bg-black/8'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <div className="relative">
              <User size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Исм ёки телефон..."
                className="input text-sm pl-8 pr-8 py-1.5 w-48"
              />
              {search && (
                <button
                  onClick={() => setSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {projects?.length > 0 && (
              <select
                value={selectedProject}
                onChange={(e) => handleProjectChange(e.target.value)}
                className="input text-sm w-48"
              >
                <option value="">Барча лойиҳалар</option>
                {projects.map((p) => (
                  <option key={p._id} value={p._id}>{p.name}</option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-slate-100">
          <div className="flex items-center gap-1.5 text-slate-500 shrink-0">
            <CalendarDays size={14} />
            <span className="text-xs font-medium">Сана диапазони:</span>
          </div>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && applyDateSearch()}
            className="input text-sm py-1.5 w-36 cursor-pointer"
          />
          <span className="text-slate-300 font-light shrink-0">—</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && applyDateSearch()}
            className="input text-sm py-1.5 w-36 cursor-pointer"
          />
          <button
            onClick={applyDateSearch}
            disabled={!dateFrom && !dateTo}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors"
          >
            <Search size={12} /> Қидириш
          </button>
          {hasAppliedDate && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
              <BadgeCheck size={11} /> {allSales.length} та натижа
            </span>
          )}
          {hasActiveFilters && (
            <button
              onClick={resetFilters}
              className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-xs font-semibold text-red-600 hover:bg-red-100 transition-colors"
            >
              <X size={12} /> Тозалаш
            </button>
          )}
        </div>
      </div>

      {isLoading ? <LoadingOverlay /> : !filteredSales?.length ? (
        <EmptyState
          icon={ShoppingCart}
          title={search ? `"${search}" бўйича сотувлар топилмади` : hasActiveFilters ? 'Фильтр бўйича сотувлар топилмади' : 'Сотувлар топилмади'}
          description={search ? 'Исм ёки телефонни текширинг' : undefined}
          action={!hasActiveFilters ? <Button size="sm" onClick={() => setShowModal(true)}>Янги Сотув</Button> : null}
        />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th className="w-52">Шартнома</th>
                <th className="w-36">Квартира</th>
                <th>Мижоз</th>
                {showManagerFilter && <th className="w-36">Менежер</th>}
                <th className="w-44">Нарх</th>
                <th className="w-36">Бошланғич</th>
                <th className="w-36">Қолдиқ</th>
                <th className="w-28">Тўлов тури</th>
                <th className="w-24">Сана</th>
              </tr>
            </thead>
            <tbody>
              {filteredSales.map((s) => {
                const remaining = s.remainingAmount ?? ((s.totalPrice || 0) - (s.initialPayment || 0));
                const purchased = s.dealType === 'purchase' || s.apartmentId;
                const scheduleTotal = (s.paymentSchedule || []).reduce((sum, item) => sum + Math.round(Number(item.amount || 0)), 0);
                const schedulePaid = (s.paymentSchedule || []).reduce((sum, item) => sum + Math.round(Number(item.paidAmount || 0)), 0);
                const contractTotal = Math.round(Number(s.initialPayment || 0)) + scheduleTotal;
                const paidTotal = Math.min(contractTotal, Math.round(Number(s.initialPayment || 0)) + schedulePaid);
                const progressPercent = contractTotal > 0 ? Math.min(100, Math.round((paidTotal / contractTotal) * 100)) : 0;
                const hasPaymentSchedule = Array.isArray(s.paymentSchedule) && s.paymentSchedule.length > 0 && scheduleTotal > 0;
                const isCash = s.paymentType === 'cash';

                const ptStyle = {
                  cash: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
                  installment: 'bg-blue-50    text-blue-700    border border-blue-200',
                  mortgage: 'bg-violet-50  text-violet-700  border border-violet-200',
                  mixed: 'bg-orange-50  text-orange-700  border border-orange-200',
                }[s.paymentType] || 'bg-slate-100 text-slate-600';

                const ptIcon = {
                  cash: <Banknote size={11} />, installment: <Calendar size={11} />,
                  mortgage: <Building2 size={11} />, mixed: <CreditCard size={11} />,
                }[s.paymentType];

                return (
                  <tr key={s._id} className={s.status === 'cancelled' ? 'bg-red-50/40' : ''}>
                    <td>
                      <Link to={`${routeBase}/${s._id}`} className={`inline-flex items-center gap-1.5 font-semibold text-sm ${s.status === 'cancelled' ? 'text-slate-400 hover:text-slate-600' : 'text-blue-700 hover:text-blue-900'}`}>
                        <FileText size={13} className="shrink-0" />
                        <span className="truncate max-w-40">{s.contractNumber || s._id.slice(-8)}</span>
                      </Link>
                      <div className="mt-1.5">
                        {s.status === 'cancelled' ? (
                          <button
                            onClick={() => setCancelDetailSale(s)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-50 border border-red-200 text-[10px] font-semibold text-red-600 hover:bg-red-100 hover:border-red-300 transition-colors cursor-pointer"
                          >
                            <Ban size={9} /> Бекор қилинган · <span className="underline underline-offset-2">Сабаб</span>
                          </button>
                        ) : isCash ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[10px] font-semibold text-emerald-700">
                            <Banknote size={9} /> Тўлиқ тўланган
                          </span>
                        ) : hasPaymentSchedule ? (
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-linear-to-r from-emerald-400 to-blue-500 transition-all"
                                style={{ width: `${progressPercent}%` }}
                              />
                            </div>
                            <span className="text-[10px] font-semibold text-slate-500 shrink-0">{progressPercent}%</span>
                          </div>
                        ) : null}
                      </div>
                    </td>

                    <td>
                      <div className="flex items-start gap-1.5">
                        {purchased && <BadgeCheck size={14} className="text-emerald-500 shrink-0 mt-0.5" />}
                        <div>
                          <p className="font-semibold text-slate-900 text-sm">Кв. {s.apartmentId?.number || '—'}</p>
                          <p className="text-[11px] text-slate-400 leading-tight mb-1">{s.apartmentId?.floor}-қ · {s.apartmentId?.area} м²</p>
                          <div className="flex items-center gap-1">
                            {s.apartmentId?.linkedUnitId && (
                              <div className="group relative inline-flex">
                                <span className="w-6 h-6 flex items-center justify-center rounded-lg bg-teal-50 border border-teal-200 text-teal-600 cursor-default hover:bg-teal-100 transition-colors">
                                  <Car size={11} />
                                </span>
                                <div className="pointer-events-none absolute bottom-full left-0 mb-2 hidden group-hover:block z-50">
                                  <div className="bg-slate-800 text-white text-[11px] rounded-xl px-3 py-2 shadow-xl min-w-max space-y-0.5">
                                    <p className="font-semibold text-teal-300">Паркинг</p>
                                    <p className="font-bold text-sm">№{s.apartmentId.linkedUnitId.number}</p>
                                    <p className="text-slate-400">{s.apartmentId.linkedUnitId.floor}-қ · {s.apartmentId.linkedUnitId.area} м²</p>
                                    {s.apartmentId.linkedUnitId.totalPrice > 0 && (
                                      <p className="font-semibold text-emerald-400 pt-0.5 border-t border-white/10">{formatCurrency(s.apartmentId.linkedUnitId.totalPrice)}</p>
                                    )}
                                    {s.apartmentId.linkedUnitAt && <p className="text-slate-500 text-[10px]">{formatDate(s.apartmentId.linkedUnitAt)}</p>}
                                  </div>
                                </div>
                              </div>
                            )}
                            {s.apartmentId?.linkedBasementId && (
                              <div className="group relative inline-flex">
                                <span className="w-6 h-6 flex items-center justify-center rounded-lg bg-amber-50 border border-amber-200 text-amber-600 cursor-default hover:bg-amber-100 transition-colors">
                                  <Warehouse size={11} />
                                </span>
                                <div className="pointer-events-none absolute bottom-full left-0 mb-2 hidden group-hover:block z-50">
                                  <div className="bg-slate-800 text-white text-[11px] rounded-xl px-3 py-2 shadow-xl min-w-max space-y-0.5">
                                    <p className="font-semibold text-amber-300">Подвал</p>
                                    <p className="font-bold text-sm">№{s.apartmentId.linkedBasementId.number}</p>
                                    <p className="text-slate-400">{s.apartmentId.linkedBasementId.floor}-қ · {s.apartmentId.linkedBasementId.area} м²</p>
                                    {s.apartmentId.linkedBasementId.totalPrice > 0 && (
                                      <p className="font-semibold text-emerald-400 pt-0.5 border-t border-white/10">{formatCurrency(s.apartmentId.linkedBasementId.totalPrice)}</p>
                                    )}
                                    {s.apartmentId.linkedBasementAt && <p className="text-slate-500 text-[10px]">{formatDate(s.apartmentId.linkedBasementAt)}</p>}
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td>
                      <p className="font-medium text-slate-800 text-sm">{s.clientId?.firstName} {s.clientId?.lastName}</p>
                      <p className="text-[11px] text-slate-400">{s.clientId?.phone}</p>
                    </td>

                    {showManagerFilter && (
                    <td>
                      {s.salesManagerId ? (
                        <div className="flex items-center gap-1.5">
                          <div className="w-6 h-6 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
                            <User size={10} className="text-blue-600" />
                          </div>
                          <p className="text-xs font-medium text-slate-700 truncate">
                            {`${s.salesManagerId?.firstName || ''} ${s.salesManagerId?.lastName || ''}`.trim() || '—'}
                          </p>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">—</span>
                      )}
                    </td>
                    )}

                    <td className="whitespace-nowrap">
                      {s.promoCode && s.originalPrice > 0 && (
                        <p className="text-[11px] text-slate-400 line-through leading-none">{formatCurrency(s.originalPrice)}</p>
                      )}
                      <p className="font-semibold text-slate-800 text-sm">{formatCurrency(s.totalPrice)}</p>
                      {s.promoCode && (
                        <div className="mt-0.5 space-y-0.5">
                          <span className="inline-flex items-center gap-0.5 bg-violet-50 border border-violet-200 rounded px-1.5 py-0.5 text-[10px] font-bold text-violet-700 whitespace-nowrap">
                            <Tag size={8} className="shrink-0" />{s.promoCode}
                          </span>
                          <p className="text-[10px] font-semibold text-emerald-600 whitespace-nowrap">-{formatCurrency(s.promoDiscount)} тежалди</p>
                        </div>
                      )}
                    </td>

                    <td className="whitespace-nowrap">
                      <span className="font-semibold text-emerald-600 text-sm">{formatCurrency(s.initialPayment)}</span>
                    </td>

                    <td className="whitespace-nowrap">
                      <span className={`font-semibold text-sm ${remaining > 0 ? 'text-red-500' : 'text-slate-400'}`}>
                        {formatCurrency(remaining)}
                      </span>
                    </td>

                    <td>
                      <div className="flex flex-col gap-1 items-start">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold whitespace-nowrap ${ptStyle}`}>
                          {ptIcon}{PAYMENT_TYPE_LABELS[s.paymentType] || s.paymentType}
                        </span>
                        {['installment', 'mortgage', 'mixed'].includes(s.paymentType) && s.installmentMonths > 0 && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500">
                            <Calendar size={9} className="text-slate-400" />
                            {s.installmentMonths} ой
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="text-[11px] text-slate-400 whitespace-nowrap">
                      {formatDate(s.contractDate || s.createdAt)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <CancelledSaleDetailModal
        sale={cancelDetailSale}
        routeBase={routeBase}
        onClose={() => setCancelDetailSale(null)}
      />

      <CreateSaleModal
        isOpen={showModal}
        onClose={closeModal}
        onSubmit={onSubmit}
        isSubmitting={isSubmitting}
        register={register}
        errors={errors}
        watch={watch}
        setValue={setValue}
        apartments={apartments}
        selectedApt={selectedApt}
        selectedPaymentType={selectedPaymentType}
        selectedClient={selectedClient}
        clearClient={clearClient}
        clientSearch={clientSearch}
        setClientSearch={setClientSearch}
        showClientDropdown={showClientDropdown}
        setShowClientDropdown={setShowClientDropdown}
        filteredClients={filteredClients}
        selectClient={selectClient}
        clientSearchRef={clientSearchRef}
      />
    </PageWrapper>
  );
}
