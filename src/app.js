/* Minhas finanças — app web (porte do Gastos.xlsm). Sem framework. */
(function () {
  'use strict';
  const $ = (s, el) => (el || document).querySelector(s);
  const CHAVE_LOCAL = 'financas.dados.v1';
  const CHAVE_SUPA = 'financas.supabase';
  const CHAVE_TEMA = 'financas.tema';
  const CHAVE_CT = 'financas.cartoes.opcoes';
  const CHAVE_DIR = 'financas.direita', CHAVE_DIR2 = 'financas.baixo', CHAVE_EXF = 'financas.extratoTipo';
  // v0.62 · gráficos do Hoje num seletor só, embaixo do Ritmo e na largura toda. Pareto virou a linha de 80% do Grupos;
  // Na conta abre tocando no cartão Gasto do mês; Notas do mês foram para o Extrato
  // v0.89 · 8 gráficos no Hoje: 12 meses abre tocando no cartão das caixinhas; 12 meses, Marcos e Monte Carlo continuam no Futuro
  const GRAF = [['grupos', 'Grupos'], ['fluxo', 'Fluxo'], ['calor', 'Calor'], ['parcelas', 'Parcelas'], ['plano', 'Previsto'], ['carteira', 'Carteira'], ['saude', 'Saúde'], ['risco', 'Risco']];
  const GRAF_K = GRAF.map((x) => x[0]);
  // v1.22 · no Hoje ficam à vista os gráficos do mês; os que têm tela própria no Futuro abrem pelo botão "Mais" [ícone, o que é]
  const GRAF_MAIS = { parcelas: ['cartao', 'o que falta pagar, mês a mês'], plano: ['cal', 'o que já está previsto nos próximos meses'], carteira: ['pizza', 'cada classe contra a meta'], saude: ['coracao', 'reserva, parcelas e poupança'], risco: ['rede', 'quanto cada classe balança'] };
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  // formas de pagamento vêm dos cartões e contas configurados (Cartoes.formas); item 36: sem BTG/Nubank fixos aqui
  const formasEd = (atual) => { let f; try { f = Cartoes.formas(E.dados); } catch (e) { f = ['PIX', 'Dinheiro']; } const l = f.concat(['Assinatura', 'Reserva', 'Investimento']); if (atual && !l.includes(atual)) l.push(atual); return l; };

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
  // v1.14 · reais e centavos de um valor: arredonda para o centavo ANTES de separar (12,996 é 13,00, e não 12,00)
  const centavos = (v) => { const t = Math.round(Math.abs(+v || 0) * 100); return { neg: v < 0 && t > 0, i: Math.floor(t / 100), c: String(t % 100).padStart(2, '0') }; };
  function hojeISO() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  const lerNum = (s) => (String(s || '').trim() === '' ? 0 : Motor.lerValor(s));

  // ---------- estado ----------
  const E = {
    dados: null, res: null, hoje: hojeISO(), mes: null, aba: 'painel', lista: 'gastos', filtro: (() => { try { return localStorage.getItem(CHAVE_EXF) || 'tudo'; } catch (e) { return 'tudo'; } })(), busca: '',
    supa: null, usuario: null, baseRemota: null, pendente: false, statusSync: 'só neste aparelho',
    ct: { aba: '', sel: {}, app: {}, conta: '', msg: '' }, dir: (() => { try { const d = localStorage.getItem(CHAVE_DIR), d2 = localStorage.getItem(CHAVE_DIR2); return GRAF_K.includes(d) ? d : GRAF_K.includes(d2) ? d2 : 'grupos'; } catch (e) { return 'grupos'; } })(),
  };

  function dadosVazios() {
    return { versao: 1, gastos: [], renda: [], entradas: { ajuste: {}, pago: {} }, ganhos: [], caixinhas: [], caixinhasPct: [], planoCongelado: [], percentuais: [], faseProj: '', caixinhasSaldo: [], acertos: [], cartoes: { pagamentos: [], alocacoes: [], conferencias: [] } };
  }
  // o texto do localStorage que esta aba leu ou gravou por último (undefined = ainda não leu): é como ela percebe que outra aba gravou
  let ultimoLS;
  function carregarLocal() {
    try { const s = localStorage.getItem(CHAVE_LOCAL); ultimoLS = s; if (s) return JSON.parse(s); } catch (e) { /* sem storage */ }
    return null;
  }
  // Grava E.dados neste navegador. Devolve false quando outra aba gravou antes e esta não pode passar por cima
  // (aí esta aba carrega a versão de lá e avisa; quem chamou não segue com o envio).
  // auto = a mudança é só automática (recalcular): num conflito ela se refaz sobre a versão da outra aba, sem cópia nem alarme.
  // v1.13 · identificador fixo (uid) dos gastos, rendas e entradas: quem não tem ganha ao gravar. Na primeira vez neste
  // navegador fica uma cópia de segurança de como estava (Configurações › Cópias).
  const CHAVE_UIDS = 'financas.uids.v1';
  // novos = a gravação vem de uma ação da pessoa (mudou): o que está sem uid acabou de ser lançado e ganha uid sorteado,
  // desde que a migração deste navegador já tenha acontecido (antes dela, os antigos precisam do uid pelo conteúdo).
  function garantirUids(novos) {
    if (!E.dados) return;
    const falta = ['gastos', 'renda', 'ganhos'].some((k) => Array.isArray(E.dados[k]) && E.dados[k].some((x) => x && typeof x === 'object' && !x.uid));
    if (!falta) return;
    let ja = null; try { ja = localStorage.getItem(CHAVE_UIDS); } catch (e) { /* */ }
    if (!ja && Sincro.temDados(E.dados)) { guardarCopia(JSON.parse(JSON.stringify(E.dados)), 'antes do identificador fixo dos lançamentos'); try { localStorage.setItem(CHAVE_UIDS, new Date().toISOString()); } catch (e) { /* */ } }
    Juntar.garantirIds(E.dados, !!(novos && ja));
  }
  function salvarLocal(auto) {
    garantirUids();
    let antes = null; try { antes = localStorage.getItem(CHAVE_LOCAL); } catch (e) { /* */ }
    const dec = Sincro.decidirGravarAba(antes, ultimoLS, E.dados);
    if (dec !== 'gravar') { usarDadosDeOutraAba(antes, dec === 'conflito' && !auto); return false; }
    backupDiario(antes);                                       // guarda como estava ANTES da 1ª mudança do dia
    // v1.12 · os dados vêm antes das cópias: sem espaço, apaga as cópias mais antigas e tenta de novo. Se ainda não couber,
    // devolve false (não envia nem marca a base), para a versão velha deste navegador não subir depois por cima da nuvem.
    const s = JSON.stringify(E.dados);
    for (;;) {
      try { localStorage.setItem(CHAVE_LOCAL, s); ultimoLS = s; return true; } catch (e) {
        const L = backupsLista();
        if (L.length) { L.pop(); try { if (L.length) localStorage.setItem(CHAVE_BKP, JSON.stringify(L)); else localStorage.removeItem(CHAVE_BKP); continue; } catch (e2) { /* segue para o aviso */ } }
        aviso('Não deu para salvar neste navegador (sem espaço): ' + e.message + '. A mudança está só na tela; exporte um backup em Configurações.'); return false;
      }
    }
  }
  // Backup automático (ModuloSeguranca): 1 cópia por dia neste navegador, guarda as 5 mais recentes.
  // Desde a v0.69 também guarda cópias de segurança (até 3) antes de trocar uma versão dos dados por outra (nuvem, outra aba).
  const CHAVE_BKP = 'financas.backups';
  function backupsLista() { try { return JSON.parse(localStorage.getItem(CHAVE_BKP) || '[]'); } catch (e) { return []; } }
  function gravarBackups(L) { while (L.length) { try { localStorage.setItem(CHAVE_BKP, JSON.stringify(L)); return true; } catch (e) { L.pop(); } } return false; }
  function backupDiario(antes) {
    const dia = hojeISO(), L = backupsLista(); if (Sincro.temDiaria(L, dia)) return;
    let d = null; try { d = antes ? JSON.parse(antes) : null; } catch (e) { d = null; } if (!d || !d.gastos || !d.gastos.length) return;
    gravarBackups(Sincro.comCopia(L, d, dia));
  }
  function guardarCopia(dados, motivo) {
    const h = new Date(), hora = String(h.getHours()).padStart(2, '0') + ':' + String(h.getMinutes()).padStart(2, '0');
    gravarBackups(Sincro.comCopia(backupsLista(), dados, hojeISO(), motivo, hora));
  }
  // ---------- outra aba deste navegador ----------
  // texto = o que está no localStorage agora; conflito = esta aba também tinha mudado (a versão dela vai para as cópias)
  function usarDadosDeOutraAba(texto, conflito) {
    let d = null; try { d = JSON.parse(texto); } catch (e) { d = null; }
    if (!d) return;
    if (conflito) guardarCopia(E.dados, 'versão desta aba antes de carregar a de outra aba');
    E.dados = d; ultimoLS = texto; E.outraAbaEspera = false;
    const st = estadoSync(); E.baseRemota = st.base; E.pendente = st.pendente;
    aplicarTema(); recalcular();
    aviso(conflito ? 'Os dados foram mudados em outra aba deste navegador. Esta aba carregou a versão de lá e a sua última mudança não foi salva (ficou nas cópias automáticas, em Config). Refaça a mudança aqui.' : 'Dados atualizados com o que mudou em outra aba.');
  }
  const algumDialogoAberto = () => [...document.querySelectorAll('dialog')].some((d) => d.open);
  // outra aba gravou: carrega já, ou espera o diálogo aberto fechar (o diálogo mexe nos objetos de agora)
  function recarregarDeOutraAba() {
    let s = null; try { s = localStorage.getItem(CHAVE_LOCAL); } catch (e) { return; }
    if (s === null || s === ultimoLS) { E.outraAbaEspera = false; return; }
    const dec = Sincro.decidirGravarAba(s, ultimoLS, E.dados);
    if (dec === 'gravar') { ultimoLS = s; E.outraAbaEspera = false; return; }   // mesmo conteúdo
    usarDadosDeOutraAba(s, dec === 'conflito');
  }
  // antes de gravar o que um diálogo editou: se outra aba gravou enquanto ele estava aberto, carrega a versão de lá primeiro
  function dadosFrescos() { if (E.outraAbaEspera) recarregarDeOutraAba(); }
  // ---------- estado da sincronização (base e pendente ficam guardados neste navegador) ----------
  function estadoSync() { let s = null; try { s = localStorage.getItem(Sincro.CHAVE_SYNC); } catch (e) { /* */ } return Sincro.lerEstado(s, E.usuario && E.usuario.id); }
  function gravarSync() {
    const u = (E.usuario && E.usuario.id) || estadoSync().u;
    try { localStorage.setItem(Sincro.CHAVE_SYNC, Sincro.gravarEstado(u, E.baseRemota, E.pendente)); } catch (e) { /* */ }
  }
  let seqMudanca = 0;
  function marcarPendente(tipo) { seqMudanca++; E.pendente = Sincro.juntarPendente(E.pendente, tipo === 'auto' ? 'auto' : true); gravarSync(); }
  // Todo caminho que grava passa por aqui: carimba atualizadoEm, grava neste navegador, marca "falta subir" (guardado) e agenda o envio.
  // tipo 'auto' = mudança automática do recalcular (assinaturas, virada…), que se refaz sozinha em qualquer aparelho.
  function salvarEEnviar(tipo) {
    E.dados.atualizadoEm = new Date().toISOString();
    Uso.aoGravar(E.dados, tipo !== 'auto');                   // v1.19 · o uso do app vai de carona
    if (!salvarLocal(tipo === 'auto')) return false;
    marcarPendente(tipo);
    agendarEnvio();
    return true;
  }
  let nMudou = 0;                                             // v0.69 · conta as mudanças: o Desfazer só vale se nada mudou depois do apagar
  function mudou() {
    nMudou++;
    E.dados.atualizadoEm = new Date().toISOString();
    garantirUids(true);                                       // v1.15 · lançado agora: uid sorteado
    Uso.aoGravar(E.dados, true);
    const ok = salvarLocal();
    if (ok) {
      marcarPendente();
      recalcular();
      agendarEnvio();
    }
    render();
    return ok;
  }
  function recalcular() {
    E.hoje = hojeISO();
    if (!Sincro.temDados(E.dados)) { E.res = null; return; }   // v1.18 · só com renda, assinatura ou caixinha o app também já mostra as telas
    try {
      const au = Auto.atualizar(E.dados, E.hoje);              // assinaturas e planejados do Atualizar (começo da cascata)
      // v1.09 · a linha automática "Carteira: aportes" acompanha a conta nova (sobra do aporte na corretora) sem esperar uma ação na Carteira
      try { if (E.dados.carteira && typeof Aporte !== 'undefined') { const lin = () => JSON.stringify(E.dados.gastos.filter((g) => g.desc === Aporte.DESC_APORTES)); const a0 = lin(); Aporte.sincronizarGastos(E.dados); if (lin() !== a0) salvarEEnviar('auto'); } } catch (e) { /* carteira sem dados */ }
      if (au.mudou) { const x = au.assinaturas || {}; if (x.criadas) Auto.log(E.dados, (x.criadas === 1 ? '1 assinatura lançada sozinha' : x.criadas + ' assinaturas lançadas sozinhas')); if (au.planejados) Auto.log(E.dados, au.planejados + (au.planejados === 1 ? ' mudança' : ' mudanças') + ' nas provisões dos planejados'); salvarEEnviar('auto'); }
      try {                                                   // v0.39: "pago com caixinha" vira campo do gasto (marca nas Observações e resgate "cobre:" saem)
        const mg = Caixinhas.migrarPagosCx(E.dados);
        if (mg) { if (mg.marcados || mg.resgates || mg.separados || mg.soltos) Auto.log(E.dados, 'Pago com caixinha: ' + mg.marcados + (mg.marcados === 1 ? ' gasto marcado, ' : ' gastos marcados, ') + mg.resgates + (mg.resgates === 1 ? ' resgate absorvido' : ' resgates absorvidos') + (mg.separados ? ', ' + mg.separados + (mg.separados === 1 ? ' gasto separado' : ' gastos separados') : '') + (mg.soltos ? ', ' + mg.soltos + (mg.soltos === 1 ? ' resgate ficou como resgate' : ' resgates ficaram como resgate') : '')); salvarEEnviar('auto'); }
      } catch (e) { console.error(e); }
      if (Cartoes.atribuirIDs(E.dados)) salvarEEnviar('auto');       // compra nova no cartão ganha ID (AtribuirIDs)
      try {                                                   // Virada: mês novo recalibra o Modelo do Ritmo (RecalibrarModeloRitmo)
        const rc = Modelo.recalibrarSeMesNovo(E.dados, E.hoje);
        if (rc.feito) { E.viradaMsg = 'Modelo do Ritmo recalibrado com ' + rc.meses + ' meses.'; Auto.log(E.dados, E.viradaMsg); salvarEEnviar('auto'); }
      } catch (e) { console.error(e); }
      E.res = Motor.calcular(E.dados, E.hoje);
      try {                                                   // Atualizar: aportes de caixinha ainda não transferidos voltam a % x base (CxSincronizarAportes)
        if (Caixinhas.sincronizarAportes(E.dados, E.res.renda, E.hoje)) { salvarEEnviar('auto'); E.res = Motor.calcular(E.dados, E.hoje); }
      } catch (e) { console.error(e); }
      try {                                                   // Liberdade: foto do mês (RegistrarMes), só se os dados já trazem a Liberdade
        if (E.dados.liberdade && Liberdade.registrarMes(E.dados, Liberdade.calcular(E.dados, E.res, E.hoje), E.hoje)) salvarEEnviar('auto');
      } catch (e) { console.error(e); }
      try {                                                   // Virada: plano do mês congela sozinho (dia 7) e o mês anterior fecha
        const vr = Virada.aoAtualizar(E.dados, E.res, E.hoje, TelaVirada.agoraISO());
        if (vr.mudou) { if (vr.plano) Auto.log(E.dados, 'Orçamento do mês congelado'); if (vr.fechamento && vr.fechamento.mudou) Auto.log(E.dados, 'Fechamentos atualizados'); salvarEEnviar('auto'); }
        if (vr.fechamento && vr.fechamento.resumo) E.viradaResumo = vr.fechamento;
      } catch (e) { console.error(e); }
      try { E.proj = Projecao.calcular(E.dados, E.res); } catch (e) { console.error(e); E.proj = null; }
      // trocas de fase do Ritmo pela previsão ficam guardadas (bd_FaseProj da planilha)
      const fp = E.res.ritmo && E.res.ritmo.faseProjNovo;
      if (fp !== undefined && fp !== (E.dados.faseProj || '')) { E.dados.faseProj = fp; salvarEEnviar('auto'); }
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
    E.supa.auth.onAuthStateChange((_ev, sess) => { const u = sess ? sess.user : null; if ((u && u.id) === (E.usuario && E.usuario.id)) { E.usuario = u; return; } E.usuario = u; lerSyncGuardado(); ligarCanal(); render(); });
    lerSyncGuardado();
    if (E.usuario) await sincronizar(true);
    ligarCanal();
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
      Auto.log(E.dados, 'Cotações: ' + r.n + (r.n === 1 ? ' ativo' : ' ativos') + (r.corr ? ', correlação recalculada' : '') + (r.sem.length ? ', sem cotação: ' + r.sem.join(', ') : '') + (r.erros.length ? ', avisos: ' + r.erros.slice(0, 3).join('; ') : ''));
      if (salvarEEnviar('auto')) recalcular();
      E.cot = { msg: r.n + (r.n === 1 ? ' ativo atualizado' : ' ativos atualizados') + (r.corr ? ', correlação recalculada' : '') + (r.sem.length ? '. Sem cotação: ' + r.sem.join(', ') : '') + (r.erros.length ? '. Avisos: ' + r.erros.slice(0, 3).join('; ') : '') };
    } catch (e) {
      console.error(e);
      Auto.log(E.dados, 'Cotações falharam: ' + e.message);
      E.cot = { msg: 'Não consegui buscar cotações: ' + e.message + (/HTTP 401|JWT|authorization/i.test(e.message) ? ' → desligue "Verify JWT" nas Settings da função cotacoes.' : /HTTP 404|not found/i.test(e.message) ? ' → a função "cotacoes" não existe com esse nome.' : '') };
    }
    render();
  }
  // base e pendente guardados neste navegador (a base só vale para o mesmo usuário)
  function lerSyncGuardado() { const st = estadoSync(); E.baseRemota = st.base; E.pendente = st.pendente; }
  async function baixarRemoto() {
    const { data, error } = await E.supa.from('financas').select('dados, atualizado_em').eq('user_id', E.usuario.id).maybeSingle();
    if (error) throw error;
    return data;
  }
  // Ao abrir e ao voltar ao app. Decide pela base guardada (o atualizado_em da nuvem na última sincronização) e pelo
  // "falta subir" guardado, não pelos relógios dos aparelhos (Sincro.decidirSincronizar).
  // silencioso = conferência de fundo (sinal de outro aparelho ou checagem periódica): não mostra "sincronizando…"
  async function sincronizar(inicio, silencioso) {
    if (!E.supa || !E.usuario) return;
    try {
      if (!silencioso) { E.statusSync = 'sincronizando…'; renderSync(); }
      if (!inicio && E.baseRemota && !E.pendente) {           // nada mudou na nuvem: não baixa o JSON
        const q = await E.supa.from('financas').select('atualizado_em').eq('user_id', E.usuario.id).maybeSingle();
        if (q.error) throw q.error;
        if (q.data && Sincro.mesmoInstante(q.data.atualizado_em, E.baseRemota)) { if (!silencioso) { E.statusSync = 'salvo na nuvem'; renderSync(); } return; }
      }
      const r = await baixarRemoto();
      await aplicarDecisao(Sincro.decidirSincronizar({ local: E.dados, remoto: r, baseRemota: E.baseRemota, pendente: E.pendente }), r);
    } catch (e) { E.statusSync = 'erro na nuvem'; console.error(e); aviso('Sincronização: ' + (e.message || e)); }
    render();
  }
  // r = { dados, atualizado_em } da nuvem. Nenhuma versão é trocada por outra sem ficar uma cópia (exceto quando
  // a nuvem é a continuação do que está aqui).
  // v1.23 · janela aberta (saldo da caixinha, Quadro, "Foi gasto?"…): ela guarda o registro e a posição na lista de quando abriu.
  // Trocar os dados por baixo dela fazia o que se salvava sumir, ou cair em outro lançamento. A nuvem espera a janela fechar
  // (depoisDeOcupado). O Novo gasto não espera: ele lê os dados só na hora de gravar.
  const janelaPresa = () => [...document.querySelectorAll('dialog')].some((d) => d.open && !d.querySelector('#fmNovo'));
  async function aplicarDecisao(dec, r, nivel) {
    if ((dec === 'baixar' || dec === 'baixarComCopia' || dec === 'perguntar') && janelaPresa()) { sinalEspera = true; E.statusSync = 'esperando a janela fechar'; return; }
    if (dec === 'nada') { E.statusSync = 'salvo na nuvem'; return; }
    if (dec === 'base') { E.baseRemota = r.atualizado_em; E.pendente = false; gravarSync(); gravarBaseDados(r.atualizado_em, JSON.stringify(r.dados)); E.statusSync = 'salvo na nuvem'; return; }
    if (dec === 'enviar') { await enviarAgora(true, nivel, r ? r.atualizado_em : null); return; }
    if (dec === 'baixarComCopia') { guardarCopia(E.dados, 'deste aparelho antes de baixar da nuvem'); usarRemoto(r); return; }
    if (dec === 'baixar') { usarRemoto(r); return; }
    if (dec === 'perguntar') {
      // v0.76 · antes de perguntar, tenta juntar as duas versões a partir da última que este aparelho sincronizou
      const base = lerBaseDados();
      if (base) {
        let j = null; try { j = Juntar.juntar(base, E.dados, r.dados); } catch (e) { console.error(e); j = null; }
        if (j && j.ok) { await usarJuntado(j.dados, r, nivel); return; }
        if (j) console.warn('Não juntou sozinho:', j.conflitos);
      }
      const qual = await qualVersao(r);
      if (qual === '') { E.statusSync = 'não salvou: escolha qual versão fica'; return; }
      if (qual === 'local') { guardarCopia(r.dados, 'da nuvem, trocada pela deste aparelho'); await enviarAgora(true, nivel, r.atualizado_em); }
      else { guardarCopia(E.dados, 'deste aparelho, trocada pela da nuvem'); usarRemoto(r); }
    }
  }
  // as duas versões juntadas: fica uma cópia da deste aparelho, grava aqui e sobe (conferindo a nuvem de novo)
  async function usarJuntado(d, r, nivel) {
    guardarCopia(E.dados, 'deste aparelho antes de juntar com a nuvem');
    E.dados = d; E.dados.atualizadoEm = new Date().toISOString();
    E.baseRemota = r.atualizado_em; gravarBaseDados(r.atualizado_em, JSON.stringify(r.dados));
    E.pendente = true; seqMudanca++; gravarSync();
    Auto.log(E.dados, 'Mudanças deste aparelho juntadas com as de outro aparelho');
    salvarLocal(true); aplicarTema(); recalcular();
    E.statusSync = 'juntado com a nuvem';
    await enviarAgora((nivel || 0) >= 2, (nivel || 0) + 1);
  }
  function usarRemoto(r) {
    E.dados = r.dados; E.baseRemota = r.atualizado_em; E.pendente = false; gravarSync(); gravarBaseDados(r.atualizado_em, JSON.stringify(r.dados));
    salvarLocal(); aplicarTema(); recalcular(); E.statusSync = 'salvo na nuvem';
  }
  // conflito: a nuvem mudou em outro aparelho e este tem mudanças que não subiram. Devolve 'nuvem', 'local' ou '' (decidir depois)
  let perguntandoVersao = null;
  function qualVersao(r) {
    if (perguntandoVersao) return perguntandoVersao;
    const quando = (iso) => { const d = new Date(iso || ''); return isNaN(d) ? 'sem data' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); };
    perguntandoVersao = Pergunta.escolher({
      titulo: 'Os dados mudaram em outro aparelho',
      texto: 'A nuvem tem dados de ' + quando(r.dados && r.dados.atualizadoEm) + ', e este aparelho tem mudanças de ' + quando(E.dados && E.dados.atualizadoEm) + ' que ainda não subiram.\nSó uma das duas versões fica em uso. A outra fica guardada nas cópias automáticas deste aparelho (Config).',
      fechar: '',
      botoes: [{ v: '', t: 'Decidir depois' }, { v: 'local', t: 'Ficar com este aparelho' }, { v: 'nuvem', t: 'Ficar com a nuvem', tipo: 'pri' }],
    }).then((v) => { perguntandoVersao = null; return v; });
    return perguntandoVersao;
  }
  // ---------- v0.76 · base para juntar e tempo real ----------
  // base = a versão da nuvem que este aparelho conhece (instante baseRemota). Sem espaço no navegador, fica sem base
  // (aí, num conflito, o app pergunta como antes).
  function gravarBaseDados(em, txt) {
    // v1.23 · sem espaço, saem antes as cópias automáticas mais antigas (fica pelo menos uma): sem esta base, todo lançamento feito
    // nos dois aparelhos virava a pergunta "qual versão fica"
    for (;;) {
      try { localStorage.setItem(Sincro.CHAVE_BASE, '{"em":' + JSON.stringify(em || '') + ',"dados":' + txt + '}'); return; } catch (e) {
        const L = backupsLista();
        if (L.length > 1) { L.pop(); try { localStorage.setItem(CHAVE_BKP, JSON.stringify(L)); continue; } catch (e2) { /* */ } }
        try { localStorage.removeItem(Sincro.CHAVE_BASE); } catch (e2) { /* */ } return;
      }
    }
  }
  function lerBaseDados() { let s = null; try { s = localStorage.getItem(Sincro.CHAVE_BASE); } catch (e) { /* */ } return Sincro.lerBase(s, E.baseRemota); }
  // Canal do Supabase Realtime (broadcast): quem sobe avisa "mudou em X" (só o instante, sem dados); quem está com o app
  // aberto confere a data e baixa só se for nova. Sem configuração no Supabase. Se o canal cair, uma checagem leve da data
  // (a cada 30 s com o canal fora, 5 min com ele ligado) cobre.
  let canal = null, canalOk = false, tSinal = null, sinalEspera = false, ultimaChecagemNuvem = Date.now();
  function ligarCanal() {
    if (!E.supa || !E.usuario) { desligarCanal(); return; }
    if (canal && canal.u === E.usuario.id) return;
    desligarCanal();
    try {
      const c = E.supa.channel('financas-' + E.usuario.id, { config: { broadcast: { self: false } } });
      c.on('broadcast', { event: 'mudou' }, (m) => aoSinal(m && m.payload));
      c.subscribe((st) => { canalOk = st === 'SUBSCRIBED'; });
      c.u = E.usuario.id; canal = c;
    } catch (e) { console.error(e); canal = null; canalOk = false; }
  }
  function desligarCanal() { if (canal && E.supa) { try { E.supa.removeChannel(canal); } catch (e) { /* */ } } canal = null; canalOk = false; }
  function avisarOutros(em) { if (!canal) return; try { Promise.resolve(canal.send({ type: 'broadcast', event: 'mudou', payload: { em } })).catch(() => {}); } catch (e) { /* */ } }
  // ocupado = diálogo aberto ou digitando num campo da tela: trocar os dados agora apagaria o que está sendo digitado
  function ocupado() {
    if (algumDialogoAberto()) return true;
    const a = document.activeElement;
    return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.closest && a.closest('#app'));
  }
  function puxarNuvem() {
    sinalEspera = false; ultimaChecagemNuvem = Date.now();
    if (!E.usuario || document.visibilityState !== 'visible') return;
    if (E.pendente) enviar(false); else sincronizar(false, true);   // com mudança aqui: sobe conferindo (junta se preciso)
  }
  let sinaisRecentes = [];
  function aoSinal(p) {
    if (!E.usuario || !Sincro.sinalNovo(p, E.baseRemota)) return;
    // trava contra vai-e-vem (dois aparelhos refazendo mudanças automáticas um do outro): mais de 8 sinais em 1 min,
    // para de puxar por sinal até acalmar (a checagem leve continua)
    const t = Date.now(); sinaisRecentes = sinaisRecentes.filter((x) => t - x < 60e3).concat(t);
    if (sinaisRecentes.length > 8) { if (sinaisRecentes.length === 9) console.warn('Muitos sinais da nuvem: pausa'); return; }
    if (document.visibilityState !== 'visible') return;              // ao voltar para o app ele já confere a nuvem
    clearTimeout(tSinal);
    tSinal = setTimeout(() => { if (ocupado()) sinalEspera = true; else puxarNuvem(); }, 800);   // vários sinais seguidos = um download
  }
  function depoisDeOcupado() { if (sinalEspera) setTimeout(() => { if (sinalEspera && !ocupado()) puxarNuvem(); }, 50); }
  setInterval(() => {
    if (!E.usuario || document.visibilityState !== 'visible' || ocupado() || E.pendente) return;
    if (Date.now() - ultimaChecagemNuvem < (canalOk ? 300e3 : 30e3)) return;
    puxarNuvem();
  }, 10e3);

  let timerEnvio = null;
  function agendarEnvio() {
    if (!E.supa || !E.usuario) return;
    E.statusSync = 'salvando…'; renderSync();
    clearTimeout(timerEnvio);
    timerEnvio = setTimeout(() => { timerEnvio = null; enviar(false); }, 2000);   // junta digitações seguidas num envio só
  }
  // um envio por vez (timer, volta ao app e saída do app podem pedir juntos)
  let filaEnvio = Promise.resolve();
  function enviar(forcar) { const p = filaEnvio.then(() => enviarAgora(forcar)); filaEnvio = p.catch(() => {}); return p; }
  // v1.13 · esperado = o atualizado_em que a nuvem tem que ter na hora de gravar. A gravação só passa se ele não mudou
  // (outro aparelho pode ter subido entre a conferência e o envio); se mudou, confere de novo e junta. Sem linha na nuvem,
  // insere (se o outro aparelho inserir antes, também confere de novo). esperado null com forcar = sobrescreve (legado).
  async function enviarAgora(forcar, nivel, esperado) {
    if (!E.supa || !E.usuario) return;
    if (!forcar && !nivel && !E.pendente) { E.statusSync = 'salvo na nuvem'; renderSync(); return; }   // v1.23 · dois pedidos na fila: o segundo subia tudo de novo
    try {
      let semLinha = false;
      if (esperado === undefined) esperado = forcar ? E.baseRemota || null : null;
      if (!forcar) {
        // só a data (não o JSON inteiro): economiza tráfego do Supabase; baixa tudo só se a nuvem mudou desde a base
        const q = await E.supa.from('financas').select('atualizado_em').eq('user_id', E.usuario.id).maybeSingle();
        if (q.error) throw q.error;
        semLinha = !q.data; esperado = q.data ? q.data.atualizado_em : null;
        if (Sincro.decidirEnviar({ existeRemoto: !!q.data, remotoEm: q.data && q.data.atualizado_em, baseRemota: E.baseRemota }) === 'conferir') {
          const r = await baixarRemoto();
          const dec = Sincro.decidirSincronizar({ local: E.dados, remoto: r, baseRemota: E.baseRemota, pendente: E.pendente || true });
          if (dec !== 'enviar') { await aplicarDecisao(dec, r, nivel); render(); return; }
          semLinha = !r; esperado = r ? r.atualizado_em : null;
        }
      }
      const agora = new Date().toISOString(), seq = seqMudanca, txt = JSON.stringify(E.dados);   // foto do que sobe (vira a base para juntar)
      const linha = { user_id: E.usuario.id, dados: JSON.parse(txt), atualizado_em: agora };
      let error = null, passou = true;
      if (semLinha) {
        const q = await E.supa.from('financas').insert(linha).select('atualizado_em'); error = q.error;
        if (error && (error.code === '23505' || /duplicate|conflict/i.test(error.message || ''))) { error = null; passou = false; }
      } else if (esperado) {
        const q = await E.supa.from('financas').update({ dados: linha.dados, atualizado_em: agora }).eq('user_id', E.usuario.id).eq('atualizado_em', esperado).select('atualizado_em');
        error = q.error; if (!error) passou = Array.isArray(q.data) ? q.data.length > 0 : !!q.data;
      } else ({ error } = await E.supa.from('financas').upsert(linha));
      if (error) throw error;
      if (!passou) {                                            // a nuvem mudou no meio do caminho: confere e junta antes
        if ((nivel || 0) >= 3) throw new Error('a nuvem mudou enquanto este aparelho enviava; tente de novo');
        await enviarAgora(false, (nivel || 0) + 1); return;
      }
      E.baseRemota = agora; if (seq === seqMudanca) E.pendente = false;   // mudou algo durante o envio: continua pendente (o timer já está agendado)
      gravarSync(); gravarBaseDados(agora, txt); E.statusSync = 'salvo na nuvem';
      avisarOutros(agora);
    } catch (e) { E.statusSync = 'não salvou na nuvem'; aviso('Não salvou na nuvem: ' + (e.message || e)); }
    renderSync();
  }

  // ---------- avisos ----------
  let avisoTxt = '';
  let tAviso = null;
  // v0.69 · desfazer depois de apagar um gasto: por 6 s o aviso "Apagado · Desfazer" volta os dados como estavam (o mesmo registro, com o mesmo ID)
  let desfGasto = null, tDesf = null;
  function apagarGasto(i) {
    const g = E.dados.gastos[i], reg = Desfazer.apagar(E.dados, i); if (!reg) return;
    Auto.aoApagar(E.dados, g, E.hoje);   // v1.20 · a cobrança de assinatura ou o programado deste mês não volta sozinho
    const antes = E.dados, salvou = mudou();
    // v1.13 · se outra aba gravou primeiro (os dados daqui foram trocados pelos dela), não oferece Desfazer: ele voltaria a
    // versão antiga desta aba por cima do que a outra gravou
    if (!salvou || E.dados !== antes) { desfGasto = null; return; }
    desfGasto = Object.assign(reg, { dados: E.dados, n: nMudou });
    render(); clearTimeout(tDesf);
    tDesf = setTimeout(() => { desfGasto = null; const el = document.getElementById('toastDesf'); if (el) el.remove(); }, 6000);
  }
  function desfazerApagar() {
    const d = desfGasto; desfGasto = null; clearTimeout(tDesf);
    const volta = Desfazer.desfazer(d, !!d && d.dados === E.dados && d.n === nMudou);
    if (!volta) { aviso('Não deu para desfazer: os dados mudaram depois.'); return; }
    E.dados = volta; mudou(); aviso('Gasto de volta.');
  }
  const toastDesf = () => (desfGasto && desfGasto.dados === E.dados && desfGasto.n === nMudou ? `<div class="toast toast-desf" id="toastDesf" role="status"><span>Apagado${desfGasto.desc ? ' · ' + esc(desfGasto.desc) : ''}</span><button type="button" data-desfgasto="1">Desfazer</button></div>` : '');
  function aviso(t) { avisoTxt = t; render(); clearTimeout(tAviso); tAviso = setTimeout(() => { if (avisoTxt === t) { avisoTxt = ''; const el = document.getElementById('fecharAviso'); if (el) el.remove(); } }, 6000); }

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
  // cartão de prévia de um tema: fundo, destaque e cartão no estilo dele
  function temaCartao(n, atual) {
    const x = E.dados.temas[n] || {}, c = (k, d) => (/^#[0-9a-f]{6}$/i.test(x[k] || '') ? x[k] : d), dv = Temas.derivar(n, x), v = dv.vars, fundo = c('fundo', 'var(--bg)'), campo = c('campo', 'var(--card)'), acc = c('destaque', 'var(--acento)');
    const bg = (v['--bg-img'] ? v['--bg-img'] + ', ' : '') + fundo, rad = (v['--r-m'] || '12px').replace('px', '') * 0.6 + 'px';
    const q = `background-color:${v['--card-bg'] || campo};${v['--card-img'] ? 'background-image:' + v['--card-img'] + ';' : ''}border-radius:${rad};box-shadow:${v['--sombra'] ? v['--sombra'].replace(/(\d+)px/g, (m, a) => Math.max(1, Math.round(a * 0.4)) + 'px') : '0 0 0 1px rgba(0,0,0,.1)'}`;
    return `<button class="tm2-card${n === atual ? ' sel' : ''}" data-temapick="${esc(n)}" aria-label="Tema ${esc(n)}"><span class="tm2-pv" style="background:${bg}"><i class="tm2-h" style="background:${v['--hero-img'] || acc};border-radius:${rad}"><u style="background:${v['--acento-txt']}"></u></i><span class="tm2-q" style="${q}"><b style="background:${c('texto', 'var(--txt)')}"></b><b style="background:${v['--sub']};width:58%"></b><span class="tm2-pts"><em style="background:${v['--bom']}"></em><em style="background:${v['--ruim']}"></em><em style="background:${c('caixinha', 'var(--caixinha)')}"></em><em style="background:${c('assinatura', 'var(--assin)')}"></em></span></span></span><span class="tm2-n">${esc(n)}${n === atual ? '<svg viewBox="0 0 14 14" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 7.5 5.5 10.5 11.5 3.5"/></svg>' : ''}</span><span class="tm2-e">${dv.estilo}</span></button>`;
  }
  function aplicarTema(previa) {
    const nome = previa && E.dados.temas && E.dados.temas[previa] ? previa : temaAtual().nome, t = E.dados && E.dados.temas && E.dados.temas[nome] ? E.dados.temas[nome] : null, st = document.documentElement.style;
    Object.keys(PAPEIS).forEach((p) => { if (t && /^#[0-9a-f]{6}$/i.test(t[p] || '')) st.setProperty(PAPEIS[p], t[p]); else st.removeProperty(PAPEIS[p]); });
    Temas.CHAVES.forEach((k) => st.removeProperty(k));
    const dv = t && /^#[0-9a-f]{6}$/i.test(t.destaque || '') ? Temas.derivar(nome, t) : null;
    if (dv) Object.keys(dv.vars).forEach((k) => st.setProperty(k, dv.vars[k]));
    document.documentElement.dataset.estilo = dv ? dv.estilo : ''; document.documentElement.dataset.grupo = dv ? dv.grupo : '';
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = (t && t.destaque) || '#2F5D8A';
    document.documentElement.style.colorScheme = dv && dv.grupo === 'escuro' ? 'dark' : 'light';
  }



  // ---------- casca do app: seções, títulos, ícones ----------
  const sv = (d, extra) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra || ''}>${d}</svg>`;
  const ICN = {
    quadro: sv('<rect x="3.5" y="4" width="17" height="16" rx="2.5"/><path d="M9.2 4v16M14.8 4v16"/><path d="M5.6 8h1.6M11.2 8h1.6M11.2 11h1.6M16.8 8h1.6"/>'),
    hoje: sv('<path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z"/>'),
    extrato: sv('<path d="M7 4h10a1 1 0 0 1 1 1v15l-3-2-3 2-3-2-3 2V5a1 1 0 0 1 1-1z"/><path d="M9 9h6M9 13h4"/>'),
    planejar: sv('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".6" fill="currentColor"/>'),
    patrimonio: sv('<path d="M4 18 9.5 12l3.5 3 7-8"/><path d="M15 7h5v5"/>'),
    analises: sv('<path d="M5 20V11M10 20V5M15 20v-7M20 20v-4"/>'),
    mais: sv('<circle cx="6" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18" cy="12" r="1.3" fill="currentColor"/>'),
    config: sv('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
    baixo: sv('<path d="m6 9 6 6 6-6"/>', ' class="ic-baixo" stroke-width="2.4"'),
    mais1: sv('<path d="M12 5v14M5 12h14"/>', ' stroke-width="2.4"'),
    voltar: sv('<path d="m15 18-6-6 6-6"/>', ' stroke-width="2.4"'),
    seta: sv('<path d="m9 6 6 6-6 6"/>', ' class="hi-seta" stroke-width="2.4"'),
    ok: sv('<path d="m5 12.5 4.2 4.2L19 7"/>', ' stroke-width="2.6"'),
    alerta: sv('<path d="M12 7v6"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>', ' stroke-width="2.6"'),
    alvo: sv('<path d="M12 3v3M12 18v3M3 12h3M18 12h3"/><circle cx="12" cy="12" r="6"/>'),
    cartao: sv('<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h3"/>'),
    cx: sv('<path d="M5 9h14v9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M4 9l2-4h12l2 4M10 13h4"/>'),
    cal: sv('<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M9 3v4M15 3v4"/>'),
    repetir: sv('<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>'),
    pessoas: sv('<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0M16 4.5a3.2 3.2 0 0 1 0 6.2M18 14.5a6 6 0 0 1 3 5.5"/>'),
    estrela: sv('<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>'),
    virada: sv('<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v4h-4"/>'),
    pizza: sv('<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>'),
    moeda: sv('<circle cx="12" cy="12" r="8.5"/><path d="M14.5 9.2c-.5-.9-1.5-1.4-2.6-1.4-1.5 0-2.6.8-2.6 2 0 2.8 5.4 1.5 5.4 4.3 0 1.2-1.2 2.1-2.8 2.1-1.2 0-2.3-.6-2.8-1.6M12 6.3v1.5M12 16.2v1.5"/>'),
    rede: sv('<circle cx="6" cy="7" r="2.2"/><circle cx="18" cy="7" r="2.2"/><circle cx="12" cy="17" r="2.2"/><path d="M8 8.2l2.8 6.8M16 8.2l-2.8 6.8M8.2 7h7.6"/>'),
    coracao: sv('<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/>'),
    voo: sv('<path d="M3 17h18M5 13.5l3.2-.8L12 6l2 .4-1.6 5.2 4.6-1.2 1.6-2 1.4.4-1 3.6-12.6 3.4z"/>'),
    tabela: sv('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 9.5v10"/>'),
    fluxo: sv('<path d="M3 6h5c4 0 4 12 8 12h5M3 18h5c1.6 0 2.5-1.8 3.3-4M13 10c.8-2.2 1.6-4 3-4h5"/>'),
    calor: sv('<rect x="4" y="4" width="4.5" height="4.5" rx="1"/><rect x="9.8" y="4" width="4.5" height="4.5" rx="1"/><rect x="15.5" y="4" width="4.5" height="4.5" rx="1"/><rect x="4" y="9.8" width="4.5" height="4.5" rx="1"/><rect x="9.8" y="9.8" width="4.5" height="4.5" rx="1" fill="currentColor"/><rect x="15.5" y="9.8" width="4.5" height="4.5" rx="1"/><rect x="4" y="15.5" width="4.5" height="4.5" rx="1" fill="currentColor"/><rect x="9.8" y="15.5" width="4.5" height="4.5" rx="1"/>'),
    camadas: sv('<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>'),
    lupa: sv('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>'),
    futuro: sv('<path d="M3 17l5-5 4 3 8-8"/><path d="M3 21h18" stroke-dasharray="2 3"/>'),
    casa: sv('<path d="M4 20V10l8-6 8 6v10z"/><path d="M9 20v-6h6v6"/>'),
    sino: sv('<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>'),
    nuvem: sv('<path d="M7 18a4.5 4.5 0 1 1 .8-8.9A6 6 0 0 1 19 11a3.5 3.5 0 0 1-.5 7z"/>'),
    fechar: sv('<path d="M6 6l12 12M18 6 6 18"/>'),
    globo: sv('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9s1.3-6.4 3.8-9z"/>'),
    menu: sv('<path d="M4 7h16M4 12h16M4 17h10"/>'),
    entrada: sv('<path d="M12 3v10M8 9l4 4 4-4"/><path d="M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>'),
    gasto: sv('<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6.5 9v.01M17.5 15v.01"/>'),
  };
  // Seções do app (v0.78): abas por tempo e o menu do topo. Nenhuma tela saiu: as antigas Análises e Mais viraram abas internas.
  // v0.91 · três abas (Hoje, Extrato, Futuro): o que era de Planejar foi para perto de onde se usa. O mês (Orçamento, Cartões,
  // Caixinhas, Virada) fica no Hoje; os compromissos (Assinaturas, Parcelas, Programados, Desejos) ficam no Futuro. Nenhuma tela saiu.
  const SECOES = [
    { k: 'hoje', t: 'Hoje', raiz: 'painel', telas: ['painel', 'inicio', 'prev', 'plano', 'cartoes', 'caixinhas', 'virada'] },
    { k: 'extrato', t: 'Extrato', raiz: 'lancamentos', telas: ['lancamentos', 'mensal', 'calor', 'estrat', 'fluxo', 'cv', 'acertos'] },
    { k: 'futuro', t: 'Futuro', raiz: 'patrimonio', telas: ['patrimonio', 'carteira', 'aporte', 'remessas', 'corr', 'saude', 'liberdade', 'proj', 'assin', 'parcelas', 'planej', 'desejos'] },
  ];
  // abas internas de cada seção: [tela, nome curto, ícone]
  const ABAS_INT = {
    extrato: [['lancamentos', 'Lista', 'extrato'], ['mensal', 'Meses', 'tabela'], ['calor', 'Calor', 'calor'], ['estrat', 'Para onde vai', 'camadas'], ['fluxo', 'Fluxo', 'fluxo'], ['cv', 'Custo de vida', 'casa'], ['acertos', 'Pessoas', 'pessoas']],
    futuro: [['patrimonio', 'Resumo', 'patrimonio'], ['carteira', 'Carteira', 'pizza'], ['aporte', 'Aporte', 'moeda'], ['corr', 'Risco', 'rede'], ['saude', 'Saúde', 'coracao'], ['liberdade', 'Liberdade', 'voo'], ['proj', '12 meses', 'futuro']],
  };
  // v1.22 · as abas de todo dia ficam à vista; as de análise (olhadas de vez em quando) ficam no botão "Análises", com o nome da que está aberta
  const ANALISES = {
    extrato: { calor: 'em que dias o dinheiro sai', estrat: 'grupos, itens, essencial e escolha', fluxo: 'de onde veio e para onde foi', cv: 'mínimo, básico e o de hoje' },
    futuro: { corr: 'risco e diversificação', saude: 'reserva, parcelas e carteira', liberdade: 'quanto falta para viver de renda', proj: 'a sobra mês a mês' },
  };
  const MENU_TELAS = ['inicio', 'regras', 'quadro', 'config'];   // abrem pelo menu do topo (e pela lateral no computador)
  const ANTIGAS = { mais: 'painel', analises: 'mensal', planejar: 'painel' };   // endereços de antes da v0.78 (e a aba Planejar, até a v0.90)
  const RAIZES = ['painel', 'lancamentos', 'patrimonio', 'config'];
  const TITULOS = { painel: 'Hoje', lancamentos: 'Extrato', patrimonio: 'Futuro', config: 'Configurações',
    plano: 'Orçamento do mês', cartoes: 'Cartões e conta', caixinhas: 'Caixinhas', virada: 'Virada do mês', assin: 'Assinaturas', parcelas: 'Parcelas', planej: 'Gastos programados', acertos: 'Acertos', desejos: 'Desejos',
    carteira: 'Carteira', aporte: 'Aporte do mês', remessas: 'Remessas ao exterior', corr: 'Correlação', saude: 'Saúde financeira', liberdade: 'Liberdade financeira',
    mensal: 'Painel mensal', fluxo: 'Fluxo do dinheiro', calor: 'Mapa de calor', estrat: 'Para onde vai o dinheiro', regras: 'Grupos e regras', prev: 'Previsão do mês', proj: 'Projeção de 12 meses', cv: 'Custo de vida', inicio: 'Pendências', quadro: 'Quadro' };
  const secaoDe = (a) => { const s = SECOES.find((x) => x.telas.includes(a)); return s ? s.k : 'menu'; };
  // tela que é uma aba interna (ou a raiz) de Extrato, Planejar ou Futuro: o topo mostra o nome da seção e a faixa de abas
  const abaInt = (a) => { const s = secaoDe(a); return !!(ABAS_INT[s] && ABAS_INT[s].some((x) => x[0] === a)); };
  function faixaAbas(a) {
    const L = ABAS_INT[secaoDe(a)]; if (!L) return '';
    const s = secaoDe(a), G = ANALISES[s] || {}, at = L.find((x) => x[0] === a && G[a]);
    return `<nav class="abas-int seg-graf" aria-label="Partes de ${esc(TITULOS[(SECOES.find((x) => x.k === s) || {}).raiz] || '')}">${L.filter((x) => !G[x[0]]).map(([t, nome, ic]) => `<button data-ir="${t}" class="${t === a ? 'ativo' : ''}"${t === a ? ' aria-current="page"' : ''}>${ICN[ic] || ''}<span>${esc(nome)}</span></button>`).join('')}<button data-maisabas="${s}" class="ai-mais${at ? ' ativo' : ''}" aria-haspopup="true"${at ? ' aria-current="page"' : ''}>${ICN[at ? at[2] : 'analises']}<span>${at ? esc(at[1]) : 'Análises'}</span>${ICN.baixo}</button></nav>`;
  }
  // lista curta que abre de um botão "mais": a escolha vira [atributo data-…, valor, ícone, nome, o que é]
  function abrirMais(ancora, itens, atual) {
    abrirPop(ancora, `<div class="mt">${itens.map(([at, v, ic, nome, sub]) => `<button class="mt-it${v === atual ? ' sel' : ''}" ${at}="${v}"${v === atual ? ' aria-current="true"' : ''}><span class="hi-ic">${ICN[ic] || ''}</span><span><span class="hi-t">${esc(nome)}</span>${sub ? `<span class="hi-s">${esc(sub)}</span>` : ''}</span></button>`).join('')}</div>`, 'pop-menu pop-mais');
  }
  const SEM_TITULO = ['cartoes', 'caixinhas', 'virada', 'mensal', 'assin', 'parcelas', 'quadro'];   // telas que não escrevem o próprio título
  const ehCel = () => window.matchMedia('(max-width: 999px)').matches;
  // v0.91 · detalhe abre por cima: no celular, uma folha que sobe de baixo; no computador, um painel à direita.
  // Por baixo fica a tela de onde ela abriu (uma cópia parada, sem cliques). Raízes, abas internas e as telas largas seguem como página.
  const FOLHA_NAO = ['quadro', 'regras'];
  const ESTREITAS = ['plano', 'cartoes', 'caixinhas', 'virada', 'assin', 'remessas'];   // v0.95 · painel lateral estreito no computador
  const ehFolha = (a, comAbas) => !RAIZES.includes(a) && !comAbas && !FOLHA_NAO.includes(a);
  function voltarPara() {
    const s = secaoDe(E.aba);
    if (s === 'menu') return 'painel';
    if (s === 'hoje') return 'painel';
    return (SECOES.find((x) => x.k === s) || {}).raiz || 'painel';
  }
  // item 34 · tela aberta a partir de outra (ex.: um passo da Virada): o "voltar" diz e leva para a tela de origem
  const origem = () => (E.veioDe && E.veioDe.para === E.aba ? E.veioDe.de : '');
  function nomeVoltar() { const v = origem() || voltarPara(); return TITULOS[v] || 'Voltar'; }
  // troca de tela sempre começa do topo, sem a rolagem suave do html (senão a tela nova anima no meio da lista e sobe depois)
  // ---------- seletor de gráficos do Hoje (v0.74): fica preso logo abaixo do topo e mostra quando dá para rolar ----------
  const graficoPainel = () => document.querySelector('.g-dir > .painel');
  const alturaTopo = () => { const tp = document.querySelector('header.topo'); return tp ? tp.offsetHeight : 60; };
  function manterGrafico(alvo) {
    const pn = graficoPainel(); if (!pn) return;
    const dy = pn.getBoundingClientRect().top - alvo; if (Math.abs(dy) < 1) return;
    const h = document.documentElement, b = h.style.scrollBehavior; h.style.scrollBehavior = 'auto'; window.scrollBy(0, dy); h.style.scrollBehavior = b;
  }
  // classes ro-e/ro-d: há botões escondidos à esquerda/direita (o CSS esmaece a borda desse lado)
  function marcarRolagem(el) {
    if (!el || !el.classList) return;
    const mais = el.scrollWidth > el.clientWidth + 2;
    el.classList.toggle('ro-e', mais && el.scrollLeft > 2);
    el.classList.toggle('ro-d', mais && el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }
  function prepararSeletor(root) {
    const tp = root.querySelector('header.topo'); if (tp) document.documentElement.style.setProperty('--topo-h', tp.offsetHeight + 'px');
    root.querySelectorAll('.seg-graf').forEach((g) => {
      const a = g.querySelector('.ativo');
      if (a && g.scrollWidth > g.clientWidth) { const ga = g.getBoundingClientRect(), r = a.getBoundingClientRect(); if (r.right > ga.right - 24) g.scrollLeft += r.right - ga.right + 40; else if (r.left < ga.left + 24) g.scrollLeft -= ga.left - r.left + 40; }
      marcarRolagem(g);
    });
  }
  function rolarTopo() {
    const fc = document.querySelector('.folha-corpo'); if (fc) { fc.scrollTop = 0; return; }   // v0.91 · com a folha aberta, quem rola é ela
    const h = document.documentElement, b = h.style.scrollBehavior; h.style.scrollBehavior = 'auto'; window.scrollTo(0, 0); h.style.scrollBehavior = b;
  }

  // ---------- grupos das seções (hubs) ----------
  // v0.69: no mês que vem, os números da cascata já descontam o resto previsto do consumo deste mês (Motor: previsto)
  const lpVisto = (l) => (l && l.previsto ? Object.assign({}, l, l.previsto, { temPrevisto: true }) : l);
  // v1.15 · mês futuro: quanto o modelo da Projeção (consumo típico + planejados) espera de consumo do dia a dia além do que
  // já está lançado. É a mesma conta da tabela da Projeção de 12 meses (consumo = previsto + lançado); null sem previsão.
  const consumoPrevistoMes = (mes) => {
    if (!(mes > E.hoje.slice(0, 7))) return null;
    const P = E.proj, l = P && P.tabela && P.tabela.find((x) => x.chave === mes);
    return l && l.consumoPrevisto >= 0.5 ? { v: l.consumoPrevisto, lancado: l.consumoLancado || 0, meses: P.tipicoMeses || '' } : null;
  };
  const seguro = (f, padrao) => { try { const v = f(); return v === undefined || v === null ? padrao : v; } catch (e) { return padrao; } };
  function linhasHub(k) {
    const R = E.res, D = E.dados, mh = E.hoje.slice(0, 7);
    const plano = () => seguro(() => { const o = R.orcamento(mh); return o.congelado ? { v: pct(o.total / o.totalPlano), s: 'gasto ' + brl(o.total) + ' de ' + brl(o.totalPlano) } : { v: '', s: 'sem orçamento congelado neste mês' }; }, { v: '', s: '' });
    const cx = () => seguro(() => { const S = Caixinhas.carregar(D, R.renda, E.hoje); return { v: brl(S.hojeDe(null)), s: S.itens.length + ' caixinhas · saldo de hoje' }; }, { v: '', s: 'saldo, metas e depósitos' });
    // v1.12 · sem cadastro de assinaturas, o total do mês não vem com "0 ativas" ao lado: conta as cobranças
    const ass = () => seguro(() => { const V = Auto.visaoMes(D, mh, E.hoje); return { v: brl(V.total), s: V.nAtivas ? V.nAtivas + (V.nAtivas === 1 ? ' ativa' : ' ativas') + ' · cobranças do mês' : V.qtd ? V.qtd + (V.qtd === 1 ? ' cobrança' : ' cobranças') + ' no mês' : 'cobranças do mês' }; }, { v: '', s: '' });
    // v0.95 · as linhas compactas do Hoje: o número que importa à direita e um status (✓ ou ponto) no lugar da frase
    const assHj = () => seguro(() => { const V = Auto.visaoMes(D, mh, E.hoje), p = Auto.proximaCobranca(D, E.hoje); return { v: brl(V.total), s: p ? 'próxima ' + dm(p.data) + ' · ' + p.nome : V.nAtivas ? V.nAtivas + (V.nAtivas === 1 ? ' ativa' : ' ativas') : 'cobranças do mês' }; }, { v: '', s: '' });
    const planoHj = () => seguro(() => { const o = R.orcamento(mh); return o.congelado ? { v: pct(o.total / o.totalPlano), s: brl(o.total) + ' de ' + brl(o.totalPlano), est: o.total > o.totalPlano + 0.5 ? 'aviso' : '' } : { v: '', s: 'sem orçamento congelado', est: 'aviso' }; }, { v: '', s: '' });
    const cxHj = () => seguro(() => { const S = Caixinhas.carregar(D, R.renda, E.hoje); return { v: brl(S.hojeDe(null)), s: S.itens.length === 1 ? '1 caixinha' : S.itens.length + ' caixinhas' }; }, { v: '', s: '' });
    const virHj = () => seguro(() => { const b = TelaVirada.resumoBanner(ctxVirada()); return { v: '', s: b ? 'tem passo para fechar' : 'mês em dia', est: b ? 'aviso' : 'ok' }; }, { v: '', s: '' });
    const ctHj = () => seguro(() => cartoesHoje(), { v: '', s: '' });
    const par = () => seguro(() => { const S = R.cartoes || Cartoes.carregar(D, E.hoje); if (!S) return { v: '', s: 'compras parceladas' }; const n = Cartoes.parcelas(S).length, f = Cartoes.faltaParcelas(S); return { v: f >= 0.5 ? brl(f) : '', s: n ? n + (n === 1 ? ' compra · falta pagar' : ' compras · falta pagar') : 'nenhuma em andamento' }; }, { v: '', s: 'compras parceladas' });
    const pla = () => seguro(() => { const n = Auto.lista(D).filter((x) => x.ativo).length; return { v: n ? String(n) : '', s: 'dentista, IPVA, presentes, viagens' }; }, { v: '', s: '' });
    const des = () => seguro(() => { const n = (D.desejos || []).filter((x) => !String(x.decisao || '').trim()).length; return { v: n ? String(n) : '', s: 'espera antes de comprar' }; }, { v: '', s: '' });
    const car = () => seguro(() => { const K = Carteira.calcular(D); return K.ok ? { v: brl(K.total), s: K.nAtivos + ' ativos em ' + K.classes.length + ' classes' } : { v: '', s: 'nenhum ativo ainda' }; }, { v: '', s: '' });
    const sau = () => seguro(() => { const S = Saude.calcular(D, R, E.hoje); return { v: '', s: S.resumo || 'reserva, parcelas, carteira × CDI', ruim: S.alerta }; }, { v: '', s: 'reserva, parcelas, carteira × CDI' });
    const lib = () => seguro(() => { const L = Liberdade.calcular(D, R, E.hoje); return { v: pct(L.pct), s: 'do caminho até viver de renda' }; }, { v: '', s: 'meta, marcos e projeção' });
    const proj = () => seguro(() => { const P = E.proj; return P && P.tabela ? { v: '', s: P.chanceDeficit >= 0.5 ? 'risco de faltar dinheiro' : 'sobra mês a mês, faixa P10–P90', ruim: P.chanceDeficit >= 0.5 } : { v: '', s: 'sobra mês a mês' }; }, { v: '', s: '' });
    const vir = () => seguro(() => { const b = TelaVirada.resumoBanner(ctxVirada()); return { v: '', s: b ? 'tem coisa para fechar' : 'fechamento e abertura do mês', ruim: !!b }; }, { v: '', s: '' });
    const G = {
      // v0.91 · o "Este mês" de Planejar virou a faixa de atalhos do Hoje (atalhosMes); os compromissos entram no Futuro
      mes: [['', [['cartoes', 'cartao', ctHj], ['plano', 'alvo', planoHj], ['caixinhas', 'cx', cxHj], ['assin', 'repetir', assHj], ['virada', 'virada', virHj]]]],
      patrimonio: [['Investimentos', [['carteira', 'pizza', car], ['aporte', 'moeda', () => ({ v: '', s: 'quanto comprar de cada ativo' })], ['remessas', 'globo', () => { const R = E.dados.carteiraRemessas || []; return { v: (Aporte.custoRemessa(E.dados) * 100).toFixed(1).replace('.', ',') + '%', s: R.length ? R.length + (R.length === 1 ? ' remessa · custo' : ' remessas · custo da última') : 'custo padrão · nenhuma remessa' }; }], ['corr', 'rede', () => ({ v: '', s: 'risco e diversificação' })]]],
        ['Metas', [['saude', 'coracao', sau], ['liberdade', 'voo', lib]]],
        ['Compromissos', [['assin', 'repetir', ass], ['parcelas', 'cartao', par], ['planej', 'cal', pla], ['desejos', 'estrela', des]]],
        ['Projeções', [['proj', 'futuro', proj]]]],
    };
    // v0.78 · Acertos, Custo de vida e Previsão saíram dos hubs: ficam em Extrato › Pessoas, Extrato › Custo de vida e no Ritmo do Hoje
    return G[k] || [];
  }
  function telaHub(k) {
    const grupos = linhasHub(k);
    return (k === 'patrimonio' ? patrimonioTopo() : '') + hubHtml(grupos);
  }
  // v0.69 · patrimônio líquido (carteira + caixinhas, sua parte) e a evolução pelas fotos mensais da Liberdade
  function patrimonioTopo() {
    const P = seguro(() => Patrimonio.atual(E.dados, E.res, E.hoje), null); if (!P) return '';
    const s = seguro(() => Patrimonio.serie(E.dados), []), va = Patrimonio.variacao(s);
    const partes = [P.temCarteira ? 'carteira ' + brl(P.carteira) : '', P.temCx ? 'caixinhas ' + brl(P.caixinhas) : ''].filter(Boolean).join(' · ');
    const dica = 'Carteira (valor atual dos ativos) + saldo das caixinhas, só a sua parte' + (P.ela >= 0.5 ? ' (a parte da Alice, ' + brl(P.ela) + ', fica de fora)' : '') + '. A linha usa a foto que a Liberdade grava a cada mês, com os itens marcados em Liberdade › Patrimônio, então pode somar coisas diferentes do número de cima.';
    let h = `<section class="pt-topo"><div class="pt-rot">Patrimônio líquido${info(dica)}</div><div class="pt-val">${P.vazio ? '—' : brl(P.total)}</div>`;
    h += `<div class="pt-det">${P.vazio ? 'Cadastre a carteira e o saldo das caixinhas para ver o total.' : esc(partes)}</div>`;
    if (s.length >= 2) {
      const sinal = (v) => (v >= 0.5 ? '▲ ' : v <= -0.5 ? '▼ ' : '') + brl(Math.abs(v));
      h += `<div class="pt-graf"><div class="pt-gt"><span>Só os itens da Liberdade</span>${va ? `<b class="${va.mes < -0.5 ? 'ruim' : ''}">${sinal(va.mes)} no mês</b>` : ''}</div><div class="pt-svg">${Patrimonio.svg(s, brl, mesCurto)}</div></div>`;
    } else h += '<div class="pt-det">A evolução aparece quando houver fotos de dois meses (a Liberdade grava uma por mês).</div>';
    return h + '</section>';
  }
  function mostrarAtiva(v) {
    const a = v.querySelector('button.ativo'); if (!a || v.scrollWidth <= v.clientWidth + 2) return;
    const r = a.getBoundingClientRect(), q = v.getBoundingClientRect();
    if (r.right > q.right - 4) v.scrollLeft += r.right - q.right + 12; else if (r.left < q.left + 4) v.scrollLeft -= q.left - r.left + 12;
  }
  // v1.18 · o gráfico usa a largura que tem (antes era um desenho de 320 esticado até 560, com letra grande e metade do cartão vazia)
  function desenharPatrimonio() {
    const a = document.querySelector('.pt-svg'); if (!a || !a.clientWidth || !E.dados) return;
    a.innerHTML = Patrimonio.svg(Patrimonio.serie(E.dados), brl, mesCurto, a.clientWidth);
  }
  function hubHtml(grupos) {
    const item = ([aba, ic, f]) => { const x = f() || {}; return `<button class="hub-it" data-ir="${aba}"><span class="hi-ic">${ICN[ic] || ''}</span><span><span class="hi-t">${esc(TITULOS[aba])}</span><span class="hi-s">${esc(x.s || '')}</span></span><span class="hi-v${x.ruim ? ' ruim' : ''}">${esc(x.v || '')}</span>${ICN.seta}</button>`; };
    return `<div class="hub">${grupos.map(([t, l]) => `<section class="hub-grupo">${t ? `<h2>${esc(t)}</h2>` : ''}<div class="hub-lista">${l.map(item).join('')}</div></section>`).join('')}</div>`;
  }

  // ---------- Hoje: a faixa do dia ----------
  // folga do dia (ou quanto passou da linha), em destaque no cartão de hoje (celular e computador)
  function folgaHoje(fo, peq) {
    const na = Math.abs(fo) < 0.5, ruim = fo < -0.5;
    return `<div class="hero-folga${ruim ? ' acima' : ''}${peq ? ' peq' : ''}"><span>${na ? 'Na linha hoje' : ruim ? 'Acima da linha hoje' : 'Folga hoje'}</span>${na ? '' : `<b>${brl(Math.abs(fo))}</b>`}</div>`;
  }
  // v0.79 · dados de cada dia para passar o dedo (ou o mouse) pelos dias do topo do Hoje: [rótulo, valor, folga, futuro]
  // dias que já foram: o "dá para gastar por dia" com o gasto até aquele dia (a mesma conta do número de hoje); dias que vêm: quanto ainda cabe na linha até lá
  function diasJ(rt, c, diaH) {
    const r2 = (v) => Math.round(v * 100) / 100, nd = rt.dias;
    const d = Array.from({ length: nd }, (_, k) => {
      const dd = k + 1;
      if (dd > diaH) return ['Cabe gastar até o dia ' + dd, r2(Math.max(0, (rt.linhaVer[dd] || 0) - rt.real[diaH])), 0, 1];
      // v0.86 · a mesma linha do número de hoje (a Sustentável, no máximo): passou dela, mostra quanto passou
      const gs = rt.real[dd], rest = Math.max(1, nd - dd + 1), linha = c.linhaDia !== undefined ? c.linhaDia : c.marcoFase, passou = gs - linha > 0.005;
      return [passou ? 'Passou da linha em' : 'Dá para gastar por dia', r2(passou ? gs - linha : (linha - gs) / rest), r2((rt.linhaVer[dd] || 0) - gs), 0];
    });
    return esc(JSON.stringify({ h: diaH, m: MESES[+rt.mes.slice(5) - 1].slice(0, 3).toLowerCase(), d }));
  }
  const ariaDias = (diaH, nd) => `role="slider" tabindex="0" aria-valuemin="1" aria-valuemax="${nd}" aria-valuenow="${diaH}" aria-label="Dias do mês: passe o dedo ou o mouse para ver cada dia"`;
  // v0.86 · o "Por dia" fica na linha Sustentável (no máximo); a Meta vira uma linha menor embaixo
  function porDiaCartao(c) {
    const passou = c.passouLinha > 0.005;
    let meta = '';
    if (c.ritmoMeta < 0) meta = 'Passou da Meta em <b>' + brl2(c.estourou) + '</b>';
    else if (c.temMetaAcima) meta = 'Até a Meta: <b>' + brl2(c.ateMetaDia) + '</b> por dia';
    return { passou, v: passou ? c.passouLinha : c.porDia, rot: passou ? 'Passou da linha em' : 'Dá para gastar por dia', meta };
  }
  // v0.89 · o consumo do mês e o fim do mês ≈ entram no Por dia (o cartão Consumo saiu do Hoje); por vir só quando houver
  function linhaConsumo() {
    const R = E.res, rm = R.resumoMes(E.mes), c = R.ritmo.cartao, fim = c && c.fim, porVir = rm.consumoAgendado + rm.consumoPrevisto;
    let t = 'Consumo <b>' + brl(rm.consumoReal) + '</b>';
    if (fim) t += ' · fim do mês ≈ <b>' + brl(fim.p50) + '</b>';
    if (porVir >= 0.5) t += ' · por vir <b>' + brl(porVir) + '</b>';
    return t;
  }
  function dicaFim() {
    const c = E.res.ritmo.cartao, f = c && c.fim; if (!f) return '';
    return f.fonte === 'tipica' ? ' Fim do mês: metade dos meses parecidos terminou entre ' + brl(f.p10) + ' e ' + brl(f.p90) + '.' : ' Fim do mês: 80% de chance entre ' + brl(f.p10) + ' e ' + brl(f.p90) + '.';
  }
  function heroHoje() {
    const R = E.res, mes = E.mes, mh = E.hoje.slice(0, 7), rt = R.ritmo.meses[mes], nomeM = MESES[+mes.slice(5) - 1];
    const partes = (v) => { const cc = centavos(v); return { i: (cc.neg ? '−' : '') + nf0.format(cc.i), c: cc.c, n: cc.i }; };
    let rot, val, cent = '', por = '', det = '', pil = '', dias = '', trilho = '', rodape = '', alvo = 0;
    if (mes === mh && R.ritmo.cartao && rt) {
      const c = R.ritmo.cartao, pd = porDiaCartao(c);
      const p = partes(pd.v); alvo = p.n;
      rot = pd.rot;
      val = p.i; cent = ',' + p.c; por = pd.passou ? '' : 'por dia';
      // v0.60 · o cartão de hoje fica com o número do dia, a folga (bem à vista) e o minigráfico dos dias; a linha, o fim do mês e o % ficam no card Consumo e no Ritmo
      det = folgaHoje(c.folgaDia) + (pd.meta ? `<div class="hero-meta">${pd.meta}</div>` : '') + `<div class="hero-meta">${linhaConsumo()}</div>`;
      const diaH = +E.hoje.slice(8, 10), nd = rt.dias, semana = (d) => new Date(mes + '-' + String(d).padStart(2, '0') + 'T12:00').getDay() === 1;
      dias = `<div class="dias${E.animarHero ? ' anima' : ''}" data-mi="hj" data-j="${diasJ(rt, c, diaH)}" ${ariaDias(diaH, nd)}>${Array.from({ length: nd }, (_, k) => `<i class="${k + 1 < diaH ? 'foi' : k + 1 === diaH ? 'hoje' : ''}${semana(k + 1) && k + 1 !== diaH ? ' semana' : ''}" style="animation-delay:${k * 12}ms"></i>`).join('')}</div>`;
    } else if (rt) {
      const fim = rt.real[rt.dias], linha = rt.linhaVer[rt.dias], p = partes(fim); alvo = p.n;
      rot = 'Consumo de ' + nomeM; val = p.i; cent = ',' + p.c;
      det = fim <= linha ? `Ficou <b>${brl(linha - fim)}</b> abaixo da linha (${brl(linha)}).` : `Passou <b>${brl(fim - linha)}</b> da linha (${brl(linha)}).`;
      trilho = `<div class="hero-trilho"><div class="${fim > linha ? 'passou' : ''}" style="width:${Math.min(100, linha > 0 ? fim / linha * 100 : 0).toFixed(1)}%"></div></div>`;
      rodape = `<span>Mês fechado</span><span>meta ${brl(rt.meta)}</span>`;
    } else {
      const lp = lpVisto(R.painel.find((x) => x.mes === mes)); if (!lp) return '';
      const pv = consumoPrevistoMes(mes), p = partes(lp.sobra - (pv ? pv.v : 0)); alvo = p.n;   // v1.15 · com o consumo previsto, como a Cascata
      rot = 'Livre previsto em ' + nomeM; val = p.i; cent = ',' + p.c;
      det = 'Mês futuro: renda ' + brl(lp.renda) + ', com o que já está lançado e previsto' + (lp.temPrevisto ? ' (e o resto previsto de ' + nomeMes(lp.mesAnterior).toLowerCase() + ')' : '') + (pv ? ', e ' + brl(pv.v) + ' de consumo previsto pelo modelo' : '') + '.';
    }
    // v1.02 · no celular o Por dia também abre a conferência com o banco (antes só o cartão do computador era tocável)
    const toca = mes === mh && R.ritmo.cartao && rt;
    return `<section class="hero${toca ? ' clicavel' : ''}"${toca ? ' data-acao="ritmo" role="button" tabindex="0" aria-label="' + esc(rot.replace(/<[^>]*>/g, '')) + ': conferir com o banco"' : ''}><div class="hero-rot"><span>${rot}</span>${pil}${toca ? '<i class="hero-ir" aria-hidden="true"></i>' : ''}</div>
      <div class="hero-val"><span class="moeda">R$</span><span class="int" data-contar="${alvo}">${val}</span><span class="cent">${cent}</span>${por ? `<span class="por">${por}</span>` : ''}</div>
      ${det.startsWith('<div') ? det : `<div class="hero-det">${det}</div>`}${dias}${trilho}${rodape ? `<div class="hero-rodape">${rodape}</div>` : ''}</section>`;
  }
  // um único momento animado: o número do dia conta até o valor quando a tela Hoje abre
  function contarHero() {
    const el = document.querySelector('.hero [data-contar]'); if (!el) return;
    const alvo = +el.dataset.contar, txt = el.textContent; if (!(alvo > 0) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t0 = performance.now(), dur = 700;
    const passo = (t) => { if (el.classList.contains('odo')) return; const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = k < 1 ? nf0.format(Math.round(alvo * e)) : txt; if (k < 1) requestAnimationFrame(passo); };
    requestAnimationFrame(passo);
  }

  // ---------- lateral (computador) e barra de baixo (celular) ----------
  function lateralApp(sec) {
    const it = (k, t, aba, ativo, n, sk) => `<button class="lat-it${ativo ? ' ativo' : ''}" data-ir="${aba}"${sk ? ` data-aba="${sk}"` : ''}${ativo ? ' aria-current="page"' : ''}>${ICN[k]}${t}${n ? `<i class="lat-n">${n}</i>` : ''}</button>`;
    const nSem = seguro(() => Grupos.filaSemGrupo(E.dados, E.res).length, 0);
    return `<aside class="lateral-app"><div class="marca"><i>${ICN.patrimonio}</i>Minhas finanças</div>
      <span class="lat-g" aria-hidden="true"></span>
      <div class="lat-novo-w"><button class="lat-novo" id="latNovo" aria-expanded="false" aria-controls="latLeque"><span class="ic">${ICN.mais1}</span>Novo</button>
      <div class="lat-leque" id="latLeque" aria-hidden="true"><button data-novo="gasto" tabindex="-1">${ICN.gasto}<span>Gasto</span><kbd>G</kbd></button><button data-novo="renda" tabindex="-1">${ICN.entrada}<span>Entrada</span><kbd>E</kbd></button><button data-novo="planej" tabindex="-1">${ICN.cal}<span>Programado</span><kbd>P</kbd></button></div></div>
      ${SECOES.map((s) => it(s.k, s.t, s.raiz, sec === s.k, 0, s.k)).join('')}<div class="lat-esp"></div>
      ${it('sino', 'Pendências', 'inicio', E.aba === 'inicio', nPend())}${it('tabela', 'Grupos e regras', 'regras', E.aba === 'regras', E.res ? nSem : 0)}${it('quadro', 'Quadro', 'quadro', E.aba === 'quadro', nQuadro())}${it('config', 'Configurações', 'config', E.aba === 'config')}
      <div class="lat-rodape"><i class="${E.usuario ? '' : 'off'}"></i><span id="syncLat">${esc(E.statusSync)}</span></div></aside>`;
  }
  const nQuadro = () => (((E.dados && E.dados.quadro) || {}).itens || []).filter((x) => x.st !== 'feito').length;
  // v0.49 · quantas pendências pedem ação (o mesmo número da faixa do Hoje); calcula uma vez por cálculo do motor
  let pendMemo = { res: null, n: 0 };
  function nPend() {
    if (!E.res || !E.dados) return 0;
    if (pendMemo.res !== E.res) { const p = seguro(() => Pendencias.conferir(E.dados, E.res, E.hoje), null); pendMemo = { res: E.res, n: p ? p.itens.filter((x) => x.tipo !== 'ok').length : 0 }; }
    return pendMemo.n;
  }
  // v0.78 · barra de baixo: quatro abas, uma gota que escorre até a aba nova e o botão Novo que abre um leque (item 27)
  function barraBaixo(sec) {
    const b = (k, t, aba) => `<button data-ir="${aba}" data-aba="${k}" class="${sec === k ? 'ativo' : ''}"${sec === k ? ' aria-current="page"' : ''}><span class="ic">${ICN[k]}</span><span>${t}</span></button>`;
    return '<span class="bb-g" aria-hidden="true"></span>' + b('hoje', 'Hoje', 'painel') + b('extrato', 'Extrato', 'lancamentos') +
      `<button class="novo" id="fab" aria-label="Novo" aria-expanded="false" aria-controls="leque"><span class="ic">${ICN.mais1}</span><span>Novo</span></button>` +
      b('futuro', 'Futuro', 'patrimonio') +
      // v0.99 · o menu (Pendências, Grupos, Quadro, Configurações) desce do topo para a barra: com ele, o + fica no meio
      (() => { const nP = nPend(); return `<button class="bb-menu" id="btMenu" aria-label="Menu${nP ? ', ' + nP + ' pendências' : ''}" aria-haspopup="true"><span class="ic">${ICN.menu}${nP ? `<i class="nb">${nP}</i>` : ''}</span><span>Menu</span></button>`; })() +
      `<div class="leque" id="leque" aria-hidden="true"><button data-novo="gasto" tabindex="-1">${ICN.gasto}<span>Gasto</span></button><button data-novo="renda" tabindex="-1">${ICN.entrada}<span>Entrada</span></button><button data-novo="planej" tabindex="-1">${ICN.cal}<span>Programado</span></button></div>`;
  }
  // a gota fica guardada entre um render e outro: ela sai de onde estava e escorre até a aba nova
  let gotaX = null, gotaM = null;
  function moverGota() {
    const nav = $('#abas'); if (!nav || typeof Micro === 'undefined') return;
    const g = nav.querySelector('.bb-g'), a = nav.querySelector('button.ativo[data-aba]');
    if (!g) return;
    if (!a) { g.style.opacity = '0'; return; }
    const x = a.offsetLeft + a.offsetWidth / 2 - 3;
    g.style.opacity = '';
    if (!gotaM) gotaM = new Micro.Mola(x, { k: 210, c: 19, eps: 0.2, on: (v) => { const el = document.querySelector('#abas .bb-g'); if (el) el.style.transform = `translateX(${v.toFixed(1)}px) scaleX(${(1 + Micro.clamp(Math.abs(gotaM.v) / 900, 0, 0.9)).toFixed(3)})`; } });
    if (gotaX === null || !x) gotaM.por(x); else { gotaM.por(gotaX); gotaM.para(x); }
    gotaX = x;
  }
  // o leque do Novo: abre em mola, um atalho de cada vez; fecha ao escolher, ao tocar fora ou com Esc
  let lequeAberto = false, lequeM = null;
  function leque(abrir) {
    const nav = $('#abas'); if (!nav || typeof Micro === 'undefined') return;
    const bt = nav.querySelector('#fab'), lq = nav.querySelector('#leque'); if (!bt || !lq) return;
    lequeAberto = abrir === undefined ? !lequeAberto : !!abrir;
    bt.setAttribute('aria-expanded', String(lequeAberto)); lq.setAttribute('aria-hidden', String(!lequeAberto)); lq.classList.toggle('on', lequeAberto); nav.classList.toggle('leque-on', lequeAberto);
    const bs = [...lq.querySelectorAll('button')];
    bs.forEach((b) => { b.tabIndex = lequeAberto ? 0 : -1; });
    lequeM = lequeM || { rot: null, bs: [] };
    lequeM.rot = new Micro.Mola(lequeM.rotX || 0, { k: 260, c: 16, eps: 0.2, on: (a) => { lequeM.rotX = a; const i = document.querySelector('#fab .ic svg'); if (i) i.style.transform = `rotate(${a}deg)`; } });
    lequeM.rot.para(lequeAberto ? 135 : 0);
    bs.forEach((b, i) => {
      const ang = (-150 + i * 60) * Math.PI / 180, q0 = lequeM.bs[i] || 0;
      const m = new Micro.Mola(q0, { k: 200 + i * 40, c: 15, eps: 0.002, on: (q) => { lequeM.bs[i] = q; b.style.transform = `translate(calc(-50% + ${(Math.cos(ang) * 92 * q).toFixed(1)}px), ${(Math.sin(ang) * 84 * q).toFixed(1)}px) scale(${(0.3 + q * 0.7).toFixed(3)})`; b.style.opacity = String(Micro.clamp(q * 1.4, 0, 1)); b.style.pointerEvents = q > 0.5 ? 'auto' : 'none'; } });
      setTimeout(() => m.para(lequeAberto ? 1 : 0), Micro.calmo() ? 0 : (lequeAberto ? i : bs.length - 1 - i) * 45);
    });
    Micro.buzz(lequeAberto ? 8 : 4);
    if (lequeAberto && bs[0]) bs[0].focus({ preventScroll: true });
  }
  // v0.82 · no computador: a mesma gota escorre na lateral até a seção nova, e o Novo abre um leque que desce em mola
  let latGY = null, latGM = null;
  function moverGotaLat() {
    const lat = document.querySelector('.lateral-app'); if (!lat || typeof Micro === 'undefined') return;
    const g = lat.querySelector('.lat-g'), a = lat.querySelector('.lat-it.ativo');
    if (!g) return;
    if (!a || !a.offsetHeight) { g.style.opacity = '0'; latGY = null; return; }
    const y = a.offsetTop + a.offsetHeight / 2 - 11;
    g.style.opacity = '';
    if (!latGM) latGM = new Micro.Mola(y, { k: 210, c: 19, eps: 0.2, on: (v) => { const el = document.querySelector('.lateral-app .lat-g'); if (el) el.style.transform = `translateY(${v.toFixed(1)}px) scaleY(${(1 + Micro.clamp(Math.abs(latGM.v) / 700, 0, 1.2)).toFixed(3)})`; } });
    if (latGY === null) latGM.por(y); else { latGM.por(latGY); latGM.para(y); }
    latGY = y;
  }
  let latAberto = false, latM = null;
  function latLeque(abrir) {
    const w = document.querySelector('.lat-novo-w'); if (!w || typeof Micro === 'undefined') { latAberto = false; return; }
    const bt = w.querySelector('#latNovo'), lq = w.querySelector('#latLeque'); if (!bt || !lq) return;
    latAberto = abrir === undefined ? !latAberto : !!abrir;
    bt.setAttribute('aria-expanded', String(latAberto)); lq.setAttribute('aria-hidden', String(!latAberto)); w.classList.toggle('on', latAberto);
    const bs = [...lq.querySelectorAll('button')];
    bs.forEach((b) => { b.tabIndex = latAberto ? 0 : -1; });
    latM = latM || { rotX: 0, bs: [] };
    new Micro.Mola(latM.rotX, { k: 260, c: 16, eps: 0.2, on: (a) => { latM.rotX = a; const i = document.querySelector('#latNovo .ic svg'); if (i) i.style.transform = `rotate(${a}deg)`; } }).para(latAberto ? 135 : 0);
    bs.forEach((b, i) => {
      const y = 6 + i * 48, q0 = latM.bs[i] || 0;
      const m = new Micro.Mola(q0, { k: 220 + i * 40, c: 16, eps: 0.002, on: (q) => { latM.bs[i] = q; b.style.transform = `translateY(${(y * q - 14 * (1 - q)).toFixed(1)}px) scale(${(0.82 + q * 0.18).toFixed(3)})`; b.style.opacity = String(Micro.clamp(q * 1.4, 0, 1)); b.style.pointerEvents = q > 0.5 ? 'auto' : 'none'; } });
      setTimeout(() => m.para(latAberto ? 1 : 0), Micro.calmo() ? 0 : (latAberto ? i : bs.length - 1 - i) * 45);
    });
    if (latAberto && bs[0]) bs[0].focus({ preventScroll: true });
  }
  function novoDoLeque(k) {
    leque(false); latLeque(false); if (!E.dados) E.dados = dadosVazios();
    if (k === 'renda') abrirRenda(); else if (k === 'planej') abrirPlanejado(null); else abrirGasto();
  }
  // o menu do topo: Pendências, Grupos e regras, Quadro e Configurações (antes ficavam na aba Mais)
  function abrirMenu(ancora) {
    const nSem = seguro(() => Grupos.filaSemGrupo(E.dados, E.res).length, 0), nP = nPend(), nQ = nQuadro();
    const it = (aba, ic, t, sub, n, ruim) => `<button class="mt-it" data-ir="${aba}"><span class="hi-ic">${ICN[ic]}</span><span><span class="hi-t">${esc(t)}</span><span class="hi-s">${esc(sub)}</span></span>${n ? `<i class="mt-n${ruim ? ' ruim' : ''}">${n}</i>` : ''}</button>`;
    abrirPop(ancora, `<div class="mt">${it('inicio', 'sino', 'Pendências', nP ? 'pede sua ação' : 'nada pendente', nP, true)}${it('regras', 'tabela', 'Grupos e regras', E.res && nSem ? nSem + ' sem grupo' : 'regras de grupo e palavras do carro', E.res ? nSem : 0, true)}${it('quadro', 'quadro', 'Quadro', 'bugs e melhorias para o Claude', nQ)}${it('config', 'config', 'Configurações', 'dados, nuvem, tema e versão', 0)}<div class="mt-sync"><i class="${E.usuario ? '' : 'off'}"></i>${esc(E.statusSync)}</div></div>`, 'pop-menu');
  }

  // ---------- render ----------
  let ultimaAba = null, voltando = false, pushes = 0;
  // v1.18 · sair de um campo e tocar num botão: o "change" do campo vem ANTES do clique e redesenhava a tela, o botão apertado
  // deixava de existir e o primeiro toque se perdia. Com o dedo (ou o mouse) apertado, o redesenho espera o clique passar.
  let apertou = false, noChange = false, renderEspera = false, tSolta = null;
  function soltarToque() { clearTimeout(tSolta); tSolta = null; apertou = false; if (renderEspera) render(); }
  document.addEventListener('pointerdown', () => { apertou = true; clearTimeout(tSolta); }, true);
  ['pointerup', 'pointercancel'].forEach((e) => document.addEventListener(e, () => { clearTimeout(tSolta); tSolta = setTimeout(soltarToque, 400); }, true));
  window.addEventListener('click', () => { if (apertou) { clearTimeout(tSolta); tSolta = setTimeout(soltarToque, 0); } });
  // o campo que está com o cursor (pelo id ou pelo data-…): depois do redesenho o foco volta para o mesmo campo
  // v1.23 · o que só abria com o toque ou o mouse entra na ordem do Tab (o Enter e o espaço estão nos eventos)
  const TECLA = [['[data-mespick]', 'data-mespick'], ['.kpi[data-acao]', 'data-acao'], ['.ct-item[data-ct]', 'data-ct'], ['.cx-card[data-cx]', 'data-cx'], ['tr[data-selp]', 'data-selp'], ['tr[data-pg]', 'data-pg'], ['td[data-ajuste]', 'data-ajuste'], ['td[data-pago]', 'data-pago']];
  function comTeclado(root) {
    TECLA.forEach(([s, at]) => root.querySelectorAll(s).forEach((el) => { if (el.hasAttribute('tabindex') || el.closest('[inert]')) return; el.tabIndex = 0; el.dataset.tec = at; }));
    root.querySelectorAll('.ct-item[data-ct]').forEach((el) => { el.setAttribute('role', 'checkbox'); el.setAttribute('aria-checked', el.classList.contains('sel') ? 'true' : 'false'); });
  }
  function campoComFoco(root) {
    const el = document.activeElement; if (!el || !root || !root.contains(el) || !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) return null;
    let s = ''; if (el.id) s = '#' + CSS.escape(el.id);
    else { const at = [...el.attributes].find((a) => /^data-(?!moeda|tip|mi$)/.test(a.name) && a.value); if (at) s = el.tagName.toLowerCase() + '[' + at.name + '="' + CSS.escape(at.value) + '"]'; }
    if (!s) return null;
    let a = null, b = null; try { a = el.selectionStart; b = el.selectionEnd; } catch (e) { /* tipo sem seleção */ }
    return { s, a, b };
  }
  function devolverFoco(root, f) {
    if (!f || (document.activeElement && document.activeElement !== document.body)) return;
    let el = null; try { el = root.querySelector(f.s); } catch (e) { /* */ } if (!el || el.disabled) return;
    try { el.focus({ preventScroll: true }); if (f.a !== null) el.setSelectionRange(f.a, f.b); } catch (e) { /* tipo sem seleção */ }
  }
  function render() {
    if (noChange && apertou) { renderEspera = true; return; }
    renderEspera = false;
    fecharPop();
    const root = $('#app'), foco = campoComFoco(root);
    const fAntes = root && root.querySelector('.folha'), fCorpo = fAntes && fAntes.querySelector('.folha-corpo'), yAntes = window.scrollY || 0, abaAntes = ultimaAba;
    const fScroll = fCorpo ? fCorpo.scrollTop : 0, cascaAntes = !fAntes && root ? root.querySelector('.casca') : null;
    let travar = false;   // v1.16 · ver abaixo: segura a altura da página no redesenho da mesma tela
    if (root) root.style.removeProperty('min-height');   // v1.17 · um redesenho que deu erro no meio não deixa a altura presa nas outras telas
    // barras de abas roláveis (celular) guardam a posição: trocar de gráfico não leva a barra de volta ao início
    const roladas = [], cln = (c) => c.replace(/\s*\bro-[ed]\b/g, ''); if (root) root.querySelectorAll('*').forEach((el) => { if (el.scrollLeft > 0 && el.scrollWidth > el.clientWidth && typeof el.className === 'string' && el.className) { const c = cln(el.className), mesmos = [...root.getElementsByClassName(c)].filter((q) => cln(q.className) === c); roladas.push([c, mesmos.indexOf(el), el.scrollLeft]); } });
    if (!E.mes) E.mes = E.hoje.slice(0, 7);
    if (ANTIGAS[E.aba]) E.aba = ANTIGAS[E.aba];   // #/mais e #/analises de antes da v0.78
    lequeAberto = false; latAberto = false;
    const trocou = ultimaAba !== null && ultimaAba !== E.aba;
    travar = !trocou && !fAntes && !!(root && root.firstElementChild);
    if (E.aba !== ultimaAba && !voltando) {
      const h = '#/' + E.aba;
      try { if (ultimaAba === null) history.replaceState({ aba: E.aba }, '', h); else if (location.hash !== h) { history.pushState({ aba: E.aba }, '', h); pushes++; } } catch (e) { /* */ }
    } else if (voltando && location.hash !== '#/' + E.aba) { try { history.replaceState({ aba: E.aba }, '', '#/' + E.aba); } catch (e) { /* */ } }
    let anim = '';
    if (trocou) { anim = voltando ? ' entra-tras' : RAIZES.includes(E.aba) ? (RAIZES.includes(ultimaAba) ? ' entra-lado' : ' entra-tras') : ' entra'; if (!fAntes && !ehFolha(E.aba, abaInt(E.aba) && !(E.veioDe && E.veioDe.para === E.aba))) rolarTopo(); }
    if (E.veioDe && E.aba !== E.veioDe.para) E.veioDe = null;
    if (trocou) {   // v1.18 · a mensagem de uma tela não aparece na outra, nem na próxima vez que ela abre
      E.ct.msg = '';
      if (E.cxTela && ultimaAba === 'caixinhas') { E.cxTela.msg = ''; E.cxTela.sel = ''; }
      if (ultimaAba === 'assin') E.assMes = '';
    }
    if (trocou || ultimaAba === null) E.animarHero = E.aba === 'painel';
    const fluir = trocou || ultimaAba === null || E.mes !== E.mesAnt || E.dir !== E.dirAnt; E.mesAnt = E.mes; E.dirAnt = E.dir;   // barras e gráficos entram "fluindo" só quando a tela muda de assunto
    ultimaAba = E.aba; voltando = false;
    const sec = secaoDe(E.aba), raiz = RAIZES.includes(E.aba), mh = E.hoje.slice(0, 7);
    let corpo = '';
    if (E.dados && E.dados.importadoEm && E.dados.gastos.length && !E.dados.temas && E.aba !== 'config') corpo += '<div class="msg" data-ir="config">Os dados vieram de uma versão anterior: importe o Gastos.xlsm de novo em Configurações para trazer cartões, modelo do Ritmo e temas.</div>';
    if (E.versaoNova) corpo += `<div class="msg" data-atualizarapp="1">Há uma versão nova do app (${esc(E.versaoNova)}). <b>Toque para atualizar.</b></div>`;
    const comAbas = abaInt(E.aba) && !origem();   // aba interna: o topo diz a seção e a faixa diz a parte
    const folha = !!E.res && ehFolha(E.aba, comAbas);
    if (comAbas) corpo += faixaAbas(E.aba);
    else if (!raiz && SEM_TITULO.includes(E.aba)) corpo += `<h1 class="sl-t">${esc(TITULOS[E.aba])}</h1>`;
    if (E.aba === 'quadro') corpo += TelaQuadro.tela(ctxQuadro());
    else if (!E.res && E.aba !== 'config') {
      corpo += `<div class="vazio"><p>Comece trazendo seus dados</p><p>Importe o Gastos.xlsm${E.supa ? ' ou entre na sua conta para baixar da nuvem' : ''}.</p>
        <button class="btn pri" data-ir="config">Abrir configurações</button></div>`;
    } else if (E.aba === 'painel') corpo += telaPainel();
    else if (E.aba === 'cartoes') corpo += telaCartoes();
    else if (E.aba === 'lancamentos') corpo += telaLancamentos();
    else if (E.aba === 'mensal') corpo += telaMensal();
    else if (E.aba === 'config') corpo += telaConfig();
    else if (E.aba === 'assin') corpo += secaoAssinaturas();
    else if (E.aba === 'parcelas') corpo += telaParcelas();
    else if (E.aba === 'patrimonio') corpo += telaHub(E.aba);
    else if (E.aba === 'virada') corpo += TelaVirada.tela(ctxVirada());
    else if (E.aba === 'caixinhas') corpo += TelaCaixinhas.tela(ctxVirada());
    else if (E.aba === 'saude') corpo += TelaSaude.tela(ctxVirada());
    else if (E.aba === 'liberdade') corpo += TelaLiberdade.tela(ctxVirada());
    else if (E.aba === 'carteira') corpo += TelaAnalises.carteira(ctxVirada());
    else if (E.aba === 'calor') corpo += TelaAnalises.calor(ctxVirada());
    else if (E.aba === 'fluxo') corpo += TelaAnalises.fluxo(ctxVirada());
    else if (E.aba === 'estrat' || E.aba === 'regras') corpo += TelaEstrat.tela(ctxVirada());
    else if (E.aba === 'prev') corpo += TelaPrevisao.tela(ctxVirada());
    else if (E.aba === 'proj') corpo += TelaProjecao.tela(ctxVirada());
    else if (E.aba === 'acertos') corpo += TelaAcertos.tela(ctxVirada());
    else if (E.aba === 'desejos') corpo += TelaDesejos.tela(ctxVirada());
    else if (E.aba === 'aporte') corpo += TelaAporte.tela(ctxVirada());
    else if (E.aba === 'remessas') corpo += TelaAporte.remessas(ctxVirada());
    else if (E.aba === 'plano') corpo += TelaPlano.tela(ctxVirada());
    else if (E.aba === 'inicio') corpo += TelaInicio.tela(ctxVirada());
    else if (E.aba === 'corr') corpo += TelaCorrelacao.tela(ctxVirada());
    else if (E.aba === 'planej') corpo += TelaPlanejados.tela(ctxVirada());
    else if (E.aba === 'cv') corpo += TelaCV.tela(ctxVirada());
    else { E.aba = 'painel'; corpo += E.res ? telaPainel() : ''; }
    const comMes = E.aba === 'painel' || E.aba === 'lancamentos' || E.aba === 'fluxo';   // v1.18 · o Fluxo diz "mês escolhido em cima": agora dá para escolher ali
    const titulo = E.aba === 'painel' ? (E.mes === mh ? 'Hoje' : nomeMes(E.mes)) : comAbas ? (SECOES.find((x) => x.k === sec) || {}).t || '' : TITULOS[E.aba] || '';
    const esq = E.aba === 'painel' && E.mes !== mh ? `<button class="voltar" data-mes="0">${ICN.voltar}Hoje</button>` : raiz || comAbas ? `<h1>${esc(titulo)}</h1>` : `<button class="voltar" data-voltar="1">${ICN.voltar}${esc(nomeVoltar())}</button>`;
    const nP = nPend();   // v0.78 · o menu do topo (celular) traz Pendências, Grupos e regras, Quadro e Configurações; o número de pendências vem com ele
    const dir = comMes ? seletorMes() : '';   // v0.99: o botão do menu (celular) foi para a barra de baixo
    const toast = avisoTxt ? `<div class="toast" id="fecharAviso" role="status">${esc(avisoTxt)}</div>` : toastDesf();
    if (folha) {
      // abriu agora: guarda a tela de baixo como está (sem ids, para não repetir) e onde ela estava rolada
      if (!fAntes) { E.folhaBase = cascaAntes ? cascaAntes.innerHTML.replace(/\sid="[^"]*"/g, '') : ''; E.folhaY = yAntes; E.folhaDe = abaAntes; }
      document.documentElement.classList.add('com-folha');
      root.innerHTML = `<div class="folha-base" inert aria-hidden="true" style="top:${-(E.folhaY || 0)}px"><div class="casca">${E.folhaBase || ''}</div></div><div class="folha-veu${fAntes ? '' : ' abre'}" data-voltar="1"></div>
        <section class="folha${fAntes ? '' : ' abre'}${ESTREITAS.includes(E.aba) ? ' estreita' : ''}" role="dialog" aria-modal="true" aria-label="${esc(TITULOS[E.aba] || '')}"><div class="folha-cab"><span class="folha-alca" aria-hidden="true"></span><button class="ic-bt folha-x" data-voltar="1" aria-label="Fechar">${ICN.fechar}</button></div>
        <div class="folha-corpo"><main class="principal${fAntes && trocou ? ' entra' : ''}${fluir ? ' fluir' : ''}">${corpo}</main></div>${toast}</section>`;
      const fc = root.querySelector('.folha-corpo'); if (fc && !trocou) fc.scrollTop = fScroll;
    } else {
      const deVolta = fAntes && E.folhaDe === E.aba;   // fechou a folha: a tela de baixo volta como estava
      document.documentElement.classList.remove('com-folha');
      // v1.16 · redesenhar a mesma tela (tocar num mês do Orçamento, por exemplo) não mexe na rolagem: enquanto o Ritmo e o
      // Fluxo ainda estão vazios, a página fica mais curta, o navegador puxa a rolagem para cima (ela não pode passar do fim)
      // e, quando os gráficos voltam, a tela estava no Fluxo. A altura de antes segura a página até tudo estar desenhado.
      if (travar) root.style.minHeight = root.offsetHeight + 'px';
      root.innerHTML = `<div class="casca">${lateralApp(sec)}<div class="conteudo"><header class="topo${raiz || comAbas ? '' : ' com-voltar'}"><div class="topo-tit">${esq}</div>${dir}</header>
      <main class="principal${deVolta ? '' : anim}${fluir && !deVolta ? ' fluir' : ''}">${corpo}</main>${toast}<div class="sync rodape-sync" id="sync">${esc(E.statusSync)}${E.res ? ' · hoje ' + dataBR(E.hoje) : ''}</div></div></div>`;
      if (deVolta) { const h = document.documentElement, b = h.style.scrollBehavior; h.style.scrollBehavior = 'auto'; window.scrollTo(0, E.folhaY || 0); h.style.scrollBehavior = b; }
      if (fAntes) { E.folhaBase = ''; if (!deVolta) rolarTopo(); }
    }
    if (!trocou) roladas.forEach(([cl, ix, sl]) => { const q = [...root.getElementsByClassName(cl)].filter((e) => e.className === cl)[ix]; if (q) q.scrollLeft = sl; });
    $('#abas').innerHTML = barraBaixo(sec);
    moverGota(); moverGotaLat();
    if (E.mexerAba && typeof IconesSvg !== 'undefined') { const i = document.querySelector('#abas button.ativo .ic svg') || ((document.querySelector('.lateral-app') || {}).offsetWidth ? document.querySelector('.lateral-app .lat-it.ativo svg') : null); IconesSvg.mexe(i, E.mexerAba === 'futuro' ? 'futuro' : E.mexerAba); if (typeof Micro !== 'undefined') Micro.buzz(4); }
    E.mexerAba = '';
    prepararSeletor(root);
    if (E.aba === 'painel' && E.res) { seguro(() => { desenharRitmo(); Explorar.depois(ctxVirada()); }, null); if (E.animarHero) { if (ehCel()) contarHero(); E.animarHero = false; } }
    if (E.aba === 'patrimonio' || document.querySelector('.pt-svg')) seguro(desenharPatrimonio, null);
    if (typeof MicroApp !== 'undefined' && E.res) seguro(() => MicroApp.liga(root, ctxVirada()), null);   // v0.79 · microinterações das telas
    // v1.18 · a aba escolhida nunca fica escondida fora da fila (Histórico, Divisão da renda)
    root.querySelectorAll('.ex-vis, .ct-abas, .ex-chs').forEach(mostrarAtiva);
    seguro(() => comTeclado(root), null);
    if (!trocou) devolverFoco(root, foco);
    Uso.naTela(E.aba);   // v1.19 · anota só o nome da tela
    if (travar && !document.documentElement.classList.contains('com-folha')) {
      root.style.minHeight = '';
      if (Math.abs((window.scrollY || 0) - yAntes) >= 1) { const h = document.documentElement, b = h.style.scrollBehavior; h.style.scrollBehavior = 'auto'; window.scrollTo(0, yAntes); h.style.scrollBehavior = b; }
    }
  }
  function renderSync() { const s = $('#sync'); if (s) s.textContent = E.statusSync + (E.res ? ' · hoje ' + dataBR(E.hoje) : ''); const l = $('#syncLat'); if (l) l.textContent = E.statusSync; }
  function seletorMes() {
    return `<div class="seletor"><button data-mes="-1" aria-label="Mês anterior">‹</button><span data-mespick="1" role="button" aria-label="Escolher mês">${nomeMes(E.mes)}<svg viewBox="0 0 12 12" aria-hidden="true"><path d="m3 4.5 3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></span><button data-mes="1" aria-label="Próximo mês">›</button></div>`;
  }
  // diálogo aberto ganha um passo no histórico: o "voltar" do celular fecha o diálogo, não a tela
  let ignorarPop = false;
  { const dlg = document.getElementById('dlg'), sm = dlg.showModal.bind(dlg);
    dlg.showModal = () => { sm(); try { if (!(history.state && history.state.dlg)) history.pushState({ aba: E.aba, dlg: 1 }, '', location.hash); } catch (e) { /* */ } };
    dlg.addEventListener('close', () => { if (history.state && history.state.dlg) { ignorarPop = true; history.back(); } }); }
  window.addEventListener('popstate', (ev) => {
    if (ignorarPop) { ignorarPop = false; return; }
    const d = document.getElementById('dlg'); if (d && d.open) { d.close(); return; }
    const a = (ev.state && ev.state.aba) || (location.hash.match(/^#\/(\w+)/) || [])[1] || 'painel';
    if (pushes > 0) pushes--;
    voltando = true;
    if (a === 'caixinhas') { const cx = (ev.state && ev.state.cx) || ''; if (E.aba === 'caixinhas') { E.cxTela = Object.assign(E.cxTela || {}, { sel: cx, msg: '' }); E.aba = a; render(); return; } E.aba = a; if (E.cxTela) E.cxTela.sel = cx; render(); return; }   // v1.18 · o detalhe da caixinha é um passo: voltar mostra a lista
    E.aba = a; render();
  });
  function passoCx(nome) {   // v1.18 · abrir uma caixinha: um passo no histórico; fechar pelo botão volta esse passo
    try {
      if (nome) { history.pushState({ aba: 'caixinhas', cx: nome }, '', '#/caixinhas'); pushes++; return false; }
      if (history.state && history.state.cx && pushes > 0) { history.back(); return true; }
    } catch (e) { /* */ }
    return false;
  }
  function voltar() {
    if (history.state && history.state.cx) { if (E.cxTela) E.cxTela.sel = ''; if (pushes > 1) { pushes--; history.go(-2); return; } }   // o × da folha fecha a tela toda
    if (pushes > 0) history.back();
    else { voltando = true; E.aba = origem() || voltarPara(); render(); }
  }

  // ---------- Consolidado ----------
  function ctxQuadro() { return { E, esc, TITULOS, aviso, ehCel, render, salvar: () => { salvarEEnviar(); } }; }
  // v1.04 · guardar: salva e sincroniza sem redesenhar (o rascunho do aporte é gravado ao sair do campo e o toque no botão não se perde)
  function guardar() { nMudou++; salvarEEnviar(); }
  function ctxVirada() { return { abrirPlanejado, abrirRenda, abrirGasto, rolarTopo, E, $, esc, brl, pct, MESES, nomeMes, mesCurto, dataBR, mudou, render, guardar, nMudou: () => nMudou, passoCx }; }
  function telaPainel() {
    const R = E.res, mes = E.mes, mesHoje = E.hoje.slice(0, 7), nomeM = MESES[+mes.slice(5) - 1], atual = mes === mesHoje;
    const lp = lpVisto(R.painel.find((x) => x.mes === mes));
    const orc = R.orcamento(mes), tx = R.taxa(mes), rm = R.resumoMes(mes), rt = R.ritmo.meses[mes];
    const pend = atual ? seguro(() => Pendencias.conferir(E.dados, R, E.hoje), null) : null, pAlerta = pend ? pend.itens.filter((x) => x.tipo !== 'ok' && x.chave !== 'virada').sort((a, b) => (b.tipo === 'lembrete') - (a.tipo === 'lembrete')) : [];   // v0.69 · lembretes (com data) primeiro; a virada já tem a faixa própria no Hoje
    // v0.69 · aviso pequeno quando um grupo com limite passa de 80% no mês
    const limA = atual ? seguro(() => Limites.alertas(E.dados, R, mesHoje), []) : [];
    const lnAv = (ir, sel, txt, ruim) => `<button class="av-l${ruim ? ' ruim' : ''}" data-ir="${ir}"><span class="av-n">${sel}</span><span class="av-t">${txt}</span>${ICN.seta}</button>`;
    const faixaLim = limA.length ? lnAv('estrat', '!', `${limA.slice(0, 2).map((x) => `${esc(x.grupo)} <b>${x.nivel === 2 ? 'passou do limite' : pct(x.pct) + ' do limite'}</b>`).join(' · ')}${limA.length > 2 ? ' e mais ' + (limA.length - 2) : ''}`, limA.some((x) => x.nivel === 2)) : '';
    const faixaPend = pAlerta.length ? lnAv('inicio', pAlerta.length, esc(pAlerta[0].txt) + (pAlerta.length > 1 ? ' e mais ' + (pAlerta.length - 1) : '')) : '';
    // v1.22 · virada, pendências e limite de grupo eram três faixas de três jeitos: agora são linhas de um cartão só, embaixo do número do dia
    const vb = TelaVirada.resumoBanner(ctxVirada()), faixaVir = vb ? lnAv('virada', ICN.virada, vb.replace(/<small>[\s\S]*?<\/small>/g, '').replace(/<[^>]+>/g, '').trim()) : '';
    const avisosH = faixaVir + faixaPend + faixaLim ? `<div class="avs">${faixaVir + faixaPend + faixaLim}</div>` : '';
    const cel = ehCel(); E.celAnt = cel;
    // v0.92 · no computador o Hoje vira duas colunas: à esquerda o Por dia e, logo abaixo, o Ritmo (o detalhe dele);
    // à direita os quatro números em 2 × 2, a faixa dos cartões e os atalhos do mês. Depois, na largura toda, o gráfico escolhido e o Orçamento.
    let h = (cel ? heroHoje() : '') + avisosH + (cel ? '' : '<div class="hoje-grade"><div class="hg-esq">' + cartaoDia() + '%%RITMO%%</div><div class="hg-dir">') + '<div class="kpis kpis-topo">';
    // v0.89 · Livre: Na conta e Sobras no mesmo cartão; o gasto do mês vira a barra (o cartão Gasto do mês saiu)
    if (lp) {
      const ren = lp.renda, nc = atual ? R.naConta() : null, L = [];
      let d = 'Livre = o que sobra do dinheiro do mês.';
      if (nc) {
        L.push(['Na conta', brl(nc.conta)]);
        if (nc.guardado >= 0.5) L.push(['Sobras', brl(nc.guardado)]);
        else if (Math.abs(nc.aSair) >= 0.5) L.push([nc.aSair > 0 ? 'a sair' : 'a entrar', brl(Math.abs(nc.aSair))]);
        d += ' Na conta = estimativa do saldo no banco hoje' + (nc.aSair >= 0.5 ? ' (ainda saem ' + brl(nc.aSair) + ')' : '') + '.' + (nc.guardado >= 0.5 ? ' Sobras = o que está guardado ' + (nc.nomesSaldo.length > 1 ? 'nas caixinhas ' + nc.nomesSaldo.join(' e ') : 'na ' + nc.nomesSaldo[0]) + '.' : '');
      } else if (ren > 0) L.push(['renda', brl(ren)]);
      // v1.15 · mês futuro: o Livre desconta o consumo que o modelo ainda espera (o mesmo da Cascata logo abaixo)
      const pvL = consumoPrevistoMes(mes), livre = lp.sobra - (pvL ? pvL.v : 0);
      if (pvL) { L.push(['consumo previsto', brl(pvL.v)]); d += ' Mês futuro: já desconta ' + brl(pvL.v) + ' de consumo que o modelo ainda espera (só com o lançado, sobrariam ' + brl(lp.sobra) + ').'; }
      d += ' A barra é o gasto do mês (consumo, fixos, parcelas, caixinhas e investimento) sobre a renda.' + (nc ? ' Toque para ver a conta.' : '');
      h += kpi('Livre', brl(livre), L, livre < -0.5, nc ? 'naconta' : '', d,
        ren > 0 ? { v: orc.total / ren, t: 'gasto ' + brl(orc.total) + ' de ' + brl(ren) + ' · ' + pct(orc.total / ren), ruim: orc.total > ren + 0.5 } : null, 'kpi-livre');
    } else h += kpi('Gasto do mês', brl(orc.total), [], false, '', 'Tudo que saiu no mês: consumo, fixos, parcelas, caixinhas e investimento.', null, 'kpi-livre');
    // taxa de investimento (v0.89 · sem a média e o "com o plano"; a média fica na dica)
    {
      const L = [['investido', brl(tx.investido)]];
      if (mes >= mesHoje && rm.investidoPrevisto >= 0.5) L.push(['falta aportar', brl(rm.investidoPrevisto)]);
      // v0.69: meta do mês = % de investir das rendas do mês (pesado pelo valor); mês aberto não fica vermelho por renda que ainda vai entrar
      const meta = tx.meta, baixo = tx.mes !== null && tx.mes < meta - 0.0005, ruimInv = baixo && mes < mesHoje;
      h += kpi('Investido', pct(tx.mes), L, ruimInv, 'aporte',
        'Taxa de investimento = aportes do mês ÷ renda do mês. Meta: ' + pct(meta) + (tx.metaPadrao ? ' (padrão; sem % de investir na aba Renda)' : ' (o % de investir de cada renda do mês, pesado pelo valor)') + '. A barra vai até o dobro da meta. Toque para calcular o aporte.' + (tx.media !== null ? ' Média dos últimos ' + tx.meses + ' meses: ' + pct(tx.media) + '.' : '') + (mes >= mesHoje ? ' No mês aberto, a renda prevista já conta, então a taxa sobe conforme os aportes entram.' : ''),
        tx.mes !== null && meta > 0 ? { v: tx.mes / (2 * meta), marca: 0.5, t: 'meta ' + pct(meta), ruim: ruimInv } : null);
    }
    h += cartaoProjecao() + cartaoLiberdade();
    h += '</div>' + atalhosMes() + (cel ? '' : '</div></div>');
    // o Ritmo: no celular vem aqui; no computador entra na coluna da esquerda (no lugar de %%RITMO%%)
    let gr = '<div class="g-ritmo">';
    if (rt) {
      const diaFim = rt.corrente ? +E.hoje.slice(8, 10) : rt.dias, real = rt.real[diaFim], marco = rt.linhaVer[rt.dias];
      let pil = '';
      const fimP = rt.corrente ? (rt.faixa ? rt.faixa.fim : rt.projecao ? rt.projecao[rt.dias] : null) : real;
      if (fimP !== null && fimP !== undefined) {
        const desv = Math.round(fimP - marco);
        if (desv !== 0) pil = `<span class="pil ${desv > 0 ? 'ruim' : 'bom'}"><b>${desv > 0 ? '+' : '−'}${brl(Math.abs(desv)).replace('−', '')}</b>${desv > 0 ? 'acima' : 'abaixo'} ${rt.tipoLinhaVer === 'S' ? 'da Sustentável' : 'da linha da fase'}${rt.corrente ? ' no fim do mês' : ''}</span>`;
      }
      gr += `<div class="painel"><div class="cab"><div><h2>Ritmo ${info('Consumo do dia a dia somado ao longo do mês. A linha tracejada é a linha da fase: uma reta de 0 até Sustentável − Sobra e, passou dela, uma reta de 0 até a Sustentável, a mesma linha do Por dia. Ela não recomeça do teu gasto na troca de fase e não passa da Sustentável. Passou de Sustentável − Sobra, a reta até ela continua bem apagada, só como referência. A Meta, que inclui a sobra dos meses anteriores, só aparece (reta fina) quando o gasto passa da Sustentável, na fase 3; os pontinhos são a projeção até o fim do mês e o colchete, a faixa de 80%. ' + (rt.corrente ? 'Toque no ponto de hoje para ampliar os dias em volta.' : ''))}</h2><div class="sub">${rt.corrente ? 'dia ' + diaFim + ' de ' + rt.dias : 'mês fechado'}${rt.marcos.length > 1 ? ' · fase ' + (rt.faseFim + 1) + ' de ' + rt.marcos.length : ''}</div></div>${pil}${rt.corrente ? `<button class="rt-prev" data-ir="prev" title="Como a previsão do fim do mês foi mudando">${ICN.lupa}Previsão</button>` : ''}</div>
        <div class="legenda" id="legRitmo"></div><div id="grafRitmo"></div>${rt.corrente ? Gaveta.html('hj_rastro', 'Como a previsão mudou', 'rodar o mês', '<div class="rt-rastro" id="rtRastro"></div>', { dentro: true, cls: 'rt-gv' }) : ''}
</div>`;
    } else if (lp) gr += painelCascata(lp, nomeM);
    gr += '</div>';
    if (cel) h += gr; else h = h.replace('%%RITMO%%', () => gr);
    h += '<div class="hoje-graf so-dir"><div class="g-baixo g-dir">' + areaDireita(mes, lp, rm, orc) + '</div></div>';
    h += orcamentoPainel(mes);
    if (!E.dados.renda.length) h += '<button type="button" class="msg" data-acao="novarenda">Lance a sua renda para o app calcular o livre e o orçamento. <b>Lançar renda</b></button>';   // v1.18 · sem renda a cascata não fecha: o aviso técnico não ajudava
    else if (R.avisos.length) h += `<div class="msg">${R.avisos.map(esc).join('<br>')}</div>`;
    return h;
  }
  // botão (i): a explicação abre num balão
  const info = (t) => (t ? `<button class="info" type="button" data-dica="${esc(t)}" aria-label="O que é isto?">i</button>` : '');
  // cartão: rótulo (i), valor, barrinha opcional {v, marca, t, ruim} e linhas [rótulo, valor, classe]
  function kpi(rot, val, linhas, alerta, acao, dica, bar, cls) {
    let corpo = '';
    if (bar) {
      const w = Math.max(0, Math.min(1, bar.v || 0)) * 100;
      corpo += `<div class="kb${bar.ruim || (bar.v > 1.0005 && !bar.marca) ? ' ruim' : ''}"><div class="kb-tr"><i style="width:${w.toFixed(1)}%"></i>${bar.marca ? `<b style="left:${(bar.marca * 100).toFixed(1)}%"></b>` : ''}</div>${bar.t ? `<span>${esc(bar.t)}</span>` : ''}</div>`;
    }
    if (typeof linhas === 'string') corpo += `<div class="det">${linhas}</div>`;
    else if (linhas && linhas.length) corpo += '<div class="kl">' + linhas.map(([a, b, c]) => `<div${c ? ` class="${c}"` : ''}><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('') + '</div>';
    return `<div class="kpi${cls ? ' ' + cls : ''}${acao ? ' clicavel' : ''}"${acao ? ` data-acao="${acao}"` : ''}><div class="rot">${esc(rot)}${info(dica)}</div><div class="val${alerta ? ' ruim' : ''}">${val}</div>${corpo}</div>`;
  }
  // v0.89 · Cartões era uma faixa fina embaixo dos quatro números; v0.95 · vira a primeira linha do "Este mês":
  // um ponto de cor por cartão (verde = paga, âmbar = em aberto, vermelho = vence em até 3 dias) e o total em aberto à direita
  function cartoesHoje() {
    const S = E.res.cartoes || Cartoes.carregar(E.dados, E.hoje);   // res.cartoes só existe depois do 1º pagamento
    if (!S || !S.cartoes.length) return { v: '', s: 'nenhum cartão' };
    const ciclos = seguro(() => Ciclo.doEstado(E.dados, S), {});
    let aberto = 0, urg = false;
    const ch = S.cartoes.map((c) => {
      const r = Cartoes.resumo(S, c), ci = ciclos[c]; let cls = 'ok', t = 'paga';
      if (ci && ci.fechada && ci.fechada.aberto >= 0.005) { aberto += ci.fechada.aberto; cls = ci.fechada.diasVence <= 3 ? 'ruim' : 'aviso'; t = 'vence ' + dm(ci.fechada.vence); if (cls === 'ruim') urg = true; }
      else if (r.aberto >= 0.005) { aberto += r.aberto; cls = 'aviso'; t = 'em aberto'; }
      else if (!(r.fatura >= 0.005)) { cls = 'nada'; t = 'nada em aberto'; }
      return `<span class="ha-ch" title="${esc(c)}: ${esc(t)}"><i class="pt ${cls}" aria-hidden="true"></i>${esc(c.replace(/^Cartão /, ''))}<span class="sr">: ${esc(t)}</span></span>`;
    });
    return { v: aberto >= 0.5 ? brl(aberto) : '', h: `<span class="ha-s ha-chs">${ch.join('')}</span>`, ruim: urg, est: aberto >= 0.5 ? '' : 'ok' };
  }
  // cartão do dia (o primeiro, em destaque): quanto dá para gastar por dia e os dias do mês
  // v0.95 · os números miúdos do Por dia (computador): cada um com o rótulo curto em cima e o valor embaixo
  function statsDia(c) {
    const rm = E.res.resumoMes(E.mes), fim = c.fim, porVir = rm.consumoAgendado + rm.consumoPrevisto, fo = c.folgaDia, L = [];
    L.push(Math.abs(fo) < 0.5 ? ['Na linha hoje', '✓', 'bom'] : fo < 0 ? ['Acima da linha', brl(-fo), 'ruim'] : ['Folga hoje', brl(fo), 'bom']);
    if (c.ritmoMeta < 0) L.push(['Passou da Meta', brl2(c.estourou), 'ruim']); else if (c.temMetaAcima) L.push(['Até a Meta /dia', brl(c.ateMetaDia), '']);   // v1.11 · sem centavos e com o "/dia" no rótulo: "R$ 1.027,28/dia" passava da borda do cartão no computador
    L.push(['Consumo', brl(rm.consumoReal), '']);
    if (fim) L.push(['Fim do mês ≈', brl(fim.p50), '']);
    if (porVir >= 0.5) L.push(['Por vir', brl(porVir), '']);
    return `<div class="kd-st">${L.map(([a, b, k]) => `<div class="${k}"><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('')}</div>`;
  }
  function cartaoDia() {
    const R = E.res, mes = E.mes, mh = E.hoje.slice(0, 7), rt = R.ritmo.meses[mes], nomeM = MESES[+mes.slice(5) - 1];
    const vv = (v) => { const cc = centavos(v); return `${cc.neg ? '−' : ''}R$ ${nf0.format(cc.i)}<small>,${cc.c}</small>`; };
    let rot, val, sub, dica, dias = '';
    if (mes === mh && R.ritmo.cartao && rt) {
      const c = R.ritmo.cartao, pd = porDiaCartao(c);
      rot = pd.passou ? 'Passou da linha' : 'Por dia até o fim do mês';
      val = vv(pd.v) + (pd.passou ? '' : '<small class="por">/dia</small>');
      sub = statsDia(c);   // v0.95 · a folga, a Meta, o consumo e o fim do mês em colunas à direita do número (antes, quatro linhas embaixo dele)
      dica = 'Quanto você pode gastar por dia, até o fim do mês, sem passar da linha ' + (c.tipoLinhaDia === 'P' ? 'da fase atual' : 'Sustentável') + ' (' + brl(c.linhaDia) + '). Passou dela, o cartão mostra quanto passou, e o número não volta a subir. Folga = quanto você está abaixo da linha hoje.' + (c.temMetaAcima ? ' A Meta do mês (' + brl(c.dispMeta) + ') inclui a sobra dos meses anteriores e fica na linha de baixo.' : '') + (c.arrasto > 0 ? ' Arrasto do mês anterior: ' + brl(c.arrasto) + '.' : '') + ' Consumo = o dia a dia já pago (sem fixos, parcelas e o que a caixinha pagou).' + dicaFim() + ' Toque para conferir com o banco.';
      const dh = +E.hoje.slice(8, 10);
      dias = `<div class="dias-mini" data-mi="hj" data-j="${diasJ(rt, c, dh)}" ${ariaDias(dh, rt.dias)}>${Array.from({ length: rt.dias }, (_, k) => `<i class="${k + 1 < dh ? 'foi' : k + 1 === dh ? 'hoje' : ''}"></i>`).join('')}</div>`;
    } else if (rt) {
      const fim = rt.real[rt.dias], linha = rt.linhaVer[rt.dias];
      rot = 'Consumo de ' + nomeM; val = vv(fim);
      sub = [[fim <= linha ? 'abaixo da linha' : 'acima da linha', brl(Math.abs(linha - fim))], ['meta', brl(rt.meta)], ['média', brl(fim / rt.dias) + '/dia']];
      dica = 'Consumo do dia a dia no mês fechado, comparado com a linha da última fase (' + brl(linha) + '). Meta: ' + brl(rt.meta) + '.';
    } else {
      const lp = lpVisto(R.painel.find((x) => x.mes === mes)); if (!lp) return '';
      const pv = consumoPrevistoMes(mes), sob = lp.sobra - (pv ? pv.v : 0);   // v1.15 · com o consumo previsto, como a Cascata
      // v1.16 · gasto previsto = tudo o que sai no mês (separado + consumo + consumo previsto). Antes era renda − sobra, e a sobra
      // traz o saldo do mês anterior: com saldo, o gasto saía menor do que é ou até negativo (−R$ 5.015 com R$ 9.897 de saldo)
      const entra = lp.disponivel + lp.separado, antes = entra - lp.renda;   // renda + saldo anterior (+ ajuste e outras entradas)
      rot = 'Livre previsto'; val = vv(sob); sub = [['renda', brl(lp.renda)]].concat(Math.abs(antes) >= 0.5 ? [['saldo anterior', brl(antes)]] : [], [['gasto previsto', brl(entra - sob)]]);
      dica = 'Mês futuro: o que deve sobrar livre com o que já está lançado e previsto' + (lp.temPrevisto ? ', depois do resto previsto de ' + nomeMes(lp.mesAnterior).toLowerCase() + ' (' + brl(lp.restante) + ')' : '') + (pv ? ', contando ' + brl(pv.v) + ' de consumo que o modelo ainda espera (só com o lançado: ' + brl(lp.sobra) + ')' : '') + '.';
    }
    return `<div class="kpi kpi-dia clicavel" data-acao="ritmo"><div class="rot">${esc(rot)}${info(dica)}</div><div class="val">${val}</div>${typeof sub === 'string' ? sub : `<div class="kl">${sub.map(([a, b]) => `<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('')}</div>`}${dias}</div>`;
  }

  // ---------- Orçamento: meses lado a lado (quantos couberem) e as linhas do mês escolhido ----------
  function mesesOrcamento() {
    const w = window.innerWidth, larga = w >= 1000;
    const util = larga ? w - 248 - 56 - 44 - (w >= 1800 ? 428 : 368) : w - 32 - 36;   // área do gráfico (tira a lista ao lado no computador)
    return Math.max(4, Math.min(24, Math.floor(util / (larga ? 58 : 42))));
  }
  function orcamentoPainel(mesFim) {
    const R = E.res, N = mesesOrcamento(); E.orcN = N;
    const ini = seguro(() => Tendencia.opcoes(E.dados).inicio, '2026-01');
    const meses = []; for (let k = N - 1; k >= 0; k--) { const m = Motor.somaMes(mesFim, -k); if (m >= ini) meses.push(m); }
    for (let k = 1; meses.length < N && k <= 24; k++) { const m = Motor.somaMes(mesFim, k), o = R.orcamento(m); if (!(o.rendaPainel > 0) && o.total < 0.5) break; meses.push(m); }   // sobra espaço: completa com os meses seguintes (previstos)
    const dados = meses.map((m) => {
      const o = R.orcamento(m), lin = (n) => (o.linhas.find((l) => l.linha === n) || {}).gastei || 0;
      const pv = consumoPrevistoMes(m);   // v1.15 · mês futuro: o consumo que o modelo ainda espera, pontilhado em cima do lançado
      return { m, renda: o.rendaPainel || 0, fixos: lin('Fixos'), ess: lin('Essencial'), esc: lin('Escolha'), prev: pv ? pv.v : 0, cx: o.pagoPorCaixinha || 0, guard: Math.max(0, lin('Investir') + lin('Caixinhas') - (o.pagoPorCaixinha || 0)), o };
    });
    const sel = dados.find((x) => x.m === (E.orcSel && meses.includes(E.orcSel) ? E.orcSel : mesFim)) || dados[dados.length - 1];
    if (!sel) return '';
    const topo = Math.max(1, ...dados.map((d) => Math.max(d.renda, d.fixos + d.ess + d.esc + d.prev + d.cx + d.guard)));
    const temPrev = dados.some((d) => d.prev > 0.5);
    const CORES = [['fixos', 'Fixos', 'var(--c-fixos)'], ['ess', 'Essencial', 'var(--c-ess)'], ['esc', 'Escolha', 'var(--c-esc)'], ...(temPrev ? [['prev', 'Consumo previsto', '']] : []), ['cx', 'Pago por caixinha', 'var(--c-cx)'], ['guard', 'Guardado', '']];
    const col = (d, ci) => {
      const consumo = d.fixos + d.ess + d.esc + d.cx;
      const seg = CORES.map(([k, , c]) => d[k] > 0.5 ? `<i class="seg-${k}" style="height:${(d[k] / topo * 100).toFixed(2)}%${c ? ';background:' + c : ''}"></i>` : '').join('');
      const nm = MESES[+d.m.slice(5) - 1].slice(0, 3);
      return `<button class="ob${d.m === sel.m ? ' on' : ''}${d.m > E.hoje.slice(0, 7) ? ' fut' : ''}" style="--i:${ci}" data-orcmes="${d.m}" aria-pressed="${d.m === sel.m}" data-tip="${nm}/${d.m.slice(2, 4)}: gasto ${brl(consumo)}${d.prev > 0.5 ? ' + previsto ' + brl(d.prev) : ''}, guardado ${brl(d.guard)}, renda ${brl(d.renda)}">
        <span class="ob-v">${d.renda > 0 && d.m <= E.hoje.slice(0, 7) ? pct(consumo / d.renda) : ''}</span><span class="ob-pilha">${d.renda > 0 ? `<b class="ob-renda" style="bottom:${(d.renda / topo * 100).toFixed(2)}%"></b>` : ''}${seg}</span><span class="ob-m">${nm}${d.m.slice(5) === '01' ? '<small>' + d.m.slice(2, 4) + '</small>' : ''}</span></button>`;
    };
    const o = sel.o, nomeSel = MESES[+sel.m.slice(5) - 1];
    const linhas = o.linhas.map((l) => {
      const u = l.plano ? l.gastei / l.plano : null;
      return `<div class="ol" data-ln="${esc(l.linha)}" data-g="${Math.round(l.gastei)}"><div class="ol-t"><span>${esc(l.linha)}</span><span><b>${brl(l.gastei)}</b>${l.plano !== null ? ' de ' + brl(l.plano) : ''}</span></div>
        <div class="ol-tr"><div class="${u !== null && u > 1.005 ? 'passou' : ''}" style="width:${u === null ? 0 : Math.min(100, u * 100).toFixed(1)}%"></div></div></div>`;
    }).join('');
    const T = seguro(() => Tendencia.calcular(E.dados, R, E.hoje, mesFim), null), C = T && T.cartoes;
    const stat = (c, d) => (c ? `<div class="ost"><span>${esc(c.rot)}${info(String(d || '').replace(/\n/g, '. ').replace(/\.\. /g, '. '))}</span><b>${esc(c.val)}<small> ${esc(c.un || '')}</small></b></div>` : '');
    const estado = o.congelado ? `orçamento congelado · ${pct(o.total / o.totalPlano)} usado` : 'sem orçamento congelado';
    return `<section class="painel orc" data-mi="orc"><div class="orc-cab"><div><h2>Orçamento ${info('Cada coluna é um mês: o quanto da renda foi para fixos, essencial, escolha e o que a caixinha pagou; em cima, mais claro, o que foi guardado (caixinhas e investimento). O traço é a renda do mês.' + (temPrev ? ' Nos meses que vêm, a parte pontilhada é o consumo que o modelo ainda espera, além do que já está lançado.' : '') + ' Toque num mês para ver as linhas do plano.')}</h2><div class="sub">${esc(nomeSel)} · ${esc(estado)}</div></div></div>
      <div class="orc-corpo"><div class="orc-graf"><div class="orc-cols" style="--n:${dados.length}">${dados.map((d, i) => col(d, i)).join('')}</div>
        <div class="orc-leg">${CORES.map(([k, t, c]) => `<span><i class="seg-${k}"${c ? ` style="background:${c}"` : ''}></i>${t}</span>`).join('')}<span><i class="leg-renda"></i>Renda</span></div></div>
        <div class="orc-lin">${linhas}${sel.prev > 0.5 ? `<div class="ol ol-prev"><div class="ol-t"><span>Consumo previsto ${info('O consumo do dia a dia que o modelo da Projeção ainda espera para o mês, além do que já está lançado. Fica fora do Gasto e das linhas acima até virar gasto de verdade.')}</span><span><b>+${brl(sel.prev)}</b></span></div></div>` : ''}${o.pendente ? `<div class="ol"><div class="ol-t"><span>Sem Precisava?</span><span><b>${brl(o.pendente)}</b></span></div></div>` : ''}
        <div class="ol-rod"><span>Gasto ${brl(o.total)}${o.totalPlano ? ' de ' + brl(o.totalPlano) : ''}</span><span>Renda ${brl(o.rendaPainel)}</span></div></div></div>
      ${C ? Gaveta.html('hj_orc', 'Rigidez e dias à frente', [C.rig, C.dias].filter(Boolean).map((c) => esc(String(c.val).trim() + (/^\d+$/.test(String(c.val).trim()) ? ' ' + (c.un || '') : ''))).join(' · '), `<div class="orc-stats">${stat(C.gasto, T.dicas.gasto) + stat(C.rig, T.dicas.rig) + stat(C.dias, T.dicas.dias)}</div>`, { dentro: true }) : ''}</section>`;
  }

  // ---------- balões: dica (i) e seletor de mês ----------
  function fecharPop() { const p = document.getElementById('pop'); if (p) p.remove(); }
  function abrirPop(ancora, html, cls) {
    fecharPop();
    const p = document.createElement('div'); p.id = 'pop'; p.className = 'pop ' + (cls || ''); p.innerHTML = html; document.body.appendChild(p);
    const r = ancora.getBoundingClientRect(), w = p.offsetWidth, vw = document.documentElement.clientWidth;
    let x = r.left + r.width / 2 - w / 2; x = Math.max(10, Math.min(vw - w - 10, x));
    let y = r.bottom + 8; if (y + p.offsetHeight > window.innerHeight - 10 && r.top - p.offsetHeight - 8 > 10) y = r.top - p.offsetHeight - 8;
    p.style.left = x + 'px'; p.style.top = (y + window.scrollY) + 'px';
  }
  function popMes(ancora) {
    const ano = E.popAno || +E.mes.slice(0, 4), mh = E.hoje.slice(0, 7), comDados = new Set(E.res ? E.res.painel.map((l) => l.mes) : []);
    const ms = MESES.map((n, i) => { const k = ano + '-' + String(i + 1).padStart(2, '0'); return `<button data-popmes="${k}" class="${k === E.mes ? 'on' : ''}${k === mh ? ' hoje' : ''}${comDados.has(k) ? '' : ' vazio'}">${n.slice(0, 3)}</button>`; }).join('');
    abrirPop(ancora, `<div class="pm-cab"><button data-popano="-1" aria-label="Ano anterior">‹</button><b>${ano}</b><button data-popano="1" aria-label="Próximo ano">›</button></div><div class="pm-grade">${ms}</div><button class="pm-hoje" data-popmes="${mh}">Ir para o mês atual</button>`, 'pop-mes');
  }
  // Tendência do orçamento (ModuloOrcamentoPainel): últimos 6 meses até o mês escolhido + 3 cartões; tocar num mês ou cartão mostra o detalhe
  function tendenciaOrcamento() {
    if (typeof Tendencia === 'undefined' || !E.res.painel.length) return '';
    try { return Tendencia.html(Tendencia.calcular(E.dados, E.res, E.hoje, E.mes), E.tendSel); } catch (e) { return ''; }
  }
  function textoPlano(o) {
    if (!o.congelado) return 'Sem orçamento congelado neste mês · gasto ' + brl(o.total);
    const fora = o.linhas.filter((l) => l.plano && l.gastei > l.plano + 0.5).map((l) => l.linha);
    return 'Orçamento do mês: gasto ' + nf0.format(Math.round(o.total)) + ' de ' + nf0.format(Math.round(o.totalPlano)) + ' (' + pct(o.total / o.totalPlano) + ') · ' + (fora.length ? 'passou: ' + fora.join(', ') : 'tudo dentro');
  }
  function tabelaOrcamento(o) {
    let h = '<div class="rolar" style="margin-top:8px"><table><thead><tr><th>Linha</th><th>Orçamento %</th><th>Devo gastar</th><th>Gastei</th><th>Utilizado</th><th>% da renda</th></tr></thead><tbody>';
    o.linhas.forEach((l) => {
      const u = l.plano ? l.gastei / l.plano : null;
      h += `<tr><td>${l.linha}</td><td>${l.pct !== null ? nf1.format(l.pct) + '%' : '—'}</td><td>${l.plano !== null ? brl(l.plano) : '—'}</td><td>${brl(l.gastei)}</td>
        <td>${u !== null ? `<div style="display:flex;gap:6px;align-items:center;justify-content:flex-end"><div class="barra ob-t ob-mini${u > 1.005 ? ' ob-ru' : u >= 0.8 ? ' ob-av' : ''}" data-mi="ob" data-g="${l.gastei}" data-l="${l.plano}" style="flex:1"><i class="ob-f" style="width:${(Math.min(1, u) / 1.25 * 100).toFixed(1)}%"></i><i class="ob-g"></i><u class="ob-lim" style="left:80%"></u><i class="ob-x" style="left:80%;width:${(Math.min(Math.max(0, u - 1), 0.25) / 1.25 * 100).toFixed(1)}%"></i></div>${pct(u)}</div>` : '—'}</td><td>${pct(l.pctRenda)}</td></tr>`;
    });
    if (o.pendente) h += `<tr><td>Pendente</td><td>—</td><td>—</td><td>${brl(o.pendente)}</td><td></td><td></td></tr>`;
    h += `<tr class="total"><td>Total</td><td></td><td>${o.totalPlano ? brl(o.totalPlano) : '—'}</td><td>${brl(o.total)}</td><td>${o.totalPlano ? pct(o.total / o.totalPlano) : ''}</td><td>${pct(o.rendaPainel ? o.total / o.rendaPainel : null)}</td></tr></tbody></table></div>`;
    // v0.69: diz de que jeito o mês foi somado (outras telas contam pela data da compra e sem o que a caixinha pagou)
    const arrO = seguro(() => (E.res.painel.find((x) => x.mes === o.mes) || {}).arrasto || 0, 0);
    h += `<div class="det" style="margin-top:6px">Renda: ${brl(o.rendaPainel)}${o.sobraPlanejada ? ' · sobra planejada ' + brl(o.sobraPlanejada) : ''}${o.pagoPorCaixinha >= 0.5 ? ' · Caixinhas inclui ' + brl(o.pagoPorCaixinha) + ' pagos pelas caixinhas' : ''}${arrO >= 0.5 ? ' · Essencial e Escolha incluem ' + brl(arrO) + ' de arrasto do mês anterior' : ''}</div>`;
    return h;
  }
  // Mês futuro: a cascata (waterfall vertical) no lugar do Ritmo: primeiro as receitas, depois as despesas; cada coluna flutua do saldo corrente até o novo saldo
  function painelCascata(lp, nomeM) {
    const o = seguro(() => E.res.orcamento(lp.mes), null), lin = (n) => { const l = o && o.linhas.find((q) => q.linha === n); return l ? (l.gastei > 0.5 ? l.gastei : (l.plano || 0)) : 0; };
    const entra = [{ n: 'Renda', c: 'Renda', v: lp.renda, k: 'in' }], sai = [];
    // v1.17 · as parcelas ficam na linha Fixos do Orçamento, mas aqui têm coluna própria (Parcelas): tira de Fixos para não
    // aparecer duas vezes (e Investir e Caixinhas encolherem num "Plano e outros" menor do que é)
    const parc = Math.max(0, lp.disponivel - (lp.arrasto || 0) - lp.paraConsumo), lFix = o && o.linhas.find((q) => q.linha === 'Fixos');
    const fixos = lFix && lFix.gastei > 0.5 ? Math.max(0, lFix.gastei - parc) : lin('Fixos');
    const sep = [['Fixos', fixos], ['Investir', lin('Investir')], ['Caixinhas', lin('Caixinhas')]].filter((x) => x[1] > 0.5), soma = sep.reduce((q, x) => q + x[1], 0);
    if (lp.separado > 0.5) {
      if (sep.length && soma <= lp.separado + 1) { sep.forEach(([n, v]) => sai.push({ n, c: n, v: -v, k: 'out' })); if (lp.separado - soma >= 1) sai.push({ n: 'Plano e outros', c: 'Plano', v: -(lp.separado - soma), k: 'out' }); }
      else sai.push({ n: 'Separado', c: 'Separado', v: -lp.separado, k: 'out' });
    }
    const pon = (n, c, v) => (Math.abs(v) >= 0.5 ? (v >= 0 ? entra : sai).push({ n, c, v, k: v >= 0 ? 'in' : 'out' }) : 0);
    pon('Saldo anterior', 'Saldo ant.', lp.saldoAnterior); pon('Ajuste', 'Ajuste', lp.ajuste || 0);
    const dif = lp.disponivel - (lp.renda - lp.separado + lp.saldoAnterior + (lp.ajuste || 0));
    pon('Outras entradas', 'Outras', dif);
    // v1.17 · o consumo do Motor já inclui o arrasto (a compra de antes que transbordou para o mês): sem tirar, ele saía duas
    // vezes (no Consumo e na coluna Arrasto) e os degraus não chegavam na Sobra
    const cons = lp.consumo - parc - (lp.arrasto || 0);
    // v1.15 · o consumo que o modelo ainda espera entra na mesma coluna, listrado embaixo do que já está lançado
    const pv = consumoPrevistoMes(lp.mes), extra = pv ? pv.v : 0, sobraP = lp.sobra - extra;
    if (cons + extra >= 0.5) sai.push({ n: 'Consumo', c: 'Consumo', v: -(cons + extra), k: 'out', lanc: cons, prev: extra });
    if (parc >= 0.5) sai.push({ n: 'Parcelas', c: 'Parcelas', v: -parc, k: 'out' });
    if ((lp.arrasto || 0) >= 0.5) sai.push({ n: 'Arrasto', c: 'Arrasto', v: -lp.arrasto, k: 'out' });
    const passos = entra.concat(sai); passos.push({ n: extra ? 'Sobra prevista' : 'Sobra', c: 'Sobra', v: sobraP, k: 'tot' });
    let run = 0; const pos = passos.map((x) => { if (x.k === 'tot') { run = x.v; return { a: 0, b: x.v, fim: x.v }; } const a = run; run += x.v; return { a, b: run, fim: run }; });
    const lo = Math.min(0, ...pos.map((q) => Math.min(q.a, q.b))), hi = Math.max(1, ...pos.map((q) => Math.max(q.a, q.b))), amp = (hi - lo) * 1.12, P = (v) => ((v - lo) / amp * 100).toFixed(2);
    const cur = (v) => { const a = Math.abs(v); return (v < 0 ? '−' : '') + (a >= 10000 ? (a / 1000).toFixed(a >= 100000 ? 0 : 1).replace('.', ',') + 'k' : nf0.format(Math.round(a))); };
    const nEnt = entra.length;
    const cols = passos.map((x, i) => {
      const q = pos[i], l = Math.min(q.a, q.b), w = Math.abs(q.b - q.a), cor = x.k === 'tot' ? (x.v < 0 ? 'var(--ruim)' : 'var(--acento)') : x.k === 'in' ? 'var(--bom)' : 'color-mix(in srgb, var(--ruim) 62%, var(--card))';
      const tip = `<strong>${esc(x.n)}</strong> ${x.k === 'tot' ? '' : x.v >= 0 ? '+' : '−'}${brl(Math.abs(x.v)).replace('−', '')}${lp.renda > 0 ? ' · ' + Math.round(Math.abs(x.v) / lp.renda * 100) + '% da renda' : ''}${x.prev ? '<br>lançado ' + brl(Math.max(0, x.lanc)) + ' · previsto ' + brl(x.prev) : ''}${x.k === 'tot' && extra ? '<br>só com o lançado: ' + brl(lp.sobra) : ''}${x.k === 'tot' ? '' : '<br>saldo depois: ' + brl(q.fim)}`;
      const topo = Math.max(q.a, q.b);
      // a parte prevista fica embaixo (é o que sai por último), listrada; a de cima é o que já está lançado
      const fp = x.prev ? Math.min(100, x.prev / Math.abs(x.v) * 100).toFixed(1) : 0, fundo = x.prev ? `linear-gradient(to top, transparent ${fp}%, ${cor} ${fp}%), repeating-linear-gradient(45deg, color-mix(in srgb, var(--ruim) 38%, var(--card)) 0 4px, color-mix(in srgb, var(--ruim) 14%, var(--card)) 4px 8px)` : cor;
      return `<div class="cs-c ${x.k}${i === nEnt ? ' ini' : ''}" style="--i:${i}" data-v="${Math.round(x.v)}" data-k="${x.k}" data-n="${esc(x.c)}" data-tip="${esc(tip)}"><div class="cs-t"><b class="cs-z" style="bottom:${P(0)}%"></b>${i < passos.length - 1 ? `<u style="bottom:${P(q.fim)}%"></u>` : ''}<i${x.prev ? ' class="cs-prev"' : ''} style="bottom:${P(l)}%;height:${Math.max(0.8, w / amp * 100).toFixed(2)}%;background:${fundo}"></i><em class="${x.v < 0 && x.k === 'tot' ? 'ruim' : ''}" style="bottom:calc(${P(topo)}% + 3px)">${x.k === 'tot' ? '' : x.v >= 0 ? '+' : ''}${cur(x.v)}</em></div><span class="cs-n">${esc(x.c)}</span></div>`;
    }).join('');
    const dias = new Date(+lp.mes.slice(0, 4), +lp.mes.slice(5), 0).getDate(), pd = lp.paraConsumo > 0 ? lp.paraConsumo / dias : 0;
    const leg = extra ? `<div class="cs-leg"><span><i class="cs-lg-l"></i>lançado</span><span><i class="cs-lg-p"></i>previsto pelo modelo</span>${info('Consumo previsto = o consumo típico do dia a dia' + (pv.meses ? ' (' + pv.meses + ')' : '') + ' e os planejados do mês, o mesmo da Projeção de 12 meses, menos o que já está lançado (' + brl(pv.lancado) + '). Com ele, a sobra prevista é ' + brl(sobraP) + '; só com o lançado, ' + brl(lp.sobra) + '.')}</div>` : '';
    return `<div class="painel cs"><div class="cab"><div><h2>Cascata de ${nomeM}</h2><div class="sub">${extra ? 'o que entra, depois o que sai, com o consumo previsto' : 'o que entra, depois o que sai'}</div></div><span class="pil ${sobraP < 0 ? 'ruim' : 'bom'}"><b>${brl(sobraP)}</b>${sobraP < 0 ? 'faltando' : 'sobrando'}</span></div>
      <div class="cs-cols mi-cs" data-mi="cs">${cols}</div>${leg}
      <div class="cs-ms"><div><small>Para consumo</small><b>${brl(Math.max(0, lp.paraConsumo))}</b></div><div><small>Por dia</small><b>${brl(pd)}</b></div><div><small>Sobra da renda</small><b>${lp.renda > 0 ? pct((sobraP - (lp.disponivel + lp.separado - lp.renda)) / lp.renda) : '—'}</b></div></div></div>`;
  }
  // Consumo do mês por grupo, com a mesma regra dos grupos do Fluxo: sem parcelas e sem pago por caixinha; o arrasto
  // (compra de antes do mês que transbordou para ele) fica fora, e a compra do mês que transbordou para a fatura seguinte entra.
  function gruposDoMes(mes) {
    const R = E.res;
    const GR = Virada.criarGrupos(E.dados), pg = {}, it = {}, ini = mes + '-01', fim = mes + '-31';
    const doMes = (x) => { const tr = String(x.desc || '').toLowerCase().includes('(transbordo)'), d = x.data || '';
      if (x.mes === mes) return !(tr && d !== '' && d < ini);
      return x.mes > mes && tr && d >= ini && d <= fim; };
    R.distribuicao.forEach((x) => { if (x.tipo !== 'Consumo' || !doMes(x) || Motor.ehParcela(x.desc)) return; const b = R.base.g[x.origem] || {}; if (b.pagoCx) return; const g = String(GR.grupoDe(b.desc || x.desc, b.obs) || '').trim() || 'Sem grupo'; pg[g] = (pg[g] || 0) + x.valor; (it[g] = it[g] || []).push({ desc: b.desc || x.desc, valor: x.valor, data: b.data || x.data }); });
    return Object.keys(pg).filter((k) => pg[k] > 0.005).map((k) => ({ nome: k, valor: pg[k], itens: it[k], n: 1 })).sort((a, b) => b.valor - a.valor);
  }
  // Área dos gráficos do Hoje: um seletor só (v0.62)
  function areaDireita(mes, lp, rm, orc) {
    const R = E.res, dir = GRAF_K.includes(E.dir) ? E.dir : 'grupos';
    let h = `<div class="painel"><div class="seg-dir seg-graf" role="group" aria-label="Gráfico">${GRAF.filter((x) => !GRAF_MAIS[x[0]]).map(([k, t]) => `<button data-dir="${k}" class="${dir === k ? 'ativo' : ''}" aria-pressed="${dir === k}">${t}</button>`).join('')}<button data-maisgraf="1" class="ai-mais${GRAF_MAIS[dir] ? ' ativo' : ''}" aria-haspopup="true">${GRAF_MAIS[dir] ? GRAF.find((x) => x[0] === dir)[1] : 'Mais'}${ICN.baixo}</button></div>`;
    if (dir === 'grupos') {
      // 10 + Outros (como na planilha); a linha de 80% do antigo Pareto fica dentro da lista (v0.62)
      const maxG = 10;
      let L = gruposDoMes(mes);
      if (L.length > maxG + 1) { const resto = L.slice(maxG); L = L.slice(0, maxG).concat([{ nome: 'Outros', valor: resto.reduce((s, x) => s + x.valor, 0), itens: [].concat(...resto.map((x) => x.itens)), n: resto.length }]); }
      h += Explorar.html(ctxVirada(), 'grupos', { L, mes, renda: lp && lp.renda });
    } else if (dir === 'calor') {
      h += TelaAnalises.resumoCalor(ctxVirada(), { grupos: gruposDoMes(mes) });   // no computador, ao lado do calendário: grupos do mês ou o dia tocado (v0.65)
    } else if (dir === 'fluxo') {
      h += TelaAnalises.resumoFluxo(ctxVirada());
    } else {
      h += Explorar.html(ctxVirada(), dir);
    }
    return h + '</div>';
  }
  // Gráfico do Ritmo: Real, linha da fase, Projeção e a faixa P10–P90 do fim do mês
  const SIG_RITMO = 0.6;   // quanto a linha real do Ritmo é alisada, em dias (0 = passa em cada ponto, com degraus)
  // v0.92 · no computador largo o Ritmo fica embaixo do Por dia e vai até a base da coluna da direita (os números e os atalhos)
  function alturaRitmo(alvo, padrao) {
    const esq = alvo.closest('.hg-esq'), dir = esq && esq.parentElement.querySelector('.hg-dir');
    if (!dir || getComputedStyle(esq).display !== 'flex' || !dir.lastElementChild) return padrao;
    const painel = alvo.closest('.painel'), pb = painel ? parseFloat(getComputedStyle(painel).paddingBottom) || 0 : 0;
    const ult = dir.lastElementChild; ult.style.flex = 'none';                 // a medida é a do conteúdo (os atalhos esticam depois, para as bases baterem)
    const rx = document.getElementById('rtRastro'), rg = rx && rx.closest('.gv'), rxH = rg ? rg.offsetHeight + (parseFloat(getComputedStyle(rg).marginTop) || 0) : 0;
    const sobra = ult.getBoundingClientRect().bottom - alvo.getBoundingClientRect().top - pb - rxH; ult.style.flex = '';
    return Math.round(Math.max(180, Math.min(440, sobra)));
  }
  // v0.97 · para o rastro do Ritmo: em cada dia do mês corrente, o fim do mês previsto naquele dia (o mesmo da Previsão),
  // a faixa de 80% e o caminho diário até o fim, esticado para terminar na previsão. Guardado enquanto os dados não mudam.
  let rxMemo = null;
  function rastroDados(m, n) {
    if (rxMemo && rxMemo.res === E.res && rxMemo.mes === E.mes) return rxMemo.v;
    let v = null;
    try {
      const s = typeof Previsao !== 'undefined' ? Previsao.serieMes(E.dados, E.res, E.mes) : null;
      if (s && !s.fechado) {
        v = s.linhas.slice(0, s.ate).filter((l) => l.tr && (l.modelo !== false || typeof l.proj === 'number')).map((l) => {
          const fim = l.modelo !== false ? l.modelo : l.proj, g0 = m.real[l.d] || 0, tr = l.tr, tn = tr[n];
          const T0 = typeof tn === 'number' && tn > g0 + 0.5 ? (fim - g0) / (tn - g0) : 1;
          const cam = (t) => (typeof tr[t] === 'number' && typeof tn === 'number' && tn > g0 + 0.5 ? g0 + (tr[t] - g0) * T0 : g0 + (fim - g0) * (t - l.d) / Math.max(1, n - l.d));
          return { d: l.d, fim, p10: typeof l.p10 === 'number' ? l.p10 : null, p90: typeof l.p90 === 'number' ? l.p90 : null, cam };
        });
        if (v.length < 2) v = null;
      }
    } catch (e) { v = null; }
    rxMemo = { res: E.res, mes: E.mes, v };
    return v;
  }
  function desenharRitmo() {
    const alvo = $('#grafRitmo'); if (!alvo) return;
    const m = E.res.ritmo.meses[E.mes]; if (!m) return;
    const W = Math.max(300, Math.min(1500, alvo.clientWidth || 640)), H = alturaRitmo(alvo, Math.round(Math.min(360, Math.max(220, W * 0.4))));
    const cel = W < 480, L = cel ? 6 : 40, Rr = cel ? 8 : 124, T = 14, B = 10;       // sem eixo x; no celular também sem eixo y
    const n = m.dias, diaFim = m.corrente ? +E.hoje.slice(8, 10) : n;
    const proj = m.corrente && m.projecao ? m.projecao : null, fx = m.corrente ? m.faixa : null;
    const marco = m.linhaVer[n];
    const zs = E.ritmoZ && E.ritmoZ.mes === E.mes ? E.ritmoZ : null, z0 = zs ? zs.d0 : 0, z1 = zs ? zs.d1 : n, zoom = !!zs && z1 - z0 < n - 0.01, noFim = z1 >= n - 0.01;
    const realD = (d) => (d === 0 ? 0 : m.real[d]);
    const RX = m.corrente && !zs ? rastroDados(m, n) : null;                       // v0.97 · previsão com rastro: o fim previsto em cada dia
    const metaF = m.metaFixa > marco + 0.5 ? m.metaFixa : 0;                       // v0.93 · Meta fixa, de 0 até ela
    let min = 0, max = Math.max(marco, metaF, m.real[diaFim], proj ? proj[n] : 0, fx ? fx.p90 : 0, RX ? Math.max(...RX.map((q) => q.fim)) : 0, 1) * 1.1;
    if (zoom) {                                                                       // zoom também no vertical: ajusta ao que está à vista
      let lo = Infinity, hi = -Infinity; const vv = (v) => { if (v < lo) lo = v; if (v > hi) hi = v; };
      for (let d = Math.max(0, Math.floor(z0)); d <= Math.min(n, Math.ceil(z1)); d++) { vv(d === 0 ? 0 : m.linhaVer[d]); if (d <= diaFim) vv(realD(d)); if (proj && d >= diaFim) vv(proj[d]); }
      if (fx && noFim) { vv(fx.p90); vv(fx.p10); }
      const pad = Math.max((hi - lo) * 0.14, 1); min = Math.max(0, lo - pad); max = hi + pad;
    }
    const x = (d) => L + (W - L - Rr) * ((d - z0) / (z1 - z0)), y = (v) => T + (H - T - B) * (1 - (v - min) / (max - min));
    const serie = (f, a, b) => { const r = []; for (let d = a; d <= b; d++) r.push([x(d), y(f(d))]); return r; };
    const real = realD;
    // v0.75: linha real só um pouco mais fluida (os cantos de cada dia arredondados, mas o gasto de cada dia continua
    // visível: sigma de 0,6 dia; em v0.74, com sigma de 3 dias, virava quase uma reta). Começa em 0 e termina no gasto de hoje.
    // A projeção sai dela com a mesma inclinação e vai se juntando à projeção do motor, que continua terminando no mesmo valor.
    const RA = Graf.alisar(Array.from({ length: diaFim + 1 }, (_, d) => real(d)), SIG_RITMO);
    const projV = proj ? Graf.emendar(Array.from({ length: n - diaFim + 1 }, (_, i) => proj[diaFim + i]), Math.max(0, RA.fim), Math.max(1.5, Math.min(3, n / 10))) : null;
    const projD = (d) => projV[d - diaFim];
    const ptsReal = RA.v.map((v, d) => [x(d), y(v)]), ptsLinha = serie((d) => (d === 0 ? 0 : m.linhaVer[d]), 0, n);
    const chave = E.mes + '|' + n + '|' + diaFim, anima = E.ritmoAnim !== chave; E.ritmoAnim = chave;
    let g = '';
    // grade e eixo de valores
    const passo = (() => { const bruto = (max - min) / 4, mag = Math.pow(10, Math.floor(Math.log10(bruto))), f = bruto / mag; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * mag; })();
    for (let v = Math.ceil((min + 1e-9) / passo) * passo; v < max; v += passo) {
      if (min === 0 && v <= 0) continue;
      g += `<path d="M${L} ${y(v).toFixed(1)} H${W - Rr}" stroke="var(--grade)" stroke-width="1" opacity=".55" stroke-dasharray="1 5" stroke-linecap="round"/>`;
      if (!cel) g += `<text x="${L - 8}" y="${(y(v) + 3.5).toFixed(1)}" text-anchor="end" font-size="11">${Graf.rotuloK(v, passo)}</text>`;
    }
    if (min <= 0) g += `<path d="M${L} ${y(0)} H${W - Rr}" stroke="var(--grade)" stroke-width="1.2"/>`;
    // tudo o que é dado revela da esquerda para a direita
    g += `<defs><clipPath id="rtRev"><rect class="${anima ? 'gx-rev' : ''}" x="0" y="0" width="${W}" height="${H}"/></clipPath>` +
      `<linearGradient id="rtArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--burn)" stop-opacity=".30"/><stop offset="1" stop-color="var(--burn)" stop-opacity=".02"/></linearGradient><clipPath id="rtPlot"><rect x="${L - 4}" y="0" width="${W - L - Rr + 8}" height="${H}"/></clipPath></defs><g ${zoom ? 'clip-path="url(#rtPlot)"' : ''}><g clip-path="url(#rtRev)">`;
    // cunha P10–P90: abre a partir do ponto de hoje até o fim do mês (como na planilha)
    if (proj && fx) {
      const cima = [], baixo = [];
      for (let d = diaFim; d <= n; d++) { const f = n === diaFim ? 1 : (d - diaFim) / (n - diaFim); cima.push([x(d), y(Math.min(max, projD(d) + (fx.p90 - fx.fim) * f))]); baixo.push([x(d), y(Math.max(0, projD(d) - (fx.fim - fx.p10) * f))]); }
      g += `<path d="${Graf.faixa(cima, baixo)}" fill="var(--burn)" fill-opacity=".14" stroke="none"/>`;
    }
    const dReal = Graf.suave(ptsReal);
    g += `<path d="${dReal} L${x(diaFim).toFixed(1)},${y(0).toFixed(1)} L${x(0).toFixed(1)},${y(0).toFixed(1)} Z" fill="url(#rtArea)" stroke="none"/>`;
    if (metaF) g += `<path d="M${x(0).toFixed(1)} ${y(0).toFixed(1)} L${x(n).toFixed(1)} ${y(metaF).toFixed(1)}" fill="none" stroke="var(--sub)" stroke-width="1.2" stroke-dasharray="2 4" opacity=".7" stroke-linecap="round"/>`;
    // v1.15 · nas fases 2 e 3, a reta de 0 até Sustentável − Sobra fica bem apagada, só como referência (não entra na escala)
    const refS = m.refSobra > 0.5 && m.refSobra < marco - 0.5 ? m.refSobra : 0;
    if (refS) g += `<path class="rt-refsobra" d="M${x(0).toFixed(1)} ${y(0).toFixed(1)} L${x(n).toFixed(1)} ${y(refS).toFixed(1)}" fill="none" stroke="var(--sub)" stroke-width="1" stroke-dasharray="3 5" opacity=".3" stroke-linecap="round"/>`;
    g += `<path d="${Graf.suave(ptsLinha)}" fill="none" stroke="var(--ref)" stroke-width="2.4" stroke-dasharray="7 6" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (proj) g += `<path d="${Graf.suave(serie(projD, diaFim, n))}" fill="none" stroke="var(--burn)" stroke-width="3.6" stroke-dasharray="0.1 7.5" stroke-linecap="round" stroke-linejoin="round"/>`;
    g += `<path d="${dReal}" fill="none" stroke="var(--burn)" stroke-width="3.8" stroke-linejoin="round" stroke-linecap="round"/>`;
    g += '</g>';
    if (fx && !cel && noFim) g += `<path d="M${x(n) + 8} ${y(fx.p90).toFixed(1)} h5 V${y(fx.p10).toFixed(1)} h-5" stroke="var(--burn)" stroke-width="2" fill="none" opacity=".7" stroke-linecap="round" stroke-linejoin="round"/>`;
    // pontos e rótulos
    g += `<circle cx="${x(n)}" cy="${y(marco)}" r="4.5" fill="var(--ref)"/>`;
    const lado = W - Rr + 10, rotsDir = [];
    rotsDir.push({ v: marco, t: (m.tipoLinhaVer === 'M' ? 'meta ' : m.tipoLinhaVer === 'S' ? 'sustentável ' : 'linha ') + brl(marco), cor: 'var(--sub)' });
    if (metaF) { g += `<circle cx="${x(n)}" cy="${y(metaF)}" r="3" fill="var(--sub)" opacity=".7"/>`; rotsDir.push({ v: metaF, t: 'meta ' + brl(metaF), cor: 'var(--sub)', fino: true }); }
    if (refS) rotsDir.push({ v: refS, t: '− sobra ' + brl(refS), cor: 'var(--sub)', fino: true, op: 0.55 });
    if (proj) {
      const pf = fx ? fx.fim : proj[n];
      g += `<circle cx="${x(n)}" cy="${y(pf)}" r="4.5" fill="var(--burn)"/>`;
      rotsDir.push({ v: pf, t: '~' + brl(pf), cor: 'var(--txt)', b: true });
      if (fx) rotsDir.push({ v: (fx.p10 + fx.p90) / 2, t: nf0.format(Math.round(fx.p10)) + '–' + nf0.format(Math.round(fx.p90)), cor: 'var(--sub)', fino: true });
    }
    rotsDir.sort((a, b) => b.v - a.v);
    let yAnt = -99;
    if (!cel && noFim) rotsDir.forEach((r) => { let yy = y(r.v) + 4; if (yy < yAnt + 14) yy = yAnt + 14; yAnt = yy; g += `<text class="rt-lb" x="${lado + 8}" y="${yy.toFixed(1)}" style="fill:${r.cor}${r.b ? ';font-weight:800' : ''}${r.op ? ';opacity:' + r.op : ''}" font-size="${r.fino ? 10 : 11.5}">${esc(r.t)}</text>`; });
    g += `<path d="M${x(diaFim)} ${y(m.real[diaFim])} V${y(m.linhaVer[diaFim])}" stroke="var(--borda)" stroke-width="1.4" stroke-dasharray="2 3"/>`;
    g += `<circle class="${m.corrente ? 'rt-hoje' : ''}" cx="${x(diaFim)}" cy="${y(m.real[diaFim])}" r="5.5" fill="var(--card)" stroke="var(--burn)" stroke-width="3"/>`;
    if (m.corrente && !zoom) g += `<circle class="lp-alvo" cx="${x(diaFim)}" cy="${y(m.real[diaFim])}" r="16" fill="transparent" stroke="none"><title>Toque para ampliar os últimos e os próximos dias</title></circle>`;
    if (cel) {
      const tx = x(diaFim) > W / 2 ? 'end' : 'start', dx = tx === 'end' ? -10 : 10;
      g += `<text x="${x(diaFim) + dx}" y="${y(m.real[diaFim]) + 18}" text-anchor="${tx}" style="fill:var(--txt);font-weight:800">${brl(m.real[diaFim])}</text>`;
      if (m.corrente) g += `<text x="${x(diaFim) + dx}" y="${Math.max(12, y(m.linhaVer[diaFim]) - 8)}" text-anchor="${tx}" font-size="11">linha hoje ${brl(m.linhaVer[diaFim])}</text>`;
    } else {
      // computador: rótulos em pílula, só sobre o gasto real (+ hoje e a linha de hoje); cada um procura um canto livre,
      // sem encostar em nenhuma curva nem em outro rótulo, e some se não houver espaço
      const curvas = [ptsReal, ptsLinha].concat(proj ? [serie(projD, diaFim, n)] : []), caixas = [];
      const bateLinha = (b) => curvas.some((pts) => {
        for (let q = 1; q < pts.length; q++) {
          const [xa, ya] = pts[q - 1], [xb, yb] = pts[q]; if (xb < b.x0 - 2 || xa > b.x1 + 2) continue;
          const nn = Math.max(1, Math.ceil(Math.abs(xb - xa) / 3));
          for (let k = 0; k <= nn; k++) { const t = k / nn, px = xa + (xb - xa) * t, py = ya + (yb - ya) * t; if (px >= b.x0 - 2 && px <= b.x1 + 2 && py >= b.y0 - 2 && py <= b.y1 + 2) return true; }
        }
        return false;
      });
      const livre = (b) => b.x0 >= L && b.x1 <= W - Rr && b.y0 >= T && b.y1 <= H - 2 && !bateLinha(b) && !caixas.some((c) => !(b.x1 < c.x0 - 4 || b.x0 > c.x1 + 4 || b.y1 < c.y0 - 3 || b.y0 > c.y1 + 3));
      const pilula = (cx, cy, txt, forte) => {
        const w = Math.round(txt.length * (forte ? 6.6 : 6.1) + 14), h = 19, c = [[cx - 4, cy + 7], [cx - w + 4, cy - 7 - h], [cx - w / 2, cy + 7], [cx - w / 2, cy - 7 - h], [cx - w + 4, cy + 7], [cx - 4, cy - 7 - h], [cx + 10, cy - h / 2], [cx - 10 - w, cy - h / 2], [cx - w + 4, cy - 24 - h], [cx - 4, cy - 24 - h], [cx - w / 2, cy - 24 - h], [cx - w - 14, cy + 7], [cx - w - 14, cy - 7 - h]];
        for (const [x0, y0] of c) {
          const b = { x0, y0, x1: x0 + w, y1: y0 + h };
          if (livre(b)) { caixas.push(b); return `<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${w}" height="${h}" rx="6" style="fill:var(--card);fill-opacity:.92;stroke:var(--fio-forte)" stroke-width="1"/><text x="${(x0 + w / 2).toFixed(1)}" y="${(y0 + 13).toFixed(1)}" text-anchor="middle" font-size="11" style="fill:var(--txt);font-weight:${forte ? 800 : 650}">${txt}</text>`; }
        }
        return '';
      };
      let r = '';
      const px = x(diaFim), py = y(m.real[diaFim]), pz = pilula(px, py, (m.corrente ? 'hoje · ' : 'fim · ') + brl(m.real[diaFim]), true);
      if (m.corrente) {
        const ly = y(m.linhaVer[diaFim]);
        r += `<circle cx="${px.toFixed(1)}" cy="${ly.toFixed(1)}" r="5" fill="var(--card)" stroke="var(--ref)" stroke-width="2.6"/>` + pilula(px, ly, 'linha ' + brl(m.linhaVer[diaFim]), false);
      }
      r += pz;
      const passoD = Math.max(1, Math.round((z1 - z0) / 5));
      for (let d = passoD; d <= diaFim - 2; d += passoD) {
        if (d < z0 || d > z1) continue;
        const cx = x(d), cy = y(real(d)), t = pilula(cx, cy, 'dia ' + d + ' · ' + nf0.format(Math.round(real(d))), false);
        if (t) r += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3" fill="var(--card)" stroke="var(--burn)" stroke-width="2"/>` + t;
      }
      g += `<g class="rt-rots">${r}</g>`;
    }
    g += '</g>';
    alvo.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Gráfico do ritmo do mês">${g}</svg>`;
    const svgR = alvo.querySelector('svg'), MA = typeof MicroApp !== 'undefined' ? MicroApp : null;
    if (MA && RX) MA.rastroRitmo({ sv: svgR, box: $('#rtRastro'), x, y, n, xE: +(x(n) + (cel ? 4 : 12)).toFixed(1), xL: !cel && noFim ? W - Rr + 18 : null, real: realD, dias: RX, de: E.rxDia });
    else if ($('#rtRastro')) { $('#rtRastro').innerHTML = ''; const gv = $('#rtRastro').closest('.gv'); if (gv) gv.hidden = true; }   // sem dias para comparar, a gaveta não aparece
    const etq = MA ? MA.etiqueta(svgR, { W, T }) : null;
    // linha vertical que acompanha o mouse/dedo e mostra os valores do dia (v0.97: com a etiqueta pendurada do mockup)
    Graf.cursor({
      alvo, W, H, x0: L, x1: W - Rr, T, B, etiqueta: etq,
      idx: (xs) => Math.max(0, Math.min(n, Math.round(z0 + (xs - L) / ((W - L - Rr) / (z1 - z0))))),
      info: (d) => {
        const pts = [], lin = [];
        const vL = d === 0 ? 0 : m.linhaVer[d];
        if (d <= diaFim) { pts.push({ y: y(RA.v[d]), cor: 'var(--burn)' }); lin.push(`<div><i style="background:var(--burn)"></i>gasto <b>${brl(real(d))}</b></div>`); }
        if (proj && d >= diaFim) { pts.push({ y: y(projD(d)), cor: 'var(--burn)', r: 3.5 }); if (d > diaFim) lin.push(`<div><i style="background:var(--burn);opacity:.5"></i>projeção <b>${brl(projD(d))}</b></div>`); }
        pts.push({ y: y(vL), cor: 'var(--ref)', r: 3.5 }); lin.push(`<div><i style="background:var(--ref)"></i>linha <b>${brl(vL)}</b></div>`);
        if (d > 0 && d <= diaFim) { const dia = real(d) - real(d - 1); if (dia > 0.005) lin.push(`<div>no dia <b>${brl(dia)}</b></div>`); }
        if (d > 0 && d <= diaFim) { const fo = vL - real(d); lin.push(`<div class="fo ${fo < -0.5 ? 'ruim' : 'bom'}">${fo < -0.5 ? 'acima da linha' : 'folga'} <b>${brl(Math.abs(fo))}</b></div>`); }
        let tag;                                                                     // v0.97 · etiqueta pendurada: as mesmas leituras, em três linhas
        if (d <= diaFim) { const fo = vL - real(d), dia = d > 0 ? real(d) - real(d - 1) : 0; tag = { l: [`Dia ${d}${d === diaFim && m.corrente ? ' (hoje)' : ''} · ${brl(real(d))}`, `${brl(Math.abs(fo))} ${fo < -0.5 ? 'acima' : 'abaixo'} da linha`, (dia > 0.005 ? `no dia ${brl(dia)} · ` : '') + `linha ${brl(vL)}`], cls: fo < -0.5 ? 'ru' : 'bo' }; }
        else if (proj) { const dif = projD(d) - vL; tag = { l: [`Dia ${d} · ~${brl(projD(d))}`, `${brl(Math.abs(dif))} ${dif > 0.5 ? 'acima' : 'abaixo'} da linha`, `projeção · linha ${brl(vL)}`], cls: dif > 0.5 ? 'ru' : 'bo' }; }
        else tag = { l: [`Dia ${d}`, `linha ${brl(vL)}`], cls: '' };
        return { x: x(d), pts, tag, html: `<strong>dia ${d}${d === diaFim && m.corrente ? ' · hoje' : ''}</strong>${lin.join('')}` };
      },
      flutuante: { curvas: (d) => [d <= diaFim ? y(RA.v[d]) : null, proj && d >= diaFim ? y(projD(d)) : null, y(d === 0 ? 0 : m.linhaVer[d])] },
      ocioso: m.corrente && diaFim > 0 ? (() => { const fo = m.linhaVer[diaFim] - real(diaFim); return `<strong>hoje · dia ${diaFim}</strong><div>gasto <b>${brl(real(diaFim))}</b></div><div>linha <b>${brl(m.linhaVer[diaFim])}</b></div><div class="fo ${fo < -0.5 ? 'ruim' : 'bom'}">${fo < -0.5 ? 'acima da linha' : 'folga hoje'} <b>${brl(Math.abs(fo))}</b></div>`; })() : null,
    });
    { const pd = alvo.onpointerdown, pl = alvo.onpointerleave, pc = alvo.onpointercancel;      // clicar para ler: esconde os rótulos
      alvo.onpointerdown = (e) => { alvo.classList.add('lendo'); if (pd) pd(e); };
      alvo.onpointerleave = (e) => { if (!alvo.classList.contains('gx-fixo')) alvo.classList.remove('lendo'); if (pl) pl(e); };
      alvo.onpointercancel = (e) => { alvo.classList.remove('lendo'); if (pc) pc(e); }; }
    if (typeof LupaRitmo !== 'undefined') { if (zoom) { LupaRitmo.fecharTudo(); alvo.classList.remove('lupa-on'); } else LupaRitmo.montar({ alvo, m, mes: E.mes, diaFim, W, H, L, Rr, T, B, max, x, y }); }
    // zoom: botões, Ctrl+roda, pinça e arrastar para os lados
    const setZ = (a, b) => { a = Math.max(0, a); b = Math.min(n, b); E.ritmoZ = b - a >= n - 0.01 ? null : { mes: E.mes, d0: a, d1: b }; desenharRitmo(); };
    const zoomPor = (f, c) => { const sp = z1 - z0, ns = Math.min(n, Math.max(4, sp * f)); let a = c - (c - z0) * ns / sp, b = a + ns; if (a < 0) { b -= a; a = 0; } if (b > n) { a -= b - n; b = n; } setZ(a, b); };
    const centro = () => (zoom ? (z0 + z1) / 2 : m.corrente ? diaFim : n / 2);
    alvo._rz = { W, L, Rr, n, z0, z1, zoom, setZ, zoomPor };
    if (!alvo._rzOk) {
      alvo._rzOk = true; const P = new Map(); let pan = null, pin = null, q = 0;
      const ctxz = () => alvo._rz, kpx = () => { const sv = alvo.querySelector('svg'); return sv ? sv.getBoundingClientRect().width / ctxz().W : 1; };
      const dEm = (cx) => { const c = ctxz(), sv = alvo.querySelector('svg'), r = sv.getBoundingClientRect(), xs = (cx - r.left) / (r.width / c.W); return c.z0 + (xs - c.L) / ((c.W - c.L - c.Rr) / (c.z1 - c.z0)); };
      alvo.addEventListener('wheel', (ev) => { if (!(ev.ctrlKey || ev.metaKey)) return; ev.preventDefault(); ctxz().zoomPor(ev.deltaY < 0 ? 0.8 : 1.25, dEm(ev.clientX)); }, { passive: false });
      alvo.addEventListener('pointerdown', (ev) => {
        if (ev.target.closest('.lupa,.lp-dica')) return;
        P.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
        if (P.size === 2) { const [a, b] = [...P.values()], c = ctxz(); pin = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: c.z0, z1: c.z1, mid: dEm((a.x + b.x) / 2) }; pan = null; }
        else if (P.size === 1 && ctxz().zoom) pan = { x: ev.clientX, z0: ctxz().z0, z1: ctxz().z1, mexeu: false };
        if (pan || pin) { try { alvo.setPointerCapture(ev.pointerId); } catch (e) { /* */ } }   // sem zoom o mouse não é capturado: o clique no "hoje" chega no círculo e abre a lupa
      });
      alvo.addEventListener('pointermove', (ev) => {
        if (!P.has(ev.pointerId)) return; P.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
        const c = ctxz();
        if (pin && P.size >= 2) {
          const [a, b] = [...P.values()], f = pin.d / (Math.hypot(a.x - b.x, a.y - b.y) || 1), sp = Math.min(c.n, Math.max(4, (pin.z1 - pin.z0) * f)), m0 = pin.mid;
          let a0 = m0 - (m0 - pin.z0) * sp / (pin.z1 - pin.z0), b0 = a0 + sp; if (a0 < 0) { b0 -= a0; a0 = 0; } if (b0 > c.n) { a0 -= b0 - c.n; b0 = c.n; }
          if (!q) q = requestAnimationFrame(() => { q = 0; c.setZ(a0, b0); });
        } else if (pan) {
          const dx = ev.clientX - pan.x; if (!pan.mexeu && Math.abs(dx) < 4) return; pan.mexeu = true;
          const dd = dx / (kpx() * (c.W - c.L - c.Rr)) * (pan.z1 - pan.z0); let a0 = pan.z0 - dd, b0 = pan.z1 - dd;
          if (a0 < 0) { b0 -= a0; a0 = 0; } if (b0 > c.n) { a0 -= b0 - c.n; b0 = c.n; }
          if (!q) q = requestAnimationFrame(() => { q = 0; c.setZ(a0, b0); });
        }
      });
      const solta = (ev) => { P.delete(ev.pointerId); if (P.size < 2) pin = null; if (!P.size) pan = null; };
      alvo.addEventListener('pointerup', solta); alvo.addEventListener('pointercancel', solta);
    }
    const leg = $('#legRitmo');
    if (leg) leg.innerHTML = `<span class="rt-zoom"><button data-rz="mais" aria-label="Aproximar" title="Aproximar">+</button><button data-rz="menos" aria-label="Afastar" title="Afastar" ${zoom ? '' : 'disabled'}>−</button>${zoom ? '<button data-rz="tudo" aria-label="Ver o mês inteiro" title="Ver o mês inteiro">⤢</button>' : ''}</span><span><svg width="18" height="4"><rect width="18" height="3" rx="1.5" fill="var(--burn)"/></svg>Real ${brl(m.real[diaFim])}</span>`
      + (proj ? `<span><svg width="18" height="4"><path d="M0 2h18" stroke="var(--burn)" stroke-width="2" stroke-dasharray="2 3"/></svg>Projeção ~${brl(fx ? fx.fim : proj[n])}</span>` : '')
      + `<span><svg width="18" height="4"><path d="M0 2h18" stroke="var(--ref)" stroke-width="1.5" stroke-dasharray="5 3"/></svg>${m.tipoLinhaVer === 'S' ? 'Sustentável' : 'Linha da fase'} ${brl(marco)}</span>`
      + (m.metaFixa > marco + 0.5 ? `<span><svg width="18" height="4"><path d="M0 2h18" stroke="var(--sub)" stroke-width="1.2" stroke-dasharray="2 3"/></svg>Meta ${brl(m.metaFixa)}</span>` : '');
    if (leg) leg.querySelectorAll('[data-rz]').forEach((b) => b.addEventListener('click', (ev) => { ev.stopPropagation(); const k = b.dataset.rz; if (k === 'tudo') setZ(0, n); else zoomPor(k === 'mais' ? 0.6 : 1 / 0.6, centro()); }));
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
      if (E.ct.chave !== chave) { E.ct.chave = chave; E.ct.sel = L.sel; E.ct.saiuManual = false; E.ct.saiuTxt = ''; E.ct.rodLivre = false; }
    }
    return { S, card, L };
  }
  // ⚙ da aba Cartões: quais cartões de crédito e contas de débito aparecem no app todo (nova despesa, edição, caixinhas)
  function cfgCartoes(S) {
    const cf = Cartoes.config(E.dados), usa = (forma) => (E.dados.gastos || []).some((g) => String(g.forma || '').toLowerCase() === forma.toLowerCase());
    const chip = (tp, n) => { const forma = (tp === 'cartao' ? 'Cartão ' : 'Débito ') + n, trava = usa(forma); return `<span class="ct-chip">${esc(n)}${trava ? `<small data-tip="Tem lançamentos: não pode remover">🔒</small>` : `<button data-ctcfg="rm:${tp}:${esc(n)}" aria-label="Remover ${esc(n)}">×</button>`}</span>`; };
    return `<div class="ct-cfg"><div class="ct-cg"><b>Cartões de crédito</b><div class="ct-chips">${cf.cartoes.map((n) => chip('cartao', n)).join('')}</div><div class="ct-add"><input id="ctNovoCartao" placeholder="Novo cartão (ex.: Inter)"><button class="btn peq" data-ctcfg="add:cartao">Adicionar</button></div></div>
      <div class="ct-cg"><b>Conta / débito</b><div class="ct-chips">${cf.debito.map((n) => chip('debito', n)).join('') || '<small class="det">nenhum</small>'}</div><div class="ct-add"><input id="ctNovoDebito" placeholder="Nova conta (ex.: Nubank)"><button class="btn peq" data-ctcfg="add:debito">Adicionar</button></div></div>
      <small class="det">Aparecem como forma de pagamento na nova despesa, na edição e nas caixinhas, e cada cartão ganha a sua coluna no Painel mensal.</small>
      <div class="ct-cg"><b>Assinaturas no cartão${info('As cobranças com forma Assinatura entram na fatura deste cartão.')}</b><div class="seg-dir" role="group" aria-label="Cartão das assinaturas">${cf.cartoes.map((n) => { const at = n.toLowerCase() === Cartoes.cartaoAssinatura(E.dados).toLowerCase(); return `<button class="${at ? 'ativo' : ''}" data-ctcfg="ass:${esc(n)}"${at ? ' aria-pressed="true"' : ''}>${esc(n)}</button>`; }).join('')}</div></div>
      <div class="ct-cg"><b>Fechamento e vencimento${info('Opcional. Com os dois dias preenchidos, o app mostra a fatura atual, a próxima e o melhor dia de compra. Compra feita no dia do fechamento já cai na fatura seguinte. Dia que não existe no mês (31 em abril) vira o último dia.')}</b>${cf.cartoes.map((n) => { const c = ((E.dados.cartoesCiclo || {})[Object.keys(E.dados.cartoesCiclo || {}).find((k) => k.toLowerCase() === n.toLowerCase()) || n]) || {};
        return `<div class="ct-ciclo"><span>${esc(n)}</span><label>fecha dia <input class="campo" data-ciclo="${esc(n)}|fecha" inputmode="numeric" maxlength="2" placeholder="—" value="${c.fecha || ''}"></label><label>vence dia <input class="campo" data-ciclo="${esc(n)}|vence" inputmode="numeric" maxlength="2" placeholder="—" value="${c.vence || ''}"></label></div>`; }).join('')}</div></div>`;
  }
  // v0.69 · ciclo real da fatura (dia de fechamento e de vencimento), só para cartões com os dois dias
  const dm = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7);
  const emDias = (n) => (n === 0 ? 'hoje' : n === 1 ? 'amanhã' : 'em ' + n + ' dias');
  function cicloCartao(S, card) {
    const r = Ciclo.doEstado(E.dados, S)[card]; if (!r) return '';
    let h = `<div class="ct-fat">`;
    if (r.fechada && r.fechada.aberto >= 0.005) h += `<div class="ct-fat-l ruim"><span>Fatura fechada · vence ${dm(r.fechada.vence)} (${emDias(r.fechada.diasVence)})</span><b>falta ${brl2(r.fechada.aberto)}</b></div>`;
    else if (r.fechada) h += `<div class="ct-fat-l"><span>Fatura fechada · vence ${dm(r.fechada.vence)}</span><b>paga ✓</b></div>`;
    h += `<div class="ct-fat-l"><span>Fatura atual · fecha ${dm(r.atual.fecha)} · vence ${dm(r.atual.vence)}</span><b>${brl2(r.atual.total)}</b></div>`;
    h += `<div class="ct-fat-l"><span>Próxima · fecha ${dm(r.proxima.fecha)} · vence ${dm(r.proxima.vence)}</span><b>${brl2(r.proxima.total)}</b></div>`;
    h += `<div class="ct-fat-l bom"><span>Melhor dia de compra</span><b>${r.hojeMelhor ? 'hoje' : dm(r.melhorDia)}</b></div></div>`;
    return h;
  }
  function telaCartoes() {
    if (!E.ct.aba || E.ct.aba === '#Parcelas') E.ct.aba = seguro(() => Cartoes.config(E.dados).cartoes[0], '');   // v0.61: Parcelas virou tela própria; item 36: abre no 1º cartão configurado
    const { S, card, L } = estadoCt();
    const nc = E.res.naConta();
    let h = `<div class="painel ct-topo"><div class="cab"><div><h2>Conta corrente${info('Digite o saldo que o app do banco mostra: a conferência sai enquanto você digita.')}</h2></div><button class="ct-eng${E.ct.cfg ? ' on' : ''}" data-ctcfg="abre" aria-label="Personalizar cartões" data-tip="Personalizar cartões">⚙</button></div>`;
    if (E.ct.cfg) h += cfgCartoes(S);
    h += `<div class="ct-conf"><label class="det">Saldo no banco <input class="campo" id="ctConta" inputmode="decimal" placeholder="0,00" value="${esc(E.ct.conta || '')}"></label>
      <button class="btn peq" id="btAjustar" style="display:none"></button></div>
      <div class="ct-res" id="ctContaRes">${nc ? '' : 'O mês atual ainda não está no Painel mensal.'}</div></div>`;
    h += `<div class="ct-abas">${S.cartoes.map((c) => `<button data-ctaba="${esc(c)}" class="${E.ct.aba === c ? 'ativo' : ''}">${esc(c)}</button>`).join('')}<button data-ir="parcelas">Parcelas ›</button><button data-ctaba="#Pagos" class="${E.ct.aba === '#Pagos' ? 'ativo' : ''}">Pagos</button><button data-ctaba="#Hist" class="${E.ct.aba === '#Hist' ? 'ativo' : ''}">Conferências</button></div><div class="ct-corpo">`;
    if (card) h += corpoCartao(S, card, L);
    else if (E.ct.aba === '#Hist') h += corpoConferencias();
    else h += corpoPagos(S);
    h += '</div>';
    if (E.ct.msg) h += `<div class="msg${E.ct.msg === E.ct.msgOk ? ' ok' : ''}" id="ctMsg" style="margin-top:8px">${esc(E.ct.msg)}</div>`;
    setTimeout(() => { conferirConta(false); if (card) conferirApp(false); }, 0);
    return h;
  }
  // frm_Cartoes > Conferências: histórico das conferências com o banco e com os apps dos cartões
  function corpoConferencias() {
    const l = ((E.dados.cartoes || {}).conferencias || []).slice().reverse();
    if (!l.length) return '<div class="det">Nenhuma conferência ainda. Elas são gravadas quando você digita o saldo do banco ou o valor do app do cartão.</div>';
    const nomeSit = { Bate: 'bateu', Centavos: 'bateu (centavos)', Explicada: 'explicada', Ajustada: 'ajustada' };
    const nOk0 = l.filter((c) => c.sit === 'Bate' || c.sit === 'Centavos').length, aj0 = l.filter((c) => c.sit === 'Ajustada').reduce((a, c) => a + +c.dif, 0);
    if (ehCel()) {                                   // v0.48 · no celular, um cartão por conferência em vez da tabela de 6 colunas
      let h = '<div class="pc-lista">', ult = '';
      l.forEach((c) => {
        const em = String(c.em || ''), m = em.slice(0, 7), ok = c.sit === 'Bate' || c.sit === 'Centavos', semEx = !ok && !nomeSit[c.sit];
        if (m !== ult) { if (ult) h += '</div>'; ult = m; h += `<div class="pc-mes">${esc(nomeMes(m))}</div><div class="pc-grupo">`; }
        const d = new Date(em), q = isNaN(d) ? esc(em) : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
        h += `<div class="pc-item"><div class="pc-m"><b>${c.onde === 'Conta' ? 'Conta' : 'Cartão ' + esc(c.onde)}</b><small>${q} · no banco ${brl2(+c.banco)} · aqui ${brl2(+c.plan)}</small><small>${esc((nomeSit[c.sit] || 'sem explicação') + (c.exp ? ': ' + c.exp : ''))}</small></div>
          <div class="pc-v${semEx ? ' ruim' : ok ? ' bom' : ''}">${Math.abs(+c.dif) < 0.005 ? '✓' : brl2(+c.dif)}</div></div>`;
      });
      return h + `</div></div><p class="det">${l.length} conferências · ${nOk0} bateram${Math.abs(aj0) >= 0.005 ? ' · ajustes somados ' + brl2(aj0) : ''}.</p>`;
    }
    let h = '<div class="rolar"><table><tr><th>Quando</th><th>Onde</th><th>Banco</th><th>No app</th><th>Diferença</th><th>Resultado</th></tr>', ult = '';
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
    // v0.95 · a linha do mês vira selos: as compras do mês (com o pago no título), o em aberto até hoje (ou ✓) e o crédito
    const mc = MESES[+mh.slice(5) - 1].slice(0, 3).toLowerCase();
    let h = '<div class="ct-selos">' + `<span class="ct-selo" title="${esc('Compras de ' + nomeMes(mh).toLowerCase() + ': ' + brl2(r.fatura) + ' · pago ' + brl2(r.pago))}">${esc(mc)} ${brl2(r.fatura)}</span>`
      + (r.aberto < 0.005 ? `<span class="ct-selo ok">${ICN.ok}tudo pago</span>` : `<span class="ct-selo aviso" title="Compras até este mês que ainda não foram pagas">em aberto ${brl2(r.aberto)}</span>`)
      + (r.credito >= 0.005 ? `<span class="ct-selo">crédito ${brl2(r.credito)}</span>` : '') + '</div>';
    h += cicloCartao(S, card);
    h += `<div class="ct-conf" style="margin-top:8px"><label class="det">App do ${esc(card)}${info('Digite o valor que o app do ' + card + ' mostra (crédito vai com sinal de menos). A conferência sai enquanto você digita e fica gravada em Conferências.')} <input class="campo" id="ctApp" inputmode="decimal" placeholder="crédito com −" value="${esc(E.ct.app[card] || '')}"></label></div><div class="ct-res" id="ctAppRes"></div>`;
    const vendo = [op.tudo ? 'tudo' : 'por competência', op.ocultar ? 'sem as pagas' : '', op.futuras ? 'com próximos meses' : ''].filter(Boolean).join(' · ');
    h += Gaveta.html('ct_vendo', 'O que aparece na lista', vendo, `<div class="ct-barra"><span class="duplo"><button class="${!op.tudo ? 'ativo' : ''}" data-ctop="comp">Competência</button><button class="${op.tudo ? 'ativo' : ''}" data-ctop="tudo">Tudo</button></span>
      <button class="pilula${op.ocultar ? ' ativo' : ''}" data-ctop="ocultar">Ocultar pagas</button>
      <button class="pilula${op.futuras ? ' ativo' : ''}" data-ctop="futuras">Próximos meses</button></div>@@AV@@`, { dentro: true });
    const avisos = [];
    if (L.nOcultas) avisos.push((L.nOcultas === 1 ? '1 paga' : L.nOcultas + ' pagas') + ' antes de ' + mesCurto(L.inicio) + ' em Tudo');
    if (L.nPagas) avisos.push(L.nPagas === 1 ? '1 paga oculta' : L.nPagas + ' pagas ocultas');
    h = h.replace('@@AV@@', () => (avisos.length ? `<div class="det">${esc(avisos.join(' · '))}</div>` : ''));
    h += '<div class="ct-lista">';
    let ult = '';
    L.itens.forEach((x, k) => {
      const m = x.data.slice(0, 7);
      if (m !== ult) {
        ult = m;
        const doMes = L.itens.slice(k).filter((y) => y.data.slice(0, 7) === m);
        const abertos = doMes.filter((y) => !Cartoes.quitada(y)), tot = abertos.reduce((s, y) => s + Cartoes.aberto(y), 0);
        let t = nomeMes(m);
        if (m > mh) t += op.futuras ? '' : ' · adiantado'; else if (abertos.length) t += ' · falta pagar ' + brl2(tot) + '\u00a0(' + abertos.length + ')';   // v1.12d · o "(13)" não fica sozinho na linha
        // item 32 · a fatura do mês inteira num toque (marca todas as em aberto; tocar de novo desmarca)
        const am = m <= mh ? Cartoes.abertosDoMes(L.itens, m, E.ct.sel) : null;
        const bt = am && am.n ? `<button class="btn peq ct-todas${am.todas ? ' on' : ''}" data-ctmes="${m}">${am.todas ? (am.n === 1 ? 'Desmarcar 1' : 'Desmarcar as ' + am.n) : (am.n === 1 ? 'Marcar 1' : 'Marcar as ' + am.n) + ' (' + brl2(am.total) + ')'}</button>` : '';
        h += `<div class="ct-mes${m < mh && abertos.length ? ' atrasado' : ''}"><span>${t}</span>${bt}</div>`;
      }
      const sel = !!E.ct.sel[x.id], parcialTxt = Math.abs(x.pago) >= 0.005 && !Cartoes.quitada(x) && !sel ? 'falta ' + brl2(Cartoes.aberto(x)) + ' de ' + nf2.format(x.valor) : brl2(x.valor);
      h += `<div class="ct-item${sel ? ' sel' : ''}${Cartoes.cobrada(S, x) ? '' : ' futura'}" data-ct="${esc(x.id)}"><span class="ck">${sel ? '✓' : Math.abs(x.pago) >= 0.005 && !Cartoes.quitada(x) ? '–' : ''}</span><span class="dt">${x.data.slice(8, 10)}/${x.data.slice(5, 7)}</span><span class="ds">${esc(x.desc)}${x.tag ? `<small>${esc(x.tag)}</small>` : ''}</span><span class="vl">${sel ? '<span class="selo" aria-hidden="true">PAGA</span>' : ''}${parcialTxt}</span>`;
      if (Cartoes.temDiferenca(x)) h += `<div class="ct-dif">Valor mudou depois de pago: pago ${brl2(x.snap)} · agora ${brl2(x.valor)} <button class="btn peq" data-ctdif="+" data-id="${esc(x.id)}">Atualizar valor</button><button class="btn peq" data-ctdif="-" data-id="${esc(x.id)}">Voltar ao valor pago</button></div>`;
      h += '</div>';
    });
    if (!L.itens.length) h += L.nOcultas + L.nPagas ? `<p class="ct-selos"><span class="ct-selo ok">${ICN.ok}Tudo pago</span></p>` : '<p class="det">Nada para mostrar neste cartão.</p>';
    h += '</div>';
    // v0.95 · a barra Saiu/Salvar só aparece com compra marcada (ou desmarcada), valor digitado ou "Pagamento avulso"
    const tt = Cartoes.totais(S, card, L.itens, E.ct.sel);
    if (tt.nN || tt.nV || E.ct.saiuManual || E.ct.rodLivre) h += `<div class="ct-rodape"><div class="txt" id="ctRodape"></div><label>Saiu da conta <input class="campo" id="ctSaiu" inputmode="decimal"></label><span class="ct-rod-bts">${tt.nN || tt.nV ? '' : '<button class="btn" id="btCtAvulsoX">Cancelar</button>'}<button class="btn pri" id="btCtSalvar">Salvar</button></span></div>`;
    else h += `<div class="ct-avulso"><button class="btn peq" id="btCtAvulso">Pagamento avulso</button>${info('Para registrar um valor que saiu da conta para o ' + card + ' sem marcar compras: ele fica de crédito no cartão e paga as próximas que você marcar.')}</div>`;
    setTimeout(atualizarRodape, 0);
    return h;
  }
  function atualizarRodape() {
    const { S, card, L } = estadoCt(); if (!card) return;
    const t = Cartoes.totais(S, card, L.itens, E.ct.sel);
    let s;
    if (!t.nN && !t.nV) s = 'Sem compras marcadas: o valor fica de crédito no ' + card + '.';
    else {
      s = 'Marcado agora ' + brl2(t.novos) + ' (' + t.nN + ')' + (t.nV ? ' · desmarcado ' + brl2(t.volta) + ' (' + t.nV + ')' : '');
      if (t.usa >= 0.005) s += '\nUsa ' + brl2(t.usa) + ' do crédito';
      if (t.cred - t.usa >= 0.005) s += (t.usa >= 0.005 ? ' · ' : '\n') + 'fica de crédito ' + brl2(t.cred - t.usa);
    }
    const el = $('#ctRodape'); if (el) el.textContent = s;
    const inp = $('#ctSaiu'); if (inp) inp.value = E.ct.saiuManual ? E.ct.saiuTxt || '' : E.ct.rodLivre && !t.nN && !t.nV ? '' : nf2.format(t.saiu);
  }
  // v0.61 · Parcelas numa tela só: a linha do tempo (com o falta pagar total) em cima e a lista com as ações embaixo
  function telaParcelas() {
    const { S } = estadoCt();
    return `<section class="painel pc-tela">${Explorar.html(ctxVirada(), 'parcelas')}</section>${E.ct.msg ? `<div class="msg${E.ct.msg === E.ct.msgOk ? ' ok' : ''}" style="margin-top:8px">${esc(E.ct.msg)}</div>` : ''}<section class="painel" style="margin-top:12px">${corpoParcelas(S)}</section>`;
  }
  function corpoParcelas(S) {
    const ps = Cartoes.parcelas(S);
    const chave = (p) => p.cod || p.ids[0];
    if (E.ct.selP && !ps.some((p) => chave(p) === E.ct.selP)) E.ct.selP = '';
    if (ehCel()) {                                   // v0.48 · no celular: cartões; tocar numa compra abre as ações dela
      return `<div class="det">Toque numa compra para antecipar, trocar o cartão, renomear ou cancelar.</div>
        <div class="pc-lista" style="margin-top:8px"><div class="pc-grupo">${ps.map((p) => `<div class="pc-item clicavel" data-pcel="${esc(chave(p))}" role="button" tabindex="0">
          <div class="pc-m"><b>${esc(p.nome)}${p.adiant ? ' <span class="etq">' + p.adiant + ' adiantada</span>' : ''}${p.antec ? ' <span class="etq">+' + p.antec + ' antecipada' + (p.antec > 1 ? 's' : '') + '</span>' : ''}</b><small>${esc(p.card)} · parcela ${p.atual} de ${brl2(p.valor)}</small><small>${p.faltam ? (p.faltam === 1 ? 'falta 1' : 'faltam ' + p.faltam) : 'última'} · até ${mesCurto(p.fim.slice(0, 7))}</small></div>
          <div class="pc-v">${brl2(p.restante)}<small>restante</small></div></div>`).join('') || '<div class="pc-item"><div class="pc-m">Nenhuma compra parcelada em andamento.</div></div>'}</div></div>`;
    }
    const sel = !!E.ct.selP, b = (a, t, dica) => `<button class="btn peq" data-pacao="${a}" data-tip="${esc(esc(dica))}"${sel ? '' : ' disabled'}>${t}</button>`;
    return `<div class="det">Toque numa compra e use os botões para antecipar, trocar o cartão, renomear ou cancelar.</div>
      <div class="rolar" style="margin-top:8px"><table id="tbParcelas"><thead><tr><th></th><th>Compra</th><th>Cartão</th><th>Parcela</th><th>Valor</th><th>Faltam</th><th>Restante</th><th>Até</th></tr></thead><tbody>
      ${ps.map((p) => `<tr class="clicavel${chave(p) === E.ct.selP ? ' sel' : ''}" data-selp="${esc(chave(p))}"><td>${chave(p) === E.ct.selP ? '●' : '○'}</td><td>${esc(p.nome)}${p.adiant ? ' <span class="etq">' + p.adiant + ' adiantada</span>' : ''}${p.antec ? ' <span class="etq">+' + p.antec + ' antecipada' + (p.antec > 1 ? 's' : '') + '</span>' : ''}</td><td>${esc(p.card)}</td><td>${p.atual}</td><td>${brl2(p.valor)}</td><td>${p.faltam || 'última'}</td><td>${brl2(p.restante)}</td><td>${mesCurto(p.fim.slice(0, 7))}</td></tr>`).join('') || '<tr><td colspan="8">Nenhuma compra parcelada em andamento.</td></tr>'}</tbody></table></div>
      <div class="ct-barra" style="margin-top:8px">${b('ant', 'Antecipar', 'Traz as últimas parcelas para a data do pagamento (com desconto, se houver)')}${sel && podeDesfazer(parcelaSelecionada()) ? b('des', 'Desfazer antecipação', 'Volta a data e o valor das parcelas da última antecipação') : ''}${b('tro', 'Trocar cartão', 'Move todas as parcelas para o outro cartão')}${b('ren', 'Renomear', 'Troca a descrição de todas as parcelas')}${b('can', 'Cancelar compra', 'Apaga as parcelas que ainda não venceram')}</div>`;
  }
  // ações das parcelas (ModuloParcelas.ParcelaAcao): alteram os lançamentos "(n/m)" e recalculam
  function parcelaSelecionada() {
    const S = Cartoes.carregar(E.dados, E.hoje), p = Cartoes.parcelas(S).find((x) => (x.cod || x.ids[0]) === E.ct.selP);
    return p || null;
  }
  const podeDesfazer = (p) => !!p && !Parcelas.planoDesfazer(E.dados, p).erro;
  async function acaoParcela(a) {
    const p = parcelaSelecionada();
    if (!p) { E.ct.msg = 'Escolha uma compra na lista.'; render(); return; }
    const fim = (r, txt) => { if (r.erro) { E.ct.msg = r.erro; render(); return; } E.ct.msg = E.ct.msgOk = txt; E.ct.chave = null; mudou(); };   // v0.95 · msgOk: o aviso vira confirmação (✓) só quando o texto é o de sucesso
    if (a === 'des') {
      const pl = Parcelas.planoDesfazer(E.dados, p);
      if (pl.erro) { E.ct.msg = pl.erro; render(); return; }
      // parcela já paga numa fatura: o pagamento foi do valor antecipado, então primeiro desfaz o pagamento
      const S = Cartoes.carregar(E.dados, E.hoje), paga = pl.alvo.some((i) => { const id = String(E.dados.gastos[i].idCartao || '').trim(), x = id && S.compras[S.idx[id]]; return x && x.pago >= 0.005; });
      if (paga) { E.ct.msg = 'Uma dessas parcelas já está paga numa fatura. Desfaça o pagamento em Cartões e conta › Pagos e tente de novo.'; render(); return; }
      const m1 = pl.volta.map((v) => v.data.slice(0, 7)).sort(), faixa = mesCurto(m1[0]) + (m1.length > 1 ? ' a ' + mesCurto(m1[m1.length - 1]) : '');
      const txt = (pl.ate !== pl.de ? 'Parcelas ' + pl.de + ' a ' + pl.ate + ' saem de ' : 'Parcela ' + pl.de + ' sai de ') + dataBR(pl.dataAnt) + (pl.ate !== pl.de ? ' e voltam para ' : ' e volta para ') + faixa + ', somando ' + brl2(pl.depois) + ' (hoje ' + brl2(pl.antes) + ').' +
        (pl.estimado ? ' Antecipação antiga: datas pela 1ª parcela, valor igual ao das outras (' + brl2(pl.volta[0].valor) + ').' : '');
      if (!(await Pergunta.confirmar('Desfazer a antecipação?', txt, 'Desfazer', 'Voltar'))) return;
      const r = Parcelas.desfazerAntecipacao(E.dados, p); fim(r, 'Antecipação desfeita: parcelas ' + r.de + (r.ate !== r.de ? ' a ' + r.ate : '') + ' de volta aos meses delas.');
    } else if (a === 'tro') {
      let d = Parcelas.cartaoDestino(E.dados, p);
      if (!d) { E.ct.msg = 'Não há outro cartão configurado para mover as parcelas.'; render(); return; }
      if (d.outros.length > 1) {                     // mais de dois cartões: pergunta para qual
        const para = await Pergunta.escolher({ titulo: 'Mover as ' + d.n + ' parcelas para qual cartão?', texto: 'Inclusive as já pagas. Hoje estão no ' + d.atual + '.', fechar: '', botoes: d.outros.map((c) => ({ v: c, t: c })).concat([{ v: '', t: 'Voltar' }]) });
        if (!para) return;
        d = Parcelas.cartaoDestino(E.dados, p, para);
      } else if (!(await Pergunta.confirmar('Mover para o ' + d.novo + '?', 'As ' + d.n + ' parcelas (inclusive as já pagas) saem do ' + d.atual + '.', 'Mover parcelas', 'Voltar'))) return;
      const r = Parcelas.trocarCartao(E.dados, p, d.novo); fim(r, 'Parcelas movidas para ' + r.novo + '.');
    } else if (a === 'can') {
      const c = Parcelas.futurasCancelar(E.dados, p, E.hoje);
      if (!c.fut.length) { E.ct.msg = 'Não há parcelas depois deste mês.'; render(); return; }
      if (!(await Pergunta.confirmar('Apagar ' + (c.fut.length === 1 ? '1 parcela' : c.fut.length + ' parcelas') + '?', 'A partir de ' + nomeMes(Motor.somaMes(E.hoje.slice(0, 7), 1)) + ' (' + brl2(c.soma) + '). As deste mês e anteriores ficam.', 'Apagar parcelas', 'Voltar', true))) return;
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
        info.textContent = (pl.alvo.length === 1 ? 'Parcela ' + pl.de + ' (1 de ' + pl.pend.length + ' a vencer) vai para ' : 'Parcelas ' + pl.de + ' a ' + pl.ate + ' (' + pl.alvo.length + ' de ' + pl.pend.length + ' a vencer) vão para ') + dataBR(x.data) + ', somando ' + brl2(isFinite(pago) ? pago : pl.soma) + (isFinite(pago) && Math.abs(pago - pl.soma) > 0.004 ? ' (desconto de ' + brl2(pl.soma - pago) + ')' : '') + '. Valor cheio: ' + brl2(pl.soma) + '.';
      };
      f.data.onchange = () => atualizar(true); f.qtd.oninput = () => atualizar(false); f.pago.oninput = () => atualizar(false); atualizar(true);
      f.onsubmit = (ev) => {
        ev.preventDefault(); const x = ler(), r = Parcelas.antecipar(E.dados, p, x.data, x.qtd, x.pago);
        if (r.erro) { info.textContent = r.erro; return; }
        d.close(); const ms = typeof MicroApp !== 'undefined' && MicroApp.voarAntecipacao ? seguro(() => MicroApp.voarAntecipacao(E.ct.selP, r.qtd), 0) : 0;
        setTimeout(() => fim(r, 'Antecipação gravada: ' + (r.qtd === 1 ? 'parcela ' + r.de : 'parcelas ' + r.de + ' a ' + r.ate) + ' em ' + dataBR(x.data) + ', ' + brl2(r.pago) + (Math.abs(r.desconto) >= 0.005 ? ' (desconto de ' + brl2(r.desconto) + ')' : '') + '.'), ms ? ms + 150 : 0);
      };
    }
  }
  function corpoPagos(S) {
    const ps = S.pags.slice().sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
    let h = '<div class="det">Toque num pagamento para ver as compras ou desfazer.</div><div class="rolar" style="margin-top:8px"><table><thead><tr><th>Data</th><th>Cartão</th><th>Saiu da conta</th><th>Compras</th><th>Crédito</th><th>Obs.</th></tr></thead><tbody>';
    let ult = '';
    ps.forEach((p) => {
      const m = p.data.slice(0, 7);
      if (m !== ult) { ult = m; const doMes = ps.filter((q) => q.data.slice(0, 7) === m); h += `<tr><td colspan="6" style="font-weight:700;color:var(--acento);background:none">${nomeMes(m)} · ${doMes.length} ${doMes.length === 1 ? 'pagamento' : 'pagamentos'} · ${brl2(doMes.reduce((s, q) => s + q.valor, 0))}</td></tr>`; }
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
    $('#btDesfazerPg', d).onclick = async () => {
      if (!(await Pergunta.confirmar('Desfazer este pagamento?', 'As compras que ele cobria voltam a ficar em aberto.', 'Desfazer pagamento', 'Voltar', true))) return;
      Cartoes.desfazerPagamento(S, cod); d.close(); E.ct.msg = E.ct.msgOk = 'Pagamento desfeito.'; mudou();
    };
  }
  // v0.95 · última conferência em uma linha: ✓ ou ! com a data; a frase inteira fica no título e na aba Conferências
  function confCurta(onde) {
    const u = seguro(() => Cartoes.ultimaConferencia(E.dados, onde, true), ''); if (!u) return '';
    const longo = seguro(() => Cartoes.ultimaConferencia(E.dados, onde), '');
    return `<span class="ct-ult ${u.ok ? 'ok' : 'aviso'}" title="${esc(longo)}"><span class="ct-ult-ic" aria-hidden="true">${u.ok ? ICN.ok : ICN.alerta}</span><span class="sr">Última conferência: </span>${esc(u.data)} · ${esc(u.txt)}</span>`;
  }
  // v1.02 · o toque no Por dia cai direto no saldo do banco, com um pulso no quadro
  function focarConta() {
    setTimeout(() => {
      const i = $('#ctConta'), p = i && i.closest('.ct-topo'); if (!i) return;
      try { i.focus({ preventScroll: true }); } catch (e) { i.focus(); }
      if (p && !matchMedia('(prefers-reduced-motion: reduce)').matches) { p.classList.remove('ct-pulso'); void p.offsetWidth; p.classList.add('ct-pulso'); setTimeout(() => p.classList.remove('ct-pulso'), 900); }
    }, 60);
  }
  // v1.09 · o que o app conta como ainda na conta e pode já ter ido para a corretora: o investimento planejado não registrado
  function extrasConta(nc) {
    const p = (nc.partes || []).find((x) => x[0] === 'investir não aportado'), v = p ? +p[1] || 0 : 0;
    return v >= 0.005 ? [{ val: -v, txt: 'investimento planejado ainda não registrado ' + brl2(v) + ': se já foi para a corretora, registre em Aporte > Transferi' }] : [];
  }
  function conferirConta(gravar) {
    const el = $('#ctContaRes'), bt = $('#btAjustar'); if (!el) return;
    const nc = E.res && E.res.naConta(); if (!nc) return;
    const txt = String(E.ct.conta || '').trim();
    bt.style.display = 'none';
    if (!txt) { el.innerHTML = confCurta('Conta'); el.className = 'ct-res'; return; }
    const v = lerNum(txt); if (!isFinite(v)) return;
    const vr = Cartoes.veredito(v, nc.conta, Cartoes.candidatosConta(E.dados, E.hoje, extrasConta(nc)), 'na conta', Cartoes.ultimaVezQueBateu(E.dados, 'Conta'));
    el.textContent = vr.txt; el.className = 'ct-res ' + (vr.sit === 'Bate' || vr.sit === 'Centavos' ? 'ok' : vr.sit === 'Explicada' ? '' : 'ruim');
    E.ct.difConta = (vr.sit === 'Sem explicação' || vr.sit === 'Centavos') && Math.abs(vr.dif) >= 0.005 && Math.abs(vr.dif) <= 5 ? Motor.r2(vr.dif) : 0;   // v1.02: centavos também ganham o botão
    if (E.ct.difConta) { bt.textContent = 'Ajustar ' + brl2(E.ct.difConta); bt.style.display = ''; }
    if (gravar) { Cartoes.gravarConferencia(E.dados, 'Conta', v, nc.conta, vr.sit, vr.exp); salvarEEnviar(); }
  }
  function conferirApp(gravar) {
    const el = $('#ctAppRes'); if (!el) return;
    const S = Cartoes.carregar(E.dados, E.hoje), card = E.ct.aba;
    const txt = String(E.ct.app[card] || '').trim();
    if (!txt) { el.innerHTML = confCurta(card); el.className = 'ct-res'; return; }
    const v = lerNum(txt); if (!isFinite(v)) return;
    const esp = Cartoes.esperadoApp(S, card);
    const vr = Cartoes.veredito(v, esp, Cartoes.candidatosApp(S, card), '', Cartoes.ultimaVezQueBateu(E.dados, card));   // v1.09: sem "(planilha …)"
    el.textContent = vr.txt; el.className = 'ct-res ' + (vr.sit === 'Bate' || vr.sit === 'Centavos' ? 'ok' : vr.sit === 'Explicada' ? '' : 'ruim');
    if (gravar) { Cartoes.gravarConferencia(E.dados, card, v, esp, vr.sit, vr.exp); salvarEEnviar(); }
  }
  async function ajustarConta() {
    const dif = E.ct.difConta, mes = E.hoje.slice(0, 7); if (!dif) return;
    const atual = +E.dados.entradas.ajuste[mes] || 0, novo = Motor.r2(atual + dif);
    if (!(await Pergunta.confirmar('Somar ' + brl2(dif) + ' no ajuste de ' + nomeMes(mes).toLowerCase() + '?', 'Ajuste do mês: ' + brl2(atual) + ' → ' + brl2(novo), 'Somar ajuste', 'Voltar'))) return;
    if (Math.abs(novo) < 0.005) delete E.dados.entradas.ajuste[mes]; else E.dados.entradas.ajuste[mes] = novo;
    const v = lerNum(E.ct.conta);
    Cartoes.gravarConferencia(E.dados, 'Conta', v, v - dif, 'Ajustada', 'ajuste do mês de ' + MESES[+mes.slice(5) - 1]);
    E.ct.msg = E.ct.msgOk = 'Ajuste somado. A conta passa a bater.'; mudou();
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
    // v1.14 · projeção que não rodou volta { erro } (sem tabela): antes o cartão mostrava "do plano cabe até undefined"
    if (!P || !P.tabela) return kpi('Caixinhas 12m', '—', [['', 'sem projeção']], false, '', (P && P.erro) || (E.dados.projecaoPlanilha ? 'Não deu para calcular a projeção.' : 'Faltam meses de consumo para projetar.'));
    const val = P.faltaP50 < 1 ? 'Cabe' : pct(P.pctPlano);   // v0.62 · a dica não compara mais com a planilha
    // v0.91 · duas linhas no máximo (regra dos cartões): o pior caso vai para a dica
    // v0.96 · a mesma regra do resumo da Projeção da planilha (TextosResumo): com o plano cabendo e nenhum mês típico no vermelho,
    // mostra quanto dá para gastar a mais hoje (P25: 3 de cada 4 cenários seguem sem saldo negativo). "Cabe" já diz que o plano cabe.
    const pode = P.faltaP50 < 1 && !P.piorMes && P.podeP25 >= 1;
    const L = P.faltaP50 >= 1 ? [['falta', brl(P.faltaP50), 'ruim']] : pode ? [['pode gastar', brl(P.podeP25), 'bom']] : [['plano', 'cabe inteiro', 'bom']];
    L.push(['faltar dinheiro', pct(P.chanceDeficit), P.chanceDeficit >= 0.1 ? 'ruim' : '']);
    const dica = 'Simulação de 1.000 cenários até ' + P.fim + ' com o seu consumo real: quanto do plano das caixinhas cabe na renda.' + (P.faltaP50 < 1 ? '' : ' Falta = a mediana dos cenários; no pior caso (9 em 10 ficam melhores) faltam ' + brl(P.faltaP90) + '.') + (pode ? ' Pode gastar = quanto dá para gastar a mais hoje sem cortar as caixinhas nem o investimento: em 3 de cada 4 cenários nenhum mês fica negativo até ' + P.fim + '. Espalhado, dá ' + brl(P.podeMes) + ' por mês.' : '') + ' Faltar dinheiro = chance de algum mês fechar negativo mesmo sem caixinhas. Toque para ver mês a mês.';
    return kpi('Caixinhas', val, L, P.alerta, 'projecao', dica + ' Toque para ver mês a mês e cada caixinha.', { v: P.pctPlano, t: 'do plano cabe até ' + P.fim, ruim: P.pctPlano < 0.999 });
  }
  // v0.91 · Liberdade de volta ao Hoje (era um cartão da planilha): quanto do caminho até viver de renda e quando chega
  function cartaoLiberdade() {
    const L = seguro(() => Liberdade.calcular(E.dados, E.res, E.hoje), null);
    const dica = 'Liberdade financeira = o patrimônio que paga o custo de vida para sempre, com a taxa de retirada das premissas. A barra é o caminho até a meta. Toque para ver metas, marcos e projeção.';
    if (!L || !(L.meta > 0)) return kpi('Liberdade', '—', [['', 'preencha as premissas']], false, 'liberdade', dica, null, 'kpi-lib');
    const mi = (x) => (x >= 1e6 ? nf1.format(x / 1e6) + ' mi' : nf0.format(Math.round(x / 1000)) + ' mil');
    const quando = L.pct >= 1 ? ['chegou', 'já paga a vida', 'bom'] : typeof L.anoFI === 'number' ? ['chega em', L.anoFI + (typeof L.idadeFI === 'number' ? ', aos ' + L.idadeFI : '')] : ['chega em', 'sem previsão'];
    return kpi('Liberdade', pct(L.pct), [quando, ['meta', 'R$ ' + mi(L.meta)]], false, 'liberdade', dica + ' Patrimônio que conta: ' + brl(L.pat) + '.', { v: L.pct, t: 'R$ ' + mi(L.pat) + ' de R$ ' + mi(L.meta) }, 'kpi-lib');
  }
  // v0.91 · o "Este mês" que ficava em Planejar; v0.95 · cinco linhas compactas num cartão só (Cartões, Orçamento, Caixinhas,
  // Assinaturas e Virada): o número que importa à direita e um ícone de status no lugar da frase. Cada uma abre o painel lateral.
  function atalhosMes() {
    if (E.mes !== E.hoje.slice(0, 7)) return '';
    const g = linhasHub('mes')[0][1];
    const est = (e) => (e === 'ok' ? `<span class="ha-est ok" role="img" aria-label="em dia">${ICN.ok}</span>` : e === 'aviso' ? '<span class="ha-est aviso" role="img" aria-label="pede atenção"></span>' : '');
    return `<nav class="hoje-atalhos" aria-label="Este mês">${g.map(([aba, ic, f]) => { const x = seguro(f, {}) || {}; return `<button data-ir="${aba}" class="ha-it"><span class="hi-ic">${ICN[ic] || ''}</span><span class="ha-tx"><span class="ha-t">${esc(TITULOS[aba].replace(' do mês', '').replace(' e conta', ''))}</span>${x.h || (x.s ? `<span class="ha-s">${esc(x.s)}</span>` : '')}</span>${x.v ? `<b class="${x.ruim ? 'ruim' : ''}">${esc(x.v)}</b>` : ''}${est(x.est)}${ICN.seta}</button>`; }).join('')}</nav>`;
  }
  // v1.00 · o cartão "Caixinhas até dez/27" abre uma tela que diz algo: o veredito, o caminho do saldo em leque (toque num mês),
  // cada caixinha de hoje até o fim (meta, quando chega, o que sai) com atalho para ela, e a conta por trás guardada em "Como a conta é feita".
  function mostrarProjecao() {
    const P = E.proj; if (!P || !P.tabela) return;
    const d = $('#dlg'); d.className = 'cxp-dlg';
    const ok = P.faltaP50 < 1, pode = ok && !P.piorMes && P.podeP25 >= 1;
    const T = P.tabela || [], n = T.length;
    // mês mais apertado no cenário típico (P50) e no ruim (P10)
    let kMin = -1; T.forEach((t, k) => { if (kMin < 0 || t.acuP10 < T[kMin].acuP10) kMin = k; });
    const somaCx = T.reduce((a, t) => a + (t.cx || 0), 0);
    const chip = (rot, val, cls) => `<div class="cxp-ch${cls ? ' ' + cls : ''}"><small>${esc(rot)}</small><b>${val}</b></div>`;
    const chips = [
      pode ? chip('pode gastar a mais hoje', brl(P.podeP25), 'bom') : ok ? chip('o plano', 'cabe inteiro', 'bom') : chip('falta no típico', brl(P.faltaP50), 'ruim'),
      chip('chance de faltar dinheiro', pct(P.chanceDeficit), P.chanceDeficit >= 0.1 ? 'ruim' : ''),
      kMin >= 0 ? chip('mês mais apertado', `${esc(T[kMin].mes)} · ${brl(T[kMin].acuP10)}`, T[kMin].acuP10 < 0 ? 'ruim' : '') : '',
      somaCx >= 1 ? chip('vai para as caixinhas', brl(somaCx)) : '',
    ].join('');
    // gráfico em leque: saldo acumulado da conta, 1 em 10 pior (P10) a 9 em 10 (P90), linha = típico
    let graf = '';
    if (n >= 2) {
      const W = 320, H = 150, l0 = 6, r0 = 6, t0 = 12, b0 = 22;
      const vs = [P.s0 || 0, 0]; T.forEach((t) => vs.push(t.acuP10, t.acuP90));
      const mx = Math.max(...vs), mn = Math.min(...vs), amp = (mx - mn) || 1;
      const X = (k) => l0 + k / n * (W - l0 - r0), Y = (v) => t0 + (mx - v) / amp * (H - t0 - b0);
      const pts = (f) => [[0, P.s0 || 0]].concat(T.map((t, k) => [k + 1, t[f]]));
      const lin = (f) => pts(f).map(([k, v], i) => (i ? 'L' : 'M') + X(k).toFixed(1) + ' ' + Y(v).toFixed(1)).join('');
      const banda = lin('acuP90') + pts('acuP10').reverse().map(([k, v]) => 'L' + X(k).toFixed(1) + ' ' + Y(v).toFixed(1)).join('') + 'Z';
      const rot = T.map((t, k) => (k % 2 === 1 || k === n - 1 ? `<text x="${X(k + 1).toFixed(1)}" y="${H - 6}" text-anchor="middle">${esc(t.mes.split('/')[0])}</text>` : '')).join('');
      const alvo = T.map((t, k) => `<rect class="cxp-alvo" data-cxpk="${k}" x="${(X(k + 0.5)).toFixed(1)}" y="0" width="${(X(1) - X(0)).toFixed(1)}" height="${H}"/>`).join('');
      graf = `<figure class="cxp-graf"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Saldo da conta mês a mês até ${esc(P.fim)}">
        <line class="cxp-zero" x1="${l0}" x2="${W - r0}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}"/>
        <path class="cxp-banda" d="${banda}"/><path class="cxp-med" d="${lin('acuP50')}" pathLength="1"/>
        <line class="cxp-cur" x1="0" x2="0" y1="${t0 - 4}" y2="${H - b0}" hidden/><circle class="cxp-pt" r="4" cx="0" cy="0" hidden/>
        ${kMin >= 0 ? `<circle class="cxp-aperto${T[kMin].acuP10 < 0 ? ' ruim' : ''}" r="3.5" cx="${X(kMin + 1).toFixed(1)}" cy="${Y(T[kMin].acuP10).toFixed(1)}"/>` : ''}
        <g class="cxp-rot">${rot}</g>${alvo}</svg>
        <figcaption class="cxp-leg"><span><i class="cxp-l-med"></i>típico</span><span><i class="cxp-l-banda"></i>8 em 10 cenários</span><span><i class="cxp-l-zero"></i>zero</span></figcaption>
        <div class="cxp-ler" aria-live="polite">Toque num mês para ver o saldo da conta.</div></figure>`;
    }
    // as caixinhas no caminho: hoje → no fim, meta e o que sai
    let lista = '';
    const Cx = typeof Caixinhas !== 'undefined' ? Caixinhas : null;
    const S = Cx ? seguro(() => Cx.carregar(E.dados, E.res.renda, E.hoje), null) : null;
    if (S && S.itens && S.itens.length) {
      const kF = Math.min(n || 12, 60);
      lista = S.itens.filter((it) => it.tipo !== 'Saldo').map((it) => {
        const hoje = S.parte(it, it.hoje, it.hojeDela), noFim = S.noMes(it, kF);
        const vi = typeof Icones !== 'undefined' ? Icones.caixinha((E.dados.caixinhas || [])[it.idx] || { nome: it.nome, tipo: it.tipo, meta: it.meta }) : { svg: '', cor: 'var(--acento)' };
        const a = seguro(() => S.analiseMeta(it), { tem: false });
        let sai = -1; for (let k = 1; k <= kF; k++) if ((it.saidaPlan[k] || 0) >= 1) { sai = k; break; }
        const frase = sai > 0 ? `sai ${brl(it.saidaPlan[sai])} em ${esc(T[sai - 1] ? T[sai - 1].mes : '')}` : a.tem && a.linha1 ? esc(a.linha1.replace(/^✓ /, '')) : noFim - hoje >= 1 ? `guarda ${brl((noFim - hoje) / kF)} por mês` : '';
        const m = it.meta > 0 ? it.meta : 0, pH = m ? Math.min(100, hoje / m * 100) : 0, pF = m ? Math.min(100, Math.max(0, noFim) / m * 100) : 0;
        return `<button class="cxp-cx" data-cxpcx="${esc(it.nome)}" style="--cor:${vi.cor}"><span class="cxp-cxi">${vi.svg}</span><span class="cxp-cxt"><b>${esc(it.nome)}</b><small>${frase}</small>${m ? `<span class="cxp-tr" aria-hidden="true"><i class="h" style="width:${pH.toFixed(1)}%"></i><i class="f" style="width:${pF.toFixed(1)}%"></i></span>` : ''}</span><span class="cxp-cxv"><b>${brl(noFim)}</b><small>${it.temSaldo ? 'hoje ' + brl(hoje) : 'sem saldo'}</small></span></button>`;
      }).join('');
    }
    const tab = `<div class="rolar" style="margin-top:8px"><table><thead><tr><th>Mês</th><th>Renda</th><th>Caixinhas</th><th>Saldo P10</th><th>P50</th><th>P90</th></tr></thead><tbody>
      ${T.map((t) => `<tr><td>${esc(t.mes)}</td><td>${brl(t.renda)}</td><td>${brl(t.cx)}</td><td>${brl(t.acuP10)}</td><td>${brl(t.acuP50)}</td><td>${brl(t.acuP90)}</td></tr>`).join('')}</tbody></table></div>`;
    const conta = `<div class="det">${esc(P.texto1)}<br>${esc(P.texto2)}</div><div class="det" style="margin-top:8px">Saldo inicial ${brl(P.s0)} (sobra do mês ${brl(P.sobraCur)} − arrasto ${brl(P.arrastoProx)} − resto previsto ${brl(P.restanteCur)}) · histórico ${P.nHist} meses (${esc(P.histIni)} a ${esc(P.histFim)})${P.tipicoMeses ? ' · consumo típico ' + brl(P.tipico) + '/mês (' + esc(P.tipicoMeses) + '; média dos cenários ' + brl(P.consumoMedia) + ')' : ''}${P.planTotal >= 0.5 ? ' · inclui ' + brl(P.planTotal) + ' de gastos programados' : ''}${P.bt ? '<br>Modelo do mês: erro médio ' + brl(P.bt.mae) + ' em ' + P.bt.n + ' meses (mês anterior: ' + brl(P.bt.maeIngenuo) + ') · faixa 10–90% acertou ' + P.bt.dentro + ' de ' + P.bt.n : ''}</div>
      <div class="det" style="margin-top:8px">No pior caso (9 em 10 cenários ficam melhores), ${P.faltaP90 >= 1 ? 'faltam ' + brl(P.faltaP90) + ' do plano' : 'o plano ainda cabe'}. ${P.podeMes >= 1 ? 'Espalhado até ' + esc(P.fim) + ', o que dá para gastar a mais vira ' + brl(P.podeMes) + ' por mês.' : ''}</div>${tab}`;
    d.innerHTML = `<div class="form cxp">
      <div class="cxp-cab"><div><h3>Caixinhas até ${esc(P.fim)}</h3><div class="det">1.000 cenários com o seu consumo real</div></div><button class="cxp-x" id="btCancelar" aria-label="Fechar">×</button></div>
      <div class="cxp-ver ${ok ? 'bom' : 'ruim'}"><b>${ok ? 'Cabe' : pct(P.pctPlano)}</b><span>${ok ? 'o plano inteiro das caixinhas cabe na renda' : 'do plano das caixinhas cabe na renda'}</span></div>
      <div class="cxp-chs">${chips}</div>${graf}
      ${lista ? `<h4 class="cxp-h">As caixinhas em ${esc(P.fim)}</h4><div class="cxp-lista">${lista}</div>` : ''}
      <details class="cxp-conta"><summary>Como a conta é feita</summary>${conta}</details>
      <div class="botoes"><button class="btn" data-cxpir="1">Abrir caixinhas</button></div></div>`;
    d.showModal(); $('#btCancelar', d).onclick = () => d.close();
    const vai = (nome) => { d.close(); E.cxTela = Object.assign(E.cxTela || {}, { sub: 'caixinhas', sel: nome || '', msg: '' }); E.aba = 'caixinhas'; render(); rolarTopo(); };
    d.querySelectorAll('[data-cxpcx]').forEach((b) => { b.onclick = () => vai(b.dataset.cxpcx); });
    const bi = d.querySelector('[data-cxpir]'); if (bi) bi.onclick = () => vai('');
    // toque/arraste no gráfico: lê o mês
    const sv = d.querySelector('.cxp-graf svg'); if (!sv) return;
    const ler = d.querySelector('.cxp-ler'), cur = sv.querySelector('.cxp-cur'), pt = sv.querySelector('.cxp-pt');
    const mostra = (k) => {
      const t = T[k]; if (!t) return; const r = sv.querySelector(`[data-cxpk="${k}"]`); const x = +r.getAttribute('x') + +r.getAttribute('width') / 2;
      const med = sv.querySelector('.cxp-med'); let y = 0; try { const L = med.getTotalLength(), N = 40; let best = 1e9; for (let i = 0; i <= N; i++) { const q = med.getPointAtLength(L * i / N); if (Math.abs(q.x - x) < best) { best = Math.abs(q.x - x); y = q.y; } } } catch (e) { y = 0; }
      cur.setAttribute('x1', x); cur.setAttribute('x2', x); cur.hidden = false; pt.setAttribute('cx', x); pt.setAttribute('cy', y); pt.hidden = false;
      ler.innerHTML = `<b>${esc(t.mes)}</b> · típico <b class="${t.acuP50 < 0 ? 'ruim' : ''}">${brl(t.acuP50)}</b> · de ${brl(t.acuP10)} a ${brl(t.acuP90)}${t.cx >= 1 ? ` · ${brl(t.cx)} para as caixinhas` : ''}`;
    };
    const kDe = (ev) => { const b = sv.getBoundingClientRect(); const f = (ev.clientX - b.left) / b.width; return Math.max(0, Math.min(n - 1, Math.round((f * 320 - 6) / 308 * n - 1))); };
    sv.addEventListener('pointerdown', (ev) => { mostra(kDe(ev)); sv.setPointerCapture && sv.setPointerCapture(ev.pointerId); });
    sv.addEventListener('pointermove', (ev) => { if (ev.buttons || ev.pointerType === 'mouse') mostra(kDe(ev)); });
  }
  function mostrarCustoVida() {
    const cv = E.res.custoVida();
    const lin = (n, v) => `<div><span>${n}</span><span>${brl(v)}</span></div>`;
    const d = $('#dlg'); d.className = '';
    d.innerHTML = `<div class="form"><h3>Custo de vida (${cv.meses} meses fechados)</h3><div class="det">consumo típico de ${esc(cv.mesesTxt || cv.periodo)} · R$ por mês</div>
      <div class="decomp">${lin('consumo essencial', cv.consEss)}${lin('consumo de escolha', cv.consEsc)}${cv.consPend >= 0.5 ? lin('consumo sem "Precisava?"', cv.consPend) : ''}${lin('parcelas (próximos meses)', cv.parcFut)}${lin('assinaturas (próx. 12 meses)', cv.assTot)}${lin('caixinhas de gasto essenciais', cv.cxEss)}${lin('caixinhas de gasto escolha', cv.cxEsc)}${lin('ticket e afins', cv.ticket)}<div class="total"><span>= custo de vida</span><span>${brl(cv.vida)}</span></div></div>
      <div class="decomp">${lin('mínimo (demitido amanhã)', cv.minimo)}${lin('básico (liberdade básica)', cv.basico)}</div>
      ${cv.pendAss + cv.pendCx ? `<div class="det">${cv.pendAss ? cv.pendAss + (cv.pendAss === 1 ? ' assinatura' : ' assinaturas') : ''}${cv.pendAss && cv.pendCx ? ' e ' : ''}${cv.pendCx ? cv.pendCx + (cv.pendCx === 1 ? ' caixinha' : ' caixinhas') : ''} sem classificação.</div>` : ''}
      <div class="botoes">${cv.pendAss + cv.pendCx ? '<button class="btn" id="btCvClass">Classificar</button>' : ''}<button class="btn pri" id="btCancelar">Fechar</button></div></div>`;
    d.showModal(); $('#btCancelar', d).onclick = () => d.close();
    // item 33 · a classificação já existe no app (Extrato › Custo de vida): o botão leva para lá
    const bc = $('#btCvClass', d); if (bc) bc.onclick = () => { d.close(); E.aba = 'cv'; render(); rolarTopo(); };
  }

  // ---------- Lançamentos ----------
  function telaLancamentos() { return TelaExtrato.html(ctxVirada()); }

  // ---------- Mensal ----------
  // item 36 · uma coluna por cartão configurado (e por cartão que aparece nos lançamentos), em vez de BTG e Nubank fixos
  function cartoesDoPainel() {
    const l = seguro(() => Cartoes.config(E.dados).cartoes, []).slice(), tem = (n) => l.some((x) => x.toLowerCase() === n.toLowerCase());
    (E.res ? E.res.painel : []).forEach((p) => Object.keys(p.porCartao || {}).forEach((n) => { if (!tem(n)) l.push(n); }));
    return l;
  }
  const valorCartao = (l, n) => (l.porCartao ? Object.keys(l.porCartao).reduce((s, k) => s + (k.toLowerCase() === n.toLowerCase() ? l.porCartao[k] : 0), 0) : /nubank/i.test(n) ? l.cartaoNubank : l.cartaoBTG);
  function telaMensal() {
    const R = E.res, mesHoje = E.hoje.slice(0, 7), CC = cartoesDoPainel();
    // v0.62 · no celular a tabela de 15 colunas vira uma lista de meses (renda, consumo, sobra); o resto abre ao tocar no mês. No computador fica a tabela.
    let h = `<div class="painel"><h2>Cascata mês a mês</h2><div class="det" style="margin-bottom:6px">Toque em Ajuste para editar.${R.cartoes ? ' O Pago vem do painel Cartões e conta.' : ' Toque em Pago para editar.'}</div><div class="mm-lista">@@MMLISTA@@</div><div class="rolar mm-tab"><table><tr><th>Mês</th><th>Renda</th><th>Separado</th><th>Saldo ant.</th><th>Ajuste ✎</th><th>Disponível</th><th>Consumo</th><th>Arrasto</th><th>Sobra</th><th>Assin.</th>${CC.map((c) => `<th>${esc(c)}</th>`).join('')}<th>Pago ✎</th><th>Fatura</th><th>Para consumo</th></tr>`;
    const fpm = E.fPainel || '', iniF = fpm === 'futuro' ? mesHoje : fpm === '3m' ? Motor.somaMes(mesHoje, -3) : fpm === '6m' ? Motor.somaMes(mesHoje, -6) : fpm === 'ano' ? mesHoje.slice(0, 4) + '-01' : '';
    h = h.replace('<h2>Cascata mês a mês</h2>', '<h2>Cascata mês a mês</h2><div class="filtros">' + [['', 'Tudo'], ['ano', 'Desde jan'], ['6m', '6m atrás'], ['3m', '3m atrás'], ['futuro', 'Daqui em diante']].map(([k, t]) => `<button class="${fpm === k ? 'ativo' : ''}" data-pmf="${k || 'tudo'}">${t}</button>`).join('') + '</div>');
    let ml = '';
    R.painel.filter((l) => !iniF || l.mes >= iniF).map(lpVisto).forEach((l) => {
      const cls = l.mes === mesHoje ? 'atual' : l.mes > mesHoje ? 'futuro' : '';
      const ajB = `<button class="lk" data-ajuste="${l.mes}">${l.ajuste !== null ? brl2(l.ajuste) : 'pôr'}</button>`, pgV = l.pago !== null ? brl2(l.pago) : '·';
      ml += `<details class="mm-m ${cls}"${l.mes === mesHoje ? ' open' : ''}><summary><b>${mesCurto(l.mes)}</b><span><small>renda</small>${brl(l.renda)}</span><span><small>consumo</small>${brl(l.consumo)}</span><span class="${l.sobra < 0 ? 'ruim' : 'bom'}"><small>sobra</small>${brl(l.sobra)}</span></summary>
        <div class="mm-det">${[['Separado', brl(l.separado)], [l.temPrevisto ? 'Saldo anterior (previsto)' : 'Saldo anterior', brl(l.saldoAnterior)], ['Ajuste', ajB], ...(Math.abs(l.outrasEntradas || 0) >= 0.005 ? [['Outras entradas', brl(l.outrasEntradas)]] : []), ['Disponível', brl(l.disponivel)], ['Arrasto', l.arrasto ? brl(l.arrasto) : '·'], ['Assinaturas', brl(l.assinaturas)], ...CC.map((c) => ['Cartão ' + esc(c), brl(valorCartao(l, c))]), ['Pago', R.cartoes ? pgV : `<button class="lk" data-pago="${l.mes}">${l.pago !== null ? pgV : 'pôr'}</button>`], [l.faturaEsperada < -0.005 ? 'Fatura paga adiantada' : 'Fatura esperada', brl(l.faturaEsperada)], ['Para consumo', brl(l.paraConsumo)]].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div></details>`;
      h += `<tr class="${cls}"><td>${mesCurto(l.mes)}</td><td>${brl(l.renda)}</td><td>${brl(l.separado)}</td><td${l.temPrevisto ? ` data-tip="previsto: sobra de ${mesCurto(l.mesAnterior)} menos o resto previsto do consumo (${brl(l.restante)})"` : ''}>${brl(l.saldoAnterior)}${l.temPrevisto ? '*' : ''}</td>
        <td class="clicavel" data-ajuste="${l.mes}" style="cursor:pointer;text-decoration:underline dotted">${l.ajuste !== null ? brl2(l.ajuste) : '·'}</td>
        <td${Math.abs(l.outrasEntradas || 0) >= 0.005 ? ` data-tip="inclui ${brl(l.outrasEntradas)} de outras entradas"` : ''}>${brl(l.disponivel)}</td><td>${brl(l.consumo)}</td><td>${l.arrasto ? brl(l.arrasto) : '·'}</td><td class="${l.sobra < 0 ? 'ruim' : ''}">${brl(l.sobra)}</td>
        <td>${brl(l.assinaturas)}</td>${CC.map((c) => `<td>${brl(valorCartao(l, c))}</td>`).join('')}
        ${R.cartoes ? `<td data-tip="Vem do painel Cartões e conta">${l.pago !== null ? brl2(l.pago) : '·'}</td>` : `<td class="clicavel" data-pago="${l.mes}" style="cursor:pointer;text-decoration:underline dotted">${l.pago !== null ? brl2(l.pago) : '·'}</td>`}
        <td${l.faturaEsperada < -0.005 ? ' data-tip="fatura paga adiantada (assinaturas futuras já pagas)"' : ''}>${brl(l.faturaEsperada)}</td><td>${brl(l.paraConsumo)}</td></tr>`;
    });
    h = h.replace('@@MMLISTA@@', ml || '<p class="det">Nenhum mês neste filtro.</p>') + '</table></div></div>';
    const abre = ehCel() ? '' : ' open';   // no celular as duas tabelas de baixo ficam fechadas
    // gastos e receitas do semestre (ModuloGrafico3D: Distribuição pelo mês de impacto × Renda pela data; só meses com lançamento)
    { const a = E.mes.slice(0, 4), s1 = +E.mes.slice(5, 7) <= 6, ms = []; for (let m = s1 ? 1 : 7; m <= (s1 ? 6 : 12); m++) ms.push(a + '-' + String(m).padStart(2, '0'));
      const gs = {}, rc = {}; R.distribuicao.forEach((x) => { if (x.mes) gs[x.mes] = (gs[x.mes] || 0) + x.valor; }); R.base.r.forEach((x) => { if (x.ok) rc[x.mes] = (rc[x.mes] || 0) + x.valor; });
      const lin = ms.filter((m) => gs[m] !== undefined || rc[m] !== undefined), mx = Math.max(1, ...lin.map((m) => Math.max(gs[m] || 0, rc[m] || 0)));
      if (lin.length) h += `<details class="painel mm-ext"${abre}><summary><h2>Gastos e receitas · ${s1 ? '1º' : '2º'} semestre de ${a}</h2></summary><div class="rolar"><table><tr><th>Mês</th><th>Gasto</th><th>Receita</th><th></th></tr>${lin.map((m) => `<tr><td>${mesCurto(m)}</td><td>${brl(gs[m] || 0)}</td><td>${brl(rc[m] || 0)}</td><td style="min-width:120px"><div style="height:6px;background:var(--gasto,var(--ruim));width:${(100 * (gs[m] || 0) / mx).toFixed(1)}%"></div><div style="height:6px;margin-top:2px;background:var(--bom);width:${(100 * (rc[m] || 0) / mx).toFixed(1)}%"></div></td></tr>`).join('')}</table></div></details>`; }
    // plano futuro
    h += `<details class="painel mm-ext"${abre}><summary><h2>Previsto dos próximos meses (ainda não lançado)</h2></summary><div class="rolar"><table><tr><th>Mês</th><th>Investir previsto</th><th>Caixinhas previstas</th><th>% caixinhas</th></tr>`;
    Object.keys(R.plano).sort().forEach((k) => {
      const p = R.plano[k];
      h += `<tr><td>${mesCurto(k)}</td><td>${brl(p.inv)}</td><td data-tip="${esc(esc(p.cxLista.map((c) => c.nome + ' ' + brl(c.valor)).join(', ')))}">${brl(p.cx)}</td><td>${pct(p.pct)}</td></tr>`;
    });
    return h + '</table></div></details>';
  }

  // ---------- Config ----------
  function telaConfig() {
    const c = configSupa();
    let h = '<div class="config">';
    // v0.62 · backup e nuvem primeiro; a planilha antiga (importar/exportar) num bloco fechado; diagnóstico continua à mão
    const temDados = !!(E.dados && E.dados.gastos.length), ab = (k, padrao) => ((E.cfgAberto || {})[k] ?? padrao) ? ' open' : '';
    // v1.22 · cada assunto numa gaveta com o estado à direita; só abre sozinha a que está pedindo algo (sem dados, sem login)
    h += Gaveta.html('cf_dados', 'Dados e backup', temDados ? E.dados.gastos.length + ' gastos' : 'nenhum dado', `${temDados ? `<p>${E.dados.gastos.length} gastos e ${E.dados.renda.length} rendas${E.dados.importadoEm ? ' · importado em ' + dataBR(E.dados.importadoEm.slice(0, 10)) : ''}.</p>` : '<p>Nenhum dado ainda. Traga os dados pela nuvem (abaixo) ou pela planilha antiga.</p>'}
      <div class="seg"><button class="btn pri" id="btBackup">Baixar backup (.json)</button><button class="btn" id="btRestaurar">Restaurar backup</button><button class="btn" id="btDiag" data-tip="Arquivo com o que explica o saldo das caixinhas (sem números de cartão ou conta), para mandar ao Claude">Gerar diagnóstico</button></div>
      <p class="det" id="impStatus" style="font-weight:600">${esc(E.impStatus || '')}</p>
      ${(() => { const L = backupsLista(); return L.length ? `<p>Cópias automáticas neste aparelho (1 por dia, e uma antes de trocar uma versão dos dados por outra): <select class="campo" id="selBkp" aria-label="Cópia automática para voltar">${L.map((b, i) => `<option value="${i}">${dataBR(b.dia)}${b.hora ? ' ' + esc(b.hora) : ''} · ${b.n} gastos${b.motivo ? ' · ' + esc(b.motivo) : ''}</option>`).join('')}</select> <button class="btn" id="btVoltarBkp">Voltar para esta cópia</button></p>` : ''; })()}`, { aberta: !temDados || !!E.impStatus });
    const antesNv = h; h = '';
    if (!c) {
      h += `<p>Sem nuvem: os dados ficam só neste navegador. Para abrir em qualquer computador, ligue o Supabase (instruções no README).</p>
        <div class="form" style="padding:0"><label>URL do projeto<input id="supaUrl" placeholder="https://xxxx.supabase.co"></label>
        <label>Chave pública (anon)<input id="supaKey" placeholder="eyJ..."></label><div class="botoes"><button class="btn pri" id="btSupaSalvar">Ligar nuvem</button></div></div>`;
    } else if (!E.usuario) {
      h += `<p>Projeto: ${esc(c.url)}</p><div class="form" style="padding:0"><label>E-mail<input id="lgEmail" type="email" autocomplete="username"></label>
        <label>Senha<input id="lgSenha" type="password" autocomplete="current-password"></label>
        <div class="botoes"><button class="btn" id="btSupaDesligar">Desligar</button><button class="btn" id="btCriarConta">Criar conta</button><button class="btn pri" id="btEntrar">Entrar</button></div></div>`;
    } else {
      const kb = (() => { try { return Math.round(JSON.stringify(E.dados).length / 1024); } catch (e) { return 0; } })();
      h += `<p>Conectado como <b>${esc(E.usuario.email)}</b> · ${esc(E.statusSync)} · tamanho dos dados ${kb} KB${canalOk ? ' · tempo real ligado' : ''}</p><div class="seg"><button class="btn" id="btSincronizar">Sincronizar agora</button><button class="btn" id="btSair">Sair</button></div>`;
    }
    h = antesNv + Gaveta.html('cf_nuvem', 'Nuvem', !c ? 'desligada' : !E.usuario ? 'falta entrar' : 'ligada', h, { aberta: c ? !E.usuario : !temDados });
    const tm = temaAtual(), nomesT = Object.keys((E.dados && E.dados.temas) || {});
    // v0.62 · o tema mostra só o atual; os outros abrem em "Trocar tema"
    if (nomesT.length) h += Gaveta.html('cf_tema', 'Tema', esc(tm.nome) + ' · ' + Temas.estiloDe(tm.nome, tm.t || {}), `<div class="tm2-atual">${temaCartao(tm.nome, tm.nome)}</div>
      <details class="cfg-blk" data-cfgab="temas"${ab('temas', false)}><summary>Trocar tema · ${nomesT.length} temas</summary>${Temas.porGrupo(E.dados.temas).map((gr) => `<div class="tm2-gr"><div class="tm2-gt"><b>${gr.tit}</b><span>${gr.nomes.length}</span><i></i></div><div class="tm2-grade">${gr.nomes.map((n) => temaCartao(n, tm.nome)).join('')}</div></div>`).join('')}</details>
      <details class="cfg-blk" data-cfgab="cores"${ab('cores', false)}><summary>Editar cores de "${esc(tm.nome)}"</summary><div class="lado" style="flex-wrap:wrap">${Object.keys(PAPEIS).map((p) => `<label style="min-width:130px">${p.replace('_', ' ')}<input type="color" data-tema="${p}" value="${/^#[0-9a-f]{6}$/i.test((tm.t || {})[p] || '') ? tm.t[p] : '#888888'}"></label>`).join('')}</div>
      <label>Modo <select data-tema="modo"><option value="claro"${(tm.t || {}).modo !== 'escuro' ? ' selected' : ''}>claro</option><option value="escuro"${(tm.t || {}).modo === 'escuro' ? ' selected' : ''}>escuro</option><option value="pastel"${(tm.t || {}).modo === 'pastel' ? ' selected' : ''}>pastel</option></select></label>
      <label>Estilo <select data-tema="estilo"><option value="">automático (${Temas.estiloDe(tm.nome, tm.t || {})})</option>${Temas.ESTILOS.map((x) => `<option value="${x}"${(tm.t || {}).estilo === x ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
      <div class="seg"><button class="btn" data-temaacao="copiar">Copiar como tema novo</button>${nomesT.length > 1 ? '<button class="btn" data-temaacao="apagar">Apagar este tema</button>' : ''}</div></details>`, { cls: 'tm2' });
    const mr = E.dados && E.dados.modeloRitmo;
    h += Bloqueio.cartao(ctxVirada());
    h += Gaveta.html('cf_log', 'Log do app', 'o que o app fez sozinho', TelaInicio.logHtml(ctxVirada()));
    h += Gaveta.html('cf_plan', 'Planilha antiga', 'importar e exportar', `
      <div class="seg"><button class="btn" id="btImportar">Importar Gastos.xlsm</button><button class="btn" id="btExportarCsv" data-tip="CSV de cada aba, num .zip, para gravar de volta no Gastos.xlsm">Exportar para a planilha</button></div>
      <p>Importar substitui todos os dados do app pelos da planilha.</p>
      <p class="det">Leitor do Excel: ${window.XLSX ? 'carregado' : '<b class="ruim">não carregou</b>'}. A lógica do app foi conferida contra o Gastos.xlsm de 07/12/2026 (tools/validar.js), com 0 diferenças.</p>`, { aberta: !temDados });
    h += Uso.cartao(E, esc, TITULOS);
    h += Gaveta.html('cf_sobre', 'Sobre o app', esc(String(window.VERSAO_APP || '').split(' · ')[0]), `
      <p class="det">Versão do app: ${esc(window.VERSAO_APP || '?')} · <button class="btn" data-atualizarapp="1">Atualizar o app</button> ${E.versaoMsg ? esc(E.versaoMsg) : ''}</p>
      <p>Modelo do Ritmo: ${mr ? 'calibrado em ' + dataBR(mr.calibradoEm) + ' (base ' + esc(mr.baseDe ? mesCurto(String(mr.baseDe)) : '') + ' a ' + esc(mr.baseAte ? mesCurto(String(mr.baseAte)) : '') + '). Recalibra sozinho quando entra mês novo.' : 'sem calibração (importe o xlsm).'}</p>
      <p>Cotações automáticas: função "cotacoes" do Supabase (README, seção 3).</p>`, { aberta: !!E.versaoMsg });
    return h + '</div>';
  }

  // ---------- formulários ----------
  // v0.50 · Editar gasto com os mesmos botões do Novo gasto: Data −1/+1/Hoje, Precisava? Sim/Não/Investimento e a forma em botões.
  // v0.60 · mesma ordem e mesmo jeito do Novo gasto: valor, descrição, forma, data, Essencial/Escolha; Investimento e caixinha em "Mais opções".
  // Grava nos mesmos campos de antes (forma, precisava). Investimento = forma "Investimento" e Precisava "—", como no Novo gasto;
  // Assinatura, Reserva e Investimento mantêm o "—" (antes o select apagava).
  function edGastoBotoes(d) {
    const fm = $('#fmGasto', d), hf = fm.elements.namedItem('forma'), hp = fm.elements.namedItem('precisava'), SEM = ['Assinatura', 'Reserva', 'Investimento'];
    const pintar = () => {
      const fo = hf.value, inv = fo === 'Investimento', semP = SEM.includes(fo);
      if (semP) hp.value = '—'; else if (hp.value === '—') hp.value = '';
      fm.querySelectorAll('[data-edforma]').forEach((b) => b.classList.toggle('pri', b.dataset.edforma === fo));
      fm.querySelectorAll('[data-edprec]').forEach((b) => { b.classList.toggle('pri', b.dataset.edprec === 'Inv' ? inv : !semP && b.dataset.edprec === hp.value); b.disabled = semP && !inv; });
      $('#edPrecInfo', d).textContent = semP && !inv ? fo + ' não é essencial nem escolha.' : !semP && !hp.value ? 'Sem resposta ainda (fica nas pendências).' : '';
      const cxS = fm.elements.namedItem('cxNome'), r = [inv ? 'investimento' : '', cxS && cxS.value ? 'da caixinha ' + cxS.value : ''].filter(Boolean);
      $('#edMaisRes', d).textContent = r.length ? '(' + r.join(' · ') + ')' : '';
    };
    const cxS0 = fm.elements.namedItem('cxNome'); if (cxS0) cxS0.addEventListener('change', () => pintar());
    let ultimaForma = SEM.includes(hf.value) ? 'Dinheiro' : hf.value;
    fm.addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.edforma) { hf.value = b.dataset.edforma; if (!SEM.includes(hf.value)) ultimaForma = hf.value; pintar(); }
      else if (b.dataset.edprec) {
        if (b.dataset.edprec === 'Inv') hf.value = 'Investimento';
        else { if (SEM.includes(hf.value)) hf.value = ultimaForma; hp.value = b.dataset.edprec; }
        pintar();
      }
    });
    TelaNovoGasto.ligarData(fm, E.hoje);
    pintar();
  }
  const MSG_MUDOU = 'Este lançamento mudou ou sumiu enquanto estava aberto (sincronização ou outra aba). Nada foi gravado: abra de novo para editar.';
  function abrirGasto(i, preencher) {
    if (i === undefined || i === null) { TelaNovoGasto.abrir({ E, $, esc, brl, mudou, preencher, classificar: () => { TelaEstrat.acao(ctxVirada(), 'aba:classificar'); render(); } }); return; }
    const g = E.dados.gastos[i]; if (!g) return;
    const foto = JSON.stringify(g);   // para achar o mesmo lançamento ao gravar, mesmo que a lista mude com o diálogo aberto
    const descs = [...new Set(E.dados.gastos.slice(-400).map((x) => x.desc))].slice(-200);
    const d = $('#dlg'); d.className = '';   // v1.18 · não herda a largura da janela anterior
    const inv0 = g.forma === 'Investimento', cxBloco = blocoCaixinhaGasto(i, g);
    d.innerHTML = `<form class="form ng" method="dialog" id="fmGasto"><h3>Editar gasto</h3>
      <label class="ng-valor">Valor (R$)<input name="valor" inputmode="decimal" required value="${g.valor === '' ? '' : String(g.valor).replace('.', ',')}"></label>
      <label>Descrição<input name="desc" list="lsDesc" required value="${esc(g.desc)}" autocomplete="off"></label><datalist id="lsDesc">${descs.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
      <div><div class="ng-cap">Forma de pagamento</div><div class="seg">${formasEd(g.forma).map((f) => `<button type="button" class="btn" data-edforma="${esc(f)}">${esc(f)}</button>`).join('')}</div></div>
      ${TelaNovoGasto.blocoData(g.data, E.hoje).replace('name="data" type="date"', 'name="data" type="date" required')}
      <div id="edPrecB"><div class="ng-cap">Essencial ou escolha?</div><div class="seg">${[['Sim', 'Essencial'], ['Não', 'Escolha']].map(([v, t]) => `<button type="button" class="btn" data-edprec="${v}">${t}</button>`).join('')}</div><div class="ng-info" id="edPrecInfo"></div></div>
      <input type="hidden" name="forma" value="${esc(g.forma || 'Dinheiro')}"><input type="hidden" name="precisava" value="${esc(g.precisava || '')}">
      <details class="ng-mais"${inv0 || Caixinhas.caixinhaQuePagou(g) ? ' open' : ''}><summary>Mais opções <span id="edMaisRes"></span></summary>
        <div><div class="ng-cap">Foi investimento?</div><div class="seg"><button type="button" class="btn" data-edprec="Inv">Investimento</button></div></div>
        ${cxBloco}
      </details>
      <label>Observações<textarea name="obs" rows="2">${esc(g.obs)}</textarea></label>
      <div class="botoes"><button type="button" class="btn perigo" id="btApagar">Apagar</button><button type="button" class="btn" id="btCancelar">Cancelar</button><button class="btn pri" value="ok">Salvar</button></div></form>`;
    d.showModal();
    edGastoBotoes(d);
    const cxSel = $('#fmGasto', d).elements.namedItem('cxNome');   // v0.53: "Quanto saiu dela" só aparece com uma caixinha escolhida
    if (cxSel) cxSel.addEventListener('change', () => {
      const n = cxSel.value, l = $('#edCxV', d), det = $('#edCxDet', d);
      l.hidden = !n; det.hidden = !n; det.textContent = n ? 'Sai do saldo da ' + n + ' e fica fora dos seus gastos do mês.' : '';
      if (!n) l.querySelector('input').value = '';
    });
    $('#btCancelar', d).onclick = () => d.close();
    $('#btApagar', d).onclick = async () => { const au = Auto.automatica(E.dados, g, E.hoje); if (await Pergunta.confirmar('Apagar "' + g.desc + '"?', brl2(+g.valor || 0) + ' em ' + dataBR(g.data) + '.' + (au ? ' Sai só ' + (au.tipo === 'ass' ? 'a cobrança' : 'o gasto programado') + ' de ' + mesFrase(au.mes) + '.' : ''), 'Apagar', 'Voltar', true)) { dadosFrescos(); const j = Sincro.acharRegistro(E.dados.gastos, g, foto, i); d.close(); if (j < 0) { aviso(MSG_MUDOU); return; } apagarGasto(j); } };
    $('#fmGasto', d).onsubmit = (ev) => {
      ev.preventDefault();
      const f = new FormData(ev.target);
      const valor = lerNum(f.get('valor'));
      if (!isFinite(valor)) return Pergunta.erro(ev.target, 'Valor inválido. Use reais, ex.: 12,50.');
      if (!String(f.get('desc') || '').trim()) return Pergunta.erro(ev.target, 'Escreva a descrição.');   // v1.18 · em branco o gasto saía das contas
      if (!Motor.dataValida(f.get('data'))) return Pergunta.erro(ev.target, 'Confira a data: o ano tem quatro números, como 2026.');
      const item = { data: f.get('data'), desc: String(f.get('desc')).trim(), valor, precisava: f.get('precisava'), forma: f.get('forma'), obs: String(f.get('obs') || ''), idCartao: g.idCartao || '' };
      if (g.uid) item.uid = g.uid;   // v1.13 · editar não troca o identificador do lançamento
      if (g.antOrig) item.antOrig = g.antOrig;   // v1.15 · parcela antecipada: o Desfazer da antecipação ainda sabe a data e o valor de antes
      const cxNome = String(f.get('cxNome') || ''), cxV = String(f.get('cxValor') || '').trim(), vCx = cxV === '' ? valor : lerNum(cxV);
      if (cxNome && !(vCx > 0 && vCx <= valor + 0.004)) return Pergunta.erro(ev.target, 'Quanto saiu da caixinha: entre R$ 0,01 e ' + brl2(valor) + '.');
      dadosFrescos();
      const j = Sincro.acharRegistro(E.dados.gastos, g, foto, i);
      if (j < 0) { d.close(); aviso(MSG_MUDOU); return; }
      E.dados.gastos[j] = item;
      if (cxNome && !Caixinhas.podeCx(item)) { E.dados.gastos[j] = g; return Pergunta.erro(ev.target, 'Pago com caixinha: só gasto de consumo com valor positivo.'); }
      Auto.aoEditar(E.dados, g, item, E.hoje);   // v1.20 · mudar uma cobrança de assinatura ou um programado: o recálculo não desfaz
      E.dados.gastos.sort((a, c) => (a.data || '').localeCompare(c.data || ''));
      if (cxNome) Caixinhas.pagarComCaixinha(E.dados, E.dados.gastos.indexOf(item), cxNome, vCx);
      d.close(); mudou();
    };
  }
  // Editar gasto: "Pago com caixinha?" (campo do gasto; trocar para "Não" tira; valor menor separa o resto como compra normal)
  function blocoCaixinhaGasto(i, g) {
    if (!Caixinhas.podeCx(g)) return '';
    const atual = Caixinhas.caixinhaQuePagou(g);
    const nomes = (E.dados.caixinhas || []).filter((c) => c.ativa !== false && String(c.nome || '').trim()).map((c) => String(c.nome).trim());
    if (atual && !nomes.some((n) => n.toLowerCase() === atual.toLowerCase())) nomes.push(atual);
    if (!nomes.length) return '';
    const v = brl2(+g.valor);
    return `<div class="ed-cx"><div class="ng-cap">Pago com caixinha?</div><div class="lado"><label>Caixinha<select name="cxNome"><option value="">Não</option>${nomes.map((n) => `<option${atual && n.toLowerCase() === atual.toLowerCase() ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
      <label id="edCxV"${atual ? '' : ' hidden'}>Quanto saiu dela<input name="cxValor" inputmode="decimal" placeholder="tudo: ${v}"></label></div><div class="det" id="edCxDet"${atual ? '' : ' hidden'}>${atual ? 'Sai do saldo da ' + esc(atual) + ' e fica fora dos seus gastos do mês.' : ''}</div></div>`;
  }
  // itens 35 e 41 · renda e entradas num formulário só, com o tipo: Salário e Extra vão para dados.renda (contam como renda),
  // Reembolso e Outra entrada para dados.ganhos (somam só no dinheiro livre). Editar não troca de lista: renda fica renda, entrada fica entrada.
  const DICA_RENDA = {
    'Salário': 'Seu pagamento de todo mês, com qualquer nome.',
    '13º': 'Conta como renda do mês, sem entrar no salário dos meses seguintes.',
    'Extra': 'Renda fora do salário (férias, bônus, freela). Conta como renda do mês.',
    'Reembolso': 'Dinheiro que voltou para você (alguém devolveu, reembolso da empresa). Não conta como renda: soma só no dinheiro livre do mês. Para abater uma compra no cartão, use Novo gasto › Reembolso recebido.',
    'Outra entrada': 'Presente, venda, rendimento. Não conta como renda: soma só no dinheiro livre do mês.',
  };
  function abrirRenda(i, tipo0, lista) {
    const ehG = lista === 'ganhos', novo = i === undefined || i === null;
    const L = ehG ? (E.dados.ganhos = E.dados.ganhos || []) : E.dados.renda, r = novo ? null : L[i];
    if (!novo && !r) return;
    const tipos = novo ? Rendas.TIPOS : ehG ? ['Reembolso', 'Outra entrada'] : Rendas.NA_RENDA;
    const foto = r ? JSON.stringify(r) : '';   // para achar o mesmo registro ao gravar, mesmo que a lista mude com o diálogo aberto
    const lst = () => (ehG ? (E.dados.ganhos = E.dados.ganhos || []) : E.dados.renda);   // lida na hora de gravar: E.dados pode ter sido trocado
    let tipo = novo ? (Rendas.TIPOS.includes(tipo0) ? tipo0 : 'Salário') : ehG ? Rendas.tipoDaEntrada(r) : Rendas.tipoDaRenda(r);
    const dataPadrao = (t) => (t === 'Salário' ? E.mes + '-01' : E.hoje);
    const v0 = r ? r.valor : '', pi = r && r.pctInvestir !== null && r.pctInvestir !== undefined ? String(Math.round((r.pctInvestir > 1 ? r.pctInvestir : r.pctInvestir * 100) * 1e6) / 1e6).replace('.', ',') : '';
    const d = $('#dlg'); d.className = '';
    d.innerHTML = `<form class="form ng" id="fmRenda" autocomplete="off" novalidate>${novo ? `<div class="duplo ng-modo" role="group" aria-label="O que lançar"><button type="button" data-rdmodo="gasto">Gasto</button><button type="button" class="ativo" aria-pressed="true">Renda</button></div>` : ''}
      <h3>${novo ? 'Lançar renda' : ehG ? 'Editar entrada' : 'Editar renda'}</h3>
      <div><div class="ng-cap">Tipo</div><div class="seg">${tipos.map((t) => `<button type="button" class="btn" data-rdtipo="${esc(t)}">${esc(t)}</button>`).join('')}</div><div class="ng-info" id="rdDica"></div></div>
      <label class="ng-valor">Valor (R$)<input name="valor" inputmode="decimal" placeholder="0,00" value="${v0 === '' ? '' : String(v0).replace('.', ',')}"></label>
      <label>Descrição<input name="desc" value="${esc(r ? r.desc : Rendas.DESC_TIPO[tipo] || '')}"></label>
      <label>Data<input name="data" type="date" value="${esc((r && r.data) || dataPadrao(tipo))}"></label>
      <div id="rdPct" class="rd-pct"><label>% para investir<input name="pct" inputmode="decimal" value="${esc(pi)}"></label><div class="rd-pp"><span id="rdPad"></span><button type="button" class="lk" data-rdpadrao="1">Mudar</button></div></div>
      <label id="rdObs">Obs.<input name="obs" value="${esc((r && r.obs) || '')}"></label>
      <div class="ng-status" id="rdStatus" role="status"></div>
      <div class="botoes">${novo ? '' : '<button type="button" class="btn perigo" id="btApagar">Apagar</button>'}<button type="button" class="btn" id="btCancelar">${novo ? 'Fechar' : 'Cancelar'}</button><button class="btn pri">Salvar</button></div></form>`;
    if (!d.open) d.showModal();
    const fm = $('#fmRenda', d), el = (n) => fm.elements.namedItem(n), status = (t, c) => { const st = $('#rdStatus', d); st.textContent = t; st.className = 'ng-status ' + (c || ''); };
    const pintar = () => {
      fm.querySelectorAll('[data-rdtipo]').forEach((b) => b.classList.toggle('pri', b.dataset.rdtipo === tipo));
      $('#rdDica', d).textContent = DICA_RENDA[tipo] || '';
      if (Rendas.vaiParaRenda(tipo)) {   // v1.20 · vazio = o padrão do tipo, que se muda ali mesmo
        const m = /^\d{4}-\d{2}/.test(el('data').value) ? el('data').value.slice(0, 7) : E.hoje.slice(0, 7), p = pctTxt(Rendas.padroes(E.res, m)[tipo]);
        el('pct').placeholder = p; $('#rdPad', d).textContent = 'Vazio usa o padrão do ' + (tipo === 'Extra' ? 'extra' : tipo === '13º' ? '13º' : 'salário') + ': ' + p + '.';
      }
      $('#rdPct', d).hidden = !Rendas.vaiParaRenda(tipo); $('#rdObs', d).hidden = Rendas.vaiParaRenda(tipo);
    };
    fm.addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.rdtipo) {
        const ant = tipo; tipo = b.dataset.rdtipo;
        if (novo) {
          if (el('desc').value.trim() === (Rendas.DESC_TIPO[ant] || '')) el('desc').value = Rendas.DESC_TIPO[tipo] || '';
          if (el('data').value === dataPadrao(ant)) el('data').value = dataPadrao(tipo);
        }
        status(''); pintar();
      } else if (b.dataset.rdmodo === 'gasto') abrirGasto();
      else if (b.dataset.rdpadrao) abrirPctRenda(tipo, () => pintar());
    });
    el('data').addEventListener('change', () => pintar());
    pintar();
    $('#btCancelar', d).onclick = () => d.close();
    if (!novo) $('#btApagar', d).onclick = async () => { if (await Pergunta.confirmar(ehG ? 'Apagar esta entrada?' : 'Apagar esta renda?', r.desc + ' · ' + brl2(+r.valor || 0) + ' em ' + dataBR(r.data) + '.', 'Apagar', 'Voltar', true)) { dadosFrescos(); const j = Sincro.acharRegistro(lst(), r, foto, i); d.close(); if (j < 0) { aviso(MSG_MUDOU); return; } lst().splice(j, 1); mudou(); } };
    fm.onsubmit = async (ev) => {
      ev.preventDefault();
      const f = { tipo, desc: el('desc').value, valor: el('valor').value, data: el('data').value, pct: el('pct').value, obs: el('obs').value };
      dadosFrescos();                                            // outra aba gravou com o diálogo aberto: grava sobre a versão de lá
      let j = novo ? null : Sincro.acharRegistro(lst(), r, foto, i);
      if (!novo && j < 0) { d.close(); aviso(MSG_MUDOU); return; }
      // v1.18 · o mês já tem o salário previsto: lançar outro dobrava a renda do mês
      if (novo && tipo === 'Salário' && Motor.dataValida(f.data) && f.data <= E.hoje && lerNum(f.valor) > 0) {
        const k = E.dados.renda.findIndex((x) => (x.data || '').slice(0, 7) === f.data.slice(0, 7) && Rendas.tipoDaRenda(x) === 'Salário' && String(x.situacao || '').trim().toLowerCase() !== 'real');
        if (k >= 0) {
          const p = E.dados.renda[k], q = await Pergunta.escolher({ titulo: 'É o salário que já estava previsto?', texto: brl2(+p.valor || 0) + ' previsto para ' + dataBR(p.data) + '.', fechar: '', botoes: [{ v: 'outro', t: 'Não, é outro' }, { v: 'mesmo', t: 'Sim, é o mesmo', tipo: 'pri' }] });
          if (!q) return;
          if (q === 'mesmo') { j = E.dados.renda.indexOf(p); if (j < 0) j = null; else if (String(f.pct).trim() === '' && p.pctInvestir !== null && p.pctInvestir !== undefined) f.pct = String(Math.round((p.pctInvestir > 1 ? p.pctInvestir : p.pctInvestir * 100) * 1e6) / 1e6).replace('.', ','); }
        }
      }
      const res = Rendas.gravar(E.dados, f, E.hoje, j);
      if (res.erro) { status(res.erro, 'ruim'); if (res.campo && el(res.campo)) el(res.campo).focus(); return; }
      d.close(); mudou();
    };
    if (novo) el('valor').focus();
  }
  // v1.20 · quanto investir de cada tipo de renda (o padrão de quem não tem % próprio), a partir de um mês
  const mesFrase = (m) => nomeMes(m).toLowerCase().replace(' ', ' de ');   // no meio da frase: "dezembro de 2026"
  const pctTxt = (p) => String(Math.round(p * 10000) / 100).replace('.', ',') + '%';
  function abrirPctRenda(foco, depois) {
    let d = document.getElementById('dlgPct');   // janela própria: pode abrir por cima do formulário da renda, sem perder o que foi digitado
    if (!d) { d = document.createElement('dialog'); d.id = 'dlgPct'; document.body.appendChild(d); }
    const m0 = E.hoje.slice(0, 7), meses = Array.from({ length: 13 }, (_, k) => Motor.somaMes(m0, k)), P0 = Rendas.padroes(E.res, m0);
    const NOME = { 'Salário': 'Salário', '13º': '13º', 'Extra': 'Extra (férias, bônus, freela)' };
    d.innerHTML = `<form class="form" id="fmPct" autocomplete="off" novalidate><h3>Quanto investir de cada renda</h3>
      ${Rendas.NA_RENDA.map((t) => `<label class="pr-l"><span>${esc(NOME[t])}</span><span class="pr-c"><input name="${esc(t)}" inputmode="decimal" value="${esc(pctTxt(P0[t]).replace('%', ''))}" aria-label="% do ${esc(t)} para investir"><i>%</i></span></label>`).join('')}
      <label>Vale a partir de<select name="desde">${meses.map((m) => `<option value="${m}">${esc(nomeMes(m))}</option>`).join('')}</select></label>
      <div class="det">Vale para toda renda sem % próprio. Uma renda específica pode ter outro %: é só escrever nela.</div>
      <div class="ng-status" id="prStatus" role="status"></div>
      <div class="botoes"><button type="button" class="btn" data-x>Cancelar</button><button class="btn pri">Salvar</button></div></form>`;
    const f = d.querySelector('form'), el = (n) => f.elements.namedItem(n), st = d.querySelector('#prStatus');
    // trocar o mês mostra o % que já vale nele, sem mexer no que foi digitado
    const base = (m) => Rendas.padroes(E.res, m); let ref = P0;
    el('desde').onchange = () => { const n = base(el('desde').value); Rendas.NA_RENDA.forEach((t) => { if (el(t).value === pctTxt(ref[t]).replace('%', '')) el(t).value = pctTxt(n[t]).replace('%', ''); }); ref = n; };
    d.querySelector('[data-x]').onclick = () => d.close();
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const desde = el('desde').value, novos = [];
      for (const t of Rendas.NA_RENDA) {
        const v = lerNum(String(el(t).value).replace('%', '')) / 100;
        if (!(v >= 0 && v <= 1)) { st.textContent = 'Use um número de 0 a 100.'; st.className = 'ng-status ruim'; el(t).focus(); return; }
        if (Math.abs(v - ref[t]) > 1e-6) novos.push([t, v]);
      }
      dadosFrescos();
      const proprias = novos.reduce((s, [t, v]) => s + Rendas.comPctProprio(E.dados, t, desde, v).length, 0); let junto = false;
      if (proprias) {
        const q = await Pergunta.escolher({ titulo: proprias === 1 ? 'Uma renda já tem % próprio' : proprias + ' rendas já têm % próprio', texto: (proprias === 1 ? 'Ela é' : 'Elas são') + ' de ' + mesFrase(desde) + ' em diante. ' + (proprias === 1 ? 'Usa' : 'Usam') + ' o % novo também?', fechar: '',
          botoes: [{ v: 'nao', t: proprias === 1 ? 'Deixar como está' : 'Deixar como estão' }, { v: 'sim', t: 'Usar o % novo', tipo: 'pri' }] });
        if (!q) return; junto = q === 'sim'; dadosFrescos();
      }
      novos.forEach(([t, v]) => Rendas.definirPct(E.dados, t, desde, v, junto));
      d.close(); if (novos.length) mudou(); if (depois) depois();
    };
    d.showModal(); if (foco && el(foco)) { el(foco).focus(); el(foco).select(); }
  }
  // v0.45 · outras entradas (dados.ganhos): editar a partir do Extrato › Renda; nova = o formulário de renda já em "Outra entrada"
  function abrirGanho(i) { if (i === undefined || i === null) abrirRenda(null, 'Outra entrada'); else abrirRenda(i, '', 'ganhos'); }
  async function editarEntrada(tipo, mes) {
    const atual = E.dados.entradas[tipo][mes];
    const s = await Pergunta.texto({ titulo: (tipo === 'ajuste' ? 'Ajuste do saldo' : 'Pago da fatura') + ' de ' + nomeMes(mes), rotulo: 'Valor (vazio apaga)', inputmode: 'decimal', valor: atual === undefined ? '' : String(atual).replace('.', ',') });
    if (s === null) return;
    dadosFrescos();                                            // outra aba gravou com a pergunta aberta: grava sobre a versão de lá
    if (s.trim() === '') delete E.dados.entradas[tipo][mes];
    else { const v = lerNum(s); if (!isFinite(v)) { aviso('Valor inválido: use reais, ex.: 12,50. Nada mudou.'); return; } E.dados.entradas[tipo][mes] = v; }
    mudou();
  }
  function mostrarNaConta() {
    const nc = E.res.naConta(); if (!nc) return;
    let acc = nc.livre, h = `<div class="form"><h3>Na conta hoje</h3><div class="decomp"><div><span>livre</span><span>${brl(nc.livre)}</span></div>`;
    nc.partes.forEach(([n, v]) => { if (Math.abs(v) < 0.5) return; acc += v; h += `<div><span>${v > 0 ? '+' : '−'} ${esc(n)} ${brl(Math.abs(v))}</span><span>→ ${brl(acc)}</span></div>`; });
    h += `<div class="total"><span>= na conta</span><span>${brl(nc.conta)}</span></div></div><div class="botoes"><button class="btn pri" id="btCancelar">Fechar</button></div></div>`;
    const d = $('#dlg'); d.className = ''; d.innerHTML = h; d.showModal(); $('#btCancelar', d).onclick = () => d.close();
  }

  // ---------- importar / backup ----------
  // a página recarregou com o seletor de arquivos aberto? (Android fecha a aba por falta de memória)
  { let x = null; try { x = sessionStorage.getItem('financas.imp'); sessionStorage.removeItem('financas.imp'); } catch (e) { /* */ }
    if (x && Date.now() - +x < 10 * 60e3) { E.aba = 'config'; E.impStatus = 'A página recarregou enquanto o seletor de arquivos estava aberto: o Android fechou a aba para liberar memória e o arquivo se perdeu. Feche outras abas/apps e tente de novo.'; } }
  function impSt(t) { E.impStatus = t; const el = document.getElementById('impStatus'); if (!el) return; el.textContent = t; const gv = el.closest('details'); if (gv) { gv.open = true; Gaveta.marcar(gv.dataset.gv, true); } }
  async function importarXlsm(arq) {
    try { sessionStorage.removeItem('financas.imp'); } catch (e) { /* */ }
    impSt('Arquivo recebido: ' + arq.name + ' (' + Math.round(arq.size / 1024) + ' KB).');
    if (!window.XLSX) { impSt('O leitor do Excel não carregou (internet ou bloqueio do cdn.jsdelivr.net). Recarregue a página.'); aviso(E.impStatus); return; }
    if (E.dados && E.dados.gastos.length && !(await Pergunta.confirmar('Substituir os dados do app pelos da planilha?', 'Os dados atuais do app são trocados pelos do arquivo ' + arq.name + '.', 'Substituir', 'Voltar', true))) { impSt('Importação cancelada.'); return; }
    impSt('Lendo ' + arq.name + '…'); aviso('Lendo ' + arq.name + ' (' + Math.round(arq.size / 1024) + ' KB)…');
    await new Promise((r) => setTimeout(r, 60));
    try {
      const buf = await arq.arrayBuffer(); impSt('Arquivo lido (' + Math.round(buf.byteLength / 1024) + ' KB). Interpretando a planilha…'); await new Promise((r) => setTimeout(r, 30));
      const d = Importador.importarArrayBuffer(new Uint8Array(buf), XLSX);
      d.atualizadoEm = new Date().toISOString();
      if (E.dados && E.dados.quadro) d.quadro = E.dados.quadro;   // o quadro não existe na planilha: importar não apaga
      if (E.dados && E.dados.rendaPct) d.rendaPct = E.dados.rendaPct;   // v1.20 · nem o % para investir de cada tipo de renda
      // v1.23 · nem o resto que só existe no app: limites por grupo, dia do cartão, notas do mês, assinaturas mexidas à mão e o registro de uso
      if (E.dados) ['limitesGrupo', 'cartoesCfg', 'cartoesCiclo', 'notasMes', 'assMexidas', 'usoDesligado', 'uso'].forEach((k) => { if (E.dados[k] !== undefined && d[k] === undefined) d[k] = E.dados[k]; });
      Auto.log(d, 'Importado do xlsm: ' + d.gastos.length + ' gastos, ' + d.renda.length + ' rendas');
      if (E.dados && Sincro.temDados(E.dados)) guardarCopia(E.dados, 'antes de importar o xlsm');   // v1.12 · dá para voltar em Configurações › Cópias
      E.dados = d; salvarEEnviar(); aplicarTema(); recalcular();
      avisoTxt = 'Importado: ' + d.gastos.length + ' gastos, ' + d.renda.length + ' rendas.' + (d.avisos.length ? ' ' + d.avisos.join(' ') : '');
      E.aba = 'painel'; E.mes = E.hoje.slice(0, 7); render(); rolarTopo();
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
  // Config → Gerar diagnóstico: mostra de onde vem o saldo de cada caixinha e baixa/copia o JSON para mandar ao Claude
  function abrirDiagnostico() {
    if (!E.dados || !E.res) { aviso('Sem dados para o diagnóstico.'); return; }
    let r;
    try {
      r = Diagnostico.gerar({ dados: E.dados, res: E.res, hoje: E.hoje, versao: window.VERSAO_APP || '', backups: backupsLista(),
        sync: { nuvem: !!E.supa, logado: !!E.usuario, status: E.statusSync || '', pendente: !!E.pendente, baseRemota: E.baseRemota || '' } });
    } catch (e) { aviso('Não consegui gerar o diagnóstico: ' + (e.message || e)); return; }
    const txt = JSON.stringify(r.json, null, 1), nome = 'financas-diagnostico-' + E.hoje + '.json';
    const d = $('#dlg'); d.className = 'largo';
    d.innerHTML = `<form class="form" method="dialog"><h3>Diagnóstico das caixinhas</h3>
      <p class="det">✓ entra no saldo de hoje · ✗ fica de fora. Baixe ou copie e mande na conversa com o Claude.</p>
      <pre style="white-space:pre-wrap;font-size:12px;max-height:45vh;overflow:auto;background:var(--fundo2,rgba(0,0,0,.04));padding:10px;border-radius:12px">${esc(r.resumo || 'Nenhuma caixinha com movimento.')}</pre>
      <p class="det" id="diagMsg"></p>
      <div class="botoes"><button type="button" class="btn" id="diagCopiar">Copiar</button><button type="button" class="btn pri" id="diagBaixar">Baixar arquivo</button><button class="btn" value="x">Fechar</button></div></form>`;
    d.showModal();
    $('#diagBaixar', d).onclick = () => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = nome; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000); $('#diagMsg', d).textContent = 'Baixado: ' + nome;
    };
    $('#diagCopiar', d).onclick = async () => {
      try { await navigator.clipboard.writeText(txt); $('#diagMsg', d).textContent = 'Copiado. Cole na conversa com o Claude.'; }
      catch (e) { $('#diagMsg', d).textContent = 'Não deu para copiar aqui: use Baixar arquivo.'; }
    };
  }
  async function restaurarBackup(arq) {
    try {
      let d = null; try { d = JSON.parse(await arq.text()); } catch (e) { /* não é JSON */ }
      if (!d || !Array.isArray(d.gastos)) { aviso('Este arquivo não é um backup do app. Nada mudou.'); return; }
      if (!(await Pergunta.confirmar('Substituir os dados atuais por este backup?', 'Os dados de agora são trocados pelos do arquivo. Uma cópia de como está fica em Configurações › Cópias.', 'Substituir', 'Voltar', true))) return;
      guardarCopia(E.dados, 'antes de restaurar um backup');   // v1.18
      E.dados = d; garantirUids(); mudou(); aplicarTema(); aviso('Backup restaurado: ' + d.gastos.length + (d.gastos.length === 1 ? ' gasto.' : ' gastos.'));          // v1.15 · registros antigos: uid pelo conteúdo, o mesmo dos outros aparelhos
    } catch (e) { aviso('Backup inválido: ' + e.message); }
  }

  // ---------- Assinaturas e planejados (Config) ----------
  const mesBR = (k) => (k ? k.slice(5, 7) + '/' + k.slice(0, 4) : '—');
  const FREQS = ['Mensal', 'Trimestral', 'Semestral', 'Anual'];
  function secaoAssinaturas() {
    if (!Array.isArray(E.dados.assinaturasConfig)) return '<section class="painel"><h2>Assinaturas</h2><p>Nenhuma assinatura cadastrada ainda.</p><div class="botoes"><button class="btn pri" id="btAssNova">+ Nova assinatura</button></div></section>';
    const mes = E.assMes || E.hoje.slice(0, 7), V = Auto.visaoMes(E.dados, mes, E.hoje), sal = E.res ? E.res.renda.ultimoSalarioAte(E.hoje.slice(0, 7)) : 0;
    const inat = Auto.listarAssinaturas(E.dados, E.hoje).filter((x) => !x.ativa && !V.linhas.some((l) => l.idx === x.idx));
    const tirada = (x) => x.ativa && mes >= E.hoje.slice(0, 7) && Auto.marcaAss(E.dados, x.nome, mes) === 'tirada' && /sem cobrança/.test(x.quando);   // v1.20 · apagada no Extrato: dá para voltar daqui
    const ord = E.assOrd || 'valor', diaDe = (x) => { const m = /dia (\d+)/.exec(x.quando); return m ? +m[1] : 99; };
    const linhas = V.linhas.filter((x) => x.ativa || /dia \d/.test(x.quando)).map((x) => Object.assign({ dia: diaDe(x), vi: Icones.assinatura(x.nome, E.dados.assinaturas[x.idx]) }, x));
    const lista = linhas.slice().sort(ord === 'dia' ? (a, b) => a.dia - b.dia : ord === 'nome' ? (a, b) => a.nome.localeCompare(b.nome) : (a, b) => b.ano - a.ano);
    const diaHoje = mes === E.hoje.slice(0, 7) ? +E.hoje.slice(8, 10) : mes < E.hoje.slice(0, 7) ? 99 : 0;
    const ativas = linhas.filter((x) => x.ativa), somaAno = ativas.reduce((a, x) => a + x.ano, 0) || 1;
    const pctSal = sal > 0 ? Math.round(V.totalAno / (sal * 12) * 100) : null, diasSal = sal > 0 ? Math.round(V.totalAno / (sal / 30)) : null;
    const dias = Motor.diasNoMes ? Motor.diasNoMes(mes) : new Date(+mes.slice(0, 4), +mes.slice(5, 7), 0).getDate();
    const porDia = {}; linhas.forEach((x) => { if (x.dia <= 31) (porDia[x.dia] = porDia[x.dia] || []).push(x); });
    // composição do ano por assinatura (as 7 maiores + outras)
    const top = ativas.slice().sort((a, b) => b.ano - a.ano), maiores = top.slice(0, 7), resto = top.slice(7).reduce((a, x) => a + x.ano, 0);
    // v1.22 · o ano muda pouco: o total, o peso e os dias de cobrança ficam guardados embaixo da lista
    const chips = `<div class="as-chips"><span><b>${brl2(V.totalAno)}</b> por ano</span>${pctSal !== null ? `<span><b>${pctSal}%</b> da renda</span><span><b>${diasSal}</b> dias de salário</span>` : ''}<span><b>${V.nAtivas}</b> ativas</span></div>`;
    const peso = Gaveta.html('as_ano', 'Peso no ano', brl(V.totalAno) + (pctSal !== null ? ' · ' + pctSal + '% da renda' : ''), chips + `<div class="as-comp">${maiores.map((x, i) => `<i style="flex:${x.ano};background:${x.vi.cor};animation-delay:${i * 60}ms" data-tip="${esc(x.nome)}: ${brl2(x.ano)}/ano · ${Math.round(x.ano / somaAno * 100)}%"></i>`).join('')}${resto > 0 ? `<i style="flex:${resto};background:var(--naousado, #999);animation-delay:420ms" data-tip="Outras: ${brl2(resto)}/ano"></i>` : ''}</div>
      <div class="as-dias" aria-label="Dias de cobrança">${Array.from({ length: dias }, (_, i) => { const d = i + 1, L = porDia[d] || [], tot = L.reduce((a, x) => a + x.valor, 0); return `<span class="${L.length ? 'tem' : ''}${d <= diaHoje && L.length ? ' feito' : ''}${d === diaHoje ? ' hoje' : ''}"${L.length ? ` data-tip="Dia ${d}: ${esc(L.map((x) => x.nome).join(', '))} · ${brl2(tot)}"` : ''}><em>${d}</em>${L.length ? `<b style="height:${Math.min(100, 28 + L.length * 22)}%;background:${L[0].vi.cor}"></b>` : ''}</span>`; }).join('')}</div>`, { cls: 'as-gv' });
    let h = `<div class="as"><section class="as-hero"><div class="as-topo"><div><span class="rot">Assinaturas em ${esc(nomeMes(mes))}</span><b class="as-n">${brl2(V.total)}</b></div>
      <div class="as-mes"><button data-assmes="-1" aria-label="mês anterior">‹</button><button data-assmes="0" data-tip="voltar ao mês atual">${esc(mesCurto(mes))}</button><button data-assmes="1" aria-label="próximo mês">›</button></div></div>
      <div class="as-prog" data-tip="Cobrado até hoje: ${brl2(V.cobrado)} de ${brl2(V.total)}"><i style="width:${V.total > 0 ? Math.min(100, V.cobrado / V.total * 100) : 0}%"></i></div><div class="as-leg"><span>já cobrado ${brl2(V.cobrado)}</span><span>a cobrar ${brl2(Math.max(0, V.total - V.cobrado))}</span></div></section>
      <div class="as-ord"><div class="ex-vis">${[['valor', 'Maiores'], ['dia', 'Por dia'], ['nome', 'A–Z']].map(([k, t]) => `<button class="${ord === k ? 'ativo' : ''}" data-assord="${k}">${t}</button>`).join('')}</div><button class="btn pri" id="btAssNova">+ Nova</button></div>
      <div class="as-grade">${lista.map((x, i) => { const cobrada = /dia \d/.test(x.quando) && !/de \d\d\/\d\d/.test(x.quando) && x.dia <= diaHoje, sem = /sem cobrança/.test(x.quando);
        // v0.79 · o cartão vira: na frente o de sempre; atrás o ano, o peso, o ciclo até a próxima cobrança e o Editar
        const cic = cicloAss(x, mes, dias, diaHoje), perto = cic && cic.falta <= 3;
        return `<div class="as-c${x.ativa ? '' : ' off'}" data-mi="as" role="button" tabindex="0" aria-pressed="false" aria-label="${esc(x.nome)}: toque para virar e ver o ano e a próxima cobrança" style="--cor:${x.vi.cor};animation-delay:${Math.min(i, 12) * 40}ms"><span class="as-ic${perto ? ' pulsa' : ''}"${perto ? ` style="--pulso:${(0.45 + cic.falta * 0.25).toFixed(2)}s"` : ''}>${x.vi.svg}</span><span class="as-nm"><b>${esc(x.nome)}</b><small>${esc(x.frequencia)}${x.dia < 99 ? ' · dia ' + x.dia : ''}</small></span><span class="as-v">${brl2(x.valor)}</span>
          <span class="as-bar"><i style="width:${x.ativa ? Math.max(3, x.ano / (top[0] ? top[0].ano : 1) * 100) : 0}%"></i></span><span class="as-st ${cobrada ? 'ok' : sem ? 'sem' : ''}">${x.ativa ? (cobrada ? '✓ cobrada' : sem ? (tirada(x) ? 'você tirou' : 'sem cobrança') : 'a cobrar') : 'desativada'}</span>
          <span class="as-bk"><b>${esc(x.nome)}</b><span class="as-l"><span>Por ano</span><b>${brl2(x.ano)}</b></span><span class="as-l"><span>Parte das assinaturas</span><b>${Math.round(x.ano / somaAno * 100)}%</b></span><span class="as-l"><span>Em ${esc(mesCurto(mes))}</span><b>${esc(x.quando)}</b></span>${cic ? `<span class="as-cic"><span class="as-trk"><i style="width:${(cic.q * 100).toFixed(1)}%"></i><u style="left:${(cic.q * 100).toFixed(1)}%"></u></span><small class="${cic.falta <= 3 ? 'aviso' : ''}">${cic.falta === 0 ? 'cobra hoje' : 'cobra em ' + cic.falta + (cic.falta > 1 ? ' dias' : ' dia')} · ${cic.data}</small></span>` : ''}<span class="as-bt"><button class="btn peq" data-ass="${x.idx}">Editar</button>${tirada(x) ? `<button class="btn peq" data-assvolta="${x.idx}">Cobrar neste mês</button>` : '<small>toque para voltar</small>'}</span></span></div>`; }).join('')}</div>`;
    h += peso;
    if (inat.length) h += Gaveta.html('as_inat', 'Desativadas', String(inat.length), `<div class="as-grade">${inat.map((x) => `<button class="as-c off" data-ass="${x.idx}"><span class="as-nm"><b>${esc(x.nome)}</b><small>${esc(x.frequencia)} · dia ${x.dia}</small></span><span class="as-v">${brl2(x.valor || 0)}</span></button>`).join('')}</div>`);
    if (E.assConf) {
      const c = E.assConf, bl = (t, l) => (l.length ? `<b>${t}</b><br>${l.map((x) => '• ' + esc(x)).join('<br>')}<br>` : '');
      h += `<div class="det">${c.dup.length + c.orf.length + c.conf.length + c.cad.length ? bl('Mesmo mês lançado mais de uma vez:', c.dup) + bl('Lançamentos sem assinatura no cadastro (nome diferente?):', c.orf) + bl('Preços de assinatura que não está no cadastro:', c.conf) + bl('Cadastro:', c.cad) + 'Nada foi alterado.' : 'Tudo certo: sem repetidas nem soltas.'}</div>`;
    }
    return h + '<div class="seg"><button class="btn" id="btAssConf" data-tip="Procura cobranças repetidas ou sem cadastro">Conferir cobranças</button></div></div>';
  }
  // ciclo da assinatura mensal no mês atual: quanto do mês já passou desde a última cobrança e quantos dias faltam para a próxima
  function cicloAss(x, mes, dias, diaHoje) {
    if (!x.ativa || x.dia > 31 || x.frequencia !== 'Mensal' || mes !== E.hoje.slice(0, 7)) return null;
    // v1.17 · a data também respeita o tamanho do mês seguinte (dia 30 visto em 31/01 cobra em 28/02, não em 30/02)
    const dia = Math.min(x.dia, dias), dProx = Math.min(x.dia, Motor.diasNoMes ? Motor.diasNoMes(Motor.somaMes(mes, 1)) : 28);
    const prox = dia >= diaHoje ? dia : dProx, falta = dia >= diaHoje ? dia - diaHoje : dias - diaHoje + dProx;
    const mp = dia >= diaHoje ? mes : Motor.somaMes(mes, 1);
    return { falta, q: Math.max(0, Math.min(1, 1 - falta / dias)), data: String(prox).padStart(2, '0') + '/' + mp.slice(5, 7) };
  }
  function abrirAssinatura(idx) {
    const novo = idx === null, d = $('#dlg'); d.className = '';
    const c = novo ? { nome: '', frequencia: 'Mensal', ativa: true, dia: +E.hoje.slice(8) } : E.dados.assinaturas[idx];
    if (!novo && !c) return;
    const valor = novo ? '' : Auto.valorAssinatura(E.dados, c.nome, c.ativa ? Auto.mesDoPreco(E.dados, c.nome, E.hoje) : E.hoje.slice(0, 7));   // v1.21 · o preço que vale na próxima cobrança, que é o que se edita aqui
    const reativar = !novo && !c.ativa;
    const prev = reativar ? Auto.proximaCobrancaPrevista(E.dados, c.nome) : '';
    const sug = reativar ? (prev >= E.hoje ? prev : E.hoje) : E.hoje;
    d.innerHTML = `<form class="form" id="fmAss"><h3>${novo ? 'Nova assinatura' : reativar ? 'Reativar assinatura' : 'Editar assinatura'}</h3>
      <label>Nome<input name="nome" required value="${esc(c.nome)}" ${reativar ? 'readonly' : ''}></label>
      ${novo ? `<label>Frequência<select name="freq">${FREQS.map((f) => `<option>${f}</option>`).join('')}</select></label>` : `<div class="det">${esc(c.frequencia)}</div>`}
      <div class="lado"><label>Valor (R$)<input name="valor" inputmode="decimal" ${novo ? 'required' : ''} value="${valor === '' ? '' : String(valor).replace('.', ',')}"></label>
      ${novo || reativar ? `<label>${reativar ? 'Próxima cobrança' : '1ª cobrança'}<input name="primeira" type="date" required value="${sug}"></label>` : `<label>Dia da cobrança<input name="dia" type="number" min="1" max="31" value="${c.dia || 1}"></label>`}</div>
      ${novo ? '' : (() => { const v = Icones.assinatura(c.nome, c); return `<div class="lado"><label>Ícone (categoria)<select name="categoria"><option value="">automático (${esc(v.categoria)})</option>${Icones.CATEGORIAS.map((k) => `<option${c.categoria === k ? ' selected' : ''}>${k}</option>`).join('')}</select></label><label>Cor<select name="cor"><option value="0">automática</option>${Icones.PALETA.map((p, i) => `<option value="${i + 1}"${c.cor === i + 1 ? ' selected' : ''}>${p[0]}</option>`).join('')}</select></label></div>`; })()}
      ${novo ? '' : '<div class="det">Valor novo vale a partir da próxima cobrança (se a deste mês já saiu, do mês que vem); o dia muda as próximas cobranças (a que já saiu fica como está).</div>'}
      ${reativar && prev >= E.hoje ? `<div class="det">Pelo ciclo antigo, a próxima cobrança seria em ${dataBR(prev)}.</div>` : ''}
      <div class="botoes">${novo || reativar ? '' : '<button type="button" class="btn perigo" id="btDesativar">Desativar</button>'}<button type="button" class="btn" id="btCancelar">Cancelar</button><button class="btn pri">${reativar ? 'Reativar' : 'Salvar'}</button></div></form>`;
    d.showModal(); $('#btCancelar', d).onclick = () => d.close();
    const bd = $('#btDesativar', d);
    if (bd) bd.onclick = async () => {
      if (!(await Pergunta.confirmar('Desativar "' + c.nome + '"?', 'O que já foi cobrado fica. Os lançamentos depois de hoje são apagados.', 'Desativar', 'Voltar', true))) return;
      const pend = Auto.desativarAssinatura(E.dados, c.nome, E.hoje), apagar = pend.futuros.slice();
      for (const i of pend.hoje) {
        const g = E.dados.gastos[i];
        const v = await Pergunta.escolher({ titulo: 'A cobrança de hoje já foi feita?', texto: g.desc + ' · ' + brl2(g.valor), fechar: 'fica',
          botoes: [{ v: 'apaga', t: 'Não foi: apagar' }, { v: 'fica', t: 'Já foi: manter', tipo: 'pri' }] });
        if (v === 'apaga') apagar.push(i);
      }
      Auto.apagarIndices(E.dados, apagar); d.close(); mudou();
    };
    $('#fmAss', d).onsubmit = async (ev) => {
      ev.preventDefault();
      const f = new FormData(ev.target), vt = String(f.get('valor') || '').trim(), v = vt === '' ? NaN : lerNum(vt);
      if (vt !== '' && !isFinite(v)) return Pergunta.erro(ev.target, 'Valor inválido. Use reais, ex.: 12,50.');
      let r;
      if (novo) {
        // v1.15 · 1ª cobrança num mês que já passou: pergunta se lança as cobranças desde lá
        const pr = String(f.get('primeira') || ''), antes = /^\d{4}-\d{2}-\d{2}$/.test(pr) && pr.slice(0, 7) < E.hoje.slice(0, 7);
        const passadas = antes && (await Pergunta.confirmar('Lançar as cobranças desde ' + mesBR(pr.slice(0, 7)) + '?', 'A 1ª cobrança foi num mês que já passou. Os meses que já têm um lançamento com esse nome ficam como estão.', 'Lançar desde ' + mesBR(pr.slice(0, 7)), 'Só daqui para frente'));
        r = Auto.novaAssinatura(E.dados, f.get('nome'), f.get('freq'), v, pr, passadas ? E.hoje : '');
      }
      else if (reativar) r = Auto.reativarAssinatura(E.dados, c.nome, f.get('primeira'), isFinite(v) ? v : undefined);
      else {
        const nome = String(f.get('nome')).trim();
        if (nome !== c.nome && !(await Pergunta.confirmar('Renomear "' + c.nome + '" para "' + nome + '"?', 'O nome muda no cadastro, nos preços e em todos os lançamentos (histórico inclusive).', 'Renomear', 'Voltar'))) return;
        r = Auto.editarAssinatura(E.dados, c.nome, { nome, valor: isFinite(v) ? v : undefined, dia: f.get('dia') }, E.hoje);
        if (r.ok) { const a = E.dados.assinaturas.find((x) => x.nome === nome); if (a) { a.categoria = String(f.get('categoria') || ''); a.cor = +f.get('cor') || 0; } }
      }
      if (!r.ok) return Pergunta.erro(ev.target, r.erro);
      d.close(); mudou();
    };
  }
  const descPlan = (it) => (it.tipo === 'Provisão' ? 'provisão em ' + mesBR(it.ini) : it.tipo === 'Anual' ? 'todo ano em ' + it.ini.slice(5, 7) + '/' : 'a cada ' + it.cada + (it.cada === 1 ? ' mês' : ' meses') + ' desde ' + mesBR(it.ini)) + (it.fim ? ' até ' + mesBR(it.fim) : '');
  function secaoPlanejados() {
    const its = Auto.lista(E.dados), mes0 = E.hoje.slice(0, 7);
    const prox = (it) => { for (let k = 0; k <= 36; k++) { const m = Motor.somaMes(mes0, k), v = Auto.valorMes(E.dados, it, m).valor; if (v > 0) return { m, v }; } return null; };
    const linha = (it) => { const p = prox(it); return `<div class="item" data-plan="${it.id}"><div class="d"><div>${esc(it.nome)}${it.ativo ? '' : '<span class="etq">inativo</span>'}${it.lancar ? `<span class="etq">lança · ${it.lancar}</span>` : ''}${it.caixinha ? `<span class="etq">${esc(it.caixinha)} paga</span>` : ''}</div><div>${esc(descPlan(it))}${p ? ' · próximo ' + mesBR(p.m) : ''}</div></div><div class="v">${brl2(it.valor)}</div></div>`; };
    return `<section class="painel"><h2>Gastos programados</h2><p>Itens com "Lançar" viram provisões (<code>planejado: N</code>) nos próximos 12 meses, sozinhas a cada recálculo. Com caixinha que paga, o dinheiro sai dos aportes dela e nada é lançado.</p>
      <div class="lista" style="padding:0 4px">${its.length ? its.map(linha).join('') : '<div class="det" style="padding:8px 0">Nenhum gasto programado.</div>'}</div>
      <div class="seg" style="margin-top:8px"><button class="btn pri" id="btPlanNovo">+ Novo gasto programado</button></div></section>`;
  }
  function abrirPlanejado(id) {
    const novo = id === null, d = $('#dlg'); d.className = '';
    const it = novo ? { id: 0, nome: '', tipo: 'Recorrente', valor: '', cada: 6, ini: E.hoje.slice(0, 7), fim: '', grupo: '', caixinha: '', reajuste: 0, palavra: '', ativo: true, obs: '', lancar: 'Essencial', dia: 0 } : Auto.lista(E.dados).find((x) => x.id === id);
    if (!it) return;
    const caixas = [...new Set([...(E.dados.caixinhas || []).map((x) => x.nome || x.caixinha).filter(Boolean), it.caixinha].filter(Boolean))];
    d.innerHTML = `<form class="form" id="fmPlan"><h3>${novo ? 'Novo gasto programado' : 'Editar gasto programado'}</h3>
      <label>Nome<input name="nome" required value="${esc(it.nome)}"></label>
      <div class="lado"><label>Tipo<select name="tipo">${Auto.TIPOS.map((t) => `<option${t === it.tipo ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
      <label>Valor (R$)<input name="valor" inputmode="decimal" required value="${it.valor === '' ? '' : String(it.valor).replace('.', ',')}"></label></div>
      <div class="lado"><label>A cada (meses, só recorrente)<input name="cada" type="number" min="1" max="60" value="${it.cada || 1}"></label>
      <label>Dia do mês (vazio = último)<input name="dia" type="number" min="1" max="31" value="${it.dia || ''}"></label></div>
      <div class="lado"><label>Início<input name="ini" type="month" required value="${it.ini}"></label><label>Fim (opcional)<input name="fim" type="month" value="${it.fim}"></label></div>
      <div class="lado"><label>Grupo<input name="grupo" value="${esc(it.grupo)}"></label><label>Reajuste % ao ano<input name="reajuste" inputmode="decimal" value="${it.reajuste ? String(Math.round(it.reajuste * 10000) / 100).replace('.', ',') : ''}"></label></div>
      <div class="lado"><label>Caixinha que paga<select name="caixinha"><option value="">Nenhuma</option>${caixas.map((x) => `<option${x === it.caixinha ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
      <label>Palavra no gasto real (vazio = nome)<input name="palavra" value="${esc(it.palavra)}"></label></div>
      <label>Lançar na lista de gastos<select name="lancar"><option value=""${it.lancar === '' ? ' selected' : ''}>Não lança</option><option${it.lancar === 'Essencial' ? ' selected' : ''}>Essencial</option><option${it.lancar === 'Escolha' ? ' selected' : ''}>Escolha</option></select></label>
      <label><span><input type="checkbox" name="ativo"${it.ativo ? ' checked' : ''}> Ativo</span></label>
      <div class="botoes">${novo ? '' : '<button type="button" class="btn perigo" id="btApagar">Remover</button>'}<button type="button" class="btn" id="btCancelar">Cancelar</button><button class="btn pri">Salvar</button></div></form>`;
    d.showModal(); $('#btCancelar', d).onclick = () => d.close();
    if (!novo) $('#btApagar', d).onclick = async () => { if (await Pergunta.confirmar('Remover "' + it.nome + '"?', 'As provisões futuras dele saem da lista de gastos.', 'Remover', 'Voltar', true)) { Auto.removerItem(E.dados, it.id); d.close(); mudou(); } };
    $('#fmPlan', d).onsubmit = (ev) => {
      ev.preventDefault();
      const f = new FormData(ev.target), valor = lerNum(f.get('valor')), rj = String(f.get('reajuste') || '').trim();
      if (!isFinite(valor)) return Pergunta.erro(ev.target, 'Valor inválido. Use reais, ex.: 12,50.');
      const rjN = rj === '' ? 0 : lerNum(rj);
      if (!isFinite(rjN) || rjN < -50 || rjN > 100) return Pergunta.erro(ev.target, 'Reajuste ao ano: de −50 a 100%.');
      const r = Auto.salvarItem(E.dados, { id: novo ? 0 : it.id, nome: f.get('nome'), tipo: f.get('tipo'), valor, cada: f.get('cada'), dia: f.get('dia'), ini: f.get('ini'), fim: f.get('fim'),
        grupo: f.get('grupo'), caixinha: f.get('caixinha'), palavra: f.get('palavra'), lancar: f.get('lancar'), ativo: f.get('ativo') === 'on', obs: it.obs, reajuste: rjN / 100 });
      if (!r.ok) return Pergunta.erro(ev.target, r.erro);
      Auto.sincronizarPlanejados(E.dados, E.hoje, { soId: r.id, refazer: true });   // salvar o item acerta as linhas futuras
      d.close(); mudou();
    };
  }

  // ---------- eventos ----------
  // v1.02 · o Por dia do celular é um botão: Enter e espaço também abrem
  // v1.23 · e tudo o que se toca com o dedo: o mês, os cartões do Hoje, as compras do cartão, as caixinhas e as linhas das tabelas
  document.addEventListener('keydown', (ev) => {
    const t = ev.target; if ((ev.key !== 'Enter' && ev.key !== ' ') || ev.defaultPrevented || ev.repeat || !t || !t.matches || t.matches('button,a,input,select,textarea,summary') || !t.matches('[role=button],[data-tec]')) return;
    ev.preventDefault(); const at = t.dataset.tec; t.click();
    if (at && !document.activeElement.closest('#app,dialog,#pop')) { const v = t.getAttribute(at), n = [...document.querySelectorAll('#app [data-tec]')].find((x) => x.getAttribute(at) === v); if (n) n.focus({ preventScroll: true }); }   // redesenhou: o foco continua na mesma linha
  });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && lequeAberto) { leque(false); const f = document.getElementById('fab'); if (f) f.focus(); } });
  // v0.91 · Esc fecha a folha (quando não há diálogo nem menu aberto por cima)
  document.addEventListener('keydown', (ev) => { if (ev.key !== 'Escape' || lequeAberto || latAberto || ev.defaultPrevented) return; const d = document.getElementById('dlg'); if (d && d.open) return; if (document.querySelector('#app > .folha') && !document.getElementById('pop')) { ev.preventDefault(); voltar(); } });
  document.addEventListener('keydown', (ev) => {
    if (!latAberto) return;
    if (ev.key === 'Escape') { latLeque(false); const f = document.getElementById('latNovo'); if (f) f.focus(); return; }
    const k = { g: 'gasto', e: 'renda', p: 'planej' }[(ev.key || '').toLowerCase()];
    if (k && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { ev.preventDefault(); novoDoLeque(k); return; }
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { const bs = [...document.querySelectorAll('#latLeque button')], i = bs.indexOf(document.activeElement); if (bs.length) { ev.preventDefault(); bs[(i + (ev.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length].focus(); } }
  });
  document.addEventListener('click', async (ev) => {
    if (lequeAberto && !ev.target.closest('#fab,#leque')) leque(false);
    if (latAberto && !ev.target.closest('#latNovo,#latLeque')) latLeque(false);
    const nv = ev.target.closest('[data-novo]'); if (nv) { novoDoLeque(nv.dataset.novo); return; }
    const mb = ev.target.closest('#btMenu');
    if (mb) { const ja = document.getElementById('pop'); if (ja && ja.classList.contains('pop-menu')) fecharPop(); else abrirMenu(mb); return; }
    const ma = ev.target.closest('[data-maisabas],[data-maisgraf]');
    if (ma) {   // v1.22 · "Análises" (Extrato e Futuro) e "Mais" (gráficos do Hoje)
      if (document.querySelector('#pop.pop-mais')) { fecharPop(); return; }
      if (ma.dataset.maisabas) { const s = ma.dataset.maisabas, G = ANALISES[s]; abrirMais(ma, ABAS_INT[s].filter((x) => G[x[0]]).map(([t, nome, ic]) => ['data-ir', t, ic, nome, G[t]]), E.aba); }
      else abrirMais(ma, GRAF.filter((x) => GRAF_MAIS[x[0]]).map(([k, t]) => ['data-dir', k, GRAF_MAIS[k][0], t, GRAF_MAIS[k][1]]), E.dir);
      return;
    }
    const pi = ev.target.closest('#pop');
    if (pi && !ev.target.closest('#pop [data-dir]')) {
      const ir = ev.target.closest('[data-ir]'); if (ir) { fecharPop(); E.aba = ir.dataset.ir; render(); rolarTopo(); return; }
      const b = ev.target.closest('[data-popmes],[data-popano]'); if (!b) return;
      if (b.dataset.popano) { E.popAno = (E.popAno || +E.mes.slice(0, 4)) + +b.dataset.popano; const anc = document.querySelector('[data-mespick]'); if (anc) popMes(anc); return; }
      E.mes = b.dataset.popmes; if (E.aba === 'lancamentos' && E.lista === 'renda') E.rPer = 'mes'; E.popAno = 0; E.orcSel = ''; fecharPop(); render(); return;
    }
    const inf = ev.target.closest('.info');
    if (inf) { ev.stopPropagation(); ev.preventDefault(); const ja = document.getElementById('pop'); if (ja && ja.dataset.de === inf.dataset.dica) { fecharPop(); return; } abrirPop(inf, esc(inf.dataset.dica), 'pop-dica'); document.getElementById('pop').dataset.de = inf.dataset.dica; return; }
    const mp = ev.target.closest('[data-mespick]');
    if (mp) { if (document.getElementById('pop')) { fecharPop(); return; } E.popAno = 0; popMes(mp); return; }
    const om = ev.target.closest('[data-orcmes]');
    if (om) { E.orcSel = om.dataset.orcmes; render(); return; }
    fecharPop();
    const tt = ev.target.closest('[data-tmes],[data-tcard]');
    if (tt) { E.tendSel = tt.dataset.tmes || tt.dataset.tcard; render(); return; }
    const t = ev.target.closest('[data-voltar],[data-assvolta],[data-pctrenda],[data-exmais],[data-pj],[data-cx],[data-assmes],[data-assord],[data-ass],[data-plan],[data-ctdif],[data-selp],[data-pcel],[data-pacao],[data-ct],[data-ctmes],[data-ctcfg],[data-ctaba],[data-ctop],[data-pg],[data-dir],[data-an],[data-es],[data-pa],[data-atualizarapp],[data-pmf],[data-temaacao],[data-co],[data-cot],[data-pv],[data-ini],[data-ac],[data-sa],[data-lb],[data-ds],[data-ap],[data-pl],[data-cv],[data-irmes],[data-ano],[data-ir],[data-vir],[data-mes],[data-lista],[data-perx],[data-rper],[data-rsal],[data-rout],[data-filtro],[data-exfil],[data-exlimpa],[data-fprec],[data-gasto],[data-renda],[data-ganho],[data-ajuste],[data-pago],[data-acao],#fecharAviso,#ctMsg,button');
    if (!t) return;
    if (t.id === 'fecharAviso') { avisoTxt = ''; render(); return; }
    if (t.id === 'ctMsg') { E.ct.msg = ''; render(); return; }
    if (t.dataset.ctdif) {
      const S = Cartoes.carregar(E.dados, E.hoje);
      if (t.dataset.ctdif === '+') Cartoes.atualizarValor(S, t.dataset.id); else Cartoes.voltarValor(S, t.dataset.id);
      E.ct.msg = E.ct.msgOk = t.dataset.ctdif === '+' ? 'Valor atualizado.' : 'Valor voltou ao que foi pago.'; E.ct.chave = null; mudou(); return;
    }
    if (t.dataset.cx) { if (TelaCaixinhas.acao(ctxVirada(), t.dataset.cx, t)) return; }
    if (t.dataset.vir) { ev.preventDefault(); TelaVirada.acao(ctxVirada(), t.dataset.vir); return; }
    if (t.dataset.assord) { E.assOrd = t.dataset.assord; render(); return; }
    if (t.dataset.assvolta !== undefined) { const a = E.dados.assinaturas[+t.dataset.assvolta]; if (a) { Auto.marcarAss(E.dados, a.nome, E.assMes || E.hoje.slice(0, 7), ''); mudou(); } return; }
    if (t.dataset.pctrenda !== undefined) { abrirPctRenda(); return; }
    if (t.dataset.assmes !== undefined) { const n = +t.dataset.assmes; E.assMes = n === 0 ? '' : Motor.somaMes(E.assMes || E.hoje.slice(0, 7), n); render(); return; }
    if (t.dataset.ass !== undefined) { abrirAssinatura(+t.dataset.ass); return; }
    if (t.dataset.atualizarapp) { ev.preventDefault(); atualizarApp(); return; }
    if (t.dataset.pmf) { ev.preventDefault(); E.fPainel = t.dataset.pmf === 'tudo' ? '' : t.dataset.pmf; render(); return; }
    if (t.dataset.temapick) { ev.preventDefault(); try { localStorage.setItem(CHAVE_TEMA, t.dataset.temapick); } catch (e) { /* */ } aplicarTema(); render(); return; }
    if (t.dataset.temaacao) {
      ev.preventDefault(); const tm = temaAtual(), T = E.dados.temas;
      const fim = () => { salvarEEnviar(); aplicarTema(); render(); };
      if (t.dataset.temaacao === 'copiar') Pergunta.texto({ titulo: 'Tema novo', rotulo: 'Nome', valor: tm.nome + ' (meu)', ok: 'Criar tema' }).then((nome) => { nome = String(nome || '').trim(); if (nome && !T[nome]) { T[nome] = JSON.parse(JSON.stringify(tm.t || {})); try { localStorage.setItem(CHAVE_TEMA, nome); } catch (e) { /* */ } fim(); } });
      else if (t.dataset.temaacao === 'apagar' && Object.keys(T).length > 1) Pergunta.confirmar('Apagar o tema "' + tm.nome + '"?', '', 'Apagar tema', 'Voltar', true).then((sim) => { if (!sim) return; delete T[tm.nome]; try { localStorage.removeItem(CHAVE_TEMA); } catch (e) { /* */ } if (E.dados.tema === tm.nome) E.dados.tema = Object.keys(T)[0]; fim(); });
      return;
    }
    if (t.dataset.desfgasto) { ev.preventDefault(); desfazerApagar(); return; }
    if (t.dataset.pfalice) { ev.preventDefault(); E.pfAlice = E.pfAlice === false; render(); return; }
    if (t.dataset.ini) { ev.preventDefault(); if (/^gasto:\d+$/.test(t.dataset.ini)) { abrirGasto(+t.dataset.ini.slice(6)); return; } TelaInicio.acao(ctxVirada(), t.dataset.ini); return; }
    if (t.dataset.pj) { ev.preventDefault(); if (TelaProjecao.acao(ctxVirada(), t.dataset.pj)) return; }
    if (t.dataset.pv) { ev.preventDefault(); if (TelaPrevisao.acao(ctxVirada(), t.dataset.pv)) return; }
    if (t.dataset.cot) { ev.preventDefault(); if (t.dataset.cot === 'hist') E.cot = { hist: true }; atualizarCotacoes(false); return; }
    if (t.dataset.co) { ev.preventDefault(); if (TelaCorrelacao.acao(ctxVirada(), t.dataset.co)) return; }
    if (t.dataset.pa) { ev.preventDefault(); if (TelaPlanejados.acao(ctxVirada(), t.dataset.pa)) return; }
    if (t.dataset.plan !== undefined) { ev.preventDefault(); abrirPlanejado(+t.dataset.plan); return; }
    if (t.dataset.selp) { E.ct.selP = t.dataset.selp; render(); return; }
    if (t.dataset.pcel) {
      E.ct.selP = t.dataset.pcel; const p = parcelaSelecionada(); if (!p) return;
      const a = await Pergunta.escolher({ titulo: p.nome, texto: p.card + ' · parcela ' + p.atual + ' · restante ' + brl2(p.restante), fechar: '',
        botoes: [{ v: 'ant', t: 'Antecipar parcelas' }].concat(podeDesfazer(p) ? [{ v: 'des', t: 'Desfazer antecipação' }] : [], [{ v: 'tro', t: 'Trocar cartão' }, { v: 'ren', t: 'Renomear' }, { v: 'can', t: 'Cancelar compra', tipo: 'perigo' }, { v: '', t: 'Fechar' }]) });
      if (a) acaoParcela(a); return;
    }
    if (t.dataset.pacao) { acaoParcela(t.dataset.pacao); return; }
    if (t.dataset.ct) { E.ct.sel[t.dataset.ct] = !E.ct.sel[t.dataset.ct]; render(); return; }
    if (t.dataset.ctmes) { const { L } = estadoCt(); if (L) { E.ct.sel = Cartoes.marcarMes(L.itens, t.dataset.ctmes, E.ct.sel); E.ct.saiuManual = false; render(); } return; }
    if (t.dataset.ctcfg) {
      const p = t.dataset.ctcfg.split(':'), cf = Cartoes.config(E.dados), lst = (tp) => (tp === 'cartao' ? cf.cartoes : cf.debito);
      if (p[0] === 'abre') E.ct.cfg = !E.ct.cfg;
      else if (p[0] === 'add') { const el = document.getElementById(p[1] === 'cartao' ? 'ctNovoCartao' : 'ctNovoDebito'), n = (el && el.value || '').trim(); if (n && !lst(p[1]).some((x) => x.toLowerCase() === n.toLowerCase())) { lst(p[1]).push(n); E.dados.cartoesCfg = cf; mudou(); } }
      else if (p[0] === 'ass') { cf.assinatura = p.slice(1).join(':'); E.dados.cartoesCfg = cf; mudou(); }
      else if (p[0] === 'rm') { const n = p.slice(2).join(':'), l = lst(p[1]); if (p[1] === 'cartao' && l.length <= 1) return; l.splice(l.indexOf(n), 1); E.dados.cartoesCfg = cf; if (E.ct.aba === n) E.ct.aba = cf.cartoes[0]; mudou(); }
      render(); return;
    }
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
    if (t.dataset.lb) { ev.preventDefault(); if (TelaLiberdade.acao(ctxVirada(), t.dataset.lb)) return; }
    if (t.dataset.sa) { ev.preventDefault(); if (TelaSaude.acao(ctxVirada(), t.dataset.sa)) return; }
    if (t.dataset.ac) { ev.preventDefault(); if (TelaAcertos.acao(ctxVirada(), t.dataset.ac)) return; }
    if (t.dataset.es) { ev.preventDefault(); if (TelaEstrat.acao(ctxVirada(), t.dataset.es)) return; }
    if (t.dataset.dir) {
      // v0.74: trocar de gráfico mantém a tela no gráfico (antes a rolagem ficava onde estava e um gráfico mais baixo
      // deixava o orçamento no lugar dele): o cartão do gráfico volta para a mesma altura, ou logo abaixo do topo
      const pn = graficoPainel(), y0 = pn ? pn.getBoundingClientRect().top : null, topoH = alturaTopo();
      E.dir = t.dataset.dir; try { localStorage.setItem(CHAVE_DIR, E.dir); } catch (e) { /* */ } render();
      if (y0 !== null) manterGrafico(y0 < topoH ? topoH : y0);
      return;
    }
    if (t.dataset.irmes) { E.mes = t.dataset.irmes; if (E.aba !== 'painel' && E.aba !== 'lancamentos') E.aba = 'painel'; render(); return; }
    if (t.dataset.ano) { E.mes = (+E.mes.slice(0, 4) + +t.dataset.ano) + E.mes.slice(4); render(); return; }
    if (t.dataset.voltar) { voltar(); return; }
    if (t.dataset.ir) { ev.preventDefault(); const de = E.aba; E.aba = t.dataset.ir; E.mexerAba = t.dataset.aba && t.closest('#abas, .lateral-app') ? t.dataset.aba : ''; if (de === 'virada' && E.aba !== de) E.veioDe = { de, para: E.aba }; render(); rolarTopo(); return; }
    if (t.dataset.mes !== undefined) { const n = +t.dataset.mes; E.mes = n === 0 ? E.hoje.slice(0, 7) : Motor.somaMes(E.mes, n); if (E.aba === 'lancamentos' && E.lista === 'renda') E.rPer = 'mes'; render(); return; }   // v1.18 · na Renda, a seta passa a mostrar o mês escolhido
    if (t.dataset.lista) { E.lista = t.dataset.lista; render(); return; }
    if (t.dataset.perx) { E.exPer = t.dataset.perx; render(); return; }
    if (t.dataset.rper) { E.rPer = t.dataset.rper; render(); return; }
    if (t.dataset.rsal) { E.rSal = !E.rSal; if (E.rSal) E.rOut = false; render(); return; }
    if (t.dataset.rout) { E.rOut = !E.rOut; if (E.rOut) E.rSal = false; render(); return; }
    if (t.dataset.filtro) { E.filtro = t.dataset.filtro; try { localStorage.setItem(CHAVE_EXF, E.filtro); } catch (e) { /* sem storage */ } render(); return; }
    if (t.dataset.exmais) { E.exMax = +t.dataset.exmais; render(); return; }   // v1.18 · Extrato: as linhas além das primeiras 1.200
    if (t.dataset.exfil) { E.exFil = !E.exFil; render(); return; }   // v0.60 · Extrato: abre/fecha o painel de filtros
    if (t.dataset.exlimpa) { const k = t.dataset.exlimpa; if (k === 'per') E.exPer = 'mes'; else E['f' + k] = ''; render(); return; }
    if (t.dataset.fprec) { E.fPrec = t.dataset.fprec === 'todos' ? '' : t.dataset.fprec; render(); return; }
    if (t.dataset.gasto !== undefined) { abrirGasto(+t.dataset.gasto); return; }
    if (t.dataset.renda !== undefined) { abrirRenda(+t.dataset.renda); return; }
    if (t.dataset.ganho !== undefined) { if (!E.dados) E.dados = dadosVazios(); abrirGanho(t.dataset.ganho === '' ? null : +t.dataset.ganho); return; }
    if (t.dataset.acao === 'novarenda') { if (!E.dados) E.dados = dadosVazios(); abrirRenda(); return; }
    if (t.dataset.ajuste) { editarEntrada('ajuste', t.dataset.ajuste); return; }
    if (t.dataset.pago) { editarEntrada('pago', t.dataset.pago); return; }
    if (t.dataset.acao === 'naconta' && E.mes === E.hoje.slice(0, 7)) { mostrarNaConta(); return; }
    if (t.dataset.acao === 'cartoes') { E.aba = 'cartoes'; render(); rolarTopo(); return; }
    // v0.91 · Investido e Liberdade abrem a tela por cima do Hoje (folha), sem trocar de aba
    if (t.dataset.acao === 'aporte' || t.dataset.acao === 'liberdade' || t.dataset.acao === 'remessas') { E.veioDe = { de: E.aba, para: t.dataset.acao }; E.aba = t.dataset.acao; render(); rolarTopo(); return; }
    if (t.dataset.acao === 'custovida') { mostrarCustoVida(); return; }
    if (t.dataset.acao === 'projecao') { mostrarProjecao(); return; }
    if (t.dataset.acao === 'ritmo') { E.aba = 'cartoes'; render(); rolarTopo(); focarConta(); return; }   // v1.02 · Por dia abre a conferência com o banco
    switch (t.id) {
      case 'fab': leque(); break;
      case 'latNovo': latLeque(); break;
      case 'btNovoGasto': if (!E.dados) E.dados = dadosVazios(); if (E.aba === 'lancamentos' && E.lista === 'renda') abrirRenda(); else abrirGasto(); break;
      case 'btAssNova': abrirAssinatura(null); break;
      case 'btAssConf': E.assConf = E.assConf ? null : Auto.conferirAssinaturas(E.dados); render(); break;
      case 'btPlanNovo': abrirPlanejado(null); break;
      case 'btAjustar': ajustarConta(); break;
      case 'btCtSalvar': salvarCartao(); break;
      case 'btCtAvulso': E.ct.rodLivre = true; render(); setTimeout(() => { const i = $('#ctSaiu'); if (i) i.focus(); }, 0); break;
      case 'btCtAvulsoX': E.ct.rodLivre = false; E.ct.saiuManual = false; E.ct.saiuTxt = ''; render(); break;
      case 'btImportar': try { sessionStorage.setItem('financas.imp', String(Date.now())); } catch (e) { /* */ } impSt('Abrindo o seletor de arquivos…'); $('#arqXlsm').click(); break;
      case 'btExportarCsv': {
        if (!E.dados) break;
        const z = Exportar.zip(Exportar.gerar(E.dados, E.hoje)), u = URL.createObjectURL(new Blob([z], { type: 'application/zip' })), a = document.createElement('a');
        a.href = u; a.download = 'financas-para-planilha-' + E.hoje + '.zip'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000);
        break;
      }
      case 'btBackup': baixarBackup(); break;
      case 'btDiag': abrirDiagnostico(); break;
      case 'btRestaurar': $('#arqJson').click(); break;
      case 'btVoltarBkp': { const b = backupsLista()[+$('#selBkp').value]; if (b) Pergunta.confirmar('Voltar para a cópia de ' + dataBR(b.dia) + '?', 'Os dados de agora ficam guardados como mais uma cópia automática. Se quiser guardar fora do aparelho, baixe um backup antes.', 'Voltar para a cópia', 'Cancelar', true).then((sim) => { if (!sim) return; guardarCopia(E.dados, 'antes de voltar para uma cópia'); E.dados = b.dados; Auto.log(E.dados, 'Voltou para a cópia automática de ' + b.dia); garantirUids(); mudou(); aplicarTema(); }); break; }
      case 'btSupaSalvar': {
        let url = $('#supaUrl').value.trim(), key = $('#supaKey').value.trim();
        try { url = new URL(url).origin; } catch (e) { url = ''; }
        if (!/^https:\/\/.+/.test(url) || key.length < 20) { aviso('Confira a URL e a chave.'); return; }
        localStorage.setItem(CHAVE_SUPA, JSON.stringify({ url, key })); await iniciarSupa(); render(); break;
      }
      case 'btSupaDesligar': desligarCanal(); localStorage.removeItem(CHAVE_SUPA); E.supa = null; E.usuario = null; E.statusSync = 'só neste aparelho'; render(); break;
      case 'btEntrar': case 'btCriarConta': {
        const email = $('#lgEmail').value.trim(), password = $('#lgSenha').value;
        if (!email || password.length < 6) { aviso('Informe o e-mail e a senha (mínimo 6 caracteres).'); return; }
        const r = t.id === 'btEntrar' ? await E.supa.auth.signInWithPassword({ email, password }) : await E.supa.auth.signUp({ email, password });
        if (r.error) { aviso(r.error.message); return; }
        if (t.id === 'btCriarConta' && !r.data.session) { aviso('Conta criada. Confirme o e-mail (se o Supabase pedir) e depois entre.'); return; }
        E.usuario = r.data.user; lerSyncGuardado(); await sincronizar(true); break;
      }
      case 'btSincronizar': await sincronizar(false); break;
      case 'btSair': desligarCanal(); await E.supa.auth.signOut(); E.usuario = null; E.statusSync = 'desconectado'; render(); break;
      default:
    }
  });
  document.addEventListener('input', (ev) => {
    if (ev.target.id === 'ctConta') { E.ct.conta = ev.target.value; conferirConta(false); return; }
    if (ev.target.id === 'ctApp') { E.ct.app[E.ct.aba] = ev.target.value; conferirApp(false); return; }
    if (ev.target.id === 'ctSaiu') { E.ct.saiuTxt = ev.target.value; E.ct.saiuManual = ev.target.value.trim() !== ''; return; }
    if (ev.target.dataset && ev.target.dataset.fl === 'Min') { E['f' + ev.target.dataset.fl] = ev.target.value; const pos = ev.target.selectionStart; render(); const q = document.querySelector('[data-fl=Min]'); if (q) { q.focus(); q.setSelectionRange(pos, pos); } return; }
    if (ev.target.id === 'busca') {
      E.busca = ev.target.value;
      const pos = ev.target.selectionStart;
      render();
      const b = $('#busca'); if (b) { b.focus(); b.setSelectionRange(pos, pos); }
    }
  });
  // passar o mouse num tema mostra o app com aquelas cores; sair volta ao escolhido
  document.addEventListener('pointerover', (ev) => { const c = ev.target.closest && ev.target.closest('[data-temapick]'); if (c && ev.pointerType === 'mouse') aplicarTema(c.dataset.temapick); });
  document.addEventListener('pointerout', (ev) => { const c = ev.target.closest && ev.target.closest('[data-temapick]'); if (c && ev.pointerType === 'mouse' && !(ev.relatedTarget && c.contains(ev.relatedTarget))) aplicarTema(); });
  document.addEventListener('toggle', (ev) => { const d = ev.target; if (!d || !d.dataset) return; if (d.dataset.exnota) E.exNota = d.open ? d.dataset.exnota : ''; if (d.dataset.cfgab) (E.cfgAberto = E.cfgAberto || {})[d.dataset.cfgab] = d.open; }, true);   // v0.62 · blocos que abrem e fecham (nota do mês, Config) ficam como estavam entre um desenho e outro   // v0.62 · nota do mês no Extrato fica aberta entre um desenho e outro
  document.addEventListener('change', (ev) => { noChange = true; try { aoMudar(ev); } finally { noChange = false; } });
  function aoMudar(ev) {
    if (ev.target.dataset && ev.target.dataset.ciclo) { const ci = ev.target.dataset.ciclo, corte = ci.lastIndexOf('|'), card = ci.slice(0, corte), campo = ci.slice(corte + 1), erro = Ciclo.definir(E.dados, card, campo, ev.target.value); if (erro) { E.ct.msg = erro; render(); return; } E.ct.msg = ''; mudou(); return; }
    if (ev.target.dataset && ev.target.dataset.cxin) { TelaCaixinhas.entrada(ctxVirada(), ev.target); return; }
    if (ev.target.dataset && ev.target.dataset.plin) { TelaPlano.entrada(ctxVirada(), ev.target); return; }
    if (ev.target.dataset && ev.target.dataset.apin) { TelaAporte.entrada(ctxVirada(), ev.target); return; }
    if (ev.target.dataset && ev.target.dataset.dsin) { TelaDesejos.entrada(ctxVirada(), ev.target); return; }
    if (ev.target.dataset && ev.target.dataset.exd) { E['ex' + ev.target.dataset.exd] = ev.target.value; render(); return; }
    if (ev.target.dataset && ev.target.dataset.fl && ev.target.dataset.fl !== 'Min') { E['f' + ev.target.dataset.fl] = ev.target.value; render(); return; }
    if (ev.target.dataset && ev.target.dataset.nota) { const k = ev.target.dataset.nota, v = ev.target.value.trim(); E.dados.notasMes = E.dados.notasMes || {}; if (v) E.dados.notasMes[k] = v; else delete E.dados.notasMes[k]; salvarEEnviar(); return; }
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
    if (ev.target.dataset && ev.target.dataset.tema) { const tm = temaAtual(); if (tm.t) { tm.t[ev.target.dataset.tema] = ev.target.value; salvarEEnviar(); aplicarTema(); render(); } return; }
    if (ev.target.id === 'selTema') { try { localStorage.setItem(CHAVE_TEMA, ev.target.value); } catch (e) { /* */ } aplicarTema(); render(); }
    if (ev.target.id === 'arqXlsm' && ev.target.files[0]) { const f = ev.target.files[0]; ev.target.value = ''; importarXlsm(f); }
    if (ev.target.id === 'arqJson' && ev.target.files[0]) { const f = ev.target.files[0]; restaurarBackup(f).finally(() => { ev.target.value = ''; }); }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') { if (timerEnvio && E.pendente) { clearTimeout(timerEnvio); timerEnvio = null; enviar(false); } return; }   // saindo do app: sobe já o que falta
    conferirDia();
    if (E.usuario) { ultimaChecagemNuvem = Date.now(); sinalEspera = false; if (E.pendente) enviar(false); else sincronizar(false); }   // falta subir: sobe (conferindo a nuvem antes)
    checarVersao();
  });
  // virada de dia (ou de mês) com o app aberto: sem isso, depois da meia-noite o app seguia com a data de ontem
  function conferirDia() {
    const v = Sincro.viradaDia(E.hoje, hojeISO(), E.mes);
    if (!v.mudou) return false;
    E.mes = v.mes; recalcular(); render();
    return true;
  }
  setInterval(conferirDia, 60e3);
  // outra aba deste navegador gravou os dados ou o estado da sincronização
  window.addEventListener('storage', (ev) => {
    if (ev.key === Sincro.CHAVE_SYNC) { lerSyncGuardado(); renderSync(); return; }
    if (ev.key !== CHAVE_LOCAL) return;
    if (algumDialogoAberto()) { E.outraAbaEspera = true; return; }   // carrega quando o diálogo fechar (ou antes de ele gravar)
    recarregarDeOutraAba();
  });
  document.addEventListener('close', () => { if (E.outraAbaEspera) setTimeout(() => { if (E.outraAbaEspera && !algumDialogoAberto()) recarregarDeOutraAba(); }, 0); depoisDeOcupado(); }, true);
  document.addEventListener('focusout', depoisDeOcupado, true);

  // ---------- versão do app (GitHub Pages guarda a página em cache: busca a publicada sem cache e recarrega por um endereço novo) ----------
  async function versaoPublicada() {
    const r = await fetch(location.pathname + '?checar=' + Date.now(), { cache: 'no-store' });
    const m = (await r.text()).match(/window\.VERSAO_APP = '([^']*)'/), v = m ? m[1] : '';
    const marca = Sincro.marcaDaPagina(r.headers);
    if (marca && v) try { localStorage.setItem(CHAVE_VERPUB, JSON.stringify({ marca, versao: v })); } catch (e) { /* */ }
    return v;
  }
  // Checagem automática leve: no máximo 1 a cada 30 min, e só um HEAD (sem baixar a página de 1,4 MB) quando o servidor
  // manda ETag/Last-Modified igual ao da última página baixada.
  const CHAVE_VERPUB = 'financas.versaoPublicada', INTERVALO_VERSAO = 30 * 60e3;
  let ultimaChecagem = 0;
  async function checarVersao() {
    if (!Sincro.podeChecar(Date.now(), ultimaChecagem, INTERVALO_VERSAO)) return;
    ultimaChecagem = Date.now();
    try {
      let conhecida = null; try { conhecida = JSON.parse(localStorage.getItem(CHAVE_VERPUB) || 'null'); } catch (e) { /* */ }
      let v = '';
      try {
        const h = await fetch(location.pathname + '?checar=' + Date.now(), { method: 'HEAD', cache: 'no-store' });
        const marca = h.ok ? Sincro.marcaDaPagina(h.headers) : '';
        if (!Sincro.precisaBaixarPagina(marca, conhecida)) v = conhecida.versao;
      } catch (e) { /* sem HEAD: baixa a página */ }
      if (!v) v = await versaoPublicada();
      E.versaoNova = v && v !== window.VERSAO_APP ? v : ''; if (E.versaoNova) render();
    } catch (e) { /* sem rede */ }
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
  lerSyncGuardado();
  // a régua do Ritmo muda a altura da coluna no computador: o gráfico se ajusta ao abrir e fechar
  Gaveta.iniciar((k) => { if (k === 'hj_rastro' && !ehCel() && E.aba === 'painel') seguro(desenharRitmo, null); });
  Bloqueio.iniciar({ render, esc, nuvem: () => ({ login: !!E.usuario, pendente: !!E.pendente }), sair: async () => { if (E.supa) await E.supa.auth.signOut(); } });
  { const a = (location.hash.match(/^#\/(\w+)/) || [])[1]; if (a && (TITULOS[a] || a === 'painel' || ANTIGAS[a])) E.aba = ANTIGAS[a] || a; }
  Uso.iniciar({ E, ehCel, mudou, dlg: document.getElementById('dlg') });   // v1.19 · telas e botões usados (src/uso.js)
  aplicarTema();
  recalcular();
  render();
  setTimeout(checarVersao, 3000);
  let tRes = null;
  Graf.dicaGlobal();
  window.addEventListener('resize', () => { clearTimeout(tRes); tRes = setTimeout(() => { if (E.aba === 'painel' && E.res) { if (mesesOrcamento() !== E.orcN || ehCel() !== E.celAnt) render(); else { desenharRitmo(); Explorar.depois(ctxVirada()); prepararSeletor(document); } } else seguro(desenharPatrimonio, null); }, 150); });
  window.addEventListener('scroll', () => { const p = document.getElementById('pop'); if (p && p.classList.contains('pop-dica')) fecharPop(); }, { passive: true });
  document.addEventListener('scroll', (ev) => { const el = ev.target; if (el && el.classList && el.classList.contains('seg-graf')) marcarRolagem(el); }, { passive: true, capture: true });
  iniciarSupa().then(render).catch((e) => console.error(e));
})();
