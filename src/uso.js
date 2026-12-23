// Uso do app: anota as telas, os botões e as janelas que você usa (neste aparelho e nos outros), para saber o que é muito usado,
// o que quase nunca é aberto, onde há voltas e onde você desiste. NUNCA anota valores, nomes, descrições nem o que é digitado:
// só entram os nomes fixos do código (lista VALOR abaixo); de qualquer outro botão fica só o tipo dele.
// O acumulado vive em financas.uso (neste navegador) e vai para dados.uso[aparelho] de carona quando o app grava outra coisa:
// não cria envio nem conflito de sincronização. Formato e consulta para o Claude: docs/uso.md.
(function (root) {
  'use strict';
  const CHAVE = 'financas.uso', SEMANAS = 8, MAX_ACOES = 60, MAX_CAMINHOS = 40, VOLTA_S = 8, PAUSA_S = 60, NOVA_ABERTURA_MS = 5 * 60e3;
  // botões cujo valor é um nome fixo do código: valor = quais primeiras partes podem levar a segunda ("aba:mc")
  const VALOR = { ir: [], abre: [], acao: [], novo: [], dir: [], lista: [], perx: [], rper: [], filtro: [], fprec: [], pmf: [], ctop: [], pacao: [], assord: [], rz: [], pvg: [], cog: [], ngd: [],
    exlimpa: [], temaacao: [], cot: [], ini: [], cv: [], ds: [], q: [], qe: [], sa: [], ap: [], pl: [], pv: [], pj: [], ctcfg: [],
    cx: ['sub', 'pp'], ac: ['aba'], an: ['calor', 'cart'], co: ['aba', 'modo'], lb: ['aba'], es: ['aba', 'vis'], vir: ['aba'], pa: ['ver'] };
  // atributos que são desenho ou dado, não ação
  const FORA = new Set(['tip', 'dica', 'mi', 'j', 'v', 'n', 'i', 'k', 'g', 'm', 'w', 'l', 'd', 'r', 'br', 'bv', 'bi-g', 'bi-o', 'bi-sel', 'moeda', 'moeda-zero', 'nm', 'nome', 'foto', 'id', 'aba', 'tela', 'nt', 'grp', 'lim', 'top', 'apk', 'falta', 'esp', 'cap', 'de', 'd0', 'm0', 'ch', 'gv']);
  const PALAVRA = /^[a-z][a-zA-Z_]{0,15}$/, ID_BOTAO = /^(bt|ng|qe|qo|qf|qc|ct|diag|lat)[A-Z][A-Za-z]{0,18}$|^fab$/;
  const CLICAVEL = 'button,a,summary,label,input,select,textarea,[role=button],[role=slider],.clicavel';

  // ---------- puro ----------
  const dois = (n) => String(n).padStart(2, '0');
  const diaDe = (d) => d.getFullYear() + '-' + dois(d.getMonth() + 1) + '-' + dois(d.getDate());
  const semanaDe = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)); return diaDe(x); };   // segunda-feira
  const ehObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  // nome do que foi tocado, sem nada seu dentro. at = lista [nome do data-…, valor]; id e classe só de botões
  function nomeAcao(at, id, classe) {
    for (const [k, v] of at) {
      if (!Object.prototype.hasOwnProperty.call(VALOR, k)) continue;
      const p = String(v || '').split(':'); if (!PALAVRA.test(p[0])) return k;
      return k + ':' + p[0] + (VALOR[k].includes(p[0]) && PALAVRA.test(p[1] || '') ? ':' + p[1] : '');
    }
    if (id && ID_BOTAO.test(id)) return id;
    const o = at.find(([k]) => !FORA.has(k) && /^[a-z][a-z-]{0,15}$/.test(k)); if (o) return o[0];
    const c = String(classe || '').split(/\s+/)[0]; return /^[a-z][a-z-]{1,15}$/.test(c) ? '.' + c : '';
  }
  // soma b em a (números somam, listas de dias se unem, listas de números somam posição a posição)
  function somar(a, b) {
    Object.keys(b || {}).forEach((k) => {
      const x = b[k];
      if (typeof x === 'number') a[k] = (typeof a[k] === 'number' ? a[k] : 0) + x;
      else if (Array.isArray(x)) a[k] = x.some((y) => typeof y === 'number') ? x.map((y, i) => y + ((a[k] || [])[i] || 0)) : [...new Set((a[k] || []).concat(x))].sort();
      else if (ehObj(x)) a[k] = somar(ehObj(a[k]) ? a[k] : {}, x);
      else a[k] = x;
    });
    return a;
  }
  function maiores(o, max) { const L = Object.entries(o || {}); return L.length <= max ? o : Object.fromEntries(L.sort((x, y) => y[1] - x[1]).slice(0, max)); }
  // guarda só as últimas semanas e as ações mais usadas de cada uma
  function podar(u) {
    const ks = Object.keys(u.semanas || {}).sort(); ks.slice(0, Math.max(0, ks.length - SEMANAS)).forEach((k) => { delete u.semanas[k]; });
    Object.values(u.semanas || {}).forEach((s) => { if (s.acoes) s.acoes = maiores(s.acoes, MAX_ACOES); if (s.caminhos) s.caminhos = maiores(s.caminhos, MAX_CAMINHOS); });
    return u;
  }
  const diasEntre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  // põe o uso deste aparelho nos dados; aparelho parado há 120 dias sai
  function porNosDados(dados, u, hoje) {
    if (!dados || !u || !u.id || !u.semanas || !Object.keys(u.semanas).length) return;
    const o = Object.assign({}, ehObj(dados.uso) ? dados.uso : {}); Object.keys(o).forEach((k) => { if (!o[k] || diasEntre(o[k].ate || '2000-01-01', hoje) > 120) delete o[k]; });
    o[u.id] = JSON.parse(JSON.stringify({ tipo: u.tipo, desde: u.desde, ate: u.ate, semanas: u.semanas })); dados.uso = o;
  }
  // junta todos os aparelhos num resumo. telas = as chaves das telas que existem no app
  function resumo(uso, hoje, telas) {
    const t = {}; let desde = ''; const ap = {};
    Object.values(uso || {}).forEach((a) => { if (!a || !a.semanas) return; if (!desde || a.desde < desde) desde = a.desde; ap[a.tipo] = (ap[a.tipo] || 0) + Object.values(a.semanas).reduce((q, s) => q + (s.aberturas || 0), 0); Object.values(a.semanas).forEach((s) => somar(t, s)); });
    const T = t.telas || {}, J = t.janelas || {}, nAc = Object.values(t.acoes || {}).reduce((q, n) => q + n, 0), dias = (t.dias || []).length, corridos = desde ? diasEntre(desde, hoje) + 1 : 0;
    return { desde, dias, corridos, aberturas: t.aberturas || 0, acoes: nAc, aparelhos: ap,
      // v1.23 · a tela que já estava aberta quando o registro ligou só tem o tempo, sem nenhuma abertura: não é "undefined"
      usadas: Object.entries(T).filter(([, x]) => x.n).sort((a, b) => b[1].n - a[1].n).map(([k, x]) => ({ k, n: x.n, seg: x.seg || 0, voltas: x.voltas || 0 })),
      nunca: (telas || []).filter((k) => !T[k]),
      desistencias: Object.entries(J).filter(([, x]) => x.desistiu).map(([k, x]) => ({ k, n: x.n, desistiu: x.desistiu })).sort((a, b) => b.desistiu - a.desistiu),
      // o que é muito usado aparece em 2 semanas; "quase nunca" só depois de um mês inteiro (há telas que são de uma vez por mês)
      bastaMuito: corridos >= 14 && dias >= 10 && nAc >= 100, bastaPouco: corridos >= 35 && dias >= 20 };
  }

  // ---------- navegador ----------
  let C = null, delta = {}, tGravar = null, tela = '', entrou = 0, ultimo = 0, agiu = false, telaAntes = '', fundo = 0, altura = 0, saiu = 0, ultAcao = '', ultAcaoEm = 0, repetida = 0, buscaEm = 0, jan = null, deVolta = false;
  const agora = () => Date.now(), ligado = () => !!(C && C.E.dados && !C.E.dados.usoDesligado);
  const ler = () => { try { const o = JSON.parse(localStorage.getItem(CHAVE) || 'null'); return ehObj(o) && o.id ? o : null; } catch (e) { return null; } };
  const mais = (grupo, k, n) => { if (!k) return; const g = delta[grupo] = delta[grupo] || {}; g[k] = (g[k] || 0) + (n || 1); marcar(); };
  const maisEm = (grupo, k, o) => { delta[grupo] = delta[grupo] || {}; delta[grupo][k] = somar(delta[grupo][k] || {}, o); marcar(); };
  function marcar() { if (!tGravar) tGravar = setTimeout(gravar, 4000); }
  function limpar() { delta = {}; clearTimeout(tGravar); tGravar = null; try { localStorage.removeItem(CHAVE); } catch (e) { /* */ } }
  function gravar() {
    clearTimeout(tGravar); tGravar = null;
    if (!ligado()) { delta = {}; return; }
    if (!Object.keys(delta).length) return;
    const d = new Date(), dia = diaDe(d), sem = semanaDe(d);
    const u = ler() || { id: 'a' + Math.random().toString(36).slice(2, 8), desde: dia, semanas: {} };
    u.tipo = C.ehCel() ? 'celular' : 'computador'; u.ate = dia; u.semanas = u.semanas || {};
    u.semanas[sem] = somar(u.semanas[sem] || {}, Object.assign({}, delta, { dias: [dia], versao: String(root.VERSAO_APP || '').split(' ')[0] }));
    delta = {};
    try { localStorage.setItem(CHAVE, JSON.stringify(podar(u))); } catch (e) { /* sem espaço: perde só este pedaço do uso */ }
  }
  // o tempo conta enquanto há uso: parado mais de 1 minuto, soma só 1 minuto
  function tempo() { const t = agora(); if (tela && ultimo && !document.hidden) { const s = Math.min(PAUSA_S, (t - ultimo) / 1000); if (s >= 1) { maisEm('telas', tela, { seg: Math.round(s) }); ultimo = t; } } else ultimo = t; }
  function medirFundo() {
    const f = document.querySelector('.folha-corpo'), h = f || document.documentElement, b = f ? f.scrollTop + f.clientHeight : (window.scrollY || 0) + window.innerHeight;
    fundo = Math.max(fundo, b); altura = h.scrollHeight || altura;
  }
  function fecharTela() { if (tela && altura) maisEm('telas', tela, { fundo: Math.round(Math.min(1, fundo / altura) * 100), fundoN: 1 }); fundo = 0; altura = 0; }
  // chamada no fim de cada render: só faz algo quando a tela mudou
  function naTela(aba) {
    if (!ligado() || !aba || aba === tela) return;
    const t = agora(); tempo(); fecharTela();
    if (tela) {
      mais('caminhos', tela + '>' + aba);
      if (aba === telaAntes && !deVolta && !agiu && (t - entrou) / 1000 < VOLTA_S) maisEm('telas', tela, { voltas: 1 });   // abriu, não fez nada e voltou
    }
    deVolta = aba === telaAntes; telaAntes = tela; tela = aba; entrou = ultimo = t; agiu = false;
    maisEm('telas', aba, { n: 1 });
    setTimeout(() => { if (tela === aba) medirFundo(); }, 600);
  }
  const lugar = () => (jan ? 'janela ' + jan.k : tela);
  const atributos = (el) => [...el.attributes].filter((a) => a.name.startsWith('data-')).map((a) => [a.name.slice(5), a.value]);
  // PIN e a pergunta por cima não entram (o teclado do PIN tem os dígitos no botão)
  const proibido = (el) => !!el.closest('#bloqueio,[data-bl],#dlgPerg,[data-uso]');
  function aoTocar(ev) {
    const alvo = ev.target; if (!ligado() || !alvo || !alvo.closest || proibido(alvo)) return;
    tempo();
    let el = alvo, nome = '';
    for (let i = 0; el && el !== document.body && i < 9; i++, el = el.parentElement) {
      const at = atributos(el), bot = el.matches(CLICAVEL);
      if (el.id === 'app' || el.id === 'dlg') break;
      if (bot || at.some(([k]) => !FORA.has(k))) { nome = nomeAcao(at, bot ? el.id : '', bot ? el.className : ''); if (nome || bot) break; }
    }
    if (!nome) { if (!alvo.closest(CLICAVEL + ',svg,canvas,form') && !jan) mais('vazio', tela); return; }   // toque em lugar que não faz nada
    const t = agora(); repetida = nome === ultAcao && t - ultAcaoEm < 1500 ? repetida + 1 : 1; ultAcao = nome; ultAcaoEm = t;
    if (repetida === 4) mais('insistiu', lugar() + '|' + nome);
    if (!/^(ir:|voltar$)/.test(nome)) agiu = true;
    mais('acoes', lugar() + '|' + nome);
  }
  function aoMudarCampo(ev) {
    const el = ev.target; if (!ligado() || !el || !el.closest || proibido(el) || el.closest('#dlg')) return;
    const at = atributos(el).find(([k]) => !FORA.has(k) && /^[a-z]{1,12}$/.test(k)); if (at) { agiu = true; mais('acoes', lugar() + '|campo:' + at[0]); }
  }
  // ---------- janelas (Novo gasto, Editar…): abriu, salvou ou fechou sem salvar ----------
  function abriuJanela(d) {
    fechouJanela(); if (!ligado()) return;
    const f = d.querySelector('form'), k = (f && /^fm[A-Z][A-Za-z]{1,14}$/.test(f.id) && f.id) || (agora() - ultAcaoEm < 2000 && ultAcao) || 'outra';
    jan = { k, t: agora(), salvou: 0, mexeu: false, campos: !!d.querySelector('input:not([type=hidden]),select,textarea') };
  }
  function fechouJanela() {
    if (!jan) return; const j = jan, o = { n: 1 }; jan = null; agiu = true;
    if (j.salvou) { o.salvou = j.salvou; o.segSalvar = Math.min(600, Math.round((agora() - j.t) / 1000)); } else if (j.campos) { o.desistiu = 1; if (j.mexeu) o.desistiuDepoisDeMexer = 1; }
    if (ligado()) maisEm('janelas', j.k, o);
  }
  // o app vai gravar os dados: o uso vai junto. seu = mudança sua (não automática)
  function aoGravar(dados, seu) {
    try {
      if (seu && jan) jan.salvou++;
      if (!dados) return; if (dados.usoDesligado) { if (dados.uso) delete dados.uso; limpar(); return; }
      gravar(); porNosDados(dados, ler(), diaDe(new Date()));
    } catch (e) { console.error(e); }
  }
  function abertura() { const d = new Date(), h = [0, 0, 0, 0]; h[Math.floor(d.getHours() / 6)] = 1; somar(delta, { aberturas: 1, horas: h }); marcar(); }
  // ctx = { E, ehCel, mudou, dlg, telas }
  function iniciar(ctx) {
    C = ctx; if (ligado()) abertura(); else if (C.E.dados && C.E.dados.usoDesligado) limpar();
    const d = C.dlg;
    if (d) { const sm = d.showModal.bind(d); d.showModal = () => { const ja = d.open; sm(); if (!ja) abriuJanela(d); }; d.addEventListener('close', () => { if (!d.open) fechouJanela(); });
      d.addEventListener('input', () => { if (jan) jan.mexeu = true; }); d.addEventListener('keydown', (ev) => { if (jan && ev.key && ev.key.length === 1) jan.mexeu = true; }); }
    document.addEventListener('click', aoTocar, true);
    document.addEventListener('change', aoMudarCampo, true);
    document.addEventListener('focusin', (ev) => { if (ev.target && ev.target.id === 'busca' && ligado()) { const t = agora(); if (t - buscaEm > 30e3) { agiu = true; mais('acoes', tela + '|busca'); } buscaEm = t; } });
    document.addEventListener('scroll', () => { if (tela) medirFundo(); }, { passive: true, capture: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { saiu = agora(); if (tela && ultimo) maisEm('telas', tela, { seg: Math.round(Math.min(PAUSA_S, (saiu - ultimo) / 1000)) }); gravar(); return; }
      ultimo = agora(); if (saiu && agora() - saiu > NOVA_ABERTURA_MS && ligado()) abertura();
    });
    window.addEventListener('pagehide', gravar);
    document.addEventListener('click', (ev) => {
      const b = ev.target.closest && ev.target.closest('[data-uso]'); if (!b || !C.E.dados) return; ev.preventDefault();
      if (b.dataset.uso === 'ligar') delete C.E.dados.usoDesligado; else { C.E.dados.usoDesligado = true; delete C.E.dados.uso; limpar(); }
      C.mudou();
    });
  }
  // ---------- Configurações ----------
  const JANELAS = { fmNovo: 'Novo gasto', fmGasto: 'Editar gasto', fmRenda: 'Renda', fmAss: 'Assinatura', fmPlan: 'Gasto programado', fmPar: 'Parcelas' };
  function cartao(E, esc, titulos) {
    if (!E.dados) return '';
    const cab = (s, corpo) => root.Gaveta.html('cf_uso', 'Uso do app', s, `<p>O app anota as telas e os botões usados em cada aparelho, para o Claude sugerir melhorias. Valores, nomes e o que é digitado nunca são anotados.</p>` + corpo);
    if (E.dados.usoDesligado) return cab('desligado', '<div class="seg"><button class="btn" data-uso="ligar">Ligar</button></div>');
    const X = { uso: E.dados.uso }; gravar(); porNosDados(X, ler(), E.hoje);   // com o que este aparelho anotou e ainda não foi junto
    const R = resumo(X.uso, E.hoje, Object.keys(titulos)), nm = (k) => esc(titulos[k] || k), vezes = (n) => n + (n === 1 ? ' vez' : ' vezes');
    const lin = (t, v) => (v ? `<p><b>${t}:</b> ${v}</p>` : '');
    const des = R.desistencias.filter((x) => JANELAS[x.k]).slice(0, 3);
    return cab(R.dias ? R.dias + (R.dias === 1 ? ' dia de uso anotado' : ' dias de uso anotados') : 'começando a anotar',
      lin('Mais abertas', R.usadas.slice(0, 5).map((x) => nm(x.k) + ' (' + x.n + ')').join(', '))
      + (R.bastaPouco ? lin('Ainda não abertas', R.nunca.map(nm).join(', ')) : '')
      + lin('Fechadas sem salvar', des.map((x) => JANELAS[x.k] + ' (' + x.desistiu + ' de ' + vezes(x.n) + ')').join(', '))
      + '<div class="seg"><button class="btn" data-uso="desligar">Desligar e apagar</button></div>');
  }
  const api = { CHAVE, nomeAcao, somar, podar, porNosDados, resumo, semanaDe, iniciar, naTela, aoGravar, cartao };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Uso = api;
})(typeof window !== 'undefined' ? window : globalThis);
