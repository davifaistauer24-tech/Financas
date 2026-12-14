// Painéis do "Explorar" do Consolidado (a área da direita): Parcelas, Plano futuro, Carteira, Saúde, Pareto,
// Marcos, Monte Carlo e Risco. Cada painel devolve HTML; os que precisam da largura real do painel (SVG) deixam
// um <div class="ex-graf" data-ex="..."> e são desenhados por depois(C), que o app chama depois de montar a página.
// Contexto C do app.js: { E, $, esc, brl, pct, MESES, nomeMes, mesCurto, dataBR, mudou, render }.
(function (root) {
  'use strict';
  const mod = (nome, arq) => (typeof module !== 'undefined' && module.exports ? require('./' + arq) : root[nome]);
  const Gf = () => mod('Graf', 'graf.js'), Lb = () => mod('Liberdade', 'liberdade.js'), Ca = () => mod('Carteira', 'carteira.js'), Ct = () => mod('Cartoes', 'cartoes.js'), Sd = () => mod('Saude', 'saude.js');
  const Mo = () => root.Motor;
  // cores das classes / caixinhas: harmoniosas e distintas, valem nos temas claros e escuros
  const PAL = ['#3E7CB1', '#E07A5F', '#4FA58A', '#E0A93B', '#8E6BBF', '#D1495B', '#2A9D8F', '#B08968', '#5C6BC0', '#9BA83A'];
  const cor = (i) => PAL[i % PAL.length];
  const nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const nf2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rs2 = (v) => (v < 0 ? '−R$ ' : 'R$ ') + nf2.format(Math.abs(v));
  const p0 = (x) => Math.round(x * 100) + '%', p1 = (x) => (x * 100).toFixed(1).replace('.', ',') + '%';
  const n1 = (x) => x.toFixed(1).replace('.', ',');
  const kmil = (v) => (Math.abs(v) >= 1e6 ? n1(v / 1e6).replace(/,0$/, '') + ' mi' : Math.abs(v) >= 1000 ? nf0.format(Math.round(v / 1000)) + ' mil' : nf0.format(Math.round(v)));
  const kc = (v) => (Math.abs(v) >= 1000 ? n1(v / 1000).replace(/,0$/, '') + 'k' : nf0.format(Math.round(v)));
  const info = (C, t) => `<button class="info" type="button" data-dica="${C.esc(t)}" aria-label="O que é isto?">i</button>`;
  const vazio = (C, tit, msg, link) => `<h2>${tit}</h2><p class="det">${msg}</p>${link ? `<p class="det"><a href="#" data-ir="${link[0]}">${link[1]}</a></p>` : ''}`;
  const passoBom = (max, n) => { const b = max / n, mag = Math.pow(10, Math.floor(Math.log10(b))), f = b / mag; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * mag; };
  // dica de um grupo: total e as maiores compras (como na planilha)
  const dd = (d) => { const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] : ''; };
  function dicaGrupo(C, g, tot, max) {
    const its = (g.itens || []).slice().sort((a, b) => b.valor - a.valor), n = its.length;
    let t = `<strong>${C.esc(g.nome)}</strong><div>${C.brl(g.valor)}<b>${tot > 0 ? p1(g.valor / tot) : ''}</b></div>`;
    if (g.n > 1) t += `<div class="gx-s">${g.n} grupos menores juntos</div>`;
    its.slice(0, max).forEach((x) => { t += `<div class="gx-it"><span>${C.esc(String(x.desc).slice(0, 28))}</span><em>${dd(x.data)}</em><b>${C.brl(x.valor)}</b></div>`; });
    if (n > max) t += `<div class="gx-s">e mais ${n - max} · ${C.brl(its.slice(max).reduce((s, x) => s + x.valor, 0))}</div>`;
    return t;
  }
  const MES3 = (C, k) => C.mesCurto(k);

  // ====================================================================== PARCELAS
  // Linha do tempo: uma linha por compra, uma coluna por mês (14), o número da parcela em cada mês.
  function parcelas(C) {
    const E = C.E, S = E.res.cartoes, esc = C.esc;
    if (!S) return vazio(C, 'Parcelas', 'Sem dados de cartão.');
    const mh = E.hoje.slice(0, 7), N = 14, meses = []; for (let j = 0; j < N; j++) meses.push(Mo().somaMes(mh, j));
    const porId = {}; S.compras.forEach((x) => { porId[x.id] = x; });
    // cada parcela vem da compra lançada no mês (o número está na descrição, "(6/18)"); mês sem compra = parcela já antecipada
    const L = Ct().parcelas(S).map((p) => {
      const cel = new Array(N).fill(null);
      p.ids.forEach((id) => { const x = porId[id]; if (!x) return; const j = meses.indexOf(x.data.slice(0, 7)); if (j < 0) return; const m = x.desc.match(/\(\s*(\d+)\s*\/\s*(\d+)\s*\)/); cel[j] = { n: m ? +m[1] : 0, t: m ? +m[2] : 0, v: (cel[j] ? cel[j].v : 0) + x.valor }; });
      return { p, cel, fim: p.fim.slice(0, 7) };
    }).filter((o) => o.fim >= mh).sort((a, b) => a.fim.localeCompare(b.fim) || a.p.nome.localeCompare(b.p.nome));
    if (!L.length) return vazio(C, 'Parcelas', 'Nenhuma parcela daqui para a frente.');
    const tot = meses.map((_, j) => L.reduce((s, o) => s + (o.cel[j] ? o.cel[j].v : 0), 0));
    // falta pagar = parcelas dos próximos meses + o que ainda não foi pago da parcela deste mês
    const desteMes = L.reduce((s, o) => s + o.p.ids.reduce((a, id) => { const x = porId[id]; return x && x.data.slice(0, 7) === mh ? a + Math.max(0, x.valor - (x.pago || 0)) : a; }, 0), 0);
    const falta = L.reduce((s, o) => s + o.p.restante, 0) + desteMes;
    const nm = (k) => C.MESES[+k.slice(5) - 1].slice(0, 3);
    let g = `<div class="pc-grade" style="--n:${N}"><i class="pc-hoje" style="grid-column:2;grid-row:1 / ${L.length + 3}"></i><span class="pc-cab pc-nome"></span>`;
    meses.forEach((k, j) => { g += `<span class="pc-cab${j === 0 ? ' atual' : ''}" style="grid-column:${j + 2};grid-row:1">${k.slice(5) === '01' || j === 0 ? `<small>${k.slice(0, 4)}</small>` : ''}${nm(k)}</span>`; });
    g += `<span class="pc-cab pc-fim" style="grid-row:1;grid-column:${N + 2}"></span>`;
    L.forEach((o, r) => {
      const row = r + 2, p = o.p, ult = meses.indexOf(o.fim), pri = o.cel.findIndex((c) => c);
      g += `<span class="pc-nome" style="grid-row:${row}"><b>${esc(p.nome)}</b><small>${C.brl(p.valor)}/mês · ${esc(p.card)}</small></span>`;
      const ultL = ult >= 0 ? ult : N - 1;
      if (pri >= 0 && ultL > pri) g += `<i class="pc-linha" style="grid-column:${pri + 2} / ${ultL + 3};grid-row:${row};--r:${r}"></i>`;
      o.cel.forEach((c, j) => {
        if (!c) return;
        const ehUlt = j === ult, tip = `<strong>${esc(p.nome)}</strong><div>${nm(meses[j])}/${meses[j].slice(2, 4)}${c.n ? ' · parcela ' + c.n + (c.t ? '/' + c.t : '') : ''}<b>${rs2(c.v)}</b></div>${ehUlt ? '<div class="gx-s">última parcela</div>' : ''}`;
        g += `<span class="pc-p${ehUlt ? ' ult' : ''}" data-tip="${esc(tip)}" style="grid-column:${j + 2};grid-row:${row};--j:${j};--r:${r}">${c.n || ''}</span>`;
      });
      const acaba = o.fim === mh ? '<b class="dest">acaba este mês</b>' : `<b>acaba ${nm(o.fim)}/${o.fim.slice(2, 4)}</b><small>${p.faltam} ${p.faltam === 1 ? 'parcela falta' : 'parcelas faltam'}</small>`;
      g += `<span class="pc-fim" style="grid-row:${row};grid-column:${N + 2}">${acaba}</span>`;
    });
    const rt = L.length + 2;
    g += `<span class="pc-tot pc-nome" style="grid-row:${rt}">Total no mês</span>`;
    tot.forEach((v, j) => { g += `<span class="pc-tot" style="grid-column:${j + 2};grid-row:${rt}">${v > 0.005 ? nf0.format(Math.round(v)) : '–'}</span>`; });
    g += '</div>';
    return `<div class="ex-cab"><div><h2>Parcelas ${info(C, 'Cada linha é uma compra parcelada; cada bolinha, uma parcela com o número dela. A cor cheia é a última. O total de baixo soma o que cai em cada mês.')}</h2><div class="sub">próximos ${N} meses · este mês ${C.brl(tot[0])}</div></div><div class="ex-num"><b>${C.brl(falta)}</b><small>falta pagar</small></div></div><div class="pc-rol">${g}</div>
      <p class="det" style="margin-top:6px"><a href="#" data-ir="cartoes">Antecipar, trocar de cartão ou cancelar</a></p>`;
  }

  // ====================================================================== PLANO FUTURO
  // Colunas empilhadas: o que já está decidido guardar (investir + cada caixinha) nos próximos meses.
  function plano(C) {
    const R = C.E.res, esc = C.esc, ks = Object.keys(R.plano).sort();
    if (!ks.length) return vazio(C, 'Plano futuro', 'Nada previsto para os próximos meses.');
    const nomes = []; ks.forEach((k) => R.plano[k].cxLista.forEach((c) => { if (!nomes.includes(c.nome)) nomes.push(c.nome); }));
    const tot = (k) => R.plano[k].inv + R.plano[k].cx, max = Math.max(1, ...ks.map(tot));
    const somaInv = ks.reduce((s, k) => s + R.plano[k].inv, 0), somaCx = ks.reduce((s, k) => s + R.plano[k].cx, 0);
    const lpDe = (k) => R.painel.find((l) => l.mes === k);
    const col = (k, i) => {
      const p = R.plano[k], t = tot(k), lp = lpDe(k);
      const seg = (v, c, n) => (v > 0.5 ? `<i style="flex:${v};background:${c}" data-tip="${esc(`<strong>${n}</strong><div>${C.mesCurto(k)}<b>${C.brl(v)}</b></div>`)}"></i>` : '');
      let s = seg(p.inv, 'var(--bom)', 'Investir');
      p.cxLista.forEach((c) => { s += seg(c.valor, cor(nomes.indexOf(c.nome) + 1), c.nome); });
      const tip = `<strong>${C.mesCurto(k)}</strong><div>Investir<b>${C.brl(p.inv)}</b></div>${p.cxLista.map((c) => `<div>${esc(c.nome)}<b>${C.brl(c.valor)}</b></div>`).join('')}<div class="gx-s">${lp && lp.renda > 0 ? p0(t / lp.renda) + ' da renda prevista' : ''}</div>`;
      return `<div class="pf-col" style="--i:${i}" data-tip="${esc(tip)}"><b class="pf-v">${t > 0.5 ? kc(t) : ''}</b><div class="pf-area"><div class="pf-pilha" style="height:${(t / max * 100).toFixed(1)}%">${s}</div></div><span>${C.MESES[+k.slice(5) - 1].slice(0, 3)}${k.slice(5) === '01' ? '<small>' + k.slice(2, 4) + '</small>' : ''}</span></div>`;
    };
    const leg = `<span><i style="background:var(--bom)"></i>Investir</span>` + nomes.map((n, i) => `<span><i style="background:${cor(i + 1)}"></i>${esc(n)}</span>`).join('');
    return `<div class="ex-cab"><div><h2>Plano futuro ${info(C, 'O que você já decidiu guardar nos próximos meses e ainda não lançou: % de investir da aba Renda e % de cada caixinha. Quando você lança o aporte, o previsto vira real e sai daqui.')}</h2><div class="sub">guardado previsto · ${ks.length} meses</div></div><div class="ex-num"><b>${C.brl(somaInv + somaCx)}</b><small>no total</small></div></div>
      <div class="ex-chips"><span><i style="background:var(--bom)"></i>investir <b>${C.brl(somaInv)}</b></span><span><i style="background:${nomes.length > 1 ? `linear-gradient(90deg,${nomes.map((_, i) => cor(i + 1)).join(',')})` : cor(1)}"></i>caixinhas <b>${C.brl(somaCx)}</b></span></div>
      <div class="pf-bars" style="--n:${ks.length}">${ks.map(col).join('')}</div><div class="orc-leg">${leg}</div>`;
  }

  // ====================================================================== CARTEIRA
  function carteira(C) {
    const E = C.E, esc = C.esc, K = Ca().calcular(E.dados);
    if (!K.ok) return vazio(C, 'Carteira', 'Importe o Gastos.xlsm de novo (Config) para trazer a carteira.');
    const cl = K.classes.filter((c) => c.atual > 0.5 || c.meta > 0).sort((a, b) => b.atual - a.atual);
    const idx = (c) => K.classes.findIndex((x) => x.classe === c.classe);
    const max = Math.max(...cl.map((c) => Math.max(c.pct, c.meta)), 0.01);
    const pilha = cl.filter((c) => c.pct > 0.001).map((c, i) => `<i style="flex:${c.pct};background:${cor(idx(c))};animation-delay:${i * 60}ms" data-tip="${esc(`<strong>${esc(c.classe)}</strong><div>atual<b>${p1(c.pct)}</b></div><div>valor<b>${C.brl(c.atual)}</b></div><div>meta<b>${p1(c.meta)}</b></div>`)}"></i>`).join('');
    const linhas = cl.map((c, i) => {
      const d = c.dif, cc = idx(c), chip = Math.abs(d) < 0.005 ? 'ok' : Math.abs(d) > 0.03 ? 'ruim' : 'aviso';
      return `<div class="cr-l" style="--c:${cor(cc)}">
        <div class="cr-t"><i></i><b>${esc(c.classe)}</b><span class="cr-p">${p1(c.pct)}</span><em class="${chip}">${d >= 0 ? '+' : '−'}${(Math.abs(d) * 100).toFixed(1).replace('.', ',')} pp</em></div>
        <div class="fl-tr cr-tr"><i style="width:${(c.pct / max * 100).toFixed(1)}%"></i>${c.meta > 0 ? `<u style="left:${(c.meta / max * 100).toFixed(1)}%" title="meta ${p1(c.meta)}"></u>` : ''}</div>
        <small>${C.brl(c.atual)} · meta ${p1(c.meta)}${Math.abs(c.falta) >= 1 ? ' · ' + (c.falta > 0 ? 'comprar ' : 'passou ') + C.brl(Math.abs(c.falta)) : ''}</small></div>`;
    }).join('');
    return `<div class="ex-cab"><div><h2>Carteira ${info(C, 'Como o patrimônio investido está dividido por classe. A barra é o peso atual; o traço, a meta. O chip mostra a diferença em pontos percentuais; "comprar" é quanto falta para chegar na meta com o patrimônio de hoje.')}</h2><div class="sub">peso atual × meta</div></div><div class="ex-num"><b>${C.brl(K.total)}</b><small>investido</small></div></div>
      <div class="cr-pilha">${pilha}</div><div class="cr-lista">${linhas}</div>
      <p class="det" style="margin-top:8px"><a href="#" data-ir="carteira">Abrir a Carteira completa</a> · <a href="#" data-ir="saude">Retorno na Saúde</a></p>`;
  }

  // ====================================================================== PARETO (SVG medido)
  function paretoHtml(C, L, mes) {
    if (!L.length) return vazio(C, 'Pareto do consumo', 'Sem consumo lançado neste mês.');
    const tot = L.reduce((s, x) => s + x.valor, 0);
    let ac = 0, ate80 = 0; L.forEach(({ valor: v }, i) => { ac += v; if (ac / tot - v / tot < 0.8) ate80 = i + 1; });
    return `<div class="ex-cab"><div><h2>Pareto do consumo ${info(C, 'Os grupos que mais pesam, do maior para o menor. A linha é o acumulado: onde ela cruza 80% estão os poucos grupos que explicam a maior parte do gasto. Sem parcelas, sem o que a caixinha pagou e sem o arrasto do mês anterior; o que passou para a fatura seguinte conta aqui, como no Fluxo.')}</h2><div class="sub">${C.nomeMes(mes)} · ${ate80} ${ate80 === 1 ? 'grupo explica' : 'grupos explicam'} 80%</div></div><div class="ex-num"><b>${C.brl(tot)}</b><small>consumo</small></div></div>
      <div class="ex-graf" data-ex="pareto"></div>`;
  }
  function paretoSvg(C, alvo) {
    const L = alvo._dados || [], esc = C.esc, W = Math.max(300, alvo.clientWidth || 600); let H = Math.round(Math.min(330, Math.max(230, W * 0.5)));
    // celular: barras estreitas demais para o nome deitado; o nome vai inclinado e o % sobe para cima da barra
    const giro = (W - 84) / Math.max(1, L.length) < 58; if (giro) H = Math.max(H, 290);
    const l = 44, r = 40, t = 16, b = giro ? 84 : 40, n = L.length, tot = L.reduce((s, x) => s + x.valor, 0), mx = Math.max(...L.map((x) => x.valor)) * 1.12;
    const bw = (W - l - r) / n, x = (i) => l + bw * (i + 0.5), y = (v) => t + (H - t - b) * (1 - v / mx), yp = (f) => t + (H - t - b) * (1 - f);
    let g = '', ac = 0; const pts = [];
    for (let k = 0; k <= 4; k++) { const v = mx * k / 4; g += `<path d="M${l} ${y(v).toFixed(1)}H${W - r}" stroke="var(--grade)" opacity=".5" stroke-dasharray="1 5" stroke-linecap="round"/><text x="${l - 6}" y="${(y(v) + 3.5).toFixed(1)}" text-anchor="end" font-size="10.5">${kc(v)}</text>`; }
    [0, 0.5, 1].forEach((f) => { g += `<text x="${W - r + 6}" y="${(yp(f) + 3.5).toFixed(1)}" font-size="10.5">${Math.round(f * 100)}%</text>`; });
    g += `<path d="M${l} ${yp(0.8)} H${W - r}" stroke="var(--aviso)" stroke-width="1.5" stroke-dasharray="6 5"/><text x="${W - r - 2}" y="${yp(0.8) - 5}" text-anchor="end" font-size="10.5" style="fill:var(--aviso);font-weight:700">80%</text>`;
    let bars = '', lab = '';
    L.forEach((gg, i) => {
      const nome = gg.nome, v = gg.valor, antes = ac; ac += v; pts.push([x(i), yp(ac / tot)]);
      const dentro = antes / tot < 0.8, h = Math.max(2, y(0) - y(v)), w = Math.min(70, bw * 0.6);
      const tip = dicaGrupo(C, gg, tot, 5) + `<div class="gx-s">acumulado ${p1(ac / tot)}</div>`;
      bars += `<g class="pr-b" style="animation-delay:${i * 55}ms" data-tip="${esc(tip)}"><rect x="${(x(i) - bw / 2).toFixed(1)}" y="${t}" width="${bw.toFixed(1)}" height="${H - t - b}" fill="transparent"/><rect x="${(x(i) - w / 2).toFixed(1)}" y="${(y(v)).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="6" fill="${dentro ? 'url(#prG)' : 'url(#prM)'}"/></g>`;
      if (giro) {
        const nm = nome.length > 15 ? nome.slice(0, 14) + '…' : nome, xl = x(i) + 3, yl = H - b + 12;
        lab += `<text transform="rotate(-42 ${xl.toFixed(1)} ${yl})" x="${xl.toFixed(1)}" y="${yl}" text-anchor="end" font-size="10.5" style="fill:var(--txt)">${esc(nm)}<title>${esc(nome)}</title></text><text x="${x(i).toFixed(1)}" y="${(y(v) - 5).toFixed(1)}" text-anchor="middle" font-size="9.5">${p0(v / tot)}</text>`;
        return;
      }
      const nm = nome.length > Math.max(6, Math.floor(bw / 6.4)) ? nome.slice(0, Math.max(5, Math.floor(bw / 6.4) - 1)) + '…' : nome;
      lab += `<text x="${x(i).toFixed(1)}" y="${H - b + 15}" text-anchor="middle" font-size="10.5" style="fill:var(--txt)">${esc(nm)}</text><text x="${x(i).toFixed(1)}" y="${H - b + 28}" text-anchor="middle" font-size="10">${p0(v / tot)}</text>`;
    });
    const Gf_ = Gf();
    g = `<defs><linearGradient id="prG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--acento)"/><stop offset="1" stop-color="var(--acento)" stop-opacity=".55"/></linearGradient><linearGradient id="prM" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--ref)" stop-opacity=".75"/><stop offset="1" stop-color="var(--ref)" stop-opacity=".3"/></linearGradient><clipPath id="prRev"><rect class="gx-rev" x="0" y="0" width="${W}" height="${H}"/></clipPath></defs>` + g + bars +
      `<g clip-path="url(#prRev)"><path d="${Gf_.suave(pts)}" fill="none" stroke="var(--txt)" stroke-width="2.6" stroke-linecap="round" opacity=".8"/>${pts.map((p) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4" fill="var(--card)" stroke="var(--txt)" stroke-width="2.2"/>`).join('')}</g>` + lab;
    alvo.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Pareto do consumo por grupo" style="display:block;overflow:visible">${g}</svg>`;
  }

  // ====================================================================== GRUPOS (como na planilha: consumo por grupo, dica com as maiores compras)
  function grupos(C, L, mes, renda) {
    if (!L.length) return vazio(C, 'Gasto por grupo', 'Sem consumo lançado neste mês.');
    const tot = L.reduce((s, x) => s + x.valor, 0), mx = L[0].valor, esc = C.esc;
    const pilha = L.map((g, i) => `<i style="flex:${g.valor};background:${cor(i)};animation-delay:${i * 55}ms" data-tip="${esc(dicaGrupo(C, g, tot, 8))}"></i>`).join('');
    // v0.62 · o Pareto entrou aqui: a linha tracejada marca onde o acumulado passa de 80% (os poucos grupos que explicam quase tudo)
    let ac = 0, ate80 = 0; L.forEach(({ valor: v }, i) => { ac += v; if (ac / tot - v / tot < 0.8) ate80 = i + 1; });
    ac = 0;
    const lin = L.map((g, i) => { ac += g.valor; return `<div class="gp-l" style="--c:${cor(i)};--i:${i}" data-tip="${esc(dicaGrupo(C, g, tot, 8) + `<div class="gx-s">acumulado ${p1(ac / tot)}</div>`)}">
      <span class="gp-n"><i></i>${esc(g.nome)}</span><div class="fl-tr gp-tr"><i style="width:${(g.valor / mx * 100).toFixed(1)}%"></i></div><b>${C.brl(g.valor)}</b><small>${p0(g.valor / tot)}</small></div>` +
      (i === ate80 - 1 && ate80 < L.length ? `<div class="gp-80" role="separator"><span>acima daqui: 80% do consumo</span></div>` : ''); }).join('');
    return `<div class="ex-cab"><div><h2>Gasto por grupo ${info(C, 'Consumo do dia a dia do mês por grupo, sem parcelas, sem o que a caixinha pagou e sem o arrasto do mês anterior (os mesmos grupos do Fluxo). A linha tracejada marca onde o acumulado passa de 80%: os grupos acima dela explicam a maior parte do gasto. Passe o mouse (ou toque) para ver as maiores compras de cada grupo.')}</h2><div class="sub">${C.nomeMes(mes)}${renda > 0 ? ' · ' + p0(tot / renda) + ' da renda' : ''}${L.length > 1 ? ' · ' + ate80 + (ate80 === 1 ? ' grupo faz' : ' grupos fazem') + ' 80%' : ''}</div></div><div class="ex-num"><b>${C.brl(tot)}</b><small>consumo</small></div></div>
      <div class="cr-pilha">${pilha}</div><div class="gp-lista">${lin}</div>`;
  }

  // ====================================================================== MARCOS (SVG medido)
  function marcosHtml(C) {
    const L = calcLib(C); if (!L) return vazio(C, 'Marcos', 'Importe o Gastos.xlsm de novo (Config) para trazer a Liberdade.');
    const Mc = L.marcos;
    return `<div class="ex-cab"><div><h2>Tempo até cada marco ${info(C, 'O patrimônio crescendo só com o seu aporte mensal e o retorno real das premissas da Liberdade. Cada ponto é um marco (100 mil, 200 mil...) e embaixo está o tempo de cada trecho. A bolinha verde é você hoje. Passe o mouse (ou o dedo) para ver o valor em cada momento.')}</h2><div class="sub">aporte ${C.brl(Mc.aporte)}/mês a ${p1(Mc.ret)} real ao ano · a curva parte do zero</div></div></div><div class="ex-graf" data-ex="marcos"></div>`;
  }
  function calcLib(C) { try { const L = Lb().calcular(C.E.dados, C.E.res, C.E.hoje); return L && L.marcos ? L : null; } catch (e) { return null; } }
  function marcosSvg(C, alvo) {
    const L = calcLib(C); if (!L) return; const Mc = L.marcos, esc = C.esc;
    if (!Mc.curva.length) { alvo.innerHTML = '<p class="det">Sem aporte nem retorno para desenhar a curva.</p>'; return; }
    const W = Math.max(300, alvo.clientWidth || 600), H = Math.round(Math.min(380, Math.max(250, W * 0.46))), l = 46, r = 16, t = 22, b = 52;
    const px = (a) => l + a / Mc.anosTopo * (W - l - r), py = (v) => t + (H - t - b) * (1 - Math.min(v, Mc.topo) / Mc.topo), Gf_ = Gf();
    let g = '';
    for (let k = 0; k <= 4; k++) { const v = Mc.topo * k / 4; g += `<path d="M${l} ${py(v).toFixed(1)}H${W - r}" stroke="var(--grade)" opacity=".5" stroke-dasharray="1 5" stroke-linecap="round"/><text x="${l - 6}" y="${(py(v) + 3.5).toFixed(1)}" text-anchor="end" font-size="10.5">${kmil(v)}</text>`; }
    const passo = Math.max(1, Math.ceil(Mc.anosTopo / 8));
    for (let a = 0; a <= Mc.anosTopo + 1e-9; a += passo) g += `<text x="${px(a).toFixed(1)}" y="${H - b + 16}" text-anchor="middle" font-size="10.5">${a === 0 ? '0' : a + (a === passo ? ' anos' : '')}</text>`;
    const v0 = Mc.voce !== null && Mc.voceNoGrafico ? Mc.voce : 0, cel0 = W < 520;
    const durC = (x) => { const m = Math.max(0, Math.round(x * 12)), an = Math.floor(m / 12), me = m - an * 12; return an ? an + 'a' + (me ? ' ' + me + 'm' : '') : me + 'm'; };
    const pts = Mc.curva.map((p) => [px(p.anos), py(p.y * Mc.topo)]), d = Gf_.suave(pts);
    g += `<defs><linearGradient id="mcA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--acento)" stop-opacity=".28"/><stop offset="1" stop-color="var(--acento)" stop-opacity=".02"/></linearGradient><clipPath id="mcRev"><rect class="gx-rev" x="0" y="0" width="${W}" height="${H}"/></clipPath></defs><g clip-path="url(#mcRev)">`;
    g += `<path d="${d} L${pts[pts.length - 1][0].toFixed(1)},${py(0)} L${px(0)},${py(0)}Z" fill="url(#mcA)"/><path d="${d}" fill="none" stroke="var(--acento)" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/></g>`;
    { let ult = -99; Mc.pontos.forEach((p) => { p._skip = false; if (p.anos === null || p.anos <= v0 + 0.02) return; const xx = px(p.anos); if (xx - ult < (cel0 ? 50 : 54) || (Mc.voce !== null && Mc.voceNoGrafico && Math.abs(xx - px(v0)) < 40)) p._skip = true; else ult = xx; }); }
    if (Mc.voce !== null && Mc.voceNoGrafico) g += `<path d="M${px(v0).toFixed(1)} ${py(Mc.vocePat).toFixed(1)} V${H - b}" stroke="var(--bom)" stroke-width="1.6" stroke-dasharray="2 3"/><text x="${px(v0).toFixed(1)}" y="${H - b + 36}" text-anchor="middle" font-size="10" style="fill:var(--bom);font-weight:800">hoje</text>`;
    Mc.pontos.forEach((p, i) => {
      if (p.anos === null) return;
      const x = px(p.anos), y = py(p.valor);
      g += `<g class="mc-pt" style="animation-delay:${400 + i * 90}ms"><path d="M${x.toFixed(1)} ${y.toFixed(1)} V${H - b}" stroke="var(--acento)" stroke-dasharray="3 4" opacity=".4"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="var(--card)" stroke="var(--acento)" stroke-width="3"/>`;
      const cel = W < 520, mostra = !cel || p.k % 2 === 0 || p.k === Mc.n;
      if (mostra) g += `<text x="${(x - 6).toFixed(1)}" y="${(y - 11).toFixed(1)}" text-anchor="${p.k === Mc.n ? 'end' : 'middle'}" font-size="10.5" style="fill:var(--txt);font-weight:700">${esc(p.rotulo)}</text>`;
      if (p.anos > v0 + 0.02 && (!p._skip)) g += `<text x="${x.toFixed(1)}" y="${H - b + 36}" text-anchor="middle" font-size="10" style="fill:var(--acento);font-weight:700">+${durC(p.anos - v0)}</text>`;
      g += '</g>';
    });
    if (Mc.voceNoGrafico && Mc.voce !== null) {
      const x = px(Mc.voce), y = py(Mc.vocePat), tl = Mc.voceTxt.split('\n');
      g += `<g class="mc-pt" style="animation-delay:900ms"><circle class="rt-hoje" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" fill="var(--bom)" stroke="var(--card)" stroke-width="3"/>`;
      if (!cel0) { const dir = x < 170; tl.forEach((s2, i) => { g += `<text x="${(dir ? x + 4 : x - 10).toFixed(1)}" y="${(y - 34 + i * 13).toFixed(1)}" text-anchor="${dir ? 'start' : 'end'}" font-size="11" style="fill:var(--bom);font-weight:${i ? 600 : 800}">${esc(s2)}</text>`; }); }
      g += '</g>';
    }
    const vTxt = cel0 && Mc.voce !== null && Mc.voceNoGrafico ? `<div class="mc-voce">${Mc.voceTxt.split('\n').map((s2, i) => `<span class="${i ? 'f' : ''}">${esc(s2)}</span>`).join('')}</div>` : '';
    alvo.innerHTML = vTxt + `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Tempo até cada marco" style="display:block;overflow:visible;cursor:crosshair">${g}</svg>`;
    const interp = (a) => { const c = Mc.curva; for (let i = 1; i < c.length; i++) if (c[i].anos >= a) { const f = (a - c[i - 1].anos) / ((c[i].anos - c[i - 1].anos) || 1); return (c[i - 1].y + f * (c[i].y - c[i - 1].y)) * Mc.topo; } return c[c.length - 1].y * Mc.topo; };
    Gf_.cursor({ alvo, W, H, x0: l, x1: W - r, T: t, B: b, idx: (xs) => Math.max(0, Math.min(Mc.anosTopo, (xs - l) / (W - l - r) * Mc.anosTopo)),
      info: (a) => {
        const v = interp(a), dur = (x) => { let m = Math.round(x * 12); const an = Math.floor(m / 12); m -= an * 12; return (an ? an + (an === 1 ? ' ano' : ' anos') : '') + (an && m ? ' e ' : '') + (m || !an ? m + (m === 1 ? ' mês' : ' meses') : ''); };
        const prox = Mc.pontos.find((p) => p.anos !== null && p.valor > v + 1), ant = Mc.pontos.filter((p) => p.anos !== null && p.valor <= v + 1).pop();
        const dd = a - v0, daqui = Math.abs(dd) < 0.04 ? '<div>você está aqui</div>' : `<div>${dd > 0 ? 'daqui a' : 'há'} <b>${dur(Math.abs(dd))}</b></div>`;
        return { x: px(a), pts: [{ y: py(v), cor: 'var(--acento)' }], html: `<strong>${C.brl(v)}</strong>${daqui}` + (prox && prox.anos > v0 ? `<div>marco ${esc(prox.rotulo)} · <b>${dd >= 0 || prox.anos - v0 >= 0 ? 'em ' + dur(Math.max(0, prox.anos - v0)) : ''}</b></div>` : '') };
      } });
  }

  // ====================================================================== MONTE CARLO (SVG medido)
  function mcDados(C) {
    const E = C.E, D = E.dados, L = calcLib(C); if (!L || !(L.meta > 0)) return null;
    const cr = D.carteira && D.carteira.correlacao, vr = cr && cr.resumo.find((x) => /^Volatilidade da carteira/.test(x.k));
    const key = [E.hoje, L.pat, L.meta, L.p.ret, L.aporte, vr ? vr.v : 0].join('|');
    if (E._mc && E._mc.key === key) return E._mc.M;
    const M = Lb().monteCarlo(L, L.p.ret, vr ? vr.v : 0, E.hoje); M.hist = (Lb().historico ? Lb().historico(D) : []).filter((h) => h.mes < E.hoje.slice(0, 7) && h.pat > 0);
    E._mc = { key, M }; return M;
  }
  function mcHtml(C) {
    const M = mcDados(C); if (!M) return vazio(C, 'Monte Carlo', 'Preencha a meta na Liberdade (patrimônio, aporte, retorno e custo de vida) para simular.', ['liberdade', 'Abrir a Liberdade']);
    return `<div class="ex-cab"><div><h2>Monte Carlo da meta ${info(C, 'Mil futuros possíveis para o seu patrimônio: cada mês o retorno sorteia dentro do risco da carteira e entra o aporte. Aqui estão 100 deles. Azul chega na meta até ' + (M.ano0 + M.anos) + ', vermelho não. A linha escura grossa é o que já aconteceu; a fina, a mediana. Passe o mouse para ver os valores.')}</h2><div class="sub">${Math.round(M.chega * 100)}% dos ${nf0.format(M.nSim)} cenários chegam a ${C.brl(M.meta)} até ${M.ano0 + M.anos}${M.anoMed ? ' · mediana chega em ' + M.anoMed : ''}</div></div><div class="ex-num"><b>${Math.round(M.chega * 100)}%</b><small>chegam</small></div></div>
      <div class="ex-graf" data-ex="mc"></div><div class="legenda"><span><i class="lg-l" style="background:var(--acento)"></i>chega na meta</span><span><i class="lg-l" style="background:var(--ruim)"></i>não chega</span><span><i class="lg-l" style="background:var(--txt);height:3px"></i>histórico</span><span><i class="lg-l" style="background:var(--txt);opacity:.55"></i>mediana</span><span><i class="lg-l tr" ></i>meta</span></div>`;
  }
  function mcSvg(C, alvo) {
    const M = mcDados(C); if (!M) return; const Gf_ = Gf();
    const W = Math.max(300, alvo.clientWidth || 600), H = Math.round(Math.min(400, Math.max(260, W * 0.5))), l = 46, r = 16, t = 14, b = 28;
    const nH = M.hist.length, m = M.anos * 12, t0 = -nH, mx = M.meta * 2.2;
    const px = (mes) => l + (mes - t0) / (m - t0) * (W - l - r), py = (v) => t + (H - t - b) * (1 - Math.min(v, mx) / mx);
    let g = '';
    { const st = passoBom(mx, 4); for (let v = 0; v <= mx + 1e-6; v += st) g += `<path d="M${l} ${py(v).toFixed(1)}H${W - r}" stroke="var(--grade)" opacity=".5" stroke-dasharray="1 5" stroke-linecap="round"/><text x="${l - 6}" y="${(py(v) + 3.5).toFixed(1)}" text-anchor="end" font-size="10.5">${kmil(v)}</text>`; }
    for (let a = 0; a <= M.anos; a += 5) g += `<text x="${px(a * 12).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="10.5">${M.ano0 + a}</text>`;
    g += `<defs><clipPath id="mcRev2"><rect class="gx-rev" x="0" y="0" width="${W}" height="${H}"/></clipPath></defs><g clip-path="url(#mcRev2)">`;
    // faixa 10–90 bem suave atrás
    const bd = M.bandas, up = bd.map((x) => [px(x.t), py(x.p[5])]), lo = bd.map((x) => [px(x.t), py(x.p[1])]);
    g += `<path d="${Gf_.faixa(up, lo)}" fill="var(--acento)" opacity=".08"/>`;
    M.caminhos.forEach((c, k) => {
      const pts = c.v.map((v, i) => [px(i * 3), py(v)]), d = Gf_.suave(pts);
      g += `<g class="mc-g" data-k="${k}"><path class="mc-c ${c.bateu ? 'ok' : 'no'}" d="${d}"/><path class="mc-hit" d="${d}"/></g>`;
    });
    g += `<path d="M${l} ${py(M.meta).toFixed(1)}H${W - r}" stroke="var(--ref)" stroke-width="2" stroke-dasharray="7 5"/>`;
    g += `<path d="${Gf_.suave(bd.map((x) => [px(x.t), py(x.p[3])]))}" fill="none" stroke="var(--txt)" stroke-width="2.4" opacity=".6" stroke-linecap="round"/>`;
    if (nH) { const hp = M.hist.map((h, i) => [px(t0 + i), py(h.pat)]); hp.push([px(0), py(bd[0].p[3])]); g += `<path d="${Gf_.suave(hp)}" fill="none" stroke="var(--txt)" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`; }
    g += '</g>';
    g += `<text x="${l + 6}" y="${(py(M.meta) - 6).toFixed(1)}" font-size="10.5" style="fill:var(--sub);font-weight:700">meta ${kmil(M.meta)}</text>`;
    alvo.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Monte Carlo da meta" style="display:block;overflow:visible;cursor:crosshair">${g}</svg>`;
    alvo._cen = null; alvo.addEventListener('pointerover', (ev) => { const t = ev.target.closest ? ev.target.closest('.mc-g') : null; alvo._cen = t ? +t.dataset.k : null; });
    const mesDe = (i) => { const k = Mo().somaMes(C.E.hoje.slice(0, 7), i); return C.MESES[+k.slice(5) - 1].slice(0, 3) + '/' + k.slice(2, 4); };
    Gf_.cursor({ alvo, W, H, x0: l, x1: W - r, T: t, B: b, idx: (xs) => Math.max(t0, Math.min(m, Math.round(t0 + (xs - l) / (W - l - r) * (m - t0)))),
      info: (i) => {
        if (i < 0) { const h = M.hist[i - t0]; if (!h) return null; return { x: px(i), pts: [{ y: py(h.pat), cor: 'var(--txt)' }], html: `<strong>${mesDe(i)}</strong><div>patrimônio real<b>${C.brl(h.pat)}</b></div>` }; }
        const q = Math.min(bd.length - 1, Math.round(i / 3)), p = bd[q].p, pts = [{ y: py(p[3]), cor: 'var(--txt)' }, { y: py(p[1]), cor: 'var(--ruim)', r: 3.5 }, { y: py(p[5]), cor: 'var(--acento)', r: 3.5 }];
        let h = `<strong>${mesDe(q * 3)}</strong><div>mediana<b>${C.brl(p[3])}</b></div><div><i style="background:var(--acento)"></i>otimista (90%)<b>${C.brl(p[5])}</b></div><div><i style="background:var(--ruim)"></i>pessimista (10%)<b>${C.brl(p[1])}</b></div>`;
        const c = alvo._cen !== null && alvo._cen !== undefined ? M.caminhos[alvo._cen] : null;
        if (c) {   // linha sob o mouse: valor aqui, onde termina e quando (se) chega na meta
          const qh = c.v.findIndex((v) => v >= M.meta), fim = c.v[c.v.length - 1], cc = c.bateu ? 'var(--acento)' : 'var(--ruim)';
          pts.push({ y: py(c.v[q]), cor: cc, r: 6 });
          h += `<div class="sep"><i style="background:${cc}"></i>linha sob o mouse<b>${C.brl(c.v[q])}</b></div><div class="sep2">termina em ${M.ano0 + M.anos}<b>${C.brl(fim)}</b></div><div class="sep2">${c.bateu && qh >= 0 ? 'chega na meta em<b style="color:var(--acento)">' + mesDe(qh * 3) + '</b>' : 'meta<b style="color:var(--ruim)">não chega</b>'}</div>`;
        } else h += `<div class="gx-s">meta ${C.brl(M.meta)}</div>`;
        return { x: px(q * 3), pts, html: h };
      } });
  }

  // ====================================================================== RISCO × RETORNO (SVG medido)
  function riscoHtml(C) {
    const cr = C.E.dados.carteira && C.E.dados.carteira.correlacao;
    if (!cr || !cr.volCls) return vazio(C, 'Risco × retorno', 'Falta calcular a Correlação: abra Análises > Correlação e use "Atualizar cotações".', ['corr', 'Abrir a Correlação']);
    return `<div class="ex-cab"><div><h2>Risco × retorno ${info(C, 'Cada bolha é uma classe da carteira: quanto mais para a direita, mais ela oscila; quanto mais alto, mais rendeu ao ano (em R$, preço sem dividendos). O tamanho é o peso na carteira. Idealmente: alto e à esquerda.')}</h2><div class="sub">${C.esc(cr.periodo || '')} · tamanho = peso na carteira</div></div></div><div class="ex-graf" data-ex="risco"></div>`;
  }
  function riscoSvg(C, alvo) {
    const cr = C.E.dados.carteira.correlacao, esc = C.esc, W = Math.max(300, alvo.clientWidth || 600), H = Math.round(Math.min(380, Math.max(260, W * 0.5)));
    const l = 48, r = 18, t = 14, b = 40, ok = cr.classes.map((n, i) => i).filter((i) => cr.volCls[i] !== null && cr.retCls[i] !== null);
    if (!ok.length) { alvo.innerHTML = '<p class="det">Sem histórico suficiente (12 meses) nas classes.</p>'; return; }
    let xM = Math.max(...ok.map((i) => cr.volCls[i])), yMin = Math.min(0, ...ok.map((i) => cr.retCls[i])), yMax = Math.max(...ok.map((i) => cr.retCls[i]));
    xM = Math.ceil((xM + 0.03) / 0.1) * 0.1; yMin = Math.floor((yMin - 0.02) / 0.05) * 0.05; yMax = Math.ceil((yMax + 0.02) / 0.05) * 0.05;
    const px = (v) => l + v / xM * (W - l - r), py = (v) => t + (H - t - b) * (1 - (v - yMin) / (yMax - yMin)), pm = Math.max(...cr.pesoCls, 0.01);
    let g = '';
    for (let v = yMin; v <= yMax + 1e-9; v += 0.05) g += `<path d="M${l} ${py(v).toFixed(1)}H${W - r}" stroke="var(--grade)" opacity="${Math.abs(v) < 1e-9 ? 0.9 : 0.5}" ${Math.abs(v) < 1e-9 ? '' : 'stroke-dasharray="1 5" stroke-linecap="round"'}/><text x="${l - 6}" y="${(py(v) + 3.5).toFixed(1)}" text-anchor="end" font-size="10.5">${Math.round(v * 100)}%</text>`;
    for (let v = 0; v <= xM + 1e-9; v += 0.1) g += `<text x="${px(v).toFixed(1)}" y="${H - b + 16}" text-anchor="middle" font-size="10.5">${Math.round(v * 100)}%</text>`;
    g += `<text x="${(l + (W - l - r) / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="10.5">risco (volatilidade ao ano)</text><text transform="translate(12 ${(t + (H - t - b) / 2).toFixed(1)}) rotate(-90)" text-anchor="middle" font-size="10.5">retorno ao ano</text>`;
    const ord = ok.slice().sort((a, c) => cr.pesoCls[c] - cr.pesoCls[a]), caixas = [];
    ord.forEach((i, k) => {
      const x = px(cr.volCls[i]), y = py(cr.retCls[i]), rad = 6 + 14 * Math.sqrt(cr.pesoCls[i] / pm), nome = cr.classes[i];
      const tip = `<strong>${esc(nome)}</strong><div>retorno<b>${p1(cr.retCls[i])} a.a.</b></div><div>risco<b>${p1(cr.volCls[i])} a.a.</b></div><div>peso<b>${p1(cr.pesoCls[i])}</b></div>${cr.parteRisco && cr.parteRisco[i] !== null ? `<div>parte do risco<b>${p1(cr.parteRisco[i])}</b></div>` : ''}`;
      g += `<g class="rk-b" style="animation-delay:${k * 80}ms" data-tip="${esc(tip)}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rad.toFixed(1)}" fill="${cor(i)}" fill-opacity=".82" stroke="var(--card)" stroke-width="2"/></g>`;
      // rótulo: testa 4 posições e fica com a que menos encosta
      const w = nome.length * 5.9, cands = [[rad + 5, 4, 'start'], [-rad - 5, 4, 'end'], [0, -rad - 6, 'middle'], [0, rad + 14, 'middle']];
      let melhor = cands[0], pior = 1e9;
      cands.forEach((c) => { const x0 = c[2] === 'start' ? x + c[0] : c[2] === 'end' ? x + c[0] - w : x - w / 2, y0 = y + c[1] - 10, bx = { x: x0, y: y0, w, h: 13 };
        let sc = 0; caixas.forEach((o) => { const ox = Math.max(0, Math.min(bx.x + bx.w, o.x + o.w) - Math.max(bx.x, o.x)), oy = Math.max(0, Math.min(bx.y + bx.h, o.y + o.h) - Math.max(bx.y, o.y)); sc += ox * oy; });
        if (bx.x < l - 4) sc += 400; if (bx.x + bx.w > W - 2) sc += 400; if (bx.y < 0) sc += 400; if (sc < pior) { pior = sc; melhor = c; } });
      const c = melhor, x0 = c[2] === 'start' ? x + c[0] : c[2] === 'end' ? x + c[0] - w : x - w / 2;
      caixas.push({ x: x0, y: y + c[1] - 10, w, h: 13 });
      g += `<text x="${(x + c[0]).toFixed(1)}" y="${(y + c[1]).toFixed(1)}" text-anchor="${c[2]}" font-size="11" style="fill:var(--txt);font-weight:700;paint-order:stroke;stroke:var(--card);stroke-width:3px;pointer-events:none">${esc(nome)}</text>`;
    });
    alvo.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Risco por retorno das classes" style="display:block;overflow:visible">${g}</svg>`;
  }

  // ====================================================================== SAÚDE (igual ao visual da planilha)
  function saude(C) {
    const E = C.E, D = E.dados, esc = C.esc;
    if (!D.saude && !D.cdi && !D.carteira) return vazio(C, 'Saúde financeira', 'Importe o Gastos.xlsm de novo (Config) para trazer a carteira, o CDI e as premissas da Saúde.');
    let S; try { S = Sd().calcular(D, E.res, E.hoje); } catch (e) { return vazio(C, 'Saúde financeira', 'Não foi possível calcular a Saúde agora.'); }
    const R = S.reserva, PA = S.parcelas, EV = S.estilo, CA = S.carteira, CD = S.cdi, LI = S.liberdade, PO = S.poupanca, meta = S.meta || 6;
    const sec = (tit, corpo, dica) => `<section class="sa-sec"><h3>${tit}${dica ? info(C, dica) : ''}</h3>${corpo}</section>`;
    const bar = (v, c, marca) => `<div class="fl-tr sa-tr" style="--fc:${c}"><i style="width:${Math.max(0, Math.min(100, v * 100)).toFixed(1)}%"></i>${marca || ''}</div>`;
    // divergente: do zero para os dois lados
    const dv = (rot, v, c, lim, extra) => { const w = Math.min(50, Math.abs(v) / (lim || 1) * 50); return `<div class="sa-dv"><span>${rot}</span><div class="sa-dvt"><u></u><i style="${v >= 0 ? 'left:50%' : `left:${50 - w}%`};width:${w.toFixed(1)}%;background:${c}"></i></div><b class="${v < 0 ? 'ruim' : ''}">${(v >= 0 ? '+' : '−') + (Math.abs(v) * 100).toFixed(1).replace('.', ',')}%</b>${extra || ''}</div>`; };
    // 1 reserva
    let reserva;
    if (R.total > 0 || R.linhas.length) {
      const c = R.mesesRes < meta / 2 ? 'var(--ruim)' : R.mesesRes < meta ? 'var(--aviso)' : 'var(--bom)';
      const ticks = Array.from({ length: Math.floor(meta) }, (_, k) => `<u style="left:${((k + 1) / meta * 100).toFixed(2)}%"></u>`).join('');
      reserva = `<div class="sa-big ${R.mesesRes < meta ? 'ruim' : 'bom'}">${n1(R.mesesRes)} <small>de ${Math.round(meta)} meses</small></div>${bar(R.mesesRes / meta, c, ticks)}<div class="det">${C.brl(R.total)} guardados · mínimo ${C.brl(R.custoEss)}/mês${R.mesesEss > 0 ? ' · ' + n1(R.mesesEss) + ' meses no estilo atual' : ''}${R.falta > 0 ? ' · faltam ' + C.brl(R.falta) : ''}</div>`;
    } else reserva = '<p class="det">Marque as caixinhas de reserva em Caixinhas > Geral.</p>';
    // 2 parcelas x renda
    const lim = PA.limite || 0.3, esc2 = Math.max(lim * 1.15, ...PA.linhas.map((l) => l.pct || 0), 0.01);
    const pcol = PA.linhas.map((l, i) => { if (l.pct === null) return `<div class="sa-col"><div class="sa-ar"></div><span>${C.MESES[+l.mes.slice(5) - 1].slice(0, 3)}</span></div>`;
      const c = l.pct > lim ? 'var(--ruim)' : l.pct > lim * 0.66 ? 'var(--aviso)' : 'var(--acento)';
      return `<div class="sa-col${i === 0 ? ' h' : ''}" data-tip="${esc(`<strong>${C.mesCurto(l.mes)}</strong><div>parcelas<b>${C.brl(l.parcelas)}</b></div><div>renda<b>${C.brl(l.renda)}</b></div><div>peso<b>${p1(l.pct)}</b></div>`)}"><b>${p0(l.pct)}</b><div class="sa-ar"><i style="height:${Math.max(1.5, l.pct / esc2 * 100).toFixed(1)}%;background:${c};animation-delay:${i * 40}ms"></i></div><span>${C.MESES[+l.mes.slice(5) - 1].slice(0, 3)}</span></div>`; }).join('');
    const parc = `<div class="sa-cols" style="--n:${PA.linhas.length}"><div class="sa-lim-w"><i class="sa-lim" style="bottom:${Math.min(100, lim / esc2 * 100).toFixed(1)}%"><em>limite ${p0(lim)}</em></i></div>${pcol}</div>`;
    // 3 estilo de vida
    const estilo = EV.ok ? `${dv('Custo de vida', EV.vc, EV.vc > EV.vr + 0.005 ? 'var(--ruim)' : 'var(--bom)', 0.3)}${dv('Renda', EV.vr, 'var(--bom)', 0.3)}<div class="det">${EV.temIpca ? 'Inflação oficial (IPCA 12 meses): ' + (EV.ipca >= 0 ? '+' : '−') + p1(Math.abs(EV.ipca)) + '. ' : ''}Média dos últimos 12 meses fechados contra os 12 anteriores.</div>` : `<p class="det">Poucos meses fechados para comparar (precisa de 3 em cada janela de 12).</p>`;
    // 4 carteira x cdi
    let cart;
    if (S.temCarteira && CA.tirOk) {
      const lm = Math.max(Math.abs(CA.tir), CA.cdiOk ? Math.abs(CA.tirCdi) : 0, CA.ipcaOk ? Math.abs(CA.tirIpca) : 0, 0.05) * 1.1;
      cart = dv('Carteira (TIR)', CA.tir, CA.cdiOk && CA.tir < CA.tirCdi ? 'var(--ruim)' : 'var(--bom)', lm) + (CA.cdiOk ? dv('CDI', CA.tirCdi, 'var(--caixinha)', lm) : '') + (CA.ipcaOk ? dv('IPCA', CA.tirIpca, 'var(--ref)', lm) : '') + `<div class="det">${esc(CA.nota || (CA.cdiOk ? (CA.tir >= CA.tirCdi ? 'A carteira está rendendo acima do CDI no período.' : 'A carteira está rendendo abaixo do CDI no período.') : ''))}</div>`;
    } else cart = `<p class="det">${esc(S.temCarteira ? 'Sem TIR para mostrar: veja a Saúde completa.' : (CA.sem || ''))}</p>`;
    // 5 liberdade
    const lib = LI.ok ? LI.linhas.map((l) => `<div class="sa-lb"><span class="${l.destaque ? 'd' : ''}">${esc(l.rot)}</span>${bar(l.pct, 'var(--acento)')}<b>${p0(l.pct)}${typeof l.anos === 'number' ? ' · ' + n1(l.anos) + ' anos' : ''}</b></div>`).join('') : '<p class="det">Abra a Liberdade e preencha as premissas.</p>';
    // 6 poupança
    const poup = PO.ok ? `<div class="sa-lb"><span>Guardado ao todo</span>${bar(PO.taxa / 0.5, 'var(--caixinha)')}<b>${p0(PO.taxa)}</b></div><div class="sa-lb"><span>Só investimentos</span>${bar(PO.taxaInv / 0.5, PO.taxaInv < 0.25 ? 'var(--ruim)' : 'var(--bom)', '<u style="left:50%" class="meta"></u>')}<b class="${PO.taxaInv < 0.25 ? 'ruim' : ''}">${p0(PO.taxaInv)}</b></div>${CD && CD.cdi ? `<div class="det">CDI hoje ${(CD.cdi * 100).toFixed(2).replace('.', ',')}% ao ano${CD.faixas && CD.faixas[1] ? ' · caixinha a ' + Math.round(CD.pct) + '% do CDI rende ' + p1(CD.faixas[1].liq) + ' líquido (6 a 12 meses)' : ''}</div>` : ''}` : '<p class="det">Sem renda lançada nos últimos 12 meses.</p>';
    return `<div class="ex-cab"><div><h2>Saúde financeira</h2><div class="sub ${S.alerta ? 'ruim' : ''}">${esc(S.resumo)}</div></div></div><div class="sa-grade">
      ${sec('Reserva de emergência', reserva, 'Meses de custo mínimo (se perder o emprego) cobertos pelas caixinhas marcadas como reserva. O traço é um mês da meta.')}
      ${sec('Carteira × CDI × IPCA', cart, 'Rendimento ao ano da carteira (TIR) nas mesmas datas, contra o CDI e a inflação.')}
      ${sec('Parcelas × renda · 12 meses', parc, 'Quanto da renda de cada mês já está comprometido com parcelas lançadas. A linha vermelha é o limite de referência.')}
      ${sec('Liberdade · % do caminho', lib, '% do caminho até viver de renda para cada taxa de retirada.')}
      ${sec('Estilo de vida', estilo)}
      ${sec('Poupança · 12 meses', poup, 'Meta: investir 25% da renda. A barra vai até 50%.')}</div>
      <p class="det" style="margin-top:8px"><a href="#" data-ir="saude">Abrir a Saúde completa</a> · <a href="#" data-ir="liberdade">Liberdade</a></p>`;
  }

  // ====================================================================== entrada / desenho
  function html(C, k, extra) {
    switch (k) {
      case 'parcelas': return parcelas(C);
      case 'plano': return plano(C);
      case 'carteira': return carteira(C);
      case 'saude': return saude(C);
      case 'pareto': return paretoHtml(C, extra.L, extra.mes);
      case 'grupos': return grupos(C, extra.L, extra.mes, extra.renda);
      case 'marcos': return marcosHtml(C);
      case 'mc': return mcHtml(C);
      case 'risco': return riscoHtml(C);
      default: return '';
    }
  }
  // chamado pelo app depois de montar a página (e ao redimensionar): desenha os gráficos que precisam da largura real
  function depois(C, pareto) {
    const doc = typeof document !== 'undefined' ? document : null; if (!doc) return;
    doc.querySelectorAll('.ex-graf[data-ex]').forEach((alvo) => {
      const k = alvo.getAttribute('data-ex');
      try {
        if (k === 'fluxo') alvo.innerHTML = root.TelaAnalises.fluxoDesenho(C, Math.max(300, alvo.clientWidth || 600));
        else if (k === 'pareto') { alvo._dados = pareto || []; paretoSvg(C, alvo); }
        else if (k === 'marcos') marcosSvg(C, alvo);
        else if (k === 'mc') mcSvg(C, alvo);
        else if (k === 'risco') riscoSvg(C, alvo);
      } catch (e) { alvo.innerHTML = '<p class="det">Não deu para desenhar este gráfico.</p>'; if (typeof console !== 'undefined') console.error(e); }
    });
  }
  const api = { html, depois, PAL, cor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Explorar = api;
})(typeof window !== 'undefined' ? window : globalThis);
