// Tela Previsão (fim do mês dia a dia) — funcional, sem design final.
(function (root) {
  'use strict';
  const mod = (nome, arq) => (typeof module !== 'undefined' && module.exports ? require('./' + arq) : root[nome]);
  const nf = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rs = (v) => (v == null || v === false ? '–' : 'R$ ' + nf.format(v));
  function tela(C) {
    const E = C.E; if (!E.res) return '';
    const s = mod('Previsao', 'previsao.js').serieMes(E.dados, E.res);
    let h = '<div class="sl"><a href="#" class="so-mobile" data-ir="mais">‹ Mais</a><h1 class="sl-t">Previsão do mês</h1>';
    if (!s) return h + '<p>Sem dados do mês.</p></div>';
    const u = s.linhas[s.ate - 1];
    h += `<div class="det"><b>Previsão hoje: ${rs(u.modelo || u.proj)}</b>${u.modelo ? ` · faixa ${rs(u.p10)} – ${rs(u.p90)}` : ''}<br>Meta do mês ${rs(s.meta)} · gasto até hoje ${rs(u.gasto)}</div>`;
    h += '<div class="rolagem"><table><tr><th>Dia</th><th>Gasto</th><th>Meta</th><th>Projeção</th><th>Modelo</th><th>P10</th><th>P90</th></tr>' +
      s.linhas.slice(0, s.ate).reverse().map((l) => `<tr><td>${l.d}</td><td>${rs(l.gasto)}</td><td>${rs(l.meta)}</td><td>${rs(l.proj)}${l.freio ? ' ⏸' : ''}</td><td>${rs(l.modelo)}</td><td>${rs(l.p10)}</td><td>${rs(l.p90)}</td></tr>`).join('') + '</table></div></div>';
    return h;
  }
  const api = { tela };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaPrevisao = api;
})(typeof window !== 'undefined' ? window : globalThis);
