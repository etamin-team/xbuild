import { useEffect, useState } from 'react';
import { ChevronDown, Info, X } from 'lucide-react';
import { Modal } from '../../../components/common/Modal';
import { Button } from '../../../components/common/Button';

const EXPENSE_CATEGORIES = [
  'Идора жиҳозлари',
  'Идора ижараси',
  'Булут ва хостинг',
  'Овқат ва кўнгилочар',
  'Маркетинг',
  'Транспорт',
  'Коммунал',
  'Бошқа',
];

const INCOME_CATEGORIES = [
  'Мижоз обунаси',
  'Обуна',
  'Маслаҳат',
  'Роялти',
  'Бошқа',
];

const CURRENCIES = ['UZS', 'USD'];

const CADENCES = [
  { value: 'monthly',   label: 'Ойлик' },
  { value: 'quarterly', label: 'Чораклик' },
  { value: 'yearly',    label: 'Йиллик' },
  { value: 'custom',    label: 'Ихтиёрий' },
];

const STATUSES = [
  { value: 'pending', label: 'Кутилмоқда' },
  { value: 'paid',    label: 'Тўланди' },
];

function today() { return new Date().toISOString().slice(0, 10); }

function defaultForm(tab, item) {
  if (item) return { ...item };
  return {
    id: undefined,
    name: '',
    category: tab === 'expense' ? 'Идора жиҳозлари' : 'Мижоз обунаси',
    amount: '',
    currency: 'UZS',
    cadence: 'monthly',
    dueDate: today(),
    status: 'pending',
    note: '',
  };
}

function FieldLabel({ children, required }) {
  return (
    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
      {children} {required && <span className="text-red-500">*</span>}
    </label>
  );
}

function SelectField({ children, ...props }) {
  return (
    <div className="relative">
      <select {...props} className="input appearance-none pr-9">{children}</select>
      <ChevronDown size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
    </div>
  );
}

export function CadenceItemModal({ isOpen, onClose, tab, item, onSave, isSaving }) {
  const [form, setForm] = useState(() => defaultForm(tab, item));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setForm(defaultForm(tab, item));
    setError('');
  }, [isOpen, tab, item]);

  const setField = (key, value) => setForm(current => ({ ...current, [key]: value }));

  const categories = tab === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!form.name.trim()) return setError('Ном киритиш шарт');
    if (!form.amount || Number(form.amount) <= 0) return setError('Сумма нолдан катта бўлиши керак');
    if (!form.dueDate) return setError('Муддат санасини танланг');

    try {
      await onSave({ ...form, amount: Number(form.amount) });
    } catch (saveError) {
      setError(saveError?.message || 'Ёзувни сақлаб бўлмади');
    }
  };

  const title = item
    ? (tab === 'expense' ? 'Харажатни таҳрирлаш' : 'Даромадни таҳрирлаш')
    : (tab === 'expense' ? 'Харажат қўшиш' : 'Даромад қўшиш');

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      size="md"
      footer={(
        <>
          <Button type="button" variant="secondary" onClick={onClose}>Бекор</Button>
          <Button type="submit" form="cadence-form" loading={isSaving}>Ёзувни сақлаш</Button>
        </>
      )}
    >
      <form id="cadence-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <FieldLabel required>Ном</FieldLabel>
            <input
              className="input"
              value={form.name}
              onChange={event => setField('name', event.target.value)}
              placeholder={tab === 'expense' ? 'Масалан: Идора ижараси' : 'Масалан: Мижоз обунаси'}
              required
            />
          </div>
          <div>
            <FieldLabel>Категория</FieldLabel>
            <SelectField value={form.category} onChange={event => setField('category', event.target.value)}>
              {categories.map(category => <option key={category} value={category}>{category}</option>)}
            </SelectField>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <FieldLabel required>Сумма</FieldLabel>
            <input
              className="input"
              type="number"
              min="0"
              step="1"
              value={form.amount}
              onChange={event => setField('amount', event.target.value)}
              placeholder="800 000"
              required
            />
          </div>
          <div>
            <FieldLabel>Валюта</FieldLabel>
            <SelectField value={form.currency} onChange={event => setField('currency', event.target.value)}>
              {CURRENCIES.map(currency => <option key={currency} value={currency}>{currency}</option>)}
            </SelectField>
          </div>
          <div>
            <FieldLabel>Такрорланиш</FieldLabel>
            <SelectField value={form.cadence} onChange={event => setField('cadence', event.target.value)}>
              {CADENCES.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </SelectField>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <FieldLabel required>Муддат санаси</FieldLabel>
            <input
              className="input"
              type="date"
              value={form.dueDate}
              onChange={event => setField('dueDate', event.target.value)}
              required
            />
          </div>
          <div>
            <FieldLabel>Ҳолат</FieldLabel>
            <SelectField value={form.status} onChange={event => setField('status', event.target.value)}>
              {STATUSES.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </SelectField>
          </div>
        </div>

        <div>
          <FieldLabel>Изоҳ</FieldLabel>
          <textarea
            className="input min-h-20 resize-y"
            rows={3}
            value={form.note}
            onChange={event => setField('note', event.target.value)}
            placeholder="Ихтиёрий изоҳ (масалан: банк реквизити, етказиб берувчи, шартнома ҳаволаси)"
          />
        </div>

        {error && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            <span>{error}</span>
            <button type="button" onClick={() => setError('')} aria-label="Хатони ёпиш">
              <X size={14} />
            </button>
          </div>
        )}

        <p className="flex items-center gap-1 text-[11px] text-slate-400">
          <Info size={12} /> Такрорланиш — бу ёзув жадвалда қанчалик тез-тез такрорланишини белгилайди.
        </p>
      </form>
    </Modal>
  );
}
