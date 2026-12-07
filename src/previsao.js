// Previsão do fim do mês, dia a dia (porte de ModuloPrevisao.CalcularMeses, mês corrente)
(function (root) {
  'use strict';
  const M = () => (typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Motor);

  // devolve {mes, dias, ate, meta, regua, linhas:[{d, gasto, meta, proj, freio, modelo, p10, p90, venc}], hoje}
  function serieMes(dados, res) {
    const Mo = M(), R = res.ritmo, hoje = res.hoje, mes = Mo.mesDe(hoje), ate = +hoje.slice(8, 10);
    const c = R.meses && R.meses[mes];
    if (!c) return null;
    const regua = (typeof c.sustentavel === 'number' && c.sustentavel < c.meta) ? c.sustentavel : c.meta;
    const consumo = R.varRitmo, linhas = [];
    let ac = 0;
    for (let d = 1; d <= c.dias; d++) {
      const k = mes + '-' + String(d).padStart(2, '0');
      ac += consumo[k] > 0 || consumo[k] < 0 ? consumo[k] : 0;
      const l = { d, gasto: ac, meta: c.meta, proj: null, freio: false, modelo: false, p10: null, p90: null, venc: 0 };
      if (d <= ate) {
        const taxa = Mo.taxaRitmo(dados, res, k);
        const pr = Mo.projetarFimDoMes(consumo, taxa, R.mesMin, regua, k, -1, true);
        if (pr) {
          l.proj = Mo.r2(pr.proj[pr.proj.length - 1]); l.freio = !!pr.freio;
          if (ac > 0) {
            const m = Mo.modeloRitmoPrever(dados, consumo, k, d, pr.proj[pr.proj.length - 1]);
            if (m) { l.modelo = Mo.r2(m.pFim); l.p10 = Mo.r2(m.p10); l.p90 = Mo.r2(m.p90); l.venc = m.venc; }
          }
        }
      }
      linhas.push(l);
    }
    return { mes, dias: c.dias, ate, meta: c.meta, regua, linhas };
  }
  const api = { serieMes };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Previsao = api;
})(typeof window !== 'undefined' ? window : globalThis);
