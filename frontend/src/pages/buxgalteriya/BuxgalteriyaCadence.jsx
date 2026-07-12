import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Calendar, ChevronLeft, ChevronRight, ListChecks, Plus, Repeat, TrendingDown, TrendingUp } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { EmptyState } from '../../components/common/EmptyState';
import { PageSkeleton } from '../../components/common/Skeleton';
import { formatCurrency } from '../../utils/format';
import { CadenceItemRow } from './components/CadenceItemRow';
import { CadenceItemModal } from './components/CadenceItemModal';

const TABS = [
  { value: 'expense', label: 'Ойлик харажатлар',        icon: TrendingDown },
  { value: 'income',  label: 'Мижозлардан кутилаётган', icon: TrendingUp },
];

function pad(value) { return String(value).padStart(2, '0'); }
function periodKey(date) { return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`; }
function nextPeriod(period, direction) {
  const [year, month] = period.split('-').map(Number);
  const date = new Date(year, month - 1 + direction, 1);
  return periodKey(date);
}
function periodLabel(period) {
  if (!period) return '';
  const [year, month] = period.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString('uz-UZ', { month: 'long', year: 'numeric' });
}
function dueDayOf(item) {
  if (!item?.dueDate) return 0;
  return new Date(item.dueDate).getDate();
}
function toISODate(value) {
  if (!value) return null;
  return new Date(value).toISOString().slice(0, 10);
}

export default function BuxgalteriyaCadence() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState('expense');
  const [period, setPeriod] = useState(() => periodKey(new Date()));
  const [isModalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const listParams = useMemo(() => ({ type: activeTab, period, limit: 200 }), [activeTab, period]);

  const { data: listData, isLoading } = useQuery({
    queryKey: ['buxgalteriya-cadence', listParams],
    queryFn: () => api.get('/buxgalteriya/cadence', { params: listParams }),
    select: r => r.data || [],
  });

  const { data: summary } = useQuery({
    queryKey: ['buxgalteriya-cadence-summary', listParams],
    queryFn: () => api.get('/buxgalteriya/cadence/summary', { params: listParams }),
    select: r => r.data,
  });

  const itemsForMonth = useMemo(() => {
    return (listData || []).map(item => ({
      id: item._id,
      tab: item.type,
      name: item.name,
      category: item.category,
      amount: Number(item.amount || 0),
      currency: item.currency || 'UZS',
      cadence: item.cadence,
      dueDate: toISODate(item.dueDate),
      dueDay: dueDayOf(item),
      month: item.dueDate ? item.dueDate.slice(0, 7) : '',
      status: item.status,
      notes: item.notes,
    }));
  }, [listData]);

  const createMut = useMutation({
    mutationFn: (payload) => api.post('/buxgalteriya/cadence', payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['buxgalteriya-cadence'] });
      qc.invalidateQueries({ queryKey: ['buxgalteriya-cadence-summary'] });
    },
  });

  const updateMut = useMutation({
    mutationFn: ({ id, payload }) => api.put(`/buxgalteriya/cadence/${id}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['buxgalteriya-cadence'] });
      qc.invalidateQueries({ queryKey: ['buxgalteriya-cadence-summary'] });
    },
  });

  const markPaidMut = useMutation({
    mutationFn: (id) => api.post(`/buxgalteriya/cadence/${id}/mark-paid`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['buxgalteriya-cadence'] });
      qc.invalidateQueries({ queryKey: ['buxgalteriya-cadence-summary'] });
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id) => api.delete(`/buxgalteriya/cadence/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['buxgalteriya-cadence'] });
      qc.invalidateQueries({ queryKey: ['buxgalteriya-cadence-summary'] });
    },
  });

  const stats = useMemo(() => {
    const pendingItems = itemsForMonth.filter(item => item.status !== 'paid');
    const paidItems    = itemsForMonth.filter(item => item.status === 'paid');
    const totalCount     = itemsForMonth.length;
    const completedCount = totalCount - pendingItems.length;
    const completion     = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
    return {
      pendingCount: pendingItems.length,
      completedCount,
      totalCount,
      completion,
      ...(summary || {}),
    };
  }, [itemsForMonth, summary]);

  const stillToPayLabel = useMemo(() => {
    const uzs = stats.stillToPayUZS || 0;
    const usd = stats.stillToPayUSD || 0;
    if (uzs && usd) {
      return `${formatCurrency(uzs, 'UZS')} · ${formatCurrency(usd, 'USD')}`;
    }
    if (usd) return formatCurrency(usd, 'USD');
    if (uzs) return formatCurrency(uzs, 'UZS');
    return formatCurrency(0);
  }, [stats.stillToPayUZS, stats.stillToPayUSD]);

  const handleOpenCreate = () => { setEditing(null); setModalOpen(true); };
  const handleOpenEdit = (item) => {
    setEditing({
      id: item.id,
      name: item.name,
      category: item.category,
      amount: String(item.amount ?? ''),
      currency: item.currency,
      cadence: item.cadence,
      dueDate: item.dueDate,
      status: item.status,
      note: item.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = (form) => {
    const payload = {
      type: activeTab,
      name: form.name,
      category: form.category,
      amount: Number(form.amount),
      currency: form.currency,
      cadence: form.cadence,
      dueDate: form.dueDate,
      status: form.status,
      notes: form.note,
    };
    if (form.id) {
      updateMut.mutate({ id: form.id, payload });
    } else {
      createMut.mutate(payload);
    }
    setModalOpen(false);
    setEditing(null);
  };

  const handleDelete = (item) => {
    deleteMut.mutate(item.id);
  };

  const handleMarkPaid = (item) => {
    markPaidMut.mutate(item.id);
  };

  const goPrev = () => setPeriod(current => nextPeriod(current, -1));
  const goNext = () => setPeriod(current => nextPeriod(current, 1));

  const isMutating = createMut.isPending || updateMut.isPending || markPaidMut.isPending || deleteMut.isPending;

  return (
    <PageWrapper
      title="Ойлик жадвал"
      subtitle="Белгиланган харажатлар ва мижоз обуналарини жадвал бўйича кузатиб боринг — ойлик, чораклик, йиллик ёки ихтиёрий оралиқда."
      actions={(
        <Button onClick={handleOpenCreate} icon={<Plus size={15} />}>
          {activeTab === 'expense' ? 'Харажат қўшиш' : 'Даромад қўшиш'}
        </Button>
      )}
    >
      <div className="space-y-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-blue-600">Бухгалтерия · Ойлик жадвал</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Олдинги ой"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-50"
          >
            <ChevronLeft size={16} />
          </button>
          <div className="flex flex-1 flex-col items-center justify-center gap-1">
            <div className="flex items-center gap-2 text-slate-700">
              <Calendar size={16} className="text-slate-400" />
              <h2 className="text-base font-bold">{periodLabel(period)}</h2>
            </div>
            <p className="text-[11px] font-medium text-slate-400">
              {stats.totalCount} тадан {stats.completedCount} та тайёр · {stats.completion}%
            </p>
          </div>
          <button
            type="button"
            onClick={goNext}
            aria-label="Кейинги ой"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-50"
          >
            <ChevronRight size={16} />
          </button>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-blue-500 transition-all duration-300"
            style={{ width: `${stats.completion}%` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">Тўланиши керак</p>
          <p className="mt-2 text-xl font-extrabold text-amber-700">{stillToPayLabel}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">Бу ой тўланди</p>
          <p className="mt-2 text-xl font-extrabold text-emerald-700">
            {stats.paidUZS > 0 ? formatCurrency(stats.paidUZS, 'UZS') : formatCurrency(0)}
          </p>
          {stats.paidUSD > 0 && (
            <p className="text-[11px] font-medium text-emerald-600">+ {formatCurrency(stats.paidUSD, 'USD')}</p>
          )}
        </div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50/40 p-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Кутилаётганлар</p>
          <p className="mt-2 text-xl font-extrabold text-slate-700">{stats.pendingCount}</p>
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {TABS.map(tab => {
            const Icon = tab.icon;
            const selected = activeTab === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setActiveTab(tab.value)}
                className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors ${
                  selected
                    ? 'border-blue-600 bg-blue-600 text-white shadow-sm shadow-blue-200'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <Icon size={13} /> {tab.label}
              </button>
            );
          })}
        </div>
        <p className="flex items-center gap-1 text-[11px] text-slate-400">
          <Repeat size={12} /> Ёзувлар такрорланишга кўра автоматик такрорланади
        </p>
      </div>

      {isLoading || isMutating ? (
        <PageSkeleton stats={3} filters body="table" rows={6} cols={6} />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200">
          <div className="hidden grid-cols-12 gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 sm:grid">
            <div className="col-span-2">Муддат</div>
            <div className="col-span-2">Ном</div>
            <div className="col-span-2">Категория</div>
            <div className="col-span-2 text-right">Сумма</div>
            <div className="col-span-1">Ҳолат</div>
            <div className="col-span-3 text-right">Амаллар</div>
          </div>

          {itemsForMonth.length === 0 ? (
            <div className="flex justify-center px-4 py-12">
              <EmptyState
                icon={ListChecks}
                title={`${periodLabel(period)} учун ${activeTab === 'expense' ? 'харажатлар' : 'даромадлар'} йўқ`}
                description="Биринчи ёзувни қўшиш учун «Харажат қўшиш» ёки «Даромад қўшиш» тугмасини босинг."
              />
            </div>
          ) : (
            itemsForMonth
              .slice()
              .sort((a, b) => (a.dueDay || 0) - (b.dueDay || 0))
              .map(item => (
                <CadenceItemRow
                  key={item.id}
                  item={item}
                  tab={activeTab}
                  onMarkPaid={handleMarkPaid}
                  onEdit={handleOpenEdit}
                  onDelete={handleDelete}
                />
              ))
          )}
        </div>
      )}

      <CadenceItemModal
        isOpen={isModalOpen}
        onClose={() => { setModalOpen(false); setEditing(null); }}
        tab={activeTab}
        item={editing}
        onSave={handleSave}
        isSaving={createMut.isPending || updateMut.isPending}
      />
    </PageWrapper>
  );
}
