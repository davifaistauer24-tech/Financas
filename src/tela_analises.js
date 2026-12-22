// Telas Carteira, Mapa de calor e Fluxo + as opções "Carteira", "Calor" e "Fluxo" do seletor da direita do Consolidado.
// Contexto C do app.js: { E, $, esc, brl, pct, MESES, nomeMes, mesCurto, dataBR, mudou, render }.
(function (root) {
  'use strict';
  const Gv = () => (typeof module !== 'undefined' && module.exports ? require('./gaveta.js') : root.Gaveta);
  const mod = (nome, arq) => (typeof module !== 'undefined' && module.exports ? require('./' + arq) : root[nome]);
  const Ca = () => mod('Carteira', 'carteira.js'), Mc = () => mod('MapaCalor', 'mapacalor.js'), Fx = () => mod('Fluxo', 'fluxo.js'), Sa = () => mod('Saude', 'saude.js');
  const est = { calorSel: '', calorEsc: 'hist', fluxoSel: '', cartAberta: {}, semZerados: false, cartMsg: '', cartSel: '', cartCfg: false, cartCompra: false, calorAba: 'cal', calorMes: '', calorCfg: false, movSel: '', movTk: '', movTodos: false };
  try { if (typeof localStorage !== 'undefined') est.calorEsc = localStorage.getItem('calorEscala') === 'mes' ? 'mes' : 'hist'; } catch (e) { /* */ }
  const nf2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rs2 = (v) => (v < 0 ? '−R$ ' : 'R$ ') + nf2.format(Math.abs(v));
  const p1 = (x) => (x * 100).toFixed(1).replace('.', ',') + '%';
  const ler = (s) => root.Motor.lerValor(s), lerQ = (s) => root.Motor.lerQtd(s);   // quantidade: "8.775" = 8,775 cotas
  const tinta = (t) => `background:color-mix(in srgb,var(--acento) ${Math.round(t * 100)}%,var(--card));${t > 0.6 ? 'color:var(--acento-txt)' : ''}`;
  const sincAportes = (C) => { if (root.Aporte && root.Aporte.sincronizarGastos) root.Aporte.sincronizarGastos(C.E.dados); };   // a linha "Carteira: aportes" acompanha
  const DOW3 = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];

  // ====================== CARTEIRA ======================
  const Pal_ = () => root.Paleta || (typeof require !== 'undefined' ? require('./graf.js').Paleta : null);
  const r0 = (v) => (v < 0 ? '−R$ ' : 'R$ ') + new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }).format(Math.abs(v));
  function carteira(C) {
    const E = C.E, esc = C.esc, brl = C.brl, D = E.dados;
    if (!E.res) return '';
    const K = Ca().calcular(D);
    let h = `<div class="sl sh cr">`;
    if (!K.ok) return h + `<h1 class="sl-t">Carteira</h1><p class="det">${esc(K.sem)}</p></div>`;
    const S = Sa().calcular(D, E.res, E.hoje), CA = S.carteira, st = E.cot || {}, cq = D.carteira.cotEm;
    const cls = K.classes.map((c, i) => ({ ...c, cor: Pal_().cor(i) }));
    if (est.cartSel !== '__todos' && !cls.some((c) => c.classe === est.cartSel && c.ativos.length)) est.cartSel = (cls.slice().sort((x, y) => y.falta - x.falta).find((c) => c.ativos.length) || cls[0]).classe;
    const gear = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
    h += `<div class="sh-top"><h1 class="sl-t">Carteira</h1><div class="ca-bt"><button class="sh-gear" data-cot="1" ${st.rodando ? 'disabled' : ''} aria-label="Atualizar cotações" data-tip="${st.rodando ? 'Buscando…' : 'Atualizar cotações'}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="${st.rodando ? 'ca-gira' : ''}"><path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/></svg></button><button class="sh-gear ${est.cartCfg ? 'on' : ''}" data-an="cart:cfg" aria-label="Configurar">${gear}</button></div></div>`;
    if (st.msg || est.cartMsg) h += `<div class="msg">${esc(st.msg || est.cartMsg)}</div>`;
    // compras fora do plano: ficam na engrenagem (v0.61); a compra do mês sai do Aporte do mês
    const tks = K.classes.reduce((l, q) => l.concat(q.ativos.map((a) => a.ticker)), []);
    const comprasH = `<details ${est.cartCompra ? 'open' : ''} class="ca-det" style="margin-top:12px"><summary data-an="cart:compra"><b>Registrar compra ou venda fora do plano</b></summary><div class="sh-cg" style="margin-top:10px">
      <label class="sh-c"><span>Tipo</span><select id="anTp" class="campo-am"><option value="compra">Compra</option><option value="venda">Venda</option></select></label>
      <label class="sh-c"><span>Ticker</span><select id="anTk" class="campo-am">${tks.map((t) => `<option>${esc(t)}</option>`).join('')}</select></label><label class="sh-c"><span>Data</span><input id="anDt" type="date" class="campo-am" value="${E.hoje}"></label>
      <label class="sh-c"><span>Quantidade</span><input id="anQt" class="campo-am" inputmode="decimal" placeholder="0"></label><label class="sh-c"><span>Valor (R$)</span><input id="anVl" class="campo-am" inputmode="decimal" placeholder="pago na compra, recebido na venda"></label></div>
      <div class="ca-ac"><button class="btn pri" data-an="cart:comprar">Registrar</button></div><div id="anMsg" class="det"></div></details>`;
    if (est.cartCfg) h += `<section class="sh-cfg"><div class="sh-ct"><b>Novo ativo ou classe</b><button class="sh-x" data-an="cart:cfg" aria-label="Fechar">×</button></div><div class="sh-cg">
      <label class="sh-c"><span>Classe</span><input id="naCl" class="campo-am" list="naCls" placeholder="existente ou nova"><datalist id="naCls">${K.classes.map((c) => `<option value="${esc(c.classe)}">`).join('')}</datalist></label>
      <label class="sh-c"><span>Ticker (vazio = só a classe)</span><input id="naTk" class="campo-am" placeholder="ex.: BOVA11"></label>
      <label class="sh-c"><span>Quantidade</span><input id="naQt" class="campo-am" inputmode="decimal"></label><label class="sh-c"><span>Valor R$ (vazio = cotação)</span><input id="naVl" class="campo-am" inputmode="decimal"></label>
      <label class="sh-c"><span>Meta da classe nova (%)</span><input id="naMt" class="campo-am" inputmode="decimal" placeholder="0"></label></div>
      <div class="ca-ac"><button class="btn pri" data-an="cart:novo">Adicionar</button><button class="btn" data-an="cart:zerados">${est.semZerados ? 'Mostrar zerados' : 'Esconder zerados'}</button></div>${comprasH}</section>`;
    // topo: patrimônio e composição
    const maior = K.classes.filter((c) => c.meta > 0).sort((x, y) => Math.abs(y.dif) - Math.abs(x.dif))[0];
    h += `<section class="lb-hero ca-hero"><div class="lb-nums"><div class="lb-em"><small>Patrimônio</small><b>${brl(K.total)}</b><span>${K.nAtivos} ${K.nAtivos === 1 ? 'ativo' : 'ativos'} em ${K.classes.length} ${K.classes.length === 1 ? 'classe' : 'classes'} · ${cq ? 'cotações de ' + new Date(cq).toLocaleDateString('pt-BR') : 'cotações ainda não buscadas'}</span></div>
      <div class="ca-comp">${cls.filter((c) => c.atual > 0).map((c, i) => `<i style="flex:${c.atual};background:${c.cor};animation-delay:${i * 70}ms" data-tip="${esc(c.classe)} · ${brl(c.atual)} · ${p1(c.pct)}"></i>`).join('')}</div>
      <div class="lb-ms"><div class="sh-m" data-tip="${esc(CA.det || '')}"><small>Retorno (TIR)</small><b class="${CA.alerta ? 'ruim' : ''}">${esc(CA.txt || '—')}</b></div><div class="sh-m"><small>Maior desvio</small><b class="${maior && Math.abs(maior.dif) > 0.03 ? 'ruim' : ''}">${maior ? (maior.dif >= 0 ? '+' : '−') + p1(Math.abs(maior.dif)) + ' ' + esc(maior.classe) : '—'}</b></div></div></div></section>`;
    // v0.97 · divisórias: arraste para desenhar a meta (encaixa de 0,5 em 0,5%) ou digite qualquer valor; a lista diz quanto comprar ou vender
    const dvc = cls.filter((c) => c.meta > 0 || c.atual > 0);
    let metaH = '';   // v1.22 · a meta muda pouco: guardada embaixo do "Quanto falta", com os % à direita
    if (dvc.length >= 2) {
      const dv = { tot: K.totalAtivos, cl: dvc.map((c) => ({ c: c.classe, m: c.meta, a: c.pct, cor: c.cor })) };
      metaH = Gv().html('ca_meta', 'Meta de alocação', dvc.map((c) => Math.round(c.meta * 100)).join(' · ') + '%', `<div class="cr-dv" data-mi="dv" data-dv="${esc(JSON.stringify(dv))}"><span class="sh-chip">arraste ou digite</span><div class="dv-b"></div><div class="dv-l"></div></div>`);
    }
    // rebalanceamento
    const ord = cls.slice().sort((x, y) => y.falta - x.falta), mx = Math.max(...cls.map((c) => Math.max(c.pct, c.meta)), 0.01) * 1.08;
    h += `<section class="sh-det"><div class="sh-dt"><h2>Quanto falta para a meta</h2><span class="sh-chip">traço = meta</span></div><button class="ca-todos${est.cartSel === '__todos' ? ' sel' : ''}" data-an="cart:sel:__todos">Ver todos os ativos <small>${K.nAtivos}</small></button><div class="ca-rows">${ord.map((c, i) => {
      const ok = Math.abs(c.dif) <= 0.01, comprar = c.falta > 0 && !ok;
      return `<button class="ca-r ${c.classe === est.cartSel ? 'sel' : ''}" data-an="cart:sel:${esc(c.classe)}" style="animation-delay:${i * 45}ms"><span class="ca-n"><i style="background:${c.cor}"></i>${esc(c.classe)}</span><div class="ca-t" data-tip="${esc(c.classe)} · atual ${p1(c.pct)} · meta ${p1(c.meta)}${c.risco !== null ? ' · risco ' + p1(c.risco) : ''}"><b style="width:${(c.pct / mx * 100).toFixed(1)}%;background:${c.cor};animation-delay:${i * 60}ms"></b><u style="left:${(c.meta / mx * 100).toFixed(1)}%"></u></div><span class="ca-v">${p1(c.pct)}</span><span class="ca-d ${comprar ? 'ruim' : ok ? 'ok' : ''}">${ok ? '✓ na meta' : (comprar ? 'falta ' : 'passou ') + p1(Math.abs(c.dif))}</span></button>`; }).join('')}</div>
      <button class="btn pri ca-calc" data-ir="aporte">Calcular o aporte de ${esc(C.mesCurto(E.hoje.slice(0, 7)))}</button></section>`;
    h += metaH;
    // detalhe da classe
    let c = cls.find((x) => x.classe === est.cartSel);
    if (est.cartSel === '__todos') { const todos = [].concat(...cls.map((q) => q.ativos.map((a) => Object.assign({}, a, { cor: q.cor, cl: q.classe })))).sort((x, y) => y.valor - x.valor);
      c = { classe: 'Todos os ativos', cor: 'var(--acento)', atual: K.total, meta: 0, risco: null, dif: 0, ativos: todos, todos: true }; }
    if (c && c.ativos.length) {
      const lista = c.ativos.filter((a) => !(est.semZerados && !(a.qtd > 0) && !(a.valor > 0))), mxa = Math.max(...lista.map((a) => a.valor), 1);
      h += `<section class="sh-det" key="${esc(c.classe)}"><div class="sh-dt"><h2><i class="ca-dot" style="background:${c.cor}"></i>${esc(c.classe)}</h2><b>${brl(c.atual)}</b></div>
        <div class="ca-meta"${c.todos ? ' style="display:none"' : ''}><label>Meta <input class="campo-am" inputmode="decimal" data-anin="meta:${esc(c.classe)}" value="${String(Math.round(c.meta * 1000) / 10).replace('.', ',')}">%</label>${c.risco !== null ? `<span class="sh-chip">risco ${p1(c.risco)}</span>` : ''}<span class="sh-chip ${Math.abs(c.dif) > 0.03 ? 'ruim' : ''}">${(c.dif >= 0 ? '+' : '−') + p1(Math.abs(c.dif))} da meta</span></div>
        <div class="ca-ativos">${lista.map((a, i) => `<div class="ca-a"><span class="ca-tk">${a.cl ? '<i class="ca-dot" style="background:' + a.cor + '" data-tip="' + esc(a.cl) + '"></i>' : ''}${esc(a.ticker)}<a href="#" data-an="cart:rm:${esc(a.ticker)}" title="Remover da carteira" aria-label="Remover">×</a></span><div class="ca-at" data-tip="${esc(a.ticker)} · ${a.pctClasse === null ? '—' : p1(a.pctClasse)} da classe${a.nota !== null ? ' · nota ' + a.nota : ''}"><b style="width:${(a.valor / mxa * 100).toFixed(1)}%;background:${a.cor || c.cor};animation-delay:${i * 40}ms"></b></div><span class="ca-pc">${a.pctClasse === null ? '' : Math.round(a.pctClasse * 100) + '%'}</span><input class="campo-am" inputmode="decimal" data-anin="qtd:${esc(a.ticker)}" value="${root.Motor.fmtQtd(a.qtd)}" aria-label="Quantidade" data-tip="Quantidade"><input class="campo-am" inputmode="decimal" data-anin="valor:${esc(a.ticker)}" value="${String(Math.round(a.valor * 100) / 100).replace('.', ',')}" aria-label="Valor" data-tip="Valor R$"></div>`).join('')}</div>
        <small class="sh-ch">Quantidade e valor editáveis. Com cotação, mudar a quantidade recalcula o valor.</small></section>`;
    }
    h += historico(C, tks);
    return h + '</div>';
  }
  // v1.04 · histórico de compras e vendas, com desfazer e editar (toque numa linha)
  function historico(C, tks) {
    const D = C.E.dados, esc = C.esc, M = Ca().movimentos(D), fq = root.Motor.fmtQtd;
    const L = M.filter((m) => !est.movTk || String(m.ticker).toLowerCase() === est.movTk.toLowerCase()), N = est.movTodos ? L.length : 12;
    let h = '';
    const guarda = (x) => Gv().html('ca_hist', 'Histórico de compras e vendas', M.length ? String(M.length) : 'vazio', x, { cls: 'ca-mov' });
    if (!M.length) return guarda('<p class="sh-nota">Nenhuma compra ou venda no histórico.</p>');
    const tkm = [...new Set(M.map((m) => m.ticker))].sort();
    h += `<label class="sh-c ca-movf"><span>Ativo</span><select class="campo-am" data-anin="movtk"><option value="">Todos</option>${tkm.map((t) => `<option${t === est.movTk ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label><div class="ca-hist">`;
    L.slice(0, N).forEach((m) => {
      const k = m.tipo + ':' + m.i, sel = est.movSel === k, ven = m.tipo === 'venda';
      h += `<button class="ca-hr${sel ? ' sel' : ''}" data-an="cart:mov:${k}" aria-expanded="${sel}"><span>${C.dataBR(m.data)}</span><b>${esc(m.ticker)}${ven ? ' <i class="ca-ven">venda</i>' : ''}</b><span class="sh-nota">${ven ? '−' : '+'}${fq(m.qtd)}</span><span>${rs2(m.valor)}</span></button>`;
      if (sel) h += `<div class="ca-ed"><div class="sh-cg"><label class="sh-c"><span>Data</span><input id="mvDt" type="date" class="campo-am" value="${esc(m.data)}"></label><label class="sh-c"><span>Quantidade</span><input id="mvQt" class="campo-am" inputmode="decimal" value="${fq(m.qtd)}"></label><label class="sh-c"><span>${ven ? 'Valor recebido' : 'Valor pago'} (R$)</span><input id="mvVl" class="campo-am" inputmode="decimal" value="${nf2.format(m.valor)}"></label></div>
        ${m.aporte && m.aporte !== 'app' ? `<small class="sh-ch">Do ${esc(m.aporte)}.</small>` : ''}<div class="ca-ac"><button class="btn pri" data-an="cart:movsalva">Salvar</button><button class="btn" data-an="cart:movdesfaz">Desfazer ${ven ? 'venda' : 'compra'}</button><button class="btn" data-an="cart:movfecha">Fechar</button></div><div id="mvMsg" class="det"></div></div>`;
    });
    h += '</div>';
    if (L.length > N) h += `<button class="btn" data-an="cart:movtodos" style="margin-top:8px">Mostrar mais ${L.length - N}</button>`;
    return guarda(h + '<small class="sh-ch">Toque numa linha para editar ou desfazer. Desfazer tira (ou devolve) a quantidade do ativo e, se for do aporte em andamento, o item volta a pendente.</small>');
  }
  function resumoCarteira(C) {
    const K = Ca().calcular(C.E.dados), brl = C.brl;
    if (!K.ok) return '<h2>Carteira</h2><p class="det">A carteira ainda está vazia.</p>';
    const max = Math.max(...K.classes.map((c) => Math.max(c.pct, c.meta)), 0.01);
    return `<h2>Carteira · ${brl(K.total)}</h2><div class="sub">atual (barra) x meta (traço)</div><div class="barras" style="margin-top:6px">${K.classes.map((c) => `<div class="b"><span>${C.esc(c.classe)}</span><div class="tr" style="position:relative"><div style="width:${c.pct / max * 100}%"></div><i style="position:absolute;top:-2px;bottom:-2px;left:${c.meta / max * 100}%;width:2px;background:var(--txt)"></i></div><span class="${Math.abs(c.dif) > 0.03 ? 'ruim' : ''}">${p1(c.pct)} <small>/ ${p1(c.meta)}</small></span></div>`).join('')}</div>
      <p class="det" style="margin-top:8px"><a href="#" data-ir="carteira">Abrir a Carteira completa</a> · <a href="#" data-ir="saude">Retorno na Saúde</a></p>`;
  }

  // ====================== MAPA DE CALOR ======================
  function calor(C) {
    const E = C.E, esc = C.esc, brl = C.brl;
    if (!E.res) return '';
    const G = Mc().grade(E.res, E.hoje), nm = (k) => C.mesCurto(k), ks = G.meses.map((l) => l.mes);
    if (!ks.includes(est.calorMes)) est.calorMes = ks[ks.length - 1];
    const gear = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
    const mx = (l, k) => l.reduce((m, x, i) => ((x[k || 'rs'] || 0) > (l[m][k || 'rs'] || 0) ? i : m), 0), id = mx(G.dow), is = mx(G.semana, 'rsDia'), SEM = ['1 a 7', '8 a 14', '15 a 21', '22+'];
    let h = `<div class="sl"><div class="sh-top"><h1 class="sl-t">Mapa de calor</h1><button class="sh-gear ${est.calorCfg ? 'on' : ''}" data-an="calor:cfg" aria-label="Configurar">${gear}</button></div>`;
    if (est.calorCfg) h += `<section class="sh-cfg"><div class="sh-ct"><b>Escala de cor</b><button class="sh-x" data-an="calor:cfg" aria-label="Fechar">×</button></div><div class="ex-vis" style="margin-top:8px"><button data-an="calor:esc:hist" class="${est.calorEsc === 'hist' ? 'ativo' : ''}">Histórico</button><button data-an="calor:esc:mes" class="${est.calorEsc === 'mes' ? 'ativo' : ''}">Mês</button></div><p class="sh-nota" style="margin-top:8px">Histórico: o mesmo padrão de cor em todos os meses (dia caro = P95 dos 12 meses). Mês: o maior dia do mês vira a cor mais forte. Vale no Calendário.</p></section>`;
    h += `<section class="lb-hero mh-top"><div class="mh-k"><small>Média por mês</small><b>${G.mediaTotal === null ? '–' : brl(G.mediaTotal)}</b><span>${G.nFechados} ${G.nFechados === 1 ? 'mês fechado' : 'meses fechados'}</span></div>
      <div class="mh-k" data-tip="Dia da semana que mais pesa no consumo"><small>Dia mais caro</small><b>${G.totalFechado > 0 ? esc(G.dow[id].rot) : '–'}</b><span>${G.totalFechado > 0 ? pct0(G.dow[id].pct) + ' do gasto' : 'depois de um mês fechado'}</span></div>
      <div class="mh-k" data-tip="Parte do mês com mais gasto por dia (o bloco do dia 22 ao fim tem 7 a 10 dias)"><small>Fase mais cara</small><b>${G.totalFechado > 0 ? 'Dias ' + SEM[is] : '–'}</b><span>${G.totalFechado > 0 ? pct0(G.semana[is].pct) + ' do gasto' : 'depois de um mês fechado'}</span></div></section>`;
    const ABAS = [['cal', 'Calendário'], ['meses', 'Meses'], ['pad', 'Padrões']];
    h += `<section class="sh-det"><div class="ex-vis lb-abas">${ABAS.map(([k, t]) => `<button class="${est.calorAba === k ? 'ativo' : ''}" data-an="calor:aba:${k}">${t}</button>`).join('')}</div>`;
    if (est.calorAba === 'cal') {
      const mes = est.calorMes, cal = Mc().calendario(E.res, E.hoje, mes, est.calorEsc);
      h += `<div class="ex-vis lb-abas mh-ms">${ks.map((k) => `<button class="${k === mes ? 'ativo' : ''}" data-an="calor:mes:${k}">${nm(k)}</button>`).join('')}</div>`;
      h += `<div class="mh-res"><b>${rs2(cal.total)}</b><span class="sh-chip">${cal.diasCom} ${cal.diasCom === 1 ? 'dia' : 'dias'} com gasto</span>${cal.maiorDia ? `<span class="sh-chip">maior dia ${cal.maiorDia} · ${brl(cal.maiorV)}</span>` : ''}${cal.totVir > 0 ? `<span class="sh-chip aviso" data-tip="Agendado ou previsto, fora do total">por vir ${brl(cal.totVir)}</span>` : ''}</div><div class="cal7 mh-cal" key="${mes}">${DOW3.map((d) => `<div class="cab">${d.toUpperCase()}</div>`).join('')}${'<div></div>'.repeat(cal.desloc)}`;
      cal.dias.forEach((x) => {
        const cls = (x.hoje ? ' hoje' : '') + (x.vir > 0 && x.v === 0 ? (x.venc ? ' venc' : ' vir') : '') + (est.calorSel === x.k ? ' sel' : '');
        h += `<div class="dia${cls}" data-an="calor:dia:${x.k}" data-tip="${esc(dicaDia(C, x))}" style="--i:${x.d - 1 + cal.desloc};${x.v > 0 ? tinta(x.t) : ''}"><span>${x.d}</span><b>${x.v > 0 ? Math.round(x.v) : x.v < 0 ? '−' + Math.round(-x.v) : x.vir > 0 ? Math.round(x.vir) : ''}</b></div>`;
      });
      h += `</div><div class="mh-esc"><span>menos</span><i></i><span>mais · ${est.calorEsc === 'mes' ? 'até o maior dia do mês' : 'até R$ ' + Math.round(cal.ref)}</span></div>`;
      if (est.calorSel && est.calorSel.slice(0, 7) === mes) h += detalheDia(C, est.calorSel);
    } else if (est.calorAba === 'meses') {
      const pos = []; G.meses.forEach((l) => l.dias.forEach((v) => { if (v > 0) pos.push(v); }));
      const ref = Mc().percentilPositivo(Object.fromEntries(pos.map((v, i) => [i, v])), 0.95, '') || 1;
      h += '<div class="mh-g"><span></span>' + Array.from({ length: 31 }, (_, i) => `<em>${i === 0 || (i + 1) % 5 === 0 ? i + 1 : ''}</em>`).join('') + '<em class="mh-tot">Total</em>';
      G.meses.forEach((l, ri) => {
        h += `<button class="mh-m" data-an="calor:mes:${l.mes}:cal">${nm(l.mes)}${l.andamento ? ' *' : ''}</button>`;
        for (let d = 1; d <= 31; d++) {
          const v = l.dias[d];
          if (v === null) { h += '<span class="mh-nd"></span>'; continue; }
          const k = l.mes + '-' + String(d).padStart(2, '0'), t = v > 0 ? 0.15 + 0.85 * Math.min(1, v / ref) : 0;
          h += `<span class="mh-c ${est.calorSel === k ? 'sel' : ''}" data-an="calor:dia:${k}" data-tip="${esc(C.dataBR(k) + ' · ' + (v !== 0 ? rs2(v) : 'sem gasto'))}" style="--i:${ri * 3 + d};${v > 0 ? tinta(t) : ''}">${v !== 0 ? Math.round(v) : ''}</span>`;
        }
        h += `<b class="mh-tot">${Math.round(l.total).toLocaleString('pt-BR')}</b>`;
      });
      h += '<span class="mh-med">Média</span>';
      for (let d = 1; d <= 31; d++) h += `<span class="mh-md" data-tip="${esc('média do dia ' + d + (G.media[d] ? ': R$ ' + G.media[d] : ': sem dado'))}">${G.media[d] ? G.media[d] : ''}</span>`;
      h += `<b class="mh-tot mh-med">${G.mediaTotal === null ? '' : G.mediaTotal.toLocaleString('pt-BR')}</b></div><p class="sh-nota">* mês em andamento (fora da média). Toque num dia para ver as compras, ou no mês para abrir o calendário.</p>`;
      if (est.calorSel) h += detalheDia(C, est.calorSel);
    } else {
      const col = (tit, l, rot, hl) => { const m = Math.max(...l.map((x) => x.rs || 0), 1); return `<div><div class="sh-dt"><h2>${tit}</h2></div><div class="mh-bars" data-mi="bi" data-bi-sel=".mh-b" data-bi-g=".mh-bt i" data-bi-o="por mês">${l.map((x, i) => `<div class="mh-b ${i === hl ? 'max' : ''}" data-bv="${Math.round(x.rs || 0)}" data-br="${esc(x.rot)}" data-tip="<b>${esc(x.rot)}</b><br>${x.rs === null ? 'sem dado' : brl(x.rs) + ' por mês · ' + pct0(x.pct) + (x.rsDia != null ? ' · ' + brl(x.rsDia) + ' por dia (' + String(Math.round(x.dias * 10) / 10).replace('.', ',') + ' dias)' : '')}">${'<em>' + (x.rs === null ? '–' : Math.round(x.rs)) + '</em>'}<div class="mh-bt"><i style="height:${(x.rs || 0) / m * 100}%;animation-delay:${i * 60}ms"></i></div><span>${rot[i]}</span></div>`).join('')}</div></div>`; };
      h += `<div class="lb-duo">${col('Dia da semana', G.dow, G.dow.map((x) => x.rot.slice(0, 3)), id)}${col('Semana do mês', G.semana, ['1–7', '8–14', '15–21', '22+'], is)}</div><p class="sh-nota">R$ por mês, média dos meses fechados (${G.nFechados}). O bloco 22+ tem 7 a 10 dias: compare pelo R$ por dia (na dica).</p>`;
    }
    return h + '</section></div>';
  }
  const pct0 = (x) => (x === null || x === undefined ? '' : Math.round(x * 100) + '%');
  function detalheDia(C, k) {
    const E = C.E, dia = Mc().calendario(E.res, E.hoje, k.slice(0, 7), est.calorEsc).dias[+k.slice(8, 10) - 1];
    if (!dia) return '';
    const it = Mc().itensDoDia(dia), dt = new Date(k + 'T12:00:00Z');
    const lin = (x, tag) => `<div><span>${C.esc(x.desc)}${tag ? ' <small>(' + tag + ')</small>' : ''}</span><span>${rs2(x.v)}</span></div>`;
    return `<div class="decomp" style="margin-top:8px"><div class="total"><span>${DOW3[dia.dow - 1]} ${C.dataBR(k)}</span><span>${rs2(dia.v)}${it.reais.length > 1 ? ' · ' + it.reais.length + ' compras' : ''}</span></div>${it.reais.map((x) => lin(x)).join('')}${it.vir.map((x) => lin(x, x.vir + ', fora do total')).join('')}${it.cx.map((x) => lin(x, 'caixinha, fora do total')).join('')}${dia.itens.length ? '' : '<div><span>Sem compras neste dia.</span><span></span></div>'}</div>`;
  }
  // dica do dia (computador): total e cada compra, como na planilha; sem isso o detalhe ocupava altura e desalinhava os gráficos
  function dicaDia(C, x) {
    const cab = DOW3[x.dow - 1] + ' ' + C.dataBR(x.k) + ' · ' + (x.v !== 0 ? rs2(x.v) : x.vir > 0 ? 'previsto ' + rs2(x.vir) : 'sem gasto');
    let it; try { it = Mc().itensDoDia(x); } catch (e) { it = { reais: [], vir: [], cx: [] }; }
    const lin = (y, tag) => `<div>${C.esc(y.desc)}${tag ? ' <small>(' + tag + ')</small>' : ''}<b>${rs2(y.v)}</b></div>`;
    const L = it.reais.slice(0, 8).map((y) => lin(y)).join('') + it.vir.slice(0, 3).map((y) => lin(y, y.vir)).join('') + it.cx.slice(0, 3).map((y) => lin(y, 'caixinha')).join('');
    const mais = it.reais.length - 8; return `<strong>${C.esc(cab)}</strong>${L}${mais > 0 ? `<div class="gx-s">+${mais} compras</div>` : ''}`;
  }
  // opção "Calor" do Consolidado: calendário do mês escolhido (seg a dom x semanas)
  // op.grupos: consumo do mês por grupo (do Hoje). Com largura, vira um painel ao lado do calendário (v0.65)
  // "R$ " dos quadrados do Calor: some quando o calendário é estreito (celular), para o número caber inteiro (v0.74)
  const RSi = '<i class="rs">R$\u00a0</i>';
  function resumoCalor(C, op) {
    const E = C.E, mes = E.mes, cal = Mc().calendario(E.res, E.hoje, mes, est.calorEsc), esc = C.esc;
    const G = (op && op.grupos) || [], sel = est.calorSel && est.calorSel.slice(0, 7) === mes ? est.calorSel : '';
    let h = `<div class="cl-w"><div class="cl-par"><div class="cl-a"><h2>Gastos por dia · ${C.nomeMes(mes)}</h2><div class="sub">consumo do dia a dia, sem parcelas e assinaturas · contorno = hoje${cal.totVir > 0 ? ' · tracejado = agendado/previsto' : ''}${cal.nVenc > 0 ? ' · vermelho = passou da data' : ''}</div>
      <div style="display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:6px;margin:6px 0"><div><b style="font-size:22px">${rs2(cal.total)}</b> <small>em ${cal.diasCom} ${cal.diasCom === 1 ? 'dia' : 'dias'} com gasto</small>${cal.totVir > 0 ? '<br><small style="color:var(--aviso)">por vir (agendado/previsto) ' + C.brl(cal.totVir) + '</small>' : ''}</div>
      <div class="seg-dir" style="margin:0;padding:0"><button data-an="calor:esc:hist" class="${est.calorEsc === 'hist' ? 'ativo' : ''}">Histórico</button><button data-an="calor:esc:mes" class="${est.calorEsc === 'mes' ? 'ativo' : ''}">Mês</button></div></div>
      <div class="cal7 cal8">${DOW3.map((d) => `<div class="cab">${d.toUpperCase()}</div>`).join('')}<div class="cab sem-cab"><span class="cl-lg">Semana</span><span class="cl-ct">Sem.</span></div>${'<div></div>'.repeat(cal.desloc)}`;
    // 8ª coluna: soma da semana (só os dias deste mês); a semana mais cara do mês fica marcada (v0.65)
    const sem = []; let sv = 0, sp = 0, sd = [];
    cal.dias.forEach((x, i) => { sv += x.v; sp += x.vir || 0; sd.push(x.d); if (x.dow === 7 || i === cal.dias.length - 1) { sem.push({ v: sv, p: sp, de: sd[0], ate: sd[sd.length - 1], fim: x.dow }); sv = 0; sp = 0; sd = []; } });
    const semMax = Math.max(...sem.map((q) => q.v), 0.01);
    const celSem = (q) => `<div class="sem${q.v >= semMax - 0.005 && q.v > 0 ? ' top' : ''}" data-tip="${esc(`Dias ${q.de} a ${q.ate}: ${rs2(q.v)}${q.p > 0 ? ' · previsto ' + rs2(q.p) : ''}${q.v >= semMax - 0.005 && q.v > 0 ? ' · semana mais cara do mês' : ''}`)}"><b>${q.v > 0.005 ? RSi + Math.round(q.v) : q.v < -0.005 ? '−' + RSi + Math.round(-q.v) : '–'}</b>${q.v >= semMax - 0.005 && q.v > 0 ? '<small>maior</small>' : ''}</div>`;
    let si = 0;
    cal.dias.forEach((x, i) => {
      const cls = (x.hoje ? ' hoje' : '') + (x.vir > 0 && x.v === 0 ? (x.venc ? ' venc' : ' vir') : '') + (est.calorSel === x.k ? ' sel' : '');
      h += `<div class="dia${cls}" data-an="calor:dia:${x.k}" data-tip="${esc(dicaDia(C, x))}" style="--i:${x.d - 1 + cal.desloc};${x.v > 0 ? tinta(x.t) : ''}"><span>${x.d}</span><b>${x.v > 0 ? RSi + Math.round(x.v) : x.v < 0 ? '−' + RSi + Math.round(-x.v) : x.vir > 0 ? RSi + Math.round(x.vir) : '–'}</b></div>`;
      if (x.dow === 7 || i === cal.dias.length - 1) { h += '<div></div>'.repeat(7 - x.dow) + celSem(sem[si++]); }
    });
    h += `</div><div class="det" style="margin-top:6px">média por dia com gasto ${C.brl(cal.media)} · maior dia ${cal.maiorDia ? cal.maiorDia + ' (' + C.brl(cal.maiorV) + ')' : '—'} · ${cal.diasSem} de ${cal.diasConta} dias sem gasto · escala ${est.calorEsc === 'mes' ? 'maior dia do mês' : 'P95 dos 12 meses (R$ ' + Math.round(cal.ref) + ')'}</div>`;
    if (sel && typeof matchMedia !== 'undefined' && matchMedia('(hover: none)').matches) h += `<div class="cl-abaixo">${detalheDia(C, sel)}</div>`;   // no toque não há dica: o detalhe aparece embaixo
    h += '</div>';
    // painel do lado (só com largura): o dia tocado ou, sem dia, para onde foi o consumo do mês
    if (sel) h += `<aside class="cl-b"><div class="cl-bt"><b>Dia escolhido</b><button class="lk" data-an="calor:dia:${sel}">Voltar aos grupos</button></div>${detalheDia(C, sel)}</aside>`;
    else if (G.length) {
      const N = 6, tot = G.reduce((s, x) => s + x.valor, 0), mx = G[0].valor || 1, resto = G.slice(N);
      h += `<aside class="cl-b"><div class="cl-bt"><b>Por grupo no mês</b><span class="sub">${rs2(tot)}</span></div><div class="cl-gs">${G.slice(0, N).map((x) => `<div class="cl-g"><span>${esc(x.nome)}</span><b>${rs2(x.valor)}</b><i style="width:${(x.valor / mx * 100).toFixed(1)}%"></i></div>`).join('')}</div>
        ${resto.length ? `<div class="det">+ ${resto.length} ${resto.length === 1 ? 'grupo' : 'grupos'} · ${rs2(resto.reduce((s, x) => s + x.valor, 0))}</div>` : ''}<p class="det" style="margin-top:8px">Toque num dia para ver as compras dele. <button class="lk" data-dir="grupos">Ver o gráfico de Grupos</button></p></aside>`;
    }
    return h + `</div></div><p class="det" style="margin-top:8px"><a href="#" data-ir="calor">Abrir o Mapa de calor completo</a></p>`;
  }

  // ====================== FLUXO ======================
  // cores do Fluxo: cada destino num tom bem diferente; o que é só previsto leva listras da cor do real
  const FXC = { cx: '#8256C4', inv: 'var(--bom)', neg: 'var(--ruim)' };
  const COR = { dest: 'var(--acento)', naousado: 'color-mix(in srgb,var(--txt) 40%,var(--card))', livre: 'color-mix(in srgb,var(--gasto) 35%,color-mix(in srgb,var(--txt) 45%,var(--card)))', cx: FXC.cx, inv: FXC.inv, reemb: 'color-mix(in srgb,var(--gasto) 35%,var(--card))', neg: FXC.neg, negp: 'url(#fxPneg)',
    consumo: 'var(--gasto)', ref: 'var(--ref)', assin: 'var(--assin)', cxp: 'url(#fxPcx)', invp: 'url(#fxPinv)', ajm: 'color-mix(in srgb,var(--ruim) 50%,var(--sub))' };
  // computador (largura >= 700): layout largo, rótulos de lado e o máximo de gastos que couber na tela; celular: o de sempre
  const altMax = () => (typeof window !== 'undefined' && window.innerHeight ? Math.max(480, Math.min(900, window.innerHeight - 170)) : 640);
  // faixas ligadas a um bloco: as que saem dele ou chegam nele (dn = destino ou 'f:'+fonte, gn = item da 4ª coluna)
  const ligada = (fd, fg, tipo, sel, d0) => { const i = sel.indexOf(':'), t = sel.slice(0, i), n = sel.slice(i + 1);
    if (t === 'f') return fd === 'f:' + n; if (t === 'd') return fd === n; if (t === 'g') return fd === d0 && (fg === n || !fg); if (t === 'm') return !fg; return false; };
  // nome mostrado: "Cartão empurrado p/ setembro" (nome do desenho da planilha, que o validar confere) vira um nome que se explica
  const nomeVis = (n, curto) => { const m = /^Cartão empurrado p\/ (.+)$/.exec(n); return m ? (curto ? 'Fatura de ' + m[1].slice(0, 3) : 'Vai para a fatura de ' + m[1]) : n; };
  // largura real de um texto na fonte do app (canvas); sem navegador, a estimativa do layout
  let ctxMedir = null;
  const medirTexto = () => {
    if (typeof document === 'undefined' || !document.createElement) return null;
    try { if (!ctxMedir) ctxMedir = document.createElement('canvas').getContext('2d'); } catch (e) { return null; }
    if (!ctxMedir) return null;
    return (t, px, b) => { ctxMedir.font = `${b ? 700 : 500} ${px}px Manrope, system-ui, sans-serif`; return ctxMedir.measureText(String(t)).width * 1.04; };
  };
  // desenho do celular a partir do layoutCel: lista das entradas, títulos, faixas e rótulos de 2 linhas ao lado dos blocos
  function fluxoCel(C, F, L, W, H, ctx) {
    const esc = C.esc, brl = C.brl, n2 = (v) => Math.round(v * 10) / 10, { texto, cor } = ctx, tot = F.total;
    const medir = medirTexto() || ((t, px, b) => String(t).length * px * (b ? 0.62 : 0.58));
    L.titulos.forEach((t, i) => {
      const an = t.an ? ` class="fx-rl" data-an="fluxo:${esc(t.an)}"` : '';
      // v0.85: título dentro da barra do dinheiro do mês (letra clara) e, à direita, o valor com o % do total
      const fill = t.dentro ? '#fff' : `var(--${t.forte ? 'txt' : 'sub'})`, anc = t.fim ? ' text-anchor="end"' : '';
      texto(`h|${t.t}|${n2(t.y)}`, `x="${t.x || 0}" y="${n2(t.y)}"${an}${anc} style="font-size:${t.dentro ? 12 : t.forte ? 13 : 11}px" font-weight="${t.forte ? 800 : 500}" fill="${fill}"`, esc(t.t) + (t.titulo && t.titulo !== t.t ? `<title>${esc(t.titulo)}</title>` : ''));
      if (t.v != null) texto(`hv|${t.t}|${t.v}`, `x="${W}" y="${n2(t.y)}" text-anchor="end" style="font-size:12px" font-weight="700" fill="var(--txt)"`, esc(brl(t.v) + (t.pct || '')));
    });
    // v0.80: o cano (entradas → dinheiro do mês → destino aberto), num desenho só
    (L.tronco || []).forEach((t) => ctx.tronco(t));
    L.lista.forEach((f) => {
      const val = brl(f.v) + ' · ' + Math.round(f.v / tot * 100) + '%', wv = medir(val, 11, false), nm = nomeVis(f.nome, false);
      const caber = L.caber(nm, 12, true, Math.max(40, W - 16 - wv - 10));
      ctx.bloco({ x: 0, y: f.cy - 5, h: 10, cor: f.cor, chave: 'f', nome: f.nome, k: 'l|' + f.nome });
      texto(`ln|${f.nome}|${f.cy}`, `class="fx-rl" x="${16}" y="${n2(f.cy + 4)}" data-an="fluxo:f:${esc(f.nome)}" style="font-size:12px"`, `<tspan class="n">${esc(caber)}</tspan><title>${esc(nm)}</title>`);
      texto(`lv|${f.nome}|${f.cy}|${f.v}`, `class="fx-rl" x="${W}" y="${n2(f.cy + 4)}" text-anchor="end" data-an="fluxo:f:${esc(f.nome)}"`, `<tspan class="v">${esc(val)}</tspan>`);
    });
    (L.guias || []).forEach((g) => ctx.guia(g));
    L.blocos.forEach(ctx.bloco);
    L.rotulos.forEach((r) => {
      // v1.07 · rótulo de galho (barra intermediária) leva um contorno da cor do fundo, para ler por cima do cano
      const an = (r.an ? ` data-an="fluxo:${esc(r.an)}"` : '') + (r.forte ? ' paint-order="stroke" stroke="var(--card)" stroke-width="3" stroke-linejoin="round"' : ''), cls = `fx-rl${r.livre ? ' livre' : ''}`;
      texto(`rn|${r.k}|${n2(r.cy)}`, `class="${cls}" x="${r.x}" y="${n2(r.cy - 2)}"${an} style="font-size:12px"`, `<tspan class="n"${r.forte ? ' font-weight="800"' : ''}>${esc(r.nome)}</tspan><title>${esc(r.titulo)}</title>`);
      // v0.85: nome comprido em duas linhas (rótulos deitados, lado a lado)
      if (r.nome2) texto(`rn2|${r.k}|${n2(r.cy)}`, `class="${cls}" x="${r.x}" y="${n2(r.cy + 12)}"${an} style="font-size:12px"`, `<tspan class="n"${r.forte ? ' font-weight="800"' : ''}>${esc(r.nome2)}</tspan><title>${esc(r.titulo)}</title>`);
      texto(`rv|${r.k}|${n2(r.cy)}|${r.valor}`, `class="${cls}" x="${r.x}" y="${n2(r.cy + (r.nome2 ? 26 : 12))}"${an}`, `<tspan class="v">${esc(brl(r.valor) + r.pct)}</tspan>`);
    });
    const [gf, gc, gb, gt] = ctx.ret(), sel = ctx.sel;
    const P = (id, c) => `<pattern id="${id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="color-mix(in srgb,${c} 30%,var(--card))"/><rect width="3" height="6" fill="${c}"/></pattern>`;
    return `<svg class="fx-svg fx-cel${sel ? ' foco' : ''}" data-mi="fx" data-d0="${esc(ctx.d0)}" data-w="${W}" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Fluxo do dinheiro" style="display:block;font-size:11px">`
      + `<defs>${P('fxPinv', FXC.inv)}${P('fxPcx', FXC.cx)}${P('fxPneg', FXC.neg)}</defs>`
      + `<g class="fx-gf">${gf}</g><g class="fx-gc">${gc}</g><g class="fx-gb">${gb}</g><g class="fx-gt">${gt}</g></svg>`;
  }
  function fluxoSvg(C, F, W) {
    const esc = C.esc, brl = C.brl, sel = est.fluxoSel || '', d0 = F.destinos[0].nome, abrir = sel.slice(0, 2) === 'd:' ? sel.slice(2) : '';
    let H = Math.round(Math.max(330, Math.min(480, W * 0.62))), L = null;
    // celular (largura < 520): três partes empilhadas, rótulo inteiro ao lado de cada bloco (v0.74)
    if (W < 520 && Fx().layoutCel) { L = Fx().layoutCel(F, W, abrir, medirTexto()); H = L.H; }
    if (!L && W >= 700 && Fx().layoutLargo) { L = Fx().layoutLargo(F, W, H - 26, altMax() - 26, abrir); if (L) H = L.H + 26; }
    if (!L) L = Fx().layout(F, W, H - 26, abrir);
    instalarFoco();
    const nW = L.nW, tot = F.total, miolo = L.meio;
    const cor = (c) => COR[c] || c || 'var(--acento)';
    const trunc = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
    const est_ = W < 520, ncol = (f) => Math.max(8, Math.floor(f / 5.6));
    const ABREV = { 'Investir previsto': 'Investir prev.', 'Caixinhas previstas': 'Caixinhas prev.', 'Arrasto previsto': 'Arrasto prev.', 'Livre para o mês': 'Livre p/ o mês' };
    const n2 = (v) => Math.round(v * 10) / 10;
    // cada peça leva uma chave (data-k): ao clicar, o desenho novo é comparado com o atual e só o que mudou se mexe
    let gf = '', gc = '', gb = '', gt = '', k_ = 0;
    const faixa = (f) => { if (f.h <= 0.01) return; f = { ...f, h: Math.max(f.h, f.cor === 'livre' ? 3 : 1.2) }; const xm = n2((f.x1 + f.x2) / 2), i = k_++, yc = f.h / 2;
      const x1 = n2(f.x1), x2 = n2(f.x2), y1 = n2(f.y1), y2 = n2(f.y2), h = n2(f.h), on = sel && ligada(f.dn || '', f.gn || '', f.de, sel, d0);
      const k = `f|${Math.round(f.x1)}|${f.de}|${f.dn || ''}|${f.gn || ''}|${f.nome}`;
      const d = f.d || `M${x1},${y1} C${xm},${y1} ${xm},${y2} ${x2},${y2} L${x2},${n2(y2 + h)} C${xm},${n2(y2 + h)} ${xm},${n2(y1 + h)} ${x1},${n2(y1 + h)} Z`;
      gf += `<path class="fx-f${f.cor === 'livre' ? ' fx-livre' : ''}${on ? ' on' : ''}" data-k="${esc(k)}" style="animation-delay:${i * 45}ms" data-an="fluxo:${f.de}:${esc(f.nome)}" data-fd="${esc(f.dn || '')}" data-fg="${esc(f.gn || '')}" d="${d}" fill="${cor(f.cor)}"><title>${esc(f.nome)}</title></path>`;
      // moedinhas: mais rápidas e mais juntas onde passa mais dinheiro (v0.80); com um caminho escolhido, as dele ficam douradas
      if (f.h >= (f.dc ? 1.5 : 3)) { const dc = f.dc || `M${x1},${n2(y1 + yc)} C${xm},${n2(y1 + yc)} ${xm},${n2(y2 + yc)} ${x2},${n2(y2 + yc)}`;
        const vel = Math.max(1.8, Math.min(5.2, 5.2 - f.h * 0.11)).toFixed(2), vao = Math.round(Math.max(12, Math.min(34, 34 - f.h * 0.55)));
        gc += `<path class="fx-corre${on ? ' on' : ''}" data-q="${(f.h / Math.max(1, (miolo && miolo.h) || H)).toFixed(3)}" data-k="c${esc(k)}" data-fd="${esc(f.dn || '')}" data-fg="${esc(f.gn || '')}" data-an="fluxo:${f.de}:${esc(f.nome)}" style="animation-delay:${(i * 37) % 700}ms;animation-duration:${vel}s;stroke-width:${Math.min(3.4, Math.max(1.4, f.h * 0.28)).toFixed(1)}" pointer-events="none" d="${dc}" fill="none" stroke="#fff" stroke-linecap="round" stroke-dasharray="0.1 ${vao}"/>`; } };
    L.faixas.forEach(faixa);
    const bloco = (x, y, h, c, chave, nome, sub) => { y = n2(y); h = n2(h);
      gb += `<rect class="fx-b" data-k="${esc('b|' + Math.round(x) + '|' + chave + '|' + nome + '|' + (sub || ''))}" style="animation-delay:${Math.round((x / W) * 420)}ms" rx="3" data-an="fluxo:${chave}:${esc(nome)}" x="${x}" y="${y}" width="${nW}" height="${h}" fill="${cor(c)}" stroke="var(--txt)" stroke-width="1"/>`; };
    const texto = (k, attrs, corpo) => { gt += `<text data-k="${esc(k)}" ${attrs}>${corpo}</text>`; };
    const rot = (x, y, nome, v, base, fim, nch, forte) => {
      const xa = fim ? x + nW : x, anc = fim ? 'end' : 'start', nm = esc(trunc(est_ && nch < 16 ? (ABREV[nome] || nome) : nome, nch));
      texto(`t|${Math.round(x)}|${nome}|${y}`, `x="${xa}" y="${n2(y - 14)}" text-anchor="${anc}" font-weight="${forte ? 800 : 700}" fill="var(--txt)"`, `${nm}<title>${esc(nome)}</title>`);
      texto(`v|${Math.round(x)}|${nome}|${y}|${v}`, `x="${xa}" y="${n2(y - 3)}" text-anchor="${anc}" fill="var(--sub)"`, `${brl(v)}${base > 0 ? ' · ' + Math.round(v / base * 100) + '%' : ''}`);
    };
    if (L.cel) return fluxoCel(C, F, L, W, H, { cor, texto, sel, d0, est_, ret: () => [gf, gc, gb, gt],
      tronco: (t) => { gb = `<path class="fx-tr" data-k="${esc('t|' + t.k)}" data-an="fluxo:${esc(t.an)}" d="${t.d}" fill="${cor(t.cor)}" stroke="var(--txt)" stroke-width="1" stroke-linejoin="round"/>` + gb; },
      bloco: (b) => {
      const y = n2(b.y), h = n2(Math.max(b.h, 1.5));
      gb += `<rect class="fx-b" data-k="${esc('b|' + b.k)}" style="animation-delay:${Math.round((b.x / W) * 420)}ms" rx="3" data-an="fluxo:${b.chave}:${esc(b.nome)}" x="${b.x}" y="${y}" width="${b.w || nW}" height="${h}" fill="${cor(b.cor)}" stroke="var(--txt)" stroke-width="1"/>`; },
      guia: (g) => { gb += `<path class="fx-gu" data-k="${esc('g|' + g.k)}" d="${g.d}" fill="none" stroke="var(--sub)" stroke-width="1" pointer-events="none"/>`; } });
    if (!L.unica) L.fontes.forEach((f) => { bloco(L.xc[0], f.y, f.h, f.cor, 'f', f.nome); rot(L.xc[0], f.y, nomeVis(f.nome, est_), f.v, tot, false, ncol(W * (est_ ? 0.27 : 0.3) - 6)); });
    const nomeMeio = (F.mFaltou > 0.005 ? 'Gasto do ' : 'Dinheiro do ') + 'mês';
    bloco(L.xc[1], miolo.y, miolo.h, 'dest', 'm', nomeMeio); rot(L.xc[1], miolo.y, L.unica ? nomeVis(L.fontes[0].nome, est_) : nomeMeio, miolo.v, 0, false, ncol(W * (est_ ? 0.25 : 0.3) - 6));
    if (L.sobra) { bloco(L.xc[1], L.sobra.y, L.sobra.h, 'naousado', 'f', L.sobra.nome); rot(L.xc[1], L.sobra.y, L.sobra.nome, L.sobra.v, tot, false, ncol(W * (est_ ? 0.25 : 0.3) - 6)); }
    L.dest.forEach((d) => { bloco(L.xc[2], d.y, d.h, d.cor, 'd', d.nome); rot(L.xc[2], d.y, d.nome, d.v, tot, false, ncol(W * (est_ ? 0.24 : 0.3)), d.nome === L.aberto); });
    if (L.larga) {
      // rótulo numa linha, à direita do bloco: nome + valor + % do destino de onde veio
      const nc = ncol(L.LW - 70), vDe = {}; F.destinos.forEach((d) => { vDe[d.nome] = d.v; });
      L.grupos.forEach((g) => {
        const ch = g.de === d0 ? 'g' : 'd', nm = ch === 'g' ? g.nome : g.de, base = vDe[g.de] || 0;
        bloco(L.xc[3], g.y, g.h, g.cor, ch, nm, g.nome);
        texto(`r|${g.de}|${g.nome}|${n2(g.cy)}|${g.v}`, `class="fx-rl${g.livre ? ' livre' : ''}" x="${L.xc[3] + nW + 7}" y="${n2(g.cy + 3.8)}" data-an="fluxo:${ch}:${esc(nm)}"`,
          `<tspan class="n">${esc(trunc(g.nome, nc))}</tspan><tspan class="v" dx="6">${brl(g.v)}${!g.livre && base > 0 ? ' · ' + Math.round(g.v / base * 100) + '%' : ''}</tspan><title>${esc(g.de === d0 ? g.nome : g.de + ' · ' + g.nome)}</title>`);
      });
      // v1.07 · barras intermediárias (galhos): classe dos ativos comprados e "Investir previsto", com nome e valor em cima
      (L.nos || []).forEach((n) => {
        bloco(n.x, n.y, n.h, n.cor, 'd', n.de, n.nome);
        const halo = 'paint-order="stroke" stroke="var(--card)" stroke-width="3" stroke-linejoin="round"', b = vDe[n.de] || 0;
        texto(`t|nos|${n.nome}|${n2(n.y)}`, `x="${n.x}" y="${n2(n.y - 14)}" font-weight="800" fill="var(--txt)" ${halo}`, `${esc(n.nome)}<title>${esc(n.de + ' · ' + n.nome)}</title>`);
        texto(`v|nos|${n.nome}|${n2(n.y)}|${n.v}`, `x="${n.x}" y="${n2(n.y - 3)}" fill="var(--sub)" ${halo}`, `${brl(n.v)}${b > 0 ? ' · ' + Math.round(n.v / b * 100) + '%' : ''}`);
      });
    } else L.grupos.forEach((g) => { bloco(L.xc[3], g.y, g.h, g.livre ? 'livre' : 'consumo', 'g', g.nome); rot(L.xc[3], g.y, g.nome, g.v, g.livre ? 0 : F.destinos[0].v, true, ncol(W * (est_ ? 0.24 : 0.3)), g.livre); });
    const vAb = L.aberto ? (F.destinos.find((x) => x.nome === L.aberto) || {}).v : 0;
    L.sub.forEach((g) => { bloco(L.xc[3], g.y, g.h, g.cor, 'd', g.de, g.nome); rot(L.xc[3], g.y, g.nome, g.v, vAb, true, ncol(W * (est_ ? 0.24 : 0.3))); });
    const P = (id, c) => `<pattern id="${id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="color-mix(in srgb,${c} 30%,var(--card))"/><rect width="3" height="6" fill="${c}"/></pattern>`;
    return `<svg class="fx-svg${sel ? ' foco' : ''}" data-mi="fx" data-d0="${esc(d0)}" data-w="${W}" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Fluxo do dinheiro" style="display:block;font-size:11px">`
      + `<defs>${P('fxPinv', FXC.inv)}${P('fxPcx', FXC.cx)}${P('fxPneg', FXC.neg)}</defs>`
      + `<g class="fx-gf">${gf}</g><g class="fx-gc">${gc}</g><g class="fx-gb">${gb}</g><g class="fx-gt">${gt}</g></svg>`;
  }
  // ao clicar: em vez de refazer a página, compara o desenho novo com o atual. O que continua desliza até o lugar novo,
  // a faixa nova escorre da esquerda para a direita (um recorte que começa com largura 0 e cresce) e a que sai recua.
  // Tudo é movido quadro a quadro em JS (requestAnimationFrame), sem depender de transição de CSS: assim anima igual
  // em qualquer navegador, inclusive no Safari, que não anima a forma (d) de um caminho por CSS.
  const ANIM = { mover: 650, escorre: 750, iniEscorre: 220, recua: 380, surge: 260 };
  const easeIO = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const numsD = (d) => (String(d || '').match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/gi) || []).map(Number);
  // mistura dois caminhos com o mesmo formato (mesmos comandos, só os números mudam); se o formato mudar, fica o novo
  function misturaD(a, b, t) {
    if (t >= 1 || a === b) return b; if (t <= 0) return a;
    const na = numsD(a), nb = numsD(b); if (na.length !== nb.length || !na.length) return b;
    let i = 0; return b.replace(/-?\d+(?:\.\d+)?(?:e-?\d+)?/gi, () => { const v = na[i] + (nb[i] - na[i]) * t; i++; return String(Math.round(v * 100) / 100); });
  }
  // largura do recorte de uma faixa no tempo ms: 0 antes de começar, cresce com aceleração suave e chega à faixa toda
  function larguraEscorre(x1, x2, ms, ini, dur) { const w = Math.max(0, x2 - x1) + 4; return w * easeIO((ms - ini) / dur); }
  // um quadro do plano: cada trilha diz o que muda, de onde, para onde e quando
  function quadro(plano, ms) {
    plano.forEach((p) => {
      const t = easeIO((ms - p.ini) / p.dur);
      if (p.tipo === 'd') p.el.setAttribute('d', misturaD(p.de, p.para, t));
      else if (p.tipo === 'ret') { ['y', 'height'].forEach((a, i) => { p.el.setAttribute(a, String(Math.round((p.de[i] + (p.para[i] - p.de[i]) * t) * 100) / 100)); }); }
      else if (p.tipo === 'clip') { const w = p.volta ? Math.max(0, p.x2 - p.x1 + 4) * (1 - t) : larguraEscorre(p.x1, p.x2, ms, p.ini, p.dur); p.rect.setAttribute('width', String(Math.round(w * 100) / 100)); }
      else if (p.tipo === 'op') p.el.style.opacity = String(Math.round((p.de + (p.para - p.de) * t) * 1000) / 1000);
    });
  }
  // fim do plano: cada peça no estado final, recortes tirados e o que saiu removido
  function fimPlano(plano) {
    quadro(plano, 1e9);
    plano.forEach((p) => {
      if (p.tipo === 'clip') { p.el.removeAttribute('clip-path'); if (p.cp && p.cp.parentNode) p.cp.parentNode.removeChild(p.cp); }
      if (p.tipo === 'op' && p.para === 1) p.el.style.opacity = '';
      if (p.sai && p.el.parentNode) p.el.parentNode.removeChild(p.el);
    });
  }
  let clipN = 0;
  const NS = 'http://www.w3.org/2000/svg';
  function trilhaClip(velho, el, d, ini, dur, volta) {
    const n = numsD(d); if (n.length < 8) return null;
    const x1 = Math.min(n[0], n[6]), x2 = Math.max(n[0], n[6]);
    let defs = velho.querySelector('defs'); if (!defs) { defs = velho.ownerDocument.createElementNS(NS, 'defs'); velho.insertBefore(defs, velho.firstChild); }
    const id = 'fxClip' + (++clipN), cp = velho.ownerDocument.createElementNS(NS, 'clipPath'), r = velho.ownerDocument.createElementNS(NS, 'rect');
    cp.setAttribute('id', id); cp.setAttribute('clipPathUnits', 'userSpaceOnUse');
    r.setAttribute('x', String(x1 - 2)); r.setAttribute('y', '-20'); r.setAttribute('height', '5000'); r.setAttribute('width', volta ? String(x2 - x1 + 4) : '0');
    cp.appendChild(r); defs.appendChild(cp); el.setAttribute('clip-path', `url(#${id})`);
    return { tipo: 'clip', el, cp, rect: r, x1, x2, ini, dur, volta: !!volta, sai: !!volta };
  }
  const agenda = (f) => (typeof requestAnimationFrame !== 'undefined' ? requestAnimationFrame(f) : setTimeout(() => f(Date.now()), 16));
  function morfar(velho, novo) {
    if (velho._fxFim) velho._fxFim();                       // clique no meio da animação: termina a anterior na hora
    velho.setAttribute('viewBox', novo.getAttribute('viewBox')); velho.setAttribute('class', novo.getAttribute('class'));
    const plano = [], opac = (el) => { const o = parseFloat(typeof getComputedStyle !== 'undefined' ? getComputedStyle(el).opacity : '1'); return isFinite(o) ? o : 1; };
    ['fx-gf', 'fx-gc', 'fx-gb', 'fx-gt'].forEach((gcl) => {
      const og = velho.querySelector('.' + gcl), ng = novo.querySelector('.' + gcl); if (!og || !ng) return;
      const antes = {}; Array.from(og.children).forEach((el) => { antes[el.getAttribute('data-k')] = el; });
      Array.from(ng.children).forEach((el) => {
        const k = el.getAttribute('data-k'), o = antes[k], tag = el.tagName.toLowerCase();
        if (o && tag === 'text' && o.innerHTML === el.innerHTML && o.getAttribute('x') === el.getAttribute('x') && o.getAttribute('y') === el.getAttribute('y')) { o.setAttribute('class', el.getAttribute('class') || ''); delete antes[k]; return; }
        if (o && tag !== 'text') {
          delete antes[k];
          o.setAttribute('class', el.getAttribute('class') || '');
          ['fill', 'data-an', 'data-fd', 'data-fg', 'x', 'width'].forEach((a) => { if (el.hasAttribute(a)) o.setAttribute(a, el.getAttribute(a)); });
          if (el.style.strokeWidth) o.style.strokeWidth = el.style.strokeWidth;
          if (tag === 'path') plano.push({ tipo: 'd', el: o, de: o.getAttribute('d'), para: el.getAttribute('d'), ini: 0, dur: ANIM.mover });
          else plano.push({ tipo: 'ret', el: o, de: [+o.getAttribute('y'), +o.getAttribute('height')], para: [+el.getAttribute('y'), +el.getAttribute('height')], ini: 0, dur: ANIM.mover });
          return;
        }
        if (gcl !== 'fx-gc') el.style.animation = 'none';     // a entrada de CSS não briga com o escorrer; as partículas seguem correndo
        og.appendChild(el);
        if (gcl === 'fx-gf') { const tr = trilhaClip(velho, el, el.getAttribute('d'), ANIM.iniEscorre, ANIM.escorre); if (tr) { plano.push(tr); quadro([tr], 0); } }
        else { const ini = ANIM.iniEscorre + ANIM.escorre * 0.75; el.style.opacity = '0'; plano.push({ tipo: 'op', el, de: 0, para: 1, ini, dur: ANIM.surge }); }
      });
      Object.keys(antes).forEach((k) => {
        const el = antes[k]; el.style.animation = 'none'; el.style.pointerEvents = 'none';
        if (gcl === 'fx-gf') { const tr = trilhaClip(velho, el, el.getAttribute('d'), 0, ANIM.recua, true); if (tr) { plano.push(tr); return; } }
        plano.push({ tipo: 'op', el, de: opac(el), para: 0, ini: 0, dur: ANIM.surge, sai: true });
      });
    });
    let t0 = null, vivo = true; const total = Math.max(0, ...plano.map((p) => p.ini + p.dur));
    const fim = () => { if (!vivo) return; vivo = false; velho._fxFim = null; fimPlano(plano); };
    velho._fxFim = fim;
    const passo = (agora) => { if (!vivo) return; if (t0 === null) t0 = agora; const ms = agora - t0; if (ms >= total) { fim(); return; } quadro(plano, ms); agenda(passo); };
    agenda(passo);
    return plano;
  }
  // v1.16 · o Fluxo dos meses futuros desconta o consumo previsto pelo modelo, como a Cascata e o Livre previsto do Hoje
  const fxOpc = (E) => ({ consumoPrevisto: Fx().previstoDaProjecao ? Fx().previstoDaProjecao(E.proj, E.hoje) : {} });
  function fluxoF(C) {
    const E = C.E, ano = E.mes.slice(0, 4), per = est.fluxoPer || 'mes', ini = per === 's1' ? ano + '-01' : per === 's2' ? ano + '-07' : E.mes, fim = per === 's1' ? ano + '-06' : per === 's2' ? ano + '-12' : E.mes;
    let F; try { F = Fx().calcular(E.dados, E.res, E.hoje, ini, fim, fxOpc(E)); } catch (e) { return null; }
    return F && F.total > 0.005 && F.fontes.length ? F : null;
  }
  function atualizarFluxo(C) {
    if (typeof document === 'undefined') return false;
    const svs = document.querySelectorAll('svg.fx-svg[data-w]'); if (!svs.length) return false;
    const F = fluxoF(C); if (!F) return false;
    try {
      svs.forEach((sv) => { const box = document.createElement('div'); box.innerHTML = fluxoSvg(C, F, +sv.getAttribute('data-w')); morfar(sv, box.firstElementChild); });
      document.querySelectorAll('.fx-dica-w').forEach((w) => { w.innerHTML = fluxoDicaOuTexto(C, F, +w.getAttribute('data-w') || 0); });
      return true;
    } catch (e) { if (typeof console !== 'undefined') console.error(e); return false; }
  }
  const fluxoDicaOuTexto = (C, F, W) => (est.fluxoSel ? fluxoDica(C, F, est.fluxoSel)
    : `<p class="det">${W >= 700 ? 'Mostra os gastos. Clique em Parcelas, Caixinhas, Investimentos ou outro destino para abrir os itens dele; passe o mouse para seguir um caminho.' : 'Mostra os gastos. Toque em Parcelas, Caixinhas, Investimentos ou outro destino para abrir os itens dele.'}</p>`);
  // mouse numa faixa, bloco ou rótulo: acende o caminho dele e apaga o resto (no toque, a seleção faz o mesmo ao redesenhar)
  let focoOk = false;
  function instalarFoco() {
    if (focoOk || typeof document === 'undefined') return; focoOk = true;
    const limpa = (sv) => { sv.classList.remove('foco'); sv.querySelectorAll('.fx-f.on, .fx-corre.on').forEach((p) => p.classList.remove('on')); };
    document.addEventListener('pointerover', (ev) => {
      if (ev.pointerType && ev.pointerType !== 'mouse') return;
      const sv = ev.target && ev.target.closest ? ev.target.closest('.fx-svg') : null;
      if (!sv || est.fluxoSel) return;                         // com um bloco escolhido, vale a escolha
      limpa(sv);
      const t = ev.target.closest('.fx-f, .fx-b, .fx-rl, .fx-tr'); if (!t) return;
      const p = (t.getAttribute('data-an') || '').split(':'); if (!p[1]) return;
      const sel = p[1] + ':' + p.slice(2).join(':'), d0 = sv.getAttribute('data-d0') || '';
      sv.classList.add('foco');
      sv.querySelectorAll('.fx-f, .fx-corre').forEach((f) => { if (ligada(f.getAttribute('data-fd') || '', f.getAttribute('data-fg') || '', (f.getAttribute('data-an') || '').split(':')[1], sel, d0)) f.classList.add('on'); });
    });
    document.addEventListener('pointerout', (ev) => { const sv = ev.target && ev.target.closest ? ev.target.closest('.fx-svg') : null; if (sv && !est.fluxoSel && !(ev.relatedTarget && sv.contains(ev.relatedTarget))) limpa(sv); });
  }
  function fluxoCorpo(C, W) {
    const E = C.E, esc = C.esc, brl = C.brl;
    const ano = E.mes.slice(0, 4), per = est.fluxoPer || 'mes', ini = per === 's1' ? ano + '-01' : per === 's2' ? ano + '-07' : E.mes, fim = per === 's1' ? ano + '-06' : per === 's2' ? ano + '-12' : E.mes;
    const nomeP = per === 'mes' ? C.nomeMes(E.mes) : (per === 's1' ? '1º' : '2º') + ' semestre de ' + ano;
    const segP = `<div class="filtros">${[['mes', 'Mês'], ['s1', '1º semestre'], ['s2', '2º semestre']].map(([k, t]) => `<button class="${per === k ? 'ativo' : ''}" data-an="fluxo:per:${k}">${t}</button>`).join('')}</div>`;
    let F; try { F = Fx().calcular(E.dados, E.res, E.hoje, ini, fim, fxOpc(E)); } catch (e) { return '<p class="det">Não foi possível montar o fluxo deste mês.</p>'; }
    if (!(F.total > 0.005) || !F.fontes.length) return `<h2>Fluxo do dinheiro</h2>${segP}<p class="det">Sem entradas em ${nomeP}.</p>`;
    let h = `<h2>Fluxo do dinheiro</h2>${segP}<div class="sub">${nomeP} · de onde veio e para onde foi${F.mFaltou > 0.005 ? ` · <b class="ruim">gastou ${brl(F.mFaltou)} a mais do que tinha</b>` : ''}${F.aviso ? ` · <b class="ruim">${esc(F.aviso)}</b>` : ''}</div>
      <div style="margin:4px 0"><b style="font-size:22px">${rs2(F.entrou)}</b> <small>entrou no período</small></div>${W ? fluxoSvg(C, F, W) : '<div class="ex-graf ex-fluxo" data-ex="fluxo"></div>'}`;
    h += `<div class="fx-dica-w" data-w="${W || 0}">${fluxoDicaOuTexto(C, F, W)}</div>`;
    return h;
  }
  function fluxoDica(C, F, sel) {
    const i = sel.indexOf(':'), tipo = sel.slice(0, i), nome = sel.slice(i + 1), brl = C.brl, esc = C.esc;
    const cat = tipo === 'g' ? 'g:' + nome : tipo === 'd' ? nome : tipo === 'f' && nome === 'Reembolsos' ? 'Reembolsos' : tipo === 'f' && nome === 'Resgate de caixinha' ? 'Resgate de caixinha' : tipo === 'f' && /empurrado/.test(nome) ? 'Faltou' : '';
    const d = cat ? Fx().dicaDe(F, nome, cat) : '';
    const exp = { 'd:Livre para o mês': 'o que sobra depois de parcelas, arrasto, assinaturas, caixinhas e investimentos = consumo do dia a dia + não usado', 'd:Investir previsto': 'plano da aba Renda (% investir) que ainda não saiu da conta: os ativos do aporte em andamento que faltam comprar',
      'd:Caixinhas previstas': '% das caixinhas ainda não lançado neste mês', 'd:Arrasto': 'cartão de antes do período que passou para ele', 'd:Arrasto previsto': 'a previsão do Ritmo passa da meta: o cartão deve transbordar', 'd:Ajuste manual': 'a coluna Ajuste do Painel mensal', 'f:Ajuste manual': 'a coluna Ajuste do Painel mensal',
      'g:Ainda livre': 'o que ainda pode gastar no mês (= Sobra do Painel, que já desconta o investimento e as caixinhas previstos; nos meses que vêm, também o consumo previsto)',
      'g:Consumo previsto': 'o consumo do dia a dia que o modelo da Projeção ainda espera para o mês, além do que já está lançado (o mesmo da Cascata e do Livre previsto)', 'g:Não usado': 'o que sobrou do livre (= Sobra do Painel mensal)', 'f:Outras entradas': 'presentes, PIX de alguém (Config > Outras entradas)',
      'f:Resgate de investimento': 'resgatou mais do que aportou no período', 'f:Gastou além do disponível': 'PIX/dinheiro que passou do disponível', 'f:Falta no planejado': 'o planejado e o lançado passam do que vai entrar' };
    const alvo = [].concat(F.fontes.map((x) => ['f', x]), F.destinos.map((x) => ['d', x]), F.grupos.map((x) => ['g', x]), [['m', { nome, v: F.total }]]).find((x) => x[0] === tipo && x[1].nome === nome);
    let h = `<div class="decomp" style="margin-top:8px"><div class="total"><span>${esc(nomeVis(nome))}</span><span>${alvo ? brl(alvo[1].v) : ''}</span></div>`;
    if (d) { h += d.linhas.map((x) => `<div><span>${esc(x[0])}</span><span>${brl(x[1])}</span></div>`).join(''); if (d.mais) h += `<div><span>e mais ${d.mais.n}</span><span>${brl(d.mais.v)}</span></div>`; }
    if (tipo === 'f' && /^Cartão empurrado/.test(nome)) h += `<div><span style="color:var(--sub);white-space:normal">o que você gastou no cartão além do dinheiro deste mês: entra na fatura do mês seguinte</span><span></span></div>`;
    if (exp[sel]) h += `<div><span style="color:var(--sub);white-space:normal">${esc(exp[sel])}</span><span></span></div>`;
    if (sel === 'd:Investimentos' && d && d.linhas.some((x) => /^Investir previsto/.test(x[0]))) h += `<div><span style="color:var(--sub);white-space:normal">pelo ticker = já comprado; Investir previsto = o que falta comprar do aporte (já transferido para a corretora ou ainda na conta). Cada compra confirmada passa de um para o outro.</span><span></span></div>`;
    if (sel === 'd:Investimentos' && d && d.linhas.some((x) => /exterior/.test(x[0]))) h += `<div><span style="color:var(--sub);white-space:normal">taxas do envio = o que você pagou acima do dólar comercial; parado na conta = dólares que chegaram e ainda não viraram ativo</span><span></span></div>`;
    const pa = F.aporteAtivo;
    if ((sel === 'd:Investimentos' || sel === 'd:Investir previsto') && pa) h += `<div><span style="white-space:normal"><b>${esc(pa.nome)}</b> em andamento: ${pa.feitas} compra${pa.feitas === 1 ? '' : 's'} feita${pa.feitas === 1 ? '' : 's'}, falta${pa.n === 1 ? '' : 'm'} ${pa.n}${pa.v > 0.005 ? ` (${brl(pa.v)})` : ''}. Cada compra entra aqui quando você marca no Aporte.</span><span></span></div>`;
    return h + '</div>';
  }
  const larguraFluxo = (cheia) => { const w = typeof window !== 'undefined' ? window.innerWidth : 700; return w <= 900 ? Math.max(330, w - 40) : cheia ? Math.min(1400, w - 330) : 470; };
  function fluxo(C) {
    if (!C.E.res) return '';
    return `<div class="sl fx-tela"><h1 class="sl-t">Fluxo do dinheiro <button class="info" type="button" data-dica="Mês escolhido em cima. Mesmas regras da cascata: pago por caixinha fica fora, &quot;(transbordo)&quot; de compra de antes do mês = Arrasto, &quot;(n/m)&quot; = Parcelas." aria-label="O que é isto?">i</button></h1><section class="painel">${fluxoCorpo(C, larguraFluxo(true))}</section></div>`;
  }
  // desenho do fluxo na largura real do painel (o Consolidado chama depois de montar a página)
  function fluxoDesenho(C, W) {
    const F = fluxoF(C); return F ? fluxoSvg(C, F, W) : '';
  }
  const resumoFluxo = (C) => fluxoCorpo(C, 0) + '<p class="det" style="margin-top:8px"><a href="#" data-ir="fluxo">Abrir o Fluxo em tela cheia</a></p>';

  // ====================== ações ======================
  // data-an="cart:cl:Classe" | "cart:comprar" | "calor:dia:AAAA-MM-DD" | "calor:esc:hist|mes" | "fluxo:f|d|g|m:Nome"
  function acao(C, v) {
    const p = v.split(':'), a = p[0], b = p[1], rest = p.slice(2).join(':');
    if (a === 'cart' && b === 'cfg') { est.cartCfg = !est.cartCfg; C.render(); return true; }
    if (a === 'cart' && b === 'sel') { est.cartSel = rest; C.render(); return true; }
    if (a === 'cart' && b === 'compra') { est.cartCompra = !est.cartCompra; return true; }
    if (a === 'cart' && b === 'zerados') { est.semZerados = !est.semZerados; C.render(); return true; }
    if (a === 'cart' && b === 'rm') { root.Pergunta.confirmar('Tirar ' + rest + ' da carteira?', 'As compras registradas ficam.', 'Tirar da carteira', 'Voltar', true).then((sim) => { if (!sim) return; Ca().removerAtivo(C.E.dados, rest); est.cartMsg = rest + ' removido.'; C.mudou(); }); return true; }
    if (a === 'cart' && b === 'rmcl') { const m = Ca().removerClasse(C.E.dados, rest); est.cartMsg = m || 'Classe ' + rest + ' removida.'; m ? C.render() : C.mudou(); return true; }
    if (a === 'cart' && b === 'novo') {
      const D = C.E.dados, cl = C.$('#naCl').value.trim(), tk = C.$('#naTk').value.trim(), mt = ler(C.$('#naMt').value);
      const existe = (D.carteira.classes || []).some((c) => c.classe.toLowerCase() === cl.toLowerCase());
      if (!cl) { est.cartMsg = 'Escolha ou digite a classe.'; C.render(); return true; }
      if (!existe && !Ca().definirMeta(D, cl, isFinite(mt) ? mt / 100 : 0)) { est.cartMsg = 'Meta inválida (0 a 100).'; C.render(); return true; }
      let m = '';
      if (tk) m = Ca().novoAtivo(D, { classe: cl, ticker: tk, qtd: lerQ(C.$('#naQt').value), valor: ler(C.$('#naVl').value) });
      est.cartMsg = m || (tk ? tk.toUpperCase() + ' adicionado em ' + cl + '. A cotação entra na próxima atualização (botão da Carteira).' : 'Classe ' + cl + ' criada.');
      C.mudou(); return true;
    }
    if (a === 'cart' && b === 'cl') { est.cartAberta[rest] = est.cartAberta[rest] === false; C.render(); return true; }
    if (a === 'cart' && b === 'comprar') {
      const tp = C.$('#anTp') ? C.$('#anTp').value : 'compra', tk = C.$('#anTk').value, dt = C.$('#anDt').value, qt = lerQ(C.$('#anQt').value), vl = ler(C.$('#anVl').value), msg = C.$('#anMsg');
      const mov = { data: dt, ticker: tk, qtd: isFinite(qt) ? qt : 0, valor: vl };
      const er = tp === 'venda' ? Ca().registrarVenda(C.E.dados, mov, C.E.hoje) : Ca().registrarCompra(C.E.dados, mov, C.E.hoje);
      if (er) { msg.textContent = er; msg.className = 'det ruim'; return true; }
      sincAportes(C); est.cartMsg = (tp === 'venda' ? 'Venda' : 'Compra') + ' de ' + tk + ' registrada.'; C.mudou(); return true;
    }
    if (a === 'cart' && b === 'mov') { est.movSel = est.movSel === rest ? '' : rest; C.render(); return true; }
    if (a === 'cart' && b === 'movfecha') { est.movSel = ''; C.render(); return true; }
    if (a === 'cart' && b === 'movtodos') { est.movTodos = true; C.render(); return true; }
    if (a === 'cart' && (b === 'movsalva' || b === 'movdesfaz')) {
      const [tp, ix] = est.movSel.split(':'), D = C.E.dados, m = Ca().movimentos(D).find((x) => x.tipo === tp && x.i === +ix); if (!m) { est.movSel = ''; C.render(); return true; }
      if (b === 'movsalva') {
        const qt = lerQ(C.$('#mvQt').value), vl = ler(C.$('#mvVl').value), msg = C.$('#mvMsg');
        const er = Ca().editarMovimento(D, tp, +ix, { data: C.$('#mvDt').value, qtd: qt, valor: vl }, C.E.hoje);
        if (er) { msg.textContent = er; msg.className = 'det ruim'; return true; }
        sincAportes(C); est.movSel = ''; est.cartMsg = (tp === 'venda' ? 'Venda' : 'Compra') + ' de ' + m.ticker + ' atualizada.'; C.mudou(); return true;
      }
      const ven = tp === 'venda', fq = root.Motor.fmtQtd;
      root.Pergunta.confirmar('Desfazer a ' + tp + ' de ' + m.ticker + ' de ' + C.dataBR(m.data) + '?',
        (ven ? 'Devolve ' : 'Tira ') + fq(m.qtd) + ' de ' + m.ticker + (ven ? ' para a carteira' : ' da carteira') + ' e apaga o registro (' + rs2(m.valor) + ').' + (!ven && m.aporte && m.aporte !== 'app' ? ' No aporte em andamento, o item volta a pendente.' : ''),
        'Desfazer ' + tp, 'Voltar', true).then((sim) => {
        if (!sim) return; const er = Ca().desfazerMovimento(D, tp, +ix, C.E.hoje); est.movSel = ''; est.cartMsg = er || (ven ? 'Venda' : 'Compra') + ' de ' + m.ticker + ' desfeita.'; if (!er) sincAportes(C); C.mudou();
      });
      return true;
    }
    if (a === 'calor' && b === 'cfg') { est.calorCfg = !est.calorCfg; C.render(); return true; }
    if (a === 'calor' && b === 'aba') { est.calorAba = rest; C.render(); return true; }
    if (a === 'calor' && b === 'mes') { const q = rest.split(':'); est.calorMes = q[0]; if (q[1]) est.calorAba = q[1]; est.calorSel = ''; C.render(); return true; }
    if (a === 'calor' && b === 'dia') { est.calorSel = est.calorSel === rest ? '' : rest; C.render(); return true; }
    if (a === 'calor' && b === 'esc') { est.calorEsc = rest === 'mes' ? 'mes' : 'hist'; try { localStorage.setItem('calorEscala', est.calorEsc); } catch (e) { /* */ } C.render(); return true; }
    if (a === 'fluxo' && b === 'per') { est.fluxoPer = rest; est.fluxoSel = ''; C.render(); return true; }
    if (a === 'fluxo') { const k = b + ':' + rest; est.fluxoSel = est.fluxoSel === k ? '' : k; if (!atualizarFluxo(C)) C.render(); return true; }
    return false;
  }
  function entrada(C, el) {
    const k = el.dataset.anin || '';
    if (k === 'movtk') { est.movTk = el.value; est.movSel = ''; est.movTodos = false; C.render(); return true; }
    if (k.indexOf('qtd:') === 0) { const x = lerQ(el.value); if (!isFinite(x) || x < 0 || !Ca().definirQtd(C.E.dados, k.slice(4), x)) { C.render(); return true; } C.mudou(); return true; }
    if (k.indexOf('meta:') === 0) { const x = ler(el.value); if (!isFinite(x) || x < 0 || x > 100 || !Ca().definirMeta(C.E.dados, k.slice(5), x / 100)) { C.render(); return true; } C.mudou(); return true; }
    if (k.indexOf('valor:') === 0) {
      const x = ler(el.value);
      if (!isFinite(x) || x < 0 || !Ca().definirValor(C.E.dados, k.slice(6), x, C.E.hoje)) { C.render(); return true; }
      C.mudou(); return true;
    }
    return false;
  }

  const api = { carteira, calor, fluxo, fluxoDesenho, resumoCarteira, resumoCalor, resumoFluxo, acao, entrada, est, _anim: { ANIM, easeIO, misturaD, larguraEscorre, quadro, fimPlano, morfar }, _fluxoSvg: fluxoSvg, _fluxoDica: fluxoDica };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TelaAnalises = api;
})(typeof window !== 'undefined' ? window : globalThis);
