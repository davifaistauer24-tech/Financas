// Lista de desejos (porte da aba Desejos): espera por faixa de preço, situação, "cabe?" e horas de trabalho.
(function (root) {
  'use strict';
  const SIT = ['Liberado', 'Esperando', 'Comprado', 'Desisti'], PRI = ['Alta', 'Média', 'Baixa'];
  const dia = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000;
  const iso = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
  const FAIXAS_PADRAO = [{ de: 0, dias: 3 }, { de: 100, dias: 7 }, { de: 500, dias: 30 }, { de: 2000, dias: 60 }];
  function esperaDias(dados, valor) { const f = (dados.desejosFaixas && dados.desejosFaixas.length ? dados.desejosFaixas : FAIXAS_PADRAO); let d = f[0].dias; f.forEach((x) => { if (valor >= x.de) d = x.dias; }); return d; }
  // sobra: sobra do mês atual no Painel (res.painel); hoje ISO
  function calcular(dados, res, hoje) {
    const mes = hoje.slice(0, 7), pm = (res.painel || []).find((l) => l.mes === mes), sobra = pm ? Math.round(pm.sobra * 100) / 100 : 0, vh = dados.valorHora || 0;
    const linhas = (dados.desejos || []).map((d, i) => {
      const lib = d.adicionado ? iso(dia(d.adicionado) + esperaDias(dados, +d.valor || 0)) : '';
      const sit = d.decisao ? d.decisao : (!lib ? 'Esperando' : hoje >= lib ? 'Liberado' : 'Esperando');
      const faltam = sit === 'Esperando' && lib ? Math.round(dia(lib) - dia(hoje)) : null;
      let cabe = '';
      if (sit !== 'Comprado' && sit !== 'Desisti') {
        const cab = !sobra ? '' : (+d.valor <= sobra ? 'cabe' : 'falta R$ ' + Math.round(d.valor - sobra));
        const hh = d.valor > 0 && vh > 0 ? Math.round(d.valor / vh) + ' h de trabalho' : '';
        cabe = cab === '' ? hh : hh === '' ? cab : cab + ' · ' + hh;
      }
      const ordem = (SIT.indexOf(sit) + 1 || 5) * 1e7 + ((PRI.indexOf(d.prioridade) + 1) || 4) * 1e6 + (lib ? dia(lib) - 40000 : 999999);
      return { i, ...d, liberado: lib, situacao: sit, faltam, cabe, ordem };
    }).sort((a, b) => a.ordem - b.ordem);
    const soma = (s) => linhas.filter((l) => l.situacao === s).reduce((t, l) => t + (+l.valor || 0), 0);
    return { linhas, sobra, nEsperando: linhas.filter((l) => l.situacao === 'Esperando').length, nLiberados: linhas.filter((l) => l.situacao === 'Liberado').length, valLiberados: Math.round(soma('Liberado')), economizado: Math.round(soma('Desisti')) };
  }
  const api = { calcular, esperaDias, PRI };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Desejos = api;
})(typeof window !== 'undefined' ? window : globalThis);
