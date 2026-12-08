/* Minhas finanças — app web (porte do Gastos.xlsm). Sem framework. */
(function () {
  'use strict';
  const $ = (s, el) => (el || document).querySelector(s);
  const CHAVE_LOCAL = 'financas.dados.v1';
  const CHAVE_SUPA = 'financas.supabase';
  const CHAVE_TEMA = 'financas.tema';
  const CHAVE_CT = 'financas.cartoes.opcoes';
  const CHAVE_DIR = 'financas.direita';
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
  const lerNum = (s) => (String(s || '').trim() === '' ? 0 : Motor.lerValor(s));

  // ---------- estado ----------
  const E = {
    dados: null, res: null, hoje: hojeISO(), mes: null, aba: 'painel', lista: 'gastos', filtro: 'tudo', busca: '',
    supa: null, usuario: null, baseRemota: null, pendente: false, statusSync: 'só neste aparelho',
    ct: { aba: 'BTG', sel: {}, app: {}, conta: '', msg: '' }, dir: (() => { try { return localStorage.getItem(CHAVE_DIR) || 'grupos'; } catch (e) { return 'grupos'; } })(),
  };

  function dadosVazios() {
    return { versao: 1, gastos: [], renda: [], entradas: { ajuste: {}, pago: {} }, ganhos: [], caixinhas: [], caixinhasPct: [], planoCongelado: [], percentuais: [], faseProj: '', caixinhasSaldo: [], acertos: [], cartoes: { pagamentos: [], alocacoes: [], conferencias: [] } };
  }
  function carregarLocal() {
    try { const s = localStorage.getItem(CHAVE_LOCAL); if (s) return JSON.parse(s); } catch (e) { /* sem storage */ }
    return null;
  }
  function salvarLocal() {
    let antes = null; try { antes = localStorage.getItem(CHAVE_LOCAL); } catch (e) { /* */ }
    backupDiario(antes);                                       // guarda como estava ANTES da 1ª mudança do dia
    try { localStorage.setItem(CHAVE_LOCAL, JSON.stringify(E.dados)); } catch (e) { aviso('Não deu para salvar neste navegador: ' + e.message); }
  }
  // Backup automático (ModuloSeguranca): 1 cópia por dia neste navegador, guarda as 5 mais recentes
  const CHAVE_BKP = 'financas.backups';
  function backupsLista() { try { return JSON.parse(localStorage.getItem(CHAVE_BKP) || '[]'); } catch (e) { return []; } }
  function backupDiario(antes) {
    const dia = hojeISO(); let L = backupsLista(); if (L.length && L[0].dia === dia) return;
    let d = null; try { d = antes ? JSON.parse(antes) : null; } catch (e) { d = null; } if (!d || !d.gastos || !d.gastos.length) return;
    L.unshift({ dia, n: d.gastos.length, dados: d }); L = L.slice(0, 5);
    while (L.length) { try { localStorage.setItem(CHAVE_BKP, JSON.stringify(L)); return; } catch (e) { L.pop(); } }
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
    try {
      const au = Auto.atualizar(E.dados, E.hoje);              // assinaturas e planejados do Atualizar (começo da cascata)
      if (au.mudou) { const x = au.assinaturas || {}; if (x.criadas) Auto.log(E.dados, x.criadas + ' assinatura(s) lançada(s) sozinha(s)'); if (au.planejados) Auto.log(E.dados, au.planejados + ' mudança(s) nas provisões dos planejados'); salvarLocal(); agendarEnvio(); }
      if (Cartoes.atribuirIDs(E.dados)) salvarLocal();       // compra nova no cartão ganha ID (AtribuirIDs)
      try {                                                   // Virada: mês novo recalibra o Modelo do Ritmo (RecalibrarModeloRitmo)
        const rc = Modelo.recalibrarSeMesNovo(E.dados, E.hoje);
        if (rc.feito) { salvarLocal(); agendarEnvio(); E.viradaMsg = 'Modelo do Ritmo recalibrado com ' + rc.meses + ' meses.'; Auto.log(E.dados, E.viradaMsg); }
      } catch (e) { console.error(e); }
      E.res = Motor.calcular(E.dados, E.hoje);
      try {                                                   // Atualizar: aportes de caixinha ainda não transferidos voltam a % x base (CxSincronizarAportes)
        if (Caixinhas.sincronizarAportes(E.dados, E.res.renda, E.hoje)) { salvarLocal(); agendarEnvio(); E.res = Motor.calcular(E.dados, E.hoje); }
      } catch (e) { console.error(e); }
      try {                                                   // Liberdade: foto do mês (RegistrarMes), só se os dados já trazem a Liberdade
        if (E.dados.liberdade && Liberdade.registrarMes(E.dados, Liberdade.calcular(E.dados, E.res, E.hoje), E.hoje)) { salvarLocal(); agendarEnvio(); }
      } catch (e) { console.error(e); }
      try {                                                   // Virada: plano do mês congela sozinho (dia 7) e o mês anterior fecha
        const vr = Virada.aoAtualizar(E.dados, E.res, E.hoje, TelaVirada.agoraISO());
        if (vr.mudou) { if (vr.plano) Auto.log(E.dados, 'Plano do mês congelado'); if (vr.fechamento && vr.fechamento.mudou) Auto.log(E.dados, 'Fechamentos atualizados'); salvarLocal(); agendarEnvio(); }
        if (vr.fechamento && vr.fechamento.resumo) E.viradaResumo = vr.fechamento;
      } catch (e) { console.error(e); }
      try { E.proj = Projecao.calcular(E.dados, E.res); } catch (e) { console.error(e); E.proj = null; }
      // trocas de fase do Ritmo pela previsão ficam guardadas (bd_FaseProj da planilha)
      const fp = E.res.ritmo && E.res.ritmo.faseProjNovo;
      if (fp !== undefined && fp !== (E.dados.faseProj || '')) { E.dados.faseProj = fp; salvarLocal(); agendarEnvio(); }
    } catch (e) { console.error(e); E.res = null; avisoTxt = 'Erro no cálculo: ' + e.message; }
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
    E.supa.auth.onAuthStateChange((_ev, sess) => { const u = sess ? sess.user : null; if ((u && u.id) === (E.usuario && E.usuario.id)) { E.usuario = u; return; } E.usuario = u; render(); });
    if (E.usuario) await sincronizar(true);
    if (E.usuario && E.dados && E.dados.carteira && (!E.dados.carteira.cotEm || Date.now() - Date.parse(E.dados.carteira.cotEm) > 4 * 3600e3)) atualizarCotacoes(true);
  }
  // ---------- cotações (Edge Function "cotacoes") ----------
  async function atualizarCotacoes(auto) {
    if (!E.dados || !E.dados.carteira || (E.cot && E.cot.rodando)) return;
    if (!E.supa || !E.usuario) { if (!auto) { E.cot = { msg: 'Entre na sua conta (Config) para buscar cotações.' }; render(); } return; }
    const C = E.dados.carteira, cr = C.correlacao, hist = !cr || !cr.auto || cr.em.slice(0, 7) !== E.hoje.slice(0, 7) || (E.cot && E.cot.hist);
    E.cot = { rodando: true }; render();
    try {
      const body = Cotacoes.pedido(E.dados, E.hoje, { hist });
      // fetch direto (não o functions.invoke): mostra o status e o texto do Supabase quando falha
      const c = configSupa(), ses = (await E.supa.auth.getSession()).data.session;
      // endereço da função: "cotacoes"; se não existir (404), tenta "quick-endpoint" (função renomeada no painel mantém o endereço antigo)
      let resp, txt = '';
      const nomes = [...new Set([E.dados.funcCotacoes || 'cotacoes', 'cotacoes', 'quick-endpoint'])];
      // (o 404 do Supabase vem sem CORS: no navegador vira "Failed to fetch"; então erro de rede também passa para o próximo nome)
      const falhas = [];
      for (const nome of nomes) {
        resp = null;
        try {
          resp = await fetch(c.url.replace(/\/$/, '') + '/functions/v1/' + nome, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: c.key, Authorization: 'Bearer ' + (ses ? ses.access_token : c.key) }, body: JSON.stringify(body) });
        } catch (e) { falhas.push(nome + ': ' + e.message); continue; }
        txt = await resp.text();
        if (resp.status === 404) { falhas.push(nome + ': não existe'); resp = null; continue; }
        if (resp.ok) E.dados.funcCotacoes = nome;
        break;
      }
      if (!resp) throw new Error('nenhum endereço respondeu (' + falhas.join(' · ') + '). Abra no navegador ' + c.url + '/functions/v1/quick-endpoint e me diga o que aparece.');
      if (!resp.ok) throw new Error('HTTP ' + resp.status + ': ' + txt.slice(0, 200));
      let data = null; try { data = JSON.parse(txt); } catch (e) { throw new Error('resposta não é JSON: ' + txt.slice(0, 120)); }
      if (!data || data.erro) throw new Error((data && data.erro) || 'resposta vazia');
      const r = Cotacoes.aplicar(E.dados, data, E.hoje);
      Auto.log(E.dados, 'Cotações: ' + r.n + ' ativo(s)' + (r.corr ? ', correlação recalculada' : '') + (r.sem.length ? ', sem cotação: ' + r.sem.join(', ') : '') + (r.erros.length ? ', avisos: ' + r.erros.slice(0, 3).join('; ') : ''));
      salvarLocal(); recalcular(); agendarEnvio();
      E.cot = { msg: r.n + ' ativo(s) atualizado(s)' + (r.corr ? ', correlação recalculada' : '') + (r.sem.length ? '. Sem cotação: ' + r.sem.join(', ') : '') + (r.erros.length ? '. Avisos: ' + r.erros.slice(0, 3).join('; ') : '') };
    } catch (e) {
      console.error(e);
      Auto.log(E.dados, 'Cotações falharam: ' + e.message);
      E.cot = { msg: 'Não consegui buscar cotações: ' + e.message + (/HTTP 401|JWT|authorization/i.test(e.message) ? ' → desligue "Verify JWT" nas Settings da função cotacoes.' : /HTTP 404|not found/i.test(e.message) ? ' → a função "cotacoes" não existe com esse nome.' : '') };
    }
    render();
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
      if (!inicio && E.baseRemota && !E.pendente) {           // nada mudou na nuvem: não baixa o JSON
        const q = await E.supa.from('financas').select('atualizado_em').eq('user_id', E.usuario.id).maybeSingle();
        if (q.error) throw q.error;
        if (q.data && q.data.atualizado_em === E.baseRemota) { E.statusSync = 'salvo na nuvem'; renderSync(); return; }
      }
      const r = await baixarRemoto();
      const localT = E.dados && E.dados.atualizadoEm;
      if (!r) { if (E.dados && E.dados.gastos.length) await enviar(true); }
      else if (!localT || !E.dados.gastos.length || (r.dados.atualizadoEm || '') > localT) {
        if (E.pendente && !inicio && !confirm('Os dados na nuvem mudaram em outro aparelho. OK = usar os da nuvem (descarta a mudança deste aparelho). Cancelar = manter os deste aparelho.')) {
          await enviar(true);
        } else {
          E.dados = r.dados; E.baseRemota = r.atualizado_em; E.pendente = false; salvarLocal(); aplicarTema(); recalcular();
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
        // só a data (não o JSON inteiro): economiza tráfego do Supabase; baixa tudo só se mudou
        const q = await E.supa.from('financas').select('atualizado_em').eq('user_id', E.usuario.id).maybeSingle();
        if (q.error) throw q.error;
        const r = q.data && q.data.atualizado_em > E.baseRemota ? await baixarRemoto() : null;
        if (r && r.atualizado_em > E.baseRemota) {
          if (confirm('Os dados na nuvem mudaram em outro aparelho desde que você abriu. OK = usar os da nuvem (descarta a mudança deste aparelho). Cancelar = gravar os deste aparelho por cima.')) {
            E.dados = r.dados; E.baseRemota = r.atualizado_em; E.pendente = false; salvarLocal(); aplicarTema(); recalcular(); E.statusSync = 'salvo na nuvem'; render(); return;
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

  // ---------- tema (cores da aba Temas da planilha) ----------
  const PAPEIS = { fundo: '--bg', campo: '--card', texto: '--txt', suave: '--sub', linha: '--linha', borda_sutil: '--borda', destaque: '--acento',
    texto_botao: '--acento-txt', negativo: '--ruim', receita: '--bom', referencia: '--ref', grade: '--grade', burndown: '--burn', gasto: '--gasto',
    cab_fundo: '--cabf', cab_texto: '--cabt', listra: '--listra', entrada: '--entrada', naousado: '--naousado', caixinha: '--caixinha', assinatura: '--assin' };
  function temaAtual() {
    const temas = (E.dados && E.dados.temas) || {};
    let nome = ''; try { nome = localStorage.getItem(CHAVE_TEMA) || ''; } catch (e) { /* */ }
    if (!temas[nome]) nome = E.dados && temas[E.dados.tema] ? E.dados.tema : '';
    return { nome, t: temas[nome] || null };
  }
  function aplicarTema() {
    const { t } = temaAtual(), st = document.documentElement.style;
    Object.keys(PAPEIS).forEach((p) => { if (t && /^#[0-9a-f]{6}$/i.test(t[p] || '')) st.setProperty(PAPEIS[p], t[p]); else st.removeProperty(PAPEIS[p]); });
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = (t && t.destaque) || '#2F5D8A';
    document.documentElement.style.colorScheme = t && t.modo === 'escuro' ? 'dark' : 'light';
  }

  // ---------- ícones ----------
  const IC = {
    mais: '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M7 2v10M2 7h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    painel: '<svg viewBox="0 0 14 14" aria-hidden="true"><rect x="1.5" y="1.5" width="4.5" height="4.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.3"/><rect x="8" y="1.5" width="4.5" height="4.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.3"/><rect x="1.5" y="8" width="11" height="4.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>',
    cartao: '<svg viewBox="0 0 14 14" aria-hidden="true"><rect x="1.5" y="3" width="11" height="8" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M1.5 6h11" stroke="currentColor" stroke-width="1.3"/></svg>',
    lista: '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 3.5h10M2 7h10M2 10.5h10" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
    mensal: '<svg viewBox="0 0 14 14" aria-hidden="true"><rect x="1.5" y="2.5" width="11" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M1.5 5.5h11M5 2.5V1M9 2.5V1" stroke="currentColor" stroke-width="1.3"/></svg>',
    cx: '<svg viewBox="0 0 14 14" aria-hidden="true"><ellipse cx="7" cy="8.2" rx="5" ry="4" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M5 2.2h4M7 5.2v3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
    menu: '<svg viewBox="0 0 14 14" aria-hidden="true"><circle cx="3" cy="7" r="1.2" fill="currentColor"/><circle cx="7" cy="7" r="1.2" fill="currentColor"/><circle cx="11" cy="7" r="1.2" fill="currentColor"/></svg>',
    saude: '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M7 12.2S1.8 9 1.8 5.4A2.7 2.7 0 0 1 7 4.2a2.7 2.7 0 0 1 5.2 1.2C12.2 9 7 12.2 7 12.2z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
    lib: '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M1.5 11.5L5 7.5l2.5 2L12.5 3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 3h3.5v3.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
    config: '<svg viewBox="0 0 14 14" aria-hidden="true"><circle cx="7" cy="7" r="2" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M7 1.5v2M7 10.5v2M1.5 7h2M10.5 7h2M3.1 3.1l1.4 1.4M9.5 9.5l1.4 1.4M3.1 10.9l1.4-1.4M9.5 4.5l1.4-1.4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>',
  };
  const ABAS = [['painel', 'painel', 'Painel'], ['cartoes', 'cartao', 'Cartões'], ['lancamentos', 'lista', 'Lançamentos'], ['mensal', 'mensal', 'Mensal'], ['caixinhas', 'cx', 'Caixas'], ['config', 'config', 'Config'], ['mais', 'menu', 'Mais']];


  // ---------- render ----------
  function render() {
    const root = $('#app');
    if (!E.mes) E.mes = E.hoje.slice(0, 7);
    let corpo = '';
    if (E.dados && E.dados.gastos.length && !E.dados.temas && E.aba !== 'config') corpo += '<div class="msg" data-ir="config">Dados importados por uma versão anterior: importe o Gastos.xlsm de novo (Config) para trazer cartões, modelo do Ritmo, custo de vida e tema.</div>';
    if (E.versaoNova) corpo += `<div class="msg" data-atualizarapp="1" style="cursor:pointer">Versão nova do app disponível (${esc(E.versaoNova)}). <b>Toque para atualizar.</b></div>`;
    if (avisoTxt) corpo += `<div class="msg" id="fecharAviso">${esc(avisoTxt)} <small>(toque para fechar)</small></div>`;
    if (!E.res && E.aba !== 'config') {
      corpo += `<div class="vazio painel"><p>Sem dados ainda.</p><p>Importe o Gastos.xlsm em Configurações${E.supa ? ' ou entre na sua conta para baixar da nuvem' : ''}.</p>
        <button class="btn pri" data-ir="config">Ir para Configurações</button></div>`;
    } else if (E.aba === 'painel') corpo += telaPainel();
    else if (E.aba === 'cartoes') corpo += telaCartoes();
    else if (E.aba === 'lancamentos') corpo += telaLancamentos();
    else if (E.aba === 'mensal') corpo += telaMensal();
    else if (E.aba === 'config') corpo += telaConfig();
    else if (E.aba === 'virada') corpo += TelaVirada.tela(ctxVirada());
    else if (E.aba === 'caixinhas') corpo += TelaCaixinhas.tela(ctxVirada());
    else if (E.aba === 'saude') corpo += TelaSaude.tela(ctxVirada());
    else if (E.aba === 'liberdade') corpo += TelaLiberdade.tela(ctxVirada());
    else if (E.aba === 'carteira') corpo += TelaAnalises.carteira(ctxVirada());
    else if (E.aba === 'calor') corpo += TelaAnalises.calor(ctxVirada());
    else if (E.aba === 'fluxo') corpo += TelaAnalises.fluxo(ctxVirada());
    else if (E.aba === 'estrat') corpo += TelaEstrat.tela(ctxVirada());
    else if (E.aba === 'prev') corpo += TelaPrevisao.tela(ctxVirada());
    else if (E.aba === 'proj') corpo += TelaProjecao.tela(ctxVirada());
    else if (E.aba === 'acertos') corpo += TelaAcertos.tela(ctxVirada());
    else if (E.aba === 'desejos') corpo += TelaDesejos.tela(ctxVirada());
    else if (E.aba === 'aporte') corpo += TelaAporte.tela(ctxVirada());
    else if (E.aba === 'plano') corpo += TelaPlano.tela(ctxVirada());
    else if (E.aba === 'inicio') corpo += TelaInicio.tela(ctxVirada());
    else if (E.aba === 'corr') corpo += TelaCorrelacao.tela(ctxVirada());
    else if (E.aba === 'planej') corpo += TelaPlanejados.tela(ctxVirada());
    else if (E.aba === 'cv') corpo += TelaCV.tela(ctxVirada());
    else if (E.aba === 'mais') corpo += telaMais();
    const comMes = E.aba === 'painel' || E.aba === 'lancamentos' || E.aba === 'fluxo';
    root.innerHTML = `<header class="topo"><h1>Minhas finanças</h1>${comMes ? seletorMes() : ''}</header>
      <div class="cons">${lateral()}<div class="principal">${corpo}
      <div class="sync" id="sync" style="text-align:center;margin-top:16px">${esc(E.statusSync)}${E.res ? ' · hoje ' + dataBR(E.hoje) : ''}</div></div></div>`;
    const abaNav = ['saude', 'liberdade', 'virada', 'corr', 'planej', 'inicio', 'carteira', 'calor', 'fluxo'].includes(E.aba) ? 'mais' : E.aba;     // telas do menu "Mais" acendem a aba Mais
    $('#abas').innerHTML = ABAS.map(([k, i, t]) => `<button data-ir="${k}" class="${abaNav === k ? 'ativo' : ''}">${IC[i]}${t}</button>`).join('');
    $('#fab').style.display = (E.res || E.aba === 'lancamentos') && E.aba !== 'cartoes' ? '' : 'none';
    if (E.aba === 'painel' && E.res) desenharRitmo();
  }
  function renderSync() { const s = $('#sync'); if (s) s.textContent = E.statusSync + (E.res ? ' · hoje ' + dataBR(E.hoje) : ''); }
  function seletorMes() {
    return `<div class="seletor"><button data-mes="-1" aria-label="Mês anterior">‹</button><span data-mes="0">${nomeMes(E.mes)}</span><button data-mes="1" aria-label="Próximo mês">›</button></div>`;
  }
  // Barra lateral (computador): Ano, Mês em pílulas e os botões, como na planilha
  function lateral() {
    const ano = E.mes.slice(0, 4), mh = E.hoje.slice(0, 7);
    const comDados = new Set(E.res ? E.res.painel.map((l) => l.mes) : []);
    const ordem = [1, 7, 2, 8, 3, 9, 4, 10, 5, 11, 6, 12];
    const meses = ordem.map((m) => {
      const k = ano + '-' + String(m).padStart(2, '0');
      return `<button data-irmes="${k}" class="${k === E.mes ? 'ativo' : ''}${k === mh ? ' hoje' : ''}${comDados.has(k) ? '' : ' vazio'}">${MESES[m - 1].slice(0, 3)}</button>`;
    }).join('');
    const bt = (k, ic, t) => `<button class="lat-bt${E.aba === k ? ' ativo' : ''}" data-ir="${k}">${IC[ic]}${t}</button>`;
    return `<aside class="lateral">
      <div class="lat-bloco"><div class="rot">ANO</div><div class="ano"><button data-ano="-1" aria-label="Ano anterior">‹</button>${ano}<button data-ano="1" aria-label="Próximo ano">›</button></div></div>
      <div class="lat-bloco"><div class="rot">MÊS</div><div class="meses">${meses}</div></div>
      <button class="lat-bt pri" id="btNovoGasto">${IC.mais}Novo gasto</button>
      ${bt('painel', 'painel', 'Consolidado')}${bt('cartoes', 'cartao', 'Cartões e conta')}${bt('lancamentos', 'lista', 'Lançamentos')}${bt('mensal', 'mensal', 'Painel mensal')}${bt('caixinhas', 'cx', 'Caixinhas')}${bt('saude', 'saude', 'Saúde')}${bt('liberdade', 'lib', 'Liberdade')}${bt('carteira', 'cartao', 'Carteira')}${bt('calor', 'painel', 'Mapa de calor')}${bt('fluxo', 'mensal', 'Fluxo')}${bt('estrat', 'lista', 'Estratificação')}${bt('prev', 'mensal', 'Previsão do mês')}${bt('proj', 'mensal', 'Projeção 12 meses')}${bt('acertos', 'lista', 'Acertos e outras entradas')}${bt('desejos', 'lista', 'Desejos')}${bt('aporte', 'cartao', 'Aporte da Carteira')}${bt('plano', 'painel', 'Plano do mês')}${bt('inicio', 'painel', 'Início')}${bt('planej', 'lista', 'Planejados')}${bt('corr', 'painel', 'Correlação')}${bt('cv', 'lista', 'Custo de vida')}${bt('virada', 'lista', 'Virada do mês')}${bt('config', 'config', 'Configurar')}
    </aside>`;
  }

  // Menu "Mais" (celular): telas que não cabem na barra de baixo
  function telaMais() {
    const it = (k, ic, t, d) => `<button class="mais-it" data-ir="${k}">${IC[ic]}<span><b>${t}</b><small>${d}</small></span></button>`;
    return `<div class="mais"><h1 class="sl-t">Mais</h1>${it('inicio', 'painel', 'Início e pendências', 'o que pede ação e o número de cada área')}${it('corr', 'painel', 'Correlação da carteira', 'volatilidade e correlação (retrato da planilha)')}${it('planej', 'lista', 'Planejados', 'mapa do ano, valor por mês e copiar ano')}${it('cv', 'lista', 'Custo de vida', 'meses, assinaturas e caixinhas essenciais')}${it('plano', 'painel', 'Plano do mês', 'Essencial, Escolha e Sobra planejada; congelar')}${it('aporte', 'cartao', 'Aporte da Carteira', 'calcular aporte, aportar, remessas ao exterior')}${it('desejos', 'lista', 'Desejos', 'espera por faixa de preço, cabe no mês, horas de trabalho')}${it('acertos', 'lista', 'Acertos e outras entradas', 'quem me deve, eu devo, entradas avulsas')}${it('proj', 'mensal', 'Projeção 12 meses', 'sobra mensal e acumulada, faixa P10–P90, chance de déficit')}${it('prev', 'mensal', 'Previsão do mês', 'fim do mês dia a dia, faixa P10–P90')}${it('saude', 'saude', 'Saúde financeira', 'reserva, parcelas x renda, carteira x CDI, poupança')}${it('liberdade', 'lib', 'Liberdade financeira', 'meta, marcos, premissas e projeção')}${it('carteira', 'cartao', 'Carteira', 'alocação por classe, ativos, compras e retorno')}${it('calor', 'painel', 'Mapa de calor', 'em que dias do mês o dinheiro sai')}${it('fluxo', 'mensal', 'Fluxo do dinheiro', 'de onde veio e para onde foi no mês')}${it('estrat', 'lista', 'Estratificação', 'grupos, Pareto, carro e regras de grupos')}${it('virada', 'lista', 'Virada do mês', 'fechamento e plano do mês')}</div>`;
  }

  // ---------- Consolidado ----------
  function ctxVirada() { return { abrirPlanejado, E, $, esc, brl, pct, MESES, nomeMes, mesCurto, dataBR, mudou, render }; }
  function telaPainel() {
    const R = E.res, mes = E.mes, mesHoje = E.hoje.slice(0, 7), nomeM = MESES[+mes.slice(5) - 1];
    const lp = R.painel.find((x) => x.mes === mes);
    const orc = R.orcamento(mes), tx = R.taxa(mes), rm = R.resumoMes(mes), cv = R.custoVida();
    let h = TelaVirada.resumoBanner(ctxVirada()) + '<div class="kpis">';
    // GASTO DO MÊS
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
    h += kpi('Gasto do mês', brl(orc.total), det, lp && lp.renda > 0 && orc.total > lp.renda + 0.5, mes === mesHoje ? 'naconta' : '', 'Clique: o que forma o "na conta"');
    // CUSTO DE VIDA
    h += kpi('Custo de vida (' + cv.meses + 'm)', cv.meses ? brl(cv.vida) : '—', cv.meses ? 'mínimo ' + brl(cv.minimo) + '<br>básico ' + brl(cv.basico) : 'sem meses fechados', false, 'custovida', 'Clique: de onde vem');
    // TAXA DE INVESTIMENTO
    h += kpi('Taxa de investimento', pct(tx.mes), 'média ' + tx.meses + 'm: ' + pct(tx.media) + ' · meta 25%' + (mes >= mesHoje && rm.investidoPrevisto >= 0.5 ? '<br>falta aportar ' + brl(rm.investidoPrevisto) : ''), tx.mes !== null && tx.mes < 0.25);
    // RITMO
    const rt = R.ritmo.meses[mes];
    if (mes === mesHoje && R.ritmo.cartao) {
      const c = R.ritmo.cartao;
      const val = c.ritmoMeta < 0 ? 'Estourou ' + brl2(c.estourou) : brl2(c.ritmoFase >= 0 ? c.ritmoFase : c.ritmoMeta) + '/dia';
      let d2 = Math.abs(c.folga) < 0.5 ? 'Na linha hoje' : c.folga > 0 ? 'Folga hoje ' + brl(c.folga) : 'Acima da linha ' + brl(-c.folga);
      if (c.fase < c.nFases - 1) d2 += ' · ' + (c.tipoFase === 'M' ? 'Meta' : 'Sustentável') + ' ' + brl(c.marcoFase) + ' · Meta: ' + brl(Math.max(0, c.ritmoMeta)) + '/dia';
      else if (c.fase > 0) d2 += c.gasto > c.sustAnterior ? ' · Sustentável: passou ' + brl(c.gasto - c.sustAnterior) : ' · Sustentável: restam ' + brl(c.sustAnterior - c.gasto);
      if (c.arrasto > 0) d2 += ' · arrasto ' + brl(c.arrasto);
      const cls = c.ritmoMeta < 0 ? 'ruim' : c.fase > 0 ? (c.tipoFase === 'M' ? 'ruim' : 'aviso') : '';
      h += `<div class="kpi"><div class="rot">${nomeM} · ritmo</div><div class="val ${cls}">${val}</div><div class="det">${d2}</div></div>`;
    } else if (rt) {
      const fim = rt.real[rt.dias], linha = rt.linhaFase[rt.dias];
      h += kpi(nomeM + ' · ritmo', brl(fim), (Math.abs(linha - rt.meta) >= 0.5 ? 'linha da fase ' + brl(linha) + ' · ' : '') + 'meta ' + brl(rt.meta) + (fim <= linha ? ' · ficou ' + brl(linha - fim) + ' abaixo' : ' · passou ' + brl(fim - linha)), fim > rt.meta + 0.5);
    } else h += kpi(nomeM + ' · ritmo', '—', 'mês futuro: veja a cascata');
    // CONSUMO DO MÊS
    const porVir = rm.consumoAgendado + rm.consumoPrevisto;
    let dc = '';
    const fimC = mes === mesHoje && R.ritmo.cartao && R.ritmo.cartao.fim;
    if (fimC) {
      dc = 'fim do mês ≈ ' + brl(fimC.p50) + ' (' + nf0.format(Math.round(fimC.p10)) + '–' + nf0.format(Math.round(fimC.p90)) + ')';
      if (fimC.chance !== null && fimC.chance !== undefined) dc += '<br>' + pct(fimC.chance) + ' de estourar';
    } else if (rt) {
      const dias = rt.corrente ? +E.hoje.slice(8, 10) : rt.dias;
      let maiorD = 0, maiorV = 0;
      for (let d = 1; d <= dias; d++) { const v = rt.real[d] - rt.real[d - 1]; if (v > maiorV) { maiorV = v; maiorD = d; } }
      dc = 'média ' + brl(rm.consumoReal / Math.max(1, dias)) + '/dia' + (maiorV > 0 ? ' · maior dia ' + String(maiorD).padStart(2, '0') + '/' + mes.slice(5) + ' ' + brl(maiorV) : '');
    } else dc = 'sem consumo lançado';
    if (porVir >= 0.005) dc += (fimC && fimC.chance !== null ? ' · ' : (dc ? ' · ' : '')) + '+' + brl(porVir) + ' por vir';
    h += kpi('Consumo de ' + nomeM, brl(rm.consumoReal), dc, false, 'ritmo', 'Clique: lançamentos de consumo');
    // CARTÕES
    const S = R.cartoes;
    if (S) {
      const partes = S.cartoes.map((c) => { const e = Cartoes.esperadoApp(S, c); return Math.abs(e) >= 0.005 ? c + ' no app ' + brl2(e) : ''; }).filter(Boolean);
      const ab = S.cartoes.reduce((s, c) => s + Cartoes.resumo(S, c).aberto, 0);
      const fat = S.cartoes.reduce((s, c) => s + Cartoes.resumo(S, c).fatura, 0);
      h += kpi('Cartões · em aberto', brl(ab), (ab >= 0.005 ? 'falta pagar' : 'nada em aberto ✓') + ' · fatura de ' + MESES[+mesHoje.slice(5) - 1].slice(0, 3) + ' ' + brl(fat) + (partes.length ? '<br>' + partes.join(' · ') : ''), ab >= 0.005, 'cartoes', 'Clique: pagar e conferir');
    } else if (lp) h += kpi('Fatura esperada', brl(lp.faturaEsperada), 'BTG ' + brl(lp.cartaoBTG) + ' · Nubank ' + brl(lp.cartaoNubank), false, 'cartoes');
    h += cartaoProjecao();
    h += '</div>';

    // meio: Ritmo (ou Cascata do mês futuro) + Orçamento | área da direita
    h += '<div class="meio"><div>';
    if (rt) {
      const diaFim = rt.corrente ? +E.hoje.slice(8, 10) : rt.dias;
      const real = rt.real[diaFim], marco = rt.linhaFase[rt.dias];
      let pil = '';
      const fimP = rt.corrente ? (rt.faixa ? rt.faixa.fim : rt.projecao ? rt.projecao[rt.dias] : null) : real;
      if (fimP !== null && fimP !== undefined) {
        const desv = Math.round(fimP - marco);
        if (desv !== 0) pil = `<div class="pil ${desv > 0 ? 'ruim' : 'bom'}"><b>${rt.corrente ? '' : 'fechou '}${desv > 0 ? '+' : '−'}${brl(Math.abs(desv)).replace('−', '')}</b>${desv > 0 ? 'acima' : 'abaixo'} da linha${rt.corrente ? ' no fim do mês' : ''}${marco > 0 ? ' · ' + pct(Math.abs(desv) / marco) : ''}</div>`;
      }
      const pm = diaFim / rt.dias, pg = marco > 0 ? real / marco : 0;
      h += `<div class="painel"><div class="cab"><div><h2>Ritmo de ${nomeM}</h2><div class="sub">consumo do dia a dia, acumulado · ${rt.corrente ? 'dia ' + diaFim + ' de ' + rt.dias : 'mês fechado'}</div></div>${pil}</div>
        <div class="legenda" id="legRitmo"></div><div id="grafRitmo"></div>
        ${rt.corrente ? `<div class="progs"><div class="prog"><span>${pct(pm)} · ${diaFim} de ${rt.dias} dias</span><div class="tr"><div style="width:${Math.min(100, pm * 100)}%"></div></div></div>
        <div class="prog${pg - pm > 0.05 ? ' ruim' : ''}"><span>gasto ${pct(pg)} · ${brl(real)} de ${brl(marco)}</span><div class="tr"><div style="width:${Math.min(100, pg * 100)}%"></div></div></div></div>` : ''}</div>`;
    } else if (lp) h += painelCascata(lp, nomeM);
    h += `<div class="painel"><div class="cab"><div><h2>Orçamento</h2><div class="sub">${textoPlano(orc)}</div></div></div>${tendenciaOrcamento()}${tabelaOrcamento(orc)}</div>`;
    h += '</div><div>' + areaDireita(mes, lp, rm, orc) + '</div></div>';
    if (R.avisos.length) h += `<div class="msg">${R.avisos.map(esc).join('<br>')}</div>`;
    return h;
  }
  function kpi(rot, val, det, alerta, acao, dica) {
    return `<div class="kpi${acao ? ' clicavel' : ''}"${acao ? ` data-acao="${acao}"` : ''}${dica ? ` title="${esc(dica)}"` : ''}><div class="rot">${esc(rot)}</div><div class="val${alerta ? ' ruim' : ''}">${val}</div><div class="det">${det || ''}</div></div>`;
  }
  // Tendência do orçamento (ModuloOrcamentoPainel): últimos 6 meses até o mês escolhido + 3 cartões; tocar num mês ou cartão mostra o detalhe
  function tendenciaOrcamento() {
    if (typeof Tendencia === 'undefined' || !E.res.painel.length) return '';
    try { return Tendencia.html(Tendencia.calcular(E.dados, E.res, E.hoje, E.mes), E.tendSel); } catch (e) { return ''; }
  }
  function textoPlano(o) {
    if (!o.congelado) return 'Sem plano congelado neste mês · gasto ' + brl(o.total);
    const fora = o.linhas.filter((l) => l.plano && l.gastei > l.plano + 0.5).map((l) => l.linha);
    return 'Plano do mês: gasto ' + nf0.format(Math.round(o.total)) + ' de ' + nf0.format(Math.round(o.totalPlano)) + ' (' + pct(o.total / o.totalPlano) + ') · ' + (fora.length ? 'passou: ' + fora.join(', ') : 'tudo dentro');
  }
  function tabelaOrcamento(o) {
    let h = '<div class="rolar" style="margin-top:8px"><table><thead><tr><th>Linha</th><th>Plano %</th><th>Devo gastar</th><th>Gastei</th><th>Utilizado</th><th>% da renda</th></tr></thead><tbody>';
    o.linhas.forEach((l) => {
      const u = l.plano ? l.gastei / l.plano : null;
      h += `<tr><td>${l.linha}</td><td>${l.pct !== null ? nf1.format(l.pct) + '%' : '—'}</td><td>${l.plano !== null ? brl(l.plano) : '—'}</td><td>${brl(l.gastei)}</td>
        <td>${u !== null ? `<div style="display:flex;gap:6px;align-items:center;justify-content:flex-end"><div class="barra" style="flex:1"><div class="${u > 1.005 ? 'passou' : ''}" style="width:${Math.min(100, u * 100)}%"></div></div>${pct(u)}</div>` : '—'}</td><td>${pct(l.pctRenda)}</td></tr>`;
    });
    if (o.pendente) h += `<tr><td>Pendente</td><td>—</td><td>—</td><td>${brl(o.pendente)}</td><td></td><td></td></tr>`;
    h += `<tr class="total"><td>Total</td><td></td><td>${o.totalPlano ? brl(o.totalPlano) : '—'}</td><td>${brl(o.total)}</td><td>${o.totalPlano ? pct(o.total / o.totalPlano) : ''}</td><td>${pct(o.rendaPainel ? o.total / o.rendaPainel : null)}</td></tr></tbody></table></div>`;
    h += `<div class="det" style="margin-top:6px">Renda: ${brl(o.rendaPainel)}${o.sobraPlanejada ? ' · sobra planejada ' + brl(o.sobraPlanejada) : ''}${o.pagoPorCaixinha >= 0.5 ? ' · pago pelas caixinhas: ' + brl(o.pagoPorCaixinha) : ''}</div>`;
    return h;
  }
  // Mês futuro: a cascata no lugar do Ritmo
  function painelCascata(lp, nomeM) {
    const itens = [['Renda', lp.renda, 1], ['Separado (fixos, investir, caixinhas)', -lp.separado, 0], ['Saldo anterior', lp.saldoAnterior, 0], ['Ajuste', lp.ajuste || 0, 0],
      ['= Disponível', lp.disponivel, 2], ['Consumo', -lp.consumo, 0], ['Arrasto', -(lp.arrasto || 0), 0], ['= Sobra', lp.sobra, 2]].filter((x) => x[2] || Math.abs(x[1]) >= 0.5);
    const max = Math.max(...itens.map((x) => Math.abs(x[1])), 1);
    return `<div class="painel"><h2>Cascata de ${nomeM}</h2><div class="sub">mês futuro: o que já está lançado e previsto</div><div class="barras" style="margin-top:8px">${itens.map(([n, v, t]) =>
      `<div class="b"><span${t ? ' style="font-weight:700"' : ''}>${n}</span><div class="tr"><div style="width:${Math.abs(v) / max * 100}%;background:${v < 0 ? 'var(--gasto)' : t === 2 ? 'var(--acento)' : 'var(--bom)'}"></div></div><span class="${v < 0 && t === 2 ? 'ruim' : ''}">${brl(v)}</span></div>`).join('')}</div></div>`;
  }
  // Área da direita com seletor (Na conta | Grupos | Renda | Parcelas | Plano)
  function areaDireita(mes, lp, rm, orc) {
    const R = E.res, mesHoje = E.hoje.slice(0, 7);
    const ops = [['naconta', 'Na conta'], ['grupos', 'Grupos'], ['renda', 'Renda'], ['parcelas', 'Parcelas'], ['plano', 'Plano futuro'], ['calor', 'Calor'], ['fluxo', 'Fluxo'], ['carteira', 'Carteira'], ['saude', 'Saúde'], ['pareto', 'Pareto'], ['notas', 'Notas']];
    if (!ops.some((o) => o[0] === E.dir)) E.dir = 'grupos';
    let h = `<div class="painel"><div class="seg-dir">${ops.map(([k, t]) => `<button data-dir="${k}" class="${E.dir === k ? 'ativo' : ''}">${t}</button>`).join('')}</div>`;
    if (E.dir === 'naconta') {
      const nc = mes === mesHoje ? R.naConta() : null;
      if (!nc) h += '<p class="det">Só do mês atual.</p>';
      else {
        let acc = nc.livre;
        h += `<h2>Na conta hoje ≈ ${brl(nc.conta)}</h2><div class="decomp" style="margin-top:8px"><div><span>livre do mês</span><span>${brl(nc.livre)}</span></div>`;
        nc.partes.forEach(([n, v]) => { if (Math.abs(v) < 0.5) return; acc += v; h += `<div><span>${v > 0 ? '+' : '−'} ${esc(n)} ${brl(Math.abs(v))}</span><span>${brl(acc)}</span></div>`; });
        h += `<div class="total"><span>= na conta</span><span>${brl(nc.conta)}</span></div></div><p class="det">Confira com o banco em <a href="#" data-ir="cartoes">Cartões e conta</a>.</p>`;
      }
    } else if (E.dir === 'notas') {
      const t = (E.dados.notasMes || {})[mes] || '';
      h += `<h2>Notas de ${MESES[+mes.slice(5) - 1]}</h2><textarea class="campo" data-nota="${mes}" rows="8" style="width:100%" placeholder="O que aconteceu ou o que planejou neste mês…">${esc(t)}</textarea><p class="det">Salva ao sair do campo.</p>`;
    } else if (E.dir === 'pareto') {
      // MontarPareto: consumo do mês por grupo (Distribuição pelo mês de impacto), sem parcelas e sem pago por caixinha; 10 barras (a 10ª = Outros)
      const GR = Virada.criarGrupos(E.dados), pg = {};
      R.distribuicao.forEach((x) => { if (x.mes !== mes || x.tipo !== 'Consumo' || Motor.ehParcela(x.desc)) return; const b = R.base.g[x.origem] || {}; if (b.pagoCx) return; const g = String(GR.grupoDe(b.desc || x.desc, b.obs) || '').trim() || 'Sem grupo'; pg[g] = (pg[g] || 0) + x.valor; });
      let L = Object.keys(pg).filter((k) => pg[k] > 0.005).map((k) => [k, pg[k]]).sort((a, b) => b[1] - a[1]);
      if (L.length > 10) L = L.slice(0, 9).concat([['Outros', L.slice(9).reduce((s, x) => s + x[1], 0)]]);
      const tot = L.reduce((s, x) => s + x[1], 0), mx = Math.max(1, ...L.map((x) => x[1])); let ac = 0;
      h += `<h2>Pareto do consumo · ${MESES[+mes.slice(5) - 1]}</h2><div class="det">sem parcelas e sem pago por caixinha · linha = acumulado (80% marcado)</div>` + (L.length ? '<table>' + L.map(([k, v]) => { ac += v; const p = ac / tot; return `<tr><td>${esc(k)}</td><td>${brl(v)}</td><td style="min-width:90px"><div style="height:8px;background:var(--acento);width:${(100 * v / mx).toFixed(1)}%"></div></td><td class="${p <= 0.8 + 1e-9 ? '' : 'det'}">${pct(p)}</td></tr>`; }).join('') + '</table>' : '<p class="det">Sem consumo lançado neste período.</p>');
    } else if (E.dir === 'grupos') {
      const g = rm.porNatureza, ks = Object.keys(g).filter((k) => Math.abs(g[k]) >= 0.5).sort((a, b) => g[b] - g[a]);
      const max = Math.max(...ks.map((k) => Math.abs(g[k])), 1), tot = ks.reduce((s, k) => s + g[k], 0);
      h += `<h2>Gasto por grupo · ${MESES[+mes.slice(5) - 1]}</h2><div class="barras" style="margin-top:8px">${ks.map((k) => `<div class="b"><span>${esc(k)}</span><div class="tr"><div style="width:${Math.abs(g[k]) / max * 100}%"></div></div><span>${brl(g[k])}</span></div>`).join('') || '<p class="det">Nada lançado.</p>'}</div>
        <div class="det" style="margin-top:6px">total ${brl(tot)}${lp && lp.renda ? ' · ' + pct(tot / lp.renda) + ' da renda' : ''}</div>`;
    } else if (E.dir === 'renda') {
      const ult = R.painel.filter((l) => l.mes <= mesHoje).slice(-12);
      const lin = ult.map((l) => ({ mes: l.mes, renda: l.renda, gasto: R.orcamento(l.mes).total }));
      const max = Math.max(...lin.map((x) => Math.max(x.renda, x.gasto)), 1);
      h += `<h2>Renda × gasto (12 meses)</h2><div class="legenda"><span><i style="display:inline-block;width:12px;height:8px;background:var(--bom)"></i>renda</span><span><i style="display:inline-block;width:12px;height:8px;background:var(--gasto)"></i>gasto</span></div>
        <div class="barras">${lin.map((x) => `<div class="b" style="grid-template-columns:52px 1fr auto"><span>${mesCurto(x.mes)}</span><div style="display:grid;gap:2px"><div class="tr" style="height:6px"><div style="width:${x.renda / max * 100}%;background:var(--bom)"></div></div><div class="tr" style="height:6px"><div style="width:${x.gasto / max * 100}%;background:var(--gasto)"></div></div></div><span class="${x.gasto > x.renda ? 'ruim' : ''}">${brl(x.renda - x.gasto)}</span></div>`).join('')}</div>`;
    } else if (E.dir === 'parcelas') {
      const ps = R.cartoes ? Cartoes.parcelas(R.cartoes) : [];
      const tot = ps.reduce((s, p) => s + p.restante, 0);
      h += `<h2>Parcelas em andamento</h2><div class="sub">falta ${brl(tot)} depois deste mês</div><div class="rolar" style="margin-top:8px"><table><thead><tr><th>Compra</th><th>Parcela</th><th>Valor</th><th>Faltam</th><th>Até</th></tr></thead><tbody>
        ${ps.map((p) => `<tr><td>${esc(p.nome)}</td><td>${p.atual}</td><td>${brl(p.valor)}</td><td>${p.faltam || 'última'}</td><td>${mesCurto(p.fim.slice(0, 7))}</td></tr>`).join('') || '<tr><td colspan="5">Nenhuma.</td></tr>'}</tbody></table></div>`;
    } else if (E.dir === 'calor') {
      h += TelaAnalises.resumoCalor(ctxVirada());
    } else if (E.dir === 'fluxo') {
      h += TelaAnalises.resumoFluxo(ctxVirada());
    } else if (E.dir === 'carteira') {
      h += TelaAnalises.resumoCarteira(ctxVirada());
    } else if (E.dir === 'saude') {
      h += TelaSaude.resumoConsolidado(ctxVirada());
    } else if (E.dir === 'plano') {
      h += '<h2>Plano futuro (ainda não lançado)</h2><div class="rolar" style="margin-top:8px"><table><thead><tr><th>Mês</th><th>Investir</th><th>Caixinhas</th></tr></thead><tbody>';
      Object.keys(R.plano).sort().forEach((k) => { const p = R.plano[k]; h += `<tr><td>${mesCurto(k)}</td><td>${brl(p.inv)}</td><td title="${esc(p.cxLista.map((c) => c.nome + ' ' + brl(c.valor)).join(', '))}">${brl(p.cx)}</td></tr>`; });
      h += '</tbody></table></div>';
    }
    return h + '</div>';
  }
  // Gráfico do Ritmo: Real, linha da fase, Projeção e a faixa P10–P90 do fim do mês
  function desenharRitmo() {
    const alvo = $('#grafRitmo'); if (!alvo) return;
    const m = E.res.ritmo.meses[E.mes]; if (!m) return;
    const W = Math.max(320, Math.min(900, alvo.clientWidth || 640)), H = Math.round(Math.min(280, Math.max(190, W * 0.38)));
    const L = 8, Rr = W < 480 ? 86 : 124, T = 12, B = 22;
    const n = m.dias, diaFim = m.corrente ? +E.hoje.slice(8, 10) : n;
    const proj = m.corrente && m.projecao ? m.projecao : null, fx = m.corrente ? m.faixa : null;
    const marco = m.linhaFase[n];
    let max = Math.max(marco, m.real[diaFim], proj ? proj[n] : 0, fx ? fx.p90 : 0, 1) * 1.1;
    const x = (d) => L + (W - L - Rr) * (d / n), y = (v) => T + (H - T - B) * (1 - v / max);
    const pts = (f, a, b) => { let s = ''; for (let d = a; d <= b; d++) s += (s ? ' L' : 'M') + x(d).toFixed(1) + ',' + y(f(d)).toFixed(1); return s; };
    let g = '';
    [0.33, 0.66].forEach((p) => { g += `<path d="M${L} ${y(max * p / 1.1).toFixed(1)} H${W - Rr}" stroke="var(--grade)" stroke-width="1" opacity=".6"/>`; });
    g += `<path d="M${L} ${y(0)} H${W - Rr}" stroke="var(--grade)"/>`;
    [1, 8, 16, 23, n].forEach((d) => { g += `<text x="${x(d).toFixed(1)}" y="${H - 6}" text-anchor="${d === 1 ? 'start' : 'middle'}" font-size="10.5">${d}</text>`; });
    // área e linhas
    g += `<path d="M${x(0)},${y(0)} ${pts((d) => m.real[d], 1, diaFim).replace('M', 'L')} L${x(diaFim)},${y(0)} Z" fill="var(--burn)" fill-opacity=".10"/>`;
    g += `<path d="M${x(0)},${y(0)} ${pts((d) => m.linhaFase[d], 1, n).replace('M', 'L')}" fill="none" stroke="var(--ref)" stroke-width="1.5" stroke-dasharray="6 4"/>`;
    g += `<path d="M${x(0)},${y(0)} ${pts((d) => m.real[d], 1, diaFim).replace('M', 'L')}" fill="none" stroke="var(--burn)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
    if (proj) g += `<path d="${pts((d) => proj[d], diaFim, n)}" fill="none" stroke="var(--burn)" stroke-width="2.5" stroke-dasharray="2 4" stroke-linecap="round"/>`;
    const lado = W - Rr + 10;
    if (fx) {
      g += `<path d="M${x(n) + 7} ${y(fx.p90).toFixed(1)} h5 V${y(fx.p10).toFixed(1)} h-5" stroke="var(--burn)" stroke-width="1.5" fill="none" opacity=".75"/>`;
    }
    // pontos e rótulos
    g += `<circle cx="${x(n)}" cy="${y(marco)}" r="3.5" fill="var(--ref)"/>`;
    const rotsDir = [];
    rotsDir.push({ v: marco, t: (m.tipos[m.faseFim] === 'M' ? 'meta ' : 'linha ') + brl(marco), cor: 'var(--sub)' });
    if (proj) {
      const pf = fx ? fx.fim : proj[n];
      g += `<circle cx="${x(n)}" cy="${y(pf)}" r="3.5" fill="var(--burn)"/>`;
      rotsDir.push({ v: pf, t: '~' + brl(pf), cor: 'var(--txt)', b: true });
      if (fx) rotsDir.push({ v: (fx.p10 + fx.p90) / 2, t: nf0.format(Math.round(fx.p10)) + '–' + nf0.format(Math.round(fx.p90)), cor: 'var(--sub)', fino: true });
    }
    // afasta rótulos que encostam
    rotsDir.sort((a, b) => b.v - a.v);
    let yAnt = -99;
    rotsDir.forEach((r) => { let yy = y(r.v) + 4; if (yy < yAnt + 13) yy = yAnt + 13; yAnt = yy; g += `<text x="${lado + 8}" y="${yy.toFixed(1)}" style="fill:${r.cor}${r.b ? ';font-weight:700' : ''}" font-size="${r.fino ? 10 : 11}">${esc(r.t)}</text>`; });
    g += `<path d="M${x(diaFim)} ${y(m.real[diaFim])} V${y(m.linhaFase[diaFim])}" stroke="var(--borda)" stroke-dasharray="2 3"/>`;
    g += `<circle cx="${x(diaFim)}" cy="${y(m.real[diaFim])}" r="4.5" fill="var(--card)" stroke="var(--burn)" stroke-width="2"/>`;
    if (m.corrente) g += `<circle class="lp-alvo" cx="${x(diaFim)}" cy="${y(m.real[diaFim])}" r="15" fill="transparent" stroke="none"><title>Toque para ampliar os últimos e os próximos dias</title></circle>`;
    const tx = x(diaFim) > W / 2 ? 'end' : 'start', dx = tx === 'end' ? -8 : 8;
    g += `<text x="${x(diaFim) + dx}" y="${y(m.real[diaFim]) + 16}" text-anchor="${tx}" style="fill:var(--txt);font-weight:700">${brl(m.real[diaFim])}</text>`;
    if (m.corrente) g += `<text x="${x(diaFim) + dx}" y="${Math.max(12, y(m.linhaFase[diaFim]) - 6)}" text-anchor="${tx}" font-size="10.5">linha hoje ${brl(m.linhaFase[diaFim])}</text>`;
    alvo.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Gráfico do ritmo do mês">${g}</svg>`;
    if (typeof LupaRitmo !== 'undefined') LupaRitmo.montar({ alvo, m, mes: E.mes, diaFim, W, H, L, Rr, T, B, max, x, y });
    const leg = $('#legRitmo');
    if (leg) leg.innerHTML = `<span><svg width="18" height="4"><rect width="18" height="3" rx="1.5" fill="var(--burn)"/></svg>Real ${brl(m.real[diaFim])}</span>`
      + (proj ? `<span><svg width="18" height="4"><path d="M0 2h18" stroke="var(--burn)" stroke-width="2" stroke-dasharray="2 3"/></svg>Projeção ~${brl(fx ? fx.fim : proj[n])}</span>` : '')
      + `<span><svg width="18" height="4"><path d="M0 2h18" stroke="var(--ref)" stroke-width="1.5" stroke-dasharray="5 3"/></svg>Linha da fase ${brl(marco)}</span>`
      + (m.marcos.length > 1 ? `<span>fase ${m.faseFim + 1} de ${m.marcos.length}</span>` : '')
      + (m.corrente ? '<span class="lp-dicaleg">◎ toque no ponto de hoje para ampliar</span>' : '');
  }

  // ---------- Cartões e conta (frm_Cartoes) ----------
  function prefsCt() {
    if (!E.ct.opts) { E.ct.opts = { tudo: false, ocultar: false, futuras: false }; try { Object.assign(E.ct.opts, JSON.parse(localStorage.getItem(CHAVE_CT) || '{}')); } catch (e) { /* */ } }
    return E.ct.opts;
  }
  function estadoCt() {
    const S = Cartoes.carregar(E.dados, E.hoje), card = S.cartoes.find((c) => c === E.ct.aba) || null;
    let L = null;
    if (card) {
      L = Cartoes.listaCartao(S, card, prefsCt());
      const chave = card + '|' + JSON.stringify(prefsCt()) + '|' + L.itens.length + '|' + (E.dados.atualizadoEm || '');
      if (E.ct.chave !== chave) { E.ct.chave = chave; E.ct.sel = L.sel; E.ct.saiuManual = false; }
    }
    return { S, card, L };
  }
  function telaCartoes() {
    if (!E.ct.aba) E.ct.aba = 'BTG';
    const { S, card, L } = estadoCt();
    const nc = E.res.naConta();
    let h = '<div class="painel ct-topo"><div class="cab"><div><h2>Cartões e conta</h2><div class="sub">Marque o que você está pagando. Confere com o banco enquanto você digita.</div></div></div>';
    h += `<div class="ct-conf"><label class="det">Saldo da conta no app do banco <input class="campo" id="ctConta" inputmode="decimal" placeholder="0,00" value="${esc(E.ct.conta || '')}"></label>
      <button class="btn peq" id="btAjustar" style="display:none"></button></div>
      <div class="ct-res" id="ctContaRes">${nc ? '' : 'O mês atual ainda não está no Painel mensal.'}</div></div>`;
    h += `<div class="ct-abas">${S.cartoes.map((c) => `<button data-ctaba="${esc(c)}" class="${E.ct.aba === c ? 'ativo' : ''}">${esc(c)}</button>`).join('')}<button data-ctaba="#Parcelas" class="${E.ct.aba === '#Parcelas' ? 'ativo' : ''}">Parcelas</button><button data-ctaba="#Pagos" class="${E.ct.aba === '#Pagos' ? 'ativo' : ''}">Pagos</button><button data-ctaba="#Hist" class="${E.ct.aba === '#Hist' ? 'ativo' : ''}">Conferências</button></div><div class="ct-corpo">`;
    if (card) h += corpoCartao(S, card, L);
    else if (E.ct.aba === '#Parcelas') h += corpoParcelas(S);
    else if (E.ct.aba === '#Hist') h += corpoConferencias();
    else h += corpoPagos(S);
    h += '</div>';
    if (E.ct.msg) h += `<div class="msg" id="ctMsg" style="margin-top:8px">${esc(E.ct.msg)}</div>`;
    setTimeout(() => { conferirConta(false); if (card) conferirApp(false); }, 0);
    return h;
  }
  // frm_Cartoes > Conferências: histórico das conferências com o banco e com os apps dos cartões
  function corpoConferencias() {
    const l = ((E.dados.cartoes || {}).conferencias || []).slice().reverse();
    if (!l.length) return '<div class="det">Nenhuma conferência ainda. Elas são gravadas quando você digita o saldo do banco ou o valor do app do cartão.</div>';
    const nomeSit = { Bate: 'bateu', Centavos: 'bateu (centavos)', Explicada: 'explicada', Ajustada: 'ajustada' };
    let h = '<div class="rolar"><table><tr><th>Quando</th><th>Onde</th><th>Banco</th><th>Planilha</th><th>Diferença</th><th>Resultado</th></tr>', ult = '';
    l.forEach((c) => {
      const em = String(c.em || ''), m = em.slice(0, 7), ok = c.sit === 'Bate' || c.sit === 'Centavos';
      if (m !== ult) { ult = m; h += `<tr><td colspan="6"><b>${esc(nomeMes(m))}</b></td></tr>`; }
      const d = new Date(em), q = isNaN(d) ? esc(em) : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      h += `<tr><td>${q}</td><td>${c.onde === 'Conta' ? 'Conta' : 'Cartão ' + esc(c.onde)}</td><td>${brl2(+c.banco)}</td><td>${brl2(+c.plan)}</td><td class="${ok ? '' : c.sit === 'Sem explicação' ? 'ruim' : ''}">${Math.abs(+c.dif) < 0.005 ? '—' : brl2(+c.dif)}</td><td>${esc((nomeSit[c.sit] || 'sem explicação') + (c.exp ? ': ' + c.exp : ''))}</td></tr>`;
    });
    const nOk = l.filter((c) => c.sit === 'Bate' || c.sit === 'Centavos').length, aj = l.filter((c) => c.sit === 'Ajustada').reduce((a, c) => a + +c.dif, 0);
    return h + `</table></div><p class="det">${l.length} conferências · ${nOk} bateram${Math.abs(aj) >= 0.005 ? ' · ajustes somados ' + brl2(aj) : ''}.</p>`;
  }
  function corpoCartao(S, card, L) {
    const r = Cartoes.resumo(S, card), op = prefsCt(), mh = E.hoje.slice(0, 7);
    let h = `<div class="det"><b>${MESES[+mh.slice(5) - 1]}:</b> fatura ${brl2(r.fatura)} · pago ${brl2(r.pago)} · em aberto ${brl2(r.aberto)}${r.credito >= 0.005 ? ' · crédito ' + brl2(r.credito) : ''}</div>`;
    h += `<div class="ct-conf" style="margin-top:8px"><label class="det">O app do ${esc(card)} mostra <input class="campo" id="ctApp" inputmode="decimal" placeholder="crédito com −" value="${esc(E.ct.app[card] || '')}"></label></div><div class="ct-res" id="ctAppRes"></div>`;
    h += `<div class="ct-barra"><button class="pilula${op.ocultar ? ' ativo' : ''}" data-ctop="ocultar">Ocultar pagas</button>
      <span class="duplo"><button class="${!op.tudo ? 'ativo' : ''}" data-ctop="comp">Competência</button><button class="${op.tudo ? 'ativo' : ''}" data-ctop="tudo">Tudo</button></span>
      <button class="pilula${op.futuras ? ' ativo' : ''}" data-ctop="futuras">Próximos meses</button></div>`;
    const avisos = [];
    if (L.nOcultas) avisos.push('Competência desde ' + nomeMes(L.inicio).toLowerCase() + ' (' + L.nOcultas + ' paga(s) antes, em "Tudo")');
    if (L.nPagas) avisos.push(L.nPagas + ' paga(s) oculta(s)');
    if (avisos.length) h += `<div class="det">${esc(avisos.join(' · '))}</div>`;
    h += '<div class="ct-lista">';
    let ult = '';
    L.itens.forEach((x, k) => {
      const m = x.data.slice(0, 7);
      if (m !== ult) {
        ult = m;
        const doMes = L.itens.slice(k).filter((y) => y.data.slice(0, 7) === m);
        const abertos = doMes.filter((y) => !Cartoes.quitada(y)), tot = abertos.reduce((s, y) => s + Cartoes.aberto(y), 0);
        let t = nomeMes(m);
        if (m > mh) t += op.futuras ? '' : ' · adiantado'; else if (abertos.length) t += ' · falta pagar ' + brl2(tot) + ' (' + abertos.length + ')';
        h += `<div class="ct-mes${m < mh && abertos.length ? ' atrasado' : ''}">${t}</div>`;
      }
      const sel = !!E.ct.sel[x.id], parcialTxt = Math.abs(x.pago) >= 0.005 && !Cartoes.quitada(x) && !sel ? 'falta ' + brl2(Cartoes.aberto(x)) + ' de ' + nf2.format(x.valor) : brl2(x.valor);
      h += `<div class="ct-item${sel ? ' sel' : ''}${Cartoes.cobrada(S, x) ? '' : ' futura'}" data-ct="${esc(x.id)}"><span class="ck">${sel ? '✓' : Math.abs(x.pago) >= 0.005 && !Cartoes.quitada(x) ? '–' : ''}</span><span class="dt">${x.data.slice(8, 10)}/${x.data.slice(5, 7)}</span><span class="ds">${esc(x.desc)}${x.tag ? `<small>${esc(x.tag)}</small>` : ''}</span><span class="vl">${parcialTxt}</span>`;
      if (Cartoes.temDiferenca(x)) h += `<div class="ct-dif">Valor mudou depois de pago: pago ${brl2(x.snap)} · agora ${brl2(x.valor)} <button class="btn peq" data-ctdif="+" data-id="${esc(x.id)}">Atualizar valor</button><button class="btn peq" data-ctdif="-" data-id="${esc(x.id)}">Voltar ao valor pago</button></div>`;
      h += '</div>';
    });
    if (!L.itens.length) h += `<p class="det">${L.nOcultas + L.nPagas ? 'Tudo pago neste cartão. ✓' : 'Nada para mostrar neste cartão.'}</p>`;
    h += '</div>';
    h += `<div class="ct-rodape"><div class="txt" id="ctRodape"></div><label>Saiu da conta <input class="campo" id="ctSaiu" inputmode="decimal"></label><button class="btn pri" id="btCtSalvar">Salvar</button></div>`;
    setTimeout(atualizarRodape, 0);
    return h;
  }
  function atualizarRodape() {
    const { S, card, L } = estadoCt(); if (!card) return;
    const t = Cartoes.totais(S, card, L.itens, E.ct.sel);
    let s;
    if (!t.nN && !t.nV) s = 'Nada mudou. Marque as compras que você está pagando.';
    else {
      s = 'Marcado agora ' + brl2(t.novos) + ' (' + t.nN + ')' + (t.nV ? ' · desmarcado ' + brl2(t.volta) + ' (' + t.nV + ')' : '');
      if (t.usa >= 0.005) s += '\nUsa ' + brl2(t.usa) + ' do crédito';
      if (t.cred - t.usa >= 0.005) s += (t.usa >= 0.005 ? ' · ' : '\n') + 'fica de crédito ' + brl2(t.cred - t.usa);
    }
    const el = $('#ctRodape'); if (el) el.textContent = s;
    const inp = $('#ctSaiu'); if (inp && !E.ct.saiuManual) inp.value = nf2.format(t.saiu);
  }
  function corpoParcelas(S) {
    const ps = Cartoes.parcelas(S), tot = ps.reduce((s, p) => s + p.restante, 0);
    const chave = (p) => p.cod || p.ids[0];
    if (E.ct.selP && !ps.some((p) => chave(p) === E.ct.selP)) E.ct.selP = '';
    const sel = !!E.ct.selP, b = (a, t, dica) => `<button class="btn peq" data-pacao="${a}" title="${esc(dica)}"${sel ? '' : ' disabled'}>${t}</button>`;
    return `<div class="det">${ps.length} compra(s) parcelada(s) em andamento · falta pagar ${brl2(tot)} depois deste mês. Toque numa compra e use os botões.</div>
      <div class="rolar" style="margin-top:8px"><table id="tbParcelas"><thead><tr><th></th><th>Compra</th><th>Cartão</th><th>Parcela</th><th>Valor</th><th>Faltam</th><th>Restante</th><th>Até</th></tr></thead><tbody>
      ${ps.map((p) => `<tr class="clicavel${chave(p) === E.ct.selP ? ' sel' : ''}" data-selp="${esc(chave(p))}"><td>${chave(p) === E.ct.selP ? '●' : '○'}</td><td>${esc(p.nome)}${p.adiant ? ' <span class="etq">' + p.adiant + ' adiantada</span>' : ''}</td><td>${esc(p.card)}</td><td>${p.atual}</td><td>${brl2(p.valor)}</td><td>${p.faltam || 'última'}</td><td>${brl2(p.restante)}</td><td>${mesCurto(p.fim.slice(0, 7))}</td></tr>`).join('') || '<tr><td colspan="8">Nenhuma compra parcelada em andamento.</td></tr>'}</tbody></table></div>
      <div class="ct-barra" style="margin-top:8px">${b('ant', 'Antecipar', 'Traz as últimas parcelas para a data do pagamento (com desconto, se houver)')}${b('tro', 'Trocar cartão', 'Move todas as parcelas para o outro cartão')}${b('ren', 'Renomear', 'Troca a descrição de todas as parcelas')}${b('can', 'Cancelar compra', 'Apaga as parcelas que ainda não venceram')}</div>`;
  }
  // ações das parcelas (ModuloParcelas.ParcelaAcao): alteram os lançamentos "(n/m)" e recalculam
  function parcelaSelecionada() {
    const S = Cartoes.carregar(E.dados, E.hoje), p = Cartoes.parcelas(S).find((x) => (x.cod || x.ids[0]) === E.ct.selP);
    return p || null;
  }
  function acaoParcela(a) {
    const p = parcelaSelecionada();
    if (!p) { E.ct.msg = 'Escolha uma compra na lista.'; render(); return; }
    const fim = (r, txt) => { if (r.erro) { alert(r.erro); return; } E.ct.msg = txt; E.ct.chave = null; mudou(); };
    if (a === 'tro') {
      const d = Parcelas.cartaoDestino(E.dados, p);
      if (!d || !confirm('Mover as ' + d.n + ' parcelas (inclusive as já pagas) de ' + d.atual + ' para ' + d.novo + '?')) return;
      const r = Parcelas.trocarCartao(E.dados, p); fim(r, 'Parcelas movidas para ' + r.novo + '.');
    } else if (a === 'can') {
      const c = Parcelas.futurasCancelar(E.dados, p, E.hoje);
      if (!c.fut.length) { alert('Não há parcelas depois deste mês.'); return; }
      if (!confirm('Apagar as ' + c.fut.length + ' parcelas a partir de ' + Motor.somaMes(E.hoje.slice(0, 7), 1).split('-').reverse().join('/') + ' (' + brl2(c.soma) + ')?\nAs deste mês e anteriores ficam.')) return;
      const r = Parcelas.cancelar(E.dados, p, E.hoje); fim(r, r.n + ' parcelas apagadas.');
    } else if (a === 'ren') {
      const d = $('#dlg'); d.className = '';
      d.innerHTML = `<form class="form" method="dialog" id="fmPar"><h3>Renomear compra</h3><label>Nova descrição (o (i/n) é mantido)<input name="nome" required value="${esc(Parcelas.nomeAtual(E.dados, p))}" autocomplete="off"></label>
        <div class="botoes"><button type="button" class="btn" id="btCancelar">Cancelar</button><button class="btn pri">Renomear</button></div></form>`;
      d.showModal(); $('#btCancelar', d).onclick = () => d.close();
      $('#fmPar', d).onsubmit = (ev) => { ev.preventDefault(); const r = Parcelas.renomear(E.dados, p, new FormData(ev.target).get('nome')); if (r.erro) { d.close(); return; } d.close(); fim(r, 'Descrição trocada.'); };
    } else if (a === 'ant') {
      const d = $('#dlg'); d.className = '';
      d.innerHTML = `<form class="form" method="dialog" id="fmPar"><h3>Antecipar parcelas · ${esc(p.nome)}</h3>
        <label>Data do pagamento antecipado<input name="data" type="date" required value="${E.hoje}"></label>
        <label>Quantas parcelas antecipar (as últimas)<input name="qtd" type="number" min="1" step="1" required value="1"></label>
        <label>Valor pago pelas parcelas (R$)<input name="pago" inputmode="decimal" required></label>
        <div class="det" id="antInfo"></div>
        <div class="botoes"><button type="button" class="btn" id="btCancelar">Cancelar</button><button class="btn pri">Antecipar</button></div></form>`;
      d.showModal(); $('#btCancelar', d).onclick = () => d.close();
      const f = $('#fmPar', d), info = $('#antInfo', d); let ultQ = '';
      const ler = () => ({ data: f.data.value, qtd: f.qtd.value, pago: lerNum(f.pago.value) });
      const atualizar = (resetaValor) => {
        const x = ler(), pl = Parcelas.planoAntecipar(E.dados, p, x.data, x.qtd);
        if (pl.erro) { info.textContent = pl.erro; return; }
        if (resetaValor || x.qtd !== ultQ) { f.pago.value = String(pl.soma.toFixed(2)).replace('.', ','); ultQ = x.qtd; }
        const pago = lerNum(f.pago.value);
        info.textContent = 'Parcelas ' + pl.de + ' a ' + pl.ate + ' (' + pl.alvo.length + ' de ' + pl.pend.length + ' a vencer) vão para ' + dataBR(x.data) + ', somando ' + brl2(isFinite(pago) ? pago : pl.soma) + (isFinite(pago) && Math.abs(pago - pl.soma) > 0.004 ? ' (desconto de ' + brl2(pl.soma - pago) + ')' : '') + '. Valor cheio: ' + brl2(pl.soma) + '.';
      };
      f.data.onchange = () => atualizar(true); f.qtd.oninput = () => atualizar(false); f.pago.oninput = () => atualizar(false); atualizar(true);
      f.onsubmit = (ev) => {
        ev.preventDefault(); const x = ler(), r = Parcelas.antecipar(E.dados, p, x.data, x.qtd, x.pago);
        if (r.erro) { info.textContent = r.erro; return; }
        d.close(); fim(r, 'Antecipação gravada: parcelas ' + r.de + ' a ' + r.ate + ' (' + r.qtd + ') em ' + dataBR(x.data) + ', ' + brl2(r.pago) + (Math.abs(r.desconto) >= 0.005 ? ' (desconto de ' + brl2(r.desconto) + ')' : '') + '.');
      };
    }
  }
  function corpoPagos(S) {
    const ps = S.pags.slice().sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
    let h = '<div class="det">Pagamentos de fatura (o que saiu da conta), por mês. Toque num pagamento para ver as compras ou desfazer.</div><div class="rolar" style="margin-top:8px"><table><thead><tr><th>Data</th><th>Cartão</th><th>Saiu da conta</th><th>Compras</th><th>Crédito</th><th>Obs.</th></tr></thead><tbody>';
    let ult = '';
    ps.forEach((p) => {
      const m = p.data.slice(0, 7);
      if (m !== ult) { ult = m; const doMes = ps.filter((q) => q.data.slice(0, 7) === m); h += `<tr><td colspan="6" style="font-weight:700;color:var(--acento);background:none">${nomeMes(m)} · ${doMes.length} pagamento(s) · ${brl2(doMes.reduce((s, q) => s + q.valor, 0))}</td></tr>`; }
      h += `<tr class="clicavel" data-pg="${esc(p.cod)}"><td>${dataBR(p.data)}</td><td>${esc(p.cartao)}</td><td>${brl2(p.valor)}</td><td>${p.qtd}</td><td>${Math.abs(p.livre) >= 0.005 ? brl2(p.livre) : '—'}</td><td style="text-align:left">${esc(p.obs || '')}</td></tr>`;
    });
    if (!ps.length) h += '<tr><td colspan="6">Nenhum pagamento ainda.</td></tr>';
    return h + '</tbody></table></div>';
  }
  function verPagamento(cod) {
    const S = Cartoes.carregar(E.dados, E.hoje), p = S.pags.find((q) => q.cod === cod); if (!p) return;
    const cs = Cartoes.comprasDoPagamento(S, cod);
    const d = $('#dlg'); d.className = 'largo';
    d.innerHTML = `<div class="form"><h3>${dataBR(p.data)} · ${esc(p.cartao)} · ${brl2(p.valor)}${p.obs ? ' (' + esc(p.obs) + ')' : ''}</h3>
      <div class="rolar" style="max-height:50vh"><table><tbody>${cs.map((c) => `<tr><td>${dataBR(c.compra.data)}</td><td style="text-align:left">${esc(c.compra.desc)}</td><td>${brl2(c.valor)}${Math.abs(c.valor - c.compra.valor) >= 0.005 ? ' (de ' + brl2(c.compra.valor) + ')' : ''}</td></tr>`).join('') || '<tr><td>Nenhuma compra marcada neste pagamento.</td></tr>'}</tbody></table></div>
      ${Math.abs(p.livre) >= 0.005 ? `<div class="det">Crédito que sobrou dele: ${brl2(p.livre)}</div>` : ''}
      <div class="botoes"><button class="btn perigo" id="btDesfazerPg">Desfazer pagamento</button><button class="btn pri" id="btCancelar">Fechar</button></div></div>`;
    d.showModal();
    $('#btCancelar', d).onclick = () => d.close();
    $('#btDesfazerPg', d).onclick = () => {
      if (!confirm('Desfazer este pagamento? As compras que ele cobria voltam a ficar em aberto.')) return;
      Cartoes.desfazerPagamento(S, cod); d.close(); E.ct.msg = 'Pagamento desfeito.'; mudou();
    };
  }
  function conferirConta(gravar) {
    const el = $('#ctContaRes'), bt = $('#btAjustar'); if (!el) return;
    const nc = E.res && E.res.naConta(); if (!nc) return;
    const txt = String(E.ct.conta || '').trim();
    bt.style.display = 'none';
    if (!txt) { el.textContent = 'Digite o saldo que o app do banco mostra agora. ' + Cartoes.ultimaConferencia(E.dados, 'Conta'); el.className = 'ct-res'; return; }
    const v = lerNum(txt); if (!isFinite(v)) return;
    const vr = Cartoes.veredito(v, nc.conta, Cartoes.candidatosConta(E.dados, E.hoje), 'na conta', Cartoes.ultimaVezQueBateu(E.dados, 'Conta'));
    el.textContent = vr.txt; el.className = 'ct-res ' + (vr.sit === 'Bate' || vr.sit === 'Centavos' ? 'ok' : vr.sit === 'Explicada' ? '' : 'ruim');
    E.ct.difConta = vr.sit === 'Sem explicação' && Math.abs(vr.dif) <= 5 ? vr.dif : 0;
    if (E.ct.difConta) { bt.textContent = 'Ajustar ' + brl2(E.ct.difConta); bt.style.display = ''; }
    if (gravar) { Cartoes.gravarConferencia(E.dados, 'Conta', v, nc.conta, vr.sit, vr.exp); salvarLocal(); agendarEnvio(); }
  }
  function conferirApp(gravar) {
    const el = $('#ctAppRes'); if (!el) return;
    const S = Cartoes.carregar(E.dados, E.hoje), card = E.ct.aba;
    const txt = String(E.ct.app[card] || '').trim();
    if (!txt) { el.textContent = 'Digite o que o app do ' + card + ' mostra (crédito com sinal de menos). ' + Cartoes.ultimaConferencia(E.dados, card); el.className = 'ct-res'; return; }
    const v = lerNum(txt); if (!isFinite(v)) return;
    const esp = Cartoes.esperadoApp(S, card);
    const vr = Cartoes.veredito(v, esp, Cartoes.candidatosApp(S, card), 'planilha', Cartoes.ultimaVezQueBateu(E.dados, card));
    el.textContent = vr.txt; el.className = 'ct-res ' + (vr.sit === 'Bate' || vr.sit === 'Centavos' ? 'ok' : vr.sit === 'Explicada' ? '' : 'ruim');
    if (gravar) { Cartoes.gravarConferencia(E.dados, card, v, esp, vr.sit, vr.exp); salvarLocal(); agendarEnvio(); }
  }
  function ajustarConta() {
    const dif = E.ct.difConta, mes = E.hoje.slice(0, 7); if (!dif) return;
    const atual = +E.dados.entradas.ajuste[mes] || 0, novo = Motor.r2(atual + dif);
    if (!confirm('Somar ' + brl2(dif) + ' no Ajuste de ' + nomeMes(mes).toLowerCase() + '?\nAjuste do mês: ' + brl2(atual) + ' → ' + brl2(novo))) return;
    if (Math.abs(novo) < 0.005) delete E.dados.entradas.ajuste[mes]; else E.dados.entradas.ajuste[mes] = novo;
    const v = lerNum(E.ct.conta);
    Cartoes.gravarConferencia(E.dados, 'Conta', v, v - dif, 'Ajustada', 'ajuste do mês de ' + MESES[+mes.slice(5) - 1]);
    E.ct.msg = 'Ajuste somado. A conta passa a bater.'; mudou();
  }
  function salvarCartao() {
    const { S, card, L } = estadoCt(); if (!card) return;
    const txt = String(($('#ctSaiu') || {}).value || '').trim();
    const saiu = txt === '' ? 0 : lerNum(txt);
    if (!isFinite(saiu) || saiu < 0) { E.ct.msg = 'Valor que saiu da conta inválido.'; render(); return; }
    const r = Cartoes.salvar(S, card, L.itens, E.ct.sel, Motor.r2(saiu));
    E.ct.msg = r.msg;
    if (!r.ok) { render(); return; }
    E.ct.chave = null; mudou();
  }

  // ---------- Cartão "Caixinhas até dez/27" (Projeção Z3:Z12 da planilha) ----------
  function cartaoProjecao() {
    const P = E.proj;
    if (!P) return kpi('Caixinhas · 12 meses', '—', E.dados.projecaoPlanilha ? 'não deu para calcular a projeção' : 'faltam meses de consumo para projetar', false, '');
    const pl = E.dados.projecaoPlanilha, val = P.chanceDeficit >= 0.5 ? 'falta dinheiro' : P.faltaP50 < 1 ? 'plano cabe inteiro' : pct(P.pctPlano) + ' do plano';
    let det = esc(P.texto1.replace(/^[^:]*: /, '')).replace(/^recebem [^ ]+ do plano {2}· /, '');
    det = (P.faltaP50 < 1 ? 'mediana dos 1.000 cenários' : det) + '<br>' + esc(P.texto2.replace('Faltar dinheiro em algum mês, mesmo sem caixinhas', 'chance de faltar dinheiro'));
    if (pl) det += '<br>planilha: ' + (Math.abs((pl.faltaP50 || 0) - P.faltaP50) < 1.5 ? 'igual' : 'tinha gravado ' + brl(-(pl.faltaP50 || 0)));
    return kpi('Caixinhas até ' + P.fim, val, det, P.alerta, 'projecao', 'Clique: tabela mês a mês e comparação com a planilha').replace('<div class="kpi', '<div class="kpi larga');
  }
  function mostrarProjecao() {
    const P = E.proj; if (!P) return;
    const pl = E.dados.projecaoPlanilha;
    const dif = (a, b) => (b === null || b === undefined ? '—' : (Math.abs(a - b) < 0.5 ? 'igual' : (a - b > 0 ? '+' : '−') + brl(Math.abs(a - b))));
    const linhaCmp = (nome, app, plan, fmt) => `<tr><td>${nome}</td><td>${fmt(app)}</td><td>${plan === null || plan === undefined ? '—' : fmt(plan)}</td><td>${dif(app, plan)}</td></tr>`;
    const f$ = (v) => brl(v), fp = (v) => pct(v);
    const d = $('#dlg'); d.className = '';
    d.innerHTML = `<div class="form"><h3>Caixinhas até ${esc(P.fim)} · 1.000 cenários</h3><div class="det">${esc(P.texto1)}<br>${esc(P.texto2)}</div>
      <div class="det" style="margin-top:6px">Saldo inicial ${brl(P.s0)} (sobra do mês ${brl(P.sobraCur)} − arrasto ${brl(P.arrastoProx)} − resto previsto ${brl(P.restanteCur)}) · histórico ${P.nHist} meses (${esc(P.histIni)} a ${esc(P.histFim)})${P.planTotal >= 0.5 ? ' · inclui ' + brl(P.planTotal) + ' de gastos planejados' : ''}${P.bt ? '<br>Modelo do mês: erro médio ' + brl(P.bt.mae) + ' em ' + P.bt.n + ' meses (mês anterior: ' + brl(P.bt.maeIngenuo) + ') · faixa 10–90% acertou ' + P.bt.dentro + ' de ' + P.bt.n : ''}</div>
      <div class="rolar" style="margin-top:8px"><table><thead><tr><th></th><th>App</th><th>Planilha</th><th>Diferença</th></tr></thead><tbody>
      ${linhaCmp('A menos que o plano (mediana)', P.faltaP50, pl && pl.faltaP50, f$)}${linhaCmp('A menos que o plano (P90)', P.faltaP90, pl && pl.faltaP90, f$)}${linhaCmp('% do plano que cabe', P.pctPlano * 100, pl && pl.pctPlano * 100, (v) => nf1.format(v) + '%')}${linhaCmp('Chance de faltar dinheiro', P.chanceDeficit * 100, pl && pl.chanceDeficit * 100, (v) => nf1.format(v) + '%')}
      </tbody></table></div>
      <div class="rolar" style="margin-top:8px"><table><thead><tr><th>Mês</th><th>Renda</th><th>Caixinhas</th><th>Saldo P10</th><th>P50</th><th>P90</th></tr></thead><tbody>
      ${P.tabela.map((t) => `<tr><td>${esc(t.mes)}</td><td>${brl(t.renda)}</td><td>${brl(t.cx)}</td><td>${brl(t.acuP10)}</td><td>${brl(t.acuP50)}</td><td>${brl(t.acuP90)}</td></tr>`).join('')}</tbody></table></div>
      <div class="botoes"><button class="btn pri" id="btCancelar">Fechar</button></div></div>`;
    d.showModal(); $('#btCancelar', d).onclick = () => d.close();
  }
  function mostrarCustoVida() {
    const cv = E.res.custoVida();
    const lin = (n, v) => `<div><span>${n}</span><span>${brl(v)}</span></div>`;
    const d = $('#dlg'); d.className = '';
    d.innerHTML = `<div class="form"><h3>Custo de vida (${cv.meses} meses fechados)</h3><div class="det">${esc(cv.periodo)} · R$ por mês</div>
      <div class="decomp">${lin('consumo essencial', cv.consEss)}${lin('consumo de escolha', cv.consEsc)}${cv.consPend >= 0.5 ? lin('consumo sem "Precisava?"', cv.consPend) : ''}${lin('parcelas (média)', cv.parcHist)}${lin('assinaturas (próx. 12 meses)', cv.assTot)}${lin('caixinhas de gasto essenciais', cv.cxEss)}${lin('caixinhas de gasto escolha', cv.cxEsc)}${lin('ticket e afins', cv.ticket)}<div class="total"><span>= custo de vida</span><span>${brl(cv.vida)}</span></div></div>
      <div class="decomp">${lin('mínimo (demitido amanhã)', cv.minimo)}${lin('básico (liberdade básica)', cv.basico)}</div>
      ${cv.pendAss + cv.pendCx ? `<div class="det">${cv.pendAss ? cv.pendAss + ' assinatura(s)' : ''}${cv.pendAss && cv.pendCx ? ' e ' : ''}${cv.pendCx ? cv.pendCx + ' caixinha(s)' : ''} sem classificação (classificar na planilha).</div>` : ''}
      <div class="botoes"><button class="btn pri" id="btCancelar">Fechar</button></div></div>`;
    d.showModal(); $('#btCancelar', d).onclick = () => d.close();
  }

  // ---------- Lançamentos ----------
  function telaLancamentos() {
    let h = `<div class="filtros"><button class="${E.lista === 'gastos' ? 'ativo' : ''}" data-lista="gastos">Gastos</button><button class="${E.lista === 'renda' ? 'ativo' : ''}" data-lista="renda">Renda</button></div>`;
    h += `<input class="busca" id="busca" placeholder="Buscar em todos os meses…" value="${esc(E.busca)}">`;
    if (E.lista === 'renda') return h + listaRenda();
    const filtros = [['tudo', 'Tudo'], ['consumo', 'Consumo'], ['cartao', 'Cartão'], ['fixos', 'Fixos'], ['guardar', 'Caixinhas e invest.']];
    h += `<div class="filtros">${filtros.map(([k, t]) => `<button class="${E.filtro === k ? 'ativo' : ''}" data-filtro="${k}">${t}</button>`).join('')}</div>`;
    const GR = Virada.criarGrupos(E.dados), grs = [...new Set(E.dados.gastos.map((g) => GR.grupoDe(g.desc, g.obs)))].sort((a, c) => a.localeCompare(c, 'pt'));
    const formas = [...new Set(E.dados.gastos.map((g) => g.forma).filter(Boolean))].sort();
    const sel = (k, rot, ops) => `<select data-fl="${k}"><option value="">${rot}</option>${ops.map(([v, t]) => `<option value="${esc(v)}"${E['f' + k] === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    h += `<div class="filtros">${sel('Grupo', 'Todos os grupos', grs.map((x) => [x, x]))}${sel('Forma', 'Todas as formas', formas.map((x) => [x, x]))}${sel('Prec', 'Precisava?', [['sim', 'Sim'], ['nao', 'Não'], ['vazio', 'Sem resposta']])}<input class="busca" style="max-width:110px" inputmode="decimal" placeholder="valor ≥" data-fl="Min" value="${esc(E.fMin || '')}"></div>`;
    const b = E.busca.trim().toLowerCase(), fMin = Math.abs(Motor.lerValor(E.fMin)) || 0;
    let itens = E.dados.gastos.map((g, i) => ({ g, i, base: E.res.base.g[i] })).filter(({ g }) => (b ? (g.desc + ' ' + g.obs).toLowerCase().includes(b) : (g.data || '').slice(0, 7) === E.mes));
    itens = itens.filter(({ g, base }) => {
      if (E.fGrupo && GR.grupoDe(g.desc, g.obs) !== E.fGrupo) return false;
      if (E.fForma && g.forma !== E.fForma) return false;
      if (E.fPrec) { const q = String(g.precisava || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), k = q === '' ? 'vazio' : q.startsWith('s') ? 'sim' : 'nao'; if (k !== E.fPrec) return false; }
      if (fMin && Math.abs(g.valor) < fMin) return false;
      if (E.filtro === 'consumo') return base.tipo === 'Consumo' && !base.parcela;
      if (E.filtro === 'cartao') return base.forma.toLowerCase().startsWith('cartão');
      if (E.filtro === 'fixos') return base.natureza === 'Fixos';
      if (E.filtro === 'guardar') return base.natureza === 'Investir' || base.natureza === 'Caixinhas';
      return true;
    });
    itens.sort((a, c) => (c.g.data || '').localeCompare(a.g.data || '') || c.i - a.i);
    if (b && itens.length > 300) itens = itens.slice(0, 300);
    const total = itens.reduce((s, x) => s + x.g.valor, 0);
    h += `<div class="det">${itens.length} lançamento(s) · ${brl2(total)}</div><div class="lista painel" style="padding:4px 12px">`;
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
    let h = '<div class="lista painel" style="padding:4px 12px">';
    itens.forEach(({ r, i }) => {
      h += `<div class="item" data-renda="${i}"><div class="d"><div>${esc(r.desc)}${r.data > E.hoje ? '<span class="etq">futura</span>' : ''}</div><div>${dataBR(r.data)}${r.pctInvestir !== null && r.pctInvestir !== undefined ? ' · investir ' + pct(r.pctInvestir > 1 ? r.pctInvestir / 100 : r.pctInvestir) : ''}</div></div><div class="v">${brl2(r.valor)}</div></div>`;
    });
    return h + '</div>';
  }

  // ---------- Mensal ----------
  function telaMensal() {
    const R = E.res, mesHoje = E.hoje.slice(0, 7);
    let h = `<div class="painel"><h2>Painel mensal (cascata)</h2><div class="det" style="margin-bottom:6px">Toque em Ajuste para editar.${R.cartoes ? ' O Pago vem do painel Cartões e conta.' : ' Toque em Pago para editar.'}</div><div class="rolar"><table><tr><th>Mês</th><th>Renda</th><th>Separado</th><th>Saldo ant.</th><th>Ajuste ✎</th><th>Disponível</th><th>Consumo</th><th>Arrasto</th><th>Sobra</th><th>Assin.</th><th>BTG</th><th>Nubank</th><th>Pago ✎</th><th>Fatura</th><th>Para consumo</th></tr>`;
    const fpm = E.fPainel || '', iniF = fpm === 'futuro' ? mesHoje : fpm === '3m' ? Motor.somaMes(mesHoje, -3) : fpm === '6m' ? Motor.somaMes(mesHoje, -6) : fpm === 'ano' ? mesHoje.slice(0, 4) + '-01' : '';
    h = h.replace('<h2>Painel mensal (cascata)</h2>', '<h2>Painel mensal (cascata)</h2><div class="filtros">' + [['', 'Tudo'], ['ano', 'Desde jan'], ['6m', '6m atrás'], ['3m', '3m atrás'], ['futuro', 'Daqui em diante']].map(([k, t]) => `<button class="${fpm === k ? 'ativo' : ''}" data-pmf="${k || 'tudo'}">${t}</button>`).join('') + '</div>');
    R.painel.filter((l) => !iniF || l.mes >= iniF).forEach((l) => {
      const cls = l.mes === mesHoje ? 'atual' : l.mes > mesHoje ? 'futuro' : '';
      h += `<tr class="${cls}"><td>${mesCurto(l.mes)}</td><td>${brl(l.renda)}</td><td>${brl(l.separado)}</td><td>${brl(l.saldoAnterior)}</td>
        <td class="clicavel" data-ajuste="${l.mes}" style="cursor:pointer;text-decoration:underline dotted">${l.ajuste !== null ? brl2(l.ajuste) : '·'}</td>
        <td>${brl(l.disponivel)}</td><td>${brl(l.consumo)}</td><td>${l.arrasto ? brl(l.arrasto) : '·'}</td><td class="${l.sobra < 0 ? 'ruim' : ''}">${brl(l.sobra)}</td>
        <td>${brl(l.assinaturas)}</td><td>${brl(l.cartaoBTG)}</td><td>${brl(l.cartaoNubank)}</td>
        ${R.cartoes ? `<td title="Vem do painel Cartões e conta">${l.pago !== null ? brl2(l.pago) : '·'}</td>` : `<td class="clicavel" data-pago="${l.mes}" style="cursor:pointer;text-decoration:underline dotted">${l.pago !== null ? brl2(l.pago) : '·'}</td>`}
        <td>${brl(l.faturaEsperada)}</td><td>${brl(l.paraConsumo)}</td></tr>`;
    });
    h += '</table></div></div>';
    // gastos e receitas do semestre (ModuloGrafico3D: Distribuição pelo mês de impacto × Renda pela data; só meses com lançamento)
    { const a = E.mes.slice(0, 4), s1 = +E.mes.slice(5, 7) <= 6, ms = []; for (let m = s1 ? 1 : 7; m <= (s1 ? 6 : 12); m++) ms.push(a + '-' + String(m).padStart(2, '0'));
      const gs = {}, rc = {}; R.distribuicao.forEach((x) => { if (x.mes) gs[x.mes] = (gs[x.mes] || 0) + x.valor; }); R.base.r.forEach((x) => { if (x.ok) rc[x.mes] = (rc[x.mes] || 0) + x.valor; });
      const lin = ms.filter((m) => gs[m] !== undefined || rc[m] !== undefined), mx = Math.max(1, ...lin.map((m) => Math.max(gs[m] || 0, rc[m] || 0)));
      if (lin.length) h += `<div class="painel"><h2>Gastos e receitas · ${s1 ? '1º' : '2º'} semestre de ${a}</h2><div class="rolar"><table><tr><th>Mês</th><th>Gasto</th><th>Receita</th><th></th></tr>${lin.map((m) => `<tr><td>${mesCurto(m)}</td><td>${brl(gs[m] || 0)}</td><td>${brl(rc[m] || 0)}</td><td style="min-width:120px"><div style="height:6px;background:var(--gasto,var(--ruim));width:${(100 * (gs[m] || 0) / mx).toFixed(1)}%"></div><div style="height:6px;margin-top:2px;background:var(--bom);width:${(100 * (rc[m] || 0) / mx).toFixed(1)}%"></div></td></tr>`).join('')}</table></div></div>`; }
    // plano futuro
    h += '<div class="painel"><h2>Plano futuro (ainda não lançado)</h2><div class="rolar"><table><tr><th>Mês</th><th>Investir previsto</th><th>Caixinhas previstas</th><th>% caixinhas</th></tr>';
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
    h += `<section class="painel"><h2>Dados</h2>${E.dados && E.dados.gastos.length ? `<p>${E.dados.gastos.length} gastos e ${E.dados.renda.length} rendas${E.dados.importadoEm ? ' · importado em ' + dataBR(E.dados.importadoEm.slice(0, 10)) : ''}.</p>` : '<p>Nenhum dado ainda.</p>'}
      <div class="seg"><button class="btn pri" id="btImportar">Importar Gastos.xlsm</button><button class="btn" id="btBackup">Baixar backup (.json)</button><button class="btn" id="btExportarCsv" title="CSV de cada aba, num .zip, para gravar de volta no Gastos.xlsm">Exportar para a planilha (.zip de CSV)</button><button class="btn" id="btRestaurar">Restaurar backup</button></div>
      <p>Importar substitui todos os dados do app pelos da planilha.</p>
      <p class="det" id="impStatus" style="font-weight:600">${esc(E.impStatus || '')}</p>

      <p class="det"><button class="btn" data-atualizarapp="1">Atualizar o app</button> ${E.versaoMsg ? esc(E.versaoMsg) : ''}</p>
      <p class="det">Versão do app: ${esc(window.VERSAO_APP || '?')} · leitor do Excel: ${window.XLSX ? 'carregado' : '<b class="ruim">não carregou</b>'}</p>
      ${(() => { const L = backupsLista(); return L.length ? `<p>Cópias automáticas neste aparelho (1 por dia): <select class="campo" id="selBkp">${L.map((b, i) => `<option value="${i}">${dataBR(b.dia)} · ${b.n} gastos</option>`).join('')}</select> <button class="btn" id="btVoltarBkp">Voltar para esta cópia</button></p>` : ''; })()}
      </section>`;
    if (E.dados && E.dados.gastos.length) h += '<section class="painel"><h2>Virada do mês</h2><p>Fechamento do mês, "foi gasto?", plano congelado e recalibração do Ritmo.</p><div class="seg"><button class="btn" data-ir="virada">Abrir a Virada do mês</button></div></section><section class="painel"><h2>Caixinhas</h2><p>Saldo do app, aportes (marcar a transferência), Planejar % e gasto pago por caixinha.</p><div class="seg"><button class="btn" data-ir="caixinhas">Abrir as Caixinhas</button></div></section>' + secaoAssinaturas() + secaoPlanejados();
    h += '<section class="painel"><h2>Nuvem (Supabase)</h2>';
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
    const tm = temaAtual(), nomesT = Object.keys((E.dados && E.dados.temas) || {});
    if (nomesT.length) h += `<section class="painel"><h2>Tema</h2><p>As cores vêm da aba Temas da planilha. Na planilha: ${esc(E.dados.tema || '—')}.</p>
      <select class="campo" id="selTema">${nomesT.map((n) => `<option${n === tm.nome ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <details style="margin-top:8px"><summary>Editar cores de "${esc(tm.nome)}"</summary><div class="lado" style="flex-wrap:wrap">${Object.keys(PAPEIS).map((p) => `<label style="min-width:130px">${p.replace('_', ' ')}<input type="color" data-tema="${p}" value="${/^#[0-9a-f]{6}$/i.test((tm.t || {})[p] || '') ? tm.t[p] : '#888888'}"></label>`).join('')}</div>
      <label>Modo <select data-tema="modo"><option value="claro"${(tm.t || {}).modo !== 'escuro' ? ' selected' : ''}>claro</option><option value="escuro"${(tm.t || {}).modo === 'escuro' ? ' selected' : ''}>escuro</option></select></label>
      <div class="seg"><button class="btn" data-temaacao="copiar">Copiar como tema novo</button>${nomesT.length > 1 ? '<button class="btn" data-temaacao="apagar">Apagar este tema</button>' : ''}</div></details></section>`;
    const mr = E.dados && E.dados.modeloRitmo;
    h += `<section class="painel"><h2>Sobre o app</h2><p>Porte completo da lógica da planilha, conferido contra o Gastos.xlsm de 07/12/2026 (tools/validar.js): Painel mensal, Distribuição, Ritmo, Projeção, Previsão, Modelo do Ritmo, Pago dos cartões, Fechamentos, Correlação, semestre e o resto, com 0 diferenças.</p>
      <p>Modelo do Ritmo: ${mr ? 'calibrado em ' + dataBR(mr.calibradoEm) + ' (base ' + esc(mr.baseDe) + ' a ' + esc(mr.baseAte) + '). Recalibra sozinho quando entra mês novo.' : 'sem calibração (importe o xlsm).'}</p>
      <p>Cotações automáticas: função "cotacoes" do Supabase (README, seção 3). O visual ainda é provisório.</p></section>`;
    return h + '</div>';
  }

  // ---------- formulários ----------
  function abrirGasto(i) {
    if (i === undefined || i === null) { TelaNovoGasto.abrir({ E, $, esc, brl, mudou, classificar: () => { E.aba = 'estrat'; TelaEstrat.acao(ctxVirada(), 'aba:classificar'); render(); } }); return; }
    const g = E.dados.gastos[i];
    const descs = [...new Set(E.dados.gastos.slice(-400).map((x) => x.desc))].slice(-200);
    const d = $('#dlg');
    d.innerHTML = `<form class="form" method="dialog" id="fmGasto"><h3>Editar gasto</h3>
      <label>Descrição<input name="desc" list="lsDesc" required value="${esc(g.desc)}" autocomplete="off"></label><datalist id="lsDesc">${descs.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
      <div class="lado"><label>Valor (R$)<input name="valor" inputmode="decimal" required value="${g.valor === '' ? '' : String(g.valor).replace('.', ',')}"></label>
      <label>Data<input name="data" type="date" required value="${g.data}"></label></div>
      <label>Forma de pagamento<select name="forma">${FORMAS.map((f) => `<option${f === (g.forma || 'Dinheiro') ? ' selected' : ''}>${f}</option>`).join('')}</select></label>
      <label>Precisava?<select name="precisava"><option value=""${!g.precisava ? ' selected' : ''}>— (não se aplica / pendente)</option><option${g.precisava === 'Sim' ? ' selected' : ''}>Sim</option><option${g.precisava === 'Não' ? ' selected' : ''}>Não</option></select></label>
      <label>Observações<textarea name="obs" rows="2">${esc(g.obs)}</textarea></label>
      <div class="botoes"><button type="button" class="btn perigo" id="btApagar">Apagar</button><button type="button" class="btn" id="btCancelar">Cancelar</button><button class="btn pri" value="ok">Salvar</button></div></form>`;
    d.showModal();
    $('#btCancelar', d).onclick = () => d.close();
    $('#btApagar', d).onclick = () => { if (confirm('Apagar "' + g.desc + '"?')) { E.dados.gastos.splice(i, 1); d.close(); mudou(); } };
    $('#fmGasto', d).onsubmit = (ev) => {
      ev.preventDefault();
      const f = new FormData(ev.target);
      const valor = lerNum(f.get('valor'));
      if (!isFinite(valor)) { alert('Valor inválido'); return; }
      const item = { data: f.get('data'), desc: String(f.get('desc')).trim(), valor, precisava: f.get('precisava'), forma: f.get('forma'), obs: String(f.get('obs') || ''), idCartao: g.idCartao || '' };
      E.dados.gastos[i] = item;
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
  // a página recarregou com o seletor de arquivos aberto? (Android fecha a aba por falta de memória)
  { let x = null; try { x = sessionStorage.getItem('financas.imp'); sessionStorage.removeItem('financas.imp'); } catch (e) { /* */ }
    if (x && Date.now() - +x < 10 * 60e3) { E.aba = 'config'; E.impStatus = 'A página recarregou enquanto o seletor de arquivos estava aberto: o Android fechou a aba para liberar memória e o arquivo se perdeu. Feche outras abas/apps e tente de novo.'; } }
  function impSt(t) { E.impStatus = t; const el = document.getElementById('impStatus'); if (el) el.textContent = t; }
  async function importarXlsm(arq) {
    try { sessionStorage.removeItem('financas.imp'); } catch (e) { /* */ }
    impSt('Arquivo recebido: ' + arq.name + ' (' + Math.round(arq.size / 1024) + ' KB).');
    if (!window.XLSX) { impSt('O leitor do Excel não carregou (internet ou bloqueio do cdn.jsdelivr.net). Recarregue a página.'); aviso(E.impStatus); return; }
    if (E.dados && E.dados.gastos.length && !confirm('Substituir os dados do app pelos da planilha?')) { impSt('Importação cancelada.'); return; }
    impSt('Lendo ' + arq.name + '…'); aviso('Lendo ' + arq.name + ' (' + Math.round(arq.size / 1024) + ' KB)…');
    await new Promise((r) => setTimeout(r, 60));
    try {
      const buf = await arq.arrayBuffer(); impSt('Arquivo lido (' + Math.round(buf.byteLength / 1024) + ' KB). Interpretando a planilha…'); await new Promise((r) => setTimeout(r, 30));
      const d = Importador.importarArrayBuffer(new Uint8Array(buf), XLSX);
      d.atualizadoEm = new Date().toISOString();
      Auto.log(d, 'Importado do xlsm: ' + d.gastos.length + ' gastos, ' + d.renda.length + ' rendas');
      E.dados = d; salvarLocal(); aplicarTema(); recalcular(); agendarEnvio();
      avisoTxt = 'Importado: ' + d.gastos.length + ' gastos, ' + d.renda.length + ' rendas.' + (d.avisos.length ? ' ' + d.avisos.join(' ') : '');
      E.aba = 'painel'; E.mes = E.hoje.slice(0, 7); render(); window.scrollTo(0, 0);
      impSt('Importado em ' + new Date().toLocaleString('pt-BR') + '.');
    } catch (e) { console.error(e); impSt('Não consegui ler o arquivo: ' + (e && e.message || e)); aviso(E.impStatus); }
  }
  window.addEventListener('error', (e) => { impSt('Erro: ' + (e.message || e.error)); });
  window.addEventListener('unhandledrejection', (e) => { impSt('Erro: ' + ((e.reason && e.reason.message) || e.reason)); });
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

  // ---------- Assinaturas e planejados (Config) ----------
  const mesBR = (k) => (k ? k.slice(5, 7) + '/' + k.slice(0, 4) : '—');
  const FREQS = ['Mensal', 'Trimestral', 'Semestral', 'Anual'];
  function secaoAssinaturas() {
    if (!Array.isArray(E.dados.assinaturasConfig)) return '<section class="painel"><h2>Assinaturas</h2><p>Importe o Gastos.xlsm de novo para trazer os preços das assinaturas.</p></section>';
    const mes = E.assMes || E.hoje.slice(0, 7), V = Auto.visaoMes(E.dados, mes, E.hoje), sal = E.res ? E.res.renda.ultimoSalarioAte(E.hoje.slice(0, 7)) : 0;
    const peso = (ano) => (sal > 0 ? ' = ' + String(Math.round(ano / (sal * 12) * 1000) / 10).replace('.', ',') + '%' + ' da renda, ' + String(Math.round(ano / (sal / 30) * 10) / 10).replace('.', ',') + ' dias de salário' : '');
    const linha = (x) => `<div class="item" data-ass="${x.idx}"><div class="d"><div>${(() => { const v = Icones.assinatura(x.nome, E.dados.assinaturas[x.idx]); return `<span style="color:${v.cor}">${v.icone}</span> `; })()}${esc(x.nome)}${x.ativa ? '' : '<span class="etq">desativada</span>'}</div><div>${esc(x.frequencia)} · ${esc(x.quando)}</div><div class="peq">${brl2(x.ano)} por ano${peso(x.ano)}</div></div><div class="v">${brl2(x.valor)}</div></div>`;
    const inat = Auto.listarAssinaturas(E.dados, E.hoje).filter((x) => !x.ativa && !V.linhas.some((l) => l.idx === x.idx));
    let h = `<section class="painel"><h2>Assinaturas</h2><p>O app lança sozinho as assinaturas ativas do mês atual até 12 meses à frente (como o Atualizar da planilha).</p>
      <div class="seg" style="margin:6px 0"><button class="btn peq" data-assmes="-1">‹</button><button class="btn peq" data-assmes="0">${esc(nomeMes(mes))}</button><button class="btn peq" data-assmes="1">›</button></div>
      <div class="decomp"><div><span>cobranças no mês (${V.qtd})</span><span>${brl2(V.total)}</span></div><div><span>já cobrado até hoje</span><span>${brl2(V.cobrado)}</span></div><div><span>por ano · ${V.nAtivas} ativas</span><span>${brl2(V.totalAno)}</span></div></div>
      ${sal > 0 ? `<p class="peq">Por ano${peso(V.totalAno)}.</p>` : ''}
      <div class="lista" style="padding:0 4px">${V.linhas.map(linha).join('')}</div>`;
    if (inat.length) h += `<details><summary>${inat.length} desativada(s)</summary><div class="lista" style="padding:0 4px">${inat.map((x) => `<div class="item" data-ass="${x.idx}"><div class="d"><div>${esc(x.nome)} <span class="etq">desativada</span></div><div>${esc(x.frequencia)} · dia ${x.dia}</div></div><div class="v">${brl2(x.valor)}</div></div>`).join('')}</div></details>`;
    if (E.assConf) {
      const c = E.assConf, bl = (t, l) => (l.length ? `<b>${t}</b><br>${l.map((x) => '• ' + esc(x)).join('<br>')}<br>` : '');
      h += `<div class="det">${c.dup.length + c.orf.length + c.conf.length + c.cad.length ? bl('Mesmo mês lançado mais de uma vez:', c.dup) + bl('Lançamentos sem assinatura no cadastro (nome diferente?):', c.orf) + bl('Preços de assinatura que não está no cadastro:', c.conf) + bl('Cadastro:', c.cad) + 'Nada foi alterado.' : 'Assinaturas conferidas: nada fora do lugar.'}</div>`;
    }
    return h + '<div class="seg" style="margin-top:8px"><button class="btn pri" id="btAssNova">+ Nova assinatura</button><button class="btn" id="btAssConf">Conferir</button></div></section>';
  }
  function abrirAssinatura(idx) {
    const novo = idx === null, d = $('#dlg'); d.className = '';
    const c = novo ? { nome: '', frequencia: 'Mensal', ativa: true, dia: +E.hoje.slice(8) } : E.dados.assinaturas[idx];
    if (!novo && !c) return;
    const valor = novo ? '' : Auto.valorAssinatura(E.dados, c.nome, E.hoje.slice(0, 7));
    const reativar = !novo && !c.ativa;
    const prev = reativar ? Auto.proximaCobrancaPrevista(E.dados, c.nome) : '';
    const sug = reativar ? (prev >= E.hoje ? prev : E.hoje) : E.hoje;
    d.innerHTML = `<form class="form" id="fmAss"><h3>${novo ? 'Nova assinatura' : reativar ? 'Reativar assinatura' : 'Editar assinatura'}</h3>
      <label>Nome<input name="nome" required value="${esc(c.nome)}" ${reativar ? 'readonly' : ''}></label>
      ${novo ? `<label>Frequência<select name="freq">${FREQS.map((f) => `<option>${f}</option>`).join('')}</select></label>` : `<div class="det">${esc(c.frequencia)}</div>`}
      <div class="lado"><label>Valor (R$)<input name="valor" inputmode="decimal" ${novo ? 'required' : ''} value="${valor === '' ? '' : String(valor).replace('.', ',')}"></label>
      ${novo || reativar ? `<label>${reativar ? 'Próxima cobrança' : '1ª cobrança'}<input name="primeira" type="date" required value="${sug}"></label>` : `<label>Dia da cobrança<input name="dia" type="number" min="1" max="31" value="${c.dia || 1}"></label>`}</div>
      ${novo ? '' : (() => { const v = Icones.assinatura(c.nome, c); return `<div class="lado"><label>Ícone (categoria)<select name="categoria"><option value="">automático (${esc(v.categoria)})</option>${Icones.CATEGORIAS.map((k) => `<option${c.categoria === k ? ' selected' : ''}>${k}</option>`).join('')}</select></label><label>Cor<select name="cor"><option value="0">automática</option>${Icones.PALETA.map((p, i) => `<option value="${i + 1}"${c.cor === i + 1 ? ' selected' : ''}>${p[0]}</option>`).join('')}</select></label></div>`; })()}
      ${novo ? '' : '<div class="det">Valor novo vale a partir do mês atual; o dia muda os lançamentos do mês atual em diante.</div>'}
      ${reativar && prev >= E.hoje ? `<div class="det">Pelo ciclo antigo, a próxima cobrança seria em ${dataBR(prev)}.</div>` : ''}
      <div class="botoes">${novo || reativar ? '' : '<button type="button" class="btn perigo" id="btDesativar">Desativar</button>'}<button type="button" class="btn" id="btCancelar">Cancelar</button><button class="btn pri">${reativar ? 'Reativar' : 'Salvar'}</button></div></form>`;
    d.showModal(); $('#btCancelar', d).onclick = () => d.close();
    const bd = $('#btDesativar', d);
    if (bd) bd.onclick = () => {
      if (!confirm('Desativar "' + c.nome + '"? O que já foi cobrado fica; os lançamentos depois de hoje são apagados (se houver cobrança hoje, você escolhe se fica).')) return;
      const pend = Auto.desativarAssinatura(E.dados, c.nome, E.hoje), apagar = pend.futuros.slice();
      pend.hoje.forEach((i) => { const g = E.dados.gastos[i]; if (!confirm('A cobrança de hoje de "' + g.desc + '" (' + brl2(g.valor) + ') já foi feita?\nOK = sim, o gasto fica. Cancelar = não, o gasto é apagado.')) apagar.push(i); });
      Auto.apagarIndices(E.dados, apagar); d.close(); mudou();
    };
    $('#fmAss', d).onsubmit = (ev) => {
      ev.preventDefault();
      const f = new FormData(ev.target), vt = String(f.get('valor') || '').trim(), v = vt === '' ? NaN : lerNum(vt);
      if (vt !== '' && !isFinite(v)) { alert('Valor inválido'); return; }
      let r;
      if (novo) r = Auto.novaAssinatura(E.dados, f.get('nome'), f.get('freq'), v, f.get('primeira'));
      else if (reativar) r = Auto.reativarAssinatura(E.dados, c.nome, f.get('primeira'), isFinite(v) ? v : undefined);
      else {
        const nome = String(f.get('nome')).trim();
        if (nome !== c.nome && !confirm('Renomear "' + c.nome + '" para "' + nome + '"? O nome muda no cadastro, nos preços e em todos os lançamentos (histórico inclusive).')) return;
        r = Auto.editarAssinatura(E.dados, c.nome, { nome, valor: isFinite(v) ? v : undefined, dia: f.get('dia') }, E.hoje);
        if (r.ok) { const a = E.dados.assinaturas.find((x) => x.nome === nome); if (a) { a.categoria = String(f.get('categoria') || ''); a.cor = +f.get('cor') || 0; } }
      }
      if (!r.ok) { alert(r.erro); return; }
      d.close(); mudou();
    };
  }
  const descPlan = (it) => (it.tipo === 'Provisão' ? 'provisão em ' + mesBR(it.ini) : it.tipo === 'Anual' ? 'todo ano em ' + it.ini.slice(5, 7) + '/' : 'a cada ' + it.cada + (it.cada === 1 ? ' mês' : ' meses') + ' desde ' + mesBR(it.ini)) + (it.fim ? ' até ' + mesBR(it.fim) : '');
  function secaoPlanejados() {
    const its = Auto.lista(E.dados), mes0 = E.hoje.slice(0, 7);
    const prox = (it) => { for (let k = 0; k <= 36; k++) { const m = Motor.somaMes(mes0, k), v = Auto.valorMes(E.dados, it, m).valor; if (v > 0) return { m, v }; } return null; };
    const linha = (it) => { const p = prox(it); return `<div class="item" data-plan="${it.id}"><div class="d"><div>${esc(it.nome)}${it.ativo ? '' : '<span class="etq">inativo</span>'}${it.lancar ? `<span class="etq">lança · ${it.lancar}</span>` : ''}${it.caixinha ? `<span class="etq">${esc(it.caixinha)} paga</span>` : ''}</div><div>${esc(descPlan(it))}${p ? ' · próximo ' + mesBR(p.m) : ''}</div></div><div class="v">${brl2(it.valor)}</div></div>`; };
    return `<section class="painel"><h2>Gastos planejados</h2><p>Itens com "Lançar" viram provisões (<code>planejado: N</code>) nos próximos 12 meses, sozinhas a cada recálculo. Com caixinha que paga, o dinheiro sai dos aportes dela e nada é lançado.</p>
      <div class="lista" style="padding:0 4px">${its.length ? its.map(linha).join('') : '<div class="det" style="padding:8px 0">Nenhum planejado.</div>'}</div>
      <div class="seg" style="margin-top:8px"><button class="btn pri" id="btPlanNovo">+ Novo planejado</button></div></section>`;
  }
  function abrirPlanejado(id) {
    const novo = id === null, d = $('#dlg'); d.className = '';
    const it = novo ? { id: 0, nome: '', tipo: 'Recorrente', valor: '', cada: 6, ini: E.hoje.slice(0, 7), fim: '', grupo: '', caixinha: '', reajuste: 0, palavra: '', ativo: true, obs: '', lancar: 'Essencial', dia: 0 } : Auto.lista(E.dados).find((x) => x.id === id);
    if (!it) return;
    const caixas = [...new Set([...(E.dados.caixinhas || []).map((x) => x.nome || x.caixinha).filter(Boolean), it.caixinha].filter(Boolean))];
    d.innerHTML = `<form class="form" id="fmPlan"><h3>${novo ? 'Novo planejado' : 'Editar planejado'}</h3>
      <label>Nome<input name="nome" required value="${esc(it.nome)}"></label>
      <div class="lado"><label>Tipo<select name="tipo">${Auto.TIPOS.map((t) => `<option${t === it.tipo ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
      <label>Valor (R$)<input name="valor" inputmode="decimal" required value="${it.valor === '' ? '' : String(it.valor).replace('.', ',')}"></label></div>
      <div class="lado"><label>A cada (meses, só recorrente)<input name="cada" type="number" min="1" max="60" value="${it.cada || 1}"></label>
      <label>Dia do mês (vazio = último)<input name="dia" type="number" min="1" max="31" value="${it.dia || ''}"></label></div>
      <div class="lado"><label>Início<input name="ini" type="month" required value="${it.ini}"></label><label>Fim (opcional)<input name="fim" type="month" value="${it.fim}"></label></div>
      <div class="lado"><label>Grupo<input name="grupo" value="${esc(it.grupo)}"></label><label>Reajuste % ao ano<input name="reajuste" inputmode="decimal" value="${it.reajuste ? String(Math.round(it.reajuste * 10000) / 100).replace('.', ',') : ''}"></label></div>
      <div class="lado"><label>Caixinha que paga<input name="caixinha" list="lsCx" value="${esc(it.caixinha)}"></label><datalist id="lsCx">${caixas.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
      <label>Palavra no gasto real (vazio = nome)<input name="palavra" value="${esc(it.palavra)}"></label></div>
      <label>Lançar na lista de gastos<select name="lancar"><option value=""${it.lancar === '' ? ' selected' : ''}>Não lança</option><option${it.lancar === 'Essencial' ? ' selected' : ''}>Essencial</option><option${it.lancar === 'Escolha' ? ' selected' : ''}>Escolha</option></select></label>
      <label><span><input type="checkbox" name="ativo"${it.ativo ? ' checked' : ''}> Ativo</span></label>
      <div class="botoes">${novo ? '' : '<button type="button" class="btn perigo" id="btApagar">Remover</button>'}<button type="button" class="btn" id="btCancelar">Cancelar</button><button class="btn pri">Salvar</button></div></form>`;
    d.showModal(); $('#btCancelar', d).onclick = () => d.close();
    if (!novo) $('#btApagar', d).onclick = () => { if (confirm('Remover "' + it.nome + '"? As provisões futuras dele saem da lista de gastos.')) { Auto.removerItem(E.dados, it.id); d.close(); mudou(); } };
    $('#fmPlan', d).onsubmit = (ev) => {
      ev.preventDefault();
      const f = new FormData(ev.target), valor = lerNum(f.get('valor')), rj = String(f.get('reajuste') || '').trim();
      if (!isFinite(valor)) { alert('Valor inválido'); return; }
      const r = Auto.salvarItem(E.dados, { id: novo ? 0 : it.id, nome: f.get('nome'), tipo: f.get('tipo'), valor, cada: f.get('cada'), dia: f.get('dia'), ini: f.get('ini'), fim: f.get('fim'),
        grupo: f.get('grupo'), caixinha: f.get('caixinha'), palavra: f.get('palavra'), lancar: f.get('lancar'), ativo: f.get('ativo') === 'on', obs: it.obs, reajuste: rj === '' ? 0 : (lerNum(rj) || 0) / 100 });
      if (!r.ok) { alert(r.erro); return; }
      Auto.sincronizarPlanejados(E.dados, E.hoje, { soId: r.id, refazer: true });   // salvar o item acerta as linhas futuras
      d.close(); mudou();
    };
  }

  // ---------- eventos ----------
  document.addEventListener('click', async (ev) => {
    const tt = ev.target.closest('[data-tmes],[data-tcard]');
    if (tt) { E.tendSel = tt.dataset.tmes || tt.dataset.tcard; render(); return; }
    const t = ev.target.closest('[data-pj],[data-cx],[data-assmes],[data-ass],[data-plan],[data-ctdif],[data-selp],[data-pacao],[data-ct],[data-ctaba],[data-ctop],[data-pg],[data-dir],[data-an],[data-es],[data-pa],[data-atualizarapp],[data-pmf],[data-temaacao],[data-co],[data-cot],[data-pv],[data-ini],[data-ac],[data-ds],[data-ap],[data-pl],[data-cv],[data-irmes],[data-ano],[data-ir],[data-mes],[data-lista],[data-filtro],[data-gasto],[data-renda],[data-ajuste],[data-pago],[data-acao],#fecharAviso,#ctMsg,button');
    if (!t) return;
    if (t.id === 'fecharAviso') { avisoTxt = ''; render(); return; }
    if (t.id === 'ctMsg') { E.ct.msg = ''; render(); return; }
    if (t.dataset.ctdif) {
      const S = Cartoes.carregar(E.dados, E.hoje);
      if (t.dataset.ctdif === '+') Cartoes.atualizarValor(S, t.dataset.id); else Cartoes.voltarValor(S, t.dataset.id);
      E.ct.msg = t.dataset.ctdif === '+' ? 'Valor atualizado.' : 'Valor voltou ao que foi pago.'; E.ct.chave = null; mudou(); return;
    }
    if (t.dataset.cx) { if (TelaCaixinhas.acao(ctxVirada(), t.dataset.cx, t)) return; }
    if (t.dataset.vir) { TelaVirada.acao(ctxVirada(), t.dataset.vir); return; }
    if (t.dataset.assmes !== undefined) { const n = +t.dataset.assmes; E.assMes = n === 0 ? '' : Motor.somaMes(E.assMes || E.hoje.slice(0, 7), n); render(); return; }
    if (t.dataset.ass !== undefined) { abrirAssinatura(+t.dataset.ass); return; }
    if (t.dataset.atualizarapp) { ev.preventDefault(); atualizarApp(); return; }
    if (t.dataset.pmf) { ev.preventDefault(); E.fPainel = t.dataset.pmf === 'tudo' ? '' : t.dataset.pmf; render(); return; }
    if (t.dataset.temaacao) {
      ev.preventDefault(); const tm = temaAtual(), T = E.dados.temas;
      if (t.dataset.temaacao === 'copiar') { const nome = prompt('Nome do tema novo:', tm.nome + ' (meu)'); if (nome && !T[nome]) { T[nome] = JSON.parse(JSON.stringify(tm.t || {})); try { localStorage.setItem(CHAVE_TEMA, nome); } catch (e) { /* */ } } }
      else if (t.dataset.temaacao === 'apagar' && Object.keys(T).length > 1 && confirm('Apagar o tema "' + tm.nome + '"?')) { delete T[tm.nome]; try { localStorage.removeItem(CHAVE_TEMA); } catch (e) { /* */ } if (E.dados.tema === tm.nome) E.dados.tema = Object.keys(T)[0]; }
      salvarLocal(); agendarEnvio(); aplicarTema(); render(); return;
    }
    if (t.dataset.ini) { ev.preventDefault(); TelaInicio.acao(ctxVirada(), t.dataset.ini); return; }
    if (t.dataset.pj) { ev.preventDefault(); if (TelaProjecao.acao(ctxVirada(), t.dataset.pj)) return; }
    if (t.dataset.pv) { ev.preventDefault(); if (TelaPrevisao.acao(ctxVirada(), t.dataset.pv)) return; }
    if (t.dataset.cot) { ev.preventDefault(); if (t.dataset.cot === 'hist') E.cot = { hist: true }; atualizarCotacoes(false); return; }
    if (t.dataset.co) { ev.preventDefault(); if (TelaCorrelacao.acao(ctxVirada(), t.dataset.co)) return; }
    if (t.dataset.pa) { ev.preventDefault(); if (TelaPlanejados.acao(ctxVirada(), t.dataset.pa)) return; }
    if (t.dataset.plan !== undefined) { abrirPlanejado(+t.dataset.plan); return; }
    if (t.dataset.selp) { E.ct.selP = t.dataset.selp; render(); return; }
    if (t.dataset.pacao) { acaoParcela(t.dataset.pacao); return; }
    if (t.dataset.ct) { E.ct.sel[t.dataset.ct] = !E.ct.sel[t.dataset.ct]; render(); return; }
    if (t.dataset.ctaba) { E.ct.aba = t.dataset.ctaba; E.ct.chave = null; E.ct.msg = ''; render(); if (E.ct.aba === '#Pagos') window.scrollTo(0, document.body.scrollHeight); return; }
    if (t.dataset.ctop) {
      const o = prefsCt(); const k = t.dataset.ctop;
      if (k === 'comp') o.tudo = false; else if (k === 'tudo') o.tudo = true; else o[k] = !o[k];
      try { localStorage.setItem(CHAVE_CT, JSON.stringify(o)); } catch (e) { /* */ }
      render(); return;
    }
    if (t.dataset.pg) { verPagamento(t.dataset.pg); return; }
    if (t.dataset.an) { if (TelaAnalises.acao(ctxVirada(), t.dataset.an)) return; }
    if (t.dataset.cv) { ev.preventDefault(); if (TelaCV.acao(ctxVirada(), t.dataset.cv)) return; }
    if (t.dataset.pl) { ev.preventDefault(); if (TelaPlano.acao(ctxVirada(), t.dataset.pl)) return; }
    if (t.dataset.ap) { ev.preventDefault(); if (TelaAporte.acao(ctxVirada(), t.dataset.ap)) return; }
    if (t.dataset.ds) { ev.preventDefault(); if (TelaDesejos.acao(ctxVirada(), t.dataset.ds)) return; }
    if (t.dataset.ac) { ev.preventDefault(); if (TelaAcertos.acao(ctxVirada(), t.dataset.ac)) return; }
    if (t.dataset.es) { ev.preventDefault(); if (TelaEstrat.acao(ctxVirada(), t.dataset.es)) return; }
    if (t.dataset.dir) { E.dir = t.dataset.dir; try { localStorage.setItem(CHAVE_DIR, E.dir); } catch (e) { /* */ } render(); return; }
    if (t.dataset.irmes) { E.mes = t.dataset.irmes; if (E.aba !== 'painel' && E.aba !== 'lancamentos' && E.aba !== 'fluxo') E.aba = 'painel'; render(); return; }
    if (t.dataset.ano) { E.mes = (+E.mes.slice(0, 4) + +t.dataset.ano) + E.mes.slice(4); render(); return; }
    if (t.dataset.ir) { ev.preventDefault(); E.aba = t.dataset.ir; render(); window.scrollTo(0, 0); return; }
    if (t.dataset.mes !== undefined) { const n = +t.dataset.mes; E.mes = n === 0 ? E.hoje.slice(0, 7) : Motor.somaMes(E.mes, n); render(); return; }
    if (t.dataset.lista) { E.lista = t.dataset.lista; render(); return; }
    if (t.dataset.filtro) { E.filtro = t.dataset.filtro; render(); return; }
    if (t.dataset.gasto !== undefined) { abrirGasto(+t.dataset.gasto); return; }
    if (t.dataset.renda !== undefined) { abrirRenda(+t.dataset.renda); return; }
    if (t.dataset.ajuste) { editarEntrada('ajuste', t.dataset.ajuste); return; }
    if (t.dataset.pago) { editarEntrada('pago', t.dataset.pago); return; }
    if (t.dataset.acao === 'naconta' && E.mes === E.hoje.slice(0, 7)) { mostrarNaConta(); return; }
    if (t.dataset.acao === 'cartoes') { E.aba = 'cartoes'; render(); window.scrollTo(0, 0); return; }
    if (t.dataset.acao === 'custovida') { mostrarCustoVida(); return; }
    if (t.dataset.acao === 'projecao') { mostrarProjecao(); return; }
    if (t.dataset.acao === 'ritmo') { E.aba = 'lancamentos'; E.lista = 'gastos'; E.filtro = 'consumo'; render(); window.scrollTo(0, 0); return; }
    switch (t.id) {
      case 'fab': case 'btNovoGasto': if (!E.dados) E.dados = dadosVazios(); if (E.aba === 'lancamentos' && E.lista === 'renda') abrirRenda(); else abrirGasto(); break;
      case 'btAssNova': abrirAssinatura(null); break;
      case 'btAssConf': E.assConf = E.assConf ? null : Auto.conferirAssinaturas(E.dados); render(); break;
      case 'btPlanNovo': abrirPlanejado(null); break;
      case 'btAjustar': ajustarConta(); break;
      case 'btCtSalvar': salvarCartao(); break;
      case 'btImportar': try { sessionStorage.setItem('financas.imp', String(Date.now())); } catch (e) { /* */ } impSt('Abrindo o seletor de arquivos…'); $('#arqXlsm').click(); break;
      case 'btExportarCsv': {
        if (!E.dados) break;
        const z = Exportar.zip(Exportar.gerar(E.dados, E.hoje)), u = URL.createObjectURL(new Blob([z], { type: 'application/zip' })), a = document.createElement('a');
        a.href = u; a.download = 'financas-para-planilha-' + E.hoje + '.zip'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000);
        break;
      }
      case 'btBackup': baixarBackup(); break;
      case 'btRestaurar': $('#arqJson').click(); break;
      case 'btVoltarBkp': { const b = backupsLista()[+$('#selBkp').value]; if (b && confirm('Voltar os dados para a cópia de ' + dataBR(b.dia) + '? O que mudou depois dela se perde (baixe um backup antes, se quiser).')) { E.dados = b.dados; Auto.log(E.dados, 'Voltou para a cópia automática de ' + b.dia); mudou(); aplicarTema(); } break; }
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
    if (ev.target.id === 'ctConta') { E.ct.conta = ev.target.value; conferirConta(false); return; }
    if (ev.target.id === 'ctApp') { E.ct.app[E.ct.aba] = ev.target.value; conferirApp(false); return; }
    if (ev.target.id === 'ctSaiu') { E.ct.saiuManual = ev.target.value.trim() !== ''; return; }
    if (ev.target.dataset && ev.target.dataset.fl === 'Min') { E['f' + ev.target.dataset.fl] = ev.target.value; const pos = ev.target.selectionStart; render(); const q = document.querySelector('[data-fl=Min]'); if (q) { q.focus(); q.setSelectionRange(pos, pos); } return; }
    if (ev.target.id === 'busca') {
      E.busca = ev.target.value;
      const pos = ev.target.selectionStart;
      render();
      const b = $('#busca'); if (b) { b.focus(); b.setSelectionRange(pos, pos); }
    }
  });
  document.addEventListener('change', (ev) => {
    if (ev.target.dataset && ev.target.dataset.cxin) { TelaCaixinhas.entrada(ctxVirada(), ev.target); return; }
    if (ev.target.dataset && ev.target.dataset.plin) { TelaPlano.entrada(ctxVirada(), ev.target); return; }
    if (ev.target.dataset && ev.target.dataset.apin) { TelaAporte.entrada(ctxVirada(), ev.target); return; }
    if (ev.target.dataset && ev.target.dataset.dsin) { TelaDesejos.entrada(ctxVirada(), ev.target); return; }
    if (ev.target.dataset && ev.target.dataset.fl && ev.target.dataset.fl !== 'Min') { E['f' + ev.target.dataset.fl] = ev.target.value; render(); return; }
    if (ev.target.dataset && ev.target.dataset.nota) { const k = ev.target.dataset.nota, v = ev.target.value.trim(); E.dados.notasMes = E.dados.notasMes || {}; if (v) E.dados.notasMes[k] = v; else delete E.dados.notasMes[k]; salvarLocal(); agendarEnvio(); return; }
    if (ev.target.dataset && ev.target.dataset.pvin) { TelaPrevisao.entrada(ctxVirada(), ev.target); return; }
    if (ev.target.dataset && ev.target.dataset.coin) { TelaCorrelacao.entrada(ctxVirada(), ev.target); return; }
    if (ev.target.dataset && ev.target.dataset.pain) { TelaPlanejados.entrada(ctxVirada(), ev.target); return; }
    if (ev.target.dataset && ev.target.dataset.acin) { TelaAcertos.entrada(ctxVirada(), ev.target); return; }
    if (ev.target.dataset && ev.target.dataset.esin) { TelaEstrat.entrada(ctxVirada(), ev.target); return; }
    if (ev.target.dataset && ev.target.dataset.anin) { TelaAnalises.entrada(ctxVirada(), ev.target); return; }
    if (ev.target.dataset && ev.target.dataset.sain) { TelaSaude.entrada(ctxVirada(), ev.target); return; }
    if (ev.target.dataset && ev.target.dataset.lbin) { TelaLiberdade.entrada(ctxVirada(), ev.target); return; }
    if (ev.target.id === 'ctConta' && ev.target.value.trim()) conferirConta(true);
    if (ev.target.id === 'ctApp' && ev.target.value.trim()) conferirApp(true);
    if (ev.target.dataset && ev.target.dataset.tema) { const tm = temaAtual(); if (tm.t) { tm.t[ev.target.dataset.tema] = ev.target.value; salvarLocal(); agendarEnvio(); aplicarTema(); render(); } return; }
    if (ev.target.id === 'selTema') { try { localStorage.setItem(CHAVE_TEMA, ev.target.value); } catch (e) { /* */ } aplicarTema(); render(); }
    if (ev.target.id === 'arqXlsm' && ev.target.files[0]) { const f = ev.target.files[0]; ev.target.value = ''; importarXlsm(f); }
    if (ev.target.id === 'arqJson' && ev.target.files[0]) restaurarBackup(ev.target.files[0]);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (hojeISO() !== E.hoje) { recalcular(); render(); }
    if (E.usuario && !E.pendente) sincronizar(false);
    checarVersao();
  });

  // ---------- versão do app (GitHub Pages guarda a página em cache: busca a publicada sem cache e recarrega por um endereço novo) ----------
  async function versaoPublicada() {
    const r = await fetch(location.pathname + '?checar=' + Date.now(), { cache: 'no-store' });
    const m = (await r.text()).match(/window\.VERSAO_APP = '([^']*)'/); return m ? m[1] : '';
  }
  async function checarVersao() {
    try { const v = await versaoPublicada(); E.versaoNova = v && v !== window.VERSAO_APP ? v : ''; if (E.versaoNova) render(); } catch (e) { /* sem rede */ }
  }
  async function atualizarApp() {
    E.versaoMsg = 'Procurando versão nova…'; render();
    let v = ''; try { v = await versaoPublicada(); } catch (e) { E.versaoMsg = 'Sem conexão para checar.'; render(); return; }
    if (v && v === window.VERSAO_APP) { E.versaoMsg = 'Já está na versão mais nova (' + v + ').'; E.versaoNova = ''; render(); return; }
    location.replace(location.pathname + '?v=' + Date.now());
  }
  if (/[?&]v=\d/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);

  // ---------- início ----------
  // Campos de arquivo fixos no <body>, fora do que o render() refaz: no celular a página vai para segundo plano
  // com o seletor aberto e, na volta, um render (ex.: evento do login do Supabase) apagava o campo antes do "change".
  if (!document.getElementById('arqXlsm')) document.body.insertAdjacentHTML('beforeend', '<input type="file" id="arqXlsm" hidden><input type="file" id="arqJson" accept=".json,application/json" hidden>');
  E.dados = carregarLocal() || dadosVazios();
  aplicarTema();
  recalcular();
  render();
  setTimeout(checarVersao, 3000);
  let tRes = null;
  window.addEventListener('resize', () => { clearTimeout(tRes); tRes = setTimeout(() => { if (E.aba === 'painel' && E.res) desenharRitmo(); }, 150); });
  iniciarSupa().then(render).catch((e) => console.error(e));
})();
