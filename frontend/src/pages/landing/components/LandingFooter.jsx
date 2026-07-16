import { Link } from 'react-router-dom';
import { XBuildLogo } from '../../../components/brand/XBuildLogo';
import { LandingFooterCta } from './LandingFooterCta';

const footerColumns = [
  {
    title: 'Mahsulot',
    links: [
      { label: 'Qurilish', href: '#qurilish' },
      { label: 'Ombor', href: '#ombor' },
      { label: 'Buxgalteriya', href: '#buxgalteriya' },
      { label: 'Savdo CRM', href: '#savdo' },
      { label: 'HRM', href: '#hrm' },
    ],
  },
  {
    title: 'Kompaniya',
    links: [
      { label: 'Biz haqimizda', href: '#about' },
      { label: 'Mijozlar', href: '#customers' },
      { label: 'Narxlar', to: '/pricing' },
      { label: 'Aloqa', href: 'mailto:hello@xbuild.uz' },
    ],
  },
  {
    title: 'Resurslar',
    links: [
      { label: 'Bilimlar bazasi', href: '#docs' },
      { label: 'Videoqo‘llanmalar', href: '#tutorials' },
      { label: 'Yangiliklar', href: '#changelog' },
      { label: 'Yordam', href: 'mailto:support@xbuild.uz' },
    ],
  },
];

const legalLinks = [
  { label: 'Maxfiylik siyosati', href: '#privacy' },
  { label: 'Foydalanish shartlari', href: '#terms' },
  { label: 'Cookies', href: '#cookies' },
];

export function LandingFooter() {
  return (
    <footer className="landing-footer">
      <LandingFooterCta />
      <div className="landing-footer-shell">
        <div className="landing-footer-grid">
          <div className="landing-footer-brand-column">
            <Link to="/" className="landing-footer-brand" aria-label="XBuild bosh sahifa">
              <XBuildLogo
                size={28}
                className="landing-brand-lockup"
                markClassName="landing-brand-mark-img"
              />
            </Link>
            <p>
              Qurilish kompaniyalari uchun loyihalar, ombor, savdo va moliyani
              birlashtiradigan boshqaruv platformasi.
            </p>
          </div>

          {footerColumns.map((col) => (
            <nav
              key={col.title}
              className="landing-footer-column"
              aria-label={`${col.title} havolalari`}
            >
              <h3>{col.title}</h3>
              <ul>
                {col.links.map((link) => (
                  <li key={link.label}>
                    {link.to ? (
                      <Link to={link.to}>{link.label}</Link>
                    ) : (
                      <a href={link.href}>{link.label}</a>
                    )}
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="landing-footer-bottom">
          <p>© {new Date().getFullYear()} XBuild. Barcha huquqlar himoyalangan.</p>
          <ul className="landing-footer-legal">
            {legalLinks.map((link) => (
              <li key={link.label}>
                <a href={link.href}>{link.label}</a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
}
