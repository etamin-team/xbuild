import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, LayoutGrid, Loader2, Plus } from 'lucide-react';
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
import { formatCurrency } from '../../utils/format';
import { cn } from '../../utils/cn';

const PERCENTS = [0, 50, 100];
const JOURNAL_UNITS = ['м²', 'м', 'дона', 'шт', 'та'];
const EMPTY_TYPE_FORM = { name: '', groupName: '', unit: 'м²', source: 'smeta' };
const COL_W = 220;
const FLOOR_W = 168;
const APT_W = 148;
const PEOPLE_W = 220;
const ROW_H = 76;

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

function findPerson(list, id) {
  if (!id) return null;
  return (list || []).find((u) => String(u._id) === String(id)) || null;
}

function writeJournalCache(qc, projectId, updater) {
  qc.setQueryData(['work-journal', projectId], (old) => {
    if (!old) return old;
    const journal = old.data ? old.data : old;
    const next = updater(journal);
    return old.data ? { ...old, data: next } : next;
  });
}

function CellFace({ cell }) {
  if (cell?.closedAt) {
    return <span className="text-sm font-bold text-emerald-700">Битган</span>;
  }
  const u = cell?.ustaPercent;
  const n = cell?.inspectorPercent;
  if (u == null && n == null) {
    return <span className="text-lg text-slate-300">—</span>;
  }
  return (
    <div className="leading-tight text-xs text-slate-600">
      <div>У {u == null ? '—' : `${u}%`}</div>
      <div>Н {n == null ? '—' : `${n}%`}</div>
    </div>
  );
}

