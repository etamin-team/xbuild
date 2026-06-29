import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { Edit2, LayoutGrid, Loader2, Plus, Rows3, Search, Users, X } from 'lucide-react';
import { HiOutlineSquares2X2 } from 'react-icons/hi2';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { LoadingOverlay } from '../../components/common/Spinner';
import { EmptyState } from '../../components/common/EmptyState';
import { QueryState } from '../../components/common/QueryState';
import { formatCurrency, getInitials } from '../../utils/format';
import { useAuthStore } from '../../store/authStore';
import QuoteBoard from './components/QuoteBoard';
import { SumInput } from '../../components/common/SumInput';
import {
  SOURCES,
  SOURCE_LABELS,
  STATUS_ORDER,
  STATUS_LABELS,
  STATUS_COLORS,
  STATUS_ICONS,
  clientSchema,
  defaultClientFormValues,
  normalizeClientsCache,
  withPatchedCache,
  clientSortValue,
} from './constants';

function StatusBadge({ status }) {
  const c = STATUS_COLORS[status];
  return (
    <span className="text-[11px] font-semibold rounded px-2 py-0.5"
      style={{ backgroundColor: c?.soft || '#F1F5F9', color: c?.hard || '#475569' }}>
      {STATUS_LABELS[status] || status}
    </span>
  );
}

/**
 * Shared clients CRM page for main CRM and Sales Department modules.
 * @param {{ apiBase: string, queryKey: string, variant: 'crm'|'sales' }} apiConfig
 */
