// Lupa no gráfico do Ritmo (porte de ModuloLupaRitmo.bas, itens 236 a 243).
// Clique/toque no ponto de hoje abre um círculo com 3 dias para cada lado (6 dias), com as mesmas linhas do
// Ritmo (Real, linha da fase, Projeção e a faixa P10-P90). Arrastar nos dois eixos (mouse e toque), ‹ › de 1 dia,
// ◎ volta ao início, × fecha. O arraste passa das bordas (meia janela além do dia 0 / do fim do mês e abaixo de
// R$ 0 até o 0 chegar ao centro). A parte numérica (preparar, extremos, eixos...) não usa o DOM e é testada no validar.js.
(function (root) {
  'use strict';
  const DIAS_LADO = 3, PASSO = 0.1, D_MAX = 232;
  const brl2 = (v) => 'R$ ' + (v < 0 ? '−' : '') + Math.abs(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d),)/g, '.');
  const r1 = (x) => Math.round(x * 10) / 10;

  // Bézier de Catmull-Rom (1/6), a mesma curva suavizada do Ritmo (CurvaDias)
  function curvaDias(v, a, b, x) {
    if (x <= a) return v[a]; if (x >= b) return v[b];
    let i = Math.floor(x); if (i < a) i = a; if (i >= b) i = b - 1;
    const t = x - i, p1 = v[i], p2 = v[i + 1], p0 = i - 1 >= a ? v[i - 1] : p1, p3 = i + 2 <= b ? v[i + 2] : p2;
    const b1 = p1 + (p2 - p0) / 6, b2 = p2 - (p3 - p1) / 6, u = 1 - t;
    return u * u * u * p1 + 3 * u * u * t * b1 + 3 * u * t * t * b2 + t * t * t * p2;
  }
  function retaDias(v, a, b, x) {
    if (x <= a) return v[a]; if (x >= b) return v[b];
    const i = Math.floor(x), t = x - i; return v[i] + (v[i + 1] - v[i]) * t;
  }
  function passoRedondo(bruto) {
    if (bruto <= 0) return 10;
    const p = Math.pow(10, Math.floor(Math.log(bruto) / Math.LN10)); let m = bruto / p;
    m = m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10; return m * p;
  }

  // Dados do mês do Ritmo (m = res.ritmo.meses[mes]) → estado da lupa. pxDia/ptReal: tamanho do Ritmo na tela (px por dia, px por R$).
  function preparar(m, hoje, pxDia, ptReal, dD) {
    const n = m.dias, S = {};
    const reais = new Array(hoje + 1), fase = new Array(n + 1), proj = new Array(n + 1), temProj = new Array(n + 1).fill(false);
    reais[0] = 0; for (let d = 1; d <= hoje; d++) reais[d] = m.real[d];
    fase[0] = 0; for (let d = 1; d <= n; d++) fase[d] = m.linhaFase[d];
    let iP0 = -1, iP1 = -1;
    if (m.projecao) for (let d = 0; d <= n; d++) { if (typeof m.projecao[d] === 'number') { proj[d] = m.projecao[d]; temProj[d] = true; if (iP0 < 0) iP0 = d; iP1 = d; } }
    const fx = m.faixa || null;
    const pf = fx ? fx.fim : 0, p10 = fx ? fx.p10 : 0, p90 = fx ? fx.p90 : 0;
    const N = Math.round(n / PASSO) + 1;
    Object.assign(S, { n, hoje, N, X: new Array(N + 1), real: new Array(N + 1), temR: new Array(N + 1).fill(false), fase: new Array(N + 1), proj: new Array(N + 1), temP: new Array(N + 1).fill(false),
      lo: new Array(N + 1), hi: new Array(N + 1), temBanda: false, faseNome: m.tipos && m.tipos[m.faseFim] === 'M' ? 'Meta' : 'Linha da fase', pxDia, ptReal, dD });
    for (let i = 1; i <= N; i++) {
      const x = r1((i - 1) * PASSO); S.X[i] = x;
      if (x <= hoje + 0.0001) { S.real[i] = curvaDias(reais, 0, hoje, x); S.temR[i] = true; }
      S.fase[i] = retaDias(fase, 0, n, x);
      if (iP0 >= 0 && x >= iP0 - 0.0001 && x <= iP1 + 0.0001) {
        S.proj[i] = curvaDias(proj, iP0, iP1, x); S.temP[i] = true;
        if (fx && iP1 > iP0) { const f = (x - iP0) / (iP1 - iP0); S.hi[i] = S.proj[i] + (p90 - pf) * f; S.lo[i] = S.proj[i] - (pf - p10) * f; S.temBanda = true; }
      }
    }
    // janela inicial: 3 dias para cada lado de hoje, dentro do mês
    let d1 = Math.min(n, hoje + DIAS_LADO), d0 = d1 - 2 * DIAS_LADO;
    if (d0 < 0) { d0 = 0; d1 = Math.min(n, 2 * DIAS_LADO); }
    if (d1 <= d0) return null;
    S.d0 = d0; S.larg = d1 - d0; S.d0Ini = d0; S.yOff = 0;
    const e = extremos(S, d0, d1); if (!e) return null;
    let yMin = e.lo, yMax = e.hi; if (yMax - yMin < 10) yMax = yMin + 10;
    // (237) escala vertical: média geométrica entre a mesma ampliação da horizontal e encher o círculo
    let zx = 0, zy = 0;
    if (pxDia > 0) zx = (dD / (d1 - d0)) / pxDia;
    if (ptReal > 0 && zx > 0) {
      const zFit = (dD / ((yMax - yMin) * 1.32)) / ptReal;
      zy = Math.sqrt(zx * zFit); if (zy < zx) zy = zx;
      const vao = dD / (ptReal * zy), meio = (yMax + yMin) / 2;
      yMin = meio - vao / 2; yMax = meio + vao / 2; if (yMin < 0) { yMax -= yMin; yMin = 0; }
    } else { const f = (yMax - yMin) * 0.16; yMin -= f; yMax += f; if (yMin < 0) yMin = 0; }
    S.vao = yMax - yMin; S.yMin = yMin; S.yMax = yMax;
    // (243) deslocamento da vista inicial (o piso em 0), a que o ◎ volta
    S.yOffIni = (yMin + yMax) / 2 - (e.lo + e.hi) / 2; S.yOff = S.yOffIni;
    let mult = 0; if (pxDia > 0) mult = Math.round((dD / (d1 - d0)) / pxDia);
    S.sufixo = mult >= 1 ? ' · ' + mult + '×' : '';
    if (zy > 0 && mult >= 1 && Math.round(zy) > mult) S.sufixo += ' (altura ' + Math.round(zy) + '×)';
    S.passoY = passoRedondo((yMax - yMin) / 4);
    return S;
  }
  const idxDia = (S, x) => { let i = Math.round(x / PASSO) + 1; if (i < 1) i = 1; if (i > S.N) i = S.N; return i; };
  function extremos(S, d0, d1) {
    let lo = 1e30, hi = -1e30;
    const f = (v) => { if (v < lo) lo = v; if (v > hi) hi = v; };
    for (let i = idxDia(S, d0); i <= idxDia(S, d1); i++) {
      if (S.temR[i]) f(S.real[i]);
      f(S.fase[i]);
      if (S.temP[i]) { f(S.proj[i]); if (S.temBanda) { f(S.lo[i]); f(S.hi[i]); } }
    }
    return hi >= lo ? { lo, hi } : null;
  }
  const limitar = (S, d0) => { if (d0 > S.n - S.larg / 2) d0 = S.n - S.larg / 2; if (d0 < -S.larg / 2) d0 = -S.larg / 2; return d0; };
  // Eixos na janela atual; a altura segue os valores da janela com o mesmo vão (inclinações iguais)
  function aplicarEixos(S) {
    const e = extremos(S, S.d0, S.d0 + S.larg);
    if (e) {
      let vao = S.vao; if (e.hi - e.lo > vao) vao = (e.hi - e.lo) * 1.1;
      const meio = (e.hi + e.lo) / 2 + S.yOff;
      S.yMin = meio - vao / 2; S.yMax = meio + vao / 2;
      if (S.yMin < -vao / 2) { S.yOff -= S.yMin + vao / 2; S.yMax = vao / 2; S.yMin = -vao / 2; }
    }
  }
  const titulo = (S) => 'DIAS ' + Math.round(S.d0) + '–' + Math.round(S.d0 + S.larg) + S.sufixo;
  const fora = (S) => Math.abs(S.d0 - S.d0Ini) > 0.05 || Math.abs(S.yOff - S.yOffIni) > 0.5;
  function dica(S, x) {   // RitmoLupaDica: todas as linhas e a folga naquele x
    const i = idxDia(S, x), xr = S.X[i]; let t = Math.abs(xr - Math.round(xr)) < 0.001 ? 'dia ' + Math.round(xr) : 'dia ' + xr.toFixed(1).replace('.', ',');
    const L = [t]; L.push(S.faseNome + ' ' + brl2(S.fase[i]));
    let ref = null;
    if (S.temR[i]) { L.push('Real ' + brl2(S.real[i])); ref = S.real[i]; } else if (S.temP[i]) { L.push('Projeção ' + brl2(S.proj[i])); ref = S.proj[i]; }
    if (ref !== null) L.push(S.fase[i] - ref >= 0 ? (S.temR[i] ? 'folga ' : 'folga prevista ') + brl2(S.fase[i] - ref) : 'acima da linha ' + brl2(ref - S.fase[i]));
    return L;
  }

  // ---------- desenho (SVG do círculo) ----------
  function svgLupa(S) {
    const D = S.dD, R = D / 2, d0 = S.d0, d1 = S.d0 + S.larg, X = (x) => (x - d0) / S.larg * D, Y = (v) => D * (1 - (v - S.yMin) / (S.yMax - S.yMin));
    const i0 = idxDia(S, d0 - 1), i1 = idxDia(S, d1 + 1);
    let g = '';
    for (let d = Math.ceil(d0); d <= Math.floor(d1); d++) g += `<path d="M${X(d).toFixed(1)} 0V${D}" stroke="var(--grade)" stroke-width=".6" opacity=".6"/>`;
    for (let v = Math.ceil(S.yMin / S.passoY) * S.passoY; v <= S.yMax; v += S.passoY) g += `<path d="M0 ${Y(v).toFixed(1)}H${D}" stroke="var(--grade)" stroke-width="${v === 0 ? 1 : .6}" opacity="${v === 0 ? .9 : .6}"/>`;
    const trecho = (ok, val) => { let s = '', aberto = false; for (let i = i0; i <= i1; i++) { if (ok(i)) { s += (aberto ? 'L' : 'M') + X(S.X[i]).toFixed(1) + ',' + Y(val(i)).toFixed(1); aberto = true; } else aberto = false; } return s; };
    if (S.temBanda) {
      let fw = '', bw = '', ok = false;
      for (let i = i0; i <= i1; i++) if (S.temP[i]) { fw += (ok ? 'L' : 'M') + X(S.X[i]).toFixed(1) + ',' + Y(S.hi[i]).toFixed(1); bw = 'L' + X(S.X[i]).toFixed(1) + ',' + Y(S.lo[i]).toFixed(1) + bw; ok = true; }
      if (ok) g += `<path d="${fw}${bw}Z" fill="var(--burn)" opacity=".14"/>`;
    }
    g += `<path d="${trecho(() => true, (i) => S.fase[i])}" fill="none" stroke="var(--ref)" stroke-width="2" stroke-dasharray="2 4" stroke-linecap="round"/>`;
    g += `<path d="${trecho((i) => S.temP[i], (i) => S.proj[i])}" fill="none" stroke="var(--burn)" stroke-width="2.5" stroke-dasharray="2 4" stroke-linecap="round" opacity=".85"/>`;
    g += `<path d="${trecho((i) => S.temR[i], (i) => S.real[i])}" fill="none" stroke="var(--burn)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`;
    const ih = idxDia(S, S.hoje);
    if (S.temR[ih]) g += `<circle cx="${X(S.hoje).toFixed(1)}" cy="${Y(S.real[ih]).toFixed(1)}" r="4.5" fill="var(--card)" stroke="var(--burn)" stroke-width="2"/>`;
    // números dos dias embaixo, só os que ficam dentro do círculo
    const y = D * 0.8, meia = Math.sqrt(Math.max(0, R * R - (y - R) * (y - R))) - 10;
    for (let d = Math.floor(d0) + 1; d <= Math.ceil(d1) - 1; d++) {
      const x = X(d); if (Math.abs(x - R) <= meia && d >= 0 && d <= S.n) g += `<text x="${x.toFixed(1)}" y="${y + 3}" text-anchor="middle" font-size="9" ${d === S.hoje ? 'font-weight="700" style="fill:var(--txt)"' : 'style="fill:var(--sub)"'}>${d}</text>`;
    }
    return `<svg viewBox="0 0 ${D} ${D}" width="${D}" height="${D}" class="lp-s">${g}<path class="lp-cur" d="" stroke="var(--sub)" stroke-width="1" stroke-dasharray="2 3"/></svg>`;
  }

  // ---------- controle (DOM) ----------
  const estado = { aberta: false, mes: '', d0: 0, yOff: 0 };
  // ctx: { alvo (div do gráfico), m, mes, diaFim, W, H, L, Rr, T, B, max, x, y (funções de escala do SVG) }
  function montar(ctx) {
    const alvo = ctx.alvo, svgEl = alvo.querySelector('svg'); if (!svgEl || !ctx.m.corrente) { estado.aberta = false; alvo.classList.remove('lupa-on'); return; }
    const esc = alvo.clientWidth / ctx.W || 1, hoje = ctx.diaFim, ax = ctx.x(hoje) * esc, ay = ctx.y(ctx.m.real[hoje]) * esc;
    const hit = svgEl.querySelector('.lp-alvo'); if (!hit) return;
    alvo.style.position = 'relative';
    let S = null, cx = 0, cy = 0, dD = 0, R = 0, ult = null;
    const pxDia = (ctx.W - ctx.L - ctx.Rr) / ctx.m.dias * esc, ptReal = (ctx.H - ctx.T - ctx.B) / ctx.max * esc;
    const caixa = document.createElement('div'); caixa.className = 'lupa'; caixa.hidden = true;
    caixa.innerHTML = '<div class="lp-corpo"></div><div class="lp-tit"></div><div class="lp-b lp-x" role="button" aria-label="Fechar a lupa" title="Fechar a lupa">×</div><div class="lp-b lp-v" role="button" aria-label="Dia anterior" title="Dia anterior (ou arraste o gráfico)">‹</div><div class="lp-b lp-a" role="button" aria-label="Próximo dia" title="Próximo dia (ou arraste o gráfico)">›</div><div class="lp-b lp-c" role="button" aria-label="Voltar para hoje" title="Voltar para hoje" hidden>◎</div>';
    const liga = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); liga.setAttribute('class', 'lp-liga'); liga.hidden = true;
    const tip = document.createElement('div'); tip.className = 'lp-dica'; tip.hidden = true;
    alvo.appendChild(liga); alvo.appendChild(caixa); alvo.appendChild(tip);
    const corpo = caixa.querySelector('.lp-corpo'), tit = caixa.querySelector('.lp-tit'), bC = caixa.querySelector('.lp-c');

    function pintar() {
      aplicarEixos(S); S.d0 = S.d0;
      corpo.innerHTML = svgLupa(S); tit.textContent = titulo(S); bC.hidden = !fora(S);
      estado.d0 = S.d0; estado.yOff = S.yOff;
    }
    function abrir(manter) {
      dD = Math.max(120, Math.min(D_MAX, ctx.H * esc - 8, alvo.clientWidth - 12)); R = dD / 2;
      S = preparar(ctx.m, hoje, pxDia, ptReal, dD); if (!S) return;
      if (manter && estado.mes === ctx.mes) { S.d0 = limitar(S, estado.d0); S.yOff = estado.yOff; }
      const Ht = alvo.clientHeight, Wt = alvo.clientWidth;
      if (ax < Wt / 2) { cx = ax + 70 + R; if (cx + R > Wt - 6) cx = Wt - 6 - R; } else { cx = ax - 70 - R; if (cx - R < 6) cx = 6 + R; }
      cy = Ht / 2; if (cy - R < 2) cy = 2 + R;
      caixa.style.cssText = `left:${(cx - R).toFixed(1)}px;top:${(cy - R).toFixed(1)}px;width:${dD}px;height:${dD}px`;
      const ang = Math.atan2(cy - ay, cx - ax);
      liga.setAttribute('width', Wt); liga.setAttribute('height', Ht);
      liga.innerHTML = `<path d="M${(ax + 14 * Math.cos(ang)).toFixed(1)} ${(ay + 14 * Math.sin(ang)).toFixed(1)}L${(cx - R * Math.cos(ang)).toFixed(1)} ${(cy - R * Math.sin(ang)).toFixed(1)}" stroke="var(--acento)" stroke-width="1.25" stroke-dasharray="1 4" stroke-linecap="round"/>`;
      caixa.hidden = false; liga.hidden = false; alvo.classList.add('lupa-on'); estado.aberta = true; estado.mes = ctx.mes; pintar();
    }
    function fechar() { alvo.classList.remove('lupa-on'); caixa.hidden = true; liga.hidden = true; tip.hidden = true; estado.aberta = false; }
    function passo(dias) { if (!S) return; const novo = limitar(S, S.d0 + dias); if (Math.abs(novo - S.d0) < 0.001) return; S.d0 = novo; pintar(); }
    hit.addEventListener('click', (ev) => { ev.stopPropagation(); if (estado.aberta) fechar(); else { estado.d0 = 0; estado.mes = ''; abrir(false); } });
    // arrastar nos dois eixos (mouse e toque): só os eixos mudam; um quadro por vez
    let arr = null, quadro = 0;
    caixa.addEventListener('pointerdown', (ev) => {
      if (ev.target.closest('.lp-b') || !S) return;
      ev.preventDefault(); caixa.setPointerCapture(ev.pointerId);
      arr = { x: ev.clientX, y: ev.clientY, d0: S.d0, off: S.yOff, mexeu: false, diasPx: S.larg / dD, valPx: (S.yMax - S.yMin) / dD, t: ev.timeStamp };
      tip.hidden = true;
    });
    caixa.addEventListener('pointermove', (ev) => {
      if (!S) return;
      if (arr) {
        const novo = limitar(S, arr.d0 - (ev.clientX - arr.x) * arr.diasPx), off = arr.off + (ev.clientY - arr.y) * arr.valPx;   // para baixo = valores maiores
        if (Math.abs(novo - S.d0) >= 0.03 || Math.abs(off - S.yOff) >= arr.valPx) { arr.mexeu = true; S.d0 = novo; S.yOff = off; if (!quadro) quadro = requestAnimationFrame(() => { quadro = 0; pintar(); }); }
      } else if (ev.pointerType === 'mouse') mostrarDica(ev);
    });
    const soltar = (ev) => { if (!arr) return; const foi = arr; arr = null; try { caixa.releasePointerCapture(ev.pointerId); } catch (e) { /* */ } if (!foi.mexeu && ev.type === 'pointerup' && !ev.target.closest('.lp-b')) mostrarDica(ev, true); };
    caixa.addEventListener('pointerup', soltar); caixa.addEventListener('pointercancel', soltar);
    caixa.addEventListener('pointerleave', () => { if (!arr) tip.hidden = true; });
    function mostrarDica(ev, fixa) {
      const r = caixa.getBoundingClientRect(), px = ev.clientX - r.left, x = S.d0 + px / dD * S.larg;
      if (x < 0 || x > S.n) { tip.hidden = true; return; }
      const L = dica(S, x); tip.innerHTML = L.map((l, k) => k ? esc2(l) : '<b>' + esc2(l) + '</b>').join('<br>');
      const Wt = alvo.clientWidth; let left = cx - 70; if (left < 4) left = 4; if (left + 150 > Wt) left = Wt - 154;
      tip.style.left = left + 'px'; tip.style.top = Math.min(alvo.clientHeight - 80, cy + R * 0.2) + 'px'; tip.hidden = false;
      const cur = corpo.querySelector('.lp-cur'); if (cur) cur.setAttribute('d', `M${px.toFixed(1)} 0V${dD}`);
    }
    const esc2 = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    caixa.addEventListener('click', (ev) => {
      ev.stopPropagation(); const b = ev.target.closest('.lp-b'); if (!b || !S) return;
      if (b.classList.contains('lp-x')) fechar();
      else if (b.classList.contains('lp-v')) passo(-1);
      else if (b.classList.contains('lp-a')) passo(1);
      else if (b.classList.contains('lp-c')) { S.d0 = limitar(S, S.d0Ini); S.yOff = S.yOffIni; pintar(); }
    });
    if (estado.aberta && estado.mes === ctx.mes) abrir(true); else { estado.aberta = false; alvo.classList.remove('lupa-on'); }
    ult = { abrir, fechar };
    return ult;
  }
  function fecharTudo() { estado.aberta = false; }

  const api = { preparar, extremos, aplicarEixos, limitar, titulo, dica, fora, curvaDias, retaDias, passoRedondo, montar, estado, fecharTudo };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LupaRitmo = api;
})(typeof window !== 'undefined' ? window : globalThis);
