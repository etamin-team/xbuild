import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Layers, Package, Users, Wrench, Truck, ClipboardList, Briefcase,
  Plus, Trash2, ChevronDown, ChevronRight, Receipt, Loader2,
  CalendarCheck2, TrendingUp, TrendingDown, Minus, Building2,
  CircleCheck, X, Search, AlertTriangle, Pencil, ArrowLeft,
  BarChart3, Clock, CheckCircle2, ShieldCheck, FileSpreadsheet,
  ClipboardEdit, LayoutList, Wand2, RefreshCw, Hash,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import api from '../../api';
import { formatCurrency, formatDate } from '../../utils/format';
import { costPerLivingSqm, LIVING_AREA_MISSING } from '../../utils/livingArea';
import { StageProgressHeader, LaborPctButtons, formatPct } from '../../components/smeta/StageProgressHeader';
import { useAuthStore } from '../../store/authStore';
import { useNotify } from '../../hooks/useNotify';
import { useConfirm } from '../../hooks/useConfirm';
import { SumInput } from '../../components/common/SumInput';
import { canViewProductPrices } from '../../utils/priceVisibility';
import { SmetaMaterialPicker, useSmetaMaterialCatalog } from './SmetaMaterialPicker';
import { StageFloorAssign } from './StageFloorAssign';
import { GENERAL_FLOOR_LABEL } from '../../constants/stageFloorBinding';
import { floorLabelFor } from '../../components/common/qrLabel';
import {
  materialFromSmetaItem,
  materialIdFromSmetaItem,
  smetaItemDisplayName,
  hasUnlinkedSmetaMaterials,
} from '../../utils/materialCard';
import { stageOmborHelp, OMBOR_REVOKE_MESSAGE } from '../../constants/smetaApprove';
import { ProductSpendTable } from '../../components/smeta/ProductSpendTable';

const CATS = [
  { value: 'materials', label: 'Материаллар', icon: Package, badge: 'bg-blue-100 text-blue-700', bar: 'bg-blue-500' },
  { value: 'labor', label: 'Меҳнат', icon: Users, badge: 'bg-violet-100 text-violet-700', bar: 'bg-violet-500' },
  { value: 'equipment', label: 'Техника', icon: Wrench, badge: 'bg-amber-100 text-amber-700', bar: 'bg-amber-500' },
  { value: 'logistics', label: 'Логистика', icon: Truck, badge: 'bg-sky-100 text-sky-700', bar: 'bg-sky-500' },
  { value: 'admin', label: 'Бошқарув', icon: ClipboardList, badge: 'bg-slate-100 text-slate-600', bar: 'bg-slate-400' },
  { value: 'other', label: 'Бошқа', icon: Briefcase, badge: 'bg-gray-100 text-gray-600', bar: 'bg-gray-400' },
];
const EXPENSE_FORM_CATS = CATS.filter((c) => c.value !== 'labor');
const CAT = Object.fromEntries(CATS.map(c => [c.value, c]));

const STATUS_META = {
  pending: { label: 'Кутилмоқда', color: 'text-slate-500', bg: 'bg-slate-100' },
  in_progress: { label: 'Жараёнда', color: 'text-blue-600', bg: 'bg-blue-100' },
  completed: { label: 'Тугалланган', color: 'text-emerald-600', bg: 'bg-emerald-100' },
  delayed: { label: 'Кечиккан', color: 'text-amber-600', bg: 'bg-amber-100' },
  cancelled: { label: 'Бекор', color: 'text-red-500', bg: 'bg-red-100' },
};

const STAGE_TYPE_META = {
  site_preparation: { label: 'Майдонни тайёрлаш', icon: '🏗️' },
  foundation:       { label: 'Пойдевор',           icon: '⚒️' },
  frame:            { label: 'Каркас монтажи',      icon: '🏢' },
  walls:            { label: 'Деворлар',            icon: '🧱' },
  roofing:          { label: 'Том ёпиш',            icon: '🏠' },
  engineering:      { label: 'Инженерлик',          icon: '⚙️' },
  finishing:        { label: 'Таъмир ва безак',     icon: '🎨' },
  handover:         { label: 'Топшириш',            icon: '📋' },
  custom:           { label: 'Бошқа',               icon: '📌' },
};
const STAGE_TYPE_ORDER = Object.keys(STAGE_TYPE_META);

function stageUnitLabel(stage) {
  if (stage?.floorNumber == null || stage.floorNumber === '') return GENERAL_FLOOR_LABEL;
  return floorLabelFor(stage.projectId, stage.floorNumber);
}

function groupStagesByType(stages) {
  const map = new Map();
  (stages || []).forEach((s) => {
    const custom = String(s.customTypeName || '').trim();
    const t = s.type === 'custom' && custom ? `custom:${custom}` : (s.type || 'custom');
    if (!map.has(t)) map.set(t, []);
    map.get(t).push(s);
  });
  return [...map.keys()]
    .sort((a, b) => {
      const ka = a.startsWith('custom:') ? 'custom' : a;
      const kb = b.startsWith('custom:') ? 'custom' : b;
      const ia = STAGE_TYPE_ORDER.indexOf(ka);
      const ib = STAGE_TYPE_ORDER.indexOf(kb);
      if (ia !== ib) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      return String(a).localeCompare(String(b));
    })
    .map((type) => {
      const customLabel = type.startsWith('custom:') ? type.slice(7) : '';
      const base = STAGE_TYPE_META[type] || STAGE_TYPE_META.custom;
      return {
        type,
        meta: customLabel ? { ...base, label: customLabel } : base,
        stages: map.get(type).slice().sort((a, b) => {
          const fa = a.floorNumber == null || a.floorNumber === '' ? -10000 : Number(a.floorNumber);
          const fb = b.floorNumber == null || b.floorNumber === '' ? -10000 : Number(b.floorNumber);
          if (fa !== fb) return fa - fb;
          return String(a.name || '').localeCompare(String(b.name || ''));
        }),
      };
    });
}

function makeRow(cat = 'materials') {
  return { _key: Date.now() + Math.random(), category: cat, description: '', materialId: '', warehouseId: '', qty: '', unit: '', unitPrice: '', amount: '', notes: '', manufacturer: '', smetaItemId: '' };
}

