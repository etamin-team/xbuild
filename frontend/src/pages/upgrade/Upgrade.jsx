import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Check,
  Clock,
  Zap,
} from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import api from '../../api';
import { useAuthStore } from '../../store/authStore';
import {
  ADDONS,
  formatLimit,
  formatModule,
  formatRole,
  LIMIT_LABELS,
  PLANS,
} from '../../constants/plans';

function getStatus(sub, isTrialExpired) {
  const isSuspended = sub?.status === 'suspended' || sub?.status === 'cancelled';
  const isExpiredPaid =
    sub && sub.plan !== 'trial' && sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) < new Date();

  if (isSuspended) return 'suspended';
  if (isExpiredPaid) return 'expired_paid';
  if (isTrialExpired) return 'expired_trial';
  return 'normal';
}

function LimitPills({ limits }) {
  const keys = ['projects', 'users', 'warehouses', 'skus'];
  return (
    <div className="flex flex-wrap gap-2">
      {keys.map((key) => (
        <div
          key={key}
          className="flex min-w-[88px] flex-1 flex-col items-center rounded-xl border border-white/10 bg-white/5 px-3 py-2.5"
        >
          <span className="text-xl font-bold text-white">{formatLimit(limits[key], key)}</span>
          <span className="mt-0.5 text-[11px] text-slate-400">{LIMIT_LABELS[key]}</span>
        </div>
      ))}
    </div>
  );
}

