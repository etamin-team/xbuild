import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LandingHeader } from '../landing/components/LandingHeader';
import { LandingFooter } from '../landing/components/LandingFooter';
import { PLANS, formatLimit, LIMIT_LABELS, MODULE_LABELS } from '../../constants/plans';
import '../landing/landing.tokens.css';
import '../landing/landing.css';
import './pricing.css';

const FEATURED_KEY = 'professional';

function PricingCard({ plan, featured }) {
  return (
    <article
      className={[
        'pricing-card',
        featured
          ? 'pricing-card-featured'
          : '',
      ].join(' ')}
    >
      <div className="pricing-card-header">
        <h3>{plan.name}</h3>
        {plan.badge && <span className="pricing-card-badge">{plan.badge}</span>}
      </div>

      <div className="pricing-card-price-row">
        <span className="pricing-card-price tabular-nums">{plan.price}</span>
        <span className="pricing-card-currency">so'm</span>
      </div>
      <p className="pricing-card-period">Oyiga, oylik to‘lov</p>

      <p className="pricing-card-audience">{plan.highlights.join(' · ')}</p>

      <ul className="pricing-card-features">
        {plan.features.map((feature) => (
          <li key={feature}>
            <span className="pricing-card-check"><Check size={14} strokeWidth={2.5} /></span>
            <span>{feature}</span>
          </li>
        ))}
      </ul>

      <details className="pricing-card-details">
        <summary>Ko‘proq ma’lumot</summary>
        <div className="pricing-card-detail-content">
          <p>
            {Object.entries(plan.limits)
              .map(([key, value]) => `${LIMIT_LABELS[key]}: ${formatLimit(value, key)}`)
              .join(' · ')}
          </p>
          <p>{plan.modules.map((mod) => MODULE_LABELS[mod] || mod).join(' · ')}</p>
        </div>
      </details>

      <Link
        to="/register"
        className={['pricing-card-action', featured ? 'pricing-card-action-primary' : ''].join(' ')}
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
