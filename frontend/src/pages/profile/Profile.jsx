import { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import {
  User, Shield, CreditCard, History,
  Upload, Clock, CheckCircle, XCircle,
  Wallet, Gift, Zap, AlertTriangle, Eye, EyeOff,
  Tag, Home, UserRound, BadgeCheck, Building2, ImageOff,
} from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { ModuleBadges } from '../../components/common/ModuleBadges';
import { useAuthStore } from '../../store/authStore';
import { formatCurrency, formatDate, formatDateTime, getInitials, roleConfig } from '../../utils/format';

const PLAN_CFG = {
  trial:        { label: 'Синов тарифи',    color: '#92400E', bg: '#FEF3C7', icon: Clock   },
  starter:      { label: 'Starter',          color: '#1E40AF', bg: '#DBEAFE', icon: Zap     },
  warehouse_pro:{ label: 'Ombor',            color: '#065F46', bg: '#D1FAE5', icon: Zap     },
  professional: { label: 'Professional',     color: '#5B21B6', bg: '#EDE9FE', icon: Shield  },
  sales_pro:    { label: 'Sales & HR',       color: '#9A3412', bg: '#FFEDD5', icon: Shield  },
  enterprise:   { label: 'Enterprise',       color: '#065F46', bg: '#D1FAE5', icon: CheckCircle },
};
const TYPE_LABELS = { balance_topup: 'Баланс тўлдириш', promo_used: 'Промо-код', days: 'Кунлар', fixed: 'Баланс', percent: 'Чегирма' };

const profileSchema = z.object({
  firstName: z.string().min(2, 'Камида 2 та белги'),
  lastName:  z.string().min(2, 'Камида 2 та белги'),
  phone:     z.string().optional(),
});

const pwdSchema = z.object({
  currentPassword: z.string().min(1, 'Жорий паролни киритинг'),
  newPassword:     z.string().min(6, 'Камида 6 та белги'),
  confirmPassword: z.string().min(1, 'Тасдиқланг'),
}).refine(d => d.newPassword === d.confirmPassword, {
  message: 'Паролlar мос эмас', path: ['confirmPassword'],
});

function daysLeft(sub) {
  if (!sub) return null;
  const end = sub.plan === 'trial' ? sub.trialEndsAt : sub.currentPeriodEnd;
  if (!end) return null;
  return Math.ceil((new Date(end) - new Date()) / (1000 * 60 * 60 * 24));
}

function endDate(sub) {
  if (!sub) return null;
  return sub.plan === 'trial' ? sub.trialEndsAt : sub.currentPeriodEnd;
}

function AvatarUploader({ value, onChange, initials }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);

  const handleFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('folder', 'avatars');
    setBusy(true);
    try {
      const res = await api.post('/storage/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      onChange(res.data?.url || '');
      toast.success('Расм юкланди');
    } catch { toast.error('Расм юкланмади'); }
    finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative group">
        <div className="w-24 h-24 rounded-full overflow-hidden border-4 border-white shadow-lg">
          {value
            ? <img src={value} alt="аватар" className="w-full h-full object-cover" />
            : <div className="w-full h-full bg-linear-to-br from-blue-500 to-blue-700 flex items-center justify-center">
                <span className="text-white text-2xl font-bold">{initials}</span>
              </div>
          }
        </div>
        <button type="button" onClick={() => ref.current?.click()} disabled={busy}
          className="absolute inset-0 rounded-full bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1 text-white text-xs font-medium">
          {busy
            ? <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            : <><Upload size={14} /><span>Ўзгартириш</span></>
          }
        </button>
        <input ref={ref} type="file" accept="image/*" className="hidden" onChange={handleFile} />
      </div>
      {value && (
        <button type="button" onClick={() => onChange('')}
          className="text-xs text-slate-400 hover:text-red-500 transition-colors">
          Расмни олиб ташлаш
        </button>
      )}
    </div>
  );
}

