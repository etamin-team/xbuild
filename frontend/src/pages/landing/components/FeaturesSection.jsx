import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Boxes,
  Building2,
  Calculator,
  CheckCircle2,
  CircleDot,
  Clock4,
  ContactRound,
  HardHat,
  PackageCheck,
  TrendingUp,
  UsersRound,
  Wallet,
} from 'lucide-react';

// Each XBuild product vertical becomes a tall scroll panel.
// The left rail title is highlighted by IntersectionObserver.
const features = [
  {
    id: 'qurilish',
    number: '01',
    railLabel: 'Qurilish',
    title: 'Loyihalarni bir ekrandan boshqaring.',
    accent: 'Loyiha muddati, byudjet va jamoa doim bir joyda.',
    description:
      'XBuild har bir qurilish loyihasi uchun reja, xarajat va bajarilish ko‘rsatkichlarini yagona panelda jamlaydi — kechikishlar va ustaga to‘g‘ri kelmaydigan xarajatlar haqida darhol xabar olasiz.',
    visual: 'construction',
  },
  {
    id: 'ombor',
    number: '02',
    railLabel: 'Ombor',
    title: 'Ombor qoldiqlari hech qachon chalkash bo‘lmaydi.',
    accent: 'Keldi, ketdi, qoldi — hammasi real vaqtda.',
    description:
      'Materiallar harakati avtomatik yoziladi. O‘rta va quyi omborlar o‘rtasida transfers, shikastlanishlar va kamomadlar haqida aniq hisobot.',
    visual: 'warehouse',
  },
  {
    id: 'buxgalteriya',
    number: '03',
    railLabel: 'Buxgalteriya',
    title: 'Moliyani yuritish — xatosiz va tez.',
    accent: 'Daromad, xarajat, soliq — barchasi uyg‘unlashgan.',
    description:
      'Kassalar, bank ko‘chirmalari va xarajat schyot-fakturalari avtomatik bog‘lanadi. Soliq hisobotlari bir necha daqiqada tayyorlanadi.',
    visual: 'finance',
  },
  {
    id: 'savdo',
    number: '04',
    railLabel: 'Savdo CRM',
    title: 'Savdo jarayoni har bir bosqichda nazoratda.',
    accent: 'Lead dan close g‘alabagacha — aniq raqamlar bilan.',
    description:
      'CRM trubkaga tushgan mijozni avtomatik ushlab, to‘g‘ri menejerga yo‘naltiradi. Bitimning har bir bosqichi va ehtimoli ko‘rinadi.',
    visual: 'sales',
  },
  {
    id: 'hrm',
    number: '05',
    railLabel: 'HRM',
    title: 'HR va jamoa boshqaruvi soddalashadi.',
    accent: 'Ish haqi, grafik va hujjatlar — yagona tizimda.',
    description:
      'Xodimlar ro‘yxati, ish jadvali, ta’til va oylik hisoblash bitta joyda. HR bo‘limi qog‘ozbozlikdan qutiladi.',
    visual: 'hrm',
  },
];

// ---------------------------------------------------------------------------
// Inline visual mocks — built with HTML + existing tokens so each panel
// feels like a real product screen, not a placeholder box.
// ---------------------------------------------------------------------------

function WindowChrome({ title, children }) {
  return (
    <div className="landing-mock-frame">
      <div className="landing-window-bar" aria-hidden="true">
        <span className="landing-window-dot landing-window-dot-red" />
        <span className="landing-window-dot landing-window-dot-yellow" />
        <span className="landing-window-dot landing-window-dot-green" />
        <span className="landing-window-title">{title}</span>
      </div>
      <div className="landing-mock-body">{children}</div>
    </div>
  );
}

function ConstructionMock() {
  const projects = [
    { name: 'Yunusobod Residence', stage: 'Karkas', progress: 72, color: 'blue' },
    { name: 'Chilonzor Tower', stage: 'Pardevalash', progress: 48, color: 'orange' },
    { name: 'Sergeli Mall', stage: 'Loyihalash', progress: 21, color: 'green' },
  ];
  return (
    <WindowChrome title="XBuild · Loyihalar">
      <div className="landing-mock-stack">
        {projects.map((p) => (
          <article key={p.name} className="landing-mock-card">
            <header>
              <Building2 size={18} aria-hidden="true" />
              <strong>{p.name}</strong>
              <span className={`landing-pill landing-pill-${p.color}`}>{p.stage}</span>
            </header>
            <div className="landing-progress">
              <span style={{ width: `${p.progress}%` }} data-color={p.color} />
            </div>
            <footer>
              <span>{p.progress}% bajarildi</span>
              <span><Clock4 size={12} aria-hidden="true" /> 12 kun qoldi</span>
            </footer>
          </article>
        ))}
      </div>
    </WindowChrome>
  );
}

