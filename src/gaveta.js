// Gaveta (v1.22): o que se usa pouco ou quase não muda fica guardado numa linha fechada, no mesmo lugar da tela, com o nome do que tem dentro e os números principais à direita. Um toque abre; fica aberta até fechar ou até abrir o app de novo.
// Uso: Gaveta.html('lib-pat', 'Patrimônio', 'R$ 57.445', corpoHtml, { aberta: false, dentro: true }). título e resumo entram como HTML (quem chama escapa).
(function (root) {
  'use strict';
  const mem = {};   // só na memória: ao abrir o app de novo, as telas voltam arrumadas
  const SETA = '<svg class="gv-seta" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  const aberta = (k, padrao) => (k in mem ? mem[k] : !!padrao);
  const marcar = (k, v) => { mem[k] = !!v; };
  // opc: aberta = começa aberta (enquanto pede algo) · dentro = linha dentro de um cartão (sem cartão próprio) · cls = classe extra
  function html(k, titulo, resumo, corpo, opc) {
    const o = opc || {};
    return `<details class="gv${o.dentro ? ' gv-in' : ' painel'}${o.cls ? ' ' + o.cls : ''}" data-gv="${k}"${aberta(k, o.aberta) ? ' open' : ''}><summary data-abre="${k}"><span class="gv-t">${titulo}</span>${resumo ? `<span class="gv-r">${resumo}</span>` : ''}${SETA}</summary><div class="gv-c">${corpo}</div></details>`;
  }
  // guarda aberta/fechada no toque (e não no evento toggle, que também dispara quando a tela é redesenhada com a gaveta aberta).
  // Mexer em algo lá dentro também segura a gaveta aberta: classificar o último item, por exemplo, não a fecha na cara.
  function iniciar(aoMudar) {
    document.addEventListener('click', (ev) => {
      const d = ev.target.closest && ev.target.closest('details[data-gv]'); if (!d) return;
      const s = ev.target.closest('summary'), k = d.dataset.gv;
      if (!s || s.parentElement !== d) { marcar(k, true); return; }
      if (ev.target.closest('button, a')) return;
      marcar(k, !d.open);
      if (aoMudar) setTimeout(() => aoMudar(k, aberta(k)), 0);
    }, true);
  }
  const api = { html, aberta, marcar, iniciar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Gaveta = api;
})(typeof window !== 'undefined' ? window : globalThis);
