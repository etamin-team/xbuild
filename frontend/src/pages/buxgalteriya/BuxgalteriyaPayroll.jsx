import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Wallet, X, Check } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { PageSkeleton } from '../../components/common/Skeleton';
import { Button } from '../../components/common/Button';
import { EmptyState } from '../../components/common/EmptyState';
import { useNotify } from '../../hooks/useNotify';
import { formatCurrency, formatDate } from '../../utils/format';
import { PayrollRecordModal } from './components/PayrollRecordModal';

const STATUS_FILTERS = [
  { value: '',        label: 'Ҳаммаси' },
  { value: 'paid',    label: 'Тўланди' },
  { value: 'planned', label: 'Режада' },
];

const METHOD_LABELS = {
  bank_transfer: 'Банк ўтказмаси',
  cash: 'Нақд',
  card: 'Карта',
  other: 'Бошқа',
};

const STATUS_BADGE = {
  paid:    'bg-emerald-500/15 text-emerald-700',
  planned: 'bg-slate-500/15 text-slate-700',
};

const STATUS_LABEL = {
  paid: 'Тўланди',
  planned: 'Режада',
};

function employeeName(employee) {
  if (!employee) return 'Номаълум ходим';
  if (employee.firstName || employee.lastName) {
    return `${employee.firstName || ''} ${employee.lastName || ''}`.trim() || 'Номаълум ходим';
  }
  return employee.employeeName || 'Номаълум ходим';
}

function fullName(employee) {
  if (!employee) return '';
  if (employee.firstName || employee.lastName) {
    return `${employee.firstName || ''} ${employee.lastName || ''}`.trim();
  }
  return employee.employeeName || '';
}

function periodLabelUz(period) {
  if (!period) return '';
  const [year, month] = period.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString('uz-UZ', { month: 'long', year: 'numeric' });
}

function toISODate(value) {
  if (!value) return null;
  return new Date(value).toISOString().slice(0, 10);
}

function naryadWorkLabel(record) {
  const cell = record.naryadCell;
  if (!cell || typeof cell !== 'object') return '';
  const work = cell.workTypeId?.name || cell.workType?.name || '';
  return String(work).trim();
}

function naryadDisplayNote(record) {
  const notes = String(record.notes || '').trim();
  const work = naryadWorkLabel(record);
  if (!work) return notes || '—';
  if (notes && notes.toLowerCase().includes(work.toLowerCase())) return notes;
  if (!notes) return `Наряд: ${work}`;
  return notes.replace(/^Наряд:\s*/i, `Наряд: ${work} · `);
}

