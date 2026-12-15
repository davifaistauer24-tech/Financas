// v0.79 · Microinterações do app, ligadas depois de cada render (MicroApp.liga(raiz, C)).
// Cada peça procura o seu marcador data-mi no HTML que as telas já desenham, então sem JS (ou nos testes) a tela fica como está.
// Toque e mouse: arrastar funciona com os dois (pointer events); no computador o passar do mouse faz a prévia; teclado usa as setas.
// Com "reduzir movimento" as molas pulam direto para o fim (Micro.calmo) e o CSS desliga tremidas e brilhos.
(function (root) {
  'use strict';
  const M = () => root.Micro;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }), nf2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const brl = (v) => (v < -0.5 ? '−' : '') + 'R$ ' + nf0.format(Math.abs(Math.round(v)));
  const brl2 = (v) => (v < -0.005 ? '−' : '') + 'R$ ' + nf2.format(Math.abs(v));
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const json = (el, k) => { try { return JSON.parse(el.dataset[k] || 'null'); } catch (e) { return null; } };
  const mouse = (e) => e && e.pointerType === 'mouse';
  // liga uma vez por elemento (o render troca o HTML; elementos novos ligam de novo)
  const uma = (el, k) => { if (el['_mi' + k]) return false; el['_mi' + k] = true; return true; };
  // espera o elemento aparecer na tela para animar a entrada (sem IntersectionObserver, anima na hora)
  function quandoVisivel(el, f) {
    if (typeof IntersectionObserver === 'undefined') { f(); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); f(); } }, { rootMargin: '40px' });
    io.observe(el);
  }

  // ---------- 1. barra de orçamento que transborda (limites por grupo e linhas do orçamento) ----------
  // HTML: <div class="ob-t" data-mi="ob" data-g="gasto" data-l="limite" data-d="dias que faltam"><i class="ob-f"></i><i class="ob-g"></i><u class="ob-80"></u><u class="ob-lim"></u><i class="ob-x"></i></div>
  const ESC = 1.25;
  function barraOb(el) {
    if (!uma(el, 'ob')) return;
    const g = +el.dataset.g || 0, L = +el.dataset.l || 0, dias = Math.max(1, +el.dataset.d || 1); if (!(L > 0)) return;
    const f = $('.ob-f', el), gh = $('.ob-g', el), x = $('.ob-x', el), cap = el.dataset.cap ? $(el.dataset.cap, el.parentElement) : null, capOrig = cap ? cap.innerHTML : '';
    const pinta = (y) => {
      const p = y / L, dentro = Math.min(p, 1), fora = Math.max(0, p - 1);
      f.style.width = (dentro / ESC * 100).toFixed(2) + '%'; x.style.width = (Math.min(fora, ESC - 1) / ESC * 100).toFixed(2) + '%';
      el.classList.toggle('ob-av', p >= 0.8 && p <= 1); el.classList.toggle('ob-ru', p > 1);
    };
    const m = new (M().Mola)(0, { k: 120, c: 11, eps: 0.2, on: pinta });
    const sq = new (M().Mola)(0, { k: 260, c: 9, eps: 0.0008, on: (s) => { el.style.transform = s ? `scale(${1 + s * 0.4},${1 - s * 1.2})` : ''; } });
    pinta(M().calmo() ? g : 0);
    quandoVisivel(el, () => { m.para(g, 0); if (g > L) setTimeout(() => { sq.chute(1.4); el.classList.add('treme'); }, M().calmo() ? 0 : 520); else if (g >= L * 0.8) setTimeout(() => sq.chute(0.7), 520); });
    if (!cap) return;
    // prévia: arrastar (ou passar o mouse) diz quanto sobra por dia gastando mais
    const previa = (alvo) => {
      const mais = Math.max(0, alvo - g), s = L - g - mais;
      gh.style.left = (Math.min(g / L, ESC) / ESC * 100).toFixed(2) + '%'; gh.style.width = (Math.min(mais / L, ESC) / ESC * 100).toFixed(2) + '%'; gh.style.opacity = 1;
      cap.innerHTML = mais < 0.5 ? capOrig : `Gastando mais <b>${brl(mais)}</b>: ${s >= 0 ? 'sobram ' + brl2(s / dias) + ' por dia' : '<b class="ruim">passa ' + brl(-s) + ' do limite</b>'}`;
      el.setAttribute('aria-valuenow', Math.round(alvo));
    };
    const volta = () => { gh.style.opacity = 0; cap.innerHTML = capOrig; el._k = g; };
    const daPos = (p) => clamp(p.x / p.w, 0, 1) * ESC * L;
    el._k = g;
    M().arrasta(el, { down: (p) => previa(daPos(p)), move: (p) => previa(daPos(p)), up: volta });
    el.addEventListener('pointermove', (e) => { if (mouse(e) && !e.buttons) { const r = el.getBoundingClientRect(); previa(daPos({ x: e.clientX - r.left, w: r.width })); } });
    el.addEventListener('pointerleave', (e) => { if (mouse(e)) volta(); });
    el.addEventListener('keydown', (e) => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; e.preventDefault(); el._k = clamp(el._k + (e.key === 'ArrowRight' ? 1 : -1) * L * 0.05, g, ESC * L); previa(el._k); });
    el.addEventListener('blur', volta);
  }

  // ---------- 2. moeda que cai na caixinha (Guardar mais / Guardar) ----------
  function moedaCx(raiz, E) {
    const q = E.microCx; if (!q) return; E.microCx = null;
    const det = $('.cx-det', raiz); if (!det) return;
    const bar = $('[data-mi="cxm"]', det), alvoEl = bar || $('.cx-k b', det), bt = $('.cx-acoes .btn:nth-child(2)', det) || $('.cx-acoes', det); if (!alvoEl || !bt) return;
    const fim = () => {
      M().buzz(10);
      if (bar) {
        const de = +bar.dataset.de, ate = +bar.dataset.v, meta = +bar.dataset.meta, fill = $('i', bar), anel = $('.cx-anel', bar);
        const pc = (v) => clamp(v / meta, 0, 1) * 100;
        new (M().Mola)(de, { k: 90, c: 10, eps: 0.5, on: (y) => { fill.style.width = pc(y).toFixed(2) + '%'; } }).por(q.antes).para(ate, 900);
        if (anel) { anel.style.left = pc(ate) + '%'; anel.classList.remove('vai'); void anel.offsetWidth; anel.classList.add('vai'); }
        if (q.antes < meta && ate >= meta) { M().buzz([30, 50, 30]); const r = det.getBoundingClientRect(), b = bar.getBoundingClientRect(); M().confete(det, b.left - r.left + b.width * pc(ate) / 100, b.top - r.top); }
      } else { alvoEl.classList.remove('pulo'); void alvoEl.offsetWidth; alvoEl.classList.add('pulo'); }
    };
    if (bar) { const fill = $('i', bar); fill.style.width = clamp(q.antes / (+bar.dataset.meta || 1), 0, 1) * 100 + '%'; }
    if (M().calmo()) { fim(); return; }
    det.style.position = det.style.position || 'relative';
    const moeda = document.createElement('i'); moeda.className = 'mi-moeda'; moeda.setAttribute('aria-hidden', 'true'); moeda.textContent = 'R$'; det.appendChild(moeda);
    const P = det.getBoundingClientRect(), B = bt.getBoundingClientRect(), T = alvoEl.getBoundingClientRect();
    const x0 = B.left - P.left + B.width / 2, y0 = B.top - P.top, x1 = T.left - P.left + (bar ? T.width * clamp(q.antes / (+bar.dataset.meta || 1), 0, 1) : T.width / 2), y1 = T.top - P.top + T.height / 2;
    const dur = 0.62, gv = 1500, vx = (x1 - x0) / dur, vy = (y1 - y0 - 0.5 * gv * dur * dur) / dur; let t = 0;
    M().anima((dt) => { t += dt; const k = Math.min(t, dur); moeda.style.transform = `translate(${x0 + vx * k - 14}px,${y0 + vy * k + 0.5 * gv * k * k - 14}px) rotate(${k * 720}deg) scaleX(${Math.cos(k * 18)})`; if (t >= dur) { moeda.remove(); fim(); return true; } return false; });
  }

  // ---------- 3. assinatura que vira o cartão ----------
  function assinatura(el, C) {
    if (!uma(el, 'as')) return;
    let lado = 0, trocou = false;
    const vira = new (M().Mola)(0, { k: 120, c: 13, eps: 0.3, on: (a) => {
      const costas = a > 90; if (costas !== trocou) { trocou = costas; el.classList.toggle('virado', costas); el.setAttribute('aria-pressed', costas ? 'true' : 'false'); }
      el.style.transform = a > 0.5 && a < 179.5 ? `perspective(900px) rotateY(${costas ? a - 180 : a}deg)` : '';
    } });
    const virar = () => { lado = 1 - lado; vira.para(lado * 180, vira.v + (lado ? 400 : -400)); M().buzz(4); };
    el.addEventListener('click', (e) => { if (e.target.closest('[data-ass]')) return; virar(); });
    el.addEventListener('keydown', (e) => { if (e.target !== el) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); virar(); } });
  }

  // ---------- 4. aporte que encaixa na meta (prévia por classe, com a mesma regra do Calcular) ----------
  // data-j = { tot, cl: [[nome, meta, atual(R$), cor]], ap (aporte inicial), max }
  function aporte(el) {
    if (!uma(el, 'ap')) return;
    const J = json(el, 'j'); if (!J || !J.cl || !J.cl.length) return;
    const MAXA = J.max, CL = J.cl, inp = document.querySelector('[data-apin="aporte"]');
    const sl = $('.ap-s', el), L = $('.ap-l', el), cap = $('.ap-cap', el), v = $('.ap-v', el);
    const maxPct = Math.max(...CL.map((c) => Math.max(c[1], c[2] / (J.tot || 1)))) * 1.25 || 0.5;
    L.innerHTML = CL.map(([n, , , c]) => `<div class="ap-i" style="--c:${c}"><div class="ap-lt"><span>${n}</span><span class="ap-n"></span></div><div class="ap-tr"><i class="ap-a"></i><i class="ap-b"></i><u class="ap-m">${root.IconesSvg ? root.IconesSvg.svg('ok', 'ic', 2.2) : ''}</u></div></div>`).join('');
    const it = $$('.ap-i', L), ok = CL.map(() => false), odo = M().Odo(v);
    const mk = it.map((e) => new (M().Mola)(1, { k: 300, c: 12, eps: 0.002, on: (s) => { $('.ap-m', e).style.transform = `translateX(-50%) scale(${s})`; } }));
    // mesma conta do Aporte.calcular por classe: enche o que falta para a meta; se sobrar, divide pela meta
    const calc = (a) => {
      const T = J.tot + a, def = CL.map((c) => Math.max(0, c[1] * T - c[2])), sd = def.reduce((s, x) => s + x, 0), sm = CL.reduce((s, c) => s + c[1], 0) || 1;
      return CL.map((c, i) => { const add = sd >= a && sd > 0 ? a * def[i] / sd : def[i] + (a - sd) * c[1] / sm; return { add, novo: T > 0 ? (c[2] + add) / T : 0, ant: J.tot > 0 ? c[2] / J.tot : 0, meta: c[1] }; });
    };
    const pc = (x) => (x * 100).toFixed(1).replace('.', ',') + '%';
    function desenha(a, gesto) {
      odo.set(brl(a)); $('.ap-p', el).style.width = a / MAXA * 100 + '%'; $('.ap-k', el).style.left = a / MAXA * 100 + '%';
      sl.setAttribute('aria-valuenow', Math.round(a)); sl.setAttribute('aria-valuetext', brl(a));
      calc(a).forEach((x, i) => {
        const e = it[i], base = Math.min(x.ant, x.novo);
        $('.ap-a', e).style.width = base / maxPct * 100 + '%'; $('.ap-b', e).style.left = base / maxPct * 100 + '%'; $('.ap-b', e).style.width = Math.max(0, x.novo - base) / maxPct * 100 + '%';
        $('.ap-m', e).style.left = x.meta / maxPct * 100 + '%';
        $('.ap-n', e).textContent = (x.add >= 1 ? '+' + brl(x.add) + ' · ' : '') + pc(x.novo) + ' (meta ' + pc(x.meta) + ')';
        const chegou = x.novo >= x.meta - 0.002;
        if (chegou && !ok[i] && gesto) { M().buzz(9); mk[i].por(0.4).para(1, 14); }
        e.classList.toggle('ok', chegou); ok[i] = chegou;
      });
      const nOk = ok.filter(Boolean).length; cap.innerHTML = `<b>${nOk} de ${CL.length}</b> classes na meta com esse aporte`;
    }
    let a = clamp(J.ap || 0, 0, MAXA);
    desenha(a, false);
    const de = (p) => Math.round(clamp(p.x / p.w, 0, 1) * MAXA / 50) * 50;
    const usa = (x) => { a = x; desenha(a, true); if (inp) { inp.value = a > 0 ? nf2.format(a) : ''; inp.dispatchEvent(new Event('change', { bubbles: true })); } };
    M().arrasta(sl, { down: (p) => usa(de(p)), move: (p) => usa(de(p)) });
    sl.addEventListener('keydown', (e) => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; e.preventDefault(); usa(clamp(a + (e.key === 'ArrowRight' ? 50 : -50), 0, MAXA)); });
    if (inp) inp.addEventListener('input', (e) => { if (!e.isTrusted) return; const x = root.Motor ? root.Motor.lerValor(inp.value) : parseFloat(inp.value); if (isFinite(x)) { a = clamp(x, 0, MAXA); desenha(a, true); } });
  }

  // ---------- 5. segurar para comprar (Desejos) ----------
  // HTML: <button class="ds-seg" data-mi="de" data-i="índice" data-falta="dias" data-esp="dias de espera"><svg class="de-r">…</svg><span>Segure para comprar</span></button>
  function desejo(b, C) {
    if (!uma(b, 'de')) return;
    const anel = $('.de-r rect', b), txt = $('span', b), card = b.closest('.ds-c'), cap = card ? $('.ds-seg-cap', card) : null, falta = +b.dataset.falta || 0, idx = b.dataset.i, T = 1300;
    const orig = txt.textContent;
    let t0 = 0, seg = false, avisou = false;
    const sh = new (M().Mola)(0, { k: 520, c: 10, eps: 0.05, on: (x) => { b.style.transform = x ? `translateX(${x}px)` : ''; } });
    const anelP = new (M().Mola)(0, { k: 140, c: 20, eps: 0.2, on: (x) => { anel.style.strokeDashoffset = 100 - x; } });
    const diz = (h) => { if (cap) cap.innerHTML = h; };
    const compra = () => { M().buzz(25); b.classList.add('ok'); txt.textContent = 'Comprado'; const r = card.getBoundingClientRect(), bb = b.getBoundingClientRect(); M().confete(card, bb.left - r.left + bb.width / 2, bb.top - r.top, 40); setTimeout(() => root.TelaDesejos.acao(C, 'dec:' + idx + ':Comprado'), M().calmo() ? 0 : 650); };
    const fim = () => {
      if (falta > 0 && !avisou) { avisou = true; M().buzz([15, 40, 15]); sh.chute(-1400); anelP.para(0); txt.textContent = 'Segure de novo para comprar mesmo assim'; diz(`<b class="ruim">Ainda faltam ${falta} dia${falta > 1 ? 's' : ''} de espera.</b> Esperando, você decide com a cabeça fria.`); return; }
      compra();
    };
    const passo = () => { if (!seg) return true; const k = Math.min(1, (performance.now() - t0) / T); anelP.por(k * 100); if (k >= 1) { seg = false; fim(); return true; } return false; };
    const comeca = () => { if (b.classList.contains('ok')) return; seg = true; t0 = performance.now(); diz('Segurando...'); if (M().calmo()) setTimeout(() => { if (seg) { seg = false; fim(); } }, T); else M().anima(passo); };
    const solta = () => { if (!seg) return; seg = false; anelP.para(0); diz(avisou ? `Ainda faltam ${falta} dias. Segure até a borda fechar para comprar mesmo assim.` : 'Soltou antes. Segure até a borda fechar.'); };
    b.addEventListener('pointerdown', (e) => { if (e.button > 0) return; e.preventDefault(); comeca(); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, solta));
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    b.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !seg && !e.repeat) { e.preventDefault(); comeca(); } });
    b.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') solta(); });
    txt.textContent = orig;
  }

  // ---------- 6. dias do mês no topo do Hoje ----------
  // data-j = { h: dia de hoje, m: 'dez', d: [[rotulo, valor, folga, futuro]] } (um por dia)
  function diasHoje(box, C) {
    if (!uma(box, 'hj')) return;
    const J = json(box, 'j'); if (!J || !J.d || !J.d.length) return;
    const card = box.closest('.hero, .kpi-dia'); if (!card) return;
    const hero = card.classList.contains('hero'), N = J.d.length, pts = $$('i', box);
    const rot = hero ? $('.hero-rot span', card) : $('.rot', card), rotTxt = rot ? rot.firstChild.textContent : '';
    const intEl = hero ? $('.hero-val .int', card) : null, cent = hero ? $('.hero-val .cent', card) : null, por = hero ? $('.hero-val .por', card) : null, val = hero ? null : $('.val', card);
    const fo = $('.hero-folga', card), lbl = document.createElement('div'); lbl.className = 'mi-dia'; lbl.setAttribute('aria-live', 'polite'); box.after(lbl);
    const orig = { int: intEl ? intEl.textContent : '', cent: cent ? cent.textContent : '', por: por ? por.textContent : '', val: val ? val.innerHTML : '', fo: fo ? fo.outerHTML : '' };
    let odo = null, dAt = J.h, ativo = false;
    const molas = pts.map((p) => new (M().Mola)(0, { k: 260, c: 16, eps: 0.004, on: (s) => { p.style.transform = s > 0.002 ? `scaleY(${1 + s * (hero ? 1.6 : 2.2)})` : ''; } }));
    const folgaHtml = (f, d) => { const na = Math.abs(f) < 0.5, ruim = f < -0.5; return `<div class="hero-folga${ruim ? ' acima' : ''}${hero ? '' : ' peq'}"><span>${na ? 'Na linha no dia ' + d : ruim ? 'Acima da linha no dia ' + d : 'Folga no dia ' + d}</span>${na ? '' : `<b>${brl(Math.abs(f))}</b>`}</div>`; };
    const troca = (h) => { const f2 = $('.hero-folga', card); if (f2) f2.outerHTML = h; };
    const mostra = (d) => {
      const [r, v, f, fut] = J.d[d - 1], a = Math.abs(v), i = Math.floor(a + 1e-9), c = Math.round((a - i) * 100), sI = (v < 0 ? '−' : '') + nf0.format(i), sC = ',' + String(c === 100 ? 0 : c).padStart(2, '0');
      if (rot) rot.firstChild.textContent = d === J.h ? rotTxt : r;
      if (hero) { if (!odo) { card.querySelector('.dias.anima') && card.querySelector('.dias').classList.remove('anima'); odo = M().Odo(intEl); } odo.set(sI); cent.textContent = sC; if (por) por.textContent = fut || /Passou/.test(r) ? '' : 'por dia'; }
      else val.innerHTML = `${v < 0 ? '−' : ''}R$ ${nf0.format(i)}<small>${sC}</small>${fut || /Passou/.test(r) ? '' : '<small class="por">/dia</small>'}`;
      if (d === J.h) troca(orig.fo); else if (fut) troca(`<div class="hero-folga${hero ? '' : ' peq'}"><span>Até lá, sem passar da linha do mês</span></div>`); else troca(folgaHtml(f, d));
      lbl.textContent = d === J.h ? 'hoje, ' + d + ' ' + J.m : d + ' ' + J.m + (fut ? ' · previsto' : '');
      box.setAttribute('aria-valuenow', d); box.setAttribute('aria-valuetext', lbl.textContent);
    };
    const onda = (x) => molas.forEach((m, i) => m.para(Math.exp(-((i - x) ** 2) / 5)));
    const ir = (p, ini) => { ativo = true; card.classList.add('mi-hj-on'); const x = clamp(p.x / p.w * N - 0.5, 0, N - 1), d = Math.round(x) + 1; onda(x); if (d !== dAt || ini) { dAt = d; mostra(d); M().buzz(3); } };
    const volta = () => { if (!ativo) return; ativo = false; card.classList.remove('mi-hj-on'); molas.forEach((m) => m.para(0)); dAt = J.h; mostra(J.h); lbl.textContent = ''; if (!hero) val.innerHTML = orig.val; };
    let mexeu = false;
    M().arrasta(box, { down: (p, e) => { mexeu = false; if (mouse(e)) return; ir(p, true); }, move: (p) => { mexeu = true; ir(p); }, up: (p, e) => { if (!mouse(e)) volta(); } });
    box.addEventListener('pointermove', (e) => { if (mouse(e)) { const r = box.getBoundingClientRect(); ir({ x: e.clientX - r.left, w: r.width }); } });
    box.addEventListener('pointerleave', (e) => { if (mouse(e)) volta(); });
    box.addEventListener('click', (e) => { if (mexeu) { e.stopPropagation(); mexeu = false; } });
    box.addEventListener('keydown', (e) => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; e.preventDefault(); e.stopPropagation(); ativo = true; dAt = clamp(dAt + (e.key === 'ArrowRight' ? 1 : -1), 1, N); onda(dAt - 1); mostra(dAt); });
    box.addEventListener('blur', volta);
  }

  // ---------- 7. anel que você gira ----------
  // Liberdade: a bolinha escolhe o aporte extra por mês; o ano da liberdade e a parte clara (onde você estaria em 10 anos) acompanham.
  // data-j = { meta, pat, ret, ap, hoje:'2026-12', pct }
  function anelLiberdade(w) {
    if (!uma(w, 'lb')) return;
    const J = json(w, 'j'); if (!J || !(J.meta > 0)) return;
    const svg = $('svg', w), R = 52, circ = 2 * Math.PI * R, NS = 'http://www.w3.org/2000/svg', MAXE = 3000;
    const mk = (tag, at) => { const e = document.createElementNS(NS, tag); Object.keys(at).forEach((k) => e.setAttribute(k, at[k])); return e; };
    const fan = mk('circle', { cx: 64, cy: 64, r: R, class: 'mi-fan', 'stroke-dasharray': '0 999' }); svg.insertBefore(fan, svg.firstChild.nextSibling);
    const k = mk('g', { class: 'mi-knob' }); k.appendChild(mk('circle', { r: 9 })); k.appendChild(mk('path', { d: 'M-3-2h6M-3 2h6' })); svg.appendChild(k);
    const cap = $('.mi-lb-cap', w.closest('.lb-hero') || w.parentElement), centro = $('div', w), centroOrig = centro ? centro.innerHTML : '';
    const tx = Math.pow(1 + J.ret, 1 / 12) - 1;
    const fv = (n, a) => (tx === 0 ? J.pat + a * n : J.pat * Math.pow(1 + tx, n) + a * (Math.pow(1 + tx, n) - 1) / tx);
    const meses = (a) => { if (J.pat >= J.meta) return 0; for (let n = 1; n <= 12 * 80; n++) if (fv(n, a) >= J.meta) return n; return null; };
    const ano = (n) => { if (n === null) return null; const m = +J.hoje.slice(5, 7) - 1 + n; return +J.hoje.slice(0, 4) + Math.floor(m / 12); };
    const ano0 = ano(meses(J.ap));
    let ext = 0, cheio = false;
    const ar = new (M().Mola)(0, { k: 160, c: 18, eps: 0.05, on: (q) => {
      const p10 = clamp(fv(120, J.ap + q) / J.meta, 0, 1); fan.setAttribute('stroke-dasharray', (p10 * circ).toFixed(1) + ' 999');
      const ang = (q / MAXE) * 330, rad = ang * Math.PI / 180;   // o svg do anel já está girado -90° pelo CSS k.setAttribute('transform', `translate(${(64 + R * Math.cos(rad)).toFixed(2)},${(64 + R * Math.sin(rad)).toFixed(2)})`);
    } }).por(0);
    const set = (e, gesto) => {
      ext = e; ar.para(e); const a = ano(meses(J.ap + e)), p10 = fv(120, J.ap + e) / J.meta;
      w.setAttribute('aria-valuenow', e); w.setAttribute('aria-valuetext', brl(e) + ' a mais por mês');
      if (cap) cap.innerHTML = e === 0 ? `Gire a bolinha para ver quanto um aporte extra adianta a liberdade${ano0 ? ' (hoje: ' + ano0 + ')' : ''}.` : `Com <b>${brl(e)}</b> a mais por mês, a liberdade chega em <b>${a || 'mais de 80 anos'}</b>${a && ano0 && a < ano0 ? ', ' + (ano0 - a) + (ano0 - a > 1 ? ' anos antes' : ' ano antes') : ''}. Em 10 anos: ${Math.round(Math.min(1, p10) * 100)}% do caminho.`;
      if (centro && gesto) centro.innerHTML = e === 0 ? centroOrig : `<b>${a || '—'}</b><small>com +${brl(e).replace('R$ ', 'R$')}</small>`;
      if (p10 >= 1 && !cheio && gesto) { cheio = true; M().buzz([20, 30, 40]); svg.classList.remove('brilha'); void svg.getBoundingClientRect(); svg.classList.add('brilha'); } if (p10 < 1) cheio = false;
    };
    set(0, false);
    let a0 = 0;
    const ang = (p) => { const x = p.x / p.w * 128 - 64, y = p.y / p.h * 128 - 64; let a = Math.atan2(y, x) * 180 / Math.PI + 90; if (a < 0) a += 360; return a; };
    M().arrasta(svg, { down: (p) => { a0 = ang(p); const e = Math.round(clamp(a0 / 330, 0, 1) * MAXE / 50) * 50; set(e, true); }, move: (p) => { const a = ang(p); if (a > 345 && a0 < 180) return; a0 = a; const e = Math.round(clamp(a / 330, 0, 1) * MAXE / 50) * 50; if (e !== ext) { set(e, true); if (e % 500 === 0) M().buzz(4); } } });
    svg.addEventListener('wheel', (ev) => { ev.preventDefault(); set(clamp(ext + (ev.deltaY < 0 ? 100 : -100), 0, MAXE), true); }, { passive: false });
    w.addEventListener('keydown', (ev) => { if (!/Arrow(Right|Left|Up|Down)/.test(ev.key)) return; ev.preventDefault(); set(clamp(ext + (/Right|Up/.test(ev.key) ? 100 : -100), 0, MAXE), true); });
  }
  // Saúde e Virada: um pedaço do anel por checagem ou passo; girar a bolinha (ou tocar num pedaço) escolhe o item.
  // data-j = { it: [[id, rótulo, estado 0 falta / 1 atenção / 2 ok]], sel: id } · data-alvo = 'sa' (Saúde, data-sa sel:) ou 'vr' (Virada, rola até o passo)
  function anelPedacos(w, C) {
    if (!uma(w, 'ap2')) return;
    const J = json(w, 'j'); if (!J || !J.it || J.it.length < 2) return;
    const NS = 'http://www.w3.org/2000/svg', n = J.it.length, R = 36, cx = 44, gap = 3.2, total = 2 * Math.PI * R, seg = total / n;
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 88 88'); svg.setAttribute('class', 'mi-seg'); svg.setAttribute('aria-hidden', 'true');
    const partes = J.it.map(([id, , st], i) => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', cx); c.setAttribute('cy', cx); c.setAttribute('r', R); c.setAttribute('class', 'e' + st); c.setAttribute('stroke-dasharray', `0 ${total}`); c.setAttribute('stroke-dashoffset', (-(i * seg) + gap / 2).toFixed(2)); c.setAttribute('transform', `rotate(-90 ${cx} ${cx})`); svg.appendChild(c); return c; });
    const knob = document.createElementNS(NS, 'circle'); knob.setAttribute('r', 6.5); knob.setAttribute('class', 'mi-knob2'); svg.appendChild(knob);
    const velho = $('svg', w); if (velho) velho.style.display = 'none'; w.insertBefore(svg, w.firstChild); w.classList.add('mi-on');
    const nomeEl = document.createElement('div'); nomeEl.className = 'mi-seg-n'; nomeEl.setAttribute('aria-live', 'polite'); (w.parentElement || w).appendChild(nomeEl);
    // enche um pedaço de cada vez
    const enche = () => partes.forEach((c, i) => { const m = new (M().Mola)(0, { k: 140, c: 16, eps: 0.05, on: (x) => c.setAttribute('stroke-dasharray', `${Math.max(0, x).toFixed(2)} ${total}`) }); setTimeout(() => m.para(seg - gap, 0), M().calmo() ? 0 : 120 + i * 70); });
    quandoVisivel(w, () => { enche(); if (J.it.every((x) => x[2] === 2)) setTimeout(() => { svg.classList.add('brilha'); }, M().calmo() ? 0 : 120 + n * 70 + 300); });
    let at = Math.max(0, J.it.findIndex((x) => x[0] === J.sel));
    const poe = (i) => { const a = ((i + 0.5) / n) * 2 * Math.PI - Math.PI / 2; knob.setAttribute('cx', (cx + R * Math.cos(a)).toFixed(2)); knob.setAttribute('cy', (cx + R * Math.sin(a)).toFixed(2)); partes.forEach((c, k) => c.classList.toggle('sel', k === i)); };
    poe(at);
    const nome = (i) => { const [, r, st] = J.it[i]; nomeEl.textContent = r + (st === 2 ? ' · ok' : st === 1 ? ' · atenção' : ' · falta'); w.setAttribute('aria-valuetext', nomeEl.textContent); };
    const escolhe = (i) => { const [id] = J.it[i]; if (w.dataset.alvo === 'sa') root.TelaSaude.acao(C, 'sel:' + id); else { const el = document.querySelector(`.vr-t[data-chave="${id}"]`); if (el) { el.scrollIntoView({ block: 'center', behavior: M().calmo() ? 'auto' : 'smooth' }); el.classList.remove('mi-pisca'); void el.offsetWidth; el.classList.add('mi-pisca'); } } };
    const idx = (p) => { const x = p.x / p.w * 88 - cx, y = p.y / p.h * 88 - cx; let a = Math.atan2(y, x) + Math.PI / 2; if (a < 0) a += 2 * Math.PI; return Math.min(n - 1, Math.floor(a / (2 * Math.PI) * n)); };
    let mexeu = false;
    M().arrasta(svg, { down: (p) => { mexeu = false; const i = idx(p); if (i !== at) { at = i; poe(i); M().buzz(4); } nome(i); }, move: (p) => { mexeu = true; const i = idx(p); if (i !== at) { at = i; poe(i); nome(i); M().buzz(4); } }, up: () => { escolhe(at); setTimeout(() => { nomeEl.textContent = ''; }, 1400); } });
    svg.addEventListener('pointermove', (e) => { if (mouse(e) && !e.buttons) { const r = svg.getBoundingClientRect(), i = idx({ x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }); nome(i); } });
    svg.addEventListener('pointerleave', (e) => { if (mouse(e)) nomeEl.textContent = ''; });
    w.addEventListener('keydown', (e) => { if (!/Arrow(Right|Left|Up|Down)|Enter/.test(e.key)) return; e.preventDefault(); if (e.key === 'Enter') { escolhe(at); return; } at = (at + (/Right|Down/.test(e.key) ? 1 : -1) + n) % n; poe(at); nome(at); });
    void mexeu;
  }

  function liga(raiz, C) {
    if (!root.Micro || !raiz) return;
    const E = C && C.E;
    $$('[data-mi="ob"]', raiz).forEach(barraOb);
    $$('[data-mi="as"]', raiz).forEach((el) => assinatura(el, C));
    $$('[data-mi="ap"]', raiz).forEach(aporte);
    $$('[data-mi="de"]', raiz).forEach((el) => desejo(el, C));
    $$('[data-mi="hj"]', raiz).forEach((el) => diasHoje(el, C));
    $$('[data-mi="lb"]', raiz).forEach(anelLiberdade);
    $$('[data-mi="seg"]', raiz).forEach((el) => anelPedacos(el, C));
    if (E) moedaCx(raiz, E);
  }

  const api = { liga, ESC };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MicroApp = api;
})(typeof window !== 'undefined' ? window : globalThis);
