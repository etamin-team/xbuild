import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  History, Package, Wrench, Search, Filter, Building2, User, Calendar,
  CheckCircle2, XCircle, ArrowRight, Inbox, Undo2, Clock,
} from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { LoadingOverlay } from '../../components/common/Spinner';
import { EmptyState } from '../../components/common/EmptyState';
import { cn } from '../../utils/cn';
import { formatDateTime, formatDate } from '../../utils/format';

const STATUS_CONFIG = {
  active:     { label: 'Фаол',         color: 'bg-amber-50 text-amber-700 border-amber-200', icon: Clock },
  closed:     { label: 'Ёпилган',     color: 'bg-slate-100 text-slate-600 border-slate-200', icon: XCircle },
};
const REASON_CONFIG = {
  transferred: { label: 'Блокка ўтказилди', color: 'bg-emerald-50 text-emerald-700' },
  returned:    { label: 'Омборга қайтарилди', color: 'bg-blue-50 text-blue-700' },
};

export default function CustodyOperationsPage() {
  // Filters
  const [statusFilter, setStatusFilter]   = useState('all');   // all | active | closed
  const [itemTypeFilter, setItemType]     = useState('all');   // all | material | equipment
  const [search, setSearch]               = useState('');

  // Query — always fetch closed+active by passing status=all (backend understands)
  const { data: records = [], isLoading, refetch } = useQuery({
    queryKey: ['custody-history', statusFilter, itemTypeFilter],
    queryFn: () => {
      const params = new URLSearchParams();
      if (statusFilter !== 'all')    params.append('status', statusFilter);
      if (itemTypeFilter !== 'all')  params.append('itemType', itemTypeFilter);
      params.append('limit', '500');
      return api.get(`/custody?${params.toString()}`);
    },
    select: (r) => r?.data || [],
  });

  // Client-side search across item name, usta, issued-by
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return records;
    return records.filter((r) => {
      const item  = r.materialSnapshot?.name || r.equipmentSnapshot?.name || '';
      const usta  = r.issuedTo ? `${r.issuedTo.firstName} ${r.issuedTo.lastName}` : '';
      const by    = r.issuedBy ? `${r.issuedBy.firstName} ${r.issuedBy.lastName}` : '';
      const block = r.transferredToBlock?.name || '';
      return [item, usta, by, block, r.itemType].some((s) => String(s).toLowerCase().includes(q));
    });
  }, [records, search]);

  // Stats
  const stats = useMemo(() => {
    return {
      total:      records.length,
      active:     records.filter((r) => r.status === 'active').length,
      transferred: records.filter((r) => r.closedReason === 'transferred').length,
      returned:   records.filter((r) => r.closedReason === 'returned').length,
    };
  }, [records]);

  return (
    <PageWrapper
      title="Омбор тарихи"
      subtitle="Усталарга чиқарилган ва қайтарилган материал/ускуналар ҳисоботи"
      actions={
        <button
          onClick={refetch}
          className="px-3 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100"
        >
          Янгилаш
        </button>
      }
    >
      {/* Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        <StatCard icon={History}     label="Жами ёзув"   value={stats.total}        tone="slate" />
        <StatCard icon={Clock}        label="Фаол"        value={stats.active}       tone="amber" />
        <StatCard icon={ArrowRight}  label="Блокка"      value={stats.transferred}  tone="emerald" />
        <StatCard icon={Undo2}        label="Қайтарилган" value={stats.returned}     tone="blue" />
      </div>

      {/* Filters */}
      <div className="card p-3 mb-4 flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Излаш: уста, материал, блок..."
            className="input pl-9 w-full"
          />
        </div>
        <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { v: 'all',     l: 'Ҳаммаси' },
            { v: 'active',  l: 'Фаол' },
            { v: 'closed',  l: 'Ёпилган' },
          ].map((s) => (
            <button
              key={s.v}
              onClick={() => setStatusFilter(s.v)}
              className={cn(
                'px-3 py-1.5 rounded-md text-xs font-medium transition-colors',
                statusFilter === s.v
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700',
              )}
            >
              {s.l}
            </button>
          ))}
        </div>
        <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { v: 'all',       l: 'Ҳаммаси' },
            { v: 'material',  l: 'Материал' },
            { v: 'equipment', l: 'Ускуна' },
          ].map((s) => (
            <button
              key={s.v}
              onClick={() => setItemType(s.v)}
              className={cn(
                'px-3 py-1.5 rounded-md text-xs font-medium transition-colors inline-flex items-center gap-1',
                itemTypeFilter === s.v
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700',
              )}
            >
              {s.v === 'material'  && <Package size={12} />}
              {s.v === 'equipment' && <Wrench size={12} />}
              {s.l}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      {isLoading ? (
        <LoadingOverlay />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={records.length === 0 ? 'Тарих бўш' : 'Мос ёзув топилмади'}
          description={records.length === 0
            ? 'Ҳеч қандай чиқариш ёки қайтариш амалга оширилмаган'
            : 'Қидирув ёки фильтрни ўзгартириб кўринг'}
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-200 bg-slate-50/60">
                  <th className="px-4 py-3">Сана</th>
                  <th className="px-4 py-3">Тур</th>
                  <th className="px-4 py-3">Материал / Ускуна</th>
                  <th className="px-4 py-3 text-right">Миқдор</th>
                  <th className="px-4 py-3">Уста</th>
                  <th className="px-4 py-3">Чиқарди</th>
                  <th className="px-4 py-3">Ҳолат</th>
                  <th className="px-4 py-3">Блок</th>
                  <th className="px-4 py-3">Изоҳ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => {
                  const item = r.materialSnapshot?.name || r.equipmentSnapshot?.name || '—';
                  const itemSubtitle = [
                    r.materialSnapshot?.brand,
                    r.materialSnapshot?.manufacturer,
                    r.equipmentSnapshot?.brand,
                    r.equipmentSnapshot?.model,
                    r.equipmentSnapshot?.plateNumber,
                  ].filter(Boolean).join(' · ');
                  const isMaterial = r.itemType === 'material';
                  const ItemIcon = isMaterial ? Package : Wrench;
                  const sCfg = STATUS_CONFIG[r.status] || STATUS_CONFIG.closed;
                  const rCfg = r.closedReason ? REASON_CONFIG[r.closedReason] : null;
                  return (
                    <tr key={r._id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                        <div className="flex flex-col">
                          <span className="font-medium">{formatDate(r.issuedAt)}</span>
                          {r.closedAt && (
                            <span className="text-[10px] text-slate-400">ёпилди: {formatDate(r.closedAt)}</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={cn(
                          'inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase',
                          isMaterial ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-700',
                        )}>
                          <ItemIcon size={10} />
                          {r.itemType === 'material' ? 'мат' : 'уск'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900 truncate max-w-50">{item}</p>
                        {itemSubtitle && <p className="text-[10px] text-slate-400 truncate max-w-50">{itemSubtitle}</p>}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="font-bold text-slate-900">
                          {r.quantity} <span className="text-xs font-normal text-slate-500">{r.materialSnapshot?.unit || ''}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {r.issuedTo ? (
                          <div className="flex items-center gap-1.5">
                            <div className="w-6 h-6 rounded-full bg-indigo-100 flex items-center justify-center shrink-0">
                              <User size={11} className="text-indigo-600" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-slate-800 truncate">{r.issuedTo.firstName} {r.issuedTo.lastName}</p>
                              <p className="text-[10px] text-slate-400">{r.issuedTo.role}</p>
                            </div>
                          </div>
                        ) : <span className="text-slate-300">—</span>}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {r.issuedBy ? `${r.issuedBy.firstName} ${r.issuedBy.lastName}` : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border w-fit', sCfg.color)}>
                            {sCfg.label}
                          </span>
                          {rCfg && (
                            <span className={cn('inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium w-fit', rCfg.color)}>
                              {rCfg.label}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {r.transferredToBlock ? (
                          <div className="flex items-center gap-1 text-xs text-slate-700">
                            <Building2 size={11} className="text-slate-400" />
                            <span className="truncate max-w-30">{r.transferredToBlock.name}</span>
                          </div>
                        ) : <span className="text-slate-300 text-xs">—</span>}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 max-w-50 truncate" title={r.notes}>
                        {r.notes || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/40 text-xs text-slate-500 flex items-center justify-between">
            <span>Кўрсатилмоқда: <strong className="text-slate-700">{filtered.length}</strong> / {records.length}</span>
            <span>Энг олдинги 500 та ёзув</span>
          </div>
        </div>
      )}
    </PageWrapper>
  );
}

function StatCard({ icon: Icon, label, value, tone = 'slate' }) {
  const toneMap = {
    slate:   'bg-slate-50 border-slate-200 text-slate-700',
    amber:   'bg-amber-50 border-amber-200 text-amber-700',
    emerald: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    blue:    'bg-blue-50 border-blue-200 text-blue-700',
  };
  return (
    <div className={cn('rounded-xl border p-3 flex items-center gap-3', toneMap[tone])}>
      <div className="w-9 h-9 rounded-lg bg-white/70 flex items-center justify-center shrink-0">
        <Icon size={16} />
      </div>
      <div>
        <p className="text-[10px] uppercase tracking-wide opacity-70 font-semibold">{label}</p>
        <p className="text-lg font-bold leading-none mt-0.5">{value}</p>
      </div>
    </div>
  );
}

function Undo2StatCard(props) { return null; }
