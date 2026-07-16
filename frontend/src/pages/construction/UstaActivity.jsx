import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';
import {
  HardHat, Package, Wrench, ScanLine, Undo2, Building2, Calendar, User,
  CheckCircle2, Clock, ChevronDown, ChevronRight, Search, Filter,
  TrendingUp, AlertCircle, Inbox, History,
  Download, FileSpreadsheet,
} from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { PageSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { Button } from '../../components/common/Button';
import { getInitials, formatDate, formatDateTime } from '../../utils/format';
import { floorLabel } from '../../components/common/qrLabel';
import { cn } from '../../utils/cn';
import { useAuthStore } from '../../store/authStore';
import { canViewProductPrices } from '../../utils/priceVisibility';

const STATUS_CONFIG = {
  active:     { label: 'Фаол',         color: 'bg-amber-50 text-amber-700 border-amber-200',   icon: Clock },
  closed:     { label: 'Ёпилган',     color: 'bg-slate-100 text-slate-600 border-slate-200',   icon: CheckCircle2 },
};
const REASON_CONFIG = {
  transferred: { label: 'Блокка ўтказилди', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  returned:    { label: 'Омборга қайтарилди', color: 'bg-blue-50 text-blue-700 border-blue-200' },
};

export default function UstaActivity() {
  const hasRole = useAuthStore((s) => s.hasRole);
  const canSeePrice = canViewProductPrices(hasRole);

  // ── Fetch all the data we need in parallel ─────────────────────
  const { data: ustases = [], isLoading: ustasLoading } = useQuery({
    queryKey: ['ustas-list'],
    queryFn: () => api.get('/users?onlyUstas=true&limit=200'),
    select: (r) => r?.data?.data || r?.data || [],
  });

  // Fetch BOTH active + closed in one call.
  // GET /custody returns a paginated envelope: { items, stats, blocks, pagination }.
  const { data: allCustody = [], isLoading: custodyLoading } = useQuery({
    queryKey: ['custody-all-for-activity'],
    queryFn: () => api.get('/custody?status=all&limit=2000'),
    select: (r) => {
      const d = r?.data;
      if (Array.isArray(d)) return d;
      return Array.isArray(d?.items) ? d.items : [];
    },
  });

  // ── Filter state ──────────────────────────────────────────────
  const [search,       setSearch]       = useState('');
  const [ustaId,       setUstaId]       = useState('all');
  const [blockId,      setBlockId]      = useState('all');
  const [itemType,     setItemType]     = useState('all');
  const [dateFrom,     setDateFrom]     = useState('');
  const [dateTo,       setDateTo]       = useState('');
  const [expandedId,   setExpandedId]   = useState(null);

  // Build a ustaId → records map for fast lookup
  const recordsByUsta = useMemo(() => {
    const map = new Map();
    allCustody.forEach((r) => {
      const uid = r.issuedTo?._id;
      if (!uid) return;
      if (!map.has(uid)) map.set(uid, []);
      map.get(uid).push(r);
    });
    return map;
  }, [allCustody]);

  // Build a blockId → records map for the "by-block" filter
  const recordsByBlock = useMemo(() => {
    const map = new Map();
    allCustody.forEach((r) => {
      const bid = r.transferredToBlock?._id;
      if (!bid) return;
      if (!map.has(bid)) map.set(bid, []);
      map.get(bid).push(r);
    });
    return map;
  }, [allCustody]);

  // Filter the records based on the active filters
  const filteredRecords = useMemo(() => {
    const fromTs = dateFrom ? new Date(dateFrom).setHours(0, 0, 0, 0) : null;
    const toTs   = dateTo   ? new Date(dateTo).setHours(23, 59, 59, 999) : null;
    return allCustody.filter((r) => {
      if (ustaId  !== 'all' && r.issuedTo?._id !== ustaId)   return false;
      if (blockId !== 'all' && r.transferredToBlock?._id !== blockId) return false;
      if (itemType !== 'all' && r.itemType !== itemType) return false;
      const ts = new Date(r.issuedAt).getTime();
      if (fromTs && ts < fromTs) return false;
      if (toTs   && ts > toTs)   return false;
      return true;
    });
  }, [allCustody, ustaId, blockId, itemType, dateFrom, dateTo]);

  // Group filtered records back by usta (so the usta card only shows what matches the filter)
  const visibleUstaIds = useMemo(() => {
    const ids = new Set(filteredRecords.map((r) => r.issuedTo?._id).filter(Boolean));
    return Array.from(ids);
  }, [filteredRecords]);

  // Build per-usta summary for the cards
  const summaries = useMemo(() => {
    return visibleUstaIds.map((uid) => {
      const usta = ustases.find((u) => u._id === uid);
      const all   = recordsByUsta.get(uid) || [];
      const active   = filteredRecords.filter((r) => r.issuedTo?._id === uid && r.status === 'active');
      const closed   = filteredRecords.filter((r) => r.issuedTo?._id === uid && r.status === 'closed');
      const transferred = closed.filter((r) => r.closedReason === 'transferred');
      const returned    = closed.filter((r) => r.closedReason === 'returned');

      // Distinct block names
      const blockNames = Array.from(new Set(
        all.map((r) => r.transferredToBlock?.name).filter(Boolean)
      ));

      // Active count by type
      const activeMats   = active.filter((r) => r.itemType === 'material').length;
      const activeEquip  = active.filter((r) => r.itemType === 'equipment').length;

      // Stuck items (active > 3 days)
      const now = Date.now();
      const stuckThreshold = 3 * 86_400_000;
      const stuck = active.filter((r) => now - new Date(r.issuedAt).getTime() > stuckThreshold);

      return {
        usta, uid,
        activeCount:    active.length,
        activeMats, activeEquip,
        transferredCount: transferred.length,
        returnedCount:    returned.length,
        active, closed,
        blockNames,
        stuckCount: stuck.length,
      };
    });
  }, [visibleUstaIds, filteredRecords, recordsByUsta, ustases]);

  // Filter the usta list by search
  const searchedSummaries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return summaries;
    return summaries.filter((s) => {
      const name = s.usta ? `${s.usta.firstName} ${s.usta.lastName}` : '';
      return [name, s.usta?.email].some((x) => String(x).toLowerCase().includes(q));
    });
  }, [summaries, search]);

  // Global KPIs (across ALL records, not filtered)
  const globalKpis = useMemo(() => {
    const now = Date.now();
    const monthAgo = now - 30 * 86_400_000;
    return {
      totalUstas: ustases.length,
      totalActive: allCustody.filter((r) => r.status === 'active').length,
      transferredThisMonth: allCustody.filter((r) => r.status === 'closed' && r.closedReason === 'transferred' && new Date(r.closedAt).getTime() > monthAgo).length,
      returnedThisMonth: allCustody.filter((r) => r.status === 'closed' && r.closedReason === 'returned' && new Date(r.closedAt).getTime() > monthAgo).length,
      stuck: allCustody.filter((r) => r.status === 'active' && now - new Date(r.issuedAt).getTime() > 3 * 86_400_000).length,
    };
  }, [ustases, allCustody]);

  const isLoading = ustasLoading || custodyLoading;

  // ── Export to Excel ────────────────────────────────────────────
  function handleExport() {
    if (filteredRecords.length === 0 && searchedSummaries.length === 0) {
      toast.error('Экспорт қилиш учун маълумот йўқ');
      return;
    }

    const stamp = new Date().toISOString().slice(0, 10);

    // Sheet 1 — Overview: KPIs + per-usta summary
    const overviewRows = [
      [`Усталар фаолияти ҳисоботи — ${stamp}`],
      [],
      ['Кўрсаткич', 'Қиймат'],
      ['Жами усталар', ustases.length],
      ['Фаол назорат (жами)', allCustody.filter(r => r.status === 'active').length],
      ['Блокка ўтказилган (сўнгги 30 кун)', allCustody.filter(r => r.status === 'closed' && r.closedReason === 'transferred' && new Date(r.closedAt).getTime() > Date.now() - 30 * 86400000).length],
      ['Қайтарилган (сўнгги 30 кун)', allCustody.filter(r => r.status === 'closed' && r.closedReason === 'returned' && new Date(r.closedAt).getTime() > Date.now() - 30 * 86400000).length],
      ['3 кундан ортиқ фаол (эски)', allCustody.filter(r => r.status === 'active' && Date.now() - new Date(r.issuedAt).getTime() > 3 * 86400000).length],
      [],
      ['Уста', 'Фаол назорат', 'Блокка ўтказилган', 'Қайтарилган', '3+ кун эски', 'Блоклар'],
      ...searchedSummaries.map(s => {
        const name = s.usta ? `${s.usta.firstName} ${s.usta.lastName}` : 'Номаълум уста';
        return [name, s.activeCount, s.transferredCount, s.returnedCount, s.stuckCount, s.blockNames.join(', ')];
      }),
    ];
    const ws1 = XLSX.utils.aoa_to_sheet(overviewRows);
    ws1['!cols'] = [{ wch: 32 }, { wch: 18 }, { wch: 18 }, { wch: 16 }, { wch: 14 }, { wch: 40 }];

    // Sheet 2 — Filtered custody records (detailed)
    const details = filteredRecords.map(r => {
      const isMat = r.itemType === 'material';
      const snap = r.materialSnapshot || r.equipmentSnapshot || {};
      const unitCost = snap.unitCost || 0;
      const totalCost = snap.totalCost || (r.quantity * unitCost);
      const row = {
        'Тур':               isMat ? 'Материал' : 'Ускуна',
        'Ном':               snap.name || '',
        'Бренд':             snap.brand || '',
        'Модель':            snap.model || '',
        'Миқдор':            r.quantity,
        'Бирлик':            snap.unit || '',
        'Уста':              r.issuedTo ? `${r.issuedTo.firstName} ${r.issuedTo.lastName}` : '',
        'Омборчи':           r.issuedBy ? `${r.issuedBy.firstName} ${r.issuedBy.lastName}` : '',
        'Берилган сана':     r.issuedAt ? formatDateTime(r.issuedAt) : '',
        'Ҳолат':             r.status === 'active' ? 'Фаол' : 'Ёпилган',
        'Якунлаш сабаби':    r.closedReason === 'transferred' ? 'Блокка ўтказилди' : r.closedReason === 'returned' ? 'Қайтарилди' : '',
        'Ёпилган сана':      r.closedAt ? formatDateTime(r.closedAt) : '',
        'Блок':              r.transferredToBlock?.name || '',
        'Қават':             r.transferredToFloorLabel || ((r.transferredToFloor !== null && r.transferredToFloor !== undefined) ? floorLabel(r.transferredToFloor) : ''),
        'Изоҳ':              r.notes || '',
      };
      if (canSeePrice) {
        row['Бирлик нархи'] = unitCost;
        row['Жами нарх'] = totalCost;
      }
      return row;
    });

    const ws2 = details.length > 0 ? XLSX.utils.json_to_sheet(details) : XLSX.utils.aoa_to_sheet([['Ҳеч қандай ёзув топилмади']]);
    if (details.length > 0) {
      const w = Object.keys(details[0]).map(key => ({
        wch: Math.min(Math.max(key.length + 2, ...details.map(r => String(r[key] || '').length + 2)), 36),
      }));
      ws2['!cols'] = w;
    }

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws1, 'Умумий');
    XLSX.utils.book_append_sheet(wb, ws2, 'Барча ёзувлар');

    XLSX.writeFile(wb, `usta_faoliyati_${stamp}.xlsx`);
    toast.success(`${details.length} та ёзув экспорт қилинди`);
  }

  return (
    <PageWrapper
      title="Усталар фаолияти"
      subtitle="Ҳар бир уста: нима олган, нимани блокка етказган, нимани қайтарган"
      actions={
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            icon={<Download size={14} />}
            onClick={handleExport}
            disabled={filteredRecords.length === 0}
          >
            Excel экспорт
          </Button>
        </div>
      }
    >
      {/* Global KPIs + list */}
      {isLoading ? (
        <PageSkeleton stats={5} filters body="list" rows={5} />
      ) : (
        <>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-5">
          <KpiBox icon={HardHat}     label="Жами уста"             value={globalKpis.totalUstas}         tone="slate" />
          <KpiBox icon={Package}     label="Фаол назорат"         value={globalKpis.totalActive}        tone="amber" />
          <KpiBox icon={ScanLine}    label="Блокка 30 кун"        value={globalKpis.transferredThisMonth} tone="emerald" />
          <KpiBox icon={Undo2}       label="Қайтарилган 30 кун"  value={globalKpis.returnedThisMonth}    tone="blue" />
          <KpiBox icon={AlertCircle} label="3 кундан эски фаол"  value={globalKpis.stuck}               tone="red" />
        </div>

      {/* Filters */}
      <div className="card p-3 mb-4 space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Уста исми ёки email..."
              className="input pl-9 w-full"
            />
          </div>
          <select value={ustaId} onChange={(e) => setUstaId(e.target.value)} className="input sm:w-44">
            <option value="all">Ҳамма усталар</option>
            {ustases.map((u) => <option key={u._id} value={u._id}>{u.firstName} {u.lastName}</option>)}
          </select>
          <select value={blockId} onChange={(e) => setBlockId(e.target.value)} className="input sm:w-44">
            <option value="all">Ҳамма блоклар</option>
            {Array.from(new Map(allCustody
              .map((r) => r.transferredToBlock)
              .filter(Boolean)
              .map((b) => [b._id, b])
            )).map(([id, b]) => <option key={id} value={id}>{b.name}</option>)}
          </select>
          <select value={itemType} onChange={(e) => setItemType(e.target.value)} className="input sm:w-36">
            <option value="all">Ҳаммаси</option>
            <option value="material">Материал</option>
            <option value="equipment">Ускуна</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-slate-100">
          <div className="flex items-center gap-1.5 text-slate-500 shrink-0">
            <Calendar size={14} />
            <span className="text-xs font-medium">Сана:</span>
          </div>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="input w-36 text-sm py-1.5" />
          <span className="text-slate-300">—</span>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="input w-36 text-sm py-1.5" />
          {(ustaId !== 'all' || blockId !== 'all' || itemType !== 'all' || dateFrom || dateTo) && (
            <button
              onClick={() => { setUstaId('all'); setBlockId('all'); setItemType('all'); setDateFrom(''); setDateTo(''); }}
              className="text-xs text-slate-400 hover:text-red-500 ml-auto"
            >
              Тозалаш
            </button>
          )}
        </div>
      </div>

      {searchedSummaries.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="Ҳеч қандай фаолият топилмади"
          description={ustases.length === 0 ? 'Ҳали усталар яратилмаган — Қурилиш → Усталар' : 'Филтрни ўзгартириб кўринг'}
        />
      ) : (
        <div className="space-y-3">
          {searchedSummaries.map((s) => (
            <UstaActivityCard
              key={s.uid}
              summary={s}
              expanded={expandedId === s.uid}
              onToggle={() => setExpandedId(expandedId === s.uid ? null : s.uid)}
              recordsByBlock={recordsByBlock}
            />
          ))}
        </div>
      )}
        </>
      )}
    </PageWrapper>
  );
}

