// Limite mensal por grupo (v0.69), opcional: dados.limitesGrupo = { 'Delivery': 300 } (campo novo).
// Sem limite, nada muda. O gasto do grupo no mês segue a Estratificação: consumo e assinaturas lançados (sem os previstos),
// pela data da compra, no grupo que as regras (ou "grupo: X" nas Observações) dão.
(function (root) {
  'use strict';
  const mod = (nome, arq) => (typeof module !== 'undefined' && module.exports ? require('./' + arq) : root[nome]);
  const r2 = (x) => Math.round(x * 100) / 100;
  const eqi = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  const AVISO = 0.8;

  function lista(dados) {
    const L = (dados && dados.limitesGrupo) || {}, out = {};
    Object.keys(L).forEach((g) => { const v = +L[g]; if (String(g).trim() && isFinite(v) && v > 0) out[g] = v; });
    return out;
  }
  // grava o limite de um grupo; vazio ou 0 apaga. Devolve '' ou a mensagem de erro
  function definir(dados, grupo, valor) {
    grupo = String(grupo || '').trim(); if (!grupo) return 'Escolha um grupo.';
    const s = String(valor === null || valor === undefined ? '' : valor).trim();
    const v = s === '' ? 0 : (typeof valor === 'number' ? valor : mod('Motor', 'engine.js').lerValor(s));
    if (!isFinite(v) || v < 0) return 'Digite o limite em reais, ex.: 300.';
    dados.limitesGrupo = dados.limitesGrupo || {};
    const k = Object.keys(dados.limitesGrupo).find((x) => eqi(x, grupo)) || grupo;
    if (v > 0) dados.limitesGrupo[k] = r2(v); else delete dados.limitesGrupo[k];
    if (!Object.keys(dados.limitesGrupo).length) delete dados.limitesGrupo;
    return '';
  }
  // gasto por grupo no mês (todos os grupos)
  function gastoPorGrupo(dados, res, mes) {
    const G = mod('Virada', 'virada.js').criarGrupos(dados), out = {};
    ((res && res.base && res.base.g) || []).forEach((b) => {
      if (!b.ok || b.status === 2 || b.mes !== mes || (b.tipo !== 'Consumo' && b.tipo !== 'Assinatura')) return;
      const g = G.grupoDe(String(b.desc).trim(), b.obs) || 'Sem grupo';
      out[g] = (out[g] || 0) + (+b.valor || 0);
    });
    Object.keys(out).forEach((k) => { out[k] = r2(out[k]); });
    return out;
  }
  // só os grupos com limite: [{ grupo, limite, gasto, pct, nivel: 0 (abaixo de 80%), 1 (80% ou mais), 2 (passou) }], o maior % primeiro
  function doMes(dados, res, mes) {
    const L = lista(dados), nomes = Object.keys(L); if (!nomes.length) return [];
    const gs = gastoPorGrupo(dados, res, mes);
    return nomes.map((grupo) => {
      const k = Object.keys(gs).find((x) => eqi(x, grupo)), gasto = k ? gs[k] : 0, limite = L[grupo], pct = gasto / limite;
      return { grupo, limite, gasto, pct, falta: r2(limite - gasto), nivel: pct > 1.0005 ? 2 : pct >= AVISO ? 1 : 0 };
    }).sort((a, b) => b.pct - a.pct || a.grupo.localeCompare(b.grupo, 'pt'));
  }
  const alertas = (dados, res, mes) => doMes(dados, res, mes).filter((x) => x.nivel > 0);

  const api = { lista, definir, gastoPorGrupo, doMes, alertas, AVISO };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Limites = api;
})(typeof window !== 'undefined' ? window : globalThis);