function PercentPicker({ label, value, onPick, disabled }) {
  return (
    <div>
      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <div className="flex gap-1">
        {PERCENTS.map((p) => (
          <button
            key={p}
            type="button"
            disabled={disabled}
            onClick={() => onPick(p)}
            className={cn(
              'h-8 min-w-10 rounded-md px-2 text-xs font-bold',
              value === p ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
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

export default function WorkJournal() {
  const qc = useQueryClient();
  const role = useAuthStore((s) => s.user?.role);
  const isUsta = role === 'usta';
  const isInspector = role === 'quality_inspector';
  const canManageTypes = ['admin', 'super_admin', 'foreman'].includes(role);
  const canAssign = ['admin', 'super_admin', 'foreman', 'quality_inspector'].includes(role);
  const canClose = ['admin', 'super_admin', 'quality_inspector'].includes(role);

  const [projectId, setProjectId] = useState('');
  const [openCell, setOpenCell] = useState(null);
  const [showTypeModal, setShowTypeModal] = useState(false);
  const [typeForm, setTypeForm] = useState(EMPTY_TYPE_FORM);
  const popRef = useRef(null);

  const { data: blocks = [], isLoading: blocksLoading } = useQuery({
    queryKey: ['work-journal-blocks'],
    queryFn: () => api.get('/work-journal/blocks'),
    select: (r) => r.data || [],
  });

  useEffect(() => {
    if (!projectId && blocks.length) setProjectId(blocks[0]._id);
  }, [blocks, projectId]);

  const { data: journal, isLoading } = useQuery({
    queryKey: ['work-journal', projectId],
    queryFn: () => api.get(`/work-journal?projectId=${projectId}`),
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
    qc.invalidateQueries({ queryKey: ['work-journal', projectId] });
    qc.invalidateQueries({ queryKey: ['work-journal-mehnat', projectId] });
  };

  const percentMut = useMutation({
    mutationFn: (body) => api.patch('/work-journal/cells', body),
    onSuccess: invalidate,
    onError: (e) => toast.error(e?.message || 'Фоиз сақланмади'),
  });

  const closeMut = useMutation({
    mutationFn: (body) => api.post('/work-journal/cells/close', body),
    onSuccess: () => {
      toast.success('Иш ёпилди — нарядчиликка ўтди');
      setOpenCell(null);
      invalidate();
    },
    onError: (e) => toast.error(e?.message || 'Ёпиб бўлмади'),
  });

  const rowMut = useMutation({
    mutationFn: (body) => api.patch('/work-journal/rows', body),
    onMutate: async (body) => {
      await qc.cancelQueries({ queryKey: ['work-journal', projectId] });
      const prev = qc.getQueryData(['work-journal', projectId]);
      const people = prev?.data?.people || prev?.people || {};
      writeJournalCache(qc, projectId, (journal) => ({
        ...journal,
        rows: {
          ...(journal.rows || {}),
          [body.apartmentId]: {
            seniorUsta: findPerson(people.ustas, body.seniorUstaId),
            inspector: findPerson(people.inspectors, body.inspectorId),
          },
        },
      }));
      return { prev };
    },
    onSuccess: (res, body) => {
      if (res?.data) {
        writeJournalCache(qc, projectId, (journal) => ({
          ...journal,
          rows: {
            ...(journal.rows || {}),
            [body.apartmentId]: res.data,
          },
        }));
      }
      qc.invalidateQueries({ queryKey: ['projects-grouped'] });
      qc.invalidateQueries({ queryKey: ['project'] });
    },
    onError: (e, _body, ctx) => {
      if (ctx?.prev) qc.setQueryData(['work-journal', projectId], ctx.prev);
      toast.error(e?.message || 'Сақланмади');
    },
  });

  const typeMut = useMutation({
    mutationFn: (body) => api.post('/work-journal/types', body),
    onSuccess: () => {
      toast.success('Иш тури қўшилди');
      setShowTypeModal(false);
      setTypeForm({ ...EMPTY_TYPE_FORM, groupName: journal?.etaps?.[0]?.name || '' });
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

  useEffect(() => {
    const hide = (e) => {
      if (popRef.current && !popRef.current.contains(e.target)) setOpenCell(null);
    };
    document.addEventListener('mousedown', hide);
    return () => document.removeEventListener('mousedown', hide);
  }, []);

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

  const pickPercent = (apartmentId, workTypeId, field, percent) => {
    percentMut.mutate({ projectId, apartmentId, workTypeId, field, percent });
  };

  if (blocksLoading) {
    return <PageWrapper title="Иш жараёни"><PageSkeleton filters={false} /></PageWrapper>;
  }

  if (!blocks.length) {
    return (
      <PageWrapper title="Иш жараёни" subtitle="Excel каби журнал: хонадон × иш тури">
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
      title="Иш жараёни"
      subtitle="Қават ва хонадон — шу блокдан. Устунни сметадан танлаш ёки қўлда ёзиш мумкин — смета ўзи қўшмайди."
      actions={canManageTypes ? (
        <Button
          type="button"
          size="sm"
          icon={<Plus size={14} />}
          onClick={() => {
            setShowTypeModal(true);
            qc.invalidateQueries({ queryKey: ['work-journal-mehnat', projectId] });
          }}
        >
          Иш тури
        </Button>
      ) : null}
    >
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm font-semibold text-slate-500">Блок</label>
        <select
          className="input max-w-xs"
          value={projectId}
          onChange={(e) => { setProjectId(e.target.value); setOpenCell(null); }}
        >
          {blocks.map((b) => (
            <option key={b._id} value={b._id}>
              {b.name || b.blockName} ({b.apartmentCount || 0} хонадон)
            </option>
          ))}
        </select>
        <p className="text-xs text-slate-400">У = уста, Н = сифат назоратчиси. Битган = ёпилган (нарядчик). Қават/хонадон — шу блокнинг CRM квартираси; Объектлардаги банд/бўш ҳам шу ердан.</p>
      </div>

      {isLoading || !journal ? (
        <PageSkeleton filters={false} />
      ) : !journal.apartments?.length ? (
        <EmptyState
          icon={LayoutGrid}
          title="Хонадонлар йўқ"
          description="Бу блокда квартиралар йўқ. CRM → Квартиралар орқали қўшинг — журнал Excelдагидек қаторларга ажралади."
          className="min-h-[20rem]"
        />
      ) : (
        <div className="min-h-[70vh] overflow-auto rounded-2xl border border-slate-200 bg-white">
          <table className="border-collapse text-left" style={{ minWidth: FLOOR_W + APT_W + PEOPLE_W * 2 + Math.max(groups.reduce((n, [, types]) => n + Math.max(types.length, 1), 0), 1) * COL_W }}>
            <thead>
              <tr className="bg-slate-50">
                <th rowSpan={2} className="sticky z-20 border-b border-r border-slate-200 bg-slate-50 px-4 py-4 text-sm font-bold text-slate-500" style={{ left: 0, minWidth: FLOOR_W, width: FLOOR_W }}>Қават</th>
                <th rowSpan={2} className="sticky z-20 border-b border-r border-slate-200 bg-slate-50 px-4 py-4 text-sm font-bold text-slate-500" style={{ left: FLOOR_W, minWidth: APT_W, width: APT_W }}>Хонадон</th>
                <th rowSpan={2} className="border-b border-r border-slate-200 px-4 py-4 text-sm font-bold text-slate-500" style={{ minWidth: PEOPLE_W, width: PEOPLE_W }}>Уста</th>
                <th rowSpan={2} className="border-b border-r border-slate-200 px-4 py-4 text-sm font-bold text-slate-500" style={{ minWidth: PEOPLE_W, width: PEOPLE_W }}>Назоратчи</th>
                {groups.map(([group, types]) => (
                  <th
                    key={group}
                    colSpan={Math.max(types.length, 1)}
                    className="border-b border-l border-slate-200 px-3 py-3 text-center text-sm font-bold text-slate-800"
                  >
                    {group}
                  </th>
                ))}
              </tr>
              <tr className="bg-slate-50">
                {groups.flatMap(([group, types]) => (
                  types.length
                    ? types.map((t) => (
                      <th key={t._id} className="border-b border-l border-slate-200 px-3 py-3 text-center text-sm font-semibold text-slate-600" style={{ minWidth: COL_W, width: COL_W }}>
                        <span className="block leading-snug">{t.name}</span>
                        <span className="mt-1 block text-xs font-medium text-slate-400">{t.unit || 'м²'}</span>
                      </th>
                    ))
                    : [(
                      <th key={`${group}-empty`} className="border-b border-l border-slate-200 px-3 py-3 text-center text-xs font-medium text-slate-400" style={{ minWidth: COL_W, width: COL_W }}>
                        Иш тури йўқ
                      </th>
                    )]
                ))}
              </tr>
            </thead>
            <tbody>
              {journal.apartments.map((apt) => {
                const row = journal.rows?.[apt._id] || {};
                return (
                  <tr key={apt._id} className="hover:bg-slate-50/80">
                    <td className="sticky z-10 border-b border-r border-slate-100 bg-white px-4 text-base font-semibold text-slate-700 whitespace-nowrap" style={{ left: 0, minWidth: FLOOR_W, height: ROW_H }}>
                      {floorLabelFor(journal.project, apt.floor)}
                    </td>
                    <td className="sticky z-10 border-b border-r border-slate-100 bg-white px-4 text-lg font-bold text-slate-900 whitespace-nowrap" style={{ left: FLOOR_W, minWidth: APT_W, height: ROW_H }}>
                      {apt.number}
                    </td>
                    <td className="border-b border-r border-slate-100 px-3" style={{ minWidth: PEOPLE_W }}>
                      {canAssign ? (
                        <Combobox
                          value={row.seniorUsta?._id || ''}
                          onChange={(id) => rowMut.mutate({
                            projectId,
                            apartmentId: apt._id,
                            seniorUstaId: id || null,
                            inspectorId: row.inspector?._id || null,
                          })}
                          options={journal.people?.ustas || []}
                          optionLabel={personName}
                          placeholder="—"
                          searchPlaceholder="Устани қидириш..."
                          className="min-w-0"
                        />
                      ) : (
                        <span className="text-sm text-slate-600">{personName(row.seniorUsta)}</span>
                      )}
                    </td>
                    <td className="border-b border-r border-slate-100 px-3" style={{ minWidth: PEOPLE_W }}>
                      {canAssign ? (
                        <Combobox
                          value={row.inspector?._id || ''}
                          onChange={(id) => rowMut.mutate({
                            projectId,
                            apartmentId: apt._id,
                            seniorUstaId: row.seniorUsta?._id || null,
                            inspectorId: id || null,
                          })}
                          options={journal.people?.inspectors || []}
                          optionLabel={personName}
                          placeholder="—"
                          searchPlaceholder="Назоратчини қидириш..."
                          className="min-w-0"
                        />
                      ) : (
                        <span className="text-sm text-slate-600">{personName(row.inspector)}</span>
                      )}
                    </td>
                    {groups.flatMap(([group, types]) => {
                      const cols = types.length ? types : [{ _id: `${group}-empty`, empty: true }];
                      return cols.map((t) => {
                        if (t.empty) {
                          return (
                            <td key={t._id} className="border-b border-l border-slate-100 bg-slate-50/40" style={{ minWidth: COL_W, height: ROW_H }} />
                          );
                        }
                        const key = cellKey(apt._id, t._id);
                        const cell = journal.cells?.[key];
                        const isOpen = openCell?.apt === apt._id && openCell?.type === t._id;
                        const locked = Boolean(cell?.closedAt);
                        return (
                          <td key={t._id} className="relative border-b border-l border-slate-100 p-0" style={{ minWidth: COL_W }}>
                            <button
                              type="button"
                              disabled={percentMut.isPending || closeMut.isPending}
                              onClick={() => setOpenCell(isOpen ? null : { apt: apt._id, type: t._id })}
                              className={cn(
                                'flex w-full items-center justify-center px-2 text-center',
                                locked ? 'bg-emerald-50' : 'hover:bg-blue-50',
                              )}
                              style={{ height: ROW_H }}
                            >
                              <CellFace cell={cell} />
                            </button>
                            {isOpen && (
                              <div
                                ref={popRef}
                                className="absolute left-1/2 top-full z-30 w-56 -translate-x-1/2 rounded-xl border border-slate-200 bg-white p-3 shadow-xl"
                              >
                                <p className="mb-2 text-[11px] font-semibold text-slate-700">{t.name} · {apt.number}</p>
                                {(isUsta || ['admin', 'super_admin'].includes(role)) && (
                                  <PercentPicker
                                    label="Уста %"
                                    value={cell?.ustaPercent}
                                    disabled={locked}
                                    onPick={(p) => pickPercent(apt._id, t._id, 'usta', p)}
                                  />
                                )}
                                {(isInspector || ['admin', 'super_admin'].includes(role)) && (
                                  <div className="mt-2">
                                    <PercentPicker
                                      label="Назоратчи %"
                                      value={cell?.inspectorPercent}
                                      disabled={locked}
                                      onPick={(p) => pickPercent(apt._id, t._id, 'inspector', p)}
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
                                      apartmentId: apt._id,
                                      workTypeId: t._id,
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
                              </div>
                            )}
                          </td>
                        );
                      });
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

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