function CompanyLogoUploader({ tenant, onLogoUpdated }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const { updateTenant } = useAuthStore();

  const handleFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const allowed = ['image/png', 'image/jpeg', 'image/jpg'];
    if (!allowed.includes(file.type)) {
      toast.error('Фақат PNG ва JPG форматлари рухсат этилади');
      e.target.value = '';
      return;
    }

    const fd = new FormData();
    fd.append('file', file);
    fd.append('folder', 'logos');
    setBusy(true);
    try {
      const res = await api.post('/storage/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      const url = res.data?.url || '';
      await api.put('/tenants/profile', { logo: url });
      updateTenant({ ...tenant, logo: url });
      onLogoUpdated(url);
      toast.success('Логотип сақланди!');
    } catch { toast.error('Юклашда хатолик юз берди'); }
    finally { setBusy(false); e.target.value = ''; }
  };

  const handleRemove = async () => {
    try {
      await api.put('/tenants/profile', { logo: '' });
      updateTenant({ ...tenant, logo: '' });
      onLogoUpdated('');
      toast.success('Логотип ўчирилди');
    } catch { toast.error('Хатолик'); }
  };

  const logoUrl = tenant?.logo || '';

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
      <div className="flex items-center gap-2 mb-5">
        <Building2 size={16} className="text-slate-500" />
        <h3 className="text-sm font-semibold text-slate-700">Компания логотипи</h3>
      </div>

      <div className="flex items-center gap-6">
        <div className="flex flex-col items-center gap-2">
          <div className="w-9 h-9 rounded-xl overflow-hidden border-2 border-dashed border-slate-200 flex items-center justify-center bg-slate-50 shrink-0">
            {logoUrl
              ? <img src={logoUrl} alt="logo" className="w-full h-full object-contain" />
              : <ImageOff size={16} className="text-slate-300" />
            }
          </div>
          <span className="text-[10px] text-slate-400 font-medium">36 × 36 px</span>
        </div>

        <div className="flex-1">
          <p className="text-xs text-slate-500 mb-3 leading-relaxed">
            Логотип сайдбарда кўрсатилади. Фақат <span className="font-semibold text-slate-700">PNG</span> ва{' '}
            <span className="font-semibold text-slate-700">JPG</span> форматлари рухсат этилади.
            Тавсия этилган ўлчам: <span className="font-semibold text-slate-700">36 × 36 px</span>.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => ref.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
            >
              {busy
                ? <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                : <Upload size={13} />
              }
              {logoUrl ? 'Алмаштириш' : 'Логотип юклаш'}
            </button>
            {logoUrl && (
              <button
                type="button"
                onClick={handleRemove}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 text-xs font-semibold transition-colors"
              >
                <XCircle size={12} /> Ўчириш
              </button>
            )}
          </div>
          <input ref={ref} type="file" accept=".png,.jpg,.jpeg" className="hidden" onChange={handleFile} />
        </div>
      </div>
    </div>
  );
}

function ProfileTab({ user, onUpdated }) {
  const { updateUser, tenant } = useAuthStore();
  const isAdmin = ['admin', 'super_admin'].includes(user?.role);
  const [avatar, setAvatar] = useState(user?.avatar || '');
  const [, setLogoVersion] = useState(0);

  const handleAvatarChange = (url) => {
    setAvatar(url);
    updateUser({ ...user, avatar: url });
  };

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { firstName: user?.firstName || '', lastName: user?.lastName || '', phone: user?.phone || '' },
  });

  const saveMut = useMutation({
    mutationFn: d => api.put('/users/me/profile', d),
    onSuccess: (res) => { onUpdated(res.data); toast.success('Профил сақланди!'); },
    onError: e => toast.error(e.message || 'Хатолик'),
  });

  const onSubmit = handleSubmit(d => saveMut.mutate({ ...d, avatar }));

  return (
    <div className="max-w-lg space-y-6">
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 flex flex-col items-center gap-3">
        <AvatarUploader
          value={avatar}
          onChange={handleAvatarChange}
          initials={getInitials(user?.firstName, user?.lastName)}
        />
        <div className="text-center">
          <p className="font-bold text-slate-900 text-base">{user?.firstName} {user?.lastName}</p>
          <p className="text-sm text-slate-400">{user?.email}</p>
          <span className="inline-block mt-1 text-[11px] font-semibold bg-blue-50 text-blue-700 px-2.5 py-0.5 rounded-full">
            {roleConfig[user?.role] || user?.role}
          </span>
        </div>
      </div>

      {isAdmin && (
        <CompanyLogoUploader
          tenant={tenant}
          onLogoUpdated={() => setLogoVersion(v => v + 1)}
        />
      )}

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
        <h3 className="text-sm font-semibold text-slate-700 mb-4">Шахсий маълумотлар</h3>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Исм *</label>
              <input {...register('firstName')} className={`input ${errors.firstName ? 'border-red-400' : ''}`} />
              {errors.firstName && <p className="form-error">{errors.firstName.message}</p>}
            </div>
            <div>
              <label className="label">Фамилия *</label>
              <input {...register('lastName')} className={`input ${errors.lastName ? 'border-red-400' : ''}`} />
              {errors.lastName && <p className="form-error">{errors.lastName.message}</p>}
            </div>
          </div>
          <div>
            <label className="label">Телефон</label>
            <input {...register('phone')} className="input" placeholder="+998901234567" />
          </div>
          <div>
            <label className="label">Электрон почта</label>
            <input value={user?.email || ''} disabled className="input bg-slate-50 text-slate-400 cursor-not-allowed" />
            <p className="text-[11px] text-slate-400 mt-1">Электрон почтани ўзгартириш учун администратор билан боғланинг</p>
          </div>
          <Button loading={isSubmitting || saveMut.isPending} onClick={onSubmit}>
            Сақлаш
          </Button>
        </div>
      </div>
    </div>
  );
}

