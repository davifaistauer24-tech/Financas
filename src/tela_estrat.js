// Tela Estratificação (só os gráficos) e, desde a v0.62, a tela Grupos e regras (Sem grupo, Regras, Explorar, Palavras do carro), no menu do topo (v0.78).
// Contexto C do app.js: { E, $, esc, brl, pct, MESES, nomeMes, mesCurto, dataBR, mudou, render }.
(function (root) {
  'use strict';
  const pl = (n, um, mais) => n + ' ' + (n === 1 ? um : mais);   // v1.18 · "1 descrição", "2 descrições"
  const mod = (nome, arq) => (typeof module !== 'undefined' && module.exports ? require('./' + arq) : root[nome]);
  const Es = () => mod('Estrat', 'estratificacao.js'), Gr = () => mod('Grupos', 'grupos.js'), Li = () => mod('Limites', 'limites.js');
  const st = { aba: 'resumo', meses: 0, explGrupo: 'Sem grupo', explPer: 0, explSel: '', msg: '', clsSel: '', clsMsg: '', previaChave: '', previaExata: false };
  const nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }), nf2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const n0 = (v) => nf0.format(v), rs = (v) => (v < 0 ? '−R$ ' : 'R$ ') + nf2.format(Math.abs(v));
  const p0 = (x) => Math.round(x * 100) + '%', sg = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + n0(Math.abs(v));
  const ler = (s) => root.Motor.lerValor(s);
  const mm = (k) => ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][+k.slice(5, 7) - 1] + '/' + k.slice(2, 4);
  const ultimo = (k) => { let a = +k.slice(0, 4), m = +k.slice(5, 7) - 1; if (m < 1) { m = 12; a--; } return a + '-' + String(m).padStart(2, '0'); };

  function tabela(cab, linhas) {
    return `<div class="rolagem"><table><tr>${cab.map((c) => `<th>${c}</th>`).join('')}</tr>${linhas.map((l) => `<tr>${l.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table></div>`;
  }
  // v0.62 · o cadastro (o que cria ou muda regra) saiu da Estratificação para a tela própria "Grupos e regras" (E.aba = 'regras')
  const abas = [['classificar', 'Sem grupo'], ['regras', 'Regras'], ['explorar', 'Explorar'], ['carro', 'Palavras do carro'], ['limites', 'Limites']];
  const CAD = abas.map((a) => a[0]);

  function tela(C) {
    const E = C.E, esc = C.esc; if (!E.res) return '';
    if (E.aba === 'regras') {
      if (!CAD.includes(st.aba)) st.aba = 'classificar';
      const n = Gr().filaSemGrupo(E.dados, E.res).length;
      let h = `<div class="sl"><h1 class="sl-t">Grupos e regras</h1><div class="ex-vis lb-abas es-abas">${abas.map((a) => `<button class="${st.aba === a[0] ? 'ativo' : ''}" data-es="aba:${a[0]}">${a[1]}${a[0] === 'classificar' && n ? ' <b>' + n + '</b>' : ''}</button>`).join('')}</div>`;
      if (st.msg) h += `<div class="msg">${esc(st.msg)}</div>`;
      h += st.aba === 'explorar' ? explorar(C) : st.aba === 'classificar' ? classificar(C) : st.aba === 'carro' ? carroCfg(C) : st.aba === 'limites' ? limitesCfg(C) : regras(C);
      return h + '</div>';
    }
    let h = `<div class="sl"><div class="sh-top"><h1 class="sl-t">Estratificação</h1><button class="sh-gear ${st.cfg ? 'on' : ''}" data-es="cfg" aria-label="Período">${GEAR}</button></div>`;
    if (st.msg) h += `<div class="msg">${esc(st.msg)}</div>`;
    h += limitesMes(C) + resumo(C);
    return h + '</div>';
  }

  // ---------- Visão geral: gráficos interativos, texto mínimo ----------
  // v0.69: paleta única de categorias (graf.js), clara ou escura conforme o tema
  const Pal_ = () => root.Paleta || (typeof require !== 'undefined' ? require('./graf.js').Paleta : null);
  const pal = (i) => Pal_().cor(i);
  const GEAR = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
  const VIS = [['grupos', 'Grupos'], ['desc', 'Itens'], ['nat', 'Natureza'], ['plano', 'Plano'], ['carro', 'Carro']];
  const COR_N = { Essencial: 'var(--acento)', Escolha: 'var(--aviso)', 'Fixo/Parcelas': 'color-mix(in srgb, var(--txt) 40%, var(--card))' };
  st.vis = 'nat'; st.cfg = false; st.sg = '';   // v1.15 · abre na Natureza (a mais explicativa); a aba escolhida fica até fechar o app

  function resumo(C) {
    const E = C.E, esc = C.esc, e = Es().calcular(E.dados, E.res, E.hoje, st.meses || 0), media = e.kpis.mediaMes || 1;
    const fixo = Math.max(0, media - e.kpis.essencialMes - e.kpis.escolhaMes);
    let h = '';
    if (st.cfg) h += `<section class="sh-cfg"><div class="sh-ct"><b>Período</b><button class="sh-x" data-es="cfg" aria-label="Fechar">×</button></div><label class="sh-c" style="max-width:220px"><span>Meses completos considerados (2 a 24)</span><input class="campo-am" inputmode="numeric" data-esin="meses" value="${e.nMeses}"></label><p class="sh-nota">Consumo e assinaturas pela data da compra, ${mm(e.mesIni)} a ${mm(ultimo(e.mesFim))}. Tendência = média mensal de ${mm(e.mesMeio)} em diante menos a dos meses anteriores.</p></section>`;
    h += `<section class="lb-hero es-hero"><div class="lb-nums"><div class="lb-em"><small>Gasto por mês · ${mm(e.mesIni)} a ${mm(ultimo(e.mesFim))}</small><b>${rs(media)}</b></div>
      <div class="sh-comp es-comp"><i style="flex:${e.kpis.essencialMes};background:var(--acento)" data-tip="Essencial · ${rs(e.kpis.essencialMes)}/mês"></i><i style="flex:${e.kpis.escolhaMes};background:var(--aviso);animation-delay:.1s" data-tip="Escolha · ${rs(e.kpis.escolhaMes)}/mês"></i><i style="flex:${fixo};background:color-mix(in srgb, var(--txt) 38%, var(--card));animation-delay:.2s" data-tip="Fixo e parcelas · ${rs(fixo)}/mês"></i></div>
      <div class="sh-leg"><span><i style="background:var(--acento)"></i>essencial ${n0(e.kpis.essencialMes)}</span><span><i style="background:var(--aviso)"></i>escolha ${n0(e.kpis.escolhaMes)}</span><span><i style="background:color-mix(in srgb, var(--txt) 38%, var(--card))"></i>fixo ${n0(fixo)}</span></div>
      ${e.pendQ + e.semQ > 0 ? `<div class="es-pend">${e.pendQ ? `<a href="#" class="vr-chip e1" data-ir="lancamentos"><b>${e.pendQ}</b> sem “Precisava?”</a>` : ''}${e.semQ ? `<a href="#" class="vr-chip e1" data-es="aba:classificar"><b>${e.semQ}</b> sem grupo</a>` : ''}</div>` : ''}</div></section>`;
    h += `<section class="sh-det"><div class="ex-vis lb-abas">${VIS.map(([k, t]) => `<button class="${st.vis === k ? 'ativo' : ''}" data-es="vis:${k}">${t}</button>`).join('')}</div>`;
    if (st.vis === 'grupos') h += vGrupos(C, e);
    else if (st.vis === 'desc') h += vDesc(C, e);
    else if (st.vis === 'nat') h += vNat(C, e);
    else if (st.vis === 'plano') h += vPlano(C, e);
    else h += vCarro(C, e);
    return h + '</section>';
  }

  function vGrupos(C, e) {
    const esc = C.esc, mx = Math.max(...e.grupos.map((g) => g.total), 1), tmx = Math.max(...e.grupos.map((g) => Math.abs(g.tendencia)), 1);
    let h = `<div class="sh-dt"><h2>Por grupo</h2><span class="sh-chip" data-tip="Os grupos acima da linha somam 80% do gasto">${e.nTopG} de ${e.grupos.length} = 80%</span></div><div class="es-gl">`;
    e.grupos.forEach((g, i) => {
      if (e.nTopG && i === e.nTopG) h += '<div class="es-corte"><span>80% do gasto</span></div>';
      const t = g.tendencia, sub = t > 0.5 ? 'sobe' : t < -0.5 ? 'cai' : '';
      h += `<a href="#" class="es-g ${i < e.nTopG ? 'top' : ''}" style="animation-delay:${Math.min(i, 14) * 30}ms" data-es="exp:${esc(g.grupo)}" data-tip="<b>${esc(g.grupo)}</b><br>${n0(g.total)}/mês · ${p0(g.pct)} (acum. ${p0(g.acum)})<br>${pl(g.vezes, 'lançamento', 'lançamentos')}${g.sinal ? '<br>' + esc(g.sinal) : ''}"><span class="es-n"><i style="background:${pal(i)}"></i>${esc(g.grupo)}</span><div class="es-b" style="width:${g.total / mx * 100}%"><i class="ess" style="flex:${g.essencial}"></i><i class="esc" style="flex:${g.escolha}"></i><i class="fix" style="flex:${g.fixo}"></i></div><em>${n0(g.total)}</em><u class="${sub}">${sub ? (t > 0 ? '▲' : '▼') + ' ' + n0(Math.abs(t)) : ''}</u></a>`;
    });
    return h + '</div><div class="sh-leg"><span><i style="background:var(--acento)"></i>essencial</span><span><i style="background:var(--aviso)"></i>escolha</span><span><i style="background:color-mix(in srgb, var(--txt) 40%, var(--card))"></i>fixo</span><span>▲ sobe · ▼ cai (R$/mês)</span><span>toque para ver os lançamentos</span></div>';
  }

  function vDesc(C, e) {
    const esc = C.esc, L = e.pareto.slice(0, 14), mx = Math.max(...L.map((x) => x.mes), 1);
    // curva do Pareto: quanto os maiores somam
    const W = 300, H = 74, pts = e.pareto.map((p, i) => [i / Math.max(1, e.pareto.length - 1) * W, H - p.acum * (H - 6) - 3]);
    const corte = e.nCorteD ? e.nCorteD / Math.max(1, e.pareto.length - 1) * W : null;
    let h = `<div class="sh-dt"><h2>Maiores descrições</h2><span class="sh-chip" data-tip="Quantas descrições somam 80% do gasto">${e.nCorteD} de ${e.nDesc} = 80%</span></div>
      <svg viewBox="0 0 ${W} ${H}" class="es-curva" preserveAspectRatio="none"><path d="M0,${H - 3} ${pts.map((q) => 'L' + q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' ')}" fill="none" stroke="var(--acento)" stroke-width="2.4" vector-effect="non-scaling-stroke"/>${corte !== null ? `<line x1="${corte}" x2="${corte}" y1="0" y2="${H}" stroke="var(--aviso)" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>` : ''}</svg><div class="es-gl">`;
    L.forEach((p, i) => { h += `<div class="es-g top" style="animation-delay:${i * 30}ms" data-tip="<b>${esc(p.descricao)}</b><br>${esc(p.grupo)} · ${esc(p.natureza)}<br>${pl(p.vezes, 'vez', 'vezes')} · ticket ${n0(p.ticket)}<br>${p0(p.pct)} (acum. ${p0(p.acum)})"><span class="es-n"><i style="background:${COR_N[p.natureza] || 'var(--sub)'}"></i>${esc(p.descricao)}</span><div class="es-b" style="width:${p.mes / mx * 100}%"><i class="ess" style="flex:1;background:${COR_N[p.natureza] || 'var(--acento)'}"></i></div><em>${n0(p.mes)}</em><u>${p0(p.acum)}</u></div>`; });
    return h + '</div><p class="sh-nota">R$ por mês · à direita, quanto já somou do total.</p>';
  }

  function vNat(C, e) {
    const esc = C.esc, tot = e.naturezas.reduce((a, x) => a + x.mes, 0) || 1, fmx = Math.max(...e.faixas.map((x) => x.total), 1);
    let h = `<div class="sh-dt"><h2>Natureza</h2></div><div class="es-nat">${e.naturezas.map((x, i) => `<div class="es-nc" style="animation-delay:${i * 60}ms" data-tip="${esc(x.dica)}"><i style="background:${COR_N[x.natureza] || pal(i)}"></i><span>${esc(x.natureza)}</span><b>${n0(x.mes)}</b><small>${p0(x.pct)}${x.dica ? ' · ' + esc(x.dica) : ''}</small></div>`).join('')}</div>`;
    h += `<div class="sh-dt" style="margin-top:6px"><h2>Tamanho dos gastos</h2><span class="sh-chip"${e.reembolsos >= 0.5 ? ` data-tip="${esc('Só as compras: R$ ' + n0(e.faixasBase / e.nMeses) + '/mês, antes de R$ ' + n0(e.reembolsos / e.nMeses) + '/mês de reembolsos. O total da tela é o líquido.')}"` : ''}>% das compras${e.reembolsos >= 0.5 ? ' (sem reembolsos)' : ''}</span></div><div class="es-gl">${e.faixas.map((x, i) => `<div class="es-g top" style="animation-delay:${i * 40}ms" data-tip="<b>${esc(x.faixa)}</b><br>${pl(x.qtd, 'lançamento', 'lançamentos')} · R$ ${n0(x.total)}"><span class="es-n">${esc(x.faixa)}</span><div class="es-b" style="width:${x.total / fmx * 100}%"><i class="ess" style="flex:1"></i></div><em>${p0(x.pct)}</em><u>${x.qtd}×</u></div>`).join('')}</div>`;
    h += bolinhas(C, e);
    return h;
  }

  // v0.80 · 16. bolinhas que caem nas faixas: cada compra vira uma bolinha (as maiores sempre; das outras, uma amostra)
  function bolinhas(C, e) {
    const cs = (e.compras || []).filter((x) => x.v > 0); if (cs.length < 3) return '';
    const MAX = 180, ord = cs.slice().sort((a, b) => b.v - a.v);
    let sel = ord;
    if (ord.length > MAX) { const top = ord.slice(0, 60), resto = ord.slice(60), passo = resto.length / (MAX - 60); sel = top.concat(Array.from({ length: MAX - 60 }, (_, i) => resto[Math.floor(i * passo)])); }
    const somaG = {}; cs.forEach((x) => { somaG[x.g] = (somaG[x.g] || 0) + x.v; });
    const topG = Object.keys(somaG).sort((a, b) => somaG[b] - somaG[a]).slice(0, 4), gi = (g) => { const k = topG.indexOf(g); return k < 0 ? topG.length : k; };
    const gr = topG.concat(Object.keys(somaG).length > topG.length ? ['Outros'] : []);
    const j = { fx: ['Até 30', '30 a 100', '100 a 300', 'Acima de 300'], gr, n: cs.length, nf: cs.reduce((a, x) => { a[x.f] = (a[x.f] || 0) + 1; return a; }, [0, 0, 0, 0]), ng: cs.reduce((a, x) => { a[Math.min(gi(x.g), gr.length - 1)]++; return a; }, gr.map(() => 0)), vf: cs.reduce((a, x) => { a[x.f] = (a[x.f] || 0) + x.v; return a; }, [0, 0, 0, 0]).map(Math.round), vg: cs.reduce((a, x) => { a[Math.min(gi(x.g), gr.length - 1)] += x.v; return a; }, gr.map(() => 0)).map(Math.round), amostra: cs.length > sel.length, c: sel.map((x) => [Math.round(x.v * 100) / 100, x.f, Math.min(gi(x.g), gr.length - 1), String(x.d).slice(0, 40), String(x.m).slice(0, 10)]) };
    return `<div class="mi-bl" data-mi="bl" data-j="${C.esc(JSON.stringify(j))}"></div>`;
  }

  function vPlano(C, e) {
    const L = e.planoRealizado.slice().reverse().slice(-12), mx = Math.max(...L.map((x) => Math.max(x.plano, x.gastei)), 1), NM = ['Investir', 'Caixinhas', 'Fixos', 'Essencial', 'Escolha'];
    if (!st.sg || !L.some((x) => x.mes === st.sg)) st.sg = (L.find((x) => x.atual) || L[L.length - 1] || {}).mes;
    const sel = L.find((x) => x.mes === st.sg);
    let h = `<div class="sh-dt"><h2>Plano do dia 1 × gasto</h2><span class="sh-chip">toque num mês</span></div><div class="vr-fc es-pc" data-mi="bi" data-bi-sel=".vr-fm" data-bi-g=".vr-fb" data-bi-o="gastei">${L.map((x, i) => `<button class="vr-fm ${x.mes === st.sg ? 'sel' : ''}" data-es="sg:${x.mes}" data-bv="${Math.round(x.gastei || 0)}" data-br="${mm(x.mes)}" data-tip="<b>${mm(x.mes)}</b><br>plano ${n0(x.plano)}<br>gastei ${n0(x.gastei)}"><span class="vr-fb"><i class="pl" style="height:${x.plano / mx * 100}%;background:color-mix(in srgb, var(--txt) 22%, var(--card))"></i><i style="height:${x.gastei / mx * 100}%;background:${x.gastei > x.plano ? 'var(--ruim)' : 'var(--acento)'};animation-delay:${i * 40 + 60}ms"></i></span><small>${mm(x.mes).split('/')[0]}</small></button>`).join('')}</div><div class="sh-leg"><span><i style="background:color-mix(in srgb, var(--txt) 22%, var(--card))"></i>plano</span><span><i style="background:var(--acento)"></i>gastei</span><span><i style="background:var(--ruim)"></i>passou</span></div>`;
    if (sel) h += `<div class="vr-det"><div class="sh-dt"><h2>${mm(sel.mes)}${sel.atual ? ' (parcial)' : ''}</h2><span class="sh-chip ${sel.dif > 0 ? 'ruim' : 'ok'}">${sg(sel.dif)}</span></div><div class="es-pp">${sel.pcts.map((p, k) => `<div class="es-pi"><span>${NM[k]}</span><div class="es-pb"><i style="width:${Math.min(1, p || 0) * 100}%;background:${p > 1.0001 && k > 1 ? 'var(--ruim)' : 'var(--acento)'}"></i></div><em class="${p > 1.0001 && k > 1 ? 'ruim' : ''}">${p === null ? '–' : p0(p)}</em></div>`).join('')}</div></div>`;
    return h;
  }

  function vCarro(C, e) {
    const esc = C.esc, c = e.carro;
    if (!c.temPalavras) return '<p class="sh-vazio">Sem palavras-chave do carro. Cadastre em “Palavras do carro” (Grupos e regras).</p>';
    const tmx = Math.max(...c.tipos.map((x) => x.mes), 1), mmx = Math.max(...c.meses.map((x) => x.total), 1);
    let h = `<div class="sh-dt"><h2>Carro</h2><button class="btn peq" data-es="aba:carro">Palavras do carro</button></div><div class="sh-ms"><div class="sh-m"><small>Por mês</small><b>${rs(c.mesMedio)}</b></div><div class="sh-m"><small>12 meses</small><b>${rs(c.total)}</b></div>${c.pctSalario !== null ? `<div class="sh-m"><small>Do salário</small><b>${(c.pctSalario * 100).toFixed(1).replace('.', ',')}%</b></div>` : ''}</div>`;
    h += `<div class="es-gl">${c.tipos.map((x, i) => `<div class="es-g top" style="animation-delay:${i * 40}ms" data-tip="<b>${esc(x.tipo)}</b><br>${pl(x.qtd, 'lançamento', 'lançamentos')} · 12 meses ${n0(x.total)}"><span class="es-n"><i style="background:${pal(i)}"></i>${esc(x.tipo)}</span><div class="es-b" style="width:${x.mes / tmx * 100}%"><i class="ess" style="flex:1;background:${pal(i)}"></i></div><em>${n0(x.mes)}</em><u>${p0(x.pct)}</u></div>`).join('')}</div>`;
    h += `<div class="vr-fc es-pc" data-mi="bi" data-bi-sel=".vr-fm" data-bi-g=".vr-fb" data-bi-o="no carro">${c.meses.map((x, i) => `<div class="vr-fm" data-bv="${Math.round(x.total || 0)}" data-br="${mm(x.mes)}" data-tip="<b>${mm(x.mes)}</b><br>total ${n0(x.total)}<br>combustível ${n0(x.combustivel)} · outros ${n0(x.outros)}"><span class="vr-fb"><i style="height:${x.combustivel / mmx * 100}%;background:var(--aviso);animation-delay:${i * 40}ms;max-width:11px"></i><i style="height:${x.outros / mmx * 100}%;background:var(--acento);animation-delay:${i * 40 + 50}ms;max-width:11px"></i></span><small>${mm(x.mes).split('/')[0]}</small></div>`).join('')}</div><div class="sh-leg"><span><i style="background:var(--aviso)"></i>combustível</span><span><i style="background:var(--acento)"></i>outros</span></div>`;
    return h;
  }

  // ---------- v0.69 · limite mensal por grupo ----------
  const mesNome = (k) => ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][+k.slice(5, 7) - 1];
  function barraLimite(C, x) {
    const esc = C.esc, cls = x.nivel === 2 ? 'ruim' : x.nivel === 1 ? 'aviso' : '';
    const txt = x.nivel === 2 ? 'passou ' + rs(-x.falta) : 'faltam ' + rs(x.falta);
    // v0.79 · barra que transborda: escala até 125% do limite, o excesso escorre depois do traço do limite; arrastar mostra quanto sobra por dia
    const E_ = (root.MicroApp && root.MicroApp.ESC) || 1.25, hj = C.E.hoje, dRest = Math.max(1, new Date(+hj.slice(0, 4), +hj.slice(5, 7), 0).getDate() - +hj.slice(8, 10) + 1);
    const pd = Math.min(1, x.pct) / E_ * 100, px = Math.min(Math.max(0, x.pct - 1), E_ - 1) / E_ * 100;
    return `<div class="lim-l ${cls}"><div class="lim-t"><b>${esc(x.grupo)}</b><span>${rs(x.gasto)} de ${rs(x.limite)} · ${x.nivel ? (x.nivel === 2 ? '▲ ' : '! ') : ''}${p0(x.pct)}</span></div><div class="lim-tr ob-t" data-mi="ob" data-g="${x.gasto}" data-l="${x.limite}" data-d="${dRest}" data-cap="small" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="${Math.round(x.limite * E_)}" aria-valuenow="${Math.round(x.gasto)}" aria-label="${esc(x.grupo)}: arraste para ver quanto sobra por dia"><i class="ob-f" style="width:${pd.toFixed(1)}%"></i><i class="ob-g"></i><u class="ob-80" style="left:${(80 / E_).toFixed(1)}%"></u><u class="ob-lim" style="left:${(100 / E_).toFixed(1)}%"></u><i class="ob-x" style="left:${(100 / E_).toFixed(1)}%;width:${px.toFixed(1)}%"></i></div><small>${txt}</small></div>`;
  }
  // em Para onde vai o dinheiro: só aparece com algum limite definido
  function limitesMes(C) {
    const E = C.E, mes = E.hoje.slice(0, 7), L = Li().doMes(E.dados, E.res, mes);
    if (!L.length) return '';
    return `<section class="sh-det lim"><div class="sh-dt"><h2>Limites de ${mesNome(mes)} <button class="info" type="button" data-dica="O traço fino marca 80% do limite e o forte, o limite; o que passa escorre depois dele. Arraste na barra para ver quanto sobra por dia. Consumo e assinaturas do mês, pela data da compra." aria-label="O que é isto?">i</button></h2><a href="#" class="sh-chip" data-es="aba:limites">editar</a></div>${L.map((x) => barraLimite(C, x)).join('')}</section>`;
  }
  // em Grupos e regras: um campo por grupo
  function limitesCfg(C) {
    const E = C.E, esc = C.esc, D = E.dados, mes = E.hoje.slice(0, 7), L = Li().lista(D), gs = Li().gastoPorGrupo(D, E.res, mes);
    const nomes = Gr().listaDeGrupos(D).concat(Object.keys(L)).filter((g, i, a) => a.findIndex((x) => x.toLowerCase() === g.toLowerCase()) === i).sort((a, b) => a.localeCompare(b, 'pt', { sensitivity: 'base' }));
    const val = (g) => { const k = Object.keys(L).find((x) => x.toLowerCase() === g.toLowerCase()); return k ? nf2.format(L[k]) : ''; };
    const gasto = (g) => { const k = Object.keys(gs).find((x) => x.toLowerCase() === g.toLowerCase()); return k ? gs[k] : 0; };
    let h = `<div class="det">Teto mensal opcional por grupo. Quando o gasto do mês passa de 80%, aparece um aviso no Hoje; o andamento fica em Para onde vai o dinheiro. Deixe vazio para não ter limite.</div>`;
    if (!nomes.length) return h + '<div class="det">Nenhum grupo ainda. Crie regras primeiro.</div>';
    h += `<div class="lim-cfg">${nomes.map((g) => `<label class="lim-c"><span><b>${esc(g)}</b><small>${mesNome(mes)}: ${rs(gasto(g))}</small></span><input class="campo" inputmode="decimal" placeholder="sem limite" data-esin="lim:${esc(g)}" value="${val(g)}"></label>`).join('')}</div>`;
    return h;
  }

  // ---------- Explorar grupos ----------
  function explorar(C) {
    const E = C.E, esc = C.esc, D = E.dados, G = Gr(), grupos = G.listaDeGrupos(D);
    const r = G.explorar(D, E.res, st.explGrupo, st.explPer, E.hoje);
    const opt = (v, t) => `<option value="${esc(v)}"${st.explGrupo === v ? ' selected' : ''}>${esc(t)}</option>`;
    let h = `<div class="det">Escolha um grupo e veja tudo que caiu nele, por descrição, com o motivo.</div>
      <div class="filtros"><select data-esin="expgrupo">${opt('Sem grupo', '(Sem grupo)')}${opt('*todos*', '(Todos)')}${grupos.map((g) => opt(g, g)).join('')}</select>
      <select data-esin="expper"><option value="0"${st.explPer === 0 ? ' selected' : ''}>Últimos 12 meses</option><option value="1"${st.explPer === 1 ? ' selected' : ''}>Tudo até hoje</option><option value="2"${st.explPer === 2 ? ' selected' : ''}>Tudo (com futuro)</option></select></div>
      <div class="det">${pl(r.itens.length, 'descrição', 'descrições')} · ${pl(r.qtd, 'lançamento', 'lançamentos')} · R$ ${n0(r.total)} · ${pl(r.meses, 'mês', 'meses')}</div>`;
    h += tabela(['Descrição', 'Vezes', 'Total', 'Motivo'], r.itens.map((x) => [`<a href="#" data-es="sel:${esc(x.chave)}">${esc(x.descricao)}</a>`, x.vezes, rs(x.total), esc(x.origem)]));
    const sel = r.itens.find((x) => x.chave === st.explSel);
    if (sel) {
      h += `<section class="es-form"><b>${esc(sel.descricao)} · ${pl(sel.vezes, 'lançamento', 'lançamentos')}</b><div class="det">${sel.detalhe.slice(0, 12).map((d) => C.dataBR(d.data) + ' ' + nf2.format(d.valor)).join(' · ')}</div>
        <div class="es-fl"><input class="campo" list="gruposLista" placeholder="Mover para…" data-esin="destino" value="${esc(st.destino || '')}"><datalist id="gruposLista">${grupos.map((g) => `<option value="${esc(g)}">`).join('')}</datalist>
        <button class="btn peq" data-es="mover">Mover só estes</button><button class="btn peq" data-es="tirar">Voltar a seguir as regras</button></div>
        <div class="es-fl"><input class="campo" placeholder="Palavra-chave da regra" data-esin="chave" value="${esc(st.previaChave || '')}">
        <label><input type="checkbox" data-esin="exata"${st.previaExata ? ' checked' : ''}> Exata</label><button class="btn peq" data-es="criar">Criar regra para o destino</button></div></section>`;
    }
    return h;
  }

  // ---------- Classificar (fila sem grupo) ----------
  function classificar(C) {
    const E = C.E, esc = C.esc, D = E.dados, G = Gr(), fila = G.filaSemGrupo(D, E.res), grupos = G.listaDeGrupos(D);
    if (!st.clsSel && fila.length) st.clsSel = fila[0].descricao;
    const sel = fila.find((x) => x.descricao === st.clsSel) || fila[0];
    let h = `<div class="det">${pl(fila.length, 'descrição', 'descrições')} sem grupo. Escolha uma para trazer a palavra-chave; salve a regra e ela sai da fila.</div>`;
    if (!fila.length) return h + '<div class="det">Tudo classificado.</div>';
    h += tabela(['Descrição', 'Vezes', 'R$ total'], fila.slice(0, 40).map((x) => [`<a href="#" data-es="cls:${esc(x.descricao)}">${esc(x.descricao)}</a>`, x.vezes, rs(x.total)]));
    const chave = st.clsChave !== undefined && st.clsChave !== null ? st.clsChave : (sel ? Es().normTxt(sel.descricao) : '');
    const pv = G.previa(D, E.res, chave, st.clsExata);
    h += `<section class="es-form"><b>Nova regra</b><div class="es-fl"><input class="campo" data-esin="clschave" value="${esc(chave)}" placeholder="Palavra-chave">
      <label><input type="checkbox" data-esin="clsexata"${st.clsExata ? ' checked' : ''}> Exata</label>
      <input class="campo" list="gruposLista2" data-esin="clsgrupo" placeholder="Grupo" value="${esc(st.clsGrupo || '')}"><datalist id="gruposLista2">${grupos.map((g) => `<option value="${esc(g)}">`).join('')}</datalist>
      <button class="btn pri" data-es="clssalvar">Salvar regra</button><button class="btn" data-es="clsso" data-tip="Grava &quot;grupo: X&quot; nas Observações só dos lançamentos desta descrição, sem criar regra">Só nestes</button><button class="btn" data-es="clspular" data-tip="Vai para a próxima descrição sem mudar nada">Pular</button></div>
      <div class="det">${pv.itens.length ? `Pegaria ${pl(pv.itens.length, 'descrição', 'descrições')}, ${pl(pv.qtd, 'lançamento', 'lançamentos')}, R$ ${n0(pv.total)}: ${pv.itens.slice(0, 6).map((x) => esc(x.descricao) + ' (' + esc(x.grupoAtual) + ')').join(', ')}` : 'Nenhuma descrição casa com essa palavra.'}</div>
      ${st.clsMsg ? `<div class="det ruim">${esc(st.clsMsg)}</div>` : ''}</section>`;
    return h;
  }

  // ---------- Regras de grupos ----------
  const TIPOS_CARRO = ['Seguro', 'Impostos e taxas', 'Combustível', 'Manutenção', 'Estacionamento'];
  function carroCfg(C) {
    const D = C.E.dados, esc = C.esc, L = D.carroPalavras || [], tipos = TIPOS_CARRO.concat(L.map((x) => x.tipo)).filter((t, i, a) => t && a.indexOf(t) === i);
    return `<div class="det">Lançamento cuja descrição tem a palavra (início de palavra, sem acento) conta como carro. A primeira linha que bater define o tipo.</div>
      <div class="det"><input placeholder="Palavra" data-esin="cpal" value="${esc(st.cPal || '')}"> <input list="tpcarro" placeholder="Tipo" data-esin="ctipo" value="${esc(st.cTipo || '')}"><datalist id="tpcarro">${tipos.map((t) => `<option value="${esc(t)}">`).join('')}</datalist> <button class="btn pri" data-es="cnova">Adicionar</button></div>
      ${tabela(['Palavra', 'Tipo', ''], L.map((x, i) => [esc(x.palavra), esc(x.tipo), `<button data-es="cdel:${i}">Excluir</button>`]))}`;
  }
  function regras(C) {
    const E = C.E, esc = C.esc, D = E.dados, G = Gr(), lista = D.regrasGrupos || [], grupos = G.listaDeGrupos(D);
    let h = `<div class="det">${pl(lista.length, 'regra', 'regras')}. "Contém" pega toda descrição com a palavra (a mais longa vale primeiro); "Exata" só a igual. A regra vale também para os lançamentos já feitos; "grupo: X" nas Observações vence a regra.</div>
      <section class="es-form"><b>Nova regra</b><div class="es-fl"><input class="campo" data-esin="rchave" placeholder="Palavra-chave" value="${esc(st.rChave || '')}">
      <input class="campo" list="gruposLista3" data-esin="rgrupo" placeholder="Grupo" value="${esc(st.rGrupo || '')}"><datalist id="gruposLista3">${grupos.map((g) => `<option value="${esc(g)}">`).join('')}</datalist>
      <label><input type="checkbox" data-esin="rexata"${st.rExata ? ' checked' : ''}> Exata</label><button class="btn pri" data-es="rnova">Adicionar</button></div></section>`;
    const usos = G.usosDasRegras(D), nUso = (r) => usos.get(Es().normTxt(r.chave)) || 0;
    h += `<div class="filtros"><button class="${st.rSemUso ? '' : 'ativo'}" data-es="rver">Todas</button><button class="${st.rSemUso ? 'ativo' : ''}" data-es="rver">Sem uso (${lista.filter((r) => !nUso(r)).length})</button></div>`;
    const ord = lista.map((r, i) => ({ r, i })).filter((x) => !st.rSemUso || !nUso(x.r)).sort((a, b) => a.r.grupo.localeCompare(b.r.grupo, 'pt') || a.r.chave.localeCompare(b.r.chave, 'pt'));
    h += tabela(['Palavra-chave', 'Grupo', 'Tipo', 'Decide', ''], ord.map((x) => [esc(x.r.chave), esc(x.r.grupo), esc(x.r.tipo || 'Contém'), nUso(x.r), `<button class="btn peq" data-es="rdel:${x.i}">Excluir</button>`]));
    return h;
  }

  function acao(C, v) {
    const p = v.split(':'), a = p[0], rest = p.slice(1).join(':'), D = C.E.dados, G = Gr();
    if (a === 'aba') { st.aba = rest; st.msg = ''; C.E.aba = CAD.includes(rest) ? 'regras' : 'estrat'; C.render(); if (C.rolarTopo) C.rolarTopo(); else if (typeof window !== 'undefined') window.scrollTo(0, 0); return true; }
    if (a === 'cfg') { st.cfg = !st.cfg; C.render(); return true; }
    if (a === 'vis') { st.vis = rest; C.render(); return true; }
    if (a === 'sg') { st.sg = rest; C.render(); return true; }
    if (a === 'exp') { st.explGrupo = rest; st.explSel = ''; st.aba = 'explorar'; C.E.aba = 'regras'; C.render(); if (C.rolarTopo) C.rolarTopo(); else if (typeof window !== 'undefined') window.scrollTo(0, 0); return true; }
    if (a === 'sel') { st.explSel = st.explSel === rest ? '' : rest; C.render(); return true; }
    if (a === 'mover' || a === 'tirar' || a === 'criar') {
      const r = G.explorar(D, C.E.res, st.explGrupo, st.explPer, C.E.hoje), it = r.itens.find((x) => x.chave === st.explSel); if (!it) return true;
      if (a === 'tirar') { G.voltarARegra(D, it.linhas); st.msg = '"' + it.descricao + '" volta a seguir as regras.'; C.mudou(); return true; }
      const dest = String(st.destino || '').trim(); if (!dest) { st.msg = 'Escolha o grupo de destino em "Mover para".'; C.render(); return true; }
      if (a === 'mover') { G.moverLinhas(D, it.linhas, dest); st.msg = '"' + it.descricao + '" → ' + dest + ' (' + pl(it.linhas.length, 'lançamento', 'lançamentos') + ').'; C.mudou(); return true; }
      const er = G.salvarRegra(D, -1, st.previaChave, dest, st.previaExata); st.msg = er || 'Regra salva: "' + st.previaChave + '" → ' + dest + (st.previaExata ? ' (Exata)' : ' (Contém)') + '. Lançamentos com "grupo:" manual não mudam.';
      if (!er) C.mudou(); else C.render(); return true;
    }
    if (a === 'cls') { st.clsSel = rest; st.clsChave = null; st.clsMsg = ''; C.render(); return true; }
    if (a === 'clssalvar') {
      // v1.21 · a palavra é a que a tela mostra: se a descrição escolhida já saiu da fila, é a primeira (antes a regra ia com a antiga)
      const fila = G.filaSemGrupo(D, C.E.res), sel = fila.find((x) => x.descricao === st.clsSel) || fila[0];
      const chave = st.clsChave !== undefined && st.clsChave !== null ? st.clsChave : sel ? Es().normTxt(sel.descricao) : '', er = G.salvarRegra(D, -1, chave, st.clsGrupo, st.clsExata);
      st.clsMsg = er; if (!er) { st.clsChave = null; st.clsSel = ''; C.mudou(); } else C.render(); return true;
    }
    if (a === 'clsso' || a === 'clspular') {
      const fila = G.filaSemGrupo(D, C.E.res), k = Math.max(0, fila.findIndex((x) => x.descricao === st.clsSel)), sel = fila[k]; if (!sel) return true;
      if (a === 'clspular') { st.clsSel = (fila[k + 1] || fila[0]).descricao; st.clsChave = null; st.clsMsg = ''; C.render(); return true; }
      const g = String(st.clsGrupo || '').trim(); if (!g) { st.clsMsg = 'Escolha ou digite um grupo.'; C.render(); return true; }
      G.moverLinhas(D, sel.linhas, g); st.clsMsg = ''; st.msg = '"' + sel.descricao + '" → ' + g + (sel.linhas.length === 1 ? ' só neste lançamento.' : ' só nestes ' + sel.linhas.length + ' lançamentos.'); st.clsSel = ''; st.clsChave = null; C.mudou(); return true;
    }
    if (a === 'rver') { st.rSemUso = !st.rSemUso; C.render(); return true; }
    if (a === 'rnova') { const er = G.salvarRegra(D, -1, st.rChave, st.rGrupo, st.rExata); st.msg = er || 'Regra salva.'; if (!er) { st.rChave = ''; C.mudou(); } else C.render(); return true; }
    if (a === 'cnova') { const pal = String(st.cPal || '').trim(), tp = String(st.cTipo || '').trim(); if (!pal || !tp) { st.msg = 'Preencha palavra e tipo.'; C.render(); return true; } (D.carroPalavras = D.carroPalavras || []).push({ palavra: pal, tipo: tp }); st.cPal = ''; st.msg = 'Palavra adicionada.'; C.mudou(); return true; }
    if (a === 'cdel') {                                   // apagar pede confirmação (antes apagava no 1º toque, sem desfazer)
      const L = D.carroPalavras || [], x = L[+rest]; if (!x) return true;
      root.Pergunta.confirmar('Excluir a palavra "' + x.palavra + '"?', 'Tipo: ' + x.tipo + '.', 'Excluir', 'Voltar', true).then((sim) => {
        if (!sim) return; const lst = C.E.dados.carroPalavras || [], j = lst.indexOf(x) >= 0 ? lst.indexOf(x) : lst.findIndex((y) => y && y.palavra === x.palavra && y.tipo === x.tipo);
        if (j < 0) { st.msg = 'A palavra não está mais na lista.'; C.render(); return; }
        lst.splice(j, 1); st.msg = 'Palavra excluída.'; C.mudou();
      });
      return true;
    }
    if (a === 'rdel') {
      const r = (D.regrasGrupos || [])[+rest]; if (!r) { st.msg = 'A regra não está mais na tabela (feche e abra de novo).'; C.render(); return true; }
      root.Pergunta.confirmar('Excluir a regra "' + r.chave + '"?', 'Grupo: ' + r.grupo + '.', 'Excluir', 'Voltar', true).then((sim) => {
        if (!sim) return; const lst = C.E.dados.regrasGrupos || [], j = lst.indexOf(r) >= 0 ? lst.indexOf(r) : lst.findIndex((y) => y && y.chave === r.chave && y.grupo === r.grupo && (y.tipo || '') === (r.tipo || ''));
        const er = j < 0 ? 'A regra não está mais na tabela (feche e abra de novo).' : G.excluirRegra(C.E.dados, j);
        st.msg = er || 'Regra excluída.'; if (!er) C.mudou(); else C.render();
      });
      return true;
    }
    return false;
  }
  function entrada(C, el) {
    const k = el.dataset.esin, v = el.type === 'checkbox' ? el.checked : el.value;
    if (k.startsWith('lim:')) { const er = Li().definir(C.E.dados, k.slice(4), v); st.msg = er; if (er) C.render(); else C.mudou(); return; }
    if (k === 'meses') { const n = ler(v); st.meses = isFinite(n) ? Math.min(24, Math.max(2, Math.round(n))) : 0; C.E.dados.estratMeses = st.meses; C.mudou(); return; }
    if (k === 'expgrupo') { st.explGrupo = v; st.explSel = ''; C.render(); return; }
    if (k === 'expper') { st.explPer = +v; st.explSel = ''; C.render(); return; }
    if (k === 'cpal') { st.cPal = v; return; }
    if (k === 'ctipo') { st.cTipo = v; return; }
    if (k === 'destino') { st.destino = v; return; }
    if (k === 'chave') { st.previaChave = v; return; }
    if (k === 'exata') { st.previaExata = v; return; }
    if (k === 'clschave') { st.clsChave = v; C.render(); return; }
    if (k === 'clsexata') { st.clsExata = v; C.render(); return; }
    if (k === 'clsgrupo') { st.clsGrupo = v; return; }
    if (k === 'rchave') { st.rChave = v; return; }
    if (k === 'rgrupo') { st.rGrupo = v; return; }
    if (k === 'rexata') { st.rExata = v; return; }
  }

  const api = { tela, acao, entrada, st };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaEstrat = api;
})(typeof window !== 'undefined' ? window : globalThis);
