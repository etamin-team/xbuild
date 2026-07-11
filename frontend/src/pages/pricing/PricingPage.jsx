import { Check, Star, Zap, Package, Users, Shield, Building2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LandingHeader } from '../landing/components/LandingHeader';
import { LandingFooter } from '../landing/components/LandingFooter';
import { PLANS, formatLimit, LIMIT_LABELS, MODULE_LABELS } from '../../constants/plans';
import '../landing/landing.tokens.css';
import '../landing/landing.css';
import './pricing.css';

const PLAN_ICONS = {
  starter: Zap,
  warehouse_pro: Package,
  professional: Shield,
  sales_pro: Users,
  enterprise: Star,
};

const PLAN_COLORS = {
  starter: 'from-slate-500 to-slate-700',
  warehouse_pro: 'from-emerald-600 to-teal-700',
  professional: 'from-blue-600 to-blue-800',
  sales_pro: 'from-orange-500 to-red-600',
  enterprise: 'from-indigo-600 to-blue-700',
};

const FEATURED_KEY = 'professional';

function PricingCard({ plan, featured }) {
  const Icon = PLAN_ICONS[plan.key] || Building2;
  const color = PLAN_COLORS[plan.key] || 'from-slate-500 to-slate-700';

  return (
    <article
      className={[
        'relative flex flex-col rounded-2xl border p-5 transition-all duration-200',
        featured
          ? 'border-blue-500 bg-white shadow-xl shadow-blue-950/10 ring-2 ring-blue-500/20 md:-mt-2'
          : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-md',
      ].join(' ')}
    >
      {plan.badge && (
        <span
          className={[
            'absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-3 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white shadow-md',
            `bg-gradient-to-r ${color}`,
          ].join(' ')}
        >
          {plan.badge}
        </span>
      )}

      <div className={`mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${color}`}>
        <Icon size={20} className="text-white" />
      </div>

      <h3 className="text-xl font-bold tracking-tight text-slate-900">{plan.name}</h3>
      <p className="mt-1 line-clamp-2 min-h-[2.5rem] text-xs text-slate-500">
        {plan.highlights.join(' · ')}
      </p>

      <div className="mt-4 flex items-baseline gap-1">
        <span className="whitespace-nowrap text-[1.7rem] font-extrabold leading-none tracking-tight text-slate-900 tabular-nums">
          {plan.price}
        </span>
        <span className="text-xs font-medium text-slate-500">so'm</span>
      </div>
      <span className="text-[11px] text-slate-500">/ oy</span>

      <div className="mt-5">
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          Limitlar
        </p>
        <div className="grid grid-cols-4 gap-1.5">
          {(['projects', 'users', 'warehouses', 'skus']).map((key) => {
            const value = formatLimit(plan.limits[key], key);
            const muted = value === '—';
            return (
              <div
                key={key}
                className={[
                  'flex flex-col items-center rounded-md border px-1 py-1.5',
                  muted
                    ? 'border-slate-100 bg-slate-50'
                    : 'border-slate-200 bg-slate-50',
                ].join(' ')}
              >
                <span
                  className={[
                    'text-sm font-bold leading-none tabular-nums',
                    muted ? 'text-slate-300' : 'text-slate-900',
                  ].join(' ')}
                >
                  {value}
                </span>
                <span className="mt-1 text-[9px] font-semibold uppercase leading-none tracking-wide text-slate-400">
                  {LIMIT_LABELS[key]}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-5">
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          Modullar
        </p>
        <div className="flex flex-wrap gap-1">
          {plan.modules.map((mod) => (
            <span
              key={mod}
              className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700"
            >
              {MODULE_LABELS[mod] || mod}
            </span>
          ))}
        </div>
      </div>

      <ul className="mt-5 grid flex-1 gap-2 border-t border-slate-100 pt-5">
        {plan.features.map((feature) => (
          <li key={feature} className="flex items-start gap-2 text-sm text-slate-700">
            <Check size={15} className="mt-0.5 shrink-0 text-emerald-500" />
            {feature}
          </li>
        ))}
      </ul>

      <Link
        to="/register"
        className={[
          'mt-6 flex items-center justify-center rounded-xl px-4 py-3 text-sm font-semibold transition-all duration-150',
          featured
            ? 'bg-slate-900 text-white shadow-md hover:bg-slate-800'
            : 'border border-slate-200 bg-white text-slate-900 hover:border-slate-300 hover:bg-slate-50',
        ].join(' ')}
      >
        {featured ? 'Tarifni faollashtirish' : 'Bepul sinab ko‘rish'}
      </Link>
    </article>
  );
}

export default function PricingPage() {
  return (
    <div className="landing-theme pricing-page">
      <LandingHeader />
      <main id="main-content" className="pricing-main">
        <section className="pricing-hero" aria-labelledby="pricing-title">
          <p className="pricing-eyebrow">Tariflar</p>
          <h1 id="pricing-title">
            Bir tarif — barcha bo‘limlar.
            <br />
            <span className="pricing-hero-muted">Sizning jamoangiz hajmiga mos narx.</span>
          </h1>
          <p className="pricing-hero-sub">
            Kichik loyihadan yirik holdinggacha — har bir bosqich uchun alohida tarif.
            Yashirin to‘lovlar yo‘q, 14 kun bepul sinov.
          </p>
        </section>

        <section className="pricing-grid" aria-label="Tariflar ro‘yxati">
          {PLANS.map((plan) => (
            <PricingCard
              key={plan.key}
              plan={plan}
              featured={plan.key === FEATURED_KEY}
            />
          ))}
        </section>

        <section className="pricing-note" aria-label="Qo‘shimcha ma’lumot">
          <p>
            Barcha tariflar uchun birinchi 14 kun bepul. Keyin istalgan vaqt bekor qilish
            mumkin. Katta jamoalar uchun{' '}
            <a href="mailto:sales@xbuild.uz">maxsus shartlar</a> mavjud.
          </p>
        </section>
      </main>
      <LandingFooter />
    </div>
  );
}
