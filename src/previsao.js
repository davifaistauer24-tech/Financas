// Previsão do fim do mês, dia a dia (porte de ModuloPrevisao.CalcularMeses, mês corrente)
(function (root) {
  'use strict';
  const M = () => (typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Motor);

  // devolve {mes, dias, ate, meta, regua, linhas:[{d, gasto, meta, proj, freio, modelo, p10, p90, venc}], hoje}
  const MD = () => (typeof module !== 'undefined' && module.exports ? require('./modelo.js') : root.Modelo);
  let cache = { k: '', v: null };
  // meses fechados: o modelo de hoje testado em cada mês sem ver o próprio mês (vista "Ajuste do modelo")
  function fechados(dados, hoje) {
    // v1.13 · a chave leva o conteúdo dos lançamentos (data, forma, descrição…), não só quantos são e a soma: mudar a data
    // ou a forma de um gasto, com o mesmo valor, deixava a vista dos meses fechados com o cálculo antigo
    const k = hoje + '|' + (dados.mesesForaModelo || '') + '|' + JSON.stringify([dados.gastos, dados.renda, dados.ganhos, dados.acertos, dados.percentuais, dados.ipca, dados.entradas]);
    if (cache.k !== k) { let r = null; try { r = MD().recalibrar(dados, hoje); } catch (e) { r = null; } cache = { k, v: r && r.ok ? r : null }; }
    return cache.v;
  }
  function serieMes(dados, res, mesSel) {
    const Mo = M(), R = res.ritmo, hoje = res.hoje, mesHoje = Mo.mesDe(hoje), mes = mesSel || mesHoje;
    if (mes > mesHoje) return null;
    const fechado = mes < mesHoje, FX = fechado ? fechados(dados, hoje) : null, fm = FX && FX.fechados[mes];
    const c = R.meses && R.meses[mes];
    if (!c) return null;
    const ate = fechado ? c.dias : +hoje.slice(8, 10);
    const regua = (typeof c.sustentavel === 'number' && c.sustentavel < c.meta) ? c.sustentavel : c.meta;
    const consumo = R.varRitmo, linhas = [];
    let ac = 0, traj = null;
    for (let d = 1; d <= c.dias; d++) {
      const k = mes + '-' + String(d).padStart(2, '0');
      ac += consumo[k] > 0 || consumo[k] < 0 ? consumo[k] : 0;
      const l = { d, gasto: ac, meta: c.meta, proj: null, freio: false, modelo: false, p10: null, p90: null, venc: 0 };
      if (d <= ate) {
        const taxa = Mo.taxaRitmo(dados, res, k);
        const pr = Mo.projetarFimDoMes(consumo, taxa, R.mesMin, regua, k, -1, true);
        if (pr) {
          l.proj = Mo.r2(pr.proj[pr.proj.length - 1]); if (!fechado) l.tr = pr.proj; l.freio = !!pr.freio; if (!fechado && d === ate) traj = pr.proj.slice();
          if (fechado) { const x = fm && fm.dias[d]; if (x) { l.modelo = Mo.r2(x.p); l.p10 = Mo.r2(x.p10); l.p90 = Mo.r2(x.p90); l.venc = x.venc; } }
          else if (ac > 0) {
            const m = Mo.modeloRitmoPrever(dados, consumo, k, d, pr.proj[pr.proj.length - 1]);
            if (m) { l.modelo = Mo.r2(m.pFim); l.p10 = Mo.r2(m.p10); l.p90 = Mo.r2(m.p90); l.venc = m.venc; }
          }
        }
      }
      linhas.push(l);
    }
    const final = ac, temM = linhas.some((l) => l.modelo !== false), principal = (l) => (temM ? (l.modelo !== false ? l.modelo : null) : l.proj);
    let erro = null;
    if (fechado && final > 0) { let sm = 0, k = 0; linhas.forEach((l) => { const p = principal(l); if (p !== null && p !== false) { sm += Math.abs(p / final - 1); k++; } }); erro = k ? sm / k : null; }
    return { traj, mes, dias: c.dias, ate, meta: c.meta, regua, linhas, fechado, final, erro, dia10: ate >= 10 ? principal(linhas[9]) : null, dia20: ate >= 20 ? principal(linhas[19]) : null };
  }
  // meses com previsão (desde o 1º mês com datas reais), do mais novo ao mais velho
  function meses(dados, res) {
    const Mo = M(), R = res.ritmo, mh = Mo.mesDe(res.hoje), out = [];
    for (let m = mh; m >= '2026-09'; m = Mo.somaMes(m, -1)) if (R.meses && R.meses[m]) out.push(m);
    return out;
  }
  const api = { serieMes, meses, fechados };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Previsao = api;
})(typeof window !== 'undefined' ? window : globalThis);
