import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { Building2, Bell, Lock, MessageSquare, CheckCircle2, FileText, Upload, Trash2, Download } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { ModuleBadges } from '../../components/common/ModuleBadges';
import { formatPlan } from '../../constants/plans';
import api from '../../api';

const TABS = [
  { id: 'company',       label: 'Компания',        icon: Building2,     roles: null },
  { id: 'notifications', label: 'Билдиришномалар',  icon: Bell,          roles: null },
  { id: 'security',      label: 'Хавфсизлик',       icon: Lock,          roles: null },
  { id: 'templates',     label: 'Шартнома шаблонлари', icon: FileText,    roles: ['admin', 'super_admin'] },
  { id: 'sms',           label: 'SMS Созламалари',  icon: MessageSquare, roles: ['super_admin'] },
];

const PAYMENT_TYPE_OPTIONS = [
  { id: 'cash',        label: 'Нақд' },
  { id: 'installment', label: 'Муддатли тўлов' },
  { id: 'mortgage',    label: 'Ипотека' },
  { id: 'mixed',       label: 'Аралаш' },
];

const COMMON_PLACEHOLDERS = [
  'client_name', 'client_name_upper', 'client_signature_name', 'client_locative',
  'client_phone', 'client_passport', 'client_passport_issued', 'client_passport_line',
  'client_pinfl', 'client_address', 'client_birth_date_cyr',
  'apartment_number', 'apartment_floor', 'apartment_rooms',
  'apartment_area', 'apartment_area_cyr', 'apartment_area_living_cyr', 'apartment_address',
  'project_name', 'project_address',
  'contract_number', 'contract_date', 'contract_date_cyr', 'contract_date_short', 'contract_place', 'today_cyr',
  'price', 'price_cyr', 'price_words', 'price_combined',
  'initial_payment', 'initial_payment_cyr', 'initial_payment_words',
  'remaining_amount', 'remaining_amount_cyr', 'remaining_amount_words',
  'monthly_payment', 'monthly_payment_cyr', 'monthly_payment_words', 'installment_months', 'installment_period_cyr',
  'payment_type_cyr', 'mixed_cash_cyr', 'mixed_mortgage_cyr',
  'manager_name',
];

const NOTIF_ITEMS = [
  { key: 'material_critical', label: 'Материал минимал захирадан пастга тушганда' },
  { key: 'payment_overdue',   label: 'Тўлов муддати ўтганда' },
  { key: 'material_request',  label: 'Материал заявкаси' },
  { key: 'warehouse',         label: 'Омбор операциялари' },
];

const pwdSchema = z.object({
  currentPassword: z.string().min(1, 'Жорий паролни киритинг'),
  newPassword:     z.string().min(6, 'Камида 6 та белги киритинг'),
  confirmPassword: z.string().min(1, 'Паролни тасдиқланг'),
}).refine(d => d.newPassword === d.confirmPassword, {
  message: 'Янги парол ва тасдиқ парол мос эмас',
  path: ['confirmPassword'],
});

function loadNotifPrefs(userId) {
  const defaults = {
    material_critical: true,
    payment_overdue: true,
    material_request: true,
    warehouse: true,
  };
  try {
    const raw = localStorage.getItem(`notif_${userId}`);
    if (raw) return { ...defaults, ...JSON.parse(raw) };
  } catch {}
  return defaults;
}

