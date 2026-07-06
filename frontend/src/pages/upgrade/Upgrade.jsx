import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Building2, Check, Clock, Shield, Star, Users, Zap, Wallet } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import api from '../../api';
import { useAuthStore } from '../../store/authStore';

const PLANS = [
  {
    key: 'starter',
    name: 'Starter',
    price: '299 000',
    period: "so'm/oy",
    badge: '',
    icon: Zap,
    color: 'from-slate-500 to-slate-700',
    modules: ['construction', 'warehouse'],
    limits: { projects: 3, users: 10, warehouses: 2, skus: 500 },
    features: ['3 ta loyiha', '10 ta foydalanuvchi', '2 ta ombor', '500 SKU', 'Qurilish moduli', 'Ombor moduli'],
  },
  {
    key: 'professional',
    name: 'Professional',
    price: '699 000',
    period: "so'm/oy",
    badge: 'Mashhur',
    icon: Shield,
    color: 'from-blue-600 to-blue-800',
    modules: ['construction', 'warehouse', 'crm', 'finance'],
    limits: { projects: 20, users: 50, warehouses: 10, skus: 5000 },
    features: ['20 ta loyiha', '50 ta foydalanuvchi', '10 ta ombor', '5 000 SKU', 'CRM va savdo', 'Moliya moduli', "Email qo'llab-quvvatlash"],
  },
  {
    key: 'sales_pro',
    name: 'Sales & HR',
    price: '499 000',
    period: "so'm/oy",
    badge: 'Yangi',
    icon: Users,
    color: 'from-orange-500 to-red-600',
    modules: ['sales_department', 'cash', 'hrm'],
    limits: { projects: 20, users: 30, warehouses: 0, skus: 0 },
    features: ['20 ta loyiha', '30 ta foydalanuvchi', 'Сотув бўлими (Sales)', 'Kassa va Moliya', 'HRM va Oylik maosh', "Qurilishsiz toza CRM"],
  },
  {
    key: 'enterprise',
    name: 'Enterprise',
    price: '1 499 000',
    period: "so'm/oy",
    badge: "To'liq",
    icon: Star,
    color: 'from-indigo-600 to-blue-700',
    modules: ['construction', 'warehouse', 'crm', 'finance', 'equipment', 'hrm', 'ai', 'cash', 'sales_department'],
    limits: { projects: 9999, users: 9999, warehouses: 9999, skus: 9999 },
    features: [
      'Cheksiz loyiha',
      'Cheksiz foydalanuvchi',
      'Barcha modullar',
      'HRM moduli',
      'Kassa & Moliya moduli',
      'AI yordamchi',
      'Texnika moduli',
      "Ustuvor qo'llab-quvvatlash",
      'API integratsiya',
    ],
  },
];

const ADDONS = [
  {
    key: 'hrm',
    name: 'HRM moduli',
    description: "Kadrlar, davomat, maosh va rekruting bo'limlari.",
    includedIn: ['enterprise'],
    icon: Users,
  },
  {
    key: 'cash',
    name: 'Kassa & Moliya moduli',
    description: "Kassa, to'lov jadvali, qarzdorlar va valyuta kurslari.",
    includedIn: ['enterprise'],
    icon: Wallet,
  },
];

function getStatus(sub, isTrialExpired) {
  const isSuspended = sub?.status === 'suspended' || sub?.status === 'cancelled';
  const isExpiredPaid =
    sub && sub.plan !== 'trial' && sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) < new Date();

  if (isSuspended) return 'suspended';
  if (isExpiredPaid) return 'expired_paid';
  if (isTrialExpired) return 'expired_trial';
  return 'normal';
}

