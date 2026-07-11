import { useState } from 'react';
import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LandingHeader } from '../landing/components/LandingHeader';
import { LandingFooter } from '../landing/components/LandingFooter';
import '../landing/landing.tokens.css';
import './pricing.css';

const plans = [
  { name: 'Free', monthly: 0, description: 'For individuals getting started', features: ['Real-time contact syncing', 'Automatic data enrichment', 'Up to 3 seats'], cta: 'Start for free', to: '/register' },
  { name: 'Plus', monthly: 36, annual: 29, description: 'For small teams collaborating', features: ['Private lists', 'Enhanced email sending', 'No seat limits'], cta: 'Continue with Plus', to: '/register' },
  { name: 'Pro', monthly: 86, annual: 69, description: 'For growing teams scaling up', features: ['Call Intelligence & sequences', 'Advanced permissions', 'Priority support'], cta: 'Continue with Pro', to: '/register', featured: true },
  { name: 'Enterprise', custom: true, description: 'For enterprises needing control', features: ['Unlimited objects', 'Unlimited teams', 'Advanced security & admin'], cta: 'Talk to sales', to: 'mailto:sales@xbuild.uz' },
];

export default function PricingPage() {
  const [billing, setBilling] = useState('annual');

  return (
    <div className="landing-theme pricing-page">
      <LandingHeader />
      <main id="main-content" className="pricing-main">
        <section className="pricing-hero" aria-labelledby="pricing-title">
          <h1 id="pricing-title">From zero to IPO.</h1>
          <p>Designed for every stage of your journey.<br />Start today, no credit card required.</p>
          <div className="pricing-toggle" role="group" aria-label="Billing frequency">
            {['monthly', 'annual'].map((option) => (
              <button key={option} type="button" className={billing === option ? 'is-selected' : ''} aria-pressed={billing === option} onClick={() => setBilling(option)}>
                {option[0].toUpperCase() + option.slice(1)}
              </button>
            ))}
          </div>
        </section>
        <section className="pricing-grid" aria-label="Pricing plans">
          {plans.map((plan) => {
            const price = plan.custom ? 'Custom' : `$${billing === 'annual' && plan.annual ? plan.annual : plan.monthly}`;
            return (
              <article className={`pricing-card${plan.featured ? ' pricing-card-featured' : ''}`} key={plan.name}>
                <div className="pricing-card-content">
                  <h2>{plan.name}</h2>
                  <div className="pricing-price-row">
                    <span className="pricing-price">{price}</span>
                    {!plan.custom && plan.annual && billing === 'annual' ? <span className="pricing-save">Save 20%</span> : null}
                  </div>
                  <p className="pricing-period">{plan.custom ? 'Billed annually' : `Per user/month, billed ${billing}`}</p>
                  <p className="pricing-description">{plan.description}</p>
                  <ul className="pricing-features">
                    {plan.features.map((feature) => <li key={feature}><Check size={16} aria-hidden="true" /><span>{feature}</span></li>)}
                  </ul>
                  {plan.to.startsWith('mailto:') ? (
                    <a className="pricing-cta" href={plan.to}>{plan.cta}</a>
                  ) : (
                    <Link className={`pricing-cta${plan.featured ? ' pricing-cta-primary' : ''}`} to={plan.to}>{plan.cta}</Link>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      </main>
      <LandingFooter />
    </div>
  );
}
