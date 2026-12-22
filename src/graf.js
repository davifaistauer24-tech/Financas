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
  // v0.74 · Ritmo: alisa uma série acumulada (v[0..n], v[0] = começo) sem mudar o começo nem o fim.
  // Os acréscimos de cada dia passam por um filtro gaussiano (sigma em dias; perto das pontas o peso é refeito só com
  // os dias que existem) e são reescalados para somar o mesmo total: a curva continua saindo de v[0] e chegando em v[n],
  // só que sem os degraus de cada compra. Devolve a série alisada e a inclinação no fim (por dia).
  function alisar(v, sigma) {
    const n = v.length - 1; if (n < 2 || !(sigma > 0)) return { v: v.slice(), fim: n >= 1 ? v[n] - v[n - 1] : 0, ini: n >= 1 ? v[1] - v[0] : 0 };
    const inc = []; for (let d = 1; d <= n; d++) inc.push(v[d] - v[d - 1]);
    const R = Math.ceil(sigma * 3), w = []; for (let k = -R; k <= R; k++) w.push(Math.exp(-(k * k) / (2 * sigma * sigma)));
    const lis = inc.map((_, i) => { let s = 0, p = 0; for (let k = -R; k <= R; k++) { const j = i + k; if (j < 0 || j >= inc.length) continue; s += inc[j] * w[k + R]; p += w[k + R]; } return s / p; });
    const tot = v[n] - v[0], som = lis.reduce((a, x) => a + x, 0);
    if (Math.abs(som) > 1e-9 && Math.sign(som) === Math.sign(tot)) { const k = tot / som; for (let i = 0; i < lis.length; i++) lis[i] *= k; }
    else { const dif = (tot - som) / lis.length; for (let i = 0; i < lis.length; i++) lis[i] += dif; }
    const out = [v[0]]; for (let i = 0; i < lis.length; i++) out.push(out[i] + lis[i]);
    out[n] = v[n];
    return { v: out, fim: lis[lis.length - 1], ini: lis[0] };
  }
  // v0.74 · projeção que continua a linha real sem quebra: sai de p[0] com a inclinação s0 (a do fim da linha real alisada)
  // e vai se juntando à projeção alisada em poucos dias; o ponto final (p[T]) não muda. p é a projeção a partir de hoje.
  function emendar(p, s0, sigma) {
    const T = p.length - 1; if (T < 1) return p.slice();
    const A = alisar(p, sigma), q = A.v, q0 = A.ini;
    const tau = Math.max(0.8, Math.min(2.5, T / 3)), eT = Math.exp(-T / tau), k1 = Math.exp(-1 / tau) - eT;
    // o primeiro dia da projeção sobe exatamente s0 (o que a linha real subia no fim); a diferença some em poucos dias
    let dl = k1 > 1e-6 ? (s0 - q0) / k1 : 0;
    if (q0 > 0) dl = Math.min(dl, 7 * q0 / k1);
    const out = q.map((y, u) => y + dl * (u * Math.exp(-u / tau) - u * eT));
    for (let u = 1; u <= T; u++) if (out[u] < out[u - 1]) out[u] = out[u - 1];      // acumulado nunca desce
    if (p[T] >= p[0]) for (let u = 0; u <= T; u++) out[u] = Math.min(out[u], p[T]);   // nem passa do fim
    out[0] = p[0]; out[T] = p[T];
    return out;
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
    // v1.01: com etiqueta (Ritmo), o mouse não arrasta mais a leitura só de passar: ela aparece no clique, fica parada e,
    // no clique seguinte, desliza até o novo dia (linha, pontos e etiqueta). Some ao clicar fora do gráfico.
    const soClique = !!cfg.etiqueta;
    let preso = false, visto = false;
    const fora = (ev) => { if (!alvo.isConnected) { document.removeEventListener('pointerdown', fora, true); return; } if (!alvo.contains(ev.target)) esconde(); };
    const esconde = () => { g.style.display = 'none'; visto = false; if (preso) { preso = false; document.removeEventListener('pointerdown', fora, true); } alvo.classList.remove('gx-fixo'); ocioso(); if (flut) { dica.hidden = true; alvo.classList.remove('lendo'); } if (cfg.etiqueta) cfg.etiqueta.esconde(); };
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
      // a linha e os pontos andam juntos por um transform (com transição no CSS), em vez de pular de dia em dia
      const novo = !visto; visto = true; g.style.display = ''; g.classList.toggle('gx-cur-novo', novo);
      lin.setAttribute('x1', 0); lin.setAttribute('x2', 0); g.style.transform = `translate(${inf.x}px,0)`;
      const ps = inf.pts || [];
      while (g.children.length > ps.length + 1) g.removeChild(g.lastChild);
      ps.forEach((p, k) => {
        let c = g.children[k + 1]; const nv = !c;
        if (nv) { c = document.createElementNS(NS, 'circle'); c.setAttribute('fill', 'var(--card)'); c.setAttribute('stroke-width', 2.5); g.appendChild(c); }
        c.classList.toggle('gx-cur-novo', nv);
        c.setAttribute('cx', p.x !== undefined ? p.x - inf.x : 0); c.style.cy = p.y + 'px'; c.setAttribute('cy', p.y); c.setAttribute('r', p.r || 4.5); c.setAttribute('stroke', p.cor || 'var(--acento)');
      });
      if (novo) void g.getBoundingClientRect();
      lei.classList.remove('ocioso'); lei.innerHTML = inf.html;
      if (cfg.etiqueta && inf.tag) { cfg.etiqueta.move(inf.x, inf.tag.l, inf.tag.cls); if (flut) alvo.classList.add('lendo'); }
      else if (flut) { dica.innerHTML = inf.html; dica.hidden = false; alvo.classList.add('lendo'); posicionar(inf.x, i); }
    };
    // no toque o pointerleave vem logo depois de soltar o dedo: a leitura fica até o próximo toque (só o mouse esconde ao sair)
    const mouse = (ev) => !ev.pointerType || ev.pointerType === 'mouse';
    alvo.onpointermove = (ev) => { if (soClique && mouse(ev) && !(ev.buttons & 1)) return; move(ev); };
    alvo.onpointerdown = (ev) => { move(ev); if (soClique && mouse(ev) && g.style.display !== 'none') { alvo.classList.add('gx-fixo'); if (!preso) { preso = true; document.addEventListener('pointerdown', fora, true); } } };
    alvo.onpointerleave = (ev) => { if (mouse(ev) && !preso) esconde(); }; alvo.onpointercancel = esconde;
    alvo.onpointerup = () => { if (cfg.etiqueta) cfg.etiqueta.solta(); };
  }

  // ---------- dica flutuante: qualquer elemento (HTML ou SVG) com data-tip ----------
  let tipEl = null;
  // v1.18 · só passam as marcas simples que as telas usam na dica; o resto (um nome digitado com < ou >) sai como texto
  const soTexto = (t) => String(t || '').replace(/<(?!\/?(?:b|br|small|strong|em|i|span|div)(?:\s+class="[\w -]*")?(?:\s+style="[^"<>()]*")?\s*\/?>)/gi, '&lt;');
  function dicaGlobal() {
    if (typeof document === 'undefined' || tipEl) return;
    tipEl = document.createElement('div'); tipEl.className = 'gx-tip gx-tip-fixo'; tipEl.hidden = true; document.body.appendChild(tipEl);
    const pos = (ev) => {
      const w = tipEl.offsetWidth, h = tipEl.offsetHeight, vw = document.documentElement.clientWidth;
      let x = ev.clientX + 14, y = ev.clientY - h - 16;
      if (x + w > vw - 6) x = ev.clientX - w - 14; if (y < 6) y = ev.clientY + 20;
      tipEl.style.left = Math.max(4, x) + 'px'; tipEl.style.top = Math.max(4, y) + 'px';
    };
    const mostra = (t, ev) => { if (tipEl.dataset.de !== t.getAttribute('data-tip')) { tipEl.dataset.de = t.getAttribute('data-tip'); tipEl.innerHTML = soTexto(t.getAttribute('data-tip')); } tipEl.hidden = false; pos(ev); };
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

  // ---------- rótulo de eixo em "mil" (v0.69) ----------
  // Com passo de 200 o eixo mostrava "1k" duas vezes (1.000 e 1.200 arredondados). As casas decimais seguem o passo,
  // então marcas diferentes têm sempre rótulos diferentes: 1k, 1,2k, 1,4k… ou 1k, 1,25k, 1,5k…
  function rotuloK(v, passo) {
    const a = Math.abs(v), sinal = v < 0 ? '−' : '';
    if (a < 1000) return sinal + Math.round(a).toLocaleString('pt-BR');
    const p = Math.abs(passo) || 1000, casas = p % 1000 < 1e-6 ? 0 : p % 100 < 1e-6 ? 1 : 2;
    return sinal + (a / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: casas }) + 'k';
  }

  // de quantas em quantas marcas pôr rótulo para n rótulos de ~px de largura caberem em `largura` sem encostar
  // (em vez de diminuir a letra abaixo de 11px)
  function passoRotulo(n, largura, px) { return Math.max(1, Math.ceil((n * (px + 6)) / Math.max(1, largura))); }

  // ---------- paleta única de categorias (v0.69) ----------
  // Uma lista só para todas as telas (grupos, classes, tipos do Extrato, pessoas, partes do patrimônio).
  // Ordem pensada para daltonismo: as 6 primeiras se distinguem também com deuteranopia e protanopia (azul, laranja,
  // roxo, ciano, grafite, magenta); verde e vermelho não entram como categoria (são "bom" e "ruim").
  // Claros e pastéis: cores escuras o bastante para 3:1 contra o fundo e 4,5:1 com texto branco por cima.
  // Escuros: as mesmas famílias, claras o bastante para 3:1 contra cartões escuros.
  const CAT = {
    claro: ['#2F6FD0', '#B85400', '#5B3FA8', '#0E7C8C', '#3F4852', '#C0418A', '#7A5C3E', '#8A6A00', '#24447A', '#557A1C'],
    escuro: ['#6FA3F0', '#F08A3C', '#9A72F0', '#3FC1CF', '#D5DBE2', '#EE7FB8', '#B98A63', '#E3C34D', '#C7B3FF', '#A9C25A'],
  };
  // tema: 'claro' | 'pastel' | 'escuro', um objeto de tema ({ modo, fundo }) ou nada (lê o tema aplicado na página)
  function grupoDe(tema) {
    if (typeof tema === 'string') return tema === 'escuro' ? 'escuro' : 'claro';
    if (tema && typeof tema === 'object') {
      if (tema.modo) return tema.modo === 'escuro' ? 'escuro' : 'claro';
      if (/^#[0-9a-f]{6}$/i.test(tema.fundo || '')) return luz(tema.fundo) < 0.18 ? 'escuro' : 'claro';
    }
    const d = typeof document !== 'undefined' && document.documentElement ? document.documentElement.dataset.grupo : '';
    return d === 'escuro' ? 'escuro' : 'claro';
  }
  function luz(h) { const c = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  const contra = (a, b) => { const x = luz(a), y = luz(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const Paleta = {
    categorias: (tema) => CAT[grupoDe(tema)].slice(),
    cor: (i, tema) => { const p = CAT[grupoDe(tema)]; return p[((i % p.length) + p.length) % p.length]; },
    // texto (ou ícone) por cima de uma cor de categoria: branco ou quase preto, o que tiver mais contraste
    sobre: (cor) => (/^#[0-9a-f]{6}$/i.test(cor || '') && contra(cor, '#111418') > contra(cor, '#FFFFFF') ? '#111418' : '#FFFFFF'),
    contraste: contra,
  };

  const api = { suave, alisar, emendar, faixa, cursor, dicaGlobal, rotuloK, passoRotulo, Paleta };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.Graf = api; root.Paleta = Paleta; }
})(typeof window !== 'undefined' ? window : globalThis);
