// Fluxo do dinheiro (porte do ModuloFluxo, parte de cálculo): de onde veio e para onde foi, de um mês (o app só tem o mês, sem semestre).
// Colunas: entradas -> total do mês -> destinos (Livre, Parcelas, Arrasto, Assinaturas, Caixinhas, Investimentos...) -> grupos do consumo.
// Mesmas regras da cascata: pago por caixinha fica fora, "(transbordo)" de compra de antes do mês = Arrasto, "(n/m)" = Parcelas.
// A conta fecha por construção; até o mês atual o "Não usado" é conferido com a Sobra do Painel (aviso se não bater).
(function (root) {
  'use strict';
  const M_ = () => (typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Motor);
  const V_ = () => (typeof module !== 'undefined' && module.exports ? require('./virada.js') : root.Virada);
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
      projetado, nomeLivre, nomeAlem, atual, soma: { s, d }, grupoLista: grupos,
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

  const api = { calcular, layout, layoutLargo, dicaDe, maiores, abertura };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Fluxo = api;
})(typeof window !== 'undefined' ? window : globalThis);
