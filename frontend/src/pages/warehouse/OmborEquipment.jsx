import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { QRCodeSVG } from 'qrcode.react';
import {
  Plus, Pencil, Trash2, Search, User, Wrench, Boxes,
  CheckCircle2, QrCode,
} from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { PageSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { Combobox } from '../../components/common/Combobox';
import { SumInput } from '../../components/common/SumInput';
import { useLabelPrint } from '../../components/common/LabelPrint';
import { useNotify } from '../../hooks/useNotify';
import { useConfirm } from '../../hooks/useConfirm';
import { useAuthStore } from '../../store/authStore';
import { formatCurrency, formatDate, formatDateTime, dueLabel, daysUntilDue } from '../../utils/format';
import { cn } from '../../utils/cn';
import {
  EQUIPMENT_CATEGORIES,
  TOOL_TYPES,
  TOOL_TYPE_LABELS,
  STATUS_OPTIONS,
  STATUS_COLORS,
  STATUS_LABELS,
  formatEquipmentType,
} from '../../constants/equipment';

const TABS = [
  { id: 'catalog', label: 'Ускуналар рўйхати', icon: Wrench },
  { id: 'custody', label: 'Кимда қайси',         icon: User },
];

const optionalNumber = (min, max) =>
  z.preprocess(
    (v) => (v === '' || v === undefined || (typeof v === 'number' && isNaN(v)) ? undefined : Number(v)),
    (min !== undefined || max !== undefined)
      ? z.number({ invalid_type_error: 'Рақам киритинг' })
          .min(min ?? -Infinity)
          .max(max ?? Infinity)
          .optional()
      : z.number().optional(),
  );

const schema = z.object({
  name:        z.string().min(2, 'Номини киритинг'),
  type:        z.string().min(1, 'Турини танланг'),
  brand:       z.string().optional(),
  model:       z.string().optional(),
  plateNumber: z.string().optional(),
  year:        optionalNumber(1990, 2030),
  price:       optionalNumber(0),
  quantity:    optionalNumber(1),
  status:      z.string().optional(),
});

export default function OmborEquipment() {
  const { hasRole } = useAuthStore();
  const canManage = hasRole('admin', 'super_admin', 'storekeeper');
  const [tab, setTab] = useState('catalog');

  // Equipment list (used by both tabs for stats / cross-ref)
  const { data: equipment = [], isLoading: eqLoading } = useQuery({
    queryKey: ['ombor-equipment', EQUIPMENT_CATEGORIES.TOOL],
    queryFn: () => api.get(`/equipment?limit=200&category=${EQUIPMENT_CATEGORIES.TOOL}`),
    select: (r) => r?.data || [],
  });

  // Active equipment custodies — used by the "Кимда қайси" tab and the "Кимда" column
  const { data: ref = {} } = useQuery({
    queryKey: ['custody-reference'],
    queryFn: () => api.get('/custody/reference'),
    select: (r) => r?.data || {},
    staleTime: 30_000,
  });

  const toolCustody = useMemo(
    () => (ref.activeEquipmentCustody || []).filter(
      (c) => !c.equipmentSnapshot?.category || c.equipmentSnapshot.category === EQUIPMENT_CATEGORIES.TOOL,
    ),
    [ref.activeEquipmentCustody],
  );

  const stats = useMemo(() => {
    const total = equipment.length;
    const inUse  = equipment.filter((e) => e.status === 'in_use').length;
    const free   = equipment.filter((e) => e.status === 'available').length;
    const broken = equipment.filter((e) => ['maintenance', 'broken'].includes(e.status)).length;
    return { total, inUse, free, broken };
  }, [equipment]);

  return (
    <PageWrapper
      title="Ускуналар"
      subtitle="Усталар учун дрель, болгарка ва бошқа қўл uskunlari"
    >
      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        <StatCard icon={Boxes}       label="Жами uskuna"   value={stats.total} tone="slate" />
        <StatCard icon={CheckCircle2} label="Бўш"          value={stats.free}   tone="emerald" />
        <StatCard icon={Wrench}      label="Устада"        value={stats.inUse}  tone="blue" />
        <StatCard icon={Wrench}      label="ТО / Бузилган" value={stats.broken} tone="amber" />
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 bg-slate-100 rounded-xl mb-5 max-w-md">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                'flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all',
                active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700',
              )}
            >
              <Icon size={15} />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'catalog' && (
        <CatalogTab
          equipment={equipment}
          isLoading={eqLoading}
          activeCustody={toolCustody}
          canManage={canManage}
        />
      )}
      {tab === 'custody' && (
        <CustodyTab
          ustases={ref.ustas || []}
          activeCustody={toolCustody}
        />
      )}
    </PageWrapper>
  );
}