function KpiBox({ icon: Icon, label, value, tone = 'slate' }) {
  const tones = {
    slate:   'bg-slate-50 border-slate-200 text-slate-700',
    amber:   'bg-amber-50 border-amber-200 text-amber-700',
    emerald: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    blue:    'bg-blue-50 border-blue-200 text-blue-700',
    red:     'bg-red-50 border-red-200 text-red-700',
  };
  return (
    <div className={cn('rounded-xl border p-3 flex items-center gap-3', tones[tone])}>
      <Icon size={18} className="shrink-0 opacity-70" />
      <div>
        <p className="text-[10px] uppercase tracking-wide opacity-70 font-semibold">{label}</p>
        <p className="text-lg font-bold leading-none mt-0.5">{value}</p>
      </div>
    </div>
  );
}

function UstaActivityCard({ summary: s, expanded, onToggle, recordsByBlock }) {
  const { usta } = s;
  const name = usta ? `${usta.firstName} ${usta.lastName}` : 'Номаълум уста';
  const email = usta?.email || '';
  const assignedBlocks = usta?.assignedBlocks || [];

  return (
    <div className="card overflow-hidden">
      {/* Header — clickable to expand */}
      <button
        onClick={onToggle}
        className="w-full px-4 py-3 flex items-center gap-4 hover:bg-slate-50/50 transition-colors text-left"
      >
        <div className="w-11 h-11 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
          <span className="text-amber-700 text-sm font-bold">{getInitials(usta?.firstName, usta?.lastName)}</span>
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-sm font-bold text-slate-900">{name}</p>
            {email && <p className="text-xs text-slate-400">{email}</p>}
            {s.stuckCount > 0 && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 text-[10px] font-bold">
                <AlertCircle size={9} />
                {s.stuckCount} та 3 кундан эски
              </span>
            )}
          </div>
          {assignedBlocks.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 mt-1">
              <Building2 size={10} className="text-slate-400" />
              {assignedBlocks.slice(0, 3).map((b) => (
                <span key={b._id || b} className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium">
                  {b.name || b.blockName}
                </span>
              ))}
              {assignedBlocks.length > 3 && <span className="text-[10px] text-slate-400">+{assignedBlocks.length - 3}</span>}
            </div>
          )}
        </div>

        <div className="hidden md:flex items-center gap-2 shrink-0">
          <Pill label="Фаол"        value={s.activeCount}        tone={s.activeCount > 0 ? 'amber' : 'slate'} icon={Clock} />
          <Pill label="Блокка"     value={s.transferredCount}  tone="emerald" icon={ScanLine} />
          <Pill label="Қайтарилган" value={s.returnedCount}     tone="blue"    icon={Undo2} />
        </div>

        <div className="shrink-0 text-slate-400 ml-1">
          {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        </div>
      </button>

      {/* Mobile summary */}
      <div className="md:hidden px-4 pb-3 flex items-center gap-2">
        <Pill label="Фаол"        value={s.activeCount}       tone={s.activeCount > 0 ? 'amber' : 'slate'} icon={Clock} small />
        <Pill label="Блокка"     value={s.transferredCount} tone="emerald" icon={ScanLine} small />
        <Pill label="Қайтарилган" value={s.returnedCount}    tone="blue"    icon={Undo2} small />
      </div>

      {/* Expanded body */}
      {expanded && (
        <div className="border-t border-slate-100 bg-slate-50/30">
          {/* Active custody */}
          <div className="p-4 border-b border-slate-100">
            <h4 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Clock size={11} />
              Ҳозир ушбу устада ({s.activeCount})
            </h4>
            {s.active.length === 0 ? (
              <p className="text-xs text-slate-400 italic">Ҳеч нарса йўқ — уста ҳозир бўш.</p>
            ) : (
              <div className="space-y-1.5">
                {s.active.map((r) => {
                  const isMat = r.itemType === 'material';
                  const ItemIcon = isMat ? Package : Wrench;
                  return (
                    <div key={r._id} className="flex items-center gap-3 p-2.5 bg-white rounded-lg border border-slate-200">
                      <div className={cn(
                        'w-8 h-8 rounded-lg flex items-center justify-center shrink-0',
                        isMat ? 'bg-blue-50 text-blue-600' : 'bg-amber-50 text-amber-600',
                      )}>
                        <ItemIcon size={14} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-800 truncate">
                          {r.materialSnapshot?.name || r.equipmentSnapshot?.name || '—'}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {r.issuedBy && `Омборчи: ${r.issuedBy.firstName} ${r.issuedBy.lastName}`}
                          {r.issuedAt && ` · ${formatDateTime(r.issuedAt)}`}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold text-slate-900">
                          {r.quantity} <span className="text-[10px] font-normal text-slate-500">{r.materialSnapshot?.unit || ''}</span>
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* History */}
          <div className="p-4">
            <h4 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <History size={11} />
              Тарих ({s.closed.length} та ёпилган)
            </h4>
            {s.closed.length === 0 ? (
              <p className="text-xs text-slate-400 italic">Ҳали ҳеч қандай амал қилмаган.</p>
            ) : (
              <div className="space-y-1.5">
                {s.closed.slice(0, 25).map((r) => {
                  const isMat = r.itemType === 'material';
                  const ItemIcon = isMat ? Package : Wrench;
                  const rCfg = r.closedReason ? REASON_CONFIG[r.closedReason] : null;
                  return (
                    <div key={r._id} className="flex items-center gap-3 p-2.5 bg-white rounded-lg border border-slate-200">
                      <div className={cn(
                        'w-8 h-8 rounded-lg flex items-center justify-center shrink-0',
                        isMat ? 'bg-blue-50 text-blue-600' : 'bg-amber-50 text-amber-600',
                      )}>
                        <ItemIcon size={14} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-800 truncate">
                          {r.materialSnapshot?.name || r.equipmentSnapshot?.name || '—'}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {r.issuedAt && `Олинган: ${formatDate(r.issuedAt)}`}
                          {r.closedAt && ` · Ёпилган: ${formatDate(r.closedAt)}`}
                        </p>
                      </div>
                      <div className="text-right shrink-0 space-y-0.5">
                        {rCfg && (
                          <span className={cn('inline-block px-1.5 py-0.5 rounded text-[10px] font-medium border', rCfg.color)}>
                            {rCfg.label}
                          </span>
                        )}
                        {r.transferredToBlock && (
                          <p className="text-[10px] text-slate-500 flex items-center gap-0.5 justify-end">
                            <Building2 size={9} />
                            {r.transferredToBlock.name}
                            {r.transferredToFloor !== null && r.transferredToFloor !== undefined && (
                              <span className="text-indigo-600 font-medium">· {r.transferredToFloorLabel || floorLabel(r.transferredToFloor)}</span>
                            )}
                          </p>
                        )}
                        <p className="text-xs font-bold text-slate-700">
                          {r.quantity} {r.materialSnapshot?.unit || ''}
                        </p>
                      </div>
                    </div>
                  );
                })}
                {s.closed.length > 25 && (
                  <p className="text-[10px] text-slate-400 text-center pt-1">
                    +{s.closed.length - 25} та яна (фильтрни тортите)
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Pill({ label, value, tone, icon: Icon, small }) {
  const tones = {
    slate:   'bg-slate-50 text-slate-600 border-slate-200',
    amber:   'bg-amber-50 text-amber-700 border-amber-200',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    blue:    'bg-blue-50 text-blue-700 border-blue-200',
  };
  return (
    <div className={cn(
      'flex items-center gap-1.5 rounded-lg border',
      tones[tone] || tones.slate,
      small ? 'px-2 py-0.5' : 'px-3 py-1.5',
    )}>
      <Icon size={small ? 10 : 12} />
      <div>
        <p className={cn('opacity-70 leading-none', small ? 'text-[9px]' : 'text-[10px]')}>{label}</p>
        <p className={cn('font-bold leading-tight', small ? 'text-xs' : 'text-sm')}>{value}</p>
      </div>
    </div>
  );
}
