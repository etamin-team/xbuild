import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ruler, Undo2 } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { EmptyState } from '../../components/common/EmptyState';
import { PageSkeleton } from '../../components/common/Skeleton';
import { Button } from '../../components/common/Button';
import { useNotify } from '../../hooks/useNotify';
import { useConfirm } from '../../hooks/useConfirm';
import { formatCurrency, formatDateTime } from '../../utils/format';
import { floorLabel } from '../../components/common/qrLabel';

function personName(p) {
  if (!p) return '—';
  return `${p.firstName || ''} ${p.lastName || ''}`.trim() || '—';
}

function placeLabel(row) {
  if (row.apartment?.number) return row.apartment.number;
  if (row.corridorFloor != null) return 'Коридор';
  return '—';
}

function workUnit(row) {
  return row.unit || row.workType?.unit || 'м²';
}

function blockName(row) {
  return row.project?.name || row.project?.blockName || '—';
}

function sourceLabel(source) {
  if (source === 'floor-smeta') return 'қават сметаси';
  if (source === 'stage-smeta') return 'босқич сметаси';
  return '';
}

function RateHint({ rate, unit, qty }) {
  if (!rate) {
    return <p className="mt-1 text-[11px] text-slate-400">Нарх смета меҳнатидан. Омбордан эмас.</p>;
  }
  if (!rate.matched || !(rate.unitPrice > 0)) {
    return (
      <p className="mt-1 text-[11px] font-medium text-amber-700">
        Сметада шу ном билан меҳнат йўқ. Ўлчов сақланмайди — аввал прораб ставка қўйсин.
      </p>
    );
  }
  const qtyNum = Number(qty);
  const hasQty = Number.isFinite(qtyNum) && qtyNum > 0;
  const amount = hasQty ? Math.round(qtyNum * rate.unitPrice) : null;
  return (
    <p className="mt-1 text-[11px] text-slate-500">
      Смета: {formatCurrency(rate.unitPrice)} / {unit}
      {rate.itemDescription ? ` · ${rate.itemDescription}` : ''}
      {sourceLabel(rate.source) ? ` · ${sourceLabel(rate.source)}` : ''}
      {amount != null ? ` → ${formatCurrency(amount)}` : ''}
    </p>
  );
}

function NaryadRow({ row }) {
  const notify = useNotify();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const unit = workUnit(row);
  const areaHint = unit === 'м²' && row.apartment?.area > 0 ? row.apartment.area : null;
  const [qty, setQty] = useState('');
  const rate = row.rate;

  const saveMut = useMutation({
    mutationFn: () => api.post(`/work-journal/naryad/${row._id}`, { qty: Number(qty) }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['naryad-queue'] });
      qc.invalidateQueries({ queryKey: ['naryad-measured'] });
      const amount = Number(res?.data?.amount || 0);
      notify.success(
        amount > 0
          ? `Ўлчов сақланди — ${formatCurrency(amount)}`
          : (res?.message || 'Ўлчов сақланди'),
      );
    },
    onError: (e) => {
      qc.invalidateQueries({ queryKey: ['naryad-queue'] });
      notify.error(e.message || 'Ўлчов сақланмади');
    },
  });

  const qtyNum = Number(qty);
  const hasRate = Boolean(rate?.matched && rate.unitPrice > 0);
  const canSave = Number.isFinite(qtyNum) && qtyNum > 0 && hasRate;

  const handleSave = async () => {
    if (!hasRate) {
      notify.error('Сметада шу иш учун меҳнат нархи йўқ');
      return;
    }
    if (!canSave) return;
    const work = row.workType?.name || 'Иш';
    const apt = placeLabel(row);
    const message = `${work} · хонадон ${apt}\n${qtyNum} ${unit} × ${formatCurrency(rate.unitPrice)} = ${formatCurrency(Math.round(qtyNum * rate.unitPrice))}`;
    const ok = await confirm({
      title: 'Ўлчовни сақлаш',
      message,
      confirmText: 'Сақлаш',
    });
    if (ok) saveMut.mutate();
  };

  return (
    <tr className="border-t border-slate-100">
      <td className="px-4 py-3 font-medium text-slate-800">{blockName(row)}</td>
      <td className="px-4 py-3 text-slate-600">
        {floorLabel(row.apartment?.floor ?? row.corridorFloor ?? row.floorNumber)}
      </td>
      <td className="px-4 py-3 font-semibold">{placeLabel(row)}</td>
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
            type="button"
            size="sm"
            disabled={!canSave}
            loading={saveMut.isPending}
            onClick={handleSave}
          >
            Сақлаш
          </Button>
        </div>
        <RateHint rate={rate} unit={unit} qty={qty} />
      </td>
    </tr>
  );
}

function payrollBadge(status) {
  if (status === 'paid') return { text: 'Тўланди', cls: 'bg-emerald-50 text-emerald-700' };
  if (status === 'planned') return { text: 'Режада', cls: 'bg-slate-100 text-slate-700' };
  if (status === 'missing') return { text: 'Маош йўқ', cls: 'bg-amber-50 text-amber-700' };
  return { text: 'Нарх йўқ', cls: 'bg-slate-50 text-slate-500' };
}

