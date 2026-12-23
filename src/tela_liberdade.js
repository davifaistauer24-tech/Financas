// Tela Liberdade (porte da aba "Liberdade" do ModuloLiberdade): cartões, barras do caminho, marcos, projeção, premissas, patrimônio, custo e histórico.
// Recebe o contexto C do app.js: { E, $, esc, brl, pct, MESES, nomeMes, mesCurto, dataBR, mudou, render }.
(function (root) {
  'use strict';
  const Gv = () => (typeof module !== 'undefined' && module.exports ? require('./gaveta.js') : root.Gaveta);
  const L_ = () => (typeof module !== 'undefined' && module.exports ? require('./liberdade.js') : root.Liberdade);
  const Pal_ = () => root.Paleta || (typeof require !== 'undefined' ? require('./graf.js').Paleta : null);

  const ler = (s) => root.Motor.lerValor(s);
  const ev = (x) => typeof x === 'number' && isFinite(x);
  const n1 = (x) => (ev(x) ? x.toFixed(1).replace('.', ',') : '—');
  const txtNum = (x) => String(Math.round(x * 10000) / 10000).replace('.', ',');
  const pctIn = (x) => String(Math.round(x * 1000) / 10).replace('.', ',');                    // 0.045 -> "4,5"
  const kmil = (v) => (v >= 1000000 ? (v / 1000000).toFixed(v % 1000000 ? 1 : 0).replace('.', ',') + ' mi' : Math.round(v / 1000) + ' mil');

  function calc(C) { return L_().calcular(C.E.dados, C.E.res, C.E.hoje); }
  const campo = (nome, valor, ph) => `<input class="campo-am" inputmode="decimal" data-lbin="${nome}" value="${valor}" placeholder="${ph || ''}">`;
  const lin = (rot, val, nota, extra) => `<div class="sl-lin${extra || ''}"><span>${rot}</span><span class="v">${val}</span>${nota ? `<small>${nota}</small>` : ''}</div>`;

  // ---------- estado e utilidades ----------
  const st = { aba: 'proj', cfg: false, todos: false };
  const GIF = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  const r0 = (v) => (v < 0 ? '−R$ ' : 'R$ ') + new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }).format(Math.abs(v));
  const pc1 = (x) => (x * 100).toFixed(1).replace('.', ',') + '%';
  let CT = null;
  const draw = (d) => `pathLength="1" class="pv-draw" style="animation-delay:${d || 0}ms"`;
  const esqd = (W, H) => ({ l: 52, r: 14, t: 12, b: 26, W, H, w: W - 66, h: H - 38 });
  function grade(g, mx, Y, W) {
    const bruto = mx / 4, pot = Math.pow(10, Math.floor(Math.log10(bruto))), passo = [1, 2, 2.5, 5, 10].map((k) => k * pot).find((x) => x >= bruto); let sv = '';
    for (let v = 0; v <= mx + 1e-6; v += passo) sv += `<line x1="${g.l}" x2="${W - g.r}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="var(--fio)"/><text x="${g.l - 6}" y="${(Y(v) + 3).toFixed(1)}" text-anchor="end" font-size="11" fill="var(--sub)">${kmil(v)}</text>`;
    return sv;
  }
  const svgBase = (W, H, sv, aria) => `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${aria}" style="display:block;overflow:visible;cursor:crosshair">${sv}</svg>`;

  // ---------- gráficos (SVG medido na largura real, com leitura ao passar o mouse) ----------
  function gProj(C, L, alvo) {
    const P = L.proj; if (!(L.meta > 0) || !P.length) { alvo.innerHTML = '<p class="sh-vazio">Preencha as premissas para ver a projeção.</p>'; return; }
    const W = Math.max(300, alvo.clientWidth || 600), H = W < 480 ? 250 : 320, g = esqd(W, H), G = root.Graf;
    let xmax = P.findIndex((x) => x.base >= L.meta); xmax = xmax < 0 ? P.length - 1 : Math.min(P.length - 1, Math.max(8, xmax + 3));
    const mx = Math.max(L.meta * 1.15, Math.min(P[xmax].otim, L.meta * 1.8)), X = (i) => g.l + i / xmax * g.w, Y = (v) => g.t + (1 - Math.min(v, mx) / mx) * g.h;
    const S = P.slice(0, xmax + 1);
    let sv = grade(g, mx, Y, W);
    S.forEach((x, i) => { if (i % Math.max(1, Math.ceil(xmax / 7)) === 0) sv += `<text x="${X(i).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="var(--sub)">${x.ano}</text>`; });
    sv += `<path d="${G.faixa(S.map((x, i) => [X(i), Y(x.otim)]), S.map((x, i) => [X(i), Y(x.pess)]))}" class="pc-banda" fill="var(--acento)" opacity=".14"/>`;
    sv += `<line x1="${g.l}" x2="${W - g.r}" y1="${Y(L.meta).toFixed(1)}" y2="${Y(L.meta).toFixed(1)}" stroke="var(--ruim)" stroke-width="1.6" stroke-dasharray="6 4"/><text x="${g.l + 6}" y="${(Y(L.meta) - 5).toFixed(1)}" font-size="11" font-weight="700" fill="var(--ruim)">meta ${kmil(L.meta)}</text>`;
    if (L.metaBas > 0 && L.metaBas < mx * 0.97 && Math.abs(Y(L.metaBas) - Y(L.meta)) > 16) sv += `<line x1="${g.l}" x2="${W - g.r}" y1="${Y(L.metaBas).toFixed(1)}" y2="${Y(L.metaBas).toFixed(1)}" stroke="var(--aviso)" stroke-width="1.4" stroke-dasharray="3 4"/><text x="${g.l + 6}" y="${(Y(L.metaBas) - 5).toFixed(1)}" font-size="11" font-weight="700" fill="var(--aviso)">básica ${kmil(L.metaBas)}</text>`;
    sv += `<path pathLength="1" class="pv-draw pc-linha" d="${G.suave(S.map((x, i) => [X(i), Y(x.base)]))}" fill="none" stroke="var(--acento)" stroke-width="2.8" stroke-linecap="round"/>`;
    const ic = S.findIndex((x) => x.base >= L.meta);
    if (ic > 0) sv += `<circle class="pv-pop pc-ano" cx="${X(ic).toFixed(1)}" cy="${Y(L.meta).toFixed(1)}" r="6" fill="var(--card)" stroke="var(--bom)" stroke-width="3"/><text class="pv-pop pc-ano" x="${(X(ic) - 9).toFixed(1)}" y="${(Y(L.meta) + 18).toFixed(1)}" text-anchor="end" font-size="12" font-weight="800" fill="var(--bom)">${S[ic].ano}</text>`;
    sv += `<circle class="pv-pop" cx="${X(0).toFixed(1)}" cy="${Y(S[0].base).toFixed(1)}" r="5" fill="var(--acento)"/>`;
    alvo.innerHTML = svgBase(W, H, sv, 'Projeção do patrimônio');
    // v0.80 · 10. puxar a ponta da curva: dados para a bolinha da ponta (MicroApp)
    const sv0 = alvo.firstElementChild;
    if (sv0) { sv0.setAttribute('data-mi', 'pc'); sv0.setAttribute('data-j', JSON.stringify({ x: S.map((x, i) => +X(i).toFixed(1)), b: S.map((x) => Math.round(x.base)), o: S.map((x) => Math.round(x.otim)), p: S.map((x) => Math.round(x.pess)), a: S.map((x) => x.ano), r: L.p.ret, ap: Math.round(L.aporte || 0), meta: Math.round(L.meta), t: g.t, h: g.h, mx: Math.round(mx), W, H })); }
    G.cursor({ alvo, W, H, x0: g.l, x1: W - g.r, T: g.t, B: g.b, idx: (xs) => Math.max(0, Math.min(xmax, Math.round((xs - g.l) / g.w * xmax))),
      info: (i) => { const x = S[i]; return { x: X(i), pts: [{ y: Y(x.base), cor: 'var(--acento)' }], html: `<strong>${x.ano}</strong><div>base ${Math.round(L.p.ret * 100)}%<b>${r0(x.base)}</b></div><div>faixa ±2 p.p.<b>${r0(x.pess)} a ${r0(x.otim)}</b></div><div>${x.base >= L.meta ? 'meta atingida' : 'falta'}<b>${x.base >= L.meta ? '✓' : r0(L.meta - x.base)}</b></div>`, }; } });
  }
  function gMarcos(C, L, alvo) {
    const Mc = L.marcos; if (!Mc.curva.length) { alvo.innerHTML = '<p class="sh-vazio">Sem aporte nem retorno para desenhar a curva.</p>'; return; }
    const W = Math.max(300, alvo.clientWidth || 600), H = W < 480 ? 250 : 320, g = esqd(W, H), G = root.Graf, xm = Mc.anosTopo || 1, mx = Mc.topo;
    const X = (a) => g.l + a / xm * g.w, Y = (v) => g.t + (1 - Math.min(v, mx) / mx) * g.h, cv = Mc.curva;
    let sv = grade(g, mx, Y, W);
    for (let a = 0; a <= xm + 1e-9; a += Math.max(1, Math.ceil(xm / 8))) sv += `<text x="${X(a).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="var(--sub)">${Math.round(a)}a</text>`;
    const pts = cv.map((q) => [X(q.anos), Y(q.y * mx)]);
    sv += `<defs><linearGradient id="lbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--acento)" stop-opacity=".3"/><stop offset="1" stop-color="var(--acento)" stop-opacity="0"/></linearGradient></defs><path class="pv-fade" d="M${pts.map((q) => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join('L')}L${X(xm).toFixed(1)},${Y(0).toFixed(1)}L${X(0).toFixed(1)},${Y(0).toFixed(1)}Z" fill="url(#lbg)"/>`;
    sv += `<path ${draw(0)} d="${G.suave(pts)}" fill="none" stroke="var(--acento)" stroke-width="2.8" stroke-linecap="round"/>`;
    Mc.pontos.forEach((q, i) => {
      if (q.anos === null) return;
      const x = X(q.anos), y = Y(q.valor);
      sv += `<g class="pv-pop" style="animation-delay:${300 + i * 70}ms" data-tip="${C.esc(q.rotulo)} · ${n1(q.anos)} anos${q.trecho ? ' · +' + n1(q.trecho) + ' desde o anterior' : ''}"><line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${y.toFixed(1)}" y2="${Y(0).toFixed(1)}" stroke="var(--acento)" stroke-dasharray="3 3" opacity=".5"/><circle class="mk-c" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="var(--card)" stroke="var(--acento)" stroke-width="2.6"/></g>`;
      if (i % (Mc.pontos.length > 7 ? 2 : 1) === 0) sv += `<text x="${(x - 8).toFixed(1)}" y="${(y - 9).toFixed(1)}" text-anchor="${q.k === Mc.n ? 'end' : 'middle'}" font-size="11" font-weight="700" fill="var(--txt)">${C.esc(q.rotulo)}</text>`;
    });
    if (Mc.voceNoGrafico && Mc.voce !== null) sv += `<g class="pv-pop" data-tip="${C.esc(Mc.voceTxt.replace(/\n/g, ' · '))}"><circle cx="${X(Mc.voce).toFixed(1)}" cy="${Y(Mc.vocePat).toFixed(1)}" r="7" fill="var(--bom)" stroke="var(--card)" stroke-width="2.5"/><text x="${(X(Mc.voce) + 11).toFixed(1)}" y="${(Y(Mc.vocePat) + 4).toFixed(1)}" font-size="11.5" font-weight="800" fill="var(--bom)">você</text></g>`;
    const durMk = (x) => { const m = Math.max(0, Math.round(x * 12)), an = Math.floor(m / 12), me = m - an * 12; return (an ? an + (an === 1 ? ' ano' : ' anos') : '') + (an && me ? ' e ' : '') + (me || !an ? me + (me === 1 ? ' mês' : ' meses') : ''); };
    const v0 = Mc.voce !== null && Mc.voceNoGrafico ? Mc.voce : 0;
    const mkJ = C.esc(JSON.stringify(Mc.pontos.filter((q) => q.anos !== null).map((q) => ({ x: Math.round(X(q.anos) * 10) / 10, r: q.rotulo, ok: Mc.voce !== null && q.valor <= Mc.vocePat + 0.5, a: q.anos > v0 + 0.02 ? durMk(q.anos - v0) : '' }))));
    alvo.innerHTML = svgBase(W, H, sv, 'Tempo até cada marco').replace('<svg ', () => `<svg data-mi="mk" data-j="${mkJ}" `);
    G.cursor({ alvo, W, H, x0: g.l, x1: W - g.r, T: g.t, B: g.b, idx: (xs) => Math.max(0, Math.min(cv.length - 1, Math.round((xs - g.l) / g.w * (cv.length - 1)))),
      info: (i) => { const q = cv[i]; return { x: X(q.anos), pts: [{ y: Y(q.y * mx), cor: 'var(--acento)' }], html: `<strong>${n1(q.anos)} anos</strong><div>acumulado<b>${r0(q.y * mx)}</b></div>` }; } });
  }
  function gMC(C, L, alvo) {
    const D = C.E.dados, cr = D.carteira && D.carteira.correlacao, vr = cr && cr.resumo.find((x) => /^Volatilidade da carteira/.test(x.k));
    const M = L.meta > 0 ? L_().monteCarlo(L, L.p.ret, vr ? vr.v : 0, C.E.hoje) : null;
    if (!M) { alvo.innerHTML = '<p class="sh-vazio">Preencha as premissas para simular.</p>'; return; }
    const W = Math.max(300, alvo.clientWidth || 600), H = W < 480 ? 250 : 320, g = Object.assign(esqd(W, H), { r: 34, w: W - 86 }), n = M.bandas.length - 1, mx = Math.max(M.meta * 1.6, 1), G = root.Graf;
    const X = (i) => g.l + i / n * g.w, Y = (v) => g.t + (1 - Math.min(v, mx) / mx) * g.h, B = M.bandas;
    let sv = grade(g, mx, Y, W);
    for (let a = 0; a <= M.anos; a += Math.max(1, Math.ceil(M.anos / 7))) sv += `<text x="${X(a * 4).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="var(--sub)">${M.ano0 + a}</text>`;
    sv += `<line x1="${g.l}" x2="${W - g.r}" y1="${Y(M.meta).toFixed(1)}" y2="${Y(M.meta).toFixed(1)}" stroke="var(--ruim)" stroke-width="1.6" stroke-dasharray="6 4"/><text x="${g.l + 6}" y="${(Y(M.meta) - 5).toFixed(1)}" font-size="11" font-weight="700" fill="var(--ruim)">meta ${kmil(M.meta)}</text>`;
    // v0.62 · os 100 cenários desenhados um a um (como no Hoje): na cor do destaque chega à meta, em vermelho não; P10, P50 e P90 por cima
    sv += `<g class="lb-mcc">${M.caminhos.map((c) => `<path class="mc-c ${c.bateu ? 'ok' : 'no'}" d="${G.suave(c.v.map((v, i) => [X(i), Y(v)]))}"/>`).join('')}</g>`;
    [[1, 'P10', 1.6, '5 4', .9], [5, 'P90', 1.6, '5 4', .9]].forEach(([k, nm, w, da, op]) => {
      sv += `<g class="mc-lq"><path d="${G.suave(B.map((x, i) => [X(i), Y(x.p[k])]))}" fill="none" stroke="var(--txt)" stroke-width="${w}" ${da ? `stroke-dasharray="${da}"` : ''} opacity="${op}" stroke-linecap="round"/><text x="${(W - g.r + 3).toFixed(1)}" y="${(Y(B[n].p[k]) + 3).toFixed(1)}" font-size="11" fill="var(--txt)">${nm}</text></g>`; });
    sv += `<g class="mc-lq"><path d="${G.faixa(B.map((x, i) => [X(i), Y(x.p[5])]), B.map((x, i) => [X(i), Y(x.p[1])]))}" fill="var(--acento)" opacity=".1"/><path d="${G.faixa(B.map((x, i) => [X(i), Y(x.p[4])]), B.map((x, i) => [X(i), Y(x.p[2])]))}" fill="var(--acento)" opacity=".14"/><path ${draw(0)} d="${G.suave(B.map((x, i) => [X(i), Y(x.p[3])]))}" fill="none" stroke="var(--txt)" stroke-width="2.6" stroke-linecap="round"/><text x="${(W - g.r + 3).toFixed(1)}" y="${(Y(B[n].p[3]) + 3).toFixed(1)}" font-size="11" font-weight="700" fill="var(--txt)">P50</text></g>`;
    alvo.innerHTML = svgBase(W, H, sv, 'Monte Carlo da meta');
    if (alvo.firstElementChild) { alvo.firstElementChild.setAttribute('data-mi', 'mc'); alvo.firstElementChild.setAttribute('data-ano', String(M.ano0 + M.anos)); }
    G.cursor({ alvo, W, H, x0: g.l, x1: W - g.r, T: g.t, B: g.b, idx: (xs) => Math.max(0, Math.min(n, Math.round((xs - g.l) / g.w * n))),
      info: (i) => { const x = B[i]; return { x: X(i), pts: [1, 2, 3, 4, 5].map((k) => ({ y: Y(x.p[k]), cor: k === 3 ? 'var(--txt)' : 'var(--acento)' })), html: `<strong>${M.ano0 + Math.floor(i / 4)}</strong><div>mediana<b>${r0(x.p[3])}</b></div><div>P10<b>${r0(x.p[1])}</b></div><div>P25<b>${r0(x.p[2])}</b></div><div>P75<b>${r0(x.p[4])}</b></div><div>P90<b>${r0(x.p[5])}</b></div>` }; } });
    const ch = document.querySelector('.lb-mc'); if (ch) ch.innerHTML = `<b>${Math.round(M.chega * 100)}%</b> dos ${M.nSim} cenários chegam à meta até ${M.ano0 + M.anos}${M.anoMed ? ' · mediana em ' + M.anoMed : ''} · cada linha fina é um cenário; as vermelhas não chegam`;
  }
  function gHist(C, L, alvo) {
    const His = L_().historico(C.E.dados).filter((x) => x.lib !== null && x.lib !== undefined);
    if (His.length < 2) { alvo.innerHTML = '<p class="sh-vazio">O histórico guarda 1 foto por mês: o gráfico aparece com 2 meses ou mais.</p>'; return; }
    const W = Math.max(300, alvo.clientWidth || 600), H = W < 480 ? 230 : 280, g = esqd(W, H), G = root.Graf, mx = Math.max(...His.map((x) => x.lib), 0.05) * 1.15, n = His.length - 1;
    const X = (i) => g.l + i / n * g.w, Y = (v) => g.t + (1 - v / mx) * g.h;
    let sv = ''; const passo = mx > 0.5 ? 0.1 : mx > 0.2 ? 0.05 : 0.02;
    for (let v = 0; v <= mx; v += passo) sv += `<line x1="${g.l}" x2="${W - g.r}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="var(--fio)"/><text x="${g.l - 6}" y="${(Y(v) + 3).toFixed(1)}" text-anchor="end" font-size="11" fill="var(--sub)">${Math.round(v * 100)}%</text>`;
    His.forEach((x, i) => { if (i % Math.max(1, Math.ceil(n / 6)) === 0 || i === n) sv += `<text x="${X(i).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="var(--sub)">${C.mesCurto(x.mes)}</text>`; });
    const pts = His.map((x, i) => [X(i), Y(x.lib)]);
    sv += `<defs><linearGradient id="lbh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--bom)" stop-opacity=".3"/><stop offset="1" stop-color="var(--bom)" stop-opacity="0"/></linearGradient></defs><path class="pv-fade" d="${G.suave(pts)}L${X(n).toFixed(1)},${Y(0).toFixed(1)}L${X(0).toFixed(1)},${Y(0).toFixed(1)}Z" fill="url(#lbh)"/><path ${draw(0)} d="${G.suave(pts)}" fill="none" stroke="var(--bom)" stroke-width="2.8" stroke-linecap="round"/>`;
    alvo.innerHTML = svgBase(W, H, sv, 'Evolução do % do caminho');
    G.cursor({ alvo, W, H, x0: g.l, x1: W - g.r, T: g.t, B: g.b, idx: (xs) => Math.max(0, Math.min(n, Math.round((xs - g.l) / g.w * n))),
      info: (i) => { const x = His[i]; return { x: X(i), pts: [{ y: Y(x.lib), cor: 'var(--bom)' }], html: `<strong>${C.mesCurto(x.mes)}</strong><div>do caminho<b>${pc1(x.lib)}</b></div><div>patrimônio<b>${r0(x.pat)}</b></div>${x.anos != null ? `<div>anos até a meta<b>${n1(x.anos)}</b></div>` : ''}` }; } });
  }

  // ---------- tela ----------
  const ABAS = [['proj', 'Projeção'], ['marcos', 'Marcos'], ['mc', 'Monte Carlo'], ['hist', 'Histórico']];
  function cfgBox(C, L) {
    const p = L.p, D = C.E.dados, m = p.marcos || {}, c = (rot, h) => `<label class="sh-c"><span>${rot}</span>${h}</label>`;
    return `<section class="sh-cfg"><div class="sh-ct"><b>Premissas</b><button class="sh-x" data-lb="cfg" aria-label="Fechar">×</button></div><div class="sh-cg">
      ${c('Taxa de retirada (% ao ano)', campo('taxa', pctIn(p.taxa), '4'))}${c('Retorno real (% ao ano)', campo('ret', pctIn(p.ret), '5'))}
      ${c('Aporte mensal (R$; vazio = média ' + Math.round(L.aporteAuto) + ')', campo('aporteMan', ev(p.aporteMan) ? txtNum(p.aporteMan) : '', ''))}${c('Gastos fora da planilha (R$/mês)', campo('extra', p.extra ? txtNum(p.extra) : '', '0'))}
      ${c('Meses na média', campo('meses', String(p.meses), '12'))}${c('Ano de nascimento', campo('nasc', p.nasc ? String(p.nasc) : '', '2000'))}
      ${c('Marcos: retorno (%)', campo('mRet', ev(m.ret) ? pctIn(m.ret) : '', pctIn(p.ret)))}${c('Marcos: aporte (R$/mês)', campo('mAporte', ev(m.aporte) ? txtNum(m.aporte) : '', txtNum(L.aporte)))}
      ${c('Marcos: mostrar até', `<select class="campo-am" data-lbin="mAte"><option${m.ate !== '5 milhões' ? ' selected' : ''}>1 milhão</option><option${m.ate === '5 milhões' ? ' selected' : ''}>5 milhões</option></select>`)}
    </div><small class="sh-ch">Meta = custo de 1 ano ÷ taxa de retirada (4% é a regra clássica). Retorno é acima da inflação.</small></section>`;
  }
  function tela(C) {
    const E = C.E, esc = C.esc, brl = C.brl;
    if (!E.res) return '';
    const D = E.dados; CT = C;
    let h = '<div class="sl sh lb2">';
    const L = calc(C), T = L.txt, p = L.p, Mc = L.marcos;
    h += `<div class="sh-top"><h1 class="sl-t">Liberdade financeira</h1><button class="sh-gear ${st.cfg ? 'on' : ''}" data-lb="cfg" aria-label="Premissas"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></button></div>`;
    if (!D.liberdade) h += '<div class="msg" data-ir="config">Dados importados antes da Liberdade: importe o Gastos.xlsm de novo (Config) para trazer as premissas e o histórico. Enquanto isso valem os padrões.</div>';
    if (st.cfg) h += cfgBox(C, L);
    // cartão principal: anel do caminho + números
    const R = 52, circ = 2 * Math.PI * R, f = Math.max(0, Math.min(1, L.pct)), fb = Math.max(0, Math.min(1, L.pctBas));
    // v0.79 · anel que você gira: a bolinha escolhe um aporte extra por mês e mostra o novo ano da liberdade
    const jg = L.meta > 0 && L.pct < 1 ? ` data-mi="lb" data-j="${esc(JSON.stringify({ meta: L.meta, pat: L.pat, ret: p.ret, ap: L.aporte || 0, hoje: E.hoje.slice(0, 7) }))}" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="3000" aria-label="Aporte extra por mês: gire a bolinha ou use as setas"` : '';
    h += `<section class="lb-hero"><div class="lb-anel"${jg}><svg viewBox="0 0 128 128"><circle cx="64" cy="64" r="${R}" class="bg"/>${L.metaBas > 0 ? `<circle cx="64" cy="64" r="${R - 10}" class="bg b"/><circle cx="64" cy="64" r="${R - 10}" class="fg b" style="stroke-dasharray:${(fb * 2 * Math.PI * (R - 10)).toFixed(1)} 999;--c:${(2 * Math.PI * (R - 10)).toFixed(1)}"/>` : ''}<circle cx="64" cy="64" r="${R}" class="fg" style="stroke-dasharray:${(f * circ).toFixed(1)} 999;--c:${circ.toFixed(1)}"/></svg><div><b>${Math.round(L.pct * 100)}%</b><small>do caminho</small></div></div>
      <div class="lb-nums"><div class="lb-em"><small>Liberdade em</small><b>${esc(T.em)}</b><span>${esc(T.emDet)}</span>${jg ? '<small class="mi-lb-cap"></small>' : ''}</div>
      <div class="lb-ms"><div class="sh-m" data-tip="${esc(T.metaDet)}"><small>Meta</small><b>${brl(L.meta).replace(/,\d+$/, '')}</b></div><div class="sh-m"><small>Patrimônio</small><b>${r0(L.pat)}</b></div><div class="sh-m" data-tip="${esc(T.aporteDet)}"><small>Aporte/mês</small><b>${r0(L.aporte)}</b></div>${L.metaBas > 0 ? `<div class="sh-m" data-tip="${esc(T.basDet)}"><small>Básica (anel interno)</small><b>${Math.round(L.pctBas * 100)}% · ${esc(T.bas)}</b></div>` : `<div class="sh-m"><small>Renda passiva hoje</small><b>${r0(L.rendaHoje)}/mês</b></div>`}</div></div></section>`;
    // gráfico com abas
    h += `<section class="sh-det"><div class="ex-vis lb-abas">${ABAS.map(([k, t]) => `<button class="${st.aba === k ? 'ativo' : ''}" data-lb="aba:${k}">${t}</button>`).join('')}</div>${st.aba === 'mc' ? '<div class="lb-mc sh-nota"></div>' : ''}${st.aba === 'proj' ? `<div class="sh-leg"><span><i style="background:var(--acento)"></i>base ${Math.round(p.ret * 100)}%</span><span><i style="background:color-mix(in srgb, var(--acento) 25%, var(--card))"></i>retorno ±2 p.p.</span><span>em reais de hoje</span></div>` : ''}<div class="lb2-g" data-lbg="${st.aba}"></div></section>`;
    // patrimônio e custo de vida
    const tg = (on, acao, tip) => `<button class="lb-tg ${on ? 'on' : ''}" data-lb="${acao}" data-tip="${tip}" aria-label="${tip}"><i></i></button>`;
    const PAL = Pal_().categorias(), cont = L.patLinhas.filter((x) => x.conta === 'Sim' && x.valor > 0), tp = cont.reduce((q, x) => q + x.valor, 0) || 1;
    // v1.22 · o que entra na conta quase não muda: fica guardado, com o total à direita
    h += '<div class="lb-duo">' + Gv().html('lb_pat', 'O que conta no patrimônio', r0(L.pat), `${cont.length ? `<div class="sh-comp">${cont.map((x, i) => `<i style="flex:${x.valor};background:${PAL[i % PAL.length]};animation-delay:${i * 80}ms" data-tip="${esc(x.item)} · ${brl(x.valor)}"></i>`).join('')}</div>` : ''}
      <div class="lb-rows">${L.patLinhas.map((x, i) => `<div class="lb-r ${x.conta === 'Sim' ? '' : 'off'}"><span class="lb-n" data-tip="${esc(x.obs || '')}">${x.conta === 'Sim' && x.valor > 0 ? `<i style="background:${PAL[cont.indexOf(x) % PAL.length]}"></i>` : '<i class="vz"></i>'}<span class="lb-nt">${esc(x.item)}</span></span>${x.auto ? `<b>${r0(x.valor)}</b>` : campo('pat:' + i, ev(x.valor) ? txtNum(x.valor) : '', '0')}${tg(x.conta === 'Sim', 'tg:conta:' + i, x.conta === 'Sim' ? 'Conta para a meta' : 'Fora da conta')}</div>`).join('')}</div><small class="sh-ch">Interruptor = conta ou não para a meta. A carteira vem da Saúde${D.carteira && D.carteira.manual ? ' (valor digitado)' : ''}.</small>`);
    const mxg = Math.max(...L.medias.linhas.map((x) => x.valor), 1), totC = L.medias.linhas.reduce((q, x) => q + (x.conta === 'Sim' ? x.valor : 0), 0);
    h += Gv().html('lb_custo', 'Custo de vida da meta', r0(totC) + '/mês', `<div class="lb-rows">${L.medias.linhas.map((x, i) => [x, i]).filter(([x, i]) => st.todos || i < 8 || x.conta !== 'Sim' && x.valor > mxg * 0.3).map(([x, i]) => `<div class="lb-r g ${x.conta === 'Sim' ? '' : 'off'}"><span class="lb-n"><span class="lb-nt">${esc(x.grupo)}</span></span><div class="lb2-bt"><i style="width:${(x.valor / mxg * 100).toFixed(1)}%;animation-delay:${i * 50}ms" data-tip="${esc(x.grupo)} · ${brl(x.valor)}/mês${x.conta === 'Sim' && L.custoMes > 0 ? ' · ' + (x.valor / L.custoMes * 100).toFixed(1).replace('.', ',') + '% do custo' : ''}"></i></div><b>${r0(x.valor)}</b>${tg(x.conta === 'Sim', 'tg:gconta:' + i, x.conta === 'Sim' ? 'Conta no custo' : 'Fora do custo')}</div>`).join('')}</div>${L.medias.linhas.length > 8 ? `<button class="btn peq" data-lb="todos">${st.todos ? 'Mostrar menos' : 'Ver todos (' + L.medias.linhas.length + ')'}</button>` : ''}<small class="sh-ch">Média dos últimos ${p.meses} meses${L.extra ? ' + ' + r0(L.extra) + ' fora da planilha' : ''}. O custo vem de Extrato &gt; Análises &gt; Custo de vida.</small>`) + '</div>';
    return h + `<img class="pp-gancho" alt="" src="${GIF}" onload="TelaLiberdade.depois()"></div>`;
  }
  function depois() {
    if (!CT) return; const L = calc(CT), alvo = document.querySelector('[data-lbg]'); if (!alvo) return;
    ({ proj: gProj, marcos: gMarcos, mc: gMC, hist: gHist })[st.aba](CT, L, alvo);
  }
  function acao(C, a) {
    if (a === 'cfg') st.cfg = !st.cfg;
    else if (a === 'todos') st.todos = !st.todos;
    else if (a.startsWith('aba:')) st.aba = a.slice(4);
    else if (a.startsWith('tg:')) { const [, k, i] = a.split(':'), L = calc(C), on = k === 'conta' ? L.patLinhas[+i].conta === 'Sim' : L.medias.linhas[+i].conta === 'Sim'; return entrada(C, { dataset: { lbin: k + ':' + i }, value: on ? 'Não' : 'Sim' }); }
    else return false;
    C.render(); return true;
  }

  // campos amarelos (change)
  function entrada(C, el) {
    const k = el.dataset.lbin, Lb = L_(), D = C.E.dados, v = el.value;
    const L0 = () => (D.liberdade = D.liberdade || JSON.parse(JSON.stringify(Lb.PADRAO)));
    const bad = () => { C.render(); return true; };
    const pctv = () => { const x = ler(v); return isFinite(x) ? x / 100 : NaN; };
    if (k === 'taxa') { const x = pctv(); if (!(x >= 0.005 && x <= 0.2)) return bad(); L0().taxa = x; }
    else if (k === 'ret') { const x = pctv(); if (!(x >= 0 && x <= 0.3)) return bad(); L0().ret = x; }
    else if (k === 'aporteMan') { const x = v.trim() === '' ? null : ler(v); if (x !== null && !(x >= 0)) return bad(); L0().aporteMan = x; }
    else if (k === 'extra') { const x = v.trim() === '' ? 0 : ler(v); if (!(x >= 0)) return bad(); Lb.definir(D, 'extra', x); }
    else if (k === 'meses') { const x = ler(v); if (!(x >= 1 && x <= 60)) return bad(); L0().meses = Math.trunc(x); }
    else if (k === 'nasc') { const x = v.trim() === '' ? 0 : ler(v); if (!(x === 0 || (x >= 1900 && x <= 2100))) return bad(); L0().nasc = Math.trunc(x); }
    else if (k === 'mRet') { const x = v.trim() === '' ? null : pctv(); if (x !== null && !(x >= 0 && x <= 0.3)) return bad(); L0().marcos = Object.assign({}, L0().marcos, { ret: x }); }
    else if (k === 'mAporte') { const x = v.trim() === '' ? null : ler(v); if (x !== null && !(x >= 0)) return bad(); L0().marcos = Object.assign({}, L0().marcos, { aporte: x }); }
    else if (k === 'mAte') L0().marcos = Object.assign({}, L0().marcos, { ate: v === '5 milhões' ? '5 milhões' : '1 milhão' });
    else if (k.startsWith('pat:')) { const x = v.trim() === '' ? null : ler(v); if (x !== null && !isFinite(x)) return bad(); const l = L0(); l.pat = Lb.premissas(D).pat; l.pat[+k.slice(4)].valor = x; }
    else if (k.startsWith('conta:')) { const l = L0(); l.pat = Lb.premissas(D).pat; l.pat[+k.slice(6)].conta = v === 'Não' ? 'Não' : 'Sim'; }
    else if (k.startsWith('gconta:')) { const L = calc(C), g = L.medias.linhas[+k.slice(7)]; if (!g) return bad(); const l = L0(); l.custoConta = Object.assign({}, l.custoConta); if (v === 'Não') l.custoConta[g.grupo] = 'Não'; else delete l.custoConta[g.grupo]; if (v === 'Sim' && g.grupo === 'Caixinhas (guardado - resgatado)') l.custoConta[g.grupo] = 'Sim'; }
    else return false;
    C.mudou();
    return true;
  }

  const api = { tela, entrada, calc, acao, depois };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TelaLiberdade = api;
})(typeof window !== 'undefined' ? window : globalThis);
