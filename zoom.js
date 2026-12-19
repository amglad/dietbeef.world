// Works out the sky zoom for zoom.css. Both pages draw the same sky picture in
// the same box (.background), at different sizes; this finds how much bigger it
// is on a product page, and the point it grows from, so the zoom lands exactly.
// Keep the sizes here in step with each page's .background rule.
(() => {
  const isProduct = location.pathname !== '/';
  const unit = (u) => {
    const probe = document.createElement('div');
    probe.style.cssText = `position:fixed;visibility:hidden;height:100${u}`;
    document.documentElement.append(probe);
    const px = probe.offsetHeight || innerHeight;
    probe.remove();
    return px / 100;
  };
  addEventListener('pagereveal', (event) => {
    if (!event.viewTransition) return;
    const vw = document.documentElement.clientWidth / 100;
    const vh = unit('vh'), lvh = unit('lvh'), svh = unit('svh');
    // Homepage: the picture is max(112vw, 150vh) wide, its top placed so the
    // grass starts 7/8 of the way down the screen
    const homeSize = Math.max(112 * vw, 150 * vh);
    // (measured from the top of the box, which starts 60vh above the screen)
    const homeTop = 87.5 * svh + 60 * vh - 0.643 * homeSize;
    // Product pages: max(112vw, 210lvh), its top 52lvh down the box
    const productSize = Math.max(112 * vw, 210 * lvh);
    const productTop = 52 * lvh;
    const zoom = productSize / homeSize;
    const root = document.documentElement;
    root.style.setProperty('--zoom', zoom);
    root.style.setProperty('--zoom-y', (productTop - zoom * homeTop) / (1 - zoom) + 'px');
    root.dataset.zoom = isProduct ? 'in' : 'out';
    event.viewTransition.finished.finally(() => delete root.dataset.zoom);
  });
})();
