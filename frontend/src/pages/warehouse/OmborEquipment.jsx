import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Plus, Truck, Pencil, Trash2, Search, User, Wrench, Boxes,
  CheckCircle2, Filter, ChevronDown,
} from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { LoadingOverlay } from '../../components/common/Spinner';
import { EmptyState } from '../../components/common/EmptyState';
import { Combobox } from '../../components/common/Combobox';
import { SumInput } from '../../components/common/SumInput';
import { useNotify } from '../../hooks/useNotify';
import { useConfirm } from '../../hooks/useConfirm';
import { useAuthStore } from '../../store/authStore';
import { formatCurrency, formatDateTime } from '../../utils/format';
import { cn } from '../../utils/cn';

const TABS = [
  { id: 'catalog', label: 'Техника рўйхати', icon: Truck },
  { id: 'custody', label: 'Кимда қайси',    icon: User },
];

const EQ_TYPES = [
  'excavator', 'crane', 'bulldozer', 'concrete_mixer',
  'dump_truck', 'forklift', 'generator', 'compressor', 'other',
];
const EQ_LABELS = {
  excavator: 'Экскаватор', crane: 'Кран', bulldozer: 'Бульдозер',
  concrete_mixer: 'Бетономешалка', dump_truck: 'Самосвал', forklift: 'Погрузчик',
  generator: 'Генератор', compressor: 'Компрессор', other: 'Бошқа',
};

const STATUS_OPTIONS = [
  { value: 'available',   label: 'Бўш' },
  { value: 'in_use',      label: 'Ишда' },
  { value: 'maintenance', label: 'ТО / Таъмир' },
  { value: 'broken',      label: 'Бузилган' },
];
const statusColors = {
  available: 'badge-green', in_use: 'badge-blue',
  maintenance: 'badge-yellow', broken: 'badge-red',
};
const statusLabels = {
  available: 'Бўш', in_use: 'Ишда', maintenance: 'ТО', broken: 'Бузилган',
};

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
  hourlyRate:  optionalNumber(0),
  status:      z.string().optional(),
});

