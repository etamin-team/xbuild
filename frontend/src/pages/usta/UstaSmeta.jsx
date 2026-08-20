import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardList, Undo2 } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { PageSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { Button } from '../../components/common/Button';
import { StageProgressHeader, LaborPctButtons, formatPct } from '../../components/smeta/StageProgressHeader';
import { useAuthStore } from '../../store/authStore';
import { useNotify } from '../../hooks/useNotify';
import { floorLabelFor } from '../../components/common/qrLabel';
import { GENERAL_FLOOR_LABEL } from '../../constants/stageFloorBinding';

function projectIdOf(stage) {
  const p = stage?.projectId;
  if (!p) return '';
  return typeof p === 'string' ? p : String(p._id || p.id || '');
}

export default function UstaSmeta() {
  const notify = useNotify();
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const blocks = user?.assignedBlocks || [];
  const [openId, setOpenId] = useState('');
  const [returnQty, setReturnQty] = useState({});

  const { data: stages = [], isLoading } = useQuery({
    queryKey: ['usta-smeta-stages'],
    queryFn: () => api.get('/stages?limit=100'),
    select: (r) => r?.data || [],
  });

  const laborMut = useMutation({
    mutationFn: ({ stageId, itemId, laborPct }) => api.put(`/stages/${stageId}/smeta/labor-pct`, { itemId, laborPct }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['usta-smeta-stages'] });
      notify.success('Меҳнат сақланди');
    },
    onError: (e) => notify.error(e.message || 'Хато'),
  });

  const returnMut = useMutation({
    mutationFn: (payload) => api.post('/custody/site-return', payload),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['usta-smeta-stages'] });
      notify.success(res?.message || 'Омборчига юборилди');
    },
    onError: (e) => notify.error(e.message || 'Хато'),
  });

  const grouped = useMemo(() => {
    const map = new Map();
    for (const st of stages) {
      const pid = projectIdOf(st);
      const name = typeof st.projectId === 'object' ? (st.projectId?.name || 'Блок') : 'Блок';
      if (!map.has(pid)) map.set(pid, { id: pid, name, stages: [] });
      map.get(pid).stages.push(st);
    }
    return Array.from(map.values());
  }, [stages]);

  if (!blocks.length) {
    return (
      <PageWrapper title="Смета иши" subtitle="Фақат бириктирилган блоклар">
        <EmptyState
          icon={ClipboardList}
          title="Блок бириктирилмаган"
          description="Админ камида 1 та блок қўйиши керак"
        />
      </PageWrapper>
    );
  }

  return (
    <PageWrapper title="Смета иши" subtitle="Ўз блокларингиз: меҳнат 0/50/100 ва ортиқча қайтариш">
      {isLoading ? <PageSkeleton filters={false} body="table" rows={4} /> : grouped.length === 0 ? (
        <EmptyState icon={ClipboardList} title="Босқич йўқ" description="Бу блокларда смета босқичи йўқ" />
      ) : (
        <div className="space-y-4">
          {grouped.map((g) => (
            <div key={g.id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-100 font-semibold text-sm text-slate-800">
                {g.name}
              </div>
              <div className="divide-y divide-slate-50">
                {g.stages.map((st) => {
                  const open = openId === st._id;
                  const floor = st.floorNumber == null || st.floorNumber === ''
                    ? GENERAL_FLOOR_LABEL
                    : floorLabelFor(st.projectId, st.floorNumber);
                  return (
                    <div key={st._id} className="px-4 py-3">
                      <button type="button" onClick={() => setOpenId(open ? '' : st._id)} className="w-full text-left">
                        <div className="flex items-start justify-between gap-3 flex-wrap">
                          <div>
                            <p className="text-sm font-bold text-slate-900">{st.name}</p>
                            <p className="text-[11px] text-slate-400">{floor}</p>
                          </div>
                          <StageProgressHeader progress={st.smetaProgress} />
                        </div>
                      </button>
                      {open && (
                        <div className="mt-3 space-y-3">
                          {(st.smetaItems || []).filter((it) => it.category === 'labor').map((it) => (
                            <div key={it._id} className="flex items-center justify-between gap-2 text-xs bg-violet-50 rounded-xl px-3 py-2">
                              <span className="font-medium text-slate-800">{it.description}</span>
                              <LaborPctButtons
                                value={it.laborPct}
                                onChange={(n) => laborMut.mutate({ stageId: st._id, itemId: it._id, laborPct: n })}
                                disabled={laborMut.isPending}
                              />
                            </div>
                          ))}
                          {(st.smetaProgress?.materials || []).filter((m) => m.materialId).map((m) => {
                            const item = (st.smetaItems || []).find((it) => String(it._id) === m.itemId);
                            const key = `${st._id}:${m.materialId}`;
                            return (
                              <div key={m.itemId || m.materialId} className="border border-slate-100 rounded-xl px-3 py-2 text-xs space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-medium text-slate-800">{item?.description || 'Материал'}</span>
                                  <span className="text-slate-500">
                                    QR {m.usedQty}/{m.planQty} · {formatPct(m.pct)}
                                    {m.returnedQty > 0 ? ` · қайтган ${m.returnedQty}` : ''}
                                  </span>
                                </div>
                                {m.pendingReturnQty > 0 && (
                                  <p className="text-[10px] text-amber-700">Омборчи қабули кутилмоқда: {m.pendingReturnQty}</p>
                                )}
                                {m.returnableQty > 0 && (
                                  <div className="flex items-center gap-2">
                                    <input
                                      type="number"
                                      min="0"
                                      step="any"
                                      max={m.returnableQty}
                                      value={returnQty[key] ?? ''}
                                      onChange={(e) => setReturnQty((prev) => ({ ...prev, [key]: e.target.value }))}
                                      placeholder={`макс ${m.returnableQty}`}
                                      className="w-28 text-xs border border-slate-200 rounded-lg px-2 py-1.5"
                                    />
                                    <Button
                                      size="sm"
                                      variant="secondary"
                                      icon={<Undo2 size={12} />}
                                      loading={returnMut.isPending}
                                      onClick={() => {
                                        const q = Number(returnQty[key]);
                                        if (!(q > 0)) { notify.error('Миқдор киритинг'); return; }
                                        returnMut.mutate({
                                          projectId: projectIdOf(st),
                                          materialId: m.materialId,
                                          qty: q,
                                          floor: st.floorNumber,
                                        });
                                      }}
                                    >
                                      Ортиқчани қайтариш
                                    </Button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </PageWrapper>
  );
}
