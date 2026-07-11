import { FaqSection } from './components/FaqSection';
import { FeaturesSection } from './components/FeaturesSection';
import { HeroSection } from './components/HeroSection';
import { LandingFooter } from './components/LandingFooter';
import { LandingHeader } from './components/LandingHeader';
import { TestimonialsSection } from './components/TestimonialsSection';
import './landing.tokens.css';
import './landing.css';

export default function LandingPage() {
  return (
    <div className="landing-theme min-h-screen bg-[var(--landing-surface-page)] text-[var(--landing-text-primary)]">
      <LandingHeader />
      <main id="main-content" className="landing-main">
        <HeroSection />
        <FeaturesSection />
        <TestimonialsSection />
        <FaqSection />
      </main>
      <LandingFooter />
    </div>
  );
}
