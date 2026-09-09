import { Package } from 'lucide-react';
import { formatCurrency, formatNumber } from '../../utils/format';

function moneyCell(value, showPrices) {
  if (!showPrices) return <span className="text-slate-300">—</span>;
  return formatCurrency(value || 0);
}

export function mergeProductRows(rows) {
  const map = new Map();
  for (const p of rows || []) {
    const key = p.materialId ? `id:${p.materialId}` : `name:${String(p.name || '').trim().toLowerCase()}`;
    const row = map.get(key) || {
      key,
      materialId: p.materialId || null,
      name: p.name || 'Маҳсулот',
      sku: p.sku || '',
      unit: p.unit || '',
      planQty: 0,
      planAmount: 0,
      usedQty: 0,
      spentAmount: 0,
    };
    row.planQty += Number(p.planQty) || 0;
    row.planAmount += Number(p.planAmount) || 0;
    row.usedQty += Number(p.usedQty) || 0;
    row.spentAmount += Number(p.spentAmount) || 0;
    if (!row.unit && p.unit) row.unit = p.unit;
    if (!row.sku && p.sku) row.sku = p.sku;
    if (row.name === 'Маҳсулот' && p.name) row.name = p.name;
    map.set(key, row);
  }
  return [...map.values()].map((row) => {
    const leftoverQty = Math.max(0, row.planQty - row.usedQty);
    const leftoverAmount = Math.max(0, row.planAmount - row.spentAmount);
    const pct = row.planAmount > 0
      ? Math.round((row.spentAmount / row.planAmount) * 100)
      : (row.planQty > 0 ? Math.round((row.usedQty / row.planQty) * 100) : (row.spentAmount > 0 ? 999 : 0));
    return {
      ...row,
      leftoverQty,
      leftoverAmount,
      pct,
      unplanned: !(row.planAmount > 0 || row.planQty > 0) && (row.spentAmount > 0 || row.usedQty > 0),
    };
  }).sort((a, b) => b.spentAmount - a.spentAmount || String(a.name).localeCompare(String(b.name), 'uz'));
}

export function productTotals(rows) {
  return {
    planQty: (rows || []).reduce((s, p) => s + (Number(p.planQty) || 0), 0),
    planAmount: (rows || []).reduce((s, p) => s + (Number(p.planAmount) || 0), 0),
    usedQty: (rows || []).reduce((s, p) => s + (Number(p.usedQty) || 0), 0),
    spentAmount: (rows || []).reduce((s, p) => s + (Number(p.spentAmount) || 0), 0),
  };
}

function qtyCell(value, unit) {
  if (!(Number(value) > 0) && value !== 0) return <span className="text-slate-300">—</span>;
  return (
    <span>
      {formatNumber(value)}
      {unit ? <span className="ml-0.5 text-slate-400">{unit}</span> : null}
    </span>
  );
}

export function ProductSpendTable({
  title,
  subtitle,
  products,
  totals,
  showPrices = true,
  emptyText = 'Маҳсулот харажати йўқ',
}) {
  const rows = products || [];
  if (!rows.length) {
    return (
      <div className="flex flex-col items-center justify-center py-12 bg-white rounded-2xl border border-dashed border-slate-200">
        <Package size={28} className="text-slate-300 mb-2" />
        <p className="text-sm font-semibold text-slate-600">{emptyText}</p>
        {subtitle ? <p className="text-xs text-slate-400 mt-1">{subtitle}</p> : null}
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      {(title || subtitle) && (
        <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50">
          {title ? (
            <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
              <Package size={14} className="text-indigo-500" />
              {title}
            </h3>
          ) : null}
          {subtitle ? <p className="text-[11px] text-slate-400 mt-0.5">{subtitle}</p> : null}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/60">
              <th className="text-left px-4 py-2.5 text-[10px] font-bold text-slate-400 uppercase tracking-wide">Маҳсулот</th>
              <th className="text-right px-4 py-2.5 text-[10px] font-bold text-slate-400 uppercase tracking-wide">Режа</th>
              <th className="text-right px-4 py-2.5 text-[10px] font-bold text-slate-400 uppercase tracking-wide">Кетган</th>
              {showPrices && (
                <>
                  <th className="text-right px-4 py-2.5 text-[10px] font-bold text-slate-400 uppercase tracking-wide">Режа пул</th>
                  <th className="text-right px-4 py-2.5 text-[10px] font-bold text-slate-400 uppercase tracking-wide">Кетган пул</th>
                  <th className="text-right px-4 py-2.5 text-[10px] font-bold text-slate-400 uppercase tracking-wide">Қолдиқ</th>
                </>
              )}
              <th className="text-center px-4 py-2.5 text-[10px] font-bold text-slate-400 uppercase tracking-wide w-[72px]">%</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {rows.map((row) => {
              const over = row.planAmount > 0 && row.spentAmount > row.planAmount;
              const overQty = row.planQty > 0 && row.usedQty > row.planQty;
              return (
                <tr key={row.key} className={`${over || overQty ? 'bg-red-50/40' : row.unplanned ? 'bg-amber-50/40' : ''} hover:bg-slate-50/40`}>
                  <td className="px-4 py-2.5">
                    <p className="font-semibold text-slate-800">{row.name}</p>
                    <p className="text-[10px] text-slate-400">
                      {row.sku ? `${row.sku} · ` : ''}
                      {row.unit || '—'}
                      {row.unplanned ? ' · режасиз' : ''}
                    </p>
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-600">{qtyCell(row.planQty, row.unit)}</td>
                  <td className={`px-4 py-2.5 text-right font-semibold ${overQty ? 'text-red-600' : 'text-slate-800'}`}>
                    {qtyCell(row.usedQty, row.unit)}
                  </td>
                  {showPrices && (
                    <>
                      <td className="px-4 py-2.5 text-right text-slate-600">{moneyCell(row.planAmount, true)}</td>
                      <td className={`px-4 py-2.5 text-right font-bold ${over ? 'text-red-600' : 'text-slate-800'}`}>
                        {moneyCell(row.spentAmount, true)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-600">{moneyCell(row.leftoverAmount, true)}</td>
                    </>
                  )}
                  <td className="px-4 py-2.5 text-center">
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-lg ${
                      over || overQty ? 'text-red-700 bg-red-100'
                        : row.pct >= 80 ? 'text-amber-700 bg-amber-100'
                          : 'text-slate-600 bg-slate-100'
                    }`}>
                      {row.planAmount > 0 || row.planQty > 0 ? `${Math.min(row.pct, 999)}%` : '—'}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
          {totals && (
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50">
                <td className="px-4 py-3 font-bold text-slate-800">ЖАМИ</td>
                <td className="px-4 py-3 text-right font-semibold text-slate-700">{formatNumber(totals.planQty || 0)}</td>
                <td className="px-4 py-3 text-right font-bold text-slate-800">{formatNumber(totals.usedQty || 0)}</td>
                {showPrices && (
                  <>
                    <td className="px-4 py-3 text-right font-bold text-indigo-700">{formatCurrency(totals.planAmount || 0)}</td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900">{formatCurrency(totals.spentAmount || 0)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-600">
                      {formatCurrency(Math.max(0, (totals.planAmount || 0) - (totals.spentAmount || 0)))}
                    </td>
                  </>
                )}
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
