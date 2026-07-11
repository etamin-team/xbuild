import { ArrowRight, Building2 } from 'lucide-react';
import { Link } from 'react-router-dom';

const productLinks = [
  'Loyihalar boshqaruvi',
  'Ombor va xaridlar',
  'Savdo va CRM',
  'Moliya va tahlil',
];

export function LandingFooter() {
  return (
    <footer className="landing-footer">
      <div className="landing-footer-shell">
        <section className="landing-footer-cta" aria-labelledby="footer-cta-title">
          <div>
            <p className="landing-footer-eyebrow">Ishni bugun boshlang</p>
            <h2 id="footer-cta-title">Qurilish biznesingizni aniq raqamlar bilan boshqaring.</h2>
          </div>

          <div className="landing-footer-cta-actions">
            <a href="#product" className="landing-button landing-button-inverse-secondary">
              Demoni ko‘rish
            </a>
            <Link to="/register" className="landing-button landing-button-inverse-primary">
              Bepul boshlash
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </section>

        <div className="landing-footer-main">
          <div className="landing-footer-brand-column">
            <Link to="/" className="landing-footer-brand" aria-label="XBuild bosh sahifa">
              <span className="landing-brand-mark" aria-hidden="true">
                <Building2 size={20} strokeWidth={2.2} />
              </span>
              <span>XBuild</span>
            </Link>
            <p>
              Qurilish kompaniyalari uchun loyihalar, resurslar, savdo va moliyani
              birlashtiradigan boshqaruv platformasi.
            </p>
          </div>

          <nav className="landing-footer-links" aria-label="Mahsulot havolalari">
            <h3>Mahsulot</h3>
            {productLinks.map((label) => (
              <a key={label} href="#product">{label}</a>
            ))}
          </nav>

          <nav className="landing-footer-links" aria-label="Boshlash havolalari">
            <h3>Boshlash</h3>
            <a href="#product">Mahsulot demosi</a>
            <Link to="/register">Bepul ro‘yxatdan o‘tish</Link>
            <Link to="/login">Hisobga kirish</Link>
          </nav>
        </div>

        <div className="landing-footer-bottom">
          <p>© {new Date().getFullYear()} XBuild. Barcha huquqlar himoyalangan.</p>
          <div>
            <a href="#main-content">Bosh sahifa</a>
            <a href="#product">Mahsulot</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
