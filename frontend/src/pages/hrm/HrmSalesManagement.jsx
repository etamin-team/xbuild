import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import {
  Plus, Search, Pencil, Trash2, RefreshCw, ChevronLeft, ChevronRight,
  ShoppingBag, TrendingUp, Users, LayoutGrid, X, Filter,
} from 'lucide-react';
import api from '../../api';
import { formatCurrency } from '../../utils/format';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { Badge } from '../../components/common/Badge';
import { useNotify } from '../../hooks/useNotify';
import { useConfirm } from '../../hooks/useConfirm';
import { SumInput } from '../../components/common/SumInput';

const MONTHS = [
  'Январ','Феврал','Март','Апрел','Май','Июн',
  'Июл','Август','Сентябр','Октябр','Ноябр','Декабр',
];
function monthLabel(m) {
  const [y, mo] = m.split('-').map(Number);
  return `${MONTHS[mo - 1]} ${y}`;
}
function prevMonth(m) {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(y, mo - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function nextMonth(m) {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(y, mo, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const SOURCE_LABELS = { apartment_sale: 'Квартира', manual: 'Қўлда' };
const STATUS_LABELS  = { pending: 'Кутилмоқда', confirmed: 'Тасдиқланган', cancelled: 'Бекор' };
const STATUS_COLORS  = { pending: 'yellow', confirmed: 'green', cancelled: 'red' };

export default function HrmSalesManagement() {
  const qc      = useQueryClient();
  const notify  = useNotify();
  const confirm = useConfirm();

  const [period, setPeriod]           = useState(new Date().toISOString().slice(0, 7));
  const [empFilter, setEmpFilter]     = useState('');
  const [catFilter, setCatFilter]     = useState('');
  const [showModal, setShowModal]     = useState(false);
  const [editing, setEditing]         = useState(null);
  const isFuture = period > new Date().toISOString().slice(0, 7);

  const { register, handleSubmit, reset, watch, setValue, formState: { errors, isSubmitting } } = useForm();

  const { data: employees = [] } = useQuery({
    queryKey: ['hrm-employees-list'],
    queryFn: () => api.get('/hrm/employees', { params: { limit: 500 } }),
    select: r => r.data?.data || r.data || [],
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['hrm-sale-categories'],
    queryFn: () => api.get('/hrm/sale-categories'),
    select: r => r.data?.data || r.data || [],
  });

  const { data: recordsData, isLoading, refetch } = useQuery({
    queryKey: ['hrm-sales-records', period, empFilter, catFilter],
    queryFn: () => api.get('/hrm/sales-records', {
      params: { period, employeeId: empFilter || undefined, categoryId: catFilter || undefined, limit: 200 },
    }),
    select: r => r.data || {},
  });

  const records = recordsData?.data || [];

  const totalAmount  = records.reduce((s, r) => s + (r.amount || 0), 0);
  const totalCount   = records.reduce((s, r) => s + (r.count || 1), 0);
  const manualCount  = records.filter(r => r.sourceType === 'manual').length;

  const saveMut = useMutation({
    mutationFn: d => editing
      ? api.put(`/hrm/sales-records/${editing._id}`, d)
      : api.post('/hrm/sales-records', d),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hrm-sales-records'] });
      notify.success(editing ? 'Янгиланди' : 'Ёзув қўшилди');
      setShowModal(false);
    },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const deleteMut = useMutation({
    mutationFn: id => api.delete(`/hrm/sales-records/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hrm-sales-records'] });
      notify.success('Бекор қилинди');
    },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const syncMut = useMutation({
    mutationFn: () => api.post('/hrm/sales-records/sync-apartments', { period }),
    onSuccess: res => {
      qc.invalidateQueries({ queryKey: ['hrm-sales-records'] });
      const d = res.data?.data;
      notify.success(`${d?.synced ?? 0} та синхронлашди, ${d?.skipped ?? 0} та мавжуд`);
    },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const openCreate = () => {
    setEditing(null);
    reset({ employeeId: '', categoryId: '', date: new Date().toISOString().slice(0, 10), amount: '', count: 1, description: '', clientName: '', status: 'confirmed' });
    setShowModal(true);
  };

  const openEdit = (rec) => {
    setEditing(rec);
    reset({
      employeeId:  rec.employeeId?._id || rec.employeeId || '',
      categoryId:  rec.categoryId?._id || rec.categoryId || '',
      date:        rec.date ? rec.date.slice(0, 10) : '',
      amount:      rec.amount || '',
      count:       rec.count || 1,
      description: rec.description || '',
      clientName:  rec.clientName || '',
      status:      rec.status || 'confirmed',
    });
    setShowModal(true);
  };

  return (
    <PageWrapper
      title="Сотишлар учёти (HRM)"
      actions={
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={<RefreshCw size={14} />}
            loading={syncMut.isPending}
            onClick={() => confirm({
              title: 'Квартира сотишларини синхронлаш',
              description: `${monthLabel(period)} учун Сотишлар модулидан квартира сотишлари HRM га кўчирилади.`,
              onConfirm: () => syncMut.mutate(),
            })}
          >
            Синхронлаш
          </Button>
          <Button icon={<Plus size={14} />} onClick={openCreate}>Қўшиш</Button>
        </div>
      }
    >
      <div className="flex flex-wrap items-center gap-3 mb-5">
        <div className="flex items-center gap-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-sm overflow-hidden">
          <button onClick={() => setPeriod(prevMonth(period))} className="px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">
            <ChevronLeft className="w-4 h-4 text-slate-500" />
          </button>
          <span className="px-5 py-2 text-sm font-semibold text-slate-800 dark:text-slate-100 min-w-40 text-center border-x border-slate-100 dark:border-slate-700">
            {monthLabel(period)}
          </span>
          <button
            onClick={() => setPeriod(nextMonth(period))}
            disabled={isFuture}
            className="px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-30"
          >
            <ChevronRight className="w-4 h-4 text-slate-500" />
          </button>
        </div>

        <select
          value={empFilter}
          onChange={e => setEmpFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none"
        >
          <option value="">Барча ходимлар</option>
          {employees.map(e => (
            <option key={e._id} value={e._id}>{e.lastName} {e.firstName}</option>
          ))}
        </select>

        <select
          value={catFilter}
          onChange={e => setCatFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none"
        >
          <option value="">Барча категориялар</option>
          {categories.map(c => (
            <option key={c._id} value={c._id}>{c.name}</option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        {[
          { label: 'Жами ёзувлар',    value: `${records.length} та`,        color: 'bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400',   Icon: LayoutGrid },
          { label: 'Умумий сумма',     value: formatCurrency(totalAmount),   color: 'bg-green-100 dark:bg-green-900/40 text-green-600 dark:text-green-400', Icon: TrendingUp },
          { label: 'Жами сони',        value: `${totalCount} та`,            color: 'bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-400', Icon: ShoppingBag },
          { label: 'Қўлда киритилган', value: `${manualCount} та`,           color: 'bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400',  Icon: Users },
        ].map(({ label, value, color, Icon }) => (
          <div key={label} className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-slate-500 dark:text-slate-400">{label}</span>
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${color}`}>
                <Icon className="w-4 h-4" />
              </div>
            </div>
            <div className="text-xl font-bold text-slate-900 dark:text-slate-100">{value}</div>
          </div>
        ))}
      </div>

      {isLoading ? (
        <div className="py-16 text-center text-slate-400 text-sm">Юкланмоқда...</div>
      ) : records.length === 0 ? (
        <div className="py-16 text-center">
          <ShoppingBag className="w-12 h-12 text-slate-200 dark:text-slate-700 mx-auto mb-3" />
          <div className="text-slate-500 font-medium">Ёзувлар топилмади</div>
          <div className="text-slate-400 text-sm mt-1">Янги ёзув қўшинг ёки синхронлаш тугмасини босинг</div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-slate-500">Ходим</th>
                  <th className="px-4 py-3 text-left font-medium text-slate-500">Категория</th>
                  <th className="px-4 py-3 text-left font-medium text-slate-500">Мижоз</th>
                  <th className="px-4 py-3 text-right font-medium text-slate-500">Сумма</th>
                  <th className="px-4 py-3 text-center font-medium text-slate-500">Сони</th>
                  <th className="px-4 py-3 text-left font-medium text-slate-500">Сана</th>
                  <th className="px-4 py-3 text-left font-medium text-slate-500">Манба</th>
                  <th className="px-4 py-3 text-left font-medium text-slate-500">Ҳолат</th>
                  <th className="px-4 py-3 text-center font-medium text-slate-500 w-20">Амал</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {records.map(rec => {
                  const emp = rec.employeeId;
                  const cat = rec.categoryId;
                  const dt  = rec.date ? new Date(rec.date) : null;
                  return (
                    <tr key={rec._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center text-blue-700 dark:text-blue-300 font-bold text-xs shrink-0">
                            {emp?.lastName?.[0]}{emp?.firstName?.[0]}
                          </div>
                          <div>
                            <div className="font-medium text-slate-900 dark:text-slate-100 text-xs">
                              {emp?.lastName} {emp?.firstName}
                            </div>
                            <div className="text-xs text-slate-400">{emp?.position || ''}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {cat ? (
                          <span
                            className="px-2 py-0.5 rounded-full text-xs font-medium text-white"
                            style={{ backgroundColor: cat.color || '#3b82f6' }}
                          >
                            {cat.name}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-xs">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300 max-w-32 truncate">
                        {rec.clientName || '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatCurrency(rec.amount)}
                      </td>
                      <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">{rec.count}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {dt ? `${dt.getDate()} ${MONTHS[dt.getMonth()]}` : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          rec.sourceType === 'manual'
                            ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                            : 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300'
                        }`}>
                          {SOURCE_LABELS[rec.sourceType] || rec.sourceType}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={STATUS_COLORS[rec.status]}>{STATUS_LABELS[rec.status] || rec.status}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-center gap-1.5">
                          <button
                            onClick={() => openEdit(rec)}
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => confirm({ title: 'Ёзувни бекор қилиш', onConfirm: () => deleteMut.mutate(rec._id) })}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Ёзувни таҳрирлаш' : 'Янги сотиш ёзуви'} size="md">
        <form
          onSubmit={handleSubmit(d => saveMut.mutate({
            ...d,
            amount: Number(d.amount) || 0,
            count:  Number(d.count)  || 1,
          }))}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Ходим *</label>
              <select
                {...register('employeeId', { required: 'Ходимни танланг' })}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Танланг...</option>
                {employees.map(e => (
                  <option key={e._id} value={e._id}>{e.lastName} {e.firstName}</option>
                ))}
              </select>
              {errors.employeeId && <p className="text-red-500 text-xs mt-1">{errors.employeeId.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Категория</label>
              <select
                {...register('categoryId')}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Танланмаган</option>
                {categories.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Сумма (сўм) *</label>
              <SumInput
                value={watch('amount') ?? ''}
                onChange={v => setValue('amount', v)}
                placeholder="0"
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Сони</label>
              <input
                {...register('count')}
                type="number"
                min="1"
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Сана *</label>
              <input
                {...register('date', { required: 'Санани киритинг' })}
                type="date"
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Ҳолат</label>
              <select
                {...register('status')}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="confirmed">Тасдиқланган</option>
                <option value="pending">Кутилмоқда</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Мижоз исми</label>
            <input
              {...register('clientName')}
              placeholder="Масалан: Алиев Алишер"
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Изоҳ</label>
            <textarea
              {...register('description')}
              rows={2}
              placeholder="Иқтиёрий..."
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowModal(false)}>Бекор</Button>
            <Button type="submit" loading={isSubmitting || saveMut.isPending}>
              {editing ? 'Сақлаш' : 'Қўшиш'}
            </Button>
          </div>
        </form>
      </Modal>
    </PageWrapper>
  );
}
