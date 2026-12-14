// Ferramentas comuns dos gráficos do app: curva suave, linha vertical que segue o mouse/dedo com os valores,
// dica flutuante (data-tip) e animações de entrada. Sem dependência do resto do app.
(function (root) {
  'use strict';
  const f1 = (v) => (Math.round(v * 10) / 10).toString();

  // Curva monotônica (Fritsch–Carlson): passa por todos os pontos, sem "ondas" fora da série.
  // pts = [[x, y], ...] com x crescente. Devolve o "d" de um <path> (começa com M).
  function suave(pts, continua) {
    const n = pts.length;
    if (!n) return '';
    const mv = continua ? 'L' : 'M';
    if (n === 1) return mv + f1(pts[0][0]) + ',' + f1(pts[0][1]);
    const dx = [], m = [];
    for (let i = 0; i < n - 1; i++) { dx.push(pts[i + 1][0] - pts[i][0]); m.push(dx[i] === 0 ? 0 : (pts[i + 1][1] - pts[i][1]) / dx[i]); }
    const t = [m[0]];
    for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2);
    t.push(m[n - 2]);
    for (let i = 0; i < n - 1; i++) {
      if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
      const a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b;
      if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
    }
    let d = mv + f1(pts[0][0]) + ',' + f1(pts[0][1]);
    for (let i = 0; i < n - 1; i++) {
      const h = dx[i] / 3;
      d += 'C' + f1(pts[i][0] + h) + ',' + f1(pts[i][1] + t[i] * h) + ' ' + f1(pts[i + 1][0] - h) + ',' + f1(pts[i + 1][1] - t[i + 1] * h) + ' ' + f1(pts[i + 1][0]) + ',' + f1(pts[i + 1][1]);
    }
    return d;
  }
  // Faixa entre duas curvas (de cima e de baixo), também suave.
  function faixa(cima, baixo) { return suave(cima) + suave(baixo.slice().reverse(), true) + 'Z'; }

  // ---------- linha vertical com valores ----------
  // cfg: { alvo (div position:relative com o <svg>), W, H (viewBox), x0, x1 (área útil em coords do SVG), T, B,
  //        idx(xSvg) -> índice ou null, info(i) -> { x, pts: [{ y, cor, r }], html } }
  function cursor(cfg) {
    const alvo = cfg.alvo, svg = alvo.querySelector('svg'); if (!svg) return;
    alvo.style.position = 'relative';
    const NS = 'http://www.w3.org/2000/svg';
    const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'gx-cur'); g.setAttribute('pointer-events', 'none'); g.style.display = 'none';
    const lin = document.createElementNS(NS, 'line'); lin.setAttribute('y1', cfg.T); lin.setAttribute('y2', cfg.H - cfg.B); g.appendChild(lin);
    svg.appendChild(g);
    // faixa de leitura FIXA acima do gráfico: os valores aparecem ali, nunca por cima das linhas ou dos rótulos
    let lei = alvo.querySelector('.gx-leitura'); if (lei) lei.remove();
    const toque = typeof matchMedia !== 'undefined' && matchMedia('(hover: none)').matches;
    // com mouse e cfg.flutuante: sem faixa em cima; uma dica acompanha a linha vertical sem encostar nas curvas
    const flut = !!cfg.flutuante && !toque; let dica = alvo.querySelector('.gx-flut'); if (dica) dica.remove();
    if (flut) { dica = document.createElement('div'); dica.className = 'gx-flut'; dica.hidden = true; dica.setAttribute('aria-hidden', 'true'); alvo.appendChild(dica); lei = document.createElement('div'); lei.hidden = true; }
    else { lei = document.createElement('div'); lei.className = 'gx-leitura'; alvo.insertBefore(lei, svg); }
    const ocioso = () => { lei.classList.add('ocioso'); lei.innerHTML = cfg.ocioso || `<span>${toque ? 'Toque' : 'Passe o mouse'} no gráfico para ler os valores</span>`; };
    ocioso();
    svg.style.touchAction = 'pan-y';
    const esconde = () => { g.style.display = 'none'; ocioso(); if (flut) { dica.hidden = true; alvo.classList.remove('lendo'); } };
    // posição da dica: ao lado da linha vertical, acima ou abaixo de todas as curvas que passam por baixo dela
    const posicionar = (X, i) => {
      const so = svg.getBoundingClientRect(), ao = alvo.getBoundingClientRect(), k = so.width / cfg.W, ox = so.left - ao.left, oy = so.top - ao.top;
      const w = dica.offsetWidth, h = dica.offsetHeight, cx = ox + X * k, topo = oy + cfg.T * k + 2, fundo = oy + (cfg.H - cfg.B) * k - 2;
      const opcoes = [];
      [['d', cx + 14], ['e', cx - 14 - w]].forEach(([lado, bx]) => {
        if (bx < ox + 2 || bx + w > ox + so.width - 2) return;
        const a = cfg.idx((bx - ox) / k), b = cfg.idx((bx + w - ox) / k); let lo = Infinity, hi = -Infinity;
        for (let d = Math.min(a, b); d <= Math.max(a, b); d++) cfg.flutuante.curvas(d).forEach((v) => { if (v === null || v === undefined || !isFinite(v)) return; const yy = oy + v * k; if (yy < lo) lo = yy; if (yy > hi) hi = yy; });
        if (lo === Infinity) { lo = hi = (topo + fundo) / 2; }
        const ac = lo - h - 10, ab = hi + 10;
        if (ac >= topo) opcoes.push({ x: bx, y: ac, folga: 0 });
        if (ab + h <= fundo) opcoes.push({ x: bx, y: ab, folga: 1 });
      });
      const o = opcoes[0] || { x: Math.max(ox + 2, Math.min(ox + so.width - w - 2, cx + 14)), y: topo };
      dica.style.left = Math.round(o.x) + 'px'; dica.style.top = Math.round(o.y) + 'px';
    };
    const move = (ev) => {
      const r = svg.getBoundingClientRect(); if (!r.width) return;
      const k = r.width / cfg.W, xs = (ev.clientX - r.left) / k, ys = (ev.clientY - r.top) / k;
      if (xs < cfg.x0 - 6 || xs > cfg.x1 + 6 || ys < 0 || ys > cfg.H) { esconde(); return; }
      const i = cfg.idx(xs); if (i === null || i === undefined) { esconde(); return; }
      const inf = cfg.info(i, ev); if (!inf) { esconde(); return; }
      g.style.display = '';
      lin.setAttribute('x1', inf.x); lin.setAttribute('x2', inf.x);
      while (g.children.length > 1) g.removeChild(g.lastChild);
      (inf.pts || []).forEach((p) => {
        const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', p.x !== undefined ? p.x : inf.x); c.setAttribute('cy', p.y); c.setAttribute('r', p.r || 4.5);
        c.setAttribute('fill', 'var(--card)'); c.setAttribute('stroke', p.cor || 'var(--acento)'); c.setAttribute('stroke-width', 2.5); g.appendChild(c);
      });
      lei.classList.remove('ocioso'); lei.innerHTML = inf.html;
      if (flut) { dica.innerHTML = inf.html; dica.hidden = false; alvo.classList.add('lendo'); posicionar(inf.x, i); }
    };
    // no toque o pointerleave vem logo depois de soltar o dedo: a leitura fica até o próximo toque (só o mouse esconde ao sair)
    alvo.onpointermove = move; alvo.onpointerdown = move; alvo.onpointerleave = (ev) => { if (!ev.pointerType || ev.pointerType === 'mouse') esconde(); }; alvo.onpointercancel = esconde;
  }

  // ---------- dica flutuante: qualquer elemento (HTML ou SVG) com data-tip ----------
  let tipEl = null;
  function dicaGlobal() {
    if (typeof document === 'undefined' || tipEl) return;
    tipEl = document.createElement('div'); tipEl.className = 'gx-tip gx-tip-fixo'; tipEl.hidden = true; document.body.appendChild(tipEl);
    const pos = (ev) => {
      const w = tipEl.offsetWidth, h = tipEl.offsetHeight, vw = document.documentElement.clientWidth;
      let x = ev.clientX + 14, y = ev.clientY - h - 16;
      if (x + w > vw - 6) x = ev.clientX - w - 14; if (y < 6) y = ev.clientY + 20;
      tipEl.style.left = Math.max(4, x) + 'px'; tipEl.style.top = Math.max(4, y) + 'px';
    };
    const mostra = (t, ev) => { if (tipEl.dataset.de !== t.getAttribute('data-tip')) { tipEl.dataset.de = t.getAttribute('data-tip'); tipEl.innerHTML = t.getAttribute('data-tip'); } tipEl.hidden = false; pos(ev); };
    const alvoDe = (ev) => (ev.target && ev.target.closest ? ev.target.closest('[data-tip]') : null);
    document.addEventListener('pointermove', (ev) => {
      if (ev.pointerType && ev.pointerType !== 'mouse') return;
      const t = alvoDe(ev); if (!t) { tipEl.hidden = true; return; }
      mostra(t, ev);
    }, { passive: true });
    // toque: tocar num elemento com dica abre a dica ali; tocar fora (ou rolar) fecha
    document.addEventListener('pointerup', (ev) => {
      if (!ev.pointerType || ev.pointerType === 'mouse') return;
      const t = alvoDe(ev); if (!t) { tipEl.hidden = true; return; }
      mostra(t, ev);
    }, { passive: true });
    document.addEventListener('pointerleave', (ev) => { if (!ev.pointerType || ev.pointerType === 'mouse') tipEl.hidden = true; }, true);
    document.addEventListener('scroll', () => { tipEl.hidden = true; }, { passive: true, capture: true });
  }

  const api = { suave, faixa, cursor, dicaGlobal };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Graf = api;
})(typeof window !== 'undefined' ? window : globalThis);
