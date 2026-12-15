// Tendência do orçamento (porte de ModuloOrcamentoPainel.bas): 6 meses de gasto real empilhado
// (Fixos, Essencial, Escolha, pago por caixinha), traço da renda, guardado hachurado, escala até o maior
// salário dos últimos 12 meses e 3 cartões: GASTO REAL, RIGIDEZ e DIAS À FRENTE.
// calcular() devolve os números; html() desenha (SVG + cartões); os textos "dica" ficam em T.dicas.
(function (root) {
  'use strict';
  const NMES = 6;
  const MC = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const ML = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const INICIO_PADRAO = '2026-10';
  const mesDelta = (ch, d) => { const t = (+ch.slice(0, 4)) * 12 + (+ch.slice(5, 7) - 1) + d; return Math.floor(t / 12) + '-' + String(t % 12 + 1).padStart(2, '0'); };
  const curto = (ch) => MC[+ch.slice(5, 7) - 1];
  const longo = (ch) => ML[+ch.slice(5, 7) - 1] + ' ' + ch.slice(0, 4);
  const arr = (x) => Math.floor(x + 0.5 + 1e-9);                     // Format("0"): arredonda metade para cima
  const f0 = (v) => { const n = arr(Math.abs(v)), s = String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); return (v < 0 && n ? '−' : '') + s; };
  const pc0 = (v) => f0(v * 100) + '%';
  const sinalPct = (v) => (arr(v * 100) > 0 ? '+' + pc0(v) : arr(v * 100) < 0 ? '−' + pc0(-v) : '0%');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // Opções (nomes ocultos cfg_Orc* da planilha, gravados em dados.orcCfg; sem eles valem os padrões do VBA)
  function opcoes(dados) {
    const c = (dados && dados.orcCfg) || {};
    let inicio = INICIO_PADRAO;
    if (typeof c.inicio === 'string' && /^\d{4}-\d{2}$/.test(c.inicio)) inicio = c.inicio;
    let media = 3; if (+c.media >= 1 && +c.media <= 12) media = Math.trunc(+c.media);
    let meta = 30; if (+c.meta >= 5 && +c.meta <= 180) meta = Math.trunc(+c.meta);
    return { inicio, media, comAssin: String(c.assin) === '1', meta };
  }

  function calcular(dados, res, hoje, mesEscolhido) {
    const atual = hoje.slice(0, 7), op = opcoes(dados);
    let fim = mesEscolhido || atual; if (fim > atual) fim = atual;
    const painel = {}; res.painel.forEach((l) => { painel[l.mes] = l; });
    const soma = {};
    res.distribuicao.forEach((x) => { const k = x.mes + '|' + x.orcamento; soma[k] = (soma[k] || 0) + x.valor; });
    const nat = (ch, n) => Math.max(0, soma[ch + '|' + n] || 0);
    const renda = (ch) => { const l = painel[ch]; let r = l ? l.renda : 0; if (!r) r = res.renda.ultimoSalarioAte(ch); return r; };
    const meses = [];
    for (let i = 1; i <= NMES; i++) {
      const ch = mesDelta(fim, -(NMES - i));
      const m = { ch, F: nat(ch, 'Fixos'), E: nat(ch, 'Essencial'), S: nat(ch, 'Escolha'), C: nat(ch, 'Pago por caixinha'), R: renda(ch), ok: ch >= op.inicio, andamento: ch === atual };
      m.g = m.F + m.E + m.S + m.C;
      meses.push(m);
    }
    const u = meses[NMES - 1];
    // escala: o maior salário dos últimos 12 meses (nunca abaixo do maior gasto)
    let vMax = 0;
    for (let k = 0; k < 12; k++) vMax = Math.max(vMax, res.renda.ultimoSalarioAte(mesDelta(fim, -k)));
    meses.forEach((m) => { if (m.g > vMax) vMax = m.g; });
    if (vMax <= 0) meses.forEach((m) => { if (m.R > vMax) vMax = m.R; });
    if (vMax <= 0) vMax = 1;
    // médias: meses completos e fechados antes do último
    let mG = 0, mRig = 0, nMed = 0;
    for (let j = NMES - 2; j >= 0; j--) {
      const m = meses[j];
      if (m.ok && !m.andamento && m.R > 0) { mG += m.g; mRig += (m.F + m.E) / m.R; nMed++; if (nMed >= op.media) break; }
    }
    if (nMed > 0) { mG /= nMed; mRig /= nMed; }
    const g6 = u.g, rig6 = u.R > 0 ? (u.F + u.E) / u.R : 0;
    let ultBase = '';
    for (let j = NMES - 2; j >= 0; j--) if (meses[j].ok && !meses[j].andamento) { ultBase = curto(meses[j].ch); break; }
    // dias à frente
    let somaC = 0, nBase = 0;
    for (let k = 0; k <= 36; k++) {
      const ch = mesDelta(fim, -k);
      if (ch < op.inicio) break;
      if (ch < atual) { const l = painel[ch]; if (l) { somaC += l.consumo || 0; if (op.comAssin) somaC += l.assinaturas || 0; } nBase++; if (nBase >= op.media) break; }
    }
    const lf = painel[fim];
    let livre = lf ? (lf.saldoAnterior || 0) + (lf.ajuste || 0) : 0; if (livre < 0) livre = 0;
    let proxLivre = lf ? lf.sobra || 0 : 0;
    if (fim === atual) {
      const prox = painel[mesDelta(fim, 1)], rc = res.ritmo && res.ritmo.meses && res.ritmo.meses[atual];
      if (prox && rc && typeof rc.restantePrevisto === 'number') {
        const base = prox.saldoAnterior || 0, aj = prox.ajuste || 0, rest = rc.restantePrevisto;
        proxLivre = base - rest >= 0 ? base - rest + aj : aj;
      }
    }
    if (proxLivre < 0) proxLivre = 0;
    let diario = 0, dias = 0, proxD = 0;
    if (nBase > 0) { diario = somaC / nBase / 30; if (diario > 0) { dias = livre / diario; proxD = proxLivre / diario; } }
    const temDias = nBase > 0 && diario > 0;
    const nomeMes = curto(fim);
    const plano = (typeof Virada !== 'undefined' ? Virada : (typeof require === 'function' ? require('./virada.js') : null));
    const estPlano = plano ? plano.planoEstadoCurto(dados, fim, hoje) : '';

    // cartões
    const cGasto = { rot: 'Gasto real', dir: '', corDir: 'sub', val: 'R$ ' + f0(g6), un: u.R > 0 ? pc0(g6 / u.R) + ' da renda' : '', sub: 'inclui pago por caixinha' };
    if (u.andamento) cGasto.dir = 'até dia ' + (+hoje.slice(8, 10));
    else if (nMed > 0 && mG > 0) { cGasto.dir = sinalPct(g6 / mG - 1) + (nMed === 1 ? ' × ' + ultBase : ' × média'); cGasto.corDir = g6 > mG ? 'ruim' : 'bom'; }
    const cRig = { rot: 'Rigidez', dir: '', corDir: 'sub', val: pc0(rig6), un: 'da renda', sub: 'Fixos + Essencial' };
    if (u.andamento) cRig.dir = 'parcial'; else if (nMed === 1) cRig.dir = ultBase + ' ' + pc0(mRig); else if (nMed > 1) cRig.dir = 'média ' + pc0(mRig);
    const cDias = { rot: 'Dias à frente', dir: '', corDir: 'sub', val: '—', un: '', sub: 'ainda sem mês completo', barra: -1, meta: op.meta };
    if (temDias) {
      cDias.barra = dias; cDias.val = String(arr(dias)); cDias.un = arr(dias) === 1 ? 'dia' : 'dias';
      cDias.sub = 'R$ ' + f0(livre) + ' livre ao entrar em ' + nomeMes;
      if (u.andamento) { cDias.dir = curto(mesDelta(fim, 1)) + ' ≈ ' + arr(proxD); if (proxD > dias) cDias.corDir = 'bom'; } else cDias.dir = 'meta ' + op.meta;
    }

    // dicas (o que a planilha mostra na dica escura)
    const dicas = { meses: {}, gasto: '', rig: '', dias: '' };
    meses.forEach((m) => {
      const L = longo(m.ch); let d = L[0].toUpperCase() + L.slice(1) + ' · R$ ' + f0(m.g);
      if (m.R > 0) d += '\n' + pc0(m.g / m.R) + ' da renda (R$ ' + f0(m.R) + ')';
      d += '\nFixos ' + f0(m.F) + ' · Essencial ' + f0(m.E) + '\nEscolha ' + f0(m.S) + ' · caixinha ' + f0(m.C);
      if (m.R > m.g) d += '\nGuardado (hachurado) R$ ' + f0(m.R - m.g);
      if (m.R > vMax + 0.5) d += '\nA renda passa do maior salário dos últimos 12 meses: a coluna continua para cima';
      if (!m.ok) d += '\nIncompleto (mês em itálico): o gasto pago por caixinha ainda não era lançado (fica fora das médias)';
      if (m.andamento) d += '\nMês em andamento: até hoje';
      const arrM = painel[m.ch] ? painel[m.ch].arrasto || 0 : 0;                       // v0.69: diz que o Essencial/Escolha inclui o arrasto
      if (arrM >= 0.5) d += '\nEssencial e Escolha incluem R$ ' + f0(arrM) + ' de cartão que veio do mês anterior';
      dicas.meses[m.ch] = d + '\nsem ticket alimentação';
    });
    const LF = longo(fim);
    dicas.gasto = 'Gasto real de ' + LF + ': R$ ' + f0(g6) + '\nFixos R$ ' + f0(u.F) + ' · Essencial R$ ' + f0(u.E) + '\nEscolha R$ ' + f0(u.S) + ' · pago por caixinha R$ ' + f0(u.C) + '\n' + (cGasto.un ? cGasto.un + ' (R$ ' + f0(u.R) + ')\n' : '')
      + (u.andamento ? 'Mês em andamento: valores até hoje\n' : nMed === 1 ? 'Média de 1 mês completo: R$ ' + f0(mG) + '\n' : nMed > 1 ? 'Média de ' + nMed + ' meses completos: R$ ' + f0(mG) + '\n' : '') + 'Fora da planilha: ticket alimentação';
    dicas.rig = 'Rigidez de ' + LF + ': ' + pc0(rig6) + ' da renda\nFixos R$ ' + f0(u.F) + ' + Essencial R$ ' + f0(u.E) + ' = R$ ' + f0(u.F + u.E) + '\nO que já fica comprometido todo mês\nReferência: custos fixos até 50–60% do salário líquido'
      + (u.andamento ? '\nMês em andamento: o Essencial ainda vai subir' : nMed > 0 ? '\nMédia dos meses completos: ' + pc0(mRig) : '');
    dicas.dias = temDias
      ? 'Dias à frente em ' + LF + ': ' + arr(dias) + '\nLivre ao entrar no mês: R$ ' + f0(livre) + ' (conta + caixinha Saldo)\nConsumo de 1 dia: R$ ' + f0(diario) + ' (média de ' + nBase + (nBase === 1 ? ' mês' : ' meses') + (op.comAssin ? ', consumo + assinaturas)' : ', só consumo)')
        + (u.andamento ? '\nSe ' + nomeMes + ' fechar como o Ritmo prevê: ' + cDias.dir + ' dias (R$ ' + f0(proxLivre) + ')' : '') + '\n' + op.meta + ' dias = o mês começa pago com o dinheiro do mês passado\nO gasto pago por caixinha não entra (sai do que você guardou)'
      : 'Dias à frente\nPrecisa de pelo menos 1 mês completo e fechado (desde ' + curto(op.inicio) + '/' + op.inicio.slice(2, 4) + ')';
    return { fim, meses, vMax, nMed, mG, mRig, g6, rig6, dias, livre, diario, proxD, proxLivre, nBase, temDias, op, estPlano, cartoes: { gasto: cGasto, rig: cRig, dias: cDias }, dicas, atual };
  }

  // ---------- desenho ----------
  const COR = {
    1: 'color-mix(in srgb, color-mix(in srgb, var(--bom) 45%, var(--txt)) 90%, var(--card))',
    2: 'var(--acento)',
    3: 'color-mix(in srgb, color-mix(in srgb, var(--caixinha) 20%, var(--ruim) 80%) 80%, var(--card))',
    4: 'color-mix(in srgb, var(--assin) 62%, var(--card))',
  };
  const NOMES_SEG = ['Fixos', 'Essencial', 'Escolha', 'Caixinha'];
  function svg(T, sel) {
    const W = 330, H = 172, slot = (W - 8) / NMES, barW = Math.min(26, slot * 0.6), plotTop = 24, plotBot = 142, labY = 160, kY = (plotBot - plotTop) / T.vMax;
    let g = `<defs><pattern id="tdHach" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="5" height="5" fill="var(--card)"/><rect width="2" height="5" fill="var(--acento)" opacity=".28"/></pattern>
      <linearGradient id="tdFade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--card)" stop-opacity="1"/><stop offset=".5" stop-color="var(--card)" stop-opacity="0"/></linearGradient></defs>`;
    const primOk = T.meses.findIndex((m) => m.ok) + 1;
    T.meses.forEach((m, i) => {
      const xc = 4 + slot * (i + 0.5), x0 = xc - barW / 2, a = m.ok ? 1 : 0.38, YG = plotBot - m.g * kY, cortado = m.R > T.vMax + 0.5, yR = cortado ? plotTop : plotBot - m.R * kY;
      let s = '';
      if (m.R > m.g + 0.5 && YG - yR > 0.75) {
        s += `<rect x="${x0}" y="${yR.toFixed(1)}" width="${barW}" height="${(YG - yR).toFixed(1)}" fill="url(#tdHach)" opacity="${a}"/>`;
        if (cortado) { const hf = Math.min(YG - yR, Math.max(14, 0.42 * (plotBot - plotTop))); s += `<rect x="${x0 - 0.5}" y="${(yR - 0.5).toFixed(1)}" width="${barW + 1}" height="${(hf + 0.5).toFixed(1)}" fill="url(#tdFade)"/>`; }
      }
      const v = [m.F, m.E, m.S, m.C]; let topo = 0; v.forEach((x, k) => { if (x > 0.5) topo = k; });
      let yT = plotBot;
      v.forEach((x, k) => { if (x > 0.5) { const h = x * kY; s += `<rect data-seg="${k + 1}" x="${x0}" y="${(yT - h).toFixed(1)}" width="${barW}" height="${h.toFixed(1)}" fill="${COR[k + 1]}" opacity="${a}" rx="${k === topo ? 2.5 : 0}"/>`; yT -= h; } });
      if (cortado) s += `<text x="${xc}" y="${plotTop - 6}" text-anchor="middle" font-size="11" style="fill:var(--sub)" opacity="${a}">${f0(m.R)} ↑</text>`;
      else if (m.R > 0) {
        s += `<rect x="${x0 - 4}" y="${(yR - 1).toFixed(1)}" width="${barW + 8}" height="2" style="fill:var(--txt)" opacity="${a}"/>`;
        if (YG - yR >= 13) s += `<text x="${xc}" y="${(yR - 3).toFixed(1)}" text-anchor="middle" font-size="11" style="fill:var(--sub)" opacity="${a}">${f0(m.R)}</text>`;
      }
      if (m.g > 0.5) s += `<text x="${xc}" y="${(YG - 3).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" style="fill:var(--txt)" opacity="${a}">${f0(m.g)}</text>`;
      const sel1 = m.ch === sel;
      const rot = !m.ok ? curto(m.ch) : m.R > 0 ? curto(m.ch) + ' · ' + pc0(m.g / m.R) : curto(m.ch);
      s += `<text x="${xc}" y="${labY}" text-anchor="middle" font-size="11" ${sel1 ? 'font-weight="700"' : ''} ${!m.ok ? 'font-style="italic"' : ''} style="fill:${sel1 ? 'var(--txt)' : 'var(--sub)'}" opacity="${m.ok ? 1 : 0.5}">${rot}</text>`;
      g += `<g data-tmes="${m.ch}" data-bv="${Math.round(m.g || 0)}" data-br="${esc(curto(m.ch))}" style="cursor:pointer"><rect x="${(xc - slot / 2).toFixed(1)}" y="0" width="${slot.toFixed(1)}" height="${H}" fill="${sel1 ? 'var(--acento)' : 'transparent'}" opacity=".06"/><g class="bi-g" style="transform-box:view-box;transform-origin:${xc.toFixed(1)}px ${plotBot}px">${s}</g><title>${esc(T.dicas.meses[m.ch])}</title></g>`;
    });
    if (primOk > 1) { const xd = 4 + slot * (primOk - 1); g += `<path d="M${xd.toFixed(1)} ${plotTop} V${labY + 4}" stroke="var(--borda)" stroke-dasharray="3 3"/>`; }
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Tendência do orçamento, últimos 6 meses" data-mi="bi" data-bi-sel="[data-tmes]" data-bi-g=".bi-g" data-bi-o="gasto">${g}</svg>`;
  }
  function cartao(c, chave, dica) {
    const barra = c.barra >= 0 ? `<div class="td-barra"><div style="width:${Math.max(3, Math.min(1, c.barra / c.meta) * 100).toFixed(1)}%"></div><i></i></div>` : '';
    return `<div class="td-cartao" data-tcard="${chave}" data-tip="${esc(esc(dica))}"><div class="td-rot"><span>${c.rot}</span><b class="${c.corDir}">${esc(c.dir)}</b></div>
      <div class="td-val"><b>${esc(c.val)}</b>${c.un ? `<small>${esc(c.un)}</small>` : ''}${barra}</div><div class="td-sub">${esc(c.sub)}</div></div>`;
  }
  function legenda() {
    return NOMES_SEG.map((n, i) => `<span><i style="background:${COR[i + 1]}"></i>${n}</span>`).join('') + '<span><i class="td-ren"></i>renda</span>';
  }
  // sel: mês cujo detalhe aparece embaixo (toque num mês ou num cartão: sel = 'gasto' | 'rig' | 'dias')
  function html(T, sel) {
    const detMes = T.meses.some((m) => m.ch === sel) ? sel : T.fim, det = T.dicas[sel] || T.dicas.meses[detMes];
    return `<div class="tend"><div class="td-cab"><span class="td-tit">Tendência do orçamento</span><span class="td-leg">${legenda()}</span><span class="td-pil">Plano · ${esc(T.estPlano)}</span></div>
      <div class="td-corpo"><div class="td-graf">${svg(T, detMes)}</div><div class="td-cartoes">${cartao(T.cartoes.gasto, 'gasto', T.dicas.gasto)}${cartao(T.cartoes.rig, 'rig', T.dicas.rig)}${cartao(T.cartoes.dias, 'dias', T.dicas.dias)}</div></div>
      <div class="td-det">${esc(det).replace(/\n/g, '<br>')}</div></div>`;
  }

  const api = { calcular, html, svg, opcoes, f0, pc0 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Tendencia = api;
})(typeof window !== 'undefined' ? window : globalThis);
