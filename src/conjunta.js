// Visão conjunta com a Alice (v0.69), nas caixinhas em que ela também deposita.
// (a) a parte dela nos aportes mensais previstos, para o gráfico Plano futuro mostrar "meu + Alice";
// (c) um resumo em texto simples por caixinha (minha parte, a dela, a meta) para copiar. Nada é enviado.
(function (root) {
  'use strict';
  const mod = (nome, arq) => (typeof module !== 'undefined' && module.exports ? require('./' + arq) : root[nome]);
  const r2 = (x) => Math.round(x * 100) / 100;
  const nf2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const brl = (v) => (v < -0.004 ? '−R$ ' : 'R$ ') + nf2.format(Math.abs(v));
  const dataBR = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);

  const conjunta = (i) => !i.soMinha && (!!i.delaModo || i.hojeDela > 0.5 || (i.delaMes || []).some((v) => v > 0.5));
  // S = Caixinhas.carregar(...). Parte prevista (ou feita) dela por mês: { 'aaaa-mm': { v, lista: [{ nome, v, est }] } }
  function delaPorMes(S, delaFutura) {
    const DF_ = delaFutura || ((s, i) => ({ v: (i.delaMes || []).slice(), est: [] }));
    const out = {};
    (S.itens || []).forEach((i) => {
      if (!conjunta(i)) return;
      const DF = DF_(S, i);
      (S.meses || []).forEach((mk, k) => {
        if (mk < i.criada) return;
        const v = Math.max(0, +DF.v[k] || 0); if (v <= 0.5) return;
        const o = out[mk] = out[mk] || { v: 0, lista: [] };
        o.v = r2(o.v + v); o.lista.push({ nome: i.nome, v: r2(v), est: !!(DF.est && DF.est[k]) });
      });
    });
    return out;
  }
  // linhas do resumo: só caixinhas com a Alice e com saldo
  function resumo(S) {
    return (S.itens || []).filter((i) => conjunta(i) && i.temSaldo).map((i) => {
      const ela = Math.max(0, i.hojeDela || 0), total = i.hoje || 0, eu = total - ela;
      return { nome: i.nome, eu: r2(eu), ela: r2(ela), total: r2(total), meta: i.meta > 0 ? i.meta : 0, pctMeta: i.meta > 0 ? total / i.meta : null };
    });
  }
  function resumoTexto(S, hoje) {
    const L = resumo(S); if (!L.length) return '';
    const linhas = L.map((x) => x.nome + ': eu ' + brl(x.eu) + ' · Alice ' + brl(x.ela) + ' · total ' + brl(x.total) + (x.meta ? ' · meta ' + brl(x.meta) + ' (' + Math.round(x.pctMeta * 100) + '%)' : ''));
    if (L.length > 1) {
      const s = (k) => L.reduce((a, x) => a + x[k], 0);
      linhas.push('Total: eu ' + brl(s('eu')) + ' · Alice ' + brl(s('ela')) + ' · juntos ' + brl(s('total')));
    }
    return 'Caixinhas · ' + dataBR(hoje) + '\n' + linhas.join('\n');
  }

  const api = { conjunta, delaPorMes, resumo, resumoTexto };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Conjunta = api;
})(typeof window !== 'undefined' ? window : globalThis);
