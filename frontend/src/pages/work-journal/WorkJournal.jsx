import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, LayoutGrid, Loader2, Maximize2, Minus, MoreVertical, Pencil, Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { EmptyState } from '../../components/common/EmptyState';
import { PageSkeleton } from '../../components/common/Skeleton';
import { useAuthStore } from '../../store/authStore';
import { Combobox } from '../../components/common/Combobox';
import { floorLabelFor } from '../../components/common/qrLabel';
import { formatCurrency, formatDate } from '../../utils/format';
import { cn } from '../../utils/cn';
import { AptManageModal } from './AptManageModal';
import { useConfirm } from '../../hooks/useConfirm';

const PERCENTS = [0, 50, 100];
const JOURNAL_ZONES = [
  { id: 'ichki', label: 'Ички' },
  { id: 'tashqi', label: 'Ташқи' },
  { id: 'koridor', label: 'Коридор' },
];
const JOURNAL_UNITS = ['м²', 'м', 'дона', 'шт', 'та'];
const EMPTY_TYPE_FORM = { name: '', groupName: '', unit: 'м²', source: 'smeta', zone: 'ichki' };
const COL_W = 96;
const FLOOR_W = 168;
const APT_W = 92;
const ROW_H = 52;
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 2;
const ZOOM_STEP = 0.1;
const ZOOM_KEY = 'work-journal-zoom';

function clampZoom(value) {
  const n = Math.round(Number(value) * 10) / 10;
  if (!Number.isFinite(n)) return 1;
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, n));
}

function readStoredZoom() {
  try {
    return clampZoom(localStorage.getItem(ZOOM_KEY) || 1);
  } catch {
    return 1;
  }
}

