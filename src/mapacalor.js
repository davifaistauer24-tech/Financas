// Mapa de calor do consumo (porte do ModuloMapaCalor): em que dias do mês o dinheiro sai.
//   grade()    = aba "Mapa de calor": meses x dias 1 a 31, média dos meses fechados, resumo por semana do mês e por dia da semana
//   calendario = calendário do mês escolhido (opção "Calor" do Consolidado), com a escala Histórico (P95) ou Mês
// Só consumo do dia a dia (Consumo, sem parcela), pela data da compra; o pago por caixinha fica fora do valor do dia (só na dica).
(function (root) {
  'use strict';
  const MES_INICIO = '2026-09';        // 1º mês lançado no dia certo (MES_INICIO_CALOR)
  const MAX_MESES = 12, HIST_MESES = 12;
  const roundXL = (x) => (x < 0 ? -1 : 1) * Math.round(Math.abs(x) + 1e-9);
  const somaMes = (k, n) => { const t = +k.slice(0, 4) * 12 + (+k.slice(5, 7) - 1) + n; return Math.floor(t / 12) + '-' + String(t % 12 + 1).padStart(2, '0'); };
  const diasNoMes = (k) => new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7), 0)).getUTCDate();
  const dowSeg = (iso) => { const d = new Date(iso + 'T12:00:00Z').getUTCDay(); return d === 0 ? 7 : d; };      // 1 = segunda ... 7 = domingo
  const DOWS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
  const SEMANAS = ['Dias 1 a 7', 'Dias 8 a 14', 'Dias 15 a 21', 'Dia 22 ao fim'];

  // Gasto por dia entre dois meses (inclusive). comVir = a regra da aba (conta tudo); sem = a do calendário (agendado/previsto à parte)
  function gastoPorDia(base, hoje, mIni, mFim, comVir) {
    const real = {}, vir = {}, venc = {}, itens = {};
    const guarda = (k, o) => (itens[k] = itens[k] || []).push(o);
    base.g.forEach((b) => {
      if (!b.ok || b.mes < mIni || b.mes > mFim || b.tipo !== 'Consumo' || (b.parcela && !b.pagoCx)) return;
      const k = b.data, desc = String(b.desc || '').replace(/\n/g, ' ').trim();
      if (b.pagoCx) { guarda(k, { desc, v: b.valor, cx: true }); return; }
      if (!comVir && b.status !== 0) {
        const tag = b.status === 2 ? (b.data < hoje ? 'passou da data' : 'previsto') : 'agendado';
        if (tag === 'passou da data') venc[k] = true;
        vir[k] = (vir[k] || 0) + b.valor; guarda(k, { desc, v: b.valor, vir: tag }); return;
      }
      real[k] = (real[k] || 0) + b.valor; guarda(k, { desc, v: b.valor });
    });
    return { real, vir, venc, itens };
  }

  function grade(res, hoje, opt) {
    opt = opt || {};
    const mesAtual = hoje.slice(0, 7);
    let mIni = somaMes(mesAtual, -(MAX_MESES - 1)); if (mIni < MES_INICIO) mIni = MES_INICIO;
    const meses = []; for (let m = mIni; m <= mesAtual; m = somaMes(m, 1)) meses.push(m);
    const g = gastoPorDia(res.base, hoje, mIni, mesAtual, opt.comVir === true);
    const somaDia = new Array(32).fill(0), nDia = new Array(32).fill(0), somaSem = [0, 0, 0, 0], diasSem = [0, 0, 0, 0], somaDow = new Array(7).fill(0);
    let totalFechado = 0, nFechados = 0;
    const linhas = meses.map((m) => {
      const n = diasNoMes(m), dias = new Array(32).fill(null); let total = 0;
      for (let d = 1; d <= n; d++) {
        const k = m + '-' + String(d).padStart(2, '0'), v = g.real[k] || 0;
        dias[d] = v; total += v;
        if (m < mesAtual) {
          somaDia[d] += v; nDia[d]++;
          const s = d <= 7 ? 0 : d <= 14 ? 1 : d <= 21 ? 2 : 3; somaSem[s] += v; diasSem[s]++;
          somaDow[dowSeg(k) - 1] += v; totalFechado += v;
        }
      }
      if (m < mesAtual) nFechados++;
      return { mes: m, andamento: m === mesAtual, dias, total, totalArred: roundXL(total) };
    });
    const media = new Array(32).fill(null);
    // v0.69: cada dia é dividido por todos os meses fechados (o dia 31 que não existe num mês conta 0), para a linha
    // "Média" somar a média do mês
    for (let d = 1; d <= 31; d++) if (nDia[d] > 0) media[d] = roundXL(somaDia[d] / nFechados);
    return {
      meses: linhas, media, mediaTotal: nFechados > 0 ? roundXL(totalFechado / nFechados) : null, nFechados, totalFechado,
      // v0.69: o bloco "22 ao fim" tem 7 a 10 dias; rsDia (R$ por dia) compara blocos de tamanhos diferentes de forma justa
      semana: SEMANAS.map((r, i) => ({ rot: r, rs: nFechados > 0 ? somaSem[i] / nFechados : null, pct: totalFechado !== 0 ? somaSem[i] / totalFechado : null,
        dias: nFechados > 0 ? diasSem[i] / nFechados : null, rsDia: diasSem[i] > 0 ? somaSem[i] / diasSem[i] : null })),
      dow: DOWS.map((r, i) => ({ rot: r, rs: nFechados > 0 ? somaDow[i] / nFechados : null, pct: totalFechado !== 0 ? somaDow[i] / totalFechado : null })),
      itens: g.itens,
    };
  }

  // Percentil (0 a 1, interpolação linear = PERCENTIL do Excel) dos totais diários positivos desde a data
  function percentilPositivo(d, p, desde) {
    const a = Object.keys(d).filter((k) => d[k] > 0 && k >= desde).map((k) => d[k]).sort((x, y) => x - y);
    if (!a.length) return 0;
    const pos = p * (a.length - 1), i = Math.floor(pos);
    return i + 1 < a.length ? a[i] + (a[i + 1] - a[i]) * (pos - i) : a[i];
  }

  // Calendário do mês: seg a dom x semanas; escala 'hist' (P95 dos 12 meses até o mês, nunca antes de set/26) ou 'mes' (maior dia)
  function calendario(res, hoje, mes, escala) {
    const n = diasNoMes(mes);
    let histIni = MES_INICIO; const j = somaMes(mes, -(HIST_MESES - 1)); if (j > histIni) histIni = j;
    const de = mes < histIni ? mes : histIni, ate = mes < histIni ? histIni : mes;
    const g = gastoPorDia(res.base, hoje, de, ate, false);
    let total = 0, maiorV = 0, maiorDia = 0, diasCom = 0, diasSem = 0, diasConta = 0, totVir = 0, nVenc = 0;
    const dias = [];
    for (let d = 1; d <= n; d++) {
      const k = mes + '-' + String(d).padStart(2, '0'), v = g.real[k] || 0, vir = g.vir[k] || 0;
      total += v; totVir += vir; if (g.venc[k]) nVenc++;
      if (v > maiorV) { maiorV = v; maiorDia = d; }
      if (v > 0) diasCom++;
      if (k <= hoje) { diasConta++; if (v <= 0) diasSem++; }
      dias.push({ d, k, v, vir, venc: !!g.venc[k], hoje: k === hoje, dow: dowSeg(k), itens: (g.itens[k] || []) });
    }
    const ref0 = escala === 'mes' ? maiorV : percentilPositivo(g.real, 0.95, histIni + '-01');
    const ref = ref0 > 0 ? ref0 : 1;
    dias.forEach((x) => { x.t = x.v > 0 ? 0.15 + 0.85 * Math.min(1, x.v / ref) : 0; });
    const desloc = dowSeg(mes + '-01') - 1;
    return { mes, dias, desloc, nSemanas: Math.ceil((desloc + n) / 7), total, maiorDia, maiorV, diasCom, diasSem, diasConta, totVir, nVenc, ref, media: diasCom > 0 ? total / diasCom : 0, histIni };
  }

  // Dica de um dia: "ter 13/10 · R$ 187,00 (4 compras)" + as compras, das maiores para as menores
  function itensDoDia(dia) {
    const reais = dia.itens.filter((x) => !x.cx && !x.vir).sort((a, b) => b.v - a.v);
    return { reais, cx: dia.itens.filter((x) => x.cx), vir: dia.itens.filter((x) => x.vir) };
  }

  const api = { grade, calendario, itensDoDia, percentilPositivo, MES_INICIO };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MapaCalor = api;
})(typeof window !== 'undefined' ? window : globalThis);
