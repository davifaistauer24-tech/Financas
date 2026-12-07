/* Minhas finanças — app web (porte do Gastos.xlsm). Sem framework. */
(function () {
  'use strict';
  const $ = (s, el) => (el || document).querySelector(s);
  const CHAVE_LOCAL = 'financas.dados.v1';
  const CHAVE_SUPA = 'financas.supabase';
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const FORMAS = ['PIX', 'Cartão BTG', 'Cartão Nubank', 'Dinheiro', 'Assinatura', 'Reserva', 'Investimento'];

  // ---------- formatação ----------
  const nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
  const nf2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const brl = (v) => { v = Math.round(v || 0); return (v < 0 ? '−R$ ' : 'R$ ') + nf0.format(Math.abs(v)); };
  const brl2 = (v) => { v = Math.round((v || 0) * 100) / 100; return (v < 0 ? '−R$ ' : 'R$ ') + nf2.format(Math.abs(v)); };
  const pct = (v) => (v === null || v === undefined || !isFinite(v) ? '—' : Math.round(v * 100) + '%');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nomeMes = (k) => { const m = MESES[+k.slice(5, 7) - 1]; return m[0].toUpperCase() + m.slice(1) + ' ' + k.slice(0, 4); };
  const mesCurto = (k) => MESES[+k.slice(5, 7) - 1].slice(0, 3) + '/' + k.slice(2, 4);
  const dataBR = (iso) => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '';
  function hojeISO() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  const lerNum = (s) => { s = String(s || '').trim().replace(/\s|R\$/g, ''); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); const n = Number(s); return isFinite(n) ? n : NaN; };

  // ---------- estado ----------
  const E = {
    dados: null, res: null, hoje: hojeISO(), mes: null, aba: 'painel', lista: 'gastos', filtro: 'tudo', busca: '',
    supa: null, usuario: null, baseRemota: null, pendente: false, statusSync: 'só neste aparelho',
  };

  function dadosVazios() {
    return { versao: 1, gastos: [], renda: [], entradas: { ajuste: {}, pago: {} }, ganhos: [], caixinhas: [], caixinhasPct: [], planoCongelado: [], percentuais: [], faseProj: '', caixinhasSaldo: [], acertos: [] };
  }
  function carregarLocal() {
    try { const s = localStorage.getItem(CHAVE_LOCAL); if (s) return JSON.parse(s); } catch (e) { /* sem storage */ }
    return null;
  }
  function salvarLocal() {
    try { localStorage.setItem(CHAVE_LOCAL, JSON.stringify(E.dados)); } catch (e) { aviso('Não deu para salvar neste navegador: ' + e.message); }
  }
  function mudou() {
    E.dados.atualizadoEm = new Date().toISOString();
    salvarLocal();
    recalcular();
    agendarEnvio();
    render();
  }
  function recalcular() {
    E.hoje = hojeISO();
    if (!E.dados || !E.dados.gastos.length) { E.res = null; return; }
    try { E.res = Motor.calcular(E.dados, E.hoje); }
    catch (e) { console.error(e); E.res = null; aviso('Erro no cálculo: ' + e.message); }
  }

  // ---------- Supabase (opcional) ----------
  function configSupa() {
    const limpa = (c) => { try { return { url: new URL(c.url).origin, key: String(c.key).trim() }; } catch (e) { return null; } };
    try { const c = JSON.parse(localStorage.getItem(CHAVE_SUPA) || 'null'); if (c && c.url && c.key) return limpa(c); } catch (e) { /* */ }
    if (window.FINANCAS_CONFIG && window.FINANCAS_CONFIG.url) return limpa(window.FINANCAS_CONFIG);
    return null;
  }
  async function iniciarSupa() {
    const c = configSupa();
    if (!c || !window.supabase) { E.supa = null; return; }
    E.supa = window.supabase.createClient(c.url, c.key, { auth: { persistSession: true, autoRefreshToken: true } });
    const { data } = await E.supa.auth.getSession();
    E.usuario = data.session ? data.session.user : null;
    E.supa.auth.onAuthStateChange((_ev, sess) => { E.usuario = sess ? sess.user : null; render(); });
    if (E.usuario) await sincronizar(true);
  }
  async function baixarRemoto() {
    const { data, error } = await E.supa.from('financas').select('dados, atualizado_em').eq('user_id', E.usuario.id).maybeSingle();
    if (error) throw error;
    return data;
  }
  async function sincronizar(inicio) {
    if (!E.supa || !E.usuario) return;
    try {
      E.statusSync = 'sincronizando…'; renderSync();
      const r = await baixarRemoto();
      const localT = E.dados && E.dados.atualizadoEm;
      if (!r) { if (E.dados && E.dados.gastos.length) await enviar(true); }
      else if (!localT || !E.dados.gastos.length || (r.dados.atualizadoEm || '') > localT) {
        if (E.pendente && !inicio && !confirm('Os dados na nuvem mudaram em outro aparelho. OK = usar os da nuvem (descarta a mudança deste aparelho). Cancelar = manter os deste aparelho.')) {
          await enviar(true);
        } else {
          E.dados = r.dados; E.baseRemota = r.atualizado_em; E.pendente = false; salvarLocal(); recalcular();
        }
      } else if ((r.dados.atualizadoEm || '') < localT) { E.baseRemota = r.atualizado_em; await enviar(true); }
      else E.baseRemota = r.atualizado_em;
      E.statusSync = 'salvo na nuvem';
    } catch (e) { E.statusSync = 'erro na nuvem'; console.error(e); aviso('Sincronização: ' + (e.message || e)); }
    render();
  }
  let timerEnvio = null;
  function agendarEnvio() {
    if (!E.supa || !E.usuario) return;
    E.pendente = true; E.statusSync = 'salvando…'; renderSync();
    clearTimeout(timerEnvio);
    timerEnvio = setTimeout(() => enviar(false), 1200);
  }
  async function enviar(forcar) {
    if (!E.supa || !E.usuario) return;
    try {
      if (!forcar && E.baseRemota) {
        const r = await baixarRemoto();
        if (r && r.atualizado_em > E.baseRemota) {
          if (confirm('Os dados na nuvem mudaram em outro aparelho desde que você abriu. OK = usar os da nuvem (descarta a mudança deste aparelho). Cancelar = gravar os deste aparelho por cima.')) {
            E.dados = r.dados; E.baseRemota = r.atualizado_em; E.pendente = false; salvarLocal(); recalcular(); E.statusSync = 'salvo na nuvem'; render(); return;
          }
        }
      }
      const agora = new Date().toISOString();
      const { error } = await E.supa.from('financas').upsert({ user_id: E.usuario.id, dados: E.dados, atualizado_em: agora });
      if (error) throw error;
      E.baseRemota = agora; E.pendente = false; E.statusSync = 'salvo na nuvem';
    } catch (e) { E.statusSync = 'não salvou na nuvem'; aviso('Não salvou na nuvem: ' + (e.message || e)); }
    renderSync();
  }

  // ---------- avisos ----------
  let avisoTxt = '';
  function aviso(t) { avisoTxt = t; render(); }

  // ---------- render ----------
  function render() {
    const root = $('#app');
    if (!E.mes) E.mes = E.hoje.slice(0, 7);
    let html = `<header class="topo"><h1>Minhas finanças</h1>${seletorMes()}</header>`;
    if (avisoTxt) html += `<div class="msg" id="fecharAviso">${esc(avisoTxt)} <small>(toque para fechar)</small></div>`;
    if (!E.res && E.aba !== 'config') {
      html += `<div class="vazio card"><p>Sem dados ainda.</p><p>Importe o Gastos.xlsm em Configurações${E.supa ? ' ou entre na sua conta para baixar da nuvem' : ''}.</p>
        <button class="btn pri" data-ir="config">Ir para Configurações</button></div>`;
    } else if (E.aba === 'painel') html += telaPainel();
    else if (E.aba === 'lancamentos') html += telaLancamentos();
    else if (E.aba === 'mensal') html += telaMensal();
    else if (E.aba === 'config') html += telaConfig();
    html += `<div class="sync" id="sync" style="text-align:center;margin-top:18px">${esc(E.statusSync)}${E.res ? ' · hoje ' + dataBR(E.hoje) : ''}</div>`;
    root.innerHTML = html;
    $('#abas').innerHTML = [['painel', '◉', 'Painel'], ['lancamentos', '≡', 'Lançamentos'], ['mensal', '▦', 'Mensal'], ['config', '⚙', 'Config']]
      .map(([k, i, t]) => `<button data-ir="${k}" class="${E.aba === k ? 'ativo' : ''}"><b>${i}</b>${t}</button>`).join('');
    $('#fab').style.display = E.res || E.aba === 'lancamentos' ? '' : 'none';
    if (E.aba === 'painel' && E.res) desenharRitmo();
  }
  function renderSync() { const s = $('#sync'); if (s) s.textContent = E.statusSync + (E.res ? ' · hoje ' + dataBR(E.hoje) : ''); }
  function seletorMes() {
    return `<div class="seletor"><button data-mes="-1" aria-label="Mês anterior">‹</button><span data-mes="0">${nomeMes(E.mes)}</span><button data-mes="1" aria-label="Próximo mês">›</button></div>`;
  }

  // ---------- Painel ----------
  function telaPainel() {
    const R = E.res, mes = E.mes, mesHoje = E.hoje.slice(0, 7);
    const lp = R.painel.find((x) => x.mes === mes);
    const orc = R.orcamento(mes);
    const tx = R.taxa(mes);
    const rm = R.resumoMes(mes);
    let h = '<div class="grade">';
    // Gasto do mês
    let det = '';
    if (lp) {
      det = 'livre ' + brl(lp.sobra);
      if (mes === mesHoje) {
        const nc = R.naConta();
        if (nc) {
          if (nc.guardado >= 0.5) det += ' · ' + brl(nc.guardado) + (nc.nomesSaldo.length > 1 ? ' em ' + nc.nomesSaldo.length + ' caixinhas' : ' na ' + esc(nc.nomesSaldo[0]));
          det += '<br>na conta ' + brl(nc.conta);
          if (nc.aSair >= 0.5) det += ' · ' + brl(nc.aSair) + ' a sair'; else if (nc.aSair <= -0.5) det += ' · ' + brl(-nc.aSair) + ' a entrar';
        }
      } else if (lp.renda > 0) det += ' · ' + pct(orc.total / lp.renda) + ' da renda';
    }
    h += card('Gasto do mês', brl(orc.total), det, lp && lp.renda > 0 && orc.total > lp.renda + 0.5, 'naconta');
    // Ritmo
    const rt = R.ritmo.meses[mes];
    if (mes === mesHoje && R.ritmo.cartao) {
      const c = R.ritmo.cartao;
      let val = c.ritmoMeta < 0 ? 'Estourou ' + brl(c.estourou) : brl2(c.ritmoFase >= 0 ? c.ritmoFase : c.ritmoMeta) + '/dia';
      let d2 = Math.abs(c.folga) < 0.5 ? 'Na linha hoje' : c.folga > 0 ? 'Folga hoje ' + brl(c.folga) : 'Acima da linha ' + brl(-c.folga);
      if (c.fase < c.nFases - 1) d2 += ' · ' + (c.tipoFase === 'M' ? 'Meta' : 'Sustentável') + ' ' + brl(c.marcoFase) + ' · Meta: ' + brl(Math.max(0, c.ritmoMeta)) + '/dia';
      else if (c.fase > 0) d2 += c.gasto > c.sustAnterior ? ' · Sustentável: passou ' + brl(c.gasto - c.sustAnterior) : ' · Sustentável: restam ' + brl(c.sustAnterior - c.gasto);
      if (c.arrasto > 0) d2 += ' · arrasto ' + brl(c.arrasto);
      const cls = c.ritmoMeta < 0 ? 'ruim' : c.fase > 0 ? (c.tipoFase === 'M' ? 'ruim' : 'aviso') : '';
      h += `<div class="card"><div class="rot">${MESES[+mes.slice(5) - 1]} · ritmo</div><div class="val ${cls}">${val}</div><div class="det">${d2}</div></div>`;
    } else if (rt) {
      const fim = rt.real[rt.dias];
      h += card('Ritmo · fechado', brl(fim), 'meta ' + brl(rt.meta) + ' · sustentável ' + brl(rt.sustentavel), fim > rt.meta + 0.5);
    }
    // Consumo do mês
    const porVir = rm.consumoAgendado + rm.consumoPrevisto;
    h += card('Consumo de ' + MESES[+mes.slice(5) - 1], brl(rm.consumoReal),
      (porVir >= 0.5 ? '+' + brl(porVir) + ' por vir · ' : '') + 'parcelas ' + brl(rm.parcelas) + (rm.pagoPorCaixinha >= 0.5 ? ' · pago por caixinha ' + brl(rm.pagoPorCaixinha) : ''));
    // Taxa de investimento
    h += card('Taxa de investimento', pct(tx.mes), 'média ' + tx.meses + 'm: ' + pct(tx.media) + ' · meta 25%' + (rm.investidoPrevisto >= 0.5 ? '<br>falta aportar ' + brl(rm.investidoPrevisto) : ''), tx.mes !== null && tx.mes < 0.25);
    // Fatura
    if (lp) h += card('Fatura esperada', brl(lp.faturaEsperada), 'BTG ' + brl(lp.cartaoBTG) + ' · Nubank ' + brl(lp.cartaoNubank) + ' · assin. ' + brl(lp.assinaturas) + (lp.pago ? ' · pago ' + brl(lp.pago) : ''), false, 'fatura');
    h += '</div>';
    // Ritmo + orçamento
    h += '<div class="duas">';
    h += `<div class="card bloco"><h2>Ritmo de ${MESES[+mes.slice(5) - 1]}</h2>${rt ? '<div id="grafRitmo"></div><div class="legenda"><span><i style="background:var(--acento)"></i>Real</span><span><i style="background:var(--acento2)"></i>Linha da fase</span><span><i style="background:var(--meta)"></i>Meta</span><span><i style="background:var(--sust)"></i>Sustentável</span></div>' : '<p class="det">Mês futuro: sem consumo real ainda. Veja a cascata na aba Mensal.</p>'}</div>`;
    h += `<div class="card bloco"><h2>Orçamento</h2>${tabelaOrcamento(orc)}</div>`;
    h += '</div>';
    if (R.avisos.length) h += `<div class="msg bloco">${R.avisos.map(esc).join('<br>')}</div>`;
    return h;
  }
  function card(rot, val, det, alerta, acao) {
    return `<div class="card${acao ? ' clicavel' : ''}"${acao ? ` data-acao="${acao}"` : ''}><div class="rot">${esc(rot)}</div><div class="val${alerta ? ' ruim' : ''}">${val}</div><div class="det">${det || ''}</div></div>`;
  }
  function tabelaOrcamento(o) {
    let h = `<div class="det" style="margin-bottom:6px">${o.congelado ? 'Plano congelado: gasto ' + brl(o.total) + ' de ' + brl(o.totalPlano) + ' (' + pct(o.total / o.totalPlano) + ')' : 'Sem plano congelado neste mês'}</div>`;
    h += '<div class="rolar"><table><tr><th>Linha</th><th>Plano</th><th>Gastei</th><th></th></tr>';
    o.linhas.forEach((l) => {
      const u = l.plano ? l.gastei / l.plano : null;
      h += `<tr><td>${l.linha}${l.pct !== null ? ' <span class="etq">' + nf1.format(l.pct) + '%</span>' : ''}</td><td>${l.plano !== null ? brl(l.plano) : '—'}</td><td>${brl(l.gastei)}</td>
        <td>${u !== null ? `<div class="barra"><div class="${u > 1.005 ? 'passou' : ''}" style="width:${Math.min(100, u * 100)}%"></div></div>` : ''}</td></tr>`;
    });
    if (o.pendente) h += `<tr><td>Pendente</td><td>—</td><td>${brl(o.pendente)}</td><td></td></tr>`;
    h += `<tr><td><b>Total</b></td><td>${o.totalPlano ? brl(o.totalPlano) : '—'}</td><td><b>${brl(o.total)}</b></td><td></td></tr></table></div>`;
    if (o.sobraPlanejada) h += `<div class="det">Sobra planejada ${brl(o.sobraPlanejada)}</div>`;
    if (o.pagoPorCaixinha >= 0.5) h += `<div class="det">Pago pelas caixinhas: ${brl(o.pagoPorCaixinha)} (dentro de Caixinhas)</div>`;
    return h;
  }
  function desenharRitmo() {
    const alvo = $('#grafRitmo'); if (!alvo) return;
    const m = E.res.ritmo.meses[E.mes]; if (!m) return;
    const W = 600, H = 250, L = 46, Rr = 10, T = 10, B = 26;
    const n = m.dias, diaFim = m.corrente ? +E.hoje.slice(8, 10) : n;
    let max = Math.max(m.meta, m.sustentavel, m.real[diaFim], ...m.marcos) * 1.08 || 100;
    const x = (d) => L + (W - L - Rr) * (d / n), y = (v) => T + (H - T - B) * (1 - v / max);
    const pts = (f, a, b) => { let s = ''; for (let d = a; d <= b; d++) s += (s ? ' ' : '') + x(d).toFixed(1) + ',' + y(f(d)).toFixed(1); return s; };
    let g = '';
    const passo = max > 4000 ? 1000 : max > 1500 ? 500 : max > 600 ? 200 : 100;
    for (let v = 0; v <= max; v += passo) g += `<line x1="${L}" x2="${W - Rr}" y1="${y(v)}" y2="${y(v)}" stroke="var(--linha)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${nf0.format(v)}</text>`;
    [1, 5, 10, 15, 20, 25, n].forEach((d) => { g += `<text x="${x(d)}" y="${H - 8}" text-anchor="middle">${d}</text>`; });
    g += `<polyline points="${x(0)},${y(0)} ${x(n)},${y(m.meta)}" fill="none" stroke="var(--meta)" stroke-width="1.5" stroke-dasharray="6 4"/>`;
    g += `<polyline points="${x(0)},${y(0)} ${x(n)},${y(m.sustentavel)}" fill="none" stroke="var(--sust)" stroke-width="1.5" stroke-dasharray="2 4"/>`;
    g += `<polyline points="${x(0)},${y(0)} ${pts((d) => m.linhaFase[d], 1, n)}" fill="none" stroke="var(--acento2)" stroke-width="2"/>`;
    g += `<polyline points="${x(0)},${y(0)} ${pts((d) => m.real[d], 1, diaFim)}" fill="none" stroke="var(--acento)" stroke-width="2.5" stroke-linejoin="round"/>`;
    g += `<circle cx="${x(diaFim)}" cy="${y(m.real[diaFim])}" r="4" fill="var(--acento)"/>`;
    g += `<text x="${x(diaFim) + 6}" y="${y(m.real[diaFim]) - 6}" style="fill:var(--txt);font-weight:600">${brl(m.real[diaFim])}</text>`;
    alvo.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Gráfico do ritmo do mês">${g}</svg>`;
  }

  // ---------- Lançamentos ----------
  function telaLancamentos() {
    let h = `<div class="filtros"><button class="${E.lista === 'gastos' ? 'ativo' : ''}" data-lista="gastos">Gastos</button><button class="${E.lista === 'renda' ? 'ativo' : ''}" data-lista="renda">Renda</button></div>`;
    h += `<input class="busca" id="busca" placeholder="Buscar em todos os meses…" value="${esc(E.busca)}">`;
    if (E.lista === 'renda') return h + listaRenda();
    const filtros = [['tudo', 'Tudo'], ['consumo', 'Consumo'], ['cartao', 'Cartão'], ['fixos', 'Fixos'], ['guardar', 'Caixinhas e invest.']];
    h += `<div class="filtros">${filtros.map(([k, t]) => `<button class="${E.filtro === k ? 'ativo' : ''}" data-filtro="${k}">${t}</button>`).join('')}</div>`;
    const b = E.busca.trim().toLowerCase();
    let itens = E.dados.gastos.map((g, i) => ({ g, i, base: E.res.base.g[i] })).filter(({ g }) => (b ? (g.desc + ' ' + g.obs).toLowerCase().includes(b) : (g.data || '').slice(0, 7) === E.mes));
    itens = itens.filter(({ base }) => {
      if (E.filtro === 'consumo') return base.tipo === 'Consumo' && !base.parcela;
      if (E.filtro === 'cartao') return base.forma.toLowerCase().startsWith('cartão');
      if (E.filtro === 'fixos') return base.natureza === 'Fixos';
      if (E.filtro === 'guardar') return base.natureza === 'Investir' || base.natureza === 'Caixinhas';
      return true;
    });
    itens.sort((a, c) => (c.g.data || '').localeCompare(a.g.data || '') || c.i - a.i);
    if (b && itens.length > 300) itens = itens.slice(0, 300);
    const total = itens.reduce((s, x) => s + x.g.valor, 0);
    h += `<div class="det">${itens.length} lançamento(s) · ${brl2(total)}</div><div class="lista card" style="padding:4px 12px">`;
    let dia = '';
    itens.forEach(({ g, i, base }) => {
      if (g.data !== dia) { dia = g.data; h += `<div class="dia">${dataBR(dia)}${dia > E.hoje ? ' · agendado' : ''}</div>`; }
      const etq = [];
      if (base.status === 2) etq.push('previsto');
      if (base.pagoCx) etq.push('caixinha');
      if (base.natureza === 'Pendente') etq.push('Precisava?');
      h += `<div class="item" data-gasto="${i}"><div class="d"><div>${esc(g.desc)}${etq.map((t) => `<span class="etq">${t}</span>`).join('')}</div><div>${esc(g.forma || 'Dinheiro')} · ${esc(base.natureza)}${g.obs ? ' · ' + esc(g.obs.slice(0, 40)) : ''}</div></div><div class="v${g.valor < 0 ? ' bom' : ''}">${brl2(g.valor)}</div></div>`;
    });
    if (!itens.length) h += '<div class="vazio">Nada aqui.</div>';
    return h + '</div>';
  }
  function listaRenda() {
    const b = E.busca.trim().toLowerCase();
    let itens = E.dados.renda.map((r, i) => ({ r, i })).filter(({ r }) => (b ? r.desc.toLowerCase().includes(b) : true));
    itens.sort((a, c) => (c.r.data || '').localeCompare(a.r.data || ''));
    let h = '<div class="lista card" style="padding:4px 12px">';
    itens.forEach(({ r, i }) => {
      h += `<div class="item" data-renda="${i}"><div class="d"><div>${esc(r.desc)}${r.data > E.hoje ? '<span class="etq">futura</span>' : ''}</div><div>${dataBR(r.data)}${r.pctInvestir !== null && r.pctInvestir !== undefined ? ' · investir ' + pct(r.pctInvestir > 1 ? r.pctInvestir / 100 : r.pctInvestir) : ''}</div></div><div class="v">${brl2(r.valor)}</div></div>`;
    });
    return h + '</div>';
  }

  // ---------- Mensal ----------
  function telaMensal() {
    const R = E.res, mesHoje = E.hoje.slice(0, 7);
    let h = '<div class="card bloco"><h2>Painel mensal (cascata)</h2><div class="det" style="margin-bottom:6px">Toque em Ajuste ou Pago para editar.</div><div class="rolar"><table><tr><th>Mês</th><th>Renda</th><th>Separado</th><th>Saldo ant.</th><th>Ajuste ✎</th><th>Disponível</th><th>Consumo</th><th>Arrasto</th><th>Sobra</th><th>Assin.</th><th>BTG</th><th>Nubank</th><th>Pago ✎</th><th>Fatura</th><th>Para consumo</th></tr>';
    R.painel.forEach((l) => {
      const cls = l.mes === mesHoje ? 'atual' : l.mes > mesHoje ? 'futuro' : '';
      h += `<tr class="${cls}"><td>${mesCurto(l.mes)}</td><td>${brl(l.renda)}</td><td>${brl(l.separado)}</td><td>${brl(l.saldoAnterior)}</td>
        <td class="clicavel" data-ajuste="${l.mes}" style="cursor:pointer;text-decoration:underline dotted">${l.ajuste !== null ? brl2(l.ajuste) : '·'}</td>
        <td>${brl(l.disponivel)}</td><td>${brl(l.consumo)}</td><td>${l.arrasto ? brl(l.arrasto) : '·'}</td><td class="${l.sobra < 0 ? 'ruim' : ''}">${brl(l.sobra)}</td>
        <td>${brl(l.assinaturas)}</td><td>${brl(l.cartaoBTG)}</td><td>${brl(l.cartaoNubank)}</td>
        <td class="clicavel" data-pago="${l.mes}" style="cursor:pointer;text-decoration:underline dotted">${l.pago !== null ? brl2(l.pago) : '·'}</td>
        <td>${brl(l.faturaEsperada)}</td><td>${brl(l.paraConsumo)}</td></tr>`;
    });
    h += '</table></div></div>';
    // plano futuro
    h += '<div class="card bloco"><h2>Plano futuro (ainda não lançado)</h2><div class="rolar"><table><tr><th>Mês</th><th>Investir previsto</th><th>Caixinhas previstas</th><th>% caixinhas</th></tr>';
    Object.keys(R.plano).sort().forEach((k) => {
      const p = R.plano[k];
      h += `<tr><td>${mesCurto(k)}</td><td>${brl(p.inv)}</td><td title="${esc(p.cxLista.map((c) => c.nome + ' ' + brl(c.valor)).join(', '))}">${brl(p.cx)}</td><td>${pct(p.pct)}</td></tr>`;
    });
    return h + '</table></div></div>';
  }

  // ---------- Config ----------
  function telaConfig() {
    const c = configSupa();
    let h = '<div class="config">';
    h += `<section class="card"><h2>Dados</h2>${E.dados && E.dados.gastos.length ? `<p>${E.dados.gastos.length} gastos e ${E.dados.renda.length} rendas${E.dados.importadoEm ? ' · importado em ' + dataBR(E.dados.importadoEm.slice(0, 10)) : ''}.</p>` : '<p>Nenhum dado ainda.</p>'}
      <div class="seg"><button class="btn pri" id="btImportar">Importar Gastos.xlsm</button><button class="btn" id="btBackup">Baixar backup (.json)</button><button class="btn" id="btRestaurar">Restaurar backup</button></div>
      <p>Importar substitui todos os dados do app pelos da planilha.</p>
      <input type="file" id="arqXlsm" accept=".xlsm,.xlsx" hidden><input type="file" id="arqJson" accept=".json,application/json" hidden></section>`;
    h += '<section class="card"><h2>Nuvem (Supabase)</h2>';
    if (!c) {
      h += `<p>Sem nuvem: os dados ficam só neste navegador. Para abrir em qualquer computador, ligue o Supabase (instruções no README).</p>
        <div class="form" style="padding:0"><label>URL do projeto<input id="supaUrl" placeholder="https://xxxx.supabase.co"></label>
        <label>Chave pública (anon)<input id="supaKey" placeholder="eyJ..."></label><div class="botoes"><button class="btn pri" id="btSupaSalvar">Ligar nuvem</button></div></div>`;
    } else if (!E.usuario) {
      h += `<p>Projeto: ${esc(c.url)}</p><div class="form" style="padding:0"><label>E-mail<input id="lgEmail" type="email" autocomplete="username"></label>
        <label>Senha<input id="lgSenha" type="password" autocomplete="current-password"></label>
        <div class="botoes"><button class="btn" id="btSupaDesligar">Desligar</button><button class="btn" id="btCriarConta">Criar conta</button><button class="btn pri" id="btEntrar">Entrar</button></div></div>`;
    } else {
      h += `<p>Conectado como <b>${esc(E.usuario.email)}</b> · ${esc(E.statusSync)}</p><div class="seg"><button class="btn" id="btSincronizar">Sincronizar agora</button><button class="btn" id="btSair">Sair</button></div>`;
    }
    h += '</section>';
    h += `<section class="card"><h2>Sobre esta versão</h2><p>Calcula como a planilha: cascata (Painel mensal), plano futuro, orçamento congelado, Ritmo em fases e "na conta". Conferido contra o Gastos.xlsm de 07/12/2026: 0 diferenças no Painel_Mensal, na Distribuição e no Ritmo.</p>
      <p>Ainda não tem: assinaturas e planejados gerados sozinhos (vêm da planilha), projeção e previsão do fim do mês, caixinhas, cartões, custo de vida, Saúde, Liberdade e Carteira.</p></section>`;
    return h + '</div>';
  }

  // ---------- formulários ----------
  function abrirGasto(i) {
    const novo = i === undefined || i === null;
    const g = novo ? { data: E.hoje <= E.mes + '-31' && E.hoje.slice(0, 7) === E.mes ? E.hoje : E.mes + '-01', desc: '', valor: '', forma: 'PIX', precisava: '', obs: '' } : E.dados.gastos[i];
    const descs = [...new Set(E.dados.gastos.slice(-400).map((x) => x.desc))].slice(-200);
    const d = $('#dlg');
    d.innerHTML = `<form class="form" method="dialog" id="fmGasto"><h3>${novo ? 'Novo gasto' : 'Editar gasto'}</h3>
      <label>Descrição<input name="desc" list="lsDesc" required value="${esc(g.desc)}" autocomplete="off"></label><datalist id="lsDesc">${descs.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
      <div class="lado"><label>Valor (R$)<input name="valor" inputmode="decimal" required value="${g.valor === '' ? '' : String(g.valor).replace('.', ',')}"></label>
      <label>Data<input name="data" type="date" required value="${g.data}"></label></div>
      <label>Forma de pagamento<select name="forma">${FORMAS.map((f) => `<option${f === (g.forma || 'Dinheiro') ? ' selected' : ''}>${f}</option>`).join('')}</select></label>
      <label>Precisava?<select name="precisava"><option value=""${!g.precisava ? ' selected' : ''}>— (não se aplica / pendente)</option><option${g.precisava === 'Sim' ? ' selected' : ''}>Sim</option><option${g.precisava === 'Não' ? ' selected' : ''}>Não</option></select></label>
      ${novo ? '<label>Parcelas (cartão)<input name="parcelas" type="number" min="1" max="48" value="1"></label>' : ''}
      <label>Observações<textarea name="obs" rows="2">${esc(g.obs)}</textarea></label>
      <div class="botoes">${novo ? '' : '<button type="button" class="btn perigo" id="btApagar">Apagar</button>'}<button type="button" class="btn" id="btCancelar">Cancelar</button><button class="btn pri" value="ok">Salvar</button></div></form>`;
    d.showModal();
    $('#btCancelar', d).onclick = () => d.close();
    if (!novo) $('#btApagar', d).onclick = () => { if (confirm('Apagar "' + g.desc + '"?')) { E.dados.gastos.splice(i, 1); d.close(); mudou(); } };
    $('#fmGasto', d).onsubmit = (ev) => {
      ev.preventDefault();
      const f = new FormData(ev.target);
      const valor = lerNum(f.get('valor'));
      if (!isFinite(valor)) { alert('Valor inválido'); return; }
      const item = { data: f.get('data'), desc: String(f.get('desc')).trim(), valor, precisava: f.get('precisava'), forma: f.get('forma'), obs: String(f.get('obs') || ''), idCartao: novo ? '' : g.idCartao || '' };
      if (novo) {
        const n = Math.max(1, Math.min(48, +f.get('parcelas') || 1));
        if (n === 1) E.dados.gastos.push(item);
        else {
          const cada = Math.floor(valor / n * 100) / 100;
          for (let k = 1; k <= n; k++) {
            const data = Motor.somaMes(item.data.slice(0, 7), k - 1) + item.data.slice(7);
            const dataOk = data.slice(8) > String(Motor.diasNoMes(data.slice(0, 7))) ? data.slice(0, 8) + Motor.diasNoMes(data.slice(0, 7)) : data;
            E.dados.gastos.push({ ...item, data: dataOk, desc: item.desc + ' (' + k + '/' + n + ')', valor: k === n ? Motor.r2(valor - cada * (n - 1)) : cada, precisava: '' });
          }
        }
      } else E.dados.gastos[i] = item;
      E.dados.gastos.sort((a, c) => (a.data || '').localeCompare(c.data || ''));
      d.close(); mudou();
    };
  }
  function abrirRenda(i) {
    const novo = i === undefined || i === null;
    const r = novo ? { data: E.mes + '-01', desc: 'Salário', valor: '', pctInvestir: null, situacao: 'Real' } : E.dados.renda[i];
    const d = $('#dlg');
    d.innerHTML = `<form class="form" id="fmRenda"><h3>${novo ? 'Nova renda' : 'Editar renda'}</h3>
      <label>Descrição<input name="desc" required value="${esc(r.desc)}"></label>
      <div class="lado"><label>Valor (R$)<input name="valor" inputmode="decimal" required value="${r.valor === '' ? '' : String(r.valor).replace('.', ',')}"></label>
      <label>Data<input name="data" type="date" required value="${r.data}"></label></div>
      <label>% investir (vazio = Salário repete o último; extra = 100%)<input name="pct" inputmode="decimal" value="${r.pctInvestir === null || r.pctInvestir === undefined ? '' : String(r.pctInvestir > 1 ? r.pctInvestir : r.pctInvestir * 100).replace('.', ',')}"></label>
      <div class="botoes">${novo ? '' : '<button type="button" class="btn perigo" id="btApagar">Apagar</button>'}<button type="button" class="btn" id="btCancelar">Cancelar</button><button class="btn pri">Salvar</button></div></form>`;
    d.showModal();
    $('#btCancelar', d).onclick = () => d.close();
    if (!novo) $('#btApagar', d).onclick = () => { if (confirm('Apagar esta renda?')) { E.dados.renda.splice(i, 1); d.close(); mudou(); } };
    $('#fmRenda', d).onsubmit = (ev) => {
      ev.preventDefault();
      const f = new FormData(ev.target);
      const valor = lerNum(f.get('valor'));
      if (!isFinite(valor)) { alert('Valor inválido'); return; }
      const p = String(f.get('pct')).trim();
      const pv = p === '' ? null : lerNum(p) / 100;
      const item = { data: f.get('data'), desc: String(f.get('desc')).trim(), valor, situacao: r.situacao || 'Real', pctInvestir: p === '' || !isFinite(pv) ? null : pv };
      if (novo) E.dados.renda.push(item); else E.dados.renda[i] = item;
      E.dados.renda.sort((a, c) => (a.data || '').localeCompare(c.data || ''));
      d.close(); mudou();
    };
  }
  function editarEntrada(tipo, mes) {
    const atual = E.dados.entradas[tipo][mes];
    const s = prompt((tipo === 'ajuste' ? 'Ajuste do saldo' : 'Pago da fatura') + ' de ' + nomeMes(mes) + ' (vazio = apagar):', atual === undefined ? '' : String(atual).replace('.', ','));
    if (s === null) return;
    if (s.trim() === '') delete E.dados.entradas[tipo][mes];
    else { const v = lerNum(s); if (!isFinite(v)) { alert('Valor inválido'); return; } E.dados.entradas[tipo][mes] = v; }
    mudou();
  }
  function mostrarNaConta() {
    const nc = E.res.naConta(); if (!nc) return;
    let acc = nc.livre, h = `<div class="form"><h3>Na conta hoje</h3><div class="decomp"><div><span>livre</span><span>${brl(nc.livre)}</span></div>`;
    nc.partes.forEach(([n, v]) => { if (Math.abs(v) < 0.5) return; acc += v; h += `<div><span>${v > 0 ? '+' : '−'} ${esc(n)} ${brl(Math.abs(v))}</span><span>→ ${brl(acc)}</span></div>`; });
    h += `<div class="total"><span>= na conta</span><span>${brl(nc.conta)}</span></div></div><div class="botoes"><button class="btn pri" id="btCancelar">Fechar</button></div></div>`;
    const d = $('#dlg'); d.innerHTML = h; d.showModal(); $('#btCancelar', d).onclick = () => d.close();
  }

  // ---------- importar / backup ----------
  async function importarXlsm(arq) {
    if (!window.XLSX) { aviso('Biblioteca de leitura do Excel não carregou (sem internet?).'); return; }
    if (E.dados && E.dados.gastos.length && !confirm('Substituir os dados do app pelos da planilha?')) return;
    try {
      const buf = await arq.arrayBuffer();
      const d = Importador.importarArrayBuffer(new Uint8Array(buf), XLSX);
      d.atualizadoEm = new Date().toISOString();
      E.dados = d; salvarLocal(); recalcular(); agendarEnvio();
      avisoTxt = 'Importado: ' + d.gastos.length + ' gastos, ' + d.renda.length + ' rendas.' + (d.avisos.length ? ' ' + d.avisos.join(' ') : '');
      E.aba = 'painel'; E.mes = E.hoje.slice(0, 7); render();
    } catch (e) { console.error(e); aviso('Não consegui ler o arquivo: ' + e.message); }
  }
  function baixarBackup() {
    const blob = new Blob([JSON.stringify(E.dados, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'financas-backup-' + E.hoje + '.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  async function restaurarBackup(arq) {
    try {
      const d = JSON.parse(await arq.text());
      if (!d || !Array.isArray(d.gastos)) throw new Error('arquivo não é um backup do app');
      if (!confirm('Substituir os dados atuais por este backup?')) return;
      E.dados = d; mudou();
    } catch (e) { aviso('Backup inválido: ' + e.message); }
  }

  // ---------- eventos ----------
  document.addEventListener('click', async (ev) => {
    const t = ev.target.closest('[data-ir],[data-mes],[data-lista],[data-filtro],[data-gasto],[data-renda],[data-ajuste],[data-pago],[data-acao],#fecharAviso,button');
    if (!t) return;
    if (t.id === 'fecharAviso') { avisoTxt = ''; render(); return; }
    if (t.dataset.ir) { E.aba = t.dataset.ir; render(); window.scrollTo(0, 0); return; }
    if (t.dataset.mes !== undefined) { const n = +t.dataset.mes; E.mes = n === 0 ? E.hoje.slice(0, 7) : Motor.somaMes(E.mes, n); render(); return; }
    if (t.dataset.lista) { E.lista = t.dataset.lista; render(); return; }
    if (t.dataset.filtro) { E.filtro = t.dataset.filtro; render(); return; }
    if (t.dataset.gasto !== undefined) { abrirGasto(+t.dataset.gasto); return; }
    if (t.dataset.renda !== undefined) { abrirRenda(+t.dataset.renda); return; }
    if (t.dataset.ajuste) { editarEntrada('ajuste', t.dataset.ajuste); return; }
    if (t.dataset.pago) { editarEntrada('pago', t.dataset.pago); return; }
    if (t.dataset.acao === 'naconta' && E.mes === E.hoje.slice(0, 7)) { mostrarNaConta(); return; }
    if (t.dataset.acao === 'fatura') { E.aba = 'mensal'; render(); return; }
    switch (t.id) {
      case 'fab': if (!E.dados) E.dados = dadosVazios(); if (E.aba === 'lancamentos' && E.lista === 'renda') abrirRenda(); else abrirGasto(); break;
      case 'btImportar': $('#arqXlsm').click(); break;
      case 'btBackup': baixarBackup(); break;
      case 'btRestaurar': $('#arqJson').click(); break;
      case 'btSupaSalvar': {
        let url = $('#supaUrl').value.trim(), key = $('#supaKey').value.trim();
        try { url = new URL(url).origin; } catch (e) { url = ''; }
        if (!/^https:\/\/.+/.test(url) || key.length < 20) { alert('Confira a URL e a chave.'); return; }
        localStorage.setItem(CHAVE_SUPA, JSON.stringify({ url, key })); await iniciarSupa(); render(); break;
      }
      case 'btSupaDesligar': localStorage.removeItem(CHAVE_SUPA); E.supa = null; E.usuario = null; E.statusSync = 'só neste aparelho'; render(); break;
      case 'btEntrar': case 'btCriarConta': {
        const email = $('#lgEmail').value.trim(), password = $('#lgSenha').value;
        if (!email || password.length < 6) { alert('E-mail e senha (mínimo 6 caracteres).'); return; }
        const r = t.id === 'btEntrar' ? await E.supa.auth.signInWithPassword({ email, password }) : await E.supa.auth.signUp({ email, password });
        if (r.error) { aviso(r.error.message); return; }
        if (t.id === 'btCriarConta' && !r.data.session) { aviso('Conta criada. Confirme o e-mail (se o Supabase pedir) e depois entre.'); return; }
        E.usuario = r.data.user; await sincronizar(true); break;
      }
      case 'btSincronizar': await sincronizar(false); break;
      case 'btSair': await E.supa.auth.signOut(); E.usuario = null; E.statusSync = 'desconectado'; render(); break;
      default:
    }
  });
  document.addEventListener('input', (ev) => {
    if (ev.target.id === 'busca') {
      E.busca = ev.target.value;
      const pos = ev.target.selectionStart;
      render();
      const b = $('#busca'); if (b) { b.focus(); b.setSelectionRange(pos, pos); }
    }
  });
  document.addEventListener('change', (ev) => {
    if (ev.target.id === 'arqXlsm' && ev.target.files[0]) importarXlsm(ev.target.files[0]);
    if (ev.target.id === 'arqJson' && ev.target.files[0]) restaurarBackup(ev.target.files[0]);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (hojeISO() !== E.hoje) { recalcular(); render(); }
    if (E.usuario && !E.pendente) sincronizar(false);
  });

  // ---------- início ----------
  E.dados = carregarLocal() || dadosVazios();
  recalcular();
  render();
  iniciarSupa().then(render).catch((e) => console.error(e));
})();
