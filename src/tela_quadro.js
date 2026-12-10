// Quadro: bugs, melhorias e ideias do app/planilha. Anota rápido, move entre A fazer · Fazendo · Feito
// e "Copiar para o Claude" gera um texto pronto para colar no chat (o Claude não lê o Supabase).
// Dados em dados.quadro = { seq, itens: [{ id, t, nota, tipo, onde, pri, st, criado, feito, enviado }], cfg: { soNovos, verFeito } }.
// Contexto C do app.js: { E, esc, TITULOS, aviso, salvar, render, ehCel }.
(function (root) {
  'use strict';
  const GIF = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  const sv = (p, w) => `<svg viewBox="0 0 24 24" width="${w || 18}" height="${w || 18}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const IC = {
    bug: sv('<rect x="7" y="8" width="10" height="12" rx="5"/><path d="M9 8a3 3 0 0 1 6 0M12 12v8M3 13h4M17 13h4M4 7l3 2M20 7l-3 2M4 19l3-2M20 19l-3-2"/>'),
    melhoria: sv('<path d="M12 3l2.2 5.3L20 9l-4.4 3.8L17 19l-5-3-5 3 1.4-6.2L4 9l5.8-.7z"/>'),
    ideia: sv('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>'),
    flag: sv('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'),
    check: sv('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 16),
    copiar: sv('<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
    share: sv('<path d="M12 15V3M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>'),
    gear: sv('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
    mais: sv('<path d="M12 5v14M5 12h14"/>', 20),
    lixo: sv('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  };
  const TIPOS = [['bug', 'Bug'], ['melhoria', 'Melhoria'], ['ideia', 'Ideia']];
  const NOME_TIPO = { bug: 'Bug', melhoria: 'Melhoria', ideia: 'Ideia' };
  const COLS = [['fazer', 'A fazer'], ['fazendo', 'Fazendo'], ['feito', 'Feito']];
  const ORDEM_TIPO = { bug: 0, melhoria: 1, ideia: 2 };
  const EXTRA_ONDE = [['planilha', 'Planilha (Excel)'], ['geral', 'Geral / várias telas']];
  // telas que valem como "onde" (as de configuração e hubs ficam de fora, menos Configurações)
  const ONDE_APP = ['painel', 'lancamentos', 'plano', 'cartoes', 'caixinhas', 'virada', 'assin', 'planej', 'acertos', 'desejos', 'carteira', 'aporte', 'corr', 'saude', 'liberdade', 'mensal', 'calor', 'estrat', 'prev', 'cv', 'inicio', 'config'];
  const st = { col: 'fazer', filtro: '', f: { t: '', tipo: 'bug', onde: '', pri: false }, novo: null, saindo: null, ed: null };

  function Q(E) {
    const D = E.dados;
    if (!D.quadro || !Array.isArray(D.quadro.itens)) D.quadro = { seq: 0, itens: [], cfg: {} };
    if (!D.quadro.cfg) D.quadro.cfg = {};
    return D.quadro;
  }
  const hojeISO = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const dBR = (iso) => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '');
  function idade(iso) {
    if (!iso) return '';
    const dias = Math.round((new Date(hojeISO() + 'T12:00') - new Date(iso.slice(0, 10) + 'T12:00')) / 864e5);
    return dias <= 0 ? 'hoje' : dias === 1 ? 'ontem' : dias < 30 ? 'há ' + dias + ' d' : dBR(iso);
  }
  function nomeOnde(C, k) {
    if (!k) return '';
    const x = EXTRA_ONDE.find((e) => e[0] === k); if (x) return x[0] === 'planilha' ? 'Planilha' : 'Geral';
    return (C.TITULOS && C.TITULOS[k]) || k;
  }
  function ordenar(L, col) {
    if (col === 'feito') return L.slice().sort((a, b) => String(b.feito || '').localeCompare(String(a.feito || '')) || b.id - a.id);
    return L.slice().sort((a, b) => (b.pri ? 1 : 0) - (a.pri ? 1 : 0) || ORDEM_TIPO[a.tipo] - ORDEM_TIPO[b.tipo] || b.id - a.id);
  }
  function opcoesOnde(C, sel) {
    const o = (k, n) => `<option value="${k}"${k === sel ? ' selected' : ''}>${C.esc(n)}</option>`;
    return o('', 'Onde? (opcional)') + `<optgroup label="App">${ONDE_APP.filter((k) => C.TITULOS[k]).map((k) => o(k, C.TITULOS[k])).join('')}</optgroup><optgroup label="Outros">${EXTRA_ONDE.map(([k, n]) => o(k, n)).join('')}</optgroup>`;
  }

  // ---------- tela ----------
  function tela(C) {
    const E = C.E, esc = C.esc, q = Q(E), I = q.itens, f = st.f, cfg = q.cfg;
    const abertos = I.filter((x) => x.st !== 'feito'), naoEnv = abertos.filter((x) => !x.enviado);
    const nTipo = (t) => abertos.filter((x) => x.tipo === t).length;
    const vis = (x) => !st.filtro || x.tipo === st.filtro;
    const cols = COLS.filter(([k]) => k !== 'feito' || cfg.verFeito !== false);
    if (!cols.find(([k]) => k === st.col)) st.col = 'fazer';
    let h = `<div class="qd" id="qdRaiz">`;
    // cabeçalho: números + ações
    h += `<div class="qd-topo"><div class="qd-num"><b>${abertos.length}</b><span>${abertos.length === 1 ? 'aberto' : 'abertos'}</span></div>
      <div class="qd-mini">${TIPOS.map(([k, n]) => `<span class="qd-tg ${k}" data-tip="${n}s abertos">${IC[k]}${nTipo(k)}</span>`).join('')}${naoEnv.length && naoEnv.length < abertos.length ? `<span class="qd-tg novo" data-tip="Ainda não enviados ao Claude">${naoEnv.length} novo${naoEnv.length > 1 ? 's' : ''}</span>` : ''}</div>
      <div class="qd-acoes"><button class="btn pri qd-copiar" data-q="copiar"${abertos.length ? '' : ' disabled'}>${IC.copiar}<span>Copiar para o Claude</span></button>${typeof navigator !== 'undefined' && navigator.share ? `<button class="ic-bt" data-q="share" aria-label="Compartilhar" data-tip="Compartilhar (ex.: direto no app do Claude)"${abertos.length ? '' : ' disabled'}>${IC.share}</button>` : ''}<button class="ic-bt" data-q="cfg" aria-label="Opções do quadro" data-tip="Opções">${IC.gear}</button></div></div>`;
    // anotar
    h += `<div class="qd-novo"><div class="qd-linha"><input id="qdTexto" class="qd-in" placeholder="Anotar um bug, melhoria ou ideia…" value="${esc(f.t)}" autocomplete="off" enterkeyhint="done"><button class="qd-add" data-q="add" aria-label="Adicionar"${f.t.trim() ? '' : ' disabled'}>${IC.mais}</button></div>
      <div class="qd-opts"><div class="qd-seg">${TIPOS.map(([k, n]) => `<button class="${k}${f.tipo === k ? ' ativo' : ''}" data-q="tipo:${k}">${IC[k]}<span>${n}</span></button>`).join('')}</div>
      <select class="qd-sel" data-qsel="onde" aria-label="Onde">${opcoesOnde(C, f.onde)}</select>
      <button class="qd-flag${f.pri ? ' ativo' : ''}" data-q="pri" aria-pressed="${f.pri}" data-tip="Urgente: vai para o topo">${IC.flag}</button></div></div>`;
    // filtros + abas (abas só no celular)
    h += `<div class="qd-barra"><div class="seg-dir qd-abas">${cols.map(([k, n]) => `<button class="${st.col === k ? 'ativo' : ''}" data-q="col:${k}">${n} <i>${I.filter((x) => x.st === k && vis(x)).length}</i></button>`).join('')}</div>
      <div class="qd-filtro">${[['', 'Todos']].concat(TIPOS).map(([k, n]) => `<button class="${st.filtro === k ? 'ativo' : ''}" data-q="filtro:${k}">${k ? IC[k] : ''}${n}</button>`).join('')}</div></div>`;
    // colunas
    h += `<div class="qd-cols n${cols.length}">` + cols.map(([k, n]) => {
      const L = ordenar(I.filter((x) => x.st === k && vis(x)), k);
      return `<section class="qd-col${st.col === k ? ' atual' : ''}" data-col="${k}"><h2>${n}<i>${L.length}</i></h2><div class="qd-lista">${L.length ? L.map((x, i) => cartao(C, x, i)).join('') : `<div class="qd-vazio">${k === 'fazer' ? (I.length ? 'Nada aqui. Bom sinal.' : 'Anote o primeiro item acima.') : k === 'fazendo' ? 'Arraste ou toque num item para mover.' : 'O que for resolvido aparece aqui.'}</div>`}</div></section>`;
    }).join('') + '</div>';
    h += `<img class="pp-gancho" alt="" src="${GIF}" onload="TelaQuadro.depois()"></div>`;
    return h;
  }
  function cartao(C, x, i) {
    const esc = C.esc, feito = x.st === 'feito';
    const meta = [`<span class="qd-tp ${x.tipo}">${IC[x.tipo]}${NOME_TIPO[x.tipo]}</span>`];
    if (x.onde) meta.push(`<span class="qd-onde">${esc(nomeOnde(C, x.onde))}</span>`);
    meta.push(`<span class="qd-id">#${x.id}</span>`);
    meta.push(`<span class="qd-idade">${feito ? 'feito ' + idade(x.feito) : idade(x.criado)}</span>`);
    if (x.enviado && !feito) meta.push(`<span class="qd-env" data-tip="Enviado ao Claude em ${dBR(x.enviado)}">enviado</span>`);
    const cls = ['qd-card', x.tipo]; if (x.pri && !feito) cls.push('pri'); if (feito) cls.push('feito'); if (st.novo === x.id) cls.push('novo'); if (st.saindo === x.id) cls.push('saindo');
    return `<article class="${cls.join(' ')}" data-q="abrir:${x.id}" data-id="${x.id}" style="--i:${Math.min(i, 12)}" tabindex="0">
      <button class="qd-ok${feito ? ' on' : ''}" data-q="ok:${x.id}" aria-label="${feito ? 'Reabrir' : 'Marcar como feito'}" data-tip="${feito ? 'Reabrir' : 'Feito'}">${IC.check}</button>
      <div class="qd-corpo"><div class="qd-t">${x.pri && !feito ? `<span class="qd-pri">${IC.flag}</span>` : ''}${esc(x.t)}</div>${x.nota ? `<div class="qd-nota">${esc(x.nota)}</div>` : ''}<div class="qd-meta">${meta.join('')}</div></div></article>`;
  }

  // ---------- ações ----------
  let ctx = null;
  function acao(C, v) {
    ctx = C;
    const E = C.E, q = Q(E), p = v.split(':'), a = p[0];
    const it = (id) => q.itens.find((x) => x.id === +id);
    if (a === 'tipo') { st.f.tipo = p[1]; redesenhar(C, true); return true; }
    if (a === 'pri') { st.f.pri = !st.f.pri; redesenhar(C, true); return true; }
    if (a === 'col') { st.col = p[1]; redesenhar(C); return true; }
    if (a === 'filtro') { st.filtro = p[1] || ''; redesenhar(C); return true; }
    if (a === 'add') { adicionar(C); return true; }
    if (a === 'ok') {
      const x = it(p[1]); if (!x) return true;
      const ir = x.st === 'feito' ? 'fazer' : 'feito';
      st.saindo = x.id; redesenhar(C);
      setTimeout(() => { st.saindo = null; mover(C, x, ir); if (ir === 'feito') C.aviso('#' + x.id + ' concluído.'); }, 320);
      return true;
    }
    if (a === 'abrir') { editar(C, it(p[1])); return true; }
    if (a === 'copiar') { copiar(C); return true; }
    if (a === 'share') { compartilhar(C); return true; }
    if (a === 'cfg') { opcoes(C); return true; }
    return false;
  }
  function adicionar(C) {
    const q = Q(C.E), f = st.f, t = f.t.trim(); if (!t) return;
    q.seq = Math.max(q.seq || 0, ...q.itens.map((x) => x.id)) + 1;
    q.itens.push({ id: q.seq, t, nota: '', tipo: f.tipo, onde: f.onde, pri: !!f.pri, st: 'fazer', criado: new Date().toISOString(), feito: '', enviado: '' });
    st.novo = q.seq; st.f = { t: '', tipo: f.tipo, onde: f.onde, pri: false };
    if (C.ehCel()) st.col = 'fazer';
    C.salvar(); redesenhar(C); setTimeout(() => { st.novo = null; }, 900);
    const inp = document.getElementById('qdTexto'); if (inp && !C.ehCel()) inp.focus();
  }
  function mover(C, x, para) {
    if (!x || x.st === para) { redesenhar(C); return; }
    x.st = para; x.feito = para === 'feito' ? new Date().toISOString() : '';
    C.salvar(); redesenhar(C);
  }
  // redesenha só a tela do quadro (sem recalcular nada do app); campos de texto mantêm foco e cursor
  function redesenhar(C, manterFoco) {
    ctx = C;
    const r = document.getElementById('qdRaiz');
    if (!r) { C.render(); return; }
    const ativo = document.activeElement, id = ativo && ativo.id, pos = id === 'qdTexto' ? ativo.selectionStart : null;
    const tmp = document.createElement('div'); tmp.innerHTML = tela(C);
    r.replaceWith(tmp.firstElementChild); ligar();
    const n = document.getElementById('qdTexto');
    if (n && id === 'qdTexto') { n.focus(); if (pos != null) n.setSelectionRange(pos, pos); }
    else if (n && manterFoco && !C.ehCel()) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
  }

  // ---------- editar (folha de baixo) ----------
  function editar(C, x) {
    if (!x) return;
    const esc = C.esc, d = document.getElementById('dlg'); d.className = '';
    st.ed = { tipo: x.tipo, st: x.st, pri: !!x.pri };
    const segTipo = () => TIPOS.map(([k, n]) => `<button type="button" class="${k}${st.ed.tipo === k ? ' ativo' : ''}" data-qe="tipo:${k}">${IC[k]}<span>${n}</span></button>`).join('');
    const segSt = () => COLS.map(([k, n]) => `<button type="button" class="${st.ed.st === k ? 'ativo' : ''}" data-qe="st:${k}">${n}</button>`).join('');
    d.innerHTML = `<div class="form qd-ed"><h3>#${x.id} <span class="qd-ed-sub">${idade(x.criado)}${x.enviado ? ' · enviado ' + dBR(x.enviado) : ''}</span></h3>
      <label>O que é<textarea id="qeT" rows="2">${esc(x.t)}</textarea></label>
      <label>Detalhes (opcional)<textarea id="qeN" rows="3" placeholder="Como reproduzir, print mental, o que esperava…">${esc(x.nota || '')}</textarea></label>
      <div class="qd-seg qd-seg-l" id="qeTipo">${segTipo()}</div>
      <div class="lado"><label>Onde<select id="qeO">${opcoesOnde(C, x.onde || '')}</select></label><label>Urgente<button type="button" class="qd-flag big${st.ed.pri ? ' ativo' : ''}" id="qePri" aria-pressed="${st.ed.pri}">${IC.flag}<span>${st.ed.pri ? 'Sim' : 'Não'}</span></button></label></div>
      <div class="seg-dir qd-st" id="qeSt">${segSt()}</div>
      <div class="botoes"><button class="btn perigo" id="qeDel">${IC.lixo} Apagar</button><button class="btn" id="qeX">Cancelar</button><button class="btn pri" id="qeOk">Salvar</button></div></div>`;
    d.showModal();
    d.querySelector('#qeTipo').onclick = (ev) => { const b = ev.target.closest('[data-qe]'); if (!b) return; st.ed.tipo = b.dataset.qe.split(':')[1]; d.querySelector('#qeTipo').innerHTML = segTipo(); };
    d.querySelector('#qeSt').onclick = (ev) => { const b = ev.target.closest('[data-qe]'); if (!b) return; st.ed.st = b.dataset.qe.split(':')[1]; d.querySelector('#qeSt').innerHTML = segSt(); };
    d.querySelector('#qePri').onclick = (ev) => { st.ed.pri = !st.ed.pri; const b = ev.currentTarget; b.classList.toggle('ativo', st.ed.pri); b.setAttribute('aria-pressed', st.ed.pri); b.querySelector('span').textContent = st.ed.pri ? 'Sim' : 'Não'; };
    d.querySelector('#qeX').onclick = () => d.close();
    d.querySelector('#qeDel').onclick = () => { if (!confirm('Apagar o #' + x.id + '?')) return; const q = Q(C.E); q.itens = q.itens.filter((y) => y !== x); d.close(); C.salvar(); redesenhar(C); C.aviso('#' + x.id + ' apagado.'); };
    d.querySelector('#qeOk').onclick = () => {
      const t = d.querySelector('#qeT').value.trim(); if (!t) { d.querySelector('#qeT').focus(); return; }
      x.t = t; x.nota = d.querySelector('#qeN').value.trim(); x.tipo = st.ed.tipo; x.onde = d.querySelector('#qeO').value; x.pri = st.ed.pri;
      if (x.st !== st.ed.st) { x.st = st.ed.st; x.feito = x.st === 'feito' ? new Date().toISOString() : ''; }
      d.close(); C.salvar(); redesenhar(C);
    };
  }

  // ---------- opções (engrenagem) ----------
  function opcoes(C) {
    const q = Q(C.E), cfg = q.cfg, d = document.getElementById('dlg'); d.className = '';
    const nFeito = q.itens.filter((x) => x.st === 'feito').length;
    const lin = (id, t, s, on) => `<label class="qd-op"><span><b>${t}</b><small>${s}</small></span><input type="checkbox" id="${id}"${on ? ' checked' : ''}></label>`;
    d.innerHTML = `<div class="form"><h3>Opções do quadro</h3>
      ${lin('qoNovos', 'Copiar só os novos', 'Só o que ainda não foi enviado ao Claude', !!cfg.soNovos)}
      ${lin('qoFeito', 'Mostrar a coluna Feito', 'Os concluídos continuam guardados', cfg.verFeito !== false)}
      <div class="botoes"><button class="btn perigo" id="qoLimpar"${nFeito ? '' : ' disabled'}>${IC.lixo} Apagar ${nFeito} feito${nFeito === 1 ? '' : 's'}</button><button class="btn" id="qoMd">Baixar .md</button><button class="btn pri" id="qoOk">Pronto</button></div></div>`;
    d.showModal();
    d.querySelector('#qoOk').onclick = () => { cfg.soNovos = d.querySelector('#qoNovos').checked; cfg.verFeito = d.querySelector('#qoFeito').checked; d.close(); C.salvar(); redesenhar(C); };
    d.querySelector('#qoMd').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([texto(C, false).txt], { type: 'text/markdown' })); a.download = 'quadro-' + hojeISO() + '.md'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
    d.querySelector('#qoLimpar').onclick = () => { if (!confirm('Apagar os ' + nFeito + ' itens feitos? Não dá para desfazer.')) return; q.itens = q.itens.filter((x) => x.st !== 'feito'); d.close(); C.salvar(); redesenhar(C); };
  }

  // ---------- texto para o Claude ----------
  function texto(C, soNovos) {
    const q = Q(C.E), abertos = q.itens.filter((x) => x.st !== 'feito' && (!soNovos || !x.enviado));
    const agora = new Date(), dt = agora.toLocaleDateString('pt-BR') + ' ' + agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const ver = (typeof window !== 'undefined' && window.VERSAO_APP) || '';
    const linha = (x) => {
      const tags = [NOME_TIPO[x.tipo]]; if (x.onde) tags.push(nomeOnde(C, x.onde));
      let s = `- #${x.id} [${tags.join(' · ')}]${x.pri ? ' (URGENTE)' : ''} ${x.t}`;
      if (x.nota) s += '\n' + x.nota.split(/\r?\n/).map((l) => '  > ' + l).join('\n');
      return s;
    };
    let s = `Quadro do app de finanças — ${abertos.length} ${soNovos ? 'novo(s)' : 'aberto(s)'} · ${dt}${ver ? ' · versão ' + ver : ''}\n`;
    COLS.filter(([k]) => k !== 'feito').forEach(([k, n]) => {
      const L = ordenar(abertos.filter((x) => x.st === k), k); if (!L.length) return;
      s += `\n${n.toUpperCase()}\n` + L.map(linha).join('\n') + '\n';
    });
    const feitos = q.itens.filter((x) => x.st === 'feito' && x.feito && !x.avisado);
    if (!soNovos && feitos.length) s += `\nJÁ RESOLVIDOS (desde o último envio)\n` + ordenar(feitos, 'feito').map((x) => `- #${x.id} ${x.t}`).join('\n') + '\n';
    return { txt: s, itens: abertos, feitos };
  }
  function marcarEnviado(C, r) {
    const d = new Date().toISOString(); r.itens.forEach((x) => { x.enviado = d; }); r.feitos.forEach((x) => { x.avisado = d; }); C.salvar(); redesenhar(C);
  }
  async function copiar(C) {
    const r = texto(C, !!Q(C.E).cfg.soNovos);
    if (!r.itens.length) { C.aviso('Nada novo para enviar.'); return; }
    let ok = false;
    try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(r.txt); ok = true; } } catch (e) { ok = false; }
    if (!ok) { try { const ta = document.createElement('textarea'); ta.value = r.txt; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, r.txt.length); ok = document.execCommand('copy'); ta.remove(); } catch (e) { ok = false; } }
    if (ok) { marcarEnviado(C, r); C.aviso(r.itens.length + ' ite' + (r.itens.length > 1 ? 'ns copiados' : 'm copiado') + '. Cole no chat do Claude.'); return; }
    // último recurso: mostra o texto selecionado para copiar à mão
    const d = document.getElementById('dlg'); d.className = '';
    d.innerHTML = `<div class="form"><h3>Copie o texto</h3><textarea id="qcT" rows="12" readonly>${C.esc(r.txt)}</textarea><div class="botoes"><button class="btn pri" id="qcOk">Copiei</button></div></div>`;
    d.showModal(); const ta = d.querySelector('#qcT'); ta.focus(); ta.select();
    d.querySelector('#qcOk').onclick = () => { d.close(); marcarEnviado(C, r); };
  }
  async function compartilhar(C) {
    const r = texto(C, !!Q(C.E).cfg.soNovos);
    if (!r.itens.length) { C.aviso('Nada novo para enviar.'); return; }
    try { await navigator.share({ title: 'Quadro do app', text: r.txt }); marcarEnviado(C, r); } catch (e) { /* cancelou */ }
  }

  // ---------- eventos da tela (cliques, Enter, arrastar no computador) ----------
  function depois() {
    const r = document.getElementById('qdRaiz'); if (!r || r.dataset.ligado) return; r.dataset.ligado = '1';
    const C = () => ctx;
    // os cliques do quadro não sobem para o listener global do app
    r.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-q]'); if (!b || !r.contains(b)) return;
      ev.stopPropagation(); ev.preventDefault(); if (b.disabled) return;
      acao(C(), b.dataset.q);
    });
    r.addEventListener('input', (ev) => {
      if (ev.target.id === 'qdTexto') { st.f.t = ev.target.value; const a = r.querySelector('.qd-add'); if (a) a.disabled = !st.f.t.trim(); }
    });
    r.addEventListener('change', (ev) => { if (ev.target.dataset.qsel === 'onde') { st.f.onde = ev.target.value; ev.stopPropagation(); } });
    r.addEventListener('keydown', (ev) => {
      if (ev.target.id === 'qdTexto' && ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); st.f.t = ev.target.value; adicionar(C()); }
      else if (ev.key === 'Enter' && ev.target.classList.contains('qd-card')) { ev.preventDefault(); acao(C(), ev.target.dataset.q); }
    });
    // arrastar entre colunas (mouse)
    let arr = null;
    r.addEventListener('dragstart', (ev) => { const c = ev.target.closest && ev.target.closest('.qd-card'); if (!c) return; arr = +c.dataset.id; c.classList.add('arrastando'); ev.dataTransfer.effectAllowed = 'move'; try { ev.dataTransfer.setData('text/plain', String(arr)); } catch (e) { /* */ } });
    r.addEventListener('dragend', (ev) => { const c = ev.target.closest && ev.target.closest('.qd-card'); if (c) c.classList.remove('arrastando'); r.querySelectorAll('.qd-col.alvo').forEach((x) => x.classList.remove('alvo')); arr = null; });
    r.addEventListener('dragover', (ev) => { if (arr == null) return; const col = ev.target.closest('.qd-col'); if (!col) return; ev.preventDefault(); r.querySelectorAll('.qd-col.alvo').forEach((x) => { if (x !== col) x.classList.remove('alvo'); }); col.classList.add('alvo'); });
    r.addEventListener('drop', (ev) => {
      const col = ev.target.closest('.qd-col'); if (!col || arr == null) return; ev.preventDefault();
      const x = Q(C().E).itens.find((y) => y.id === arr); arr = null; mover(C(), x, col.dataset.col);
    });
  }
  // liga eventos (1 vez por nó) e o arraste dos cartões (só com mouse/computador)
  function ligar() {
    depois();
    if (!ctx || ctx.ehCel()) return;
    document.querySelectorAll('#qdRaiz .qd-card').forEach((c) => { c.draggable = true; });
  }

  const api = { tela: (C) => { ctx = C; return tela(C); }, acao, depois: ligar, texto, TIPOS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaQuadro = api;
})(typeof window !== 'undefined' ? window : globalThis);
