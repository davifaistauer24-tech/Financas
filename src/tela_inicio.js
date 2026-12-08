// Tela Início: pendências (com atalho para resolver) e o número-chave de cada área (porte de ModuloInicio/ModuloResumo/ModuloVerificar).
(function (root) {
  'use strict';
  const mod = (nome, arq) => (typeof module !== 'undefined' && module.exports ? require('./' + arq) : root[nome]);
  const COR = { erro: 'ruim', aviso: 'ruim', ok: '', info: '' }, ICO = { erro: '✕', aviso: '!', ok: '✓', info: 'i' };
  function tela(C) {
    const E = C.E, esc = C.esc; if (!E.res) return '';
    const P = mod('Pendencias', 'pendencias.js'), V = P.conferir(E.dados, E.res, E.hoje), R = P.resumo(E.dados, E.res, E.hoje);
    let h = `<div class="sl"><a href="#" class="so-mobile" data-ir="mais">‹ Mais</a><h1 class="sl-t">Pendências</h1><p class="peq">${new Date(E.hoje + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>`;
    h += `<h3>Pendências ${V.total ? '(' + V.total + ')' : '✓'}</h3>`;
    h += V.itens.filter((x) => x.tipo !== 'ok').map((x) => `<div class="det ${COR[x.tipo]}">${ICO[x.tipo]} ${esc(x.txt)}${x.ir ? ` <a href="#" data-ini="${x.ir}">resolver ›</a>` : ''}</div>`).join('') || '<div class="det">Tudo classificado ✓</div>';
    const ok = V.itens.filter((x) => x.tipo === 'ok');
    if (ok.length) h += `<details><summary class="peq">${ok.length} conferências sem problema</summary>${ok.map((x) => `<div class="peq">✓ ${esc(x.txt)}</div>`).join('')}</details>`;
    const lin = (ir, rot, o) => (o ? `<tr><td><a href="#" data-ir="${ir}">${rot}</a></td><td class="${o.alerta ? 'ruim' : ''}">${esc(o.txt)}</td></tr>` : '');
    h += '<h3>Áreas</h3><table>' + lin('painel', 'Livre no mês', R.livre) + lin('cv', 'Assinaturas', R.assinaturas) + lin('liberdade', 'Liberdade', R.liberdade) + lin('carteira', 'Carteira', R.carteira) + lin('desejos', 'Desejos', R.desejos) + '</table>';
    const L = E.dados.log || [];
    h += `<h3>Log</h3>${L.length ? L.slice(0, 40).map((x) => `<div class="peq">${esc(x.em.replace('T', ' '))} · ${esc(x.txt)}</div>`).join('') : '<p class="peq">Nada registrado ainda.</p>'}</div>`;
    return h;
  }
  function acao(C, v) {
    const E = C.E;
    if (v === 'lancamentos:prec') { E.fPrec = 'vazio'; E.busca = ''; E.aba = 'lancamentos'; }
    else if (v === 'estrat') { E.aba = 'estrat'; }
    else E.aba = v;
    C.render(); if (typeof window !== 'undefined') window.scrollTo(0, 0); return true;
  }
  const api = { tela, acao };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaInicio = api;
})(typeof window !== 'undefined' ? window : globalThis);
