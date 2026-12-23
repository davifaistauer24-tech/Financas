// Aporte pelo Diagrama do Cerrado (porte de ModuloCarteira.CalcularAporte + AportarTicker + SincronizarAportesGastos).
// Lógica pura sobre dados.carteira (ativos, classes, cfg, cambio), dados.carteiraPlano, carteiraRemessas e carteiraCompras.
(function (root) {
  'use strict';
  const CUSTO_PADRAO = 0.022, DESC_APORTES = 'Carteira: aportes', MES_INICIO = '2026-11';
  const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
  // v1.04 · quantidade fracionária com até 8 casas (BTC vai até o satoshi; cotas lá fora também passam de 4 casas)
  const q8 = (x) => Math.round((+x || 0) * 1e8) / 1e8;
  const nfQ = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 8, useGrouping: false });
  const fmtQtd = (x) => nfQ.format(q8(x));
  const eqi = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

  const Mt = () => (typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Motor);
  // nome do aporte: "Aporte aaaa-mm-dd", e "Aporte aaaa-mm-dd (2)" para o segundo do mesmo dia (v1.15)
  const RX_AP = /^Aporte \d{4}-\d{2}-\d{2}( \(\d+\))?$/;
  const ordemAp = (a, b) => { const n = (x) => { const m = / \((\d+)\)$/.exec(x); return m ? +m[1] : 1; }; const da = a.slice(7, 17), db = b.slice(7, 17); return da < db ? -1 : da > db ? 1 : n(a) - n(b); };
  function ehExterior(C, a) { const m = C.exterior || {}; if (m[a.ticker] !== undefined) return !!m[a.ticker]; if (/btc|eth|cripto/i.test(a.ticker + ' ' + a.classe)) return false; if (a.moeda) return a.moeda !== 'BRL'; if (/internacion|reit/i.test(a.classe)) return true; return /^[A-Z]{2,5}(\.L)?$/.test(String(a.ticker).trim()) && (a.valorManual === '' || a.valorManual === undefined); }
  function custoRemessa(dados) {
    const R = dados.carteiraRemessas || [];
    for (let k = R.length - 1; k >= 0; k--) if (isFinite(R[k].custoPct) && R[k].custoPct !== null && R[k].custoPct !== '') return Math.max(0, Math.min(0.2, +R[k].custoPct));
    return CUSTO_PADRAO;
  }
  const taxaUSD = (C) => (C.cambio && C.cambio.USD) || 0;

  function encherClasse(classe, aP, n, cls, ativo, valor, nota, ideal, aloc) {
    let somaV = 0, nMin = 1e30;
    for (let i = 0; i < n; i++) if (ativo[i] && eqi(cls[i], classe)) { somaV += valor[i]; if (nota[i] < nMin) nMin = nota[i]; }
    if (nMin >= 1e30) return;
    let lo = 0, hi = (aP + somaV) / nMin + 1;
    for (let it = 0; it < 100; it++) {
      const nivel = (lo + hi) / 2; let s = 0;
      for (let i = 0; i < n; i++) if (ativo[i] && eqi(cls[i], classe)) { const x = nivel * nota[i] - valor[i]; if (x > 0) s += x; }
      if (s > aP) hi = nivel; else lo = nivel;
    }
    let s = 0;
    for (let i = 0; i < n; i++) if (ativo[i] && eqi(cls[i], classe)) { ideal[i] = lo * nota[i]; const x = ideal[i] - valor[i]; if (x > 0) { aloc[i] = x; s += x; } }
    if (s > 0 && aP > 0) for (let i = 0; i < n; i++) if (ativo[i] && aloc[i] > 0 && eqi(cls[i], classe)) aloc[i] = aloc[i] * aP / s;
  }

  // p: {aporte, minimo, rendBR, rendUS, minRem, minBTC, folga}; devolve {erro} | {linhas, nAtivos, sobra, extValor, extEnviar, semRemessa, envio, semAtivo, semPreco}
  // v1.11 · folga (R$): sai do aporte antes de distribuir, para a compra no Brasil e lá fora não passar do transferido se a
  // cotação subir. O BTC compra valor quebrado bem perto do previsto, então fica fora: ele leva o que levaria sem folga.
  function calcular(dados, p) {
    const folga = Math.max(0, +p.folga || 0);
    if (!(folga > 0)) return calcular0(dados, p);
    const rF = calcular0(dados, { ...p, folga: 0 }); if (rF.erro) return rF;
    const rR = calcular0(dados, { ...p, aporte: Math.max(0, (+p.aporte || 0) - folga), folga: 0 }); if (rR.erro) return rF;
    const btc = (l) => /btc/i.test(l.ticker) && !l.exterior, cheio = {}; rF.linhas.forEach((l) => { cheio[l.ticker] = l; });
    const linhas = rR.linhas.map((l) => (btc(l) && cheio[l.ticker] ? cheio[l.ticker] : l));
    rF.linhas.forEach((l) => { if (btc(l) && !linhas.some((x) => x.ticker === l.ticker)) linhas.push(l); });
    const somaBR = (L) => L.filter((l) => !l.exterior).reduce((a, l) => a + l.aporte, 0);
    const folgaBR = r2(Math.max(0, somaBR(rF.linhas) - somaBR(linhas)));
    const folgaExt = r2(Math.max(0, (rF.extEnviar || 0) - (rR.extEnviar || 0)));
    return { ...rR, linhas, nAtivos: linhas.length, folga, folgaBR, folgaExt };
  }
  function calcular0(dados, p) {
    const C = dados.carteira; if (!C || !(C.ativos || []).length) return { erro: 'Sem carteira importada.' };
    const mx = Math.max, mn = Math.min;
    let aporte = mx(0, +p.aporte || 0); const minimo = +p.minimo || 0, rendBR = mx(0, +p.rendBR || 0), rendUS = mx(0, +p.rendUS || 0), minRem = +p.minRem || 0, minBTC = +p.minBTC || 0;
    let rendUSv = 0;
    if (rendUS > 0) { rendUSv = rendUS * taxaUSD(C); if (rendUSv <= 0) return { erro: 'Sem a cotação do dólar para converter os rendimentos em US$.' }; }
    if (aporte <= 0 && rendBR + rendUSv <= 0) return { erro: 'Digite o valor do aporte (ou os rendimentos parados).' };
    const meta = {}, fracao = {}, atualCl = {};
    (C.classes || []).forEach((c) => { const k = String(c.classe).trim().toLowerCase(); if (k) { meta[k] = +c.meta || 0; fracao[k] = c.fracao !== false; atualCl[k] = 0; } });
    const A = C.ativos, n = A.length, custoRem = custoRemessa(dados);
    const cls = [], tk = [], valor = [], nota = [], preco = [], ideal = new Array(n).fill(0), aloc = new Array(n).fill(0), inteiro = [], qtd = new Array(n).fill(0), ativo = [], ext = [], btc = [], extFixo = new Array(n).fill(0), idealExt = new Array(n).fill(0);
    let total = 0; const semPreco = [], temAt = {};
    for (let i = 0; i < n; i++) {
      const a = A[i]; cls[i] = String(a.classe || '').trim(); tk[i] = String(a.ticker || '').trim(); valor[i] = +a.valor || 0; nota[i] = +a.nota || 0;
      const q = +a.qtd || 0, manual = a.valorManual !== '' && a.valorManual !== undefined && a.valorManual !== null; preco[i] = !manual && q > 0 ? valor[i] / q : 0;
      ativo[i] = false; inteiro[i] = false; ext[i] = false; btc[i] = false;
      if (tk[i]) {
        ext[i] = ehExterior(C, a); btc[i] = /btc/i.test(tk[i]); total += valor[i];
        const k = cls[i].toLowerCase(); if (k in atualCl) atualCl[k] += valor[i];
        if (nota[i] > 0 && k in meta && meta[k] > 0) { ativo[i] = true; if (!valor[i]) semPreco.push(tk[i]); inteiro[i] = preco[i] > 0 && !fracao[k]; }
      }
    }
    const ativoBase = ativo.slice();
    let aporteValor = aporte + rendBR + rendUSv, semRemessa = false, envio = 0, somaBR = 0, somaExt = 0;
    for (let PASSO = 1; PASSO <= 2; PASSO++) {
      for (let iterC = 1; iterC <= 12; iterC++) {
        for (let i = 0; i < n; i++) ativo[i] = ativoBase[i];
        let mudou;
        do {
          Object.keys(temAt).forEach((k) => delete temAt[k]);
          for (let i = 0; i < n; i++) if (ativo[i]) temAt[cls[i].toLowerCase()] = true;
          let somaGap = 0, somaMeta = 0; const apCl = {};
          Object.keys(temAt).forEach((k) => { apCl[k] = mx(0, meta[k] * (total + aporteValor) - atualCl[k]); somaGap += apCl[k]; somaMeta += meta[k]; });
          if (somaMeta <= 0) return { erro: 'Nenhum ativo com nota > 0 numa classe com meta > 0.' };
          Object.keys(temAt).forEach((k) => { apCl[k] = (somaGap >= aporteValor && somaGap > 0) ? aporteValor * apCl[k] / somaGap : apCl[k] + (aporteValor - somaGap) * meta[k] / somaMeta; });
          for (let i = 0; i < n; i++) { aloc[i] = 0; ideal[i] = 0; }
          Object.keys(temAt).forEach((k) => encherClasse(k, apCl[k], n, cls, ativo, valor, nota, ideal, aloc));
          let nAt = 0; for (let i = 0; i < n; i++) if (ativo[i] && aloc[i] > 0) nAt++;
          mudou = false; let kk = -1;
          for (let i = 0; i < n; i++) if (nAt > 1 && ativo[i] && aloc[i] > 0 && aloc[i] < (btc[i] ? mx(minimo, minBTC) : minimo)) { if (kk < 0 || aloc[i] < aloc[kk]) kk = i; }
          if (kk >= 0) { ativo[kk] = false; mudou = true; }
        } while (mudou);
        somaBR = 0; somaExt = 0;
        for (let i = 0; i < n; i++) if (ativo[i] && aloc[i] > 0) { if (ext[i]) somaExt += aloc[i]; else somaBR += aloc[i]; }
        const custoBRL = mx(0, somaBR - rendBR) + mx(0, somaExt - rendUSv) / (1 - custoRem);
        if (Math.abs(custoBRL - aporte) < 0.01) break;
        aporteValor += (aporte - custoBRL) * (1 - custoRem); if (aporteValor < 0) aporteValor = 0;
      }
      if (PASSO === 2) break;
      envio = mx(0, somaExt - rendUSv) / (1 - custoRem);
      if (minRem <= 0 || envio < 0.5 || envio >= minRem) break;
      semRemessa = true; let temBR = false;
      for (let i = 0; i < n; i++) {
        if (ext[i]) { if (ativo[i] && aloc[i] > 0 && somaExt > 0) { extFixo[i] = aloc[i] * mn(1, rendUSv / somaExt); idealExt[i] = ideal[i]; } ativoBase[i] = false; }
        else if (ativoBase[i]) temBR = true;
      }
      if (!temBR) break;
      aporteValor = aporte + rendBR;
    }
    if (semRemessa) for (let i = 0; i < n; i++) if (ext[i]) { aloc[i] = extFixo[i]; ativo[i] = extFixo[i] >= 0.005; if (ativo[i]) ideal[i] = idealExt[i]; }
    let resto = 0;
    for (let i = 0; i < n; i++) if (ativo[i] && inteiro[i]) { qtd[i] = Math.floor(aloc[i] / preco[i] + 0.000001); resto += aloc[i] - qtd[i] * preco[i]; aloc[i] = qtd[i] * preco[i]; }
    for (;;) {
      let melhor = -1, maiorFalta = -1e30;
      for (let i = 0; i < n; i++) if (ativo[i] && inteiro[i] && preco[i] <= resto + 0.005) { const f = ideal[i] - valor[i] - aloc[i]; if (f > maiorFalta) { maiorFalta = f; melhor = i; } }
      if (melhor < 0) break;
      qtd[melhor]++; aloc[melhor] += preco[melhor]; resto -= preco[melhor];
    }
    let somaIdeal = 0; const ajustavel = (i) => ativo[i] && !inteiro[i] && aloc[i] > 0 && !(semRemessa && ext[i]);
    for (let i = 0; i < n; i++) if (ajustavel(i)) somaIdeal += aloc[i];
    if (resto > 0.005 && somaIdeal > 0) { for (let i = 0; i < n; i++) if (ajustavel(i)) aloc[i] += ext[i] ? resto * aloc[i] / somaIdeal * (1 - custoRem) : resto * aloc[i] / somaIdeal; resto = 0; }
    const sobra = mx(0, resto); let nAtivos = 0, extValor = 0; const linhas = [];
    for (let i = 0; i < n; i++) {
      if (ativo[i] && aloc[i] >= 0.005) {
        const l = { ticker: tk[i], classe: cls[i], aporte: r2(aloc[i]), exterior: ext[i], inteiro: inteiro[i], preco: preco[i] };
        if (inteiro[i]) { l.qtd = qtd[i]; l.comprar = qtd[i] + (qtd[i] === 1 ? ' unidade' : ' unidades'); }
        else if (preco[i] > 0) { l.qtd = q8(aloc[i] / preco[i]); l.comprar = fmtQtd(l.qtd); } else l.comprar = 'em R$';
        linhas.push(l); nAtivos++; if (ext[i]) extValor += r2(aloc[i]);
      }
    }
    const extEnviar = extValor > rendUSv + 0.005 && !semRemessa ? (extValor - rendUSv) / (1 - custoRem) : 0;
    const semAtivo = Object.keys(meta).filter((k) => meta[k] > 0 && !Object.keys(atualCl).some(() => false) && !A.some((a, i) => ativoBase[i] && String(a.classe).trim().toLowerCase() === k) && !A.some((a, i) => ativo[i] && cls[i].toLowerCase() === k));
    return { linhas, nAtivos, sobra: r2(sobra), extValor, extEnviar: r2(extEnviar), semRemessa, envio, semAtivo, semPreco, custoRem };
  }

  // grava o plano (para os botões "Aportar") e devolve o nome
  function guardarPlano(dados, res, p, hoje) {
    // v1.12 · recalcular um plano do mesmo mês continua o mesmo aporte (as transferências, remessas e compras já feitas ficam
    // ligadas a ele; antes, recalcular em outro dia criava "Aporte <hoje>" e o dinheiro já transferido contava duas vezes).
    // Plano de outro mês: o antigo vale como descartado (a sobra dele não conta como saída da conta).
    const P0 = dados.carteiraPlano, mesmoMes = P0 && RX_AP.test(P0.nome || '') && P0.nome.slice(7, 14) === hoje.slice(0, 7);
    // v1.15 · segundo aporte no mesmo dia, depois de terminar o primeiro: nome próprio ("Aporte 2026-12-22 (2)"). Com o mesmo
    // nome, a transferência do primeiro contava para o segundo (passo 3 com ✓ sem mandar nada) e a sobra do primeiro sumia.
    const usado = (n) => ['carteiraCompras', 'carteiraTransferencias', 'carteiraRemessas'].some((k) => (dados[k] || []).some((x) => x && x.aporte === n)) || (dados.carteiraRendimentos || []).some((r) => r.aporte === n && !r.descartado && +r.aporteValor > 0);
    let nome = mesmoMes ? P0.nome : 'Aporte ' + hoje;
    if (!mesmoMes && usado(nome)) { let i = 2; while (usado('Aporte ' + hoje + ' (' + i + ')')) i++; nome = 'Aporte ' + hoje + ' (' + i + ')'; }
    if (P0 && P0.nome !== nome) (dados.carteiraRendimentos || []).forEach((r) => { if (r.aporte === P0.nome) r.descartado = true; });
    // GravarRendimentosPlano: rendimentos usados por este plano (substitui se já tinha)
    dados.carteiraRendimentos = (dados.carteiraRendimentos || []).filter((r) => r.aporte !== nome);
    // v1.09 · guarda também quanto sai do bolso (aporteValor): quando o aporte termina, o que sobrar disso ficou na corretora
    if ((+p.rendBR || 0) || (+p.rendUS || 0) || (+p.aporte || 0)) dados.carteiraRendimentos.push({ aporte: nome, rendBR: +p.rendBR || 0, rendUS: +p.rendUS || 0, aporteValor: +p.aporte || 0 });
    // v1.04 · recalcular não perde o que já foi digitado (rascunho de ordem ainda não executada)
    const ras = {}; ((dados.carteiraPlano && dados.carteiraPlano.linhas) || []).forEach((l) => { if (!l.feito && l.rascunho) ras[String(l.ticker).toLowerCase()] = l; });
    dados.carteiraPlano = { nome, criado: hoje, linhas: res.linhas.map((l) => { const o = ras[String(l.ticker).toLowerCase()]; const x = o ? { ...l, feito: false, rascunho: o.rascunho, rascunhoEm: o.rascunhoEm } : { ...l, feito: false }; x.aporte0 = l.aporte; if (l.qtd !== undefined) { x.qtd0 = l.qtd; x.comprar0 = l.comprar; } return x; }), rendBR: +p.rendBR || 0, rendUS: +p.rendUS || 0, extValor: res.extValor, extEnviar: res.extEnviar, sobra: res.sobra, semRemessa: res.semRemessa, folga: Math.max(0, +p.folga || 0), folgaBR: res.folgaBR || 0, folgaExt: res.folgaExt || 0 };
    return nome;
  }
  function pendentes(dados) { const P = dados.carteiraPlano; return P ? P.linhas.filter((l) => !l.feito).length : 0; }
  // v1.09 · descartado não conta sobra na corretora (o dinheiro que não virou compra pode nem ter saído da conta)
  function limparPlano(dados) { const P = dados.carteiraPlano; if (P) (dados.carteiraRendimentos || []).forEach((r) => { if (r.aporte === P.nome) r.descartado = true; }); dados.carteiraPlano = null; }

  // compra de um ticker do plano: qtd (ou em R$) → Carteira_Compras + valor/qtd do ativo
  function aportar(dados, ticker, qtd, valor, hoje) {
    const P = dados.carteiraPlano, C = dados.carteira; if (!P || !C) return 'Sem aporte em andamento.';
    const l = P.linhas.find((x) => eqi(x.ticker, ticker)); if (!l) return 'Ticker fora do plano.';
    if (l.feito) return ticker + ' já foi aportado neste aporte.';
    if (!(valor > 0)) return 'Valor inválido.';
    const a = C.ativos.find((x) => eqi(x.ticker, ticker)); if (!a) return 'Ticker não está na carteira.';
    a.qtd = q8((+a.qtd || 0) + (qtd || 0)); a.valor = (+a.valor || 0) + valor;
    C.valor = C.ativos.reduce((s, x) => s + (+x.valor || 0), 0); C.em = hoje;
    (dados.carteiraCompras = dados.carteiraCompras || []).push({ data: hoje, classe: a.classe, ticker: a.ticker, qtd: q8(qtd), valor: r2(valor), aporte: P.nome, exterior: ehExterior(C, a) });
    l.feito = true; l.valorFeito = r2(valor); if (qtd > 0) l.qtdFeita = q8(qtd);
    return '';
  }

  // ---------- v1.05 · dinheiro na corretora (Brasil) ----------
  // Transferências da conta corrente para a corretora: dados.carteiraTransferencias [{data, valor, aporte}].
  // Num aporte com transferência, o que sai da conta é a transferência (no dia dela); as compras gastam primeiro o
  // rendimento parado e depois o dinheiro transferido. Sem transferência, segue como antes: compras menos o rendimento.
  function rendPorPlano(dados) {
    const rend = {}; (dados.carteiraRendimentos || []).forEach((r) => { if (r.aporte) rend[r.aporte] = (rend[r.aporte] || 0) + (+r.rendBR || 0); });
    if (dados.carteiraPlano && dados.carteiraPlano.rendBR) rend[dados.carteiraPlano.nome] = Math.max(rend[dados.carteiraPlano.nome] || 0, dados.carteiraPlano.rendBR);
    return rend;
  }
  const porData = (a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0);
  // v1.15 · compra no exterior mesmo depois que o ativo saiu da carteira (vendido e tirado): a compra guarda exterior, e as
  // antigas sem esse campo usam o ticker e a classe dela. Antes, sem o ativo, a compra contava como saída da conta no Brasil.
  function compraExterior(C, c) {
    const a = C.ativos.find((x) => eqi(x.ticker, c.ticker));
    if (a) return ehExterior(C, a);
    if (c.exterior !== undefined) return !!c.exterior;
    return ehExterior(C, { ticker: String(c.ticker || ''), classe: String(c.classe || '') });
  }
  function comprasBR(dados) {
    const C = dados.carteira; if (!C) return [];
    return (dados.carteiraCompras || []).filter((c) => !compraExterior(C, c));
  }
  // o que saiu da conta corrente para a carteira no Brasil: [{data, mes, v, rot}] (rot = ticker ou "Na corretora (ainda não comprado)")
  function saidasBR(dados) {
    const rend = rendPorPlano(dados), T = {}, out = [];
    (dados.carteiraTransferencias || []).forEach((t) => { if (+t.valor > 0) (T[t.aporte || ''] = T[t.aporte || ''] || []).push({ data: t.data, rest: +t.valor }); });
    Object.keys(T).forEach((k) => T[k].sort(porData));
    const r = { ...rend }, push = (data, v, rot) => { out.push({ data, mes: String(data || '').slice(0, 7), v, rot }); };
    comprasBR(dados).slice().sort(porData).forEach((c) => {
      let v = +c.valor || 0; if (!v) return;
      if (v > 0 && r[c.aporte] > 0) { const u = Math.min(v, r[c.aporte]); v -= u; r[c.aporte] -= u; }
      const tq = T[c.aporte];
      if (tq) for (const t of tq) { if (v <= 0.004) break; if (t.rest > 0.004) { const u = Math.min(v, t.rest); push(t.data, u, c.ticker); t.rest -= u; v -= u; } }
      // v1.11 · da conta saiu o maior entre o transferido e as compras (menos o rendimento): com tudo lançado em Transferi vale o
      // transferido; uma transferência parcial (ex.: só o que faltou) não apaga as compras já feitas
      push(c.data, v, c.ticker);
    });
    // v1.11 · o que foi transferido e não bate com as compras registradas: num aporte em andamento é o que ainda vai ser comprado
    // ("Na corretora", que o Fluxo abre em Investir previsto). Num aporte terminado não é sobra: as compras lançadas usam a cotação
    // do Calcular e custaram mais de verdade, então a diferença se reparte pelos ativos comprados nesse aporte. Transferência de um
    // aporte descartado, sem compras, vai para o aporte anterior com compras.
    const P = dados.carteiraPlano, nomes = [...new Set(comprasBR(dados).map((c) => c.aporte).filter(Boolean))].sort();
    const reparte = (k, data, v, rotSem) => {
      let alvo = k; if (!comprasBR(dados).some((c) => c.aporte === alvo)) alvo = nomes.filter((n) => n <= k).pop() || '';
      const CB = comprasBR(dados).filter((c) => c.aporte === alvo && +c.valor > 0), tot = CB.reduce((a, c) => a + (+c.valor || 0), 0);
      if (!(tot > 0)) { push(data, v, rotSem); return; }
      const por = {}; CB.forEach((c) => { por[c.ticker] = (por[c.ticker] || 0) + (+c.valor || 0); });
      Object.keys(por).forEach((tk) => push(data, v * por[tk] / tot, tk));
    };
    Object.keys(T).forEach((k) => T[k].forEach((t) => { if (t.rest > 0.004) { if (P && P.nome === k) push(t.data, t.rest, 'Na corretora (ainda não comprado)'); else reparte(k, t.data, t.rest, 'Na corretora (ainda não comprado)'); } }));
    // v1.09 · aporte terminado sem transferência registrada: o que ele pôs do bolso (aporteValor) e não virou compra nem remessa
    // também saiu da conta; v1.11: reparte pelos ativos desse aporte, sem mostrar como sobra na corretora
    sobrasDeAporte(dados).forEach((x) => reparte(x.aporte, x.data, x.v, 'Na corretora (sobra do aporte)'));
    return out;
  }
  function sobrasDeAporte(dados) {
    const P = dados.carteiraPlano, R = dados.carteiraRendimentos || [], cfg = (dados.carteira && dados.carteira.cfg) || {}, out = [];
    const comT = new Set((dados.carteiraTransferencias || []).map((t) => t.aporte));
    const nomes = [...new Set((dados.carteiraCompras || []).map((c) => c.aporte).filter((n) => RX_AP.test(n || '')))].sort(ordemAp), ultimo = nomes[nomes.length - 1];
    nomes.forEach((k) => {
      if ((P && P.nome === k) || comT.has(k)) return;                       // em andamento, ou com transferência: já está nas contas
      const e = R.find((x) => x.aporte === k), CB = comprasBR(dados).filter((c) => c.aporte === k), rend = rendPorPlano(dados)[k] || 0;
      const comprasK = (dados.carteiraCompras || []).filter((c) => c.aporte === k); if (!comprasK.length) return;
      // aporte antigo sem aporteValor guardado: só o mais recente, com o valor do Calcular (cfg), e só se a sobra for pequena
      let valor = e && +e.aporteValor > 0 ? +e.aporteValor : 0, legado = false;
      if (!valor && k === ultimo && +cfg.aporte > 0) { valor = +cfg.aporte; legado = true; }
      if (!valor || (e && e.descartado)) return;
      const br = Math.max(0, CB.reduce((a, c) => a + (+c.valor || 0), 0) - rend), rem = (dados.carteiraRemessas || []).filter((x) => x.aporte === k).reduce((a, x) => a + (+x.enviado || 0), 0);
      const sobra = r2(valor - br - rem);
      if (!(sobra > 0.004) || (legado && sobra > valor * 0.02)) return;
      out.push({ aporte: k, data: comprasK.map((c) => c.data).sort().pop(), v: sobra });
    });
    return out;
  }
  // saldo estimado na corretora (R$) do aporte mais recente: rendimento parado + transferido − comprado no Brasil
  function saldoCorretora(dados) {
    const nomes = new Set(); if (dados.carteiraPlano) nomes.add(dados.carteiraPlano.nome);
    (dados.carteiraTransferencias || []).forEach((t) => t.aporte && nomes.add(t.aporte));
    (dados.carteiraCompras || []).forEach((c) => c.aporte && /^Aporte /.test(c.aporte) && nomes.add(c.aporte));
    const k = dados.carteiraPlano ? dados.carteiraPlano.nome : [...nomes].sort().pop();
    if (!k) return { valor: 0, plano: '', rend: 0, transferido: 0, comprado: 0 };
    const rend = rendPorPlano(dados)[k] || 0;
    const transferido = (dados.carteiraTransferencias || []).filter((t) => t.aporte === k).reduce((s, t) => s + (+t.valor || 0), 0);
    const comprado = comprasBR(dados).filter((c) => c.aporte === k).reduce((s, c) => s + (+c.valor || 0), 0);
    const sobra = r2(sobrasDeAporte(dados).filter((x) => x.aporte === k).reduce((a, x) => a + x.v, 0));   // v1.09
    return { valor: r2(Math.max(0, rend + transferido - comprado) + sobra), plano: k, rend: r2(rend), transferido: r2(transferido), comprado: r2(comprado), sobra };
  }
  // quanto ainda falta transferir para comprar o que está pendente no Brasil
  function faltaTransferir(dados) {
    const P = dados.carteiraPlano, C = dados.carteira; if (!P || !C) return 0;
    // v1.10 · a folga vai junto na transferência: fica na corretora para cobrir a cotação que subir
    const T = transferirPorCorretora(dados); return T ? r2(T.br.falta + T.cripto.falta) : 0;
  }
  // v1.11 · passo Transferir: quanto mandar para cada corretora neste aporte. Brasil = ações e FIIs do plano + folga − o que já
  // estava parado lá; Cripto = BTC; Exterior = a remessa (com a parte da folga de lá). Conta o plano inteiro, comprado ou não,
  // menos o que você já transferiu para este aporte.
  function transferirPorCorretora(dados) {
    const P = dados.carteiraPlano; if (!P) return null;
    const btc = (l) => /btc/i.test(l.ticker) && !l.exterior, soma = (f) => P.linhas.filter(f).reduce((s, l) => s + (+l.aporte || 0), 0);
    const tr = (cor) => (dados.carteiraTransferencias || []).filter((t) => t.aporte === P.nome && (t.corretora || 'br') === cor).reduce((s, t) => s + (+t.valor || 0), 0);
    const rem = (dados.carteiraRemessas || []).filter((x) => x.aporte === P.nome).reduce((s, x) => s + (+x.enviado || 0), 0);
    const folgaBR = P.folgaBR !== undefined ? +P.folgaBR || 0 : +P.folga || 0;
    const nBR = r2(Math.max(0, soma((l) => !l.exterior && !btc(l)) + folgaBR - (+P.rendBR || 0))), nCr = r2(soma(btc)), nEx = r2((+P.extEnviar || 0) + (+P.folgaExt || 0));
    const item = (precisa, feito) => ({ precisa, feito: r2(feito), falta: r2(Math.max(0, precisa - feito)) });
    const o = { br: item(nBR, tr('br')), cripto: item(nCr, tr('cripto')), exterior: item(nEx, rem) };
    o.total = r2(nBR + nCr + nEx); o.feito = r2(o.br.feito + o.cripto.feito + o.exterior.feito); return o;
  }
  function registrarTransferencia(dados, valor, data, corretora, hoje) {
    if (!(valor > 0)) return 'Valor inválido.';
    if (!Mt().dataValida(data)) return 'Confira a data: o ano tem quatro números, como 2026.';   // v1.21 · 0026 passava
    if (hoje && data > hoje) return 'A transferência não pode ser depois de hoje.';
    // v1.10 · sem aporte em andamento, vai para o último aporte com compras (ex.: o que faltou porque a cotação subiu)
    const P = dados.carteiraPlano, nomes = [...new Set((dados.carteiraCompras || []).map((c) => c.aporte).filter((n) => RX_AP.test(n || '')))].sort(ordemAp);
    const k = P ? P.nome : nomes[nomes.length - 1]; if (!k) return 'Nenhum aporte para ligar a transferência.';
    const t = { data, valor: r2(valor), aporte: k }; if (corretora === 'cripto') t.corretora = 'cripto';
    (dados.carteiraTransferencias = dados.carteiraTransferencias || []).push(t);
    return '';
  }
  function apagarTransferencia(dados, i) {
    const L = dados.carteiraTransferencias || []; if (!L[i]) return 'Transferência não encontrada.';
    L.splice(i, 1); return '';
  }

  // linha "Carteira: aportes" (Investimento) por mês: o que saiu da conta para o Brasil (transferências, ou compras menos
  // o rendimento parado quando o aporte não tem transferência) + remessas enviadas
  function sincronizarGastos(dados) {
    const tot = {}, ult = {}, C = dados.carteira; if (!C) return;
    saidasBR(dados).forEach((e) => { if (e.mes < MES_INICIO) return; tot[e.mes] = (tot[e.mes] || 0) + e.v; if ((ult[e.mes] || '') < e.data) ult[e.mes] = e.data; });
    (dados.carteiraRemessas || []).forEach((r) => { const mes = (r.data || '').slice(0, 7); const v = +r.enviado || 0; if (mes < MES_INICIO || !v) return; tot[mes] = (tot[mes] || 0) + v; if ((ult[mes] || '') < r.data) ult[mes] = r.data; });
    const G = dados.gastos, linhas = {}, extras = [];   // v1.23 · extras: a mesma linha criada em cada aparelho antes de juntar; contava em dobro
    G.forEach((g, i) => { if (eqi(g.desc, DESC_APORTES) && eqi(g.forma, 'Investimento')) { const m = (g.data || '').slice(0, 7); if (m >= MES_INICIO) { if (m in linhas) extras.push(i); else linhas[m] = i; } } });
    Object.keys(tot).forEach((m) => { const v = r2(tot[m]); if (m in linhas) { if (v > 0.004 && Math.abs(+G[linhas[m]].valor - v) > 0.004) G[linhas[m]].valor = v; } else if (v > 0.004) G.push({ data: ult[m], desc: DESC_APORTES, valor: v, precisava: '', forma: 'Investimento', obs: 'automático: compras no Brasil + remessas da Carteira', idCartao: '' }); });
    const apagar = Object.keys(linhas).filter((m) => !(m in tot) || r2(tot[m]) <= 0.004).map((m) => linhas[m]).concat(extras).sort((a, b) => b - a);
    apagar.forEach((i) => G.splice(i, 1));
  }

  function registrarRemessa(dados, enviado, recebidoUsd, data) {
    const C = dados.carteira, comercial = taxaUSD(C);
    if (!(enviado > 0) || !(recebidoUsd > 0)) return 'Informe o enviado (R$) e o recebido (US$).';
    if (!(comercial > 0)) return 'Sem a cotação do dólar (Câmbio).';
    const efetivo = enviado / recebidoUsd, custoR = enviado - recebidoUsd * comercial;
    const P = dados.carteiraPlano, plano = P ? P.nome : '';
    // v1.12 · sem plano aberto (todas as compras já feitas), a remessa do mesmo mês é do último aporte: sem isso ela contava
    // duas vezes (como remessa e como "sobra do aporte" na corretora)
    let liga = plano;
    if (!liga && /^\d{4}-\d{2}/.test(data || '')) { const nomes = [...new Set((dados.carteiraCompras || []).map((c) => c.aporte).filter((n) => RX_AP.test(n || '')))].sort(ordemAp), u = nomes[nomes.length - 1]; if (u && u.slice(7, 14) === data.slice(0, 7)) liga = u; }
    (dados.carteiraRemessas = dados.carteiraRemessas || []).push({ data, enviado: r2(enviado), recebidoUsd: r2(recebidoUsd), cambioEfetivo: Math.round(efetivo * 1e4) / 1e4, cambioComercial: comercial, custoR: r2(custoR), custoPct: Math.round(custoR / enviado * 1e4) / 1e4, aporte: liga });
    dados.carteiraRemessas.sort((a, b) => String(a.data || '').localeCompare(String(b.data || '')));
    if (plano) ajustarExteriorAoRecebido(dados, plano, comercial);
    return '';
  }
  // v0.95 · corrigir e apagar uma remessa (o câmbio comercial fica o do dia em que foi registrada)
  function editarRemessa(dados, i, enviado, recebidoUsd, data) {
    const R = dados.carteiraRemessas || [], r = R[i]; if (!r) return 'Remessa não encontrada.';
    if (!(enviado > 0) || !(recebidoUsd > 0)) return 'Informe o enviado (R$) e o recebido (US$).';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data || '')) return 'Data inválida.';
    const comercial = +r.cambioComercial || taxaUSD(dados.carteira || {}); if (!(comercial > 0)) return 'Sem a cotação do dólar (Câmbio).';
    const custoR = enviado - recebidoUsd * comercial;
    Object.assign(r, { data, enviado: r2(enviado), recebidoUsd: r2(recebidoUsd), cambioEfetivo: Math.round(enviado / recebidoUsd * 1e4) / 1e4, cambioComercial: comercial, custoR: r2(custoR), custoPct: Math.round(custoR / enviado * 1e4) / 1e4 });
    R.sort((a, b) => String(a.data || '').localeCompare(String(b.data || '')));
    return '';
  }
  // v1.15 · apagar a remessa do aporte em andamento refaz as compras do exterior pelo que ainda chegou (antes ficavam no
  // valor da remessa apagada: uma remessa repetida e apagada deixava o dobro para comprar lá fora)
  function apagarRemessa(dados, i) {
    const R = dados.carteiraRemessas || [], x = R[i]; if (!x) return 'Remessa não encontrada.';
    R.splice(i, 1);
    const P = dados.carteiraPlano; if (P && x.aporte === P.nome) ajustarExteriorAoRecebido(dados, P.nome, +x.cambioComercial || taxaUSD(dados.carteira || {}));
    return '';
  }
  // AjustarExteriorAoRecebido: compras pendentes no exterior do plano passam a somar o que chegou
  // ((US$ recebidos no plano + US$ parados) × dólar comercial − já comprado no exterior no plano). Devolve true se ajustou.
  function ajustarExteriorAoRecebido(dados, plano, comercial) {
    const P = dados.carteiraPlano, C = dados.carteira; if (!P || P.nome !== plano) return false;
    const ext = (tk) => { const a = C.ativos.find((x) => eqi(x.ticker, tk)); return !!a && ehExterior(C, a); };
    let chegou = (dados.carteiraRemessas || []).filter((r) => r.aporte === plano).reduce((t, r) => t + (+r.recebidoUsd || 0) * comercial, 0) + (dados.carteiraRendimentos || []).filter((r) => r.aporte === plano).reduce((t, r) => t + (+r.rendUS || 0), 0) * comercial;
    const ja = (dados.carteiraCompras || []).filter((c) => c.aporte === plano && compraExterior(C, c)).reduce((t, c) => t + (+c.valor || 0), 0);
    // v1.15 · a conta parte do valor do plano (aporte0), não do já ajustado; sem remessa do plano, volta ao do plano
    const orig = (l) => (l.aporte0 !== undefined ? +l.aporte0 : l.aporte);
    const pend = P.linhas.filter((l) => !l.feito && orig(l) > 0 && ext(l.ticker));
    const poe = (l, v) => { l.aporte = r2(v); if (l.preco > 0 && !l.inteiro) { l.qtd = q8(l.aporte / l.preco); l.comprar = fmtQtd(l.qtd); } else if (l.qtd0 !== undefined && Math.abs(l.aporte - orig(l)) < 0.005) { l.qtd = l.qtd0; l.comprar = l.comprar0; } };
    if (!(dados.carteiraRemessas || []).some((r) => r.aporte === plano)) {
      const volta = pend.filter((l) => l.aporte0 !== undefined && Math.abs(l.aporte - l.aporte0) > 0.004);
      volta.forEach((l) => poe(l, l.aporte0)); if (volta.length) P.ajustadoExterior = false;
      return volta.length > 0;
    }
    const tot = pend.reduce((t, l) => t + orig(l), 0), alvo = chegou - ja;
    if (!(tot > 0) || !(alvo > 0)) return false;
    const f = alvo / tot;
    pend.forEach((l) => poe(l, orig(l) * f));
    P.ajustadoExterior = true; return true;
  }

  // Notas dos ativos (questionário Ação/FII): nota = 2 × Sim − nº de perguntas
  function ativosComQuestionario(dados) {
    const C = dados.carteira; if (!C) return [];
    const q = {}; (C.classes || []).forEach((c) => { q[String(c.classe).trim().toLowerCase()] = c.questionario; });
    return C.ativos.filter((a) => a.ticker && /^(ação|fii)$/i.test(q[String(a.classe).trim().toLowerCase()] || '')).map((a) => ({ ticker: a.ticker, classe: a.classe, questionario: q[String(a.classe).trim().toLowerCase()], nota: a.nota }));
  }
  const perguntasDe = (dados, quest) => ((dados.carteira && dados.carteira.perguntas) || []).filter((p) => eqi(p.questionario, quest)).sort((a, b) => a.n - b.n).slice(0, 11);
  function salvarRespostas(dados, ticker, quest, resp, hoje) {
    const C = dados.carteira, perg = perguntasDe(dados, quest), n = perg.length; if (!C || !n) return 'Sem perguntas para este questionário.';
    const sim = resp.slice(0, n).filter((x) => x === 'Sim').length;
    (C.respostas = C.respostas || {})[ticker] = { questionario: quest, r: resp.concat(new Array(11).fill('')).slice(0, 11), em: hoje };
    C.ativos.forEach((a) => { if (eqi(a.ticker, ticker)) a.nota = 2 * sim - n; });
    return '';
  }
  const api = { transferirPorCorretora, saidasBR, saldoCorretora, faltaTransferir, registrarTransferencia, apagarTransferencia, DESC_APORTES, MES_INICIO, ativosComQuestionario, perguntasDe, salvarRespostas, calcular, guardarPlano, pendentes, limparPlano, aportar, sincronizarGastos, registrarRemessa, editarRemessa, apagarRemessa, ajustarExteriorAoRecebido, ehExterior, custoRemessa, encherClasse };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Aporte = api;
})(typeof window !== 'undefined' ? window : globalThis);
