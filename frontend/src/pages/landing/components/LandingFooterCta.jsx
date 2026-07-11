import { Link } from 'react-router-dom';

export function LandingFooterCta() {
  return (
    <section className="landing-footer-cta" aria-labelledby="footer-cta-title">
      <div className="landing-footer-cta-content">
        <h2 id="footer-cta-title">
          XBuild bilan biznesingizni
          <br />
          bir joydan boshqaring.
        </h2>
        <div className="landing-footer-cta-actions">
          <a className="landing-footer-cta-button landing-footer-cta-button-secondary" href="mailto:sales@xbuild.uz">
            Sotuvlar bilan bog‘lanish
          </a>
          <Link className="landing-footer-cta-button landing-footer-cta-button-primary" to="/register">
            Bepul boshlash
          </Link>
        </div>
      </div>
    </section>
  );
}
