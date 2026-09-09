import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Plus, Search, X } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { PageSkeleton } from '../../components/common/Skeleton';
import { Button } from '../../components/common/Button';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { useNotify } from '../../hooks/useNotify';
import { formatCurrency, formatDate, formatNumber } from '../../utils/format';
import { floorLabel } from '../../components/common/qrLabel';
import { DraftBrigadeContractModal } from './components/DraftBrigadeContractModal';

const STATUS_FILTERS = [
  { value: '', label: 'Ҳаммаси' },
  { value: 'draft', label: 'Фақат черновик' },
  { value: 'both', label: 'Иккаласи' },
  { value: 'hard', label: 'Фақат наряд' },
];

const STATUS_BADGE = {
  draft: 'bg-slate-500/15 text-slate-700',
  both: 'bg-emerald-500/15 text-emerald-700',
  hard: 'bg-violet-500/15 text-violet-700',
};

const STATUS_LABEL = {
  draft: 'Черновик',
  both: 'Иккаласи',
  hard: 'Қаттиқ',
};

function qtyLabel(qty, unit) {
  if (qty == null || qty === '') return '—';
  return `${formatNumber(qty)} ${unit || 'м²'}`;
}

export default function BuxgalteriyaBrigadeContracts() {
  const notify = useNotify();
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [projectId, setProjectId] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editRow, setEditRow] = useState(null);
  const [viewRow, setViewRow] = useState(null);

  const { data: options } = useQuery({
    queryKey: ['brigade-contract-options'],
    queryFn: () => api.get('/buxgalteriya/brigade-contracts/options'),
    select: (r) => r.data,
  });

  const queryParams = useMemo(() => {
    const params = {};
    if (statusFilter) params.status = statusFilter;
    if (projectId) params.projectId = projectId;
    if (search) params.search = search;
    return params;
  }, [statusFilter, projectId, search]);

  const { data, isLoading } = useQuery({
    queryKey: ['brigade-contracts', queryParams],
    queryFn: () => api.get('/buxgalteriya/brigade-contracts', { params: queryParams }),
    select: (r) => r.data,
  });

  const rows = data?.rows || [];
  const summary = data?.summary || { total: 0, draft: 0, both: 0, hard: 0 };

  const saveMut = useMutation({
    mutationFn: (payload) => (
      editRow?._id
        ? api.patch(`/buxgalteriya/brigade-contracts/${editRow._id}`, {
          draftQty: payload.draftQty,
          unit: payload.unit,
          ustaId: payload.ustaId,
        })
        : api.post('/buxgalteriya/brigade-contracts', payload)
    ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['brigade-contracts'] });
      qc.invalidateQueries({ queryKey: ['work-journal'] });
      notify.success(editRow?._id ? 'Черновик янгиланди' : 'Черновик шартнома сақланди');
      setModalOpen(false);
      setEditRow(null);
    },
    onError: (error) => notify.error(error?.message || 'Сақланмади'),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => api.delete(`/buxgalteriya/brigade-contracts/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['brigade-contracts'] });
      notify.success('Черновик ўчирилди');
    },
    onError: (error) => notify.error(error?.message || 'Ўчирилмади'),
  });

  return (
    <PageWrapper
      title="Бригада шартномалари"
      subtitle="Бир ишга икки ҳажм: черновик режа ва наряддан қаттиқ факт"
      actions={(
        <Button type="button" onClick={() => { setEditRow(null); setModalOpen(true); }} icon={<Plus size={15} />}>
          Черновик
        </Button>
      )}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Жами иш</p>
          <p className="mt-3 text-2xl font-extrabold leading-none text-slate-900">{summary.total}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Фақат черновик</p>
          <p className="mt-3 text-2xl font-extrabold leading-none text-slate-800">{summary.draft}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Иккаласи</p>
          <p className="mt-3 text-2xl font-extrabold leading-none text-emerald-700">{summary.both}</p>
        </div>
        <div className="rounded-2xl border border-violet-200 bg-violet-50/40 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-violet-700">Фақат наряд</p>
          <p className="mt-3 text-2xl font-extrabold leading-none text-violet-700">{summary.hard}</p>
        </div>
      </div>

      <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
        Черновик — ишдан олдин келишилган ҳажм (масалан 100 м²). Қаттиқ ҳажмни нарядчи ёзади — бухгалтер қўл билан ўзгартирмайди. Маош ва меҳнат шу фактдан.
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

        <select
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
        >
          <option value="">Барча блоклар</option>
          {(options?.projects || []).map((p) => (
            <option key={p._id} value={p._id}>{p.name}</option>
          ))}
        </select>

        <div className="relative ml-auto w-full sm:w-64">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Иш, хонадон, уста..."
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

      {isLoading ? (
        <PageSkeleton stats={4} filters body="table" rows={6} cols={8} />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Иш</th>
                  <th className="px-4 py-3 text-left font-semibold">Хонадон</th>
                  <th className="px-4 py-3 text-left font-semibold">Уста</th>
                  <th className="px-4 py-3 text-right font-semibold">Черновик</th>
                  <th className="px-4 py-3 text-right font-semibold">Қаттиқ (наряд)</th>
                  <th className="px-4 py-3 text-left font-semibold">Ҳолат</th>
                  <th className="px-4 py-3 text-right font-semibold">Амал</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-10 text-center text-sm text-slate-400">
                      <div className="flex justify-center">
                        <EmptyState
                          icon={FileText}
                          title="Шартномалар йўқ"
                          description="Ишдан олдин черновик ҳажмни ёзинг. Наряддан кейин қаттиқ ҳажм шу ерда пайдо бўлади."
                        />
                      </div>
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr key={row._id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-800">{row.workName || '—'}</p>
                        <p className="text-[11px] text-slate-400">
                          {row.projectName}
                          {row.groupName ? ` · ${row.groupName}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {row.apartmentNumber || '—'}
                        {row.floorNumber != null && (
                          <span className="ml-1 text-[11px] text-slate-400">{floorLabel(row.floorNumber)}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{row.ustaName || '—'}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">{qtyLabel(row.draftQty, row.unit)}</td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold text-slate-900">
                        {qtyLabel(row.hardQty, row.unit)}
                        {row.hardAmount > 0 && (
                          <p className="text-[11px] font-normal text-slate-400">{formatCurrency(row.hardAmount)}</p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGE[row.status] || 'bg-slate-100 text-slate-600'}`}>
                          {STATUS_LABEL[row.status] || row.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-1.5">
                          <Button type="button" size="sm" variant="ghost" onClick={() => setViewRow(row)}>
                            Кўриш
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => { setEditRow(row); setModalOpen(true); }}
                          >
                            Черновик
                          </Button>
                          {row.status !== 'hard' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => deleteMut.mutate(row._id)}
                              loading={deleteMut.isPending && deleteMut.variables === row._id}
                            >
                              Ўчириш
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <DraftBrigadeContractModal
        isOpen={modalOpen}
        onClose={() => { setModalOpen(false); setEditRow(null); }}
        onSave={(payload) => saveMut.mutate(payload)}
        isSaving={saveMut.isPending}
        initial={editRow}
      />

      <Modal
        isOpen={Boolean(viewRow)}
        onClose={() => setViewRow(null)}
        title="Икки шартнома — бир иш"
        footer={<Button type="button" variant="secondary" onClick={() => setViewRow(null)}>Ёпиш</Button>}
      >
        {viewRow && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              {viewRow.projectName} · хонадон {viewRow.apartmentNumber || '—'} · {viewRow.workName}
              {viewRow.ustaName ? ` · ${viewRow.ustaName}` : ''}
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">1. Черновик</p>
                <p className="mt-2 text-2xl font-extrabold text-slate-900">{qtyLabel(viewRow.draftQty, viewRow.unit)}</p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {viewRow.draftAt ? formatDate(viewRow.draftAt) : 'Ҳали ёзилмаган'}
                </p>
                {viewRow.draftAmount > 0 && (
                  <p className="mt-2 text-sm text-slate-600">{formatCurrency(viewRow.draftAmount)}</p>
                )}
              </div>
              <div className="rounded-xl border border-violet-200 bg-violet-50/50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-violet-700">2. Қаттиқ (наряд)</p>
                <p className="mt-2 text-2xl font-extrabold text-violet-900">{qtyLabel(viewRow.hardQty, viewRow.unit)}</p>
                <p className="mt-1 text-[11px] text-violet-500">
                  {viewRow.hardAt ? formatDate(viewRow.hardAt) : 'Наряд ҳали ўлчамаган'}
                </p>
                {viewRow.hardAmount > 0 && (
                  <p className="mt-2 text-sm text-violet-800">{formatCurrency(viewRow.hardAmount)}</p>
                )}
              </div>
            </div>
            <p className="text-sm font-medium text-slate-700">
              Якуний ҳажм: {qtyLabel(viewRow.finalQty, viewRow.unit)}
              {viewRow.finalQty == null ? ' — наряддан кейин' : ' (наряд)'}
            </p>
          </div>
        )}
      </Modal>
    </PageWrapper>
  );
}
