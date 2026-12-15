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
    // compras no Brasil, com o mesmo desconto dos rendimentos parados do plano
    const rend = {}; (dados.carteiraRendimentos || []).forEach((r) => { if (r.aporte) rend[r.aporte] = (rend[r.aporte] || 0) + (+r.rendBR || 0); });
    const P = dados.carteiraPlano; if (P && P.rendBR) rend[P.nome] = Math.max(rend[P.nome] || 0, P.rendBR);
    const resto = { ...rend };
    (dados.carteiraCompras || []).forEach((c) => {
      const mes = (c.data || '').slice(0, 7); let v = +c.valor || 0; if (mes < Ap.MES_INICIO || !v || ext(c.ticker)) return;
      if (v > 0 && resto[c.aporte] > 0) { const u = Math.min(v, resto[c.aporte]); v -= u; resto[c.aporte] -= u; }
      if (noP[mes]) add(String(c.ticker || '').trim() || '(sem ticker)', v);
    });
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

  // mesFim: período de vários meses (semestre), como o PeriodoDoPainel da planilha; vazio = só o mês
  function calcular(dados, res, hoje, mes, mesFim) {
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

    // 4. sobra que chega, ajuste, outras entradas, resgates
    let saldoAnt = 0, arrPrev = 0, projetado = false, nomeSaldo = '', ajuste = 0, ajuste1 = 0;
    if (mes <= mesSeg) {
      if (lp) {
        const bs = lp.saldoAnterior || 0, aj = lp.ajuste || 0; saldoAnt = bs + aj;
        if (mes === mesSeg) {
          const rc = res.ritmo && res.ritmo.meses && res.ritmo.meses[mesHoje];
          if (rc && typeof rc.restantePrevisto === 'number') {
            const rest = rc.restantePrevisto;
            if (bs - rest >= 0) saldoAnt = bs - rest + aj; else { saldoAnt = aj; arrPrev = rest - bs; }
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
    if (resgCx < 0) resgCx = 0; if (saldoAnt < 0) saldoAnt = 0; if (arrPrev < 0) arrPrev = 0; if (faltou < 0) faltou = 0;
    let resgInv = 0, reemb = 0;
    if (inv < 0) { resgInv = -inv; inv = 0; }
    if (cx < 0) cx = 0;

    // 5. grupos do consumo: os maiores + "Outros"
    let consNet = 0; Object.keys(grupos).forEach((k) => { consNet += grupos[k]; });
    const gList = maiores(grupos, MAX_GRUPOS, 'Outros', consNet);
    let mostrado = 0; gList.forEach((x) => { mostrado += x.v; });
    if (mostrado - consNet > 0.005) reemb = mostrado - consNet;
    if (parc < 0) { reemb -= parc; parc = 0; }
    if (ass < 0) { reemb -= ass; ass = 0; }

    // 6. fecha a conta
    let s = 0; Object.keys(fontes).forEach((k) => { s += fontes[k]; });
    s += saldoAnt + ganhos + resgCx + resgInv + reemb + faltou;
    if (ajuste > 0) s += ajuste;
    let d = inv + prevInv + cx + prevCx + ass + parc + arr + arrPrev + mostrado;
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
      projetado, nomeLivre, nomeAlem, atual, soma: { s, d }, grupoLista: grupos, aporteAtivo,
    };
  }

  // Itens de um destino (Parcelas, Caixinhas...) para abrir em faixas na 4ª coluna: os 3 maiores + "Outros".
  // Só abre se os itens forem todos positivos e somarem o valor do bloco (senão a faixa não fecharia).
  function abertura(F, nome, v, k) {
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
    const dAb = abrir && abrir !== F.destinos[0].nome ? dest.find((x) => x.nome === abrir) : null, sub = dAb ? abertura(F, dAb.nome, dAb.v) : [], nS = sub.length;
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
        const rows = its.map((x) => { const h = Math.max(x.livre ? 6 : 2.5, x.v * sc); return { ...x, de: dd.nome, cor: x.livre ? 'livre' : dd.nome === d0.nome ? 'consumo' : dd.cor, h, slot: Math.max(h, ROW) }; });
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
      const out = { ...base, larga: true, H, LW, grupos: [], sub: [], aberto: '' };
      out.faixas = base.faixas.slice();
      blocos.forEach((b) => {
        let y = b.y, o = 0;
        b.rows.forEach((r) => {
          out.grupos.push({ ...r, y, cy: y + Math.max(r.h, ROW) / 2 });
          out.faixas.push({ de: b.dd.nome === d0.nome ? 'g' : 'd', nome: b.dd.nome === d0.nome ? r.nome : b.dd.nome, cor: r.cor, x1: xc[2] + nW, y1: b.dd.y + o, x2: xc[3], y2: y, h: r.v * sc, dn: b.dd.nome, gn: r.nome });
          o += r.v * sc; y += r.slot + G4;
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
    return { titulo, linhas: l.slice(0, 8), mais: l.length > 8 ? { n: l.length - 8, v: l.slice(8).reduce((s, x) => s + x[1], 0) } : null, total: l.reduce((s, x) => s + x[1], 0) };
  }

  // v0.80 · Layout do celular (largura < 520): o fluxo inteiro num desenho só, de cima para baixo, sem partes soltas.
  // Um "cano" à esquerda leva o dinheiro: cada entrada chega da direita e engrossa o cano; no meio ele é o dinheiro do mês
  // inteiro; depois cada destino sai para a direita e o cano afina; o destino aberto (sem escolha, o Livre p/ o mês) segue
  // no cano, que abre como uma lupa e se reparte nos itens dele. Os rótulos ficam sempre na coluna da direita, inteiros,
  // um por linha de altura própria (nunca encostam), e as faixas só passam na faixa entre o cano e os blocos.
  // Os números são os mesmos do calcular(): só muda o desenho. medir(texto, px, negrito) devolve a largura do texto
  // (no navegador, um canvas com a fonte do app); sem ela, uma estimativa folgada.
  function layoutCel(F, W, abrir, medir) {
    const nW = 12, ROW = 32, G4 = 6, d0 = F.destinos[0];
    const larg = medir || ((t, px, b) => String(t).length * px * (b ? 0.62 : 0.58));
    const xB = Math.round(Math.max(96, Math.min(150, W * 0.33))), xL = xB + nW + 8, wL = W - xL;
    const Tm = Math.round(Math.min(64, xB * 0.48)), xT = Tm + 10;       // largura máxima do cano e onde começam os títulos
    const caber = (t, px, b, w) => { t = String(t); if (larg(t, px, b) <= w) return t; let n = t.length; while (n > 1 && larg(t.slice(0, n) + '…', px, b) > w) n--; return t.slice(0, n) + '…'; };
    const out = { cel: true, nW, xB, xL, W, Tm, titulos: [], lista: [], blocos: [], faixas: [], tronco: [], rotulos: [], aberto: '', caber };
    const n2 = (v) => Math.round(v * 10) / 10;
    const pctDe = (v, base) => { if (!(base > 0)) return ''; const p = v / base * 100; return ' · ' + (p > 0 && p < 1 ? '<1' : Math.round(p)) + '%'; };
    // faixa que CHEGA ao cano (entrada): do bloco (xB, yN..yN+w) até a fatia [a, b] do cano na altura yj
    const chega = (a, b, yj, yN, w) => {
      const k = 0.55, ya = yN + w;
      return { d: `M${n2(xB)},${n2(yN)} C${n2(xB - k * (xB - a))},${n2(yN)} ${n2(a)},${n2(yN + k * (yj - yN))} ${n2(a)},${n2(yj)} L${n2(b)},${n2(yj)} C${n2(b)},${n2(ya + k * (yj - ya))} ${n2(xB - k * (xB - b))},${n2(ya)} ${n2(xB)},${n2(ya)} Z`,
        dc: `M${n2(xB)},${n2(yN + w / 2)} C${n2(xB - k * (xB - (a + b) / 2))},${n2(yN + w / 2)} ${n2((a + b) / 2)},${n2(yN + w / 2 + k * (yj - yN - w / 2))} ${n2((a + b) / 2)},${n2(yj)}` };
    };
    // faixa que SAI do cano (destino ou item): da fatia [a, b] na altura yc até o bloco (xB, yN..yN+w)
    const sai = (a, b, yc, yN, w) => {
      const k = 0.55, ya = yN + w;
      return { d: `M${n2(b)},${n2(yc)} C${n2(b)},${n2(yc + k * (yN - yc))} ${n2(xB - k * (xB - b))},${n2(yN)} ${n2(xB)},${n2(yN)} L${n2(xB)},${n2(ya)} C${n2(xB - k * (xB - a))},${n2(ya)} ${n2(a)},${n2(yc + k * (ya - yc))} ${n2(a)},${n2(yc)} Z`,
        dc: `M${n2((a + b) / 2)},${n2(yc)} C${n2((a + b) / 2)},${n2(yc + k * (yN + w / 2 - yc))} ${n2(xB - k * (xB - (a + b) / 2))},${n2(yN + w / 2)} ${n2(xB)},${n2(yN + w / 2)}` };
    };
    // linhas de uma parte: cada item numa linha de altura própria; o bloco no meio da linha
    const linhas = (itens, sc, y0) => { let y = y0; return itens.map((x) => { const h = Math.max(x.livre ? 4 : 1.5, x.v * sc), slot = Math.max(h + 8, ROW), r = { ...x, h, w: x.v * sc, yN: y + (slot - h) / 2, cy: y + slot / 2, y, slot }; y += slot + G4; return r; }); };
    let y = 0;

    // 1. entradas: chegam ao cano pela direita, uma depois da outra, e o cano engrossa
    const fontes = F.fontes.filter((x) => x.v >= 0.5), dest = F.destinos.filter((x) => x.v >= 0.5);
    const somaF = fontes.reduce((a, x) => a + x.v, 0), somaD = dest.reduce((a, x) => a + x.v, 0), base = Math.max(somaF, somaD, 0.01);
    const sc = Tm / base;
    out.titulos.push({ x: 0, y: y + 14, t: 'De onde veio', forte: true, v: F.total }); y += 26;
    const rf = linhas(fontes, sc, y);
    const parede = [];                                                   // [y, largura do cano a partir daqui]
    let T = 0, yj = 0;
    rf.forEach((r, i) => {
      out.blocos.push({ x: xB, y: r.yN, h: r.h, cor: r.cor, chave: 'f', nome: r.nome, k: 'e|' + r.nome });
      yj = Math.max(r.yN + r.h + 12, yj + 2);
      const a = T, b = T + r.w, g = chega(a, b, yj, r.yN, r.w);
      out.faixas.push({ de: 'f', nome: r.nome, cor: r.cor, x1: n2(a), x2: xB, y1: yj, y2: r.yN, h: r.w, v: r.v, dn: 'f:' + r.nome, gn: '', k: 'e', d: g.d, dc: g.dc });
      out.rotulos.push({ x: xL, cy: r.cy, nome: caber(r.nome, 12, true, wL), titulo: r.nome, valor: r.v, pct: pctDe(r.v, F.total), an: 'f:' + r.nome, k: 'e|' + r.nome });
      parede.push([yj, b]); T = b;
      y = r.y + r.slot + G4;
    });
    y = Math.max(y - G4, yj) + 10;
    // 2. o dinheiro do mês inteiro no cano
    out.titulos.push({ x: xT, y: y + 14, t: 'Dinheiro do mês', forte: true, v: F.total, an: 'm:' + ((F.mFaltou > 0.005 ? 'Gasto do ' : 'Dinheiro do ') + 'mês') });
    y += 26;
    out.titulos.push({ x: xT, y: y + 12, t: 'Para onde foi', forte: true }); y += 22;
    // 3. destinos: saem para a direita e o cano afina; o aberto fica por último e segue no cano
    const dAb = (abrir && dest.find((x) => x.nome === abrir)) || dest.find((x) => x.nome === d0.nome) || dest[dest.length - 1];
    const ordem = dest.filter((x) => x !== dAb).concat(dAb ? [dAb] : []);
    const rd = linhas(ordem.map((d) => ({ ...d })), sc, y);
    let yc = y;
    rd.forEach((r) => {
      const aberto = r.nome === (dAb && dAb.nome);
      if (aberto) {                                                       // segue no cano: rótulo ao lado do cano, sem bloco
        out.rotulos.push({ x: xT, cy: r.cy, nome: caber(r.nome, 12, true, W - xT), titulo: r.nome, valor: r.v, pct: pctDe(r.v, F.total), an: 'd:' + r.nome, forte: true, segue: true, k: 'c1|' + r.nome });
        return;
      }
      yc = Math.max(r.yN - 14, yc + 2);
      const b = T, a = Math.max(0, T - r.w), g = sai(a, b, yc, r.yN, r.w);
      out.blocos.push({ x: xB, y: r.yN, h: r.h, cor: r.cor, chave: 'd', nome: r.nome, k: 'c1|' + r.nome });
      out.faixas.push({ de: 'd', nome: r.nome, cor: r.cor, x1: n2(a), x2: xB, y1: yc, y2: r.yN, h: r.w, v: r.v, dn: r.nome, gn: '', k: 'c1', d: g.d, dc: g.dc });
      out.rotulos.push({ x: xL, cy: r.cy, nome: caber(r.nome, 12, true, wL), titulo: r.nome, valor: r.v, pct: pctDe(r.v, F.total), an: 'd:' + r.nome, k: 'c1|' + r.nome });
      parede.push([yc, a]); T = a;
    });
    const ultimo = rd[rd.length - 1];
    y = ultimo ? ultimo.y + ultimo.slot : y;
    // o cano da parte de cima: parede da direita em degraus (cresce nas entradas, afina nos destinos)
    if (parede.length) {
      const y0 = parede[0][0];
      let d = `M0,${n2(y0)}`; parede.forEach(([py, w], i) => { if (i) d += ` L${n2(parede[i - 1][1])},${n2(py)}`; d += ` L${n2(w)},${n2(py)}`; });
      d += ` L${n2(T)},${n2(y)} L0,${n2(y)} Z`;
      out.tronco.push({ d, cor: 'dest', k: 't1', an: 'm:' + ((F.mFaltou > 0.005 ? 'Gasto do ' : 'Dinheiro do ') + 'mês') });
    }
    // 4. destino aberto: o cano abre como uma lupa e se reparte nos itens
    let itens = [];
    if (dAb && dAb.nome === d0.nome) itens = (F.grupos || []).filter((g) => g.v >= 0.5).map((g) => ({ nome: g.nome, v: g.v, livre: !!g.livre, cor: g.livre ? 'livre' : 'consumo', chave: 'g', an: g.nome, de: 'g', dn: d0.nome, gn: g.nome, base: g.livre ? 0 : d0.v }));
    else if (dAb) itens = abertura(F, dAb.nome, dAb.v, 6).filter((x) => x.v >= 0.5).map((x) => ({ nome: x.nome, v: x.v, cor: dAb.cor, chave: 'd', an: '', de: 'd', dn: dAb.nome, gn: x.nome, base: dAb.v }));
    const soma = itens.reduce((a, x) => a + x.v, 0);
    out.aberto = abrir && dAb ? dAb.nome : '';
    if (dAb) {
      out.titulos.push({ x: xT, y: y + 16, t: 'Dentro de ' + dAb.nome, forte: true, v: dAb.v });
      out.titulos.push({ x: xT, y: y + 33, t: abrir ? 'Toque de novo para voltar ao Livre.' : 'Toque num destino para abrir os itens dele.' });
      const yF0 = y, yF1 = y + 44, w0 = T;
      y = yF1 + 6;
      if (itens.length && Math.abs(soma - dAb.v) <= 0.5) {
        const sc2 = Tm / Math.max(soma, 0.01), ri = linhas(itens, sc2, y);
        let T2 = Tm, yc2 = y;
        const par2 = [];
        ri.forEach((r) => {
          yc2 = Math.max(r.yN - 14, yc2 + 2);
          const b = T2, a = Math.max(0, T2 - r.w), g = sai(a, b, yc2, r.yN, r.w);
          out.blocos.push({ x: xB, y: r.yN, h: r.h, cor: r.cor, chave: r.chave, nome: r.an || dAb.nome, sub: r.nome, k: 'c2:' + dAb.nome + '|' + r.nome });
          out.faixas.push({ de: r.de, nome: r.de === 'g' ? r.nome : dAb.nome, cor: r.cor, x1: n2(a), x2: xB, y1: yc2, y2: r.yN, h: r.w, v: r.v, dn: r.dn, gn: r.gn || '', k: 'c2', d: g.d, dc: g.dc });
          out.rotulos.push({ x: xL, cy: r.cy, nome: caber(r.nome, 12, true, wL), titulo: r.nome, valor: r.v, pct: pctDe(r.v, r.base), an: r.an ? r.chave + ':' + r.an : '', livre: !!r.livre, k: 'c2:' + dAb.nome + '|' + r.nome });
          par2.push([yc2, a]); T2 = a;
        });
        const fim = ri.length ? ri[ri.length - 1].y + ri[ri.length - 1].slot : y;
        // lupa: o cano do destino (largura w0) abre até a largura cheia; depois afina em degraus a cada item
        let d = `M0,${n2(yF0)} L${n2(w0)},${n2(yF0)} C${n2(w0)},${n2(yF0 + 22)} ${n2(Tm)},${n2(yF1 - 22)} ${n2(Tm)},${n2(yF1)}`;
        let wAnt = Tm; par2.forEach(([py, w]) => { d += ` L${n2(wAnt)},${n2(py)} L${n2(w)},${n2(py)}`; wAnt = w; });
        d += ` L${n2(T2)},${n2(fim)} L0,${n2(fim)} Z`;
        out.tronco.push({ d, cor: dAb.cor, k: 't2', an: 'd:' + dAb.nome });
        y = fim;
      } else {
        out.tronco.push({ d: `M0,${n2(yF0)} L${n2(w0)},${n2(yF0)} L${n2(w0)},${n2(yF0 + 10)} Q${n2(w0 / 2)},${n2(yF0 + 18)} 0,${n2(yF0 + 10)} Z`, cor: dAb.cor, k: 't2', an: 'd:' + dAb.nome });
        out.titulos.push({ x: xT, y: yF1 + 6, t: 'Sem itens para abrir neste destino.' }); y = yF1 + 14;
      }
    }
    out.H = Math.ceil(y + 6);
    return out;
  }

  const api = { calcular, detalharAportes, layout, layoutLargo, layoutCel, dicaDe, maiores, abertura };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Fluxo = api;
})(typeof window !== 'undefined' ? window : globalThis);