export default function ClientsPage({ apiConfig }) {
  const { apiBase, queryKey, variant } = apiConfig;
  const isSales = variant === 'sales';

  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';
  const qc = useQueryClient();

  const [showModal, setShowModal] = useState(false);
  const [editingClient, setEditingClient] = useState(null);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [viewMode, setViewMode] = useState('kanban');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortDir, setSortDir] = useState('desc');
  const [statusFilter, setStatusFilter] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  const isSearching = search !== debouncedSearch;

  const { data: clients = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: [queryKey, debouncedSearch],
    queryFn: () => api.get(apiBase, { params: { search: debouncedSearch || undefined, limit: 200 } }),
    select: (r) => r.data,
  });

  const { register, handleSubmit, reset, watch, setValue, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(clientSchema),
    defaultValues: defaultClientFormValues,
  });

  const createMut = useMutation({
    mutationFn: (payload) => api.post(apiBase, payload),
    onSuccess: (res) => {
      const created = res.data;
      qc.setQueryData([queryKey, debouncedSearch], (prev) =>
        withPatchedCache(prev, [{ ...created, purchasedApartments: created.purchasedApartments || 0 }, ...normalizeClientsCache(prev)]));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: [queryKey] }),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, payload }) => api.put(`${apiBase}/${id}`, payload),
    onSuccess: (res) => {
      const updated = res?.data;
      if (!updated?._id) return;
      qc.setQueryData([queryKey, debouncedSearch], (prev) =>
        withPatchedCache(prev, normalizeClientsCache(prev).map((item) =>
          item._id === updated._id ? { ...item, ...updated } : item)));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: [queryKey] }),
  });

  const openCreate = () => { setEditingClient(null); reset(defaultClientFormValues); setShowModal(true); };

  const openEdit = (client) => {
    if (Number(client.purchasedApartments || 0) > 0 && !isAdmin) {
      toast.error('Сотиб олган мижозни фақат Admin таҳрирлай олади');
      return;
    }
    setEditingClient(client);
    reset({
      firstName: client.firstName || '',
      lastName: client.lastName || '',
      phone: client.phone || '',
      email: client.email || '',
      company: client.company || '',
      source: client.source || 'other',
      status: client.status || 'new',
      budget: client.budget ?? undefined,
      address: client.address || '',
      notes: client.notes || '',
    });
    setShowModal(true);
  };

  const closeModal = () => { setShowModal(false); setEditingClient(null); reset(defaultClientFormValues); };

  const onSubmit = handleSubmit(async (formData) => {
    const isEdit = !!editingClient?._id;
    await toast.promise(
      isEdit
        ? updateMut.mutateAsync({ id: editingClient._id, payload: formData })
        : createMut.mutateAsync(formData),
      {
        loading: isEdit ? 'Янгиланмоқда...' : 'Қўшилмоқда...',
        success: isEdit ? 'Янгиланди' : 'Қўшилди',
        error: (e) => e?.message || 'Хато',
      },
    );
    if (!isEdit) setSearch('');
    closeModal();
  });

  const statusCounts = useMemo(() => {
    if (!isSales) return {};
    const counts = Object.fromEntries(STATUS_ORDER.map((s) => [s, 0]));
    (clients || []).forEach((c) => {
      const s = STATUS_ORDER.includes(c.status) ? c.status : 'new';
      counts[s] += 1;
    });
    return counts;
  }, [clients, isSales]);

  const filteredRows = useMemo(() => {
    if (!isSales || !statusFilter) return clients;
    return clients.filter((c) => (STATUS_ORDER.includes(c.status) ? c.status : 'new') === statusFilter);
  }, [clients, statusFilter, isSales]);

  const sortedRows = useMemo(() => {
    const sign = sortDir === 'asc' ? 1 : -1;
    return [...filteredRows].sort((a, b) => {
      const va = clientSortValue(a, sortBy);
      const vb = clientSortValue(b, sortBy);
      return va > vb ? sign : va < vb ? -sign : 0;
    });
  }, [filteredRows, sortBy, sortDir]);

  const toggleSort = (key) => {
    if (sortBy === key) { setSortDir((p) => (p === 'asc' ? 'desc' : 'asc')); return; }
    setSortBy(key);
    setSortDir('asc');
  };

  const handleReorder = (updates) =>
    api.patch(`${apiBase}/reorder`, updates).then(() =>
      qc.invalidateQueries({ queryKey: [queryKey] }),
    );

  const tableContent = (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-245 text-sm">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              {[['name', 'Мижоз'], ['phone', 'Телефон'], ['source', 'Манба'], ['budget', 'Бюджет'], ['address', 'Манзил'], ['notes', 'Изоҳ']].map(([key, label]) => (
                <th key={key} className="px-4 py-3 text-left font-semibold uppercase tracking-[0.14em]">
                  <button type="button" onClick={() => toggleSort(key)} className="inline-flex items-center gap-1 hover:text-slate-700 transition-colors">
                    {label} {sortBy === key && <span className="text-[10px]">{sortDir === 'asc' ? '▲' : '▼'}</span>}
                  </button>
                </th>
              ))}
              <th className="px-4 py-3 text-left font-semibold uppercase tracking-[0.14em]">Ҳолат</th>
              <th className="px-4 py-3 text-left font-semibold uppercase tracking-[0.14em]">Амал</th>
            </tr>
          </thead>
          <tbody>
            {sortedRows.map((client) => {
              const canEdit = Number(client.purchasedApartments || 0) === 0 || isAdmin;
              const c = STATUS_COLORS[client.status];
              return (
                <tr key={client._id} className="border-t border-slate-100 transition-colors hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0"
                        style={{ backgroundColor: c?.soft || '#F1F5F9', color: c?.hard || '#475569' }}>
                        {getInitials(client.firstName, client.lastName)}
                      </div>
                      <div>
                        <p className="font-semibold text-slate-900">{client.firstName} {client.lastName}</p>
                        {Number(client.purchasedApartments || 0) > 0 && (
                          <p className="text-[11px] text-emerald-600">{client.purchasedApartments} та сотиб олган</p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{client.phone || '-'}</td>
                  <td className="px-4 py-3 text-slate-600">{SOURCE_LABELS[client.source] || '-'}</td>
                  <td className="px-4 py-3 text-slate-700">{client.budget ? formatCurrency(client.budget) : '-'}</td>
                  <td className="px-4 py-3 text-slate-600">{client.address || '-'}</td>
                  <td className="px-4 py-3 max-w-70 truncate text-slate-600" title={client.notes || ''}>{client.notes || '-'}</td>
                  <td className="px-4 py-3"><StatusBadge status={client.status} /></td>
                  <td className="px-4 py-3">
                    <Button size="sm" variant={canEdit ? 'primary' : 'secondary'} icon={<Edit2 size={13} />} onClick={() => openEdit(client)} disabled={!canEdit}>
                      Таҳрирлаш
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <PageWrapper
      title="Мижозлар CRM"
      subtitle="Мижозлар рўйхати"
      actions={<Button icon={<Plus size={15} />} onClick={openCreate}>Мижоз қўшиш</Button>}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-72">
          {isSearching
            ? <Loader2 size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 animate-spin" />
            : <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          }
          <input
            autoComplete="off"
            spellCheck={false}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Исм ёки телефон..."
            className="input pl-9 pr-8 w-full"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
            >
              <X size={14} />
            </button>
          )}
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          {[['kanban', <LayoutGrid size={15} />, 'Kanban'], ['table', <Rows3 size={15} />, 'Мижозлар']].map(([mode, icon, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-all duration-200 ${viewMode === mode ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              {icon} {label}
            </button>
          ))}
        </div>
      </div>

      {viewMode === 'kanban' && (!isSales || !isError) && (
        <QuoteBoard clients={clients} onEdit={openEdit} onReorder={handleReorder} />
      )}

      {isSales && viewMode === 'table' && !isLoading && clients?.length > 0 && (
        <div className="mb-4 grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
          <button
            type="button"
            onClick={() => setStatusFilter(null)}
            aria-pressed={statusFilter === null}
            className={`group flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-left transition-all duration-150 hover:bg-slate-50 ${statusFilter === null ? 'bg-slate-100 ring-1 ring-slate-300' : 'bg-white'}`}
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-100 group-hover:bg-white">
              <HiOutlineSquares2X2 className="h-3.5 w-3.5 text-slate-600" />
            </span>
            <span className="flex flex-1 items-center justify-between gap-2 min-w-0">
              <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500 truncate">Барчаси</span>
              <span className="text-sm font-bold text-slate-900 tabular-nums">{clients.length}</span>
            </span>
          </button>
          {STATUS_ORDER.map((s) => {
            const c = STATUS_COLORS[s];
            const Icon = STATUS_ICONS[s];
            const count = statusCounts[s];
            const active = statusFilter === s;
            const muted = count === 0;
            return (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter((prev) => (prev === s ? null : s))}
                aria-pressed={active}
                className="group flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-left transition-all duration-150 hover:border-slate-300 hover:bg-slate-50"
                style={active ? { backgroundColor: c.soft, borderColor: 'transparent' } : undefined}
              >
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md"
                  style={{ backgroundColor: active ? '#FFFFFFB3' : c.soft }}
                >
                  <Icon className="h-3.5 w-3.5" style={{ color: c.hard }} />
                </span>
                <span className="flex flex-1 items-center justify-between gap-2 min-w-0">
                  <span className="text-[11px] font-medium uppercase tracking-wide truncate" style={{ color: c.hard }}>
                    {STATUS_LABELS[s]}
                  </span>
                  <span className="text-sm font-bold tabular-nums" style={{ color: muted ? '#94A3B8' : c.hard }}>
                    {count}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {viewMode === 'table' && isSales && (
        <QueryState
          isLoading={isLoading}
          isError={isError}
          error={error}
          onRetry={refetch}
          isEmpty={!clients?.length}
          emptyIcon={Users}
          emptyTitle="Мижозлар топилмади"
        >
          {!sortedRows.length && statusFilter ? (
            <EmptyState
              icon={Users}
              title={`«${STATUS_LABELS[statusFilter] || ''}» ҳолатида мижоз йўқ`}
              action={<Button size="sm" variant="secondary" onClick={() => setStatusFilter(null)}>Барчасини кўрсатиш</Button>}
            />
          ) : tableContent}
        </QueryState>
      )}

      {viewMode === 'table' && !isSales && (
        isLoading ? <LoadingOverlay />
          : !clients?.length ? (
            <EmptyState icon={Users} title="Мижозлар топилмади" action={<Button size="sm" onClick={openCreate}>Қўшиш</Button>} />
          ) : tableContent
      )}

      {isSales && viewMode === 'kanban' && isError && (
        <QueryState isLoading={false} isError isEmpty={false} error={error} onRetry={refetch} />
      )}

      <Modal
        isOpen={showModal}
        onClose={closeModal}
        title={editingClient ? 'Мижозни таҳрирлаш' : 'Янги мижоз'}
        footer={<><Button variant="secondary" onClick={closeModal}>Бекор</Button><Button loading={isSubmitting} onClick={onSubmit}>Сақлаш</Button></>}
      >
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">Исм *</label>
            <input {...register('firstName')} className={`input ${errors.firstName ? 'border-red-400' : ''}`} placeholder="Жасур" />
            {errors.firstName && <p className="form-error">{errors.firstName.message}</p>}
          </div>
          <div>
            <label className="label">Фамилия *</label>
            <input {...register('lastName')} className={`input ${errors.lastName ? 'border-red-400' : ''}`} placeholder="Каримов" />
            {errors.lastName && <p className="form-error">{errors.lastName.message}</p>}
          </div>
          <div>
            <label className="label">Телефон *</label>
            <input {...register('phone')} className={`input ${errors.phone ? 'border-red-400' : ''}`} placeholder="+998901234567" />
            {errors.phone && <p className="form-error">{errors.phone.message}</p>}
          </div>
          <div>
            <label className="label">Email</label>
            <input {...register('email')} type="email" className={`input ${errors.email ? 'border-red-400' : ''}`} placeholder="jasur@mail.com" />
            {errors.email && <p className="form-error">{errors.email.message}</p>}
          </div>
          <div>
            <label className="label">Компания</label>
            <input {...register('company')} className="input" placeholder="ABC Компанияси" />
          </div>
          <div>
            <label className="label">Манба</label>
            <select {...register('source')} className="input">
              {SOURCES.map((s) => <option key={s} value={s}>{SOURCE_LABELS[s]}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Ҳолат</label>
            <select {...register('status')} className="input" disabled={!!editingClient && Number(editingClient.purchasedApartments || 0) > 0 && !isAdmin}>
              {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Бюджет (сўм)</label>
            <SumInput
              value={watch('budget') ?? ''}
              onChange={(raw) => setValue('budget', raw === '' ? undefined : raw, { shouldValidate: true })}
              placeholder="500 000 000"
              className="input"
            />
          </div>
          <div className="col-span-2">
            <label className="label">Манзил</label>
            <input {...register('address')} className="input" placeholder="Тошкент" />
          </div>
          <div className="col-span-2">
            <label className="label">Изоҳ</label>
            <textarea {...register('notes')} rows={3} className="input" placeholder="Мижоз ҳақида қўшимча маълумот..." />
          </div>
        </div>
      </Modal>
    </PageWrapper>
  );
}
