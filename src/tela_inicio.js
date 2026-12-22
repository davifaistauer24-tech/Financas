// Tela Início (Pendências): só o que pede ação, cada item com o botão Resolver (v0.62); antes também o número-chave de cada área (porte de ModuloInicio/ModuloResumo/ModuloVerificar).
(function (root) {
  'use strict';
  const mod = (nome, arq) => (typeof module !== 'undefined' && module.exports ? require('./' + arq) : root[nome]);
  const COR = { erro: 'ruim', aviso: 'ruim', ok: '', info: '', lembrete: 'lembrete' }, ICO = { erro: '✕', aviso: '!', ok: '✓', info: 'i', lembrete: '◷' };
  function tela(C) {
    const E = C.E, esc = C.esc; if (!E.res) return '';
    const P = mod('Pendencias', 'pendencias.js'), V = P.conferir(E.dados, E.res, E.hoje);
    // v0.62 · só o que pede ação, cada item com o seu botão; os números das áreas já estão no Hoje e no Mais, e o log foi para Config
    let h = `<div class="sl"><h1 class="sl-t">Pendências</h1>`;
    const pend = V.itens.filter((x) => x.tipo !== 'ok');
    h += pend.map((x) => { const i = x.txt.indexOf(': '), tit = i > 0 ? x.txt.slice(0, i) : x.txt, sub = i > 0 ? x.txt.slice(i + 2) : '';
      return `<div class="painel pd-it ${COR[x.tipo] || ''}"><div class="pd-tx"><b>${x.tipo === 'lembrete' ? '<span class="pd-lb">Lembrete</span>' : ''}${esc(tit)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div>${x.ir ? `<button class="btn pri" data-ini="${x.ir}">${x.tipo === 'lembrete' ? 'Abrir' : 'Resolver'}</button>` : ''}</div>`; }).join('') || '<div class="painel pd-it"><div class="pd-tx"><b>Nada pendente</b><span>Tudo classificado e conferido.</span></div></div>';
    const ok = V.itens.filter((x) => x.tipo === 'ok');
    if (ok.length) h += `<details class="pd-ok"><summary class="peq">✓ ${pend.length ? 'O resto está em dia' : 'Em dia'} · ${ok.length} conferências sem problema</summary>${ok.map((x) => `<div class="peq">✓ ${esc(x.txt)}</div>`).join('')}</details>`;
    h += '</div>';
    return h;
  }
  function acao(C, v) {
    const E = C.E;
    if (v === 'lancamentos:prec') {
      // v1.21 · abre a lista de Gastos no período que tem as pendências (antes ficava em Renda, ou no mês atual com a pendência no
      // mês passado, e a lista vinha vazia), sem os outros filtros
      const P = mod('Pendencias', 'pendencias.js').mesesSemPrec(E.res, E.hoje);
      E.fPrec = 'vazio'; E.busca = ''; E.lista = 'gastos'; E.filtro = 'consumo'; E.fGrupo = E.fForma = E.fMin = ''; E.aba = 'lancamentos';
      if (P.length > 1) { E.exPer = 'custom'; E.exDe = P[0] + '-01'; E.exAte = P[P.length - 1] + '-' + mod('Motor', 'engine.js').diasNoMes(P[P.length - 1]); } else { E.exPer = 'mes'; E.mes = P[0] || E.hoje.slice(0, 7); }
    }
    else if (v === 'estrat') { mod('TelaEstrat', 'tela_estrat.js').acao(C, 'aba:classificar'); return true; }   // v0.62 · a fila sem grupo mora em Grupos e regras
    else E.aba = v;
    C.render(); if (C.rolarTopo) C.rolarTopo(); else if (typeof window !== 'undefined') window.scrollTo(0, 0); return true;
  }
  // log do que o app fez sozinho (mostrado em Config desde a v0.62)
  function logHtml(C) {
    const L = C.E.dados && C.E.dados.log || [], esc = C.esc;
    return L.length ? L.slice(0, 40).map((x) => `<div class="peq">${esc(x.em.replace('T', ' '))} · ${esc(x.txt)}</div>`).join('') : '<p class="peq">Nada registrado ainda.</p>';
  }
  const api = { tela, acao, logHtml };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaInicio = api;
})(typeof window !== 'undefined' ? window : globalThis);