function SecurityTab() {
  const [show, setShow] = useState({ cur: false, nw: false, cn: false });
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(pwdSchema) });

  const onSubmit = handleSubmit(async d => {
    await toast.promise(
      api.put('/users/change-password', { currentPassword: d.currentPassword, newPassword: d.newPassword }),
      { loading: 'Сақланмоқда...', success: 'Парол ўзгартирилди!', error: e => e?.message || 'Хатолик' },
    );
    reset();
  });

  const field = (name, key, label, ph) => (
    <div>
      <label className="label">{label}</label>
      <div className="relative">
        <input {...register(name)} type={show[key] ? 'text' : 'password'}
          className={`input pr-10 ${errors[name] ? 'border-red-400' : ''}`} placeholder={ph} />
        <button type="button" onClick={() => setShow(s => ({ ...s, [key]: !s[key] }))}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
          {show[key] ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
      </div>
      {errors[name] && <p className="form-error">{errors[name].message}</p>}
    </div>
  );

  return (
    <div className="max-w-md">
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
        <h3 className="text-sm font-semibold text-slate-700 mb-5">Паролни ўзгартириш</h3>
        <div className="space-y-4">
          {field('currentPassword', 'cur', 'Жорий парол *', '••••••••')}
          {field('newPassword',     'nw',  'Янги парол *',    '••••••••')}
          {field('confirmPassword', 'cn',  'Тасдиқлаш *',    '••••••••')}
          <Button loading={isSubmitting} onClick={onSubmit}>Паролни ўзгартириш</Button>
        </div>
      </div>
    </div>
  );
}

