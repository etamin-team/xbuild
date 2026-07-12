import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Plus, Search, X, AlertTriangle, Clock, CheckCircle2, Bell,
  Phone, Calendar, ChevronDown, ChevronUp, Banknote,
  User, Trash2, Edit2, CreditCard, History, Info,
  DollarSign, ArrowDownLeft,
} from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Modal } from '../../components/common/Modal';
import { Button } from '../../components/common/Button';
import { SumInput } from '../../components/common/SumInput';
import { KpiCard } from '../../components/common/KpiCard';
import { EmptyState } from '../../components/common/EmptyState';
import { TableCardSkeleton } from '../../components/common/Skeleton';
import { formatDate } from '../../utils/format';
import { useNotify } from '../../hooks/useNotify';
import { useConfirm } from '../../hooks/useConfirm';
import { cn } from '../../utils/cn';

const STATUS = {
  active:  { label: 'Фаол',           icon: Clock,         badge: 'bg-blue-100 text-blue-700 border border-blue-200',    row: 'border-l-blue-400',    bg: '' },
  overdue: { label: 'Муддати ўтган',  icon: AlertTriangle, badge: 'bg-red-100 text-red-700 border border-red-200',       row: 'border-l-red-500',     bg: 'bg-red-50/40' },
  paid:    { label: 'Тўланган',       icon: CheckCircle2,  badge: 'bg-emerald-100 text-emerald-700 border border-emerald-200', row: 'border-l-emerald-400', bg: 'bg-emerald-50/20' },
};

const TYPE_LABELS = { installment: 'Рассрочка', debt: 'Қарз', other: 'Бошқа' };
const TYPE_BADGE  = { installment: 'bg-violet-100 text-violet-700', debt: 'bg-amber-100 text-amber-700', other: 'bg-slate-100 text-slate-600' };

const TABS = [
  { value: '',        label: 'Барчаси' },
  { value: 'active',  label: 'Активлар' },
  { value: 'overdue', label: 'Муддати ўтган' },
  { value: 'paid',    label: 'Тўланган' },
];

function todayISO() { return new Date().toISOString().substring(0, 10); }

function daysUntil(dateStr) {
  if (!dateStr) return null;
  return Math.ceil((new Date(dateStr) - new Date()) / 86400000);
}

