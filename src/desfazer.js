// Desfazer depois de apagar um gasto (v0.69): guarda os dados como estavam antes e devolve-os iguais (mesmo registro, mesmo ID),
// desde que nada tenha mudado depois do apagar. Sem campo novo nos dados salvos.
(function (root) {
  'use strict';
  // apaga o gasto i e devolve o registro para desfazer (ou null se não há gasto i)
  function apagar(dados, i) {
    const g = (dados.gastos || [])[i]; if (!g) return null;
    const antes = JSON.stringify(dados);
    dados.gastos.splice(i, 1);
    return { antes, desc: String(g.desc || '').trim(), id: g.idCartao || g.id || '' };
  }
  // os dados de antes, ou null quando não dá mais (outros dados carregados ou mudança depois do apagar)
  function desfazer(reg, valido) { return reg && valido ? JSON.parse(reg.antes) : null; }
  const api = { apagar, desfazer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Desfazer = api;
})(typeof window !== 'undefined' ? window : globalThis);
