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
          if (v.mudado && !Au.valorMes(dados, it, destino + '-' + mm).mudado) { Au.definirMes(dados, it.id, destino + '-' + mm, r2(v.valor * (1 + reajuste))); n++; }
        }
      }
    });
    return n;
  }
  // PlanSugestoes: gastos de consumo que se repetem (1x por mês, intervalo regular de 2 a 13 meses) e ainda não têm item.
  const COM = 'áàâãäéèêëíìîïóòôõöúùûüçñ', SEM = 'aaaaaeeeeiiiiooooouuuucn';
  const nrm = (s) => String(s || '').trim().toLowerCase().split('').map((c) => { const i = COM.indexOf(c); return i >= 0 ? SEM[i] : c; }).join('');
  const semP = (s) => String(s || '').replace(/\s*\(\s*\d{1,3}\s*\/\s*\d{1,3}\s*\)\s*$/, '').trim();
  const mi = (k) => +k.slice(0, 4) * 12 + (+k.slice(5, 7) - 1);
  const somaM = (k, n) => { const t = mi(k) + n; return Math.floor(t / 12) + '-' + String((t % 12) + 1).padStart(2, '0'); };
  function sugestoes(dados, hoje, maximo) {
    const Mo = typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Motor;
    const G = (typeof module !== 'undefined' && module.exports ? require('./virada.js') : root.Virada).criarGrupos(dados);
    const ja = new Set(itens(dados).map((it) => nrm(it.palavra || it.nome)));
    const m = new Map(), hojeM = hoje.slice(0, 7);
    dados.gastos.forEach((g) => {
      if (!/^\d{4}-\d{2}-\d{2}/.test(g.data || '') || g.data.slice(0, 10) > hoje) return;
      const v = +g.valor || 0;
      if (!(v > 0) || Mo.tipoMovimento(g.forma, v) !== 'Consumo' || Mo.ehParcela(g.desc)) return;
      const k = nrm(semP(g.desc)); if (k.length < 3 || ja.has(k)) return;
      const x = m.get(k) || { nome: semP(g.desc), grupo: G.grupoDe(g.desc, g.obs), meses: {}, soma: 0 };
      const mes = g.data.slice(0, 7); x.meses[mes] = (x.meses[mes] || 0) + 1; x.soma += v; m.set(k, x);
    });
    const out = [];
    m.forEach((x) => {
      const ms = Object.keys(x.meses).sort(); if (ms.length < 2 || ms.some((q) => x.meses[q] > 1)) return;
      const difs = []; for (let j = 1; j < ms.length; j++) difs.push(mi(ms[j]) - mi(ms[j - 1]));
      const med = difs.reduce((a, b) => a + b, 0) / difs.length;
      if (difs.some((d) => Math.abs(d - med) > 1) || med < 2 || med > 13) return;
      let cada = 12, dist = 99; [2, 3, 4, 6, 12].forEach((o) => { if (Math.abs(med - o) < dist) { dist = Math.abs(med - o); cada = o; } });
      let prox = somaM(ms[ms.length - 1], cada); while (prox < hojeM) prox = somaM(prox, cada);
      const v = x.soma / ms.length;
      out.push({ nome: x.nome, valor: r2(v), cada, prox, vezes: ms.length, grupo: x.grupo, pontos: v * 12 / cada });
    });
    out.sort((a, b) => b.pontos - a.pontos);
    return out.slice(0, maximo || 15);
  }
  function aceitarSugestao(dados, s) {
    return A().salvarItem(dados, { id: 0, nome: s.nome, tipo: s.cada >= 12 ? 'Anual' : 'Recorrente', valor: s.valor, cada: s.cada >= 12 ? 0 : s.cada, dia: 0, ini: s.prox, fim: '', grupo: s.grupo === 'Sem grupo' ? '' : s.grupo, caixinha: '', palavra: s.nome, lancar: '', ativo: true, obs: 'sugestão do histórico', reajuste: 0 });
  }
  const api = { mapa, copiarAno, sugestoes, aceitarSugestao };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PlanejadosAno = api;
})(typeof window !== 'undefined' ? window : globalThis);
