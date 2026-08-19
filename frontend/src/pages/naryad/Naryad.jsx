import { useQuery } from '@tanstack/react-query';
import { Ruler } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { EmptyState } from '../../components/common/EmptyState';
import { PageSkeleton } from '../../components/common/Skeleton';
import { formatDateTime } from '../../utils/format';
import { floorLabel } from '../../components/common/qrLabel';

function personName(p) {
  if (!p) return '—';
  return `${p.firstName || ''} ${p.lastName || ''}`.trim() || '—';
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
      subtitle="Фақат сифат назоратчиси ёпган ишлар. Ўлчов (м²) кейинги қадам — меҳнат шу ердан ёзилади."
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
                <tr key={row._id} className="border-t border-slate-100">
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
                  </td>
                  <td className="px-4 py-3 text-slate-600">{personName(row.closedBy)}</td>
                  <td className="px-4 py-3 text-slate-500">{formatDateTime(row.closedAt)}</td>
                  <td className="px-4 py-3 text-[11px] text-amber-700">Кутилмоқда (меҳнат ТЗ §3)</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PageWrapper>
  );
}
