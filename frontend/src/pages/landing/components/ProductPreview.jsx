import { useState } from 'react';
import {
  Bell,
  Building2,
  ChevronRight,
  CircleDollarSign,
  ClipboardList,
  Factory,
  LayoutDashboard,
  Package,
  RefreshCw,
  Search,
  Settings,
  Star,
  ShoppingCart,
  Users,
} from 'lucide-react';

const pages = [
  {
    id: 'dashboard', label: 'Bosh sahifa', icon: LayoutDashboard, title: 'Biznes metrikalari', subtitle: 'Sotuvlar, qurilish va moliyaning umumiy ko‘rinishi',
  },
  {
    id: 'construction', label: 'Qurilish', icon: Building2, title: 'Qurilish loyihalari', subtitle: '12 ta faol obyekt',
    rows: [['Yunusobod Residence', 'Karkas ishlari', '72%', 'blue'], ['Chilonzor Tower', 'Pardevalash', '48%', 'orange'], ['Sergeli City', 'Loyihalash', '21%', 'green']],
  },
  {
    id: 'warehouse', label: 'Ombor', icon: Package, title: 'Ombor', subtitle: 'Materiallar va qoldiqlar',
    rows: [['Sement M500', '1-ombor', '860 qop', 'blue'], ['Armatura 12mm', 'Markaziy ombor', '4.2 t', 'green'], ['G‘isht', '2-ombor', '12 480 dona', 'orange']],
  },
  {
    id: 'sales', label: 'Sotuv & CRM', icon: ShoppingCart, title: 'Sotuv va CRM', subtitle: 'Yangi leadlar va bitimlar',
    rows: [['Abdulloh Qodirov', 'Yunusobod Residence', 'Yangi lead', 'blue'], ['Madina Akramova', 'Chilonzor Tower', 'Taklif yuborildi', 'orange'], ['Azizbek Karimov', 'Sergeli City', 'Bitim', 'green']],
  },
  {
    id: 'finance', label: 'Moliya', icon: CircleDollarSign, title: 'Moliya', subtitle: 'Daromad va xarajatlar',
    rows: [['Shartnoma to‘lovi', 'Yunusobod Residence', '+ 240 mln', 'green'], ['Material xaridi', 'Sement M500', '− 48 mln', 'orange'], ['Ustalar oyligi', 'Iyul, 2026', '− 182 mln', 'orange']],
  },
  {
    id: 'team', label: 'Jamoa', icon: Users, title: 'Jamoa', subtitle: '126 nafar xodim',
    rows: [['Aziza Karimova', 'Bosh hisobchi', 'Online', 'green'], ['Bekzod Tursunov', 'Loyiha menejeri', 'Obyektda', 'blue'], ['Dilshod Rahimov', 'Smeta muhandisi', 'Uchrashuvda', 'orange']],
  },
];

function Trend({ value, tone }) {
  return <span className={`landing-demo-trend landing-demo-trend-${tone}`}>{value}</span>;
}

