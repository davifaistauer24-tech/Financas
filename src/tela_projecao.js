// Tela Projeção (12 meses à frente) — funcional, sem design final.
(function (root) {
  'use strict';
  const nf = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const rs = (v) => (v < 0 ? '−R$ ' : 'R$ ') + nf.format(Math.abs(Math.round(v)));
  const st = { vis: 'acum' };
  const C0 = (m) => String(m || '').replace(/^(\d{4})-(\d{2})$/, (x, a, b) => b + '/' + a.slice(2));
  // gráfico da aba Projeção: Acumulado (faixa P10–P90), Sobra mensal ou Compromissos
  function grafico(P) {
    const T = P.tabela, n = T.length; if (n < 2) return '';
    const W = 340, H = 160, ml = 4, mt = 8, mb = 16;
    let vals = [];
    if (st.vis === 'acum') T.forEach((l) => vals.push(l.acuP10, l.acuP90));
    else if (st.vis === 'mensal') T.forEach((l) => vals.push(l.sobraP10, l.sobraP90));
    else T.forEach((l) => vals.push(l.renda, l.inv + l.cx + l.assin + l.parc + l.consumo));
    vals.push(0);
    const mx = Math.max(...vals), mn = Math.min(...vals), sp = (mx - mn) || 1;
    const X = (i) => ml + (i + 0.5) / n * (W - ml - 4), Y = (v) => mt + (mx - v) / sp * (H - mt - mb);
    const pth = (f) => T.map((l, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(f(l)).toFixed(1)).join('');
    let g = `<line x1="${ml}" x2="${W - 4}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" stroke="var(--borda)"/>`;
    if (st.vis === 'compr') {
      const bw = (W - ml - 4) / n * 0.6, cores = [['inv', 'var(--acento)'], ['cx', 'var(--caixinha, #8e6bbf)'], ['assin', 'var(--assin, #d68a2e)'], ['parc', 'var(--aviso)'], ['consumo', 'var(--gasto, #c0392b)']];
      T.forEach((l, i) => { let acc = 0; cores.forEach(([k, c]) => { const v = Math.max(0, l[k] || 0); g += `<rect x="${(X(i) - bw / 2).toFixed(1)}" y="${Y(acc + v).toFixed(1)}" width="${bw.toFixed(1)}" height="${(Y(acc) - Y(acc + v)).toFixed(1)}" fill="${c}" opacity=".85"><title>${l.mes} ${k}: ${rs(v)}</title></rect>`; acc += v; }); });
      g += `<path d="${pth((l) => l.renda)}" fill="none" stroke="var(--txt)" stroke-width="2"/>`;
    } else {
      const a = st.vis === 'acum' ? ['acuP10', 'acuP50', 'acuP90'] : ['sobraP10', 'sobraP50', 'sobraP90'];
      g += `<path d="${pth((l) => l[a[2]])}${T.slice().reverse().map((l, k) => 'L' + X(n - 1 - k).toFixed(1) + ' ' + Y(l[a[0]]).toFixed(1)).join('')}Z" fill="var(--acento)" opacity=".15"/><path d="${pth((l) => l[a[1]])}" fill="none" stroke="var(--acento)" stroke-width="2"/>`;
    }
    g += T.map((l, i) => (i % 2 ? '' : `<text x="${X(i).toFixed(1)}" y="${H - 3}" text-anchor="middle" font-size="9" fill="var(--sub)">${C0(l.mes)}</text>`)).join('');
    g += `<text x="${ml + 2}" y="${mt + 8}" font-size="9" fill="var(--sub)">${rs(mx)}</text>` + (mn < 0 ? `<text x="${ml + 2}" y="${H - mb - 2}" font-size="9" fill="var(--sub)">${rs(mn)}</text>` : '');
    const leg = st.vis === 'compr' ? 'barras: investir, caixinhas, assinaturas, parcelas, consumo · linha: renda' : 'linha: mediana (P50) · faixa: P10 a P90';
    return `<div class="filtros">${[['acum', 'Acumulado'], ['mensal', 'Sobra mensal'], ['compr', 'Compromissos']].map(([k, t]) => `<button class="${st.vis === k ? 'ativo' : ''}" data-pj="${k}">${t}</button>`).join('')}</div>
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:640px" role="img" aria-label="Projeção">${g}</svg><p class="peq">${leg}</p>`;
  }
  function acao(C, v) { if (['acum', 'mensal', 'compr'].includes(v)) { st.vis = v; C.render(); return true; } return false; }
  function tela(C) {
    const E = C.E, P = E.proj; if (!E.res) return '';
    let h = '<div class="sl"><a href="#" class="so-mobile" data-ir="mais">‹ Mais</a><h1 class="sl-t">Projeção dos próximos 12 meses</h1>';
    if (!P || !P.tabela) return h + `<p>${C.esc((P && P.erro) || 'Sem projeção.')}</p></div>`;
    h += `<div class="det"><b>${C.esc(P.texto1)}</b><br>${C.esc(P.texto2)}</div>`;
    if (P.podeP25 > 0) h += `<p class="peq">Pode gastar a mais hoje: ${rs(P.podeP25)} (mediana ${rs(P.podeP50)}) ou ${rs(P.podeMes)}/mês.</p>`;
    if (P.bt) h += `<p class="peq">Backtest: erro médio ${rs(P.bt.mae)} (ingênuo ${rs(P.bt.maeIngenuo)}), ${Math.round(P.bt.dentro * 100)}% dentro da faixa, ${P.bt.n} pontos.</p>`;
    h += grafico(P);
    h += '<div class="rolagem"><table><tr><th>Mês</th><th>Renda</th><th>Invest.</th><th>Caixinhas</th><th>Assin.</th><th>Parcelas</th><th>Consumo</th><th>Sobra P10</th><th>Sobra P50</th><th>Sobra P90</th><th>Acum. P10</th><th>Acum. P50</th><th>Acum. P90</th></tr>' +
      P.tabela.map((l) => `<tr><td>${l.mes}</td>${['renda', 'inv', 'cx', 'assin', 'parc', 'consumo', 'sobraP10', 'sobraP50', 'sobraP90', 'acuP10', 'acuP50', 'acuP90'].map((k) => `<td${l[k] < 0 ? ' class="neg"' : ''}>${rs(l[k])}</td>`).join('')}</tr>`).join('') + '</table></div></div>';
    return h;
  }
  const api = { tela, acao };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaProjecao = api;
})(typeof window !== 'undefined' ? window : globalThis);
