import { useState, useMemo, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import {
  History, Package, Wrench, Search, Filter, Building2, User, Calendar,
  CheckCircle2, XCircle, ArrowRight, Inbox, Undo2, Clock, Download, FileSpreadsheet, X, ReceiptText,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Modal } from '../../components/common/Modal';
import { IssueReceiptModal } from '../../components/common/IssueReceiptModal';
import { Button } from '../../components/common/Button';
import { PageSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { cn } from '../../utils/cn';
import { formatDateTime, formatDate } from '../../utils/format';
import { floorLabel } from '../../components/common/qrLabel';

const STATUS_CONFIG = {
  active:     { label: 'Фаол',         color: 'bg-amber-50 text-amber-700 border-amber-200', icon: Clock },
  closed:     { label: 'Ёпилган',     color: 'bg-slate-100 text-slate-600 border-slate-200', icon: XCircle },
};
const REASON_CONFIG = {
  transferred: { label: 'Блокка ўтказилди', color: 'bg-emerald-50 text-emerald-700' },
  returned:    { label: 'Омборга қайтарилди', color: 'bg-blue-50 text-blue-700' },
};

const PAGE_SIZE = 50;

export default function CustodyOperationsPage() {
  // Filters (all applied server-side now)
  const [statusFilter, setStatusFilter]   = useState('all');   // all | active | closed
  const [itemTypeFilter, setItemType]     = useState('all');   // all | material | equipment
  const [blockFilter, setBlockFilter]     = useState('all');   // all | <blockId>
  const [search, setSearch]               = useState('');
  const [page, setPage]                   = useState(1);
  const [showExport, setShowExport]       = useState(false);
  const [receiptRecord, setReceiptRecord] = useState(null);

  // Debounce the search box so we don't fire a request per keystroke.
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  // Any filter change resets to the first page.
  useEffect(() => { setPage(1); }, [statusFilter, itemTypeFilter, blockFilter, debouncedSearch]);

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['custody-history', statusFilter, itemTypeFilter, blockFilter, debouncedSearch, page],
    queryFn: () => {
      const params = new URLSearchParams();
      if (statusFilter !== 'all')   params.append('status', statusFilter);
      if (itemTypeFilter !== 'all') params.append('itemType', itemTypeFilter);
      if (blockFilter !== 'all')    params.append('blockId', blockFilter);
      if (debouncedSearch.trim())   params.append('search', debouncedSearch.trim());
      params.append('page', String(page));
      params.append('limit', String(PAGE_SIZE));
      return api.get(`/custody?${params.toString()}`);
    },
    select: (r) => r?.data || {},
    placeholderData: (prev) => prev, // keep previous page visible while fetching
  });

  const items       = data?.items || [];
  const stats       = data?.stats || { total: 0, active: 0, transferred: 0, returned: 0 };
  const blockOptions = (data?.blocks || []).map((b) => ({ id: b.id, name: b.name }));
  const pagination  = data?.pagination || { total: 0, page: 1, pages: 1, limit: PAGE_SIZE };
  const anyFilter   = statusFilter !== 'all' || itemTypeFilter !== 'all' || blockFilter !== 'all' || !!debouncedSearch.trim();

  return (
    <PageWrapper
      title="Омбор тарихи"
      subtitle="Усталарга чиқарилган ва қайтарилган материал/ускуналар ҳисоботи"
      actions={
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            icon={<Download size={14} />}
            onClick={() => setShowExport(true)}
            disabled={stats.total === 0}
          >
            Экспорт
          </Button>
          <button
            onClick={refetch}
            className="px-3 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            Янгилаш
          </button>
        </div>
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
        {blockOptions.length > 0 && (
          <div className="relative sm:w-48">
            <Building2 size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <select
              value={blockFilter}
              onChange={(e) => setBlockFilter(e.target.value)}
              className="input pl-9 w-full"
            >
              <option value="all">Барча блоклар</option>
              {blockOptions.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Table */}
      {isLoading ? (
        <PageSkeleton stats={4} filters body="table" rows={6} cols={6} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={!anyFilter ? 'Тарих бўш' : 'Мос ёзув топилмади'}
          description={!anyFilter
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
                  <th className="px-4 py-3"><span className="sr-only">Квитанция</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((r) => {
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
                            {r.transferredToFloor !== null && r.transferredToFloor !== undefined && (
                              <span className="shrink-0 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-600 font-medium">
                                {r.transferredToFloorLabel || floorLabel(r.transferredToFloor)}
                              </span>
                            )}
                          </div>
                        ) : <span className="text-slate-300 text-xs">—</span>}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 max-w-50 truncate" title={r.notes}>
                        {r.notes || '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setReceiptRecord(r)}
                          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                          aria-label="Квитанцияни очиш"
                        >
                          <ReceiptText size={14} />
                          <span className="hidden lg:inline">Квитанция</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/40 text-xs text-slate-500 flex items-center justify-between gap-3">
            <span>
              {((pagination.page - 1) * pagination.limit) + 1}–{Math.min(pagination.page * pagination.limit, pagination.total)}
              {' / '}<strong className="text-slate-700">{pagination.total}</strong>
              {isFetching && <span className="ml-2 text-slate-400">янгиланмоқда…</span>}
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={pagination.page <= 1 || isFetching}
                className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50"
              >
                Олдинги
              </button>
              <span className="px-2 text-slate-500">{pagination.page} / {pagination.pages}</span>
              <button
                onClick={() => setPage((p) => Math.min(pagination.pages, p + 1))}
                disabled={pagination.page >= pagination.pages || isFetching}
                className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50"
              >
                Кейинги
              </button>
            </div>
          </div>
        </div>
      )}

      <ExportCustodyModal
        isOpen={showExport}
        onClose={() => setShowExport(false)}
      />
      <IssueReceiptModal
        isOpen={Boolean(receiptRecord)}
        onClose={() => setReceiptRecord(null)}
        batchCode={receiptRecord?.batchCode}
        record={receiptRecord}
      />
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

const REASONS = [
  { v: 'all',         l: 'Ҳаммаси' },
  { v: 'transferred', l: 'Блокка ўтказилди' },
  { v: 'returned',    l: 'Омборга қайтарилди' },
];

function ExportCustodyModal({ isOpen, onClose }) {
  // Fetch the COMPLETE dataset (not just the current page) so the export is never
  // truncated. Only runs while the modal is open.
  const { data: records = [], isLoading: recordsLoading } = useQuery({
    queryKey: ['custody-export'],
    queryFn: () => api.get('/custody?export=1'),
    select: (r) => r?.data?.items || [],
    enabled: isOpen,
  });

  // Build lists of unique ustas + blocks from the loaded records
  const ustaOptions = useMemo(() => {
    const map = new Map();
    records.forEach((r) => {
      if (r.issuedTo?._id) map.set(r.issuedTo._id, `${r.issuedTo.firstName} ${r.issuedTo.lastName}`);
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [records]);

  const blockOptions = useMemo(() => {
    const map = new Map();
    records.forEach((r) => {
      const b = r.transferredToBlock;
      if (b?._id) map.set(b._id, b.name || b.blockName);
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [records]);

  // Export filters
  const [dateFrom,    setDateFrom]    = useState('');
  const [dateTo,      setDateTo]      = useState('');
  const [ustaId,      setUstaId]      = useState('all');
  const [blockId,     setBlockId]     = useState('all');
  const [itemType,    setItemType]    = useState('all');
  const [status,      setStatus]      = useState('all');
  const [reason,      setReason]      = useState('all');

  const reset = () => {
    setDateFrom(''); setDateTo('');
    setUstaId('all'); setBlockId('all');
    setItemType('all'); setStatus('all'); setReason('all');
  };

  // Build the row that will be exported, applying all the modal filters
  const buildRows = () => {
    const fromTs = dateFrom ? new Date(dateFrom).setHours(0, 0, 0, 0) : null;
    const toTs   = dateTo   ? new Date(dateTo).setHours(23, 59, 59, 999) : null;

    return records.filter((r) => {
      const ts = new Date(r.issuedAt).getTime();
      if (fromTs && ts < fromTs) return false;
      if (toTs   && ts > toTs)   return false;
      if (ustaId  !== 'all' && r.issuedTo?._id !== ustaId)        return false;
      if (blockId !== 'all' && r.transferredToBlock?._id !== blockId) return false;
      if (itemType !== 'all' && r.itemType !== itemType)          return false;
      if (status   !== 'all' && r.status !== status)               return false;
      if (reason   !== 'all' && r.closedReason !== reason)         return false;
      return true;
    });
  };

  const handleExport = () => {
    const rows = buildRows();
    if (rows.length === 0) {
      toast.error('Экспорт учун ёзув топилмади');
      return;
    }

    // Build flat rows for the spreadsheet
    const data = rows.map((r) => {
      const isMat = r.itemType === 'material';
      const snap  = isMat ? r.materialSnapshot : r.equipmentSnapshot;
      return {
        'Сана':                r.issuedAt ? formatDate(r.issuedAt) : '',
        'Чиқариш вақти':       r.issuedAt ? new Date(r.issuedAt).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' }) : '',
        'Ёпилган сана':        r.closedAt ? formatDate(r.closedAt) : '',
        'Тур':                 isMat ? 'Материал' : 'Ускуна',
        'Ном':                 snap?.name || '',
        'Бренд / Ишлаб чиқарувчи': snap?.brand || '',
        'Модель / Катег.' :     snap?.model || snap?.manufacturer || snap?.category || '',
        'Давлат рақами':        snap?.plateNumber || '',
        'Миқдор':              r.quantity,
        'Бирлик':              snap?.unit || '',
        'Уста':                r.issuedTo ? `${r.issuedTo.firstName} ${r.issuedTo.lastName}` : '',
        'Уста роли':           r.issuedTo?.role || '',
        'Чиқарди (омборчи)':   r.issuedBy ? `${r.issuedBy.firstName} ${r.issuedBy.lastName}` : '',
        'Ҳолат':               r.status === 'active' ? 'Фаол' : 'Ёпилган',
        'Якунлаш сабаби':      r.closedReason === 'transferred' ? 'Блокка ўтказилди' : r.closedReason === 'returned' ? 'Қайтарилди' : r.closedReason === 'site_returned' ? 'Объектдан ортиқча' : '',
        'Блок':                r.transferredToBlock?.name || r.transferredToBlock?.blockName || '',
        'Блок QR':             r.transferredToBlock?.qrCode || '',
        'Қават':               r.transferredToFloorLabel || ((r.transferredToFloor !== null && r.transferredToFloor !== undefined) ? floorLabel(r.transferredToFloor) : ''),
        'Изоҳ':                r.notes || '',
      };
    });

    const ws = XLSX.utils.json_to_sheet(data);

    // Auto-fit column widths based on max content length per column
    const colWidths = Object.keys(data[0] || {}).map((key) => {
      const maxLen = Math.max(
        key.length,
        ...data.map((row) => String(row[key] || '').length),
      );
      return { wch: Math.min(Math.max(maxLen + 2, 10), 40) };
    });
    ws['!cols'] = colWidths;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Омбор тарихи');

    // Build a descriptive filename from the active filters
    const parts = ['custody'];
    if (dateFrom) parts.push(`from-${dateFrom}`);
    if (dateTo)   parts.push(`to-${dateTo}`);
    if (ustaId !== 'all') {
      const u = ustaOptions.find((o) => o.id === ustaId);
      if (u) parts.push(u.name.replace(/\s+/g, '_'));
    }
    if (itemType !== 'all') parts.push(itemType);
    if (status !== 'all')   parts.push(status);
    const stamp = new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', '-');
    const filename = `${parts.join('_')}_${stamp}.xlsx`.replace(/[\\/:*?"<>|]/g, '_');

    XLSX.writeFile(wb, filename);
    toast.success(`${rows.length} та ёзув экспорт қилинди`);
    onClose?.();
  };

  const previewCount = buildRows().length;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Экспорт: Excel" size="lg">
      <div className="space-y-4">
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 flex items-start gap-2">
          <FileSpreadsheet size={16} className="text-blue-600 mt-0.5 shrink-0" />
          <p className="text-xs text-blue-800">
            {recordsLoading
              ? 'Ёзувлар юкланмоқда…'
              : `Барча ёзувлар (${records.length} та) бўйича фильтрлаб экспорт қилинади.`}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Сана (дан)</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="input"
              max={dateTo || undefined}
            />
          </div>
          <div>
            <label className="label">Сана (гача)</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="input"
              min={dateFrom || undefined}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Уста</label>
            <select value={ustaId} onChange={(e) => setUstaId(e.target.value)} className="input">
              <option value="all">— Ҳаммаси —</option>
              {ustaOptions.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Блок</label>
            <select value={blockId} onChange={(e) => setBlockId(e.target.value)} className="input">
              <option value="all">— Ҳаммаси —</option>
              {blockOptions.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            {blockOptions.length === 0 && (
              <p className="text-[10px] text-slate-400 mt-1">Ҳозирча ёпилган блокли ёзув йўқ</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="label">Тур</label>
            <select value={itemType} onChange={(e) => setItemType(e.target.value)} className="input">
              <option value="all">Ҳаммаси</option>
              <option value="material">Материал</option>
              <option value="equipment">Ускуна</option>
            </select>
          </div>
          <div>
            <label className="label">Ҳолат</label>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="input">
              <option value="all">Ҳаммаси</option>
              <option value="active">Фаол</option>
              <option value="closed">Ёпилган</option>
            </select>
          </div>
          <div>
            <label className="label">Якунлаш сабаби</label>
            <select value={reason} onChange={(e) => setReason(e.target.value)} className="input">
              {REASONS.map((r) => <option key={r.v} value={r.v}>{r.l}</option>)}
            </select>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
          <div className="text-xs text-slate-600">
            Экспорт натижаси:{' '}
            <strong className={cn('text-sm', previewCount > 0 ? 'text-blue-700' : 'text-slate-400')}>
              {previewCount}
            </strong>{' '}
            та ёзув
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={reset}>Тозалаш</Button>
            <Button variant="secondary" onClick={onClose}>Бекор</Button>
            <Button
              icon={<Download size={14} />}
              onClick={handleExport}
              loading={recordsLoading}
              disabled={previewCount === 0 || recordsLoading}
            >
              Excel юклаш
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
