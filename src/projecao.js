// Projeção de 12 meses (Monte Carlo) e plano das caixinhas — porte de ModuloProjecao.AtualizarProjecao
// (+ ModeloMesInteiro, PesoMesHist, PercentilPonderado, PlanCompromissoMes/PlanRealizadoMeses do ModuloPlanejados).
// Alimenta o cartão "Caixinhas até dez/27" do Consolidado (Projeção!Z3:Z12 na planilha).
// 1.000 cenários com a mesma semente (Randomize 42): o gerador reproduz o Rnd do VBA bit a bit.
(function (root) {
  'use strict';
  const N_MESES = 12, N_CEN = 1000;
  // v0.86: o histórico dos modelos começa em set/26 (antes disso a vida era outra e puxava a projeção). Os lançamentos
  // antigos continuam guardados e aparecem nas telas de histórico; só não entram no consumo típico e na Projeção.
  // Com menos de FAIXA_N0 meses, a Projeção mistura os meses vividos com uma faixa padrão em volta do típico
  // (P10 a P90 de cerca de -18% a +18%), que vai perdendo peso a cada mês novo (como a faixa do Modelo do Ritmo).
  const MES_INICIO_HIST = '2026-09', HIST_MEIA_VIDA = 3, MES_INICIO_CURVA = '2026-09';
  const FAIXA_N0 = 6, FAIXA_SIGMA = 0.18 / 1.2816, FAIXA_Z = [-1.3830, -0.6745, -0.2104, 0.2104, 0.6745, 1.3830];
  const r2 = (x) => (x < 0 ? -1 : 1) * Math.round(Math.abs(x) * 100 + 1e-9) / 100;
  const roundXL = (x) => (x < 0 ? -1 : 1) * Math.round(Math.abs(x) + 1e-9);
  const somaMes = (k, n) => { let a = +k.slice(0, 4), m = +k.slice(5, 7) - 1 + n; a += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return a + '-' + String(m + 1).padStart(2, '0'); };
  const difMeses = (a, b) => (+b.slice(0, 4) * 12 + +b.slice(5, 7)) - (+a.slice(0, 4) * 12 + +a.slice(5, 7));
  const add = (o, k, v) => { o[k] = (o[k] || 0) + v; };
  const tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const nomeMesCurto = (k) => MESES[+k.slice(5, 7) - 1] + '/' + k.slice(2, 4);
  const rs0 = (v) => (v < 0 ? '-R$ ' : 'R$ ') + Math.abs(Math.round(v)).toLocaleString('pt-BR');
  const pct0 = (v) => Math.round(v * 100) + '%';

  // ---------- Rnd do VBA (gerador congruencial de 24 bits) ----------
  // Rnd -1 : Randomize 42 deixa a semente em 0x404586 (os 16 bits do meio vêm do 42 como Double; achada
  // varrendo as 2^24 sementes contra a tabela gravada da planilha: só esta reproduz os 36 percentis).
  // Cada Rnd = semente (semente*1140671485 + 12820163) mod 2^24, devolvida / 2^24.
  const SEMENTE_42 = 0x404586;
  function criarRnd() {
    let seed = SEMENTE_42;
    return () => {
      // (seed * 1140671485 + 12820163) mod 2^24, sem estourar 2^53 (1140671485 mod 2^24 = 0xFD43FD)
      seed = ((((seed * 0xFD4) % 4096) * 4096 + seed * 0x3FD + 12820163) % 16777216);
      return seed / 16777216;
    };
  }

  // ---------- percentis ----------
  function percentilOrd(v, p) {                 // v ordenado, interpolação linear
    const n = v.length; if (n === 1) return v[0];
    const pos = p * (n - 1), lo = Math.floor(pos), fr = pos - lo;
    return lo >= n - 1 ? v[n - 1] : v[lo] + fr * (v[lo + 1] - v[lo]);
  }
  function percentilPonderado(v, w, n, p) {
    if (n < 1) return 0;
    const pares = []; let total = 0;
    for (let i = 0; i < n; i++) { const pw = Math.max(0, w[i]); pares.push([v[i], pw]); total += pw; }
    if (total <= 0) return 0;
    pares.sort((a, b) => a[0] - b[0]);
    let acum = 0, meioAnt = 0;
    for (let i = 0; i < n; i++) {
      const meio = (acum + pares[i][1] / 2) / total;
      if (p <= meio) {
        if (i === 0) return pares[0][0];
        if (meio > meioAnt) return pares[i - 1][0] + (p - meioAnt) / (meio - meioAnt) * (pares[i][0] - pares[i - 1][0]);
        return pares[i][0];
      }
      meioAnt = meio; acum += pares[i][1];
    }
    return pares[n - 1][0];
  }
  const ordenar = (v) => Float64Array.from(v).sort();

  // ---------- Planejados (ModuloPlanejados) ----------
  const normTxt = (s) => String(s || '').trim().toLowerCase().replace(/[áàâãä]/g, 'a').replace(/[éèêë]/g, 'e').replace(/[íìîï]/g, 'i').replace(/[óòôõö]/g, 'o').replace(/[úùûü]/g, 'u').replace(/ç/g, 'c').replace(/ñ/g, 'n');
  function criarPlan(dados) {
    const P = dados.planejados || { itens: [], meses: [] };
    const itens = P.itens.map((x) => {
      const it = { ...x };
      if (it.tipo === 'Anual') it.cada = 12; else if (it.tipo === 'Recorrente' && it.cada < 1) it.cada = 1;
      return it;
    });
    const mudados = {}; P.meses.forEach((m) => { mudados[m.id + '|' + m.mes] = m.valor; });
    const idxDoId = (id) => itens.findIndex((x) => x.id === id);
    function valorMes(i, chave) {
      const it = itens[i]; if (!it || !it.ativo) return 0;
      const k = it.id + '|' + chave;
      if (tem(mudados, k)) return mudados[k];
      if (!it.ini || chave < it.ini) return 0;
      if (it.fim && chave > it.fim) return 0;
      const n = difMeses(it.ini, chave);
      if (it.tipo === 'Provisão') { if (n !== 0) return 0; } else { if (it.cada < 1 || n % it.cada !== 0) return 0; }
      const anos = +chave.slice(0, 4) - +it.ini.slice(0, 4);
      return it.valor * Math.pow(1 + it.reajuste, anos > 0 ? anos : 0);
    }
    const tagReal = (obs) => { const o = String(obs || ''), p = o.toLowerCase().indexOf('planejado #'); if (p < 0) return 0; const m = o.slice(p + 11).match(/^\s*(\d+)/); return m ? +m[1] : 0; };
    // realizado por mês e por item (consumo sem parcela e sem gasto pago por caixinha)
    function realizadoMeses(base, mesIni, mesFim, soReais, semPagoCx) {
      const res = {};
      if (!itens.length) return res;
      const pals = itens.map((it) => (it.ativo ? normTxt(it.palavra || it.nome) : ''));
      base.g.forEach((b) => {
        if (!b.ok || b.mes < mesIni || b.mes > mesFim) return;
        if (semPagoCx && b.pagoCx) return;
        if (b.tipo !== 'Consumo' || b.parcela) return;
        let tx = normTxt(b.desc + ' ' + b.obs);
        const v = b.valor, ch = b.mes;
        const soma = (i) => { add(res, ch, v); add(res, ch + '|' + i, v); };
        if (b.planId === 0) {
          const t = tagReal(b.obs), i = idxDoId(t);
          if (t > 0 && i >= 0) { if (itens[i].ativo) soma(i); tx = ''; }
        }
        if (b.planId > 0) {
          tx = ''; const i = idxDoId(b.planId);
          if (i >= 0 && !soReais && itens[i].ativo) soma(i);
        }
        if (tx !== '') for (let i = 0; i < itens.length; i++) if (pals[i] !== '' && tx.includes(pals[i])) { soma(i); break; }
      });
      return res;
    }
    function compromissoMes(chave, reais) {
      let s = 0;
      itens.forEach((it, i) => {
        if (!it.ativo || it.caixinha) return;
        const p = valorMes(i, chave), rl = reais && tem(reais, chave + '|' + i) ? reais[chave + '|' + i] : 0;
        s += rl > p ? rl : p;
      });
      return s;
    }
    return { itens, valorMes, realizadoMeses, compromissoMes };
  }

  // ---------- Modelo do mês inteiro (ModuloProjecao.ModeloMesInteiro) ----------
  function modeloMesInteiro(hist, histCh, n, pesoMes) {
    if (n < 4) return null;
    const erros = [], pesos = [];
    let maeM = 0, maeN = 0;
    for (let k = 0; k < n; k++) {
      let sw = 0, s = 0;
      for (let j = k + 1; j < n; j++) { const w = Math.pow(0.5, (difMeses(histCh[j], histCh[k]) - 1) / HIST_MEIA_VIDA); sw += w; s += w * hist[j]; }
      if (n - 1 - k >= 3 && sw > 0) {
        const prev = s / sw;
        erros.push(hist[k] - prev);
        let pk = pesoMes(histCh[k]); if (pk <= 0) pk = 0.01; pesos.push(pk);
        maeM += Math.abs(hist[k] - prev); maeN += Math.abs(hist[k] - hist[k + 1]);
      }
    }
    const nE = erros.length; if (nE < 3) return null;
    let sw = 0, s = 0;
    for (let k = 0; k < n; k++) { const w = pesoMes(histCh[k]); sw += w; s += w * hist[k]; }
    if (sw <= 0) return null;
    let dentro = 0;
    if (nE >= 4) for (let k = 0; k < nE; k++) {
      const o = [], wo = [];
      for (let j = 0; j < nE; j++) if (j !== k) { o.push(erros[j]); wo.push(pesos[j]); }
      const lo = percentilPonderado(o, wo, nE - 1, 0.1), hi = percentilPonderado(o, wo, nE - 1, 0.9);
      if (erros[k] >= lo && erros[k] <= hi) dentro++;
    }
    return { centro: s / sw, erros, pesos, nE, maeM: maeM / nE, maeN: maeN / nE, dentro };
  }

  // ---------- Projeção ----------
  // res = Motor.calcular(dados, hoje). Devolve null com { erro } se faltar histórico.
  function calcular(dados, res, opts) {
    opts = opts || {};
    const hoje = res.hoje, cur = hoje.slice(0, 7), base = res.base, renda = res.renda, plano = res.plano;
    const chaves = []; for (let m = 1; m <= N_MESES; m++) chaves.push(somaMes(cur, m));
    const idxFut = {}; chaves.forEach((c, i) => { idxFut[c] = i; });
    const zeros = () => new Array(N_MESES).fill(0);
    const assin = zeros(), invAp = zeros(), invRes = zeros(), cxLanc = zeros(), parc = zeros(), varLanc = zeros(), pagoCxFut = zeros(), estornoFut = zeros();
    const histVar = {}, varDia = {};
    let curLanc = 0;
    const fora = ';' + String(dados.mesesForaModelo || '') + ';';
    const pesoMes = (ch) => {
      if (ch < MES_INICIO_HIST || ch >= cur) return 0;
      if (fora.includes(';' + ch + ';')) return 0;
      const idade = Math.max(0, difMeses(ch, cur));
      return Math.pow(0.5, idade / HIST_MEIA_VIDA);
    };
    base.g.forEach((b) => {
      if (!b.ok) return;
      const ch = b.mes, v = b.valor;
      if (ch === cur && b.tipo === 'Consumo' && !b.parcela && !b.pagoCx) curLanc += v;
      if (ch < cur && b.tipo === 'Consumo' && !b.parcela && !b.pagoCx) {
        if (ch >= MES_INICIO_HIST) add(histVar, ch, v);
        if (ch >= MES_INICIO_CURVA) add(varDia, b.data, v);
      }
      if (tem(idxFut, ch)) {
        const m = idxFut[ch];
        switch (b.tipo) {
          case 'Assinatura': assin[m] += v; break;
          case 'Aporte': invAp[m] += v; break;
          case 'Resgate': invRes[m] += v; break;
          case 'Caixinha': case 'Resgate de caixinha': cxLanc[m] += v; break;
          case 'Consumo': if (b.pagoCx) pagoCxFut[m] += v; else if (b.parcela) parc[m] += v; else if (v < 0) estornoFut[m] -= v; else varLanc[m] += v; break;
          default:
        }
      }
    });

    // v1.15 · o consumo do dia a dia já lançado em cada mês futuro (antes de tirar os planejados): a tabela diz quanto o
    // modelo espera a mais do que isso, para os gráficos dos meses futuros (Cascata e Orçamento) mostrarem o previsto
    // v1.17 · estorno (consumo negativo) lançado num mês futuro fica à parte: o consumo típico do modelo não "completa" de volta
    // o que voltou, então o estorno aumenta o Livre do mês (antes baixava o lançado e o previsto subia o mesmo tanto)
    const varBruto = varLanc.map((v, m) => v - estornoFut[m]);
    // planejados: tira do histórico o que já foi gasto com eles; cada mês futuro ganha o planejado
    const pl = criarPlan(dados), planM = zeros();
    let planTotal = 0;
    if (pl.itens.length) {
      const reais = pl.realizadoMeses(base, somaMes(cur, -12), chaves[N_MESES - 1], false, true);
      for (let k = 1; k <= 12; k++) {
        const ch = somaMes(cur, -k);
        if (tem(histVar, ch) && tem(reais, ch)) { histVar[ch] -= reais[ch]; if (histVar[ch] < 0) histVar[ch] = 0; }
      }
      if (tem(reais, cur)) curLanc -= reais[cur];
      if (curLanc < 0) curLanc = 0;
      for (let m = 0; m < N_MESES; m++) {
        planM[m] = pl.compromissoMes(chaves[m], reais); planTotal += planM[m];
        varLanc[m] -= tem(reais, chaves[m]) ? reais[chaves[m]] : 0;
        if (varLanc[m] < 0) varLanc[m] = 0;
      }
    }

    // histórico de consumo: meses completos (último fechado primeiro)
    let hist = [], pesoH = [], histCh = [];
    for (let k = 1; k <= 12; k++) {
      const ch = somaMes(cur, -k);
      if (tem(histVar, ch) && pesoMes(ch) > 0) { hist.push(histVar[ch]); pesoH.push(pesoMes(ch)); histCh.push(ch); }
    }
    if (hist.length < 3) return { erro: 'Preciso de pelo menos 3 meses completos de consumo para projetar.' };
    const nHistMeses = hist.length, histIni = histCh[histCh.length - 1], histFim = histCh[0];
    const mm = modeloMesInteiro(hist, histCh, hist.length, pesoMes);
    // v0.69: o centro dos cenários é o consumo típico (o mesmo do Custo de vida e do Planejar %), e não a média
    // ponderada de 12 meses. Os erros do modelo dão só a dispersão: são centrados (tira-se o erro mediano),
    // senão a queda do gasto nos últimos meses virava um desconto a mais em todo cenário. Nenhum
    // cenário fica abaixo de 80% do menor mês já vivido.
    const tip = consumoTipico(dados, res, { semPlanejados: true });
    const centro = tip.n ? tip.valor : percentilPonderado(hist, pesoH, hist.length, 0.5);
    const piso = 0.8 * Math.min(...hist);
    let modeloOk = false, bt = null, faixaPadrao = false;
    if (mm) {
      modeloOk = true; bt = { mae: mm.maeM, maeIngenuo: mm.maeN, dentro: mm.dentro, n: mm.nE };
      const me = percentilPonderado(mm.erros, mm.pesos, mm.nE, 0.5);           // erro mediano: o cenário do meio fica no típico
      hist = mm.erros.map((e) => Math.max(piso, centro + e - me)); pesoH = mm.pesos.slice();
    } else {
      const md = percentilPonderado(hist, pesoH, hist.length, 0.5);
      hist = hist.map((h) => Math.max(piso, h - md + centro));
      // v0.86: poucos meses dão uma faixa estreita demais (3 meses parecidos = quase sem risco). Cada ponto da faixa
      // padrão pesa como um mês; os meses vividos ficam com o peso que tinham, na proporção nr / (nr + FAIXA_N0).
      const nr = hist.length;
      if (nr < FAIXA_N0) {
        const sw = pesoH.reduce((a, w) => a + w, 0);
        pesoH = pesoH.map((w) => w * nr / (nr + FAIXA_N0));
        FAIXA_Z.forEach((z) => { hist.push(Math.max(piso, centro * (1 + z * FAIXA_SIGMA))); pesoH.push(sw / (nr + FAIXA_N0)); });
        faixaPadrao = true;
      }
    }
    const nHist = hist.length, cumH = []; let somaPesoH = 0;
    for (let k = 0; k < nHist; k++) { somaPesoH += pesoH[k]; cumH.push(somaPesoH); }

    // renda (Painel mensal) e saldo inicial
    const pm = {}; res.painel.forEach((l) => { pm[l.mes] = l; });
    let ultimaRenda = 0, sobraCur = 0, arrastoProx = 0;
    if (pm[cur]) { ultimaRenda = pm[cur].renda; sobraCur = pm[cur].sobra; }
    const rendaM = zeros();
    for (let m = 0; m < N_MESES; m++) {
      const l = pm[chaves[m]];
      if (l) { if (l.renda > 0) ultimaRenda = l.renda; if (m === 0) arrastoProx = l.arrasto; }
      rendaM[m] = ultimaRenda;
    }
    // resto do mês atual: o que o Modelo do Ritmo ainda espera; sem ele, a curva típica
    const rc = res.ritmo && res.ritmo.meses && res.ritmo.meses[cur];
    let restanteCur, restModelo = false;
    if (rc && typeof rc.restantePrevisto === 'number') { restanteCur = r2(rc.restantePrevisto); restModelo = true; }  // a planilha guarda o resto previsto com 2 casas (bd_RestantePrevisto)
    else {
      const fr = +hoje.slice(8, 10) / new Date(Date.UTC(+cur.slice(0, 4), +cur.slice(5, 7), 0)).getUTCDate(), v = [];
      for (let k = 1; k <= 12; k++) {
        const ini = somaMes(cur, -k); if (ini < MES_INICIO_CURVA) break;
        const diasT = new Date(Date.UTC(+ini.slice(0, 4), +ini.slice(5, 7), 0)).getUTCDate(), diaEq = roundXL(fr * diasT);
        let resto = 0, td = false;
        for (let d = 1; d <= diasT; d++) { const c = ini + '-' + String(d).padStart(2, '0'); if (tem(varDia, c)) { td = true; if (d > diaEq) resto += varDia[c]; } }
        if (td) v.push(resto);
      }
      if (v.length >= 3) restanteCur = percentilOrd(ordenar(v), 0.5);
      else restanteCur = percentilPonderado(hist, pesoH, nHist, 0.5) * (1 - fr);
    }
    // arrasto: tudo o que a cascata empurrou para depois deste mês
    let arr = 0;
    (res.distribuicao || []).forEach((d) => { if (d.mes > cur && d.data && d.data.slice(0, 7) <= cur && d.tipo === 'Consumo') arr += d.valor; });
    if (arr > arrastoProx) arrastoProx = arr;
    const s0 = sobraCur - arrastoProx - restanteCur;

    // investimentos: o maior entre o lançado e o plano da aba Renda
    const inv = zeros(), invProj = new Array(N_MESES).fill(false);
    for (let m = 0; m < N_MESES; m++) {
      const p = renda.planoInvestimentoMes(chaves[m]);
      let planoInv;
      if (p) planoInv = p.plano + invRes[m];
      else { let pc = renda.pctSalarioVigente(chaves[m]).pct; if (pc < 0.25) pc = 0.25; planoInv = pc * rendaM[m] + invRes[m]; }
      if (invAp[m] > 0 && invAp[m] + invRes[m] >= planoInv) inv[m] = invAp[m] + invRes[m]; else { inv[m] = planoInv; invProj[m] = true; }
    }
    // caixinhas: lançadas + previstas pelo plano futuro
    const cx = zeros();
    for (let m = 0; m < N_MESES; m++) { cx[m] = cxLanc[m]; const pf = plano[chaves[m]]; if (pf && pf.cx > 0) cx[m] += r2(pf.cx); }

    // cenários
    const det = zeros(); let totPlano = 0;
    for (let m = 0; m < N_MESES; m++) { det[m] = rendaM[m] - inv[m] - cx[m] - assin[m] - parc[m]; if (cx[m] > 0) totPlano += cx[m]; }
    const rnd = (opts.rnd || criarRnd)();
    const faltaC = new Float64Array(N_CEN), minCs = new Float64Array(N_CEN), folgaC = new Float64Array(N_CEN), folMesC = new Float64Array(N_CEN);
    const sob = [], acu = [], carM = [];
    for (let m = 0; m < N_MESES; m++) { sob.push(new Float64Array(N_CEN)); acu.push(new Float64Array(N_CEN)); carM.push(new Float64Array(N_CEN)); }
    let nDef = 0;
    for (let c = 0; c < N_CEN; c++) {
      let acumulado = s0, carry = s0, falta = 0, minC = 0, fol = s0, folMes = 1e300;
      for (let m = 0; m < N_MESES; m++) {
        const u = rnd() * somaPesoH;
        let k = 0; while (k < nHist - 1) { if (u < cumH[k]) break; k++; }
        let consumo = hist[k]; if (varLanc[m] > consumo) consumo = varLanc[m];
        consumo = consumo + planM[m] + pagoCxFut[m] - estornoFut[m];
        sob[m][c] = det[m] - consumo; acumulado += sob[m][c]; acu[m][c] = acumulado;
        if (acumulado < fol) fol = acumulado; if (acumulado / (m + 1) < folMes) folMes = acumulado / (m + 1);
        const disp = carry + rendaM[m] - inv[m] - assin[m] - parc[m] - consumo;
        let cxReal;
        if (cx[m] <= 0) cxReal = cx[m]; else if (disp >= cx[m]) cxReal = cx[m]; else if (disp > 0) cxReal = disp; else cxReal = 0;
        falta += cx[m] - cxReal; carry = disp - cxReal; carM[m][c] = carry; if (carry < minC) minC = carry;
      }
      faltaC[c] = falta; minCs[c] = minC; folgaC[c] = fol; if (s0 < folMes) folMes = s0; folMesC[c] = folMes; if (minC < -0.5) nDef++;
    }
    const fS = ordenar(faltaC);
    const faltaP50 = percentilOrd(fS, 0.5), faltaP90 = percentilOrd(fS, 0.9);
    const pctPlano = totPlano > 0 ? 1 - faltaP50 / totPlano : 1, chanceDeficit = nDef / N_CEN;
    const piorCenario = percentilOrd(ordenar(minCs), 0.5);
    let piorMes = '', piorValor = 0;
    for (let m = 0; m < N_MESES; m++) { const md = percentilOrd(ordenar(carM[m]), 0.5); if (md < piorValor - 0.5) { piorValor = md; piorMes = nomeMesCurto(chaves[m]); } }

    // pode gastar a mais (P25 e mediana): busca binária do valor extra hoje que ainda deixa o percentil da folga >= 0
    const PCT_PODE = 0.25, restoTot = curLanc + restanteCur;
    const simularFolga = (hv, cw, nH, s0x, pp) => {
      const rn = criarRnd(), f = new Float64Array(N_CEN);
      for (let c = 0; c < N_CEN; c++) {
        let aC = s0x, fo = s0x;
        for (let m = 0; m < N_MESES; m++) {
          const u = rn() * cw[nH - 1]; let k = 0; while (k < nH - 1) { if (u < cw[k]) break; k++; }
          let consumo = hv[k]; if (varLanc[m] > consumo) consumo = varLanc[m];
          consumo = consumo + planM[m] + pagoCxFut[m] - estornoFut[m]; aC = aC + det[m] - consumo; if (aC < fo) fo = aC;
        }
        f[c] = fo;
      }
      return percentilOrd(ordenar(f), pp);
    };
    // v0.97 · um gasto lançado hoje muda a previsão do resto do mês (o Modelo do Ritmo espera um pouco menos depois de
    // um dia pesado). A busca agora conta o valor extra do mesmo jeito que um gasto de verdade: refaz a previsão do mês
    // com o extra no dia de hoje e usa só a diferença (o ponto de partida continua o do motor). Assim, lançar o valor
    // mostrado em "pode gastar" deixa o pode perto de zero, em vez de sobrar uma parte (pedido do Davi, 17/12).
    const Mo = typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Motor;
    const R = res.ritmo, kHoje = hoje, nDiasCur = rc ? rc.dias : 0, tHoje = +hoje.slice(8, 10);
    const restoSim = (x) => {
      if (!restModelo || !Mo || !R || !rc || !R.varRitmo) return null;
      try {
        const cons = Object.assign({}, R.varRitmo); cons[kHoje] = (cons[kHoje] || 0) + x;
        const tx = Mo.taxaRitmo(dados, res, hoje); tx[kHoje] = (tx[kHoje] || 0) + x;
        const disp = rc.marcos ? rc.marcos[rc.faseFim] : 0, regua = rc.linhaFase ? rc.linhaFase[tHoje] : -1;
        const pr = Mo.projetarFimDoMes(cons, tx, R.mesMin, disp, hoje, regua, false); if (!pr) return null;
        const m = Mo.modeloRitmoPrever(dados, cons, hoje, tHoje, pr.proj[pr.proj.length - 1]);
        let tot = 0; for (let d = 1; d <= nDiasCur; d++) { const k = cur + '-' + String(d).padStart(2, '0'); tot += cons[k] > 0 || cons[k] < 0 ? cons[k] : 0; }
        return Math.max(0, (m ? m.pFim : pr.proj[pr.proj.length - 1]) - tot);
      } catch (e) { return null; }
    };
    const rest0 = restoSim(0);
    const efeito = (x) => { if (rest0 === null || x <= 0) return x; const r = restoSim(x); return r === null ? x : x + (r - rest0); };
    const podeBusca = (pp, teto) => {
      if (teto < 1 || nHist < 1) return 0;
      let nH = nHist + 1; if (nH > 12) nH = 12;
      const hv = [restoTot], wv = [1], cw = [];
      for (let k = 1; k < nH; k++) { hv.push(hist[k - 1]); wv.push(pesoH[k - 1] * Math.pow(0.5, 1 / HIST_MEIA_VIDA)); }
      wv.forEach((w, i) => cw.push((i ? cw[i - 1] : 0) + w));
      const f0 = simularFolga(hv, cw, nH, s0, pp); if (f0 < 1) return 0;
      const ok = (x) => { const e = efeito(x); hv[0] = restoTot + e; return simularFolga(hv, cw, nH, s0 - e, pp) >= 0; };
      // o extra custa menos que ele mesmo quando a previsão do resto do mês cai: o teto da busca cresce na mesma medida
      let hi = Math.min(f0, teto), lo;
      if (rest0 !== null) { let k = 0; while (ok(hi) && k++ < 6) hi *= 1.6; }
      if (ok(hi)) lo = hi;
      else { lo = 0; for (let it = 0; it < 16; it++) { const meio = (lo + hi) / 2; if (ok(meio)) lo = meio; else hi = meio; } }
      return Math.floor(lo / 10) * 10;
    };
    let podeP25 = podeBusca(PCT_PODE, percentilOrd(ordenar(folgaC), PCT_PODE)), podeP50 = podeBusca(0.5, percentilOrd(ordenar(folgaC), 0.5)), podeMes = percentilOrd(ordenar(folMesC), PCT_PODE);
    podeP25 = Math.max(0, podeP25); podeP50 = Math.max(0, podeP50); podeMes = Math.max(0, podeMes);
    // tabela (percentis do saldo acumulado e da sobra)
    const tabela = [];
    for (let m = 0; m < N_MESES; m++) {
      const a = ordenar(acu[m]);
      const cenMes = hist.map((h) => det[m] - planM[m] - pagoCxFut[m] + estornoFut[m] - (varLanc[m] > h ? varLanc[m] : h));
      const sP = (p) => percentilPonderado(cenMes, pesoH, nHist, p);
      const consumoMes = det[m] - sP(0.5);
      tabela.push({ mes: nomeMesCurto(chaves[m]), chave: chaves[m], renda: rendaM[m], inv: inv[m], cx: cx[m], assin: assin[m], parc: parc[m],
        consumo: consumoMes, consumoLancado: r2(varBruto[m]), consumoPrevisto: r2(Math.max(0, consumoMes - pagoCxFut[m] - varBruto[m])), sobraP10: sP(0.1), sobraP50: sP(0.5), sobraP90: sP(0.9),
        acuP10: percentilOrd(a, 0.1), acuP50: percentilOrd(a, 0.5), acuP90: percentilOrd(a, 0.9) });
    }
    const fim = tabela[N_MESES - 1].mes;
    // texto do cartão (TextosResumo)
    let t1 = 'Caixinhas até ' + fim + ': ';
    if (Math.round(faltaP50) < 1 && faltaP50 < 1) t1 += 'o plano cabe inteiro (mediana)';
    else t1 += 'recebem ' + pct0(pctPlano) + ' do plano  ·  -' + rs0(faltaP50) + ' (mediana; até -' + rs0(faltaP90) + ')';
    let t2 = 'Faltar dinheiro em algum mês, mesmo sem caixinhas: ' + pct0(chanceDeficit);
    if (piorMes) t2 += '  ·  pior mês típico: ' + piorMes + ' ' + rs0(piorValor);
    else if (faltaP50 >= 1) t2 += '  ·  para cumprir: ' + rs0(faltaP50 / N_MESES) + '/mês a menos de consumo';
    else if (podeP25 >= 1) t2 += '  ·  pode gastar a mais hoje: ' + rs0(podeP25) + ' (mediana ' + rs0(podeP50) + ') ou ' + rs0(podeMes) + '/mês';
    const alerta = faltaP50 >= 1 || chanceDeficit >= 0.1;
    if (chanceDeficit >= 0.5) {
      t2 = t1.replace('Caixinhas até ', 'Plano das caixinhas até ');
      t1 = piorMes ? 'Falta dinheiro: ' + rs0(piorValor) + ' em ' + piorMes + ' (saldo típico)  ·  chance ' + pct0(chanceDeficit)
        : 'Falta dinheiro até ' + fim + ': pior saldo típico ' + rs0(piorCenario) + '  ·  chance ' + pct0(chanceDeficit);
    }
    return { podeP25, podeP50, podeMes, fim, texto1: t1, texto2: t2, alerta, faltaP50, faltaP90, pctPlano, chanceDeficit, piorMes, piorValor, piorCenario, totPlano,
      s0, sobraCur, arrastoProx, restanteCur, restModelo, planTotal, nHist: nHistMeses, histIni, histFim, modeloOk, faixaPadrao, bt, tabela,
      tipico: centro, tipicoMeses: tip.texto, consumoMediana: percentilPonderado(hist, pesoH, hist.length, 0.5),
      consumoMedia: (() => { const sw = pesoH.reduce((a, w) => a + w, 0); return sw > 0 ? hist.reduce((a, h, i) => a + h * pesoH[i], 0) / sw : 0; })() };
  }

  // PesoMesHist (ModuloProjecao): peso do mês completo no consumo típico (meia-vida de 3 meses; só desde set/26 e fora dos meses excluídos)
  function pesoMesHist(dados, cur) {
    const fora = ';' + String(dados.mesesForaModelo || '') + ';';
    return (ch) => (ch < MES_INICIO_HIST || ch >= cur || fora.includes(';' + ch + ';') ? 0 : Math.pow(0.5, Math.max(0, difMeses(ch, cur)) / HIST_MEIA_VIDA));
  }
  // ---------- Consumo típico (v0.69: uma definição só) ----------
  // Usado pelo Custo de vida (e por ele na Liberdade e na Saúde), pela Projeção de 12 meses e pelo Planejar %.
  // Consumo do dia a dia de cada mês fechado (sem parcelas, sem o que uma caixinha pagou, sem as linhas
  // geradas pelos planejados), na janela de premissas.cvMeses meses (1 a 12; padrão 6), desde set/26 e
  // fora dos "meses fora do modelo". O típico é a mediana ponderada pela idade (meia-vida de 3 meses):
  // um mês velho e caro pesa menos que os recentes, e um mês só não puxa o número.
  // opts.semPlanejados: tira de cada mês o que foi gasto com os planejados (a Projeção e o Planejar %
  // somam os planejados à parte). opts.janela: outra janela, em meses.
  function consumoTipico(dados, res, opts) {
    opts = opts || {};
    const cur = res.hoje.slice(0, 7);
    let jan = Math.trunc(+(opts.janela || (dados.premissas || {}).cvMeses) || 6);
    if (jan < 1 || jan > 12) jan = 6;
    const peso = pesoMesHist(dados, cur), sel = {};
    for (let k = 1; k <= jan; k++) { const ch = somaMes(cur, -k); if (ch < MES_INICIO_HIST) break; if (peso(ch) > 0) sel[ch] = { tot: 0, ess: 0, esc: 0, pend: 0, tem: false }; }
    res.base.g.forEach((b) => {
      if (!b.ok || !tem(sel, b.mes) || b.tipo !== 'Consumo' || b.parcela || b.pagoCx || b.status === 2) return;
      const m = sel[b.mes], p = normTxt(b.precisava);
      m.tot += b.valor; m.tem = true;
      if (p === 'sim') m.ess += b.valor; else if (p === 'nao') m.esc += b.valor; else m.pend += b.valor;
    });
    if (opts.semPlanejados) {
      const pl = criarPlan(dados);
      if (pl.itens.length) {
        const reais = pl.realizadoMeses(res.base, somaMes(cur, -jan), somaMes(cur, -1), true, true);   // só os reais: as linhas dos planejados (status 2) já ficaram fora
        Object.keys(sel).forEach((ch) => {
          if (!tem(reais, ch)) return;
          const m = sel[ch], v = reais[ch];
          m.tot = Math.max(0, m.tot - v); m.ess = Math.max(0, m.ess - v);   // como o Planejar % fazia: o planejado sai também do essencial
        });
      }
    }
    const meses = Object.keys(sel).filter((ch) => sel[ch].tem).sort().map((ch) => ({ mes: ch, valor: sel[ch].tot, ess: sel[ch].ess, esc: sel[ch].esc, pend: sel[ch].pend, peso: peso(ch) }));
    const n = meses.length, vals = meses.map((m) => m.valor), pesos = meses.map((m) => m.peso);
    const sw = pesos.reduce((s, w) => s + w, 0);
    const media = n && sw > 0 ? meses.reduce((s, m) => s + m.valor * m.peso, 0) / sw : 0;
    const valor = n ? percentilPonderado(vals, pesos, n, 0.5) : 0;
    let essencial = n ? percentilPonderado(meses.map((m) => m.ess), pesos, n, 0.5) : 0;
    if (essencial > valor) essencial = valor;
    // partes do típico (essencial, escolha, sem classificar) na proporção média ponderada dos meses
    const tw = meses.reduce((s, m) => s + (m.ess + m.esc + m.pend) * m.peso, 0);
    const fr = (k) => (tw > 0 ? meses.reduce((s, m) => s + m[k] * m.peso, 0) / tw : 0);
    const partes = tw > 0 ? { ess: valor * fr('ess'), esc: valor * fr('esc'), pend: valor * fr('pend') } : { ess: 0, esc: 0, pend: valor };
    return { valor, media, essencial, partes, meses, n, janela: jan, ini: n ? meses[0].mes : '', fim: n ? meses[n - 1].mes : '',
      min: n ? Math.min(...vals) : 0, max: n ? Math.max(...vals) : 0, texto: textoMeses(meses) };
  }
  // "jun/26 a nov/26" (meses seguidos) ou "jun/26, ago/26 e set/26": para os rótulos das telas
  function textoMeses(meses) {
    const ks = (meses || []).map((m) => (typeof m === 'string' ? m : m.mes));
    if (!ks.length) return '';
    if (ks.length === 1) return nomeMesCurto(ks[0]);
    if (ks.every((k, i) => i === 0 || difMeses(ks[i - 1], k) === 1)) return nomeMesCurto(ks[0]) + ' a ' + nomeMesCurto(ks[ks.length - 1]);
    const t = ks.map(nomeMesCurto);
    return t.slice(0, -1).join(', ') + ' e ' + t[t.length - 1];
  }

  const api = { calcular, criarRnd, percentilOrd, percentilPonderado, criarPlan, pesoMesHist, consumoTipico, textoMeses };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Projecao = api;
})(typeof window !== 'undefined' ? window : globalThis);
