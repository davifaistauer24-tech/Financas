// Bloqueio do app neste aparelho: PIN (guardado só como hash PBKDF2) e, se o aparelho tiver, digital/rosto (WebAuthn local).
// É uma trava de tela: o PIN não vai para a nuvem e não substitui o e-mail e a senha do Supabase (a sessão continua salva no aparelho).
(function (root) {
  'use strict';
  const Gv = () => (typeof module !== 'undefined' && module.exports ? require('./gaveta.js') : root.Gaveta);
  // v1.18 · as chaves de verdade dos dados neste aparelho (a que estava aqui não existia: o "Esqueci o PIN" só tirava o PIN)
  const K = 'financas.bloqueio', CHAVES = ['financas.dados.v1', 'financas.backups', 'financas.uids.v1', 'financas.sync', 'financas.sync.dados', 'financas.uso'];
  const enc = new TextEncoder();
  const b64 = (u) => btoa(String.fromCharCode(...new Uint8Array(u))), deb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const rnd = (n) => crypto.getRandomValues(new Uint8Array(n));
  let bioDisp = false, ctx = { render() {}, esc: (s) => s, sair: async () => {} }, trancado = false, digitos = '', escondidoEm = 0, aviso = '', espera = 0;
  const ler = () => { try { return JSON.parse(localStorage.getItem(K) || 'null'); } catch (e) { return null; } };
  const gravar = (o) => { try { if (o) localStorage.setItem(K, JSON.stringify(o)); else localStorage.removeItem(K); } catch (e) { /* */ } };
  const ativo = () => { const o = ler(); return !!(o && o.hash); };
  async function hash(pin, salt) {
    const k = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
    return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 120000 }, k, 256));
  }
  async function definir(pin) { const salt = rnd(16), o = ler() || {}; gravar({ salt: b64(salt), hash: await hash(pin, salt), tamanho: pin.length, bio: o.bio || '', apos: o.apos === undefined ? 60 : o.apos, tent: 0 }); }
  async function confere(pin) { const o = ler(); return !!(o && o.hash && (await hash(pin, deb64(o.salt))) === o.hash); }
  const bioOk = async () => { try { return !!(window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())); } catch (e) { return false; } };
  async function bioRegistrar() {
    const c = await navigator.credentials.create({ publicKey: { challenge: rnd(32), rp: { name: 'Minhas finanças' }, user: { id: rnd(16), name: 'financas', displayName: 'Minhas finanças' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000 } });
    const o = ler(); o.bio = b64(c.rawId); gravar(o);
  }
  async function bioVerificar() {
    const o = ler(); if (!o || !o.bio) return false;
    try { await navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: 'public-key', id: deb64(o.bio) }], userVerification: 'required', timeout: 60000 } }); return true; } catch (e) { return false; }
  }

  // ---------- tela de bloqueio ----------
  function pintar() {
    let el = document.getElementById('bloqueio');
    if (!trancado) { if (el) el.remove(); document.documentElement.classList.remove('travado'); return; }
    document.documentElement.classList.add('travado');
    if (!el) { el = document.createElement('div'); el.id = 'bloqueio'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'App bloqueado'); document.body.appendChild(el); }
    const o = ler() || {}, n = o.tamanho || 4;
    el.innerHTML = `<div class="bl-c"><div class="bl-logo"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M4 16l5-5 4 4 7-8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></div><b>Minhas finanças</b>
      <div class="bl-pts${aviso ? ' erro' : ''}" id="blPts">${Array.from({ length: Math.max(n, digitos.length) }, (_, i) => `<i class="${i < digitos.length ? 'on' : ''}"></i>`).join('')}</div>
      <div class="bl-av" id="blAv">${aviso ? ctx.esc(aviso) : 'Digite o PIN'}</div>
      <div class="bl-teclas">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<button data-bl="d:${d}">${d}</button>`).join('')}${o.bio ? '<button data-bl="bio" aria-label="Usar digital ou rosto"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M12 11v3a8 8 0 0 1-1.5 4.6M8 15a4 4 0 0 0 .7 2.4M16 13a4 4 0 0 0-8 0M5 12a7 7 0 0 1 14 0c0 2.3-.4 4.2-1.2 5.8M3 18c.7-1.5 1-3.5 1-6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></button>' : '<span></span>'}<button data-bl="d:0">0</button><button data-bl="ap" aria-label="Apagar">⌫</button></div>
      <button class="bl-esq" data-bl="esq">Esqueci o PIN</button></div>`;
  }
  const trancar = () => { if (!ativo()) return; trancado = true; digitos = ''; aviso = ''; pintar(); const o = ler(); if (o && o.bio) setTimeout(tentarBio, 250); };
  const abrir = () => { trancado = false; digitos = ''; aviso = ''; pintar(); };
  async function tentarBio() { if (!trancado) return; if (await bioVerificar()) abrir(); }
  async function digitar(d) {
    if (Date.now() < espera) { aviso = 'Aguarde ' + Math.ceil((espera - Date.now()) / 1000) + ' s'; pintar(); return; }
    const o = ler(), n = (o && o.tamanho) || 4; if (digitos.length >= n) return;
    digitos += d; aviso = ''; pintar();
    if (digitos.length < n) return;
    if (await confere(digitos)) { o.tent = 0; gravar(o); abrir(); return; }
    o.tent = (o.tent || 0) + 1; gravar(o); digitos = ''; aviso = 'PIN errado'; if (o.tent >= 5) { espera = Date.now() + Math.min(300, 15 * (o.tent - 4)) * 1000; aviso = 'PIN errado · aguarde ' + Math.min(300, 15 * (o.tent - 4)) + ' s'; }
    pintar(); const p = document.getElementById('blPts'); if (p) { p.classList.add('treme'); }
  }
  async function esqueci() {
    // sem login ou com mudança que ainda não subiu, apagar perderia dados: aí só com o PIN
    const nv = ctx.nuvem ? ctx.nuvem() : { login: false, pendente: true };
    if (!nv.login || nv.pendente) {
      await root.Pergunta.aviso('Esqueci o PIN', nv.login ? 'Há mudanças neste aparelho que ainda não foram para a nuvem. Conecte à internet, espere sincronizar e tente de novo: apagar agora perderia essas mudanças.' : 'Este aparelho não está ligado à sua conta na nuvem, então os dados só existem aqui. Só o PIN abre o app sem perder tudo.');
      return;
    }
    if (!(await root.Pergunta.confirmar('Esqueci o PIN', 'Isto apaga os dados deste aparelho (eles continuam na nuvem) e pede e-mail e senha de novo.', 'Apagar e entrar de novo', 'Voltar', true))) return;
    try { await ctx.sair(); } catch (e) { /* */ }
    try { CHAVES.forEach((k) => localStorage.removeItem(k)); } catch (e) { /* */ } gravar(null); location.reload();
  }
  // ---------- cartão da Configuração ----------
  function cartao(C) {
    const o = ler(), bio = bioDisp, esc = C.esc;
    if (!o || !o.hash) return Gv().html('cf_pin', 'Bloqueio do app', 'desligado', `<p class="det">Peça um PIN para abrir o app neste aparelho${bio ? ' (e use digital ou rosto)' : ''}.</p>
      <div class="bl-form"><label>PIN (4 a 6 números)<input id="blPin1" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></label><label>Repita o PIN<input id="blPin2" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></label><button class="btn pri" data-bl="criar">Ativar PIN</button></div><p class="det" id="blMsg"></p>`);
    return Gv().html('cf_pin', 'Bloqueio do app', 'PIN ligado', `<div class="bl-lin"><span>PIN</span><b class="ok">ativo (${o.tamanho} números)</b></div>
      <div class="bl-lin"><span>Digital ou rosto</span>${bio ? `<button class="btn peq${o.bio ? ' pri' : ''}" data-bl="${o.bio ? 'biooff' : 'bioon'}">${o.bio ? 'Ligado' : 'Ligar'}</button>` : '<small>não disponível neste aparelho</small>'}</div>
      <div class="bl-lin"><span>Pedir de novo</span><select class="campo" data-bl-apos>${[[0, 'sempre ao voltar'], [60, 'após 1 min'], [300, 'após 5 min'], [900, 'após 15 min'], [3600, 'após 1 hora']].map(([v, t]) => `<option value="${v}"${(o.apos === undefined ? 60 : o.apos) === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="seg"><button class="btn" data-bl="trancar">Bloquear agora</button><button class="btn perigo" data-bl="remover">Remover PIN</button></div><p class="det" id="blMsg"></p>`);
  }
  async function acao(a) {
    const msg = (t) => { const m = document.getElementById('blMsg'); if (m) m.textContent = t; };
    if (a === 'criar') {
      const p1 = document.getElementById('blPin1').value, p2 = document.getElementById('blPin2').value;
      if (!/^\d{4,6}$/.test(p1)) return msg('Use de 4 a 6 números.'); if (p1 !== p2) return msg('Os dois PINs são diferentes.');
      if (!(window.crypto && crypto.subtle)) return msg('O PIN só funciona em página segura (https).');
      await definir(p1); ctx.render();
    } else if (a === 'bioon') { try { await bioRegistrar(); ctx.render(); } catch (e) { msg('Não consegui ligar (' + (e.name || 'erro') + ').'); } }
    else if (a === 'biooff') { const o = ler(); o.bio = ''; gravar(o); ctx.render(); }
    else if (a === 'trancar') trancar();
    else if (a === 'remover') { const p = await root.Pergunta.texto({ titulo: 'Remover o bloqueio', rotulo: 'PIN atual', tipo: 'password', inputmode: 'numeric', valor: '', ok: 'Remover' }); if (p && (await confere(p))) { gravar(null); ctx.render(); } else if (p) msg('PIN errado.'); }
  }
  function iniciar(c) {
    ctx = Object.assign(ctx, c);
    document.addEventListener('click', (ev) => {
      const t = ev.target.closest && ev.target.closest('[data-bl]'); if (!t) return; ev.preventDefault(); const a = t.dataset.bl;
      if (a.startsWith('d:')) digitar(a.slice(2)); else if (a === 'ap') { digitos = digitos.slice(0, -1); pintar(); } else if (a === 'bio') tentarBio(); else if (a === 'esq') esqueci(); else acao(a);
    });
    document.addEventListener('keydown', (ev) => { if (!trancado) return; if (/^\d$/.test(ev.key)) digitar(ev.key); else if (ev.key === 'Backspace') { digitos = digitos.slice(0, -1); pintar(); } });
    document.addEventListener('change', (ev) => { if (ev.target.dataset && ev.target.dataset.blApos !== undefined) { const o = ler(); if (o) { o.apos = +ev.target.value; gravar(o); } } });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { escondidoEm = Date.now(); return; }
      const o = ler(); if (o && o.hash && !trancado && escondidoEm && (Date.now() - escondidoEm) / 1000 >= (o.apos === undefined ? 60 : o.apos)) trancar();
    });
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* */ }   // pede ao navegador para não apagar os dados do app
    bioOk().then((v) => { bioDisp = v; if (v) ctx.render(); });
    trancar();
  }
  const api = { iniciar, ativo, cartao, trancar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Bloqueio = api;
})(typeof window !== 'undefined' ? window : globalThis);