function fmtUZS(n) {
  if (!n || n <= 0) return null;
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)} млрд сўм`;
  if (n >= 1_000_000)     return `${(n / 1_000_000).toFixed(1)} млн сўм`;
  return `${new Intl.NumberFormat('uz-UZ').format(Math.round(n))} сўм`;
}
function fmtUSD(n) {
  if (!n || n <= 0) return null;
  return `$${new Intl.NumberFormat('uz-UZ').format(Math.round(n))}`;
}

const positiveNum = z.preprocess(
  v => (v === '' || v === undefined || v === null) ? 0 : Number(v),
  z.number().min(0)
);

const debtSchema = z.object({
  fullName:          z.string().min(2, 'Исм-фамилияни киритинг'),
  phone:             z.string().min(7, 'Телефонни киритинг'),
  type:              z.enum(['installment', 'debt', 'other']),
  typeLabel:         z.string().optional(),
  currency:          z.enum(['UZS', 'USD', 'BOTH']),
  originalAmountUZS: positiveNum,
  originalAmountUSD: positiveNum,
  issuedDate:        z.string().optional(),
  dueDate:           z.string().min(1, 'Тўлов муддатини киритинг'),
  creditorName:      z.string().optional(),
  creditorPhone:     z.string().optional(),
  note:              z.string().optional(),
}).refine(d => {
  if (d.currency === 'UZS')  return d.originalAmountUZS > 0;
  if (d.currency === 'USD')  return d.originalAmountUSD > 0;
  if (d.currency === 'BOTH') return d.originalAmountUZS > 0 || d.originalAmountUSD > 0;
  return true;
}, { message: 'Суммани киритинг', path: ['originalAmountUZS'] });

const paySchema = z.object({
  amountUZS: positiveNum,
  amountUSD: positiveNum,
  date:      z.string().optional(),
  note:      z.string().optional(),
}).refine(d => d.amountUZS > 0 || d.amountUSD > 0, {
  message: 'Суммани киритинг',
  path: ['amountUZS'],
});

function StatusBadge({ status }) {
  const cfg = STATUS[status] || STATUS.active;
  const Icon = cfg.icon;
  return (
    <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold', cfg.badge)}>
      <Icon size={10} />{cfg.label}
    </span>
  );
}

function CurrencyTag({ currency }) {
  const map = {
    UZS:  'bg-blue-50 text-blue-700 border border-blue-200',
    USD:  'bg-green-50 text-green-700 border border-green-200',
    BOTH: 'bg-purple-50 text-purple-700 border border-purple-200',
  };
  return (
    <span className={cn('inline-flex px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wide', map[currency] || map.UZS)}>
      {currency}
    </span>
  );
}

function PaymentHistoryPanel({ debtId }) {
  const { data, isLoading } = useQuery({
    queryKey: ['dl-payments', debtId],
    queryFn: () => api.get(`/karzdorlar/${debtId}/payments`),
    select: r => r.data,
    enabled: !!debtId,
  });

  if (isLoading) return <p className="text-xs text-slate-400 py-2">Юкланмоқда...</p>;
  if (!data?.length) return <p className="text-xs text-slate-400 py-2">Тўловлар йўқ</p>;

  return (
    <div className="space-y-1.5">
      {data.map((p, i) => {
        const parts = [];
        if (p.amountUZS > 0) parts.push(fmtUZS(p.amountUZS));
        if (p.amountUSD > 0) parts.push(fmtUSD(p.amountUSD));
        return (
          <div key={p._id || i} className="flex items-center justify-between py-1.5 px-2 rounded-lg bg-emerald-50/60 border border-emerald-100">
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 bg-emerald-400 rounded-full shrink-0" />
              <span className="text-xs text-slate-600 font-medium">{formatDate(p.date)}</span>
              {p.note && <span className="text-xs text-slate-400 italic">— {p.note}</span>}
            </div>
            <span className="text-xs font-bold text-emerald-600">
              +{parts.join(' + ') || '—'}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function DebtRow({ debt, onEdit, onDelete, onPay }) {
  const [expanded, setExpanded] = useState(false);
  const st = STATUS[debt.status] || STATUS.active;
  const days = daysUntil(debt.dueDate);

  const origUZS = debt.originalAmountUZS || 0;
  const origUSD = debt.originalAmountUSD || 0;
  const remUZS  = debt.remainingUZS || 0;
  const remUSD  = debt.remainingUSD || 0;
  const paidUZS = origUZS - remUZS;
  const paidUSD = origUSD - remUSD;

  const totalOrig = origUZS + origUSD * 12000;
  const totalPaid = paidUZS + paidUSD * 12000;
  const pct = totalOrig > 0 ? Math.min(100, Math.round((totalPaid / totalOrig) * 100)) : 0;

  return (
    <>
      <tr
        className={cn('border-l-4 transition-colors cursor-pointer hover:bg-slate-50/80', st.row, st.bg)}
        onClick={() => setExpanded(e => !e)}
      >
        <td className="px-4 py-3 min-w-[180px]">
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <p className="text-sm font-semibold text-slate-900 leading-tight">{debt.fullName}</p>
              <CurrencyTag currency={debt.currency} />
            </div>
            <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
              <Phone size={10} className="text-slate-400" />
              {debt.phone}
            </p>
            <div className="flex items-center gap-1 mt-0.5 flex-wrap">
              <span className={cn('inline-flex px-1.5 py-0.5 rounded text-[10px] font-medium', TYPE_BADGE[debt.type] || TYPE_BADGE.other)}>
                {debt.type === 'other' && debt.typeLabel ? debt.typeLabel : (TYPE_LABELS[debt.type] || debt.type)}
              </span>
              <StatusBadge status={debt.status} />
              {debt.telegramChatId ? (
                <span title="Telegram bot ulangan — xabarnomalar faol"
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-sky-100 text-sky-600 border border-sky-200">
                  <svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.894 8.221-1.97 9.28c-.145.658-.537.818-1.084.508l-3-2.21-1.447 1.394c-.16.16-.295.295-.605.295l.213-3.053 5.56-5.023c.242-.213-.054-.333-.373-.12L7.1 13.555l-2.94-.92c-.64-.203-.654-.64.135-.954l11.566-4.461c.537-.194 1.006.131.833.95z"/>
                  </svg>
                  Faol
                </span>
              ) : (
                <span title="Telegram bot ulanmagan"
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-400 border border-slate-200">
                  <svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.894 8.221-1.97 9.28c-.145.658-.537.818-1.084.508l-3-2.21-1.447 1.394c-.16.16-.295.295-.605.295l.213-3.053 5.56-5.023c.242-.213-.054-.333-.373-.12L7.1 13.555l-2.94-.92c-.64-.203-.654-.64.135-.954l11.566-4.461c.537-.194 1.006.131.833.95z"/>
                  </svg>
                  Ulanmagan
                </span>
              )}
            </div>
          </div>
        </td>

        <td className="px-3 py-3 hidden sm:table-cell">
          <div className="flex flex-col gap-0.5 text-right">
            {origUZS > 0 && <p className="text-xs font-medium text-slate-700">{new Intl.NumberFormat('uz-UZ').format(origUZS)} <span className="text-slate-400 text-[10px]">сўм</span></p>}
            {origUSD > 0 && <p className="text-xs font-medium text-green-700">${new Intl.NumberFormat('uz-UZ').format(origUSD)}</p>}
          </div>
        </td>

        <td className="px-3 py-3">
          <div className="flex flex-col gap-0.5 text-right">
            {remUZS > 0 && (
              <p className={cn('text-sm font-bold', debt.status === 'paid' ? 'text-emerald-600' : debt.status === 'overdue' ? 'text-red-600' : 'text-slate-900')}>
                {new Intl.NumberFormat('uz-UZ').format(remUZS)} <span className="text-[10px] font-normal text-slate-400">сўм</span>
              </p>
            )}
            {remUSD > 0 && (
              <p className={cn('text-sm font-bold', debt.status === 'overdue' ? 'text-red-600' : 'text-green-700')}>
                ${new Intl.NumberFormat('uz-UZ').format(remUSD)}
              </p>
            )}
            {debt.status === 'paid' && remUZS <= 0 && remUSD <= 0 && (
              <p className="text-sm font-bold text-emerald-600">Тўланган</p>
            )}
          </div>
        </td>

        <td className="px-3 py-3 hidden md:table-cell min-w-[90px]">
          <div className="flex items-center gap-1.5">
            <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={cn('h-full rounded-full transition-all', debt.status === 'paid' ? 'bg-emerald-500' : 'bg-blue-500')}
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="text-[10px] text-slate-400 w-8 text-right">{pct}%</span>
          </div>
        </td>

        <td className="px-3 py-3 hidden lg:table-cell">
          <p className="text-xs text-slate-700 font-medium">{formatDate(debt.dueDate)}</p>
          {days !== null && debt.status !== 'paid' && (
            <p className={cn('text-[10px] font-semibold mt-0.5',
              days < 0   ? 'text-red-500'   :
              days <= 3  ? 'text-amber-500' : 'text-slate-400'
            )}>
              {days < 0 ? `${Math.abs(days)} кун кечикди` : days === 0 ? '⚡ Бугун!' : `${days} кун қолди`}
            </p>
          )}
        </td>

        <td className="px-3 py-3" onClick={e => e.stopPropagation()}>
          <div className="flex items-center gap-0.5">
            {debt.status !== 'paid' && (
              <button title="Тўлов" onClick={() => onPay(debt)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 transition-colors">
                <CreditCard size={15} />
              </button>
            )}
            <button title="Таҳрирлаш" onClick={() => onEdit(debt)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors">
              <Edit2 size={15} />
            </button>
            <button title="Ўчириш" onClick={() => onDelete(debt)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors">
              <Trash2 size={15} />
            </button>
            <span className="p-1.5 text-slate-300">
              {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </span>
          </div>
        </td>
      </tr>

      {expanded && (
        <tr className="bg-slate-50/60">
          <td colSpan={6} className="px-5 py-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-2">
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Маълумот</p>
                {debt.creditorName && (
                  <div className="flex items-center gap-2 text-xs text-slate-600 bg-white rounded-lg px-3 py-2 border border-slate-100">
                    <User size={12} className="text-slate-400 shrink-0" />
                    <span className="text-slate-400">Кредитор:</span>
                    <span className="font-semibold">{debt.creditorName}</span>
                    {debt.creditorPhone && <span className="text-slate-400">— {debt.creditorPhone}</span>}
                  </div>
                )}
                <div className="flex items-center gap-2 text-xs text-slate-600 bg-white rounded-lg px-3 py-2 border border-slate-100">
                  <Calendar size={12} className="text-slate-400 shrink-0" />
                  <span className="text-slate-400">Берилган сана:</span>
                  <span className="font-semibold">{formatDate(debt.issuedDate)}</span>
                </div>
                <div className="bg-white rounded-lg px-3 py-2 border border-slate-100 text-xs">
                  <p className="text-slate-400 mb-1.5">Тўлов ҳолати:</p>
                  {origUZS > 0 && (
                    <div className="flex justify-between items-center">
                      <span className="text-blue-600 font-medium">So'm:</span>
                      <span>
                        <span className="text-emerald-600 font-semibold">{new Intl.NumberFormat('uz-UZ').format(paidUZS)}</span>
                        <span className="text-slate-400"> / {new Intl.NumberFormat('uz-UZ').format(origUZS)}</span>
                      </span>
                    </div>
                  )}
                  {origUSD > 0 && (
                    <div className="flex justify-between items-center mt-1">
                      <span className="text-green-600 font-medium">USD:</span>
                      <span>
                        <span className="text-emerald-600 font-semibold">${new Intl.NumberFormat('uz-UZ').format(paidUSD)}</span>
                        <span className="text-slate-400"> / ${new Intl.NumberFormat('uz-UZ').format(origUSD)}</span>
                      </span>
                    </div>
                  )}
                </div>
                {debt.note && (
                  <div className="flex items-start gap-2 text-xs text-slate-600 bg-amber-50 rounded-lg px-3 py-2 border border-amber-100">
                    <Info size={12} className="text-amber-400 mt-0.5 shrink-0" />
                    <span className="italic text-slate-600">{debt.note}</span>
                  </div>
                )}
                {debt.telegramChatId && (
                  <p className="text-[11px] text-emerald-600 flex items-center gap-1">
                    <CheckCircle2 size={10} /> Telegram бот уланган
                  </p>
                )}
              </div>

              <div>
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1">
                  <History size={11} /> Тўловлар тарихи
                </p>
                <PaymentHistoryPanel debtId={debt._id} currency={debt.currency} />
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function CurrencySelector({ value, onChange }) {
  const opts = [
    {
      val:    'UZS',
      symbol: '₸',
      label:  'Сўм',
      desc:   'UZS · So\'m',
      active: 'bg-blue-600 text-white shadow-md shadow-blue-200',
      idle:   'bg-white text-slate-600 border border-slate-200 hover:border-blue-300 hover:text-blue-700 hover:bg-blue-50',
      symBg:  'bg-blue-100 text-blue-600',
      symActive: 'bg-white/20 text-white',
    },
    {
      val:    'USD',
      symbol: '$',
      label:  'Доллар',
      desc:   'USD · Dollar',
      active: 'bg-emerald-600 text-white shadow-md shadow-emerald-200',
      idle:   'bg-white text-slate-600 border border-slate-200 hover:border-emerald-300 hover:text-emerald-700 hover:bg-emerald-50',
      symBg:  'bg-emerald-100 text-emerald-600',
      symActive: 'bg-white/20 text-white',
    },
    {
      val:    'BOTH',
      symbol: '⇄',
      label:  'Иккиси',
      desc:   'Сўм + Доллар',
      active: 'bg-violet-600 text-white shadow-md shadow-violet-200',
      idle:   'bg-white text-slate-600 border border-slate-200 hover:border-violet-300 hover:text-violet-700 hover:bg-violet-50',
      symBg:  'bg-violet-100 text-violet-600',
      symActive: 'bg-white/20 text-white',
    },
  ];

  return (
    <div className="flex gap-2 bg-slate-100 p-1 rounded-xl">
      {opts.map(o => {
        const isActive = value === o.val;
        return (
          <button
            key={o.val}
            type="button"
            onClick={() => onChange(o.val)}
            className={cn(
              'flex-1 flex items-center gap-2.5 px-3 py-2 rounded-lg transition-all duration-200 select-none',
              isActive ? o.active : o.idle,
            )}
          >
            <span className={cn(
              'w-7 h-7 rounded-lg flex items-center justify-center text-sm font-black shrink-0 transition-all',
              isActive ? o.symActive : o.symBg
            )}>
              {o.symbol}
            </span>
            <div className="flex flex-col items-start min-w-0">
              <span className="text-xs font-bold leading-tight">{o.label}</span>
              <span className={cn('text-[10px] leading-tight font-medium', isActive ? 'text-white/60' : 'text-slate-400')}>
                {o.desc}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}

function DebtFormModal({ isOpen, onClose, editingDebt }) {
  const notify = useNotify();
  const qc     = useQueryClient();

  const defaults = {
    fullName: '', phone: '', type: 'debt', typeLabel: '',
    currency: 'UZS',
    originalAmountUZS: '', originalAmountUSD: '',
    issuedDate: todayISO(), dueDate: '',
    creditorName: '', creditorPhone: '', note: '',
  };

  const { register, handleSubmit, control, watch, reset,
          formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(debtSchema),
    defaultValues: defaults,
  });

  useEffect(() => {
    if (!isOpen) return;
    if (editingDebt) {
      reset({
        fullName:          editingDebt.fullName          || '',
        phone:             editingDebt.phone             || '',
        type:              editingDebt.type              || 'debt',
        typeLabel:         editingDebt.typeLabel         || '',
        currency:          editingDebt.currency          || 'UZS',
        originalAmountUZS: editingDebt.originalAmountUZS || '',
        originalAmountUSD: editingDebt.originalAmountUSD || '',
        issuedDate:        editingDebt.issuedDate ? editingDebt.issuedDate.substring(0, 10) : todayISO(),
        dueDate:           editingDebt.dueDate    ? editingDebt.dueDate.substring(0, 10)    : '',
        creditorName:      editingDebt.creditorName  || '',
        creditorPhone:     editingDebt.creditorPhone || '',
        note:              editingDebt.note           || '',
      });
    } else {
      reset(defaults);
    }
  }, [isOpen, editingDebt]);

  const watchType     = watch('type');
  const watchCurrency = watch('currency');
  const watchPhone    = watch('phone');

  const saveMut = useMutation({
    mutationFn: payload => editingDebt
      ? api.put(`/karzdorlar/${editingDebt._id}`, payload)
      : api.post('/karzdorlar', payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['dl-list'] });
      qc.invalidateQueries({ queryKey: ['dl-summary'] });
      notify.success(editingDebt ? 'Қарз янгиланди' : 'Қарз қўшилди');
      onClose();
    },
    onError: e => notify.error(e.message || 'Сақлашда хато'),
  });

  const onSubmit = handleSubmit(data => {
    const payload = { ...data };
    if (payload.type !== 'other') delete payload.typeLabel;
    saveMut.mutate(payload);
  });

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title={editingDebt ? 'Қарзни таҳрирлаш' : 'Янги қарз қўшиш'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Бекор қилиш</Button>
          <Button loading={isSubmitting || saveMut.isPending} onClick={onSubmit}>
            {editingDebt ? 'Сақлаш' : 'Қарз қўшиш'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">

        <div>
          <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-3 flex items-center gap-1.5">
            <User size={12} /> Қарздор маълумоти
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 sm:col-span-1">
              <label className="label">ФИО *</label>
              <input
                {...register('fullName')}
                className={cn('input', errors.fullName && 'border-red-400')}
                placeholder="Фамилия Исм Отасининг исми"
              />
              {errors.fullName && <p className="form-error">{errors.fullName.message}</p>}
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="label">Телефон *</label>
              <input
                {...register('phone')}
                className={cn('input', errors.phone && 'border-red-400')}
                placeholder="+998901234567"
              />
              {errors.phone && <p className="form-error">{errors.phone.message}</p>}
              <p className="text-[11px] text-slate-400 mt-1">
                Telegram: <span className="font-mono bg-slate-100 px-1 rounded">/start {watchPhone || '[телефон]'}</span>
              </p>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-4">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-3 flex items-center gap-1.5">
            <Banknote size={12} /> Қарз тури ва валюта
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 sm:col-span-1">
              <label className="label">Тури *</label>
              <select {...register('type')} className="input">
                <option value="debt">💰 Қарз</option>
                <option value="installment">📅 Рассрочка</option>
                <option value="other">📝 Бошқа</option>
              </select>
            </div>
            {watchType === 'other' && (
              <div className="col-span-2 sm:col-span-1">
                <label className="label">Тур номи</label>
                <input {...register('typeLabel')} className="input" placeholder="Масалан: Лизинг" />
              </div>
            )}

            <div className="col-span-2">
              <label className="label">Валюта *</label>
              <Controller
                name="currency"
                control={control}
                render={({ field }) => (
                  <CurrencySelector value={field.value} onChange={field.onChange} />
                )}
              />
            </div>

            {(watchCurrency === 'UZS' || watchCurrency === 'BOTH') && (
              <div className={watchCurrency === 'BOTH' ? '' : 'col-span-2'}>
                <label className="label">
                  Сумма (Сўм) *
                  {watchCurrency === 'BOTH' && <span className="ml-1 text-blue-500 font-normal">(UZS)</span>}
                </label>
                <Controller
                  name="originalAmountUZS"
                  control={control}
                  render={({ field }) => (
                    <SumInput
                      value={field.value}
                      onChange={field.onChange}
                      className={cn('input', errors.originalAmountUZS && 'border-red-400')}
                      placeholder="1 000 000"
                    />
                  )}
                />
                {errors.originalAmountUZS && (
                  <p className="form-error">{errors.originalAmountUZS.message}</p>
                )}
              </div>
            )}

            {(watchCurrency === 'USD' || watchCurrency === 'BOTH') && (
              <div className={watchCurrency === 'BOTH' ? '' : 'col-span-2'}>
                <label className="label">
                  Сумма (Доллар) *
                  {watchCurrency === 'BOTH' && <span className="ml-1 text-green-500 font-normal">(USD)</span>}
                </label>
                <div className="relative">
                  <DollarSign size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-green-500" />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    {...register('originalAmountUSD')}
                    className={cn('input pl-8', errors.originalAmountUSD && 'border-red-400')}
                    placeholder="500"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-slate-100 pt-4">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-3 flex items-center gap-1.5">
            <Calendar size={12} /> Санлар
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Берилган сана</label>
              <input type="date" {...register('issuedDate')} className="input" />
            </div>
            <div>
              <label className="label">Тўлов муддати *</label>
              <input
                type="date"
                {...register('dueDate')}
                className={cn('input', errors.dueDate && 'border-red-400')}
              />
              {errors.dueDate && <p className="form-error">{errors.dueDate.message}</p>}
            </div>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-4">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-3 flex items-center gap-1.5">
            <ArrowDownLeft size={12} /> Кредитор <span className="normal-case font-normal text-slate-400">(ихтиёрий)</span>
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Кредитор ФИО</label>
              <input {...register('creditorName')} className="input" placeholder="Ким берди?" />
            </div>
            <div>
              <label className="label">Кредитор телефони</label>
              <input {...register('creditorPhone')} className="input" placeholder="+998..." />
            </div>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-4">
          <label className="label">Изоҳ <span className="text-slate-400 font-normal">(ихтиёрий)</span></label>
          <textarea
            {...register('note')}
            className="input resize-none"
            rows={2}
            placeholder="Қўшимча маълумот..."
          />
        </div>
      </div>
    </Modal>
  );
}

function PaymentModal({ isOpen, onClose, debt }) {
  const notify = useNotify();
  const qc     = useQueryClient();

  const { register, handleSubmit, control, reset, setValue, watch, formState: { errors } } = useForm({
    resolver: zodResolver(paySchema),
    defaultValues: { amountUZS: '', amountUSD: '', date: todayISO(), note: '' },
  });

  useEffect(() => {
    if (isOpen) reset({ amountUZS: '', amountUSD: '', date: todayISO(), note: '' });
  }, [isOpen]);

  const payMut = useMutation({
    mutationFn: payload => api.post(`/karzdorlar/${debt._id}/pay`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['dl-list'] });
      qc.invalidateQueries({ queryKey: ['dl-summary'] });
      qc.invalidateQueries({ queryKey: ['dl-payments', debt._id] });
      notify.success('Тўлов амалга ошди!');
      onClose();
    },
    onError: e => notify.error(e.message || 'Тўловда хато'),
  });

  const onSubmit = handleSubmit(data => payMut.mutate(data));

  if (!debt) return null;

  const remUZS   = debt.remainingUZS || 0;
  const remUSD   = debt.remainingUSD || 0;
  const watchUZS = watch('amountUZS');
  const watchUSD = watch('amountUSD');

  const fmt = n => new Intl.NumberFormat('uz-UZ').format(Math.round(n));

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="sm"
      title="💳 Тўлов қилиш"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Бекор қилиш</Button>
          <Button variant="success" loading={payMut.isPending} onClick={onSubmit}>
            Тасдиқлаш
          </Button>
        </>
      }
    >
      <div className={cn(
        'rounded-xl p-3 mb-4 border',
        debt.status === 'overdue' ? 'bg-red-50 border-red-200' : 'bg-slate-50 border-slate-200'
      )}>
        <div className="flex items-center justify-between mb-2">
          <div>
            <p className="text-sm font-bold text-slate-800 leading-tight">{debt.fullName}</p>
            <p className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
              <Phone size={9} />{debt.phone}
            </p>
          </div>
          <StatusBadge status={debt.status} />
        </div>

        <div className="flex flex-wrap gap-1.5 mt-1 pt-2 border-t border-slate-200/80">
          <span className="text-[10px] text-slate-400 self-center mr-0.5">Қолдиқ:</span>
          {remUZS > 0 && (
            <button
              type="button"
              onClick={() => setValue('amountUZS', remUZS)}
              title="Барча сўм қолдиқни тўлдириш"
              className={cn(
                'inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border transition-all',
                Number(watchUZS) === remUZS
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
              )}
            >
              <span>{fmt(remUZS)} сўм</span>
              <span className={cn('text-[9px] font-normal', Number(watchUZS) === remUZS ? 'text-blue-200' : 'text-blue-400')}>
                тўлиқ
              </span>
            </button>
          )}
          {remUSD > 0 && (
            <button
              type="button"
              onClick={() => setValue('amountUSD', remUSD)}
              title="Барча доллар қолдиқни тўлдириш"
              className={cn(
                'inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border transition-all',
                Number(watchUSD) === remUSD
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
              )}
            >
              <span>${fmt(remUSD)}</span>
              <span className={cn('text-[9px] font-normal', Number(watchUSD) === remUSD ? 'text-emerald-200' : 'text-emerald-400')}>
                тўлиқ
              </span>
            </button>
          )}
          <span className="ml-auto text-[10px] text-slate-400 self-center">
            {formatDate(debt.dueDate)}
          </span>
        </div>
      </div>

      <div className="space-y-3">
        {(debt.currency === 'UZS' || debt.currency === 'BOTH') && (
          <div>
            <label className="label flex items-center gap-1.5 mb-1">
              <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
              Тўлов (Сўм)
              {debt.currency === 'BOTH' && <span className="text-slate-400 font-normal text-[11px]">— ихтиёрий</span>}
            </label>
            <Controller
              name="amountUZS"
              control={control}
              render={({ field }) => (
                <SumInput
                  value={field.value}
                  onChange={field.onChange}
                  className={cn('input', errors.amountUZS && 'border-red-400')}
                  placeholder="0"
                />
              )}
            />
          </div>
        )}

        {(debt.currency === 'USD' || debt.currency === 'BOTH') && (
          <div>
            <label className="label flex items-center gap-1.5 mb-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              Тўлов (Доллар)
              {debt.currency === 'BOTH' && <span className="text-slate-400 font-normal text-[11px]">— ихтиёрий</span>}
            </label>
            <Controller
              name="amountUSD"
              control={control}
              render={({ field }) => (
                <SumInput
                  value={field.value}
                  onChange={field.onChange}
                  className={cn('input', errors.amountUSD && 'border-red-400')}
                  placeholder="0"
                />
              )}
            />
          </div>
        )}

        {errors.amountUZS && <p className="form-error">{errors.amountUZS.message}</p>}

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label mb-1">Сана</label>
            <input type="date" {...register('date')} className="input text-sm" />
          </div>
          <div>
            <label className="label mb-1">Изоҳ <span className="text-slate-400 font-normal">(ихт.)</span></label>
            <input {...register('note')} className="input text-sm" placeholder="Сабаб..." />
          </div>
        </div>
      </div>
    </Modal>
  );
}

export default function Debtledger() {
  const notify  = useNotify();
  const confirm = useConfirm();
  const qc      = useQueryClient();

  const [activeTab,    setActiveTab]    = useState('');
  const [search,       setSearch]       = useState('');
  const [showForm,     setShowForm]     = useState(false);
  const [editingDebt,  setEditingDebt]  = useState(null);
  const [payingDebt,   setPayingDebt]   = useState(null);

  const [pendingFrom,  setPendingFrom]  = useState('');
  const [pendingTo,    setPendingTo]    = useState('');
  const [dateFrom,     setDateFrom]     = useState('');
  const [dateTo,       setDateTo]       = useState('');

  const hasDateFilter = !!(dateFrom || dateTo);

  const handleDateSearch = () => {
    setDateFrom(pendingFrom);
    setDateTo(pendingTo);
  };

  const handleDateReset = () => {
    setPendingFrom('');
    setPendingTo('');
    setDateFrom('');
    setDateTo('');
  };

  const { data: summary } = useQuery({
    queryKey: ['dl-summary'],
    queryFn:  () => api.get('/karzdorlar/summary'),
    select:   r => r.data,
  });

  const { data: listData, isLoading } = useQuery({
    queryKey: ['dl-list', { status: activeTab, search, dateFrom, dateTo }],
    queryFn:  () => api.get('/karzdorlar', {
      params: {
        status:   activeTab  || undefined,
        search:   search     || undefined,
        dateFrom: dateFrom   || undefined,
        dateTo:   dateTo     || undefined,
        limit:    200,
      },
    }),
    select: r => r,
  });

  const debts      = listData?.data       || [];
  const pagination = listData?.pagination;

  const deleteMut = useMutation({
    mutationFn: id => api.delete(`/karzdorlar/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['dl-list'] });
      qc.invalidateQueries({ queryKey: ['dl-summary'] });
      notify.success('Қарз ўчирилди');
    },
    onError: e => notify.error(e.message || 'Ўчиришда хато'),
  });

  const handleDelete = async (debt) => {
    const ok = await confirm({
      title:       'Қарзни ўчириш',
      message:     `${debt.fullName} учун қарз маълумотлари бутунлай ўчирилади.`,
      confirmText: 'Ҳа, ўчириш',
      variant:     'danger',
    });
    if (ok) deleteMut.mutate(debt._id);
  };

  const tot = summary?.total || {};
  const UZS = summary?.UZS  || {};
  const USD = summary?.USD   || {};

  const activeSubtitle = [
    UZS.totalActive > 0 && fmtUZS(UZS.totalActive),
    USD.totalActive > 0 && fmtUSD(USD.totalActive),
  ].filter(Boolean).join(' · ') || '—';

  const overdueSubtitle = [
    UZS.totalOverdue > 0 && fmtUZS(UZS.totalOverdue),
    USD.totalOverdue > 0 && fmtUSD(USD.totalOverdue),
  ].filter(Boolean).join(' · ') || '—';

  return (
    <PageWrapper
      title="Қарзлар дафтари"
      subtitle="Мустақил қарзлар учёти ва тўловлар"
      actions={
        <Button icon={<Plus size={15} />} onClick={() => { setEditingDebt(null); setShowForm(true); }}>
          Қарз қўшиш
        </Button>
      }
    >
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <KpiCard title="Активлар"          value={tot.activeCount  ?? 0} subtitle={activeSubtitle}
          icon={Clock}         iconBg="bg-white/40" iconColor="text-blue-600"
          className="bg-linear-to-br from-blue-500 to-blue-600 border-blue-500 [&_p]:text-white [&_p.text-slate-500]:text-blue-100 [&_p.text-slate-900]:text-white [&_p.text-slate-400]:text-blue-200" />
        <KpiCard title="Муддати ўтган"     value={tot.overdueCount ?? 0} subtitle={overdueSubtitle}
          icon={AlertTriangle} iconBg="bg-white/40" iconColor="text-red-600"
          className="bg-linear-to-br from-red-500 to-rose-600 border-red-500 [&_p]:text-white [&_p.text-slate-500]:text-red-100 [&_p.text-slate-900]:text-white [&_p.text-slate-400]:text-red-200" />
        <KpiCard title="Тўлов муддати яқин" value={tot.nearDueCount ?? 0} subtitle="7 кун ичида муддати тугайди"
          icon={Bell}          iconBg="bg-white/40" iconColor="text-amber-600"
          className="bg-linear-to-br from-amber-400 to-orange-500 border-amber-400 [&_p]:text-white [&_p.text-slate-500]:text-amber-100 [&_p.text-slate-900]:text-white [&_p.text-slate-400]:text-amber-100" />
        <KpiCard title="Тўланган"          value={tot.paidCount    ?? 0} subtitle="Жами тўланган қарзлар"
          icon={CheckCircle2}  iconBg="bg-white/40" iconColor="text-emerald-600"
          className="bg-linear-to-br from-emerald-500 to-teal-600 border-emerald-500 [&_p]:text-white [&_p.text-slate-500]:text-emerald-100 [&_p.text-slate-900]:text-white [&_p.text-slate-400]:text-emerald-200" />
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
          <div className="flex bg-slate-100 rounded-xl p-1 gap-0.5">
            {TABS.map(tab => (
              <button
                key={tab.value}
                onClick={() => setActiveTab(tab.value)}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap',
                  activeTab === tab.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="relative max-w-xs w-full sm:w-auto">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Исм ёки телефон..."
              className="input pl-9 pr-8 text-sm w-full"
            />
            {search && (
              <button onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                <X size={14} />
              </button>
            )}
          </div>
          {pagination && (
            <p className="text-xs text-slate-400 sm:ml-auto">
              Жами: <span className="font-semibold text-slate-600">{pagination.total}</span> та
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 shrink-0">
            <Calendar size={13} className="text-slate-400" />
            <span>Муддат:</span>
          </div>
          <input
            type="date"
            value={pendingFrom}
            onChange={e => setPendingFrom(e.target.value)}
            className="input text-sm h-9 w-36"
          />
          <span className="text-slate-400 text-xs font-medium">—</span>
          <input
            type="date"
            value={pendingTo}
            onChange={e => setPendingTo(e.target.value)}
            className="input text-sm h-9 w-36"
          />
          <button
            onClick={handleDateSearch}
            disabled={!pendingFrom && !pendingTo}
            className={cn(
              'inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-all',
              (pendingFrom || pendingTo)
                ? 'bg-red-500 hover:bg-red-600 active:bg-red-700 text-white shadow-sm shadow-red-200'
                : 'bg-slate-100 text-slate-400 cursor-not-allowed'
            )}
          >
            <Search size={13} />
            Қидириш
          </button>
          {hasDateFilter && (
            <button
              onClick={handleDateReset}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-slate-100 hover:bg-slate-200 text-slate-600 transition-all"
            >
              <X size={13} />
              Тозалаш
            </button>
          )}
          {hasDateFilter && (
            <span className="text-xs text-slate-400 italic">
              {dateFrom && dateTo
                ? `${dateFrom} дан ${dateTo} гача`
                : dateFrom
                  ? `${dateFrom} дан`
                  : `${dateTo} гача`}
            </span>
          )}
        </div>
      </div>

      {isLoading ? (
        <TableCardSkeleton rows={6} cols={6} />
      ) : !debts.length ? (
        <EmptyState
          icon={Banknote}
          title="Қарздорлар топилмади"
          description={search || activeTab ? 'Фильтрни ўзгартириб кўринг' : 'Биринчи қарзни қўшинг'}
          action={!search && !activeTab
            ? <Button size="sm" icon={<Plus size={14} />} onClick={() => { setEditingDebt(null); setShowForm(true); }}>Қарз қўшиш</Button>
            : null}
        />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Исм / Телефон / Тури</th>
                <th className="text-right hidden sm:table-cell">Жами сумма</th>
                <th className="text-right">Қолдиқ</th>
                <th className="hidden md:table-cell">Тўланган</th>
                <th className="hidden lg:table-cell">Муддат</th>
                <th>Амал</th>
              </tr>
            </thead>
            <tbody>
              {debts.map(debt => (
                <DebtRow
                  key={debt._id}
                  debt={debt}
                  onEdit={d => { setEditingDebt(d); setShowForm(true); }}
                  onDelete={handleDelete}
                  onPay={d => setPayingDebt(d)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      <DebtFormModal
        isOpen={showForm}
        onClose={() => { setShowForm(false); setEditingDebt(null); }}
        editingDebt={editingDebt}
      />
      <PaymentModal
        isOpen={!!payingDebt}
        onClose={() => setPayingDebt(null)}
        debt={payingDebt}
      />
    </PageWrapper>
  );
}
