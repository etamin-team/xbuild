import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LayoutGrid, Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { EmptyState } from '../../components/common/EmptyState';
import { PageSkeleton } from '../../components/common/Skeleton';
import { useAuthStore } from '../../store/authStore';
import { floorLabel } from '../../components/common/qrLabel';
import { cn } from '../../utils/cn';

const PERCENTS = [0, 50, 100];

function cellKey(aptId, typeId) {
  return `${aptId}:${typeId}`;
}

function personName(p) {
  if (!p) return '—';
  return `${p.firstName || ''} ${p.lastName || ''}`.trim() || '—';
}

function CellFace({ cell }) {
  if (cell?.closedAt) {
    return <span className="text-[11px] font-bold text-emerald-700">Битган</span>;
  }
  const u = cell?.ustaPercent;
  const n = cell?.inspectorPercent;
  if (u == null && n == null) {
    return <span className="text-slate-300">—</span>;
  }
  return (
    <div className="leading-tight text-[10px] text-slate-600">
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
  const [typeForm, setTypeForm] = useState({ name: '', groupName: '1-Этап', unit: 'м²' });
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
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['work-journal', projectId] });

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
    onSuccess: invalidate,
    onError: (e) => toast.error(e?.message || 'Сақланмади'),
  });

  const typeMut = useMutation({
    mutationFn: (body) => api.post('/work-journal/types', body),
    onSuccess: () => {
      toast.success('Иш тури қўшилди');
      setShowTypeModal(false);
      setTypeForm({ name: '', groupName: '1-Этап', unit: 'м²' });
      invalidate();
    },
    onError: (e) => toast.error(e?.message || 'Қўшиб бўлмади'),
  });

  useEffect(() => {
    const hide = (e) => {
      if (popRef.current && !popRef.current.contains(e.target)) setOpenCell(null);
    };
    document.addEventListener('mousedown', hide);
    return () => document.removeEventListener('mousedown', hide);
  }, []);

  const groups = useMemo(() => {
    const map = new Map();
    for (const t of journal?.workTypes || []) {
      if (!map.has(t.groupName)) map.set(t.groupName, []);
      map.get(t.groupName).push(t);
    }
    return [...map.entries()];
  }, [journal]);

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
      subtitle="Қават + хонадон × иш тури. Ёпиш учун сметада шу ном билан меҳнат нархи бўлиши шарт."
      actions={canManageTypes ? (
        <Button size="sm" icon={<Plus size={14} />} onClick={() => setShowTypeModal(true)}>Иш тури</Button>
      ) : null}
    >
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-xs font-semibold text-slate-500">Блок</label>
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
        <p className="text-[11px] text-slate-400">У = уста, Н = сифат назоратчиси. Битган = ёпилган (нарядчик).</p>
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
        <div className="overflow-auto rounded-2xl border border-slate-200 bg-white">
          <table className="min-w-max border-collapse text-left">
            <thead>
              <tr className="bg-slate-50">
                <th rowSpan={2} className="sticky left-0 z-20 border-b border-r border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-bold text-slate-500">Қават</th>
                <th rowSpan={2} className="sticky left-[72px] z-20 border-b border-r border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-bold text-slate-500">Хонадон</th>
                <th rowSpan={2} className="border-b border-r border-slate-200 px-3 py-2 text-[11px] font-bold text-slate-500">Уста</th>
                <th rowSpan={2} className="border-b border-r border-slate-200 px-3 py-2 text-[11px] font-bold text-slate-500">Назоратчи</th>
                {groups.map(([group, types]) => (
                  <th
                    key={group}
                    colSpan={types.length}
                    className="border-b border-l border-slate-200 px-2 py-1.5 text-center text-[11px] font-bold text-slate-700"
                  >
                    {group}
                  </th>
                ))}
              </tr>
              <tr className="bg-slate-50">
                {groups.flatMap(([, types]) => types).map((t) => (
                  <th key={t._id} className="border-b border-l border-slate-200 px-1.5 py-2 text-center text-[10px] font-semibold text-slate-500 max-w-[88px]">
                    <span className="line-clamp-2">{t.name}</span>
                    <span className="mt-0.5 block text-[9px] font-medium normal-case tracking-normal text-slate-400">{t.unit || 'м²'}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {journal.apartments.map((apt) => {
                const row = journal.rows?.[apt._id] || {};
                return (
                  <tr key={apt._id} className="hover:bg-slate-50/80">
                    <td className="sticky left-0 z-10 border-b border-r border-slate-100 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 whitespace-nowrap">
                      {floorLabel(apt.floor)}
                    </td>
                    <td className="sticky left-[72px] z-10 border-b border-r border-slate-100 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 whitespace-nowrap">
                      {apt.number}
                    </td>
                    <td className="border-b border-r border-slate-100 px-2 py-1">
                      {canAssign ? (
                        <select
                          className="w-36 rounded-md border border-slate-200 bg-white px-1 py-1 text-[11px]"
                          value={row.seniorUsta?._id || ''}
                          onChange={(e) => rowMut.mutate({
                            projectId,
                            apartmentId: apt._id,
                            seniorUstaId: e.target.value || null,
                            inspectorId: row.inspector?._id || null,
                          })}
                        >
                          <option value="">—</option>
                          {(journal.people?.ustas || []).map((u) => (
                            <option key={u._id} value={u._id}>{personName(u)}</option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-[11px] text-slate-600">{personName(row.seniorUsta)}</span>
                      )}
                    </td>
                    <td className="border-b border-r border-slate-100 px-2 py-1">
                      {canAssign ? (
                        <select
                          className="w-36 rounded-md border border-slate-200 bg-white px-1 py-1 text-[11px]"
                          value={row.inspector?._id || ''}
                          onChange={(e) => rowMut.mutate({
                            projectId,
                            apartmentId: apt._id,
                            seniorUstaId: row.seniorUsta?._id || null,
                            inspectorId: e.target.value || null,
                          })}
                        >
                          <option value="">—</option>
                          {(journal.people?.inspectors || []).map((u) => (
                            <option key={u._id} value={u._id}>{personName(u)}</option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-[11px] text-slate-600">{personName(row.inspector)}</span>
                      )}
                    </td>
                    {(journal.workTypes || []).map((t) => {
                      const key = cellKey(apt._id, t._id);
                      const cell = journal.cells?.[key];
                      const isOpen = openCell?.apt === apt._id && openCell?.type === t._id;
                      const locked = Boolean(cell?.closedAt);
                      return (
                        <td key={t._id} className="relative border-b border-l border-slate-100 p-0">
                          <button
                            type="button"
                            disabled={percentMut.isPending || closeMut.isPending}
                            onClick={() => setOpenCell(isOpen ? null : { apt: apt._id, type: t._id })}
                            className={cn(
                              'flex h-12 w-[88px] items-center justify-center px-1 text-center',
                              locked ? 'bg-emerald-50' : 'hover:bg-blue-50',
                            )}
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
        title="Янги иш тури"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowTypeModal(false)}>Бекор</Button>
            <Button
              loading={typeMut.isPending}
              onClick={() => typeMut.mutate(typeForm)}
              disabled={!typeForm.name.trim()}
            >
              Қўшиш
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
            Бу ном сметадаги меҳнат қатори билан бир хил бўлиши керак. Сметада ставка бўлмаса, назоратчи ёпиб, нарядчик ўлчай олмайди.
          </p>
          <div>
            <label className="label">Этап</label>
            <input
              className="input"
              value={typeForm.groupName}
              onChange={(e) => setTypeForm((s) => ({ ...s, groupName: e.target.value }))}
              placeholder="1-Этап"
            />
          </div>
          <div>
            <label className="label">Иш номи</label>
            <input
              className="input"
              value={typeForm.name}
              onChange={(e) => setTypeForm((s) => ({ ...s, name: e.target.value }))}
              placeholder="Акфа ромлар"
            />
          </div>
          <div>
            <label className="label">Ўлчов бирлиги</label>
            <input
              className="input"
              value={typeForm.unit}
              onChange={(e) => setTypeForm((s) => ({ ...s, unit: e.target.value }))}
              placeholder="м², м, дона"
            />
            <p className="mt-1 text-[11px] text-slate-400">Нарядчик шу бирликда ҳажм ёзади. Материал (мешок) эмас.</p>
          </div>
        </div>
      </Modal>
    </PageWrapper>
  );
}