function MultiRowForm({ stageId, projectId, onSaved, stockItems, stockLoading, smetaItems = [] }) {
  const notify = useNotify();
  const user = useAuthStore((s) => s.user);
  const canSeePrice = canViewProductPrices(user?.role);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [rows, setRows] = useState(() => EXPENSE_FORM_CATS.map(c => makeRow(c.value)));
  const [saving, setSaving] = useState(false);

  const update = (key, changes) => setRows(prev => prev.map(r => {
    if (r._key !== key) return r;
    const next = { ...r, ...changes };
    if ('qty' in changes || 'unitPrice' in changes) {
      const q = parseFloat('qty' in changes ? changes.qty : r.qty) || 0;
      const p = parseFloat('unitPrice' in changes ? changes.unitPrice : r.unitPrice) || 0;
      if (q > 0 && p > 0) next.amount = String(+(q * p).toFixed(0));
    }
    if ('materialId' in changes && changes.materialId) {
      const wid = 'warehouseId' in changes ? changes.warehouseId : r.warehouseId;
      const item = (stockItems || []).find(s => s.materialId === changes.materialId && (!wid || s.warehouseId === wid));
      if (item) {
        next.unit = item.unit || '';
        next.description = item.name;
        next.manufacturer = item.manufacturer || item.brand || '';
        if (!next.warehouseId) next.warehouseId = item.warehouseId;
        if (canSeePrice) {
          next.unitPrice = String(item.lastPurchasePrice || item.currentCost || '');
          const q = parseFloat(next.qty) || 0;
          const p = parseFloat(next.unitPrice) || 0;
          if (q > 0 && p > 0) next.amount = String(+(q * p).toFixed(0));
        } else {
          next.unitPrice = '';
          next.amount = '';
        }
      }
    }
    return next;
  }));

  const addRow = (cat = 'materials') => setRows(prev => [...prev, makeRow(cat)]);
  const removeRow = (key) => setRows(prev => prev.filter(r => r._key !== key));

  const materialRowsReady = rows.filter((r) => (
    r.category === 'materials'
    && r.description.trim()
    && r.materialId
    && r.warehouseId
    && parseFloat(r.qty) > 0
  ));
  const pricedRows = rows.filter((r) => r.description.trim() && parseFloat(r.amount) > 0 && parseFloat(r.qty) > 0);
  const validRows = canSeePrice
    ? pricedRows
    : [
      ...pricedRows.filter((r) => r.category !== 'materials'),
      ...materialRowsReady,
    ];
  const invalidQtyRows = validRows.filter(r => !(parseFloat(r.qty) > 0));
  const grandTotal = rows.reduce((s, r) => s + (parseFloat(r.amount) || 0), 0);

  const handleSave = async () => {
    if (!validRows.length) { notify.error('Камида битта ёзув тўлдирилсин'); return; }
    if (invalidQtyRows.length) {
      notify.error(`Миқдор 0 ёки манфий бўлиши мумкин эмас: ${invalidQtyRows.map(r => `"${r.description}"`).join(', ')}`);
      return;
    }
    setSaving(true);
    try {
      await api.post('/stage-expenses/batch', {
        stageId, projectId, date,
        items: validRows.filter((r) => r.category !== 'labor').map(r => ({
          category: r.category,
          description: r.description.trim(),
          materialId: r.category === 'materials' && r.materialId ? r.materialId : undefined,
          warehouseId: r.category === 'materials' && r.warehouseId ? r.warehouseId : undefined,
          qty: parseFloat(r.qty) || 1,
          unit: r.unit || '',
          unitPrice: parseFloat(r.unitPrice) || 0,
          amount: parseFloat(r.amount) || 0,
          notes: r.notes || '',
          smetaItemId: r.smetaItemId || undefined,
        })),
      });
      notify.success(`${validRows.length} та харажат сақланди`);
      setRows(EXPENSE_FORM_CATS.map(c => makeRow(c.value)));
      onSaved?.();
    } catch (e) {
      notify.error(e.message || 'Хато');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-4">
        <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
          <Plus size={14} className="text-blue-500" />Харажатлар қўшиш
        </h3>
        <p className="text-[11px] text-violet-700 bg-violet-50 border border-violet-100 rounded-lg px-2.5 py-1">
          Меҳнат қўлда ёзилмайди — фақат Наряд ўлчовидан
        </p>
        <div className="flex items-center gap-3">
          <label className="text-xs text-slate-500 font-medium">Сана</label>
          <input type="date" value={date} onChange={e => setDate(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white" />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs min-w-[720px]">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/60">
              <th className="text-left px-3 py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wide w-[130px]">Тоифа</th>
              <th className="text-left px-3 py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wide">Материал / Тавсиф</th>
              <th className="text-right px-3 py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wide w-[80px]">Миқдор</th>
              <th className="text-left px-3 py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wide w-[65px]">Ўлчов</th>
              <th className="text-right px-3 py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wide w-[120px]">Бирлик нарх</th>
              <th className="text-right px-3 py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wide w-[130px]">Сумма</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {rows.map((row) => {
              const matStock = row.category === 'materials' ? (stockItems || []).filter(s => s.currentStock > 0) : [];
              const selStock = matStock.find(s => s.materialId === row.materialId && s.warehouseId === row.warehouseId);
              const lowStock = selStock && (parseFloat(row.qty) || 0) > selStock.currentStock;

              return (
                <tr key={row._key} className="hover:bg-slate-50/40 transition-colors">
                  <td className="px-2 py-2">
                    <select value={row.category}
                      onChange={e => update(row._key, { category: e.target.value, materialId: '', warehouseId: '', description: '', unit: '', unitPrice: '', amount: '' })}
                      className="w-full text-xs border border-slate-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-200 bg-white">
                      {EXPENSE_FORM_CATS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                    </select>
                  </td>

                  <td className="px-2 py-2">
                    {row.category === 'materials' ? (
                      <div className="space-y-1.5">
                        {stockLoading ? (
                          <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg">
                            <Loader2 size={11} className="text-slate-400 animate-spin shrink-0" />
                            <span className="text-xs text-slate-400">Склад юкланмоқда...</span>
                          </div>
                        ) : matStock.length === 0 ? (
                          <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg">
                            <AlertTriangle size={11} className="text-amber-500 shrink-0" />
                            <span className="text-xs text-amber-700 font-medium">Складда материал йўқ</span>
                            <a href="/warehouse" className="ml-auto text-[11px] text-blue-500 hover:underline font-medium">Складга ўтиш →</a>
                          </div>
                        ) : (
                          <select
                            value={`${row.materialId}||${row.warehouseId}`}
                            onChange={e => {
                              const [mid, wid] = e.target.value.split('||');
                              const materialId = mid === 'none' ? '' : mid;
                              const warehouseId = wid === 'none' ? '' : wid;
                              const hits = (smetaItems || []).filter((it) => (
                                it.category === 'materials'
                                && String(it.materialId?._id || it.materialId || '') === String(materialId)
                              ));
                              update(row._key, {
                                materialId,
                                warehouseId,
                                smetaItemId: hits.length === 1 ? String(hits[0]._id) : '',
                              });
                            }}
                            className={`w-full text-xs border rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-200 bg-white ${lowStock ? 'border-red-300 bg-red-50' : 'border-slate-200'}`}
                          >
                            <option value="none||none">— Материал танланг ({matStock.length} та) —</option>
                            {matStock.map(s => (
                              <option key={`${s.materialId}||${s.warehouseId}`} value={`${s.materialId}||${s.warehouseId}`}>
                                {s.name}  ·  {s.currentStock} {s.unit}  ·  {s.warehouseName}
                              </option>
                            ))}
                          </select>
                        )}

                        {row.materialId && !stockLoading && (
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {selStock && (
                                <div className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] shrink-0 ${
                                  lowStock
                                    ? 'bg-red-50 border-red-200'
                                    : selStock.currentStock < 20
                                      ? 'bg-amber-50 border-amber-200'
                                      : 'bg-emerald-50 border-emerald-200'
                                }`}>
                                  <Package size={9} className={lowStock ? 'text-red-400' : selStock.currentStock < 20 ? 'text-amber-500' : 'text-emerald-500'} />
                                  <span className={`font-bold whitespace-nowrap ${lowStock ? 'text-red-600' : selStock.currentStock < 20 ? 'text-amber-700' : 'text-emerald-700'}`}>
                                    {selStock.currentStock} {selStock.unit}
                                  </span>
                                  {lowStock && <AlertTriangle size={9} className="text-red-500" />}
                                </div>
                              )}
                              {row.manufacturer && (
                                <span className="flex items-center gap-1 text-[11px] font-semibold text-violet-700 bg-violet-50 border border-violet-200 px-2 py-1 rounded-lg whitespace-nowrap">
                                  🏭 {row.manufacturer}
                                </span>
                              )}
                            </div>
                            <input type="text" value={row.description}
                              onChange={e => update(row._key, { description: e.target.value })}
                              placeholder="Изоҳ..."
                              className="w-full text-xs border border-slate-100 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-200 text-slate-500 bg-slate-50/50" />
                          </div>
                        )}
                      </div>
                    ) : (
                      <input type="text" value={row.description}
                        onChange={e => update(row._key, { description: e.target.value })}
                        placeholder="Нима харжланди..."
                        className="w-full text-xs border border-slate-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-200" />
                    )}
                    {(smetaItems || []).length > 0 && (
                      <select
                        value={row.smetaItemId || ''}
                        onChange={(e) => update(row._key, { smetaItemId: e.target.value })}
                        className="mt-1.5 w-full text-[11px] border border-slate-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-indigo-200 bg-white"
                      >
                        <option value="">Сметасиз харажат</option>
                        {(smetaItems || [])
                          .filter((it) => it._id && (!row.category || it.category === row.category || row.category === 'other'))
                          .map((it) => (
                            <option key={it._id} value={it._id}>
                              {(CAT[it.category]?.label || it.category)} · {it.description}
                            </option>
                          ))}
                      </select>
                    )}
                  </td>

                  <td className="px-2 py-2">
                    <input type="number" min="0" step="any" value={row.qty}
                      onChange={e => update(row._key, { qty: e.target.value })}
                      placeholder="1"
                      className="w-full text-xs border border-slate-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-200 text-right" />
                  </td>

                  <td className="px-2 py-2">
                    <input type="text" value={row.unit}
                      onChange={e => update(row._key, { unit: e.target.value })}
                      placeholder="кг"
                      className="w-full text-xs border border-slate-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-200" />
                  </td>

                  {!canSeePrice && row.category === 'materials' ? (
                    <>
                      <td className="px-2 py-2 text-[11px] text-slate-400 text-right">—</td>
                      <td className="px-2 py-2 text-[11px] text-slate-400 text-right">омбордан авто</td>
                    </>
                  ) : (
                    <>
                      <td className="px-2 py-2">
                        <SumInput
                          value={row.unitPrice}
                          onChange={(raw) => update(row._key, { unitPrice: raw === '' ? '' : String(raw) })}
                          placeholder="0"
                          className="w-full text-xs border border-slate-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-200 text-right"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <SumInput
                          value={row.amount}
                          onChange={(raw) => update(row._key, { amount: raw === '' ? '' : String(raw) })}
                          placeholder="0"
                          className="w-full text-xs border border-slate-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-200 text-right font-bold bg-slate-50"
                        />
                      </td>
                    </>
                  )}

                  <td className="px-1 py-2 text-center">
                    {rows.length > 1 && (
                      <button onClick={() => removeRow(row._key)}
                        className="p-1 rounded-lg text-slate-300 hover:text-red-500 hover:bg-red-50 transition-colors">
                        <X size={13} />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          {EXPENSE_FORM_CATS.slice(0, 4).map(c => (
            <button key={c.value} onClick={() => addRow(c.value)}
              className={`flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-colors ${c.badge} border-current/20 hover:opacity-80`}>
              <Plus size={10} />{c.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-4 ml-auto">
          <div className="text-right">
            <p className="text-[10px] text-slate-400">Жами ({validRows.length} та)</p>
            <p className="text-base font-bold text-slate-900">{formatCurrency(grandTotal)}</p>
          </div>
          <button onClick={handleSave} disabled={saving || !validRows.length}
            className="flex items-center gap-2 text-sm font-semibold bg-blue-600 text-white px-5 py-2.5 rounded-xl hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm shadow-blue-200">
            {saving ? <Loader2 size={14} className="animate-spin" /> : <CircleCheck size={14} />}
            Сақлаш
          </button>
        </div>
      </div>
    </div>
  );
}

function EditExpenseModal({ expense, onSave, onClose, loading }) {
  const [form, setForm] = useState({
    description: expense.description || '',
    date: (expense.date || '').slice(0, 10),
    qty: String(expense.qty || ''),
    unit: expense.unit || '',
    unitPrice: String(expense.unitPrice || ''),
    amount: String(expense.amount || ''),
    notes: expense.notes || '',
  });

  const set = (k, v) => setForm(prev => {
    const next = { ...prev, [k]: v };
    if (k === 'qty' || k === 'unitPrice') {
      const q = parseFloat(k === 'qty' ? v : next.qty) || 0;
      const p = parseFloat(k === 'unitPrice' ? v : next.unitPrice) || 0;
      if (q > 0 && p > 0) next.amount = String(+(q * p).toFixed(0));
    }
    return next;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm border border-slate-200">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-800">Харажатни таҳрирлаш</h3>
          <button onClick={onClose} className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100">
            <X size={15} />
          </button>
        </div>
        <div className="p-5 space-y-3">
          <div>
            <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide block mb-1">Сана</label>
            <input type="date" value={form.date} onChange={e => set('date', e.target.value)}
              className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-300" />
          </div>
          <div>
            <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide block mb-1">Тавсиф</label>
            <input type="text" value={form.description} onChange={e => set('description', e.target.value)}
              className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-300" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide block mb-1">Миқдор</label>
              <input type="number" min="0" value={form.qty} onChange={e => set('qty', e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-300 text-right" />
            </div>
            <div>
              <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide block mb-1">Ўлчов</label>
              <input type="text" value={form.unit} onChange={e => set('unit', e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-300" />
            </div>
            <div>
              <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide block mb-1">Бирлик</label>
              <SumInput
                value={form.unitPrice}
                onChange={(raw) => set('unitPrice', raw === '' ? '' : String(raw))}
                placeholder="0"
                className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-300 text-right"
              />
            </div>
          </div>
          <div>
            <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide block mb-1">Жами сумма</label>
            <SumInput
              value={form.amount}
              onChange={(raw) => set('amount', raw === '' ? '' : String(raw))}
              placeholder="0"
              className="w-full text-sm font-bold border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-300 text-right bg-slate-50"
            />
          </div>
          <div>
            <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide block mb-1">Изоҳ</label>
            <input type="text" value={form.notes} onChange={e => set('notes', e.target.value)}
              placeholder="Қўшимча маълумот..."
              className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-300" />
          </div>
        </div>
        <div className="px-5 pb-5 flex gap-2">
          <button onClick={onClose}
            className="flex-1 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors">
            Бекор
          </button>
          <button onClick={() => onSave({ ...form, qty: parseFloat(form.qty) || 1, unitPrice: parseFloat(form.unitPrice) || 0, amount: parseFloat(form.amount) })}
            disabled={loading || !form.description.trim() || !parseFloat(form.amount)}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 disabled:opacity-50 transition-colors">
            {loading ? <Loader2 size={12} className="animate-spin" /> : <CircleCheck size={12} />}
            Сақлаш
          </button>
        </div>
      </div>
    </div>
  );
}

const PERIODS = [
  { id: 'today', label: 'Бугун' },
  { id: 'week',  label: 'Ҳафта' },
  { id: 'month', label: 'Ой'    },
  { id: 'year',  label: 'Йил'   },
  { id: 'custom',label: 'Давр'  },
  { id: 'all',   label: 'Барча' },
];

function getPeriodRange(period, customFrom, customTo) {
  const now   = new Date();
  const today = now.toISOString().slice(0, 10);
  if (period === 'today') return { from: today, to: today };
  if (period === 'week') {
    const day = now.getDay() || 7;
    const mon = new Date(now); mon.setDate(now.getDate() - day + 1);
    const sun = new Date(now); sun.setDate(now.getDate() - day + 7);
    return { from: mon.toISOString().slice(0, 10), to: sun.toISOString().slice(0, 10) };
  }
  if (period === 'month') {
    const y = now.getFullYear(), m = now.getMonth() + 1;
    const last = new Date(y, now.getMonth() + 1, 0).getDate();
    return { from: `${y}-${String(m).padStart(2,'0')}-01`, to: `${y}-${String(m).padStart(2,'0')}-${last}` };
  }
  if (period === 'year') return { from: `${now.getFullYear()}-01-01`, to: `${now.getFullYear()}-12-31` };
  if (period === 'custom') return { from: customFrom || today, to: customTo || today };
  return { from: null, to: null };
}

function DailyLog({ stageId, canEdit }) {
  const qc      = useQueryClient();
  const notify  = useNotify();
  const confirm = useConfirm();
  const [editingExp,  setEditingExp]  = useState(null);
  const [period,      setPeriod]      = useState('month');
  const [customFrom,  setCustomFrom]  = useState('');
  const [customTo,    setCustomTo]    = useState('');

  const { data: expenses, isLoading } = useQuery({
    queryKey: ['stage-expenses', stageId],
    queryFn:  () => api.get(`/stage-expenses?stageId=${stageId}&limit=500`),
    select:   r => r.data,
    enabled:  !!stageId,
  });

  const updMut = useMutation({
    mutationFn: ({ id, payload }) => api.put(`/stage-expenses/${id}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['stage-expenses', stageId] });
      qc.invalidateQueries({ queryKey: ['stage-stats', stageId] });
      qc.invalidateQueries({ queryKey: ['stages-smeta-all'] });
      setEditingExp(null);
      notify.success('Янгиланди');
    },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const delMut = useMutation({
    mutationFn: id => api.delete(`/stage-expenses/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['stage-expenses', stageId] });
      qc.invalidateQueries({ queryKey: ['stage-stats', stageId] });
      qc.invalidateQueries({ queryKey: ['stages-smeta-all'] });
      qc.invalidateQueries({ queryKey: ['smeta-stock'] });
      notify.success('Ўчирилди');
    },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const handleDelete = async (exp) => {
    const ok = await confirm({ title: 'Ўчириш', message: `"${exp.description}" — ${formatCurrency(exp.amount)}${exp.stockMovementId ? '\n\n⚠️ Омборхона ҳаракати ҳам бекор қилинади!' : ''}`, confirmText: 'Ўчириш', variant: 'danger' });
    if (ok) delMut.mutate(exp._id);
  };

  const filtered = useMemo(() => {
    const { from, to } = getPeriodRange(period, customFrom, customTo);
    if (!from && !to) return expenses || [];
    return (expenses || []).filter(e => {
      const d = (e.date || '').slice(0, 10);
      return (!from || d >= from) && (!to || d <= to);
    });
  }, [expenses, period, customFrom, customTo]);

  const grouped = useMemo(() => {
    const map = new Map();
    filtered.forEach(e => {
      const dk = (e.date || '').slice(0, 10);
      if (!map.has(dk)) map.set(dk, { date: dk, items: [], total: 0 });
      const g = map.get(dk);
      g.items.push(e);
      g.total += e.amount || 0;
    });
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [filtered]);

  const periodTotal   = filtered.reduce((s, e) => s + (e.amount || 0), 0);
  const allTotal      = (expenses || []).reduce((s, e) => s + (e.amount || 0), 0);

  const catTotals = useMemo(() => {
    const t = {}; CATS.forEach(c => { t[c.value] = 0; });
    filtered.forEach(e => { if (t[e.category] !== undefined) t[e.category] += e.amount || 0; });
    return t;
  }, [filtered]);

  if (isLoading) return (
    <div className="space-y-3">
      {[1, 2, 3].map(i => <div key={i} className="h-24 skeleton-shimmer rounded-2xl" />)}
    </div>
  );

  const allCount = (expenses || []).length;

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide mr-1">Давр:</span>
          {PERIODS.map(p => (
            <button key={p.id} onClick={() => setPeriod(p.id)}
              className={`text-xs font-semibold px-3 py-1.5 rounded-xl transition-colors ${
                period === p.id
                  ? 'bg-blue-600 text-white shadow-sm shadow-blue-200'
                  : 'text-slate-500 bg-slate-100 hover:bg-slate-200'
              }`}>
              {p.label}
            </button>
          ))}
          {period === 'custom' && (
            <div className="flex items-center gap-2 ml-2 flex-wrap">
              <input type="date" value={customFrom} onChange={e => setCustomFrom(e.target.value)}
                className="text-xs border border-slate-200 rounded-xl px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-300" />
              <span className="text-xs text-slate-400">—</span>
              <input type="date" value={customTo} onChange={e => setCustomTo(e.target.value)}
                className="text-xs border border-slate-200 rounded-xl px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-300" />
            </div>
          )}
          <div className="ml-auto flex items-center gap-3">
            <div className="text-right">
              <p className="text-[10px] text-slate-400">Танланган давр</p>
              <p className="text-sm font-bold text-blue-600">{formatCurrency(periodTotal)}</p>
            </div>
            {period !== 'all' && (
              <div className="text-right">
                <p className="text-[10px] text-slate-400">Жами барча</p>
                <p className="text-sm font-bold text-slate-700">{formatCurrency(allTotal)}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {!allCount && (
        <div className="flex flex-col items-center justify-center py-16 bg-white rounded-2xl border border-slate-200">
          <Receipt size={40} className="text-slate-300 mb-3" />
          <p className="text-sm font-semibold text-slate-600 mb-1">Ҳали харажат ёзилмаган</p>
          <p className="text-xs text-slate-400">Юқоридаги форма орқали харажатларни қўшинг</p>
        </div>
      )}

      {allCount > 0 && (
        <>
          <div className="bg-slate-900 rounded-2xl p-5 text-white">
            <div className="flex items-end justify-between mb-4">
              <div>
                <p className="text-xs text-slate-400 mb-1">
                  {period === 'all' ? 'Жами барча вақт' : `${PERIODS.find(p2 => p2.id === period)?.label} учун жами`}
                </p>
                <p className="text-2xl font-bold">{formatCurrency(periodTotal)}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-400 mb-1">{filtered.length} та ёзув</p>
                {period !== 'all' && <p className="text-xs text-slate-500">Барча: {allCount} та · {formatCurrency(allTotal)}</p>}
              </div>
            </div>
            {CATS.filter(c => (catTotals[c.value] || 0) > 0).length > 0 && (
              <div className="grid grid-cols-2 gap-x-8 gap-y-2">
                {CATS.filter(c => (catTotals[c.value] || 0) > 0).map(c => {
                  const pct = periodTotal > 0 ? Math.round((catTotals[c.value] / periodTotal) * 100) : 0;
                  return (
                    <div key={c.value}>
                      <div className="flex items-center justify-between text-[11px] mb-0.5">
                        <span className="text-slate-400">{c.label}</span>
                        <span className="font-semibold">{pct}% · {formatCurrency(catTotals[c.value])}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/10">
                        <div className={`h-full rounded-full ${c.bar}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {!grouped.length && (
            <div className="flex flex-col items-center py-10 bg-white rounded-2xl border border-dashed border-slate-200">
              <CalendarCheck2 size={28} className="text-slate-300 mb-2" />
              <p className="text-sm text-slate-500">Танланган давр учун ёзув топилмади</p>
              <button onClick={() => setPeriod('all')} className="mt-2 text-xs text-blue-500 hover:underline">
                Барча ёзувларни кўрсатиш
              </button>
            </div>
          )}

          {grouped.map(group => (
            <div key={group.date} className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-3 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CalendarCheck2 size={14} className="text-blue-500" />
                  <span className="text-sm font-bold text-slate-800">{formatDate(group.date)}</span>
                  <span className="text-xs text-slate-400 bg-slate-200 px-1.5 py-0.5 rounded-full">{group.items.length} та</span>
                </div>
                <span className="text-sm font-bold text-slate-800">{formatCurrency(group.total)}</span>
              </div>

              <div className="divide-y divide-slate-50">
                {group.items.map(exp => {
                  const cat = CAT[exp.category] || CAT.other;
                  const CatIcon = cat.icon;
                  return (
                    <div key={exp._id} className="px-5 py-4 flex items-start gap-4 hover:bg-slate-50/50 transition-colors group">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${cat.badge}`}>
                        <CatIcon size={15} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className="text-sm font-semibold text-slate-800">{exp.description}</span>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${cat.badge}`}>{cat.label}</span>
                          {exp.stockMovementId && (
                            <span className="text-[10px] font-semibold text-emerald-600 bg-emerald-50 border border-emerald-100 px-1.5 py-0.5 rounded">📦 Омборхона</span>
                          )}
                          {exp.naryadCellId && (
                            <span className="text-[10px] font-semibold text-violet-700 bg-violet-50 border border-violet-100 px-1.5 py-0.5 rounded">
                              Наряд: {exp.qty} {exp.unit || 'm²'}
                            </span>
                          )}
                          {!exp.smetaItemId && (
                            <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-100 px-1.5 py-0.5 rounded">
                              Сметасиз харажат
                            </span>
                          )}
                        </div>
                        {(exp.qty > 0 || exp.unitPrice > 0) && (
                          <p className="text-xs text-slate-500">
                            {exp.qty > 0 ? `${exp.qty}` : ''}{exp.unit ? ` ${exp.unit}` : ''}
                            {exp.unitPrice > 0 ? ` × ${formatCurrency(exp.unitPrice)}` : ''}
                          </p>
                        )}
                        {(exp.manufacturer || exp.supplierName || exp.supplierId?.name) && (
                          <div className="flex items-center gap-1.5 flex-wrap mt-1">
                            {exp.manufacturer && (
                              <span className="flex items-center gap-1 text-[10px] font-semibold text-violet-700 bg-violet-50 border border-violet-200 px-1.5 py-0.5 rounded-md">
                                🏭 <span className="text-[10px]">Ишлаб чиқ.:</span> {exp.manufacturer}
                              </span>
                            )}
                            {(exp.supplierId?.name || exp.supplierName) && (
                              <span className="flex items-center gap-1 text-[10px] font-semibold text-sky-700 bg-sky-50 border border-sky-200 px-1.5 py-0.5 rounded-md">
                                🚚 <span className="text-[10px]">Таъминотчи:</span> {exp.supplierId?.name || exp.supplierName}
                              </span>
                            )}
                          </div>
                        )}
                        {exp.stockAfter != null && (
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Омбор: <span className="text-slate-600 font-semibold">{exp.stockBefore} {exp.unit}</span>
                            {' → '}
                            <span className={`font-semibold ${exp.stockAfter < 10 ? 'text-red-500' : 'text-emerald-600'}`}>
                              {exp.stockAfter} {exp.unit}
                            </span>
                            {exp.stockAfter < 10 && <span className="text-red-400 ml-1">(кам қолди)</span>}
                          </p>
                        )}
                        {exp.notes && <p className="text-xs text-slate-400 italic mt-0.5">{exp.notes}</p>}
                        {exp.createdBy && (
                          <p className="text-[10px] text-slate-300 mt-1 flex items-center gap-1">
                            <span className="font-medium text-slate-400">{exp.createdBy.firstName} {exp.createdBy.lastName}</span>
                            {exp.createdBy.role && <span className="bg-slate-100 px-1 rounded text-slate-400">{exp.createdBy.role}</span>}
                          </p>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-base font-bold text-slate-900">{formatCurrency(exp.amount)}</p>
                        {canEdit && !exp.naryadCellId && (
                          <div className="flex items-center gap-1 justify-end mt-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button onClick={() => setEditingExp(exp)}
                              className="p-1.5 rounded-lg text-slate-300 hover:text-blue-600 hover:bg-blue-50 transition-colors">
                              <Pencil size={12} />
                            </button>
                            <button onClick={() => handleDelete(exp)} disabled={delMut.isPending}
                              className="p-1.5 rounded-lg text-slate-300 hover:text-red-500 hover:bg-red-50 transition-colors">
                              <Trash2 size={12} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </>
      )}

      {editingExp && (
        <EditExpenseModal
          expense={editingExp}
          loading={updMut.isPending}
          onClose={() => setEditingExp(null)}
          onSave={(payload) => updMut.mutate({ id: editingExp._id, payload })}
        />
      )}
    </div>
  );
}

function exportSmetaXLSX({ stage, report }) {
  const wb = XLSX.utils.book_new();
  const catLabel = Object.fromEntries(CATS.map(c => [c.value, c.label]));
  const fmt = v => v || 0;
  const items = report.plannedItems || [];

  const planRows = [
    [`ТАСДИҚЛАНГАН СМЕТА — ${stage.name}`],
    [`Лойиҳа: ${typeof stage.projectId === 'string' ? '—' : stage.projectId?.name || '—'}`],
    [`Ҳолат: ${stage.smetaStatus === 'approved' ? 'ТАСДИҚЛАНГАН ✓' : 'ЛОЙИҲА'}`],
    [],
    ['#', 'Тоифа', 'Тавсиф', 'Ўлчов', 'Миқдор', 'Бирлик нарх', 'Жами (UZS)', 'Запас +', 'Рухсат', 'Изоҳ'],
  ];
  items.forEach((it, i) => {
    const pct = Number(it.limitPct) || 105;
    const allowed = Math.round((Number(it.amount) || 0) * (pct / 100));
    planRows.push([
      i + 1,
      catLabel[it.category] || it.category,
      smetaItemDisplayName(it),
      it.unit || '',
      fmt(it.qty),
      fmt(it.unitPrice),
      fmt(it.amount),
      `+${Math.max(0, pct - 100)}%`,
      allowed,
      it.notes || '',
    ]);
  });
  planRows.push([], ['', '', '', '', '', 'ЖАМИ:', fmt(report.totalPlanned), '', '', '']);
  const planSheet = XLSX.utils.aoa_to_sheet(planRows);
  planSheet['!cols'] = [{ wch: 4 }, { wch: 14 }, { wch: 34 }, { wch: 7 }, { wch: 8 }, { wch: 14 }, { wch: 16 }, { wch: 10 }, { wch: 14 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, planSheet, 'Режа');

  const matRows = [
    [`МАТЕРИАЛЛАР — ${stage.name}`],
    [],
    ['#', 'Номи', 'SKU / код', 'Ўлчов', 'Режа миқдор', 'Бирлик нарх', 'Жами', 'Запас +', 'Рухсат'],
  ];
  items.filter((it) => (it.category || '') === 'materials').forEach((it, i) => {
    const pct = Number(it.limitPct) || 105;
    const mat = typeof it.materialId === 'object' ? it.materialId : null;
    matRows.push([
      i + 1,
      smetaItemDisplayName(it),
      mat?.sku || mat?.code || '',
      it.unit || mat?.unit || '',
      fmt(it.qty),
      fmt(it.unitPrice),
      fmt(it.amount),
      `+${Math.max(0, pct - 100)}%`,
      Math.round((Number(it.amount) || 0) * (pct / 100)),
    ]);
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(matRows), 'Материаллар');

  const laborRows = [
    [`МЕҲНАТ — ${stage.name}`],
    [],
    ['#', 'Иш номи', 'Ўлчов', 'Миқдор', 'Бирлик нарх', 'Жами', 'Меҳнат %', 'Запас +'],
  ];
  items.filter((it) => (it.category || '') === 'labor').forEach((it, i) => {
    const pct = Number(it.limitPct) || 105;
    laborRows.push([
      i + 1,
      smetaItemDisplayName(it),
      it.unit || '',
      fmt(it.qty),
      fmt(it.unitPrice),
      fmt(it.amount),
      it.laborPct === 50 || it.laborPct === 100 ? `${it.laborPct}%` : '0%',
      `+${Math.max(0, pct - 100)}%`,
    ]);
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(laborRows), 'Меҳнат');

  const expRows = [
    [`АМАЛИЙ ХАРАЖАТЛАР — ${stage.name}`],
    [],
    ['#', 'Сана', 'Тоифа', 'Тавсиф', 'Ўлчов', 'Миқдор', 'Бирлик нарх', 'Жами (UZS)', 'Ишлаб чиқарувчи', 'Таъминотчи', 'Ким томонидан'],
  ];
  (report.expenses || []).forEach((e, i) => {
    const by = e.createdBy ? `${e.createdBy.firstName || ''} ${e.createdBy.lastName || ''}`.trim() : '—';
    const mfr = e.manufacturer || '—';
    const sup = e.supplierId?.name || e.supplierName || '—';
    expRows.push([i + 1, (e.date || '').slice(0, 10), catLabel[e.category] || e.category, e.description, e.unit || '', fmt(e.qty), fmt(e.unitPrice), fmt(e.amount), mfr, sup, by]);
  });
  expRows.push([], ['', '', '', '', '', '', 'ЖАМИ:', fmt(report.totalActual), '', '', '']);
  const expSheet = XLSX.utils.aoa_to_sheet(expRows);
  expSheet['!cols'] = [{ wch: 4 }, { wch: 12 }, { wch: 14 }, { wch: 30 }, { wch: 7 }, { wch: 8 }, { wch: 14 }, { wch: 16 }, { wch: 20 }, { wch: 20 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, expSheet, 'Харажатлар');

  const anaRows = [
    [`ТАҲЛИЛ — ${stage.name}`],
    [],
    ['Тоифа', 'Режа (UZS)', 'Амалий (UZS)', 'Фарқ (UZS)', '%', 'Ҳолат'],
  ];
  (report.comparison || []).forEach(c => {
    const status = c.variance > 0 ? 'ОШИҚ' : c.variance < 0 ? 'ТЕЖАМ' : 'АНИҚ';
    anaRows.push([catLabel[c.category] || c.category, fmt(c.planned), fmt(c.actual), fmt(c.variance), `${c.pct}%`, status]);
  });
  anaRows.push([], ['ЖАМИ', fmt(report.totalPlanned), fmt(report.totalActual), fmt(report.totalVariance), '', report.totalVariance > 0 ? 'ОШИҚ' : report.totalVariance < 0 ? 'ТЕЖАМ' : 'АНИҚ']);
  const anaSheet = XLSX.utils.aoa_to_sheet(anaRows);
  anaSheet['!cols'] = [{ wch: 14 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 8 }, { wch: 10 }];
  XLSX.utils.book_append_sheet(wb, anaSheet, 'Таҳлил');

  const fileName = `Смета_${stage.name}_${new Date().toISOString().slice(0, 10)}.xlsx`.replace(/[\\/:*?"<>|]/g, '_');
  XLSX.writeFile(wb, fileName);
}

function makePlanRow(cat = 'materials') {
  return { _key: Date.now() + Math.random(), category: cat, description: '', materialId: '', materialCard: null, unit: '', qty: '', unitPrice: '', amount: '', notes: '', limitPct: '105' };
}

function mapStagePlanItem(it) {
  return {
    ...it,
    _key: it._id || (Date.now() + Math.random()),
    qty: String(it.qty),
    unitPrice: String(it.unitPrice),
    amount: String(it.amount),
    materialId: materialIdFromSmetaItem(it),
    materialCard: materialFromSmetaItem(it),
    laborPct: it.laborPct === 50 || it.laborPct === 100 ? it.laborPct : 0,
    limitPct: String(it.limitPct ?? 105),
  };
}

function normalizeLimitPctInput(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 105;
  return Math.min(500, Math.max(100, Math.round(n)));
}

function extraFromLimitPct(raw) {
  return Math.max(0, normalizeLimitPctInput(raw) - 100);
}

function limitPctFromExtra(raw) {
  if (raw === '' || raw == null) return 105;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return 105;
  return normalizeLimitPctInput(100 + n);
}

function formatExtraLabel(raw) {
  return `+${extraFromLimitPct(raw)}`;
}

function SmetaPlanForm({ stage, onSaved }) {
  const notify  = useNotify();
  const confirm = useConfirm();
  const user    = useAuthStore(s => s.user);
  const canApprove = ['admin', 'super_admin'].includes(user?.role);
  const qc = useQueryClient();
  const { data: catalog = [], isLoading: catalogLoading } = useSmetaMaterialCatalog();

  const existing = stage?.smetaItems || [];
  const [rows, setRows] = useState(() =>
    existing.length ? existing.map(mapStagePlanItem)
    : CATS.map(c => makePlanRow(c.value))
  );
  const [saving, setSaving] = useState(false);
  const [savingLimits, setSavingLimits] = useState(false);
  const [approving, setApproving] = useState(false);
  const [revoking, setRevoking] = useState(false);

  useEffect(() => {
    setRows(
      existing.length ? existing.map(mapStagePlanItem)
        : CATS.map(c => makePlanRow(c.value)),
    );
  }, [stage?._id, stage?.updatedAt, stage?.smetaStatus]);

  const upd = (key, changes) => setRows(prev => prev.map(r => {
    if (r._key !== key) return r;
    const next = { ...r, ...changes };
    if ('qty' in changes || 'unitPrice' in changes) {
      const q = parseFloat('qty' in changes ? changes.qty : r.qty) || 0;
      const p = parseFloat('unitPrice' in changes ? changes.unitPrice : r.unitPrice) || 0;
      if (q > 0 && p > 0) next.amount = String(+(q * p).toFixed(0));
    }
    return next;
  }));

  const addRow = (cat) => setRows(prev => [...prev, makePlanRow(cat)]);
  const removeRow = (key) => setRows(prev => prev.filter(r => r._key !== key));

  const saveRows = rows.filter((r) => {
    if (!(parseFloat(r.amount) > 0)) return false;
    if (r.category === 'materials') return Boolean(r.materialId);
    return Boolean(r.description?.trim());
  });
  const unlinkedStarted = rows.filter((r) => (
    r.category === 'materials'
    && !r.materialId
    && (r.description?.trim() || parseFloat(r.qty) > 0 || parseFloat(r.unitPrice) > 0 || parseFloat(r.amount) > 0)
  ));
  const grandTotal = rows.reduce((s, r) => s + (parseFloat(r.amount) || 0), 0);
  const allowedTotal = rows.reduce((s, r) => {
    const amt = parseFloat(r.amount) || 0;
    const pct = normalizeLimitPctInput(r.limitPct);
    return s + Math.round(amt * (pct / 100));
  }, 0);
  const isApproved = stage?.smetaStatus === 'approved';

  const handleSave = async () => {
    if (unlinkedStarted.length) {
      notify.error('Материал қатори омбор карточкасисиз сақланмайди');
      return;
    }
    if (!saveRows.length) { notify.error('Камида битта қатор тўлдирилсин'); return; }
    setSaving(true);
    try {
      await api.put(`/stages/${stage._id}/smeta`, {
        items: saveRows.map(r => ({
          _id: r._id,
          category: r.category, description: r.description.trim(),
          unit: r.unit, qty: parseFloat(r.qty) || 1,
          unitPrice: parseFloat(r.unitPrice) || 0, amount: parseFloat(r.amount),
          notes: r.notes || '',
          ...(canApprove ? { limitPct: normalizeLimitPctInput(r.limitPct) } : {}),
          ...(r.category === 'materials' && r.materialId ? { materialId: r.materialId } : {}),
          ...(r.category === 'labor' ? { laborPct: r.laborPct === 50 || r.laborPct === 100 ? r.laborPct : 0 } : {}),
        })),
      });
      qc.invalidateQueries({ queryKey: ['stages-smeta-all'] });
      qc.invalidateQueries({ queryKey: ['smeta-report', stage._id] });
      notify.success('Смета сақланди');
      onSaved?.();
    } catch (e) { notify.error(e.message || 'Хато'); }
    finally { setSaving(false); }
  };

  const handleSaveLimits = async () => {
    const payload = rows
      .filter((r) => r._id)
      .map((r) => ({ _id: r._id, limitPct: normalizeLimitPctInput(r.limitPct) }));
    if (!payload.length) { notify.error('Сақланган қаторлар йўқ'); return; }
    setSavingLimits(true);
    try {
      await api.patch(`/stages/${stage._id}/smeta/item-limits`, { items: payload });
      qc.invalidateQueries({ queryKey: ['stages-smeta-all'] });
      qc.invalidateQueries({ queryKey: ['smeta-report', stage._id] });
      notify.success('Запас лимитлари сақланди');
      onSaved?.();
    } catch (e) { notify.error(e.message || 'Хато'); }
    finally { setSavingLimits(false); }
  };

  const handleApprove = async () => {
    if (hasUnlinkedSmetaMaterials(stage?.smetaItems)) {
      notify.error('Аввал материал қаторларини омбор карточкасига боғлаб сақланг');
      return;
    }
    setApproving(true);
    try {
      await api.post(`/stages/${stage._id}/smeta/approve`);
      qc.invalidateQueries({ queryKey: ['stages-smeta-all'] });
      qc.invalidateQueries({ queryKey: ['smeta-report', stage._id] });
      notify.success('Смета тасдиқланди!');
      onSaved?.();
    } catch (e) { notify.error(e.message || 'Хато'); }
    finally { setApproving(false); }
  };

  const handleRevoke = async () => {
    const ok = await confirm({
      title: 'Тасдиқни бекор қилиш',
      message: OMBOR_REVOKE_MESSAGE,
      confirmText: 'Бекор қилиш',
      variant: 'warning',
    });
    if (!ok) return;
    setRevoking(true);
    try {
      await api.post(`/stages/${stage._id}/smeta/revoke`);
      qc.invalidateQueries({ queryKey: ['stages-smeta-all'] });
      qc.invalidateQueries({ queryKey: ['smeta-report', stage._id] });
      notify.success('Тасдиқ бекор. Омбор лимити ўчиқ.');
      onSaved?.();
    } catch (e) { notify.error(e.message || 'Хато'); }
    finally { setRevoking(false); }
  };

  const [applyingTpl, setApplyingTpl] = useState(false);

  const setLaborPct = async (row, n) => {
    upd(row._key, { laborPct: n });
    if (!row._id) return;
    try {
      await api.put(`/stages/${stage._id}/smeta/labor-pct`, { itemId: row._id, laborPct: n });
      qc.invalidateQueries({ queryKey: ['stages-smeta-all'] });
      onSaved?.();
    } catch (e) { notify.error(e.message || 'Хато'); }
  };

  const handleApplyTemplate = async () => {
    if (rows.some(r => r.description?.trim())) {
      const ok = window.confirm('Мавжуд маълумотлар ўчириб, шаблон билан алмаштирилади. Давом этасизми?');
      if (!ok) return;
    }
    setApplyingTpl(true);
    try {
      const res = await api.post(`/stages/${stage._id}/smeta/apply-template`);
      const items = res.data?.smetaItems || [];
      setRows(items.map(mapStagePlanItem));
      qc.invalidateQueries({ queryKey: ['stages-smeta-all'] });
      notify.success('Шаблон муваффақиятли юкланди!');
    } catch (e) { notify.error(e.message || 'Хато'); }
    finally { setApplyingTpl(false); }
  };

  const omborHelp = stageOmborHelp(stage);

  return (
    <div className="space-y-4">
      <div className={`flex items-start gap-3 px-5 py-3.5 border rounded-2xl ${
        isApproved ? 'bg-emerald-50 border-emerald-200' : 'bg-amber-50 border-amber-200'
      }`}>
        <ShieldCheck size={18} className={`shrink-0 mt-0.5 ${isApproved ? 'text-emerald-500' : 'text-amber-500'}`} />
        <div className="flex-1 min-w-0">
          <p className={`text-sm font-bold ${isApproved ? 'text-emerald-800' : 'text-amber-800'}`}>{omborHelp.title}</p>
          <p className={`text-xs mt-0.5 ${isApproved ? 'text-emerald-700' : 'text-amber-700'}`}>{omborHelp.body}</p>
          {isApproved && stage.smetaApprovedBy && (
            <p className="text-xs text-emerald-600 mt-1">
              {stage.smetaApprovedBy?.firstName} {stage.smetaApprovedBy?.lastName}
              {' · '}{stage.smetaApprovedAt ? formatDate(stage.smetaApprovedAt) : ''}
            </p>
          )}
        </div>
        <span className={`text-xs font-semibold px-2.5 py-1 rounded-lg shrink-0 ${
          isApproved ? 'text-emerald-700 bg-emerald-100' : 'text-amber-700 bg-amber-100'
        }`}>{isApproved ? 'ТАСДИҚ' : 'ЛОЙИҲА'}</span>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-visible">
        <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-4 flex-wrap">
          <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
            <ClipboardEdit size={14} className="text-indigo-500" />
            Режавий Смета — позицияларни киритинг
          </h3>
          <p className="text-[11px] text-slate-500 w-full order-last">
            Материал — омбор карточкасидан (номи · марка · ишлаб чиқарувчи). Матн билан ёзилмайди.
            {isApproved && canApprove && (
              <> Тасдиқланган сметада фақат <strong>Запас +</strong> ўзгартирилади (админ).</>
            )}
          </p>
          <div className="flex items-center gap-2">
            <button onClick={handleApplyTemplate} disabled={applyingTpl || isApproved}
              title="Этап тури бўйича стандарт шаблонни юклаш"
              className="flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1.5 rounded-xl border border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100 disabled:opacity-50 transition-colors">
              {applyingTpl ? <RefreshCw size={11} className="animate-spin" /> : <Wand2 size={11} />}
              Шаблондан тўлдириш
            </button>
            <span className={`text-[11px] font-bold px-2.5 py-1 rounded-lg ${isApproved ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
              {isApproved ? '✓ Тасдиқланган' : 'Лойиҳа'}
            </span>
          </div>
        </div>

        <div className="overflow-visible">
          <table className="w-full text-xs min-w-[800px]">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <th className="text-left px-3 py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wide w-[130px]">Тоифа</th>
                <th className="text-left px-3 py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wide">Материал / тавсиф</th>
                <th className="text-right px-3 py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wide w-[75px]">Миқдор</th>
                <th className="text-left px-3 py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wide w-[60px]">Ўлчов</th>
                <th className="text-right px-3 py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wide w-[115px]">Бирлик нарх</th>
                <th className="text-right px-3 py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wide w-[125px]">Жами (UZS)</th>
                {canApprove && (
                  <th className="text-right px-3 py-2 text-[10px] font-bold text-violet-500 uppercase tracking-wide w-[80px]" title="Қўшимча % режа миқдоридан кейин. 5 = +5%.">
                    Запас +
                  </th>
                )}
                <th className="text-left px-3 py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wide w-[120px]">Изоҳ</th>
                <th className="w-7" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {rows.map(row => {
                const cat = CATS.find(c => c.value === row.category) || CATS[0];
                const matProg = (stage?.smetaProgress?.materials || []).find((m) => (
                  (row._id && m.itemId === String(row._id))
                  || (row.materialId && m.materialId === String(row.materialId))
                ));
                return (
                  <tr key={row._key} className="hover:bg-slate-50/40 transition-colors">
                    <td className="px-2 py-2">
                      <select value={row.category} onChange={e => upd(row._key, { category: e.target.value, materialId: '', materialCard: null })}
                        disabled={isApproved}
                        className="w-full text-xs border border-slate-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-200 bg-white disabled:bg-slate-50">
                        {CATS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                      </select>
                    </td>
                    <td className="px-2 py-2 min-w-[240px]">
                      {row.category === 'materials' ? (
                        <div className="space-y-1">
                          {catalogLoading ? (
                            <div className="flex items-center gap-2 px-2 py-1.5 text-[11px] text-slate-400">
                              <Loader2 size={11} className="animate-spin" />Омбор карточкалари...
                            </div>
                          ) : (
                            <SmetaMaterialPicker
                              value={row.materialId}
                              selectedMaterial={row.materialCard}
                              materials={catalog}
                              disabled={isApproved}
                              onSelect={(mat) => {
                                if (!mat) {
                                  upd(row._key, { materialId: '', materialCard: null });
                                  return;
                                }
                                upd(row._key, {
                                  materialId: String(mat._id),
                                  materialCard: mat,
                                  description: mat.name,
                                  unit: row.unit || mat.unit || '',
                                });
                              }}
                            />
                          )}
                          {!row.materialId && row.description && (
                            <p className="text-[10px] text-amber-700">Аввалги матн: {row.description} — карточка танланг</p>
                          )}
                        </div>
                      ) : (
                        <input type="text" value={row.description} onChange={e => upd(row._key, { description: e.target.value })}
                          placeholder={`${cat.label} тавсифи...`}
                          disabled={isApproved}
                          className="w-full text-xs border border-slate-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:bg-slate-50" />
                      )}
                    </td>
                    <td className="px-2 py-2">
                      <input type="number" min="0" step="any" value={row.qty} onChange={e => upd(row._key, { qty: e.target.value })}
                        placeholder="1" disabled={isApproved}
                        className="w-full text-xs border border-slate-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-200 text-right disabled:bg-slate-50" />
                      {row.category === 'materials' && matProg && (
                        <p className="text-[10px] text-slate-400 mt-0.5 text-right">
                          QR {matProg.usedQty}/{matProg.planQty} · {formatPct(matProg.pct)}
                          {matProg.returnedQty > 0 ? ` · қайтган ${matProg.returnedQty}` : ''}
                          {matProg.remainingQty != null && ` · ${formatExtraLabel(matProg.limitPct || row.limitPct)} қолди ${matProg.remainingQty}`}
                        </p>
                      )}
                      {row.category === 'labor' && !isApproved && (
                        <div className="mt-1 flex justify-end">
                          <LaborPctButtons
                            value={row.laborPct}
                            onChange={(n) => setLaborPct(row, n)}
                          />
                        </div>
                      )}
                    </td>
                    <td className="px-2 py-2">
                      <input type="text" value={row.unit} onChange={e => upd(row._key, { unit: e.target.value })}
                        placeholder="м²" disabled={isApproved}
                        className="w-full text-xs border border-slate-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:bg-slate-50" />
                    </td>
                    <td className="px-2 py-2">
                      <SumInput
                          value={row.unitPrice}
                          onChange={(raw) => upd(row._key, { unitPrice: raw === '' ? '' : String(raw) })}
                          placeholder="0"
                          disabled={isApproved}
                          className="w-full text-xs border border-slate-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-200 text-right"
                        />
                    </td>
                    <td className="px-2 py-2">
                      <SumInput
                          value={row.amount}
                          onChange={(raw) => upd(row._key, { amount: raw === '' ? '' : String(raw) })}
                          placeholder="0"
                          disabled={isApproved}
                          className="w-full text-xs border border-slate-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-200 text-right font-bold bg-slate-50"
                        />
                    </td>
                    {canApprove && (
                      <td className="px-2 py-2">
                        <div className="flex items-center justify-end gap-0.5">
                          <span className="text-[10px] text-violet-400 font-bold">+</span>
                          <input
                            type="number"
                            min="0"
                            max="400"
                            step="1"
                            value={extraFromLimitPct(row.limitPct)}
                            onChange={(e) => upd(row._key, { limitPct: String(limitPctFromExtra(e.target.value)) })}
                            className="w-12 text-xs border border-violet-200 rounded-lg px-1.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-violet-200 text-right text-violet-700 font-semibold bg-violet-50"
                          />
                          <span className="text-[10px] text-violet-400 font-bold">%</span>
                        </div>
                      </td>
                    )}
                    <td className="px-2 py-2">
                      <input type="text" value={row.notes || ''} onChange={e => upd(row._key, { notes: e.target.value })}
                        placeholder="Изоҳ..." disabled={isApproved}
                        className="w-full text-xs border border-slate-100 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-indigo-200 text-slate-500 disabled:bg-slate-50" />
                    </td>
                    <td className="px-1 py-2 text-center">
                      {!isApproved && rows.length > 1 && (
                        <button onClick={() => removeRow(row._key)}
                          className="p-1 rounded-lg text-slate-300 hover:text-red-500 hover:bg-red-50 transition-colors">
                          <X size={12} />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            {!isApproved && CATS.slice(0, 4).map(c => (
              <button key={c.value} onClick={() => addRow(c.value)}
                className={`flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-colors ${c.badge} border-current/20 hover:opacity-80`}>
                <Plus size={10} />{c.label}
              </button>
            ))}
            {isApproved && !canApprove && (
              <p className="text-[11px] text-emerald-800">Режа қулфланган. Ўзгартириш учун тасдиқни бекор қилинг.</p>
            )}
          </div>
          <div className="flex items-center gap-3 ml-auto flex-wrap">
            <div className="text-right">
              <p className="text-[10px] text-slate-400">Жами режа</p>
              <p className="text-base font-bold text-indigo-700">{formatCurrency(grandTotal)}</p>
              {canApprove && (
                <p className="text-[10px] text-violet-600 font-semibold">Рухсат ~{formatCurrency(allowedTotal)}</p>
              )}
            </div>
            {!isApproved && (
              <button onClick={handleSave} disabled={saving || !saveRows.length || unlinkedStarted.length > 0}
                className="flex items-center gap-2 text-xs font-semibold bg-indigo-600 text-white px-4 py-2 rounded-xl hover:bg-indigo-700 disabled:opacity-50 transition-colors">
                {saving ? <Loader2 size={13} className="animate-spin" /> : <CircleCheck size={13} />}
                Сақлаш
              </button>
            )}
            {canApprove && isApproved && (
              <button onClick={handleSaveLimits} disabled={savingLimits}
                className="flex items-center gap-2 text-xs font-semibold bg-violet-600 text-white px-4 py-2 rounded-xl hover:bg-violet-700 disabled:opacity-50 transition-colors">
                {savingLimits ? <Loader2 size={13} className="animate-spin" /> : <CircleCheck size={13} />}
                Запас сақлаш
              </button>
            )}
            {canApprove && saveRows.length > 0 && !isApproved && !hasUnlinkedSmetaMaterials(stage?.smetaItems) && (
              <button onClick={handleApprove} disabled={approving}
                className="flex items-center gap-2 text-xs font-semibold bg-emerald-600 text-white px-4 py-2 rounded-xl hover:bg-emerald-700 disabled:opacity-50 transition-colors">
                {approving ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />}
                Тасдиқлаш
              </button>
            )}
            {canApprove && isApproved && (
              <button onClick={handleRevoke} disabled={revoking}
                className="flex items-center gap-2 text-xs font-semibold bg-amber-500 text-white px-4 py-2 rounded-xl hover:bg-amber-600 disabled:opacity-50 transition-colors">
                {revoking ? <Loader2 size={13} className="animate-spin" /> : <AlertTriangle size={13} />}
                Тасдиқни бекор қилиш
              </button>
            )}
          </div>
        </div>
      </div>

      {canApprove && (
        <StageLimitIncrements stage={stage} onSaved={onSaved} />
      )}
    </div>
  );
}

function StageLimitIncrements({ stage, onSaved }) {
  const notify = useNotify();
  const qc = useQueryClient();
  const [showAdd, setShowAdd] = useState(false);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const increments = stage?.increments || [];

  const addMut = useMutation({
    mutationFn: () => api.post(`/stages/${stage._id}/smeta/increment`, { amount: parseFloat(amount) || 0, reason }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['stages-smeta-all'] });
      notify.success('Лимит оширилди');
      setShowAdd(false);
      setAmount('');
      setReason('');
      onSaved?.();
    },
    onError: (e) => notify.error(e.message || 'Хато'),
  });
  const delMut = useMutation({
    mutationFn: (incId) => api.delete(`/stages/${stage._id}/smeta/increment/${incId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['stages-smeta-all'] });
      notify.success('Ошириш бекор қилинди');
      onSaved?.();
    },
    onError: (e) => notify.error(e.message || 'Хато'),
  });

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h4 className="text-sm font-bold text-slate-800">Қўшимча лимит (ошириш)</h4>
        <button
          type="button"
          onClick={() => setShowAdd((s) => !s)}
          className="flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
        >
          <Plus size={12} />
          Лимитни ошириш
        </button>
      </div>
      {showAdd && (
        <div className="mb-3 flex flex-wrap items-end gap-2 rounded-xl border border-indigo-100 bg-indigo-50/50 p-3">
          <div>
            <label className="label">Сумма</label>
            <SumInput
              value={amount}
              onChange={(raw) => setAmount(raw === '' ? '' : String(raw))}
              placeholder="0"
              className="input w-40"
            />
          </div>
          <div className="min-w-[180px] flex-1">
            <label className="label">Сабаб</label>
            <input value={reason} onChange={(e) => setReason(e.target.value)} className="input" placeholder="Нега оширилади" />
          </div>
          <button
            type="button"
            disabled={addMut.isPending || !(parseFloat(amount) > 0)}
            onClick={() => addMut.mutate()}
            className="rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            {addMut.isPending ? '…' : 'Қўшиш'}
          </button>
        </div>
      )}
      {increments.length === 0 ? (
        <p className="text-xs text-slate-400">Ҳали қўшимча лимит йўқ. Запас + дан кейин админ сумма қўшиши мумкин.</p>
      ) : (
        <ul className="space-y-1.5">
          {increments.map((inc) => (
            <li key={inc._id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs">
              <span className="font-semibold text-slate-700">{formatCurrency(inc.amount)}</span>
              <span className="flex-1 truncate text-slate-500">{inc.reason || '—'}</span>
              <button
                type="button"
                disabled={delMut.isPending}
                onClick={() => delMut.mutate(inc._id)}
                className="text-slate-400 hover:text-red-500"
              >
                <X size={12} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ProductView({ stage, project, showPrices }) {
  const projectId = typeof stage?.projectId === 'string'
    ? stage.projectId
    : stage?.projectId?._id;
  const floorNumber = stage?.floorNumber;
  const floorBound = floorNumber != null && floorNumber !== '';

  const { data: stageReport, isLoading: stageLoading, isError: stageError } = useQuery({
    queryKey: ['stage-product-report', stage?._id],
    queryFn: () => api.get(`/stages/${stage._id}/product-report`),
    select: (r) => r.data,
    enabled: !!stage?._id,
  });

  const { data: floorReport, isLoading: floorLoading, isError: floorError } = useQuery({
    queryKey: ['floor-product-report', projectId, floorBound ? floorNumber : 'all'],
    queryFn: () => api.get(`/floor-smeta/project/${projectId}/product-report`, {
      params: floorBound ? { floorNumber } : {},
    }),
    select: (r) => r.data,
    enabled: !!projectId,
  });

  if (stageLoading || floorLoading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((i) => <div key={i} className="h-20 skeleton-shimmer rounded-2xl" />)}
      </div>
    );
  }

  if (stageError && floorError) {
    return (
      <div className="py-12 text-center text-sm text-rose-600 bg-white rounded-2xl border border-rose-100">
        Маҳсулот ҳисоботи юкланмади
      </div>
    );
  }

  const floorRows = (floorBound
    ? (floorReport?.floors || []).filter((f) => Number(f.floorNumber) === Number(floorNumber))
    : (floorReport?.floors || [])
  ).filter((f) => (f.products || []).length > 0);

  return (
    <div className="space-y-5">
      <ProductSpendTable
        title="Бу босқич — маҳсулотлар"
        subtitle="Смета режаси бўйича қайси товардан қанча ва неча пуллик кетди"
        products={stageReport?.products}
        totals={stageReport?.totals}
        showPrices={showPrices}
        emptyText="Бу босқичда материал қатори йўқ"
      />

      {floorRows.map((f) => (
        <ProductSpendTable
          key={f.floorNumber}
          title={floorBound ? `${f.label} — қават сметаси` : f.label}
          subtitle={floorBound
            ? 'Шу қаватга қайси товардан қанча пуллик кетди'
            : `${project?.name || 'Блок'} — қават бўйича маҳсулот`}
          products={f.products}
          totals={f.totals}
          showPrices={showPrices}
        />
      ))}
      {(floorReport?.general?.products || []).length > 0 && (
        <ProductSpendTable
          title={floorReport.general.label}
          products={floorReport.general.products}
          totals={floorReport.general.totals}
          showPrices={showPrices}
        />
      )}
    </div>
  );
}

function AnalysisView({ stage, project }) {
  const { data: report, isLoading } = useQuery({
    queryKey: ['smeta-report', stage?._id],
    queryFn:  () => api.get(`/stages/${stage._id}/smeta-report`),
    select:   r => r.data,
    enabled:  !!stage?._id,
  });

  if (isLoading) return (
    <div className="space-y-3">
      {[1, 2, 3].map(i => <div key={i} className="h-20 skeleton-shimmer rounded-2xl" />)}
    </div>
  );

  if (!report) return null;

  const { totalPlanned, totalActual, totalVariance, comparison, expenses } = report;
  const pct = totalPlanned > 0 ? Math.round((totalActual / totalPlanned) * 100) : 0;
  const isOver = totalVariance > 0;
  const buildingCost = project?.budget?.planned || 0;
  const perLiving = costPerLivingSqm(buildingCost, project?.livingArea);

  const spenderMap = {};
  (expenses || []).forEach(e => {
    const key = e.createdBy?._id || 'unknown';
    const name = e.createdBy ? `${e.createdBy.firstName || ''} ${e.createdBy.lastName || ''}`.trim() : 'Номаълум';
    const role = e.createdBy?.role || '';
    if (!spenderMap[key]) spenderMap[key] = { name, role, total: 0, count: 0 };
    spenderMap[key].total += e.amount || 0;
    spenderMap[key].count += 1;
  });
  const spenders = Object.values(spenderMap).sort((a, b) => b.total - a.total);

  const overItems = (comparison || []).filter(c => c.variance > 0 && c.planned > 0);
  const underItems = (comparison || []).filter(c => c.variance < 0 && c.planned > 0);
  const unplannedItems = (comparison || []).filter(c => c.planned === 0 && c.actual > 0);

  const overallPriceCard = (
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-800 mb-3">Умумий нарх / 1 яшаш м²</h3>
        <p className="text-[11px] text-slate-400 mb-4">
          Бино таннархи яшаш (сотиладиган) майдонга бўлинади. Брутто майдон ишлатилмайди. Смета қатори миқдори ўзгармайди.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-xl bg-slate-50">
            <p className="text-[11px] text-slate-400 mb-1">Брутто майдон</p>
            <p className="text-sm font-bold text-slate-800">{project?.totalArea > 0 ? `${project.totalArea} м²` : '—'}</p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50">
            <p className="text-[11px] text-slate-400 mb-1">Яшаш майдон</p>
            <p className="text-sm font-bold text-slate-800">{project?.livingArea > 0 ? `${project.livingArea} м²` : '—'}</p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50">
            <p className="text-[11px] text-slate-400 mb-1">Умумий таннарх (режа)</p>
            <p className="text-sm font-bold text-slate-800">{formatCurrency(buildingCost)}</p>
          </div>
          <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-100">
            <p className="text-[11px] text-indigo-500 mb-1">Нарх 1 м² (яшаш)</p>
            {perLiving.missing
              ? <p className="text-sm font-bold text-amber-600">{LIVING_AREA_MISSING}</p>
              : <p className="text-sm font-bold text-indigo-800">{formatCurrency(perLiving.value)}</p>}
          </div>
        </div>
      </div>
  );

  if (totalPlanned === 0 && totalActual === 0) return (
    <div className="space-y-5">
      {overallPriceCard}
      <div className="flex flex-col items-center justify-center py-16 bg-white rounded-2xl border border-dashed border-slate-200">
        <BarChart3 size={36} className="text-slate-300 mb-3" />
        <p className="text-sm font-semibold text-slate-600 mb-1">Маълумот йўқ</p>
        <p className="text-xs text-slate-400">Аввал Режа ва Харажатларни киритинг</p>
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      {overallPriceCard}

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-indigo-600 rounded-2xl p-5 text-white">
          <p className="text-xs text-indigo-300 mb-1">Режа (Тасдиқланган)</p>
          <p className="text-2xl font-bold">{formatCurrency(totalPlanned)}</p>
          <p className="text-xs text-indigo-300 mt-1">{(report.plannedItems || []).length} та позиция</p>
        </div>
        <div className={`rounded-2xl p-5 text-white ${isOver ? 'bg-red-500' : 'bg-emerald-500'}`}>
          <p className={`text-xs mb-1 ${isOver ? 'text-red-200' : 'text-emerald-200'}`}>Амалий харажат</p>
          <p className="text-2xl font-bold">{formatCurrency(totalActual)}</p>
          <p className={`text-xs mt-1 ${isOver ? 'text-red-200' : 'text-emerald-200'}`}>{(expenses || []).length} та ёзув · {pct}%</p>
        </div>
        <div className={`rounded-2xl p-5 ${isOver ? 'bg-red-50 border-2 border-red-200' : totalVariance < 0 ? 'bg-emerald-50 border-2 border-emerald-200' : 'bg-slate-100 border-2 border-slate-200'}`}>
          <p className={`text-xs mb-1 ${isOver ? 'text-red-500' : totalVariance < 0 ? 'text-emerald-600' : 'text-slate-500'}`}>Фарқ</p>
          <div className="flex items-center gap-2">
            {isOver ? <TrendingUp size={20} className="text-red-500" /> : totalVariance < 0 ? <TrendingDown size={20} className="text-emerald-500" /> : <Minus size={20} className="text-slate-400" />}
            <p className={`text-2xl font-bold ${isOver ? 'text-red-600' : totalVariance < 0 ? 'text-emerald-600' : 'text-slate-500'}`}>
              {isOver ? '+' : ''}{formatCurrency(totalVariance)}
            </p>
          </div>
          <p className={`text-xs mt-1 ${isOver ? 'text-red-400' : totalVariance < 0 ? 'text-emerald-500' : 'text-slate-400'}`}>
            {isOver ? 'Режадан ошиқ!' : totalVariance < 0 ? 'Тежам' : 'Режага мос'}
          </p>
        </div>
      </div>

      {comparison?.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
              <LayoutList size={14} className="text-indigo-500" />Тоифа бўйича солиштирма
            </h3>
            <button
              onClick={() => exportSmetaXLSX({ stage, report })}
              className="flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl hover:bg-emerald-100 transition-colors">
              <FileSpreadsheet size={13} />XLSX юклаш
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60">
                  <th className="text-left px-4 py-2.5 text-[10px] font-bold text-slate-400 uppercase tracking-wide">Тоифа</th>
                  <th className="text-right px-4 py-2.5 text-[10px] font-bold text-slate-400 uppercase tracking-wide">Режа</th>
                  <th className="text-right px-4 py-2.5 text-[10px] font-bold text-slate-400 uppercase tracking-wide">Амалий</th>
                  <th className="text-right px-4 py-2.5 text-[10px] font-bold text-slate-400 uppercase tracking-wide">Фарқ</th>
                  <th className="text-center px-4 py-2.5 text-[10px] font-bold text-slate-400 uppercase tracking-wide w-[80px]">%</th>
                  <th className="px-4 py-2.5 w-[160px]" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {comparison.map(c => {
                  const cat = CATS.find(x => x.value === c.category) || CATS[5];
                  const CatIcon = cat.icon;
                  const over = c.variance > 0 && c.planned > 0;
                  const under = c.variance < 0 && c.planned > 0;
                  const unplanned = c.planned === 0 && c.actual > 0;
                  const barPct = c.planned > 0 ? Math.min(120, Math.round((c.actual / c.planned) * 100)) : 100;
                  return (
                    <tr key={c.category} className={`${over ? 'bg-red-50/30' : under ? 'bg-emerald-50/20' : ''} hover:bg-slate-50/40 transition-colors`}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${cat.badge}`}>
                            <CatIcon size={12} />
                          </div>
                          <span className="font-semibold text-slate-700">{cat.label}</span>
                          {unplanned && <span className="text-[10px] text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded font-semibold">Режасиз!</span>}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-slate-600">{c.planned > 0 ? formatCurrency(c.planned) : <span className="text-slate-300">—</span>}</td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-800">{formatCurrency(c.actual)}</td>
                      <td className={`px-4 py-3 text-right font-bold ${over ? 'text-red-600' : under ? 'text-emerald-600' : unplanned ? 'text-amber-600' : 'text-slate-400'}`}>
                        {c.variance !== 0 ? `${c.variance > 0 ? '+' : ''}${formatCurrency(c.variance)}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`text-xs font-bold px-2 py-0.5 rounded-lg ${over ? 'text-red-700 bg-red-100' : under ? 'text-emerald-700 bg-emerald-100' : 'text-slate-500 bg-slate-100'}`}>
                          {c.planned > 0 ? `${c.pct}%` : '—'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden w-full">
                          <div className={`h-full rounded-full transition-all ${over ? 'bg-red-400' : under ? 'bg-emerald-400' : 'bg-blue-400'}`} style={{ width: `${Math.min(100, barPct)}%` }} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-slate-50">
                  <td className="px-4 py-3 font-bold text-slate-800 text-sm">ЖАМИ</td>
                  <td className="px-4 py-3 text-right font-bold text-indigo-700">{formatCurrency(totalPlanned)}</td>
                  <td className={`px-4 py-3 text-right font-bold ${isOver ? 'text-red-600' : 'text-emerald-600'}`}>{formatCurrency(totalActual)}</td>
                  <td className={`px-4 py-3 text-right font-bold ${isOver ? 'text-red-600' : 'text-emerald-600'}`}>
                    {isOver ? '+' : ''}{formatCurrency(totalVariance)}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-lg ${isOver ? 'text-red-700 bg-red-100' : 'text-emerald-700 bg-emerald-100'}`}>{pct}%</span>
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3">
        {overItems.length > 0 && (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-4">
            <h4 className="text-xs font-bold text-red-700 flex items-center gap-1.5 mb-3">
              <TrendingUp size={13} />Режадан ОШИҚ ({overItems.length} та тоифа)
            </h4>
            <div className="space-y-1.5">
              {overItems.map(c => {
                const cat = CATS.find(x => x.value === c.category) || CATS[5];
                return (
                  <div key={c.category} className="flex items-center gap-3 text-xs">
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${cat.badge}`}>{cat.label}</span>
                    <span className="text-slate-600">Режа: {formatCurrency(c.planned)}</span>
                    <span className="text-slate-600">→ Амалий: {formatCurrency(c.actual)}</span>
                    <span className="font-bold text-red-600 ml-auto">+{formatCurrency(c.variance)} ({c.pct}%)</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {underItems.length > 0 && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4">
            <h4 className="text-xs font-bold text-emerald-700 flex items-center gap-1.5 mb-3">
              <TrendingDown size={13} />Тежам ({underItems.length} та тоифа)
            </h4>
            <div className="space-y-1.5">
              {underItems.map(c => {
                const cat = CATS.find(x => x.value === c.category) || CATS[5];
                return (
                  <div key={c.category} className="flex items-center gap-3 text-xs">
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${cat.badge}`}>{cat.label}</span>
                    <span className="text-slate-600">Режа: {formatCurrency(c.planned)}</span>
                    <span className="text-slate-600">→ Амалий: {formatCurrency(c.actual)}</span>
                    <span className="font-bold text-emerald-600 ml-auto">{formatCurrency(c.variance)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {unplannedItems.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4">
            <h4 className="text-xs font-bold text-amber-700 flex items-center gap-1.5 mb-3">
              <AlertTriangle size={13} />Режада кўрсатилмаган харажатлар ({unplannedItems.length} та)
            </h4>
            <div className="space-y-1.5">
              {unplannedItems.map(c => {
                const cat = CATS.find(x => x.value === c.category) || CATS[5];
                return (
                  <div key={c.category} className="flex items-center gap-3 text-xs">
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${cat.badge}`}>{cat.label}</span>
                    <span className="font-bold text-amber-700 ml-auto">{formatCurrency(c.actual)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {(report.lineAnalysis || []).length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50">
            <h3 className="text-sm font-semibold text-slate-800">Смета қатори ↔ харажат</h3>
            <p className="text-[11px] text-slate-400 mt-0.5">Режа / QR / қайтариш / боғланган харажат. 105% дан ошса қизил.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60">
                  <th className="text-left px-4 py-2 text-[10px] font-bold text-slate-400 uppercase">Қатор</th>
                  <th className="text-right px-4 py-2 text-[10px] font-bold text-slate-400 uppercase">Режа</th>
                  <th className="text-right px-4 py-2 text-[10px] font-bold text-slate-400 uppercase">QR / қайтган</th>
                  <th className="text-right px-4 py-2 text-[10px] font-bold text-slate-400 uppercase">Харажат</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {report.lineAnalysis.map((row) => (
                  <tr key={row.itemId} className={row.overSmeta ? 'bg-red-50/40' : ''}>
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-slate-800">{row.description}</p>
                      <p className="text-[10px] text-slate-400">{CAT[row.category]?.label || row.category}</p>
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-600">
                      {row.planQty} · {formatCurrency(row.planAmount)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-600">
                      {row.usedQty}/{row.planQty}{row.returnedQty > 0 ? ` (−${row.returnedQty})` : ''}
                    </td>
                    <td className={`px-4 py-2.5 text-right font-bold ${row.overSmeta ? 'text-red-600' : 'text-slate-800'}`}>
                      {formatCurrency(row.linkedAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(report.unlinkedExpenses || []).length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4">
          <h4 className="text-xs font-bold text-amber-800 mb-2">
            Сметасиз харажат ({report.unlinkedExpenses.length} та) · {formatCurrency(report.unlinkedTotal || 0)}
          </h4>
          <p className="text-[11px] text-amber-700 mb-2">Жим йўқолмайди — смета қаторига боғланмаган.</p>
          <div className="space-y-1">
            {report.unlinkedExpenses.map((e) => (
              <div key={e._id} className="flex items-center gap-2 text-xs text-amber-900">
                <span className="truncate flex-1">{e.description}</span>
                <span className="font-bold">{formatCurrency(e.amount)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {spenders.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50">
            <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
              <Users size={14} className="text-blue-500" />Харажат қилганлар
            </h3>
          </div>
          <div className="divide-y divide-slate-50">
            {spenders.map((sp, i) => (
              <div key={i} className="px-5 py-3.5 flex items-center gap-4">
                <div className="w-8 h-8 rounded-xl bg-indigo-100 flex items-center justify-center shrink-0">
                  <span className="text-xs font-bold text-indigo-600">{(sp.name[0] || '?').toUpperCase()}</span>
                </div>
                <div className="flex-1">
                  <p className="text-sm font-semibold text-slate-800">{sp.name}</p>
                  <p className="text-xs text-slate-400">{sp.role} · {sp.count} та ёзув</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-slate-900">{formatCurrency(sp.total)}</p>
                  {totalActual > 0 && (
                    <p className="text-xs text-slate-400">{Math.round((sp.total / totalActual) * 100)}%</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Smeta() {
  const navigate = useNavigate();
  const notify = useNotify();
  const user = useAuthStore(s => s.user);
  const canEdit = ['admin', 'super_admin', 'foreman'].includes(user?.role);
  const canAssignFloor = ['admin', 'super_admin'].includes(user?.role);
  const qc = useQueryClient();

  const [selectedStageId, setSelectedStageId] = useState(null);
  const [selectedStage, setSelectedStage] = useState(null);
  const [expandedProjects, setExpandedProjects] = useState(new Set());
  const [expandedTypes, setExpandedTypes] = useState(new Set());
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('plan');
  const [selectedCategory, setSelectedCategory] = useState('__all__');
  const [selectedProject, setSelectedProject] = useState('__all__');

  const { data: projects } = useQuery({
    queryKey: ['projects-smeta-filter'],
    queryFn: () => api.get('/projects?limit=100'),
    select: r => r.data,
  });

  const complexes = useMemo(() => projects?.filter(p => p.isComplex) || [], [projects]);
  const visibleProjects = useMemo(() => {
    if (!projects?.length) return [];
    if (!complexes.length) return projects;
    if (selectedCategory === '__all__') return projects.filter(p => !p.isComplex);
    return projects.filter(p => String(p.parentId) === selectedCategory);
  }, [projects, complexes, selectedCategory]);

  const { data: stages } = useQuery({
    queryKey: ['stages-smeta-all'],
    queryFn: () => api.get('/stages?limit=500'),
    select: r => r.data,
  });

  useEffect(() => {
    if (!selectedStageId || !stages?.length) return;
    const fresh = stages.find((s) => s._id === selectedStageId);
    if (fresh) setSelectedStage(fresh);
  }, [stages, selectedStageId]);

  const { data: stockItems, isLoading: stockLoading } = useQuery({
    queryKey: ['smeta-stock'],
    queryFn: () => api.get('/stage-expenses/stock'),
    select: r => r.data,
  });

  const { data: expenses } = useQuery({
    queryKey: ['stage-expenses', selectedStageId],
    queryFn: () => api.get(`/stage-expenses?stageId=${selectedStageId}&limit=500`),
    select: r => r.data,
    enabled: !!selectedStageId,
  });
  const grandTotal = (expenses || []).reduce((s, e) => s + (e.amount || 0), 0);

  const stageGroups = useMemo(() => {
    const map = new Map();
    (stages || []).forEach(s => {
      const pid = typeof s.projectId === 'string' ? s.projectId : s.projectId?._id || 'unknown';
      const pname = typeof s.projectId === 'string' ? 'Лойиҳа' : s.projectId?.name || 'Лойиҳа';
      if (!map.has(pid)) map.set(pid, { projectId: pid, projectName: pname, stages: [] });
      map.get(pid).stages.push(s);
    });
    return Array.from(map.values());
  }, [stages]);

  const filteredGroups = useMemo(() => {
    let groups = stageGroups;
    if (selectedProject !== '__all__') {
      groups = groups.filter(g => g.projectId === selectedProject);
    } else if (selectedCategory !== '__all__') {
      const ids = new Set((projects || []).filter(p => String(p.parentId) === selectedCategory).map(p => p._id));
      groups = groups.filter(g => ids.has(g.projectId));
    }
    if (!search.trim()) return groups;
    const q = search.toLowerCase();
    return groups.map(g => ({
      ...g,
      stages: g.stages.filter(s => s.name.toLowerCase().includes(q)),
    })).filter(g => g.stages.length);
  }, [stageGroups, search, selectedProject, selectedCategory, projects]);

  useEffect(() => {
    if (stageGroups.length && !expandedProjects.size) {
      const first = stageGroups[0];
      setExpandedProjects(new Set([first.projectId]));
      setExpandedTypes(new Set(groupStagesByType(first.stages).map((t) => `${first.projectId}:${t.type}`)));
    }
  }, [stageGroups]);

  const toggleProject = (pid) =>
    setExpandedProjects(prev => { const n = new Set(prev); n.has(pid) ? n.delete(pid) : n.add(pid); return n; });

  const toggleType = (key) =>
    setExpandedTypes((prev) => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });

  const selectStage = (stage) => {
    setSelectedStageId(stage._id);
    setSelectedStage(stage);
    setTab('plan');
    const pid = typeof stage.projectId === 'string' ? stage.projectId : stage.projectId?._id;
    setExpandedProjects(prev => new Set([...prev, pid]));
    setExpandedTypes((prev) => new Set([...prev, `${pid}:${stage.type || 'custom'}`]));
  };

  const onSaved = () => {
    qc.invalidateQueries({ queryKey: ['stage-expenses', selectedStageId] });
    qc.invalidateQueries({ queryKey: ['stage-stats', selectedStageId] });
    qc.invalidateQueries({ queryKey: ['stages-smeta-all'] });
    qc.invalidateQueries({ queryKey: ['smeta-stock'] });
    qc.invalidateQueries({ queryKey: ['smeta-report', selectedStageId] });
    qc.invalidateQueries({ queryKey: ['stage-product-report', selectedStageId] });
    qc.invalidateQueries({ queryKey: ['floor-product-report'] });
  };

  const [assigningFloor, setAssigningFloor] = useState(false);
  const handleFloorAssign = async (floorNumber) => {
    const val = floorNumber === '' ? null : Number(floorNumber);
    setAssigningFloor(true);
    try {
      const res = await api.put(`/stages/${selectedStageId}`, { floorNumber: val });
      const updated = res.data || res;
      setSelectedStage(prev => ({ ...prev, floorNumber: updated.floorNumber ?? val }));
      qc.invalidateQueries({ queryKey: ['stages-smeta-all'] });
    } catch (e) {
      notify.error(e?.message || 'Қават сақланмади');
    }
    finally { setAssigningFloor(false); }
  };

  const budgetPlanned = selectedStage?.budget?.planned || 0;
  const budgetDiff = grandTotal - budgetPlanned;

  return (
    <div className="flex h-[calc(100vh-4rem)] overflow-hidden bg-slate-50">

      <div className="w-72 shrink-0 bg-white border-r border-slate-200 flex flex-col overflow-hidden">

        <div className="px-4 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2 mb-1">
            <button onClick={() => navigate(-1)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 transition-colors">
              <ArrowLeft size={14} />
            </button>
            <h2 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
              <Receipt size={14} className="text-blue-500" />Смета
            </h2>
          </div>
          <p className="text-[11px] text-slate-400 ml-7">Блок → босқич → қават бирлиги</p>
        </div>

        {(projects?.length > 0) && (
          <div className="px-3 py-2.5 border-b border-slate-100 space-y-1.5">
            {complexes.length > 0 && (
              <div className="relative flex items-center">
                <Building2 size={12} className="absolute left-2.5 text-slate-400 pointer-events-none" />
                <select
                  value={selectedCategory}
                  onChange={e => { setSelectedCategory(e.target.value); setSelectedProject('__all__'); }}
                  className="input text-xs pl-7 pr-8 rounded-xl cursor-pointer"
                >
                  <option value="__all__">Барча категория</option>
                  {complexes.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
                </select>
              </div>
            )}
            <div className="relative flex items-center">
              <Hash size={12} className="absolute left-2.5 text-slate-400 pointer-events-none" />
              <select
                value={selectedProject}
                onChange={e => setSelectedProject(e.target.value)}
                className="input text-xs pl-7 pr-8 rounded-xl cursor-pointer"
              >
                <option value="__all__">Барча объектлар</option>
                {visibleProjects.map(p => <option key={p._id} value={p._id}>{p.name}</option>)}
              </select>
            </div>
          </div>
        )}

        <div className="px-3 py-2.5 border-b border-slate-100">
          <div className="relative">
            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input type="text" value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Этап қидириш..."
              className="w-full text-xs pl-8 pr-3 py-1.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-200 bg-white" />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto py-1.5">
          {filteredGroups.map(group => (
            <div key={group.projectId}>
              <button onClick={() => toggleProject(group.projectId)}
                className="w-full flex items-center gap-2 px-4 py-2.5 text-left hover:bg-slate-50 transition-colors">
                {expandedProjects.has(group.projectId)
                  ? <ChevronDown size={12} className="text-slate-400 shrink-0" />
                  : <ChevronRight size={12} className="text-slate-400 shrink-0" />}
                <Building2 size={13} className="text-blue-500 shrink-0" />
                <span className="text-xs font-semibold text-slate-700 truncate flex-1">{group.projectName}</span>
                <span className="text-[10px] text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded-full shrink-0">
                  {group.stages.length}
                </span>
              </button>

              {expandedProjects.has(group.projectId) && (
                <div className="ml-7 border-l border-slate-100 mb-1">
                  {groupStagesByType(group.stages).map((tg) => {
                    const typeKey = `${group.projectId}:${tg.type}`;
                    const typeOpen = expandedTypes.has(typeKey);
                    return (
                      <div key={typeKey}>
                        <button
                          type="button"
                          onClick={() => toggleType(typeKey)}
                          className="w-full flex items-center gap-1.5 px-3 py-1.5 text-left hover:bg-slate-50 transition-colors"
                        >
                          {typeOpen
                            ? <ChevronDown size={11} className="text-slate-400 shrink-0" />
                            : <ChevronRight size={11} className="text-slate-400 shrink-0" />}
                          <span className="text-[11px] font-semibold text-slate-600 truncate flex-1">
                            {tg.meta.icon} {tg.meta.label}
                          </span>
                          <span className="text-[10px] text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded-full shrink-0">
                            {tg.stages.length}
                          </span>
                        </button>
                        {typeOpen && tg.stages.map((stage) => {
                          const isSelected = selectedStageId === stage._id;
                          const sm = STATUS_META[stage.status] || STATUS_META.pending;
                          return (
                            <button key={stage._id} onClick={() => selectStage(stage)}
                              className={`w-full text-left pl-6 pr-3 py-2 transition-colors border-l-2 ${isSelected ? 'border-blue-500 bg-blue-50' : 'border-transparent hover:bg-slate-50'
                                }`}>
                              <div className="flex items-center gap-1.5">
                                <Layers size={11} className={isSelected ? 'text-blue-500 shrink-0' : 'text-slate-400 shrink-0'} />
                                <span className={`text-xs font-medium truncate ${isSelected ? 'text-blue-700' : 'text-slate-600'}`}>
                                  {stageUnitLabel(stage)}
                                </span>
                              </div>
                              {stage.name && stage.name !== tg.meta.label && (
                                <p className={`text-[10px] truncate ml-4 ${isSelected ? 'text-blue-500' : 'text-slate-400'}`}>{stage.name}</p>
                              )}
                              <div className="flex items-center gap-1.5 mt-0.5 ml-4 flex-wrap">
                                <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded ${sm.bg} ${sm.color}`}>{sm.label}</span>
                                {stage.smetaStatus === 'approved' && (
                                  <span className="text-[9px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded flex items-center gap-0.5">
                                    <ShieldCheck size={8} />Смета✓
                                  </span>
                                )}
                                {stage.smetaProgress?.overallPct != null && (
                                  <span className="text-[9px] font-bold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">
                                    {formatPct(stage.smetaProgress.overallPct)}
                                  </span>
                                )}
                                {(stage.smetaItems?.length > 0 && stage.smetaStatus !== 'approved') && (
                                  <span className="text-[9px] font-semibold text-amber-600 bg-amber-100 px-1.5 py-0.5 rounded">Лойиҳа</span>
                                )}
                                {(stage.budget?.actual || 0) > 0 && (
                                  <span className="text-[10px] text-slate-400">{formatCurrency(stage.budget.actual)}</span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}

          {filteredGroups.length === 0 && (
            <p className="text-center text-xs text-slate-400 py-8">Этап топилмади</p>
          )}
        </div>

        {(stockItems || []).length > 0 && (
          <div className="px-4 py-3 border-t border-slate-100 bg-slate-50">
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1.5 flex items-center gap-1">
              <Package size={10} />Склад қолдиғи
            </p>
            <p className="text-xs text-slate-600 font-semibold">{(stockItems || []).length} та позиция мавжуд</p>
            <p className="text-[10px] text-slate-400">Материаллар ва нархлар тайёр</p>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        {!selectedStageId ? (
          <div className="flex flex-col items-center justify-center h-full gap-4">
            <Receipt size={52} className="text-slate-300" />
            <div className="text-center">
              <p className="text-sm font-bold text-slate-600 mb-1">Босқич × қават танланг</p>
              <p className="text-sm text-slate-400">Чапда блок → босқич тури → қават бирлиги</p>
            </div>
          </div>
        ) : (
          <div className="p-6 space-y-5 max-auto">

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm px-6 py-5">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div>
                  <div className="flex items-center gap-1.5 mb-2 flex-wrap">
                    <span className="text-[11px] font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-lg">
                      🏢 {typeof selectedStage?.projectId === 'string' ? 'Лойиҳа' : selectedStage?.projectId?.name || 'Лойиҳа'}
                    </span>
                    <span className="text-slate-300 text-xs">›</span>
                    {(() => {
                      const tm = STAGE_TYPE_META[selectedStage?.type] || STAGE_TYPE_META.custom;
                      const label = selectedStage?.type === 'custom' && String(selectedStage?.customTypeName || '').trim()
                        ? String(selectedStage.customTypeName).trim()
                        : tm.label;
                      return (
                        <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-lg">
                          {tm.icon} {label}
                        </span>
                      );
                    })()}
                  </div>
                  <h2 className="text-xl font-bold text-slate-900 mb-2">{selectedStage?.name}</h2>
                  <div className="flex items-center gap-2 flex-wrap">
                    {(() => {
                      const sm = STATUS_META[selectedStage?.status] || STATUS_META.pending;
                      return (
                        <span className={`text-xs font-semibold px-2.5 py-1 rounded-lg ${sm.bg} ${sm.color}`}>
                          {sm.label}
                        </span>
                      );
                    })()}
                    {selectedStage?.smetaStatus === 'approved' && (
                      <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-lg">
                        <ShieldCheck size={10} /> Смета тасдиқ
                      </span>
                    )}
                  </div>
                  <div className="mt-3">
                    <StageProgressHeader progress={selectedStage?.smetaProgress} size="lg" />
                  </div>

                  <StageFloorAssign
                    stage={selectedStage}
                    project={
                      (typeof selectedStage?.projectId === 'object' && selectedStage.projectId)
                      || projects.find((p) => String(p._id) === String(selectedStage?.projectId?._id || selectedStage?.projectId))
                      || null
                    }
                    canAssign={canAssignFloor}
                    assigning={assigningFloor}
                    onAssign={handleFloorAssign}
                  />
                </div>

                <div className="flex gap-5 flex-wrap">
                  <div className="text-right">
                    <p className="text-[10px] text-slate-400 mb-0.5">Бюджет режа</p>
                    <p className="text-xl font-bold text-slate-800">{formatCurrency(budgetPlanned)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-slate-400 mb-0.5">Жами харажат</p>
                    <p className={`text-xl font-bold ${grandTotal > budgetPlanned && budgetPlanned > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                      {formatCurrency(grandTotal)}
                    </p>
                  </div>
                  {budgetPlanned > 0 && (
                    <div className="text-right">
                      <p className="text-[10px] text-slate-400 mb-0.5">Фарқ</p>
                      <div className="flex items-center gap-1 justify-end">
                        {budgetDiff > 0
                          ? <TrendingUp size={14} className="text-red-500" />
                          : budgetDiff < 0
                            ? <TrendingDown size={14} className="text-emerald-600" />
                            : <Minus size={14} className="text-slate-400" />}
                        <p className={`text-xl font-bold ${budgetDiff > 0 ? 'text-red-600' : budgetDiff < 0 ? 'text-emerald-600' : 'text-slate-500'}`}>
                          {budgetDiff > 0 ? '+' : ''}{formatCurrency(budgetDiff)}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {budgetPlanned > 0 && (
                <div className="mt-4">
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                    <span>Бюджет / харажат %</span>
                    <span className="font-semibold">{Math.round((grandTotal / budgetPlanned) * 100)}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${grandTotal > budgetPlanned ? 'bg-red-500' : 'bg-emerald-500'}`}
                      style={{ width: `${Math.min(100, (grandTotal / budgetPlanned) * 100)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 bg-white rounded-2xl border border-slate-200 p-1 shadow-sm">
              {[
                { id: 'plan',     label: 'Режа (Смета)',      icon: ClipboardEdit },
                { id: 'expenses', label: 'Харажатлар',        icon: CalendarCheck2 },
                { id: 'products', label: 'Маҳсулотлар',       icon: Package },
                { id: 'analysis', label: 'Таҳлил / Солиштир', icon: BarChart3 },
              ].map(t => {
                const Icon = t.icon;
                return (
                  <button key={t.id} onClick={() => setTab(t.id)}
                    className={`flex items-center gap-2 flex-1 justify-center text-xs font-semibold px-4 py-2.5 rounded-xl transition-all ${
                      tab === t.id
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-500 hover:bg-slate-50'
                    }`}>
                    <Icon size={13} />{t.label}
                    {t.id === 'plan' && selectedStage?.smetaStatus === 'approved' && (
                      <span className="text-[9px] font-bold bg-emerald-400 text-white px-1.5 py-0.5 rounded-full ml-0.5">✓</span>
                    )}
                  </button>
                );
              })}
            </div>

            {tab === 'plan' && canEdit && (
              <SmetaPlanForm
                key={selectedStageId}
                stage={selectedStage}
                onSaved={onSaved}
              />
            )}

            {tab === 'expenses' && (
              <div className="space-y-5">
                {canEdit && (
                  <MultiRowForm
                    key={selectedStageId}
                    stageId={selectedStageId}
                    projectId={typeof selectedStage?.projectId === 'string' ? selectedStage?.projectId : selectedStage?.projectId?._id}
                    stockItems={stockItems}
                    stockLoading={stockLoading}
                    smetaItems={selectedStage?.smetaItems || []}
                    onSaved={onSaved}
                  />
                )}
                <div>
                  <h3 className="text-sm font-bold text-slate-700 mb-3 flex items-center gap-2">
                    <CalendarCheck2 size={14} className="text-blue-500" />Кунлик харажат журнали
                  </h3>
                  <DailyLog stageId={selectedStageId} canEdit={canEdit} />
                </div>
              </div>
            )}

            {tab === 'products' && (
              <ProductView
                stage={selectedStage}
                project={(projects || []).find((p) => {
                  const pid = typeof selectedStage?.projectId === 'string'
                    ? selectedStage.projectId
                    : selectedStage?.projectId?._id;
                  return String(p._id) === String(pid);
                })}
                showPrices={canViewProductPrices(user?.role)}
              />
            )}

            {tab === 'analysis' && (
              <AnalysisView
                stage={selectedStage}
                project={(projects || []).find((p) => {
                  const pid = typeof selectedStage?.projectId === 'string'
                    ? selectedStage.projectId
                    : selectedStage?.projectId?._id;
                  return String(p._id) === String(pid);
                })}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