export default function Settings() {
  const { user, tenant, updateTenant } = useAuthStore();
  const isSuperAdmin = user?.role === 'super_admin';
  const isCompanyAdmin = user?.role === 'admin' || user?.role === 'super_admin';
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState('company');
  const [notifPrefs, setNotifPrefs] = useState(() => loadNotifPrefs(user?._id));
  const [allowStorekeeperPriceEdit, setAllowStorekeeperPriceEdit] = useState(
    () => Boolean(tenant?.settings?.allowStorekeeperPriceEdit),
  );

  useEffect(() => {
    setAllowStorekeeperPriceEdit(Boolean(tenant?.settings?.allowStorekeeperPriceEdit));
  }, [tenant?.settings?.allowStorekeeperPriceEdit]);

  const { data: smsConfig } = useQuery({
    queryKey: ['system-config'],
    queryFn: () => api.get('/system-config'),
    select: r => r.data,
    enabled: isSuperAdmin,
  });
  const [smsProvider, setSmsProvider] = useState(null);

  const priceEditMut = useMutation({
    mutationFn: (enabled) => api.put('/tenants/settings', { allowStorekeeperPriceEdit: enabled }),
    onSuccess: (res) => {
      const nextTenant = res?.data;
      if (nextTenant) updateTenant(nextTenant);
      setAllowStorekeeperPriceEdit(Boolean(nextTenant?.settings?.allowStorekeeperPriceEdit));
      qc.invalidateQueries({ queryKey: ['tenant-profile'] });
    },
  });

  const toggleStorekeeperPriceEdit = async () => {
    const next = !allowStorekeeperPriceEdit;
    setAllowStorekeeperPriceEdit(next);
    try {
      await toast.promise(
        priceEditMut.mutateAsync(next),
        {
          loading: 'Сақланмоқда...',
          success: next
            ? 'Омборчиларга нарх ўзгартириш ёқилди'
            : 'Омборчиларга нарх ўзгартириш ўчирилди',
          error: (e) => {
            setAllowStorekeeperPriceEdit(!next);
            return e?.message || 'Хато юз берди';
          },
        },
      );
    } catch {
      /* toast.promise already handled */
    }
  };

  const activeProvider = smsProvider ?? smsConfig?.smsProvider ?? 'eskiz';

  const smsMut = useMutation({
    mutationFn: (provider) => api.put('/system-config', { smsProvider: provider }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['system-config'] });
      setSmsProvider(null);
    },
  });

  const saveSmsConfig = async () => {
    await toast.promise(
      smsMut.mutateAsync(activeProvider),
      {
        loading: 'SMS провайдери ўзгартирилмоқда...',
        success: 'SMS провайдери сақланди!',
        error: e => e?.message || 'Хато юз берди',
      },
    );
  };

  const {
    register: regPwd,
    handleSubmit: handlePwd,
    reset: resetPwd,
    formState: { errors: pwdErrors, isSubmitting: pwdSubmitting },
  } = useForm({ resolver: zodResolver(pwdSchema) });

  const onChangePassword = handlePwd(async (data) => {
    await toast.promise(
      api.put('/users/change-password', {
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
      }),
      {
        loading: 'Парол ўзгартирилмоқда...',
        success: 'Парол муваффақиятли ўзгартирилди!',
        error:   e => e?.message || 'Хато юз берди',
      },
    );
    resetPwd();
  });

  const toggleNotif = (key) => {
    setNotifPrefs(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const saveNotifPrefs = async () => {
    await toast.promise(
      new Promise(resolve => {
        localStorage.setItem(`notif_${user?._id}`, JSON.stringify(notifPrefs));
        setTimeout(resolve, 300);
      }),
      {
        loading: 'Сақланмоқда...',
        success: 'Созламалар сақланди!',
        error:   'Хато юз берди',
      },
    );
  };

  return (
    <PageWrapper title="Созламалар" subtitle="Тизим ва профил созламалари">
      <div className="flex gap-6">
        <div className="w-52 flex-shrink-0">
          <nav className="space-y-1">
            {TABS.filter(t => !t.roles || t.roles.includes(user?.role)).map(t => (
              <button key={t.id} onClick={() => setActiveTab(t.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${activeTab === t.id ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}
              >
                <t.icon size={16} />
                {t.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="flex-1">

          {activeTab === 'company' && (
            <div className="card p-6 space-y-4">
              <h3 className="font-semibold text-slate-900 text-base mb-4">Компания маълумотлари</h3>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="label">Компания номи</label><input defaultValue={tenant?.name} disabled className="input bg-slate-50" /></div>
                <div><label className="label">Тариф режаси</label><input defaultValue={formatPlan(tenant?.subscription?.plan)} disabled className="input bg-slate-50" /></div>
                <div><label className="label">Email</label><input defaultValue={tenant?.email} disabled className="input bg-slate-50" /></div>
                <div><label className="label">Телефон</label><input defaultValue={tenant?.phone} disabled className="input bg-slate-50" /></div>
                <div className="col-span-2"><label className="label">Манзил</label><input defaultValue={tenant?.address} disabled className="input bg-slate-50" /></div>
              </div>
              <div className="pt-2 border-t border-slate-100">
                <h4 className="text-sm font-semibold text-slate-700 mb-3">Фаол модуллар</h4>
                <ModuleBadges modules={tenant?.subscription?.modules} />
              </div>
              {isCompanyAdmin && (
                <div className="pt-4 border-t border-slate-100">
                  <h4 className="text-sm font-semibold text-slate-700 mb-1">Омбор нарх рухсати</h4>
                  <p className="text-sm text-slate-500 mb-3">
                    Ёқилганда барча омборчилар материаллар, омбор кирим ва таъминотчи нархларини ўзгартира олади.
                    Ўчирилганда нархни фақат админ ва бухгалтер ўзгартиради.
                  </p>
                  <label className="flex items-center justify-between p-3.5 bg-slate-50 rounded-lg cursor-pointer hover:bg-slate-100 transition-colors select-none">
                    <span className="text-sm text-slate-700">Омборчиларга нарх ўзгартиришга рухсат</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={allowStorekeeperPriceEdit}
                      disabled={priceEditMut.isPending}
                      onClick={toggleStorekeeperPriceEdit}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none disabled:opacity-60 ${allowStorekeeperPriceEdit ? 'bg-blue-600' : 'bg-slate-300'}`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${allowStorekeeperPriceEdit ? 'translate-x-6' : 'translate-x-1'}`}
                      />
                    </button>
                  </label>
                </div>
              )}
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="card p-6">
              <h3 className="font-semibold text-slate-900 text-base mb-1">Билдиришнома созламалари</h3>
              <p className="text-sm text-slate-500 mb-4">Қайси воқеалар учун билдиришнома олишни танланг</p>
              <div className="space-y-3">
                {NOTIF_ITEMS.map(item => (
                  <label
                    key={item.key}
                    className="flex items-center justify-between p-3.5 bg-slate-50 rounded-lg cursor-pointer hover:bg-slate-100 transition-colors select-none"
                  >
                    <span className="text-sm text-slate-700">{item.label}</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={notifPrefs[item.key]}
                      onClick={() => toggleNotif(item.key)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${notifPrefs[item.key] ? 'bg-blue-600' : 'bg-slate-300'}`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${notifPrefs[item.key] ? 'translate-x-6' : 'translate-x-1'}`}
                      />
                    </button>
                  </label>
                ))}
              </div>
              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center gap-3">
                <Button onClick={saveNotifPrefs}>Сақлаш</Button>
                <p className="text-xs text-slate-400">
                  Фаол: {Object.values(notifPrefs).filter(Boolean).length} / {NOTIF_ITEMS.length}
                </p>
              </div>
            </div>
          )}

          {activeTab === 'security' && (
            <div className="card p-6">
              <h3 className="font-semibold text-slate-900 text-base mb-2">Парол ўзгартириш</h3>
              <p className="text-sm text-slate-500 mb-5">Хавфсизлик учун мунтазам паролингизни янгиланг</p>
              <form onSubmit={onChangePassword} className="space-y-4 max-w-sm">
                <div>
                  <label className="label">Жорий парол *</label>
                  <input
                    {...regPwd('currentPassword')}
                    type="password"
                    className={`input ${pwdErrors.currentPassword ? 'border-red-400' : ''}`}
                    placeholder="••••••••"
                  />
                  {pwdErrors.currentPassword && (
                    <p className="form-error">{pwdErrors.currentPassword.message}</p>
                  )}
                </div>
                <div>
                  <label className="label">Янги парол *</label>
                  <input
                    {...regPwd('newPassword')}
                    type="password"
                    className={`input ${pwdErrors.newPassword ? 'border-red-400' : ''}`}
                    placeholder="••••••••"
                  />
                  {pwdErrors.newPassword && (
                    <p className="form-error">{pwdErrors.newPassword.message}</p>
                  )}
                </div>
                <div>
                  <label className="label">Янги паролни тасдиқланг *</label>
                  <input
                    {...regPwd('confirmPassword')}
                    type="password"
                    className={`input ${pwdErrors.confirmPassword ? 'border-red-400' : ''}`}
                    placeholder="••••••••"
                  />
                  {pwdErrors.confirmPassword && (
                    <p className="form-error">{pwdErrors.confirmPassword.message}</p>
                  )}
                </div>
                <Button type="submit" loading={pwdSubmitting}>Паролни ўзгартириш</Button>
              </form>

              <div className="mt-6 pt-6 border-t border-slate-100">
                <h4 className="text-sm font-semibold text-slate-700 mb-1">Профиль маълумотлари</h4>
                <p className="text-sm text-slate-500 mb-1">
                  Фойдаланувчи: <strong>{user?.firstName} {user?.lastName}</strong> ({user?.email})
                </p>
                <p className="text-xs text-slate-400">Рол: <span className="font-medium text-slate-600">{user?.role}</span></p>
              </div>
            </div>
          )}

          {activeTab === 'templates' && (user?.role === 'admin' || isSuperAdmin) && (
            <ContractTemplatesPanel />
          )}

          {activeTab === 'sms' && isSuperAdmin && (
            <div className="card p-6 space-y-6">
              <div>
                <h3 className="font-semibold text-slate-900 text-base mb-1">SMS Провайдер</h3>
                <p className="text-sm text-slate-500">Тизим OTP ва билдиришномаларни қайси провайдер орқали юборишини танланг</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {[
                  { id: 'eskiz', name: 'Eskiz', desc: 'Ўзбекистон — notify.eskiz.uz', badge: 'Ишлашда', badgeColor: 'bg-emerald-50 text-emerald-700' },
                  { id: 'textup', name: 'Textup', desc: 'textup.uz — sms-api.textup.uz', badge: 'Янги', badgeColor: 'bg-blue-50 text-blue-700' },
                ].map(p => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSmsProvider(p.id)}
                    className={`relative text-left p-4 rounded-xl border-2 transition-all ${
                      activeProvider === p.id
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    {activeProvider === p.id && (
                      <CheckCircle2 size={16} className="absolute top-3 right-3 text-blue-600" />
                    )}
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-semibold text-slate-800 text-sm">{p.name}</span>
                      <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${p.badgeColor}`}>{p.badge}</span>
                    </div>
                    <p className="text-xs text-slate-500">{p.desc}</p>
                  </button>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-2">
                <p className="text-xs font-semibold text-slate-600 mb-2">Credentials (.env холати)</p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: 'Eskiz', configured: smsConfig?.eskizConfigured, vars: 'ESKIZ_EMAIL, ESKIZ_PASSWORD' },
                    { label: 'Textup', configured: smsConfig?.textupConfigured, vars: 'TEXTUP_EMAIL, TEXTUP_PASSWORD' },
                  ].map(p => (
                    <div key={p.label} className={`flex items-start gap-2.5 p-3 rounded-lg border ${p.configured ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50 border-slate-200'}`}>
                      <div className={`mt-0.5 w-2 h-2 rounded-full flex-shrink-0 ${p.configured ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                      <div>
                        <p className={`text-xs font-semibold ${p.configured ? 'text-emerald-800' : 'text-slate-500'}`}>
                          {p.label} — {p.configured ? 'Созланган' : 'Созланмаган'}
                        </p>
                        <p className="text-[10px] text-slate-400 font-mono mt-0.5">{p.vars}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-slate-400 pt-1">
                  Credentials серверда <code className="bg-slate-100 px-1 rounded">.env</code> файлида сақланади — API орқали кўрсатилмайди.
                </p>
              </div>

              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
                <p className="text-xs text-amber-800 font-medium mb-1">Хабар шаблони:</p>
                <p className="text-xs text-amber-700 font-mono">
                  XBuild ERP: Tasdiqlash kodingiz — <strong>XXXXXX</strong>. Kod 5 daqiqa davomida amal qiladi. Uni hech kimga bermang.
                </p>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center gap-3">
                <Button
                  loading={smsMut.isPending}
                  onClick={saveSmsConfig}
                  disabled={activeProvider === smsConfig?.smsProvider && smsProvider === null}
                >
                  Сақлаш
                </Button>
                {smsConfig?.smsProvider && (
                  <p className="text-xs text-slate-400">
                    Фаол: <span className="font-semibold text-slate-600">{smsConfig.smsProvider === 'textup' ? 'Textup.uz' : 'Eskiz.uz'}</span>
                  </p>
                )}
              </div>
            </div>
          )}

        </div>
      </div>
    </PageWrapper>
  );
}

function DiagnosticPanel() {
  const qc = useQueryClient();
  const { user } = useAuthStore();
  const isSuper = user?.role === 'super_admin';
  const [open, setOpen] = useState(false);

  const { data, isFetching, refetch } = useQuery({
    queryKey: ['contract-templates-diagnostic'],
    queryFn: () => api.get('/sales-department/contracts/_meta/diagnostic'),
    select: (r) => r?.data,
    enabled: open,
    staleTime: 0,
  });

  const makeAllGlobalMut = useMutation({
    mutationFn: () => api.post('/sales-department/contracts/_meta/make-all-global'),
    onSuccess: (r) => {
      toast.success(`${r?.data?.modified || 0} та шаблон глобал қилинди`);
      qc.invalidateQueries({ queryKey: ['contract-templates'] });
      qc.invalidateQueries({ queryKey: ['contract-templates-diagnostic'] });
      refetch();
    },
    onError: (e) => toast.error(e?.message || 'Хато'),
  });

  return (
    <div className="card p-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold text-slate-900 text-base">Диагностика</h3>
          <p className="text-sm text-slate-500">Шаблонларни кўриш муаммоларини текшириш учун</p>
        </div>
        <button
          onClick={() => setOpen((v) => !v)}
          className="px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800"
        >
          {open ? 'Ёпиш' : 'Очиш'}
        </button>
      </div>

      {open && (
        <div className="mt-5 space-y-4">
          {isFetching && !data ? (
            <p className="text-sm text-slate-400">Юкланмоқда…</p>
          ) : data ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                  <p className="text-[10px] uppercase tracking-wider text-blue-700 font-semibold">Сизнинг ролингиз</p>
                  <p className="text-sm font-bold text-blue-900 mt-1">{data.currentUser.role}</p>
                  <p className="text-[10px] text-blue-700 mt-0.5 truncate">{data.currentUser.email}</p>
                </div>
                <div className="p-3 rounded-xl bg-violet-50 border border-violet-200">
                  <p className="text-[10px] uppercase tracking-wider text-violet-700 font-semibold">Сизнинг тенант ID</p>
                  <p className="text-[11px] font-mono font-bold text-violet-900 mt-1 break-all">{data.currentUser.tenantId}</p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <p className="text-[10px] uppercase tracking-wider text-emerald-700 font-semibold">Сизга кўринадиган шаблонлар</p>
                  <p className="text-2xl font-bold text-emerald-900 mt-0.5">
                    {data.visibleCount} <span className="text-sm font-normal text-emerald-700">/ {data.totalCount}</span>
                  </p>
                </div>
              </div>

              {isSuper && data.templates.some(t => !t.isGlobal && t.tenantId !== data.currentUser.tenantId) && (
                <div className="p-3 rounded-xl bg-amber-50 border-2 border-amber-300 flex items-start justify-between gap-3">
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-amber-900">Бошқа тенантдаги шаблонлар топилди</p>
                    <p className="text-xs text-amber-700 mt-0.5">Барчасини "Глобал" қилиш — ҳамма компаниялар учун кўринади.</p>
                  </div>
                  <Button
                    loading={makeAllGlobalMut.isPending}
                    onClick={() => {
                      if (window.confirm('Барча шаблонларни глобал қилиш керакми?')) makeAllGlobalMut.mutate();
                    }}
                  >
                    Барчасини глобал қилиш
                  </Button>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-slate-500 border-b border-slate-200">
                      <th className="py-2 pr-3">Шаблон</th>
                      <th className="py-2 pr-3">Тенант (compания)</th>
                      <th className="py-2 pr-3">Юклаган</th>
                      <th className="py-2 pr-3">Глобал</th>
                      <th className="py-2 pr-3">Кўринади?</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.templates.map((t) => (
                      <tr key={t.id} className="border-b border-slate-100">
                        <td className="py-2 pr-3 font-medium text-slate-800">{t.name}</td>
                        <td className="py-2 pr-3">
                          <span className="text-slate-600">{t.tenantName}</span>
                          <br />
                          <code className="text-[10px] text-slate-400">{t.tenantId.slice(-8)}</code>
                        </td>
                        <td className="py-2 pr-3 text-slate-600">
                          {t.createdBy?.name || '—'}
                          {t.createdBy?.role && (
                            <span className="ml-1 text-[10px] text-slate-400">({t.createdBy.role})</span>
                          )}
                        </td>
                        <td className="py-2 pr-3">{t.isGlobal ? <span className="text-amber-700 font-semibold">✓</span> : '—'}</td>
                        <td className="py-2 pr-3">{t.visibleToCurrentUser ? <span className="text-emerald-700 font-bold">✓</span> : <span className="text-rose-600">✗</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="text-[11px] text-slate-400">
                "Кўринади?" — пропустит ли бэкенд этот шаблон в /templates для текущего пользователя.
                Если ✗ — нужен либо тот же тенант, либо isGlobal=true.
              </p>
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}

function ContractTemplatesPanel() {
  const qc = useQueryClient();
  const { user } = useAuthStore();
  const isSuper = user?.role === 'super_admin';

  const { data: templates = [], isLoading } = useQuery({
    queryKey: ['contract-templates'],
    queryFn: () => api.get('/sales-department/contracts/templates'),
    select: (r) => r?.data || [],
  });

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [paymentTypes, setPaymentTypes] = useState(['installment', 'mortgage', 'mixed']);
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [isGlobal, setIsGlobal] = useState(isSuper);

  const togglePT = (id) => {
    setPaymentTypes((prev) => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const upload = async () => {
    if (!file) return toast.error('Файлни танланг (.docx)');
    if (!paymentTypes.length) return toast.error('Камида битта тўлов турини белгиланг');
    const fd = new FormData();
    fd.append('file', file);
    fd.append('name', name || file.name.replace(/\.docx$/i, ''));
    fd.append('description', description);
    fd.append('paymentTypes', JSON.stringify(paymentTypes));
    fd.append('isGlobal', String(!!isGlobal));

    setUploading(true);
    try {
      await api.post('/sales-department/contracts/templates', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Шаблон юкланди');
      setName(''); setDescription(''); setFile(null);
      qc.invalidateQueries({ queryKey: ['contract-templates'] });
      const input = document.getElementById('tpl-file-input');
      if (input) input.value = '';
    } catch (e) {
      toast.error(e?.message || 'Юклашда хато');
    } finally {
      setUploading(false);
    }
  };

  const removeMut = useMutation({
    mutationFn: (id) => api.delete(`/sales-department/contracts/templates/${id}`),
    onSuccess: () => {
      toast.success('Шаблон ўчирилди');
      qc.invalidateQueries({ queryKey: ['contract-templates'] });
    },
    onError: (e) => toast.error(e?.message || 'Хато'),
  });

  const toggleActiveMut = useMutation({
    mutationFn: ({ id, isActive }) => api.put(`/sales-department/contracts/templates/${id}`, { isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['contract-templates'] }),
  });

  return (
    <div className="space-y-6">
      <div className="card p-6">
        <h3 className="font-semibold text-slate-900 text-base mb-1">Янги шаблон юклаш</h3>
        <p className="text-sm text-slate-500 mb-5">DOCX файлга placeholder'ларни <code className="bg-slate-100 px-1 rounded">{`{{field}}`}</code> кўринишида қўшинг. Шартнома яратилаётганда тизим уларни автоматик тўлдиради.</p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="label">Шаблон номи *</label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Масалан: Муддатли тўлов шартномаси"
            />
          </div>
          <div>
            <label className="label">DOCX файл *</label>
            <input
              id="tpl-file-input"
              type="file"
              accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="input file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:bg-blue-50 file:text-blue-700 file:font-medium"
            />
          </div>
          <div className="md:col-span-2">
            <label className="label">Қисқа изоҳ</label>
            <input
              className="input"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Қандай ҳолатларда қўлланилади"
            />
          </div>
          <div className="md:col-span-2">
            <label className="label">Қайси тўлов турлари учун</label>
            <div className="flex flex-wrap gap-2 mt-1">
              {PAYMENT_TYPE_OPTIONS.map((opt) => {
                const active = paymentTypes.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => togglePT(opt.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                      active
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-slate-600 border-slate-300 hover:border-slate-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
          {isSuper && (
            <div className="md:col-span-2">
              <label className="flex items-start gap-3 p-3 rounded-xl border border-amber-200 bg-amber-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isGlobal}
                  onChange={(e) => setIsGlobal(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-amber-600"
                />
                <div className="flex-1">
                  <p className="text-sm font-semibold text-amber-900">Глобал шаблон</p>
                  <p className="text-xs text-amber-700">
                    Барча тенантлар (компаниялар) учун кўринади. Super-admin сифатида тавсия этилади.
                  </p>
                </div>
              </label>
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center gap-3">
          <Button onClick={upload} loading={uploading}>
            <Upload size={14} className="mr-1.5" />Юклаш
          </Button>
          <p className="text-xs text-slate-400">Макс. 10 МБ, фақат .docx</p>
        </div>

        <div className="mt-5 pt-4 border-t border-slate-100">
          <p className="text-xs font-semibold text-slate-700 mb-1">Қўлланиладиган placeholder'лар</p>
          <p className="text-[11px] text-slate-500 mb-3">DOCX шаблонингизга қуйидаги ёзувларни жойлаштиринг — улар автоматик тўлдирилади. Босиш билан нусхалаш мумкин.</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {COMMON_PLACEHOLDERS.map((p) => {
              const tag = `{{${p}}}`;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(tag).then(
                      () => toast.success(`${tag} нусхаланди`),
                      () => toast.error('Нусхалашда хато'),
                    );
                  }}
                  className="text-[11px] bg-slate-50 border border-slate-200 hover:border-blue-400 hover:bg-blue-50 px-2 py-1 rounded font-mono text-left transition-colors"
                  title="Босинг: нусхалаш"
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <DiagnosticPanel />

      <div className="card p-6">
        <h3 className="font-semibold text-slate-900 text-base mb-4">Сақланган шаблонлар</h3>
        {isLoading ? (
          <p className="text-sm text-slate-400">Юкланмоқда...</p>
        ) : !templates.length ? (
          <p className="text-sm text-slate-400">Ҳозирча шаблонлар йўқ</p>
        ) : (
          <div className="space-y-2">
            {templates.map((t) => (
              <div
                key={t._id}
                className={`flex items-start gap-3 p-3.5 rounded-xl border transition-colors ${
                  t.isActive ? 'bg-white border-slate-200' : 'bg-slate-50 border-slate-200 opacity-60'
                }`}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-slate-800 text-sm">{t.name}</p>
                    {t.isGlobal && <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded-full">ГЛОБАЛ</span>}
                    {!t.isActive && <span className="text-[10px] font-medium bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded-full">Нофаол</span>}
                  </div>
                  {t.description && <p className="text-xs text-slate-500 mt-0.5">{t.description}</p>}
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {(t.paymentTypes || []).map((pt) => (
                      <span key={pt} className="text-[10px] font-medium bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded-full">
                        {PAYMENT_TYPE_OPTIONS.find(x => x.id === pt)?.label || pt}
                      </span>
                    ))}
                  </div>
                  {(t.placeholders || []).length > 0 && (
                    <p className="text-[10px] text-slate-400 mt-1.5 truncate">
                      {t.placeholders.length} placeholder: {t.placeholders.slice(0, 6).map(p => `{{${p}}}`).join(', ')}{t.placeholders.length > 6 ? '…' : ''}
                    </p>
                  )}
                  {t.createdBy && (
                    <p className="text-[10px] text-slate-400 mt-1">
                      Юклаган: <span className="font-medium text-slate-600">
                        {`${t.createdBy.firstName || ''} ${t.createdBy.lastName || ''}`.trim()}
                      </span>
                      {t.createdBy.role && <span className="ml-1 px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500">{t.createdBy.role}</span>}
                      {t.createdAt && ` • ${new Date(t.createdAt).toLocaleDateString('uz-UZ')}`}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {t.fileUrl && (
                    <a
                      href={t.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="DOCX-ни кўриш"
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                    >
                      <Download size={14} />
                    </a>
                  )}
                  <button
                    onClick={() => toggleActiveMut.mutate({ id: t._id, isActive: !t.isActive })}
                    className={`p-1.5 rounded-lg border ${t.isActive ? 'border-amber-200 text-amber-600 hover:bg-amber-50' : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'}`}
                    title={t.isActive ? 'Нофаол қилиш' : 'Фаоллаштириш'}
                  >
                    <CheckCircle2 size={14} />
                  </button>
                  <button
                    onClick={() => {
                      if (window.confirm(`"${t.name}" шаблонини ўчиришни тасдиқлайсизми?`)) {
                        removeMut.mutate(t._id);
                      }
                    }}
                    className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                    title="Ўчириш"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
