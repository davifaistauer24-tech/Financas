// Fluxo do dinheiro (porte do ModuloFluxo, parte de cálculo): de onde veio e para onde foi, de um mês (o app só tem o mês, sem semestre).
// Colunas: entradas -> total do mês -> destinos (Livre, Parcelas, Arrasto, Assinaturas, Caixinhas, Investimentos...) -> grupos do consumo.
// Mesmas regras da cascata: pago por caixinha fica fora, "(transbordo)" de compra de antes do mês = Arrasto, "(n/m)" = Parcelas.
// A conta fecha por construção; até o mês atual o "Não usado" é conferido com a Sobra do Painel (aviso se não bater).
(function (root) {
  'use strict';
  const M_ = () => (typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Motor);
  const V_ = () => (typeof module !== 'undefined' && module.exports ? require('./virada.js') : root.Virada);
  const A_ = () => (typeof module !== 'undefined' && module.exports ? require('./aporte.js') : root.Aporte);
  const MAX_FONTES = 3, MAX_GRUPOS = 4;
  const MUITOS = ['Investimentos', 'Caixinhas previstas'];   // destinos que abrem em até 12 itens (cada ativo, cada caixinha)
  const NOMES_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const nomeMes = (k) => NOMES_MES[+k.slice(5, 7) - 1];

  // Os n maiores (positivos) do mapa, do maior para o menor, + o resto (ou totalCerto - os n maiores)
  function maiores(d, n, nomeResto, totalCerto) {
    const lista = []; let temNeg = false;
    Object.keys(d).forEach((k) => { if (d[k] > 0.005) lista.push([k, d[k]]); else if (d[k] < -0.005) temNeg = true; });
    if (!lista.length) return [];
    lista.sort((a, b) => b[1] - a[1]);                                   // estável: empate fica na ordem de entrada
    const t = lista.length, temTotal = totalCerto !== undefined;
    const nTop = (t <= n + 1 && !(temNeg && temTotal)) ? t : Math.min(n, t);
    let resto = 0; for (let i = nTop; i < t; i++) resto += lista[i][1];
    if (temTotal) { resto = totalCerto; for (let i = 0; i < nTop; i++) resto -= lista[i][1]; }
    const out = lista.slice(0, nTop).map((x) => ({ nome: x[0], v: x[1] }));
    if (resto > 0.005) out.push({ nome: nomeResto, v: resto });
    return out;
  }

  // v0.83 · a linha automática "Carteira: aportes" abre no que ela é: cada ativo comprado no Brasil, cada ativo comprado
  // lá fora com o dinheiro enviado, as taxas do envio (câmbio pago acima do comercial) e o que ficou parado na conta do exterior.
  // Refaz a mesma conta do Aporte.sincronizarGastos (rendimentos parados descontados das compras), então a soma bate com a linha.
  // Devolve { itens: {nome: v}, soma, pend } ou null; pend = aporte em andamento com compras ainda por fazer.
  function detalharAportes(dados, meses) {
    const Ap = A_(), C = dados.carteira; if (!Ap || !C || !Ap.MES_INICIO) return null;
    const eqi = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
    const noP = {}; meses.forEach((k) => { noP[k] = true; });
    const ext = (tk) => { const a = (C.ativos || []).find((x) => eqi(x.ticker, tk)); return a ? Ap.ehExterior(C, a) : false; };
    const out = {}, add = (k, v) => { if (v > 0.004) out[k] = (out[k] || 0) + v; };
    // o que saiu da conta para o Brasil: compras (menos o rendimento parado) ou transferências para a corretora (v1.05)
    const P = dados.carteiraPlano;
    (Ap.saidasBR ? Ap.saidasBR(dados) : []).forEach((e) => { if (e.mes >= Ap.MES_INICIO && noP[e.mes]) add(String(e.rot || '').trim() || '(sem ticker)', e.v); });
    // v1.06 · o transferido e ainda não comprado abre nos ativos do aporte em andamento que faltam comprar ("Investir previsto · TOTS3")
    const NC = 'Na corretora (ainda não comprado)', PREV = 'Investir previsto · ';
    if (out[NC] > 0.004 && P && (P.linhas || []).length) {
      const pend = P.linhas.filter((l) => !l.feito && !l.exterior && +l.aporte > 0), tot = pend.reduce((t, l) => t + (+l.aporte || 0), 0);
      if (tot > 0.004) {
        let v = out[NC]; const f = Math.min(1, v / tot); delete out[NC];
        pend.forEach((l) => { const x = (+l.aporte || 0) * f; add(PREV + String(l.ticker).trim(), x); v -= x; });
        add(PREV + 'parado na corretora', v);
      }
    }
    // envios ao exterior: taxa + o que virou ativo lá fora + o que ficou parado na conta
    const liqTot = {}, noPer = {};
    (dados.carteiraRemessas || []).forEach((r) => {
      const mes = (r.data || '').slice(0, 7), v = +r.enviado || 0; if (mes < Ap.MES_INICIO || !v) return;
      const k = r.aporte || '', taxa = Math.max(0, Math.min(v, +r.custoR || 0)), liq = v - taxa;
      liqTot[k] = (liqTot[k] || 0) + liq;
      if (noP[mes]) { const e = noPer[k] = noPer[k] || { taxa: 0, liq: 0 }; e.taxa += taxa; e.liq += liq; }
    });
    Object.keys(noPer).forEach((k) => {
      const e = noPer[k]; add('Taxas do envio ao exterior', e.taxa);
      const fora = {}; let X = 0;
      if (k) (dados.carteiraCompras || []).forEach((c) => { const v = +c.valor || 0; if (c.aporte === k && v > 0 && ext(c.ticker)) { const t = String(c.ticker || '').trim(); fora[t] = (fora[t] || 0) + v; X += v; } });
      const parte = liqTot[k] > 0 ? e.liq / liqTot[k] : 0;          // a parte deste período no que foi enviado neste aporte
      let comprado = X * parte; const f = comprado > e.liq ? e.liq / comprado : 1; comprado *= f;
      Object.keys(fora).forEach((t) => add(t + ' (exterior)', fora[t] * parte * f));
      add('Parado na conta no exterior', e.liq - comprado);
    });
    let soma = 0; Object.keys(out).forEach((k) => { soma += out[k]; });
    let pend = null;
    if (P && (P.linhas || []).length) {
      const falta = P.linhas.filter((l) => !l.feito), feitas = P.linhas.length - falta.length;
      if (falta.length && noP[String(P.criado || '').slice(0, 7)]) pend = { nome: P.nome, n: falta.length, feitas, v: falta.reduce((s, l) => s + (+l.aporte || 0), 0) };
    }
    return { itens: out, soma, pend };
  }

  // v1.16 · o consumo do dia a dia que o modelo da Projeção ainda espera em cada mês futuro (além do já lançado): a mesma conta
  // que a Cascata, o Orçamento e o Livre previsto do Hoje usam. Devolve { 'aaaa-mm': valor } só dos meses depois do atual.
  function previstoDaProjecao(proj, hoje) {
    const o = {}, mh = String(hoje || '').slice(0, 7);
    ((proj && proj.tabela) || []).forEach((l) => { if (l && l.chave > mh && l.consumoPrevisto >= 0.5) o[l.chave] = l.consumoPrevisto; });
    return o;
  }

  // mesFim: período de vários meses (semestre), como o PeriodoDoPainel da planilha; vazio = só o mês
  // opc.consumoPrevisto (v1.16): { mês: valor } de previstoDaProjecao; nos meses futuros vira o grupo "Consumo previsto"
  function calcular(dados, res, hoje, mes, mesFim, opc) {
    const Mo = M_(), mesHoje = hoje.slice(0, 7), mesSeg = Mo.somaMes(mesHoje, 1);
    mesFim = mesFim && mesFim > mes ? mesFim : mes; const noPer = (k) => k >= mes && k <= mesFim, meses = []; for (let k = mes; k <= mesFim; k = Mo.somaMes(k, 1)) meses.push(k);
    const iniPer = mes + '-01', fimPer = mesFim + '-' + String(Mo.diasNoMes(mesFim)).padStart(2, '0');
    const base = res.base, painelDe = (k) => res.painel.find((l) => l.mes === k);
    const grp = V_().criarGrupos(dados);
    const itens = {}, add = (o, k, v) => { o[k] = (o[k] || 0) + v; };
    const item = (cat, desc, v) => { desc = String(desc || '').replace(' (transbordo)', '').replace(' (parte)', '').trim() || '(sem descrição)'; itens[cat] = itens[cat] || {}; add(itens[cat], desc, v); };

    // 1. entradas da aba Renda por descrição
    const fontes = {}, rendaMes = {};
    base.r.forEach((x) => { if (x.ok && x.desc.trim() !== '' && noPer(x.mes) && x.valor > 0) { add(fontes, x.desc.trim(), x.valor); add(rendaMes, x.mes, x.valor); } });
    const lp = painelDe(mes);
    meses.forEach((k) => { const l = painelDe(k); if (l) { const v = (l.renda || 0) - (rendaMes[k] || 0); if (v > 0.005) add(fontes, 'Renda estimada', v); } });

    // 2. saídas (Distribuição) com as regras da cascata
    const grupos = {}; let inv = 0, cx = 0, ass = 0, parc = 0, arr = 0, resgCx = 0, faltou = 0;
    res.distribuicao.forEach((x) => {
      if (!x.mes || !/^\d{4}-\d{2}-\d{2}$/.test(x.data || '')) { /* data original ausente: dOrig = 0 */ }
      const b = base.g[x.origem] || {}, tipo = x.tipo, v = x.valor, desc = x.desc || '';
      let g = String(grp.grupoDe(b.desc || desc, b.obs) || '').trim(); if (g === '') g = 'Sem grupo';
      let pcx = false, ehTr = false;
      if (tipo === 'Consumo') { pcx = !!b.pagoCx; ehTr = desc.toLowerCase().includes('(transbordo)'); }
      const dOrig = x.data || '';
      if (x.mes > mesFim && tipo === 'Consumo' && ehTr && !pcx) {
        if (dOrig >= iniPer && dOrig <= fimPer) {
          faltou += v; item('Faltou', desc, v);
          if (Mo.ehParcela(desc)) { parc += v; item('Parcelas', desc, v); } else { add(grupos, g, v); item('g:' + g, desc, v); }
        }
      }
      if (noPer(x.mes)) {
        if (tipo === 'Aporte' || tipo === 'Resgate') { inv += v; item('Investimentos', desc, v); }
        else if (tipo === 'Caixinha') { cx += v; item('Caixinhas', desc, v); }
        else if (tipo === 'Assinatura') { ass += v; item('Assinaturas', desc, v); }
        else if (tipo === 'Resgate de caixinha') { resgCx += Math.abs(v); item('Resgate de caixinha', desc, Math.abs(v)); }
        else if (tipo === 'Consumo') {
          if (pcx) { /* pago com dinheiro de caixinha: fora */ }
          else if (ehTr && dOrig !== '' && dOrig < iniPer) { arr += v; item('Arrasto', desc, v); }
          else if (Mo.ehParcela(desc)) { parc += v; item('Parcelas', desc, v); }
          else { add(grupos, g, v); item('g:' + g, desc, v); if (v < 0) item('Reembolsos', desc, -v); }
        }
      }
    });

    // v0.83 · "Carteira: aportes" vira o que foi comprado, as taxas e o que sobrou na conta (só se a soma bater com a linha)
    let aporteAtivo = null;
    const ap = (() => { try { return detalharAportes(dados, meses); } catch (e) { return null; } })();
    if (ap) {
      aporteAtivo = ap.pend;
      const inv0 = itens.Investimentos, DA = A_().DESC_APORTES;
      if (inv0 && inv0[DA] > 0.005 && Object.keys(ap.itens).length && Math.abs(ap.soma - inv0[DA]) <= 0.5) {
        const v0 = inv0[DA]; delete inv0[DA];
        const ks = Object.keys(ap.itens), dif = v0 - ap.soma;      // centavos de arredondamento vão para o maior item
        let kM = ks[0]; ks.forEach((k) => { if (ap.itens[k] > ap.itens[kM]) kM = k; });
        ks.forEach((k) => { inv0[k] = (inv0[k] || 0) + ap.itens[k] + (k === kM ? dif : 0); });
      }
    }

    // 3. plano futuro (Investir e Caixinhas previstos: mês atual até 12 meses à frente)
    let prevInv = 0, prevCx = 0; meses.forEach((k) => { const pl = res.plano[k] || {}; prevInv += pl.inv || 0; prevCx += pl.cx || 0; });
    // v1.15 · "Caixinhas previstas" abre em cada caixinha (o quanto do plano ainda vai para cada uma), como os outros destinos
    (() => {
      const o = {}; meses.forEach((k) => ((res.plano[k] || {}).cxLista || []).forEach((c) => { const n = String(c.nome || '').trim() || '(sem nome)'; if (+c.valor > 0) add(o, n, +c.valor); }));
      if (prevCx > 0.005 && Object.keys(o).length) itens['Caixinhas previstas'] = o;
    })();
    // v1.05 · "Investir previsto" abre nos ativos do aporte em andamento que ainda faltam comprar, só a parte que ainda sai da
    // conta (o que já está na corretora não conta; sem remessa, o exterior usa os US$ parados lá fora)
    // v1.06 · e fica dentro de Investimentos: o bloco Investimentos = feito + transferido + previsto, e os itens
    // "Investir previsto · TICKER" mostram tudo o que falta comprar, já transferido ou não
    let prevItens = null;
    (() => {
      try {
        const Ap = A_(), P = dados.carteiraPlano; if (!(prevInv > 0.5) || !Ap || !P || !(P.linhas || []).length || !meses.includes(String(P.criado || '').slice(0, 7))) return;
        const o = {}, put = (k, v) => { if (v > 0.004) o[k] = (o[k] || 0) + v; }, soma = (L) => L.reduce((t, l) => t + (+l.aporte || 0), 0);
        const pend = P.linhas.filter((l) => !l.feito), br = pend.filter((l) => !l.exterior), ex = pend.filter((l) => l.exterior);
        const sBR = soma(br), saldo = Ap.saldoCorretora ? Ap.saldoCorretora(dados).valor : 0, fBR = sBR > 0 ? Math.max(0, sBR - saldo) / sBR : 0;
        br.forEach((l) => put('Investir previsto · ' + String(l.ticker).trim(), (+l.aporte || 0) * fBR));
        const enviado = (dados.carteiraRemessas || []).filter((r) => r.aporte === P.nome).reduce((t, r) => t + (+r.enviado || 0), 0);
        const falta = P.semRemessa ? 0 : Math.max(0, (+P.extEnviar || 0) - enviado), sE = soma(ex);
        if (sE > 0) ex.forEach((l) => put('Investir previsto · ' + l.ticker + ' (exterior)', falta * (+l.aporte || 0) / sE)); else put('Investir previsto · envio ao exterior', falta);
        let S = Object.values(o).reduce((t, v) => t + v, 0);
        // diferença pequena (centavos de recálculo) ajusta proporcional; grande vira "Sem ativo definido ainda"
        if (S > 0 && (S > prevInv + 0.5 || prevInv - S <= Math.max(20, prevInv * 0.02))) { const f = prevInv / S; Object.keys(o).forEach((k) => { o[k] *= f; }); S = prevInv; }
        if (prevInv - S > 0.5) put('Investir previsto · sem ativo definido', prevInv - S);
        if (Object.keys(o).length) prevItens = o;
      } catch (e) { /* sem abertura */ }
    })();

    // 4. sobra que chega, ajuste, outras entradas, resgates
    let saldoAnt = 0, arrPrev = 0, projetado = false, nomeSaldo = '', ajuste = 0, ajuste1 = 0;
    if (mes <= mesSeg) {
      if (lp) {
        const bs = lp.saldoAnterior || 0, aj = lp.ajuste || 0; saldoAnt = bs + aj;
        if (mes === mesSeg) {
          const rc = res.ritmo && res.ritmo.meses && res.ritmo.meses[mesHoje];
          if (rc && typeof rc.restantePrevisto === 'number') {
            const rest = rc.restantePrevisto;
            if (bs - rest >= 0) saldoAnt = bs - rest + aj; else if (bs >= 0) { saldoAnt = aj; arrPrev = rest - bs; } else { saldoAnt = bs + aj; arrPrev = rest; }
            projetado = true;
          }
        }
        nomeSaldo = (projetado ? 'Sobra prevista de ' : 'Sobra de ') + nomeMes(Mo.somaMes(mes, -1));
        ajuste1 = aj;
      }
    }
    meses.forEach((k) => { const l = painelDe(k); if (k <= mesSeg && l) ajuste += l.ajuste || 0; });
    saldoAnt -= ajuste1;
    let ganhos = 0; (dados.ganhos || []).forEach((x) => { if (/^\d{4}-\d{2}/.test(x.data || '') && noPer(x.data.slice(0, 7))) ganhos += +x.valor || 0; });
    meses.forEach((k) => { resgCx -= (res.mapas.neutro[k] || 0); });
    // v0.88: saldo anterior negativo (o mês anterior fechou no vermelho) sai como destino, para a conta fechar
    let negAnt = 0;
    if (resgCx < 0) resgCx = 0; if (saldoAnt < 0) { negAnt = -saldoAnt; saldoAnt = 0; } if (arrPrev < 0) arrPrev = 0; if (faltou < 0) faltou = 0;
    let resgInv = 0, reemb = 0;
    if (inv < 0) { resgInv = -inv; inv = 0; }
    // v1.06 · Investir previsto fica dentro do bloco Investimentos: comprados aparecem pelo ticker, o que falta como "Investir previsto · TICKER"
    if (prevInv > 0.005) {
      inv += prevInv; const I = itens.Investimentos = itens.Investimentos || {};
      if (prevItens) Object.keys(prevItens).forEach((k) => { I[k] = (I[k] || 0) + prevItens[k]; }); else I['Investir previsto · sem ativo definido'] = (I['Investir previsto · sem ativo definido'] || 0) + prevInv;   // v1.09: sempre como galho
      prevInv = 0;
    }
    // v1.07 · barras intermediárias de Investimentos: os ativos comprados se juntam pela classe (Ações Nacionais, Cripto...) e
    // o que falta comprar sai de uma barra "Investir previsto"; o resto (Fundo, taxas do envio...) sai direto
    const galhos = {};
    (() => {
      const I = itens.Investimentos; if (!I || Object.keys(I).some((k) => I[k] < -0.005)) return;
      const cls = {}; ((dados.carteira && dados.carteira.ativos) || []).forEach((a) => { const c = String(a.classe || '').trim(); if (c) cls[String(a.ticker || '').trim().toLowerCase()] = c; });
      const PV = 'Investir previsto · ', nos = {}, folhas = [];
      Object.keys(I).forEach((k) => {
        const v = I[k]; if (!(v > 0.005)) return;
        let no = '', filho = k;
        if (k.indexOf(PV) === 0) { no = 'Investir previsto'; filho = k.slice(PV.length); } else { const t = k.replace(/ \(exterior\)$/, '').trim().toLowerCase(); if (cls[t]) no = cls[t]; }
        if (no) (nos[no] = nos[no] || {})[filho] = v; else folhas.push({ nome: k, v });
      });
      if (!Object.keys(nos).length) return;
      const L = Object.keys(nos).map((n) => ({ nome: n, v: Object.values(nos[n]).reduce((a, x) => a + x, 0), filhos: nos[n] })).concat(folhas);
      L.sort((a, b) => (a.nome === 'Investir previsto') - (b.nome === 'Investir previsto') || b.v - a.v);
      galhos.Investimentos = L;
    })();
    if (cx < 0) cx = 0;

    // 5. grupos do consumo: os maiores + "Outros"
    let consNet = 0; Object.keys(grupos).forEach((k) => { consNet += grupos[k]; });
    const gList = maiores(grupos, MAX_GRUPOS, 'Outros', consNet);
    let mostrado = 0; gList.forEach((x) => { mostrado += x.v; });
    if (mostrado - consNet > 0.005) reemb = mostrado - consNet;
    // v1.16 · mês futuro: o consumo que o modelo ainda espera sai do Livre (antes o "Ainda livre" mostrava só o lançado e
    // ficava maior do que o Livre previsto do Hoje e a Sobra prevista da Cascata do mesmo mês)
    let consPrev = 0; const CP = (opc && opc.consumoPrevisto) || {};
    meses.forEach((k) => { if (k > mesHoje && +CP[k] > 0.005) consPrev += +CP[k]; });
    // v1.17 · período que começa no mês atual e vai até um mês futuro: o resto previsto deste mês também sai (senão o
    // "Ainda livre" de dez–fev ficava maior que o de jan–fev, que já parte da sobra prevista de dezembro)
    if (consPrev > 0.005 && noPer(mesHoje)) { const rc = res.ritmo && res.ritmo.meses && res.ritmo.meses[mesHoje]; if (rc && rc.restantePrevisto > 0.005) consPrev += rc.restantePrevisto; }
    if (consPrev > 0.005) { gList.push({ nome: 'Consumo previsto', v: consPrev, previsto: true }); mostrado += consPrev; }
    if (parc < 0) { reemb -= parc; parc = 0; }
    if (ass < 0) { reemb -= ass; ass = 0; }

    // 6. fecha a conta
    let s = 0; Object.keys(fontes).forEach((k) => { s += fontes[k]; });
    s += saldoAnt + ganhos + resgCx + resgInv + reemb + faltou;
    if (ajuste > 0) s += ajuste;
    let d = inv + prevInv + cx + prevCx + ass + parc + arr + arrPrev + mostrado + negAnt;
    if (ajuste < 0) d -= ajuste;
    let nu = s - d, alem = 0;
    if (nu < -0.005) { alem = -nu; nu = 0; }
    if (Math.abs(nu) <= 0.005) nu = 0;

    // conferência com a Sobra do Painel (mês atual ou passado)
    let aviso = '', esperado = null;
    if (mes === mesFim && mes <= mesHoje && lp) {
      esperado = lp.sobra || 0;
      if (Math.abs((nu - alem) - esperado) > 0.5) aviso = 'Não bate com o Painel (' + Math.abs((nu - alem) - esperado).toFixed(0) + '): recalcule';
    }
    const atual = mesFim >= mesHoje;
    const nomeLivre = atual ? 'Ainda livre' : 'Não usado', nomeAlem = atual ? 'Falta no planejado' : 'Gastou além do disponível';

    const dest = [
      ['Livre para o mês', mostrado + nu, 'consumo'], ['Parcelas', parc, 'ref'], ['Arrasto', arr, 'neg'], ['Arrasto previsto', arrPrev, 'negp'], ['Assinaturas', ass, 'assin'],
      ['Caixinhas', cx, 'cx'], ['Caixinhas previstas', prevCx, 'cxp'], ['Investimentos', inv, 'inv'], ['Investir previsto', prevInv, 'invp'], ['Ajuste manual', ajuste < 0 ? -ajuste : 0, 'ajm'],
      ['Negativo de ' + nomeMes(Mo.somaMes(mes, -1)), negAnt, 'neg'],
    ].map((x) => ({ nome: x[0], v: x[1], cor: x[2] }));

    // entradas: as 3 maiores descrições + as outras origens
    const fList = maiores(fontes, MAX_FONTES, 'Outras').map((x) => ({ ...x, cor: 'dest' }));
    const rendaFluxo = fList.reduce((a, x) => a + x.v, 0);
    const addF = (nome, v, cor) => { if (v > 0.005 && nome !== '') fList.push({ nome, v, cor }); };
    addF(nomeSaldo, saldoAnt, 'naousado'); addF('Outras entradas', ganhos, 'dest'); addF('Ajuste manual', ajuste > 0 ? ajuste : 0, 'dest');
    addF('Resgate de caixinha', resgCx, 'cx'); addF('Resgate de investimento', resgInv, 'inv'); addF('Reembolsos', reemb, 'reemb');
    if (faltou > 0.005) addF('Cartão empurrado p/ ' + nomeMes(Mo.somaMes(mesFim, 1)), faltou, 'neg');
    addF(nomeAlem, alem, 'neg');
    const mFaltou = faltou + alem;
    const gl = gList.map((x) => ({ ...x }));
    if (nu > 0.005) gl.unshift({ nome: nomeLivre, v: nu, livre: true });

    const total = s + alem;
    return {
      ok: true, mes, mesFim, total, entrou: total - mFaltou, mFaltou, fontes: fList, destinos: dest, grupos: gl, rendaFluxo, nu, alem, aviso, esperado, itens,
      projetado, nomeLivre, nomeAlem, atual, soma: { s, d }, grupoLista: grupos, aporteAtivo, galhos, consumoPrevisto: consPrev,
    };
  }

  // Itens de um destino (Parcelas, Caixinhas...) para abrir em faixas na 4ª coluna: os 3 maiores + "Outros".
  // Só abre se os itens forem todos positivos e somarem o valor do bloco (senão a faixa não fecharia).
  // v1.07 · com galhos (barras intermediárias), devolve os galhos (cada um com .filhos, os itens que saem dele)
  function abertura(F, nome, v, k) {
    const G = F.galhos && F.galhos[nome];
    if (G && G.length && v > 0.005 && Math.abs(G.reduce((a, g) => a + g.v, 0) - v) <= 0.5) {
      const top = {}; G.forEach((g) => { top[g.nome] = g.v; });
      const ord = (n) => { const i = G.findIndex((y) => y.nome === n); return i < 0 ? 1e9 : i; };   // na ordem dos galhos: Investir previsto por último
      return maiores(top, Math.max(k || 3, 12), 'Outros', v).sort((a, b) => ord(a.nome) - ord(b.nome)).map((x) => { const g = G.find((y) => y.nome === x.nome); return g && g.filhos ? { ...x, filhos: g.filhos } : x; });
    }
    const d = F.itens[nome]; if (!d || !(v > 0.005)) return [];
    let soma = 0, neg = false; Object.keys(d).forEach((k) => { soma += d[k]; if (d[k] < -0.005) neg = true; });
    if (neg || Math.abs(soma - v) > 0.5) return [];
    return maiores(d, k || 3, 'Outros', v);
  }

  // Layout das 4 colunas (porte do Desenhar, sem o modo "centralizado"): devolve blocos e faixas em coordenadas do desenho
  // abrir: nome de um destino (fora o Livre) para abrir também em faixas na 4ª coluna, abaixo dos grupos do Livre (só no app)
  function layout(F, W, H, abrir) {
    const rot = 28, GAP = rot + 2, nW = 12, yTop = rot, yBot = H;
    const fontes = F.fontes.filter((x) => x.v >= 0.5).map((x) => ({ ...x })), dest = F.destinos.filter((x) => x.v >= 0.5), grupos = F.grupos.filter((x) => x.v >= 0.5);
    let iSob = -1;
    fontes.forEach((x, i) => { if (x.nome.slice(0, 5) === 'Sobra') iSob = i; });
    const dVal1 = F.destinos[0].v;
    if (iSob >= 0 && fontes.length > 1) { if (fontes[iSob].v > dVal1 + 0.005) iSob = -1; } else iSob = -1;
    let sobra = null;
    if (iSob >= 0) { sobra = fontes[iSob]; fontes.splice(iSob, 1); }
    const sobV = sobra ? sobra.v : 0, totMeio = F.total - sobV, unica = fontes.length === 1;
    const nF = fontes.length, nD = dest.length, nG = grupos.length;
    const dAb = abrir && abrir !== F.destinos[0].nome ? dest.find((x) => x.nome === abrir) : null, sub = dAb ? abertura(F, dAb.nome, dAb.v, MUITOS.includes(dAb.nome) ? 12 : undefined) : [], nS = sub.length;
    let sc = (H - rot - (nF - 1) * GAP) / Math.max(totMeio, 0.01);
    const mn = (c) => { if (c < sc) sc = c; };
    mn((H - rot - (nD - 1) * GAP) / F.total);
    if (sobra) mn((H - rot - GAP) / F.total);
    if (nG > 0 && dVal1 > 0) mn((H - rot - (nG - 1) * GAP) / dVal1);
    if (nS) mn((H - rot - (nG + nS - 1) * GAP) / ((nG && dVal1 > 0 ? dVal1 : 0) + dAb.v));
    if (sc <= 0) sc = 0.0001;
    const estreito = W < 520;                       // celular: a 3ª coluna sobe para sobrar largura aos rótulos da 4ª
    const xc = unica ? [0, 0, (estreito ? 0.42 : 0.45) * (W - nW), W - nW] : [0, (estreito ? 0.27 : 0.3) * (W - nW), (estreito ? 0.52 : 0.6) * (W - nW), W - nW];
    const out = { sc, rot, nW, xc, fontes: [], meio: null, sobra: null, dest: [], grupos: [], faixas: [], unica, sub: [], aberto: nS ? dAb.nome : '' };
    let y = yTop;
    fontes.forEach((x) => { out.fontes.push({ ...x, y, h: Math.max(2, x.v * sc) }); y += Math.max(2, x.v * sc) + GAP; });
    let rY = yTop; const rH = Math.max(2, totMeio * sc);
    y = yTop; const dy = [];
    dest.forEach((x) => { const h = Math.max(2, x.v * sc); dy.push({ ...x, y, h }); y += h + GAP; });
    out.dest = dy;
    const gy = []; y = yTop;
    grupos.forEach((x) => { const h = Math.max(x.livre ? 6 : 2, x.v * sc); gy.push({ ...x, y, h }); y += h + GAP; });
    if (sobra) {
      const hSob = Math.max(2, sobV * sc); let ySob = dy[0].y;
      if (ySob + hSob + GAP > rY) ySob = rY - GAP - hSob;
      if (ySob < yTop) { ySob = yTop; if (rY < ySob + hSob + GAP) rY = ySob + hSob + GAP; if (rY + rH > yBot) rY = yBot - rH; }
      out.sobra = { ...sobra, y: ySob, h: hSob };
    }
    if (nG > 0 && dVal1 > 0.005 && gy[0].livre) {
      gy[0].y = dy[0].y; y = gy[0].y + gy[0].h + GAP;
      for (let i = 1; i < nG; i++) { gy[i].y = y; y += gy[i].h + GAP; }
      let over = gy[nG - 1].y + gy[nG - 1].h - yBot;
      if (over > 0) { if (over > gy[0].y - yTop) over = gy[0].y - yTop; gy.forEach((g) => { g.y -= over; }); }
    }
    out.grupos = gy; out.meio = { v: totMeio, y: rY, h: rH };
    if (!unica) { let off = 0; out.fontes.forEach((f) => { out.faixas.push({ de: 'f', nome: f.nome, cor: f.cor, x1: xc[0] + nW, y1: f.y, x2: xc[1], y2: rY + off, h: f.v * sc, dn: 'f:' + f.nome }); off += f.v * sc; }); }
    let off = 0;
    dy.forEach((dd, i) => {
      let h = dd.v * sc;
      if (i === 0 && sobra) { h = (dd.v - sobV) * sc; if (h > 0.01) out.faixas.push({ de: 'd', nome: dd.nome, cor: dd.cor, x1: xc[1] + nW, y1: rY + off, x2: xc[2], y2: dd.y + sobV * sc, h, dn: dd.nome }); }
      else out.faixas.push({ de: 'd', nome: dd.nome, cor: dd.cor, x1: xc[1] + nW, y1: rY + off, x2: xc[2], y2: dd.y, h, dn: dd.nome });
      off += h;
    });
    if (sobra) out.faixas.push({ de: 'f', nome: sobra.nome, cor: 'naousado', x1: xc[1] + nW, y1: out.sobra.y, x2: xc[2], y2: dy[0].y, h: sobV * sc, dn: 'f:' + sobra.nome });
    if (nG > 0 && dVal1 > 0.005) { let o = 0; gy.forEach((g) => { out.faixas.push({ de: 'g', nome: g.nome, cor: g.livre ? 'livre' : 'consumo', x1: xc[2] + nW, y1: dy[0].y + o, x2: xc[3], y2: g.y, h: g.v * sc, dn: dy[0].nome, gn: g.nome }); o += g.v * sc; }); }
    if (nS) {
      // itens do destino aberto: começam na altura do bloco dele (ou logo abaixo dos grupos do Livre) e nunca passam do fundo
      const dd = dy.find((x) => x.nome === dAb.nome), fimG = nG && dVal1 > 0.005 ? gy[nG - 1].y + gy[nG - 1].h + GAP : yTop;
      const hS = sub.reduce((a, x) => a + Math.max(2, x.v * sc), 0) + (nS - 1) * GAP;
      let ys = Math.max(dd.y, fimG); if (ys + hS > yBot) ys = Math.max(fimG, yBot - hS);
      let o = 0;
      sub.forEach((x) => { const h = Math.max(2, x.v * sc); out.sub.push({ ...x, cor: dd.cor, de: dd.nome, y: ys, h }); out.faixas.push({ de: 'd', nome: dd.nome, cor: dd.cor, x1: xc[2] + nW, y1: dd.y + o, x2: xc[3], y2: ys, h: x.v * sc, dn: dd.nome, gn: x.nome }); o += x.v * sc; ys += h + GAP; });
    }
    return out;
  }

  // Layout largo (computador): a 4ª coluna tem os rótulos numa linha só, à direita, então cabem muito mais blocos.
  // Testa vários arranjos (quantos grupos do Livre, quantos itens de cada destino, altura do desenho) e fica com o
  // que mostra mais gastos sem encavalar nenhum rótulo. Os números são os mesmos do calcular(): só muda o desenho.
  // abrir: destino (fora o Livre) cujos itens também aparecem; sem ele, só os gastos (grupos do Livre)
  function layoutLargo(F, W, Hmin, Hmax, abrir) {
    const LW = Math.round(Math.min(250, Math.max(170, W * 0.22))), Wp = W - LW, ROW = 16, G4 = 4, GG = 14;
    const d0 = F.destinos[0], livre = (F.grupos || []).find((g) => g.livre);
    // grupos do Livre: os G maiores + Outros, só se a soma bater com o bloco (senão fica o que o calcular já deu)
    let consNet = 0; const gl = F.grupoLista || {}; Object.keys(gl).forEach((k) => { consNet += gl[k]; });
    const nPos = Object.keys(gl).filter((k) => gl[k] > 0.005).length;
    const gruposCom = (G) => {
      const l = maiores(gl, G, 'Outros', consNet), soma = l.reduce((a, x) => a + x.v, 0) + (livre ? livre.v : 0);
      if (Math.abs(soma - d0.v) > 0.5) return (F.grupos || []).filter((g) => !g.livre);
      return l;
    };
    const dAb = abrir && abrir !== d0.nome ? F.destinos.find((x) => x.nome === abrir && x.v >= 0.5) : null;
    // arranjos: do mais rico para o mais enxuto (até 8 grupos; o destino aberto mostra até 8 itens)
    const cand = [];
    for (let G = Math.min(8, nPos); G >= Math.min(3, nPos); G--) for (const K of dAb ? [8, 6, 4, 2] : [0]) cand.push({ G, K, score: G + K });
    cand.sort((a, b) => b.score - a.score || b.G - a.G);
    const montar = (G, K, H) => {
      const base = layout({ ...F, grupos: [] }, Wp, H);
      const sc = base.sc, rot = base.rot, yTop = rot, yBot = H, nW = base.nW, xc = base.xc;
      // blocos da 4ª coluna, por destino de origem (na ordem da 3ª coluna)
      const blocos = [];
      base.dest.forEach((dd) => {
        let its;
        if (dd.nome === d0.nome) { its = gruposCom(G).map((x) => ({ ...x })); if (livre) its.unshift({ nome: livre.nome, v: livre.v, livre: true }); }
        else its = K > 0 && dAb && dd.nome === dAb.nome ? abertura(F, dd.nome, dd.v, K) : [];
        its = its.filter((x) => x.v >= 0.5);
        if (!its.length) return;
        // v1.07 · galho (barra intermediária): os filhos viram as linhas da 4ª coluna e o galho fica entre as colunas
        const lin = []; its.forEach((x) => {
          if (x.filhos && Object.keys(x.filhos).length) maiores(x.filhos, Math.max(1, K), 'Outros', x.v).forEach((c) => lin.push({ nome: c.nome, v: c.v, pai: x.nome, paiV: x.v }));
          else lin.push(x);
        });
        const rows = lin.map((x) => { const h = Math.max(x.livre ? 6 : 2.5, x.v * sc); return { ...x, de: dd.nome, cor: x.livre ? 'livre' : dd.nome === d0.nome ? 'consumo' : dd.cor, h, slot: Math.max(h, ROW) }; });
        const alt = rows.reduce((a, r) => a + r.slot, 0) + (rows.length - 1) * G4;
        blocos.push({ dd, rows, alt });
      });
      const total = blocos.reduce((a, b) => a + b.alt, 0) + Math.max(0, blocos.length - 1) * GG;
      if (total > yBot - yTop + 0.01) return null;
      // posição: cada grupo fica centrado na altura do seu bloco de origem (faixas mais retas); se encostar, desce;
      // se passar do fundo, sobe o que estiver embaixo; nunca acima do topo
      let fim = yTop - GG; blocos.forEach((b) => { b.y = Math.max(yTop, b.dd.y + b.dd.h / 2 - b.alt / 2, fim + GG); fim = b.y + b.alt; });
      let lim = yBot; for (let i = blocos.length - 1; i >= 0; i--) { const b = blocos[i]; b.y = Math.min(b.y, lim - b.alt); lim = b.y - GG; }
      if (blocos.length && blocos[0].y < yTop) { let y = yTop; blocos.forEach((b) => { b.y = Math.max(b.y, y); y = b.y + b.alt + GG; }); }
      const out = { ...base, larga: true, H, LW, grupos: [], sub: [], aberto: '', nos: [] };
      out.faixas = base.faixas.slice();
      const xn = xc[2] + nW + (xc[3] - xc[2] - nW) * 0.5 - nW / 2;
      blocos.forEach((b) => {
        let y = b.y, o = 0; const pais = {}, ordem = [];
        b.rows.forEach((r) => {
          out.grupos.push({ ...r, y, cy: y + Math.max(r.h, ROW) / 2 });
          if (r.pai) { if (!pais[r.pai]) { pais[r.pai] = { nome: r.pai, v: r.paiV, ys: y, filhos: [] }; ordem.push({ p: pais[r.pai] }); } const p = pais[r.pai]; p.ye = y + r.slot; p.filhos.push({ r, y }); }
          else ordem.push({ r, y });
          y += r.slot + G4;
        });
        // v1.11 · as faixas saem do bloco na mesma ordem em que chegam na coluna da direita (galhos e itens soltos juntos);
        // antes os itens soltos saíam por cima e os galhos por baixo, e a faixa do Fundo cruzava a de Ações Nacionais
        ordem.forEach((e) => {
          if (e.r) { const r = e.r; out.faixas.push({ de: b.dd.nome === d0.nome ? 'g' : 'd', nome: b.dd.nome === d0.nome ? r.nome : b.dd.nome, cor: r.cor, x1: xc[2] + nW, y1: b.dd.y + o, x2: xc[3], y2: e.y, h: r.v * sc, dn: b.dd.nome, gn: r.nome }); o += r.v * sc; return; }
          // galho: bloco do destino → galho → cada filho
          const p = e.p, h = Math.max(2.5, p.v * sc), yg = (p.ys + p.ye) / 2 - h / 2;
          out.nos.push({ x: xn, y: yg, h, nome: p.nome, v: p.v, cor: b.dd.cor, de: b.dd.nome });
          out.faixas.push({ de: 'd', nome: b.dd.nome, cor: b.dd.cor, x1: xc[2] + nW, y1: b.dd.y + o, x2: xn, y2: yg, h: p.v * sc, dn: b.dd.nome, gn: p.nome }); o += p.v * sc;
          let oc = 0; p.filhos.forEach(({ r, y: yr }) => { out.faixas.push({ de: 'd', nome: b.dd.nome, cor: r.cor, x1: xn + nW, y1: yg + oc, x2: xc[3], y2: yr, h: r.v * sc, dn: b.dd.nome, gn: p.nome + '|' + r.nome }); oc += r.v * sc; });
        });
      });
      const mostrados = out.grupos.filter((g) => g.nome !== 'Outros' && !g.livre).length;
      return { out, mostrados };
    };
    Hmax = Math.max(Hmin, Hmax);
    const hs = []; for (let h = Hmin; h < Hmax; h += 40) hs.push(h); hs.push(Hmax);
    for (const c of cand) for (const H of hs) { const r = montar(c.G, c.K, H); if (r) { r.out.aberto = dAb ? dAb.nome : ''; return r.out; } }
    return null;      // nem o arranjo mais enxuto coube: quem chamou usa o layout de sempre
  }

  // Texto da dica de um bloco: "Título · R$ total" + até 8 itens, do maior para o menor
  function dicaDe(F, titulo, cat) {
    const d = F.itens[cat]; if (!d) return '';
    const l = Object.keys(d).map((k) => [k, d[k]]).sort((a, b) => b[1] - a[1]);
    const N = titulo === 'Investimentos' ? 16 : 8;   // v1.06 · Investimentos lista todos os ativos (comprados e que faltam)
    return { titulo, linhas: l.slice(0, N), mais: l.length > N ? { n: l.length - N, v: l.slice(N).reduce((s, x) => s + x[1], 0) } : null, total: l.reduce((s, x) => s + x[1], 0) };
  }

  // Celular (v0.85): o Fluxo do computador girado para descer. Cada etapa é uma linha de barras na horizontal
  // (entradas → dinheiro do mês → destinos → itens do destino aberto) e as faixas descem de uma linha para a outra.
  // Os rótulos ficam na horizontal, em faixas de linhas acima (entradas) ou abaixo (destinos e itens) das barras,
  // ligados à barra por um fio; nenhum rótulo encosta em outro nem cruza o fio de outro.
  function layoutCel(F, W, abrir, medir) {
    const nW = 12, GAP = 6, FX = 52, LANE = 32, PAD = 10, MH = 24, d0 = F.destinos[0];
    const larg = medir || ((t, px, b) => String(t).length * px * (b ? 0.62 : 0.58));
    const caber = (t, px, b, w) => { t = String(t); if (larg(t, px, b) <= w) return t; let n = t.length; while (n > 1 && larg(t.slice(0, n) + '…', px, b) > w) n--; return t.slice(0, n) + '…'; };
    const out = { cel: true, vert: true, nW, W, titulos: [], lista: [], blocos: [], faixas: [], tronco: [], rotulos: [], guias: [], aberto: '', caber };
    const n2 = (v) => Math.round(v * 10) / 10;
    const pctDe = (v, base) => { if (!(base > 0)) return ''; const p = v / base * 100; return ' · ' + (p > 0 && p < 1 ? '<1' : Math.round(p)) + '%'; };
    const brl0 = (v) => 'R$ ' + Math.round(v).toLocaleString('pt-BR');
    const nomeMeio = (F.mFaltou > 0.005 ? 'Gasto do ' : 'Dinheiro do ') + 'mês';
    // faixa que desce: do trecho [xa, xa+wa] na altura y1 até o trecho [xb, xb+wb] na altura y2
    const desce = (xa, wa, y1, xb, wb, y2) => {
      const ym = (y1 + y2) / 2;
      return { d: `M${n2(xa)},${n2(y1)} C${n2(xa)},${n2(ym)} ${n2(xb)},${n2(ym)} ${n2(xb)},${n2(y2)} L${n2(xb + wb)},${n2(y2)} C${n2(xb + wb)},${n2(ym)} ${n2(xa + wa)},${n2(ym)} ${n2(xa + wa)},${n2(y1)} Z`,
        dc: `M${n2(xa + wa / 2)},${n2(y1)} C${n2(xa + wa / 2)},${n2(ym)} ${n2(xb + wb / 2)},${n2(ym)} ${n2(xb + wb / 2)},${n2(y2)}` };
    };
    // uma linha de barras: largura de cada uma pelo valor, com um vão entre elas, centrada na tela (ou a partir de x0)
    const linha = (itens, sc, x0, xMax) => {
      const ws = itens.map((x) => Math.max(x.livre ? 4 : 2, x.v * sc)), tot = ws.reduce((a, w) => a + w, 0) + Math.max(0, itens.length - 1) * GAP;
      let x = x0 != null ? x0 : Math.max(0, (xMax - tot) / 2);
      return itens.map((it, i) => { const r = { ...it, x, w: ws[i], wf: it.v * sc, cx: x + ws[i] / 2 }; x += ws[i] + GAP; return r; });
    };
    const escala = (itens, wDisp) => { const s = itens.reduce((a, x) => a + x.v, 0), mins = itens.length * 4 + Math.max(0, itens.length - 1) * GAP; return Math.max(0.0001, (wDisp - mins) / Math.max(s, 0.01)); };
    // rótulos em faixas de linhas: cada um fica o mais perto possível da sua barra, sem encostar em outro rótulo e
    // sem passar por cima do fio de outro. xMin/xMax: espaço livre para os rótulos (fora do cano do destino aberto)
    const colocar = (lista, xMin, xMax) => {
      if (!lista.length) return 0;
      const meio = (xMin + xMax) / 2, cl = (x, lw) => Math.max(xMin, Math.min(xMax - lw, x));
      const cobre = (it, x, o) => o !== it && o.cx > x - 1.5 && o.cx < x + it.lw + 1.5;
      // cada rótulo escolhe a caixa que cobre menos fios dos outros; depois, enquanto houver um ciclo (um cobre o fio
      // do outro e vice-versa, sem ordem possível), troca a caixa que desfaz o ciclo com menos fios cobertos
      // posições possíveis de cada caixa (sempre com o próprio fio dentro): centrada, começando ou terminando no fio, e
      // logo antes ou logo depois do fio de cada vizinho
      const n = lista.length;
      const xs = lista.map((it) => {
        const lo = Math.max(xMin, it.cx - it.lw + 4), hi = Math.min(xMax - it.lw, it.cx - 4);
        if (lo > hi) return [cl(it.cx - it.lw / 2, it.lw)];
        const c = [Math.min(hi, Math.max(lo, it.cx - it.lw / 2)), lo, hi];
        lista.forEach((o) => { if (o !== it) { c.push(o.cx + 1.5, o.cx - 1.5 - it.lw); } });
        return [...new Set(c.filter((x) => x >= lo - 0.01 && x <= hi + 0.01).map((x) => Math.round(x * 10) / 10))];
      });
      const nCob = (i, x) => lista.reduce((a, o) => a + (cobre(lista[i], x, o) ? 1 : 0), 0);
      const esc = lista.map((it, i) => xs[i].reduce((b, _, m) => (nCob(i, xs[i][m]) < nCob(i, xs[i][b]) ? m : b), 0));
      const avaliar = (e) => {
        const ent = new Array(n).fill(0), arestas = [];
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (cobre(lista[j], xs[j][e[j]], lista[i])) { arestas.push([i, j]); ent[j]++; }
        const fila = []; ent.forEach((v, j) => { if (!v) fila.push(j); }); let tirou = 0;
        while (fila.length) { const i = fila.pop(); tirou++; arestas.forEach(([a, b]) => { if (a === i && --ent[b] === 0) fila.push(b); }); }
        return { presos: n - tirou, arestas: arestas.length };
      };
      let atual = avaliar(esc);
      for (let rodada = 0; rodada < 3 * n && atual.presos; rodada++) {
        let melhor = null;
        for (let i = 0; i < n; i++) for (let m = 0; m < xs[i].length; m++) {
          if (m === esc[i]) continue;
          const e = esc.slice(); e[i] = m; const r = avaliar(e);
          if (!melhor || r.presos < melhor.r.presos || (r.presos === melhor.r.presos && r.arestas < melhor.r.arestas)) melhor = { i, m, r };
        }
        if (!melhor || (melhor.r.presos >= atual.presos && melhor.r.arestas >= atual.arestas)) break;
        esc[melhor.i] = melhor.m; atual = melhor.r;
      }
      lista.forEach((it, i) => { it.x = xs[i][esc[i]]; });
      // linhas: quem cobre o fio de outro fica numa linha mais baixa que ele; na mesma linha, ninguém encosta
      const postos = [], falta = new Set(lista);
      const ok = (it, lane) => postos.every((p) => {
        if (p.lane === lane) return it.x + it.lw + PAD <= p.x1 || it.x >= p.x2 + PAD;
        if (p.lane < lane) return it.cx <= p.x1 - 1.5 || it.cx >= p.x2 + 1.5;
        return p.cx <= it.x - 1.5 || p.cx >= it.x + it.lw + 1.5;
      });
      while (falta.size) {
        const pend = [...falta].sort((a, b) => a.cx - b.cx);
        const it = pend.find((j) => !pend.some((i) => cobre(j, j.x, i))) || pend[0];
        falta.delete(it);
        let lane = 0; postos.forEach((p) => { if (cobre(it, it.x, p.it)) lane = Math.max(lane, p.lane + 1); });
        const l0 = lane;
        while (lane < l0 + n && !ok(it, lane)) lane++;
        // sem saída (raro, só com muitos nomes compridos): a primeira linha onde ele não encosta em ninguém
        if (lane >= l0 + n) { lane = 0; while (postos.some((p) => p.lane === lane && !(it.x + it.lw + PAD <= p.x1 || it.x >= p.x2 + PAD))) lane++; }
        it.lane = lane; postos.push({ x1: it.x, x2: it.x + it.lw, lane, cx: it.cx, it });
      }
      return Math.max(...postos.map((p) => p.lane)) + 1;
    };
    // rótulo: nome (em duas linhas se for comprido, para caber mais rótulos lado a lado) e, embaixo, valor e %
    const rotulo = (r, nome, valor, pct, an, k, extra) => {
      const val = brl0(valor) + pct, cap = Math.max(96, W * 0.4), wMax = W * 0.64;
      let n1 = caber(nome, 12, true, wMax), n2_ = '';
      if (larg(nome, 12, true) > cap && nome.indexOf(' ') > 0) {
        const ps = nome.split(' '); let melhor = null;
        for (let i = 1; i < ps.length; i++) { const a = ps.slice(0, i).join(' '), b = ps.slice(i).join(' '), w = Math.max(larg(a, 12, true), larg(b, 12, true)); if (!melhor || w < melhor.w) melhor = { a, b, w }; }
        if (melhor && melhor.w < larg(nome, 12, true) - 8) { n1 = caber(melhor.a, 12, true, wMax); n2_ = caber(melhor.b, 12, true, wMax); }
      }
      const lw = Math.max(larg(n1, 12, true), n2_ ? larg(n2_, 12, true) : 0, larg(val, 11, false)) + 4;
      return { cx: r.cx, lw, nome: n1, nome2: n2_, titulo: nome, valor, pct, an, k, ...(extra || {}) };
    };
    const alturaLinha = (labs) => (labs.some((l) => l.nome2) ? LANE + 14 : LANE);
    const assentar = (labs, y0, acima, yBarra) => {
      const LH = alturaLinha(labs);
      labs.forEach((l) => {
        const yt = acima ? y0 - (l.lane + 1) * LH : y0 + l.lane * LH;
        out.rotulos.push({ x: n2(l.x), cy: n2(yt + 12), nome: l.nome, nome2: l.nome2 || '', titulo: l.titulo, valor: l.valor, pct: l.pct, an: l.an, k: l.k, livre: !!l.livre, forte: !!l.forte });
        const ya = acima ? yt + LH - 4 : yt - 2;
        out.guias.push({ k: l.k, d: `M${n2(l.cx)},${n2(yBarra)} V${n2(ya)}` });
      });
    };

    const fontes = F.fontes.filter((x) => x.v >= 0.5), dest = F.destinos.filter((x) => x.v >= 0.5);
    const somaF = fontes.reduce((a, x) => a + x.v, 0), somaD = dest.reduce((a, x) => a + x.v, 0), base = Math.max(somaF, somaD, 0.01);
    // o destino aberto vai primeiro (à esquerda, como o Livre no computador) e desce como um cano até os itens dele
    const dAb = (abrir && dest.find((x) => x.nome === abrir)) || dest.find((x) => x.nome === d0.nome) || dest[0];
    const ordem = (dAb ? [dAb] : []).concat(dest.filter((x) => x !== dAb));
    const sc = Math.min(escala(fontes, W), escala(ordem, W), W / base);
    let y = 0;
    out.titulos.push({ x: 0, y: y + 14, t: 'De onde veio', forte: true, v: F.total }); y += 24;

    // 1. entradas: rótulos em cima, barras, e as faixas descem até o dinheiro do mês
    const rf = linha(fontes, sc, null, W);
    const lf = rf.map((r) => rotulo(r, r.nome, r.v, pctDe(r.v, F.total), 'f:' + r.nome, 'e|' + r.nome));
    const nLf = colocar(lf, 0, W);
    y += nLf * alturaLinha(lf) + 4;
    const yF = y;
    assentar(lf, yF - 4, true, yF);
    rf.forEach((r) => out.blocos.push({ x: n2(r.x), y: yF, w: n2(r.w), h: nW, cor: r.cor, chave: 'f', nome: r.nome, k: 'e|' + r.nome }));
    const wM = base * sc, xM = Math.max(0, (W - wM) / 2), yM = yF + nW + FX;
    let off = 0;
    rf.forEach((r) => {
      const g = desce(r.x, r.wf, yF + nW, xM + off, r.wf, yM);
      out.faixas.push({ de: 'f', nome: r.nome, cor: r.cor, x1: n2(r.x), x2: n2(xM + off), y1: yF + nW, y2: yM, h: r.wf, v: r.v, dn: 'f:' + r.nome, gn: '', k: 'e', d: g.d, dc: g.dc });
      off += r.wf;
    });
    // 2. o dinheiro do mês: uma barra larga, com o nome e o valor dentro
    const anM = 'm:' + nomeMeio;
    out.blocos.push({ x: n2(xM), y: yM, w: n2(wM), h: MH, cor: 'dest', chave: 'm', nome: nomeMeio, k: 'm' });
    const vM = brl0(F.total), cabeM = caber(nomeMeio, 12, true, Math.max(30, wM - 24 - larg(vM, 12, true)));
    out.titulos.push({ x: n2(xM + 8), y: yM + 16, t: cabeM, forte: true, dentro: true, an: anM });
    out.titulos.push({ x: n2(xM + wM - 8), y: yM + 16, t: vM, forte: true, dentro: true, fim: true, an: anM });

    // 3. destinos: as faixas descem do dinheiro do mês até a barra de cada um; rótulos embaixo
    const yD = yM + MH + FX;
    const rd = linha(ordem, sc, null, W);
    off = 0;
    rd.forEach((r) => {
      const g = desce(xM + off, r.wf, yM + MH, r.x, r.wf, yD);
      out.blocos.push({ x: n2(r.x), y: yD, w: n2(r.w), h: nW, cor: r.cor, chave: 'd', nome: r.nome, k: 'c1|' + r.nome });
      out.faixas.push({ de: 'd', nome: r.nome, cor: r.cor, x1: n2(xM + off), x2: n2(r.x), y1: yM + MH, y2: yD, h: r.wf, v: r.v, dn: r.nome, gn: '', k: 'c1', d: g.d, dc: g.dc });
      off += r.wf;
    });
    // o destino aberto afunila num cano fino logo abaixo da barra dele; os rótulos dos outros ficam à direita do cano
    const FN = 16, rAb = dAb ? rd[0] : null, pw = rAb ? Math.min(rAb.w, 14) : 0, xLiv = rAb ? rAb.x + pw + 10 : 0;
    const ld = rd.filter((r) => r !== rAb).map((r) => rotulo(r, r.nome, r.v, pctDe(r.v, F.total), 'd:' + r.nome, 'c1|' + r.nome));
    const nLd = colocar(ld, xLiv, W);
    y = yD + nW + FN + 4;
    assentar(ld, y, false, yD + nW);
    y += nLd * alturaLinha(ld);

    // 4. destino aberto: o cano dele desce ao lado do título e se abre (como uma lupa) nos itens, na largura toda
    let itens = [];
    if (dAb && dAb.nome === d0.nome) itens = (F.grupos || []).filter((g) => g.v >= 0.5).map((g) => ({ nome: g.nome, v: g.v, livre: !!g.livre, cor: g.livre ? 'livre' : 'consumo', chave: 'g', an: g.nome, de: 'g', dn: d0.nome, gn: g.nome, base: g.livre ? 0 : d0.v }));
    else if (dAb) itens = abertura(F, dAb.nome, dAb.v, MUITOS.includes(dAb.nome) ? 12 : 6).filter((x) => x.v >= 0.5).map((x) => ({ nome: x.nome, v: x.v, cor: dAb.cor, chave: 'd', an: '', de: 'd', dn: dAb.nome, gn: x.nome, base: dAb.v, filhos: x.filhos }));
    const soma = itens.reduce((a, x) => a + x.v, 0);
    out.aberto = abrir && dAb ? dAb.nome : '';
    if (dAb) {
      const wT = W - xLiv, vT = brl0(dAb.v) + pctDe(dAb.v, F.total);
      out.titulos.push({ x: n2(xLiv), y: y + 16, t: caber('Dentro de ' + dAb.nome, 13, true, Math.max(40, wT - larg(vT, 12, true) - 10)), titulo: 'Dentro de ' + dAb.nome, forte: true, v: dAb.v, pct: pctDe(dAb.v, F.total), an: 'd:' + dAb.nome });
      out.titulos.push({ x: n2(xLiv), y: y + 33, t: caber(abrir ? 'Toque de novo para voltar ao Livre.' : 'Toque num destino para abrir os itens dele.', 11, false, wT) });
      const yS = y + 44;
      // o cano: a barra do destino aberto afunila e desce até a lupa
      const y0 = yD + nW, y1 = y0 + FN;
      out.cano = { x: rAb.x, w: pw, y1, y2: yS };
      out.tronco.push({ d: `M${n2(rAb.x)},${n2(y0)} L${n2(rAb.x + rAb.w)},${n2(y0)} C${n2(rAb.x + rAb.w)},${n2(y0 + FN * 0.6)} ${n2(rAb.x + pw)},${n2(y1 - FN * 0.6)} ${n2(rAb.x + pw)},${n2(y1)} L${n2(rAb.x + pw)},${n2(yS)} L${n2(rAb.x)},${n2(yS)} Z`, cor: dAb.cor, k: 't2', an: 'd:' + dAb.nome });
      if (itens.length && Math.abs(soma - dAb.v) <= 0.5) {
        const yI = yS + FX + 8, sc2 = escala(itens, W), ri = linha(itens, sc2, null, W);
        let o = 0;
        ri.forEach((r) => {
          const wa = r.v * (pw / Math.max(dAb.v, 0.01)), g = desce(rAb.x + o, wa, yS, r.x, r.wf, yI);
          out.blocos.push({ x: n2(r.x), y: yI, w: n2(r.w), h: nW, cor: r.cor, chave: r.chave, nome: r.an || dAb.nome, sub: r.nome, k: 'c2:' + dAb.nome + '|' + r.nome });
          out.faixas.push({ de: r.de, nome: r.de === 'g' ? r.nome : dAb.nome, cor: r.cor, x1: n2(rAb.x + o), x2: n2(r.x), y1: yS, y2: yI, h: r.wf, v: r.v, dn: r.dn, gn: r.gn || '', k: 'c2', d: g.d, dc: g.dc });
          o += wa;
        });
        const li = ri.map((r) => rotulo(r, r.nome, r.v, pctDe(r.v, r.base), r.an ? r.chave + ':' + r.an : '', 'c2:' + dAb.nome + '|' + r.nome, { livre: !!r.livre, forte: !!r.filhos }));
        const nLi = colocar(li, 0, W);
        y = yI + nW + 6;
        assentar(li, y, false, yI + nW);
        y += nLi * alturaLinha(li);
        // v1.07 · barras intermediárias: de cada galho (classe, Investir previsto) desce um cano até os ativos dele
        const nos = ri.filter((r) => r.filhos && Object.keys(r.filhos).length);
        if (nos.length) {
          const yC = y + 6, yJ = yC + FX, fil = [];
          nos.forEach((r) => maiores(r.filhos, 8, 'Outros', r.v).forEach((c) => fil.push({ nome: c.nome, v: c.v, pai: r, cor: r.cor })));
          const sc3 = escala(fil, W), rj = linha(fil, sc3, null, W), cano = new Map();
          nos.forEach((r) => {
            const cw = Math.min(r.w, 14), y0 = yI + nW, y1 = Math.min(yC, y0 + 10);
            cano.set(r, { x: r.x, w: cw, o: 0 });
            out.tronco.push({ d: `M${n2(r.x)},${n2(y0)} L${n2(r.x + r.w)},${n2(y0)} C${n2(r.x + r.w)},${n2(y0 + 6)} ${n2(r.x + cw)},${n2(y1 - 4)} ${n2(r.x + cw)},${n2(y1)} L${n2(r.x + cw)},${n2(yC)} L${n2(r.x)},${n2(yC)} Z`, cor: r.cor, k: 't3|' + r.nome, an: 'd:' + dAb.nome });
          });
          rj.forEach((c) => {
            const k = cano.get(c.pai), wa = c.v * (k.w / Math.max(c.pai.v, 0.01)), g = desce(k.x + k.o, wa, yC, c.x, c.wf, yJ);
            out.blocos.push({ x: n2(c.x), y: yJ, w: n2(c.w), h: nW, cor: c.cor, chave: 'd', nome: dAb.nome, sub: c.pai.nome + ' · ' + c.nome, k: 'c3:' + c.pai.nome + '|' + c.nome });
            out.faixas.push({ de: 'd', nome: dAb.nome, cor: c.cor, x1: n2(k.x + k.o), x2: n2(c.x), y1: yC, y2: yJ, h: c.wf, v: c.v, dn: dAb.nome, gn: c.pai.nome, k: 'c3', d: g.d, dc: g.dc });
            k.o += wa;
          });
          const lj = rj.map((c) => rotulo(c, c.nome, c.v, pctDe(c.v, c.pai.v), '', 'c3:' + c.pai.nome + '|' + c.nome));
          const nLj = colocar(lj, 0, W);
          y = yJ + nW + 6;
          assentar(lj, y, false, yJ + nW);
          y += nLj * alturaLinha(lj);
        }
      } else {
        out.titulos.push({ x: n2(xLiv), y: yS + 4, t: 'Sem itens para abrir neste destino.' }); y = yS + 12;
      }
    }
    out.H = Math.ceil(y + 6);
    return out;
  }

  const api = { calcular, previstoDaProjecao, detalharAportes, layout, layoutLargo, layoutCel, dicaDe, maiores, abertura };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Fluxo = api;
})(typeof window !== 'undefined' ? window : globalThis);
