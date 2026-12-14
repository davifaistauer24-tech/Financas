// Planejar % — porte de ModuloPlanejarPct (as contas da página "Planejar %" do gerenciador de Caixinhas).
// Próximos 12 meses (a partir do mês que vem): o que cada coisa leva da renda, com as mesmas regras da Projeção.
// Simulação: % novo de uma caixinha (ou de investir) a partir de um mês vale para os meses seguintes que repetiam o % antigo.
(function (root) {
  'use strict';
  const N = 12, PASSO = 0.005;
  const P = () => (typeof module !== 'undefined' && module.exports ? require('./projecao.js') : root.Projecao);
  const C = () => (typeof module !== 'undefined' && module.exports ? require('./caixinhas.js') : root.Caixinhas);
  const r2 = (x) => (x < 0 ? -1 : 1) * Math.round(Math.abs(x) * 100 + 1e-9) / 100;
  const somaMes = (k, n) => { let a = +k.slice(0, 4), m = +k.slice(5, 7) - 1 + n; a += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return a + '-' + String(m + 1).padStart(2, '0'); };
  const add = (o, k, v) => { o[k] = (o[k] || 0) + v; };
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const norm = (s) => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  // res = Motor.calcular(...); S = Caixinhas.carregar(...). Devolve o estado do Planejar % (PpCarregar)
  function carregar(dados, res, S) {
    const cur = res.hoje.slice(0, 7), base = res.base, renda = res.renda;
    const ch = []; for (let m = 1; m <= N; m++) ch.push(somaMes(cur, m));
    const idx = {}; ch.forEach((c, i) => { idx[c] = i; });
    const z = () => new Array(N).fill(0);
    const assin = z(), parc = z(), invAp = z(), invRes = z(), invPlano = z(), invLancV = z(), inv = z(), plan = z(), rendaM = z(), sal = z();
    const invLanc = new Array(N).fill(false);
    const nCx = S.itens.length;
    const cxL = S.itens.map(() => z()), cxLanc = S.itens.map(() => new Array(N).fill(false)), cxBase = S.itens.map(() => z());
    const hist = {}, ess = {};
    const caixinhaDaDesc = (desc) => {                                    // a de nome mais longo contido na descrição
      let melhor = -1, tam = 0; const d = String(desc || '').toLowerCase();
      S.itens.forEach((it, j) => { if (d.includes(it.nome.toLowerCase()) && it.nome.length > tam) { tam = it.nome.length; melhor = j; } });
      return melhor;
    };
    base.g.forEach((b) => {
      if (!b.ok) return;
      if (b.mes < cur) {
        if (b.tipo === 'Consumo' && !b.parcela && !b.pagoCx) { add(hist, b.mes, b.valor); if (norm(b.precisava) === 'sim') add(ess, b.mes, b.valor); }
      } else if (has(idx, b.mes)) {
        const m = idx[b.mes];
        switch (b.tipo) {
          case 'Assinatura': assin[m] += b.valor; break;
          case 'Aporte': invAp[m] += b.valor; break;
          case 'Resgate': invRes[m] += b.valor; break;
          case 'Caixinha': {
            let j = caixinhaDaDesc(b.desc);
            if (/avulso/i.test(b.obs || '')) j = -1;                      // (235) avulso não é o aporte do mês
            if (j >= 0) { cxL[j][m] += b.valor; cxLanc[j][m] = true; }
            break;
          }
          case 'Consumo': if (b.parcela && !b.pagoCx) parc[m] += b.valor; break;
          default:
        }
      }
    });
    // renda e salário
    const pm = {}; res.painel.forEach((l) => { pm[l.mes] = l; });
    let ultRenda = pm[cur] ? pm[cur].renda : 0;
    for (let m = 0; m < N; m++) {
      if (pm[ch[m]] && pm[ch[m]].renda > 0) ultRenda = pm[ch[m]].renda;
      sal[m] = renda.ultimoSalarioAte(ch[m]); rendaM[m] = ultRenda;
      if (rendaM[m] <= 0) rendaM[m] = sal[m];
      if (sal[m] <= 0) sal[m] = rendaM[m];
    }
    // investir (igual à Projeção): o maior entre o lançado e o plano
    for (let m = 0; m < N; m++) {
      const p = renda.planoInvestimentoMes(ch[m]);
      if (p) invPlano[m] = p.plano + invRes[m];
      else { let pc = renda.pctSalarioVigente(ch[m]).pct; if (pc < 0.25) pc = 0.25; invPlano[m] = pc * sal[m] + invRes[m]; }
      if (invAp[m] > 0) { invLanc[m] = true; invLancV[m] = invAp[m] + invRes[m]; }
      inv[m] = invPlano[m];
      if (invLanc[m] && invLancV[m] > inv[m]) inv[m] = invLancV[m];
      if (inv[m] < 0) inv[m] = 0;
    }
    // caixinhas: aporte lançado; sem lançamento, o % em vigor x base
    S.itens.forEach((it, j) => {
      for (let m = 0; m < N; m++) if (it.criada <= ch[m]) cxBase[j][m] = cxLanc[j][m] ? cxL[j][m] : r2(S.pct(it, ch[m]) * S.base(ch[m]));
    });
    // planejados (sem contar duas vezes; o histórico perde o que foi gasto com eles)
    const pl = P().criarPlan(dados);
    const reais = pl.realizadoMeses(base, somaMes(cur, -12), ch[N - 1], false, true);
    for (let m = 0; m < N; m++) plan[m] = pl.compromissoMes(ch[m], reais);
    Object.keys(hist).forEach((k) => {
      if (!has(reais, k)) return;
      hist[k] -= reais[k]; if (hist[k] < 0) hist[k] = 0;
      if (has(ess, k)) { ess[k] -= reais[k]; if (ess[k] < 0) ess[k] = 0; }
    });
    // consumo típico: mediana ponderada dos meses completos (igual à Projeção)
    const peso = P().pesoMesHist(dados, cur), vals = [], valsE = [], pesos = [];
    for (let k = 1; k <= 12; k++) {
      const c = somaMes(cur, -k);
      if (has(hist, c) && peso(c) > 0) { vals.push(hist[c]); pesos.push(peso(c)); valsE.push(has(ess, c) ? ess[c] : 0); }
    }
    const n = vals.length;
    let tipico = 0, essencial = 0;
    if (n >= 3) { tipico = P().percentilPonderado(vals, pesos, n, 0.5); essencial = P().percentilPonderado(valsE, pesos, n, 0.5); if (essencial > tipico) essencial = tipico; }

    const o = C().opcoes(dados), dd = dados.cxOpcoes || {};
    const pct = (j, mesK) => (j === 0 ? renda.pctSalarioVigente(mesK).pct : S.pct(S.itens[j - 1], mesK));
    const PPA = {
      N, ch, rendaM, sal, assin, parc, plan, tipico, essencial, nHist: n, nCx, op: o, S,
      pctInvestir: (mesK) => renda.pctSalarioVigente(mesK).pct,
      salarioMedio: () => sal.reduce((s, x) => s + x, 0) / N,
      consumoMeu: () => dd.ppModo === 'meu',
      consumoPctSalvo: () => Number(dd.ppPct) || 0,
      pctAtual: (j, inicio) => pct(j, inicio),
      // Investir no mês m (0..11) com o % simulado a partir de "inicio" (pctSim < 0 = sem mudança)
      investir(m, pctSim, inicio) {
        let v = inv[m];
        if (pctSim === undefined || pctSim < 0 || !inicio || ch[m] < inicio) return v;
        const pat = renda.pctSalarioVigente(inicio).pct;
        if (Math.abs(pctSim - pat) < 0.00001) return v;
        if (Math.abs(renda.pctSalarioVigente(ch[m]).pct - pat) > 0.00001) return v;     // % próprio mais à frente
        v = invPlano[m] + (pctSim - pat) * sal[m];
        if (invLanc[m] && invLancV[m] > v) v = invLancV[m];
        return v < 0 ? 0 : v;
      },
      // Aporte da caixinha j (1..nCx) no mês m com o % simulado a partir de "inicio"
      caixinha(j, m, pctSim, inicio) {
        const it = S.itens[j - 1];
        let v = cxBase[j - 1][m];
        if (pctSim === undefined || pctSim < 0 || !inicio || ch[m] < inicio || it.criada > ch[m]) return v;
        const pat = S.pct(it, inicio);
        if (Math.abs(pctSim - pat) < 0.00001) return v;
        if (Math.abs(S.pct(it, ch[m]) - pat) > 0.00001) return v;                          // % próprio mais à frente: fica
        return r2(pctSim * S.base(ch[m]));
      },
    };
    return PPA;
  }

  // ---------- a simulação da página (estado: { inicio, pctSim[0..nCx], consMeu, consPct }) ----------
  function novoEstado(PPA, dados) {
    const e = { inicio: PPA.ch[0], pctSim: [], consMeu: PPA.consumoMeu(), consPct: PPA.consumoPctSalvo() };
    for (let j = 0; j <= PPA.nCx; j++) e.pctSim[j] = PPA.pctAtual(j, e.inicio);
    if (e.consPct <= 0) e.consPct = pctTipico(PPA);
    if (PPA.tipico <= 0 && e.consPct > 0) e.consMeu = true;                                  // sem histórico: só o Meu % funciona
    return e;
  }
  const roundVB = (x) => { const f = Math.floor(x), d = x - f; return Math.abs(d - 0.5) < 1e-9 ? (f % 2 === 0 ? f : f + 1) : Math.round(x); };   // Round() do VBA: meio para o par
  function pctTipico(PPA) { const sm = PPA.salarioMedio(); return sm > 0 ? roundVB(PPA.tipico / sm / PASSO) * PASSO : 0; }
  const mudou = (PPA, e, j) => Math.abs(e.pctSim[j] - PPA.pctAtual(j, e.inicio)) > 0.00001;
  function valor(PPA, e, j, m) {
    if (j === 0) return mudou(PPA, e, 0) ? PPA.investir(m, e.pctSim[0], e.inicio) : PPA.investir(m);
    return mudou(PPA, e, j) ? PPA.caixinha(j, m, e.pctSim[j], e.inicio) : PPA.caixinha(j, m);
  }
  const caixinhas = (PPA, e, m) => { let s = 0; for (let j = 1; j <= PPA.nCx; j++) s += valor(PPA, e, j, m); return s; };
  const contas = (PPA, m) => PPA.assin[m] + PPA.parc[m] + PPA.plan[m];
  const consumo = (PPA, e, m) => (e.consMeu ? e.consPct * PPA.sal[m] : PPA.tipico);
  const sobra = (PPA, e, m) => PPA.rendaM[m] - valor(PPA, e, 0, m) - caixinhas(PPA, e, m) - contas(PPA, m) - consumo(PPA, e, m);
  // Mudar a "a partir de": os % não editados acompanham o mês escolhido
  function mudarInicio(PPA, e, novoInicio) {
    const ed = e.pctSim.map((_, j) => mudou(PPA, e, j));
    e.inicio = novoInicio;
    e.pctSim.forEach((_, j) => { if (!ed[j]) e.pctSim[j] = PPA.pctAtual(j, e.inicio); });
  }
  function mudarConsumo(PPA, e, acao) {
    if (acao === 'tipico') { if (PPA.tipico <= 0) return; e.consMeu = false; }
    else if (acao === 'meu') e.consMeu = true;
    else if (acao === 'mais' || acao === 'menos') {
      if (!e.consMeu) { e.consMeu = true; if (pctTipico(PPA) > 0) e.consPct = pctTipico(PPA); }
      e.consPct = acao === 'mais' ? Math.round((e.consPct + PASSO) * 1e4) / 1e4 : Math.max(0, Math.round((e.consPct - PASSO) * 1e4) / 1e4);
    }
  }
  function passo(e, j, sinal) { e.pctSim[j] = Math.max(0, Math.round((e.pctSim[j] + sinal * PASSO) * 1e4) / 1e4); }
  function salvarConsumo(dados, e) { dados.cxOpcoes = dados.cxOpcoes || {}; dados.cxOpcoes.ppModo = e.consMeu ? 'meu' : 'tipico'; dados.cxOpcoes.ppPct = String(Math.round(e.consPct * 1e4) / 1e4); }
  // Salva as caixinhas mudadas a partir do mês de início (Investir é só simulação: o % mora na aba Renda). Devolve { n, msg }
  function salvar(PPA, e, dados) {
    const Cx = C(), S = PPA.S; let n = 0;
    if (S.salario(e.inicio) <= 0) return { n: 0, msg: 'Não achei salário na aba Renda até ' + Cx.rotuloMes(e.inicio) + '.', erro: true };
    for (let j = 1; j <= PPA.nCx; j++) {
      if (!mudou(PPA, e, j)) continue;
      const it = S.itens[j - 1], ex = S.mesesParaCopiar(it, e.inicio, e.pctSim[j]);
      Cx.salvarPct(S, it, e.inicio, e.pctSim[j], ex.meses); n++;
    }
    salvarConsumo(dados, e);
    return { n, msg: n ? 'Salvo: ' + n + (n === 1 ? ' caixinha' : ' caixinhas') + ' a partir de ' + Cx.rotuloMes(e.inicio) + '.' : '' };
  }

  const api = { carregar, novoEstado, valor, caixinhas, contas, consumo, sobra, mudou, mudarInicio, mudarConsumo, passo, pctTipico, salvar, salvarConsumo, PASSO };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PlanejarPct = api;
})(typeof window !== 'undefined' ? window : globalThis);
