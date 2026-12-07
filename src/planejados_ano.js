// Planejados: mapa do ano e copiar ano (porte de PlanCopiarAno / PlanRealizadoAno, só a parte de dados).
(function (root) {
  'use strict';
  const A = () => (typeof module !== 'undefined' && module.exports ? require('./auto.js') : root.Auto);
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
  const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
  const itens = (d) => (d.planejados && d.planejados.itens) || [];
  // mapa: por item, os 12 valores do ano (valor, mudado) e total
  function mapa(dados, ano) {
    const Au = A(), linhas = itens(dados).map((it) => {
      const meses = []; let tot = 0;
      for (let m = 1; m <= 12; m++) { const mes = ano + '-' + String(m).padStart(2, '0'), v = Au.valorMes(dados, it, mes); meses.push({ mes, valor: v.valor, mudado: v.mudado }); tot += v.valor; }
      return { id: it.id, nome: it.nome, tipo: it.tipo, ativo: it.ativo, meses, total: r2(tot) };
    }).filter((l) => l.total > 0 || l.meses.some((x) => x.mudado));
    const porMes = []; for (let m = 0; m < 12; m++) porMes.push(r2(linhas.reduce((s, l) => s + l.meses[m].valor, 0)));
    return { ano, linhas, porMes, total: r2(porMes.reduce((a, b) => a + b, 0)) };
  }
  function copiarAno(dados, origem, destino, reajuste) {
    const Au = A(); let n = 0; const lista = itens(dados).map((x) => ({ ...x }));
    lista.forEach((it) => {
      if (it.tipo === 'Provisão') {
        if (String(it.ini).slice(0, 4) !== String(origem)) return;
        const chD = destino + String(it.ini).slice(4);
        if (itens(dados).some((x) => x.tipo === 'Provisão' && x.ini === chD && norm(x.nome) === norm(it.nome))) return;
        const r = Au.salvarItem(dados, { id: 0, nome: it.nome, tipo: 'Provisão', valor: r2(it.valor * (1 + reajuste)), cada: 0, dia: it.dia, ini: chD, fim: '', grupo: it.grupo, caixinha: it.caixinha, palavra: it.palavra, lancar: it.lancar, ativo: true, obs: 'copiado de ' + origem, reajuste: 0 });
        if (r.ok) n++;
      } else {
        for (let m = 1; m <= 12; m++) {
          const mm = String(m).padStart(2, '0'), v = Au.valorMes(dados, it, origem + '-' + mm);
          if (v.mudado) { Au.definirMes(dados, it.id, destino + '-' + mm, r2(v.valor * (1 + reajuste))); n++; }
        }
      }
    });
    return n;
  }
  const api = { mapa, copiarAno };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PlanejadosAno = api;
})(typeof window !== 'undefined' ? window : globalThis);
