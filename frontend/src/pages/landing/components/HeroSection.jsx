import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { XBuildLogo } from '../../../components/brand/XBuildLogo';
import { ProductPreview } from './ProductPreview';

export function HeroSection() {
  return (
    <section className="landing-hero" aria-labelledby="landing-hero-title">
      <div className="landing-hero-copy">
        <div className="landing-hero-brand" aria-label="XBuild">
          <XBuildLogo
            size={56}
            className="landing-hero-brand-lockup"
            markClassName="landing-hero-brand-mark"
            wordmarkClassName="landing-hero-brand-name"
          />
        </div>

        <a className="landing-announcement" href="#product">
          Qurilish boshqaruvining yangi standarti
          <ArrowRight size={14} aria-hidden="true" />
        </a>

        <h1 id="landing-hero-title">
          Qurilishni bir joydan boshqaring.
        </h1>

        <p>
          XBuild loyihalar, ombor, savdo va moliyani bitta tizimda bog‘laydi —
          jamoangiz doim aniq raqamlar bilan ishlaydi.
        </p>

        <div className="landing-hero-actions">
          <a href="#product" className="landing-button landing-button-secondary">
            Demoni ko‘rish
          </a>
          <Link to="/register" className="landing-button landing-button-primary">
            Bepul boshlash
          </Link>
        </div>
      </div>

      <ProductPreview />
    </section>
  );
}