function WarehouseMock() {
  const items = [
    { name: 'Sement M500', qty: 86, max: 100, color: 'blue' },
    { name: 'G‘isht', qty: 42, max: 100, color: 'orange' },
    { name: 'Armatura 12mm', qty: 71, max: 100, color: 'green' },
    { name: 'Plita gipsokarton', qty: 28, max: 100, color: 'blue' },
  ];
  return (
    <WindowChrome title="XBuild · Ombor">
      <div className="landing-mock-grid landing-mock-grid-2">
        {items.map((i) => (
          <article key={i.name} className="landing-mock-card landing-mock-card-tight">
            <header>
              <PackageCheck size={16} aria-hidden="true" />
              <strong>{i.name}</strong>
            </header>
            <div className="landing-progress landing-progress-sm">
              <span style={{ width: `${i.qty}%` }} data-color={i.color} />
            </div>
            <footer>
              <span>{i.qty} / {i.max} dona</span>
              <span>bugun</span>
            </footer>
          </article>
        ))}
      </div>
    </WindowChrome>
  );
}

function FinanceMock() {
  const rows = [
    { date: '11 iyul', title: 'Aksiyadorlar dividendi', tag: 'Daromad', amount: '+ 84 200 000', tone: 'pos' },
    { date: '10 iyul', title: 'Sement M500 — 2 partiyа', tag: 'Xarajat', amount: '− 18 600 000', tone: 'neg' },
    { date: '09 iyul', title: 'Yangi shartnoma — Yunusobod', tag: 'Daromad', amount: '+ 240 000 000', tone: 'pos' },
    { date: '08 iyul', title: 'Ustalar oyligi', tag: 'Xarajat', amount: '− 32 400 000', tone: 'neg' },
  ];
  return (
    <WindowChrome title="XBuild · Buxgalteriya">
      <div className="landing-mock-table">
        <div className="landing-mock-table-row landing-mock-table-head">
          <span>Sana</span>
          <span>Izoh</span>
          <span>Tur</span>
          <span>Summa</span>
        </div>
        {rows.map((r, i) => (
          <div key={i} className="landing-mock-table-row">
            <span className="landing-mock-muted">{r.date}</span>
            <span><Calculator size={13} aria-hidden="true" /> {r.title}</span>
            <span className={`landing-pill landing-pill-${r.tone === 'pos' ? 'green' : 'orange'}`}>
              {r.tag}
            </span>
            <span data-tone={r.tone} className="landing-mock-amount">{r.amount}</span>
          </div>
        ))}
      </div>
    </WindowChrome>
  );
}

function SalesMock() {
  const stages = [
    { label: 'Yangi', count: 14, color: 'blue' },
    { label: 'Muloqot', count: 9, color: 'orange' },
    { label: 'Taklif', count: 5, color: 'green' },
    { label: 'Yakun', count: 2, color: 'default' },
  ];
  return (
    <WindowChrome title="XBuild · Savdo CRM">
      <div className="landing-mock-grid landing-mock-grid-4">
        {stages.map((s) => (
          <article key={s.label} className="landing-mock-stage">
            <header>
              <CircleDot size={12} data-color={s.color} aria-hidden="true" />
              <strong>{s.label}</strong>
              <span className="landing-mock-count">{s.count}</span>
            </header>
            <ul>
              {Array.from({ length: Math.min(s.count, 3) }).map((_, i) => (
                <li key={i}>
                  <ContactRound size={12} aria-hidden="true" />
                  <span>Mijoz #{s.count * 7 + i}</span>
                </li>
              ))}
              {s.count > 3 ? <li className="landing-mock-more">+{s.count - 3} ta</li> : null}
            </ul>
          </article>
        ))}
      </div>
    </WindowChrome>
  );
}