function Overview({ page }) {
  const [selectedProject, setSelectedProject] = useState('Yunusobod Residence');
  const isDashboard = page.id === 'dashboard';
  const metrics = [
    ['Jami', page.id === 'team' ? '126' : '12', '+8.2%', 'blue'], ['Bu oy', '1.24 mlrd', '+12.8%', 'green'],
    ['Kutilmoqda', '48', '−2.1%', 'orange'], ['Bajarilgan', '86%', '+5.6%', 'green'],
  ];

  return (
    <div className="landing-demo-content">
      <div className="landing-demo-page-heading">
        <div><h3>{page.title}</h3><p>{page.subtitle}</p></div>
        <button type="button" className="landing-demo-add">+ Hisobot qo‘shish</button>
      </div>
      {!isDashboard && <div className="landing-demo-metrics">
        {metrics.map(([label, value, trend, tone]) => (
          <article key={label} className="landing-demo-metric"><span>{label}</span><strong>{value}</strong><Trend value={trend} tone={tone} /></article>
        ))}
      </div>}
      {isDashboard ? (
        <div className="landing-demo-dashboard-grid">
          <section className="landing-demo-panel landing-demo-chart-panel">
            <header><strong>Obyektlar bo‘yicha daromad</strong><span className="landing-demo-source">Qurilish</span></header>
            <div className="landing-demo-legend"><span><i className="is-muted" /> Yan – Mar</span><span><i /> Apr – Iyun</span><span><i className="is-pink" /> Sotuvlar</span></div>
            <div className="landing-demo-chart" aria-label="Daromad grafigi">
              <div className="landing-demo-chart-columns"><i style={{ height: '24%' }} /><i style={{ height: '42%' }} /><i style={{ height: '34%' }} /><i style={{ height: '58%' }} /><i style={{ height: '49%' }} /><i style={{ height: '82%' }} /></div>
              <div className="landing-demo-chart-labels"><span>Yan</span><span>Fev</span><span>Mar</span><span>Apr</span><span>May</span><span>Iyun</span></div>
            </div>
          </section>
          <section className="landing-demo-panel landing-demo-project-panel">
            <header><strong>Kvartiralar holati</strong><span className="landing-demo-source">Sotuvlar</span></header>
            <div className="landing-demo-donut-wrap"><div className="landing-demo-donut"><span>252<small>kvartira</small></span></div><div className="landing-demo-donut-legend"><span><i className="is-pink" /> Sotilgan <b>164</b></span><span><i className="is-blue" /> Band qilingan <b>48</b></span><span><i className="is-purple" /> Bo‘sh <b>40</b></span></div></div>
            <button type="button" className="landing-demo-report-link" onClick={() => setSelectedProject(selectedProject === 'Yunusobod Residence' ? 'Chilonzor Tower' : 'Yunusobod Residence')}>Obyekt: {selectedProject}</button>
          </section>
        </div>
      ) : (
        <section className="landing-demo-panel landing-demo-table-panel">
          <header><strong>So‘nggi ma’lumotlar</strong><span>Bugun yangilandi</span></header>
          <div className="landing-demo-table-head"><span>Nomi</span><span>Bo‘lim</span><span>Holati</span></div>
          {page.rows.map(([name, department, status, tone]) => <div className="landing-demo-table-row" key={name}><b>{name}</b><span>{department}</span><Trend value={status} tone={tone} /></div>)}
        </section>
      )}
    </div>
  );
}

export function ProductPreview() {
  const [activePage, setActivePage] = useState('dashboard');
  const page = pages.find((item) => item.id === activePage);

  return (
    <div id="product" className="landing-product-stage">
      <div className="landing-product-frame landing-demo-frame">
        <div className="landing-window-bar" aria-hidden="true">
          <span className="landing-window-dot landing-window-dot-red" /><span className="landing-window-dot landing-window-dot-yellow" /><span className="landing-window-dot landing-window-dot-green" />
          <span className="landing-window-title">XBuild boshqaruv paneli</span>
        </div>
        <div className="landing-demo-app">
          <aside className="landing-demo-sidebar" aria-label="Demo sahifalari">
            <div className="landing-demo-brand"><span><Factory size={16} /></span><b>XBuild</b><small>Demo workspace</small></div>
            <nav>{pages.map(({ id, label, icon: Icon }) => <button key={id} type="button" className={activePage === id ? 'is-active' : ''} onClick={() => setActivePage(id)}><Icon size={15} /><span>{label}</span>{id !== 'dashboard' && <ChevronRight size={13} />}</button>)}</nav>
            <div className="landing-demo-sidebar-bottom"><button type="button" onClick={() => setActivePage('dashboard')}><Settings size={15} /><span>Sozlamalar</span></button><div className="landing-demo-user"><span>DA</span><div><b>Demo Admin</b><small>Administrator</small></div></div></div>
          </aside>
          <div className="landing-demo-main">
            <div className="landing-demo-toolbar"><div className="landing-demo-breadcrumb"><LayoutDashboard size={14} /><span>Hisobotlar</span><ChevronRight size={13} /><b>Biznes metrikalari</b><Star size={14} /></div><div className="landing-demo-toolbar-actions"><button type="button" className="landing-demo-refresh"><RefreshCw size={13} /> Yangilash</button><button type="button" className="landing-demo-toolbar-add">+ Hisobot</button><button type="button" aria-label="Xabarnomalar"><Bell size={16} /><i /></button><span className="landing-demo-avatar">DA</span></div></div>
            <Overview page={page} />
          </div>
        </div>
      </div>
      <p className="landing-demo-hint"><ClipboardList size={15} aria-hidden="true" /> Yon menyudagi bo‘limlarni bosib, demo bilan tanishing</p>
    </div>
  );
}
