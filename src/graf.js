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
    let tip = alvo.querySelector('.gx-tip'); if (tip) tip.remove();
    tip = document.createElement('div'); tip.className = 'gx-tip'; tip.hidden = true; alvo.appendChild(tip);
    svg.style.touchAction = 'pan-y';
    const esconde = () => { g.style.display = 'none'; tip.hidden = true; };
    const move = (ev) => {
      const r = svg.getBoundingClientRect(); if (!r.width) return;
      const k = r.width / cfg.W, xs = (ev.clientX - r.left) / k, ys = (ev.clientY - r.top) / k;
      if (xs < cfg.x0 - 6 || xs > cfg.x1 + 6 || ys < 0 || ys > cfg.H) { esconde(); return; }
      const i = cfg.idx(xs); if (i === null || i === undefined) { esconde(); return; }
      const inf = cfg.info(i); if (!inf) { esconde(); return; }
      g.style.display = '';
      lin.setAttribute('x1', inf.x); lin.setAttribute('x2', inf.x);
      while (g.children.length > 1) g.removeChild(g.lastChild);
      (inf.pts || []).forEach((p) => {
        const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', inf.x); c.setAttribute('cy', p.y); c.setAttribute('r', p.r || 4.5);
        c.setAttribute('fill', 'var(--card)'); c.setAttribute('stroke', p.cor || 'var(--acento)'); c.setAttribute('stroke-width', 2.5); g.appendChild(c);
      });
      tip.innerHTML = inf.html; tip.hidden = false;
      const aw = alvo.clientWidth, tw = tip.offsetWidth, px = inf.x * k;
      let left = px + 14; if (left + tw > aw - 4) left = px - tw - 14; if (left < 4) left = 4;
      tip.style.left = left + 'px';
      const ymin = Math.min.apply(null, (inf.pts || [{ y: cfg.T }]).map((p) => p.y)) * k;
      tip.style.top = Math.max(2, Math.min(alvo.clientHeight - tip.offsetHeight - 2, ymin - tip.offsetHeight / 2)) + 'px';
    };
    alvo.onpointermove = move; alvo.onpointerdown = move; alvo.onpointerleave = esconde; alvo.onpointercancel = esconde;
  }

  // ---------- dica flutuante: qualquer elemento (HTML ou SVG) com data-tip ----------
  let tipEl = null;
  function dicaGlobal() {
    if (typeof document === 'undefined' || tipEl) return;
    tipEl = document.createElement('div'); tipEl.className = 'gx-tip gx-tip-fixo'; tipEl.hidden = true; document.body.appendChild(tipEl);
    const pos = (ev) => {
      const w = tipEl.offsetWidth, h = tipEl.offsetHeight, vw = document.documentElement.clientWidth;
      let x = ev.clientX + 14, y = ev.clientY + 14;
      if (x + w > vw - 6) x = ev.clientX - w - 14; if (y + h > window.innerHeight - 6) y = ev.clientY - h - 14;
      tipEl.style.left = Math.max(4, x) + 'px'; tipEl.style.top = Math.max(4, y) + 'px';
    };
    document.addEventListener('pointermove', (ev) => {
      const t = ev.target && ev.target.closest ? ev.target.closest('[data-tip]') : null;
      if (!t) { tipEl.hidden = true; return; }
      if (tipEl.dataset.de !== t.getAttribute('data-tip')) { tipEl.dataset.de = t.getAttribute('data-tip'); tipEl.innerHTML = t.getAttribute('data-tip'); }
      tipEl.hidden = false; pos(ev);
    }, { passive: true });
    document.addEventListener('pointerleave', () => { tipEl.hidden = true; }, true);
    document.addEventListener('scroll', () => { tipEl.hidden = true; }, { passive: true, capture: true });
  }

  const api = { suave, faixa, cursor, dicaGlobal };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Graf = api;
})(typeof window !== 'undefined' ? window : globalThis);