export default function OmborEquipment() {
  const { hasRole } = useAuthStore();
  const canManage = hasRole('admin', 'super_admin', 'storekeeper');
  const [tab, setTab] = useState('catalog');

  // Equipment list (used by both tabs for stats / cross-ref)
  const { data: equipment = [], isLoading: eqLoading } = useQuery({
    queryKey: ['ombor-equipment'],
    queryFn: () => api.get('/equipment?limit=200'),
    select: (r) => r?.data || [],
  });

  // Active equipment custodies — used by the "Кимда қайси" tab and the "Кимда" column
  const { data: ref = {} } = useQuery({
    queryKey: ['custody-reference'],
    queryFn: () => api.get('/custody/reference'),
    select: (r) => r?.data || {},
    staleTime: 30_000,
  });

  const stats = useMemo(() => {
    const total = equipment.length;
    const inUse  = equipment.filter((e) => e.status === 'in_use').length;
    const free   = equipment.filter((e) => e.status === 'available').length;
    const broken = equipment.filter((e) => ['maintenance', 'broken'].includes(e.status)).length;
    return { total, inUse, free, broken };
  }, [equipment]);

  return (
    <PageWrapper
      title="Омбор техникаси"
      subtitle="Қурилиш техникаси ҳисоби ва усталарга бириктирилгани"
    >
      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        <StatCard icon={Boxes}       label="Жами"        value={stats.total} tone="slate" />
        <StatCard icon={CheckCircle2} label="Бўш"        value={stats.free}   tone="emerald" />
        <StatCard icon={Wrench}      label="Ишда"        value={stats.inUse}  tone="blue" />
        <StatCard icon={Truck}       label="ТО / Бузилган" value={stats.broken} tone="amber" />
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
          activeCustody={ref.activeEquipmentCustody || []}
          canManage={canManage}
        />
      )}
      {tab === 'custody' && (
        <CustodyTab
          ustases={ref.ustas || []}
          activeCustody={ref.activeEquipmentCustody || []}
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

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);

  // equipmentId -> active custody (for "Кимда" column)
  const activeById = useMemo(() => {
    const map = new Map();
    for (const c of activeCustody) {
      if (c.itemId) map.set(String(c.itemId), c);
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
      : api.post('/equipment', payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ombor-equipment'] });
      qc.invalidateQueries({ queryKey: ['equipment'] });
      notify.success(editing ? 'Техника янгиланди' : 'Техника қўшилди');
      closeModal();
    },
    onError: (e) => notify.error(e?.message || 'Сақлашда хато'),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => api.delete(`/equipment/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ombor-equipment'] });
      qc.invalidateQueries({ queryKey: ['equipment'] });
      notify.success('Техника ўчирилди');
    },
    onError: (e) => notify.error(e?.message || 'Ўчиришда хато'),
  });

  const openCreate = () => {
    setEditing(null);
    reset({ name: '', type: '', brand: '', model: '', plateNumber: '', year: '', hourlyRate: '', status: 'available' });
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
      hourlyRate: eq.hourlyRate ?? '',
      status: eq.status || 'available',
    });
    setShowModal(true);
  };
  const closeModal = () => { setShowModal(false); setEditing(null); reset(); };
  const onSubmit = handleSubmit((data) => saveMut.mutate(data));

  return (
    <>
      {/* Toolbar */}
      <div className="card p-3 mb-4 flex flex-col sm:flex-row gap-2.5 sm:items-center">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Ном, бренд, модель ёки давлат рақами бўйича қидириш..."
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
            options={EQ_TYPES.map((t) => ({ value: t, label: EQ_LABELS[t] }))}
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
      {isLoading ? <LoadingOverlay text="Техника юкланмоқда..." /> : (
        filtered.length === 0 ? (
          <EmptyState
            icon={Truck}
            title={equipment.length === 0 ? 'Техника йўқ' : 'Мос техника топилмади'}
            description={
              equipment.length === 0
                ? 'Биринчи техникани қўшиб бошланг'
                : 'Филтр ёки қидирув сўзини ўзгартириб кўринг'
            }
            action={canManage && equipment.length === 0 ? <Button size="sm" onClick={openCreate}>Қўшиш</Button> : null}
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  {['Техника', 'Тури', 'Давлат рақами', 'Йили', 'Соатбай нарх', 'Ҳолати', 'Кимда', canManage ? 'Амал' : ''].filter(Boolean).map((h) => <th key={h}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {filtered.map((eq) => {
                  const custody = activeById.get(String(eq._id));
                  return (
                    <tr key={eq._id}>
                      <td>
                        <p className="font-semibold text-slate-900">{eq.name}</p>
                        {(eq.brand || eq.model) && (
                          <p className="text-xs text-slate-400">{[eq.brand, eq.model].filter(Boolean).join(' · ')}</p>
                        )}
                      </td>
                      <td><span className="badge badge-purple">{EQ_LABELS[eq.type] || eq.type}</span></td>
                      <td className="font-mono text-sm text-slate-600">{eq.plateNumber || '—'}</td>
                      <td className="text-slate-500 text-sm">{eq.year || '—'}</td>
                      <td className="text-sm">
                        {eq.hourlyRate ? (
                          <>
                            {formatCurrency(eq.hourlyRate)}
                            <span className="text-xs text-slate-400 ml-1">/соат</span>
                          </>
                        ) : <span className="text-slate-300">—</span>}
                      </td>
                      <td>
                        <span className={cn('badge', statusColors[eq.status] || 'badge-gray')}>
                          {statusLabels[eq.status] || eq.status}
                        </span>
                      </td>
                      <td>
                        {custody ? (
                          <div className="text-xs">
                            <p className="font-semibold text-slate-800">
                              {custody.issuedTo?.firstName} {custody.issuedTo?.lastName}
                            </p>
                            <p className="text-slate-400">берилган: {formatDateTime(custody.issuedAt)}</p>
                          </div>
                        ) : (
                          <span className="text-slate-300 text-xs">—</span>
                        )}
                      </td>
                      {canManage && (
                        <td>
                          <div className="flex items-center gap-0.5">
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
                                  title: 'Техникани ўчириш',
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
        title={editing ? 'Техникани таҳрирлаш' : 'Янги техника'}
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
              placeholder="Komatsu PC200"
            />
            {errors.name && <p className="form-error">{errors.name.message}</p>}
          </div>

          <div>
            <label className="label">Тури *</label>
            <select {...register('type')} className={cn('input', errors.type && 'border-red-400')}>
              <option value="">— Танланг —</option>
              {EQ_TYPES.map((t) => <option key={t} value={t}>{EQ_LABELS[t]}</option>)}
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
            <input {...register('brand')} className="input" placeholder="Komatsu" />
          </div>
          <div>
            <label className="label">Модел</label>
            <input {...register('model')} className="input" placeholder="PC200-8" />
          </div>

          <div>
            <label className="label">Давлат рақами</label>
            <input {...register('plateNumber')} className="input" placeholder="01 A 123 AA" />
          </div>
          <div>
            <label className="label">Йили</label>
            <input
              {...register('year', { valueAsNumber: true })}
              type="number"
              min="1990"
              max="2030"
              className={cn('input', errors.year && 'border-red-400')}
              placeholder="2020"
            />
            {errors.year && <p className="form-error">{errors.year.message}</p>}
          </div>

          <div className="col-span-2">
            <label className="label">Соатбай нарх (so'm)</label>
            <SumInput
              value={watch('hourlyRate') ?? ''}
              onChange={(raw) => setValue('hourlyRate', raw === '' ? undefined : raw, { shouldValidate: true })}
              placeholder="500 000"
              className="input"
            />
            {errors.hourlyRate && <p className="form-error">{errors.hourlyRate.message}</p>}
          </div>
        </div>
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
          sub: `${items.length} та техника`,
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
            <span><strong className="text-slate-800">{ustasesWithEquipment}</strong> устада техника бор</span>
          </div>
          <div className="w-px h-4 bg-slate-200" />
          <div className="flex items-center gap-1.5">
            <Truck size={13} className="text-slate-400" />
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
            emptyMessage="Техникаси бор уста топилмади"
          />
        </div>
      </div>

      {totalActive === 0 ? (
        <EmptyState
          icon={User}
          title="Ҳозирча ҳеч кимда техника йўқ"
          description="Усталарга техника чиқарилганда шу ерда кўринади"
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
                        {items.length} та техника
                        {usta.assignedBlocks?.length ? ` · ${usta.assignedBlocks.length} блок` : ''}
                      </p>
                    </div>
                  </div>
                </div>
                <ul className="divide-y divide-slate-100">
                  {items.map((c) => (
                    <li key={c._id} className="px-4 py-3 flex items-start gap-3">
                      <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                        <Truck size={15} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-slate-900 text-sm">
                          {c.equipmentSnapshot?.name || '—'}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {[
                            c.equipmentSnapshot?.brand,
                            c.equipmentSnapshot?.model,
                            c.equipmentSnapshot?.plateNumber ? `(${c.equipmentSnapshot.plateNumber})` : null,
                          ].filter(Boolean).join(' · ')}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          берилган: {formatDateTime(c.issuedAt)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