function HrmMock() {
  const people = [
    { name: 'Aziza Karimova', role: 'Bosh hisobchi', status: 'Online', tone: 'green' },
    { name: 'Bekzod Tursunov', role: 'Loyiha menejeri', status: 'Uchrashuvda', tone: 'orange' },
    { name: 'Dilshod Rahimov', role: 'Smeta muhandisi', status: 'Online', tone: 'green' },
    { name: 'Madina Saidova', role: 'HR mutaxassisi', status: 'Tatilda', tone: 'blue' },
    { name: 'Sherzod Aliyev', role: 'Usta boshliq', status: 'Obyektda', tone: 'orange' },
  ];
  return (
    <WindowChrome title="XBuild · HRM">
      <ul className="landing-mock-list">
        {people.map((p) => (
          <li key={p.name}>
            <span className="landing-mock-avatar" aria-hidden="true">
              {p.name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
            </span>
            <span className="landing-mock-name">
              <strong>{p.name}</strong>
              <small>{p.role}</small>
            </span>
            <span className={`landing-pill landing-pill-${p.tone}`}>
              <CheckCircle2 size={11} aria-hidden="true" /> {p.status}
            </span>
          </li>
        ))}
      </ul>
    </WindowChrome>
  );
}

function FeatureVisual({ kind }) {
  switch (kind) {
    case 'construction': return <ConstructionMock />;
    case 'warehouse': return <WarehouseMock />;
    case 'finance': return <FinanceMock />;
    case 'sales': return <SalesMock />;
    case 'hrm': return <HrmMock />;
    default: return null;
  }
}

// ---------------------------------------------------------------------------
// Main section
// ---------------------------------------------------------------------------

export function FeaturesSection() {
  const [activeId, setActiveId] = useState(features[0].id);
  const sectionRef = useRef(null);
  const panelRefs = useRef(new Map());
  const itemRefs = useRef(new Map());

  useEffect(() => {
    // Track which panel is in the middle of the viewport.
    const panelObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]) setActiveId(visible[0].target.dataset.featureId);
      },
      {
        rootMargin: '-40% 0px -40% 0px',
        threshold: [0, 0.25, 0.5, 0.75, 1],
      }
    );

    panelRefs.current.forEach((node) => panelObserver.observe(node));

    return () => panelObserver.disconnect();
  }, []);

  // Move the indicator bar to the active item.
  useLayoutEffect(() => {
    const nav = sectionRef.current?.querySelector('.landing-features-rail');
    const indicator = nav?.querySelector('.landing-features-rail-indicator');
    const activeItem = itemRefs.current.get(activeId);
    if (!nav || !indicator || !activeItem) return;

    const navRect = nav.getBoundingClientRect();
    const itemRect = activeItem.getBoundingClientRect();
    const top = itemRect.top - navRect.top + itemRect.height / 2;
    indicator.style.setProperty('--indicator-y', `${top}px`);
  }, [activeId]);

  return (
    <section
      ref={sectionRef}
      id="features"
      className="landing-features"
      aria-labelledby="landing-features-title"
    >
      <header className="landing-features-header">
        <p>XBuild platformasi</p>
        <h2 id="landing-features-title">
          Bir tizim. Barcha bo‘limlar uchun chuqur yechimlar.
        </h2>
      </header>

      <div className="landing-features-grid">
        <nav className="landing-features-rail" aria-label="XBuild yo‘nalishlari">
          <span className="landing-features-rail-indicator" aria-hidden="true" />
          <ol>
            {features.map((f) => {
              const isActive = f.id === activeId;
              return (
                <li key={f.id}>
                  <a
                    href={`#${f.id}`}
                    ref={(node) => {
                      if (node) itemRefs.current.set(f.id, node);
                      else itemRefs.current.delete(f.id);
                    }}
                    className="landing-features-rail-item"
                    data-active={isActive}
                    aria-current={isActive ? 'true' : undefined}
                  >
                    <span className="landing-features-rail-label">{f.railLabel}</span>
                  </a>
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="landing-features-stack">
        {features.map((f) => (
          <article
            key={f.id}
            id={f.id}
            data-feature-id={f.id}
            ref={(node) => {
              if (node) panelRefs.current.set(f.id, node);
              else panelRefs.current.delete(f.id);
            }}
            className="landing-features-panel"
          >
            <div className="landing-features-panel-copy">
              <p className="landing-features-panel-eyebrow">
                {f.number} — {f.id.charAt(0).toUpperCase() + f.id.slice(1)}
              </p>
              <h3>
                {f.title.replace(/\.$/, '')}.{' '}
                <span>{f.accent}</span>
              </h3>
              <p className="landing-features-panel-body">{f.description}</p>
              <ul className="landing-features-panel-points">
                {f.id === 'qurilish' && (
                  <>
                    <li><BarChart3 size={14} aria-hidden="true" /> Progress va deadline nazorati</li>
                    <li><HardHat size={14} aria-hidden="true" /> Ustalar va brigadalar taqsimoti</li>
                  </>
                )}
                {f.id === 'ombor' && (
                  <>
                    <li><Boxes size={14} aria-hidden="true" /> Bir nechta ombor birlashtirilgan</li>
                    <li><PackageCheck size={14} aria-hidden="true" /> Inventarizatsiya bir necha daqiqada</li>
                  </>
                )}
                {f.id === 'buxgalteriya' && (
                  <>
                    <li><Wallet size={14} aria-hidden="true" /> Avtomatik bank ko‘chirmalari</li>
                    <li><TrendingUp size={14} aria-hidden="true" /> Real vaqt moliyaviy hisobot</li>
                  </>
                )}
                {f.id === 'savdo' && (
                  <>
                    <li><ContactRound size={14} aria-hidden="true" /> Lead → Taklif → Bitim</li>
                    <li><BarChart3 size={14} aria-hidden="true" /> Konversiya bo‘yicha tahlil</li>
                  </>
                )}
                {f.id === 'hrm' && (
                  <>
                    <li><UsersRound size={14} aria-hidden="true" /> Jamoa va bo‘limlar ierarxiyasi</li>
                    <li><Clock4 size={14} aria-hidden="true" /> Ish jadvali va ta’til hisobi</li>
                  </>
                )}
              </ul>
            </div>
            <div className="landing-features-panel-visual">
              <FeatureVisual kind={f.visual} />
            </div>
          </article>
        ))}
        </div>
      </div>
    </section>
  );
}
