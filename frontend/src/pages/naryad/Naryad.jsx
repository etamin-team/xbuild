import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ruler } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { EmptyState } from '../../components/common/EmptyState';
import { PageSkeleton } from '../../components/common/Skeleton';
import { Button } from '../../components/common/Button';
import { useNotify } from '../../hooks/useNotify';
import { formatDateTime } from '../../utils/format';
import { floorLabel } from '../../components/common/qrLabel';

function personName(p) {
  if (!p) return '—';
  return `${p.firstName || ''} ${p.lastName || ''}`.trim() || '—';
}

function workUnit(row) {
  return row.unit || row.workType?.unit || 'м²';
}

function NaryadRow({ row }) {
  const notify = useNotify();
  const qc = useQueryClient();
  const unit = workUnit(row);
  const areaHint = unit === 'м²' && row.apartment?.area > 0 ? row.apartment.area : null;
  const [qty, setQty] = useState('');

  const saveMut = useMutation({
    mutationFn: () => api.post(`/work-journal/naryad/${row._id}`, { qty: Number(qty) }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['naryad-queue'] });
      notify.success(res?.message || 'Ўлчов сақланди');
    },
    onError: (e) => {
      qc.invalidateQueries({ queryKey: ['naryad-queue'] });
      notify.error(e.message || 'Ўлчов сақланмади');
    },
  });

  const qtyNum = Number(qty);
  const canSave = Number.isFinite(qtyNum) && qtyNum > 0;

  return (
    <tr className="border-t border-slate-100">
      <td className="px-4 py-3 font-medium text-slate-800">
        {row.project?.name || row.project?.blockName || '—'}
      </td>
      <td className="px-4 py-3 text-slate-600">
        {floorLabel(row.apartment?.floor ?? row.floorNumber)}
      </td>
      <td className="px-4 py-3 font-semibold">{row.apartment?.number || '—'}</td>
      <td className="px-4 py-3">
        <span className="text-[10px] text-slate-400">{row.workType?.groupName} · </span>
        {row.workType?.name || '—'}
        <span className="ml-1 text-[10px] font-semibold text-slate-400">{unit}</span>
      </td>
      <td className="px-4 py-3 text-slate-600">{personName(row.closedBy)}</td>
      <td className="px-4 py-3 text-slate-500">{formatDateTime(row.closedAt)}</td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-2">
          <input
            type="number"
            min="0"
            step="any"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            placeholder={unit}
            className="w-24 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-right focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
          />
          <span className="text-[11px] font-medium text-slate-500">{unit}</span>
          {areaHint != null && (
            <span className="text-[10px] text-slate-400">хонадон {areaHint} м²</span>
          )}
          <Button
            size="sm"
            disabled={!canSave}
            loading={saveMut.isPending}
            onClick={() => saveMut.mutate()}
          >
            Сақлаш
          </Button>
        </div>
      </td>
    </tr>
  );
}

export default function Naryad() {
  const { data: items = [], isLoading } = useQuery({
    queryKey: ['naryad-queue'],
    queryFn: () => api.get('/work-journal/naryad'),
    select: (r) => r.data || [],
  });

  return (
    <PageWrapper
      title="Наряд"
      subtitle="Фақат ёпилган иш. Нарядчик иш ҳажмини ёзади (м², м, дона) — материални эмас. Шу сон меҳнат ва маошга тушади."
    >
      {isLoading ? (
        <PageSkeleton filters={false} />
      ) : !items.length ? (
        <EmptyState
          icon={Ruler}
          title="Ёпилган иш йўқ"
          description="Нарядчик фақат ёпилган ишни кўради. Журналда 100% қўйилиб, назоратчи «ёпиш» босгач қатор шу ерга тушади."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Блок</th>
                <th className="px-4 py-3">Қават</th>
                <th className="px-4 py-3">Хонадон</th>
                <th className="px-4 py-3">Иш</th>
                <th className="px-4 py-3">Ёпган</th>
                <th className="px-4 py-3">Вақт</th>
                <th className="px-4 py-3">Ўлчов</th>
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <NaryadRow key={row._id} row={row} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PageWrapper>
  );
}
