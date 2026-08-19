import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2, Clock, AlertCircle, Layers, Pencil, Plus, Trash2,
  X, ChevronRight, TrendingUp, TrendingDown, Minus,
  CalendarDays, Package, Users, Wallet, AlertTriangle, CircleCheck,
  Receipt, PlusCircle, BookOpen, CalendarCheck2, Loader2, ExternalLink,
  Building2, Hash,
} from 'lucide-react';
import api from '../../api';
import { PageWrapper }    from '../../components/layout/PageWrapper';
import { PageSkeleton } from '../../components/common/Skeleton';
import { Button }         from '../../components/common/Button';
import { Modal }          from '../../components/common/Modal';
import { EmptyState }     from '../../components/common/EmptyState';
import { formatCurrency, formatDate, stageTypeLabels } from '../../utils/format';
import { floorLabelFor } from '../../components/common/qrLabel';
import { SumInput } from '../../components/common/SumInput';
import { useAuthStore }   from '../../store/authStore';
import { useNotify }      from '../../hooks/useNotify';
import { useConfirm }     from '../../hooks/useConfirm';
import { canViewProductPrices } from '../../utils/priceVisibility';

const STAGE_TYPE_OPTIONS = [
  'site_preparation','foundation','frame','walls',
  'roofing','engineering','finishing','handover','custom',
];

const STAGE_STATUS_OPTIONS = [
  { value: 'pending',     label: 'Кутилмоқда' },
  { value: 'in_progress', label: 'Жараёнда' },
  { value: 'completed',   label: 'Тугалланган' },
  { value: 'delayed',     label: 'Кечиккан' },
  { value: 'cancelled',   label: 'Бекор қилинган' },
];

const STATUS_META = {
  pending:     { icon: Clock,         color: 'text-slate-500',   bg: 'bg-slate-50  border-slate-200' },
  in_progress: { icon: AlertCircle,   color: 'text-blue-600',    bg: 'bg-blue-50   border-blue-200'  },
  completed:   { icon: CircleCheck,   color: 'text-emerald-600', bg: 'bg-emerald-50 border-emerald-200' },
  delayed:     { icon: AlertTriangle, color: 'text-amber-600',   bg: 'bg-amber-50  border-amber-200' },
  cancelled:   { icon: X,             color: 'text-red-500',     bg: 'bg-red-50    border-red-200'   },
};

const EXPENSE_CATS = [
  { value: 'materials',  label: 'Материаллар', bar: 'bg-blue-500',    badge: 'bg-blue-100 text-blue-700'   },
  { value: 'labor',      label: 'Меҳнат',      bar: 'bg-violet-500',  badge: 'bg-violet-100 text-violet-700' },
  { value: 'equipment',  label: 'Техника',      bar: 'bg-amber-500',   badge: 'bg-amber-100 text-amber-700' },
  { value: 'logistics',  label: 'Логистика',    bar: 'bg-sky-500',     badge: 'bg-sky-100 text-sky-700'     },
  { value: 'admin',      label: 'Бошқарув',     bar: 'bg-slate-400',   badge: 'bg-slate-100 text-slate-600' },
  { value: 'other',      label: 'Бошқа',        bar: 'bg-gray-400',    badge: 'bg-gray-100 text-gray-600'   },
];
const EXPENSE_FORM_CATS = EXPENSE_CATS.filter((c) => c.value !== 'labor');
const CAT = Object.fromEntries(EXPENSE_CATS.map(c => [c.value, c]));

function stageFloorLabel(stage) {
  if (stage?.floorNumber == null || stage.floorNumber === '') return 'умумий';
  return floorLabelFor(stage.projectId, stage.floorNumber);
}

const EMPTY_EXP_FORM = {
  date: new Date().toISOString().slice(0, 10),
  category: 'materials', description: '',
  materialId: '', warehouseId: '',
  qty: '', unit: '', unitPrice: '', amount: '', notes: '',
};

const defaultValues = {
  projectId: '', name: '', type: 'custom', order: 1, status: 'pending',
  progress: 0, plannedStart: '', plannedEnd: '', actualStart: '', actualEnd: '',
  budgetPlanned: '', budgetActual: '', description: '', notes: '',
};

function stageToForm(stage) {
  if (!stage) return defaultValues;
  return {
    projectId:    typeof stage.projectId === 'string' ? stage.projectId : stage.projectId?._id || '',
    name:         stage.name || '',
    type:         stage.type || 'custom',
    order:        stage.order || 1,
    status:       stage.status || 'pending',
    progress:     stage.progress ?? 0,
    plannedStart: stage.plannedStart ? stage.plannedStart.slice(0, 10) : '',
    plannedEnd:   stage.plannedEnd   ? stage.plannedEnd.slice(0, 10)   : '',
    actualStart:  stage.actualStart  ? stage.actualStart.slice(0, 10)  : '',
    actualEnd:    stage.actualEnd    ? stage.actualEnd.slice(0, 10)    : '',
    budgetPlanned: stage.budget?.planned ?? '',
    budgetActual:  stage.budget?.actual  ?? '',
    description:  stage.description || '',
    notes:        stage.notes || '',
  };
}

