import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Plus, ClipboardCheck, CheckCircle, AlertTriangle, ChevronDown, ChevronUp, Search } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { PageSkeleton, TableCardSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { formatDate, formatCurrency, formatNumber } from '../../utils/format';
import { omitEmptyObjectIds } from '../../utils/objectIds';
import { useNotify } from '../../hooks/useNotify';
import { useAuthStore } from '../../store/authStore';
import { useConfirm } from '../../hooks/useConfirm';

const STATUS_LABELS = {
  draft: { label: 'Қоралама', cls: 'badge-gray' },
  in_progress: { label: 'Жараёнда', cls: 'badge-blue' },
  completed: { label: 'Якунланган', cls: 'badge-green' },
};

export default function Inventory() {
  const qc = useQueryClient();
  const notify = useNotify();
  const confirm = useConfirm();
  const { hasRole } = useAuthStore();
  const canManage = hasRole('admin', 'super_admin', 'storekeeper');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [editingInventory, setEditingInventory] = useState(null);
  const [actualCounts, setActualCounts] = useState({});
  const [itemSearch, setItemSearch] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['inventory'],
    queryFn: () => api.get('/inventory?limit=30'),
    select: r => r.data,
  });

  const { data: refData } = useQuery({
    queryKey: ['warehouse-reference-data'],
    queryFn: () => api.get('/warehouses/reference-data'),
    select: r => r.data,
  });

  const { data: users } = useQuery({
    queryKey: ['users-list'],
    queryFn: () => api.get('/users?limit=100'),
    select: r => r.data,
  });

  const { data: expandedDoc, isLoading: docLoading } = useQuery({
    queryKey: ['inventory-detail', expandedId],
    queryFn: () => api.get(`/inventory/${expandedId}`),
    select: r => r.data,
    enabled: !!expandedId,
  });

  const warehouses = refData?.warehouses || [];

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({
    defaultValues: {
      warehouseId: '',
      periodStart: '',
      periodEnd: new Date().toISOString().slice(0, 10),
      responsibleId: '',
      notes: '',
    },
  });

  const createMut = useMutation({
    mutationFn: payload => api.post('/inventory', payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['inventory'] });
      notify.success('Инвентаризация яратилди');
      setShowCreateModal(false);
      reset();
    },
    onError: e => notify.error(e.message || 'Яратишда хато юз берди'),
  });

  const saveCounts = useMutation({
    mutationFn: ({ id, items }) => api.put(`/inventory/${id}`, { items }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['inventory-detail', expandedId] });
      notify.success('Маълумотлар сақланди');
    },
    onError: e => notify.error(e.message || 'Сақлашда хато юз берди'),
  });

  const completeMut = useMutation({
    mutationFn: id => api.post(`/inventory/${id}/complete`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['inventory'] });
      qc.invalidateQueries({ queryKey: ['inventory-detail', expandedId] });
      qc.invalidateQueries({ queryKey: ['warehouse-stock'] });
      qc.invalidateQueries({ queryKey: ['wh-stock'] });
      qc.invalidateQueries({ queryKey: ['materials'] });
      notify.success('Инвентаризация якунланди — қолдиқ янгиланди');
    },
    onError: e => notify.error(e.message || 'Хато юз берди'),
  });

  const onSubmit = handleSubmit(data => {
    if (!data.periodStart) { notify.error('Давр бошланишини кўрсатинг'); return; }
    const payload = omitEmptyObjectIds(data, ['responsibleId']);
    createMut.mutate(payload);
  });

  const toggleExpand = (id) => {
    setExpandedId(prev => prev === id ? null : id);
    setActualCounts({});
    setItemSearch('');
  };

  const handleActualChange = (itemId, value) => {
    setActualCounts(prev => ({ ...prev, [itemId]: value }));
  };

  const handleSaveCounts = () => {
    if (!expandedDoc) return;
    const items = expandedDoc.items.map(item => ({
      _id: item._id,
      actualStock: actualCounts[item._id] !== undefined
        ? parseFloat(actualCounts[item._id])
        : item.actualStock,
    }));
    saveCounts.mutate({ id: expandedId, items });
  };

  const getActualValue = (item) => {
    if (actualCounts[item._id] !== undefined) return actualCounts[item._id];
    if (item.actualStock != null) return item.actualStock;
    return '';
  };

  const totalItems = expandedDoc?.items?.length || 0;
  const filledItems = expandedDoc?.items?.filter(i => i.actualStock != null).length || 0;
  const differences = expandedDoc?.items?.filter(i => i.actualStock != null && i.difference !== 0) || [];
  const totalDiffValue = differences.reduce((sum, i) => sum + i.difference * i.unitCost, 0);

  const itemQuery = itemSearch.trim().toLowerCase();
  const visibleItems = !expandedDoc?.items
    ? []
    : (!itemQuery
      ? expandedDoc.items
      : expandedDoc.items.filter((item) => {
        const name = String(item.name || item.materialId?.name || '').toLowerCase();
        const brand = String(item.brand || item.materialId?.brand || '').toLowerCase();
        return name.includes(itemQuery) || brand.includes(itemQuery);
      }));

  return (
    <PageWrapper
      title="Инвентаризация"
      subtitle="Омбордаги фактик қолдиқларни текшириш"
      actions={canManage ? <Button icon={<Plus size={15} />} onClick={() => setShowCreateModal(true)}>Яратиш</Button> : null}
    >
      {isLoading ? <PageSkeleton filters={false} body="expandable" rows={6} /> : !data?.length ? (
        <EmptyState
          icon={ClipboardCheck}
          title="Инвентаризациялар топилмади"
        />
      ) : (
        <div className="space-y-3">
          {data.map(inv => {
            const st = STATUS_LABELS[inv.status] || { label: inv.status, cls: 'badge-gray' };
            const isExpanded = expandedId === inv._id;
            return (
              <div key={inv._id} className="card">
                <div
                  className="p-4 cursor-pointer hover:bg-slate-50 rounded-xl transition-colors"
                  onClick={() => toggleExpand(inv._id)}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center shrink-0">
                        <ClipboardCheck size={18} className="text-emerald-600" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-slate-900 font-mono">{inv.number}</p>
                          <span className={`badge ${st.cls}`}>{st.label}</span>
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1">
                          <span className="text-xs text-slate-500">{inv.warehouseId?.name || '—'}</span>
                          <span className="text-xs text-slate-400">
                            {formatDate(inv.periodStart)} — {formatDate(inv.periodEnd)}
                          </span>
                          {inv.responsibleId && (
                            <span className="text-xs text-slate-400">
                              {inv.responsibleId.firstName} {inv.responsibleId.lastName}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 mt-1">{inv.items?.length || 0} позиция</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {canManage && isExpanded && inv.status !== 'completed' && (
                        <Button
                          size="sm"
                          icon={<CheckCircle size={13} />}
                          onClick={async e => { e.stopPropagation(); const ok = await confirm({ title: 'Инвентаризацияни якунлаш', message: 'Фарқлар омбор қолдиғига қўлланади (корректировка). Кейин ўзгартириш мумкин бўлмайди.', confirmText: 'Ҳа, якунлаш', variant: 'warning' }); if (ok) completeMut.mutate(inv._id); }}
                          loading={completeMut.isPending}
                        >
                          Якунлаш
                        </Button>
                      )}
                      {isExpanded ? <ChevronUp size={16} className="text-slate-400" /> : <ChevronDown size={16} className="text-slate-400" />}
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-slate-100 p-4">
                    {docLoading ? <TableCardSkeleton rows={6} cols={6} /> : expandedDoc ? (
                      <>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                          <div className="bg-slate-50 rounded-xl p-3">
                            <p className="text-[11px] uppercase tracking-wide text-slate-500">Позициялар</p>
                            <p className="text-sm font-bold text-slate-800 mt-1">{totalItems}</p>
                          </div>
                          <div className="bg-blue-50 rounded-xl p-3">
                            <p className="text-[11px] uppercase tracking-wide text-blue-600">Тўлдирилган</p>
                            <p className="text-sm font-bold text-blue-700 mt-1">{filledItems} / {totalItems}</p>
                          </div>
                          <div className="bg-amber-50 rounded-xl p-3">
                            <p className="text-[11px] uppercase tracking-wide text-amber-600">Тафовутлар</p>
                            <p className="text-sm font-bold text-amber-700 mt-1">{differences.length}</p>
                          </div>
                          <div className={`rounded-xl p-3 ${totalDiffValue < 0 ? 'bg-red-50' : 'bg-emerald-50'}`}>
                            <p className={`text-[11px] uppercase tracking-wide ${totalDiffValue < 0 ? 'text-red-600' : 'text-emerald-600'}`}>Фарқ</p>
                            <p className={`text-sm font-bold mt-1 ${totalDiffValue < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                              {formatCurrency(totalDiffValue)}
                            </p>
                          </div>
                        </div>

                        <div className="relative mb-3">
                          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                          <input
                            type="search"
                            value={itemSearch}
                            onChange={(e) => setItemSearch(e.target.value)}
                            placeholder="Қидириш — номи ёки марка"
                            className="input pl-9 text-sm"
                          />
                        </div>
                        {itemQuery && (
                          <p className="text-[11px] text-slate-400 mb-2">
                            {visibleItems.length} / {totalItems} позиция
                          </p>
                        )}

                        <div className="overflow-x-auto">
                          <table className="table text-xs">
                            <thead>
                              <tr>
                                <th>Материал</th>
                                <th>Бошл. қолдиқ</th>
                                <th>Кирим</th>
                                <th>Чиқим</th>
                                <th>Ҳисоб. қолдиқ</th>
                                <th>Факт. қолдиқ</th>
                                <th>Фарқ</th>
                                <th>Қиймат</th>
                              </tr>
                            </thead>
                            <tbody>
                              {visibleItems.map(item => {
                                const actual = parseFloat(getActualValue(item));
                                const diff = !isNaN(actual) ? actual - item.expectedStock : (item.actualStock != null ? item.difference : null);
                                const hasDiff = diff !== null && diff !== 0;
                                return (
                                  <tr key={item._id}>
                                    <td>
                                      <p className="font-medium text-slate-800">{item.name}</p>
                                      {(item.brand || item.materialId?.brand) ? (
                                        <p className="text-slate-400">{item.brand || item.materialId.brand}</p>
                                      ) : null}
                                      <p className="text-slate-400">{item.category} • {item.unit}</p>
                                    </td>
                                    <td>{formatNumber(item.openingStock)}</td>
                                    <td className="text-emerald-600">{formatNumber(item.received)}</td>
                                    <td className="text-red-500">{formatNumber(item.issued)}</td>
                                    <td className="font-semibold">{formatNumber(item.expectedStock)}</td>
                                    <td>
                                      {expandedDoc.status !== 'completed' ? (
                                        <input
                                          type="number"
                                          min="0"
                                          step="0.001"
                                          value={getActualValue(item)}
                                          onChange={e => handleActualChange(item._id, e.target.value)}
                                          className="input w-24 text-sm py-1"
                                          placeholder="—"
                                        />
                                      ) : (
                                        <span className={hasDiff ? (diff > 0 ? 'text-emerald-600 font-semibold' : 'text-red-600 font-semibold') : ''}>
                                          {item.actualStock != null ? formatNumber(item.actualStock) : '—'}
                                        </span>
                                      )}
                                    </td>
                                    <td>
                                      {diff !== null ? (
                                        <span className={`flex items-center gap-1 font-semibold ${diff > 0 ? 'text-emerald-600' : diff < 0 ? 'text-red-600' : 'text-slate-400'}`}>
                                          {hasDiff && <AlertTriangle size={11} />}
                                          {diff > 0 ? '+' : ''}{formatNumber(diff)}
                                        </span>
                                      ) : '—'}
                                    </td>
                                    <td>{item.actualStock != null ? formatCurrency(item.actualStock * item.unitCost) : '—'}</td>
                                  </tr>
                                );
                              })}
                              {itemQuery && visibleItems.length === 0 && (
                                <tr>
                                  <td colSpan={8} className="py-8 text-center text-slate-400">Қидирув бўйича позиция топилмади</td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>

                        {expandedDoc.status !== 'completed' && canManage && (
                          <div className="flex justify-end mt-4">
                            <Button
                              icon={<CheckCircle size={14} />}
                              onClick={handleSaveCounts}
                              loading={saveCounts.isPending}
                            >
                              Фактик қолдиқларни сақлаш
                            </Button>
                          </div>
                        )}
                      </>
                    ) : null}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Янги инвентаризация"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setShowCreateModal(false)}>Бекор қилиш</Button>
            <Button loading={isSubmitting || createMut.isPending} onClick={onSubmit}>Яратиш</Button>
          </>
        )}
      >
        <div className="space-y-4">
          <div>
            <label className="label">Омбор *</label>
            <select {...register('warehouseId', { required: 'Омборни танланг' })} className={`input ${errors.warehouseId ? 'border-red-400' : ''}`}>
              <option value="">Омборни танланг</option>
              {warehouses.map(w => <option key={w._id} value={w._id}>{w.name}</option>)}
            </select>
            {errors.warehouseId && <p className="form-error">{errors.warehouseId.message}</p>}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Давр бошланиши *</label>
              <input {...register('periodStart', { required: 'Мажбурий майдон' })} type="date" className={`input ${errors.periodStart ? 'border-red-400' : ''}`} />
              {errors.periodStart && <p className="form-error">{errors.periodStart.message}</p>}
            </div>
            <div>
              <label className="label">Давр тугаши *</label>
              <input {...register('periodEnd', { required: 'Мажбурий майдон' })} type="date" className={`input ${errors.periodEnd ? 'border-red-400' : ''}`} />
              {errors.periodEnd && <p className="form-error">{errors.periodEnd.message}</p>}
            </div>
          </div>
          <div>
            <label className="label">Масъул шахс</label>
            <select {...register('responsibleId')} className="input">
              <option value="">Кўрсатилмаган</option>
              {(users || []).map(u => (
                <option key={u._id} value={u._id}>{u.firstName} {u.lastName} ({u.role})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Изоҳ</label>
            <textarea {...register('notes')} className="input" rows={2} />
          </div>
          <div className="bg-blue-50 rounded-xl p-3 text-xs text-blue-700">
            Тизим танланган давр учун кирим ва чиқимни автоматик ҳисоблайди ва санаш учун позициялар рўйхатини яратади.
          </div>
        </div>
      </Modal>
    </PageWrapper>
  );
}
