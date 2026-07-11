import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Calendar, ChevronDown } from 'lucide-react';
import { Modal } from '../../../components/common/Modal';
import { Button } from '../../../components/common/Button';
import { LoadingOverlay } from '../../../components/common/Spinner';
import { cn } from '../../../utils/cn';
import api from '../../../api';

const CURRENCIES = [
  { value: 'UZS', label: 'UZS' },
  { value: 'USD', label: 'USD' },
];

function toInputDate(value) {
  if (!value) return '';
  return new Date(value).toISOString().slice(0, 10);
}
function addOneMonth(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  d.setMonth(d.getMonth() + 1);
  return d.toISOString().slice(0, 10);
}

function StatusDropdown({ value, onChange, options, placeholder = 'Танлаш' }) {
  const [open, setOpen] = useState(false);
  const selected = options.find(o => o.value === value);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    const onClick = (e) => {
      const el = e.target.closest('[data-dropdown-root]');
      if (!el) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [open]);

  return (
    <div data-dropdown-root className="relative">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className={cn(
          'flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm transition-colors',
          open ? 'border-blue-400 ring-2 ring-blue-100' : 'hover:border-slate-300',
        )}
      >
        <span className={cn('truncate text-left', !selected && 'text-slate-400')}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown size={14} className={cn('shrink-0 text-slate-400 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div
          data-dropdown-root
          className="t-dropdown is-open absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-xl"
        >
          {options.length === 0 ? (
            <p className="px-3 py-2 text-sm text-slate-400">Янгилик йўқ</p>
          ) : options.map((opt) => (
            <button
              key={opt.value ?? 'none'}
              type="button"
              onClick={() => { onChange(opt.value); setOpen(false); }}
              className={cn(
                'flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors',
                opt.value === value ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-700 hover:bg-slate-50',
              )}
            >
              <span className="truncate">{opt.label}</span>
              {opt.subtitle && <span className="text-[11px] text-slate-400">{opt.subtitle}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function DateField({ value, onChange, min, placeholder = 'yyyy-mm-dd' }) {
  return (
    <div className="relative">
      <input
        type="date"
        value={value}
        min={min}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 pr-10 text-sm text-slate-800 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
      />
      <Calendar size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
    </div>
  );
}

export function NewInvoiceModal({ isOpen, onClose, onSubmit, isSaving }) {
  const [form, setForm] = useState(() => {
    const today = toInputDate(new Date());
    return {
      invoiceNumber: '',
      clientName: '',
      projectId: '',
      amount: '',
      currency: 'UZS',
      issueDate: today,
      dueDate: addOneMonth(today),
      notes: '',
      markAsSent: false,
    };
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setForm(prev => {
      const today = toInputDate(new Date());
      return {
        ...prev,
        invoiceNumber: '',
        clientName: '',
        projectId: '',
        amount: '',
        currency: 'UZS',
        issueDate: today,
        dueDate: addOneMonth(today),
        notes: '',
        markAsSent: false,
      };
    });
  }, [isOpen]);

  const { data: projects = [], isLoading: projectsLoading } = useQuery({
    queryKey: ['buxgalteriya-invoice-projects'],
    queryFn: () => api.get('/projects?limit=200'),
    select: (r) => r.data?.data || r.data || [],
    enabled: isOpen,
    staleTime: 60_000,
  });

  const projectOptions = useMemo(() => ([
    { value: '', label: 'Йўқ', subtitle: '' },
    ...projects.map((p) => ({ value: p._id, label: p.name, subtitle: p.address || '' })),
  ]), [projects]);

  const update = (key) => (value) => setForm((prev) => ({ ...prev, [key]: value }));

  const validate = () => {
    const next = {};
    if (!form.invoiceNumber.trim()) next.invoiceNumber = 'Инвойс рақамини киритинг';
    if (!form.clientName.trim()) next.clientName = 'Мижоз номини киритинг';
    const amountNum = Number(form.amount);
    if (form.amount === '' || Number.isNaN(amountNum) || amountNum < 0) next.amount = 'Суммани тўғри киритинг';
    if (!form.issueDate) next.issueDate = 'Чиқарилган санани танланг';
    if (!form.dueDate) next.dueDate = 'Муддат санасини танланг';
    if (form.issueDate && form.dueDate && new Date(form.dueDate) < new Date(form.issueDate)) {
      next.dueDate = 'Муддат чиқарилган санадан олдин бўлиши мумкин эмас';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSave = (event) => {
    event?.preventDefault?.();
    if (!validate()) return;
    onSubmit({
      invoiceNumber: form.invoiceNumber.trim(),
      clientName: form.clientName.trim(),
      projectId: form.projectId || null,
      amount: Number(form.amount),
      currency: form.currency,
      issueDate: form.issueDate,
      dueDate: form.dueDate,
      notes: form.notes.trim(),
      status: form.markAsSent ? 'sent' : 'draft',
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Янги инвойс"
      size="lg"
      footer={(
        <div className="flex w-full items-center justify-between gap-3">
          <p className="hidden text-[11px] text-slate-400 sm:block">Лойиҳа → қарздорлик → тўлов қабул қилиш</p>
          <div className="flex items-center gap-2 ml-auto">
            <Button variant="secondary" onClick={onClose} type="button">Бекор қилиш</Button>
            <Button onClick={handleSave} loading={isSaving} type="button">
              {form.markAsSent ? 'Юборилган сифатида яратиш' : 'Лойиҳа сифатида сақлаш'}
            </Button>
          </div>
        </div>
      )}
    >
      {projectsLoading ? (
        <LoadingOverlay />
      ) : (
        <form onSubmit={handleSave} className="space-y-5">
          <div>
            <label className="label flex items-center gap-1">
              Инвойс рақами
              <span className="text-red-500">*</span>
            </label>
            <input
              value={form.invoiceNumber}
              onChange={(e) => update('invoiceNumber')(e.target.value)}
              placeholder="INV-2026-001"
              className={cn('input', errors.invoiceNumber && 'input-error')}
            />
            {errors.invoiceNumber && <p className="form-error">{errors.invoiceNumber}</p>}
          </div>

          <div>
            <label className="label flex items-center gap-1">Мижоз номи <span className="text-red-500">*</span></label>
            <input
              value={form.clientName}
              onChange={(e) => update('clientName')(e.target.value)}
              placeholder="Жасур Каримов ёки «САВОТ» МЧЖ"
              className={cn('input', errors.clientName && 'input-error')}
            />
            {errors.clientName && <p className="form-error">{errors.clientName}</p>}
          </div>

          <div>
            <label className="label">Лойиҳа</label>
            <StatusDropdown
              value={form.projectId}
              onChange={update('projectId')}
              options={projectOptions}
              placeholder="Лойиҳани танланг"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label flex items-center gap-1">Сумма <span className="text-red-500">*</span></label>
              <input
                inputMode="decimal"
                value={form.amount}
                onChange={(e) => update('amount')(e.target.value.replace(',', '.'))}
                placeholder="0.00"
                className={cn('input tabular-nums', errors.amount && 'input-error')}
              />
              {errors.amount && <p className="form-error">{errors.amount}</p>}
            </div>
            <div>
              <label className="label flex items-center gap-1">Валюта <span className="text-red-500">*</span></label>
              <StatusDropdown
                value={form.currency}
                onChange={update('currency')}
                options={CURRENCIES}
                placeholder="UZS"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label flex items-center gap-1">Чиқарилган сана <span className="text-red-500">*</span></label>
              <DateField value={form.issueDate} onChange={update('issueDate')} />
              {errors.issueDate && <p className="form-error">{errors.issueDate}</p>}
            </div>
            <div>
              <label className="label flex items-center gap-1">Муддат санаси <span className="text-red-500">*</span></label>
              <DateField value={form.dueDate} onChange={update('dueDate')} min={form.issueDate} />
              {errors.dueDate && <p className="form-error">{errors.dueDate}</p>}
              <p className="mt-1 text-[11px] text-slate-400">Тўлов кутилаётган сана</p>
            </div>
          </div>

          <div>
            <label className="label">ИзоҲ</label>
            <textarea
              value={form.notes}
              onChange={(e) => update('notes')(e.target.value)}
              rows={3}
              placeholder="Босқич, ҳажм, шартлар..."
              className="input resize-none"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 transition-colors hover:border-blue-300">
            <input
              type="checkbox"
              checked={form.markAsSent}
              onChange={(e) => update('markAsSent')(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>
              <span className="block text-sm font-semibold text-slate-800">Дарҳол юборилган деб белгилаш</span>
              <span className="mt-0.5 block text-[12px] text-slate-500">
                Лойиҳа босқичини ўтказиб, инвойсни мижозга жўнатилган сифатида очиш.
              </span>
            </span>
          </label>
        </form>
      )}
    </Modal>
  );
}

export default NewInvoiceModal;
