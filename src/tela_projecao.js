// Tela Projeção (12 meses à frente) — funcional, sem design final.
(function (root) {
  'use strict';
  const nf = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const rs = (v) => (v < 0 ? '−R$ ' : 'R$ ') + nf.format(Math.abs(Math.round(v)));
  function tela(C) {
    const E = C.E, P = E.proj; if (!E.res) return '';
    let h = '<div class="sl"><a href="#" class="so-mobile" data-ir="mais">‹ Mais</a><h1 class="sl-t">Projeção dos próximos 12 meses</h1>';
    if (!P || !P.tabela) return h + `<p>${C.esc((P && P.erro) || 'Sem projeção.')}</p></div>`;
    h += `<div class="det"><b>${C.esc(P.texto1)}</b><br>${C.esc(P.texto2)}</div>`;
    if (P.podeP25 > 0) h += `<p class="peq">Pode gastar a mais hoje: ${rs(P.podeP25)} (mediana ${rs(P.podeP50)}) ou ${rs(P.podeMes)}/mês.</p>`;
    if (P.bt) h += `<p class="peq">Backtest: erro médio ${rs(P.bt.mae)} (ingênuo ${rs(P.bt.maeIngenuo)}), ${Math.round(P.bt.dentro * 100)}% dentro da faixa, ${P.bt.n} pontos.</p>`;
    h += '<div class="rolagem"><table><tr><th>Mês</th><th>Renda</th><th>Invest.</th><th>Caixinhas</th><th>Assin.</th><th>Parcelas</th><th>Consumo</th><th>Sobra P10</th><th>Sobra P50</th><th>Sobra P90</th><th>Acum. P10</th><th>Acum. P50</th><th>Acum. P90</th></tr>' +
      P.tabela.map((l) => `<tr><td>${l.mes}</td>${['renda', 'inv', 'cx', 'assin', 'parc', 'consumo', 'sobraP10', 'sobraP50', 'sobraP90', 'acuP10', 'acuP50', 'acuP90'].map((k) => `<td${l[k] < 0 ? ' class="neg"' : ''}>${rs(l[k])}</td>`).join('')}</tr>`).join('') + '</table></div></div>';
    return h;
  }
  const api = { tela };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaProjecao = api;
})(typeof window !== 'undefined' ? window : globalThis);
