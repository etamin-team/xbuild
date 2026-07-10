import { useEffect, useState } from 'react';
import { CalendarDays, ChevronDown, FileText, X } from 'lucide-react';
import { Modal } from '../../../components/common/Modal';
import { Button } from '../../../components/common/Button';

const today = () => new Date().toISOString().slice(0, 10);
const periodFromDate = (date) => date.slice(0, 7);

function periodLabel(period) {
  if (!period) return '—';
  const [year, month] = period.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString('uz-UZ', {
    month: 'long',
    year: 'numeric',
  });
}

function employeeName(employee) {
  if (!employee) return '';
  return `${employee.firstName || ''} ${employee.lastName || ''}`.trim();
}

function createForm(employee) {
  const paymentDate = today();
  return {
    employeeId: employee?._id || '',
    amount: employee?.baseSalary ? String(employee.baseSalary) : '',
    currency: employee?.currency || 'UZS',
    status: 'paid',
    paymentDate,
    period: periodFromDate(paymentDate),
    paymentMethod: 'bank_transfer',
    notes: '',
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
      <select
        {...props}
        className="input appearance-none pr-9"
      >
        {children}
      </select>
      <ChevronDown size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
    </div>
  );
}

export function PayrollRecordModal({ isOpen, onClose, employees, onSave, isSaving }) {
  const [form, setForm] = useState(() => createForm(employees[0]));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setForm(createForm(employees[0]));
    setError('');
  }, [isOpen, employees]);

  const setField = (key, value) => setForm(current => ({ ...current, [key]: value }));

  const handleDateChange = (value) => {
    setForm(current => ({
      ...current,
      paymentDate: value,
      period: periodFromDate(value),
    }));
  };

  const handleEmployeeChange = (employeeId) => {
    const employee = employees.find(item => item._id === employeeId);
    setForm(current => ({
      ...current,
      employeeId,
      amount: employee?.baseSalary ? String(employee.baseSalary) : '',
      currency: employee?.currency || 'UZS',
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    if (!form.employeeId) return setError('Ходимни танланг');
    if (!form.amount || Number(form.amount) <= 0) return setError('Тўғри сумма киритинг');

    try {
      await onSave({ ...form, amount: Number(form.amount) });
    } catch (saveError) {
      setError(saveError?.message || 'Маош ёзувини сақлаб бўлмади');
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Маош қайд этиш"
      size="md"
      footer={(
        <>
          <Button type="button" variant="secondary" onClick={onClose}>Бекор</Button>
          <Button type="submit" form="payroll-record-form" loading={isSaving}>Ёзувни сақлаш</Button>
        </>
      )}
    >
      <form id="payroll-record-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3">
          <div className="flex items-start gap-2.5">
            <FileText size={16} className="mt-0.5 shrink-0 text-blue-600" />
            <p className="text-xs leading-relaxed text-blue-800">
              Бир ходим учун маош яратади. Режадаги ва тўланган ёзувлар бухгалтерия бўлимида сақланади.
            </p>
          </div>
        </div>

        <div>
          <FieldLabel required>Ходим</FieldLabel>
          <SelectField
            value={form.employeeId}
            onChange={event => handleEmployeeChange(event.target.value)}
            required
          >
            <option value="">Ходимни танланг</option>
            {employees.map(employee => (
              <option key={employee._id} value={employee._id}>
                {employeeName(employee)}{employee.position ? ` · ${employee.position}` : ''}
              </option>
            ))}
          </SelectField>
          {employees.length === 0 && (
            <p className="mt-1.5 text-xs text-amber-600">Фаол ходимлар мавжуд эмас.</p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <FieldLabel required>Сумма</FieldLabel>
            <input
              className="input"
              type="number"
              min="0"
              step="1"
              value={form.amount}
              onChange={event => setField('amount', event.target.value)}
              placeholder="5 000 000"
              required
            />
          </div>
          <div>
            <FieldLabel required>Валюта</FieldLabel>
            <SelectField value={form.currency} onChange={event => setField('currency', event.target.value)}>
              <option value="UZS">UZS</option>
              <option value="USD">USD</option>
            </SelectField>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <FieldLabel required>Ҳолат</FieldLabel>
            <SelectField value={form.status} onChange={event => setField('status', event.target.value)}>
              <option value="paid">Тўланди</option>
              <option value="planned">Режада</option>
            </SelectField>
          </div>
          <div>
            <FieldLabel required>Тўлов санаси</FieldLabel>
            <input
              className="input"
              type="date"
              value={form.paymentDate}
              onChange={event => handleDateChange(event.target.value)}
              required
            />
          </div>
        </div>

        <div>
          <FieldLabel required>Тўлов даври</FieldLabel>
          <div className="relative">
            <input className="input bg-slate-50 pr-10" value={periodLabel(form.period)} readOnly aria-readonly="true" />
            <CalendarDays size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
          </div>
          <p className="mt-1.5 text-[11px] text-slate-400">Тўлов санасидан автоматик тўлдирилади</p>
        </div>

        <div>
          <FieldLabel>Тўлов усули</FieldLabel>
          <SelectField value={form.paymentMethod} onChange={event => setField('paymentMethod', event.target.value)}>
            <option value="bank_transfer">Банк ўтказмаси</option>
            <option value="cash">Нақд</option>
            <option value="other">Бошқа</option>
          </SelectField>
        </div>

        <div>
          <FieldLabel>Изоҳ</FieldLabel>
          <textarea
            className="input min-h-20 resize-y"
            value={form.notes}
            onChange={event => setField('notes', event.target.value)}
            placeholder="Бонус киритилган, банк реквизити №12345..."
            rows={3}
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
      </form>
    </Modal>
  );
}