function ExpenseForm({ stageId, projectId, initial, onSave, onCancel, loading, stockItems, stockLoading, canSeePrice = true }) {
  const [form, setForm] = useState(initial || EMPTY_EXP_FORM);

  const isMaterials = form.category === 'materials';
  const matStock = isMaterials ? (stockItems || []).filter(s => s.currentStock > 0) : [];
  const selStock = matStock.find(s => s.materialId === form.materialId && s.warehouseId === form.warehouseId);
  const qty = parseFloat(form.qty) || 0;
  const lowStock = selStock && qty > selStock.currentStock;
  const hideMaterialPrice = isMaterials && !canSeePrice;

  const set = (k, v) => {
    setForm((prev) => {
      const next = { ...prev, [k]: v };
      if (k === 'qty' || k === 'unitPrice') {
        const q = parseFloat(k === 'qty' ? v : next.qty) || 0;
        const p = parseFloat(k === 'unitPrice' ? v : next.unitPrice) || 0;
        if (q > 0 && p > 0) next.amount = String(+(q * p).toFixed(0));
      }
      if (k === 'category' && v !== 'materials') {
        next.materialId = ''; next.warehouseId = '';
      }
      return next;
    });
  };

  const selectMaterial = (comboValue) => {
    const [mid, wid] = comboValue.split('||');
    const isNone = mid === 'none';
    const item = isNone ? null : (stockItems || []).find(s => s.materialId === mid && s.warehouseId === wid);
    setForm(prev => {
      const next = { ...prev, materialId: isNone ? '' : mid, warehouseId: isNone ? '' : wid };
      if (item) {
        next.unit      = item.unit || '';
        next.description = item.name;
        if (canSeePrice) {
          next.unitPrice = String(item.lastPurchasePrice || item.currentCost || '');
          const q = parseFloat(prev.qty) || 0;
          const p = parseFloat(next.unitPrice) || 0;
          if (q > 0 && p > 0) next.amount = String(+(q * p).toFixed(0));
        } else {
          next.unitPrice = '';
          next.amount = '';
        }
      }
      return next;
    });
  };

  const handleSave = () => {
    if (!form.description.trim()) return;
    if (form.category === 'labor') return;
    const qtyNum = parseFloat(form.qty) || 1;
    if (qtyNum <= 0) return;

    // Foreman/usta material issues: server fills FIFO cost; do not require price in form.
    if (hideMaterialPrice && form.materialId && form.warehouseId) {
      onSave({
        stageId, projectId, ...form,
        qty: qtyNum,
        unitPrice: 0,
        amount: 0,
        materialId: form.materialId,
        warehouseId: form.warehouseId,
      });
      return;
    }

    const amount = parseFloat(form.amount) || (qtyNum * (parseFloat(form.unitPrice) || 0));
    if (!amount || amount <= 0) return;
    onSave({
      stageId, projectId, ...form,
      qty: qtyNum,
      unitPrice: parseFloat(form.unitPrice) || 0,
      amount,
      materialId:  isMaterials && form.materialId  ? form.materialId  : undefined,
      warehouseId: isMaterials && form.warehouseId ? form.warehouseId : undefined,
    });
  };

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
      {!initial?.naryadCellId && (
        <p className="text-[11px] text-violet-700 bg-violet-50 border border-violet-100 rounded-lg px-2.5 py-1.5">
          Меҳнат қўлда ёзилмайди — фақат Наряд ўлчовидан
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide block mb-1">Сана</label>
          <input type="date" value={form.date} onChange={e => set('date', e.target.value)}
            className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white" />
        </div>
        <div>
          <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide block mb-1">Тоифа</label>
          <select value={form.category} onChange={e => set('category', e.target.value)}
            className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white">
            {EXPENSE_FORM_CATS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
      </div>

      {isMaterials && (
        <div>
          <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide block mb-1">
            Материал (Омборхона)
          </label>
          {stockLoading ? (
            <div className="flex items-center gap-2 px-3 py-2 bg-white border border-slate-200 rounded-lg">
              <Loader2 size={11} className="text-slate-400 animate-spin" />
              <span className="text-xs text-slate-400">Склад юкланмоқда...</span>
            </div>
          ) : matStock.length === 0 ? (
            <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg">
              <AlertTriangle size={11} className="text-amber-500 shrink-0" />
              <span className="text-xs text-amber-700 font-medium">Складда материал йўқ</span>
            </div>
          ) : (
            <select
              value={`${form.materialId}||${form.warehouseId}`}
              onChange={e => selectMaterial(e.target.value)}
              className={`w-full text-xs border rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white ${lowStock ? 'border-red-300' : 'border-slate-200'}`}>
              <option value="none||none">— Материал танланг ({matStock.length} та) —</option>
              {matStock.map(s => (
                <option key={`${s.materialId}||${s.warehouseId}`} value={`${s.materialId}||${s.warehouseId}`}>
                  {s.name}  ·  {s.currentStock} {s.unit}  ·  {s.warehouseName}
                </option>
              ))}
            </select>
          )}
          {selStock && (
            <div className={`flex items-center gap-2 mt-1 px-2.5 py-1.5 rounded-lg border text-[11px] ${lowStock ? 'bg-red-50 border-red-200' : selStock.currentStock < 20 ? 'bg-amber-50 border-amber-200' : 'bg-emerald-50 border-emerald-200'}`}>
              <Package size={10} className={lowStock ? 'text-red-400' : selStock.currentStock < 20 ? 'text-amber-500' : 'text-emerald-500'} />
              <span className="text-slate-500">Мавжуд:</span>
              <span className={`font-bold ${lowStock ? 'text-red-600' : selStock.currentStock < 20 ? 'text-amber-700' : 'text-emerald-700'}`}>
                {selStock.currentStock} {selStock.unit}
              </span>
              {lowStock && <span className="text-red-500 font-semibold flex items-center gap-0.5"><AlertTriangle size={9} />Миқдор ошиб кетди!</span>}
              <span className="ml-auto text-slate-400">{selStock.warehouseName}</span>
            </div>
          )}
        </div>
      )}

      <div>
        <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide block mb-1">
          {isMaterials && form.materialId ? 'Изоҳ (ихтиёрий)' : 'Тавсиф *'}
        </label>
        <input type="text" value={form.description} onChange={e => set('description', e.target.value)}
          placeholder={isMaterials && form.materialId ? 'Қўшимча изоҳ...' : 'Нима харжланди...'}
          className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white" />
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide block mb-1">Миқдор *</label>
          <input type="number" min="0.001" step="any" value={form.qty} onChange={e => set('qty', e.target.value)}
            placeholder="1"
            className={`w-full text-xs border rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white ${lowStock ? 'border-red-300' : 'border-slate-200'}`} />
        </div>
        <div>
          <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide block mb-1">Ўлчов</label>
          <input type="text" value={form.unit} onChange={e => set('unit', e.target.value)}
            placeholder="м², кг, та..."
            className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white" />
        </div>
        {!hideMaterialPrice && (
          <div>
            <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide block mb-1">Бирлик нарх</label>
            <SumInput
              value={form.unitPrice}
              onChange={(raw) => set('unitPrice', raw === '' ? '' : String(raw))}
              placeholder="0"
              className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white"
            />
          </div>
        )}
      </div>

      {!hideMaterialPrice ? (
        <div>
          <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide block mb-1">Жами сумма *</label>
          <SumInput
            value={form.amount}
            onChange={(raw) => set('amount', raw === '' ? '' : String(raw))}
            placeholder="Авто-ҳисоб ёки қўлда"
            className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white font-semibold"
          />
        </div>
      ) : (
        <p className="text-[11px] text-slate-400">
          Материал нархи омбор қолдиғидан автоматик ҳисобланади.
        </p>
      )}

      <div>
        <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide block mb-1">Изоҳ</label>
        <input type="text" value={form.notes} onChange={e => set('notes', e.target.value)}
          placeholder="Қўшимча маълумот (ихтиёрий)"
          className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white" />
      </div>

      <div className="flex gap-2 pt-1">
        <button
          onClick={handleSave}
          disabled={
            loading
            || !form.description.trim()
            || lowStock
            || !(parseFloat(form.qty) > 0)
            || (!hideMaterialPrice && !parseFloat(form.amount))
          }
          className="flex-1 flex items-center justify-center gap-1.5 text-xs font-semibold bg-blue-600 text-white rounded-lg py-2 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
          {loading ? <Loader2 size={12} className="animate-spin" /> : <CircleCheck size={12} />}
          {isMaterials && form.materialId ? 'Сақлаш + Склад харажати' : 'Сақлаш'}
        </button>
        <button onClick={onCancel}
          className="px-4 text-xs font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg py-2 hover:bg-slate-50 transition-colors">
          Бекор
        </button>
      </div>
    </div>
  );
}

function StageDetailPanel({ stageId, onClose, onEdit, canEdit }) {
  const navigate = useNavigate();
  const qc      = useQueryClient();
  const notify  = useNotify();
  const confirm = useConfirm();
  const user    = useAuthStore((s) => s.user);
  const canExpense = ['admin', 'super_admin', 'foreman'].includes(user?.role);
  const canSeePrice = canViewProductPrices(user?.role);

  const [activeTab,      setActiveTab]      = useState('overview');
  const [showAddForm,    setShowAddForm]     = useState(false);
  const [editingExpense, setEditingExpense]  = useState(null);

  useEffect(() => {
    setShowAddForm(false);
    setEditingExpense(null);
    setActiveTab('overview');
  }, [stageId]);

  const { data, isLoading } = useQuery({
    queryKey: ['stage-stats', stageId],
    queryFn:  () => api.get(`/stages/${stageId}/stats`),
    select:   (r) => r.data,
    enabled:  !!stageId,
  });

  const { data: stockItems, isLoading: stockLoading } = useQuery({
    queryKey: ['smeta-stock'],
    queryFn:  () => api.get('/stage-expenses/stock'),
    select:   (r) => r.data,
  });

  const { data: expData, isLoading: expLoading } = useQuery({
    queryKey: ['stage-expenses', stageId],
    queryFn:  () => api.get(`/stage-expenses?stageId=${stageId}&limit=500`),
    select:   (r) => r.data,
    enabled:  !!stageId,
  });
  const expenses = expData || [];

  const addExpMut = useMutation({
    mutationFn: (payload) => api.post('/stage-expenses', payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['stage-expenses', stageId] });
      qc.invalidateQueries({ queryKey: ['stage-stats', stageId] });
      qc.invalidateQueries({ queryKey: ['stages-all'] });
      qc.invalidateQueries({ queryKey: ['smeta-stock'] });
      setShowAddForm(false);
      notify.success('Харажат қўшилди');
    },
    onError: (e) => notify.error(e.message || 'Хато'),
  });

  const updExpMut = useMutation({
    mutationFn: ({ id, payload }) => api.put(`/stage-expenses/${id}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['stage-expenses', stageId] });
      qc.invalidateQueries({ queryKey: ['stage-stats', stageId] });
      qc.invalidateQueries({ queryKey: ['stages-all'] });
      setEditingExpense(null);
      notify.success('Харажат янгиланди');
    },
    onError: (e) => notify.error(e.message || 'Хато'),
  });

  const delExpMut = useMutation({
    mutationFn: (id) => api.delete(`/stage-expenses/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['stage-expenses', stageId] });
      qc.invalidateQueries({ queryKey: ['stage-stats', stageId] });
      qc.invalidateQueries({ queryKey: ['stages-all'] });
      notify.success('Ўчирилди');
    },
    onError: (e) => notify.error(e.message || 'Хато'),
  });

  const handleDelExp = async (exp) => {
    const ok = await confirm({ title: 'Харажатни ўчириш', message: `"${exp.description}" — ${formatCurrency(exp.amount)}`, confirmText: 'Ўчириш', variant: 'danger' });
    if (ok) delExpMut.mutate(exp._id);
  };

  const groupedExpenses = useMemo(() => {
    const map = new Map();
    expenses.forEach((e) => {
      const dk = (e.date || '').slice(0, 10);
      if (!map.has(dk)) map.set(dk, { date: dk, items: [], total: 0 });
      const g = map.get(dk);
      g.items.push(e);
      g.total += e.amount || 0;
    });
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [expenses]);

  const catTotals = useMemo(() => {
    const t = {};
    EXPENSE_CATS.forEach(c => { t[c.value] = 0; });
    expenses.forEach(e => { if (t[e.category] !== undefined) t[e.category] += e.amount || 0; });
    return t;
  }, [expenses]);
  const grandTotal = expenses.reduce((s, e) => s + (e.amount || 0), 0);

  if (!stageId) return null;

  const stage    = data?.stage;
  const workers  = data?.workers || [];
  const materials = data?.materials || [];

  const budgetPlanned     = stage?.budget?.planned  || 0;
  const budgetDiff        = grandTotal - budgetPlanned;
  const budgetVariancePct = budgetPlanned > 0 ? Math.round((budgetDiff / budgetPlanned) * 100) : 0;

  const breakdownItems = EXPENSE_CATS.filter(c => c.value !== 'other').map((c) => ({
    ...c,
    value2: catTotals[c.value] || 0,
  })).filter(i => i.value2 > 0);

  const statusM  = STATUS_META[stage?.status] || STATUS_META.pending;
  const StatusIcon = statusM.icon;

  return (
    <div className="w-110 shrink-0 flex flex-col bg-white rounded-2xl border border-slate-200 shadow-sm self-start sticky top-4 max-h-[calc(100vh-6rem)] overflow-hidden">

      <div className="px-5 py-4 border-b border-white/10 flex items-start justify-between gap-3 bg-linear-to-r from-slate-900 to-slate-800 shrink-0">
        <div className="min-w-0">
          {isLoading ? (
            <div className="h-5 w-40 bg-white/10 rounded animate-pulse" />
          ) : (
            <>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 mb-1">
                {stage?.projectId?.name || 'Лойиҳа'}
              </p>
              <h3 className="text-sm font-bold text-white leading-snug truncate">{stage?.name}</h3>
              <div className="mt-1.5 flex items-center gap-1.5">
                <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${statusM.bg} ${statusM.color}`}>
                  <StatusIcon size={10} />
                  {STAGE_STATUS_OPTIONS.find(s => s.value === stage?.status)?.label || stage?.status}
                </span>
                <span className="text-[11px] text-slate-400">{stageTypeLabels[stage?.type] || stage?.type}</span>
              </div>
            </>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {canEdit && !isLoading && stage && (
            <button onClick={() => onEdit(stage)}
              className="p-2 rounded-xl bg-white/10 text-white hover:bg-white/20 transition-colors">
              <Pencil size={14} />
            </button>
          )}
          <button onClick={onClose}
            className="p-2 rounded-xl bg-white/10 text-white hover:bg-white/20 transition-colors">
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="flex border-b border-slate-100 shrink-0 bg-white">
        {[
          { id: 'overview', label: 'Умумий',    icon: BookOpen   },
          { id: 'smeta',    label: 'Смета',      icon: Receipt    },
        ].map((tab) => (
          <button key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors border-b-2 ${
              activeTab === tab.id
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-slate-400 hover:text-slate-600'
            }`}
          >
            <tab.icon size={12} />
            {tab.label}
            {tab.id === 'smeta' && expenses.length > 0 && (
              <span className="ml-0.5 text-[9px] font-bold bg-blue-100 text-blue-600 px-1.5 py-0.5 rounded-full">
                {expenses.length}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto">

        {activeTab === 'overview' && (
          isLoading ? (
            <div className="p-5 space-y-3">
              {[1,2,3,4].map(i => <div key={i} className="h-16 rounded-xl bg-slate-100 animate-pulse" />)}
            </div>
          ) : !stage ? null : (
            <div className="divide-y divide-slate-100">

              <div className="px-5 py-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Бажарилиш</span>
                  <span className="text-sm font-bold text-slate-800">{stage.progress || 0}%</span>
                </div>
                <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
                  <div className={`h-full rounded-full transition-all duration-500 ${
                    stage.progress >= 100 ? 'bg-emerald-500' :
                    stage.progress >= 60  ? 'bg-blue-500'    :
                    stage.progress >= 30  ? 'bg-amber-500'   : 'bg-red-400'
                  }`} style={{ width: `${stage.progress || 0}%` }} />
                </div>
              </div>

              <div className="px-5 py-4">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3 flex items-center gap-1.5">
                  <Wallet size={12} />Бюджет
                </p>
                <div className="grid grid-cols-2 gap-2 mb-3">
                  <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                    <p className="text-[10px] text-slate-400 mb-0.5">Режа</p>
                    <p className="text-sm font-bold text-slate-800">{formatCurrency(budgetPlanned)}</p>
                  </div>
                  <div className={`rounded-xl border p-3 ${
                    budgetDiff > 0 ? 'bg-red-50 border-red-100' :
                    budgetDiff < 0 ? 'bg-emerald-50 border-emerald-100' : 'bg-slate-50 border-slate-100'
                  }`}>
                    <p className="text-[10px] text-slate-400 mb-0.5">Амал</p>
                    <p className={`text-sm font-bold ${
                      budgetDiff > 0 ? 'text-red-600' :
                      budgetDiff < 0 ? 'text-emerald-600' : 'text-slate-800'
                    }`}>{formatCurrency(grandTotal)}</p>
                  </div>
                </div>
                {(budgetPlanned > 0 || grandTotal > 0) && (
                  <div className={`flex items-center justify-between rounded-xl px-3 py-2 border ${
                    budgetDiff > 0 ? 'bg-red-50 border-red-100' :
                    budgetDiff < 0 ? 'bg-emerald-50 border-emerald-100' : 'bg-slate-50 border-slate-100'
                  }`}>
                    <span className="text-xs text-slate-500">Фарқ</span>
                    <div className="flex items-center gap-1">
                      {budgetDiff > 0 ? <TrendingUp size={12} className="text-red-500" /> :
                       budgetDiff < 0 ? <TrendingDown size={12} className="text-emerald-600" /> :
                       <Minus size={12} className="text-slate-400" />}
                      <span className={`text-xs font-bold ${
                        budgetDiff > 0 ? 'text-red-600' :
                        budgetDiff < 0 ? 'text-emerald-600' : 'text-slate-500'
                      }`}>
                        {budgetDiff > 0 ? '+' : ''}{formatCurrency(budgetDiff)}
                        {budgetPlanned > 0 && ` (${budgetDiff > 0 ? '+' : ''}${budgetVariancePct}%)`}
                      </span>
                    </div>
                  </div>
                )}

                {breakdownItems.length > 0 && (
                  <div className="mt-3 space-y-1.5">
                    <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wide mb-2">Тоифалар бўйича</p>
                    {breakdownItems.map((item) => {
                      const pct = grandTotal > 0 ? Math.round((item.value2 / grandTotal) * 100) : 0;
                      return (
                        <div key={item.value}>
                          <div className="flex items-center justify-between text-[11px] mb-0.5">
                            <span className="text-slate-600">{item.label}</span>
                            <span className="font-semibold text-slate-700">{formatCurrency(item.value2)} <span className="text-slate-400">({pct}%)</span></span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-100">
                            <div className={`h-1.5 rounded-full ${item.bar}`} style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="px-5 py-4">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3 flex items-center gap-1.5">
                  <CalendarDays size={12} />Муддат
                </p>
                <div className="space-y-2">
                  {[
                    { label: 'Режа бошланиш',  value: stage.plannedStart },
                    { label: 'Режа тугаш',      value: stage.plannedEnd },
                    { label: 'Амал бошланиш',   value: stage.actualStart },
                    { label: 'Амал тугаш',      value: stage.actualEnd },
                  ].map(({ label, value }) => value ? (
                    <div key={label} className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">{label}</span>
                      <span className="font-semibold text-slate-700">{formatDate(value)}</span>
                    </div>
                  ) : null)}
                  {data?.plannedDays != null && (
                    <div className="flex items-center justify-between text-xs border-t border-slate-100 pt-2 mt-1">
                      <span className="text-slate-400">Режа давомийлиги</span>
                      <span className="font-semibold text-slate-700">{data.plannedDays} кун</span>
                    </div>
                  )}
                  {data?.durationDays != null && (
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Амалий давомийлик</span>
                      <span className="font-semibold text-slate-700">{data.durationDays} кун</span>
                    </div>
                  )}
                  {data?.delayDays > 0 && (
                    <div className="flex items-center justify-between rounded-xl bg-amber-50 border border-amber-100 px-3 py-2 mt-1">
                      <span className="text-xs text-amber-700 flex items-center gap-1.5">
                        <AlertTriangle size={12} />Кечикиш
                      </span>
                      <span className="text-xs font-bold text-amber-700">+{data.delayDays} кун</span>
                    </div>
                  )}
                  {stage.status === 'completed' && !data?.delayDays && data?.durationDays != null && (
                    <div className="flex items-center gap-1.5 rounded-xl bg-emerald-50 border border-emerald-100 px-3 py-2 mt-1">
                      <CircleCheck size={13} className="text-emerald-600" />
                      <span className="text-xs font-semibold text-emerald-700">Ўз вақтида тугалланган</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="px-5 py-4">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3 flex items-center gap-1.5">
                  <Package size={12} />Омборхона сарфи
                  {materials.length > 0 && (
                    <span className="ml-auto text-[10px] font-bold bg-blue-50 text-blue-600 border border-blue-100 px-1.5 py-0.5 rounded-full">
                      {materials.length} тур
                    </span>
                  )}
                </p>
                {materials.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-3">Омборхона сарфи маълумоти йўқ</p>
                ) : (
                  <div className="space-y-1.5">
                    {materials.map((m, idx) => (
                      <div key={idx} className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-100 px-3 py-2.5">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-800 truncate">{m.name}</p>
                          <p className="text-[10px] text-slate-400">{m.category || ''}</p>
                        </div>
                        <div className="text-right shrink-0 ml-2">
                          <p className="text-xs font-bold text-slate-700">{formatCurrency(m.totalCost)}</p>
                          <p className="text-[10px] text-slate-400">{m.totalQty} {m.unit}</p>
                        </div>
                      </div>
                    ))}
                    <div className="flex items-center justify-between rounded-xl bg-blue-50 border border-blue-100 px-3 py-2 mt-1">
                      <span className="text-xs font-semibold text-blue-700">Жами омборхона сарфи</span>
                      <span className="text-xs font-bold text-blue-700">{formatCurrency(data?.totalMaterialCost || 0)}</span>
                    </div>
                  </div>
                )}
              </div>

              {workers.length > 0 && (
                <div className="px-5 py-4">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3 flex items-center gap-1.5">
                    <Users size={12} />Ишчилар
                    <span className="ml-auto text-[10px] font-bold bg-violet-50 text-violet-600 border border-violet-100 px-1.5 py-0.5 rounded-full">
                      {workers.length} та
                    </span>
                  </p>
                  <div className="space-y-1.5">
                    {workers.map((w) => (
                      <div key={w._id} className="flex items-center gap-2.5 rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
                        <div className="w-7 h-7 rounded-full bg-violet-100 flex items-center justify-center shrink-0">
                          <span className="text-[10px] font-bold text-violet-700">
                            {(w.firstName?.[0] || '') + (w.lastName?.[0] || '')}
                          </span>
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-slate-800">{w.firstName} {w.lastName}</p>
                          {w.position && <p className="text-[10px] text-slate-400">{w.position}</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {stage.notes && (
                <div className="px-5 py-4">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Изоҳ</p>
                  <p className="text-xs text-slate-600 leading-relaxed">{stage.notes}</p>
                </div>
              )}
            </div>
          )
        )}

        {activeTab === 'smeta' && (
          <div className="divide-y divide-slate-100">

            <div className="px-5 py-4">
              <div className="grid grid-cols-2 gap-2 mb-3">
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                  <p className="text-[10px] text-slate-400 mb-0.5">Бюджет режа</p>
                  <p className="text-sm font-bold text-slate-800">{formatCurrency(budgetPlanned)}</p>
                </div>
                <div className={`rounded-xl border p-3 ${
                  budgetDiff > 0 ? 'bg-red-50 border-red-100' :
                  budgetDiff < 0 ? 'bg-emerald-50 border-emerald-100' : 'bg-slate-50 border-slate-100'
                }`}>
                  <p className="text-[10px] text-slate-400 mb-0.5">Жами харажат</p>
                  <p className={`text-sm font-bold ${
                    budgetDiff > 0 ? 'text-red-600' :
                    budgetDiff < 0 ? 'text-emerald-600' : 'text-slate-800'
                  }`}>{formatCurrency(grandTotal)}</p>
                </div>
              </div>

              {EXPENSE_CATS.filter(c => (catTotals[c.value] || 0) > 0).map((c) => {
                const pct = grandTotal > 0 ? Math.round(((catTotals[c.value] || 0) / grandTotal) * 100) : 0;
                return (
                  <div key={c.value} className="mb-1.5">
                    <div className="flex items-center justify-between text-[11px] mb-0.5">
                      <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold ${c.badge}`}>{c.label}</span>
                      <span className="font-semibold text-slate-700">{formatCurrency(catTotals[c.value])} <span className="text-slate-400">({pct}%)</span></span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100">
                      <div className={`h-1.5 rounded-full ${c.bar}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>

            {canExpense && (
              <div className="px-5 py-3 bg-slate-50/50 shrink-0 space-y-2">
                <button
                  onClick={() => navigate('/smeta')}
                  className="w-full flex items-center justify-center gap-2 text-xs font-semibold text-slate-600 border border-slate-200 bg-white rounded-xl py-2 hover:bg-slate-50 transition-colors">
                  <ExternalLink size={13} />
                  Тўлиқ Смета бетига ўтиш
                </button>
                {!showAddForm && !editingExpense ? (
                  <button
                    onClick={() => setShowAddForm(true)}
                    className="w-full flex items-center justify-center gap-2 text-xs font-semibold text-blue-600 border border-blue-200 bg-blue-50 rounded-xl py-2.5 hover:bg-blue-100 transition-colors">
                    <PlusCircle size={14} />
                    Тез харажат қўшиш
                  </button>
                ) : (
                  <ExpenseForm
                    stageId={stageId}
                    projectId={stage?.projectId?._id || stage?.projectId}
                    stockItems={stockItems}
                    stockLoading={stockLoading}
                    canSeePrice={canSeePrice}
                    initial={editingExpense ? {
                      date: editingExpense.date?.slice(0, 10) || EMPTY_EXP_FORM.date,
                      category: editingExpense.category,
                      description: editingExpense.description,
                      materialId: '', warehouseId: '',
                      qty: String(editingExpense.qty || ''),
                      unit: editingExpense.unit || '',
                      unitPrice: canSeePrice ? String(editingExpense.unitPrice || '') : '',
                      amount: canSeePrice ? String(editingExpense.amount || '') : '',
                      notes: editingExpense.notes || '',
                    } : null}
                    loading={addExpMut.isPending || updExpMut.isPending}
                    onSave={(payload) => {
                      if (editingExpense) {
                        updExpMut.mutate({ id: editingExpense._id, payload });
                      } else {
                        addExpMut.mutate(payload);
                      }
                    }}
                    onCancel={() => { setShowAddForm(false); setEditingExpense(null); }}
                  />
                )}
              </div>
            )}

            <div className="px-5 py-4">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3 flex items-center gap-1.5">
                <CalendarCheck2 size={12} />Кунлик журнал
                <span className="ml-auto text-[10px] text-slate-400">{expenses.length} та ёзув</span>
              </p>

              {expLoading ? (
                <div className="space-y-2">
                  {[1,2,3].map(i => <div key={i} className="h-14 rounded-xl bg-slate-100 animate-pulse" />)}
                </div>
              ) : groupedExpenses.length === 0 ? (
                <div className="text-center py-6">
                  <Receipt size={28} className="mx-auto text-slate-300 mb-2" />
                  <p className="text-xs text-slate-400">Харажатлар ҳали қўшилмаган</p>
                  {canExpense && (
                    <p className="text-[11px] text-blue-500 mt-1">Юқоридаги "Харажат қўшиш" тугмасини босинг</p>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {groupedExpenses.map((group) => (
                    <div key={group.date}>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <div className="w-1.5 h-1.5 rounded-full bg-blue-400" />
                          <span className="text-xs font-bold text-slate-700">{formatDate(group.date)}</span>
                        </div>
                        <span className="text-xs font-bold text-slate-700">{formatCurrency(group.total)}</span>
                      </div>

                      <div className="space-y-1.5 ml-3.5 border-l-2 border-slate-100 pl-3">
                        {group.items.map((exp) => {
                          const cat = CAT[exp.category] || CAT.other;
                          const isEditing = editingExpense?._id === exp._id;
                          return (
                            <div key={exp._id}
                              className={`rounded-xl border px-3 py-2.5 transition-colors ${
                                isEditing ? 'border-blue-300 bg-blue-50' : 'border-slate-100 bg-white hover:border-slate-200'
                              }`}>
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap mb-1">
                                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${cat.badge}`}>
                                      {cat.label}
                                    </span>
                                    {exp.naryadCellId && (
                                      <span className="text-[9px] font-bold text-violet-700 bg-violet-50 border border-violet-100 px-1.5 py-0.5 rounded">
                                        Наряд: {exp.qty} {exp.unit || 'm²'}
                                      </span>
                                    )}
                                    <span className="text-xs font-semibold text-slate-800 truncate">
                                      {exp.description}
                                    </span>
                                  </div>
                                  {(exp.qty > 0 || (canSeePrice && exp.unitPrice > 0)) && (
                                    <p className="text-[10px] text-slate-400">
                                      {exp.qty > 0 ? `${exp.qty}` : ''}
                                      {exp.unit ? ` ${exp.unit}` : ''}
                                      {canSeePrice && exp.unitPrice > 0 ? ` × ${formatCurrency(exp.unitPrice)}` : ''}
                                    </p>
                                  )}
                                  {exp.notes && (
                                    <p className="text-[10px] text-slate-400 mt-0.5 italic">{exp.notes}</p>
                                  )}
                                  {exp.createdBy && (
                                    <p className="text-[10px] text-slate-300 mt-0.5">
                                      {exp.createdBy.firstName} {exp.createdBy.lastName}
                                    </p>
                                  )}
                                </div>
                                <div className="text-right shrink-0">
                                  <p className="text-sm font-bold text-slate-800">
                                    {canSeePrice ? formatCurrency(exp.amount) : (exp.qty > 0 ? `${exp.qty}${exp.unit ? ` ${exp.unit}` : ''}` : '—')}
                                  </p>
                                  {canExpense && !exp.naryadCellId && (
                                    <div className="flex items-center gap-1 justify-end mt-1">
                                      <button
                                        onClick={() => { setEditingExpense(exp); setShowAddForm(false); }}
                                        className="p-1 rounded text-slate-300 hover:text-blue-600 hover:bg-blue-50 transition-colors">
                                        <Pencil size={11} />
                                      </button>
                                      <button
                                        onClick={() => handleDelExp(exp)}
                                        disabled={delExpMut.isPending}
                                        className="p-1 rounded text-slate-300 hover:text-red-500 hover:bg-red-50 transition-colors">
                                        <Trash2 size={11} />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  <div className="flex items-center justify-between rounded-xl bg-slate-900 text-white px-4 py-3 mt-2">
                    <span className="text-xs font-semibold">Жами харажат</span>
                    <span className="text-sm font-bold">{formatCurrency(grandTotal)}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Stages() {
  const qc      = useQueryClient();
  const notify  = useNotify();
  const confirm = useConfirm();
  const user    = useAuthStore((s) => s.user);
  const canManageStages = user?.role === 'admin' || user?.role === 'super_admin';

  const [selectedCategory, setSelectedCategory] = useState('__all__');
  const [selectedProject, setSelectedProject] = useState('');
  const [showModal,       setShowModal]        = useState(false);
  const [editingStage,    setEditingStage]     = useState(null);
  const [selectedStageId, setSelectedStageId]  = useState(null);

  const form = useForm({ defaultValues });
  const { register, handleSubmit, reset, watch, formState: { errors } } = form;
  const watchedProjectId = watch('projectId');

  const { data: projects } = useQuery({
    queryKey: ['projects-stage-filter'],
    queryFn:  () => api.get('/projects?limit=100'),
    select:   (r) => r.data,
  });

  const complexes = useMemo(() => projects?.filter(p => p.isComplex) || [], [projects]);
  const visibleProjects = useMemo(() => {
    if (!projects?.length) return [];
    if (!complexes.length) return projects;
    if (selectedCategory === '__all__') return projects.filter(p => !p.isComplex);
    return projects.filter(p => String(p.parentId) === selectedCategory);
  }, [projects, complexes, selectedCategory]);

  useEffect(() => {
    if (!selectedProject && visibleProjects?.length) setSelectedProject(visibleProjects[0]._id);
  }, [visibleProjects, selectedProject]);

  const { data: stages, isLoading } = useQuery({
    queryKey: ['stages-all', selectedProject],
    queryFn:  () => api.get(`/stages?limit=200${selectedProject ? `&projectId=${selectedProject}` : ''}`),
    select:   (r) => r.data,
    enabled:  !!selectedProject,
  });

  const groupedStages = useMemo(() => {
    const map = new Map();
    (stages || []).forEach((stage) => {
      const projectKey  = typeof stage.projectId === 'string' ? stage.projectId : stage.projectId?._id || 'unknown';
      const projectName = typeof stage.projectId === 'string' ? 'Лойиҳа' : stage.projectId?.name || 'Лойиҳа';
      if (!map.has(projectKey)) map.set(projectKey, { projectName, items: [] });
      map.get(projectKey).items.push(stage);
    });
    return Array.from(map.entries()).map(([projectId, group]) => ({ projectId, ...group }));
  }, [stages]);

  useEffect(() => { reset(stageToForm(editingStage)); }, [editingStage, reset]);

  const closeModal = () => { setShowModal(false); setEditingStage(null); reset(defaultValues); };

  const createMut = useMutation({
    mutationFn: (payload) => api.post('/stages', payload),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['stages-all'] }); qc.invalidateQueries({ queryKey: ['project'] }); notify.success('Босқич яратилди'); closeModal(); },
    onError:   (e) => notify.error(e.message || 'Хато'),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, payload }) => api.put(`/stages/${id}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['stages-all'] });
      qc.invalidateQueries({ queryKey: ['stage-stats', editingStage?._id] });
      qc.invalidateQueries({ queryKey: ['project'] });
      notify.success('Босқич янгиланди'); closeModal();
    },
    onError: (e) => notify.error(e.message || 'Хато'),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => api.delete(`/stages/${id}`),
    onSuccess: (_, id) => {
      qc.invalidateQueries({ queryKey: ['stages-all'] });
      qc.invalidateQueries({ queryKey: ['project'] });
      if (selectedStageId === id) setSelectedStageId(null);
      notify.success('Босқич ўчирилди');
    },
    onError: (e) => notify.error(e.message || 'Хато'),
  });

  const onSubmit = handleSubmit((values) => {
    const payload = {
      projectId: values.projectId, name: values.name.trim(), type: values.type,
      order: Number(values.order), status: values.status, progress: Number(values.progress),
      plannedStart: values.plannedStart || undefined, plannedEnd: values.plannedEnd || undefined,
      actualStart:  values.actualStart  || undefined, actualEnd:  values.actualEnd  || undefined,
      description: values.description?.trim() || undefined, notes: values.notes?.trim() || undefined,
      budget: {
        planned: values.budgetPlanned === '' ? 0 : Number(values.budgetPlanned),
      },
    };
    editingStage?._id ? updateMut.mutate({ id: editingStage._id, payload }) : createMut.mutate(payload);
  });

  const openCreate = () => {
    setEditingStage(null);
    reset({ ...defaultValues, projectId: selectedProject || projects?.[0]?._id || '' });
    setShowModal(true);
  };

  const openEdit = (stage) => { setEditingStage(stage); setShowModal(true); };

  const requestDelete = async (stage) => {
    const ok = await confirm({ title: 'Босқични ўчириш', message: `"${stage.name}" босқичи бутунлай ўчирилади.`, confirmText: 'Ҳа, ўчириш', variant: 'danger' });
    if (ok) deleteMut.mutate(stage._id);
  };

  const handleRowClick = (stageId) => {
    setSelectedStageId((prev) => prev === stageId ? null : stageId);
  };

  return (
    <PageWrapper
      title="Босқичлар"
      subtitle="Ҳар бир лойиҳа учун алоҳида этаплар. Смета ва реал харажатлар тизими."
      actions={canManageStages ? <Button icon={<Plus size={15} />} onClick={openCreate}>Босқич қўшиш</Button> : null}
    >
      <div className="mb-5 flex flex-wrap items-end gap-3">
        {complexes.length > 0 && (
          <div>
            <label className="label">Объектлар</label>
            <div className="relative flex items-center">
              <Building2 size={13} className="absolute left-2.5 text-slate-400 pointer-events-none" />
              <select
                value={selectedCategory}
                onChange={(e) => {
                  setSelectedCategory(e.target.value);
                  setSelectedProject('');
                  setSelectedStageId(null);
                }}
                className="input pl-7 pr-8 text-xs min-w-40 cursor-pointer"
              >
                <option value="__all__">Барча Объектлар</option>
                {complexes.map(c => (
                  <option key={c._id} value={c._id}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>
        )}

        <div>
          <label className="label">Лойиҳа</label>
          <div className="relative flex items-center">
            <Hash size={13} className="absolute left-2.5 text-slate-400 pointer-events-none" />
            <select
              value={selectedProject}
              onChange={(e) => { setSelectedProject(e.target.value); setSelectedStageId(null); }}
              className="input pl-7 pr-8 text-xs min-w-50 cursor-pointer"
            >
              {visibleProjects.length === 0 ? (
                <option value="">Лойиҳалар йўқ</option>
              ) : (
                visibleProjects.map(p => (
                  <option key={p._id} value={p._id}>{p.name}</option>
                ))
              )}
            </select>
          </div>
        </div>

        {selectedStageId && (
          <p className="text-xs text-blue-600 font-medium md:ml-auto flex items-center gap-1 self-center">
            <ChevronRight size={12} />Босқични танладингиз — ўнгда батафсил маълумот кўринади
          </p>
        )}
      </div>

      {isLoading ? <PageSkeleton filters body="split" /> : !groupedStages.length ? (
        <EmptyState
          icon={Layers}
          title="Босқичлар топилмади"
          description="Танланган лойиҳа учун ҳозирча этаплар яратилмаган. Юқоридаги «Босқич қўшиш» тугмасини босинг."
        />
      ) : (
        <div className="flex gap-5 items-start">

          <div className="flex-1 min-w-0 space-y-5">
            {groupedStages.map((group) => (
              <div key={group.projectId} className="card overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                      <Layers size={14} className="text-blue-500" />
                      {group.projectName}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">{group.items.length} та босқич</p>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-500">
                    <span>Режа: <strong className="text-slate-700">{formatCurrency(group.items.reduce((s, i) => s + (i.budget?.planned || 0), 0))}</strong></span>
                    <span>Амал: <strong className="text-slate-700">{formatCurrency(group.items.reduce((s, i) => s + (i.budget?.actual || 0), 0))}</strong></span>
                  </div>
                </div>

                <div className="divide-y divide-slate-50">
                  {group.items.map((stage) => {
                    const isSelected = selectedStageId === stage._id;
                    const statusM = STATUS_META[stage.status] || STATUS_META.pending;
                    const StIcon  = statusM.icon;
                    const diff    = (stage.budget?.actual || 0) - (stage.budget?.planned || 0);

                    return (
                      <div
                        key={stage._id}
                        onClick={() => handleRowClick(stage._id)}
                        className={`px-5 py-4 cursor-pointer transition-all duration-150 group ${
                          isSelected
                            ? 'bg-blue-50 border-l-[3px] border-l-blue-500'
                            : 'hover:bg-slate-50/80 border-l-[3px] border-l-transparent'
                        }`}
                      >
                        <div className="flex items-start gap-4">
                          <div className="shrink-0 flex flex-col items-center gap-1 pt-0.5">
                            <div className={`w-7 h-7 rounded-full flex items-center justify-center border ${statusM.bg}`}>
                              <StIcon size={13} className={statusM.color} />
                            </div>
                            <span className="text-[10px] font-bold text-slate-400">#{stage.order}</span>
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className={`font-semibold text-sm ${isSelected ? 'text-blue-700' : 'text-slate-900'}`}>
                                {stage.name}
                              </span>
                              <span className="text-[11px] text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                                {stageTypeLabels[stage.type] || stage.type}
                              </span>
                              {stage.floorNumber != null ? (
                                <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                                  {stageFloorLabel(stage)}
                                </span>
                              ) : (
                                <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                  умумий
                                </span>
                              )}
                            </div>
                            {stage.description && (
                              <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">{stage.description}</p>
                            )}
                            <div className="mt-2 flex items-center gap-2">
                              <div className="flex-1 h-1.5 rounded-full bg-slate-200 overflow-hidden max-w-35">
                                <div className={`h-full rounded-full ${
                                  stage.progress >= 100 ? 'bg-emerald-500' :
                                  stage.progress >= 60  ? 'bg-blue-500'    :
                                  stage.progress >= 30  ? 'bg-amber-500'   : 'bg-red-400'
                                }`} style={{ width: `${stage.progress || 0}%` }} />
                              </div>
                              <span className="text-[11px] font-semibold text-slate-600">{stage.progress || 0}%</span>
                            </div>
                          </div>

                          <div className="shrink-0 text-right space-y-1">
                            <p className="text-sm font-bold text-slate-800">{formatCurrency(stage.budget?.actual || 0)}</p>
                            {stage.budget?.planned > 0 && (
                              <p className={`text-[11px] font-semibold ${diff > 0 ? 'text-red-500' : diff < 0 ? 'text-emerald-600' : 'text-slate-400'}`}>
                                {diff > 0 ? '+' : ''}{formatCurrency(diff)}
                              </p>
                            )}
                            {(stage.plannedStart || stage.plannedEnd) && (
                              <p className="text-[10px] text-slate-400">
                                {stage.plannedStart ? formatDate(stage.plannedStart) : '—'}
                                {' → '}
                                {stage.plannedEnd   ? formatDate(stage.plannedEnd)   : '—'}
                              </p>
                            )}
                            {canManageStages && (
                              <div className="flex items-center gap-1 justify-end pt-1">
                                <button
                                  title="Таҳрирлаш"
                                  onClick={(e) => { e.stopPropagation(); openEdit(stage); }}
                                  className="p-1.5 rounded-lg text-slate-300 hover:text-blue-600 hover:bg-blue-50 transition-colors">
                                  <Pencil size={13} />
                                </button>
                                <button
                                  title="Ўчириш"
                                  onClick={(e) => { e.stopPropagation(); requestDelete(stage); }}
                                  className="p-1.5 rounded-lg text-slate-300 hover:text-red-500 hover:bg-red-50 transition-colors">
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {selectedStageId && (
            <StageDetailPanel
              stageId={selectedStageId}
              onClose={() => setSelectedStageId(null)}
              onEdit={openEdit}
              canEdit={canManageStages}
            />
          )}
        </div>
      )}

      <Modal
        isOpen={showModal}
        onClose={closeModal}
        title={editingStage ? 'Босқични таҳрирлаш' : 'Янги босқич'}
        size="lg"
        footer={(
          <>
            <Button variant="secondary" onClick={closeModal}>Бекор қилиш</Button>
            <Button loading={createMut.isPending || updateMut.isPending} onClick={onSubmit}>Сақлаш</Button>
          </>
        )}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="label">Лойиҳа *</label>
            <select {...register('projectId', { required: 'Лойиҳани танланг' })} className={`input ${errors.projectId ? 'border-red-400' : ''}`}>
              <option value="">Танланмаган</option>
              {(projects || []).map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
            </select>
            {errors.projectId && <p className="form-error">{errors.projectId.message}</p>}
          </div>

          <div>
            <label className="label">Босқич номи *</label>
            <input {...register('name', { required: 'Номини киритинг', minLength: { value: 2, message: '2 та белгидан кам эмас' } })}
              className={`input ${errors.name ? 'border-red-400' : ''}`} placeholder="Пойдевор" />
            {errors.name && <p className="form-error">{errors.name.message}</p>}
          </div>

          <div>
            <label className="label">Тури *</label>
            <select {...register('type', { required: 'Турини танланг' })} className={`input ${errors.type ? 'border-red-400' : ''}`}>
              {STAGE_TYPE_OPTIONS.map((t) => <option key={t} value={t}>{stageTypeLabels[t] || t}</option>)}
            </select>
          </div>

          <div>
            <label className="label">Тартиб рақами *</label>
            <input {...register('order', { required: true, valueAsNumber: true, min: { value: 1, message: '1 дан кам эмас' } })}
              type="number" min="1" className={`input ${errors.order ? 'border-red-400' : ''}`} />
          </div>

          <div>
            <label className="label">Ҳолат *</label>
            <select {...register('status', { required: true })} className="input">
              {STAGE_STATUS_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>

          <div>
            <label className="label">Прогресс (%)</label>
            <input {...register('progress', { valueAsNumber: true, min: 0, max: 100 })}
              type="number" min="0" max="100" className="input" />
          </div>

          <div><label className="label">Режа бошланиш</label><input {...register('plannedStart')} type="date" className="input" /></div>
          <div><label className="label">Режа тугаш</label><input {...register('plannedEnd')} type="date" className="input" /></div>
          <div><label className="label">Амалий бошланиш</label><input {...register('actualStart')} type="date" className="input" /></div>
          <div><label className="label">Амалий тугаш</label><input {...register('actualEnd')} type="date" className="input" /></div>

          <div className="md:col-span-2">
            <label className="label">Бюджет (режа)</label>
            <SumInput
              value={watch('budgetPlanned') ?? ''}
              onChange={(raw) => setValue('budgetPlanned', raw === '' ? undefined : raw, { shouldValidate: true })}
              placeholder="Режалаштирилган бюджет"
              className="input"
            />
            <p className="text-[11px] text-slate-400 mt-1">Фактик ҳаражат смета ёзувларидан автоматик ҳисобланади</p>
          </div>

          <div className="md:col-span-2">
            <label className="label">Тавсиф</label>
            <textarea {...register('description', { maxLength: 300 })} rows={3} className="input"
              placeholder={watchedProjectId ? 'Ушбу босқичда қандай ишлар бажарилиши' : 'Аввал лойиҳа танланг'} />
          </div>
          <div className="md:col-span-2">
            <label className="label">Изоҳ</label>
            <textarea {...register('notes', { maxLength: 500 })} rows={2} className="input" placeholder="Қўшимча маълумот" />
          </div>
        </div>
      </Modal>
    </PageWrapper>
  );
}
