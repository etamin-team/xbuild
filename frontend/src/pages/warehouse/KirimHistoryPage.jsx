import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import {
  ArrowRight, Building2, Calendar, Download, FileSpreadsheet, History,
  Inbox, Package, Search, Undo2, User,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Modal } from '../../components/common/Modal';
import { Button } from '../../components/common/Button';
import { PageSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { cn } from '../../utils/cn';
import { formatCurrency, formatDate, formatDateTime, formatNumber } from '../../utils/format';
import { canViewProductPrices } from '../../utils/priceVisibility';
import { useAuthStore } from '../../store/authStore';

const PAGE_SIZES = [10, 25, 50];

const PERIODS = [
  { v: 'all', l: 'Ҳаммаси' },
  { v: 'today', l: 'Бугун' },
  { v: '2d', l: '2 кун' },
  { v: 'week', l: 'Ҳафта' },
  { v: '30d', l: '30 кун' },
];

const TYPE_CHIPS = [
  { v: 'all', l: 'Ҳаммаси' },
  { v: 'receipt', l: 'Таъминотчи' },
  { v: 'return', l: 'Қайтариш' },
  { v: 'transfer', l: 'Ўтказиш' },
];

const TYPE_CONFIG = {
  receipt:  { label: 'Таъминотчи', color: 'bg-emerald-50 text-emerald-700', icon: Package },
  return:   { label: 'Қайтариш',   color: 'bg-blue-50 text-blue-700', icon: Undo2 },
  transfer: { label: 'Ўтказиш',    color: 'bg-indigo-50 text-indigo-700', icon: ArrowRight },
};

function isoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function rangeForPeriod(period) {
  if (period === 'all') return { from: '', to: '' };
  const to = new Date();
  const from = new Date();
  if (period === 'today') from.setDate(from.getDate());
  else if (period === '2d') from.setDate(from.getDate() - 1);
  else if (period === 'week') from.setDate(from.getDate() - 6);
  else if (period === '30d') from.setDate(from.getDate() - 29);
  else return { from: '', to: '' };
  return { from: isoDate(from), to: isoDate(to) };
}

function destinationWarehouse(row) {
  if (row.type === 'transfer') return row.toWarehouseId?.name || '—';
  return row.warehouseId?.name || '—';
}

function sourceLabel(row) {
  if (row.type === 'receipt') return row.supplierName || row.supplierId?.name || '—';
  if (row.type === 'return') return 'Устадан қайтариш';
  if (row.type === 'transfer') {
    return row.warehouseId?.name ? `дан: ${row.warehouseId.name}` : 'Ўтказиш';
  }
  return '—';
}

export default function KirimHistoryPage() {
  const { hasRole } = useAuthStore();
  const canSeePrice = canViewProductPrices(hasRole);

  const [typeFilter, setTypeFilter] = useState('all');
  const [warehouseFilter, setWarehouseFilter] = useState('all');
  const [period, setPeriod] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [showExport, setShowExport] = useState(false);

  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => { setPage(1); }, [typeFilter, warehouseFilter, dateFrom, dateTo, debouncedSearch, pageSize]);

  const applyPeriod = (next) => {
    setPeriod(next);
    const range = rangeForPeriod(next);
    setDateFrom(range.from);
    setDateTo(range.to);
  };

  const onDateFrom = (value) => {
    setPeriod('custom');
    setDateFrom(value);
  };
  const onDateTo = (value) => {
    setPeriod('custom');
    setDateTo(value);
  };

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['kirim-history', typeFilter, warehouseFilter, dateFrom, dateTo, debouncedSearch, page, pageSize],
    queryFn: () => {
      const params = new URLSearchParams();
      if (typeFilter !== 'all') params.append('type', typeFilter);
      if (warehouseFilter !== 'all') params.append('warehouseId', warehouseFilter);
      if (dateFrom) params.append('dateFrom', dateFrom);
      if (dateTo) params.append('dateTo', dateTo);
      if (debouncedSearch.trim()) params.append('search', debouncedSearch.trim());
      params.append('page', String(page));
      params.append('limit', String(pageSize));
      return api.get(`/warehouses/receipts?${params.toString()}`);
    },
    select: (r) => r?.data || {},
    placeholderData: (prev) => prev,
  });

  const items = data?.items || [];
  const stats = data?.stats || { total: 0, receipts: 0, returns: 0, transfers: 0 };
  const warehouseOptions = data?.warehouses || [];
  const pagination = data?.pagination || { total: 0, page: 1, pages: 1, limit: pageSize };
  const anyFilter = typeFilter !== 'all'
    || warehouseFilter !== 'all'
    || !!dateFrom
    || !!dateTo
    || !!debouncedSearch.trim();

  return (
    <PageWrapper
      title="Кирим тарихи"
      subtitle="Омборга кирган материаллар — таъминотчи, қайтариш ва ўтказиш"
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
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        <StatCard icon={History} label="Жами ёзув" value={stats.total || 0} tone="slate" />
        <StatCard icon={Package} label="Таъминотчи" value={stats.receipts || 0} tone="emerald" />
        <StatCard icon={Undo2} label="Қайтариш" value={stats.returns || 0} tone="blue" />
        <StatCard icon={ArrowRight} label="Ўтказиш" value={stats.transfers || 0} tone="indigo" />
      </div>

      <div className="card p-3 mb-4 flex flex-col gap-2.5">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Излаш: материал, таъминотчи, омбор, счет..."
              className="input pl-9 w-full"
            />
          </div>
          {warehouseOptions.length > 0 && (
            <div className="relative sm:w-52">
              <Building2 size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <select
                value={warehouseFilter}
                onChange={(e) => setWarehouseFilter(e.target.value)}
                className="input pl-9 w-full"
              >
                <option value="all">Барча омборлар</option>
                {warehouseOptions.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="flex flex-col lg:flex-row gap-2.5 lg:items-center">
          <div className="flex gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {PERIODS.map((s) => (
              <button
                key={s.v}
                type="button"
                onClick={() => applyPeriod(s.v)}
                className={cn(
                  'px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap',
                  period === s.v
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700',
                )}
              >
                {s.l}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Calendar size={14} className="text-slate-400" />
            <label className="text-xs text-slate-500">Дан</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => onDateFrom(e.target.value)}
              className="input w-36 text-sm py-1.5"
              max={dateTo || undefined}
            />
            <label className="text-xs text-slate-500">Гача</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => onDateTo(e.target.value)}
              className="input w-36 text-sm py-1.5"
              min={dateFrom || undefined}
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center sm:justify-between">
          <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
            {TYPE_CHIPS.map((s) => (
              <button
                key={s.v}
                type="button"
                onClick={() => setTypeFilter(s.v)}
                className={cn(
                  'px-3 py-1.5 rounded-md text-xs font-medium transition-colors',
                  typeFilter === s.v
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700',
                )}
              >
                {s.l}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Саҳифада</span>
            <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
              {PAGE_SIZES.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setPageSize(n)}
                  className={cn(
                    'min-w-9 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors',
                    pageSize === n
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-500 hover:text-slate-700',
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {isLoading ? (
        <PageSkeleton stats={4} filters body="table" rows={6} cols={6} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={!anyFilter ? 'Кирим бўш' : 'Мос ёзув топилмади'}
          description={!anyFilter
            ? 'Ҳеч қандай кирим, қайтариш ёки ўтказиш амалга оширилмаган'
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
                  <th className="px-4 py-3">Материал</th>
                  <th className="px-4 py-3 text-right">Миқдор</th>
                  {canSeePrice && <th className="px-4 py-3 text-right">Бирлик нархи</th>}
                  {canSeePrice && <th className="px-4 py-3 text-right">Жами</th>}
                  <th className="px-4 py-3">Манба</th>
                  <th className="px-4 py-3">Омбор</th>
                  <th className="px-4 py-3">Ким</th>
                  <th className="px-4 py-3">Изоҳ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((row) => {
                  const tCfg = TYPE_CONFIG[row.type] || TYPE_CONFIG.receipt;
                  const TypeIcon = tCfg.icon;
                  const matName = row.materialSnapshot?.name || row.materialId?.name || '—';
                  const matUnit = row.materialSnapshot?.unit || row.materialId?.unit || '';
                  const matSub = [
                    row.invoiceNumber ? `№ ${row.invoiceNumber}` : null,
                    row.materialSnapshot?.brand || row.materialId?.brand,
                    row.materialSnapshot?.sku || row.materialId?.sku,
                  ].filter(Boolean).join(' · ');
                  const actor = [row.createdBy?.firstName, row.createdBy?.lastName].filter(Boolean).join(' ') || '—';
                  const cur = row.currency || 'UZS';
                  return (
                    <tr key={row._id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                        <span className="font-medium">{formatDate(row.createdAt)}</span>
                        <span className="block text-[10px] text-slate-400">
                          {new Date(row.createdAt).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={cn('inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold', tCfg.color)}>
                          <TypeIcon size={10} />
                          {tCfg.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900 truncate max-w-56">{matName}</p>
                        {matSub ? <p className="text-[10px] text-slate-400 truncate max-w-56">{matSub}</p> : null}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="font-bold text-slate-900">
                          {formatNumber(row.quantity)}{' '}
                          <span className="text-xs font-normal text-slate-500">{matUnit}</span>
                        </span>
                      </td>
                      {canSeePrice && (
                        <td className="px-4 py-3 text-right text-xs font-medium text-slate-700">
                          {formatCurrency(row.unitCost || 0, cur)}
                        </td>
                      )}
                      {canSeePrice && (
                        <td className="px-4 py-3 text-right text-xs font-semibold text-slate-900">
                          {formatCurrency(row.totalCost || 0, cur)}
                        </td>
                      )}
                      <td className="px-4 py-3 text-xs text-slate-600 max-w-40 truncate">{sourceLabel(row)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1 text-xs text-slate-700">
                          <Building2 size={11} className="text-slate-400 shrink-0" />
                          <span className="truncate max-w-32">{destinationWarehouse(row)}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <div className="w-6 h-6 rounded-full bg-indigo-100 flex items-center justify-center shrink-0">
                            <User size={11} className="text-indigo-600" />
                          </div>
                          <span className="text-xs font-medium text-slate-800 truncate max-w-28">{actor}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 max-w-40 truncate" title={row.notes || ''}>
                        {row.notes || '—'}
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

      <ExportKirimModal
        isOpen={showExport}
        onClose={() => setShowExport(false)}
        canSeePrice={canSeePrice}
        warehouses={warehouseOptions}
      />
    </PageWrapper>
  );
}

function StatCard({ icon: Icon, label, value, tone = 'slate' }) {
  const toneMap = {
    slate: 'bg-slate-50 border-slate-200 text-slate-700',
    emerald: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    blue: 'bg-blue-50 border-blue-200 text-blue-700',
    indigo: 'bg-indigo-50 border-indigo-200 text-indigo-700',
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

function ExportKirimModal({ isOpen, onClose, canSeePrice, warehouses }) {
  const { data: records = [], isLoading: recordsLoading } = useQuery({
    queryKey: ['kirim-export'],
    queryFn: () => api.get('/warehouses/receipts?export=1'),
    select: (r) => r?.data?.items || [],
    enabled: isOpen,
  });

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [warehouseId, setWarehouseId] = useState('all');
  const [type, setType] = useState('all');

  const reset = () => {
    setDateFrom(''); setDateTo('');
    setWarehouseId('all'); setType('all');
  };

  const filtered = useMemo(() => {
    const fromTs = dateFrom ? new Date(dateFrom).setHours(0, 0, 0, 0) : null;
    const toTs = dateTo ? new Date(dateTo).setHours(23, 59, 59, 999) : null;
    return records.filter((r) => {
      const ts = new Date(r.createdAt).getTime();
      if (fromTs && ts < fromTs) return false;
      if (toTs && ts > toTs) return false;
      if (type !== 'all' && r.type !== type) return false;
      if (warehouseId !== 'all') {
        const destId = r.type === 'transfer' ? r.toWarehouseId?._id : r.warehouseId?._id;
        if (String(destId) !== String(warehouseId)) return false;
      }
      return true;
    });
  }, [records, dateFrom, dateTo, warehouseId, type]);

  const handleExport = () => {
    if (filtered.length === 0) {
      toast.error('Экспорт учун ёзув топилмади');
      return;
    }
    const data = filtered.map((r) => {
      const cur = r.currency || 'UZS';
      const row = {
        'Сана': r.createdAt ? formatDateTime(r.createdAt) : '',
        'Тур': TYPE_CONFIG[r.type]?.label || r.type,
        'Материал': r.materialSnapshot?.name || r.materialId?.name || '',
        'SKU': r.materialSnapshot?.sku || r.materialId?.sku || '',
        'Миқдор': r.quantity,
        'Бирлик': r.materialSnapshot?.unit || r.materialId?.unit || '',
        'Манба': sourceLabel(r),
        'Омбор': destinationWarehouse(r),
        'Счет': r.invoiceNumber || '',
        'Ким': [r.createdBy?.firstName, r.createdBy?.lastName].filter(Boolean).join(' '),
        'Изоҳ': r.notes || '',
      };
      if (canSeePrice) {
        row['Валюта'] = cur;
        row['Бирлик нархи'] = r.unitCost || 0;
        row['Жами'] = r.totalCost || 0;
      }
      return row;
    });
    const ws = XLSX.utils.json_to_sheet(data);
    const colWidths = Object.keys(data[0] || {}).map((key) => {
      const maxLen = Math.max(key.length, ...data.map((row) => String(row[key] || '').length));
      return { wch: Math.min(Math.max(maxLen + 2, 10), 40) };
    });
    ws['!cols'] = colWidths;
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Кирим тарихи');
    const stamp = new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', '-');
    XLSX.writeFile(wb, `kirim_tarixi_${stamp}.xlsx`);
    toast.success(`${filtered.length} та ёзув экспорт қилинди`);
    onClose?.();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Экспорт: Excel" size="lg">
      <div className="space-y-4">
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 flex items-start gap-2">
          <FileSpreadsheet size={16} className="text-blue-600 mt-0.5 shrink-0" />
          <p className="text-xs text-blue-800">
            {recordsLoading
              ? 'Ёзувлар юкланмоқда…'
              : `Барча киримлар (${records.length} та) бўйича фильтрлаб экспорт қилинади.`}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Сана (дан)</label>
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="input" max={dateTo || undefined} />
          </div>
          <div>
            <label className="label">Сана (гача)</label>
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="input" min={dateFrom || undefined} />
          </div>
          <div>
            <label className="label">Омбор</label>
            <select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className="input">
              <option value="all">— Ҳаммаси —</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Тур</label>
            <select value={type} onChange={(e) => setType(e.target.value)} className="input">
              <option value="all">Ҳаммаси</option>
              <option value="receipt">Таъминотчи</option>
              <option value="return">Қайтариш</option>
              <option value="transfer">Ўтказиш</option>
            </select>
          </div>
        </div>
        <div className="flex items-center justify-between pt-2">
          <button type="button" onClick={reset} className="text-xs font-semibold text-slate-500 hover:text-slate-800">
            Тозалаш
          </button>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">{filtered.length} та ёзув</span>
            <Button variant="secondary" onClick={onClose}>Бекор қилиш</Button>
            <Button icon={<Download size={14} />} onClick={handleExport} disabled={recordsLoading || filtered.length === 0}>
              Юклаб олиш
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
