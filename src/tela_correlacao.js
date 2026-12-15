// Correlação da carteira: retrato gravado pela planilha (cotações vêm do STOCKHISTORY do Excel) ou calculado no app (Yahoo).
// Tela interativa: resumo de diversificação, mapa de calor por classe (toque numa classe para ver com quem ela anda),
// risco × retorno, e os ativos (lista ordenável ou matriz). Configurações (anos, recalcular, quais ativos usar) na engrenagem.
(function (root) {
  'use strict';
  const Pal_ = () => root.Paleta || (typeof require !== 'undefined' ? require('./graf.js').Paleta : null);
  const GIF = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  const pc = (v, d) => (v === null || v === undefined ? '–' : (v * 100).toFixed(d === undefined ? 0 : d).replace('.', ',') + '%');
  const n2 = (v) => (v === null || v === undefined ? '–' : v.toFixed(2).replace('.', ','));
  const n1 = (v) => (v === null || v === undefined ? '–' : v.toFixed(1).replace('-0.0', '0.0').replace('.', ','));
  // positivo (andam juntos) = vermelho; negativo (se compensam) = azul; usa as cores do tema
  const mix = (v) => (v === null || v === undefined ? 'transparent' : Math.abs(v) < 0.02 ? 'transparent' : `color-mix(in srgb, var(${v > 0 ? '--ruim' : '--bom'}) ${Math.round(Math.min(1, Math.abs(v)) * 72)}%, var(--card))`);
  const st = { aba: 'classes', sel: 0, modo: 'lista', ord: 'peso', cfg: false };
  let CT = null;
  const GEAR = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
  const REF = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/></svg>';
  const ABAS = [['classes', 'Classes'], ['risco', 'Risco × retorno'], ['ativos', 'Ativos']];
  const curto = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

  function tela(C) {
    const E = C.E, esc = C.esc, c = E.dados && E.dados.carteira && E.dados.carteira.correlacao, cot = E.cot || {};
    CT = C;
    const topo = (extra) => `<div class="sh-top"><h1 class="sl-t">Correlação</h1><div class="ca-bt">${extra || ''}<button class="sh-gear ${st.cfg ? 'on' : ''}" data-co="cfg" aria-label="Configurar">${GEAR}</button></div></div>`;
    const refresh = `<button class="sh-gear" data-cot="hist" ${cot.rodando ? 'disabled' : ''} aria-label="Recalcular" data-tip="${cot.rodando ? 'Buscando…' : 'Recalcular agora'}"><span class="${cot.rodando ? 'ca-gira' : ''}" style="display:grid">${REF}</span></button>`;
    if (!c) return `<div class="sl">${topo(refresh)}<section class="sh-det"><p class="sh-vazio">Sem correlação ainda. Toque em recalcular (precisa de login e da função “cotacoes”) ou reimporte o Gastos.xlsm.</p></section>${cot.msg ? `<div class="msg">${esc(cot.msg)}</div>` : ''}</div>`;
    const D = E.dados.carteira, anos = D.correlacaoAnos || 5, usar = D.correlacaoUsar || {};
    if (st.sel >= c.classes.length) st.sel = 0;
    const R = (re) => { const x = c.resumo.find((r) => re.test(r.k)); return x ? x.v : null; };
    const volC = R(/Volatilidade da carteira/), volA = R(/Volatilidade média/), razao = R(/Razão/), queda = R(/Maior queda/), pior = R(/Pior/), ret = R(/Retorno médio/), cCls = R(/entre classes/), cAt = R(/entre ativos/);
    const cores = c.classes.map((_, i) => Pal_().cor(i));
    let h = `<div class="sl">${topo(refresh)}`;
    if (cot.msg) h += `<div class="msg">${esc(cot.msg)}</div>`;
    if (st.cfg) {
      h += `<section class="sh-cfg"><div class="sh-ct"><b>Configurar</b><button class="sh-x" data-co="cfg" aria-label="Fechar">×</button></div>
        <div class="sh-cg"><label class="sh-c"><span>Anos de histórico (1 a 5)</span><input class="campo-am" type="number" min="1" max="5" data-coin="anos" value="${anos}"></label></div>
        <div class="sh-c" style="margin-top:6px"><span>Ativos considerados (toque para ligar/desligar)</span></div>
        <div class="co-usar">${c.ativos.map((a) => `<button class="co-u ${usar[a.ativo] === 'Não' ? '' : 'lig'}" data-co="usar:${esc(a.ativo)}">${esc(a.ativo)}</button>`).join('')}</div>
        <p class="sh-nota" style="margin-top:8px">Vale no próximo recálculo (botão ↻).</p></section>`;
    }
    // resumo: diversificação em uma frase visual
    const corte = volA && volC !== null ? 1 - volC / volA : null;
    h += `<section class="lb-hero co-hero"><div class="lb-nums"><div class="lb-em"><small>Diversificação</small><b>${razao === null ? '–' : n1(razao).replace(',', ',') + '×'}</b><span>${corte !== null ? 'a carteira oscila ' + Math.round(corte * 100) + '% menos que a média dos ativos' : ''}</span></div>
      <div class="co-vs"><div class="co-v" data-tip="Volatilidade média dos ativos, ponderada pelo peso"><span>Média dos ativos</span><div class="co-vt"><i style="width:100%;background:color-mix(in srgb, var(--txt) 28%, var(--card))"></i></div><b>${pc(volA, 1)}</b></div>
      <div class="co-v" data-tip="Volatilidade da carteira inteira"><span>Sua carteira</span><div class="co-vt"><i style="width:${volA ? Math.max(3, volC / volA * 100) : 0}%;background:var(--bom);animation-delay:.15s"></i></div><b>${pc(volC, 1)}</b></div></div>
      <div class="co-ms"><div class="sh-m" data-tip="Maior queda do pico ao fundo no período"><small>Maior queda</small><b class="ruim">${pc(queda, 1)}</b></div><div class="sh-m" data-tip="Pior mês do período"><small>Pior mês</small><b>${pc(pior, 1)}</b></div><div class="sh-m" data-tip="Retorno médio ao ano, em R$"><small>Retorno/ano</small><b>${pc(ret, 1)}</b></div><div class="sh-m" data-tip="Correlação média entre ativos / entre classes, ponderada. Quanto mais perto de 0, melhor"><small>Corr. média</small><b>${pc(cAt, 0)} · ${pc(cCls, 0)}</b></div></div></div></section>`;
    // abas
    h += `<section class="sh-det"><div class="ex-vis lb-abas">${ABAS.filter(([k]) => k !== 'risco' || c.volCls).map(([k, t]) => `<button class="${st.aba === k ? 'ativo' : ''}" data-co="aba:${k}">${t}</button>`).join('')}</div>`;
    if (st.aba === 'risco' && !c.volCls) st.aba = 'classes';
    if (st.aba === 'classes') h += classes(c, cores, esc);
    else if (st.aba === 'risco') h += risco(c, cores, esc);
    else h += ativos(c, cores, esc, usar);
    h += `<p class="sh-nota">${c.auto ? 'Cotações do Yahoo (preço ajustado) em ' + C.dataBR(c.em) : 'Retrato gravado na planilha'} · ${esc(c.periodo)}</p></section>`;
    return h + `<img class="pp-gancho" alt="" src="${GIF}" onload="TelaCorrelacao.depois()"></div>`;
  }

  // ---------- Classes: mapa de calor + detalhe da classe escolhida ----------
  function classes(c, cores, esc) {
    const n = c.classes.length, s = st.sel;
    let g = `<div class="co-mapa" style="--n:${n}"><span></span>${c.classes.map((x, j) => `<i class="co-ch ${j === s ? 'sel' : ''}" style="--cor:${cores[j]}" data-co="sel:${j}" data-tip="${esc(x)}"></i>`).join('')}`;
    c.classes.forEach((nm, i) => {
      g += `<button class="co-rl ${i === s ? 'sel' : ''}" data-co="sel:${i}"><i style="background:${cores[i]}"></i>${esc(curto(nm, 13))}</button>`;
      c.matCls[i].forEach((v, j) => { g += `<span class="co-c ${i === s || j === s ? 'lin' : ''}" style="background:${i === j ? 'color-mix(in srgb, var(--txt) 10%, var(--card))' : mix(v)};animation-delay:${(i + j) * 22}ms" data-co="sel:${i}" data-tip="<b>${esc(nm)}</b> × <b>${esc(c.classes[j])}</b><br>${n2(v)}">${i === j ? '' : n1(v).replace('-', '−')}</span>`; });
    });
    g += '</div>';
    const o = c.classes.map((x, j) => ({ j, v: c.matCls[s][j] })).filter((x) => x.j !== s && x.v !== null).sort((x, y) => y.v - x.v);
    const nm = c.classes[s];
    let d = `<div class="co-det"><div class="co-dh"><i style="background:${cores[s]}"></i><b>${esc(nm)}</b><span class="sh-chip">${pc(c.pesoCls[s], 1)} da carteira</span>${c.parteRisco ? `<span class="sh-chip ${c.parteRisco[s] > c.pesoCls[s] * 1.4 ? 'ruim' : ''}">${pc(c.parteRisco[s])} do risco</span>` : ''}</div>`;
    d += `<div class="co-dr">${o.map((x, i) => `<div class="co-r" data-co="sel:${x.j}" data-tip="${esc(nm)} × ${esc(c.classes[x.j])}: ${n2(x.v)}"><span class="co-rn"><i style="background:${cores[x.j]}"></i>${esc(c.classes[x.j])}</span><div class="co-div"><u></u><b style="${x.v >= 0 ? 'left:50%' : 'right:50%'};width:${Math.abs(x.v) * 50}%;background:${x.v >= 0 ? 'var(--ruim)' : 'var(--bom)'};animation-delay:${i * 50}ms"></b></div><em>${n2(x.v)}</em></div>`).join('')}</div>`;
    d += '<div class="sh-leg"><span><i style="background:var(--bom)"></i>se compensam</span><span><i style="background:var(--ruim)"></i>andam juntos</span></div></div>';
    return g + d;
  }

  // ---------- Risco × retorno ----------
  function risco(c, cores, esc) {
    if (!c.volCls) return '<p class="sh-vazio">Sem dados de risco por classe.</p>';
    const pm = Math.max(...c.pesoCls, 0.01);
    let h = '<div class="co-g" data-cog="risco"></div><div class="sh-leg"><span>horizontal: oscilação ao ano</span><span>vertical: retorno ao ano</span><span>bolha: peso</span></div>';
    h += '<div class="sh-dt" style="margin-top:4px"><h2>Peso × parte do risco</h2></div><div class="co-pr">';
    c.classes.forEach((nm, i) => {
      const p = c.pesoCls[i], r = c.parteRisco[i], alto = r > p * 1.4;
      h += `<div class="co-p" data-pn="${esc(nm)}" data-pp="${p}" data-pr="${r}" data-tip="<b>${esc(nm)}</b><br>peso ${pc(p, 1)} · risco ${pc(r, 1)}"><span class="co-rn"><i style="background:${cores[i]}"></i>${esc(nm)}</span><div class="co-pb"><div><b style="width:${p / Math.max(pm, ...c.parteRisco) * 100}%;background:color-mix(in srgb, var(--txt) 26%, var(--card));animation-delay:${i * 50}ms"></b></div><div><b style="width:${r / Math.max(pm, ...c.parteRisco) * 100}%;background:${alto ? 'var(--ruim)' : cores[i]};animation-delay:${i * 50 + 120}ms"></b></div></div><em class="${alto ? 'ruim' : ''}">${pc(p)} → ${pc(r)}</em></div>`;
    });
    return h + '</div><div class="sh-leg"><span><i style="background:color-mix(in srgb, var(--txt) 26%, var(--card))"></i>peso</span><span><i style="background:var(--ruim)"></i>parte do risco (vermelho = pesa mais que o tamanho)</span></div>';
  }

  // ---------- Ativos: lista ordenável ou matriz ----------
  function ativos(c, cores, esc, usar) {
    const cor = (cl) => cores[Math.max(0, c.classes.indexOf(cl))];
    const bt = (k, t) => `<button class="${st.ord === k ? 'ativo' : ''}" data-co="ord:${k}">${t}</button>`;
    let h = `<div class="co-sub"><div class="ex-vis"><button class="${st.modo === 'lista' ? 'ativo' : ''}" data-co="modo:lista">Lista</button><button class="${st.modo === 'mat' ? 'ativo' : ''}" data-co="modo:mat">Matriz</button></div>${st.modo === 'lista' ? `<div class="ex-vis">${bt('peso', 'Peso')}${bt('corr', 'Corr.')}${bt('vol', 'Risco')}</div>` : ''}</div>`;
    if (st.modo === 'mat') return h + '<div class="co-g" data-cog="mat"></div><div class="sh-leg"><span><i style="background:var(--bom)"></i>se compensam</span><span><i style="background:var(--ruim)"></i>andam juntos</span><span>passe o dedo para ler o par</span></div>';
    const A = c.ativos.slice().sort((x, y) => st.ord === 'corr' ? (y.corr || -9) - (x.corr || -9) : st.ord === 'vol' ? (y.vol || 0) - (x.vol || 0) : (y.peso || 0) - (x.peso || 0));
    const vm = Math.max(...A.map((a) => a.vol || 0), 0.05);
    h += `<div class="co-lh"><span>Ativo</span><span>corr. com a carteira (−1 a 1)</span><span>risco</span><span>peso</span></div><div class="co-al">`;
    h += A.map((a, i) => {
      const off = usar[a.ativo] === 'Não', v = a.corr;
      return `<div class="co-a ${off ? 'off' : ''}" style="animation-delay:${Math.min(i, 20) * 20}ms" data-tip="<b>${esc(a.ativo)}</b> · ${esc(a.classe)}<br>corr. ${n2(v)} · risco ${pc(a.vol)} · ${a.meses} meses${a.saltos ? ' (' + a.saltos + ' salto)' : ''}${off ? '<br>fora do cálculo' : ''}"><span class="co-an"><i style="background:${cor(a.classe)}"></i>${esc(a.ativo)}</span><div class="co-ct"><u></u>${v === null ? '' : `<b style="left:${(v + 1) / 2 * 100}%;background:${v >= 0 ? 'var(--ruim)' : 'var(--bom)'}"></b>`}</div><span class="co-vol"><i style="width:${(a.vol || 0) / vm * 100}%"></i><em>${pc(a.vol)}</em></span><span class="co-pe">${pc(a.peso, 1)}</span></div>`;
    }).join('') + '</div>';
    return h;
  }

  // ---------- gráficos medidos (SVG) ----------
  function depois() {
    if (!CT) return; const E = CT.E, c = E.dados.carteira && E.dados.carteira.correlacao; if (!c || typeof document === 'undefined') return;
    const alvo = document.querySelector('[data-cog]'); if (!alvo) return;
    const cores = c.classes.map((_, i) => Pal_().cor(i)), esc = CT.esc;
    if (alvo.dataset.cog === 'risco') {
      const W = Math.max(280, alvo.clientWidth || 600), H = W < 480 ? 240 : 280, l = 38, b = 24, t = 10, r = 14;
      const ok = c.classes.map((_, i) => i).filter((i) => c.volCls[i] !== null && c.retCls[i] !== null);
      if (!ok.length) { alvo.innerHTML = ''; return; }
      const xs = ok.map((i) => c.volCls[i]), ys = ok.map((i) => c.retCls[i]), xm = Math.max(...xs, 0.05) * 1.15, y0 = Math.min(0, ...ys) * 1.1, y1 = Math.max(...ys, 0.05) * 1.15;
      const px = (v) => l + (W - l - r) * v / xm, py = (v) => t + (H - t - b) * (1 - (v - y0) / (y1 - y0)), pm = Math.max(...c.pesoCls, 0.01);
      let g = '';
      for (let k = 0; k <= 4; k++) { const vx = xm * k / 4, vy = y0 + (y1 - y0) * k / 4; g += `<line x1="${l}" x2="${W - r}" y1="${py(vy).toFixed(1)}" y2="${py(vy).toFixed(1)}" stroke="var(--fio)"/><text x="${px(vx).toFixed(1)}" y="${H - 7}" font-size="11" fill="var(--sub)" text-anchor="middle">${pc(vx)}</text><text x="${l - 6}" y="${(py(vy) + 3).toFixed(1)}" font-size="11" fill="var(--sub)" text-anchor="end">${pc(vy)}</text>`; }
      if (y0 < 0) g += `<line x1="${l}" x2="${W - r}" y1="${py(0).toFixed(1)}" y2="${py(0).toFixed(1)}" stroke="var(--sub)" stroke-dasharray="3 3" opacity=".6"/>`;
      ok.slice().sort((a, z) => c.pesoCls[z] - c.pesoCls[a]).forEach((i, k) => {
        const rr = 6 + 15 * Math.sqrt(c.pesoCls[i] / pm), cx = px(c.volCls[i]), cy = py(c.retCls[i]), sel = i === st.sel;
        g += `<g data-co="sel:${i}" data-tip="<b>${esc(c.classes[i])}</b><br>risco ${pc(c.volCls[i], 1)} · retorno ${pc(c.retCls[i], 1)}<br>peso ${pc(c.pesoCls[i], 1)}" style="cursor:pointer"><circle class="co-bol" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${rr.toFixed(1)}" fill="${cores[i]}" opacity="${sel ? '.9' : '.6'}" stroke="${sel ? 'var(--txt)' : 'var(--card)'}" stroke-width="${sel ? 2 : 1.5}" style="animation-delay:${k * 70}ms"/>`;
        g += `<text x="${cx.toFixed(1)}" y="${(cy - rr - 4).toFixed(1)}" font-size="11" font-weight="700" fill="var(--txt)" text-anchor="${cx > W - 80 ? 'end' : cx < l + 40 ? 'start' : 'middle'}" pointer-events="none">${esc(curto(c.classes[i], 18))}</text></g>`;
      });
      alvo.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Risco por retorno das classes" style="display:block;overflow:visible" data-mi="fl">${g}</svg>`;
    } else if (alvo.dataset.cog === 'mat') {
      const N = c.nomes.length, W = Math.max(280, alvo.clientWidth || 600), cs = Math.max(4, Math.min(14, (W - 14) / N)), faixa = 6, S = N * cs + faixa;
      const cl = c.ativos.reduce((m, a) => { m[a.ativo] = c.classes.indexOf(a.classe); return m; }, {});
      let g = '';
      c.nomes.forEach((nm, i) => {
        const k = Math.max(0, cl[nm]);
        g += `<rect x="0" y="${faixa + i * cs}" width="${faixa - 1.5}" height="${cs}" fill="${cores[k]}"/><rect x="${faixa + i * cs}" y="0" width="${cs}" height="${faixa - 1.5}" fill="${cores[k]}"/>`;
        c.matAt[i].forEach((v, j) => { if (v === null || i === j) { if (i === j) g += `<rect x="${faixa + j * cs}" y="${faixa + i * cs}" width="${cs}" height="${cs}" fill="color-mix(in srgb, var(--txt) 14%, var(--card))"/>`; return; }
          g += `<rect x="${faixa + j * cs}" y="${faixa + i * cs}" width="${cs}" height="${cs}" fill="${mix(v)}" data-tip="<b>${esc(nm)}</b> × <b>${esc(c.nomes[j])}</b><br>${n2(v)}"/>`; });
      });
      alvo.innerHTML = `<svg viewBox="0 0 ${S} ${S}" width="${S}" height="${S}" style="display:block;max-width:100%;height:auto;margin:0 auto" shape-rendering="crispEdges" role="img" aria-label="Matriz de correlação entre ativos">${g}</svg>`;
    }
  }

  function acao(C, v) {
    if (v === 'cfg') st.cfg = !st.cfg;
    else if (v.startsWith('aba:')) st.aba = v.slice(4);
    else if (v.startsWith('sel:')) { st.sel = +v.slice(4) || 0; if (st.aba !== 'classes' && st.aba !== 'risco') st.aba = 'classes'; }
    else if (v.startsWith('modo:')) st.modo = v.slice(5);
    else if (v.startsWith('ord:')) st.ord = v.slice(4);
    else if (v === 'mat') { st.aba = 'ativos'; st.modo = 'mat'; }
    else if (v.startsWith('usar:')) { const D = C.E.dados.carteira, tk = v.slice(5); D.correlacaoUsar = D.correlacaoUsar || {}; if (D.correlacaoUsar[tk] === 'Não') delete D.correlacaoUsar[tk]; else D.correlacaoUsar[tk] = 'Não'; C.E.cot = { msg: 'Vale no próximo recálculo (↻).' }; C.mudou(); return true; }
    else return false;
    C.render(); return true;
  }
  function entrada(C, el) { if (el.dataset.coin === 'anos') { const n = Math.max(1, Math.min(5, Math.round(+el.value) || 5)); C.E.dados.carteira.correlacaoAnos = n; C.E.cot = { msg: 'Vale no próximo recálculo (↻).' }; C.mudou(); } }
  const api = { tela, acao, entrada, depois };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaCorrelacao = api;
})(typeof window !== 'undefined' ? window : globalThis);