export default function Upgrade() {
  const navigate = useNavigate();
  const { tenant, updateTenantSubscription } = useAuthStore();
  const isTrialExpired = useAuthStore(s => s.isTrialExpired());
  const home = useAuthStore(s => s.getDefaultHomePath());
  const sub = tenant?.subscription;
  const currentPlan = sub?.plan;

  const [selectedPlan, setSelectedPlan] = useState('professional');
  const [selectedAddons, setSelectedAddons] = useState({ hrm: false, cash: false });

  const status = getStatus(sub, isTrialExpired);
  const selectedPlanData = PLANS.find(p => p.key === selectedPlan);

  const selectedModules = useMemo(() => {
    if (!selectedPlanData) return [];
    const mods = [...selectedPlanData.modules];
    ADDONS.forEach(addon => {
      const included = addon.includedIn.includes(selectedPlanData.key);
      if (!included && selectedAddons[addon.key]) mods.push(addon.key);
    });
    return Array.from(new Set(mods));
  }, [selectedAddons, selectedPlanData]);

  const activateMut = useMutation({
    mutationFn: async (planKey) => {
      const plan = PLANS.find(p => p.key === planKey);
      if (!plan) throw new Error('Tarif topilmadi');
      const now = new Date();
      return api.put('/tenants/profile', {
        subscription: {
          plan: planKey,
          modules: selectedModules,
          status: 'active',
          limits: plan.limits,
          currentPeriodStart: now,
          currentPeriodEnd: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
          trialEndsAt: null,
        },
      });
    },
    onSuccess: (res) => {
      updateTenantSubscription(res.data.subscription);
      toast.success('Tarif muvaffaqiyatli faollashtirildi');
      navigate(useAuthStore.getState().getDefaultHomePath());
    },
    onError: (e) => toast.error(e.message || "Faollashtirishda xatolik bo'ldi"),
  });

  const toggleAddon = (addonKey) => {
    setSelectedAddons(prev => ({ ...prev, [addonKey]: !prev[addonKey] }));
  };

  const getHeaderBlock = () => {
    if (status === 'suspended') {
      return {
        pill: "Hisob to'xtatilgan",
        title: 'Obuna faol emas',
        desc: "Davom etish uchun yangi tarif tanlang yoki administrator bilan bog'laning.",
        pillCls: 'bg-red-500/15 text-red-300 border-red-400/30',
      };
    }
    if (status === 'expired_paid') {
      return {
        pill: 'Obuna muddati tugagan',
        title: 'Obunani yangilang',
        desc: "Tizimdan foydalanishni davom ettirish uchun tarifni qayta faollashtiring.",
        pillCls: 'bg-orange-500/15 text-orange-300 border-orange-400/30',
      };
    }
    if (status === 'expired_trial') {
      return {
        pill: 'Sinov muddati tugagan',
        title: 'Tarifni tanlang',
        desc: "Biznesingiz uchun mos tarifni tanlab tizimni davom ettiring.",
        pillCls: 'bg-red-500/15 text-red-300 border-red-400/30',
      };
    }
    return {
      pill: 'Tarifni yangilash',
      title: 'Tarifni tanlang',
      desc: "Biznesingiz ehtiyojiga mos reja va qo'shimcha paketlarni tanlang.",
      pillCls: 'bg-blue-500/15 text-blue-300 border-blue-400/30',
    };
  };

  const header = getHeaderBlock();

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_#1d4ed8_0%,_#0b163f_35%,_#090f2a_100%)] px-3 py-7 md:py-10">
      <div className="mx-auto max-w-5xl">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-blue-600 shadow-xl shadow-blue-900/40">
            <Building2 size={24} className="text-white" />
          </div>
          <div className={`mx-auto inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm ${header.pillCls}`}>
            {status === 'normal' ? <Clock size={14} /> : <AlertTriangle size={14} />}
            <span className="font-medium">{header.pill}</span>
          </div>
          <h1 className="mt-4 text-3xl font-extrabold text-white md:text-4xl">{header.title}</h1>
          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-300 md:text-[15px]">{header.desc}</p>
          {status === 'normal' && (
            <button
              type="button"
              onClick={() => navigate(home)}
              className="mt-5 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-blue-900 shadow hover:bg-blue-50"
            >
              Tizimga qaytish
            </button>
          )}
        </div>

        <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {PLANS.map(plan => {
            const Icon = plan.icon;
            const isSelected = selectedPlan === plan.key;
            const isCurrent = currentPlan === plan.key && status !== 'expired_trial';
            return (
              <button
                type="button"
                key={plan.key}
                onClick={() => setSelectedPlan(plan.key)}
                className={`relative flex h-full min-h-[420px] flex-col rounded-xl border p-5 text-left transition-all duration-200 ${
                  isSelected
                    ? 'border-white/80 bg-white/14 shadow-2xl shadow-blue-950/50'
                    : 'border-white/10 bg-white/7 hover:border-white/25 hover:bg-white/10'
                }`}
              >
                {plan.badge && (
                  <span className={`absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r ${plan.color} px-3 py-1 text-xs font-bold text-white shadow-lg`}>
                    {plan.badge}
                  </span>
                )}

                <div className={`mb-3 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br ${plan.color} shadow-lg`}>
                  <Icon size={18} className="text-white" />
                </div>

                <h3 className="text-2xl font-bold text-white md:text-3xl">{plan.name}</h3>
                <div className="mt-2 flex items-end gap-1.5">
                  <span className="whitespace-nowrap text-3xl font-extrabold leading-none text-white md:text-4xl lg:text-5xl">{plan.price}</span>
                  <span className="whitespace-nowrap text-sm text-slate-300 md:text-base">{plan.period}</span>
                </div>

                <ul className="mt-5 flex-1 space-y-2">
                  {plan.features.map((feature, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-[15px] text-slate-200 md:text-sm">
                      <Check size={14} className="mt-0.5 shrink-0 text-emerald-400" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-5">
                  {isCurrent ? (
                    <div className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-center text-xs font-semibold text-emerald-300">
                      Joriy tarif
                    </div>
                  ) : (
                    <div className={`rounded-xl border px-3 py-2 text-center text-xs font-semibold ${isSelected ? 'border-white/50 text-white' : 'border-slate-500/40 text-slate-300'}`}>
                      Tanlash
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-5 rounded-xl border border-white/10 bg-white/6 p-4 md:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white md:text-lg">Qo'shimcha paketlar</h2>
              <p className="text-xs text-slate-300 md:text-sm">Kelajakda boshqa add-on paketlar ham shu blokka qo'shiladi.</p>
            </div>
            <div className="rounded-lg border border-blue-400/20 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-200">
              Tanlangan modul: {selectedModules.length}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {ADDONS.map(addon => {
              const Icon = addon.icon;
              const included = addon.includedIn.includes(selectedPlan);
              const checked = included || !!selectedAddons[addon.key];
              return (
                <label
                  key={addon.key}
                  className={`flex items-center gap-3 rounded-xl border px-3.5 py-3 transition-all ${
                    checked ? 'border-blue-400/60 bg-blue-500/10' : 'border-white/10 bg-slate-900/20'
                  } ${included ? 'cursor-default' : 'cursor-pointer hover:border-blue-300/40'}`}
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/20">
                    <Icon size={17} className="text-blue-300" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-semibold text-white">{addon.name}</p>
                      {included && (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                          Enterprise ichida
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-300">{addon.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => !included && toggleAddon(addon.key)}
                    disabled={included}
                    className={`relative h-6 w-11 rounded-full transition-all ${
                      checked ? 'bg-blue-500' : 'bg-slate-600/70'
                    } ${included ? 'opacity-80' : ''}`}
                    aria-label={`${addon.name} toggle`}
                  >
                    <span
                      className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${
                        checked ? 'left-5.5' : 'left-0.5'
                      }`}
                    />
                  </button>
                </label>
              );
            })}
          </div>
        </div>

        <div className="mx-auto mt-6 flex max-w-lg flex-col items-center gap-2.5">
          <button
            onClick={() => activateMut.mutate(selectedPlan)}
            disabled={activateMut.isPending}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-linear-to-r from-blue-600 to-indigo-600 px-6 py-3.5 text-base font-bold text-white shadow-xl shadow-blue-950/40 transition-all hover:from-blue-500 hover:to-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {activateMut.isPending ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                Faollashtirilmoqda...
              </>
            ) : (
              <>
                <Zap size={18} />
                {selectedPlanData?.name} tarifini faollashtirish
              </>
            )}
          </button>

          {status === 'normal' && (
            <button
              onClick={() => navigate(-1)}
              className="text-sm text-slate-400 transition-colors hover:text-slate-200"
            >
              Orqaga qaytish
            </button>
          )}

          <p className="max-w-md text-center text-xs text-slate-500">
            Demo rejim: tugmani bosganda tarif darhol faollashadi.
          </p>
        </div>
      </div>
    </div>
  );
}
