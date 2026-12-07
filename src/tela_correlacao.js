// Correlação da carteira: retrato gravado pela planilha (cotações vêm do STOCKHISTORY do Excel; o app não baixa).
(function (root) {
  'use strict';
  const pc = (v, d) => (v === null || v === undefined ? '' : (v * 100).toFixed(d === undefined ? 0 : d).replace('.', ',') + '%');
  const cor = (v) => (v === null || v === undefined ? '' : v >= 0.9999 ? '' : v > 0 ? `background:rgba(220,60,60,${Math.min(v, 1) * 0.5})` : `background:rgba(60,110,220,${Math.min(-v, 1) * 0.5})`);
  const st = { ativos: false };
  function tela(C) {
    const E = C.E, esc = C.esc, c = E.dados && E.dados.carteira && E.dados.carteira.correlacao;
    if (!c) return '<div class="sl"><a href="#" data-ir="mais">‹ Mais</a><h1 class="sl-t">Correlação</h1><div class="det">Sem dados: reimporte o Gastos.xlsm (Config) depois de abrir a aba Carteira_Correlacao e recalcular na planilha.</div></div>';
    let h = `<div class="sl"><a href="#" data-ir="mais">‹ Mais</a><h1 class="sl-t">Correlação da carteira</h1><p class="peq">Retrato gravado na planilha (${esc(c.periodo)}). Para atualizar, recalcule na planilha e reimporte. 1 = andam juntos · 0 = sem relação · −1 = ao contrário.</p>`;
    h += '<table>' + c.resumo.map((x) => `<tr><td>${esc(x.k)}</td><td>${Math.abs(x.v) < 10 && !/Razão/.test(x.k) ? pc(x.v, 1) : String(Math.round(x.v * 100) / 100).replace('.', ',')}</td></tr>`).join('') + '</table>';
    h += '<h3>Entre classes</h3><div class="rolagem"><table><tr><th></th>' + c.classes.map((x) => `<th>${esc(x.slice(0, 9))}</th>`).join('') + '<th>Peso</th></tr>' +
      c.classes.map((n, i) => `<tr><td>${esc(n)}</td>` + c.matCls[i].map((v) => `<td style="${cor(v)}">${v === null ? '' : v.toFixed(2).replace('.', ',')}</td>`).join('') + `<td>${pc(c.pesoCls[i], 1)}</td></tr>`).join('') + '</table></div>';
    h += `<h3>Ativos</h3><div class="rolagem"><table><tr><th>Ativo</th><th>Classe</th><th>Peso</th><th>Meses</th><th>Vol.</th><th>Corr. carteira</th></tr>` +
      c.ativos.map((a) => `<tr><td>${esc(a.ativo)}</td><td>${esc(a.classe)}</td><td>${pc(a.peso, 1)}</td><td>${a.meses}${a.saltos ? ' (' + a.saltos + ' salto)' : ''}</td><td>${pc(a.vol)}</td><td>${a.corr === null ? '' : a.corr.toFixed(2).replace('.', ',')}</td></tr>`).join('') + '</table></div>';
    h += `<p><button data-co="mat">${st.ativos ? 'Esconder' : 'Ver'} matriz entre ativos</button></p>`;
    if (st.ativos) h += '<div class="rolagem"><table><tr><th></th>' + c.nomes.map((x) => `<th>${esc(x.slice(0, 5))}</th>`).join('') + '</tr>' + c.nomes.map((n, i) => `<tr><td>${esc(n)}</td>` + c.matAt[i].map((v) => `<td style="${cor(v)}">${v === null ? '' : v.toFixed(1).replace('.', ',')}</td>`).join('') + '</tr>').join('') + '</table></div>';
    return h + '</div>';
  }
  function acao(C, v) { if (v === 'mat') { st.ativos = !st.ativos; C.render(); return true; } return false; }
  const api = { tela, acao };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaCorrelacao = api;
})(typeof window !== 'undefined' ? window : globalThis);
