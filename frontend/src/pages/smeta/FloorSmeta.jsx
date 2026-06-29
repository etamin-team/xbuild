import { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  BarChart, Bar, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  Cell, PieChart, Pie, Legend,
} from 'recharts';
import * as XLSX from 'xlsx';
import {
  Building2, Layers, ChevronDown, ChevronRight, Plus, Trash2, X,
  ShieldCheck, FileText, AlertTriangle, TrendingUp, TrendingDown,
  FileSpreadsheet, Wand2, RefreshCw, Copy, CircleCheck, Loader2,
  BarChart3, Receipt, ArrowLeft, Search, ClipboardEdit, CalendarCheck2, Package, Hash,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../../api';
import { formatCurrency } from '../../utils/format';
import { useAuthStore } from '../../store/authStore';
import { useNotify } from '../../hooks/useNotify';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { SumInput } from '../../components/common/SumInput';

const CATS = [
  { value:'materials',  label:'Материаллар', color:'#6366F1', bg:'bg-indigo-100 text-indigo-700' },
  { value:'labor',      label:'Меҳнат',      color:'#10B981', bg:'bg-emerald-100 text-emerald-700' },
  { value:'equipment',  label:'Техника',      color:'#F59E0B', bg:'bg-amber-100 text-amber-700' },
  { value:'logistics',  label:'Логистика',    color:'#0EA5E9', bg:'bg-sky-100 text-sky-700' },
  { value:'admin',      label:'Бошқарув',     color:'#8B5CF6', bg:'bg-violet-100 text-violet-700' },
  { value:'other',      label:'Бошқа',        color:'#6B7280', bg:'bg-slate-100 text-slate-600' },
];
const CAT = Object.fromEntries(CATS.map(c => [c.value, c]));

function fmtM(v) {
  if (!v) return '0';
  if (v >= 1_000_000_000) return `${(v/1e9).toFixed(1)}B`;
  if (v >= 1_000_000)     return `${(v/1e6).toFixed(1)}M`;
  if (v >= 1_000)         return `${(v/1e3).toFixed(0)}K`;
  return String(Math.round(v));
}

function makeRow() {
  return { _key: Date.now()+Math.random(), category:'materials', description:'', unit:'', qty:'', unitPrice:'', amount:'', notes:'' };
}

function PlanForm({ floor, onSaved }) {
  const notify  = useNotify();
  const user    = useAuthStore(s => s.user);
  const canApprove = ['admin','super_admin'].includes(user?.role);
  const qc = useQueryClient();

  const [rows, setRows] = useState(() =>
    (floor?.items?.length ? floor.items : [makeRow()]).map(it => ({
      ...it, _key: it._id || (Date.now()+Math.random()),
      qty: String(it.qty ?? ''), unitPrice: String(it.unitPrice ?? ''), amount: String(it.amount ?? ''),
    }))
  );
  const [saving, setSaving]     = useState(false);
  const [approving, setApproving] = useState(false);
  const [applyingTpl, setApplyingTpl] = useState(false);
  const isApproved = floor?.status === 'approved';

  useEffect(() => {
    setRows((floor?.items?.length ? floor.items : [makeRow()]).map(it => ({
      ...it, _key: it._id || (Date.now()+Math.random()),
      qty: String(it.qty ?? ''), unitPrice: String(it.unitPrice ?? ''), amount: String(it.amount ?? ''),
    })));
  }, [floor?._id]);

  const upd = (key, ch) => setRows(prev => prev.map(r => {
    if (r._key !== key) return r;
    const n = { ...r, ...ch };
    if ('qty' in ch || 'unitPrice' in ch) {
      const q = parseFloat('qty' in ch ? ch.qty : r.qty) || 0;
      const p = parseFloat('unitPrice' in ch ? ch.unitPrice : r.unitPrice) || 0;
      if (q > 0 && p > 0) n.amount = String(+(q*p).toFixed(0));
    }
    return n;
  }));

  const grandTotal = rows.reduce((s, r) => s + (parseFloat(r.amount)||0), 0);
  const validRows  = rows.filter(r => r.description?.trim() && parseFloat(r.amount) > 0);

  const handleSave = async () => {
    if (!validRows.length) { notify.error('Камида битта қатор тўлдирилсин'); return; }
    setSaving(true);
    try {
      await api.put(`/floor-smeta/${floor._id}`, { items: validRows.map(r => ({
        category: r.category, description: r.description.trim(),
        unit: r.unit, qty: parseFloat(r.qty)||1, unitPrice: parseFloat(r.unitPrice)||0, amount: parseFloat(r.amount),
        notes: r.notes||'',
      })) });
      qc.invalidateQueries({ queryKey: ['floor-smeta'] });
      notify.success('Смета сақланди');
      onSaved?.();
    } catch(e) { notify.error(e.message||'Хато'); }
    finally { setSaving(false); }
  };

  const handleApprove = async () => {
    setApproving(true);
    try {
      await api.post(`/floor-smeta/${floor._id}/approve`);
      qc.invalidateQueries({ queryKey: ['floor-smeta'] });
      notify.success('Тасдиқланди!');
      onSaved?.();
    } catch(e) { notify.error(e.message||'Хато'); }
    finally { setApproving(false); }
  };

  const handleTemplate = async () => {
    if (rows.some(r => r.description?.trim())) {
      if (!window.confirm('Мавжуд маълумотлар ўчириб шаблон юкланади. Давом этасизми?')) return;
    }
    setApplyingTpl(true);
    try {
      const res = await api.post(`/floor-smeta/${floor._id}/apply-template`);
      const items = res.data?.items || [];
      setRows(items.map(it => ({ ...it, _key: it._id||(Date.now()+Math.random()), qty:String(it.qty), unitPrice:String(it.unitPrice), amount:String(it.amount) })));
      qc.invalidateQueries({ queryKey: ['floor-smeta'] });
      notify.success('Шаблон юкланди!');
    } catch(e) { notify.error(e.message||'Хато'); }
    finally { setApplyingTpl(false); }
  };

  const catTotals = CATS.map(c => ({
    ...c,
    total: rows.filter(r => r.category === c.value).reduce((s, r) => s+(parseFloat(r.amount)||0), 0),
  })).filter(c => c.total > 0);

  return (
    <div className="space-y-4">
      {isApproved && (
        <div className="flex items-center gap-3 px-5 py-3 bg-emerald-50 border border-emerald-200 rounded-2xl">
          <ShieldCheck size={16} className="text-emerald-500 shrink-0" />
          <div className="flex-1">
            <p className="text-sm font-bold text-emerald-800">Смета тасдиқланган</p>
            {floor.approvedAt && <p className="text-xs text-emerald-600">{new Date(floor.approvedAt).toLocaleDateString()}</p>}
          </div>
          <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-2 py-1 rounded-lg">ТАСДИҚ</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-3 flex-wrap">
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <ClipboardEdit size={14} className="text-indigo-500" />
              Режавий смета — {floor?.label}
            </h3>
            <div className="flex items-center gap-2">
              <button onClick={handleTemplate} disabled={applyingTpl||isApproved}
                className="flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1.5 rounded-xl border border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100 disabled:opacity-50 transition-colors">
                {applyingTpl ? <RefreshCw size={11} className="animate-spin"/> : <Wand2 size={11}/>}
                Шаблон
              </button>
              <span className={`text-[11px] font-bold px-2.5 py-1 rounded-lg ${isApproved ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                {isApproved ? '✓ Тасдиқ' : 'Лойиҳа'}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs min-w-[680px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60">
                  <th className="text-left px-3 py-2 text-[10px] font-bold text-slate-400 uppercase w-[120px]">Тоифа</th>
                  <th className="text-left px-3 py-2 text-[10px] font-bold text-slate-400 uppercase">Тавсиф</th>
                  <th className="text-right px-3 py-2 text-[10px] font-bold text-slate-400 uppercase w-[70px]">Миқдор</th>
                  <th className="text-left px-3 py-2 text-[10px] font-bold text-slate-400 uppercase w-[55px]">Ўлчов</th>
                  <th className="text-right px-3 py-2 text-[10px] font-bold text-slate-400 uppercase w-[110px]">Бирлик нарх</th>
                  <th className="text-right px-3 py-2 text-[10px] font-bold text-slate-400 uppercase w-[115px]">Жами</th>
                  <th className="w-6"/>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {rows.map(row => {
                  const cat = CAT[row.category] || CATS[0];
                  return (
                    <tr key={row._key} className="hover:bg-slate-50/40 transition-colors group">
                      <td className="px-2 py-1.5">
                        <select value={row.category} onChange={e => upd(row._key,{category:e.target.value})}
                          className="w-full text-xs border border-slate-200 rounded-lg px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-indigo-200 bg-white">
                          {CATS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                        </select>
                      </td>
                      <td className="px-2 py-1.5">
                        <input type="text" value={row.description} onChange={e=>upd(row._key,{description:e.target.value})}
                          placeholder={`${cat.label} тавсифи...`}
                          className="w-full text-xs border border-slate-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-indigo-200" />
                      </td>
                      <td className="px-2 py-1.5">
                        <input type="number" min="0" step="any" value={row.qty} onChange={e=>upd(row._key,{qty:e.target.value})}
                          placeholder="1" className="w-full text-xs border border-slate-200 rounded-lg px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-indigo-200 text-right" />
                      </td>
                      <td className="px-2 py-1.5">
                        <input type="text" value={row.unit} onChange={e=>upd(row._key,{unit:e.target.value})}
                          placeholder="м²" className="w-full text-xs border border-slate-200 rounded-lg px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-indigo-200" />
                      </td>
                      <td className="px-2 py-1.5">
                        <SumInput
                          value={row.unitPrice}
                          onChange={(raw) => upd(row._key, { unitPrice: raw === '' ? '' : String(raw) })}
                          placeholder="0"
                          className="w-full text-xs border border-slate-200 rounded-lg px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-indigo-200 text-right"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <SumInput
                          value={row.amount}
                          onChange={(raw) => upd(row._key, { amount: raw === '' ? '' : String(raw) })}
                          placeholder="0"
                          className="w-full text-xs border border-slate-200 rounded-lg px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-indigo-200 text-right font-bold bg-slate-50"
                        />
                      </td>
                      <td className="px-1 py-1.5 text-center">
                        {rows.length > 1 && (
                          <button onClick={()=>setRows(p=>p.filter(r=>r._key!==row._key))}
                            className="p-0.5 rounded text-slate-300 hover:text-red-500 hover:bg-red-50 transition-colors opacity-0 group-hover:opacity-100">
                            <X size={11}/>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex gap-1.5 flex-wrap">
              {CATS.slice(0,4).map(c => (
                <button key={c.value} onClick={()=>setRows(p=>[...p,{...makeRow(),category:c.value}])}
                  className={`flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-lg border ${c.bg} border-current/20 hover:opacity-80`}>
                  <Plus size={9}/>{c.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3 ml-auto">
              <div className="text-right">
                <p className="text-[10px] text-slate-400">Жами</p>
                <p className="text-base font-bold text-indigo-700">{formatCurrency(grandTotal)}</p>
              </div>
              {!isApproved && (
                <button onClick={handleSave} disabled={saving||!validRows.length}
                  className="flex items-center gap-1.5 text-xs font-bold bg-indigo-600 text-white px-4 py-2 rounded-xl hover:bg-indigo-700 disabled:opacity-50">
                  {saving ? <Loader2 size={12} className="animate-spin"/> : <CircleCheck size={12}/>}
                  Сақлаш
                </button>
              )}
              {!isApproved && canApprove && validRows.length > 0 && (
                <button onClick={handleApprove} disabled={approving}
                  className="flex items-center gap-1.5 text-xs font-bold bg-emerald-600 text-white px-4 py-2 rounded-xl hover:bg-emerald-700 disabled:opacity-50">
                  {approving ? <Loader2 size={12} className="animate-spin"/> : <ShieldCheck size={12}/>}
                  Тасдиқлаш
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <h4 className="text-xs font-bold text-slate-700 mb-3">Тоифа бўйича</h4>
            {catTotals.length > 0 ? (
              <div className="space-y-2">
                {catTotals.map(c => {
                  const pct = grandTotal > 0 ? (c.total/grandTotal)*100 : 0;
                  return (
                    <div key={c.value}>
                      <div className="flex items-center justify-between text-[10px] mb-0.5">
                        <span className="font-semibold text-slate-600">{c.label}</span>
                        <span className="font-bold text-slate-800">{fmtM(c.total)}</span>
                      </div>
                      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full rounded-full" style={{ width:`${pct}%`, backgroundColor:c.color }}/>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[10px] text-slate-400 text-center py-4">Маълумот йўқ</p>
            )}
            <div className="mt-3 pt-3 border-t border-slate-100 flex justify-between text-xs">
              <span className="text-slate-500 font-medium">Жами</span>
              <span className="font-bold text-indigo-700">{formatCurrency(grandTotal)}</span>
            </div>
          </div>

          {catTotals.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
              <ResponsiveContainer width="100%" height={140}>
                <PieChart>
                  <Pie data={catTotals} cx="50%" cy="50%" innerRadius={36} outerRadius={56}
                    paddingAngle={2} dataKey="total">
                    {catTotals.map((c,i) => <Cell key={i} fill={c.color}/>)}
                  </Pie>
                  <Tooltip formatter={v=>[formatCurrency(v)]} contentStyle={{ borderRadius:'8px', fontSize:'11px' }}/>
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function AnalysisTab({ floor, summary }) {
  if (!floor || !summary) return null;

  const floorRow  = (summary?.floors || []).find(r => r.floorNumber === floor.floorNumber);
  const planned   = floor.totalAmount || 0;
  const actual    = floorRow?.actual || 0;
  const directAct = floorRow?.directActual || 0;
  const commonAct = floorRow?.commonActual || 0;
  const variance  = actual - planned;
  const isOver    = variance > 0;
  const pct       = planned > 0 ? Math.round((actual / planned) * 100) : 0;

  const catData = CATS.map(c => {
    const catRow = (floorRow?.byCategory || []).find(b => b.category === c.value);
    return {
      name:    c.label,
      color:   c.color,
      planned: catRow?.planned || floor.items.filter(it => it.category === c.value).reduce((s,it) => s+it.amount, 0),
      actual:  catRow?.actual  || 0,
    };
  }).filter(c => c.planned > 0 || c.actual > 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-indigo-600 rounded-2xl p-4 text-white">
          <p className="text-xs text-indigo-300 mb-1">Режа (Смета)</p>
          <p className="text-lg font-bold">{formatCurrency(planned)}</p>
          <p className="text-xs text-indigo-300 mt-0.5">{floor.items.length} та позиция</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-400 mb-1">Амалий харажат</p>
          <p className="text-lg font-bold text-slate-900">{formatCurrency(actual)}</p>
          <div className="mt-1 space-y-0.5">
            {directAct > 0 && (
              <p className="text-[10px] text-emerald-600">↳ тўғри: {fmtM(directAct)}</p>
            )}
            {commonAct > 0 && (
              <p className="text-[10px] text-slate-400">↳ умумий улуш: {fmtM(commonAct)}</p>
            )}
          </div>
        </div>
        <div className={`rounded-2xl p-4 border-2 shadow-sm ${isOver ? 'bg-red-50 border-red-200' : 'bg-emerald-50 border-emerald-200'}`}>
          <p className={`text-xs mb-1 flex items-center gap-1 ${isOver ? 'text-red-500' : 'text-emerald-600'}`}>
            {isOver ? <TrendingUp size={11}/> : <TrendingDown size={11}/>}
            {isOver ? 'Ошиқ' : 'Тежалди'}
          </p>
          <p className={`text-lg font-bold ${isOver ? 'text-red-600' : 'text-emerald-600'}`}>
            {isOver ? '+' : ''}{formatCurrency(Math.abs(variance))}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-400 mb-1">Ишлатилган %</p>
          <p className={`text-lg font-bold ${pct>100?'text-red-600':pct>80?'text-amber-600':'text-slate-900'}`}>{pct}%</p>
          <div className="mt-2 h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div className={`h-full rounded-full ${pct>100?'bg-red-500':pct>80?'bg-amber-500':'bg-emerald-500'}`}
              style={{width:`${Math.min(pct,100)}%`}}/>
          </div>
        </div>
      </div>

      {catData.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h4 className="text-sm font-bold text-slate-800 mb-4">Тоифа бўйича режа / факт</h4>
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={catData} margin={{top:5,right:5,left:0,bottom:0}} barCategoryGap="30%" barGap={3}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false}/>
              <XAxis dataKey="name" tick={{fontSize:10,fill:'#94A3B8'}} axisLine={false} tickLine={false}/>
              <YAxis tick={{fontSize:10,fill:'#94A3B8'}} axisLine={false} tickLine={false} tickFormatter={fmtM}/>
              <Tooltip formatter={(v,n) => [formatCurrency(v), n]} contentStyle={{borderRadius:'8px',fontSize:'11px'}}/>
              <Legend wrapperStyle={{fontSize:'11px'}}/>
              <Bar dataKey="planned" name="Режа" radius={[3,3,0,0]} maxBarSize={28}>
                {catData.map((c,i) => <Cell key={i} fill={c.color} opacity={0.5}/>)}
              </Bar>
              <Bar dataKey="actual" name="Факт" radius={[3,3,0,0]} maxBarSize={28}>
                {catData.map((c,i) => <Cell key={i} fill={c.color}/>)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-100">
          <h4 className="text-sm font-bold text-slate-800">Позициялар рўйхати</h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-100">
                <th className="text-left px-4 py-2 text-[10px] font-bold text-slate-400 uppercase">Тоифа</th>
                <th className="text-left px-4 py-2 text-[10px] font-bold text-slate-400 uppercase">Тавсиф</th>
                <th className="text-right px-4 py-2 text-[10px] font-bold text-slate-400 uppercase">Миқдор</th>
                <th className="text-left px-4 py-2 text-[10px] font-bold text-slate-400 uppercase">Ўлчов</th>
                <th className="text-right px-4 py-2 text-[10px] font-bold text-slate-400 uppercase">Нарх</th>
                <th className="text-right px-4 py-2 text-[10px] font-bold text-slate-400 uppercase">Режа</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {floor.items.map((it,i) => {
                const c = CAT[it.category] || CATS[5];
                return (
                  <tr key={i} className="hover:bg-slate-50/40">
                    <td className="px-4 py-2"><span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${c.bg}`}>{c.label}</span></td>
                    <td className="px-4 py-2 text-slate-700">{it.description}</td>
                    <td className="px-4 py-2 text-right text-slate-600">{it.qty}</td>
                    <td className="px-4 py-2 text-slate-400">{it.unit}</td>
                    <td className="px-4 py-2 text-right text-slate-600">{formatCurrency(it.unitPrice)}</td>
                    <td className="px-4 py-2 text-right font-bold text-slate-900">{formatCurrency(it.amount)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t-2 border-slate-200 bg-slate-50">
              <tr>
                <td colSpan={5} className="px-4 py-2.5 text-xs font-bold text-slate-700 text-right">ЖАМИ:</td>
                <td className="px-4 py-2.5 text-right text-sm font-bold text-indigo-700">{formatCurrency(floor.totalAmount||0)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}

function SummaryTab({ projectId, floors, summary, onExport }) {
  if (!summary) return <div className="flex items-center justify-center h-48 text-slate-400 text-sm">Маълумот юкланмоқда...</div>;

  const { floors: rows, summary: totals } = summary;
  const chartData = rows.map(r => ({
    name:    r.label,
    planned: r.planned,
    actual:  r.actual,
    direct:  r.directActual,
    common:  r.commonActual,
  }));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-indigo-600 rounded-2xl p-4 text-white">
          <p className="text-xs text-indigo-300 mb-1">Жами режа (қаватлар)</p>
          <p className="text-xl font-bold">{formatCurrency(totals.totalPlanned)}</p>
          <p className="text-xs text-indigo-300 mt-0.5">{totals.floorCount} та қават</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-400 mb-1">Жами харажат</p>
          <p className="text-xl font-bold text-slate-900">{formatCurrency(totals.totalActual)}</p>
          <div className="mt-1 space-y-0.5">
            {totals.assignedActual > 0 && (
              <p className="text-[10px] text-emerald-600">↳ боғланган: {fmtM(totals.assignedActual)}</p>
            )}
            {totals.commonActual > 0 && (
              <p className="text-[10px] text-slate-400">↳ умумий: {fmtM(totals.commonActual)}</p>
            )}
          </div>
        </div>
        <div className={`rounded-2xl p-4 border-2 shadow-sm ${totals.totalVariance>0?'bg-red-50 border-red-200':'bg-emerald-50 border-emerald-200'}`}>
          <p className={`text-xs mb-1 ${totals.totalVariance>0?'text-red-500':'text-emerald-600'}`}>
            {totals.totalVariance>0?'Ошиқ харажат':'Тежалди'}
          </p>
          <p className={`text-xl font-bold ${totals.totalVariance>0?'text-red-600':'text-emerald-600'}`}>
            {totals.totalVariance>0?'+':''}{formatCurrency(Math.abs(totals.totalVariance))}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-400 mb-1">Бюджет %</p>
          <p className={`text-xl font-bold ${totals.pct>100?'text-red-600':totals.pct>80?'text-amber-600':'text-slate-900'}`}>{totals.pct}%</p>
          <div className="mt-2 h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div className={`h-full rounded-full ${totals.pct>100?'bg-red-500':totals.pct>80?'bg-amber-500':'bg-emerald-500'}`}
              style={{width:`${Math.min(totals.pct,100)}%`}}/>
          </div>
        </div>
      </div>

      {totals.commonActual > 0 && (
        <div className="flex items-start gap-3 px-4 py-3 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-800">
          <AlertTriangle size={14} className="text-amber-500 shrink-0 mt-0.5" />
          <span>
            <strong>{formatCurrency(totals.commonActual)}</strong> — қаватга боғланмаган этаплар харажати.
            Барча {totals.floorCount} та қаватга тенг тақсимланди (<strong>{fmtM(Math.round(totals.commonActual / totals.floorCount))}</strong> /қават).
            Аниқ натижа учун /smeta саҳифасида ҳар бир этапни тегишли қаватга боғланг.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
            <h4 className="text-sm font-bold text-slate-800">Қаватлар жадвали</h4>
            <button onClick={onExport}
              className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-xl hover:bg-emerald-100">
              <FileSpreadsheet size={11}/>XLSX
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-100">
                  <th className="text-left px-3 py-2 text-[10px] font-bold text-slate-400 uppercase">Қават</th>
                  <th className="text-right px-3 py-2 text-[10px] font-bold text-slate-400 uppercase">Режа</th>
                  <th className="text-right px-3 py-2 text-[10px] font-bold text-slate-400 uppercase">Факт (тўғри)</th>
                  <th className="text-right px-3 py-2 text-[10px] font-bold text-slate-400 uppercase">+Умумий</th>
                  <th className="text-right px-3 py-2 text-[10px] font-bold text-slate-400 uppercase">Жами факт</th>
                  <th className="text-right px-3 py-2 text-[10px] font-bold text-slate-400 uppercase">Фарқ</th>
                  <th className="text-center px-3 py-2 text-[10px] font-bold text-slate-400 uppercase">%</th>
                  <th className="text-center px-3 py-2 text-[10px] font-bold text-slate-400 uppercase">Ҳолат</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {rows.map(r => {
                  const over = r.variance > 0;
                  return (
                    <tr key={r._id} className="hover:bg-slate-50/40">
                      <td className="px-3 py-2 font-semibold text-slate-800">{r.label}</td>
                      <td className="px-3 py-2 text-right text-indigo-700 font-semibold">{fmtM(r.planned)}</td>
                      <td className="px-3 py-2 text-right text-emerald-600 font-semibold">{fmtM(r.directActual)}</td>
                      <td className="px-3 py-2 text-right text-slate-400">{r.commonActual > 0 ? `+${fmtM(r.commonActual)}` : '—'}</td>
                      <td className="px-3 py-2 text-right font-bold text-slate-800">{fmtM(r.actual)}</td>
                      <td className={`px-3 py-2 text-right font-bold ${over?'text-red-600':'text-emerald-600'}`}>
                        {over?'+':''}{fmtM(r.variance)}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${r.pct>100?'bg-red-100 text-red-700':r.pct>80?'bg-amber-100 text-amber-700':'bg-emerald-100 text-emerald-700'}`}>
                          {r.pct}%
                        </span>
                      </td>
                      <td className="px-3 py-2 text-center">
                        {r.status==='approved'
                          ? <span className="text-[9px] font-bold bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded">✓ Тасдиқ</span>
                          : <span className="text-[9px] font-bold bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded">Лойиҳа</span>
                        }
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t-2 border-slate-200 bg-indigo-50">
                <tr>
                  <td className="px-3 py-2.5 font-bold text-slate-900 text-xs">ЖАМИ:</td>
                  <td className="px-3 py-2.5 text-right font-bold text-indigo-700">{fmtM(totals.totalPlanned)}</td>
                  <td className="px-3 py-2.5 text-right font-bold text-emerald-600">{fmtM(totals.assignedActual)}</td>
                  <td className="px-3 py-2.5 text-right text-slate-500">{totals.commonActual > 0 ? `+${fmtM(totals.commonActual)}` : '—'}</td>
                  <td className="px-3 py-2.5 text-right font-bold text-slate-800">{fmtM(totals.totalActual)}</td>
                  <td className={`px-3 py-2.5 text-right font-bold ${totals.totalVariance>0?'text-red-600':'text-emerald-600'}`}>
                    {totals.totalVariance>0?'+':''}{fmtM(totals.totalVariance)}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${totals.pct>100?'bg-red-100 text-red-700':'bg-indigo-100 text-indigo-700'}`}>{totals.pct}%</span>
                  </td>
                  <td/>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h4 className="text-sm font-bold text-slate-800 mb-4">Режа / Факт қаватлар бўйича</h4>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={chartData} margin={{top:5,right:5,left:0,bottom:0}} barCategoryGap="30%" barGap={3}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false}/>
              <XAxis dataKey="name" tick={{fontSize:9,fill:'#94A3B8'}} axisLine={false} tickLine={false}/>
              <YAxis tick={{fontSize:10,fill:'#94A3B8'}} axisLine={false} tickLine={false} tickFormatter={fmtM}/>
              <Tooltip formatter={(v,n) => [formatCurrency(v), n]} contentStyle={{borderRadius:'8px',fontSize:'11px'}}/>
              <Legend wrapperStyle={{fontSize:'11px'}}/>
              <Bar dataKey="planned" name="Режа" fill="#6366F1" fillOpacity={0.55} radius={[3,3,0,0]} maxBarSize={24}/>
              <Bar dataKey="actual"  name="Факт" fill="#10B981" radius={[3,3,0,0]} maxBarSize={24}/>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

const CATS_LOG = [
  { value:'materials', label:'Материаллар', badge:'bg-blue-100 text-blue-700',   bar:'bg-blue-500'   },
  { value:'labor',     label:'Меҳнат',      badge:'bg-violet-100 text-violet-700', bar:'bg-violet-500' },
  { value:'equipment', label:'Техника',      badge:'bg-amber-100 text-amber-700',  bar:'bg-amber-500'  },
  { value:'logistics', label:'Логистика',    badge:'bg-sky-100 text-sky-700',      bar:'bg-sky-500'    },
  { value:'admin',     label:'Бошқарув',     badge:'bg-slate-100 text-slate-600',  bar:'bg-slate-400'  },
  { value:'other',     label:'Бошқа',        badge:'bg-gray-100 text-gray-600',    bar:'bg-gray-400'   },
];
const CAT_LOG = Object.fromEntries(CATS_LOG.map(c => [c.value, c]));

const PERIODS_LOG = [
  { id:'all',   label:'Барча' },
  { id:'month', label:'Ой'   },
  { id:'week',  label:'Ҳафта' },
  { id:'today', label:'Бугун' },
];

function getPeriodDates(id) {
  const now   = new Date();
  const today = now.toISOString().slice(0, 10);
  if (id === 'today') return { from: today, to: today };
  if (id === 'week') {
    const day = now.getDay() || 7;
    const mon = new Date(now); mon.setDate(now.getDate() - day + 1);
    const sun = new Date(now); sun.setDate(now.getDate() - day + 7);
    return { from: mon.toISOString().slice(0,10), to: sun.toISOString().slice(0,10) };
  }
  if (id === 'month') {
    const y = now.getFullYear(), m = now.getMonth() + 1;
    const last = new Date(y, now.getMonth()+1, 0).getDate();
    return { from:`${y}-${String(m).padStart(2,'0')}-01`, to:`${y}-${String(m).padStart(2,'0')}-${String(last).padStart(2,'0')}` };
  }
  return { from: null, to: null };
}

function ExpenseLogTab({ projectId, floor }) {
  const [period, setPeriod] = useState('month');

  const { from, to } = getPeriodDates(period);
  const params = new URLSearchParams({ limit: '1000' });
  if (floor?.floorNumber != null) params.set('floorNumber', floor.floorNumber);
  if (from) params.set('dateFrom', from);
  if (to)   params.set('dateTo',   to);

  const { data, isLoading } = useQuery({
    queryKey: ['floor-expenses', projectId, floor?.floorNumber ?? 'all', period],
    queryFn:  () => api.get(`/floor-smeta/project/${projectId}/floor-expenses?${params}`),
    select:   r  => r.data,
    enabled:  !!projectId,
  });

  const expenses    = data?.expenses   || [];
  const dailySeries = data?.dailySeries || [];
  const total       = data?.total       || 0;
  const byStage     = data?.byStage     || [];

  const grouped = useMemo(() => {
    const map = new Map();
    expenses.forEach(e => {
      const dk = (e.date || '').slice(0, 10);
      if (!map.has(dk)) map.set(dk, { date: dk, items: [], total: 0 });
      const g = map.get(dk);
      g.items.push(e);
      g.total += e.amount || 0;
    });
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [expenses]);

  const dailyAvg = dailySeries.length > 0 ? Math.round(total / dailySeries.length) : 0;
  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysRemaining = daysInMonth - now.getDate();
  const forecast = dailyAvg * daysRemaining;

  const catTotals = useMemo(() => {
    const t = {}; CATS_LOG.forEach(c => { t[c.value] = 0; });
    expenses.forEach(e => { if (t[e.category] !== undefined) t[e.category] += e.amount || 0; });
    return t;
  }, [expenses]);

  if (isLoading) return (
    <div className="space-y-3">
      {[1,2,3].map(i => <div key={i} className="h-20 bg-slate-100 rounded-2xl animate-pulse"/>)}
    </div>
  );

  return (
    <div className="space-y-4">

      <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3 flex items-center gap-2 flex-wrap">
        <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide mr-1">Давр:</span>
        {PERIODS_LOG.map(p => (
          <button key={p.id} onClick={() => setPeriod(p.id)}
            className={`text-xs font-semibold px-3 py-1.5 rounded-xl transition-colors ${
              period === p.id ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-500 bg-slate-100 hover:bg-slate-200'
            }`}>
            {p.label}
          </button>
        ))}
        <div className="ml-auto text-right">
          <p className="text-[10px] text-slate-400">Жами ({expenses.length} та)</p>
          <p className="text-sm font-bold text-indigo-700">{formatCurrency(total)}</p>
        </div>
      </div>

      {expenses.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-bold text-slate-800">Кунлик харажат динамикаси</h4>
              {dailyAvg > 0 && (
                <span className="text-[11px] text-slate-400">ўрт./кун: <span className="font-bold text-slate-700">{fmtM(dailyAvg)}</span></span>
              )}
            </div>
            <ResponsiveContainer width="100%" height={160}>
              <AreaChart data={dailySeries} margin={{top:4,right:4,left:0,bottom:0}}>
                <defs>
                  <linearGradient id="floorGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#6366F1" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#6366F1" stopOpacity={0.03}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false}/>
                <XAxis dataKey="date" tick={{fontSize:9,fill:'#94A3B8'}} axisLine={false} tickLine={false}
                  tickFormatter={d => d.slice(5)}/>
                <YAxis tick={{fontSize:9,fill:'#94A3B8'}} axisLine={false} tickLine={false} tickFormatter={fmtM}/>
                <Tooltip formatter={v => [formatCurrency(v), 'Харажат']}
                  labelFormatter={d => `📅 ${d}`}
                  contentStyle={{borderRadius:'8px',fontSize:'11px',border:'1px solid #E2E8F0'}}/>
                <Area type="monotone" dataKey="total" stroke="#6366F1" strokeWidth={2}
                  fill="url(#floorGrad)" dot={false}
                  activeDot={{r:4, fill:'#6366F1', stroke:'#fff', strokeWidth:2}}/>
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-3">
            {dailyAvg > 0 && period === 'month' && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4">
                <p className="text-[11px] font-semibold text-amber-700 mb-1">📈 Ой охири прогнози</p>
                <p className="text-lg font-bold text-amber-800">{formatCurrency(total + forecast)}</p>
                <p className="text-[10px] text-amber-600 mt-1">
                  Ҳозир: {formatCurrency(total)} + {daysRemaining} кун × {fmtM(dailyAvg)}/кун
                </p>
              </div>
            )}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
              <p className="text-xs font-bold text-slate-700 mb-2">Тоифалар</p>
              <div className="space-y-1.5">
                {CATS_LOG.filter(c => catTotals[c.value] > 0).map(c => {
                  const pct = total > 0 ? Math.round((catTotals[c.value] / total) * 100) : 0;
                  return (
                    <div key={c.value}>
                      <div className="flex items-center justify-between text-[10px] mb-0.5">
                        <span className="text-slate-500">{c.label}</span>
                        <span className="font-semibold text-slate-700">{pct}% · {fmtM(catTotals[c.value])}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div className={`h-full rounded-full ${c.bar}`} style={{width:`${pct}%`}}/>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {byStage.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3 bg-slate-50 border-b border-slate-100">
            <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <Layers size={13} className="text-indigo-400"/>Этаплар бўйича
            </h4>
          </div>
          <div className="divide-y divide-slate-50">
            {byStage.map(s => (
              <div key={s.stageId} className="px-5 py-3 flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-indigo-100 flex items-center justify-center shrink-0">
                  <Layers size={13} className="text-indigo-500"/>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-slate-800 truncate">{s.stageName}</p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-[10px] text-slate-400">{s.count} та ёзув</span>
                    {s.floorNumber != null
                      ? <span className="text-[9px] font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">{s.floorNumber}-қ боғланган</span>
                      : <span className="text-[9px] text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">умумий</span>
                    }
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-slate-900">{formatCurrency(s.total)}</p>
                  {total > 0 && <p className="text-[10px] text-slate-400">{Math.round((s.total/total)*100)}%</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {expenses.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 bg-white rounded-2xl border border-dashed border-slate-200">
          <Receipt size={36} className="text-slate-300 mb-3"/>
          <p className="text-sm font-semibold text-slate-500">Харажатлар топилмади</p>
          <p className="text-xs text-slate-400 mt-1">/smeta саҳифасида этапни ушбу қаватга боғланг ва харажат киритинг</p>
        </div>
      )}

      {grouped.map(group => (
        <div key={group.date} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="px-5 py-3 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarCheck2 size={13} className="text-indigo-500"/>
              <span className="text-sm font-bold text-slate-800">{group.date}</span>
              <span className="text-xs text-slate-400 bg-slate-200 px-1.5 py-0.5 rounded-full">{group.items.length} та</span>
            </div>
            <span className="text-sm font-bold text-slate-800">{formatCurrency(group.total)}</span>
          </div>
          <div className="divide-y divide-slate-50">
            {group.items.map(exp => {
              const cat = CAT_LOG[exp.category] || CAT_LOG.other;
              return (
                <div key={exp._id} className="px-5 py-3 flex items-start gap-3">
                  <span className={`mt-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${cat.badge}`}>{cat.label}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-slate-800">{exp.description}</p>
                    <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                      <span className="text-[10px] text-slate-400">{exp.stageName}</span>
                      {exp.floorNumber != null
                        ? <span className="text-[9px] font-bold text-indigo-600 bg-indigo-50 px-1 py-0.5 rounded">{exp.floorNumber}-қ</span>
                        : <span className="text-[9px] text-slate-400 bg-slate-100 px-1 py-0.5 rounded">умумий</span>
                      }
                      {exp.manufacturer && (
                        <span className="text-[9px] text-violet-600 bg-violet-50 px-1 py-0.5 rounded">🏭 {exp.manufacturer}</span>
                      )}
                      {(exp.supplierId?.name || exp.supplierName) && (
                        <span className="text-[9px] text-sky-600 bg-sky-50 px-1 py-0.5 rounded">🚚 {exp.supplierId?.name || exp.supplierName}</span>
                      )}
                    </div>
                    {exp.qty > 0 && (
                      <p className="text-[10px] text-slate-400 mt-0.5">{exp.qty} {exp.unit} × {formatCurrency(exp.unitPrice)}</p>
                    )}
                  </div>
                  <p className="text-sm font-bold text-slate-900 shrink-0">{formatCurrency(exp.amount)}</p>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function FloorSmeta() {
  const user    = useAuthStore(s => s.user);
  const canEdit = ['admin','super_admin','foreman'].includes(user?.role);
  const notify  = useNotify();
  const qc      = useQueryClient();

  const [selectedProjectId, setSelectedProjectId] = useState(null);
  const [selectedFloorId,   setSelectedFloorId]   = useState(null);
  const [tab,               setTab]               = useState('plan');
  const [search,            setSearch]            = useState('');
  const [copyingFrom,       setCopyingFrom]       = useState(null);
  const [selectedCategory,  setSelectedCategory]  = useState('__all__');

  const { data: projects } = useQuery({
    queryKey: ['projects-list'],
    queryFn:  () => api.get('/projects?limit=100'),
    select:   r => r.data,
  });

  const complexes = useMemo(() => projects?.filter(p => p.isComplex) || [], [projects]);
  const visibleProjects = useMemo(() => {
    if (!projects?.length) return [];
    if (!complexes.length) return projects;
    if (selectedCategory === '__all__') return projects.filter(p => !p.isComplex);
    return projects.filter(p => String(p.parentId) === selectedCategory);
  }, [projects, complexes, selectedCategory]);

  const { data: floors, isLoading: floorsLoading } = useQuery({
    queryKey: ['floor-smeta', selectedProjectId],
    queryFn:  () => api.get(`/floor-smeta?projectId=${selectedProjectId}`),
    select:   r => r.data,
    enabled:  !!selectedProjectId,
  });

  const { data: summary } = useQuery({
    queryKey: ['floor-smeta-summary', selectedProjectId],
    queryFn:  () => api.get(`/floor-smeta/project/${selectedProjectId}/summary`),
    select:   r => r.data,
    enabled:  !!selectedProjectId,
  });

  useEffect(() => {
    if (visibleProjects?.length && !selectedProjectId) setSelectedProjectId(visibleProjects[0]._id);
  }, [visibleProjects]);

  useEffect(() => {
    if (floors?.length && !selectedFloorId) setSelectedFloorId(floors[0]._id);
    if (floors?.length && selectedFloorId && !floors.find(f=>f._id===selectedFloorId)) {
      setSelectedFloorId(floors[0]._id);
    }
  }, [floors]);

  const selectedFloor = floors?.find(f => f._id === selectedFloorId);

  const copyMut = useMutation({
    mutationFn: ({ targetId, sourceId }) => api.post(`/floor-smeta/${targetId}/copy-from/${sourceId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['floor-smeta'] });
      notify.success('Смета нусхаланди!');
      setCopyingFrom(null);
    },
    onError: e => notify.error(e.message||'Хато'),
  });

  const handleExport = () => {
    if (!summary || !floors) return;
    const wb = XLSX.utils.book_new();

    const summaryData = [
      ['Қават', 'Режа (сўм)', 'Факт (сўм)', 'Фарқ', '%', 'Ҳолат'],
      ...summary.floors.map(r => [r.label, r.planned, r.actual, r.variance, r.pct+'%', r.status==='approved'?'Тасдиқланган':'Лойиҳа']),
      ['ЖАМИ', summary.summary.totalPlanned, summary.summary.totalActual, summary.summary.totalVariance, summary.summary.pct+'%', ''],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryData), 'Хулоса');

    floors.forEach(f => {
      const floorData = [
        [`${f.label} — Смета`],
        ['Тоифа', 'Тавсиф', 'Миқдор', 'Ўлчов', 'Бирлик нарх', 'Жами'],
        ...(f.items||[]).map(it => [it.category, it.description, it.qty, it.unit, it.unitPrice, it.amount]),
        ['', '', '', '', 'ЖАМИ:', f.totalAmount||0],
      ];
      const sheetName = f.label.slice(0,30);
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(floorData), sheetName);
    });

    const proj = projects?.find(p=>p._id===selectedProjectId);
    XLSX.writeFile(wb, `Смета_${proj?.name||'Лойиҳа'}_${new Date().toLocaleDateString('ru')}.xlsx`);
  };

  const filteredProjects = useMemo(() => {
    const base = visibleProjects;
    if (!search.trim()) return base;
    const q = search.toLowerCase();
    return base.filter(p => p.name.toLowerCase().includes(q));
  }, [visibleProjects, search]);

  const selectedProject = projects?.find(p=>p._id===selectedProjectId);

  return (
    <div className="flex h-[calc(100vh-64px)] bg-slate-50">

      <div className="w-72 shrink-0 bg-white border-r border-slate-200 flex flex-col">
        <div className="px-4 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2 mb-3">
            <Link to="/smeta" className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100">
              <ArrowLeft size={14}/>
            </Link>
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Building2 size={14} className="text-indigo-500"/>
                Қаватлар бўйича смета
              </h2>
              <p className="text-[10px] text-slate-400 mt-0.5">Этаж-этаж харажат режаси</p>
            </div>
          </div>
          {projects?.length > 0 && (
            <div className="space-y-1.5 mb-2.5">
              {complexes.length > 0 && (
                <div className="relative flex items-center">
                  <Building2 size={12} className="absolute left-2.5 text-slate-400 pointer-events-none"/>
                  <select
                    value={selectedCategory}
                    onChange={e => {
                      setSelectedCategory(e.target.value);
                      setSelectedProjectId(null);
                      setSelectedFloorId(null);
                    }}
                    className="w-full text-xs pl-7 pr-2 py-1.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-200 bg-white appearance-none cursor-pointer"
                  >
                    <option value="__all__">Барча категория</option>
                    {complexes.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
                  </select>
                </div>
              )}
              <div className="relative flex items-center">
                <Hash size={12} className="absolute left-2.5 text-slate-400 pointer-events-none"/>
                <select
                  value={selectedProjectId || ''}
                  onChange={e => { setSelectedProjectId(e.target.value || null); setSelectedFloorId(null); setTab('plan'); }}
                  className="w-full text-xs pl-7 pr-2 py-1.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-200 bg-white appearance-none cursor-pointer"
                >
                  <option value="">Барча объектлар</option>
                  {visibleProjects.map(p => <option key={p._id} value={p._id}>{p.name}</option>)}
                </select>
              </div>
            </div>
          )}

          <div className="relative">
            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"/>
            <input value={search} onChange={e=>setSearch(e.target.value)}
              placeholder="Лойиҳа қидириш..."
              className="w-full text-xs pl-7 pr-3 py-1.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-200 bg-white"/>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto py-2">
          {filteredProjects.map(project => (
            <div key={project._id}>
              <button onClick={()=>{ setSelectedProjectId(project._id); setSelectedFloorId(null); setTab('plan'); }}
                className={`w-full flex items-center gap-2 px-4 py-2.5 text-left transition-colors hover:bg-slate-50 ${selectedProjectId===project._id?'bg-indigo-50':''}`}>
                <Building2 size={13} className={selectedProjectId===project._id?'text-indigo-500':'text-slate-400'} />
                <span className={`text-xs font-semibold truncate flex-1 ${selectedProjectId===project._id?'text-indigo-700':'text-slate-700'}`}>{project.name}</span>
                <span className="text-[10px] text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded-full">{project.floors||1}қ</span>
              </button>

              {selectedProjectId===project._id && (
                <div className="ml-6 border-l border-slate-100 mb-1">
                  {floorsLoading ? (
                    <div className="px-3 py-3 text-[10px] text-slate-400">Юкланмоқда...</div>
                  ) : (floors||[]).map(floor => {
                    const isSelected = selectedFloorId===floor._id;
                    const pct2 = summary?.summary?.totalActual && floor.totalAmount
                      ? Math.min(100, Math.round((summary.summary.totalActual / summary.summary.floorCount / floor.totalAmount)*100)) : 0;
                    return (
                      <button key={floor._id}
                        onClick={()=>{ setSelectedFloorId(floor._id); setTab('plan'); }}
                        className={`w-full text-left px-3 py-2 border-l-2 transition-colors ${isSelected?'border-indigo-500 bg-indigo-50':'border-transparent hover:bg-slate-50'}`}>
                        <div className="flex items-center gap-1.5">
                          <Layers size={10} className={isSelected?'text-indigo-500':'text-slate-400'}/>
                          <span className={`text-xs font-medium ${isSelected?'text-indigo-700':'text-slate-600'}`}>{floor.label}</span>
                          {floor.status==='approved' && <ShieldCheck size={9} className="text-emerald-500"/>}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 ml-4">
                          <div className="flex-1 h-1 bg-slate-100 rounded-full overflow-hidden">
                            <div className={`h-full rounded-full ${floor.status==='approved'?'bg-emerald-500':'bg-indigo-400'}`}
                              style={{width:`${pct2}%`}}/>
                          </div>
                          <span className="text-[9px] text-slate-400 shrink-0">{fmtM(floor.totalAmount||0)}</span>
                        </div>
                      </button>
                    );
                  })}

                  {(floors||[]).length > 0 && (
                    <button onClick={()=>setTab('summary')}
                      className={`w-full text-left px-3 py-2 border-l-2 transition-colors mt-1 ${tab==='summary'?'border-emerald-500 bg-emerald-50':'border-transparent hover:bg-slate-50'}`}>
                      <div className="flex items-center gap-1.5">
                        <BarChart3 size={10} className={tab==='summary'?'text-emerald-500':'text-slate-400'}/>
                        <span className={`text-xs font-semibold ${tab==='summary'?'text-emerald-700':'text-slate-600'}`}>Сводный отчёт</span>
                      </div>
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="px-4 py-3 border-t border-slate-100 bg-slate-50">
          <p className="text-[10px] text-slate-400 text-center">Қаватлар сони лойиҳа созламаларида</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {!selectedProjectId ? (
          <div className="flex flex-col items-center justify-center h-full text-slate-300">
            <Building2 size={48} className="mb-3"/>
            <p className="text-sm">Лойиҳани танланг</p>
          </div>
        ) : tab === 'summary' ? (
          <div className="p-6">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="text-xl font-bold text-slate-900">{selectedProject?.name}</h2>
                <p className="text-sm text-slate-400">Сводный отчёт — барча қаватлар</p>
              </div>
              <button onClick={handleExport}
                className="flex items-center gap-2 text-xs font-bold bg-emerald-600 text-white px-4 py-2 rounded-xl hover:bg-emerald-700">
                <FileSpreadsheet size={13}/>XLSX экспорт
              </button>
            </div>
            <SummaryTab projectId={selectedProjectId} floors={floors} summary={summary} onExport={handleExport}/>
          </div>
        ) : !selectedFloor ? (
          <div className="flex flex-col items-center justify-center h-full text-slate-300">
            <Layers size={40} className="mb-3"/>
            <p className="text-sm">Қаватни танланг</p>
          </div>
        ) : (
          <div className="p-6 space-y-5 max-w-7xl mx-auto">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm px-6 py-5">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <p className="text-[11px] font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-lg inline-block mb-2">
                    🏢 {selectedProject?.name}
                  </p>
                  <h2 className="text-xl font-bold text-slate-900">{selectedFloor.label}</h2>
                  <div className="flex items-center gap-2 mt-1.5">
                    <span className={`text-xs font-bold px-2.5 py-1 rounded-lg ${selectedFloor.status==='approved'?'bg-emerald-100 text-emerald-700':'bg-amber-100 text-amber-700'}`}>
                      {selectedFloor.status==='approved'?'✓ Тасдиқланган':'Лойиҳа'}
                    </span>
                    <span className="text-xs text-slate-400">{selectedFloor.items?.length||0} та позиция</span>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="text-[10px] text-slate-400">Смета</p>
                    <p className="text-2xl font-bold text-indigo-700">{formatCurrency(selectedFloor.totalAmount||0)}</p>
                  </div>
                  {canEdit && (floors||[]).length > 1 && (
                    <div className="relative">
                      <button onClick={()=>setCopyingFrom(copyingFrom?null:'open')}
                        className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 border border-slate-200 bg-white px-3 py-2 rounded-xl hover:bg-slate-50">
                        <Copy size={12}/>Нусхалаш
                      </button>
                      {copyingFrom === 'open' && (
                        <div className="absolute right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-10 min-w-44 py-1">
                          <p className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase">Қайси қаватдан нусхаланади?</p>
                          {(floors||[]).filter(f=>f._id!==selectedFloorId).map(f=>(
                            <button key={f._id}
                              onClick={()=>copyMut.mutate({targetId:selectedFloorId,sourceId:f._id})}
                              className="w-full text-left px-3 py-2 text-xs text-slate-700 hover:bg-indigo-50 hover:text-indigo-700">
                              {f.label} — {fmtM(f.totalAmount||0)}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-2xl p-1 w-fit shadow-sm">
              {[
                { key:'plan',     label:'Режа (Смета)',      icon:ClipboardEdit },
                { key:'analysis', label:'Таҳлил',            icon:BarChart3 },
                { key:'log',      label:'Харажатлар журнали', icon:CalendarCheck2 },
              ].map(t => {
                const Icon = t.icon;
                return (
                  <button key={t.key} onClick={()=>setTab(t.key)}
                    className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                      tab===t.key ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'}`}>
                    <Icon size={13}/>{t.label}
                  </button>
                );
              })}
            </div>

            {tab==='plan' && <PlanForm floor={selectedFloor} onSaved={()=>qc.invalidateQueries({queryKey:['floor-smeta']})}/>}
            {tab==='analysis' && <AnalysisTab floor={selectedFloor} summary={summary}/>}
            {tab==='log' && <ExpenseLogTab projectId={selectedProjectId} floor={selectedFloor}/>}
          </div>
        )}
      </div>
    </div>
  );
}
