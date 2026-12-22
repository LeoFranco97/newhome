(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calmo = matchMedia('(prefers-reduced-motion: reduce)');
  const CHEGA = 'cubic-bezier(.16, .84, .24, 1)';
  const TROCA = 'cubic-bezier(.4, 0, .2, 1)';
  const prende = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const mistura = (a, b, t) => a + (b - a) * t;
  // Aproximacao exponencial em tempo de relogio: igual a 30, 60 ou 120 quadros por segundo.
  const segue = (de, para, dt, tau) => para + (de - para) * Math.exp(-Math.min(dt, 100) / tau);
  const guarda = {
    ler(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
    por(k, v) { try { sessionStorage.setItem(k, v); } catch { /* aba sem armazenamento */ } },
  };
  const copiar = async (texto) => {
    try { await navigator.clipboard.writeText(texto); return true; } catch {
      const t = document.createElement('textarea');
      t.value = texto; t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.append(t); t.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch { /* segue */ }
      t.remove();
      return ok;
    }
  };

  // Menu no celular
  const mb = $('.menu-botao');
  if (mb) {
    const menu = $('#menu');
    const abrir = (v) => {
      mb.setAttribute('aria-expanded', String(v));
      mb.textContent = v ? 'Fechar' : 'Menu';
      menu.classList.toggle('aberto', v);
      document.body.classList.toggle('menu-aberto', v);
    };
    mb.addEventListener('click', () => abrir(mb.getAttribute('aria-expanded') !== 'true'));
    menu.addEventListener('click', (ev) => { if (ev.target.closest('a')) abrir(false); });
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && menu.classList.contains('aberto')) { abrir(false); mb.focus(); }
    });
    matchMedia('(min-width: 900px)').addEventListener('change', () => abrir(false));
  }

  // Mensagem pronta enquanto nao ha numero de WhatsApp
  const caixa = $('[data-mensagem-pronta]');
  const mostrarMensagem = () => {
    const m = guarda.ler('nh-mensagem');
    if (!caixa || !m) return;
    $('[data-mensagem-texto]', caixa).textContent = m;
    $('[data-copiado]', caixa).textContent = '';
    caixa.hidden = false;
  };
  document.addEventListener('click', (ev) => {
    const a = ev.target.closest('a[data-mensagem]');
    if (!a) return;
    guarda.por('nh-mensagem', a.dataset.mensagem);
    mostrarMensagem();
  });
  mostrarMensagem();
  $('[data-copiar]')?.addEventListener('click', async () => {
    const ok = await copiar($('[data-mensagem-texto]', caixa).textContent);
    $('[data-copiado]', caixa).textContent = ok ? 'Copiada.' : 'Não deu para copiar. Selecione o texto acima.';
  });

  // Lista com filtros, estado na URL
  const form = $('[data-filtros]');
  if (form) {
    const ul = $('[data-cards]');
    const cards = $$('.card', ul);
    const passo = Number(ul.dataset.porVez);
    const vazio = $('[data-vazio]');
    const mais = $('[data-mais]');
    const campos = ['operacao', 'local', 'tipo', 'quartos', 'min', 'max', 'estagio', 'ordem'];
    let limite = passo;

    const passa = (d, f) => {
      if (f.operacao === 'comprar' && d.operacao !== 'comprar') return false;
      if (f.operacao === 'alugar' && d.operacao !== 'alugar') return false;
      if (f.operacao === 'planta' && (d.operacao !== 'comprar' || !d.estagio || d.estagio === 'pronto')) return false;
      if (f.local && !(f.local.includes('/') ? d.local === f.local : d.local.split('/')[0] === f.local)) return false;
      if (f.tipo && d.tipo !== f.tipo) return false;
      if (f.quartos && Number(d.quartos) < Number(f.quartos)) return false;
      if ((f.min || f.max) && !d.preco) return false;
      if (f.min && Number(d.preco) < Number(f.min)) return false;
      if (f.max && Number(d.preco) > Number(f.max)) return false;
      if (f.estagio && d.estagio !== f.estagio) return false;
      return true;
    };
    const ler = () => Object.fromEntries(campos.map((c) => [c, form.elements[c].value]));
    const deUrl = () => {
      const q = new URLSearchParams(location.search);
      for (const c of campos) {
        const s = form.elements[c];
        const v = q.get(c) ?? '';
        s.value = v;
        if (s.selectedIndex < 0) {
          // Bairro valido, mas sem imovel hoje: entra como opcao para o estado ficar honesto.
          if (c === 'local' && /^[a-z0-9-]+(\/[a-z0-9-]+)?$/.test(v)) {
            const nome = v.split('/').reverse().map((x) => x.replace(/-/g, ' ').replace(/(^|\s)\S/g, (l) => l.toUpperCase())).join(', ');
            s.add(new Option(nome, v)); s.value = v;
          } else s.value = '';
        }
      }
    };
    const ordenar = (o) => {
      const n = (c, k) => Number(c.dataset[k]);
      const p = (c, falta) => (c.dataset.preco ? n(c, 'preco') : falta);
      const f = { menor: (a, b) => p(a, Infinity) - p(b, Infinity) || 0, maior: (a, b) => p(b, 0) - p(a, 0), area: (a, b) => n(b, 'area') - n(a, 'area') }[o] || (() => 0);
      return [...cards].sort((a, b) => f(a, b) || n(a, 'ordem') - n(b, 'ordem'));
    };
    // Mede antes, muda, mede depois e anima so a diferenca. Interromper no meio parte de onde o card esta.
    const comMovimento = (mudar) => {
      if (calmo.matches) { mudar(); return; }
      const naTela = (b) => b.bottom > -80 && b.top < innerHeight + 80;
      const antes = new Map();
      $$('.saindo', ul).forEach((c) => c.remove());
      const base = ul.getBoundingClientRect();
      for (const c of cards) if (!c.hidden && !ul.hidden) antes.set(c, c.getBoundingClientRect());
      cards.forEach((c) => c.getAnimations().forEach((a) => a.cancel()));
      mudar();
      let entra = 0;
      const nova = ul.getBoundingClientRect();
      for (const c of cards) {
        const a = antes.get(c);
        if (c.hidden || ul.hidden) {
          if (!a || !naTela(a) || ul.hidden) continue;
          const copia = c.cloneNode(true);
          copia.hidden = false; copia.inert = true; copia.setAttribute('aria-hidden', 'true');
          copia.classList.add('saindo');
          copia.style.cssText = `left:${a.left - base.left}px;top:${a.top - base.top}px;width:${a.width}px;z-index:0`;
          ul.append(copia);
          copia.animate([{ clipPath: 'inset(0)' }, { clipPath: 'inset(0 0 100% 0)' }], { duration: 260, easing: TROCA, fill: 'forwards' }).finished.then(() => copia.remove(), () => copia.remove());
          continue;
        }
        const b = c.getBoundingClientRect();
        if (a) {
          const dx = (a.left - base.left) - (b.left - nova.left);
          const dy = (a.top - base.top) - (b.top - nova.top);
          if ((dx || dy) && (naTela(a) || naTela(b))) c.animate([{ transform: `translate(${dx}px, ${dy}px)`, zIndex: 1 }, { transform: 'none', zIndex: 1 }], { duration: 560, easing: CHEGA });
        } else if (naTela(b)) {
          c.animate([{ clipPath: 'inset(70% 0 0 0)' }, { clipPath: 'inset(0)' }], { duration: 560, easing: CHEGA, delay: Math.min(entra++, 7) * 45, fill: 'backwards' });
        }
      }
    };
    const aplicar = (op = {}) => (op.parado ? aplicarJa(op) : comMovimento(() => aplicarJa(op)));
    const aplicarJa = ({ url = true } = {}) => {
      const f = ler();
      const ativos = campos.filter((c) => c !== 'ordem' && f[c]);
      const certos = new Set(cards.filter((c) => passa(c.dataset, f)));
      let k = 0;
      for (const c of ordenar(f.ordem)) {
        ul.append(c);
        c.hidden = !certos.has(c) || ++k > limite;
      }
      const n = certos.size;
      $('[data-contagem]').textContent = `${n} ${n === 1 ? 'imóvel' : 'imóveis'}`;
      $('[data-n-filtros]').textContent = ativos.length ? ` (${ativos.length} ${ativos.length === 1 ? 'ativo' : 'ativos'})` : '';
      $('[data-limpar]').hidden = !ativos.length && !f.ordem;
      mais.hidden = n <= limite;
      vazio.hidden = n > 0;
      ul.hidden = n === 0;
      if (!n) {
        const lista = $('[data-sugestoes]');
        lista.replaceChildren();
        for (const c of ativos) {
          const q = cards.filter((x) => passa(x.dataset, { ...f, [c]: '' })).length;
          if (!q) continue;
          const b = document.createElement('button');
          b.type = 'button'; b.className = 'sugestao';
          const s = form.elements[c];
          b.textContent = `${s.labels[0].textContent}: ${s.selectedOptions[0].textContent}. Sem ele, ${q} ${q === 1 ? 'imóvel' : 'imóveis'}`;
          b.addEventListener('click', () => { s.value = ''; limite = passo; aplicar(); s.focus({ preventScroll: true }); });
          const li = document.createElement('li'); li.append(b); lista.append(li);
        }
        $('[data-sugestoes-bloco]').hidden = !lista.children.length;
      }
      if (url) {
        const q = new URLSearchParams();
        for (const c of campos) if (f[c]) q.set(c, f[c]);
        const s = q.toString().replace(/%2F/g, '/');
        history.replaceState(null, '', s ? `?${s}` : location.pathname);
      }
      guarda.por('nh-lista', location.pathname + location.search);
    };
    form.addEventListener('change', () => { limite = passo; aplicar(); });
    form.addEventListener('submit', (ev) => { ev.preventDefault(); aplicar(); });
    form.addEventListener('reset', (ev) => {
      ev.preventDefault();
      for (const c of campos) form.elements[c].value = '';
      limite = passo; aplicar(); form.elements.operacao.focus();
    });
    mais.addEventListener('click', () => {
      const antes = limite; limite += passo; aplicar();
      $$('.card:not([hidden]) a', ul)[antes]?.focus();
    });
    addEventListener('pageshow', () => { deUrl(); aplicar({ url: false, parado: true }); });
    if (matchMedia('(max-width: 699px)').matches) $('.filtros').open = false;
    deUrl(); aplicar({ url: false, parado: true });
  }
  const voltar = $('[data-voltar]');
  const lista = guarda.ler('nh-lista');
  if (voltar && lista?.startsWith('/imoveis/?')) { voltar.href = lista; voltar.textContent = 'Voltar para a sua busca'; }

  // Galeria
  const visor = $('[data-visor]');
  if (visor) {
    const quadros = $$('[data-ampliar]');
    const img = $('[data-visor-img]', visor);
    let atual = 0;
    let origem = null;
    const ir = (k) => {
      atual = (k + quadros.length) % quadros.length;
      const q = quadros[atual];
      img.src = q.dataset.cheia;
      img.alt = $('img', q).alt;
      $('[data-visor-legenda]', visor).textContent = q.dataset.legenda;
      $$('[data-visor-passo]', visor).forEach((b) => { b.hidden = quadros.length < 2; });
    };
    const abrir = (k, de) => { origem = de; ir(k); visor.showModal(); };
    quadros.forEach((q, k) => q.addEventListener('click', () => abrir(k, q)));
    $('[data-ampliar-tudo]')?.addEventListener('click', (ev) => abrir(0, ev.currentTarget));
    $('[data-visor-fechar]', visor).addEventListener('click', () => visor.close());
    $$('[data-visor-passo]', visor).forEach((b) => b.addEventListener('click', () => ir(atual + Number(b.dataset.visorPasso))));
    visor.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowRight') { ev.preventDefault(); ir(atual + 1); }
      if (ev.key === 'ArrowLeft') { ev.preventDefault(); ir(atual - 1); }
    });
    visor.addEventListener('close', () => { img.removeAttribute('src'); origem?.focus(); });
    const palco = $('.visor-palco', visor);
    palco.addEventListener('click', (ev) => { if (ev.target === palco) visor.close(); });
    let x0 = null;
    palco.addEventListener('pointerdown', (ev) => { x0 = ev.clientX; });
    palco.addEventListener('pointerup', (ev) => {
      if (x0 === null) return;
      const d = ev.clientX - x0; x0 = null;
      if (Math.abs(d) > 50) ir(atual + (d < 0 ? 1 : -1));
    });

    // Barra: fio de leitura, secao atual e entrada quando prende no topo
    const barra = $('[data-barra]');
    const fio = $('[data-fio]');
    const elos = $$('nav a', barra);
    const alvos = elos.map((a) => $(a.hash));
    const corpo = $('.ficha-corpo');
    new IntersectionObserver(([x]) => barra.classList.toggle('presa', !x.isIntersecting && x.boundingClientRect.top < 0)).observe($('[data-sentinela]'));
    let pedido = 0;
    const lerBarra = () => {
      pedido = 0;
      const c = corpo.getBoundingClientRect();
      fio.style.transform = `scaleX(${prende((80 - c.top) / Math.max(1, c.height - innerHeight + 80))})`;
      let k = 0;
      alvos.forEach((t, i) => { if (t && t.getBoundingClientRect().top < innerHeight * .4) k = i; });
      elos.forEach((a, i) => { if (i === k) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    };
    addEventListener('scroll', () => { pedido ||= requestAnimationFrame(lerBarra); }, { passive: true });
    lerBarra();

    const trilho = $('.galeria-trilho');
    const setas = $('.setas');
    if (trilho && setas) {
      const ver = () => { setas.hidden = trilho.scrollWidth <= trilho.clientWidth + 4; };
      new ResizeObserver(ver).observe(trilho);
      $$('img', trilho).forEach((i) => i.addEventListener('load', ver));
      $$('[data-rolar]').forEach((b) => b.addEventListener('click', () => trilho.scrollBy({ left: Number(b.dataset.rolar) * trilho.clientWidth * 0.7, behavior: calmo.matches ? 'auto' : 'smooth' })));
      // Arraste com inercia no mouse. No toque, a rolagem do proprio aparelho ja faz isso.
      let mao = null;
      let quadro = 0;
      let andou = 0;
      trilho.addEventListener('pointerdown', (ev) => {
        if (ev.pointerType !== 'mouse' || ev.button) return;
        cancelAnimationFrame(quadro);
        andou = 0;
        mao = { x: ev.clientX, s: trilho.scrollLeft, t: performance.now(), v: 0, ux: ev.clientX };
      });
      addEventListener('pointermove', (ev) => {
        if (!mao) return;
        const d = ev.clientX - mao.x;
        andou = Math.max(andou, Math.abs(d));
        if (andou < 6) return;
        trilho.classList.add('arrasta');
        const t = performance.now();
        const dt = Math.max(1, t - mao.t);
        mao.v = mistura(mao.v, (mao.ux - ev.clientX) / dt, Math.min(1, dt / 40));
        mao.t = t; mao.ux = ev.clientX;
        trilho.scrollLeft = mao.s - d;
      });
      const soltar = () => {
        if (!mao) return;
        let v = performance.now() - mao.t > 90 ? 0 : mao.v;
        mao = null;
        if (calmo.matches || Math.abs(v) < .05) { trilho.classList.remove('arrasta'); return; }
        let t0 = performance.now();
        let pos = trilho.scrollLeft;
        const passo = (t) => {
          const dt = prende(t - t0, 0, 100); t0 = t;
          pos += v * 260 * (1 - Math.exp(-dt / 260));
          v *= Math.exp(-dt / 260);
          trilho.scrollLeft = pos;
          if (Math.abs(v) > .02 && pos > 0 && pos < trilho.scrollWidth - trilho.clientWidth) quadro = requestAnimationFrame(passo);
          else trilho.classList.remove('arrasta');
        };
        quadro = requestAnimationFrame(passo);
      };
      addEventListener('pointerup', soltar);
      addEventListener('pointercancel', soltar);
      trilho.addEventListener('wheel', () => { cancelAnimationFrame(quadro); trilho.classList.remove('arrasta'); }, { passive: true });
      trilho.addEventListener('dragstart', (ev) => ev.preventDefault());
      trilho.addEventListener('click', (ev) => { if (andou >= 6) { ev.preventDefault(); ev.stopPropagation(); andou = 0; } }, true);
      trilho.addEventListener('keydown', (ev) => {
        if (ev.target !== trilho || !/^Arrow(Left|Right)$/.test(ev.key)) return;
        ev.preventDefault();
        trilho.scrollBy({ left: (ev.key === 'ArrowRight' ? 1 : -1) * 320, behavior: calmo.matches ? 'auto' : 'smooth' });
      });
    }
  }

  // Cena da abertura: a torre mais alta abre a tela inteira e a pagina anda pela sede
  const cena = $('[data-cena]');
  if (cena) {
    const palco = $('[data-palco]');
    const tela = $('[data-tela]');
    const foto = $('[data-tela-foto] img');
    const percurso = $('[data-percurso]');
    const torre = $('[data-torre]');
    const torreImg = $('img', torre);
    const empurra = $$('[data-empurra]');
    const paineis = $$('[data-painel]');
    const ABRE = .27; // fatia da rolagem que abre a torre
    const OLHA = .15; // fatia em que o olhar sobe da caneca para o salao, so em tela larga
    const FOCO = .637; // meio do corte ao abrir: mao e caneca inteiras
    const SALAO = .4; // meio do corte depois de levantar o olhar
    let m = null;
    let atual = 0;
    let t0 = 0;
    let quadro = 0;
    let acesa = false;
    const vivo = () => document.documentElement.classList.contains('viva');
    const caber = (w, h, fx, fy) => {
      const e = Math.max(w / 9, h / 16);
      const iw = e * 9; const ih = e * 16;
      return { w: iw, x: (w - iw) * fx, y: (h - ih) * fy };
    };
    const limpar = () => {
      cancelAnimationFrame(quadro); quadro = 0; m = null; acesa = false;
      tela.classList.remove('acesa');
      [tela, foto, percurso, ...empurra, ...paineis].forEach((x) => x.removeAttribute('style'));
      palco.style.removeProperty('--topo-palco');
    };
    const medir = () => {
      if (!vivo()) { if (m) limpar(); return; }
      const topo = tela.offsetTop; // = altura do palco menos 100svh
      palco.style.setProperty('--topo-palco', `${-topo}px`);
      const T = tela.getBoundingClientRect();
      // Caixa da torre sem depender da rolagem nem do empurrao
      const R = torre.getBoundingClientRect();
      const W = tela.clientWidth; const H = tela.clientHeight;
      const x0 = R.left - T.left; const y0 = R.top - T.top;
      const pos = getComputedStyle(torreImg).objectPosition.split(' ').map((v) => parseFloat(v) / 100);
      const c0 = caber(R.width, R.height, pos[0], pos[1]);
      const e = Math.max(W / 9, H / 16);
      const fw = e * 9; const fh = e * 16;
      const f = { w: fw, x: (W - fw) / 2, y: prende(H / 2 - fh * FOCO, H - fh, 0), sobe: prende(H / 2 - fh * SALAO, H - fh, 0) };
      const olha = f.sobe - f.y > H * .08 ? OLHA : 0;
      const inicio = cena.getBoundingClientRect().top + scrollY + topo;
      foto.style.width = `${fw}px`; foto.style.height = `${fh}px`;
      m = {
        W, H, topo, inicio, curso: cena.offsetHeight - palco.offsetHeight - parseFloat(getComputedStyle(cena).paddingBottom),
        x0, y0, dir: W - x0 - R.width, base: H - y0 - R.height,
        anda: ABRE + olha, olha, s0: c0.w / fw, ix: x0 + c0.x, iy: y0 + c0.y, f,
        larg: percurso.offsetWidth, paineis: paineis.map((p) => ({ el: p, x: 0, w: p.offsetWidth, c: -1 })),
      };
      const px = percurso.getBoundingClientRect().left;
      m.paineis.forEach((p) => { p.x = p.el.getBoundingClientRect().left - px; });
      desenhar(atual);
    };
    const alvo = () => prende((scrollY - m.inicio) / m.curso);
    const desenhar = (p) => {
      const ligada = p > .0005;
      if (ligada !== acesa) {
        acesa = ligada;
        tela.classList.toggle('acesa', ligada);
        // Quem rola antes do fim da entrada nao ve salto: a torre termina na hora
        if (ligada) torre.getAnimations().forEach((a) => a.finish());
      }
      const a = prende(p / ABRE);
      const k = a * a * (3 - 2 * a);
      const v = m.olha ? prende((p - ABRE * .92) / (m.olha + .1)) : 0;
      const olhar = v * v * (3 - 2 * v);
      const b = prende((p - m.anda) / (1 - m.anda));
      if (a < 1) {
        const esq = m.x0 * (1 - k);
        tela.style.clipPath = `inset(${m.y0 * (1 - k)}px ${m.dir * (1 - k)}px ${m.base * (1 - k)}px ${esq}px)`;
        empurra.forEach((x) => { x.style.transform = `translate3d(${esq - m.x0}px, 0, 0)`; });
      } else if (tela.style.clipPath !== 'none') {
        tela.style.clipPath = 'none';
        empurra.forEach((x) => { x.style.transform = `translate3d(${-m.x0}px, 0, 0)`; });
      }
      const x = m.W - b * m.larg;
      const s = mistura(m.s0, 1, k);
      // Na segunda parte a foto anda mais devagar que o percurso que passa por cima dela
      foto.style.transform = `translate3d(${mistura(m.ix, m.f.x, k) - b * m.larg * .28}px, ${mistura(m.iy, mistura(m.f.y, m.f.sobe, olhar), k)}px, 0) scale(${s})`;
      percurso.style.transform = `translate3d(${x}px, 0, 0)`;
      for (const q of m.paineis) {
        const u = prende((m.W - (x + q.x)) / Math.min(m.W * .5 + q.w * .3, m.larg - q.x));
        const c = Math.round((1 - (1 - (1 - u) ** 2.2)) * 640) / 10;
        if (c !== q.c) { q.c = c; q.el.style.clipPath = `inset(${c}% 0 0 0)`; }
      }
    };
    const passo = (t) => {
      quadro = 0;
      if (!m) return;
      const para = alvo();
      const dt = t0 ? t - t0 : 16; t0 = t;
      atual = Math.abs(para - atual) > .5 ? para : segue(atual, para, dt, 70);
      if (Math.abs(para - atual) < .0004) atual = para;
      desenhar(atual);
      if (atual !== para) quadro = requestAnimationFrame(passo); else t0 = 0;
    };
    const pedir = () => { if (m && !quadro && (atual !== alvo())) quadro = requestAnimationFrame(passo); };
    const recomecar = () => { medir(); if (m) { atual = alvo(); desenhar(atual); } };
    addEventListener('scroll', pedir, { passive: true });
    addEventListener('resize', () => {
      // A barra de endereco do celular muda innerHeight, mas nao svh nem lvh: a cena continua valendo.
      if (m && vivo() && tela.clientWidth === m.W && tela.clientHeight === m.H && tela.offsetTop === m.topo) return;
      requestAnimationFrame(recomecar);
    });
    new MutationObserver(() => requestAnimationFrame(recomecar)).observe(document.documentElement, { attributeFilter: ['class'] });
    addEventListener('pageshow', recomecar);
    document.fonts?.ready.then(recomecar);
    // Teclado: quem chega ao texto da sede pelo Tab ve a parte certa do percurso
    percurso.addEventListener('focusin', () => {
      if (!m || (atual > m.anda + .12 && atual < m.anda + .4)) return;
      const p = m.anda + (1 - m.anda) * prende((m.W * .96) / m.larg, .1, .4);
      scrollTo({ top: m.inicio + p * m.curso, behavior: 'instant' });
    });
    tela.addEventListener('scroll', () => { tela.scrollTo(0, 0); });
    recomecar();
  }

  // Fotos sobem da linha na primeira vez que aparecem. O recorte comeca com parte da foto ja visivel.
  if (!calmo.matches) {
    const olho = new IntersectionObserver((xs) => {
      for (const x of xs) {
        if (!x.isIntersecting) continue;
        olho.unobserve(x.target);
        if (x.boundingClientRect.top < innerHeight * .3) continue;
        const pai = x.target.closest('.cards');
        if (pai) x.target.style.setProperty('--col', Math.round((x.boundingClientRect.left - pai.getBoundingClientRect().left) / Math.max(1, x.boundingClientRect.width)));
        x.target.classList.add('entra');
      }
    }, { rootMargin: '0px 0px -4% 0px' });
    $$('.card-foto, [data-revelar]').forEach((x) => { if (x.getBoundingClientRect().top > innerHeight) olho.observe(x); });

    const regua = new IntersectionObserver((xs) => {
      for (const x of xs) if (x.isIntersecting) { regua.unobserve(x.target); [...x.target.children].forEach((d, k) => d.style.setProperty('--n', k)); x.target.classList.add('traca'); }
    });
    $$('.linhas').forEach((x) => { if (x.getBoundingClientRect().top > innerHeight) regua.observe(x); });
  }

  // Segunda foto do imovel no mouse
  const mouse = matchMedia('(hover: hover) and (pointer: fine)');
  document.addEventListener('pointerover', async (ev) => {
    if (ev.pointerType !== 'mouse' || !mouse.matches) return;
    const a = ev.target.closest('.card a');
    if (!a || a.dataset.dentro) return;
    const q = $('.card-foto[data-segunda]', a);
    if (!q) return;
    a.dataset.dentro = '1';
    a.addEventListener('pointerleave', () => {
      delete a.dataset.dentro;
      const s = $('.segunda', q);
      if (!s) return;
      if (calmo.matches) { s.remove(); return; }
      s.animate([{ clipPath: getComputedStyle(s).clipPath }, { clipPath: 'inset(100% 0 0 0)' }], { duration: 320, easing: TROCA, fill: 'forwards' }).finished.then(() => s.remove(), () => {});
    }, { once: true });
    const img = new Image();
    img.src = q.dataset.segunda; img.alt = ''; img.className = 'segunda';
    try { await img.decode(); } catch { return; }
    if (!a.dataset.dentro) return;
    $$('.segunda', q).forEach((x) => x.remove());
    $('img', q).after(img);
    if (!calmo.matches) img.animate([{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0)' }], { duration: 480, easing: CHEGA });
  });

  // Regioes: foto de um imovel da regiao acompanha o cursor
  const reg = $('.regioes ul');
  if (reg && mouse.matches && !calmo.matches) {
    const caixaFoto = document.createElement('div');
    caixaFoto.className = 'segue'; caixaFoto.setAttribute('aria-hidden', 'true');
    document.body.append(caixaFoto);
    const pos = { x: 0, y: 0, ax: 0, ay: 0 };
    let anda = 0; let tu = 0; let dona = null;
    const passo = (t) => {
      const dt = tu ? t - tu : 16; tu = t;
      pos.x = segue(pos.x, pos.ax, dt, 90); pos.y = segue(pos.y, pos.ay, dt, 90);
      caixaFoto.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`;
      if (Math.abs(pos.x - pos.ax) + Math.abs(pos.y - pos.ay) > .3) anda = requestAnimationFrame(passo); else { anda = 0; tu = 0; }
    };
    const mirar = (ev) => {
      // A direita do cursor, presa dentro da janela
      pos.ax = prende(ev.clientX + 28, 8, innerWidth - 240);
      pos.ay = prende(ev.clientY - 152, 8, innerHeight - 312);
    };
    reg.addEventListener('pointermove', (ev) => {
      if (ev.pointerType !== 'mouse') return;
      mirar(ev);
      const a = ev.target.closest('a');
      if (a !== dona) {
        dona = a;
        const f = a?.dataset.foto;
        if (f) {
          if (!caixaFoto.classList.contains('aberta')) { pos.x = pos.ax; pos.y = pos.ay; }
          const img = new Image(); img.src = f; img.alt = '';
          caixaFoto.append(img);
          $('span', caixaFoto)?.remove();
          if ('demo' in a.dataset) { const s = document.createElement('span'); s.textContent = 'Exemplo'; caixaFoto.append(s); }
          while ($$('img', caixaFoto).length > 3) $('img', caixaFoto).remove();
        }
        caixaFoto.classList.toggle('aberta', Boolean(f));
      }
      anda ||= requestAnimationFrame(passo);
    });
    reg.addEventListener('pointerleave', () => { dona = null; caixaFoto.classList.remove('aberta'); });
    addEventListener('scroll', () => { if (dona) { dona = null; caixaFoto.classList.remove('aberta'); } }, { passive: true });
  }

  // Simbolo do bloco dourado: as torres saem do chao conforme a pagina rola
  const pecas = $$('.peca');
  if (pecas.length && !calmo.matches) {
    const bloco = $('.proprietario');
    const chao = $('.peca-chao');
    const svg = pecas[0].ownerSVGElement;
    chao.style.transformOrigin = '220.6px 0';
    let alvo = 0; let agora = -1; let tq = 0; let q = 0;
    const lerAlvo = () => { const r = svg.getBoundingClientRect(); alvo = prende((innerHeight - r.top) / (r.height + innerHeight * .28)); };
    const desenha = () => {
      chao.style.transform = `scaleX(${prende(agora / .3)})`;
      pecas.forEach((x, k) => {
        const u = prende((agora - .14 - k * .13) / .46);
        x.style.transform = `translateY(${(1 - (1 - (1 - u) ** 3)) * 380}px)`;
      });
    };
    const passo = (t) => {
      const dt = tq ? t - tq : 16; tq = t;
      agora = agora < 0 ? alvo : segue(agora, alvo, dt, 90);
      if (Math.abs(alvo - agora) < .001) agora = alvo;
      desenha();
      if (agora !== alvo) q = requestAnimationFrame(passo); else { q = 0; tq = 0; }
    };
    const rolou = () => { if (!bloco.dataset.perto && agora >= 0) return; lerAlvo(); if (agora !== alvo && !q) q = requestAnimationFrame(passo); };
    new IntersectionObserver(([x]) => { if (x.isIntersecting) bloco.dataset.perto = '1'; else delete bloco.dataset.perto; rolou(); lerAlvo(); }, { rootMargin: '20% 0px' }).observe(bloco);
    addEventListener('scroll', rolou, { passive: true });
    addEventListener('resize', rolou);
    rolou();
  }

  // Vender: monta a mensagem
  const fv = $('[data-vender]');
  if (fv) {
    const v = (n) => fv.elements[n].value.trim().replace(/\s+/g, ' ');
    const erro = $('#v-erro');
    const montar = () => {
      const artigo = /^(Cobertura|Casa|Sala)/.test(v('tipo')) ? 'uma' : 'um';
      const oque = `${artigo} ${v('tipo').toLowerCase()}`;
      const inicio = { Vender: `Quero vender ${oque}`, Permutar: `Quero permutar ${oque}` }[v('objetivo')] || `Tenho ${oque} e ainda estou decidindo o que fazer`;
      const q = parseInt(v('quartos'), 10);
      const a = v('area').replace(/[^\d.,]/g, '');
      const det = [q > 0 && `${q} ${q === 1 ? 'quarto' : 'quartos'}`, a && `${a} m² privativos`].filter(Boolean).join(', ');
      return `Olá! ${inicio}${v('bairro') ? `, em ${v('bairro')}` : ''}.${det ? ` ${det[0].toUpperCase()}${det.slice(1)}.` : ''}${v('obs') ? ` ${v('obs')}` : ''}`;
    };
    const atualizar = () => {
      $('[data-previa]').textContent = montar();
      if (v('bairro')) { erro.hidden = true; fv.elements.bairro.removeAttribute('aria-invalid'); }
      $('[data-status]').textContent = '';
    };
    fv.noValidate = true;
    fv.addEventListener('input', atualizar);
    fv.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!v('bairro')) { erro.hidden = false; fv.elements.bairro.setAttribute('aria-invalid', 'true'); fv.elements.bairro.focus(); return; }
      const m = montar();
      if (fv.dataset.zap) { window.open(`https://wa.me/${fv.dataset.zap}?text=${encodeURIComponent(m)}`, '_blank', 'noopener'); return; }
      $('[data-status]').textContent = (await copiar(m)) ? 'Mensagem copiada. Agora é só colar no direct do Instagram.' : 'Não deu para copiar. Selecione o texto da mensagem acima.';
    });
    atualizar();
  }
})();