function SubscriptionTab() {
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({
    queryKey: ['my-billing'],
    queryFn: () => api.get('/tenants/my-billing'),
    select: r => r.data,
  });

  if (isLoading) return <div className="py-8 text-center text-slate-400">Юкланмоқда...</div>;

  const sub    = data?.subscription;
  const days   = daysLeft(sub);
  const end    = endDate(sub);
  const plan   = sub?.plan || 'trial';
  const cfg    = PLAN_CFG[plan] || PLAN_CFG.trial;
  const Icon   = cfg.icon;
  const expired = days !== null && days <= 0;

  const pct = days !== null ? Math.max(0, Math.min(100, (days / 365) * 100)) : 0;
  const barColor = expired ? '#EF4444' : days <= 7 ? '#F97316' : days <= 30 ? '#F59E0B' : '#10B981';

  return (
    <div className="max-w-lg space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl flex items-center justify-center" style={{ backgroundColor: cfg.bg }}>
              <Icon size={22} style={{ color: cfg.color }} />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Тариф режаси</p>
              <p className="text-xl font-extrabold mt-0.5" style={{ color: cfg.color }}>{cfg.label}</p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Модуллар</p>
            <p className="mt-0.5 text-sm font-bold text-slate-800">{(sub?.modules || []).length} та</p>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-slate-100">
          <ModuleBadges
            modules={sub?.modules}
            chipClassName="bg-slate-50 border-slate-200 text-slate-700"
          />
        </div>

        {end && (
          <div className="mt-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-600">Обуна муддати</span>
              <span className="text-xs font-bold" style={{ color: barColor }}>
                {expired ? 'Тугаган!' : `${days} кун қолди`}
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
              <div className="h-full rounded-full transition-all duration-700"
                style={{ width: `${pct}%`, backgroundColor: barColor }} />
            </div>
            <div className="flex items-center justify-between mt-1.5">
              <span className="text-[11px] text-slate-400">Бугун</span>
              <span className="text-[11px] text-slate-500 font-medium">{formatDate(end)} гача</span>
            </div>
          </div>
        )}
      </div>

      {(expired || (days !== null && days <= 30)) && (
        <div className={`rounded-2xl p-4 border flex items-center justify-between gap-4
          ${expired ? 'bg-red-50 border-red-200' : 'bg-amber-50 border-amber-200'}`}>
          <div className="flex items-center gap-3">
            <AlertTriangle size={18} className={expired ? 'text-red-500' : 'text-amber-500'} />
            <div>
              <p className={`text-sm font-semibold ${expired ? 'text-red-700' : 'text-amber-700'}`}>
                {expired ? 'Обуна муддати тугаган!' : `Обуна ${days} кунда тугайди`}
              </p>
              <p className={`text-xs mt-0.5 ${expired ? 'text-red-500' : 'text-amber-600'}`}>
                {expired ? 'Тизимдан фойдаланишни давом эттириш учун обунани янгиланг'
                         : 'Хизматни узлуксиз олиш учун ҳозироқ узайтиринг'}
              </p>
            </div>
          </div>
          <button onClick={() => navigate('/upgrade')}
            className={`shrink-0 flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold transition-all
              ${expired ? 'bg-red-500 hover:bg-red-600 text-white' : 'bg-amber-500 hover:bg-amber-600 text-white'}`}>
            <Zap size={14} /> Узайтириш
          </button>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center">
            <Wallet size={18} className="text-blue-600" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Шахсий баланс</p>
            <p className="text-2xl font-extrabold text-slate-900">{formatCurrency(data?.balance || 0)}</p>
          </div>
        </div>
        <p className="text-xs text-slate-400 mt-3">
          Баланс тўлдириш учун администратор (Super Admin) билан боғланинг
        </p>
      </div>
    </div>
  );
}

function HistoryTab() {
  const { data, isLoading } = useQuery({
    queryKey: ['my-billing'],
    queryFn: () => api.get('/tenants/my-billing'),
    select: r => r.data,
  });

  if (isLoading) return <div className="py-8 text-center text-slate-400">Юкланмоқда...</div>;

  const history    = data?.history || [];
  const usedPromos = data?.usedPromos || [];

  return (
    <div className="max-w-xl space-y-6">
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
          <Wallet size={16} className="text-blue-600" />
          <h3 className="text-sm font-semibold text-slate-700">Баланс тўлдириш тарихи</h3>
        </div>
        {history.filter(h => h.type === 'balance_topup').length === 0 ? (
          <div className="py-10 text-center text-slate-400">
            <Wallet size={32} className="mx-auto mb-2 opacity-20" />
            <p className="text-sm">Тарих йўқ</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-50">
            {history.filter(h => h.type === 'balance_topup').map(h => (
              <div key={h._id} className="flex items-center justify-between px-5 py-3.5 hover:bg-slate-50 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-emerald-50 flex items-center justify-center shrink-0">
                    <Wallet size={14} className="text-emerald-600" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-800">{h.title}</p>
                    {h.message && <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">{h.message}</p>}
                  </div>
                </div>
                <div className="text-right shrink-0 ml-3">
                  {h.data?.amount && (
                    <p className="text-sm font-bold text-emerald-600">+{formatCurrency(h.data.amount)}</p>
                  )}
                  <p className="text-[10px] text-slate-400 mt-0.5">{formatDateTime(h.createdAt)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Gift size={16} className="text-violet-500" />
            <h3 className="text-sm font-semibold text-slate-700">Ишлатилган промо-кодлар</h3>
          </div>
          {usedPromos.length > 0 && (
            <span className="text-xs font-semibold bg-violet-50 text-violet-600 border border-violet-200 px-2 py-0.5 rounded-full">
              {usedPromos.length} та
            </span>
          )}
        </div>
        {usedPromos.length === 0 ? (
          <div className="py-10 text-center text-slate-400">
            <Gift size={32} className="mx-auto mb-2 opacity-20" />
            <p className="text-sm">Промо-код ишлатилмаган</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {usedPromos.map((p, i) => {
              const isApartmentPromo = p.discountAmount > 0 || p.apartmentNumber;
              return (
                <div key={i} className="px-5 py-4 hover:bg-slate-50/60 transition-colors">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-violet-50 border border-violet-100 flex items-center justify-center shrink-0 mt-0.5">
                      <Tag size={15} className="text-violet-500" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center flex-wrap gap-2 mb-1">
                        <span className="font-extrabold text-slate-900 font-mono tracking-widest text-sm">{p.code}</span>
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                          isApartmentPromo
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-blue-50 text-blue-700 border-blue-200'
                        }`}>
                          {p.type === 'days'
                            ? `+${p.value} кун`
                            : p.type === 'fixed'
                            ? `+${formatCurrency(p.value)}`
                            : `${p.value}% чегирма`}
                        </span>
                      </div>

                      {p.description && (
                        <p className="text-[11px] text-slate-400 mb-2">{p.description}</p>
                      )}

                      {isApartmentPromo && (
                        <div className="bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5 space-y-1.5 mb-2">
                          {p.apartmentNumber && (
                            <div className="flex items-center gap-2 text-xs">
                              <Home size={12} className="text-slate-400 shrink-0" />
                              <span className="text-slate-500">Квартира:</span>
                              <span className="font-semibold text-slate-800">№{p.apartmentNumber}</span>
                            </div>
                          )}
                          {p.clientName && (
                            <div className="flex items-center gap-2 text-xs">
                              <UserRound size={12} className="text-slate-400 shrink-0" />
                              <span className="text-slate-500">Мижоз:</span>
                              <span className="font-semibold text-slate-800">{p.clientName}</span>
                            </div>
                          )}
                          {p.appliedByName && (
                            <div className="flex items-center gap-2 text-xs">
                              <BadgeCheck size={12} className="text-slate-400 shrink-0" />
                              <span className="text-slate-500">Қўллаган:</span>
                              <span className="font-semibold text-slate-700">{p.appliedByName}</span>
                              {p.appliedByRole && (
                                <span className="text-[10px] bg-blue-50 text-blue-600 border border-blue-100 px-1.5 py-0.5 rounded-full font-medium">
                                  {p.appliedByRole}
                                </span>
                              )}
                            </div>
                          )}
                          {p.discountAmount > 0 && (
                            <div className="flex items-center gap-2 text-xs border-t border-slate-200 pt-1.5 mt-1">
                              <span className="text-slate-500">Асосий нарх:</span>
                              <span className="text-slate-400 line-through">{formatCurrency(p.originalPrice)}</span>
                              <span className="ml-auto font-bold text-emerald-600">
                                -{formatCurrency(p.discountAmount)} тежалди
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      <p className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Clock size={10} />
                        {formatDateTime(p.usedAt)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

const TABS = [
  { id: 'profile',      label: 'Профил',    icon: User,        roles: null },
  { id: 'security',     label: 'Хавфсизлик', icon: Shield,      roles: null },
  { id: 'subscription', label: 'Обуна',      icon: CreditCard,  roles: ['admin', 'super_admin'] },
  { id: 'history',      label: 'Тарих',      icon: History,     roles: ['admin', 'super_admin'] },
];

export default function Profile() {
  const { user, updateUser } = useAuthStore();
  const qc = useQueryClient();
  const [tab, setTab] = useState('profile');

  const visibleTabs = TABS.filter(t => !t.roles || t.roles.includes(user?.role));

  const handleUpdated = (updatedUser) => {
    updateUser(updatedUser);
    qc.invalidateQueries({ queryKey: ['users'] });
  };

  return (
    <PageWrapper title="Профил созламалари" subtitle="Шахсий маълумотлар ва обуна">
      <div className="flex gap-6">
        <div className="w-48 shrink-0">
          <nav className="space-y-1">
            {visibleTabs.map(t => {
              const Icon = t.icon;
              return (
                <button key={t.id} type="button" onClick={() => setTab(t.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors
                    ${tab === t.id ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}>
                  <Icon size={16} />
                  {t.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex-1 min-w-0">
          {tab === 'profile'      && <ProfileTab user={user} onUpdated={handleUpdated} />}
          {tab === 'security'     && <SecurityTab />}
          {tab === 'subscription' && <SubscriptionTab />}
          {tab === 'history'      && <HistoryTab />}
        </div>
      </div>
    </PageWrapper>
  );
}
