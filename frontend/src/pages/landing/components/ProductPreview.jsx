export function ProductPreview() {
  return (
    <div id="product" className="landing-product-stage">
      <div className="landing-product-frame">
        <div className="landing-window-bar" aria-hidden="true">
          <span className="landing-window-dot landing-window-dot-red" />
          <span className="landing-window-dot landing-window-dot-yellow" />
          <span className="landing-window-dot landing-window-dot-green" />
          <span className="landing-window-title">XBuild boshqaruv paneli</span>
        </div>
        <div className="landing-product-viewport">
          <img
            src="/landing/xbuild-dashboard.png"
            alt="XBuild boshqaruv panelida qurilish loyihalari, moliya, ombor va savdo ko‘rsatkichlari"
            width="1926"
            height="1026"
            loading="eager"
            fetchPriority="high"
          />
        </div>
      </div>
    </div>
  );
}