function nameKey(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function etapNumber(name) {
  const match = String(name || '').match(/(\d+)/);
  return match ? Number(match[1]) : Number.POSITIVE_INFINITY;
}

function cellKey(aptId, typeId) {
  return `${aptId}:${typeId}`;
}

function EtapPicker({ etaps, value, onChange, onAdd, adding }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const ordered = useMemo(
    () => [...(etaps || [])].sort((a, b) => {
      const na = etapNumber(a.name);
      const nb = etapNumber(b.name);
      if (na !== nb) return na - nb;
      return (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0);
    }),
    [etaps],
  );

  useEffect(() => {
    const hide = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', hide);
    return () => document.removeEventListener('mousedown', hide);
  }, []);

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        className="input flex items-center justify-between text-left"
        onClick={() => setOpen((v) => !v)}
      >
        <span className={value ? 'text-slate-900' : 'text-slate-400'}>
          {value || 'Этапни танланг'}
        </span>
        <ChevronDown size={16} className={cn('shrink-0 text-slate-400 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="mt-1 flex w-full flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
          <div className="shrink-0 border-b border-slate-100 bg-white">
            <button
              type="button"
              disabled={adding}
              onClick={onAdd}
              className="flex w-full items-center justify-center gap-1.5 bg-blue-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {adding ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
              Этап қўшиш
            </button>
            <button
              type="button"
              onClick={() => { onChange(''); setOpen(false); }}
              className={cn(
                'w-full px-3 py-2 text-left text-sm',
                !value ? 'bg-slate-50 font-medium text-slate-700' : 'text-slate-500 hover:bg-slate-50',
              )}
            >
              Этапни танланг
            </button>
          </div>
          <div className="max-h-36 overflow-y-auto">
            {ordered.map((etap) => {
              const active = value === etap.name;
              return (
                <button
                  key={etap._id}
                  type="button"
                  onClick={() => { onChange(etap.name); setOpen(false); }}
                  className={cn(
                    'w-full px-3 py-2 text-left text-sm',
                    active ? 'bg-blue-50 font-medium text-blue-700' : 'text-slate-800 hover:bg-slate-50',
                  )}
                >
                  {etap.name}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function personName(p) {
  if (!p) return '—';
  return `${p.firstName || ''} ${p.lastName || ''}`.trim() || '—';
}

function blockUstaNames(journal) {
  const names = (journal?.people?.ustas || [])
    .map(personName)
    .filter((n) => n && n !== '—');
  return names.length ? names.join(', ') : '—';
}

function writeJournalCache(qc, projectId, zone, updater) {
  qc.setQueryData(['work-journal', projectId, zone], (old) => {
    if (!old) return old;
    const journal = old.data ? old.data : old;
    const next = updater(journal);
    return old.data ? { ...old, data: next } : next;
  });
}

function cellTone(cell) {
  if (cell?.naryadAt) return 'bg-emerald-700 text-white';
  if (cell?.closedAt) return 'bg-emerald-200 text-emerald-900';
  const u = cell?.ustaPercent;
  const n = cell?.inspectorPercent;
  if ((u != null && u > 0) || (n != null && n > 0)) return 'bg-amber-200 text-amber-950';
  return 'bg-red-200 text-red-900';
}

function CellFace({ cell }) {
  if (cell?.naryadAt) {
    return (
      <div className="leading-tight">
        <span className="text-[1em] font-bold">Ўлчанган</span>
        {cell.percentChangedAt && (
          <span className="mt-[0.15em] block text-[0.75em] opacity-80">{formatDate(cell.percentChangedAt)}</span>
        )}
      </div>
    );
  }
  if (cell?.closedAt) {
    return (
      <div className="leading-tight">
        <span className="text-[1em] font-bold">Битган</span>
        {cell.percentChangedAt && (
          <span className="mt-[0.15em] block text-[0.75em] text-emerald-700/80">{formatDate(cell.percentChangedAt)}</span>
        )}
      </div>
    );
  }
  const u = cell?.ustaPercent;
  const n = cell?.inspectorPercent;
  if (u == null && n == null) {
    return <span className="text-[1.1em] font-semibold">—</span>;
  }
  return (
    <div className="leading-tight">
      <div className="text-[0.92em] font-semibold">У {u == null ? '—' : `${u}%`}</div>
      <div className="text-[0.92em] font-semibold">Н {n == null ? '—' : `${n}%`}</div>
      {cell?.percentChangedAt && (
        <div className="mt-[0.15em] text-[0.75em] opacity-70">{formatDate(cell.percentChangedAt)}</div>
      )}
    </div>
  );
}

function PercentPicker({ label, value, onPick, disabled }) {
  const [draft, setDraft] = useState(value == null ? '' : String(value));
  useEffect(() => {
    setDraft(value == null ? '' : String(value));
  }, [value]);

  const commit = (raw) => {
    if (raw === '' || raw == null) {
      onPick(null);
      return;
    }
    const n = Math.round(Number(raw));
    if (!Number.isFinite(n) || n < 0 || n > 100) {
      setDraft(value == null ? '' : String(value));
      return;
    }
    onPick(n);
  };

  return (
    <div>
      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <div className="flex items-center gap-1">
        <input
          type="number"
          min={0}
          max={100}
          disabled={disabled}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => commit(draft)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit(draft);
            }
          }}
          className="h-8 w-14 rounded-md border border-slate-200 px-1.5 text-center text-xs font-bold text-slate-800 disabled:opacity-40"
        />
        <span className="text-[10px] font-semibold text-slate-400">%</span>
        {PERCENTS.map((p) => (
          <button
            key={p}
            type="button"
            disabled={disabled}
            onClick={() => onPick(p)}
            className={cn(
              'h-8 min-w-9 rounded-md px-1.5 text-xs font-bold',
              Number(value) === p ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
              disabled && 'opacity-40',
            )}
          >
            {p}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled}
          onClick={() => onPick(null)}
          className="h-8 rounded-md px-2 text-xs text-slate-500 hover:bg-slate-100"
        >
          —
        </button>
      </div>
    </div>
  );
}

function JournalZoom({ zoom, onBump, onReset, onFit }) {
  const pct = Math.round(zoom * 100);
  return (
    <div className="ml-auto flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5">
      <button
        type="button"
        className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
        disabled={zoom <= ZOOM_MIN}
        onClick={() => onBump(-ZOOM_STEP)}
        title="Кичиклаштириш"
      >
        <Minus size={14} />
      </button>
      <button
        type="button"
        className="min-w-[3.25rem] rounded-md px-1 py-1 text-center text-xs font-bold tabular-nums text-slate-700 hover:bg-slate-100"
        onClick={onReset}
        title="100%"
      >
        {pct}%
      </button>
      <button
        type="button"
        className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
        disabled={zoom >= ZOOM_MAX}
        onClick={() => onBump(ZOOM_STEP)}
        title="Катталаштириш"
      >
        <Plus size={14} />
      </button>
      <button
        type="button"
        className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100"
        onClick={onFit}
        title="Мониторга сиғдириш"
      >
        <Maximize2 size={14} />
      </button>
    </div>
  );
}

function AptKebab({ number, onDelete, disabled }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const menuRef = useRef(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  const placeMenu = () => {
    const el = boxRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos({ top: r.bottom + 4, left: Math.max(8, r.right - 120) });
  };

  useEffect(() => {
    if (!open) return;
    placeMenu();
    const hide = (e) => {
      if (boxRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onScroll = () => setOpen(false);
    document.addEventListener('mousedown', hide);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('mousedown', hide);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open]);

  return (
    <div ref={boxRef} className="flex items-center justify-between gap-0.5">
      <span className="min-w-0 truncate">{number}</span>
      <button
        type="button"
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          if (!open) placeMenu();
          setOpen((v) => !v);
        }}
        className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
        title="Амаллар"
        aria-label="Амаллар"
        aria-expanded={open}
      >
        <MoreVertical size={14} />
      </button>
      {open && typeof document !== 'undefined' && createPortal(
        <div
          ref={menuRef}
          className="min-w-[7.5rem] rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
          style={{ position: 'fixed', top: pos.top, left: pos.left, zIndex: 80 }}
        >
          <button
            type="button"
            onClick={() => { setOpen(false); onDelete(); }}
            className="block w-full px-3 py-1.5 text-left text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
          >
            Ўчириш
          </button>
        </div>,
        document.body,
      )}
    </div>
  );
}

export default function WorkJournal() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const role = useAuthStore((s) => s.user?.role);
  const isUsta = role === 'usta';
  const isInspector = role === 'quality_inspector';
  const canManageTypes = ['admin', 'super_admin', 'foreman'].includes(role);
  const canAssign = ['admin', 'super_admin', 'foreman', 'quality_inspector'].includes(role);
  const canClose = ['admin', 'super_admin', 'quality_inspector'].includes(role);

  const [projectId, setProjectId] = useState('');
  const [zone, setZone] = useState('ichki');
  const [openCell, setOpenCell] = useState(null);
  const [showTypeModal, setShowTypeModal] = useState(false);
  const [showAptModal, setShowAptModal] = useState(false);
  const [typeForm, setTypeForm] = useState(EMPTY_TYPE_FORM);
  const [zoom, setZoom] = useState(readStoredZoom);
  const popRef = useRef(null);
  const tableScrollRef = useRef(null);

  const { data: blocks = [], isLoading: blocksLoading } = useQuery({
    queryKey: ['work-journal-blocks'],
    queryFn: () => api.get('/work-journal/blocks'),
    select: (r) => r.data || [],
  });

  useEffect(() => {
    if (!projectId && blocks.length) setProjectId(blocks[0]._id);
  }, [blocks, projectId]);

  const { data: journal, isLoading } = useQuery({
    queryKey: ['work-journal', projectId, zone],
    queryFn: () => api.get(`/work-journal?projectId=${projectId}&zone=${zone}`),
    select: (r) => r.data,
    enabled: Boolean(projectId),
    placeholderData: (prev) => prev,
  });

  const { data: mehnatOptions = [] } = useQuery({
    queryKey: ['work-journal-mehnat', projectId],
    queryFn: () => api.get(`/work-journal/mehnat-options?projectId=${projectId}`),
    select: (r) => r.data || [],
    enabled: Boolean(projectId) && showTypeModal,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['work-journal', projectId, zone] });
    qc.invalidateQueries({ queryKey: ['work-journal-mehnat', projectId] });
    qc.invalidateQueries({ queryKey: ['work-journal-blocks'] });
  };

  const percentMut = useMutation({
    mutationFn: (body) => api.patch('/work-journal/cells', body),
    onSuccess: invalidate,
    onError: (e) => toast.error(e?.message || 'Фоиз сақланмади'),
  });

  const closeMut = useMutation({
    mutationFn: (body) => api.post('/work-journal/cells/close', body),
    onSuccess: () => {
      toast.success('Иш ёпилди. Нарядчилик бутун этап ёпилганда кўради');
      setOpenCell(null);
      invalidate();
    },
    onError: (e) => toast.error(e?.message || 'Ёпиб бўлмади'),
  });

  const floorMut = useMutation({
    mutationFn: (body) => api.patch('/work-journal/floors', body),
    onSuccess: (res) => {
      const nextRows = res?.data?.rows;
      if (nextRows) {
        writeJournalCache(qc, projectId, zone, (journal) => ({
          ...journal,
          rows: { ...(journal.rows || {}), ...nextRows },
          floorAssigns: {
            ...(journal.floorAssigns || {}),
            ...(res?.data?.zone === 'koridor'
              ? Object.fromEntries((journal.floors || []).map((f) => [String(f), res.data.assign]))
              : (res?.data?.floor != null ? { [String(res.data.floor)]: res.data.assign } : {})),
          },
        }));
      }
      qc.invalidateQueries({ queryKey: ['projects-grouped'] });
      qc.invalidateQueries({ queryKey: ['project'] });
      qc.invalidateQueries({ queryKey: ['work-journal', projectId, zone] });
    },
    onError: (e) => toast.error(e?.message || 'Қават бириктирилмади'),
  });

  const typeMut = useMutation({
    mutationFn: (body) => api.post('/work-journal/types', body),
    onSuccess: () => {
      toast.success('Иш тури қўшилди');
      setShowTypeModal(false);
      setTypeForm({ ...EMPTY_TYPE_FORM, groupName: journal?.etaps?.[0]?.name || '', zone });
      invalidate();
    },
    onError: (e) => toast.error(e?.message || 'Қўшиб бўлмади'),
  });

  const etapMut = useMutation({
    mutationFn: () => api.post('/work-journal/etaps', {}),
    onSuccess: (res) => {
      toast.success(res?.message || 'Этап қўшилди');
      const name = res?.data?.name;
      if (name) setTypeForm((s) => ({ ...s, groupName: name }));
      invalidate();
    },
    onError: (e) => toast.error(e?.message || 'Этап қўшилмади'),
  });

  const deleteAptMut = useMutation({
    mutationFn: (id) => api.delete(`/work-journal/apartments/${id}`),
    onSuccess: (res) => {
      toast.success(res?.message || 'Хонадон ўчирилди');
      qc.invalidateQueries({ queryKey: ['brigade-contracts'] });
      invalidate();
    },
    onError: (e) => toast.error(e?.message || 'Хонадон ўчирилмади'),
  });

  const removeApartment = async (apt) => {
    const ok = await confirm({
      title: `Хонадон ${apt.number}`,
      message: 'Журнал қатори ва фоизлар ўчирилади. Бу амални қайтариб бўлмайди.',
      confirmText: 'Ўчириш',
      variant: 'danger',
    });
    if (!ok) return;
    deleteAptMut.mutate(apt._id);
  };

  useEffect(() => {
    const hide = (e) => {
      if (popRef.current && !popRef.current.contains(e.target)) setOpenCell(null);
    };
    document.addEventListener('mousedown', hide);
    return () => document.removeEventListener('mousedown', hide);
  }, []);

  useEffect(() => {
    try { localStorage.setItem(ZOOM_KEY, String(zoom)); } catch { /* ignore */ }
  }, [zoom]);

  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        setZoom((z) => clampZoom(z + ZOOM_STEP));
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        setZoom((z) => clampZoom(z - ZOOM_STEP));
      } else if (e.key === '0') {
        e.preventDefault();
        setZoom(1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const el = tableScrollRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      setZoom((z) => clampZoom(z + (e.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [journal, isLoading]);

  const etaps = journal?.etaps || [];
  const workTypes = journal?.workTypes || [];

  const groups = useMemo(() => {
    const used = new Set();
    const list = [];
    const orderedEtaps = [...etaps].sort((a, b) => {
      const na = etapNumber(a.name);
      const nb = etapNumber(b.name);
      if (na !== nb) return na - nb;
      return (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0);
    });
    for (const etap of orderedEtaps) {
      const types = workTypes.filter((t) => t.groupName === etap.name);
      types.forEach((t) => used.add(t._id));
      list.push([etap.name, types]);
    }
    const leftover = workTypes.filter((t) => !used.has(t._id));
    if (leftover.length) {
      const byGroup = new Map();
      leftover.forEach((t) => {
        const key = t.groupName || 'Бошқа';
        if (!byGroup.has(key)) byGroup.set(key, []);
        byGroup.get(key).push(t);
      });
      byGroup.forEach((types, name) => list.push([name, types]));
    }
    return list.sort((a, b) => {
      const na = etapNumber(a[0]);
      const nb = etapNumber(b[0]);
      if (na !== nb) return na - nb;
      return String(a[0]).localeCompare(String(b[0]), 'ru');
    });
  }, [etaps, workTypes]);

  const isCorridor = zone === 'koridor';

  const typeColCount = Math.max(groups.reduce((n, [, types]) => n + Math.max(types.length, 1), 0), 1);
  const colW = Math.round(COL_W * zoom);
  const floorW = Math.round(FLOOR_W * zoom);
  const aptW = Math.round(APT_W * zoom);
  const rowH = Math.round(ROW_H * zoom);
  const tableFont = Math.max(9, Math.round(12 * zoom));
  const tableMinWidth = floorW + (isCorridor ? 0 : aptW) + typeColCount * colW;
  const bumpZoom = (delta) => setZoom((z) => clampZoom(z + delta));
  const fitToMonitor = () => {
    const el = tableScrollRef.current;
    if (!el) return;
    const natural = FLOOR_W + (isCorridor ? 0 : APT_W) + typeColCount * COL_W;
    if (natural <= 0) return;
    setZoom(clampZoom(el.clientWidth / natural));
  };

  const floorNumbers = useMemo(() => {
    const n = Math.max(0, Math.floor(Number(journal?.project?.floors) || 0));
    const fromProject = Array.from({ length: n }, (_, i) => i + 1);
    const fromApts = [...new Set((journal?.apartments || []).map((a) => Number(a.floor)).filter((f) => f > 0))];
    return [...new Set([...fromProject, ...fromApts])].sort((a, b) => a - b);
  }, [journal?.project?.floors, journal?.apartments]);

  const openAptModal = () => setShowAptModal(true);

  const floorGroups = useMemo(() => {
    if (isCorridor) {
      const floors = journal?.floors || [];
      const assigns = journal?.floorAssigns || {};
      return floors.map((floor) => ({
        floor,
        apts: [{ _id: `c:${floor}`, number: 'Коридор', floor, corridor: true }],
        seniorUsta: assigns[String(floor)]?.seniorUsta || null,
        inspector: assigns[String(floor)]?.inspector || null,
      }));
    }
    const apts = journal?.apartments || [];
    const rows = journal?.rows || {};
    const assigns = journal?.floorAssigns || {};
    const map = new Map();
    for (const apt of apts) {
      const floor = apt.floor;
      if (!map.has(floor)) {
        const people = assigns[String(floor)] || {};
        map.set(floor, { floor, apts: [], seniorUsta: people.seniorUsta || null, inspector: people.inspector || null });
      }
      const group = map.get(floor);
      group.apts.push(apt);
      const row = rows[apt._id] || {};
      if (row.seniorUsta) group.seniorUsta = row.seniorUsta;
      if (row.inspector) group.inspector = row.inspector;
    }
    return [...map.values()];
  }, [journal, isCorridor]);

  const takenKeys = useMemo(
    () => new Set(workTypes.map((t) => nameKey(t.name))),
    [workTypes],
  );
  const availableMehnat = mehnatOptions.filter((row) => !takenKeys.has(row.nameKey || nameKey(row.name)));
  const selectedMehnat = mehnatOptions.find((row) => row.name === typeForm.name) || null;
  const usedInTable = workTypes.map((t) => t.name).filter(Boolean);

  useEffect(() => {
    if (!typeForm.groupName && etaps[0]?.name) {
      setTypeForm((s) => ({ ...s, groupName: etaps[0].name }));
    }
  }, [etaps, typeForm.groupName]);

  const pickPercent = (rowId, workTypeId, field, percent, extra = {}) => {
    percentMut.mutate({ projectId, workTypeId, field, percent, ...extra });
  };

  if (blocksLoading) {
    return <PageWrapper fill title="Иш жараёни"><PageSkeleton filters={false} /></PageWrapper>;
  }

  if (!blocks.length) {
    return (
      <PageWrapper fill title="Иш жараёни" subtitle="Excel каби журнал: хонадон × иш тури">
        <EmptyState
          icon={LayoutGrid}
          title="Блок йўқ"
          description="Аввал объектга блок қўшинг. Уста / назоратчи учун иш блокларини Фойдаланувчилардан бириктиринг."
        />
      </PageWrapper>
    );
  }

  return (
    <PageWrapper
      fill
      title="Иш жараёни"
      subtitle="Уста блокка бириктирилади — шу ерда кўринади. Назоратчини қаватга қўясиз."
      actions={canManageTypes ? (
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            icon={<Pencil size={14} />}
            onClick={openAptModal}
          >
            Хонадон
          </Button>
          <Button
            type="button"
            size="sm"
            icon={<Plus size={14} />}
            onClick={() => {
              setShowTypeModal(true);
              setTypeForm((s) => ({ ...s, zone, groupName: s.groupName || journal?.etaps?.[0]?.name || '' }));
              qc.invalidateQueries({ queryKey: ['work-journal-mehnat', projectId] });
            }}
          >
            Иш тури
          </Button>
        </div>
      ) : null}
    >
      <div className="flex shrink-0 flex-wrap items-center gap-2 sm:gap-3">
        <label className="text-sm font-semibold text-slate-500">Блок</label>
        <select
          className="input max-w-xs py-1.5"
          value={projectId}
          onChange={(e) => { setProjectId(e.target.value); setOpenCell(null); }}
        >
          {blocks.map((b) => (
            <option key={b._id} value={b._id}>
              {b.name || b.blockName} ({b.apartmentCount || 0} хонадон)
            </option>
          ))}
        </select>
        <div className="flex rounded-lg border border-slate-200 bg-white p-0.5">
          {JOURNAL_ZONES.map((z) => (
            <button
              key={z.id}
              type="button"
              onClick={() => { setZone(z.id); setOpenCell(null); }}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-semibold',
                zone === z.id ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50',
              )}
            >
              {z.label}
            </button>
          ))}
        </div>
        {journal && String(journal.project?._id) === String(projectId) && (
          <div className="flex min-w-[160px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Уста</span>
            <span className="text-sm font-semibold text-slate-800">{blockUstaNames(journal)}</span>
          </div>
        )}
        <p className="hidden text-xs text-slate-400 lg:block">Қизил — бошланмаган. Сариқ — жараёнда. Оч яшил — ёпилган. Тўқ яшил — наряд ўлчаган.</p>
        <JournalZoom
          zoom={zoom}
          onBump={bumpZoom}
          onReset={() => setZoom(1)}
          onFit={fitToMonitor}
        />
      </div>

      {isLoading || !journal ? (
        <PageSkeleton filters={false} />
      ) : (!isCorridor && !journal.apartments?.length) || (isCorridor && !floorGroups.length) ? (
        <EmptyState
          icon={LayoutGrid}
          title={isCorridor
            ? ((isUsta || isInspector) ? 'Бириктирилган коридор йўқ' : 'Қаватлар йўқ')
            : ((isUsta || isInspector) ? 'Бириктирилган хонадон йўқ' : 'Хонадонлар йўқ')}
          description={isUsta || isInspector
            ? 'Сизга ҳали қават бириктирилмаган. Админ устани шу блокка Фойдаланувчилардан бириктирсин.'
            : isCorridor
              ? 'Бу блокда қават йўқ. Аввал объектга қават сонини қўйинг.'
              : 'Бу блокда квартиралар йўқ. Юқоридаги «Хонадон» орқали қўшинг.'}
          action={canManageTypes && !isCorridor ? (
            <Button type="button" size="sm" icon={<Pencil size={14} />} onClick={openAptModal}>
              Хонадон қўшиш
            </Button>
          ) : null}
          className="min-h-[20rem] flex-1"
        />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col space-y-3">
          {isCorridor && (
            <div className="flex shrink-0 flex-wrap items-end gap-4 rounded-2xl border border-slate-200 bg-white px-4 py-3">
              <p className="text-xs font-semibold text-slate-500">Коридор 1–{floorGroups.length} қават</p>
              <div className="min-w-[180px]">
                <div className="mb-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-400">Назоратчи</div>
                {canAssign ? (
                  <Combobox
                    value={floorGroups[0]?.inspector?._id || ''}
                    onChange={(id) => floorMut.mutate({
                      projectId,
                      zone: 'koridor',
                      inspectorId: id || null,
                    })}
                    options={journal.people?.inspectors || []}
                    optionLabel={personName}
                    placeholder="—"
                    searchPlaceholder="Назоратчини қидириш..."
                  />
                ) : (
                  <span className="text-sm text-slate-700">{personName(floorGroups[0]?.inspector)}</span>
                )}
              </div>
            </div>
          )}
          <div
            ref={tableScrollRef}
            className="min-h-0 flex-1 overflow-auto rounded-2xl border border-slate-200 bg-white"
          >
          <table
            className="border-collapse text-left"
            style={{ minWidth: tableMinWidth, fontSize: tableFont }}
          >
            <thead className="sticky top-0 z-30">
              <tr className="bg-slate-50">
                <th rowSpan={2} className="sticky z-40 border-b border-r border-slate-200 bg-slate-50 px-2 py-2 text-[0.85em] font-bold uppercase tracking-wide text-slate-500" style={{ top: 0, left: 0, minWidth: floorW, width: floorW }}>Қават</th>
                {!isCorridor && (
                  <th rowSpan={2} className="sticky z-40 border-b border-r border-slate-200 bg-slate-50 px-2 py-2 text-[0.85em] font-bold uppercase tracking-wide text-slate-500" style={{ top: 0, left: floorW, minWidth: aptW, width: aptW }}>
                    <span className="inline-flex items-center gap-1">
                      Хонадон
                      {canManageTypes && (
                        <button
                          type="button"
                          onClick={openAptModal}
                          className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-blue-600"
                          title="Хонадонларни бошқариш"
                        >
                          <Pencil size={Math.max(10, Math.round(12 * zoom))} />
                        </button>
                      )}
                    </span>
                  </th>
                )}
                {groups.map(([group, types]) => (
                  <th
                    key={group}
                    colSpan={Math.max(types.length, 1)}
                    className="sticky top-0 border-b border-l border-slate-200 bg-slate-50 px-3 py-3 text-center text-[1.08em] font-bold text-slate-800"
                  >
                    {group}
                  </th>
                ))}
              </tr>
              <tr className="bg-slate-50">
                {groups.flatMap(([group, types]) => (
                  types.length
                    ? types.map((t) => (
                      <th key={t._id} className="sticky top-0 border-b border-l border-slate-200 bg-slate-50 px-1.5 py-1.5 text-center text-[0.85em] font-semibold leading-tight text-slate-600" style={{ minWidth: colW, width: colW }}>
                        <span className="block leading-snug">{t.name}</span>
                        <span className="mt-0.5 block text-[0.78em] font-medium text-slate-400">{t.unit || 'м²'}</span>
                      </th>
                    ))
                    : [(
                      <th key={`${group}-empty`} className="sticky top-0 border-b border-l border-slate-200 bg-slate-50 px-1.5 py-1.5 text-center text-[0.78em] font-medium text-slate-400" style={{ minWidth: colW, width: colW }}>
                        Иш тури йўқ
                      </th>
                    )]
                ))}
              </tr>
            </thead>
            <tbody>
              {floorGroups.map((group) => group.apts.map((apt, idx) => {
                const hasBlockUsta = (journal.people?.ustas || []).length > 0;
                const inspectorId = isCorridor ? floorGroups[0]?.inspector?._id : group.inspector?._id;
                const assigned = !!(hasBlockUsta && inspectorId);
                const rowKey = isCorridor ? `c:${group.floor}` : apt._id;
                return (
                  <tr key={apt._id} className="hover:bg-slate-50/80">
                    {idx === 0 && (
                      <td
                        rowSpan={group.apts.length}
                        className="sticky z-20 border-b border-r border-slate-100 bg-white px-2 py-2 align-top"
                        style={{ left: 0, minWidth: floorW, width: floorW }}
                      >
                        <div className={cn('text-[1em] font-semibold text-slate-800', !isCorridor && 'mb-1.5')}>
                          {floorLabelFor(journal.project, group.floor)}
                        </div>
                        {!isCorridor && (
                        <div className="space-y-1.5" style={{ zoom: Math.min(1, zoom) }}>
                          <div>
                            <div className="mb-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-400">Назоратчи</div>
                            {canAssign ? (
                              <Combobox
                                value={group.inspector?._id || ''}
                                onChange={(id) => floorMut.mutate({
                                  projectId,
                                  zone,
                                  floorNumber: group.floor,
                                  inspectorId: id || null,
                                })}
                                options={journal.people?.inspectors || []}
                                optionLabel={personName}
                                placeholder="—"
                                searchPlaceholder="Назоратчини қидириш..."
                                className="min-w-0"
                              />
                            ) : (
                              <span className="text-[11px] text-slate-600">{personName(group.inspector)}</span>
                            )}
                          </div>
                        </div>
                        )}
                      </td>
                    )}
                    {!isCorridor && (
                      <td className="sticky z-20 border-b border-r border-slate-100 bg-white px-1.5 text-[1.08em] font-bold text-slate-900 whitespace-nowrap" style={{ left: floorW, minWidth: aptW, height: rowH }}>
                        {canManageTypes ? (
                          <AptKebab
                            number={apt.number}
                            disabled={deleteAptMut.isPending}
                            onDelete={() => removeApartment(apt)}
                          />
                        ) : apt.number}
                      </td>
                    )}
                    {groups.flatMap(([groupName, types]) => {
                      const cols = types.length ? types : [{ _id: `${groupName}-empty`, empty: true }];
                      return cols.map((t) => {
                        if (t.empty) {
                          return (
                            <td key={t._id} className="border-b border-l border-slate-100 bg-slate-50/40" style={{ minWidth: colW, height: rowH }} />
                          );
                        }
                        const key = isCorridor ? `c:${group.floor}:${t._id}` : cellKey(apt._id, t._id);
                        const cell = journal.cells?.[key];
                        const isOpen = openCell?.row === rowKey && openCell?.type === t._id;
                        const locked = Boolean(cell?.closedAt);
                        const extra = isCorridor
                          ? { corridorFloor: group.floor }
                          : { apartmentId: apt._id };
                        return (
                          <td key={t._id} className="relative border-b border-l border-slate-100 p-0" style={{ minWidth: colW }}>
                            <button
                              type="button"
                              disabled={percentMut.isPending || closeMut.isPending}
                              onClick={() => setOpenCell(isOpen ? null : { row: rowKey, type: t._id })}
                              className={cn(
                                'flex w-full items-center justify-center px-1 text-center',
                                cellTone(cell),
                                !locked && 'hover:brightness-95',
                              )}
                              style={{ height: rowH }}
                            >
                              <CellFace cell={cell} />
                            </button>
                            {isOpen && (
                              <div
                                ref={popRef}
                                className="absolute left-1/2 top-full z-50 w-64 -translate-x-1/2 rounded-xl border border-slate-200 bg-white p-3 shadow-xl"
                                style={{ fontSize: 13 }}
                              >
                                <p className="mb-2 text-[11px] font-semibold text-slate-700">
                                  {t.name} · {isCorridor ? floorLabelFor(journal.project, group.floor) : apt.number}
                                </p>
                                {!assigned ? (
                                  <p className="text-[11px] text-amber-700">Қаватга назоратчини қўйинг. Шундан кейин фоиз ёзилади.</p>
                                ) : (
                                  <>
                                    {(isUsta || ['admin', 'super_admin'].includes(role)) && (
                                      <PercentPicker
                                        label="Уста %"
                                        value={cell?.ustaPercent}
                                        disabled={locked}
                                        onPick={(p) => pickPercent(apt._id, t._id, 'usta', p, extra)}
                                      />
                                    )}
                                    {(isInspector || ['admin', 'super_admin'].includes(role)) && (
                                      <div className="mt-2">
                                        <PercentPicker
                                          label="Назоратчи %"
                                          value={cell?.inspectorPercent}
                                          disabled={locked}
                                          onPick={(p) => pickPercent(apt._id, t._id, 'inspector', p, extra)}
                                        />
                                      </div>
                                    )}
                                    {!isUsta && !isInspector && !['admin', 'super_admin'].includes(role) && (
                                      <p className="text-[11px] text-slate-500">Фақат кўриш</p>
                                    )}
                                    {canClose && !locked && (
                                      <Button
                                        size="sm"
                                        className="mt-3 w-full"
                                        disabled={cell?.ustaPercent !== 100 || cell?.inspectorPercent !== 100}
                                        loading={closeMut.isPending}
                                        onClick={() => closeMut.mutate({
                                          projectId,
                                          workTypeId: t._id,
                                          ...extra,
                                        })}
                                      >
                                        Иш битган — ёпиш
                                      </Button>
                                    )}
                                    {isUsta && (
                                      <p className="mt-2 text-[10px] text-slate-400">Уста ёпиш тугмасини боса олмайди.</p>
                                    )}
                                    {locked && (
                                      <p className="mt-2 text-[10px] font-semibold text-emerald-700">Ёпилган. Нарядчик кўради.</p>
                                    )}
                                  </>
                                )}
                              </div>
                            )}
                          </td>
                        );
                      });
                    })}
                  </tr>
                );
              }))}
            </tbody>
          </table>
        </div>
        </div>
      )}

      <AptManageModal
        key={projectId}
        isOpen={showAptModal}
        onClose={() => setShowAptModal(false)}
        projectId={projectId}
        project={journal?.project}
        apartments={journal?.apartments || []}
        floorNumbers={floorNumbers}
        onSaved={invalidate}
      />

      <Modal
        isOpen={showTypeModal}
        onClose={() => setShowTypeModal(false)}
        title="Иш турини қўшиш"
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setShowTypeModal(false)}>Бекор</Button>
            <Button
              type="button"
              loading={typeMut.isPending}
              onClick={() => typeMut.mutate({
                projectId,
                name: typeForm.name,
                groupName: typeForm.groupName,
                unit: typeForm.unit,
                zone: typeForm.zone || zone,
              })}
              disabled={!typeForm.name.trim() || !typeForm.groupName}
            >
              Қўшиш
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
            Журнал сметадан автоматик тўлмайди. Ишни сметадан танлаш ёки қўлда ёзиш мумкин.
          </p>
          <div>
            <label className="label">Зона</label>
            <div className="flex rounded-lg border border-slate-200 bg-white p-0.5">
              {JOURNAL_ZONES.map((z) => (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => setTypeForm((s) => ({ ...s, zone: z.id }))}
                  className={cn(
                    'flex-1 rounded-md px-2 py-1.5 text-xs font-semibold',
                    (typeForm.zone || zone) === z.id ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50',
                  )}
                >
                  {z.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="label">Этап</label>
            <EtapPicker
              etaps={etaps}
              value={typeForm.groupName}
              onChange={(groupName) => setTypeForm((s) => ({ ...s, groupName }))}
              onAdd={() => etapMut.mutate()}
              adding={etapMut.isPending}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className={cn(
                'rounded-lg border px-3 py-2 text-sm font-semibold',
                typeForm.source === 'smeta'
                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-600',
              )}
              onClick={() => setTypeForm((s) => ({ ...s, source: 'smeta', name: '', unit: 'м²' }))}
            >
              Сметадан
            </button>
            <button
              type="button"
              className={cn(
                'rounded-lg border px-3 py-2 text-sm font-semibold',
                typeForm.source === 'manual'
                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-600',
              )}
              onClick={() => setTypeForm((s) => ({ ...s, source: 'manual', name: '', unit: s.unit || 'м²' }))}
            >
              Қўлда
            </button>
          </div>
          {typeForm.source === 'smeta' ? (
            <div>
              <label className="label">Меҳнат (смета)</label>
              <Combobox
                value={selectedMehnat?.key || ''}
                onChange={(key) => {
                  const row = mehnatOptions.find((item) => item.key === key);
                  if (!row || takenKeys.has(row.nameKey || nameKey(row.name))) return;
                  setTypeForm((s) => ({ ...s, name: row.name, unit: row.unit || 'м²' }));
                }}
                options={mehnatOptions}
                optionId={(row) => row.key}
                optionLabel={(row) => `${row.name} · ${row.unit}`}
                optionSubLabel={(row) => (
                  takenKeys.has(row.nameKey || nameKey(row.name))
                    ? 'жадвалда бор'
                    : formatCurrency(row.unitPrice)
                )}
                placeholder="Ишни танланг"
                searchPlaceholder="Меҳнатни қидириш..."
                emptyMessage="Сметада меҳнат йўқ"
              />
              {!mehnatOptions.length && (
                <p className="mt-1.5 text-xs text-slate-500">Сметада меҳнат йўқ — «Қўлда» орқали ёзинг.</p>
              )}
              {mehnatOptions.length > 0 && !availableMehnat.length && (
                <p className="mt-1.5 text-xs text-slate-500">Сметадагилар жадвалда бор. Янги номни «Қўлда» ёзинг.</p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="label">Иш номи</label>
                <input
                  className="input"
                  value={typeForm.name}
                  onChange={(e) => setTypeForm((s) => ({ ...s, name: e.target.value }))}
                  placeholder="Масалан, Ламинат"
                />
              </div>
              <div>
                <label className="label">Бирлик</label>
                <select
                  className="input"
                  value={typeForm.unit}
                  onChange={(e) => setTypeForm((s) => ({ ...s, unit: e.target.value }))}
                >
                  {JOURNAL_UNITS.map((unit) => (
                    <option key={unit} value={unit}>{unit}</option>
                  ))}
                </select>
              </div>
            </div>
          )}
          {usedInTable.length > 0 && (
            <p className="text-xs text-slate-500">
              Жадвалда бор: {usedInTable.join(', ')}
            </p>
          )}
          {typeForm.name && (
            <p className="text-xs text-slate-500">
              Бирлик: <b>{typeForm.unit || selectedMehnat?.unit || 'м²'}</b>
            </p>
          )}
        </div>
      </Modal>
    </PageWrapper>
  );
}
