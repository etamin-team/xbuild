import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { Link } from 'react-router-dom';

const navigation = [
  { label: 'Mahsulot', href: '#product' },
  { label: 'Imkoniyatlar', href: '#features' },
  { label: 'Tariflar', to: '/pricing' },
];

export function LandingHeader() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  return (
    <header className="landing-header">
      <a className="landing-skip-link" href="#main-content">
        Asosiy kontentga o‘tish
      </a>

      <div className="landing-nav-shell">
        <Link to="/" className="landing-brand" aria-label="XBuild bosh sahifa">
          <span className="landing-brand-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" focusable="false">
              <path d="M5 5h6.5l4.5 6.5L20.5 5H27l-7.75 11L27 27h-6.5L16 20.5 11.5 27H5l7.75-11L5 5Z" />
            </svg>
          </span>
          <span className="landing-brand-name">XBuild</span>
        </Link>

        <nav className="landing-desktop-nav" aria-label="Asosiy navigatsiya">
          {navigation.map((item) => (
            item.to ? (
              <Link key={item.label} to={item.to} className="landing-nav-link">
                {item.label}
              </Link>
            ) : (
              <a key={item.label} href={item.href} className="landing-nav-link">
                {item.label}
              </a>
            )
          ))}
        </nav>

        <div className="landing-nav-actions">
          <Link to="/login" className="landing-button landing-button-secondary landing-sign-in">
            Kirish
          </Link>
          <Link to="/register" className="landing-button landing-button-primary landing-start-button">
            Bepul boshlash
          </Link>
          <button
            type="button"
            className="landing-menu-button"
            aria-expanded={isMenuOpen}
            aria-controls="landing-mobile-menu"
            aria-label={isMenuOpen ? 'Menyuni yopish' : 'Menyuni ochish'}
            onClick={() => setIsMenuOpen((open) => !open)}
          >
            {isMenuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      <div
        id="landing-mobile-menu"
        className="landing-mobile-menu"
        data-open={isMenuOpen}
      >
        <nav aria-label="Mobil navigatsiya">
          {navigation.map((item) => (
            item.to ? (
              <Link key={item.label} to={item.to} onClick={() => setIsMenuOpen(false)}>
                {item.label}
              </Link>
            ) : (
              <a key={item.label} href={item.href} onClick={() => setIsMenuOpen(false)}>
                {item.label}
              </a>
            )
          ))}
          <Link to="/login" onClick={() => setIsMenuOpen(false)}>
            Kirish
          </Link>
          <Link
            to="/register"
            className="landing-button landing-button-primary"
            onClick={() => setIsMenuOpen(false)}
          >
            Bepul boshlash
          </Link>
        </nav>
      </div>
    </header>
  );
}
