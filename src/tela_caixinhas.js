// Tela de Caixinhas: abas Caixinhas (lista e, ao tocar, o detalhe numa tela própria), Aportes (marcar a transferência dela e a sua) e Planejar %.
// v0.61: lista mais enxuta, detalhe com Atualizar saldo + Guardar + Mais, aportes gravados a cada toque (com Desfazer).
// Porte da parte de operação do frm_GerenciarCaixinhas (clsPaginaCaixinhas, clsAjustesCaixinhas, clsQuadroAportes, clsPlanejarPct).
// Recebe o contexto C do app.js: { E, $, esc, brl, pct, MESES, nomeMes, mesCurto, dataBR, mudou, render }.
(function (root) {
  'use strict';
  const X = () => (typeof module !== 'undefined' && module.exports ? require('./caixinhas.js') : root.Caixinhas);
  const PPm = () => (typeof module !== 'undefined' && module.exports ? require('./planejarpct.js') : root.PlanejarPct);
  const Mo = () => (typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Motor);
  const AP_ANTES = 3, AP_DEPOIS = 6;
  const TIPOS = [['Reserva', 'Reserva (guarda e é projetada)'], ['Consumo', 'Consumo (entra e sai no mês)'], ['Saldo', 'Saldo (parte do livre guardada para render)']];
  const somaMes = (k, n) => { let a = +k.slice(0, 4), m = +k.slice(5, 7) - 1 + n; a += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return a + '-' + String(m + 1).padStart(2, '0'); };

  // "1.234,56", "1234,56", "1234.56", "R$ 1.234", "4,5%"  (LerValorTexto)
  const ler = (s) => root.Motor.lerValor(s);
  const txtNum = (x) => String(Math.round(x * 100) / 100).replace('.', ',');
  const T = (C) => (C.E.cxTela = C.E.cxTela || { sub: 'caixinhas', sel: '', msg: '', ap: null, pp: null });
  const carregar = (C) => X().carregar(C.E.dados, C.E.res.renda, C.E.hoje);
  const itemSel = (C, S) => S.itens.find((x) => x.nome === T(C).sel) || null;
  const msg = (C, t) => { T(C).msg = t; };
  const erroForm = (t) => root.Pergunta.erro(null, t);          // item 31: validação no próprio formulário, no lugar do alert

  // ================= abas =================
  let ctxAtual = null;
  function tela(C) {
    ctxAtual = C;
    const E = C.E; if (!E.res) return '';
    const t = T(C), Cx = X();
    if (t.sub === 'planej') t.sub = 'caixinhas';                       // a aba Planejados saiu daqui (fica em Planejar › Compromissos)
    if (!(E.dados.caixinhas || []).length) return '<div class="vazio painel"><p>Nenhuma caixinha ainda.</p><button class="btn pri" data-cx="nova">Nova caixinha</button></div>';
    const S = carregar(C), aberta = t.sub !== 'aportes' && t.sub !== 'planejar' ? itemSel(C, S) : null;
    const msgH = t.msg ? `<div class="msg" data-cx="msgfechar">${C.esc(t.msg)} <small>(toque para fechar)</small></div>` : '';
    // v0.61: a caixinha tocada abre numa tela própria, com volta para a lista
    if (aberta) return `<div class="cx"><button class="cx-volta" data-cx="sel:">‹ Caixinhas</button>${msgH}${detalhe(C, S, aberta, Cx)}</div>`;
    const aba = (k, n) => `<button data-cx="sub:${k}" class="${t.sub === k ? 'ativo' : ''}">${n}</button>`;
    let h = `<div class="cx"><div class="ct-abas">${aba('caixinhas', 'Caixinhas')}${aba('aportes', 'Depósitos')}${aba('planejar', 'Divisão da renda')}</div><div class="ct-corpo">` + msgH;
    if (t.sub === 'aportes') h += abaAportes(C, S);
    else if (t.sub === 'planejar') h += abaPlanejar(C, S);
    else h += abaCaixinhas(C, S, Cx);
    return h + '</div></div>';
  }

  // ---------- aba Caixinhas ----------
  // frm_GerenciarCaixinhas: pílula "Entrou x saiu" (aportes e resgates de cada mês)
  function entrouSaiu(C, S, i) {
    const n = Math.max(1, S.op.hist), cols = [];
    for (let j = n; j >= 0; j--) cols.push({ m: Mo().somaMes(S.cur, -j), e: i.entrou[j] || 0, s: i.saiu[j] || 0 });
    if (!cols.some((c) => c.e > 0.5 || c.s > 0.5)) return '';
    const mx = Math.max(...cols.map((c) => Math.max(c.e, c.s)), 1), W = 300, H = 70, bw = W / cols.length;
    let g = '';
    cols.forEach((c, k) => {
      const x = k * bw, he = c.e / mx * (H / 2 - 6), hs = c.s / mx * (H / 2 - 6);
      g += `<rect x="${(x + bw * 0.2).toFixed(1)}" y="${(H / 2 - he).toFixed(1)}" width="${(bw * 0.6).toFixed(1)}" height="${he.toFixed(1)}" fill="var(--bom)" data-tip="${C.mesCurto(c.m)}: entrou ${C.esc(brl2(C, c.e))}"></rect>`;
      g += `<rect x="${(x + bw * 0.2).toFixed(1)}" y="${(H / 2).toFixed(1)}" width="${(bw * 0.6).toFixed(1)}" height="${hs.toFixed(1)}" fill="var(--ruim)" data-tip="${C.mesCurto(c.m)}: saiu ${C.esc(brl2(C, c.s))}"></rect>`;
    });
    return `<h2 style="margin-top:10px">Entrou × saiu</h2><svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:520px;height:90px">${g}<line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" stroke="var(--borda)"/></svg>
      <div class="rolar"><table><tr><th>Mês</th>${cols.map((c) => `<th>${C.mesCurto(c.m)}</th>`).join('')}</tr><tr><td>Entrou</td>${cols.map((c) => `<td>${c.e > 0.5 ? C.brl(c.e) : '—'}</td>`).join('')}</tr><tr><td>Saiu</td>${cols.map((c) => `<td>${c.s > 0.5 ? C.brl(c.s) : '—'}</td>`).join('')}</tr></table></div>`;
  }
  // v0.99 · "Guardado a mais": os avulsos dos últimos 2 meses (Guardar mais e de outra pessoa), cada um com Desfazer;
  // o Guardar mais ainda pode virar "de outra pessoa" (quem guardou dinheiro que não era dele)
  function avulsosH(C, S, i, Cx) {
    const av = Cx.avulsosDe ? Cx.avulsosDe(S, i).slice(0, 5) : [];
    T(C).av = av;
    if (!av.length) return '';
    return `<div class="cx-gm"><h3>Guardado a mais</h3>${av.map((a, n) => `<div class="cx-avl"><span class="cx-avd">${C.dataBR(a.data).slice(0, 5)}</span><span class="cx-avt">${a.tipo === 'terceiros' ? C.esc(a.de ? 'De ' + a.de : 'De outra pessoa') : 'Guardar mais'}</span><b>${brl2(C, a.valor)}</b><span class="cx-avb">${a.tipo === 'guardar' ? `<button class="btn peq" data-cx="av:t:${n}">Era de outra pessoa</button>` : ''}<button class="btn peq" data-cx="av:x:${n}">Desfazer</button></span></div>`).join('')}</div>`;
  }
  // parte da Alice nos meses que vêm: o que o cálculo já traz (depósito registrado ou projetado pela "renda dela");
  // sem a renda dela preenchida em Opções, "Mesmo %" não tem como projetar, então a tela estima pelo último depósito
  // real dela: depósito ÷ o seu % daquele mês = renda estimada; vezes o seu % de cada mês. "% próprio" repete o último.
  function delaFutura(S, i) {
    const n = i.delaMes.length, v = i.delaMes.slice(), est = new Array(n).fill(false);
    if (i.soMinha || !(i.delaModo === 1 || i.delaModo === 2) || (S.op && S.op.rendaDela > 0)) return { v, est, usou: false };
    let ult = null;
    for (let j = 0; j <= 12 && !ult; j++) { const mk = somaMes(S.cur, -j), r = S.delaRegistrado(i, mk); if (r && r.v > 0.5) ult = { v: r.v, pct: S.pct(i, mk) }; }
    if (!ult) return { v, est, usou: false };
    const rd = i.delaModo === 1 && ult.pct > 0 ? ult.v / ult.pct : 0;
    let usou = false;
    for (let k = 0; k < n; k++) {
      const mk = S.meses[k]; if (v[k] > 0.5 || i.delaReg[k] || !i.delaDesde || mk < i.delaDesde || mk < i.criada) continue;
      const e = i.delaModo === 1 ? Math.round(S.pct(i, mk) * rd * 100) / 100 : ult.v;
      if (e > 0.5) { v[k] = e; est[k] = true; usou = true; }
    }
    return { v, est, usou };
  }
  // barras dos próximos 6 meses: a parte da Alice é a mesma barra continuando por trás da sua, num tom mais claro;
  // cheio = já feito, hachurado = previsto
  function barrasAportes(C, S, i, Cx) {
    const { esc, brl } = C, DF = delaFutura(S, i);
    const temDela = !i.soMinha && (!!i.delaModo || DF.v.some((v) => v > 0.5));
    const bars = [];
    for (let k = 0; k < 6; k++) {
      const mk = S.meses[k]; if (mk < i.criada) continue;
      const eu = Math.max(0, i.aporte[k] || 0), ela = temDela ? Math.max(0, DF.v[k] || 0) : 0;
      bars.push({ k, mk, eu, ela, v: eu + ela, euFeito: eu > 0.5 && !i.aporteProj[k], elaFeita: ela > 0.5 && !i.delaProj[k] && !DF.est[k], est: DF.est[k], pct: S.pct(i, mk) });
    }
    const mx = Math.max(1, ...bars.map((x) => x.v));
    const dicaBar = (x) => C.mesCurto(x.mk) + ': ' + (temDela ? 'você ' + brl2(C, x.eu) + (x.euFeito ? ' (feito)' : ' (previsto)') + ' · Alice ' + brl2(C, x.ela) + (x.elaFeita ? ' (feito)' : x.est ? ' (estimado)' : ' (previsto)') + ' · total ' + brl2(C, x.v) : brl2(C, x.v) + (x.euFeito ? ' · feito' : ' · previsto')) + ' · ' + Cx.pctTexto(x.pct);
    const pc = (v) => (v / mx * 100).toFixed(1);
    const leg = temDela ? `<div class="cx-leg"><span><i class="eu"></i>Você</span><span><i class="ela"></i>Alice</span><span><i class="prev"></i>hachurado = previsto</span></div>` : '';
    const nota = DF.usou ? `<p class="det cx-nota">A parte da Alice nos próximos meses é estimada pelo último depósito dela. Para projetar certo, preencha a renda dela em Opções.</p>` : '';
    return !bars.length ? '' : `<div class="cx-gb"><h3>Próximos depósitos</h3>${leg}<div class="cx-ab">${bars.map((x, j) => `<div class="cx-abc${x.euFeito ? ' feito' : ''}" data-tip="${esc(dicaBar(x))}"><b>${x.v > 0.5 ? brl(x.v).replace('R$ ', '') : '—'}</b><span class="cx-abt" style="--d:${j * 60}ms">${x.ela > 0.5 ? `<i class="ela${x.elaFeita ? ' feito' : ''}" style="height:${pc(x.v)}%"></i>` : ''}<i class="eu${x.euFeito ? ' feito' : ''}" style="height:${x.eu > 0.5 ? Math.max(3, +pc(x.eu)) : 0}%"></i></span><small>${C.mesCurto(x.mk).slice(0, 3)}${x.euFeito ? ' ✓' : ''}</small></div>`).join('')}</div>${nota}</div>`;
  }
  // pílula "Cada compra paga com esta caixinha"
  function comprasDa(C, i) {
    const l = X().pagosPor(C.E.dados, i.nome).sort((a, b) => b.data.localeCompare(a.data));
    if (!l.length) return '';
    return `<details style="margin-top:8px"><summary>Compras pagas com ${C.esc(i.nome)} (${l.length}) · ${C.brl(l.reduce((a, g) => a + +g.valor, 0))}</summary><div class="rolar"><table><tr><th>Data</th><th>Descrição</th><th>Valor</th></tr>${l.slice(0, 60).map((g) => `<tr><td>${C.dataBR(g.data)}</td><td>${C.esc(g.desc)}</td><td>${brl2(C, +g.valor)}</td></tr>`).join('')}</table></div></details>`;
  }
  // mini gráfico do cartão: saldo projetado (curva suave com área), sem esticar o traço
  function spark(S, i) {
    if (i.tipo === 'Consumo' || i.tipo === 'Saldo') return '';
    const alvo = S.alvoDe(i, S.alvo()), so = !!i.soMinha, tot = [S.parte(i, i.hoje, i.hojeDela)], ela = [so ? 0 : Math.max(0, i.hojeDela)], DF = delaFutura(S, i);
    let ex = 0;
    for (let k = 0; k <= alvo; k++) { if (DF.est[k]) ex += DF.v[k]; tot.push(S.parte(i, i.serie[k] + ex, i.serieDela[k] + ex)); ela.push(so ? 0 : Math.max(0, i.serieDela[k] + ex)); }
    if (tot.length < 3) return '';
    const W = 200, H = 40, mx = Math.max(...tot, 1), mn = Math.min(...tot, 0), sx = W / (tot.length - 1), y = (v) => H - 3 - (v - mn) / ((mx - mn) || 1) * (H - 8);
    const G = Graf_(), xy = tot.map((p, k) => [k * sx, y(p)]), xyEu = tot.map((p, k) => [k * sx, y(p - ela[k])]), d = G.suave(xy), duo = ela.some((v) => v > 0.5);
    // em caixinha conjunta, a parte da Alice é a mesma cor mais clara em cima da sua (v0.57)
    const camadas = duo ? `<path d="${G.faixa(xy, xyEu)}" fill="var(--ela)"/><path d="${G.suave(xyEu)}L${W} ${H}L0 ${H}Z" fill="url(#cxg)"/>` : `<path d="${d}L${W} ${H}L0 ${H}Z" fill="url(#cxg)"/>`;
    return `<svg class="cx-sp" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true" data-mi="sp" data-m0="${S.cur || ''}" data-j="${JSON.stringify(tot.map((v) => Math.round(v)))}"><defs><linearGradient id="cxg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--cor)" stop-opacity=".38"/><stop offset="1" stop-color="var(--cor)" stop-opacity=".04"/></linearGradient></defs>${camadas}<path class="cx-spl" d="${d}" fill="none" stroke="var(--cor)" stroke-width="2.2" vector-effect="non-scaling-stroke" stroke-linecap="round"/></svg>`;
  }
  const Graf_ = () => (typeof module !== 'undefined' && module.exports ? require('./graf.js') : root.Graf);
  function abaCaixinhas(C, S, Cx) {
    const { esc, brl, E } = C, op = S.op, mes0 = S.cur;
    const pend = S.pendencias(), hojeT = S.hojeDe(null);
    const alicia = S.hojeDelaDe(null) > 0.5 ? ' · inclui parte da Alice ' + brl(S.hojeDelaDe(null)) : '';
    // v0.61: uma linha no topo (guardado hoje + aporte do mês feito/previsto); + e ⚙ no lugar dos 4 botões
    const doMes = linhasAportes(C, S).filter((r) => r.mes === mes0), feitos = doMes.filter((r) => r.feito).length;
    const totP = doMes.reduce((a, r) => a + (r.prev || r.valor), 0), totF = doMes.filter((r) => r.feito).reduce((a, r) => a + r.valor, 0);
    const pc = totP > 0 ? Math.min(100, totF / totP * 100) : (doMes.length && feitos === doMes.length ? 100 : 0);
    let h = `<div class="cx-hero"><div class="cx-hv" data-tip="${esc(S.itens.filter((x) => x.temSaldo && S.noTotal(x)).length + ' caixinhas com saldo do app' + alicia)}"><small>Guardado hoje</small><b>${brl(hojeT)}</b></div>
      <div class="cx-hbt">${root.Conjunta && root.Conjunta.resumo(S).length ? '<button class="cx-ib cx-copiar" data-cx="copiar" aria-label="Copiar resumo com a Alice" data-tip="Copiar resumo (sua parte, a da Alice e a meta)">⧉</button>' : ''}<button class="cx-ib" data-cx="nova" aria-label="Nova caixinha" data-tip="Nova caixinha">+</button><button class="cx-ib" data-cx="geral" aria-label="Opções das caixinhas" data-tip="Opções das caixinhas">⚙</button></div>
      ${doMes.length ? `<button class="cx-hap" data-cx="sub:aportes"><span>Depósito de ${C.mesCurto(mes0)}: <b>${brl(totF)}</b> de ${brl(totP)} · ${feitos} de ${doMes.length} ${doMes.length === 1 ? 'feito' : 'feitos'}</span><i class="cx-hbar"><u style="width:${pc.toFixed(1)}%"></u></i></button>` : ''}</div>`;
    if (S.pctAcimaDoLimite(mes0)) h += `<div class="msg" data-cx="geral">Os % somam ${Cx.pctTexto(S.pct(null, mes0))} do salário: passou do limite de ${op.limite}%.</div>`;
    if (pend.n) h += `<div class="msg" data-cx="geral">${pend.semSaldo ? 'Sem saldo do app: ' + esc(pend.semSaldo) + '. ' : ''}${pend.velhos ? 'Saldo antigo: ' + esc(pend.velhos) + '.' : ''}</div>`;
    // "Marcar gastos pagos" só aparece quando um resgate bate com um gasto do mesmo valor
    let nRg = 0; try { nRg = Cx.sugestoesPagosPorCaixinha(E.dados, E.hoje).sugestoes.length; } catch (e) { nRg = 0; }
    if (nRg) h += `<div class="msg" data-cx="pagos">${nRg === 1 ? 'Um resgate tem' : nRg + ' resgates têm'} um gasto do mesmo valor: toque para conferir se a caixinha pagou.</div>`;
    h += '<div class="cx-grade">' + S.itens.map((i, n) => {
      const st = S.statusMeta(i), dias = S.diasDoSaldo(i);
      const hojeV = S.parte(i, i.hoje, i.hojeDela), vi = Icones.caixinha((C.E.dados.caixinhas || []).find((x) => x.nome === i.nome) || { nome: i.nome, tipo: i.tipo, meta: i.meta });
      const pm = i.meta > 0 ? Math.max(0, Math.min(100, hojeV / i.meta * 100)) : null, vel = i.temSaldo && dias > Cx.DIAS_VELHO;
      const tip = [i.tipo || 'Reserva', i.temSaldo ? (i.soGuardado ? 'só o guardado' : 'saldo do app em ' + C.dataBR(i.saldoEm).slice(0, 5) + ' (' + dias + ' d)') : 'sem saldo do app', i.hojeDela > 0.5 ? 'parte da Alice ' + brl(i.hojeDela) : ''].filter(Boolean).join(' · ');
      return `<div class="cx-card" data-cx="sel:${esc(i.nome)}" data-tip="${esc(tip)}" style="--cor:${vi.cor};animation-delay:${Math.min(n, 12) * 45}ms"><div class="cx-n"><span class="cx-ic">${vi.svg}</span><b>${esc(i.nome)}</b>${vel ? '<span class="cx-av" data-tip="Saldo antigo: atualize">⚠</span>' : ''}${st ? `<span class="cx-st s${st}">${['', 'meta batida', 'no ritmo', 'atrasada'][st]}</span>` : ''}</div>
        <div class="cx-v">${i.temSaldo ? brl(hojeV) : '<span class="ruim">sem saldo</span>'}</div>
        ${pm !== null ? `<div class="cx-pm"><div class="pp-tr"><i style="width:${pm}%;background:var(--cor)"></i></div><small>${Math.round(pm)}% de ${brl(i.meta)}</small></div>` : ''}</div>`;
    }).join('') + '</div>';
    return h;
  }
  // "Próximo depósito: R$ X em jan · Y% do salário" (o deste mês, se ainda falta; senão o do mês que vem)
  function proximoAporte(C, S, i, Cx) {
    const DF = delaFutura(S, i), temDela = !i.soMinha && (!!i.delaModo || DF.v.some((v) => v > 0.5));
    let feitoAgora = false;
    for (let k = 0; k < Math.min(13, S.meses.length); k++) {
      const mk = S.meses[k]; if (mk < i.criada) continue;
      const eu = Math.max(0, i.aporte[k] || 0), ela = temDela ? Math.max(0, DF.v[k] || 0) : 0;
      if (eu + ela <= 0.5) continue;
      const falta = (eu > 0.5 && i.aporteProj[k]) || (ela > 0.5 && (i.delaProj[k] || DF.est[k]));
      if (k === 0 && !falta) { feitoAgora = true; continue; }
      const partes = ela > 0.5 ? ` (você ${C.brl(eu)} · Alice ${C.brl(ela)}${DF.est[k] ? ', estimado' : ''})` : '';
      return `<div class="cx-prox">${feitoAgora ? C.mesCurto(S.meses[0]) + ' ✓ feito · ' : ''}Próximo depósito: <b>${C.brl(eu + ela)}</b> em ${C.mesCurto(mk)}${partes} · ${Cx.pctTexto(S.pct(i, mk))} do salário</div>`;
    }
    return `<div class="cx-prox">${feitoAgora ? C.mesCurto(S.meses[0]) + ' ✓ feito · ' : ''}Sem depósito previsto nos próximos meses.</div>`;
  }
  function detalhe(C, S, i, Cx) {
    const { esc, brl } = C, mes0 = S.cur, alvo = S.alvoDe(i, S.alvo()), ana = S.analiseMeta(i), consumo = i.tipo === 'Consumo', saldoT = i.tipo === 'Saldo';
    const vi = Icones.caixinha((C.E.dados.caixinhas || []).find((x) => x.nome === i.nome) || { nome: i.nome, tipo: i.tipo, meta: i.meta });
    const kp = (r, v, tip) => `<div class="cx-k" ${tip ? `data-tip="${esc(tip)}"` : ''}><span>${r}</span><b>${v}</b></div>`;
    let h = `<section class="cx-det" style="--cor:${vi.cor}"><div class="cx-dt"><span class="cx-ic">${vi.svg}</span><h2>${esc(i.nome)}</h2><span class="cx-tipo">${esc(i.tipo || 'Reserva')}</span></div>`;
    h += `<div class="cx-kp">${kp('Saldo hoje', i.temSaldo ? brl(S.parte(i, i.hoje, i.hojeDela)) : '—', i.temSaldo ? (i.soGuardado ? 'só o guardado' : 'saldo do app ' + brl2(C, i.saldo) + ' em ' + C.dataBR(i.saldoEm) + ' (' + S.diasDoSaldo(i) + ' d)') + (i.hojeDela > 0.5 ? ' · parte da Alice ' + brl2(C, i.hojeDela) : '') + (i.soMinha ? ' · mostrando só a sua parte' : '') : 'digite o saldo do app')}`
      + (!consumo && i.temSaldo ? kp('Em ' + C.mesCurto(S.meses[alvo]), brl(S.parte(i, i.serie[alvo], i.serieDela[alvo])), S.rendimentoAte(i, alvo) > 0.5 ? 'rende ' + brl(S.rendimentoAte(i, alvo)) : '') : '')
      + (i.temDif ? kp('Conferência', Math.abs(i.dif) < 1 ? '✓ bateu' : (i.dif > 0 ? '+' : '−') + brl(Math.abs(i.dif)), 'diferença do saldo do app na última conferência') : '') + '</div>';
    // v0.79 · barra da meta no detalhe: é nela que a moeda cai quando você guarda mais
    if (i.meta > 0 && i.temSaldo) { const hv = S.parte(i, i.hoje, i.hojeDela), pm = Math.max(0, Math.min(100, hv / i.meta * 100)); h += `<div class="cx-dpm" data-mi="cxm" data-v="${hv}" data-de="${hv}" data-meta="${i.meta}"><div class="pp-tr"><i style="width:${pm.toFixed(1)}%;background:var(--cor)"></i><u class="cx-anel"></u></div><small>${Math.round(pm)}% da meta de ${brl(i.meta)}</small></div>`; }
    if (ana.tem) h += `<div class="cx-meta ${ana.estado === 1 ? 'ok' : ana.estado === -1 ? 'ruim' : ''}" data-tip="${esc((ana.linha2 || '').replace(/\n/g, ' · '))}"><b>Meta ${brl(i.meta)}${i.metaAte ? ' até ' + C.mesCurto(i.metaAte) : ''}</b> · ${esc(ana.linha1)}</div>`;
    if (!consumo && !saldoT) h += `<div class="cx-gb"><h3>Saldo projetado</h3><div class="pv-g" data-cxg></div></div>`;
    if (!saldoT) {
      h += proximoAporte(C, S, i, Cx);                           // v0.61: uma linha no lugar das 6 barras (as barras ficam no Histórico)
      const sd = S.saidasDe(i);
      if (sd.length) h += `<div class="cx-sd">Saídas planejadas: ${sd.map((x) => C.mesCurto(x.mes) + ' ' + brl(x.v) + (x.desc ? ' (' + esc(x.desc) + ')' : '')).join(' · ')}</div>`;
    }
    const es = entrouSaiu(C, S, i), cp = comprasDa(C, i), ba = saldoT ? '' : barrasAportes(C, S, i, Cx);
    if (es || cp || ba) h += `<details class="cx-mais"><summary>Histórico e próximos meses</summary>${ba}${es}${cp}</details>`;
    h += avulsosH(C, S, i, Cx);
    h += `<div class="cx-acoes"><button class="btn peq pri" data-cx="saldo">Atualizar saldo</button>${saldoT ? '<button class="btn peq" data-cx="moversaldo">Guardar / tirar</button>' : '<button class="btn peq" data-cx="avulso">Guardar mais</button>'}<button class="btn peq" data-cx="mais">Mais</button></div>`;
    return h + `</section><img class="pp-gancho" alt="" src="${PP_GIF}" onload="TelaCaixinhas.cxDepois()">`;
  }
  // gráfico do saldo projetado da caixinha selecionada (histórico + projeção), com leitura por cursor.
  // v0.56: em caixinha conjunta, duas áreas empilhadas (sua parte embaixo, a da Alice em cima) e o total na borda;
  // o futuro fica num fundo levemente marcado, "hoje" tem uma linha própria e o valor final aparece na ponta.
  function cxDepois() {
    const alvoEl = document.querySelector('[data-cxg]'); if (!alvoEl || !ctxAtual) return;
    const C = ctxAtual, S = carregar(C), i = itemSel(C, S); if (!i) return;
    const pts = pontosSaldo(C, S, i); if (pts.length < 3) { alvoEl.innerHTML = ''; return; }
    const W = Math.max(300, alvoEl.clientWidth || 600);
    alvoEl.innerHTML = svgSaldo(C, i, pts, W);
    const g = svgSaldo.ult, duo = g.duo;
    Graf_().cursor({ alvo: alvoEl, W, H: g.H, x0: g.l0, x1: W - g.r0, T: g.t0, B: g.b0, idx: (xs) => Math.max(0, Math.min(pts.length - 1, Math.round((xs - g.l0) / (W - g.l0 - g.r0) * (pts.length - 1)))),
      info: (k) => { const p = pts[k]; return { x: g.X(k), pts: duo ? [{ y: g.Y(p.v), cor: 'var(--cor)' }, { y: g.Y(p.eu), cor: 'var(--cor)' }] : [{ y: g.Y(p.v), cor: 'var(--cor)' }],
        html: `<strong>${p.l}${p.proj ? ' (previsto)' : ''}</strong>${duo ? `<div>você<b>${C.brl(p.eu)}</b></div><div>Alice<b>${C.brl(p.ela)}</b></div>` : ''}<div>${duo ? 'total' : 'saldo'}<b>${C.brl(p.v)}</b></div>${p.proj && p.ap > 0.5 ? `<div>depósito do mês<b>${C.brl(p.ap)}</b></div>` : ''}${i.meta > 0 ? `<div>da meta<b>${Math.round(p.v / i.meta * 100)}%</b></div>` : ''}` }; } });
  }
  // pontos do gráfico: meses passados, hoje e os próximos até o alvo; v = o que a caixinha mostra, eu/ela = as partes
  function pontosSaldo(C, S, i) {
    const pts = [], so = !!i.soMinha, pt = (l, tot, dela, extra) => { const ela = so ? 0 : Math.max(0, dela || 0), v = S.parte(i, tot, dela); return Object.assign({ l, v, eu: v - ela, ela }, extra); };
    for (let j = S.op.hist; j >= 1; j--) if (i.histOk[j]) pts.push(pt(C.mesCurto(somaMes(S.cur, -j)), i.hist[j], i.histDela[j], { h: true }));
    pts.push(pt('hoje', i.hoje, i.hojeDela, { h: true, hoje: true }));
    // sem a renda dela em Opções, a parte futura dela vem estimada (delaFutura) e soma no saldo, sem rendimento
    const alvo = S.alvoDe(i, S.alvo()), DF = delaFutura(S, i); let extra = 0;
    for (let k = 0; k <= alvo; k++) {
      if (DF.est[k]) extra += DF.v[k];
      pts.push(pt(C.mesCurto(S.meses[k]), i.serie[k] + extra, i.serieDela[k] + extra, { ap: i.aporte[k] + (so ? 0 : DF.v[k] || 0), proj: true, est: extra > 0.5 }));
    }
    return pts;
  }
  // o SVG em si (sem DOM): dá para testar no Node
  function svgSaldo(C, i, pts, W) {
    const G = Graf_(), n = pts.length, cel = W < 480, H = cel ? 190 : 236, l0 = cel ? 42 : 50, r0 = cel ? 52 : 64, t0 = 14, b0 = 24;
    const duo = pts.some((p) => p.ela > 0.5);
    const mxv = Math.max(...pts.map((p) => p.v), i.meta || 0, 1) * 1.1, mnv = Math.min(0, ...pts.map((p) => p.v));
    const X = (k) => l0 + k / (n - 1) * (W - l0 - r0), Y = (v) => t0 + (mxv - v) / (mxv - mnv || 1) * (H - t0 - b0), y0 = Y(Math.max(0, mnv));
    const nice = (mxv - mnv) > 40000 ? 10000 : (mxv - mnv) > 16000 ? 5000 : (mxv - mnv) > 6000 ? 2000 : (mxv - mnv) > 2500 ? 1000 : 500;
    const f = (x) => x.toFixed(1), hk = pts.findIndex((p) => p.hoje);
    let sv = `<defs><linearGradient id="cxdEu" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--cor)" stop-opacity=".9"/><stop offset="1" stop-color="var(--cor)" stop-opacity=".55"/></linearGradient>`
      + `<pattern id="cxdHach" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="var(--ela)"/><rect width="2.4" height="6" fill="var(--cor)" opacity=".35"/></pattern>`
      + `<pattern id="cxdFut" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="transparent"/><rect width="2" height="7" fill="var(--txt)" opacity=".05"/></pattern></defs>`;
    // fundo do futuro
    sv += `<rect x="${f(X(hk))}" y="${t0}" width="${f(W - r0 - X(hk))}" height="${f(H - t0 - b0)}" fill="url(#cxdFut)"/>`;
    for (let v = Math.ceil(mnv / nice) * nice; v <= mxv; v += nice) sv += `<line x1="${l0}" x2="${W - r0}" y1="${f(Y(v))}" y2="${f(Y(v))}" stroke="var(--fio)"/><text x="${l0 - 6}" y="${f(Y(v) + 3.5)}" text-anchor="end" font-size="11" fill="var(--sub)">${v === 0 ? '0' : Math.abs(v) >= 1000 ? (v / 1000).toString().replace('.', ',').replace('-', '−') + ' mil' : v}</text>`;
    const passo = Math.max(1, Math.ceil(n / (cel ? 5 : 9)));
    pts.forEach((p, k) => { if (k === 0 || k === n - 1 || p.hoje || (k % passo === 0 && X(n - 1) - X(k) > 44 && Math.abs(X(k) - X(hk)) > 38)) sv += `<text x="${f(X(k))}" y="${H - 6}" text-anchor="middle" font-size="11" ${p.hoje ? 'font-weight="800" fill="var(--txt)"' : 'fill="var(--sub)"'}>${p.l}</text>`; });
    const xy = (fn) => pts.map((p, k) => [X(k), Y(fn(p))]);
    const topo = xy((p) => p.v), meio = xy((p) => p.eu), base = pts.map((p, k) => [X(k), y0]);
    // áreas: sua parte (de 0 até a sua) e a da Alice (da sua até o total)
    // a parte da Alice vem por trás: a mesma cor mais clara do total até o chão, e a sua parte por cima dela;
    // no futuro, a parte dela fica hachurada
    if (duo) {
      const banda = G.faixa(topo, meio);
      sv += `<path class="pv-area cx-aela" d="${G.faixa(topo, base)}" fill="var(--ela)"/>`
        + `<clipPath id="cxdFutEla"><rect x="${f(X(hk))}" y="0" width="${f(W)}" height="${H}"/></clipPath><path class="pv-area" d="${banda}" fill="url(#cxdHach)" clip-path="url(#cxdFutEla)"/>`;
    }
    sv += `<path class="pv-area cx-aeu" d="${G.faixa(meio, base)}" fill="url(#cxdEu)"/>`;
    if (i.meta > 0) sv += `<line x1="${l0}" x2="${W - r0}" y1="${f(Y(i.meta))}" y2="${f(Y(i.meta))}" stroke="var(--aviso)" stroke-width="1.6" stroke-dasharray="5 4"/><text x="${l0 + 6}" y="${f(Y(i.meta) - 5)}" font-size="11" font-weight="700" fill="var(--aviso)">meta ${C.brl(i.meta)}</text>`;
    // v1.18 · "previsto" vai por cima das áreas (antes a cor da caixinha cobria a palavra)
    sv += `<text x="${f(X(hk) + 6)}" y="${f(t0 - 4)}" font-size="11" fill="var(--sub)">previsto →</text>`;
    // hoje: linha vertical fina
    sv += `<line x1="${f(X(hk))}" x2="${f(X(hk))}" y1="${t0}" y2="${f(H - b0)}" stroke="var(--txt)" stroke-opacity=".25" stroke-dasharray="2 3"/>`;
    // total: cheio no passado, tracejado no futuro
    const hist = topo.slice(0, hk + 1), proj = topo.slice(hk);
    if (hist.length > 1) sv += `<path class="pv-draw" pathLength="1" d="${G.suave(hist)}" fill="none" stroke="var(--cor)" stroke-width="2.8" stroke-linecap="round"/>`;
    sv += `<path class="pv-fade" d="${G.suave(proj)}" fill="none" stroke="var(--cor)" stroke-width="2.8" stroke-dasharray="7 5" stroke-linecap="round"/>`;
    sv += `<circle class="pv-pop" cx="${f(X(hk))}" cy="${f(Y(pts[hk].v))}" r="5" fill="var(--card)" stroke="var(--cor)" stroke-width="3"/>`;
    // ponta: valor final
    const ul = pts[n - 1], yu = Y(ul.v);
    sv += `<circle class="pv-pop" cx="${f(X(n - 1))}" cy="${f(yu)}" r="4" fill="var(--cor)"/><g class="pv-fade"><rect x="${f(X(n - 1) + 6)}" y="${f(yu - 10)}" width="${r0 - 8}" height="20" rx="10" fill="var(--cor)"/><text x="${f(X(n - 1) + 6 + (r0 - 8) / 2)}" y="${f(yu + 4)}" text-anchor="middle" font-size="11" font-weight="800" fill="var(--card)">${C.brl(ul.v).replace('R$ ', '')}</text></g>`;
    svgSaldo.ult = { H, l0, r0, t0, b0, X, Y, duo };
    const leg = duo ? `<div class="cx-leg cx-leg-g"><span><i class="eu"></i>Você ${C.brl(ul.eu)}</span><span><i class="ela"></i>Alice ${C.brl(ul.ela)}</span><span><i class="tot"></i>Total</span></div>` : '';
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Saldo projetado" style="display:block;overflow:visible;cursor:crosshair">${sv}</svg>${leg}`;
  }
  const brl2 = (C, v) => { v = Math.round((v || 0) * 100) / 100; return (v < 0 ? '−R$ ' : 'R$ ') + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };

  // ---------- aba Aportes ----------
  function linhasAportes(C, S) {
    const Cx = X(), rows = [], hoje = C.E.hoje;
    for (let k = -AP_ANTES; k <= AP_DEPOIS; k++) {
      const mes = somaMes(S.cur, k);
      S.itens.forEach((i) => {
        if (mes < i.criada) return;
        const prev = Math.round(S.pct(i, mes) * S.base(mes) * 100) / 100, lanc = S.meuLancado(i, mes);
        if (prev > 0.004 || lanc > 0.004) {
          const ad = S.meuAdiantado(i, mes);
          rows.push({ mes, nome: i.nome, tipo: 'eu', prev, feito: lanc > 0.004, valor: lanc > 0.004 ? lanc : prev, data: ad ? ad.d : '', pct: S.pct(i, mes),
            sit: ad ? 'transferido ' + C.dataBR(ad.d).slice(0, 5) : lanc > 0.004 ? 'lançado' : aFazer(mes, S.cur) });
        }
        let tem = i.delaModo !== Cx.D_NAO && i.delaDesde !== '' && mes >= i.delaDesde;
        const reg = S.delaRegistrado(i, mes); let p = 0;
        if (tem) p = Math.round(S.valorDela(i, mes) * 100) / 100;
        if (p > 0.004 || reg) {
          const dr = reg ? S.delaDataReal(i, mes) : '';
          rows.push({ mes, nome: i.nome, tipo: 'dela', prev: p, feito: !!reg, valor: reg ? reg.v : p, data: dr, pct: null, sit: reg ? (dr ? 'depositou ' + C.dataBR(dr).slice(0, 5) : 'registrado') : aFazer(mes, S.cur) });
        }
      });
    }
    rows.forEach((r) => { r.feito0 = r.feito; r.valor0 = Math.round(r.valor * 100) / 100; r.data0 = r.data; r.pct0 = r.pct; });
    return rows;
  }
  const aFazer = (mes, cur) => (mes < cur ? 'não marcado' : mes === cur ? 'a fazer este mês' : 'previsto');
  function lerAportesDoDom(C) {
    const t = T(C); if (!t.ap) return;
    t.ap.forEach((r, n) => {
      const v = document.querySelector(`[data-cxin="apv:${n}"]`), d = document.querySelector(`[data-cxin="apd:${n}"]`);
      if (v) { const x = ler(v.value); r.txt = v.value; if (isFinite(x)) r.valor = x; }
      if (d) r.data = d.value;
    });
  }
  function apCard(C, S, Cx, r, n) {
    const { esc } = C, mudou = r.feito !== r.feito0, eu = r.tipo === 'eu', atras = r.mes < S.cur && !r.feito;
    const it = S.itens.find((x) => x.nome === r.nome), vi = Icones.caixinha((C.E.dados.caixinhas || []).find((x) => x.nome === r.nome) || { nome: r.nome, tipo: it && it.tipo, meta: it && it.meta });
    const rd = (S.op && S.op.rendaDela) || 0, pv = eu ? r.pct : (rd > 0 ? r.valor / rd : null);
    const pctTxt = pv == null ? '' : (Math.round(pv * 1000) / 10 + '%').replace('.', ',');
    // v0.61: o % só muda em Planejar %; aqui ele só aparece
    const pctEd = pctTxt ? `<span class="ap-pct" data-tip="${eu ? 'Sua parte' : 'Parte da Alice'}: ${pctTxt} da renda">${pctTxt}</span>` : '';
    const dt = r.data ? r.data.split('-').reverse().slice(0, 2).join('/') : 'sem data';
    const ok = r.feito ? '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' : '';
    return `<div class="ap-c${r.feito ? ' feito' : ''}${atras ? ' atras' : ''}${mudou ? ' mud' : ''}" style="--cor:${vi.cor}" data-apk="${esc(r.nome + '|' + r.mes + '|' + r.tipo)}">
      <div class="ap-t"><span class="ap-ic">${vi.svg}</span><div class="ap-nm"><b>${esc(r.nome)}</b><small><i class="ap-quem ${eu ? 'eu' : 'ela'}">${eu ? 'Eu' : 'Alice'}</i> ${C.mesCurto(r.mes)} · ${dt}</small></div>
        <div class="ap-vl"><b>${brl2(C, r.valor)}</b>${pctEd}</div>
        <button class="ap-ok${r.feito ? ' on' : ''}" data-cx="marca:${n}" aria-label="${r.feito ? 'Feito' : 'Marcar como feito'}">${ok}</button></div>
      ${r.prev > 0 && Math.abs(r.valor - r.prev) > 0.004 ? `<small class="ap-pv">previsto ${brl2(C, r.prev)}</small>` : ''}
      <details class="ap-ed"><summary>${r.feito ? 'corrigir o valor que entrou' : 'entrou outro valor?'}</summary><div class="ap-m"><label>Valor real<input class="campo" size="8" inputmode="decimal" data-cxin="apv:${n}" value="${txtNum(r.valor)}"></label><label>Data<input class="campo" type="date" data-cxin="apd:${n}" value="${r.data || ''}"></label><button class="btn peq pri" data-cx="ap:salva:${n}">${r.feito ? 'Salvar' : 'Salvar como feito'}</button></div></details></div>`;
  }
  function abaAportes(C, S) {
    const { esc, brl } = C, t = T(C), Cx = X(); ppBrl = brl;
    if (!t.ap || t.apRes !== C.E.res) { t.ap = linhasAportes(C, S); t.apRes = C.E.res; }   // v1.18 · refaz quando os dados mudaram em outra tela
    const vis = t.apVis || 'atual', cur = S.cur;
    const doMes = t.ap.filter((r) => r.mes === cur), feitos = doMes.filter((r) => r.feito).length, atras = t.ap.filter((r) => r.mes < cur && !r.feito).length, prox = t.ap.filter((r) => r.mes > cur).length;
    const totP = doMes.reduce((a, r) => a + (r.prev || r.valor), 0), totF = doMes.filter((r) => r.feito).reduce((a, r) => a + r.valor, 0);
    const pctF = totP > 0 ? Math.min(100, totF / totP * 100) : (doMes.length && feitos === doMes.length ? 100 : 0);
    const pill = (k, tx, extra) => `<button class="${vis === k ? 'sel' : ''}" data-cx="ap:vis:${k}">${tx}${extra || ''}</button>`;
    let h = `<div class="ap"><div class="ap-hero"><div><span class="rot">Depósitos de ${C.mesCurto(cur)}</span><b class="ap-big"><span data-ppid="apf" data-ppn="${Math.round(totF * 100) / 100}">${brl(totF)}</span><small> de ${brl(totP)}</small></b></div>
      <div class="ap-cont ${doMes.length && feitos === doMes.length ? 'ok' : ''}">${feitos}/${doMes.length}<small>${feitos === doMes.length && doMes.length ? 'tudo feito' : 'feitos'}</small></div>
      <div class="ap-prog"><i ${'style="width:' + ppAnt('apb') + '%" data-ppid="apb" data-ppv="width:' + Math.round(pctF * 10) / 10 + '"'}></i></div></div>
      <div class="ap-pills">${pill('atual', 'Mês atual')}${pill('prox', 'Próximos', prox ? ` <em>${prox}</em>` : '')}${pill('hist', 'Histórico', atras ? ` <em class="ruim">${atras}</em>` : '')}</div>`;
    if (t.desf && podeDesf(C, t.desf)) h += `<div class="msg ap-desf"><span>${esc(t.desf.txt)}</span><button class="btn peq" data-cx="ap:desf">Desfazer</button></div>`;
    const sel = t.ap.map((r, n) => ({ r, n })).filter(({ r }) => (vis === 'atual' ? r.mes === cur : vis === 'prox' ? r.mes > cur : r.mes < cur));
    if (!sel.length) h += `<p class="ap-vazio">${vis === 'atual' ? 'Nenhum depósito previsto neste mês.' : vis === 'prox' ? 'Nada previsto adiante.' : 'Sem depósitos anteriores.'}</p>`;
    else {
      const meses = [...new Set(sel.map(({ r }) => r.mes))].sort((a, b) => (vis === 'hist' ? b.localeCompare(a) : a.localeCompare(b)));
      meses.forEach((m) => {
        const L = sel.filter(({ r }) => r.mes === m), nf = L.filter(({ r }) => r.feito).length;
        if (vis !== 'atual') h += `<div class="ap-mes"><b>${C.mesCurto(m)}</b><span class="${nf === L.length ? 'ok' : 'ruim'}">${nf}/${L.length}</span></div>`;
        h += `<div class="ap-lista">${L.map(({ r, n }) => apCard(C, S, Cx, r, n)).join('')}</div>`;
      });
    }
    return h + `<img class="pp-gancho" alt="" src="${PP_GIF}" onload="TelaCaixinhas.ppFim()"></div>`;
  }
  // v0.61: cada toque grava na hora (sem o "Gravar" em lote); guarda o antes para o Desfazer
  // v1.18 · o Desfazer devolve a lista de gastos de antes: só vale enquanto nada mais mudou (senão apagava o que foi lançado depois)
  const d0 = (r, C) => r.data || C.E.hoje;
  const numMud = (C) => (C.nMudou ? C.nMudou() : 0);
  const podeDesf = (C, d) => d.dados === C.E.dados && d.n === numMud(C);
  function gravarLinha(C, r) {
    const t = T(C), Cx = X(), D = C.E.dados, S = carregar(C), it = S.itens.find((x) => x.nome === r.nome);
    if (!it) { msg(C, r.nome + ': caixinha não encontrada.'); C.render(); return; }
    const antes = { g: JSON.stringify(D.gastos || []), d: JSON.stringify(D.caixinhasDela || []) };
    let valor = r.valor; if (!(valor > 0)) valor = r.prev;
    if (r.feito && r.txt !== undefined && String(r.txt).trim() !== '' && !(ler(r.txt) > 0)) { r.feito = r.feito0; msg(C, r.nome + ': digite um valor maior que zero.'); C.render(); return; }
    if (r.feito && !(root.Motor || require('./engine.js')).dataValida(d0(r, C))) { r.feito = r.feito0; msg(C, r.nome + ': confira a data.'); C.render(); return; }
    const d = r.data || C.E.hoje, eu = r.tipo === 'eu';
    let m = '';
    if (eu) m = r.feito ? Cx.adiantarMeu(S, it, r.mes, valor, d) : Cx.adiantarMeu(S, it, r.mes, r.valor0, '');
    else if (r.feito) Cx.salvarDelaMes(S, it, r.mes, valor, d, true); else Cx.apagarDelaMes(S, it, r.mes);
    t.ap = null;
    if (m) { t.desf = null; msg(C, r.nome + ' ' + Cx.rotuloMes(r.mes) + ': ' + m); C.render(); return; }
    t.desf = { antes, dados: D, n: numMud(C) + (C.nMudou ? 1 : 0), txt: r.nome + (eu ? '' : ' (Alice)') + ' · ' + C.mesCurto(r.mes) + ': ' + (r.feito ? brl2(C, valor) + ' feito' : 'voltou a previsto') + '.' };
    // v0.87: ao marcar como feito, a moeda cai na caixinha e o selo FEITO carimba o cartão (micro_app.js · moedaAporte)
    C.E.microAp = r.feito ? { k: r.nome + '|' + r.mes + '|' + r.tipo, t: Date.now() } : null;
    C.mudou();
  }
  function desfazerLinha(C) {
    const t = T(C), D = C.E.dados; if (!t.desf) return;
    if (!podeDesf(C, t.desf)) { t.desf = null; msg(C, 'Não deu para desfazer: os dados mudaram depois. Corrija pelo cartão do depósito.'); C.render(); return; }
    D.gastos = JSON.parse(t.desf.antes.g); D.caixinhasDela = JSON.parse(t.desf.antes.d);
    t.desf = null; t.ap = null; msg(C, 'Desfeito.'); C.mudou();
  }

  // ---------- aba Planejar % ----------
  function ppEstado(C, S) {
    const t = T(C), PP = PPm();
    if (!t.pp || t.pp.cx !== S.itens.length) {
      const P = PP.carregar(C.E.dados, C.E.res, S);
      t.pp = { P, e: PP.novoEstado(P, C.E.dados), cx: S.itens.length };
    } else t.pp.P = PP.carregar(C.E.dados, C.E.res, S);
    return t.pp;
  }
  const PP_COR = ['var(--c-guard)', 'var(--c-cx)', 'var(--c-fixos)', 'var(--c-esc)'];
  const PP_GIF = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  const ppPrev = {};                                                        // valores da última tela: as barras partem deles e escorregam para o novo
  let ppBrl = (x) => String(x);
  const ppAnt = (id) => (ppPrev[id] === undefined ? 0 : ppPrev[id]);
  // gancho pós-render (onload da imagem invisível): faz barras e números escorregarem do valor antigo para o novo
  function ppFim() {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelectorAll('[data-ppv]').forEach((el) => {
        const [prop, v] = el.dataset.ppv.split(':'); el.style[prop] = v + '%'; ppPrev[el.dataset.ppid] = +v;
      });
      document.querySelectorAll('[data-ppn]').forEach((el) => {
        const id = el.dataset.ppid, a = ppAnt(id), b = +el.dataset.ppn, t0 = performance.now(), D = 650;
        ppPrev[id] = b;
        if (Math.abs(a - b) < 0.005) return;
        const f = (t) => { const k = Math.min(1, (t - t0) / D), q = 1 - Math.pow(1 - k, 3); el.textContent = ppBrl(a + (b - a) * q); if (k < 1) requestAnimationFrame(f); };
        requestAnimationFrame(f);
      });
      const sel = document.querySelector('.pp-meses .sel');
      if (sel && sel.parentNode) sel.parentNode.scrollLeft = sel.offsetLeft - sel.parentNode.clientWidth / 2 + sel.offsetWidth / 2;
    }));
  }
  // v0.56 · Planejar % refeito: o que se decide (o % e o que ele vale em R$) vem grande e primeiro, caixinhas pelo % em vigor,
  // o efeito (sobra do mês) fica no rodapé fixo, os 12 meses viram uma grade que também escolhe o mês. Contas iguais (PlanejarPct).
  function abaPlanejar(C, S) {
    const { esc, brl } = C, Cx = X(), PP = PPm(), st = ppEstado(C, S), P = st.P, e = st.e, mM = P.ch.indexOf(e.inicio);
    ppBrl = brl;
    const renda = P.rendaM[mM] || 0, rp = (v) => (renda > 0 ? Math.round(v / renda * 100) + '%' : '—');
    const pt = (p) => String(Math.round(p * 1000) / 10).replace('.', ',');
    const inv = PP.valor(P, e, 0, mM), cxs = PP.caixinhas(P, e, mM), ctas = PP.contas(P, mM), cm = PP.consumo(P, e, mM), sob = PP.sobra(P, e, mM);
    const nome = ['Investir', 'Caixinhas', 'Contas', 'Consumo'], vals = [inv, cxs, ctas, cm];
    const TT = Math.max(renda, inv + cxs + ctas + cm, 1);
    const sobM = P.ch.map((m, i) => PP.sobra(P, e, i)), neg = sobM.filter((x) => x < -0.5).length;
    const nMud = e.pctSim.filter((_, j) => PP.mudou(P, e, j)).length;
    const bar = (id, prop, v, extra) => `style="${prop}:${ppAnt(id)}%${extra || ''}" data-ppid="${id}" data-ppv="${prop}:${Math.round(v * 100) / 100}"`;
    const nomes = ['Investir'].concat(S.itens.map((it) => it.nome));
    // caixinhas pelo % em vigor (não pelo simulado, para a linha não pular enquanto ajusta)
    const ordem = S.itens.map((_, k) => k + 1).sort((a, b) => P.pctAtual(b, e.inicio) - P.pctAtual(a, e.inicio) || nomes[a].localeCompare(nomes[b], 'pt-BR'));
    const lin = (j) => {
      const mud = PP.mudou(P, e, j), v = PP.valor(P, e, j, mM), p = e.pctSim[j], atual = P.pctAtual(j, e.inicio), dp = Math.round((p - atual) * 1000) / 10;
      return `<div class="pq-row${mud ? ' mud' : ''}${j === 0 ? ' inv' : ''}"><div class="pq-nm"><b>${esc(nomes[j])}</b><small>${mud ? 'era ' + Cx.pctTexto(atual) + ' <em class="' + (dp > 0 ? 'ruim' : 'ok') + '">' + (dp > 0 ? '+' : '−') + String(Math.abs(dp)).replace('.', ',') + ' pt</em>' : j === 0 ? 'só simula aqui' : rp(v) + ' da renda'}</small></div>
        <b class="pq-rs" data-ppid="v${j}" data-ppn="${Math.round(v * 100) / 100}">${brl(v)}</b>
        <div class="pp-step"><button data-cx="pp:menos:${j}" aria-label="menos ${esc(nomes[j])}">−</button><input class="pp-in" inputmode="decimal" data-cxin="pp:pct:${j}" aria-label="% ${esc(nomes[j])}" value="${pt(p)}"><em>%</em><button data-cx="pp:mais:${j}" aria-label="mais ${esc(nomes[j])}">+</button></div></div>`;
    };
    const pctCx = ordem.reduce((t, j) => t + e.pctSim[j], 0);
    // 1. o que se decide
    let h = `<div class="pp pq"><section class="pp-card pq-dec"><div class="pq-tt"><h2>Quanto vai para cada uma</h2>
        <label class="pq-mes">a partir de <select data-cxin="pp:inicio" aria-label="Vale a partir de">${P.ch.map((m, i) => `<option value="${m}"${m === e.inicio ? ' selected' : ''}>${esc(C.mesCurto(m))}${sobM[i] < -0.5 ? ' (falta)' : ''}</option>`).join('')}</select></label></div>
      <div class="pq-ren">Renda de ${esc(C.mesCurto(e.inicio))}: <b>${brl(renda)}</b></div>
      <div class="pq-lista">${lin(0)}${ordem.map(lin).join('')}</div>
      <div class="pq-soma">Caixinhas somam <b>${pt(pctCx)}%</b> · <b>${brl(cxs)}</b></div></section>`;
    // 2. para onde vai a renda + 12 meses
    h += `<section class="pp-card"><h2>Para onde vai a renda em ${esc(C.mesCurto(e.inicio))}</h2>
      <div class="pp-divide">${vals.map((v, i) => `<i class="pp-seg" ${bar('seg' + i, 'width', v / TT * 100, ';background:' + PP_COR[i])} data-tip="${nome[i]}: ${brl(v)} · ${rp(v)} da renda"></i>`).join('')}${sob > 0.5 ? `<i class="pp-seg sob" ${bar('segS', 'width', sob / TT * 100)} data-tip="Sobra: ${brl(sob)}"></i>` : ''}${TT > renda + 0.5 ? `<u class="pp-lim" style="left:${renda / TT * 100}%" data-tip="Renda ${brl(renda)}"></u>` : ''}</div>
      <div class="pq-leg">${vals.map((v, i) => `<span><i style="background:${PP_COR[i]}"></i><em>${nome[i]}</em><b>${brl(v)}</b><small>${rp(v)}</small></span>`).join('')}<span class="${sob < -0.5 ? 'ruim' : 'ok'}"><i class="sob"></i><em>${sob < -0.5 ? 'Falta' : 'Sobra'}</em><b>${brl(Math.abs(sob))}</b><small>${rp(Math.abs(sob))}</small></span></div>
      <div class="pq-tt pq-12"><h3>Sobra nos próximos 12 meses</h3><span class="pp-chip ${neg ? 'ruim' : 'ok'}">${neg ? neg + (neg === 1 ? ' mês falta' : ' meses faltam') : 'todos sobram'}</span></div>
      <div class="pq-mini" aria-label="Sobra mês a mês: acima da linha sobra, abaixo falta">${(() => {
        const mx = Math.max(0, ...sobM), mn = Math.max(0, ...sobM.map((x) => -x)), sp = mx + mn || 1, z = mx / sp * 100;
        return `<u style="top:${z}%"></u>` + P.ch.map((m, i) => { const x = sobM[i], ng = x < -0.5, hh = Math.max(Math.abs(x) / sp * 100, 2);
          return `<button class="${m === e.inicio ? 'sel' : ''}${ng ? ' neg' : ''}" data-cx="pp:ini:${m}" data-tip="${esc(C.mesCurto(m))}: sobra ${brl(x)}" aria-label="${esc(C.mesCurto(m))}: sobra ${brl(x)}"><i style="${ng ? 'top:' + z : 'bottom:' + (100 - z)}%;height:${hh}%"></i></button>`; }).join('');
      })()}</div>
      <div class="pq-meses">${P.ch.map((m, i) => `<button class="${m === e.inicio ? 'sel' : ''}${sobM[i] < -0.5 ? ' neg' : ''}" data-cx="pp:ini:${m}" data-tip="${esc(C.mesCurto(m))}: renda ${brl(P.rendaM[i])} · sobra ${brl(sobM[i])}"><small>${esc(C.mesCurto(m))}</small><b>${brl(sobM[i])}</b></button>`).join('')}</div></section>`;
    // 3. já comprometido + consumo
    const tip = P.tipico, ess = P.essencial;
    let aviso = '';
    if (tip <= 0) aviso = 'sem histórico: use o Meu %';
    else if (e.consMeu && ess > 0 && cm < ess - 0.5) aviso = 'abaixo do essencial';
    else if (e.consMeu && cm < tip - 0.5) aviso = 'corta ' + brl(tip - cm) + '/mês';
    const kp = (nm, v) => `<div><small>${nm}</small><b>${brl(v)}</b></div>`;
    h += `<section class="pp-card"><h2>Já comprometido em ${esc(C.mesCurto(e.inicio))}</h2><div class="pq-kp">${kp('Assinaturas', P.assin[mM])}${kp('Parcelas', P.parc[mM])}${kp('Planejados', P.plan[mM])}</div>
      <div class="pp-cons"><span class="pq-cn">Consumo</span><div class="pp-seg2"><button class="${!e.consMeu ? 'sel' : ''}" data-cx="pp:cons:tipico"${tip > 0 ? '' : ' disabled'}>Típico</button><button class="${e.consMeu ? 'sel' : ''}" data-cx="pp:cons:meu">Meu %</button></div>
        <div class="pp-step${e.consMeu ? '' : ' off'}"><button data-cx="pp:cons:menos" aria-label="menos">−</button><span class="pp-in">${e.consMeu ? Cx.pctTexto(e.consPct) : '—'}</span><button data-cx="pp:cons:mais" aria-label="mais">+</button></div>
        <b class="pp-cv" data-ppid="cons" data-ppn="${Math.round(cm * 100) / 100}">${brl(cm)}</b></div>
      <div class="pq-ref">${tip > 0 ? 'típico ' + brl(tip) + (P.tipicoMeses ? ' (' + esc(P.tipicoMeses) + ')' : '') : ''}${ess > 0 ? ' · essencial ' + brl(ess) : ''}${aviso ? ` <span class="pp-av">${aviso}</span>` : ''}</div></section>`;
    // rodapé fixo: o efeito do que mudou
    h += `<div class="pp-rod"><div class="pq-ef"><small>Sobra em ${esc(C.mesCurto(e.inicio))}${nMud ? ' · ' + nMud + (nMud === 1 ? ' mudança' : ' mudanças') : ''}</small><b class="${sob < -0.5 ? 'ruim' : 'ok'}" data-ppid="sob" data-ppn="${Math.round(sob * 100) / 100}">${brl(sob)}</b></div><button class="btn" data-cx="pp:desfazer"${nMud ? '' : ' disabled'}>Desfazer</button><button class="btn pri" data-cx="pp:salvar"${nMud ? '' : ' disabled'}>Salvar</button></div><img class="pp-gancho" alt="" src="${PP_GIF}" onload="TelaCaixinhas.ppFim()"></div>`;
    return h;
  }
  function ppAcao(C, a) {
    const t = T(C), PP = PPm(), S = carregar(C), st = ppEstado(C, S), P = st.P, e = st.e, p = a.split(':');
    if (p[0] === 'ini') PP.mudarInicio(P, e, p[1]);
    else if (p[0] === 'mais' || p[0] === 'menos') PP.passo(e, +p[1], p[0] === 'mais' ? 1 : -1);
    else if (p[0] === 'cons') { PP.mudarConsumo(P, e, p[1]); PP.salvarConsumo(C.E.dados, e); C.E.dados.atualizadoEm = new Date().toISOString(); C.mudou(); return; }
    else if (p[0] === 'desfazer') { for (let j = 0; j <= P.nCx; j++) e.pctSim[j] = P.pctAtual(j, e.inicio); msg(C, 'Voltou para os % em vigor (o consumo escolhido continua).'); }
    else if (p[0] === 'salvar') {
      const r = PP.salvar(P, e, C.E.dados);
      if (r.erro) { msg(C, r.msg); C.render(); return; }
      t.pp = null; msg(C, r.n ? r.msg + ' Os meses seguintes que repetiam o % antigo mudam junto. Investir não é gravado aqui: o % muda em Extrato › Renda.' : 'Nada mudou para salvar (o consumo escolhido já fica guardado).'); C.mudou(); return;
    }
    C.render();
  }

  // ================= diálogos =================
  function dialogo(C, html, onSubmit, largo) {
    const d = C.$('#dlg'); d.className = largo ? 'largo' : '';
    d.innerHTML = html; d.showModal();
    const f = d.querySelector('form'), bc = d.querySelector('[data-fecha]');
    if (bc) bc.onclick = () => d.close();
    d.querySelectorAll('[data-cdi]').forEach((b) => { b.onclick = () => {
      root.Pergunta.texto({ titulo: 'Rende quantos % do CDI?', rotulo: '% do CDI', valor: '100', inputmode: 'decimal', dica: 'ex.: 100, 102, 110', ok: 'Calcular' }).then((t) => {
      if (t === null || !t.trim()) return;
      const pc = ler(t); if (!(pc > 0 && pc <= 300)) { erroForm('% do CDI inválido (ex.: 100).'); return; }
      const Sa = root.Saude || (typeof require === 'function' ? require('./saude.js') : null), r = Sa.taxaLiquidaCaixinha(C.E.dados, C.E.hoje, pc), nota = d.querySelector('[data-cdinota]');
      if (nota) nota.textContent = r.nota;
      if (r.taxa > 0) { const inp = d.querySelector('input[name="taxa"]'); if (inp) inp.value = txtNum(r.taxa); }
      erroForm('');
      });
    }; });
    if (f) f.onsubmit = (ev) => { ev.preventDefault(); if (onSubmit(new FormData(f), d) !== false) { if (d.open) d.close(); } };
    return d;
  }
  const botoes = (ok) => `<div class="botoes"><button type="button" class="btn" data-fecha>Cancelar</button><button class="btn pri">${ok || 'Salvar'}</button></div>`;

  function dlgSaldo(C, S, i) {
    const Cx = X(), { esc } = C, rec = S.aportesRecentes(i);
    dialogo(C, `<form class="form" method="dialog"><h3>${esc(i.nome)} · saldo do app</h3><p class="det">${i.temSaldo ? 'Último: ' + brl2(C, i.saldo) + ' em ' + C.dataBR(i.saldoEm) + '. Pelas contas, hoje ≈ ' + brl2(C, i.hoje) + '.' : 'Digite o saldo que aparece no app do banco para esta caixinha.'}</p>
      <label>Saldo hoje (R$)<input name="v" inputmode="decimal" data-moeda-zero="sim" required value="${i.temSaldo ? txtNum(i.saldo) : ''}"></label>
      ${rec.tem ? `<label>O depósito de ${rec.quando} (${brl2(C, rec.total)}) já aparece nesse saldo do app?<select name="ja"><option value="s">Sim, já está no saldo</option><option value="n">Não, ainda vai entrar (eu somo ao saldo)</option></select></label>` : ''}${botoes()}</form>`, (f) => {
      let v = ler(f.get('v'));
      if (!isFinite(v) || v < 0) return erroForm('Digite o saldo em reais, ex.: 1.234,56');
      let obs = '';
      if (rec.tem && f.get('ja') === 'n') { v += rec.total; obs = 'inclui ' + brl2(C, rec.total) + ' do depósito de ' + rec.quando + ' que ainda ia entrar'; }
      const conf = Cx.conferirSaldo(S, i, v), r = Cx.salvarSaldo(S, i, v, obs, conf.dif);
      let m = i.nome + ': ' + brl2(C, v) + ' salvo.';
      if (i.tipo === 'Saldo' && i.temSaldo) m += r.rendimento >= 0.01 ? ' Rendimento ' + brl2(C, r.rendimento) + ' entrou no livre (Outras entradas).' : (r.rendimento <= -0.01 ? ' Ficou ' + brl2(C, -r.rendimento) + ' abaixo do guardado: faltou registrar uma retirada?' : '');
      if (conf.dif !== undefined) m += Math.abs(conf.dif) < 1 ? ' Bateu com o calculado.' : ' Calculado: ' + brl2(C, conf.esperado) + ' (' + (conf.dif > 0 ? '+' : '−') + brl2(C, Math.abs(conf.dif)) + ').';
      msg(C, m); C.mudou();
    });
  }
  function dlgValor(C, S, i, titulo, nota, ok, fn, segundo) {
    dialogo(C, `<form class="form" method="dialog"><h3>${C.esc(i.nome)}</h3><p class="det">Saldo hoje ${brl2(C, i.hoje)}${i.aporte[0] > 0.5 ? ' · depósito do mês ' + brl2(C, i.aporte[0]) + ' (continua previsto)' : ''}.<br>${C.esc(nota)}</p><label>${C.esc(titulo)}<input name="v" inputmode="decimal" required></label>${segundo ? '<input type="hidden" name="qual">' + botoes(ok).replace('<button class="btn pri"', `<button type="button" class="btn" data-segundo>${segundo}</button><button class="btn pri"`) : botoes(ok)}</form>`, (f) => {
      const v = Math.round(ler(f.get('v')) * 100) / 100;
      if (!isFinite(v) || v === 0) return erroForm('Valor inválido.');
      return fn(v, f.get('qual') === '2');
    });
    const s2 = C.$('#dlg').querySelector('[data-segundo]'); if (s2) s2.onclick = () => { const fm = s2.closest('form'); fm.elements.namedItem('qual').value = '2'; if (fm.requestSubmit) fm.requestSubmit(); fm.elements.namedItem('qual').value = ''; };
  }
  // v0.99 · dinheiro de outra pessoa direto na caixinha (novo, ou trocando um Guardar mais = conv)
  function dlgTerceiros(C, S, i, conv) {
    const Cx = X();
    dialogo(C, `<form class="form" method="dialog"><h3>${C.esc(i.nome)} · de outra pessoa</h3><p class="det">${conv ? 'Troca o Guardar mais de ' + C.dataBR(conv.data) + ' (' + brl2(C, conv.valor) + ') por dinheiro de outra pessoa. O saldo da caixinha não muda e o valor volta para o livre.' : 'Entra no saldo da caixinha. Não conta como renda, não sai do livre e não mexe no Ritmo.'}</p>${conv ? '' : '<label>Quanto entrou? (R$)<input name="v" inputmode="decimal" required></label>'}<label>De quem (opcional)<input name="de" autocomplete="off" maxlength="40"></label>${botoes(conv ? 'Trocar' : 'Guardar')}</form>`, (f) => {
      const de = String(f.get('de') || '').trim();
      let v, data;
      if (conv) {
        const a = Cx.avulsosDe(S, i).find((x) => x.tipo === 'guardar' && x.data === conv.data && Math.abs(x.valor - conv.valor) < 0.005);
        if (!a || !Cx.converterEmTerceiros(S, i, a, de)) return erroForm('Esse lançamento mudou. Feche e abra a caixinha de novo.');
        v = a.valor; data = a.data;
      } else {
        v = Math.round(ler(f.get('v')) * 100) / 100;
        if (!isFinite(v) || v <= 0) return erroForm('Digite um valor positivo.');
        C.E.microCx = { antes: S.parte(i, i.hoje, i.hojeDela) };
        Cx.aporteTerceiros(S, i, v, de); data = S.hoje;
      }
      msg(C, i.nome + ': ' + brl2(C, v) + (de ? ' de ' + de : ' de outra pessoa') + (conv ? ' (era Guardar mais).' : '.'));
      C.mudou();
      tirarEntradaIgual(C, data, v);
    });
  }
  // o mesmo dinheiro também lançado em Outra entrada (soma no livre): oferece apagar para não contar duas vezes
  async function tirarEntradaIgual(C, data, v) {
    const Cx = X(), g = (C.E.dados.ganhos || [])[Cx.entradaIgual(C.E.dados, data, v)];
    if (!g) return;
    if (!(await root.Pergunta.confirmar('Apagar a entrada "' + g.desc + '"?', brl2(C, v) + ' em ' + C.dataBR(data) + ' também está em Outras entradas e soma no livre. Com o dinheiro na caixinha, ele contaria duas vezes.', 'Apagar entrada', 'Manter'))) return;
    const k = Cx.entradaIgual(C.E.dados, data, v); if (k < 0) return;
    C.E.dados.ganhos.splice(k, 1); msg(C, 'Entrada "' + g.desc + '" apagada.'); C.mudou();
  }
  async function desfazerAv(C, i, a) {
    const t = a.tipo === 'terceiros' ? (a.de ? 'o dinheiro de ' + a.de : 'o dinheiro de outra pessoa') : 'o Guardar mais';
    if (!(await root.Pergunta.confirmar('Desfazer ' + t + '?', brl2(C, a.valor) + ' de ' + C.dataBR(a.data) + ' sai do saldo de ' + i.nome + (a.tipo === 'guardar' ? ' e volta para o livre.' : '.'), 'Desfazer', 'Voltar', true))) return;
    const Cx = X(), S = carregar(C), it = S.itens.find((x) => x.chave === i.chave);
    const a2 = it && Cx.avulsosDe(S, it).find((x) => x.tipo === a.tipo && x.data === a.data && Math.abs(x.valor - a.valor) < 0.005 && (x.de || '') === (a.de || ''));
    if (!a2 || !Cx.desfazerAvulso(S, it, a2)) { msg(C, 'Esse lançamento mudou. Abra a caixinha de novo.'); C.render(); return; }
    msg(C, i.nome + ': desfeito (' + brl2(C, a.valor) + ').'); C.mudou();
  }
  function dlgMeta(C, S, i) {
    dialogo(C, `<form class="form" method="dialog"><h3>${C.esc(i.nome)} · meta</h3><div class="lado"><label>Meta (R$, vazio apaga)<input name="v" inputmode="decimal" value="${i.meta ? txtNum(i.meta) : ''}"></label><label>Até (mês, opcional)<input name="m" type="month" value="${i.metaAte || ''}"></label></div>${botoes()}</form>`, (f) => {
      const v = f.get('v').trim() === '' ? 0 : ler(f.get('v'));
      if (!isFinite(v)) return erroForm('Meta inválida.');
      X().salvarMeta(S, i, v, f.get('m') || ''); msg(C, v > 0 ? 'Meta de ' + i.nome + ' salva.' : 'Meta de ' + i.nome + ' apagada.'); C.mudou();
    });
  }
  function dlgAjustes(C, S, i) {
    const Cx = X(), { esc } = C, o = S.op;
    const opt = (v, t, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(t)}</option>`;
    const pos0 = S.itens.indexOf(i);
    dialogo(C, `<form class="form" method="dialog"><h3>${esc(i.nome)} · ajustes</h3>
      <div class="lado"><label>Tipo<select name="tipo">${opt('', 'Não definido (vale Reserva)', !i.tipo)}${TIPOS.map(([v, t]) => opt(v, t, i.tipo === v)).join('')}</select></label>
      <label>Posição na lista<select name="pos">${S.itens.map((_, k) => opt(k, (k + 1) + 'ª' + (k === 0 ? ' (primeira)' : k === S.itens.length - 1 ? ' (última)' : ''), k === pos0)).join('')}</select></label></div>
      <label>Custo de vida<select name="cv">${opt('', 'Patrimônio (pendente, se vazio)', !i.custoVida)}${Cx.CLASSES_CV.map((c) => opt(c, c, i.custoVida === c)).join('')}</select></label>
      <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="em"${i.emerg ? ' checked' : ''} style="width:auto"> Reserva de emergência (conta na Saúde)</label>
      <label style="display:flex;gap:8px;align-items:center" data-tip="Desligado: mostra o total, igual ao banco. Ligue só se a caixinha conta como seu patrimônio e a parte da Alice não é sua."><input type="checkbox" name="sm"${i.soMinha ? ' checked' : ''} style="width:auto"> Mostrar só a minha parte</label>
      <label>Rende % ao ano (líquido, vazio = o geral)<input name="taxa" inputmode="decimal" value="${i.temTaxa ? txtNum(i.taxaCx) : ''}"> <button type="button" class="btn peq" data-cdi>Pelo % do CDI</button></label><div class="det" data-cdinota></div>
      <h2 style="margin-top:4px">Parte da Alice</h2>
      <div class="lado"><label>Como ela aporta<select name="dm">${opt(0, 'Não tem', i.delaModo === 0)}${opt(1, 'Mesmo % que o meu', i.delaModo === 1)}${opt(2, '% próprio da renda dela', i.delaModo === 2)}${opt(3, 'R$ fixo por mês', i.delaModo === 3)}</select></label>
      <label>Valor (% ou R$)<input name="dv" inputmode="decimal" value="${i.delaModo === 2 ? txtNum(i.delaValor * 100) : i.delaModo === 3 ? txtNum(i.delaValor) : ''}"></label></div>
      <label>Desde (mês)<input name="dd" type="month" value="${i.delaDesde || ''}"></label>
      ${(() => { const r = (C.E.dados.caixinhas || []).find((x) => x.nome === i.nome) || {}, v = Icones.caixinha(r); return `<h2 style="margin-top:4px">Ícone e cor</h2><div class="lado"><label>Ícone<select name="ic">${opt('', 'automático (' + v.icone + ' ' + v.nomeIcone + ')', !r.icone)}${Object.keys(Icones.ICONES).map((k) => opt(k, Icones.ICONES[k][0] + ' ' + Icones.ICONES[k][1], r.icone === k)).join('')}</select></label><label>Cor<select name="co">${opt(0, 'automática', !(r.cor >= 1))}${Icones.PALETA.map((p, n) => opt(n + 1, p[0], r.cor === n + 1)).join('')}</select></label></div>`; })()}${botoes()}</form>`, (f) => {
      let tx = f.get('taxa').trim() === '' ? NaN : ler(f.get('taxa')), tem = f.get('taxa').trim() !== '';
      if (tem && (!isFinite(tx) || tx < 0 || tx >= 50)) return erroForm('Rende ao ano: digite em % já sem IR, ex.: 11,5 (vazio = o geral).');
      const modo = +f.get('dm'); let dv = 0;
      if (modo === 2) { dv = ler(f.get('dv')); if (!isFinite(dv) || dv <= 0 || dv > 100) return erroForm('Digite o % da renda dela, ex.: 10'); dv /= 100; }
      if (modo === 3) { dv = ler(f.get('dv')); if (!isFinite(dv) || dv <= 0) return erroForm('Digite quanto ela põe por mês, ex.: 600'); }
      if (modo !== 0 && !f.get('dd')) return erroForm('Escolha desde que mês ela deposita.');
      Cx.salvarTipo(S, i, f.get('tipo')); Cx.salvarCustoVida(S, i, f.get('cv')); Cx.salvarEmergencia(S, i, f.get('em') === 'on'); Cx.salvarSoMinha(S, i, f.get('sm') === 'on'); Cx.salvarTaxa(S, i, tem, tx);
      if (tem && !o.rendimento) { Cx.definirTaxa(C.E.dados, 0); Cx.definirRendimento(C.E.dados, true); }        // taxa própria só vale com o rendimento ligado
      Cx.salvarDela(S, i, modo, dv, f.get('dd') || '');
      { let p = pos0; const alvo = +f.get('pos');                           // v0.61: a ordem saiu dos botões ↑/↓ e veio para cá
        while (isFinite(alvo) && p !== alvo) { const S2 = carregar(C), it2 = S2.itens.find((x) => x.nome === i.nome); if (!it2) break; const q = Cx.mover(S2, it2, alvo > p ? 1 : -1); if (q === p) break; p = q; } }
      { const r = (C.E.dados.caixinhas || []).find((x) => x.nome === i.nome); if (r) { r.icone = String(f.get('ic') || ''); r.cor = +f.get('co') || null; } }
      msg(C, 'Ajustes de ' + i.nome + ' salvos.'); C.mudou();
    });
  }
  // v0.61 · "Mais" do detalhe: o que antes eram 9 botões soltos
  function dlgMais(C, S, i) {
    const saldoT = i.tipo === 'Saldo', b = (a, t, s2, cls) => `<button type="button" class="cx-mi${cls ? ' ' + cls : ''}" data-mais="${a}"><b>${t}</b>${s2 ? `<small>${C.esc(s2)}</small>` : ''}</button>`;
    const sd = S.saidasDe(i);
    const d = dialogo(C, `<form class="form cx-maisd" method="dialog"><h3>${C.esc(i.nome)}</h3>
      ${saldoT ? '' : b('pct', '% do salário', X().pctTexto(S.pct(i, S.cur)) + ' em ' + C.mesCurto(S.cur))}${saldoT ? '' : b('meta', 'Meta', i.meta > 0 ? brl2(C, i.meta) + (i.metaAte ? ' até ' + C.mesCurto(i.metaAte) : '') : 'sem meta')}${saldoT ? '' : b('saidas', 'Saídas planejadas', sd.length ? sd.length + (sd.length === 1 ? ' saída' : ' saídas') : 'nenhuma')}
      ${b('terceiros', 'Dinheiro de outra pessoa', 'entra só na caixinha: não é renda nem sai do livre')}${b('ajustes', 'Ajustes', 'tipo, rendimento, parte da Alice, ordem')}${b('renomear', 'Renomear')}${b('desativar', 'Desativar', '', 'perigo')}
      <div class="botoes"><button type="button" class="btn" data-fecha>Fechar</button></div></form>`, () => {});
    d.querySelectorAll('[data-mais]').forEach((x) => { x.onclick = () => { d.close(); acao(C, x.dataset.mais); }; });
  }
  function dlgGeral(C, S) {
    const Cx = X(), o = S.op, dd = C.E.dados, opt = (v, t, sel) => `<option value="${v}"${sel ? ' selected' : ''}>${t}</option>`;
    dialogo(C, `<form class="form" method="dialog"><h3>Opções gerais das caixinhas</h3>
      <div class="lado"><label>Rendimento geral (% ao ano líquido, vazio = não rende)<input name="taxa" inputmode="decimal" value="${o.rendimento && o.taxa ? txtNum(o.taxa) : ''}"> <button type="button" class="btn peq" data-cdi>Pelo % do CDI</button><span class="det" data-cdinota></span></label><label>Aviso: soma dos % do salário acima de (0 = sem aviso)<input name="lim" inputmode="decimal" value="${o.limite}"></label></div>
      <div class="lado"><label>Renda dela (R$/mês, só para projetar)<input name="renda" inputmode="decimal" value="${o.rendaDela ? txtNum(o.rendaDela) : ''}"></label><label>Dia em que ela deposita (1 a 31)<input name="dia" inputmode="numeric" value="${o.diaDela}"></label></div>
      <div class="lado"><label>Consumo no Total<select name="cons">${opt('Não', 'Não', !o.consNoTotal)}${opt('Sim', 'Sim', o.consNoTotal)}</select></label></div>
      <div class="lado"><label>Meses de histórico<select name="hist">${[0, 3, 6, 12].map((x) => opt(x, x + (x === 1 ? ' mês' : ' meses'), o.hist === x)).join('')}</select></label><label>Projetar até (geral)<input name="alvo" type="month" value="${o.alvo || ''}"></label></div>${botoes()}</form>`, (f) => {
      let taxa = f.get('taxa').trim() === '' ? 0 : ler(f.get('taxa')), renda = f.get('renda').trim() === '' ? 0 : ler(f.get('renda')), dia = ler(f.get('dia')), lim = f.get('lim').trim() === '' ? 0 : ler(f.get('lim'));
      if (!isFinite(taxa) || taxa < 0 || taxa >= 50) return erroForm('Rendimento: % ao ano já sem IR, ex.: 11,5 (vazio = não rende).');
      if (!isFinite(renda) || renda < 0) return erroForm('Renda dela: em reais, ex.: 3.500');
      if (!isFinite(dia) || dia < 1 || dia > 31 || dia !== Math.floor(dia)) return erroForm('Dia que ela deposita: de 1 a 31.');
      if (!isFinite(lim) || lim < 0 || lim > 100) return erroForm('Aviso: % do salário de 0 a 100 (0 = sem aviso).');
      ['cons', 'hist'].forEach((k) => Cx.definirOpcao(dd, k, f.get(k)));
      Cx.definirOpcao(dd, 'renda', String(renda).replace(',', '.')); Cx.definirOpcao(dd, 'dia', String(dia)); Cx.definirOpcao(dd, 'limite', String(lim).replace(',', '.'));
      Cx.definirAlvo(dd, f.get('alvo') || ''); Cx.definirTaxa(dd, taxa);
      Cx.definirRendimento(dd, taxa > 0 || S.itens.some((x) => x.temTaxa));                                       // taxa própria só vale com o rendimento ligado
      msg(C, 'Opções gerais salvas.'); C.mudou();
    });
  }
  function dlgPct(C, S, i) {
    const Cx = X(), meses = []; for (let k = -2; k <= 12; k++) meses.push(somaMes(S.cur, k));
    const html = (mes) => { const p = S.pct(i, mes), o = S.pctDe(i.nome, mes).origem;
      return `<form class="form" method="dialog"><h3>${C.esc(i.nome)} · % do salário</h3><div class="lado"><label>Mês<select name="mes" id="selPctMes">${meses.map((m) => `<option value="${m}"${m === mes ? ' selected' : ''}>${C.mesCurto(m)}</option>`).join('')}</select></label><label>% do salário<input name="p" inputmode="decimal" required value="${String(Math.round(p * 1000) / 10).replace('.', ',')}"></label></div>
      <p class="det">= ${brl2(C, p * S.base(mes))} em ${C.mesCurto(mes)}${S.baseExtra(mes) > 0.5 ? ' (c/ ' + brl2(C, S.baseExtra(mes)) + ' de extra)' : ''}. Vale de ${C.mesCurto(mes)} em diante.${o && o !== mes ? ' Hoje vem de ' + C.mesCurto(o) + '.' : ''}<br>${Cx.rotuloMes(mes) ? C.esc(S.mudancasPct(i, Math.max(0, S.mesRel(mes)))) : ''}</p>${botoes()}</form>`; };
    const salvar = (f) => {
      const p = ler(f.get('p')), mes = f.get('mes');
      if (!isFinite(p) || p < 0 || p > 100) return erroForm('Digite o % do salário, ex.: 4 ou 4,5');
      if (p > 0 && S.salario(mes) <= 0) return erroForm('Não achei salário na aba Renda até ' + Cx.rotuloMes(mes) + '.');
      const ex = S.mesesParaCopiar(i, mes, p / 100);
      const gravar = (extras) => {
        let m = Cx.salvarPct(S, i, mes, p / 100, extras);
        const S2 = X().carregar(C.E.dados, C.E.res.renda, C.E.hoje);
        if (S2.pctAcimaDoLimite(mes)) m += ' Atenção: a soma dos % (' + Cx.pctTexto(S2.pct(null, mes)) + ') passou do limite de ' + S2.op.limite + '%.';
        msg(C, m); C.mudou();
      };
      if (!ex.meses.length) { gravar([]); return; }
      // item 31: a pergunta dos meses seguintes em janela do app (antes era um confirm com "Cancelar = muda só este mês")
      root.Pergunta.escolher({ titulo: 'Usar ' + Cx.pctTexto(p / 100) + ' também em ' + ex.rotulos + '?', texto: 'Esses meses repetiam o valor antigo (' + Cx.pctTexto(ex.pctAntigo) + ') ou já tinham depósito lançado com ele.',
        botoes: [{ v: 'so', t: 'Só ' + Cx.rotuloMes(mes) }, { v: 'todos', t: 'Usar também nesses meses', tipo: 'pri' }] }).then((v) => {
        if (!v) return;                                                // fechou sem escolher: o diálogo do % continua aberto
        const dl = C.$('#dlg'); if (dl.open) dl.close();
        gravar(v === 'todos' ? ex.meses : []);
      });
      return false;
    };
    const d = dialogo(C, html(S.cur), salvar);
    const troca = (ev) => {                                           // mudou o mês: mostra o % em vigor dele
      d.innerHTML = html(ev.target.value);
      d.querySelector('[data-fecha]').onclick = () => d.close();
      d.querySelector('form').onsubmit = (e2) => { e2.preventDefault(); if (salvar(new FormData(e2.target)) !== false) d.close(); };
      d.querySelector('#selPctMes').onchange = troca;
    };
    d.querySelector('#selPctMes').onchange = troca;
  }
  function dlgSaidas(C, S, i) {
    const Cx = X(), sd = S.saidasDe(i), meses = []; for (let k = 0; k <= 36; k++) meses.push(somaMes(S.cur, k));
    const d = dialogo(C, `<form class="form" method="dialog"><h3>${C.esc(i.nome)} · saídas planejadas</h3><p class="det">Mês sem resgate lançado usa a saída planejada na projeção.</p>
      ${sd.length ? sd.map((x, n) => `<div class="vi"><div class="d"><div>${C.mesCurto(x.mes)} · ${brl2(C, x.v)}</div><div>${C.esc(x.desc)}</div></div><button type="button" class="btn peq perigo" data-rm="${n}">Remover</button></div>`).join('') : '<p class="det">Nenhuma saída planejada.</p>'}
      <div class="lado"><label>Mês<select name="mes">${meses.map((m) => `<option value="${m}">${C.mesCurto(m)}</option>`).join('')}</select></label><label>Valor (R$)<input name="v" inputmode="decimal"></label></div><label>Descrição<input name="desc"></label>
      <div class="botoes"><button type="button" class="btn" data-fecha>Fechar</button><button class="btn pri">Incluir saída</button></div></form>`, (f) => {
      const v = ler(f.get('v')); if (!isFinite(v) || v <= 0) return erroForm('Digite o valor da saída.');
      Cx.adicionarSaida(S, i, f.get('mes'), v, f.get('desc')); msg(C, 'Saída planejada incluída em ' + i.nome + '.'); C.mudou();
    });
    d.querySelectorAll('[data-rm]').forEach((b) => { b.onclick = () => { Cx.removerSaida(S, i, +b.dataset.rm); d.close(); msg(C, 'Saída removida.'); C.mudou(); }; });
  }
  function dlgNova(C, S) {
    const Cx = X();
    dialogo(C, `<form class="form" method="dialog"><h3>Nova caixinha</h3><label>Nome<input name="n" required autocomplete="off"></label><p class="det">Criada em ${C.mesCurto(C.E.hoje.slice(0, 7))}. Se existir uma desativada com o mesmo nome, ela é reativada.</p>${botoes('Criar')}</form>`, (f) => {
      const n = f.get('n').trim(), sit = Cx.situacaoNome(C.E.dados, n);
      if (!n) return false;
      if (sit === 1) return erroForm('Já existe uma caixinha ativa com esse nome.');
      Cx.criar(C.E.dados, n, C.E.hoje); T(C).sel = n; msg(C, sit === 2 ? n + ' reativada a partir de ' + Cx.rotuloMes(C.E.hoje.slice(0, 7)) + '.' : n + ' criada. Digite o saldo do app e defina o % do salário.'); C.mudou();
    });
  }
  const semAcento = (s) => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');   // v1.18 · corrigir só o acento é a mesma caixinha
  function dlgRenomear(C, S, i) {
    const Cx = X();
    dialogo(C, `<form class="form" method="dialog"><h3>Renomear ${C.esc(i.nome)}</h3><label>Novo nome<input name="n" required value="${C.esc(i.nome)}"></label><p class="det">Muda no cadastro, no histórico de %, nos ${S.contarLancamentos(i)} lançamentos da caixinha e nas abas da Alice, saídas e saldo.</p>${botoes()}</form>`, (f) => {
      const n = f.get('n').trim(); if (!n || n === i.nome) return;
      if (Cx.situacaoNome(C.E.dados, n) && semAcento(n) !== semAcento(i.nome)) return erroForm('Já existe uma caixinha com esse nome.');
      Cx.renomear(S, i, n); T(C).sel = n; msg(C, i.nome + ' → ' + n + '.'); C.mudou();
    });
  }
  function dlgDesativar(C, S, i) {
    const Cx = X(), mes = S.cur, rs = S.resumoDesativar(i, mes), jaFeitos = S.aportesJaFeitos(i, mes);
    dialogo(C, `<form class="form" method="dialog"><h3>Desativar ${C.esc(i.nome)}</h3><p class="det">A partir de ${C.mesCurto(mes)}: tira os % e apaga ${rs.n} ${rs.n === 1 ? 'depósito lançado' : 'depósitos lançados'} (${brl2(C, rs.soma)}). Meses anteriores ficam intactos. O saldo do app não some: reative quando quiser.</p>
      ${jaFeitos.length ? '<p class="det">Estes depósitos têm data até hoje e podem já ter sido feitos. Marque os que já foram (ficam lançados):</p>' + jaFeitos.map((x, n) => `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="m${n}" style="width:auto"> ${C.mesCurto(x.mes)} · ${brl2(C, x.valor)} em ${C.dataBR(x.d).slice(0, 5)}</label>`).join('') : ''}${botoes('Desativar')}</form>`, (f) => {
      const manter = {}; jaFeitos.forEach((x, n) => { if (f.get('m' + n) === 'on') manter[x.mes] = true; });
      const m = Cx.desativar(S, i, mes, manter); T(C).sel = ''; msg(C, m); C.mudou();
    });
  }
  function dlgPagos(C) {
    const Cx = X(), { esc } = C, E = C.E;
    const nomes = (E.dados.caixinhas || []).filter((c) => c.ativa !== false && String(c.nome || '').trim()).map((c) => String(c.nome).trim());
    let cx = nomes.find((n) => (E.dados.caixinhasDela || []).some((x) => String(x.caixinha || '').trim().toLowerCase() === n.toLowerCase())) || nomes[0] || '';
    const marcar = new Set();
    // gastos dos últimos 2 meses ainda sem caixinha: marque os que saíram dela
    const secMarcar = () => {
      if (!cx) return '';
      const linha = (k) => { const g = E.dados.gastos[k];
        return `<label class="vi pg-sr"><input type="checkbox" data-sr="${k}"${marcar.has(k) ? ' checked' : ''}><div class="d"><div>${esc(g.desc)} · ${brl2(C, g.valor)}</div><div>${C.dataBR(g.data).slice(0, 5)} · ${esc(g.forma)}</div></div></label>`; };
      const lista = Cx.gastosParaMarcar(E.dados, E.hoje).reverse().map(linha).join('');
      const soma = [...marcar].reduce((t, k) => t + (+(E.dados.gastos[k] || {}).valor || 0), 0);
      return `<h3>Saiu da caixinha?</h3><p class="det">Marque os gastos pagos com o dinheiro da caixinha: saem do saldo dela e dos seus gastos do mês.</p>
        <label>Caixinha<select data-srcx>${nomes.map((n) => `<option${n === cx ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
        <div class="pg-lista">${lista || '<p class="det">Nenhum gasto sem caixinha nos últimos 2 meses.</p>'}</div>
        <div class="botoes"><button type="button" class="btn pri" data-srok${marcar.size ? '' : ' disabled'}>Marcar ${marcar.size} · ${brl2(C, soma)}</button></div>`;
    };
    // resgates (dinheiro que voltou para a conta) que podem ter pago um gasto do mesmo valor
    const secResgates = () => {
      const q = Cx.sugestoesPagosPorCaixinha(E.dados, E.hoje);
      if (!q.sugestoes.length) return '';
      let h = '<h3 style="margin-top:14px">Resgates com gasto do mesmo valor</h3><p class="det">“Sim”: o gasto passa a ser da caixinha e o resgate sai (senão o saldo desconta duas vezes).</p>';
      q.sugestoes.forEach((s) => {
        h += `<div class="painel"><div class="det">Resgate de “${esc(s.nome)}”: ${brl2(C, s.falta)} em ${C.dataBR(s.data).slice(0, 5)}. Pagou este gasto?</div>` + s.candidatos.map((k) => { const g = E.dados.gastos[k];
          return `<div class="vi"><div class="d"><div>${esc(g.desc)} · ${brl2(C, g.valor)}</div><div>${C.dataBR(g.data).slice(0, 5)} · ${esc(g.forma)}</div></div><button type="button" class="btn peq pri" data-marca="${k}" data-rg="${s.resgate}" data-nm="${esc(s.nome)}">Sim</button></div>`; }).join('') + '</div>';
      });
      return h;
    };
    const html = () => '<form class="form" method="dialog">' + secMarcar() + secResgates() + '<div class="botoes"><button type="button" class="btn" data-fecha>Fechar</button></div></form>';
    const d = C.$('#dlg'); d.className = 'largo';
    const pinta = () => { const y = d.querySelector('.pg-lista') ? d.querySelector('.pg-lista').scrollTop : 0; d.innerHTML = html(); d.querySelector('[data-fecha]').onclick = () => d.close();
      const pl = d.querySelector('.pg-lista'); if (pl) pl.scrollTop = y;
      const sc = d.querySelector('[data-srcx]'); if (sc) sc.onchange = () => { cx = sc.value; marcar.clear(); pinta(); };
      d.querySelectorAll('[data-sr]').forEach((b) => { b.onchange = () => { const k = +b.dataset.sr; if (b.checked) marcar.add(k); else marcar.delete(k); pinta(); }; });
      const ok = d.querySelector('[data-srok]'); if (ok) ok.onclick = () => { const n = Cx.marcarPagos(E.dados, [...marcar], cx); marcar.clear(); E.dados.atualizadoEm = new Date().toISOString(); msg(C, (n === 1 ? '1 gasto marcado como pago pela ' : n + ' gastos marcados como pagos pela ') + cx + '.'); pinta(); };
      d.querySelectorAll('[data-marca]').forEach((b) => { b.onclick = () => { Cx.trocarResgatePorGasto(E.dados, +b.dataset.rg, +b.dataset.marca, b.dataset.nm); marcar.clear(); E.dados.atualizadoEm = new Date().toISOString(); msg(C, 'Gasto marcado como pago por ' + b.dataset.nm + '.'); pinta(); }; }); };
    pinta(); d.showModal(); d.addEventListener('close', () => { C.mudou(); }, { once: true });
  }

  // ================= ações e entradas =================
  function acao(C, a, el) {
    const t = T(C), Cx = X(); let S;
    if (a === 'msgfechar') { t.msg = ''; C.render(); return true; }
    if (a.startsWith('sub:')) { lerAportesDoDom(C); t.sub = a.slice(4); t.msg = ''; t.sel = ''; t.desf = null; if (t.sub === 'aportes') t.ap = null; if (t.sub === 'planejar') t.pp = null; C.render(); if (C.rolarTopo) C.rolarTopo(); else if (window.scrollTo) window.scrollTo(0, 0); return true; }
    if (a.startsWith('sel:')) { const n = a.slice(4), abre = n && t.sel !== n; if (C.passoCx && C.passoCx(abre ? n : '')) return true; t.sel = abre ? n : ''; t.msg = ''; C.render(); if (C.rolarTopo) C.rolarTopo(); else if (window.scrollTo) window.scrollTo(0, 0); return true; }
    if (a.startsWith('pp:')) { ppAcao(C, a.slice(3)); return true; }
    if (a.startsWith('marca:')) { lerAportesDoDom(C); const r = t.ap && t.ap[+a.slice(6)]; if (!r) return true; r.feito = !r.feito; if (r.feito && !r.data) r.data = C.E.hoje; gravarLinha(C, r); return true; }
    if (a.startsWith('ap:salva:')) { lerAportesDoDom(C); const r = t.ap && t.ap[+a.slice(9)]; if (!r) return true; r.feito = true; if (!r.data) r.data = C.E.hoje; gravarLinha(C, r); return true; }
    if (a.startsWith('ap:vis:')) { lerAportesDoDom(C); t.apVis = a.slice(7); C.render(); return true; }
    if (a === 'ap:desf') { desfazerLinha(C); return true; }
    S = carregar(C);
    if (a === 'nova') { dlgNova(C, S); return true; }
    if (a === 'geral') { dlgGeral(C, S); return true; }
    if (a === 'pagos') { dlgPagos(C); return true; }
    // v0.69 · resumo das caixinhas com a Alice em texto simples, para a área de transferência (nada é enviado)
    if (a === 'copiar') {
      const txt = (root.Conjunta || require('./conjunta.js')).resumoTexto(S, C.E.hoje); if (!txt) return true;
      const mostrar = () => root.Pergunta.escolher({ titulo: 'Resumo das caixinhas', texto: txt + '\n\nNão deu para copiar sozinho: selecione o texto acima e copie.', fechar: '', botoes: [{ v: '', t: 'Fechar', tipo: 'pri' }] });
      try { navigator.clipboard.writeText(txt).then(() => { msg(C, 'Resumo copiado: ' + txt.split('\n').length + ' linhas, pronto para colar.'); C.render(); }, mostrar); } catch (e) { mostrar(); }
      return true;
    }
    const i = itemSel(C, S); if (!i) return false;
    if (a === 'saldo') dlgSaldo(C, S, i);
    else if (a === 'avulso') dlgValor(C, S, i, 'Quanto você guardou a mais hoje? (R$)', 'Sai do livre e entra no saldo. Não conta como o depósito do mês. Dinheiro de outra pessoa: Mais › Dinheiro de outra pessoa.', 'Guardar', (v) => { if (v <= 0) return erroForm('Digite um valor positivo.'); C.E.microCx = { antes: S.parte(i, i.hoje, i.hojeDela) }; Cx.guardarAvulso(S, i, v); msg(C, i.nome + ': guardou ' + brl2(C, v) + ' a mais (avulso).'); C.mudou(); });
    else if (a === 'moversaldo') dlgValor(C, S, i, 'Quanto? (R$)', 'Continua no livre: só muda o “na conta”.', 'Guardar', (v0, tirar) => { if (v0 < 0) return erroForm('Digite um valor positivo e escolha Guardar ou Tirar.'); const v = tirar ? -v0 : v0; if (v > 0) C.E.microCx = { antes: S.parte(i, i.hoje, i.hojeDela) }; Cx.moverSaldo(S, i, v); msg(C, i.nome + ': ' + (v > 0 ? 'guardou ' : 'tirou ') + brl2(C, Math.abs(v)) + '.'); C.mudou(); }, 'Tirar');
    else if (a === 'terceiros') dlgTerceiros(C, S, i, null);
    else if (a.startsWith('av:')) { const p = a.split(':'), it = (T(C).av || [])[+p[2]]; if (it) { if (p[1] === 'x') desfazerAv(C, i, it); else dlgTerceiros(C, S, i, it); } }
    else if (a === 'meta') dlgMeta(C, S, i);
    else if (a === 'ajustes') dlgAjustes(C, S, i);
    else if (a === 'pct') dlgPct(C, S, i);
    else if (a === 'saidas') dlgSaidas(C, S, i);
    else if (a === 'renomear') dlgRenomear(C, S, i);
    else if (a === 'desativar') dlgDesativar(C, S, i);
    else if (a === 'mais') dlgMais(C, S, i);
    else return false;
    return true;
  }
  // campos que mudam sem botão (select do Planejar %, % digitado)
  function entrada(C, el) {
    const k = el.dataset.cxin, PP = PPm();
    if (k.startsWith('pp:')) {
      const S = carregar(C), st = ppEstado(C, S), p = k.split(':');
      if (p[1] === 'inicio') PP.mudarInicio(st.P, st.e, el.value);
      else if (p[1] === 'pct') { const v = ler(el.value); if (isFinite(v) && v >= 0 && v <= 100) st.e.pctSim[+p[2]] = Math.round(v * 10) / 1000; }
      C.render(); return true;
    }
    return false;
  }

  const api = { tela, acao, entrada, ler, ppFim, cxDepois, _graf: { pontosSaldo, svgSaldo, spark, barrasAportes, delaFutura } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TelaCaixinhas = api;
})(typeof window !== 'undefined' ? window : globalThis);
