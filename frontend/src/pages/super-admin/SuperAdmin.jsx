import { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import {
  Users, Building2, BarChart3, Tag, Plus, Edit2, Trash2,
  TrendingUp, Activity, CheckCircle,
  Upload, Eye, EyeOff, Wallet, ToggleLeft, ToggleRight,
  AlertTriangle, Gift, ChevronDown, ChevronUp, Home, UserRound,
} from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { PageSkeleton } from '../../components/common/Skeleton';
import { LoadingOverlay } from '../../components/common/Spinner';
import { formatCurrency, getInitials, formatDate } from '../../utils/format';

const PLANS = ['trial', 'starter', 'warehouse_pro', 'professional', 'enterprise', 'sales_pro'];
const PLAN_LABELS = {
  trial: 'Trial',
  starter: 'Starter',
  warehouse_pro: 'Ombor',
  professional: 'Professional',
  enterprise: 'Enterprise',
  sales_pro: 'Sales Pro',
};
const PLAN_COLORS = {
  trial:        { bg: '#FEF3C7', text: '#92400E' },
  starter:      { bg: '#DBEAFE', text: '#1E40AF' },
  warehouse_pro:{ bg: '#D1FAE5', text: '#065F46' },
  professional: { bg: '#EDE9FE', text: '#5B21B6' },
  enterprise:   { bg: '#D1FAE5', text: '#065F46' },
  sales_pro:    { bg: '#FCE7F3', text: '#9D174D' },
};
const MODULES = ['construction', 'warehouse', 'crm', 'finance', 'equipment', 'hrm', 'ai', 'cash', 'sales_department', 'buxgalteriya'];
const MODULE_LABELS = {
  construction:     'Қурилиш',
  warehouse:        'Омбор',
  crm:              'CRM',
  finance:          'Молия',
  equipment:        'Техника',
  hrm:              'HRM',
  ai:               'AI',
  cash:             'Касса',
  sales_department: 'Соtuv бўлими',
  buxgalteriya:     'Бухгалтерия',
};
const PLAN_MODULES = {
  trial:        ['construction', 'warehouse', 'crm', 'finance', 'buxgalteriya'],
  starter:      ['construction', 'warehouse'],
  warehouse_pro:['warehouse'],
  professional: ['construction', 'warehouse', 'crm', 'finance', 'equipment', 'buxgalteriya'],
  enterprise:   ['construction', 'warehouse', 'crm', 'finance', 'equipment', 'hrm', 'ai', 'cash', 'sales_department', 'buxgalteriya'],
  sales_pro:    ['sales_department', 'cash', 'hrm', 'crm', 'buxgalteriya'],
};

const PLAN_LIMITS = {
  trial:        { projects: 1, users: 3, warehouses: 1, skus: 50 },
  starter:      { projects: 1, users: 5, warehouses: 1, skus: 100 },
  warehouse_pro:{ projects: 1, users: 8, warehouses: 1, skus: 150 },
  professional: { projects: 3, users: 30, warehouses: 3, skus: 500 },
  enterprise:   { projects: 9999, users: 9999, warehouses: 9999, skus: 9999 },
  sales_pro:    { projects: 3, users: 15, warehouses: 0, skus: 0 },
};
const STATUS_LABELS = {
  active:    'Фаол',
  trial:     'Синов',
  suspended: 'Тўхтатилган',
  cancelled: 'Бекор қилинган',
};
const STATUS_COLORS = {
  active:    { bg: '#D1FAE5', text: '#065F46' },
  trial:     { bg: '#FEF3C7', text: '#92400E' },
  suspended: { bg: '#FEE2E2', text: '#991B1B' },
  cancelled: { bg: '#F1F5F9', text: '#475569' },
};

const adminSchema = z.object({
  name:             z.string().min(2, 'Компания номи керак'),
  slug:             z.string().min(2, 'Слуг керак').regex(/^[a-z0-9-]+$/, 'Фақат кичик ҳарф, рақам ва -'),
  email:            z.string().email('Электрон почта нотўғри').optional().or(z.literal('')),
  phone:            z.string().optional(),
  address:          z.string().optional(),
  plan:             z.string(),
  modules:          z.array(z.string()).default([]),
  subscriptionDays: z.preprocess(v => Number(v), z.number().min(1, 'Камида 1 кун')),
  adminFirstName:   z.string().min(1, 'Исм керак'),
  adminLastName:    z.string().min(1, 'Фамилия керак'),
  adminEmail:       z.string().email('Электрон почта нотўғри'),
  adminPassword:    z.string().min(6, 'Камида 6 та белги'),
  adminPhone:       z.string().optional(),
});

const editSchema = z.object({
  name:             z.string().min(2).optional(),
  plan:             z.string().optional(),
  modules:          z.array(z.string()).optional(),
  subscriptionDays: z.preprocess(v => v === '' ? undefined : Number(v), z.number().min(1).optional()),
  status:           z.string().optional(),
  isActive:         z.boolean().optional(),
  adminFirstName:   z.string().optional(),
  adminLastName:    z.string().optional(),
  adminPhone:       z.string().optional(),
  adminPassword:    z.string().min(6).optional().or(z.literal('')),
});

const promoSchema = z.object({
  code:        z.string().min(2, 'Код керак').toUpperCase(),
  description: z.string().optional(),
  type:        z.enum(['percent', 'fixed', 'days']),
  value:       z.preprocess(v => Number(v), z.number().min(0.01, 'Қиймат керак')),
  validUntil:  z.string().optional(),
  maxUses:     z.preprocess(v => Number(v), z.number().min(1)),
  scope:       z.enum(['all', 'tenant']).default('all'),
  tenantId:    z.string().optional(),
});

function KpiCard({ icon: Icon, label, value, sub, color = '#3B82F6', bg = '#EFF6FF' }) {
  return (
    <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm flex items-start gap-4">
      <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: bg }}>
        <Icon size={20} style={{ color }} />
      </div>
      <div className="min-w-0">
        <p className="text-2xl font-extrabold text-slate-900 leading-tight">{value}</p>
        <p className="text-sm font-medium text-slate-600 mt-0.5">{label}</p>
        {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

function PlanBadge({ plan }) {
  const c = PLAN_COLORS[plan] || { bg: '#F1F5F9', text: '#475569' };
  return (
    <span className="text-[11px] font-semibold rounded-full px-2.5 py-0.5"
      style={{ backgroundColor: c.bg, color: c.text }}>
      {PLAN_LABELS[plan] || plan}
    </span>
  );
}

function StatusBadge({ status }) {
  const c = STATUS_COLORS[status] || { bg: '#F1F5F9', text: '#475569' };
  return (
    <span className="text-[11px] font-semibold rounded-full px-2.5 py-0.5"
      style={{ backgroundColor: c.bg, color: c.text }}>
      {STATUS_LABELS[status] || status}
    </span>
  );
}

function getEndDate(tenant) {
  const sub = tenant?.subscription;
  if (!sub) return null;
  return sub.plan === 'trial' ? sub.trialEndsAt : sub.currentPeriodEnd;
}

function isExpired(tenant) {
  const end = getEndDate(tenant);
  if (!end) return false;
  return new Date(end) < new Date();
}

function daysLeft(tenant) {
  const end = getEndDate(tenant);
  if (!end) return null;
  return Math.ceil((new Date(end) - new Date()) / (1000 * 60 * 60 * 24));
}

function DeadlineCell({ tenant }) {
  const end  = getEndDate(tenant);
  const days = daysLeft(tenant);
  const expired = isExpired(tenant);

  if (!end) {
    return <span className="text-xs text-slate-300 font-medium">—</span>;
  }

  const fmt = (d) => {
    const dt = new Date(d);
    const p  = (n) => String(n).padStart(2, '0');
    return `${p(dt.getDate())}.${p(dt.getMonth() + 1)}.${dt.getFullYear()}`;
  };

  let cfg;
  if (expired) {
    cfg = { pill: '#FEE2E2', text: '#B91C1C', label: 'Муддат тугаган', icon: '✕', bar: 0 };
  } else if (days <= 3) {
    cfg = { pill: '#FEE2E2', text: '#B91C1C', label: `${days} кун қолди`, icon: '!', bar: Math.max(4, days) };
  } else if (days <= 7) {
    cfg = { pill: '#FFEDD5', text: '#C2410C', label: `${days} кун қолди`, icon: '!', bar: days };
  } else if (days <= 30) {
    cfg = { pill: '#FEF3C7', text: '#92400E', label: `${days} кун қолди`, icon: '◷', bar: days };
  } else {
    cfg = { pill: '#D1FAE5', text: '#065F46', label: `${days} кун қолди`, icon: '✓', bar: Math.min(days, 365) };
  }

  const pct = Math.min(100, Math.max(0, (cfg.bar / 365) * 100));

  return (
    <div className="min-w-[120px]">
      <div className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1"
        style={{ backgroundColor: cfg.pill }}>
        <span className="text-[11px] font-bold leading-none" style={{ color: cfg.text }}>
          {cfg.icon}
        </span>
        <span className="text-[12px] font-semibold leading-none" style={{ color: cfg.text }}>
          {cfg.label}
        </span>
      </div>
      <div className="mt-1.5 h-1 rounded-full bg-slate-100 w-full overflow-hidden">
        <div className="h-1 rounded-full transition-all duration-500"
          style={{ width: `${pct}%`, backgroundColor: cfg.text, opacity: 0.55 }} />
      </div>
      <p className="mt-1 text-[10px] text-slate-400 font-medium">{fmt(end)}</p>
    </div>
  );
}

function ModuleSelector({ value = [], onChange }) {
  const toggle = (m) => {
    const next = value.includes(m) ? value.filter(x => x !== m) : [...value, m];
    onChange(next);
  };
  return (
    <div className="flex flex-wrap gap-2">
      {MODULES.map(m => (
        <button key={m} type="button" onClick={() => toggle(m)}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all
            ${value.includes(m)
              ? 'bg-blue-600 text-white border-blue-600'
              : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300'}`}>
          {MODULE_LABELS[m]}
        </button>
      ))}
    </div>
  );
}

function AvatarUpload({ value, onChange, initials }) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);

  const handleFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    formData.append('folder', 'avatars');
    setUploading(true);
    try {
      const res = await api.post('/storage/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      onChange(res.data?.url || '');
      toast.success('Аватар юкланди');
    } catch {
      toast.error('Аватар юкланмади');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex items-center gap-4">
      <div className="relative w-16 h-16 rounded-full shrink-0">
        {value
          ? <img src={value} alt="аватар" className="w-full h-full rounded-full object-cover border-2 border-blue-100" />
          : <div className="w-full h-full rounded-full bg-linear-to-br from-blue-500 to-blue-700 flex items-center justify-center">
              <span className="text-white text-lg font-bold">{initials || '?'}</span>
            </div>
        }
        {uploading && (
          <div className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center">
            <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          </div>
        )}
      </div>
      <div>
        <button type="button" onClick={() => inputRef.current?.click()} disabled={uploading}
          className="flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-800 font-medium transition-colors disabled:opacity-50">
          <Upload size={14} /> Аватар юклаш
        </button>
        {value && (
          <button type="button" onClick={() => onChange('')}
            className="text-xs text-slate-400 hover:text-red-500 mt-1 transition-colors block">
            Ўчириш
          </button>
        )}
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
      </div>
    </div>
  );
}

function StatsTab() {
  const { data: stats, isLoading } = useQuery({
    queryKey: ['sa-stats'],
    queryFn: () => api.get('/super-admin/stats'),
    select: r => r.data,
  });

  if (isLoading) return <PageSkeleton body="dashboard" stats={8} />;

  const t = stats?.totals || {};

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KpiCard icon={Building2}    label="Жами компаниялар"       value={t.tenants || 0}                          color="#3B82F6" bg="#EFF6FF" />
        <KpiCard icon={CheckCircle}  label="Фаол"                    value={t.active || 0}  sub={`${t.trial || 0} та синов`} color="#10B981" bg="#D1FAE5" />
        <KpiCard icon={AlertTriangle} label="Муддати тугаган"        value={t.expired || 0}                          color="#EF4444" bg="#FEE2E2" />
        <KpiCard icon={Users}        label="Жами фойдаланувчилар"    value={t.users || 0}                            color="#8B5CF6" bg="#EDE9FE" />
        <KpiCard icon={TrendingUp}   label="Жами лойиҳалар"         value={t.projects || 0}                         color="#F59E0B" bg="#FEF3C7" />
        <KpiCard icon={Wallet}       label="Жами баланс"             value={formatCurrency(t.balance || 0)}          color="#0EA5E9" bg="#E0F2FE" />
        <KpiCard icon={Tag}          label="Фаол промо-кодлар"       value={t.promoCodes || 0}                       color="#EC4899" bg="#FCE7F3" />
        <KpiCard icon={Activity}     label="Админ фойдаланувчилар"   value={t.admins || 0}                           color="#64748B" bg="#F1F5F9" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
          <h3 className="text-sm font-semibold text-slate-700 mb-4">Охирги қўшилган компаниялар</h3>
          <div className="space-y-3">
            {(stats?.recentTenants || []).map(tenant => (
              <div key={tenant._id} className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-linear-to-br from-blue-500 to-blue-700 flex items-center justify-center shrink-0">
                    <span className="text-white text-xs font-bold">{tenant.name?.[0]?.toUpperCase() || '?'}</span>
                  </div>
                  <span className="text-sm font-medium text-slate-800 truncate">{tenant.name}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <PlanBadge plan={tenant.subscription?.plan} />
                  <span className="text-xs text-slate-400">{formatDate(tenant.createdAt)}</span>
                </div>
              </div>
            ))}
            {!stats?.recentTenants?.length && (
              <p className="text-sm text-slate-400 text-center py-4">Маълумот йўқ</p>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
          <h3 className="text-sm font-semibold text-slate-700 mb-4">Тариф тақсимоти</h3>
          <div className="space-y-3">
            {(stats?.planDistribution || []).map(p => {
              const pct = t.tenants > 0 ? Math.round((p.count / t.tenants) * 100) : 0;
              const c = PLAN_COLORS[p._id] || { bg: '#F1F5F9', text: '#475569' };
              return (
                <div key={p._id}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-medium text-slate-600">{PLAN_LABELS[p._id] || p._id}</span>
                    <span className="text-xs font-bold" style={{ color: c.text }}>{p.count} та ({pct}%)</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100">
                    <div className="h-2 rounded-full transition-all duration-500"
                      style={{ width: `${pct}%`, backgroundColor: c.text, opacity: 0.7 }} />
                  </div>
                </div>
              );
            })}
          </div>

          <h3 className="text-sm font-semibold text-slate-700 mt-5 mb-3">Кўп лойиҳали компаниялар</h3>
          <div className="space-y-2">
            {(stats?.topProjects || []).map((p, i) => (
              <div key={i} className="flex items-center justify-between">
                <span className="text-xs text-slate-600 truncate">{p.tenantName}</span>
                <span className="text-xs font-bold text-blue-600 shrink-0 ml-2">{p.count} та лойиҳа</span>
              </div>
            ))}
            {!stats?.topProjects?.length && (
              <p className="text-xs text-slate-400">Маълумот йўқ</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function AdminsTab() {
  const qc = useQueryClient();
  const [search, setSearch]             = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showCreate, setShowCreate]     = useState(false);
  const [editItem, setEditItem]         = useState(null);
  const [showTopup, setShowTopup]       = useState(null);
  const [topupAmount, setTopupAmount]   = useState('');
  const [topupNote, setTopupNote]       = useState('');
  const [showPass, setShowPass]         = useState(false);
  const [editAvatar, setEditAvatar]     = useState('');
  const [createAvatar, setCreateAvatar] = useState('');

  const { data: adminsData, isLoading } = useQuery({
    queryKey: ['sa-admins', search, statusFilter],
    queryFn: () => api.get(`/super-admin/admins?search=${search}&status=${statusFilter}&limit=50`),
    select: r => r.data,
  });

  const createForm = useForm({
    resolver: zodResolver(adminSchema),
    defaultValues: { plan: 'trial', modules: [], subscriptionDays: 14 },
  });
  const editForm = useForm({ resolver: zodResolver(editSchema) });

  const createMut = useMutation({
    mutationFn: d => api.post('/super-admin/admins', d),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sa-admins'] });
      qc.invalidateQueries({ queryKey: ['sa-stats'] });
      setShowCreate(false); createForm.reset(); setCreateAvatar('');
      toast.success('Админ муваффақиятли яратилди!');
    },
    onError: e => toast.error(e.message || 'Хатолик юз берди'),
  });

  const editMut = useMutation({
    mutationFn: ({ id, data }) => api.put(`/super-admin/admins/${id}`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sa-admins'] });
      qc.invalidateQueries({ queryKey: ['sa-stats'] });
      setEditItem(null);
      toast.success('Маълумотлар янгиланди!');
    },
    onError: e => toast.error(e.message || 'Хатолик юз берди'),
  });

  const toggleMut = useMutation({
    mutationFn: id => api.put(`/super-admin/admins/${id}/toggle`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sa-admins'] }); toast.success('Ҳолат ўзгартирилди'); },
  });

  const topupMut = useMutation({
    mutationFn: ({ id, amount, description }) =>
      api.post(`/super-admin/admins/${id}/topup`, { amount, description }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['sa-admins'] });
      setShowTopup(null); setTopupAmount(''); setTopupNote('');
      toast.success(`Баланс тўлдирилди: ${formatCurrency(res.data?.balance || 0)}`);
    },
    onError: e => toast.error(e.message || 'Хатолик юз берди'),
  });

  const openEdit = (admin) => {
    setEditItem(admin);
    setEditAvatar(admin.adminUser?.avatar || '');
    editForm.reset({
      name:           admin.name,
      plan:           admin.subscription?.plan || 'trial',
      modules:        admin.subscription?.modules || [],
      status:         admin.subscription?.status,
      adminFirstName: admin.adminUser?.firstName || '',
      adminLastName:  admin.adminUser?.lastName || '',
      adminPhone:     admin.adminUser?.phone || '',
      adminPassword:  '',
    });
  };

  const admins = Array.isArray(adminsData) ? adminsData : (adminsData?.data || []);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <input type="search" value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Компания номи ёки электрон почта..." className="input max-w-xs" />
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="input max-w-44">
          <option value="">Барчаси</option>
          <option value="active">Фаол</option>
          <option value="trial">Синов</option>
          <option value="expired">Муддати тугаган</option>
        </select>
        <Button icon={<Plus size={14} />} onClick={() => setShowCreate(true)}>Янги админ</Button>
      </div>

      {isLoading ? <PageSkeleton filters body="table" rows={6} cols={8} /> : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-240 text-sm">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  {['Компания', 'Админ', 'Тариф', 'Муддат', 'Баланс', 'Лойиҳалар', 'Ҳолат', 'Амаллар'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {admins.map(a => {
                  const sub = a.subscription || {};
                  return (
                    <tr key={a._id} className="border-t border-slate-100 hover:bg-slate-50/60 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-linear-to-br from-blue-500 to-blue-700 flex items-center justify-center shrink-0">
                            <span className="text-white text-xs font-bold">{a.name?.[0]?.toUpperCase()}</span>
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900 leading-tight">{a.name}</p>
                            <p className="text-[11px] text-slate-400">{a.slug}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {a.adminUser ? (
                          <div className="flex items-center gap-2">
                            {a.adminUser.avatar
                              ? <img src={a.adminUser.avatar} alt="" className="w-7 h-7 rounded-full object-cover" />
                              : <div className="w-7 h-7 rounded-full bg-slate-200 flex items-center justify-center text-[10px] font-bold text-slate-600">
                                  {getInitials(a.adminUser.firstName, a.adminUser.lastName)}
                                </div>
                            }
                            <div>
                              <p className="text-xs font-medium text-slate-800">{a.adminUser.firstName} {a.adminUser.lastName}</p>
                              <p className="text-[11px] text-slate-400">{a.adminUser.email}</p>
                            </div>
                          </div>
                        ) : <span className="text-xs text-slate-400">—</span>}
                      </td>
                      <td className="px-4 py-3"><PlanBadge plan={sub.plan} /></td>
                      <td className="px-4 py-3"><DeadlineCell tenant={a} /></td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-slate-800">{formatCurrency(a.balance || 0)}</span>
                          <button type="button"
                            onClick={() => { setShowTopup(a); setTopupAmount(''); setTopupNote(''); }}
                            className="p-1 rounded-lg text-blue-400 hover:bg-blue-50 hover:text-blue-600 transition-colors"
                            title="Баланс тўлдириш">
                            <Plus size={12} />
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm font-medium text-slate-700">{a.projectCount || 0}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <StatusBadge status={sub.status} />
                          {!a.isActive && <span className="text-[10px] text-red-500 font-medium">Ўчирилган</span>}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <button type="button" onClick={() => openEdit(a)}
                            className="p-1.5 rounded-lg text-slate-400 hover:bg-blue-50 hover:text-blue-600 transition-colors"
                            title="Таҳрирлаш">
                            <Edit2 size={13} />
                          </button>
                          <button type="button" onClick={() => toggleMut.mutate(a._id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:bg-orange-50 hover:text-orange-500 transition-colors"
                            title={a.isActive ? 'Ўчириш' : 'Фаоллаштириш'}>
                            {a.isActive
                              ? <ToggleRight size={14} className="text-emerald-500" />
                              : <ToggleLeft size={14} />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!admins.length && (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400 text-sm">
                      Админлар топилмади
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        isOpen={showCreate}
        onClose={() => { setShowCreate(false); createForm.reset(); setCreateAvatar(''); }}
        title="Янги админ компания"
        footer={<>
          <Button variant="secondary" onClick={() => setShowCreate(false)}>Бекор</Button>
          <Button loading={createMut.isPending}
            onClick={createForm.handleSubmit(d => createMut.mutate({ ...d, adminAvatar: createAvatar }))}>
            Яратиш
          </Button>
        </>}
      >
        <div className="space-y-5 max-h-[70vh] overflow-y-auto pr-1">
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Компания маълумотлари</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Компания номи *</label>
                <input {...createForm.register('name')}
                  className={`input ${createForm.formState.errors.name ? 'border-red-400' : ''}`}
                  placeholder="ABC Қурилиш" />
                {createForm.formState.errors.name && <p className="form-error">{createForm.formState.errors.name.message}</p>}
              </div>
              <div>
                <label className="label">Слуг * (URL манзил)</label>
                <input {...createForm.register('slug')}
                  className={`input ${createForm.formState.errors.slug ? 'border-red-400' : ''}`}
                  placeholder="abc-qurilish" />
                {createForm.formState.errors.slug && <p className="form-error">{createForm.formState.errors.slug.message}</p>}
              </div>
              <div>
                <label className="label">Электрон почта</label>
                <input {...createForm.register('email')} type="email" className="input" placeholder="info@abc.uz" />
              </div>
              <div>
                <label className="label">Телефон</label>
                <input {...createForm.register('phone')} className="input" placeholder="+998901234567" />
              </div>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Обуна созламалари</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Тариф режими</label>
                <select {...createForm.register('plan', {
                  onChange: (e) => {
                    const mods = PLAN_MODULES[e.target.value];
                    if (mods) createForm.setValue('modules', mods);
                  },
                })} className="input">
                  {PLANS.map(p => <option key={p} value={p}>{PLAN_LABELS[p]}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Муддат (кун)</label>
                <input {...createForm.register('subscriptionDays')} type="number" min="1" className="input" placeholder="30" />
                {createForm.formState.errors.subscriptionDays && (
                  <p className="form-error">{createForm.formState.errors.subscriptionDays.message}</p>
                )}
              </div>
            </div>
            <div className="mt-3">
              <label className="label">Модуллар (рухсат этилган)</label>
              <Controller control={createForm.control} name="modules"
                render={({ field }) => <ModuleSelector value={field.value} onChange={field.onChange} />}
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Админ фойдаланувчи</p>
            <div className="mb-3">
              <label className="label">Аватар расм</label>
              <AvatarUpload value={createAvatar} onChange={setCreateAvatar}
                initials={getInitials(createForm.watch('adminFirstName'), createForm.watch('adminLastName'))} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Исм *</label>
                <input {...createForm.register('adminFirstName')}
                  className={`input ${createForm.formState.errors.adminFirstName ? 'border-red-400' : ''}`}
                  placeholder="Жасур" />
                {createForm.formState.errors.adminFirstName && <p className="form-error">{createForm.formState.errors.adminFirstName.message}</p>}
              </div>
              <div>
                <label className="label">Фамилия *</label>
                <input {...createForm.register('adminLastName')}
                  className={`input ${createForm.formState.errors.adminLastName ? 'border-red-400' : ''}`}
                  placeholder="Тошматов" />
                {createForm.formState.errors.adminLastName && <p className="form-error">{createForm.formState.errors.adminLastName.message}</p>}
              </div>
              <div>
                <label className="label">Электрон почта *</label>
                <input {...createForm.register('adminEmail')} type="email"
                  className={`input ${createForm.formState.errors.adminEmail ? 'border-red-400' : ''}`}
                  placeholder="admin@abc.uz" />
                {createForm.formState.errors.adminEmail && <p className="form-error">{createForm.formState.errors.adminEmail.message}</p>}
              </div>
              <div>
                <label className="label">Телефон</label>
                <input {...createForm.register('adminPhone')} className="input" placeholder="+998901234567" />
              </div>
              <div className="col-span-2">
                <label className="label">Парол *</label>
                <div className="relative">
                  <input {...createForm.register('adminPassword')} type={showPass ? 'text' : 'password'}
                    className={`input pr-10 ${createForm.formState.errors.adminPassword ? 'border-red-400' : ''}`}
                    placeholder="••••••••" />
                  <button type="button" onClick={() => setShowPass(p => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                    {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                {createForm.formState.errors.adminPassword && <p className="form-error">{createForm.formState.errors.adminPassword.message}</p>}
              </div>
            </div>
          </div>
        </div>
      </Modal>

      {editItem && (
        <Modal
          isOpen={!!editItem}
          onClose={() => setEditItem(null)}
          title={`Таҳрирлаш: ${editItem.name}`}
          footer={<>
            <Button variant="secondary" onClick={() => setEditItem(null)}>Бекор</Button>
            <Button loading={editMut.isPending}
              onClick={editForm.handleSubmit(d => editMut.mutate({
                id: editItem._id,
                data: { ...d, adminAvatar: editAvatar, adminPassword: d.adminPassword || undefined },
              }))}>
              Сақлаш
            </Button>
          </>}
        >
          <div className="space-y-5 max-h-[70vh] overflow-y-auto pr-1">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Компания</p>
              <div>
                <label className="label">Номи</label>
                <input {...editForm.register('name')} className="input" />
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Обуна</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Тариф режими</label>
                  <select {...editForm.register('plan', {
                    onChange: (e) => {
                      const mods = PLAN_MODULES[e.target.value];
                      if (mods) editForm.setValue('modules', mods);
                    },
                  })} className="input">
                    {PLANS.map(p => <option key={p} value={p}>{PLAN_LABELS[p]}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Обуна ҳолати</label>
                  <select {...editForm.register('status')} className="input">
                    <option value="active">Фаол</option>
                    <option value="trial">Синов</option>
                    <option value="suspended">Тўхтатилган</option>
                    <option value="cancelled">Бекор қилинган</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="label">Муддатни узайтириш (нecha кун қўшиш)</label>
                  <input {...editForm.register('subscriptionDays')} type="number" min="1" className="input" placeholder="30" />
                </div>
                <div className="col-span-2">
                  <label className="label">Модуллар (рухсат этилган)</label>
                  <Controller control={editForm.control} name="modules"
                    render={({ field }) => <ModuleSelector value={field.value || []} onChange={field.onChange} />}
                  />
                </div>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Админ фойдаланувчи</p>
              <div className="mb-3">
                <label className="label">Аватар расм</label>
                <AvatarUpload value={editAvatar} onChange={setEditAvatar}
                  initials={getInitials(editItem.adminUser?.firstName, editItem.adminUser?.lastName)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Исм</label>
                  <input {...editForm.register('adminFirstName')} className="input" />
                </div>
                <div>
                  <label className="label">Фамилия</label>
                  <input {...editForm.register('adminLastName')} className="input" />
                </div>
                <div>
                  <label className="label">Телефон</label>
                  <input {...editForm.register('adminPhone')} className="input" />
                </div>
                <div>
                  <label className="label">Янги парол (ихтиёрий)</label>
                  <div className="relative">
                    <input {...editForm.register('adminPassword')} type={showPass ? 'text' : 'password'}
                      className="input pr-10"
                      placeholder="Ўзгартирмаслик учун бўш қолдиринг" />
                    <button type="button" onClick={() => setShowPass(p => !p)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                      {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {showTopup && (
        <Modal
          isOpen={!!showTopup}
          onClose={() => setShowTopup(null)}
          title={`Баланс тўлдириш: ${showTopup.name}`}
          footer={<>
            <Button variant="secondary" onClick={() => setShowTopup(null)}>Бекор</Button>
            <Button loading={topupMut.isPending} icon={<Wallet size={14} />}
              onClick={() => topupMut.mutate({ id: showTopup._id, amount: topupAmount, description: topupNote })}>
              Тўлдириш
            </Button>
          </>}
        >
          <div className="space-y-4">
            <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 flex items-center gap-3">
              <Wallet size={18} className="text-blue-600 shrink-0" />
              <div>
                <p className="text-xs text-blue-700 font-medium">Жорий баланс</p>
                <p className="text-lg font-extrabold text-blue-900">{formatCurrency(showTopup.balance || 0)}</p>
              </div>
            </div>
            <div>
              <label className="label">Сумма (сўм) *</label>
              <input type="number" min="0" value={topupAmount} onChange={e => setTopupAmount(e.target.value)}
                className="input" placeholder="1 000 000" />
            </div>
            <div>
              <label className="label">Изоҳ</label>
              <input type="text" value={topupNote} onChange={e => setTopupNote(e.target.value)}
                className="input" placeholder="Тўлов учун изоҳ..." />
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function PromoTab() {
  const qc = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [expandedPromo, setExpandedPromo] = useState(null);
  const [selectedScope, setSelectedScope] = useState('all');
  const { register, handleSubmit, reset, watch, setValue, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(promoSchema),
    defaultValues: { type: 'days', maxUses: 1, scope: 'all' },
  });
  const watchScope = watch('scope');

  const { data: promosData, isLoading } = useQuery({
    queryKey: ['sa-promos'],
    queryFn: () => api.get('/super-admin/promo-codes?limit=100'),
    select: r => r.data,
  });

  const { data: tenantsData } = useQuery({
    queryKey: ['sa-tenants-list'],
    queryFn: () => api.get('/super-admin/tenants?limit=200'),
    select: r => r.data,
    enabled: showCreate,
  });
  const tenantsList = Array.isArray(tenantsData) ? tenantsData : (tenantsData?.data || []);

  const createMut = useMutation({
    mutationFn: d => api.post('/super-admin/promo-codes', d),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sa-promos'] });
      qc.invalidateQueries({ queryKey: ['sa-stats'] });
      setShowCreate(false); reset();
      toast.success('Промо-код муваффақиятли яратилди!');
    },
    onError: e => toast.error(e.message || 'Хатолик юз берди'),
  });

  const deleteMut = useMutation({
    mutationFn: id => api.delete(`/super-admin/promo-codes/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sa-promos'] }); toast.success('Промо-код ўчирилди'); },
  });

  const toggleMut = useMutation({
    mutationFn: ({ id, isActive }) => api.put(`/super-admin/promo-codes/${id}`, { isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['sa-promos'] }),
  });

  const promos = Array.isArray(promosData) ? promosData : (promosData?.data || []);

  const typeLabel = { percent: '% Чегирма', fixed: 'Баланс (сўм)', days: 'Кунлар узайтириш' };
  const typeColor = { percent: '#8B5CF6', fixed: '#10B981', days: '#3B82F6' };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-slate-500">{promos.length} та промо-код</p>
        <Button icon={<Plus size={14} />} onClick={() => setShowCreate(true)}>Янги промо-код</Button>
      </div>

      {isLoading ? <PageSkeleton filters body="table" rows={6} cols={8} /> : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {promos.map(p => {
            const expired = p.validUntil && new Date(p.validUntil) < new Date();
            return (
              <div key={p._id}
                className={`bg-white rounded-2xl border shadow-sm p-5 transition-all
                  ${!p.isActive || expired ? 'opacity-60 border-slate-200' : 'border-slate-100 hover:shadow-md'}`}>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center"
                      style={{ backgroundColor: typeColor[p.type] + '18' }}>
                      <Gift size={16} style={{ color: typeColor[p.type] }} />
                    </div>
                    <div>
                      <p className="font-extrabold text-slate-900 tracking-wider font-mono">{p.code}</p>
                      <p className="text-[11px] text-slate-400">{typeLabel[p.type]}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button"
                      onClick={() => toggleMut.mutate({ id: p._id, isActive: !p.isActive })}
                      className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 transition-colors"
                      title={p.isActive ? 'Ўчириш' : 'Фаоллаштириш'}>
                      {p.isActive
                        ? <ToggleRight size={16} className="text-emerald-500" />
                        : <ToggleLeft size={16} />}
                    </button>
                    <button type="button" onClick={() => deleteMut.mutate(p._id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-500 transition-colors"
                      title="Ўчириш">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500">Қиймат</span>
                    <span className="font-bold text-sm" style={{ color: typeColor[p.type] }}>
                      {p.type === 'percent' ? `${p.value}%`
                        : p.type === 'fixed' ? formatCurrency(p.value)
                        : `${p.value} кун`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500">Ишлатилган</span>
                    <span className="text-xs font-medium text-slate-700">{p.usedCount} / {p.maxUses}</span>
                  </div>
                  {p.validUntil && (
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-500">Амал муддати</span>
                      <span className={`text-xs font-medium ${expired ? 'text-red-500' : 'text-slate-700'}`}>
                        {formatDate(p.validUntil)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500">Диапазон</span>
                    {p.scope === 'tenant' && p.tenantId ? (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                        {p.tenantId?.name || 'Муайян компания'}
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                        Барча компания
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-3 h-1.5 rounded-full bg-slate-100">
                  <div className="h-1.5 rounded-full transition-all"
                    style={{ width: `${Math.min(100, (p.usedCount / p.maxUses) * 100)}%`, backgroundColor: typeColor[p.type] }} />
                </div>

                {p.description && <p className="mt-2 text-xs text-slate-400 italic">{p.description}</p>}

                {p.usedBy?.length > 0 && (
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() => setExpandedPromo(expandedPromo === p._id ? null : p._id)}
                      className="w-full flex items-center justify-between text-xs text-slate-500 hover:text-slate-700 py-1.5 border-t border-slate-100 pt-2 transition-colors"
                    >
                      <span className="font-semibold">Фойдаланиш тарихи ({p.usedBy.length} та)</span>
                      {expandedPromo === p._id ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </button>

                    {expandedPromo === p._id && (
                      <div className="mt-2 space-y-2 max-h-52 overflow-y-auto pr-0.5">
                        {p.usedBy.map((u, idx) => (
                          <div key={idx} className="rounded-xl bg-slate-50 border border-slate-100 p-2.5 text-xs space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="text-slate-400">{formatDate(u.usedAt)}</span>
                              {u.appliedByRole && (
                                <span className="px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-600 font-semibold text-[10px]">
                                  {u.appliedByRole}
                                </span>
                              )}
                            </div>
                            {u.apartmentNumber && (
                              <div className="flex items-center gap-1.5 text-slate-700 font-semibold">
                                <Home size={11} className="text-slate-400 shrink-0" />
                                Кв. №{u.apartmentNumber}
                              </div>
                            )}
                            {u.clientName && (
                              <div className="flex items-center gap-1.5 text-slate-600">
                                <UserRound size={11} className="text-slate-400 shrink-0" />
                                {u.clientName}
                              </div>
                            )}
                            {u.appliedByName && (
                              <div className="flex items-center gap-1.5 text-slate-500">
                                <Tag size={11} className="text-slate-400 shrink-0" />
                                Қўллаган: {u.appliedByName}
                              </div>
                            )}
                            {u.discountAmount > 0 && (
                              <div className="flex items-center justify-between pt-1 border-t border-slate-200">
                                <span className="text-slate-400">Чегирма</span>
                                <span className="font-bold text-emerald-600">-{formatCurrency(u.discountAmount)}</span>
                              </div>
                            )}
                            {u.originalPrice > 0 && (
                              <div className="flex items-center justify-between">
                                <span className="text-slate-400">Асосий нарх</span>
                                <span className="text-slate-500">{formatCurrency(u.originalPrice)}</span>
                              </div>
                            )}
                            {u.tenantName && (
                              <div className="text-[10px] text-slate-400 border-t border-slate-100 pt-1">Tenant: {u.tenantName}</div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {!promos.length && (
            <div className="col-span-3 py-16 text-center text-slate-400">
              <Gift size={40} className="mx-auto mb-3 opacity-30" />
              <p className="text-sm font-medium">Промо-кодлар мавжуд эмас</p>
            </div>
          )}
        </div>
      )}

      <Modal
        isOpen={showCreate}
        onClose={() => { setShowCreate(false); reset(); }}
        title="Янги промо-код яратиш"
        footer={<>
          <Button variant="secondary" onClick={() => setShowCreate(false)}>Бекор</Button>
          <Button loading={isSubmitting} onClick={handleSubmit(d => createMut.mutate(d))}>Яратиш</Button>
        </>}
      >
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="label">Код *</label>
            <input {...register('code')}
              className={`input uppercase font-mono tracking-widest ${errors.code ? 'border-red-400' : ''}`}
              placeholder="SUMMER2026" />
            {errors.code && <p className="form-error">{errors.code.message}</p>}
          </div>
          <div>
            <label className="label">Тури *</label>
            <select {...register('type')} className="input">
              <option value="days">Кунлар узайтириш</option>
              <option value="fixed">Баланс қўшиш (сўм)</option>
              <option value="percent">Фоиз чегирма</option>
            </select>
          </div>
          <div>
            <label className="label">Қиймат *</label>
            <input {...register('value')} type="number" min="0" step="any"
              className={`input ${errors.value ? 'border-red-400' : ''}`} placeholder="30" />
            {errors.value && <p className="form-error">{errors.value.message}</p>}
          </div>
          <div>
            <label className="label">Максимал фойдаланиш</label>
            <input {...register('maxUses')} type="number" min="1" className="input" placeholder="1" />
          </div>
          <div>
            <label className="label">Амал қилиш муддати</label>
            <input {...register('validUntil')} type="date" className="input" />
          </div>
          <div className="col-span-2">
            <label className="label">Изоҳ</label>
            <input {...register('description')} className="input" placeholder="Промо-код ҳақида изоҳ..." />
          </div>

          <div className="col-span-2">
            <label className="label">Қўлланиш доираси</label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { value: 'all',    label: 'Барча компания', desc: 'Ҳамма tenant ишлата олади' },
                { value: 'tenant', label: 'Муайян компания', desc: 'Фақат танланган tenant' },
              ].map(opt => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setValue('scope', opt.value)}
                  className={`rounded-xl px-3 py-3 text-left border transition-all ${
                    watchScope === opt.value
                      ? 'border-blue-500 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <p className="text-sm font-semibold">{opt.label}</p>
                  <p className="text-[11px] opacity-70">{opt.desc}</p>
                </button>
              ))}
            </div>
          </div>

          {watchScope === 'tenant' && (
            <div className="col-span-2">
              <label className="label">Компания танланг *</label>
              <select {...register('tenantId')} className="input">
                <option value="">— Танланг —</option>
                {tenantsList.map(t => (
                  <option key={t._id} value={t._id}>{t.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

const TABS = [
  { id: 'stats',  label: 'Статистика',   icon: BarChart3 },
  { id: 'admins', label: 'Админлар',     icon: Users     },
  { id: 'promos', label: 'Промо-кодлар', icon: Gift      },
];

export default function SuperAdmin() {
  const [tab, setTab] = useState('stats');

  return (
    <PageWrapper
      title="Супер Админ Панели"
      subtitle="Компаниялар ва обуналарни бошқариш">
      <div className="flex items-center gap-1 mb-6 bg-slate-100 p-1 rounded-xl w-fit">
        {TABS.map(t => {
          const Icon = t.icon;
          return (
            <button key={t.id} type="button" onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200
                ${tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-800'}`}>
              <Icon size={15} />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'stats'  && <StatsTab />}
      {tab === 'admins' && <AdminsTab />}
      {tab === 'promos' && <PromoTab />}
    </PageWrapper>
  );
}
