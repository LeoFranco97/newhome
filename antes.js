// Roda antes da primeira pintura. Decide se ha cena de rolagem e liga o card a ficha na troca de pagina.
(() => {
  const raiz = document.documentElement;
  const pode = matchMedia('(prefers-reduced-motion: no-preference) and (min-height: 480px)');
  const marcar = () => raiz.classList.toggle('viva', pode.matches && CSS.supports('overflow-x', 'clip'));
  marcar();
  pode.addEventListener('change', marcar);

  // Se o site.js nao carregar, a sede volta a ser uma secao comum.
  addEventListener('error', (ev) => { if (ev.target?.src?.includes('/site.js')) { pode.removeEventListener('change', marcar); raiz.classList.remove('viva'); } }, true);

  // View Transitions entre paginas: onde nao existe, a navegacao e a de sempre.
  const ehFicha = (u) => /^\/imoveis\/[^/]+\/$/.test(new URL(u, location.href).pathname);
  const fotoDoCard = (u) => {
    const alvo = new URL(u, location.href).pathname;
    const f = [...document.querySelectorAll('.card:not(.saindo) a')].find((a) => a.pathname === alvo && a.offsetParent)?.querySelector('.card-foto');
    if (!f) return null;
    const r = f.getBoundingClientRect();
    return r.bottom > 0 && r.top < innerHeight ? f : null;
  };
  const principal = () => document.querySelector('.galeria .quadro');
  const visivel = (el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 40 && r.left < innerWidth - 40; };
  const nomear = (el, vt) => {
    if (!el) return;
    el.style.viewTransitionName = 'foto-imovel';
    vt.finished.catch(() => {}).then(() => { el.style.viewTransitionName = ''; });
  };

  // Transicao interrompida (aba oculta, clique rapido) nao e erro: so nao anima.
  const calar = (vt) => { for (const p of [vt.ready, vt.updateCallbackDone, vt.finished]) p?.catch(() => {}); };
  addEventListener('pageswap', (ev) => {
    if (!ev.viewTransition || !ev.activation?.entry?.url) return;
    calar(ev.viewTransition);
    const card = ehFicha(ev.activation.entry.url) ? fotoDoCard(ev.activation.entry.url) : null;
    if (card) { nomear(card, ev.viewTransition); return; }
    const p = principal();
    if (p && visivel(p)) nomear(p, ev.viewTransition);
  });
  addEventListener('pagereveal', (ev) => {
    if (!ev.viewTransition) return;
    calar(ev.viewTransition);
    const de = window.navigation?.activation?.from?.url;
    if (principal()) { nomear(principal(), ev.viewTransition); return; }
    if (de && ehFicha(de)) nomear(fotoDoCard(de), ev.viewTransition);
  });
})();