// ---------------------------------------------------------------------------
// Stat card
// ---------------------------------------------------------------------------
function StatCard({ icon: Icon, label, value, tone = 'slate' }) {
  const tones = {
    slate:   'bg-slate-50 text-slate-700',
    blue:    'bg-blue-50 text-blue-700',
    amber:   'bg-amber-50 text-amber-700',
    emerald: 'bg-emerald-50 text-emerald-700',
  };
  return (
    <div className={cn('rounded-xl p-3 flex items-center gap-3', tones[tone])}>
      <div className="w-9 h-9 rounded-lg bg-white/60 flex items-center justify-center shrink-0">
        <Icon size={16} />
      </div>
      <div>
        <p className="text-[10px] uppercase tracking-wide opacity-70 font-semibold">{label}</p>
        <p className="text-lg font-bold leading-tight mt-0.5">{value}</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Catalog tab — CRUD over equipment
// ---------------------------------------------------------------------------
function CatalogTab({ equipment, isLoading, activeCustody, canManage }) {
  const qc = useQueryClient();
  const notify = useNotify();
  const confirm = useConfirm();
  const { printLabels, labelPrinterNode } = useLabelPrint();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [qrPreview, setQrPreview] = useState(null);

  // equipmentId -> active custody list (bulk tools may have several)
  const activeById = useMemo(() => {
    const map = new Map();
    for (const c of activeCustody) {
      if (!c.itemId) continue;
      const id = String(c.itemId);
      if (!map.has(id)) map.set(id, []);
      map.get(id).push(c);
    }
    return map;
  }, [activeCustody]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return equipment.filter((eq) => {
      if (statusFilter && eq.status !== statusFilter) return false;
      if (typeFilter   && eq.type   !== typeFilter)   return false;
      if (!q) return true;
      return (
        (eq.name        || '').toLowerCase().includes(q) ||
        (eq.brand       || '').toLowerCase().includes(q) ||
        (eq.model       || '').toLowerCase().includes(q) ||
        (eq.plateNumber || '').toLowerCase().includes(q)
      );
    });
  }, [equipment, search, statusFilter, typeFilter]);

  const { register, handleSubmit, reset, watch, setValue, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
  });

  const saveMut = useMutation({
    mutationFn: (payload) => editing?._id
      ? api.put(`/equipment/${editing._id}`, payload)
      : api.post('/equipment', { ...payload, category: EQUIPMENT_CATEGORIES.TOOL }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ombor-equipment'] });
      qc.invalidateQueries({ queryKey: ['equipment'] });
      qc.invalidateQueries({ queryKey: ['custody-reference'] });
      notify.success(editing ? 'Ускуна янгиланди' : 'Ускуна қўшилди');
      closeModal();
    },
    onError: (e) => notify.error(e?.message || 'Сақлашда хато'),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => api.delete(`/equipment/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ombor-equipment'] });
      qc.invalidateQueries({ queryKey: ['equipment'] });
      notify.success('Ускуна ўчирилди');
    },
    onError: (e) => notify.error(e?.message || 'Ўчиришда хато'),
  });

  const openCreate = () => {
    setEditing(null);
    reset({ name: '', type: '', brand: '', model: '', plateNumber: '', year: '', price: '', quantity: 1, status: 'available' });
    setShowModal(true);
  };
  const openEdit = (eq) => {
    setEditing(eq);
    reset({
      name: eq.name || '',
      type: eq.type || '',
      brand: eq.brand || '',
      model: eq.model || '',
      plateNumber: eq.plateNumber || '',
      year: eq.year ?? '',
      price: eq.price ?? '',
      quantity: eq.quantity ?? 1,
      status: eq.status || 'available',
    });
    setShowModal(true);
  };
  const closeModal = () => { setShowModal(false); setEditing(null); reset(); };
  const onSubmit = handleSubmit((data) => {
    const payload = {
      ...data,
      price: data.price === undefined || data.price === '' ? 0 : Number(data.price),
      quantity: data.quantity === undefined || data.quantity === '' ? 1 : Math.max(1, Number(data.quantity)),
    };
    saveMut.mutate(payload);
  });

  const equipmentQrValue = (eq) => {
    const code = eq.qrCode || eq._id;
    return `${window.location.origin}/ombor/equipment?scan=${encodeURIComponent(code)}`;
  };

  const printEquipmentQr = (eq) => {
    const code = eq.qrCode || eq.plateNumber || String(eq._id).slice(-8).toUpperCase();
    printLabels([{
      qrValue: equipmentQrValue(eq),
      title: eq.name || 'Ускуна',
      code,
      lines: [
        [eq.brand, eq.model].filter(Boolean).join(' · ') || null,
        eq.plateNumber ? `Инв: ${eq.plateNumber}` : null,
        eq.price ? formatCurrency(eq.price) : null,
      ].filter(Boolean),
    }]);
  };

  return (
    <>
      {labelPrinterNode}
      {/* Toolbar */}
      <div className="card p-3 mb-4 flex flex-col sm:flex-row gap-2.5 sm:items-center">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Ном, бренд, модель ёки инвентар рақами бўйича қидириш..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent placeholder:text-slate-400"
          />
        </div>
        <div className="flex gap-2 sm:w-auto">
          <Combobox
            value={statusFilter}
            onChange={setStatusFilter}
            options={STATUS_OPTIONS}
            optionId={(o) => o.value}
            optionLabel={(o) => o.label}
            placeholder="Барча ҳолатлар"
            searchPlaceholder="Ҳолат қидириш..."
            emptyMessage="Топилмади"
            className="sm:w-44"
          />
          <Combobox
            value={typeFilter}
            onChange={setTypeFilter}
            options={TOOL_TYPES.map((t) => ({ value: t, label: TOOL_TYPE_LABELS[t] }))}
            optionId={(o) => o.value}
            optionLabel={(o) => o.label}
            placeholder="Барча турлар"
            searchPlaceholder="Тур қидириш..."
            emptyMessage="Топилмади"
            className="sm:w-44"
          />
          {canManage && (
            <Button icon={<Plus size={15} />} onClick={openCreate}>Қўшиш</Button>
          )}
        </div>
      </div>

      {/* Table */}
      {isLoading ? <PageSkeleton stats={4} filters body="table" rows={6} cols={6} /> : (
        filtered.length === 0 ? (
          <EmptyState
            icon={Wrench}
            title={equipment.length === 0 ? 'Ускуна йўқ' : 'Мос uskuna topilmadi'}
            description={
              equipment.length === 0
                ? 'Birinchi uskunani qo\'shib boshlang'
                : 'Филтр ёки қидирув сўзини ўзгартириб кўринг'
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  {['Ускуна', 'Тури', 'Инвентар №', 'Сони', 'Нарх', 'Йили', 'Ҳолати', 'Кимда', canManage ? 'Амал' : ''].filter(Boolean).map((h) => <th key={h}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {filtered.map((eq) => {
                  const custodies = activeById.get(String(eq._id)) || [];
                  const custody = custodies[0];
                  const due = custody ? dueLabel(custody.dueAt) : null;
                  const days = custody ? daysUntilDue(custody.dueAt) : null;
                  return (
                    <tr key={eq._id}>
                      <td>
                        <p className="font-semibold text-slate-900">{eq.name}</p>
                        {(eq.brand || eq.model) && (
                          <p className="text-xs text-slate-400">{[eq.brand, eq.model].filter(Boolean).join(' · ')}</p>
                        )}
                      </td>
                      <td><span className="badge badge-purple">{formatEquipmentType(eq.type, EQUIPMENT_CATEGORIES.TOOL)}</span></td>
                      <td className="font-mono text-sm text-slate-600">{eq.plateNumber || eq.qrCode || '—'}</td>
                      <td className="text-sm font-semibold text-slate-800">{eq.quantity ?? 1}</td>
                      <td className="text-sm font-medium text-slate-800">{eq.price ? formatCurrency(eq.price) : '—'}</td>
                      <td className="text-slate-500 text-sm">{eq.year || '—'}</td>
                      <td>
                        <span className={cn('badge', STATUS_COLORS[eq.status] || 'badge-gray')}>
                          {STATUS_LABELS[eq.status] || eq.status}
                        </span>
                      </td>
                      <td>
                        {custody ? (
                          <div className="text-xs">
                            <p className="font-semibold text-slate-800">
                              {custody.issuedTo?.firstName} {custody.issuedTo?.lastName}
                              {(custody.quantity || 1) > 1 ? ` ×${custody.quantity}` : ''}
                              {custodies.length > 1 ? ` +${custodies.length - 1}` : ''}
                            </p>
                            <p className="text-slate-400">берилган: {formatDateTime(custody.issuedAt)}</p>
                            {due && (
                              <p className={cn(
                                'font-medium mt-0.5',
                                days != null && days < 0 && 'text-red-600',
                                days != null && days >= 0 && days <= 2 && 'text-amber-700',
                                days != null && days > 2 && 'text-emerald-700',
                              )}>
                                {due}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-300 text-xs">—</span>
                        )}
                      </td>
                      {canManage && (
                        <td>
                          <div className="flex items-center gap-0.5">
                            <button
                              title="QR"
                              onClick={() => setQrPreview(eq)}
                              className="p-2 rounded-lg text-slate-400 hover:text-violet-600 hover:bg-violet-50 transition-colors"
                            >
                              <QrCode size={15} />
                            </button>
                            <button
                              title="Таҳрирлаш"
                              onClick={() => openEdit(eq)}
                              className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              title="Ўчириш"
                              onClick={async () => {
                                const ok = await confirm({
                                  title: 'Uskunani o\'chirish',
                                  message: `"${eq.name}" тизимдан бутунлай ўчирилади. Бу амални қайтариб бўлмайди.`,
                                  confirmText: 'Ҳа, ўчириш',
                                  variant: 'danger',
                                });
                                if (ok) deleteMut.mutate(eq._id);
                              }}
                              className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* Create / edit modal */}
      <Modal
        isOpen={showModal}
        onClose={closeModal}
        title={editing ? 'Ускунani tahrirlash' : 'Yangi uskuna'}
        footer={(
          <>
            <Button variant="secondary" onClick={closeModal}>Бекор қилиш</Button>
            <Button loading={isSubmitting || saveMut.isPending} onClick={onSubmit}>Сақлаш</Button>
          </>
        )}
      >
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="label">Номи *</label>
            <input
              {...register('name')}
              className={cn('input', errors.name && 'border-red-400')}
              placeholder="Bosch GSB 13 RE"
            />
            {errors.name && <p className="form-error">{errors.name.message}</p>}
          </div>

          <div>
            <label className="label">Тури *</label>
            <select {...register('type')} className={cn('input', errors.type && 'border-red-400')}>
              <option value="">— Танланг —</option>
              {TOOL_TYPES.map((t) => <option key={t} value={t}>{TOOL_TYPE_LABELS[t]}</option>)}
            </select>
            {errors.type && <p className="form-error">{errors.type.message}</p>}
          </div>
          <div>
            <label className="label">Ҳолат</label>
            <select {...register('status')} className="input">
              {STATUS_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>

          <div>
            <label className="label">Брэнд</label>
            <input {...register('brand')} className="input" placeholder="Bosch" />
          </div>
          <div>
            <label className="label">Модел</label>
            <input {...register('model')} className="input" placeholder="GSB 13 RE" />
          </div>

          <div>
            <label className="label">Инвентар / серия №</label>
            <input {...register('plateNumber')} className="input" placeholder="OM-0042" />
          </div>
          <div>
            <label className="label">Йили</label>
            <input
              {...register('year', { valueAsNumber: true })}
              type="number"
              min="1990"
              max="2030"
              className={cn('input', errors.year && 'border-red-400')}
              placeholder="2024"
            />
            {errors.year && <p className="form-error">{errors.year.message}</p>}
          </div>

          <div className="col-span-2">
            <label className="label">Нарх</label>
            <SumInput
              value={watch('price') ?? ''}
              onChange={(raw) => setValue('price', raw === '' ? '' : raw, { shouldValidate: true })}
              placeholder="0"
              className={cn('input', errors.price && 'border-red-400')}
            />
            {errors.price && <p className="form-error">{errors.price.message}</p>}
          </div>
          <div className="col-span-2">
            <label className="label">Сони (жами)</label>
            <input
              {...register('quantity', { valueAsNumber: true })}
              type="number"
              min="1"
              className={cn('input', errors.quantity && 'border-red-400')}
              placeholder="1"
            />
            <p className="text-[11px] text-slate-400 mt-1">Леса / опалубка каби кўп донали ускуналар учун</p>
            {errors.quantity && <p className="form-error">{errors.quantity.message}</p>}
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={!!qrPreview}
        onClose={() => setQrPreview(null)}
        title="Ускуна QR"
        size="sm"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setQrPreview(null)}>Ёпиш</Button>
            <Button icon={<QrCode size={14} />} onClick={() => { printEquipmentQr(qrPreview); }}>
              Чоп этиш
            </Button>
          </>
        )}
      >
        {qrPreview && (
          <div className="text-center space-y-3">
            <p className="font-semibold text-slate-900">{qrPreview.name}</p>
            <p className="text-xs text-slate-500">
              {[qrPreview.brand, qrPreview.model].filter(Boolean).join(' · ') || '—'}
            </p>
            <div className="inline-block p-3 bg-white border-2 border-slate-900 rounded-2xl">
              <QRCodeSVG value={equipmentQrValue(qrPreview)} size={168} level="M" />
            </div>
            <div>
              <code className="px-3 py-1.5 rounded-lg bg-slate-100 font-mono font-bold text-slate-800 text-sm">
                {qrPreview.qrCode || qrPreview.plateNumber || String(qrPreview._id).slice(-8).toUpperCase()}
              </code>
            </div>
            {qrPreview.price ? (
              <p className="text-sm font-medium text-slate-700">{formatCurrency(qrPreview.price)}</p>
            ) : null}
            <p className="text-xs text-slate-500">
              Этикеткани ускунага ёпиштиринг — сканерлаб чиқаришда танлаш мумкин.
            </p>
          </div>
        )}
      </Modal>
    </>
  );
}

// ---------------------------------------------------------------------------
// Custody tab — "Кимда қайси техника"
// ---------------------------------------------------------------------------
function CustodyTab({ ustases, activeCustody }) {
  // Build ustaId -> equipment[]
  const byUsta = useMemo(() => {
    const map = new Map();
    for (const c of activeCustody) {
      const id = c.issuedTo?._id ? String(c.issuedTo._id) : null;
      if (!id) continue;
      if (!map.has(id)) map.set(id, []);
      map.get(id).push(c);
    }
    return map;
  }, [activeCustody]);

  // Usta option list for filter (only ustases that have equipment OR all)
  const ustaOptions = useMemo(() => {
    return ustases
      .filter((u) => byUsta.has(String(u._id)))
      .map((u) => {
        const items = byUsta.get(String(u._id)) || [];
        const first = items[0]?.equipmentSnapshot;
        const summary = first ? first.name : '';
        return {
          id: u._id,
          label: `${u.firstName} ${u.lastName}`,
          sub: `${items.length} ta uskuna`,
        };
      });
  }, [ustases, byUsta]);

  const [ustaFilter, setUstaFilter] = useState('');

  const filteredUstas = useMemo(() => {
    if (!ustaFilter) return Array.from(byUsta.keys());
    return [ustaFilter];
  }, [ustaFilter, byUsta]);

  const totalActive = activeCustody.length;
  const ustasesWithEquipment = byUsta.size;

  return (
    <>
      {/* Filter bar */}
      <div className="card p-3 mb-4 flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
        <div className="flex items-center gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <User size={13} className="text-slate-400" />
            <span><strong className="text-slate-800">{ustasesWithEquipment}</strong> ustada uskuna bor</span>
          </div>
          <div className="w-px h-4 bg-slate-200" />
          <div className="flex items-center gap-1.5">
            <Wrench size={13} className="text-slate-400" />
            <span>Жами <strong className="text-slate-800">{totalActive}</strong> та фаол бириктириш</span>
          </div>
        </div>
        <div className="sm:w-72">
          <Combobox
            value={ustaFilter}
            onChange={setUstaFilter}
            options={ustaOptions}
            optionId={(o) => o.id}
            optionLabel={(o) => o.label}
            optionSubLabel={(o) => o.sub}
            placeholder="Барча усталар"
            searchPlaceholder="Устани қидириш..."
            emptyMessage="Uskunasi bor usta topilmadi"
          />
        </div>
      </div>

      {totalActive === 0 ? (
        <EmptyState
          icon={User}
          title="Hozircha hech kimda uskuna yo'q"
          description="Ustalarga uskuna chiqarilganda shu yerda ko'rinadi"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredUstas.map((ustaId) => {
            const usta = ustases.find((u) => String(u._id) === ustaId);
            const items = byUsta.get(ustaId) || [];
            if (!usta) return null;
            return (
              <div key={ustaId} className="card overflow-hidden">
                <div className="p-4 bg-gradient-to-b from-slate-50 to-white border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-sm">
                      {`${usta.firstName?.[0] || ''}${usta.lastName?.[0] || ''}`.toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-900 truncate">
                        {usta.firstName} {usta.lastName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {items.length} ta uskuna
                        {usta.assignedBlocks?.length ? ` · ${usta.assignedBlocks.length} блок` : ''}
                      </p>
                    </div>
                  </div>
                </div>
                <ul className="divide-y divide-slate-100">
                  {items.map((c) => {
                    const label = dueLabel(c.dueAt);
                    const days = daysUntilDue(c.dueAt);
                    return (
                      <li key={c._id} className="px-4 py-3 flex items-start gap-3">
                        <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                          <Wrench size={15} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-medium text-slate-900 text-sm">
                              {c.equipmentSnapshot?.name || '—'}
                              {(c.quantity || 1) > 1 ? (
                                <span className="ml-1 text-blue-700 font-bold">×{c.quantity}</span>
                              ) : null}
                            </p>
                            {label && (
                              <span className={cn(
                                'text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0',
                                days != null && days < 0 && 'bg-red-100 text-red-700',
                                days != null && days >= 0 && days <= 2 && 'bg-amber-100 text-amber-800',
                                days != null && days > 2 && 'bg-emerald-100 text-emerald-700',
                              )}>
                                {label}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 truncate">
                            {[
                              c.equipmentSnapshot?.brand,
                              c.equipmentSnapshot?.model,
                              c.equipmentSnapshot?.plateNumber ? `(${c.equipmentSnapshot.plateNumber})` : null,
                            ].filter(Boolean).join(' · ')}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            берилган: {formatDateTime(c.issuedAt)}
                            {c.dueAt ? ` · қайтариш: ${formatDate(c.dueAt)}` : ''}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