export default function Upgrade() {
  const navigate = useNavigate();
  const { tenant, updateTenantSubscription } = useAuthStore();
  const isTrialExpired = useAuthStore((s) => s.isTrialExpired());
  const home = useAuthStore((s) => s.getDefaultHomePath());
  const sub = tenant?.subscription;
  const currentPlan = sub?.plan;

  const [selectedPlan, setSelectedPlan] = useState(
    currentPlan && currentPlan !== 'trial' ? currentPlan : 'professional',
  );
  const [selectedAddons, setSelectedAddons] = useState({ hrm: false, cash: false });

  const status = getStatus(sub, isTrialExpired);
  const selectedPlanData = PLANS.find((p) => p.key === selectedPlan);

  const selectedModules = useMemo(() => {
    if (!selectedPlanData) return [];
    const mods = [...selectedPlanData.modules];
    ADDONS.forEach((addon) => {
      const included = addon.includedIn.includes(selectedPlanData.key);
      if (!included && selectedAddons[addon.key]) mods.push(addon.key);
    });
    return Array.from(new Set(mods));
  }, [selectedAddons, selectedPlanData]);

  const activateMut = useMutation({
    mutationFn: async (planKey) => {
      const plan = PLANS.find((p) => p.key === planKey);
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

  const header = (() => {
    if (status === 'suspended') {
      return {
        pill: "Hisob to'xtatilgan",
        title: 'Obunani tiklang',
        desc: 'Davom etish uchun yangi tarif tanlang.',
        pillCls: 'border-red-400/30 bg-red-500/15 text-red-200',
      };
    }
    if (status === 'expired_paid') {
      return {
        pill: 'Obuna muddati tugagan',
        title: 'Obunani yangilang',
        desc: "Tizimdan foydalanishni davom ettirish uchun tarifni qayta faollashtiring.",
        pillCls: 'border-orange-400/30 bg-orange-500/15 text-orange-200',
      };
    }
    if (status === 'expired_trial') {
      return {
        pill: 'Sinov muddati tugagan',
        title: 'Tarifni tanlang',
        desc: 'Biznesingiz uchun mos tarifni tanlang.',
        pillCls: 'border-red-400/30 bg-red-500/15 text-red-200',
      };
    }
    return {
      pill: 'Tariflar',
      title: 'Rejangizni tanlang',
      desc: "Modullar, rollar va limitlar bo'yicha mos paketni tanlang.",
      pillCls: 'border-blue-400/30 bg-blue-500/15 text-blue-200',
    };
  })();

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_#1d4ed8_0%,_#0b163f_35%,_#090f2a_100%)] px-4 py-8 pb-20 md:py-12 md:pb-28">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 shadow-xl shadow-blue-900/50">
            <Building2 size={26} className="text-white" />
          </div>

          <div className={`mx-auto inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm ${header.pillCls}`}>
            {status === 'normal' ? <Clock size={14} /> : <AlertTriangle size={14} />}
            <span className="font-medium">{header.pill}</span>
          </div>

          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-white md:text-4xl">
            {header.title}
          </h1>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-300 md:text-base">
            {header.desc}
          </p>

          {status === 'normal' && (
            <button
              type="button"
              onClick={() => navigate(home)}
              className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-blue-900 shadow-lg transition hover:bg-blue-50"
            >
              <ArrowLeft size={15} />
              Tizimga qaytish
            </button>
          )}
        </div>

        {/* Plan cards */}
        <div className="mt-10 -mx-1 flex gap-3 overflow-x-auto px-1 pb-2 snap-x snap-mandatory md:grid md:grid-cols-3 md:overflow-visible lg:grid-cols-5">
          {PLANS.map((plan) => {
            const Icon = plan.icon;
            const isSelected = selectedPlan === plan.key;
            const isCurrent = currentPlan === plan.key && status !== 'expired_trial';
            const isFeatured = plan.key === 'professional';

            return (
              <button
                key={plan.key}
                type="button"
                onClick={() => setSelectedPlan(plan.key)}
                className={`relative flex min-w-[200px] snap-center flex-col rounded-2xl border p-4 text-left transition-all duration-200 md:min-w-0 ${
                  isSelected
                    ? 'border-white/70 bg-white/14 shadow-2xl shadow-blue-950/40 ring-2 ring-white/30'
                    : 'border-white/10 bg-white/6 hover:border-white/25 hover:bg-white/10'
                } ${isFeatured && !isSelected ? 'md:-mt-1 md:mb-1 md:border-blue-400/30' : ''}`}
              >
                {plan.badge && (
                  <span
                    className={`absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gradient-to-r ${plan.color} px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shadow-lg`}
                  >
                    {plan.badge}
                  </span>
                )}

                <div className={`mb-3 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br ${plan.color}`}>
                  <Icon size={17} className="text-white" />
                </div>

                <h3 className="text-lg font-bold text-white">{plan.name}</h3>
                <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-400">
                  {plan.highlights[0]}
                </p>

                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-xl font-extrabold text-white">{plan.price}</span>
                </div>
                <span className="text-[11px] text-slate-400">{plan.period}</span>

                <div className="mt-4">
                  {isCurrent ? (
                    <span className="block rounded-lg border border-emerald-400/30 bg-emerald-500/10 py-1.5 text-center text-[11px] font-semibold text-emerald-300">
                      Joriy tarif
                    </span>
                  ) : (
                    <span
                      className={`block rounded-lg border py-1.5 text-center text-[11px] font-semibold ${
                        isSelected
                          ? 'border-white/40 bg-white/10 text-white'
                          : 'border-white/10 text-slate-400'
                      }`}
                    >
                      {isSelected ? 'Tanlangan' : 'Tanlash'}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected plan detail */}
        {selectedPlanData && (
          <div className="mt-6 rounded-2xl border border-white/12 bg-white/6 p-5 backdrop-blur-sm md:p-7">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-3">
                  <div className={`flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${selectedPlanData.color}`}>
                    <selectedPlanData.icon size={20} className="text-white" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-bold text-white">{selectedPlanData.name}</h2>
                    <p className="text-sm text-slate-400">{selectedPlanData.highlights.join(' · ')}</p>
                  </div>
                </div>

                <p className="mt-4 text-3xl font-extrabold text-white md:text-4xl">
                  {selectedPlanData.price}
                  <span className="ml-2 text-base font-normal text-slate-400">
                    {selectedPlanData.period}
                  </span>
                </p>

                <div className="mt-5">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Limitlar
                  </p>
                  <LimitPills limits={selectedPlanData.limits} />
                </div>

                <ul className="mt-5 grid gap-2 sm:grid-cols-2">
                  {selectedPlanData.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-sm text-slate-200">
                      <Check size={15} className="mt-0.5 shrink-0 text-emerald-400" />
                      {feature}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="w-full shrink-0 space-y-4 lg:w-72">
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Modullar
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedModules.map((mod) => (
                      <span
                        key={mod}
                        className="rounded-lg border border-blue-400/20 bg-blue-500/10 px-2.5 py-1 text-xs font-medium text-blue-100"
                      >
                        {formatModule(mod)}
                      </span>
                    ))}
                  </div>
                </div>

                {selectedPlanData.roles?.length > 0 && (
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Rollar
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedPlanData.roles.map((role) => (
                        <span
                          key={role}
                          className="rounded-lg border border-emerald-400/20 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-100"
                        >
                          {formatRole(role)}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {selectedPlanData.sections?.length > 0 && (
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Bo&apos;limlar
                    </p>
                    <ul className="max-h-40 space-y-1 overflow-y-auto pr-1">
                      {selectedPlanData.sections.map((section) => (
                        <li key={section} className="flex items-center gap-2 text-xs text-slate-300">
                          <Check size={11} className="shrink-0 text-emerald-400" />
                          {section}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Footer: addons + CTA */}
        <div className="mt-6 overflow-hidden rounded-2xl border border-white/10 bg-white/5 shadow-xl shadow-black/20">
          <div className="p-4 md:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white">Qo&apos;shimcha modullar</h2>
                <p className="text-xs text-slate-400">Kerakli modullarni qo&apos;shing</p>
              </div>
              <span className="rounded-lg border border-blue-400/20 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-200">
                {selectedModules.length} ta modul
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {ADDONS.map((addon) => {
                const AddonIcon = addon.icon;
                const included = addon.includedIn.includes(selectedPlan);
                const checked = included || !!selectedAddons[addon.key];

                return (
                  <label
                    key={addon.key}
                    className={`flex items-center gap-3 rounded-xl border px-4 py-3.5 transition ${
                      checked
                        ? 'border-blue-400/40 bg-blue-500/10'
                        : 'border-white/10 bg-slate-900/30 hover:border-white/20'
                    } ${included ? 'cursor-default' : 'cursor-pointer'}`}
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-500/20">
                      <AddonIcon size={18} className="text-blue-300" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-white">{addon.name}</p>
                        {included && (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                            Kiritilgan
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{addon.description}</p>
                    </div>
                    {included ? (
                      <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20">
                        <Check size={12} className="text-emerald-400" />
                      </div>
                    ) : (
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => setSelectedAddons((p) => ({ ...p, [addon.key]: !p[addon.key] }))}
                        className="h-4 w-4 shrink-0 rounded accent-blue-500"
                      />
                    )}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="border-t border-white/10 bg-black/20 px-4 py-6 md:px-6 md:py-7">
            <div className="mx-auto max-w-lg">
              <button
                type="button"
                onClick={() => activateMut.mutate(selectedPlan)}
                disabled={activateMut.isPending}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-4 text-base font-bold text-white shadow-lg shadow-blue-950/40 transition hover:from-blue-500 hover:to-indigo-500 disabled:opacity-60"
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

              <p className="mt-4 text-center text-xs leading-relaxed text-slate-500">
                Demo: tugmani bosganda tarif darhol faollashadi
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