function MeasuredRow({ row }) {
  const notify = useNotify();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const unit = workUnit(row);
  const badge = payrollBadge(row.payrollStatus);

  const returnMut = useMutation({
    mutationFn: () => api.post(`/work-journal/naryad/${row._id}/return`, {}),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['naryad-queue'] });
      qc.invalidateQueries({ queryKey: ['naryad-measured'] });
      notify.success(res?.message || 'Ўлчов бекор қилинди');
    },
    onError: (e) => notify.error(e.message || 'Қайтариб бўлмади'),
  });

  const handleReturn = async () => {
    const ok = await confirm({
      title: 'Ўлчовни бекор қилиш',
      message: `${row.workType?.name || 'Иш'} · ${placeLabel(row)}\n${row.naryadQty} ${unit} ва режадаги маош ўчирилади. Қатор яна нарядга қайтади.`,
      confirmText: 'Бекор қилиш',
      variant: 'warning',
    });
    if (ok) returnMut.mutate();
  };

  return (
    <tr className="border-t border-slate-100">
      <td className="px-4 py-3 font-medium text-slate-800">{blockName(row)}</td>
      <td className="px-4 py-3 text-slate-600">
        {floorLabel(row.apartment?.floor ?? row.corridorFloor ?? row.floorNumber)}
      </td>
      <td className="px-4 py-3 font-semibold">{placeLabel(row)}</td>
      <td className="px-4 py-3">
        <span className="text-[10px] text-slate-400">{row.workType?.groupName} · </span>
        {row.workType?.name || '—'}
      </td>
      <td className="px-4 py-3 text-right font-semibold text-slate-800">
        {row.naryadQty} {unit}
      </td>
      <td className="px-4 py-3 text-slate-500">
        {row.unitPrice > 0 ? `${formatCurrency(row.unitPrice)} / ${unit}` : '—'}
      </td>
      <td className="px-4 py-3 text-right font-semibold">
        {row.amount > 0 ? formatCurrency(row.amount) : '—'}
      </td>
      <td className="px-4 py-3">
        <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
          {badge.text}
        </span>
      </td>
      <td className="px-4 py-3 text-right">
        {row.canReturn ? (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            icon={<Undo2 size={13} />}
            loading={returnMut.isPending}
            onClick={handleReturn}
          >
            Қайтариш
          </Button>
        ) : (
          <span className="text-[11px] text-slate-400">Тўланган</span>
        )}
      </td>
    </tr>
  );
}

export default function Naryad() {
  const [tab, setTab] = useState('queue');

  const queueQuery = useQuery({
    queryKey: ['naryad-queue'],
    queryFn: () => api.get('/work-journal/naryad'),
    select: (r) => r.data || [],
  });

  const measuredQuery = useQuery({
    queryKey: ['naryad-measured'],
    queryFn: () => api.get('/work-journal/naryad/measured'),
    select: (r) => r.data || [],
  });

  const items = tab === 'queue' ? (queueQuery.data || []) : (measuredQuery.data || []);
  const isLoading = tab === 'queue' ? queueQuery.isLoading : measuredQuery.isLoading;

  return (
    <PageWrapper
      title="Наряд"
      subtitle="Журналдаги ҳар бир иш тури сметада шу ном билан меҳнат ставкасига эга бўлиши шарт. Йўқ бўлса ўлчов сақланмайди."
    >
      <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
        Сметадаги бутун меҳнат рўйхати журналга кўчирилмайди. Фақат журналдагги иш тури — сметада <b>худди шу ном</b> билан ставка.
        Хато ўлчов: <b>Ўлчанган → Қайтариш</b>, агар бухгалтер ҳали тўламаса.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'queue', label: `Кутилмоқда (${queueQuery.data?.length || 0})` },
          { id: 'measured', label: `Ўлчанган (${measuredQuery.data?.length || 0})` },
        ].map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => setTab(option.id)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              tab === option.id
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <PageSkeleton filters={false} />
      ) : !items.length ? (
        <EmptyState
          icon={Ruler}
          title={tab === 'queue' ? 'Ёпилган иш йўқ' : 'Ўлчанган иш йўқ'}
          description={
            tab === 'queue'
              ? 'Нарядчик фақат ёпилган ишни кўради. Журналда 100% қўйилиб, назоратчи «ёпиш» босгач қатор шу ерга тушади.'
              : 'Сақланган ўлчовлар шу ерда. Хато бўлса қайтариб, қайта ёзиш мумкин — агар маош ҳали тўланмаган бўлса.'
          }
        />
      ) : tab === 'queue' ? (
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
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Блок</th>
                  <th className="px-4 py-3">Қават</th>
                  <th className="px-4 py-3">Хонадон</th>
                  <th className="px-4 py-3">Иш</th>
                  <th className="px-4 py-3 text-right">Ўлчов</th>
                  <th className="px-4 py-3">Смета нархи</th>
                  <th className="px-4 py-3 text-right">Сумма</th>
                  <th className="px-4 py-3">Маош</th>
                  <th className="px-4 py-3 text-right">Амал</th>
                </tr>
              </thead>
              <tbody>
                {items.map((row) => (
                  <MeasuredRow key={row._id} row={row} />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </PageWrapper>
  );
}
