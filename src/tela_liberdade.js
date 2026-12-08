// Tela Liberdade (porte da aba "Liberdade" do ModuloLiberdade): cartões, barras do caminho, marcos, projeção, premissas, patrimônio, custo e histórico.
// Recebe o contexto C do app.js: { E, $, esc, brl, pct, MESES, nomeMes, mesCurto, dataBR, mudou, render }.
(function (root) {
  'use strict';
  const L_ = () => (typeof module !== 'undefined' && module.exports ? require('./liberdade.js') : root.Liberdade);

  const ler = (s) => { s = String(s === undefined || s === null ? '' : s).trim().replace(/\s|R\$|%/g, ''); if (s === '') return NaN; if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); const n = Number(s); return isFinite(n) ? n : NaN; };
  const ev = (x) => typeof x === 'number' && isFinite(x);
  const n1 = (x) => (ev(x) ? x.toFixed(1).replace('.', ',') : '—');
  const txtNum = (x) => String(Math.round(x * 10000) / 10000).replace('.', ',');
  const pctIn = (x) => String(Math.round(x * 1000) / 10).replace('.', ',');                    // 0.045 -> "4,5"
  const kmil = (v) => (v >= 1000000 ? (v / 1000000).toFixed(v % 1000000 ? 1 : 0).replace('.', ',') + ' mi' : Math.round(v / 1000) + ' mil');

  function calc(C) { return L_().calcular(C.E.dados, C.E.res, C.E.hoje); }
  const campo = (nome, valor, ph) => `<input class="campo-am" inputmode="decimal" data-lbin="${nome}" value="${valor}" placeholder="${ph || ''}">`;
  const lin = (rot, val, nota, extra) => `<div class="sl-lin${extra || ''}"><span>${rot}</span><span class="v">${val}</span>${nota ? `<small>${nota}</small>` : ''}</div>`;

  // ---------- gráficos (SVG) ----------
  const W = 640, H = 250, ML = 46, MR = 14, MT = 14, MB = 34;
  function eixos(xmax, ymax, fx, fy, xr) {
    const px = (x) => ML + x / xmax * (W - ML - MR), py = (y) => H - MB - y / ymax * (H - MT - MB);
    let g = `<line x1="${ML}" x2="${W - MR}" y1="${H - MB}" y2="${H - MB}" stroke="var(--linha)"/><line x1="${ML}" x2="${ML}" y1="${MT}" y2="${H - MB}" stroke="var(--linha)"/>`;
    for (let i = 0; i <= 4; i++) { const y = ymax * i / 4; g += `<line x1="${ML}" x2="${W - MR}" y1="${py(y).toFixed(1)}" y2="${py(y).toFixed(1)}" stroke="var(--linha)" stroke-dasharray="2 4" opacity=".6"/><text x="${ML - 5}" y="${(py(y) + 3).toFixed(1)}" text-anchor="end" font-size="10" fill="var(--sub)">${fy(y)}</text>`; }
    const passo = xr || Math.max(1, Math.ceil(xmax / 8));
    for (let x = 0; x <= xmax + 1e-9; x += passo) g += `<text x="${px(x).toFixed(1)}" y="${H - MB + 14}" text-anchor="middle" font-size="10" fill="var(--sub)">${fx(x)}</text>`;
    return { g, px, py };
  }
  function graficoMC(C, M) {
    const W = 640, H = 260, l = 46, r = 10, tp = 10, b = 24, n = M.bandas.length - 1, mx = Math.max(M.meta * 1.6, 1) || 1;
    const px = (i) => l + (W - l - r) * i / n, py = (v) => tp + (H - tp - b) * (1 - Math.min(v, mx) / mx);
    const area = (a, c) => 'M' + M.bandas.map((x, i) => px(i).toFixed(1) + ',' + py(x.p[a]).toFixed(1)).join('L') + 'L' + M.bandas.slice().reverse().map((x, i) => px(n - i).toFixed(1) + ',' + py(x.p[c]).toFixed(1)).join('L') + 'Z';
    let g = `<path d="${area(1, 5)}" fill="var(--acento)" opacity=".15"/><path d="${area(2, 4)}" fill="var(--acento)" opacity=".25"/>`;
    g += `<polyline fill="none" stroke="var(--txt)" stroke-width="1.6" points="${M.bandas.map((x, i) => px(i).toFixed(1) + ',' + py(x.p[3]).toFixed(1)).join(' ')}"/>`;
    if (M.meta > 0) g += `<line x1="${l}" x2="${W - r}" y1="${py(M.meta)}" y2="${py(M.meta)}" stroke="var(--sub)" stroke-dasharray="5 4"/>`;
    for (let a = 0; a <= M.anos; a += 5) g += `<text x="${px(a * 4)}" y="${H - 6}" font-size="11" fill="var(--sub)" text-anchor="middle">${M.ano0 + a}</text>`;
    for (let k = 0; k <= 4; k++) { const v = mx * k / 4; g += `<text x="${l - 4}" y="${py(v) + 4}" font-size="11" fill="var(--sub)" text-anchor="end">${kmil(v)}</text>`; }
    return `<svg class="lb-graf" viewBox="0 0 ${W} ${H}" role="img" aria-label="Monte Carlo da meta">${g}</svg>`;
  }
  function graficoMarcos(C, Mc) {
    if (!Mc.curva.length) return '<p class="det">Sem aporte nem retorno para desenhar a curva.</p>';
    const E = eixos(Mc.anosTopo, Mc.topo, (x) => String(Math.round(x)), (y) => kmil(y), Math.max(1, Math.ceil(Mc.anosTopo / 8)));
    let g = E.g;
    g += `<polyline fill="none" stroke="var(--acento)" stroke-width="2.2" points="${Mc.curva.map((p) => E.px(p.anos).toFixed(1) + ',' + E.py(p.y * Mc.topo).toFixed(1)).join(' ')}"/>`;
    Mc.pontos.forEach((p) => {
      if (p.anos === null) return;
      const x = E.px(p.anos), y = E.py(p.valor);
      g += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${y.toFixed(1)}" y2="${H - MB}" stroke="var(--acento)" stroke-dasharray="3 3" opacity=".55"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.6" fill="var(--acento)"/>`;
      g += `<text x="${(x - 5).toFixed(1)}" y="${(y - 7).toFixed(1)}" text-anchor="${p.k === Mc.n ? 'end' : 'middle'}" font-size="10" fill="var(--txt)">${p.rotulo}</text>`;
      if (p.trechoTxt) g += `<text x="${E.px((p.anos + p.antes) / 2).toFixed(1)}" y="${H - MB - 5}" text-anchor="middle" font-size="9.5" fill="var(--sub)">${p.trechoTxt}</text>`;
    });
    if (Mc.voceNoGrafico && Mc.voce !== null) {
      const x = E.px(Mc.voce), y = E.py(Mc.vocePat), t = Mc.voceTxt.split('\n');
      g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6" fill="var(--bom)" stroke="var(--card)" stroke-width="2"/>`;
      t.forEach((s, i) => { g += `<text x="${(x + 10).toFixed(1)}" y="${(y - 34 + i * 12).toFixed(1)}" font-size="10.5" font-weight="${i ? 400 : 700}" fill="var(--bom)">${C.esc(s)}</text>`; });
    }
    return `<svg class="lb-graf" viewBox="0 0 ${W} ${H}" role="img" aria-label="Tempo até cada marco">${g}</svg>`;
  }
  function graficoProjecao(C, L) {
    const P = L.proj; if (!(L.meta > 0)) return '';
    let xmax = P.findIndex((x) => x.base >= L.meta); xmax = xmax < 0 ? P.length - 1 : Math.min(P.length - 1, Math.max(8, xmax + 3));
    const ymax = Math.max(L.meta, P[xmax].otim) * 1.05, ymaxN = Math.max(L.meta * 1.05, Math.min(ymax, L.meta * 1.6));
    const E = eixos(xmax, ymaxN, (x) => String(P[Math.round(x)] ? P[Math.round(x)].ano : ''), (y) => kmil(y));
    const pts = (k) => P.slice(0, xmax + 1).map((p) => E.px(p.anos).toFixed(1) + ',' + E.py(Math.min(p[k], ymaxN)).toFixed(1)).join(' ');
    let g = E.g;
    g += `<line x1="${ML}" x2="${W - MR}" y1="${E.py(L.meta).toFixed(1)}" y2="${E.py(L.meta).toFixed(1)}" stroke="var(--ruim)" stroke-dasharray="6 4"/><text x="${W - MR}" y="${(E.py(L.meta) - 4).toFixed(1)}" text-anchor="end" font-size="10" fill="var(--ruim)">meta ${kmil(L.meta)}</text>`;
    if (L.metaBas > 0 && L.metaBas < ymaxN) g += `<line x1="${ML}" x2="${W - MR}" y1="${E.py(L.metaBas).toFixed(1)}" y2="${E.py(L.metaBas).toFixed(1)}" stroke="var(--aviso)" stroke-dasharray="6 4"/><text x="${W - MR}" y="${(E.py(L.metaBas) - 4).toFixed(1)}" text-anchor="end" font-size="10" fill="var(--aviso)">meta básica ${kmil(L.metaBas)}</text>`;
    g += `<polyline fill="none" stroke="var(--sub)" stroke-width="1.6" stroke-dasharray="2 3" points="${pts('pess')}"/><polyline fill="none" stroke="var(--sub)" stroke-width="1.6" stroke-dasharray="2 3" points="${pts('otim')}"/><polyline fill="none" stroke="var(--acento)" stroke-width="2.4" points="${pts('base')}"/>`;
    return `<svg class="lb-graf" viewBox="0 0 ${W} ${H}" role="img" aria-label="Projeção do patrimônio">${g}</svg><div class="det">Base ${Math.round(L.p.ret * 100)}% · pontilhadas: retorno −2 e +2 p.p. · em reais de hoje</div>`;
  }

  // ---------- tela ----------
  function tela(C) {
    const E = C.E, esc = C.esc, brl = C.brl, Lb = L_();
    if (!E.res) return '';
    const D = E.dados;
    let h = '<div class="sl lb"><a href="#" class="so-mobile" data-ir="mais">‹ Mais</a><h1 class="sl-t">Liberdade financeira</h1>';
    if (!D.liberdade) h += '<div class="msg" data-ir="config">Dados importados antes da Liberdade: importe o Gastos.xlsm de novo (Config) para trazer as premissas e o histórico. Enquanto isso valem os padrões.</div>';
    const L = calc(C), T = L.txt, p = L.p;
    h += `<div class="det">Liberdade = os investimentos pagam o custo de vida para sempre. Meta = custo de 1 ano ÷ taxa de retirada. Campos amarelos são seus.</div>`;
    const cartao = (rot, val, det, cls) => `<div class="kpi"><div class="rot">${rot}</div><div class="val ${cls || ''}">${val}</div><div class="det">${esc(det)}</div></div>`;
    h += `<div class="kpis lb-kpis" style="margin-top:8px">${cartao('% do caminho', T.pct, T.pctDet)}${cartao('Liberdade em', T.em, T.emDet)}${cartao('Liberdade básica', T.bas, T.basDet)}${cartao('Meta', brl(L.meta), T.metaDet)}${cartao('Aporte mensal', brl(L.aporte), T.aporteDet)}</div>`;
    const barra = (v, rot, frase) => `<div class="lb-bar"><div class="prog"><div class="tr"><div style="width:${Math.min(100, Math.max(0, v * 100)).toFixed(1)}%"></div></div></div><div class="lb-bt"><b>${Math.round(v * 100)}%</b> ${rot}</div><p class="det">${esc(frase)}</p></div>`;
    h += `<div class="lb-barras">${barra(L.pct, 'do caminho até a liberdade (estilo atual)', T.frase1)}${L.metaBas > 0 ? barra(L.pctBas, 'do caminho até a liberdade básica', T.frase2) : ''}</div>`;

    // marcos
    const Mc = L.marcos, m = p.marcos || {};
    h += `<section class="painel"><h2>Tempo até cada marco</h2><div class="sub">${esc(Mc.nota)}</div>${graficoMarcos(C, Mc)}
      <div class="lb-ctl"><label>retorno real (ao ano) ${campo('mRet', ev(m.ret) ? pctIn(m.ret) : '', pctIn(p.ret))}<small>%</small></label>
      <label>aporte (R$/mês; vazio = o das premissas) ${campo('mAporte', ev(m.aporte) ? txtNum(m.aporte) : '', txtNum(L.aporte))}</label>
      <label>mostrar até <select class="campo-am" data-lbin="mAte"><option${m.ate !== '5 milhões' ? ' selected' : ''}>1 milhão</option><option${m.ate === '5 milhões' ? ' selected' : ''}>5 milhões</option></select></label></div>
      <div class="rolar"><table><thead><tr><th>Marco</th><th>Anos desde o zero</th><th>Trecho</th></tr></thead><tbody>${Mc.pontos.map((x) => `<tr><td>${x.rotulo}</td><td>${n1(x.anos)}</td><td>${x.anos === null ? '—' : n1(x.trecho)}</td></tr>`).join('')}</tbody></table></div></section>`;

    // Monte Carlo da meta
    { const cr = D.carteira && D.carteira.correlacao, vr = cr && cr.resumo.find((x) => /^Volatilidade da carteira/.test(x.k)), M = L.meta > 0 ? Lb.monteCarlo(L, p.ret, vr ? vr.v : 0, E.hoje) : null;
      if (M) h += `<section class="painel"><h2>Monte Carlo da meta</h2><div class="sub">${Math.round(M.chega * 100)}% dos ${M.nSim} cenários chegam a ${brl(M.meta)} até ${M.ano0 + M.anos}${M.anoMed ? ' · mediana chega em ' + M.anoMed : ''} · volatilidade ${(M.vol * 100).toFixed(0)}%${vr ? '' : ' (padrão; importe a Correlação)'}</div>${graficoMC(C, M)}<div class="det">faixas: 10–90% e 25–75% dos cenários; linha = mediana; tracejado = meta.</div></section>`; }

    h += '<div class="sl-grade"><div class="sl-col">';
    // premissas
    h += '<section class="painel"><h2>Premissas</h2><div class="sub">o que muda a conta</div><div class="sl-lins">';
    h += lin('Taxa de retirada (ao ano)', campo('taxa', pctIn(p.taxa), '4') + '<small class="un">%</small>', '4% = regra clássica');
    h += lin('Retorno real (ao ano)', campo('ret', pctIn(p.ret), '5') + '<small class="un">%</small>', 'acima da inflação');
    h += lin('Aporte mensal', campo('aporteMan', ev(p.aporteMan) ? txtNum(p.aporteMan) : '', ''), 'vazio = média: ' + brl(L.aporteAuto));
    h += lin('Gastos fora da planilha (R$/mês)', campo('extra', p.extra ? txtNum(p.extra) : '', '0'), 'ticket e afins (vale também para o custo de vida)');
    h += lin('Meses na média', campo('meses', String(p.meses), '12'), 'meses fechados (aporte médio e custo por grupo)');
    h += lin('Ano de nascimento', campo('nasc', p.nasc ? String(p.nasc) : '', '2000'), 'para a idade');
    h += '</div></section>';
    // patrimônio
    h += '<section class="painel"><h2>Patrimônio</h2><div class="sub">o que já está guardado para a liberdade</div><div class="rolar"><table><thead><tr><th>Item</th><th>Valor R$</th><th>Conta?</th><th>Observação</th></tr></thead><tbody>';
    L.patLinhas.forEach((x, i) => {
      h += `<tr><td>${esc(x.item)}</td><td>${x.auto ? brl(x.valor) : campo('pat:' + i, ev(x.valor) ? txtNum(x.valor) : '', '')}</td><td><select class="campo-am" data-lbin="conta:${i}"><option${x.conta === 'Sim' ? ' selected' : ''}>Sim</option><option${x.conta === 'Sim' ? '' : ' selected'}>Não</option></select></td><td>${esc(x.obs)}${x.auto ? ' <small>(valor da carteira: ' + (D.carteira ? 'importado em ' + C.dataBR(D.carteira.em || '') + (D.carteira.manual ? ', digitado' : '') : 'sem carteira') + '; edite em Saúde)</small>' : ''}</td></tr>`;
    });
    h += `<tr style="font-weight:700"><td>Total que conta</td><td>${brl(L.pat)}</td><td></td><td></td></tr></tbody></table></div></section>`;
    // custo de vida
    h += `<section class="painel"><h2>Custo de vida</h2><div class="sub">para onde vai o dinheiro, média por mês (só para ver: o custo vem de Config > Custo de vida)</div><div class="rolar"><table><thead><tr><th>Grupo</th><th>Conta?</th><th>R$/mês</th><th>% do custo</th></tr></thead><tbody>`;
    let totC = 0;
    L.medias.linhas.forEach((x, i) => { if (x.conta === 'Sim') totC += x.valor; h += `<tr><td>${esc(x.grupo)}</td><td><select class="campo-am" data-lbin="gconta:${i}"><option${x.conta === 'Sim' ? ' selected' : ''}>Sim</option><option${x.conta === 'Sim' ? '' : ' selected'}>Não</option></select></td><td>${brl(x.valor)}</td><td>${x.conta === 'Sim' && L.custoMes > 0 ? (x.valor / L.custoMes * 100).toFixed(1).replace('.', ',') + '%' : ''}</td></tr>`; });
    h += `<tr style="font-weight:700"><td>Total que conta</td><td></td><td>${brl(totC)}</td><td></td></tr></tbody></table></div></section>`;
    h += '</div><div class="sl-col">';
    // cálculo
    h += '<section class="painel"><h2>Cálculo</h2><div class="sl-lins">';
    [['Patrimônio que conta', brl(L.pat)], ['Custo de vida sem o ticket (R$/mês)', brl(L.custoPlan)], ['+ Gastos fora da planilha (R$/mês)', brl(L.extra)], ['Custo de vida (R$/mês)', brl(L.custoMes)],
      ['Meta (custo de 1 ano ÷ taxa)', brl(L.meta)], ['% do caminho', (L.pct * 100).toFixed(1).replace('.', ',') + '%'], ['Aporte médio lançado (R$/mês)', brl(L.aporteAuto)], ['Aporte usado (R$/mês)', brl(L.aporte)],
      ['Juro real ao mês', (L.txMes * 100).toFixed(3).replace('.', ',') + '%'], ['Anos até a meta', n1(L.anos)], ['Anos (retorno −2 p.p.)', n1(L.anosPess)], ['Anos (retorno +2 p.p.)', n1(L.anosOtim)], ['Anos com +R$ 500/mês', n1(L.anosMais)],
      ['Ano da liberdade', L.anoFI], ['Idade na liberdade', L.idadeFI], ['Renda passiva hoje (R$/mês)', brl(L.rendaHoje)], ['Custo básico (R$/mês)', brl(L.custoBas)], ['Meta básica (custo básico ÷ taxa)', brl(L.metaBas)],
      ['% do caminho (básica)', (L.pctBas * 100).toFixed(1).replace('.', ',') + '%'], ['Anos até a básica', n1(L.anosBas)], ['Ano da liberdade básica', L.anoBas], ['Período do custo de vida', esc(L.janela)]]
      .forEach(([r, v]) => { h += lin(r, v); });
    h += '</div></section>';
    // projeção
    h += `<section class="painel"><h2>Projeção do patrimônio</h2>${graficoProjecao(C, L)}`;
    const ate = (() => { const i = L.proj.findIndex((x) => x.base >= L.meta * 1.15); return i < 0 ? L.proj.length : Math.min(L.proj.length, i + 2); })();
    h += `<div class="rolar"><table><thead><tr><th>Ano</th><th>${Math.round((p.ret - 0.02) * 100)}%</th><th>Base ${Math.round(p.ret * 100)}%</th><th>${Math.round((p.ret + 0.02) * 100)}%</th></tr></thead><tbody>${L.proj.slice(0, ate).map((x) => `<tr class="${x.base >= L.meta ? 'ok' : ''}"><td>${x.ano}</td><td>${brl(x.pess)}</td><td>${brl(x.base)}</td><td>${brl(x.otim)}</td></tr>`).join('')}</tbody></table></div></section>`;
    // histórico
    const His = Lb.historico(D);
    h += `<section class="painel"><h2>Histórico (1 foto por mês)</h2><div class="rolar"><table><thead><tr><th>Mês</th><th>Patrimônio</th><th>Custo/mês</th><th>Meta</th><th>% do caminho</th><th>Aporte/mês</th><th>Anos</th></tr></thead><tbody>`;
    h += His.map((x) => `<tr><td>${C.mesCurto(x.mes)}</td><td>${brl(x.pat)}</td><td>${x.custo === null || x.custo === undefined ? '—' : brl(x.custo)}</td><td>${x.meta === null || x.meta === undefined ? '—' : brl(x.meta)}</td><td>${x.lib === null || x.lib === undefined ? '—' : (x.lib * 100).toFixed(1).replace('.', ',') + '%'}</td><td>${x.aporte === null || x.aporte === undefined ? '—' : brl(x.aporte)}</td><td>${x.anos === null || x.anos === undefined ? '—' : n1(x.anos)}</td></tr>`).join('') || '<tr><td colspan="7">Sem fotos ainda.</td></tr>';
    h += '</tbody></table></div></section></div></div></div>';
    return h;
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

  const api = { tela, entrada, calc };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TelaLiberdade = api;
})(typeof window !== 'undefined' ? window : globalThis);