export default function BuxgalteriyaPayroll() {
  const notify = useNotify();
  const qc = useQueryClient();

  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [periodFilter, setPeriodFilter] = useState('');
  const [isModalOpen, setModalOpen] = useState(false);

  const { data: employees = [], isLoading: empLoading } = useQuery({
    queryKey: ['buxgalteriya-payroll-employees'],
    queryFn: () => api.get('/hrm/employees', { params: { status: 'active', limit: 200 } }),
    select: r => r.data || [],
  });

  const activeEmployees = useMemo(
    () => employees.filter(employee => employee.status !== 'terminated'),
    [employees],
  );

  const { data: summary } = useQuery({
    queryKey: ['buxgalteriya-payroll-summary'],
    queryFn: () => api.get('/buxgalteriya/payroll/summary'),
    select: r => r.data,
  });

  const queryParams = useMemo(() => {
    const params = { limit: 200 };
    if (statusFilter) params.status = statusFilter;
    if (periodFilter) params.period = periodFilter;
    if (search) params.search = search;
    return params;
  }, [statusFilter, periodFilter, search]);

  const { data: payrollData, isLoading } = useQuery({
    queryKey: ['buxgalteriya-payroll', queryParams],
    queryFn: () => api.get('/buxgalteriya/payroll', { params: queryParams }),
    select: r => r.data || [],
  });

  const records = useMemo(() => {
    return (payrollData || []).map(record => {
      const employee = record.employeeId
        ? (typeof record.employeeId === 'object' ? record.employeeId : null)
        : null;
      return {
        id: record._id,
        employee: employee || { employeeName: record.employeeName },
        amount: Number(record.amount || 0),
        currency: record.currency || 'UZS',
        status: record.status,
        paymentDate: record.paymentDate,
        period: record.period,
        paymentMethod: record.paymentMethod,
        notes: record.notes,
        naryadCellId: record.naryadCellId?._id || record.naryadCellId,
        naryadCell: record.naryadCellId && typeof record.naryadCellId === 'object' ? record.naryadCellId : null,
      };
    });
  }, [payrollData]);

  const createMut = useMutation({
    mutationFn: (payload) => api.post('/buxgalteriya/payroll', payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['buxgalteriya-payroll'] });
      qc.invalidateQueries({ queryKey: ['buxgalteriya-payroll-summary'] });
      notify.success('Маош ёзуви сақланди');
    },
    onError: (error) => {
      notify.error(error?.message || 'Маош сақланмади');
    },
  });

  const markPaidMut = useMutation({
    mutationFn: (id) => api.post(`/buxgalteriya/payroll/${id}/mark-paid`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['buxgalteriya-payroll', queryParams] });
      qc.invalidateQueries({ queryKey: ['buxgalteriya-payroll-summary'] });
      notify.success('Тўлов қайд этилди');
    },
    onError: (error) => {
      notify.error(error?.message || 'Тўловни қайд этиб бўлмади');
    },
  });

  const handleSave = (form) => {
    if (!form.employeeId) throw new Error('Ходимни танланг');

    createMut.mutate({
      employeeId: form.employeeId,
      period: form.period,
      amount: Number(form.amount),
      currency: form.currency,
      status: form.status,
      paymentDate: form.paymentDate,
      paidAt: form.status === 'paid' ? form.paymentDate : undefined,
      paymentMethod: form.paymentMethod,
      notes: form.notes,
    });
    setModalOpen(false);
  };

  return (
    <PageWrapper
      title="Бухгалтерия маоши"
      subtitle="Маош тўловлари — режада ва тўланган"
      actions={(
        <Button type="button" onClick={() => setModalOpen(true)} icon={<Plus size={15} />}>
          Маош ёзуви
        </Button>
      )}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Бу ой</p>
          <p className="mt-3 text-2xl font-extrabold leading-none text-slate-900">{formatCurrency(summary?.thisMonthTotal || 0)}</p>
          <p className="mt-1 text-[11px] text-slate-400">{summary?.thisMonth || ''}</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">Кутилмоқда</p>
          <p className="mt-3 text-2xl font-extrabold leading-none text-amber-700">{summary?.plannedCount || 0}</p>
        </div>
        <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">Сўнгги тўлов</p>
          <p className="mt-3 text-2xl font-extrabold leading-none text-blue-700">
            {summary?.lastRun?.paymentDate ? formatDate(summary.lastRun.paymentDate) : '—'}
          </p>
        </div>
      </div>

      <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
        Наряддан келган қаторни тўлаш учун ўнг томондаги <b>Тўлаш</b> ни босинг. Янги ходим яратиш шарт эмас — бу аллақачон ўлчов бўйича маош.
        «Маош ёзуви» фақат HRM ходимлари учун.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        {STATUS_FILTERS.map((option) => (
          <button
            key={option.value || 'all'}
            type="button"
            onClick={() => setStatusFilter(option.value)}
            className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              statusFilter === option.value
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
            }`}
          >
            {option.label}
          </button>
        ))}

        <div className="relative ml-auto w-full sm:w-64">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Ходим ёки изоҳ қидириш..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:text-slate-600"
              aria-label="Қидирувни тозалаш"
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      <input
        type="month"
        value={periodFilter}
        onChange={(event) => setPeriodFilter(event.target.value)}
        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 sm:max-w-xs"
      />

      {isLoading || empLoading ? (
        <PageSkeleton stats={3} filters body="table" rows={6} cols={7} />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Ходим</th>
                  <th className="px-4 py-3 text-left font-semibold">Ой</th>
                  <th className="px-4 py-3 text-right font-semibold">Сумма</th>
                  <th className="px-4 py-3 text-left font-semibold">Тўлов санаси</th>
                  <th className="px-4 py-3 text-left font-semibold">Усул</th>
                  <th className="px-4 py-3 text-left font-semibold">Ҳолат</th>
                  <th className="px-4 py-3 text-left font-semibold">Изоҳ</th>
                  <th className="px-4 py-3 text-right font-semibold">Амал</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-10 text-center text-sm text-slate-400">
                      <div className="flex justify-center">
                        <EmptyState
                          icon={Wallet}
                          title="Филтрларга мос маош ёзувлари йўқ"
                          description="Биринчи ёзувни қўшиш учун «Маош ёзуви» тугмасини босинг."
                        />
                      </div>
                    </td>
                  </tr>
                ) : (
                  records.map((record) => (
                    <tr key={record.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-800">{employeeName(record.employee)}</td>
                      <td className="px-4 py-3 text-slate-500">{periodLabelUz(record.period)}</td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">{formatCurrency(record.amount, record.currency)}</td>
                      <td className="px-4 py-3 text-slate-500">{formatDate(record.paymentDate)}</td>
                      <td className="px-4 py-3 text-slate-500">{METHOD_LABELS[record.paymentMethod] || record.paymentMethod}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGE[record.status] || 'bg-slate-100 text-slate-600'}`}>
                          {STATUS_LABEL[record.status] || record.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-500 max-w-xs truncate">
                        {record.naryadCellId ? (
                          <span className="inline-flex items-center gap-1">
                            <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700">Наряд</span>
                            <span>{naryadDisplayNote(record)}</span>
                          </span>
                        ) : (record.notes || '—')}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {record.status !== 'paid' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="success"
                            icon={<Check size={13} />}
                            loading={markPaidMut.isPending && markPaidMut.variables === record.id}
                            onClick={() => markPaidMut.mutate(record.id)}
                          >
                            Тўлаш
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <PayrollRecordModal
        isOpen={isModalOpen}
        onClose={() => setModalOpen(false)}
        employees={activeEmployees}
        onSave={handleSave}
        isSaving={createMut.isPending}
      />
    </PageWrapper>
  );
}
