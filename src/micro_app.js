// v0.79 · Microinterações do app, ligadas depois de cada render (MicroApp.liga(raiz, C)).
// Cada peça procura o seu marcador data-mi no HTML que as telas já desenham, então sem JS (ou nos testes) a tela fica como está.
// Toque e mouse: arrastar funciona com os dois (pointer events); no computador o passar do mouse faz a prévia; teclado usa as setas.
// Com "reduzir movimento" as molas pulam direto para o fim (Micro.calmo) e o CSS desliga tremidas e brilhos.
(function (root) {
  'use strict';
  const M = () => root.Micro;
  const mouseSo = () => typeof matchMedia !== 'undefined' && matchMedia('(hover: hover) and (pointer: fine)').matches;   // v1.18 · a dica fala de mouse só para quem tem mouse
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
  const txtHtml = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));   // v1.18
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
      firme(cap);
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

  // ---------- 2b. v0.87 · depósito do mês marcado como feito: a moeda sai do ✓, cai no ícone da caixinha e o selo FEITO carimba o cartão ----------
  function moedaAporte(raiz, E) {
    const q = E.microAp; if (!q) return;
    if (Date.now() - q.t > 3000) { E.microAp = null; return; }
    const card = $$('.ap-c[data-apk]', raiz).find((x) => x.dataset.apk === q.k); if (!card) return;
    E.microAp = null;
    const bt = $('.ap-ok', card), ic = $('.ap-ic', card), vl = $('.ap-vl', card); if (!bt || !ic) return;
    M().buzz(10);
    if (M().calmo()) return;
    relativo(card);
    const P = card.getBoundingClientRect(), B = bt.getBoundingClientRect(), I = ic.getBoundingClientRect();
    const carimba = () => {
      const selo = document.createElement('i'); selo.className = 'mi-selo'; selo.setAttribute('aria-hidden', 'true'); selo.textContent = 'FEITO';
      card.appendChild(selo);
      const V = (vl || bt).getBoundingClientRect(), R = card.getBoundingClientRect();
      const cx = V.left - R.left + V.width / 2, cy = V.top - R.top + V.height / 2;
      selo.style.left = cx + 'px'; selo.style.top = cy + 'px';
      selo.animate([{ transform: 'translate(-50%,-50%) rotate(-14deg) scale(2.3)', opacity: 0 }, { transform: 'translate(-50%,-50%) rotate(-14deg) scale(.9)', opacity: 1, offset: 0.7 }, { transform: 'translate(-50%,-50%) rotate(-14deg) scale(1)', opacity: 1 }], { duration: 340, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' });
      setTimeout(() => {
        M().buzz([24]);
        card.animate([{ transform: 'none' }, { transform: 'translateY(2px)' }, { transform: 'none' }], { duration: 160 });
        for (let k = 0; k < 10; k++) { const d = document.createElement('i'); d.className = 'mi-po'; d.style.left = cx + 'px'; d.style.top = cy + 'px'; card.appendChild(d); const a = Math.random() * 6.28, v = 18 + Math.random() * 22;
          d.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 0.7 }, { transform: `translate(calc(-50% + ${(Math.cos(a) * v).toFixed(1)}px),calc(-50% + ${(Math.sin(a) * v * 0.6).toFixed(1)}px)) scale(.3)`, opacity: 0 }], { duration: 420 + Math.random() * 260, easing: 'cubic-bezier(.2,.8,.2,1)' }).onfinish = () => d.remove(); }
      }, 230);
      // o selo fica um instante e some (o cartão já fica verde com o ✓)
      setTimeout(() => { if (!selo.isConnected) return; const f = selo.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, fill: 'forwards' }); f.onfinish = () => selo.remove(); }, 1500);
    };
    const moeda = document.createElement('i'); moeda.className = 'mi-moeda'; moeda.setAttribute('aria-hidden', 'true'); moeda.textContent = 'R$'; card.appendChild(moeda);
    const x0 = B.left - P.left + B.width / 2, y0 = B.top - P.top + B.height / 2, x1 = I.left - P.left + I.width / 2, y1 = I.top - P.top + I.height / 2;
    // arco: sobe acima do cartão e cai no ícone
    const dur = 0.7, gv = 1600, vx = (x1 - x0) / dur, vy = (y1 - y0 - 0.5 * gv * dur * dur) / dur; let t = 0;
    M().anima((dt) => {
      t += dt; const k = Math.min(t, dur);
      moeda.style.transform = `translate(${x0 + vx * k - 14}px,${y0 + vy * k + 0.5 * gv * k * k - 14}px) rotate(${k * 720}deg) scaleX(${Math.cos(k * 18)})`;
      if (t >= dur) { moeda.remove(); ic.classList.remove('pulo'); void ic.offsetWidth; ic.classList.add('pulo'); M().buzz(8); carimba(); return true; }
      return false;
    });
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
    el.addEventListener('click', (e) => { if (e.target.closest('[data-ass],[data-assvolta]')) return; virar(); });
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
    L.innerHTML = CL.map(([n, , , c]) => `<div class="ap-i" style="--c:${c}"><div class="ap-lt"><span>${txtHtml(n)}</span><span class="ap-n"></span></div><div class="ap-tr"><i class="ap-a"></i><i class="ap-b"></i><u class="ap-mk" aria-hidden="true"></u></div></div>`).join('');
    const it = $$('.ap-i', L), ok = CL.map(() => false), odo = M().Odo(v);
    const mk = it.map((e) => new (M().Mola)(1, { k: 300, c: 12, eps: 0.002, on: (s) => { $('.ap-mk', e).style.transform = `translateX(-50%) scaleY(${s})`; } }));
    // mesma conta do Aporte.calcular por classe: enche o que falta para a meta; se sobrar, divide pela meta
    // v1.03 · com a tela do Aporte carregada, a prévia usa o próprio Aporte.calcular (rendimento parado, custo e mínimo da remessa);
    // a conta simples abaixo fica só de reserva. 'ex' guarda o que vai para o exterior para a legenda.
    let ex = null;
    const real = (a) => {
      const TA = root.TelaAporte; if (!TA || !TA.previa) return null;
      const P = TA.previa(a); if (!P) return null;
      const add = CL.map((c) => P.porClasse[String(c[0]).trim().toLowerCase()] || 0), T = J.tot + add.reduce((s, x) => s + x, 0);
      return { ex: P, cl: CL.map((c, i) => ({ add: add[i], novo: T > 0 ? (c[2] + add[i]) / T : 0, ant: J.tot > 0 ? c[2] / J.tot : 0, meta: c[1] })) };
    };
    const simples = (a) => {
      const T = J.tot + a, def = CL.map((c) => Math.max(0, c[1] * T - c[2])), sd = def.reduce((s, x) => s + x, 0), sm = CL.reduce((s, c) => s + c[1], 0) || 1;
      return CL.map((c, i) => { const add = sd >= a && sd > 0 ? a * def[i] / sd : def[i] + (a - sd) * c[1] / sm; return { add, novo: T > 0 ? (c[2] + add) / T : 0, ant: J.tot > 0 ? c[2] / J.tot : 0, meta: c[1] }; });
    };
    const calc = (a) => { const R = real(a); ex = R ? R.ex : null; return R ? R.cl : simples(a); };
    const exterior = () => {
      if (!ex) return '';
      const linhas = [];
      if (ex.extEnviar > 0.005) linhas.push(`Exterior: enviar <b>${brl2(ex.extEnviar)}</b> (chegam ${brl2(ex.extValor)}; ${(ex.custoRem * 100).toFixed(1).replace('.', ',')}% de custo da remessa)`);
      else if (ex.semRemessa) linhas.push(`Exterior: sem remessa, porque ficaria abaixo do mínimo de ${brl(ex.minRem)}. Tudo vai para o Brasil.`);
      if (ex.rendBR > 0.005) linhas.push(`Conta também ${brl2(ex.rendBR)} parados na corretora (passo 1).`);
      return linhas.map((x) => '<br>' + x).join('');
    };
    const pc = (x) => (x * 100).toFixed(1).replace('.', ',') + '%';
    function desenha(a, gesto) {
      odo.set(brl(a)); $('.ap-p', el).style.width = a / MAXA * 100 + '%'; $('.ap-k', el).style.left = a / MAXA * 100 + '%';
      sl.setAttribute('aria-valuenow', Math.round(a)); sl.setAttribute('aria-valuetext', brl(a));
      calc(a).forEach((x, i) => {
        const e = it[i], base = Math.min(x.ant, x.novo);
        $('.ap-a', e).style.width = base / maxPct * 100 + '%'; $('.ap-b', e).style.left = base / maxPct * 100 + '%'; $('.ap-b', e).style.width = Math.max(0, x.novo - base) / maxPct * 100 + '%';
        $('.ap-mk', e).style.left = x.meta / maxPct * 100 + '%';
        const chegou = x.novo >= x.meta - 0.002;   // v1.11 · o estado vem escrito: ✓ na meta, ou quanto falta (o traço na barra é a meta)
        // v1.16 · acima da meta por mais de 1 ponto diz "acima da meta", como a Carteira ("passou"); antes dizia "na meta"
        const acima = x.novo > x.meta + 0.01;
        $('.ap-n', e).textContent = (chegou ? '✓ ' : '') + (x.add >= 1 ? '+' + brl(x.add) + ' · ' : '') + pc(x.novo) + (chegou ? (acima ? ' · acima da meta (' : ' · na meta (') + pc(x.meta) + ')' : ' · meta ' + pc(x.meta));
        if (chegou && !ok[i] && gesto) { M().buzz(9); mk[i].por(0.4).para(1, 14); }
        e.classList.toggle('ok', chegou); ok[i] = chegou;
      });
      const nOk = ok.filter(Boolean).length; cap.innerHTML = `<b>${nOk} de ${CL.length}</b> classes na meta ou acima com esse aporte` + exterior();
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
    const rot0 = hero ? $('.hero-rot span', card) : $('.rot', card);
    // v1.01: o texto do rótulo é o primeiro nó de texto, não o primeiro filho (no computador o primeiro filho é o ícone,
    // e o texto do dia ia parar dentro dele, uma letra por linha)
    const rot = rot0 ? [...rot0.childNodes].find((k) => k.nodeType === 3 && k.textContent.trim()) || null : null, rotTxt = rot ? rot.textContent : '';
    const intEl = hero ? $('.hero-val .int', card) : null, cent = hero ? $('.hero-val .cent', card) : null, por = hero ? $('.hero-val .por', card) : null, val = hero ? null : $('.val', card);
    const fo = $('.hero-folga', card), lbl = document.createElement('div'); lbl.className = 'mi-dia'; lbl.setAttribute('aria-live', 'polite'); box.after(lbl);
    const orig = { int: intEl ? intEl.textContent : '', cent: cent ? cent.textContent : '', por: por ? por.textContent : '', val: val ? val.innerHTML : '', fo: fo ? fo.outerHTML : '' };
    let odo = null, dAt = J.h, ativo = false;
    const molas = pts.map((p) => new (M().Mola)(0, { k: 260, c: 16, eps: 0.004, on: (s) => { p.style.transform = s > 0.002 ? `scaleY(${1 + s * (hero ? 1.6 : 2.2)})` : ''; } }));
    const folgaHtml = (f, d) => { const na = Math.abs(f) < 0.5, ruim = f < -0.5; return `<div class="hero-folga${ruim ? ' acima' : ''}${hero ? '' : ' peq'}"><span>${na ? 'Na linha no dia ' + d : ruim ? 'Acima da linha no dia ' + d : 'Folga no dia ' + d}</span>${na ? '' : `<b>${brl(Math.abs(f))}</b>`}</div>`; };
    const troca = (h) => { const f2 = $('.hero-folga', card); if (f2) f2.outerHTML = h; };
    const mostra = (d) => {
      const [r, v, f, fut] = J.d[d - 1], tc = Math.round(Math.abs(v) * 100), i = Math.floor(tc / 100), sI = (v < 0 && tc > 0 ? '−' : '') + nf0.format(i), sC = ',' + String(tc % 100).padStart(2, '0');
      if (rot) rot.textContent = d === J.h ? rotTxt : r;
      if (hero) { if (!odo) { card.querySelector('.dias.anima') && card.querySelector('.dias').classList.remove('anima'); odo = M().Odo(intEl); } odo.set(sI); cent.textContent = sC; if (por) por.textContent = fut || /Passou/.test(r) ? '' : 'por dia'; }
      else val.innerHTML = `${v < 0 ? '−' : ''}R$ ${nf0.format(i)}<small>${sC}</small>${fut || /Passou/.test(r) ? '' : '<small class="por">/dia</small>'}`;
      if (d === J.h) troca(orig.fo); else if (fut) troca(`<div class="hero-folga${hero ? '' : ' peq'}"><span>Até lá, sem passar da linha do mês</span></div>`); else troca(folgaHtml(f, d));
      lbl.textContent = d === J.h ? 'hoje, ' + d + ' ' + J.m : d + ' ' + J.m + (fut ? ' · previsto' : '');
      box.setAttribute('aria-valuenow', d); box.setAttribute('aria-valuetext', lbl.textContent);
    };
    const onda = (x) => molas.forEach((m, i) => m.para(Math.exp(-((i - x) ** 2) / 5)));
    const ir = (p, ini) => { ativo = true; card.classList.add('mi-hj-on'); const x = clamp(p.x / p.w * N - 0.5, 0, N - 1), d = Math.round(x) + 1; onda(x); if (d !== dAt || ini) { dAt = d; mostra(d); M().buzz(3); } };
    const volta = () => { if (!ativo) return; ativo = false; card.classList.remove('mi-hj-on'); molas.forEach((m) => m.para(0)); dAt = J.h; mostra(J.h); lbl.textContent = ''; if (!hero) val.innerHTML = orig.val; };
    let mexeu = false, toque = false;   // v1.02 · um toque na barra lê o dia; não abre o que o cartão abre
    M().arrasta(box, { down: (p, e) => { mexeu = false; toque = !mouse(e); if (mouse(e)) return; ir(p, true); }, move: (p) => { mexeu = true; ir(p); }, up: (p, e) => { if (!mouse(e)) volta(); } });
    box.addEventListener('pointermove', (e) => { if (mouse(e)) { const r = box.getBoundingClientRect(); ir({ x: e.clientX - r.left, w: r.width }); } });
    box.addEventListener('pointerleave', (e) => { if (mouse(e)) volta(); });
    box.addEventListener('click', (e) => { if (mexeu || toque) { e.stopPropagation(); mexeu = toque = false; } });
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
      const ang = (q / MAXE) * 330, rad = ang * Math.PI / 180;   // o svg do anel já está girado -90° pelo CSS
      k.setAttribute('transform', `translate(${(64 + R * Math.cos(rad)).toFixed(2)},${(64 + R * Math.sin(rad)).toFixed(2)})`);
    } }).por(0);
    const set = (e, gesto) => {
      ext = e; ar.para(e); const a = ano(meses(J.ap + e)), p10 = fv(120, J.ap + e) / J.meta;
      w.setAttribute('aria-valuenow', e); w.setAttribute('aria-valuetext', brl(e) + ' a mais por mês');
      if (cap) cap.innerHTML = e === 0 ? `Gire a bolinha para ver quanto um aporte extra adianta a liberdade${ano0 ? ' (hoje: ' + ano0 + ')' : ''}.` : `Com <b>${brl(e)}</b> a mais por mês, a liberdade chega em <b>${a || 'mais de 80 anos'}</b>${a && ano0 && a < ano0 ? ', ' + (ano0 - a) + (ano0 - a > 1 ? ' anos antes' : ' ano antes') : ''}. Em 10 anos: ${Math.round(Math.min(1, p10) * 100)}% do caminho.`;
      firme(cap);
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
    const escolhe = (i) => { const [id] = J.it[i]; if (w.dataset.alvo === 'sa') root.TelaSaude.acao(C, 'sel:' + id); else { const el = document.querySelector(`.vr-t[data-chave="${id}"]`), gv = el && el.closest('details'); if (gv && !gv.open) { gv.open = true; if (root.Gaveta) root.Gaveta.marcar(gv.dataset.gv, true); } if (el) { el.scrollIntoView({ block: 'center', behavior: M().calmo() ? 'auto' : 'smooth' }); el.classList.remove('mi-pisca'); void el.offsetWidth; el.classList.add('mi-pisca'); } } };
    const idx = (p) => { const x = p.x / p.w * 88 - cx, y = p.y / p.h * 88 - cx; let a = Math.atan2(y, x) + Math.PI / 2; if (a < 0) a += 2 * Math.PI; return Math.min(n - 1, Math.floor(a / (2 * Math.PI) * n)); };
    let mexeu = false;
    M().arrasta(svg, { down: (p) => { mexeu = false; const i = idx(p); if (i !== at) { at = i; poe(i); M().buzz(4); } nome(i); }, move: (p) => { mexeu = true; const i = idx(p); if (i !== at) { at = i; poe(i); nome(i); M().buzz(4); } }, up: () => { escolhe(at); setTimeout(() => { nomeEl.textContent = ''; }, 1400); } });
    svg.addEventListener('pointermove', (e) => { if (mouse(e) && !e.buttons) { const r = svg.getBoundingClientRect(), i = idx({ x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }); nome(i); } });
    svg.addEventListener('pointerleave', (e) => { if (mouse(e)) nomeEl.textContent = ''; });
    w.addEventListener('keydown', (e) => { if (!/Arrow(Right|Left|Up|Down)|Enter/.test(e.key)) return; e.preventDefault(); if (e.key === 'Enter') { escolhe(at); return; } at = (at + (/Right|Down/.test(e.key) ? 1 : -1) + n) % n; poe(at); nome(at); });
    void mexeu;
  }

  // ---------- 13. barras que se inclinam para o dedo (Mês a mês, Tendência, Padrões, Plano × gasto, Carro) ----------
  // HTML: um contêiner data-mi="bi" data-bi-sel="seletor das barras" data-bi-g="seletor do que cresce dentro da barra";
  // cada barra com data-bv (valor) e data-br (nome). Passar o dedo ou o mouse levanta a barra de baixo e inclina as vizinhas
  // como grama; segurar numa barra a fixa e a legenda passa a dar a diferença das outras para ela. Toque curto segue
  // abrindo o mês, como antes. Teclado: setas andam, Enter fixa.
  function barrasInclinam(box) {
    if (!uma(box, 'bi')) return;
    const bars = $$(box.dataset.biSel, box); if (bars.length < 2) return;
    const gsel = box.dataset.biG, obj = box.dataset.biO || '';
    const alvo = (b) => (gsel ? (b.matches(gsel) ? b : $(gsel, b)) || b : b);
    const els = bars.map(alvo), N = bars.length;
    const val = bars.map((b) => +b.dataset.bv || 0), nome = bars.map((b) => b.dataset.br || '');
    els.forEach((e) => { if (!(e instanceof SVGElement)) e.style.transformOrigin = '50% 100%'; });
    const st = els.map(() => ({ l: 0, k: 0 }));
    const pinta = (i) => { const q = st[i]; els[i].style.transform = Math.abs(q.l) + Math.abs(q.k) < 0.002 ? '' : `scaleY(${(1 + q.l * 0.12).toFixed(4)}) skewX(${(q.k * 7).toFixed(2)}deg)`; };
    const mL = els.map((e, i) => new (M().Mola)(0, { k: 240, c: 15, eps: 0.003, on: (x) => { st[i].l = x; pinta(i); } }));
    const mK = els.map((e, i) => new (M().Mola)(0, { k: 200, c: 11, eps: 0.003, on: (x) => { st[i].k = x; pinta(i); } }));
    let cap = box.nextElementSibling && box.nextElementSibling.classList.contains('mi-bi-cap') ? box.nextElementSibling : null;
    if (!cap) { cap = document.createElement('div'); cap.className = 'mi-bi-cap'; cap.setAttribute('aria-live', 'polite'); box.after(cap); }
    const DICA = mouseSo() ? 'Passe o mouse nas barras; segure o botão numa para comparar.' : 'Passe o dedo nas barras; segure numa para comparar.';
    cap.textContent = DICA;
    let at = -1, pin = -1, segura = null, segurou = false, x0 = 0;
    const dif = (v) => (v > 0.5 ? '+' : '') + brl(v);
    const texto = (i) => {
      if (i < 0) return pin >= 0 ? `${nome[pin]} fixada: ${brl(val[pin])}. Passe nas outras para comparar.` : DICA;
      if (pin < 0 || pin === i) return `${nome[i]}: ${brl(val[i])}${obj ? ' ' + obj : ''}${pin === i ? ' (fixada)' : ''}`;
      return `${nome[i]}: ${brl(val[i])} · ${dif(val[i] - val[pin])} em relação a ${nome[pin]}`;
    };
    const onda = (x) => { els.forEach((e, i) => { const d = i - x, f = Math.exp(-(d * d) / 1.6); mL[i].para(Math.abs(d) < 0.5 ? 1 : f * 0.45); mK[i].para(Math.abs(d) < 0.5 ? 0 : Math.sign(d) * Math.exp(-Math.abs(d) / 1.3)); }); };
    const calma = () => { els.forEach((e, i) => { mL[i].para(0); mK[i].para(0); }); };
    const idx = (cx) => { let m = 0, dm = 1e9; bars.forEach((b, i) => { const r = b.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - cx); if (d < dm) { dm = d; m = i; } }); return m; };
    const marca = (i) => { if (i === at) return; at = i; bars.forEach((b, k) => b.classList.toggle('bi-at', k === i)); cap.textContent = texto(i); if (i >= 0) M().buzz(3); };
    const fixa = (i) => { pin = pin === i ? -1 : i; bars.forEach((b, k) => b.classList.toggle('bi-pin', k === pin)); box.classList.toggle('bi-com-pin', pin >= 0); cap.textContent = texto(at >= 0 ? at : -1); M().buzz(pin >= 0 ? [8, 40, 8] : 6); };
    const vai = (cx) => { const i = idx(cx); if (!M().calmo()) onda(i); marca(i); };
    const sai = () => { clearTimeout(segura); calma(); marca(-1); cap.textContent = texto(-1); };
    box.style.touchAction = 'pan-y';
    box.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return; segurou = false; x0 = e.clientX; vai(e.clientX);
      clearTimeout(segura); segura = setTimeout(() => { segurou = true; fixa(idx(x0)); }, 480);
    });
    box.addEventListener('pointermove', (e) => { if (Math.abs(e.clientX - x0) > 8) clearTimeout(segura); if (mouse(e) || e.buttons || e.pressure > 0) vai(e.clientX); });
    box.addEventListener('pointerup', (e) => { clearTimeout(segura); if (!mouse(e)) setTimeout(() => { calma(); }, 220); });
    box.addEventListener('pointercancel', sai);
    box.addEventListener('pointerleave', (e) => { if (mouse(e)) sai(); });
    box.addEventListener('click', (e) => { if (segurou) { e.stopPropagation(); e.preventDefault(); segurou = false; } }, true);
    if (!box.hasAttribute('tabindex') && !bars.some((b) => b.tabIndex >= 0)) box.tabIndex = 0;
    box.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); const i = clamp((at < 0 ? (e.key === 'ArrowRight' ? -1 : N) : at) + (e.key === 'ArrowRight' ? 1 : -1), 0, N - 1); if (!M().calmo()) onda(i); marca(i); try { if (bars[i].tabIndex >= 0) bars[i].focus({ preventScroll: true }); } catch (er) { /* */ } }
      else if ((e.key === 'p' || e.key === 'P') && at >= 0) { e.preventDefault(); fixa(at); }
    });
    box.addEventListener('focusin', (e) => { const i = bars.findIndex((b) => b === e.target || b.contains(e.target)); if (i >= 0) marca(i); });
    box.addEventListener('focusout', (e) => { if (!box.contains(e.relatedTarget)) sai(); });
  }

  // coordenadas do ponteiro dentro do viewBox de um SVG
  const noSvg = (sv, e) => { const r = sv.getBoundingClientRect(), vb = sv.viewBox && sv.viewBox.baseVal, w = vb && vb.width ? vb.width : r.width, h = vb && vb.height ? vb.height : r.height; return { x: (e.clientX - r.left) * w / (r.width || 1), y: (e.clientY - r.top) * h / (r.height || 1) }; };
  const NS = 'http://www.w3.org/2000/svg';
  const nsEl = (tag, at) => { const e = document.createElementNS(NS, tag); Object.keys(at || {}).forEach((k) => e.setAttribute(k, at[k])); return e; };
  const capDepois = (el, cls) => { let c = el.nextElementSibling; if (c && c.classList.contains(cls)) return c; c = document.createElement('div'); c.className = cls; c.setAttribute('aria-live', 'polite'); el.after(c); return c; };

  // ---------- 10. puxar a ponta da curva (Liberdade › Projeção do patrimônio) ----------
  // A bolinha da ponta sobe ou desce; a curva nova segue como uma corda (a ponta primeiro) e mostra quanto guardar a mais
  // por mês para terminar ali. Quando passa da meta, uma bandeira cai no ano em que chega. Teclado: setas ±R$ 100/mês.
  // v1.23 · chegando no topo do gráfico, a bolinha continua pela borda de cima, para a esquerda: chegar naquele valor num ano
  // mais cedo pede um aporte maior. O caminho é um só (sobe pela direita, anda pelo topo), então voltar desfaz sem salto.
  const EXTRA_MAX = 50000;
  const juros = (r) => { const rm = Math.pow(1 + (r || 0), 1 / 12) - 1; return (i) => (Math.abs(rm) < 1e-9 ? 12 * i : (Math.pow(1 + rm, 12 * i) - 1) / rm); };
  // contas do caminho da bolinha. J: x (posição de cada ano), b (patrimônio de cada ano), r, t, h, mx
  function trilho(J) {
    const n = J.x.length - 1, Fa = juros(J.r), Y = (v) => J.t + (1 - clamp(v, 0, J.mx) / J.mx) * J.h;
    const naPonta = (y) => ((1 - (clamp(y, J.t, J.t + J.h) - J.t) / J.h) * J.mx - J.b[n]) / Fa(n);
    const noTopo = (x) => {
      if (x >= J.x[n]) return naPonta(J.t);
      let i = 1; while (i < n && J.x[i] < x) i++;
      const f = clamp((x - J.x[i - 1]) / (J.x[i] - J.x[i - 1]), 0, 1), bb = J.b[i - 1] + (J.b[i] - J.b[i - 1]) * f, ff = Fa(i - 1) + (Fa(i) - Fa(i - 1)) * f;
      return ff > 0 ? Math.min(EXTRA_MAX, (J.mx - bb) / ff) : EXTRA_MAX;
    };
    // onde a curva termina: v(i) = patrimônio no ano i. Passou do topo antes do fim? Ela para ali
    const corta = (v) => { for (let i = 1; i <= n; i++) if (v(i) > J.mx) { const a = v(i - 1); return a >= J.mx ? { i, x: J.x[i - 1], y: J.t } : { i, x: J.x[i - 1] + (J.x[i] - J.x[i - 1]) * (J.mx - a) / (v(i) - a), y: J.t }; } return { i: n, x: J.x[n], y: Y(v(n)) }; };
    const fim = (extra) => corta((i) => J.b[i] + extra * Fa(i));
    // o gesto: guarda a distância do dedo até a bolinha e por qual trecho ela está andando
    const gesto = (p, extra) => {
      const k = fim(extra); let topo = k.x < J.x[n] - 0.01, naBorda = topo, ox = k.x - p.x, oy = k.y - p.y;
      return (q) => {
        const y = q.y + oy;
        if (!topo) {
          if (y > J.t) { naBorda = false; return naPonta(y); }
          if (!naBorda) { naBorda = true; ox = J.x[n] - q.x; }   // chegou na quina agora: para a esquerda conta daqui
          if (q.x + ox >= J.x[n]) { ox = J.x[n] - q.x; return naPonta(J.t); }
          topo = true;
        }
        const x = q.x + ox; if (x < J.x[n]) return noTopo(x);
        topo = false; naBorda = true; ox = J.x[n] - q.x; if (y > J.t) oy = J.t - q.y;   // voltou à quina: desce a partir daqui
        return naPonta(J.t);
      };
    };
    return { n, Fa, Y, naPonta, noTopo, corta, fim, gesto };
  }
  // legenda que muda com o dedo na tela: a altura só cresce (se ela encolhesse e esticasse, a página andava por baixo do
  // dedo e o gráfico tremia) e a mudança do texto não faz o app religar a tela inteira (soEnfeite)
  function firme(cap) {
    if (!cap) return; cap.classList.add('mi-viva');
    const w = cap.offsetWidth; if (cap._fw !== w) { cap._fw = w; cap._fh = 0; cap.style.minHeight = ''; }
    const h = cap.offsetHeight; if (h > (cap._fh || 0)) { cap._fh = h; cap.style.minHeight = h + 'px'; }
  }
  function puxaCurva(sv) {
    if (!uma(sv, 'pc')) return;
    const J = json(sv, 'j'); if (!J || !J.x || J.x.length < 3 || !root.Graf) return;
    const linha = $('.pc-linha', sv), banda = $('.pc-banda', sv); if (!linha) return;
    const T = trilho(J), { n, Fa, Y } = T, Fo = juros((J.r || 0) + 0.02), Fp = juros((J.r || 0) - 0.02);
    const chegaEm = (f) => { for (let i = 0; i <= n; i++) if (f(i) >= J.meta) return i; return -1; };
    const iBase = chegaEm((i) => J.b[i]);
    // a própria curva é a corda: cada ponto tem sua mola, mais dura perto da ponta (a ponta chega primeiro)
    const flag = nsEl('g', { class: 'mi-pc-flag mi-viva' });
    flag.innerHTML = '<line x1="0" y1="0" x2="0" y2="-34" class="mi-pc-mastro"/><path d="M0-34h22l-5 6 5 6H0z" class="mi-pc-pano"/><text x="4" y="-40" class="mi-pc-ano"></text>';
    const zona = nsEl('circle', { class: 'mi-pc-zona', r: 30 });
    const knob = nsEl('circle', { class: 'mi-pc-k', r: 11, tabindex: 0, role: 'slider', 'aria-label': 'Ponta da curva: quanto guardar por mês' });
    sv.append(flag, zona, knob);
    const cap = capDepois(sv, 'mi-pc-cap');
    // o texto e o botão têm cada um o seu lugar fixo: o botão só aparece e some, sem empurrar nada
    cap.innerHTML = '<span class="mi-pc-tx"></span><button type="button" class="lk mi-pc-volta" hidden>' + icone('voltar') + 'voltar</button>';
    const tx = $('.mi-pc-tx', cap), bv = $('.mi-pc-volta', cap); bv.hidden = false; bv.style.visibility = 'hidden';
    let extra = 0, iF = -2, fy = 0, fv = 0, caindo = false, dedo = false, dito = '';
    const e = J.x.map(() => 0), ve = J.x.map(() => 0);
    const alvoE = () => extra;
    const desenha = () => {
      const v = (i) => J.b[i] + e[i] * Fa(i), k = T.corta(v), pts = [];
      for (let i = 0; i < k.i; i++) if (J.x[i] < k.x - 0.5 || !i) pts.push([J.x[i], Y(v(i))]);
      pts.push([k.x, k.y]);
      linha.setAttribute('d', root.Graf.suave(pts));
      // a faixa do retorno ±2 p.p. é do mesmo aporte da linha: anda junto
      if (banda && J.o && J.p) banda.setAttribute('d', root.Graf.faixa(J.x.map((x, i) => [x, Y(J.o[i] + e[i] * Fo(i))]), J.x.map((x, i) => [x, Y(J.p[i] + e[i] * Fp(i))])));
      [knob, zona].forEach((c) => { c.setAttribute('cx', k.x.toFixed(1)); c.setAttribute('cy', k.y.toFixed(1)); });
      if (iF >= 0) flag.setAttribute('transform', `translate(${J.x[iF]},${(Y(J.meta) + fy).toFixed(1)})`);
      sv.classList.toggle('mi-pc-on', Math.abs(e[n]) > 0.5 || Math.abs(extra) > 0.5);
    };
    // mesma física do mockup: k = 30 + u²·2,2 (u vai de 0 a 14 até onde a curva termina), atrito 9
    const tick = (dt) => {
      dt = Math.min(dt, 1 / 30); let mov = 0; const nf = T.fim(extra).i;
      for (let i = 0; i <= n; i++) { const u = Math.min(1, i / nf) * 14, k = 30 + u * u * 2.2, f = -k * (e[i] - alvoE()) - 9 * ve[i]; ve[i] += f * dt; e[i] += ve[i] * dt; mov += Math.abs(ve[i]) * Fa(i) / J.mx * J.h + Math.abs(e[i] - alvoE()) * Fa(i) / J.mx * J.h; }
      if (caindo) { fv += 2600 * dt; fy += fv * dt; if (fy > 0) { fy = 0; fv = -fv * 0.35; if (Math.abs(fv) < 40) { fv = 0; caindo = false; } } mov += Math.abs(fv); }
      desenha(); return mov < 0.4 && !caindo;
    };
    let rodando = false;
    const mexe = () => { if (M().calmo()) { e.forEach((x, i) => { e[i] = extra; ve[i] = 0; }); fy = 0; caindo = false; desenha(); return; } if (rodando) return; rodando = true; M().anima((dt) => { if (!sv.isConnected) return true; const fim = tick(dt); if (fim) rodando = false; return fim; }); };
    const bandeira = (i) => {
      if (i === iF) return; const tinha = iF >= 0; iF = i;
      if (i < 0) { flag.style.opacity = '0'; return; }
      $('text', flag).textContent = J.a[i];
      flag.style.opacity = '1';
      if (dedo && tinha) { M().buzz(6); return; }   // já estava de pé: com o dedo na tela ela só muda de ano, não cai de novo a cada passo
      if (!M().calmo()) { fy = -90; fv = 0; caindo = true; M().buzz(10); }
    };
    const texto = () => {
      const total = (J.ap || 0) + extra, i = chegaEm((k) => J.b[k] + extra * Fa(k)), mexido = Math.abs(extra) > 0.5;
      bandeira(i);
      let fim = i < 0 ? `não chega na meta até <b>${J.a[n]}</b>.` : `chega na meta em <b>${J.a[i]}</b>`;
      if (i >= 0 && mexido && iBase >= 0) { const dif = iBase - i; fim += dif > 0 ? `, ${dif} ${dif > 1 ? 'anos' : 'ano'} antes.` : dif < 0 ? `, ${-dif} ${dif < -1 ? 'anos' : 'ano'} depois.` : ', no mesmo ano.'; }
      else if (i >= 0) fim += '.';
      const h = `Guardando <b>${brl(total)}</b> por mês: ${fim}` + (mexido ? '' : ' <span class="mi-pc-dica">Arraste a ponta.</span>');
      if (h === dito) return; dito = h;
      tx.innerHTML = h; bv.style.visibility = mexido ? 'visible' : 'hidden'; firme(cap);
      knob.setAttribute('aria-valuetext', tx.textContent.replace(/ ?Arraste a ponta\.$/, ''));
    };
    const poe = (x) => { extra = clamp(Math.round(x / 50) * 50, -(J.ap || 0), EXTRA_MAX); texto(); mexe(); };
    const arr = (el) => {
      // No Chrome do Android o touch-action não vale para um círculo dentro do SVG: sem isto a página rolava junto com a bolinha
      el.addEventListener('touchstart', (ev) => { if (ev.cancelable) ev.preventDefault(); }, { passive: false });
      el.addEventListener('touchmove', (ev) => { if (ev.cancelable) ev.preventDefault(); }, { passive: false });
      el.addEventListener('pointerdown', (ev) => {
        if (ev.button > 0 || dedo) return; ev.stopPropagation(); ev.preventDefault();
        try { el.setPointerCapture(ev.pointerId); } catch (er) { /* */ }
        dedo = true; linha.classList.remove('pv-draw'); sv.classList.add('mi-pc-arr'); M().buzz(4);
        const passo = T.gesto(noSvg(sv, ev), extra), x0 = ev.clientX, y0 = ev.clientY; let andou = false;
        const mv = (e2) => { if (e2.pointerId !== ev.pointerId) return; e2.stopPropagation(); if (!andou && Math.hypot(e2.clientX - x0, e2.clientY - y0) < 3) return; andou = true; poe(passo(noSvg(sv, e2))); };
        const up = (e2) => { if (e2.pointerId !== ev.pointerId) return; dedo = false; sv.classList.remove('mi-pc-arr'); el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
        el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
      });
    };
    arr(zona); arr(knob);
    knob.addEventListener('dblclick', (ev) => { ev.stopPropagation(); poe(0); });
    knob.addEventListener('keydown', (ev) => { const d = { ArrowUp: 50, ArrowRight: 50, ArrowDown: -50, ArrowLeft: -50, PageUp: 500, PageDown: -500 }[ev.key]; if (d) { ev.preventDefault(); poe(extra + d); } else if (ev.key === 'Escape' || ev.key === 'Home') { ev.preventDefault(); poe(0); } });
    bv.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); poe(0); if (knob.focus) knob.focus({ preventScroll: true }); });
    iF = -2; texto(); desenha();
    if (iF >= 0 && caindo) quandoVisivel(sv, mexe); else desenha();
  }

  // ---------- 11. previsão com rastro (Previsão › Como a previsão foi mudando) ----------
  // Uma régua escolhe o dia em que a previsão foi feita: a linha acende até ali, a cabeça deixa um rastro dos dias
  // anteriores e a legenda diz quanto a previsão andou desde o primeiro dia. "Rodar o mês" passa tudo sozinho.
  function previsaoRastro(sv) {
    if (!uma(sv, 'pr')) return;
    const J = json(sv, 'j'); if (!J || !J.x || J.x.length < 2) return;
    const N = J.x.length, ult = N - 1, lerp = (a, b, t) => a + (b - a) * t;
    const aceso = nsEl('path', { class: 'mi-pr-aceso', fill: 'none' }), rabo = nsEl('g', { class: 'mi-pr-rabo' }), cab = nsEl('circle', { class: 'mi-pr-cab', r: 5.5 });
    for (let k = 0; k < 6; k++) rabo.appendChild(nsEl('circle', { r: (4.2 - k * 0.55).toFixed(2), opacity: (0.55 - k * 0.08).toFixed(2) }));
    sv.append(aceso, rabo, cab);
    const box = document.createElement('div'); box.className = 'mi-pr';
    box.innerHTML = `<div class="mi-pr-s" tabindex="0" role="slider" aria-label="Dia em que a previsão foi feita" aria-valuemin="${J.d[0]}" aria-valuemax="${J.d[ult]}"><div class="mi-pr-trk"><i></i></div><b></b></div><div class="mi-pr-l"><span>previsão feita no dia</span><button type="button" class="chip mi-pr-play">Rodar o mês</button></div><div class="mi-pr-cap" aria-live="polite"></div>`;
    sv.after(box);
    const sl = $('.mi-pr-s', box), cap = $('.mi-pr-cap', box);
    const em = (f) => { const a = Math.floor(f), b = Math.min(ult, a + 1), t = f - a; return [lerp(J.x[a], J.x[b], t), lerp(J.y[a], J.y[b], t)]; };
    let iAt = -1;
    const poe = (f) => {
      f = clamp(f, 0, ult); const [x, y] = em(f);
      let d = `M${J.x[0]},${J.y[0]}`; for (let i = 1; i <= Math.floor(f); i++) d += `L${J.x[i]},${J.y[i]}`; d += `L${x.toFixed(1)},${y.toFixed(1)}`;
      aceso.setAttribute('d', d); cab.setAttribute('cx', x.toFixed(1)); cab.setAttribute('cy', y.toFixed(1));
      [...rabo.children].forEach((c, k) => { const q = f - (k + 1) * 0.6, [rx, ry] = em(Math.max(0, q)); c.setAttribute('cx', rx.toFixed(1)); c.setAttribute('cy', ry.toFixed(1)); c.style.display = q < 0 ? 'none' : ''; });
      sv.classList.toggle('mi-pr-on', f < ult - 0.02);
      const p = f / (ult || 1) * 100; $('i', sl).style.width = p + '%'; $('b', sl).style.left = p + '%';
      const i = Math.round(f); $('b', sl).textContent = J.d[i];
      if (i !== iAt) { if (iAt >= 0 && !M().calmo()) M().buzz(2); iAt = i; }
      const dv = J.v[i] - J.v[0], pass = J.meta > 0 && J.v[i] > J.meta + 0.5;
      cap.innerHTML = `No dia ${J.d[i]}, a previsão do fim do mês era <b>${brl(J.v[i])}</b>` + (i > 0 ? ` (${dv >= 0 ? '+' : '−'}${brl(Math.abs(dv))} desde o dia ${J.d[0]})` : '') + (J.meta > 0 ? (pass ? ', acima da meta.' : ', dentro da meta.') : '.');
      firme(cap);
      sl.setAttribute('aria-valuenow', J.d[i]); sl.setAttribute('aria-valuetext', cap.textContent);
    };
    const m = new (M().Mola)(ult, { k: 110, c: 16, eps: 0.004, on: poe });
    const ir = (f) => m.para(clamp(f, 0, ult));
    M().arrasta(sl, { down: (p) => ir(p.x / (p.w || 1) * ult), move: (p) => ir(p.x / (p.w || 1) * ult) });
    sl.addEventListener('keydown', (e) => { const k = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (k) { e.preventDefault(); ir(Math.round(m.t) + k); } else if (e.key === 'Home') { e.preventDefault(); ir(0); } else if (e.key === 'End') { e.preventDefault(); ir(ult); } });
    let rodando = null;
    $('.mi-pr-play', box).addEventListener('click', (e) => {
      e.preventDefault();
      if (M().calmo()) { m.por(ult); return; }
      if (rodando) M().solta(rodando);
      let t = 0; const T = Math.min(4, 0.9 + ult * 0.1); m.por(0);
      rodando = (dt) => { t += dt; m.por(Math.min(1, t / T) * ult); if (t >= T) { rodando = null; return true; } return false; };
      M().anima(rodando);
    });
    m.por(ult);
  }


  // ---------- 8. etiqueta pendurada (Ritmo): o cursor leva uma etiqueta num fio, que balança com a velocidade do dedo ----------
  // Mesma física do mockup: o x segue o dedo (taxa 22/s) e o pêndulo (fio de 34) responde à aceleração; ângulo até ±1,1 rad.
  // api: move(x, linhas, cls) põe a etiqueta no x (coordenadas do SVG); esconde() tira; com "reduzir movimento" não balança.
  function etiqueta(sv, o) {
    if (!sv) return null;
    const W = o.W, topo = (o.T || 0) - 8;
    const tag = nsEl('g', { class: 'mi-tg', 'pointer-events': 'none', opacity: 0 });
    const fio = nsEl('line', { class: 'mi-tg-fio', x1: 0, y1: 0, x2: 0, y2: 30 }), bx = nsEl('rect', { class: 'mi-tg-cx', x: -58, y: 30, width: 116, height: 38, rx: 9 });
    const t1 = nsEl('text', { class: 'mi-tg1', x: 0, y: 46, 'text-anchor': 'middle' }), t2 = nsEl('text', { class: 'mi-tg2', x: 0, y: 61, 'text-anchor': 'middle' }), t3 = nsEl('text', { class: 'mi-tg3', x: 0, y: 75, 'text-anchor': 'middle' });
    tag.append(fio, bx, t1, t2, t3); sv.appendChild(tag);
    let x = null, alvo = 0, vx = 0, th = 0, w = 0, ativo = false, rodando = false, lw = 116;
    const pos = () => { const tx = clamp(x, lw / 2 + 4, W - lw / 2 - 4); tag.setAttribute('transform', `translate(${tx.toFixed(1)},${topo.toFixed(1)}) rotate(${(th * 57.3).toFixed(2)})`); };
    const tick = (dt) => {
      dt = Math.min(dt, 0.05);
      const xa = x, va = vx; x += (alvo - x) * Math.min(1, dt * 22); vx = (x - xa) / (dt || 0.016); const ax = (vx - va) / (dt || 0.016);
      const L = 34; w += (-(1800 / L) * Math.sin(th) - 3.2 * w - (clamp(ax, -9000, 9000) / L) * Math.cos(th) * 0.9) * dt; th = clamp(th + w * dt, -1.1, 1.1);
      pos();
      const fim = !ativo && Math.abs(th) < 0.003 && Math.abs(w) < 0.01 && Math.abs(x - alvo) < 0.2;
      if (fim) rodando = false; return fim;
    };
    return {
      move(nx, linhas, cls) {
        t1.textContent = linhas[0] || ''; t2.textContent = linhas[1] || ''; t3.textContent = linhas[2] || '';
        t2.setAttribute('class', 'mi-tg2 ' + (cls || ''));
        const n = linhas[2] ? 3 : 2, larg = Math.max(...linhas.filter(Boolean).map((l) => l.length * (l === linhas[0] ? 7 : 6.2))) + 20;
        lw = Math.max(116, Math.round(larg)); bx.setAttribute('x', -lw / 2); bx.setAttribute('width', lw); bx.setAttribute('height', n === 3 ? 52 : 38);
        tag.setAttribute('opacity', 1); alvo = nx; ativo = true;
        if (x === null || M().calmo()) { x = nx; th = 0; w = 0; pos(); return; }
        if (!rodando) { rodando = true; M().anima(tick); }
      },
      solta() { ativo = false; },
      esconde() { ativo = false; tag.setAttribute('opacity', 0); x = null; th = 0; w = 0; },
    };
  }

  // ---------- 11. previsão com rastro, no Ritmo ----------
  // Uma régua abaixo do gráfico escolhe o dia em que a previsão foi feita: a linha real acende até ali, a projeção sai
  // desse dia com a faixa, três previsões anteriores ficam como fantasmas (dias −3, −6, −9) e, na borda da direita,
  // um ponto por dia marca o fim do mês previsto em cada dia, ligados por um rastro. "Rodar o mês" passa tudo em 3,2 a 6 s.
  // c: { sv, box (onde vai a régua), x(d), y(v), n, hoje, real(d), dias: [{ d, fim, p10, p90, cam(t) }] }
  let rxFixo = false;   // v1.00: a figura final do "Rodar o mês" fica até o próximo toque, mesmo se o gráfico for redesenhado
  function rastroRitmo(c) {
    const { sv, box } = c; if (!sv || !box || !c.dias || c.dias.length < 2) { if (box) box.innerHTML = ''; return; }
    const D = c.dias, d1 = D[0].d, dH = D[D.length - 1].d, n = c.n, xE = c.xE;
    const G = nsEl('g', { class: 'mi-rx', 'pointer-events': 'none' });
    const fant = [0.12, 0.22, 0.36].map((op) => nsEl('path', { class: 'mi-rx-fant', opacity: op }));
    const banda = nsEl('path', { class: 'mi-rx-banda' }), proj = nsEl('path', { class: 'mi-rx-proj' }), real = nsEl('path', { class: 'mi-rx-real' }), ras = nsEl('path', { class: 'mi-rx-ras' }), pts = nsEl('g', {}), hd = nsEl('circle', { class: 'mi-rx-hd', r: 5 });
    D.forEach((q) => pts.appendChild(nsEl('circle', { class: 'mi-rx-pt', r: 2.2, cx: xE, cy: c.y(q.fim).toFixed(1), opacity: 0 })));
    const fl = nsEl('g', { class: 'mi-rx-fl' });
    G.append(...fant, banda, proj, real, ras, pts, hd, fl); sv.appendChild(G);
    // v1.01: quando o "Rodar o mês" termina, rótulos com os números da figura final: o fim previsto, as duas pontas da
    // faixa de 80% e a previsão do primeiro dia (no começo do rastro). Entram um por um e saem no próximo toque.
    const rotulos = (sim) => {
      fl.textContent = ''; sv.classList.toggle('mi-rx-fx', !!sim); if (!sim) return;
      const U = D[D.length - 1], L = [{ v: U.fim, t: 'fim ~' + brl(U.fim), k: 'f' }];
      if (U.p90 != null && U.p10 != null && U.p90 - U.p10 > 1) L.push({ v: U.p90, t: 'alto ' + brl(U.p90), k: 'b' }, { v: U.p10, t: 'baixo ' + brl(U.p10), k: 'b' });
      if (Math.abs(D[0].fim - U.fim) >= 1) L.push({ v: D[0].fim, t: 'dia ' + d1 + ' ' + brl(D[0].fim), k: 'r' });
      L.sort((a, b) => b.v - a.v);
      const dir = c.xL != null, x0 = dir ? c.xL : c.x(n) - 8; let yAnt = -99;
      L.forEach((r, i) => {
        let yy = c.y(r.v) + 4; if (yy < yAnt + 14) yy = yAnt + 14; yAnt = yy;
        const t = nsEl('text', { class: 'mi-rx-rot ' + r.k, x: x0, y: yy.toFixed(1), 'text-anchor': dir ? 'start' : 'end' });
        t.textContent = r.t; t.style.animationDelay = (i * 90) + 'ms'; fl.appendChild(t);
      });
    };
    box.innerHTML = `<div class="mi-rx-s" tabindex="0" role="slider" aria-label="Dia em que a previsão foi feita" aria-valuemin="${d1}" aria-valuemax="${dH}"><div class="mi-rx-trk"><i></i></div><b></b></div><div class="mi-rx-l"><span>previsão feita no dia</span><button type="button" class="chip mi-rx-play">${icone('pendente')}Rodar o mês</button></div><div class="mi-rx-cap" aria-live="polite"></div>`;
    const sl = $('.mi-rx-s', box), cap = $('.mi-rx-cap', box);
    const qDe = (d) => D[clamp(Math.round(d) - d1, 0, D.length - 1)];
    // v1.00: tudo anda por frações de dia (a linha real, a cabeça, a projeção e a faixa misturam o dia de antes e o de
    // depois), então "Rodar o mês" e o arrasto deslizam sem trancos. No fim do "Rodar o mês" a figura final, com todos os
    // pontos, fica parada na tela até o próximo toque em qualquer lugar.
    const lerp = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t);
    const parDe = (f) => { let i = 0; while (i < D.length - 2 && D[i + 1].d <= f) i++; const a = D[i], b = D[Math.min(D.length - 1, i + 1)], t = b.d > a.d ? clamp((f - a.d) / (b.d - a.d), 0, 1) : 0; return { i, a, b, t }; };
    const realF = (f) => { const a = Math.floor(f), b = Math.min(n, a + 1); return lerp(c.real(a), c.real(b), f - a); };
    // projeção que sai do dia fracionário f: mistura as duas previsões vizinhas
    const camF = (P, t) => lerp(P.a.cam(Math.max(t, P.a.d + 1e-6)), P.b.cam(Math.max(t, P.b.d + 1e-6)), P.t);
    const fimF = (P, k) => { const va = P.a[k] != null ? P.a[k] : P.a.fim, vb = P.b[k] != null ? P.b[k] : P.b.fim; return lerp(va, vb, P.t); };
    const linF = (f, P, g) => { let p = `M${c.x(f).toFixed(1)} ${c.y(realF(f)).toFixed(1)}`; for (let t = Math.floor(f) + 1; t <= n; t++) p += `L${c.x(t).toFixed(1)} ${c.y(g(t)).toFixed(1)}`; return p; };
    let iAt = -1, fixo = rxFixo;
    const poe = (f) => {
      f = clamp(f, d1, dH); const d = Math.round(f), P = parDe(f), on = f < dH - 0.001 || fixo;
      sv.classList.toggle('mi-rx-on', on); G.style.display = on ? '' : 'none';
      if (on) {
        let rr = `M${c.x(0)} ${c.y(0)}`; for (let t = 1; t <= Math.floor(f); t++) rr += `L${c.x(t).toFixed(1)} ${c.y(c.real(t)).toFixed(1)}`;
        rr += `L${c.x(f).toFixed(1)} ${c.y(realF(f)).toFixed(1)}`; real.setAttribute('d', rr);
        const meio = (t) => camF(P, t), fim = fimF(P, 'fim'), p10 = fimF(P, 'p10'), p90 = fimF(P, 'p90'), resto = (t) => (t - f) / Math.max(1, n - f);
        proj.setAttribute('d', f >= n ? '' : linF(f, P, meio));
        if (P.a.p10 != null && P.a.p90 != null && f < n) {
          const b = []; for (let t = n; t > Math.floor(f); t--) b.push(`L${c.x(t).toFixed(1)} ${c.y(Math.max(0, meio(t) - (fim - p10) * resto(t))).toFixed(1)}`);
          banda.setAttribute('d', linF(f, P, (t) => meio(t) + (p90 - fim) * resto(t)) + b.join('') + `L${c.x(f).toFixed(1)} ${c.y(realF(f)).toFixed(1)}Z`);
        } else banda.setAttribute('d', '');
        fant.forEach((p, i) => { const ff = f - (3 - i) * 3; if (ff < d1) { p.setAttribute('d', ''); return; } const Q = parDe(ff); p.setAttribute('d', linF(ff, Q, (t) => camF(Q, t))); });
        hd.setAttribute('cx', c.x(f).toFixed(1)); hd.setAttribute('cy', c.y(realF(f)).toFixed(1));
      }
      // pontos na borda: cada dia acende ao chegar; o seguinte nasce aos poucos e o rastro cresce até ele
      let tr = '';
      [...pts.children].forEach((p, i) => {
        const q = D[i], op = !on ? 0 : q.d <= f ? 1 : (i === P.i + 1 ? P.t : 0);
        p.setAttribute('opacity', op.toFixed(2)); p.setAttribute('r', (2.2 * (0.4 + 0.6 * op)).toFixed(2));
        if (on && q.d <= f) tr += (tr ? 'L' : 'M') + xE + ' ' + c.y(q.fim).toFixed(1);
      });
      if (on && tr && P.t > 0 && P.b.d > f) tr += 'L' + xE + ' ' + c.y(lerp(P.a.fim, P.b.fim, P.t)).toFixed(1);
      ras.setAttribute('d', tr);
      const p = (f - d1) / Math.max(1, dH - d1) * 100; $('i', sl).style.width = p + '%'; const bb = $('b', sl); bb.style.left = p + '%'; bb.textContent = d;
      if (d !== iAt) {
        if (iAt >= 0) M().buzz(3); iAt = d;
        const q = qDe(d), e1 = D[0].fim, dv = q.fim - e1;
        cap.innerHTML = `No dia ${d}, o fim do mês previsto era <b>${brl(q.fim)}</b>` + (d > d1 ? ` (${dv >= 0 ? '+' : '−'}${brl(Math.abs(dv))} desde o dia ${d1}).` : '.');
        firme(cap);
        sl.setAttribute('aria-valuenow', d); sl.setAttribute('aria-valuetext', cap.textContent);
      }
    };
    const m = new (M().Mola)(dH, { k: 90, c: 15, eps: 0.01, on: poe });
    const solta = () => { if (!fixo) return; fixo = rxFixo = false; document.removeEventListener('pointerdown', soltaEv, true); rotulos(false); poe(m.t); };
    const soltaEv = (e) => { if (e.target.closest && e.target.closest('.mi-rx-play')) return; solta(); };
    const prende = () => { fixo = rxFixo = true; poe(dH); rotulos(true); setTimeout(() => document.addEventListener('pointerdown', soltaEv, true), 0); };
    const dia = (p) => d1 + clamp(p.x / (p.w || 1), 0, 1) * (dH - d1);
    M().arrasta(sl, { down: (p) => { solta(); m.para(dia(p)); }, move: (p) => m.para(dia(p)) });
    sl.addEventListener('keydown', (e) => { const k = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (k) { e.preventDefault(); solta(); m.para(clamp(Math.round(m.t) + k, d1, dH)); } else if (e.key === 'Home') { e.preventDefault(); solta(); m.para(d1); } else if (e.key === 'End') { e.preventDefault(); solta(); m.para(dH); } });
    let rod = null;
    $('.mi-rx-play', box).addEventListener('click', (e) => {
      e.preventDefault(); fixo = rxFixo = false; document.removeEventListener('pointerdown', soltaEv, true); rotulos(false);
      if (M().calmo()) { m.por(dH); prende(); return; }
      if (rod) M().solta(rod);
      const T = Math.min(6, Math.max(3.2, (dH - d1) * 0.22)); let t = 0; m.por(d1);
      rod = (dt) => { t += dt; m.por(d1 + ease(Math.min(1, t / T)) * (dH - d1)); if (t >= T) { rod = null; prende(); return true; } return false; };
      M().anima(rod);
    });
    m.por(c.de != null ? clamp(c.de, d1, dH) : dH);
    if (fixo) { rotulos(true); setTimeout(() => document.addEventListener('pointerdown', soltaEv, true), 0); }
    return m;
  }


  // ---------- v0.97 · Carteira: divisórias que encaixam de 0,5 em 0,5 e meta digitada ----------
  // HTML: <section data-mi="dv" data-dv='{"tot":48000,"cl":[{"c":"Renda fixa","m":0.33,"a":0.3,"cor":"..."}]}'><div class="dv-b"></div><div class="dv-l"></div></section>
  // Arrastar uma divisória muda as duas classes vizinhas; digitar a meta de uma classe tira ou dá a diferença para as seguintes.
  // v0.98: nada é gravado sozinho. Cada mudança vira rascunho e aparecem "Descartar" e "Salvar"; só o Salvar grava as metas
  // com Carteira.definirMeta, para um toque sem querer não mexer na carteira. Descartar volta as divisórias ao que estava.
  function divisorias(el, C) {
    if (!uma(el, 'dv')) return;
    const D = json(el, 'dv'); if (!D || !D.cl || D.cl.length < 2) return;
    const bar = $('.dv-b', el), lst = $('.dv-l', el), N = D.cl.length, PASSO = 0.005;
    const ex = (t) => String(t).replace(/[&<>"']/g, (m) => '&#' + m.charCodeAt(0) + ';');
    D.cl.forEach((c) => { c.c = ex(c.c); });
    const r4 = (x) => Math.round(x * 1e4) / 1e4;
    let q = D.cl.map((c) => Math.max(0, c.m)); const sq = q.reduce((a, b) => a + b, 0);
    q = sq > 0 ? q.map((x) => x / sq) : q.map(() => 1 / N);
    let q0 = q.slice();
    const cortes = () => { const c = []; let a = 0; for (let i = 0; i < N - 1; i++) { a += q[i]; c.push(a); } return c; };
    const pc = (x) => (Math.round(x * 1000) / 10).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%';
    bar.innerHTML = D.cl.map((c) => `<i style="background:${c.cor}"><span>${c.c}</span></i>`).join('') + cortes().map((x, k) => `<b role="slider" tabindex="0" aria-label="Divisória entre ${D.cl[k].c} e ${D.cl[k + 1].c}"></b>`).join('');
    const seg = $$('i', bar), div = $$('b', bar);
    const ms = cortes().map((x) => new (M().Mola)(x, { k: 380, c: 22, eps: 0.0005, on: () => pinta() }));
    function pinta() {
      if (ms.length < N - 1) return;
      const xs = [0, ...ms.map((m) => m.x), 1];
      seg.forEach((s, i) => { s.style.left = xs[i] * 100 + '%'; s.style.width = Math.max(0, xs[i + 1] - xs[i]) * 100 + '%'; s.classList.toggle('fino', xs[i + 1] - xs[i] < 0.09); });
      div.forEach((d, i) => { d.style.left = xs[i + 1] * 100 + '%'; d.setAttribute('aria-valuenow', Math.round(xs[i + 1] * 1000) / 10); });
    }
    function lista() {
      lst.innerHTML = D.cl.map((c, i) => {
        const df = (q[i] - c.a) * D.tot, ok = Math.abs(df) < 50;
        return `<div class="dv-r"><span class="dv-n"><i style="background:${c.cor}"></i>${c.c}</span><label class="dv-in"><input class="campo-am" inputmode="decimal" data-dvi="${i}" value="${String(r4(q[i] * 100)).replace('.', ',')}" aria-label="Meta de ${c.c} em %">%</label><span class="dv-f ${ok ? 'ok' : df > 0 ? 'bo' : 'ru'}">${ok ? 'já está' : (df > 0 ? 'comprar ' : 'vender ') + brl(Math.abs(df))}</span></div>`;
      }).join('');
      $$('input', lst).forEach((inp) => {
        const aplica = () => {
          const i = +inp.dataset.dvi, v = root.Motor ? root.Motor.lerValor(inp.value) : parseFloat(String(inp.value).replace(',', '.'));   // v1.18 · "12.5" virava 125%
          if (!isFinite(v)) { lista(); return; }
          digita(i, clamp(v / 100, 0, 1));
        };
        inp.addEventListener('change', aplica);
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } });
      });
    }
    // valor digitado: a classe fica com ele; a diferença sai (ou entra) das classes seguintes e, se faltar, das anteriores
    function digita(i, v) {
      let dif = v - q[i]; q[i] = v;
      const ordem = [...Array(N).keys()].filter((j) => j > i).concat([...Array(i).keys()].reverse());
      for (const j of ordem) { if (Math.abs(dif) < 1e-9) break; const nv = clamp(q[j] - dif, 0, 1); dif -= q[j] - nv; q[j] = nv; }
      if (Math.abs(dif) > 1e-9) q[i] -= dif;
      cortes().forEach((x, k) => ms[k].para(x)); grava();
    }
    lst.insertAdjacentHTML('afterend', '<div class="dv-ac" hidden><span class="dv-pend">Não salvo</span><button type="button" class="btn peq" data-dva="x">Descartar</button><button type="button" class="btn peq pri" data-dva="s">Salvar</button></div>');
    const ac = lst.nextElementSibling;
    const pendente = () => q.some((x, i) => Math.abs(x - q0[i]) > 1e-6);
    function grava() {
      lista();
      const p = pendente();
      if (ac.hidden === p) { ac.hidden = !p; if (p && !M().calmo() && ac.animate) ac.animate([{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'ease-out' }); }
    }
    function salva() {
      const K = root.Carteira; if (!K || !C || !C.E) return;
      D.cl.forEach((c, i) => K.definirMeta(C.E.dados, c.c, r4(q[i])));
      q0 = q.slice(); ac.hidden = true; M().buzz(8);
      if (C.mudou) C.mudou();
    }
    function descarta() {
      q = q0.slice(); cortes().forEach((x, k) => ms[k].para(x)); grava(); M().buzz(3);
    }
    $('[data-dva="s"]', ac).addEventListener('click', salva);
    $('[data-dva="x"]', ac).addEventListener('click', descarta);
    pinta(); lista();
    div.forEach((d, k) => {
      const lim = () => { const c = cortes(); return [(k ? c[k - 1] : 0), (k < N - 2 ? c[k + 1] : 1)]; };
      const move = (x) => {
        const [lo, hi] = lim(), c = cortes(), s = clamp(Math.round(x / PASSO) * PASSO, lo, hi);
        if (Math.abs(s - c[k]) > 1e-9) {
          const d0 = s - c[k]; q[k] += d0; q[k + 1] -= d0;
          if (Math.round(s * 200) % 10 === 0) M().buzz(3); else M().buzz(1);
          lista();
        }
        ms[k].para(M().calmo() ? s : clamp(x, lo - 0.01, hi + 0.01));
      };
      let x0 = 0;
      M().arrasta(d, { down: () => { x0 = d.offsetLeft; d.classList.add('ag'); }, move: (p) => move((x0 + p.x) / bar.offsetWidth), up: () => { d.classList.remove('ag'); ms[k].para(cortes()[k]); grava(); } });
      d.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault();
        move(cortes()[k] + (e.key === 'ArrowRight' ? PASSO : -PASSO)); ms[k].para(cortes()[k]); grava();
      });
    });
  }

  // ---------- 14. cascata de blocos que caem (Hoje › Cascata do mês) ----------
  // Quando aparece, cada bloco cai do alto e quica até o lugar. Um gasto pode sair do mês para ver "e se não tivesse":
  // com o mouse, clique; no toque, segure (o toque curto continua abrindo a dica); no teclado, Enter. O bloco despenca,
  // os seguintes se reacomodam e a sobra cresce. Nada muda nos dados: "Devolver tudo" volta ao mês real.
  function cascataBlocos(box) {
    if (!uma(box, 'cs')) return;
    const cols = $$('.cs-c', box).map((el) => ({ el, v: +el.dataset.v || 0, k: el.dataset.k, n: el.dataset.n || '', fora: false,
      z: $('.cs-z', el), u: $('u', el), i: $('i', el), em: $('em', el) }));
    if (cols.length < 2) return;
    const tot = cols[cols.length - 1], sobra0 = tot.v;
    const cur = (v) => { const a = Math.abs(v); return (v < 0 ? '−' : '') + (a >= 10000 ? (a / 1000).toFixed(a >= 100000 ? 0 : 1).replace('.', ',') + 'k' : nf0.format(Math.round(a))); };
    const cap = capDepois(box, 'mi-cs-cap');
    const DICA = mouseSo() ? 'Clique num gasto para ver o mês sem ele.' : 'Segure num gasto para ver o mês sem ele.';
    // geometria de cada coluna, em % da altura: [zero, linha do saldo, base do bloco, altura do bloco, topo do rótulo]
    const geo = () => {
      const tira = cols.reduce((q, c) => q + (c.fora ? -c.v : 0), 0);
      let run = 0;
      const pos = cols.map((c) => { if (c === tot) { run = sobra0 + tira; return { a: 0, b: run }; } const a = run; if (!c.fora) run += c.v; return { a, b: c.fora ? a + c.v : run, fim: run }; });
      const lo = Math.min(0, ...pos.map((q) => Math.min(q.a, q.b))), hi = Math.max(1, ...pos.map((q) => Math.max(q.a, q.b))), amp = (hi - lo) * 1.12, P = (v) => (v - lo) / amp * 100;
      return { tira, g: pos.map((q) => [P(0), P(q.fim != null ? q.fim : q.b), P(Math.min(q.a, q.b)), Math.max(0.8, Math.abs(q.b - q.a) / amp * 100), P(Math.max(q.a, q.b))]) };
    };
    let G = geo().g;
    const aplica = (g) => cols.forEach((c, i) => {
      const [z, u, b, h, t] = g[i];
      if (c.z) c.z.style.bottom = z.toFixed(2) + '%'; if (c.u) c.u.style.bottom = u.toFixed(2) + '%';
      if (c.i) { c.i.style.bottom = b.toFixed(2) + '%'; c.i.style.height = h.toFixed(2) + '%'; }
      if (c.em) c.em.style.bottom = `calc(${t.toFixed(2)}% + 3px)`;
    });
    let de = G, para = G;
    const m = new (M().Mola)(1, { k: 150, c: 15, eps: 0.002, on: (t) => { G = de.map((q, i) => q.map((v, j) => v + (para[i][j] - v) * t)); aplica(G); } });
    const texto = (tira) => {
      const fora = cols.filter((c) => c.fora);
      if (tot.em) tot.em.textContent = cur(sobra0 + tira);
      tot.el.classList.toggle('mi-cs-mais', fora.length > 0);
      if (!fora.length) { cap.textContent = DICA; return; }
      const nomes = fora.map((c) => c.n.toLowerCase()), lista = nomes.length > 1 ? nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1] : nomes[0];
      cap.innerHTML = `Sem ${lista}, sobrariam <b>${brl(sobra0 + tira)}</b> (+${brl(tira).replace('−', '')}). <button type="button" class="lk mi-cs-volta">Devolver tudo</button>`;
    };
    const muda = () => {
      const N = geo(); de = G; para = N.g; texto(N.tira);
      if (M().calmo()) { G = para; aplica(G); return; }
      m.por(0); m.para(1);
    };
    const troca = (c) => {
      c.fora = !c.fora; c.el.classList.toggle('mi-cs-fora', c.fora); c.el.setAttribute('aria-pressed', String(c.fora));
      M().buzz(c.fora ? 12 : 6);
      if (c.i && !M().calmo() && c.i.animate) {
        const r = (cols.indexOf(c) % 2 ? 1 : -1) * 14;
        if (c.fora) c.i.animate([{ transform: 'none', opacity: 1 }, { transform: `translateY(-10%) rotate(${r / 3}deg)`, opacity: 1, offset: 0.2 }, { transform: `translateY(160%) rotate(${r}deg)`, opacity: 0 }], { duration: 520, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' });
        else c.i.animate([{ transform: 'translateY(-220%)', opacity: 0 }, { transform: 'translateY(6%)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], { duration: 460, easing: 'cubic-bezier(.3,0,.6,1)', fill: 'forwards' });
      }
      muda();
    };
    cols.forEach((c) => {
      if (c.k !== 'out') return;
      c.el.classList.add('mi-cs-sai'); c.el.tabIndex = 0; c.el.setAttribute('role', 'button'); c.el.setAttribute('aria-pressed', 'false');
      c.el.setAttribute('aria-label', `${c.n}: tirar do mês para ver a sobra sem este gasto`);
      let segura = 0, segurou = false, x0 = 0, y0 = 0, tipo = '';
      c.el.addEventListener('pointerdown', (e) => {
        tipo = e.pointerType || '';
        if (mouse(e) || e.button > 0) return; segurou = false; x0 = e.clientX; y0 = e.clientY;
        c.el.classList.add('mi-cs-apertando'); clearTimeout(segura);
        segura = setTimeout(() => { segurou = true; c.el.classList.remove('mi-cs-apertando'); troca(c); }, 450);
      });
      const larga = () => { clearTimeout(segura); c.el.classList.remove('mi-cs-apertando'); };
      c.el.addEventListener('pointermove', (e) => { if (!mouse(e) && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) larga(); });
      c.el.addEventListener('pointerup', larga); c.el.addEventListener('pointercancel', larga); c.el.addEventListener('pointerleave', larga);
      c.el.addEventListener('contextmenu', (e) => { if (segurou) e.preventDefault(); });
      c.el.addEventListener('click', (e) => { if (segurou) { segurou = false; e.preventDefault(); return; } const t = e.pointerType || tipo; tipo = ''; if (t && t !== 'mouse') return; troca(c); });
      c.el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); troca(c); } });
    });
    cap.addEventListener('click', (e) => {
      if (!e.target.closest('.mi-cs-volta')) return; e.preventDefault();
      cols.forEach((c) => { if (c.fora) { c.fora = false; c.el.classList.remove('mi-cs-fora'); c.el.setAttribute('aria-pressed', 'false'); if (c.i && c.i.getAnimations) c.i.getAnimations().forEach((a) => a.cancel()); } });
      muda();
    });
    texto(0);
    // entrada: os blocos caem do alto um a um e quicam (com movimento reduzido ficam parados no lugar)
    if (M().calmo() || !cols[0].i || !cols[0].i.animate) { box.classList.add('mi-cs-pronto'); return; }
    quandoVisivel(box, () => {
      box.classList.add('mi-cs-pronto');
      cols.forEach((c, k) => {
        if (!c.i) return;
        c.i.animate([{ transform: 'translateY(-260%)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1, offset: 0.55 }, { transform: 'translateY(-12%)', offset: 0.72 }, { transform: 'translateY(0)', offset: 0.86 }, { transform: 'translateY(-3%)', offset: 0.93 }, { transform: 'none', opacity: 1 }], { duration: 720, delay: k * 90, easing: 'cubic-bezier(.45,0,.55,1)', fill: 'backwards' });
        if (c.em) c.em.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: k * 90 + 420, fill: 'backwards' });
      });
      setTimeout(() => M().buzz(4), cols.length * 90 + 400);
    });
  }

  // ---------- 15. parcelas que voam para este mês (Parcelas) e onda nos Gastos programados ----------
  // Parcelas: tocar (ou clicar, ou Enter) no nome de uma compra acende as parcelas dela em onda pelos meses.
  // "Ver antecipada" faz todas voarem e empilharem no mês atual; o total de cada mês mostra o efeito. Nada é lançado:
  // "Antecipar de verdade" leva à ação da lista, que continua sendo a única que muda os dados.
  function parcelasVoam(gr) {
    if (!uma(gr, 'pa')) return;
    const N = +gr.dataset.n || 14, ehTela = gr.dataset.tela === '1';
    const nomes = $$('.pc-nome[data-r]', gr), tots = $$('.pc-tot[data-j]', gr);
    if (!nomes.length) return;
    const t0 = tots.map((t) => +t.dataset.v || 0), escreve = (vs) => tots.forEach((t, j) => { t.textContent = vs[j] > 0.005 ? nf0.format(Math.round(vs[j])) : '–'; });
    const rol = gr.closest('.pc-rol') || gr, cap = capDepois(rol, 'mi-pa-cap');
    const DICA = 'Toque no nome de uma compra para ver as parcelas dela e simular a antecipação.';
    cap.textContent = DICA;
    let sel = -1, voou = false;
    const celulas = (r) => $$(`.pc-p[data-r="${r}"]`, gr);
    const pousa = (r, vai, so) => {
      const cs = so || celulas(r).filter((c) => +c.dataset.j > 0), alvo = $('.pc-cab.atual', gr) || $$('.pc-cab', gr)[1];
      if (!alvo) return;
      const ax = alvo.getBoundingClientRect(); let k = 0;
      cs.forEach((c) => {
        if (c.getAnimations) c.getAnimations().forEach((a) => a.cancel());
        if (!vai) { c.style.transform = ''; c.classList.remove('mi-pa-voou'); return; }
        const b = c.getBoundingClientRect(), dx = (ax.left + ax.width / 2) - (b.left + b.width / 2), dy = -Math.min(k, 5) * 3, fim = `translate(${dx.toFixed(1)}px, ${dy}px) scale(.86)`;
        c.classList.add('mi-pa-voou');
        if (!M().calmo() && c.animate) {
          c.animate([{ transform: 'none' }, { transform: `translate(${(dx * 0.55).toFixed(1)}px, ${dy - 26}px) scale(1.08)`, offset: 0.55 }, { transform: fim }], { duration: 520 + k * 40, delay: k * 70, easing: 'cubic-bezier(.3,.6,.4,1)', fill: 'forwards' });
          setTimeout(() => M().buzz(3), 520 + k * 110);
        } else c.style.transform = fim;
        k++;
      });
    };
    const totais = (r, vai) => {
      if (!vai) { escreve(t0); tots.forEach((t) => t.classList.remove('mi-pa-sobe', 'mi-pa-desce')); return; }
      const vs = t0.slice(); let soma = 0;
      celulas(r).forEach((c) => { const j = +c.dataset.j, v = +c.dataset.v || 0; if (j > 0) { vs[j] -= v; soma += v; } });
      vs[0] += soma; escreve(vs);
      tots.forEach((t, j) => { t.classList.toggle('mi-pa-sobe', j === 0 && soma > 0.5); t.classList.toggle('mi-pa-desce', j > 0 && vs[j] < t0[j] - 0.5); });
      return soma;
    };
    const legenda = () => {
      if (sel < 0) { cap.textContent = DICA; return; }
      const nm = txtHtml(nomes[sel].dataset.nome || ''), cs = celulas(sel), fut = cs.filter((c) => +c.dataset.j > 0), soma = fut.reduce((q, c) => q + (+c.dataset.v || 0), 0);
      const real = ehTela ? ' <button type="button" class="lk mi-pa-real">Antecipar de verdade</button>' : '';
      if (!fut.length) { cap.innerHTML = `<b>${nm}</b>: só a parcela deste mês ficou.${real}`; return; }
      if (!voou) cap.innerHTML = `<b>${nm}</b>: ${fut.length} ${fut.length > 1 ? 'parcelas' : 'parcela'} depois deste mês, ${brl(soma)}. <button type="button" class="chip mi-pa-voa">Ver antecipada</button>${real}`;
      else cap.innerHTML = `Antecipando <b>${nm}</b>, este mês recebe mais <b>${brl(soma)}</b> e os próximos ficam mais leves (sem contar desconto). <button type="button" class="lk mi-pa-volta">Voltar</button>${real}`;
    };
    const escolhe = (r) => {
      if (voou && sel >= 0) { pousa(sel, false); totais(sel, false); voou = false; }
      gr.classList.remove('mi-pa-onda'); $$('.mi-pa-sel', gr).forEach((e) => e.classList.remove('mi-pa-sel'));
      nomes.forEach((n) => n.setAttribute('aria-pressed', 'false'));
      sel = sel === r ? -1 : r;
      if (sel >= 0) {
        nomes[sel].classList.add('mi-pa-sel'); nomes[sel].setAttribute('aria-pressed', 'true');
        celulas(sel).forEach((c) => c.classList.add('mi-pa-sel'));
        void gr.offsetWidth; gr.classList.add('mi-pa-onda'); M().buzz(6);
      }
      legenda();
    };
    // v0.95 · antecipação de verdade: as parcelas que saem voam e empilham no mês atual antes da tela mudar. Devolve quanto dura (ms).
    gr._paVoa = (ch, qtd) => {
      const r = nomes.findIndex((n) => n.dataset.ch === ch); if (r < 0) return 0;
      if (voou && sel >= 0) { pousa(sel, false); totais(sel, false); voou = false; }
      const fut = celulas(r).filter((c) => +c.dataset.j > 0).sort((a, b) => +a.dataset.j - +b.dataset.j), so = fut.slice(Math.max(0, fut.length - qtd));
      if (!so.length) return 0;
      pousa(r, true, so); M().buzz(8);
      return M().calmo() ? 250 : 520 + so.length * 110;
    };
    nomes.forEach((n, r) => {
      n.tabIndex = 0; n.setAttribute('role', 'button'); n.setAttribute('aria-pressed', 'false'); n.classList.add('mi-pa-n');
      n.addEventListener('click', (e) => { e.preventDefault(); escolhe(r); });
      n.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); escolhe(r); } else if (e.key === 'Escape' && sel >= 0) { e.preventDefault(); escolhe(sel); } });
    });
    cap.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || sel < 0) return; e.preventDefault();
      if (b.classList.contains('mi-pa-voa')) { voou = true; pousa(sel, true); totais(sel, true); legenda(); }
      else if (b.classList.contains('mi-pa-volta')) { voou = false; pousa(sel, false); totais(sel, false); legenda(); }
      else if (b.classList.contains('mi-pa-real')) {
        const ch = nomes[sel].dataset.ch, q = (k) => document.querySelector(`[${k}="${(window.CSS && CSS.escape) ? CSS.escape(ch) : ch}"]`), alvo = q('data-selp') || q('data-pcel');
        if (alvo) { try { alvo.scrollIntoView({ block: 'center', behavior: M().calmo() ? 'auto' : 'smooth' }); } catch (er) { /* */ } alvo.click(); }
      }
    });
  }
  // ---------- 15b. parcelas que voam para este mês, como no mockup: chips + colunas empilhadas por mês ----------
  // Toque numa compra: as parcelas dela acendem em onda. Antecipar faz todas voarem e empilharem no mês atual (simulação);
  // Desfazer devolve. "Antecipar de verdade" abre o formulário real da compra.
  function parcelasPilha(el, C) {
    if (!uma(el, 'pq')) return;
    const J = json(el, 'j'); if (!J || !J.c || !J.c.length) return;
    const N = J.m.length, W = clamp(Math.round(el.clientWidth || 340), 300, 920), H = 200, B = 176, L = 8, passo = (W - L * 2) / N, bw = Math.max(8, passo * 0.74);
    const X = (m) => L + m * passo + (passo - bw) / 2;
    const tot0 = J.m.map((_, j) => J.c.reduce((s, c) => s + (c.v[j] || 0), 0));
    const fut = (c) => c.v.reduce((s, v, j) => s + (j > 0 ? v || 0 : 0), 0);
    let sc = (B - 26) / Math.max(1, ...tot0);
    el.innerHTML = '<div class="chips pqs-ch" role="group" aria-label="Compras parceladas"></div>'
      + `<svg class="pqs-sv" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Parcelas por mês"></svg>`
      + '<div class="pqs-acts"><button type="button" class="btn pqs-b" disabled></button><span class="pqs-c" aria-live="polite"></span></div>';
    const sv = $('svg', el), ch = $('.pqs-ch', el), bt = $('.pqs-b', el), cap = $('.pqs-c', el);
    const each = N > 8 && W < 600 ? 2 : 1;
    J.m.forEach((m, i) => { if (i % each === 0) { const t = nsEl('text', { x: (X(i) + bw / 2).toFixed(1), y: H - 6, 'text-anchor': 'middle', class: 'pqs-tk' + (i === 0 ? ' at' : '') }); t.textContent = m; sv.append(t); } });
    sv.append(nsEl('line', { x1: L, x2: W - L, y1: B, y2: B, class: 'pqs-gd' }));
    const seg = [];
    J.c.forEach((c, k) => c.v.forEach((v, m) => {
      if (!(v > 0.005)) return;
      const rc = nsEl('rect', { width: bw.toFixed(1), height: 1, rx: 3, class: 'pqs-r', style: `fill:var(--cat${k % 10})` });
      sv.append(rc);
      seg.push({ k, m, v, rc, x: new (M().Mola)(X(m), { k: 140, c: 15, eps: 0.1, on: (x) => rc.setAttribute('x', x.toFixed(1)) }), y: new (M().Mola)(0, { k: 140, c: 15, eps: 0.1, on: (y) => rc.setAttribute('y', y.toFixed(1)) }), h: new (M().Mola)(1, { k: 140, c: 15, eps: 0.1, on: (h) => rc.setAttribute('height', Math.max(1, h - 1.5).toFixed(1)) }) });
    }));
    const tots = J.m.map((_, i) => { const t = nsEl('text', { x: (X(i) + bw / 2).toFixed(1), 'text-anchor': 'middle', class: 'pqs-tt' }); sv.append(t); return t; });
    let sel = -1; const ant = new Set();
    const lay = (ini) => {
      const alt = J.m.map(() => 0), sum = J.m.map(() => 0);
      seg.forEach((s) => { sum[ant.has(s.k) ? 0 : s.m] += s.v; });
      sc = (B - 26) / Math.max(1, ...sum);
      seg.forEach((s, idx) => {
        const m = ant.has(s.k) ? 0 : s.m, h = s.v * sc, y = B - alt[m] - h; alt[m] += h;
        const d = ini || M().calmo() ? 0 : (ant.has(s.k) ? s.m * 90 : 0) + idx * 6;
        if (ini || M().calmo()) { s.x.por(X(m)); s.y.por(y); s.h.por(h); } else setTimeout(() => { s.x.para(X(m)); s.y.para(y); s.h.para(h); }, d);
      });
      tots.forEach((t, i) => { const v = alt[i] / sc; t.setAttribute('y', (B - alt[i] - 5).toFixed(1)); t.textContent = v > 1 && (i % each === 0 || i === 0) ? nf0.format(Math.round(v)) : ''; });
    };
    lay(true);
    ch.innerHTML = J.c.map((c, k) => `<button type="button" class="chip pqs-chip" data-k="${k}" aria-pressed="false"><i style="background:var(--cat${k % 10})"></i>${C.esc(c.n)} · ${c.q}× ${brl(c.p)}</button>`).join('');
    const marca = () => {
      $$('.pqs-chip', ch).forEach((b) => { const on = +b.dataset.k === sel; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
      seg.forEach((s) => { s.rc.style.opacity = sel < 0 || s.k === sel ? '' : '.25'; });
      bt.disabled = sel < 0;
      bt.innerHTML = sel >= 0 && ant.has(sel) ? icone('voltar') + 'Desfazer' : icone('raio') + 'Antecipar' + (sel >= 0 ? ' ' + C.esc(J.c[sel].n) : '');
      if (sel < 0) { cap.innerHTML = ant.size ? `Simulando: este mês fica com <b>${brl(J.c.reduce((s, c, k) => s + (ant.has(k) ? fut(c) : 0), tot0[0]))}</b>.` : 'Toque numa compra.'; return; }
      const f = fut(J.c[sel]), real = J.tela && J.c[sel].ch ? ' <button type="button" class="lk pqs-real">de verdade</button>' : '';
      cap.innerHTML = ant.has(sel) ? `Este mês recebe mais <b>${brl(f)}</b>; os próximos ficam mais leves.${real}` : `Falta pagar <b>${brl(J.c[sel].f)}</b>.${real}`;
    };
    ch.addEventListener('click', (e) => {
      const b = e.target.closest('.pqs-chip'); if (!b) return;
      sel = sel === +b.dataset.k ? -1 : +b.dataset.k; marca();
      if (sel >= 0 && !M().calmo()) seg.filter((s) => s.k === sel).forEach((s) => s.rc.animate && s.rc.animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(1.18)' }, { transform: 'scaleY(1)' }], { duration: 380, delay: s.m * 70, easing: 'ease-out' }));
      M().buzz(4);
    });
    bt.addEventListener('click', () => { if (sel < 0) return; if (ant.has(sel)) ant.delete(sel); else ant.add(sel); M().buzz(12); lay(false); marca(); });
    cap.addEventListener('click', (e) => {
      if (!e.target.closest('.pqs-real') || sel < 0) return; e.preventDefault();
      const chv = J.c[sel].ch, q = (k) => document.querySelector(`[${k}="${(window.CSS && CSS.escape) ? CSS.escape(chv) : chv}"]`), alvo = q('data-selp') || q('data-pcel');
      if (alvo) { try { alvo.scrollIntoView({ block: 'center', behavior: M().calmo() ? 'auto' : 'smooth' }); } catch (er) { /* */ } alvo.click(); }
    });
    marca();
  }
  // Gastos programados: passar o mouse num item (ou segurar o nome no toque, ou focar com o teclado) acende os meses dele
  // em onda e mostra, no Total de cada mês, quanto é desse item.
  let foraPj = [];   // [grade, ouvinte] dos programados ainda no documento
  function programadosOnda(gr) {
    if (!uma(gr, 'pj')) return;
    const rows = $$('.pj-r', gr), foot = $$('.pj-f > span', gr).slice(1);
    if (!rows.length || foot.length < 12) return;
    const base = foot.map((s) => s.innerHTML);
    let at = null, segura = 0;
    const acende = (row) => {
      if (row === at) return; apaga(); at = row; if (!row) return;
      row.classList.add('mi-pj-on'); gr.classList.add('mi-pj-onda');
      const cs = $$('.pj-c', row);
      foot.forEach((s, k) => {
        const tot = parseFloat(s.dataset.v || '0'), v = cs[k] ? parseFloat(cs[k].dataset.v || '0') : 0;
        if (!(tot > 0.5)) return;
        s.classList.add('mi-pj-parte'); s.style.setProperty('--p', Math.min(1, v / tot).toFixed(3));
      });
    };
    const apaga = () => { if (!at) return; at.classList.remove('mi-pj-on'); gr.classList.remove('mi-pj-onda'); foot.forEach((s, k) => { s.classList.remove('mi-pj-parte'); s.style.removeProperty('--p'); s.innerHTML = base[k]; }); at = null; };
    rows.forEach((row) => {
      row.addEventListener('pointerenter', (e) => { if (mouse(e)) acende(row); });
      row.addEventListener('pointerleave', (e) => { if (mouse(e)) apaga(); });
      const n = $('.pj-n', row); if (!n) return;
      n.addEventListener('pointerdown', (e) => { if (mouse(e)) return; clearTimeout(segura); segura = setTimeout(() => { acende(row); M().buzz(6); }, 380); });
      const solta = () => { clearTimeout(segura); };
      n.addEventListener('pointerup', solta); n.addEventListener('pointercancel', () => { solta(); apaga(); });
      n.addEventListener('focus', () => acende(row)); n.addEventListener('blur', apaga);
    });
    // v1.17 · um só por grade: sai quando a grade some (antes cada redesenho deixava mais um no documento)
    const fora = (e) => { if (at && !mouse(e) && !e.target.closest('.pj-r')) apaga(); };
    foraPj = foraPj.filter(([g, f]) => { if (g.isConnected) return true; document.removeEventListener('pointerdown', f); return false; });
    foraPj.push([gr, fora]); document.addEventListener('pointerdown', fora, { passive: true });
  }

  // ---------- 16. bolinhas que caem nas faixas (Para onde vai › Natureza › Tamanho dos gastos) ----------
  // Cada bolinha é uma compra do período; a área é o valor. Elas caem e empilham por faixa de valor ou por grupo, e a
  // altura da pilha mostra que poucas compras grandes pesam tanto quanto muitas pequenas. Toque (ou passe o mouse) numa
  // bolinha para ver a compra; setas do teclado andam entre as colunas.
  function bolinhasFaixas(box) {
    if (!uma(box, 'bl')) return;
    const J = json(box, 'j'); if (!J || !J.c || !J.c.length) return;
    const FX = J.fx, GR = J.gr, H = 250, BASE = 42;
    const cv = document.createElement('canvas'); cv.className = 'mi-bl-cv'; cv.height = H; cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', `Bolinhas: ${J.c.length} compras por faixa de valor`);
    cv.tabIndex = 0;
    const barra = document.createElement('div'); barra.className = 'chips mi-bl-modo'; barra.setAttribute('role', 'group'); barra.setAttribute('aria-label', 'Agrupar as bolinhas');
    barra.innerHTML = '<button type="button" class="chip on" data-m="0" aria-pressed="true">' + icone('barras') + 'Por tamanho</button><button type="button" class="chip" data-m="1" aria-pressed="false">' + icone('camadas') + 'Por grupo</button>';
    const cap = document.createElement('div'); cap.className = 'mi-bl-cap'; cap.setAttribute('aria-live', 'polite');
    const DICA = `Cada bolinha é uma compra${J.amostra ? ` (${J.c.length} de ${J.n}, as maiores e uma amostra das outras)` : ''}; o tamanho é o valor. Toque numa para ver.`;
    cap.textContent = DICA;
    box.append(cv, barra, cap);
    const g = cv.getContext && cv.getContext('2d'); if (!g) return;
    const L = J.c.map((x, i) => ({ v: x[0], fx: x[1], gr: x[2], d: x[3], m: x[4], i, x: 0, y: 0, vx: 0, vy: 0, r: 3 }));
    let W = 340, dpr = 1, modo = 0, sel = null, rodando = false, t = 0, seed = 7;
    const rn = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const nCol = () => (modo ? GR.length : FX.length), col = (b) => (modo ? b.gr : b.fx);
    const cor = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || '#2F5D8A';
    const raios = () => {
      const Hh = H - BASE - 26, somaV = L.reduce((s, b) => s + b.v, 0) || 1;
      const maxCol = (n, f) => { const s = new Array(n).fill(0); L.forEach((b) => { s[f(b)] += b.v; }); return Math.max(...s, 1); };
      const k2 = Math.min(0.5 * W * Hh / (Math.PI * somaV), 0.55 * (W / FX.length) * Hh / (Math.PI * maxCol(FX.length, (b) => b.fx)), 0.55 * (W / GR.length) * Hh / (Math.PI * maxCol(GR.length, (b) => b.gr)));
      const k = Math.sqrt(Math.max(k2, 0)), rmax = W / Math.max(FX.length, GR.length) / 2 - 3;
      L.forEach((b) => { b.r = clamp(k * Math.sqrt(b.v), 1.8, rmax); });
    };
    const tam = () => { const w = cv.getBoundingClientRect().width || box.clientWidth || 340; if (Math.abs(w - W) > 1 || !cv.width) { W = w; dpr = Math.min(2, root.devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr; raios(); } };
    const fmt = (v) => (v >= 10000 ? (v / 1000).toFixed(v >= 100000 ? 0 : 1).replace('.', ',') + 'k' : nf0.format(Math.round(v)));
    const desenha = () => {
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      const n = nCol(), cw = W / n, sub = cor('--sub'), txt = cor('--txt'), nomes = modo ? GR : FX;
      g.globalAlpha = 0.14; g.fillStyle = txt; for (let c = 1; c < n; c++) g.fillRect(c * cw - 0.5, 18, 1, H - BASE - 18); g.fillRect(0, H - BASE, W, 1); g.globalAlpha = 1;
      const cs = ['--cat0', '--cat1', '--cat2', '--cat3', '--cat5', '--cat4'].map(cor);
      L.forEach((b) => { g.fillStyle = cs[col(b) % cs.length]; g.globalAlpha = sel && sel !== b ? 0.3 : 0.88; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 6.2832); g.fill(); });
      if (sel) { g.globalAlpha = 1; g.strokeStyle = txt; g.lineWidth = 2; g.beginPath(); g.arc(sel.x, sel.y, sel.r + 2, 0, 6.2832); g.stroke(); }
      g.globalAlpha = 1; g.textAlign = 'center';
      for (let c = 0; c < n; c++) {
        const it = L.filter((b) => col(b) === c), s = ((modo ? J.vg : J.vf) || [])[c] === undefined ? it.reduce((a, b) => a + b.v, 0) : (modo ? J.vg : J.vf)[c], cx = c * cw + cw / 2;
        g.font = '600 11px system-ui, sans-serif'; g.fillStyle = sub; g.fillText(String(nomes[c]).slice(0, cw < 70 ? 9 : 18), cx, H - BASE + 15);
        g.font = '700 12px system-ui, sans-serif'; g.fillStyle = txt; g.fillText(fmt(s), cx, H - BASE + 30);
        g.font = '600 11px system-ui, sans-serif'; g.fillStyle = sub; g.fillText(((modo ? J.ng : J.nf) || [])[c] === undefined ? it.length + '×' : (modo ? J.ng : J.nf)[c] + '×', cx, H - 1);   // v1.18 · a contagem é a de verdade, não a da amostra
      }
    };
    const solta = () => { const n = nCol(), cw = W / n; L.forEach((b, i) => { const c = col(b); b.x = c * cw + cw / 2 + (rn() - 0.5) * Math.max(0, cw - 2 * b.r); b.y = -20 - i * 6 - rn() * 30; b.vx = 0; b.vy = 0; }); t = 0; };
    const passo = (dt) => {
      const n = nCol(), cw = W / n, h = dt / 3, chao = H - BASE;
      for (let s = 0; s < 3; s++) {
        L.forEach((b) => {
          b.vy += 1500 * h; b.vx *= 0.99; b.x += b.vx * h; b.y += b.vy * h;
          const c = col(b), lo = c * cw + b.r + 1, hi = (c + 1) * cw - b.r - 1;
          if (b.y > 18) { if (b.x < lo) { b.x = lo; b.vx = Math.abs(b.vx) * 0.3; } if (b.x > hi) { b.x = hi; b.vx = -Math.abs(b.vx) * 0.3; } } else b.x += ((c * cw + cw / 2) - b.x) * 0.08;
          if (b.y > chao - b.r) { b.y = chao - b.r; b.vy *= -0.2; b.vx *= 0.8; }
        });
        for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
          const a = L[i], b = L[j], dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, rr = a.r + b.r;
          if (d2 < rr * rr && d2 > 0.0001) { const d = Math.sqrt(d2), o = (rr - d) / 2, nx = dx / d, ny = dy / d; a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o; const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; if (rv < 0) { const im = rv * 0.6; a.vx += nx * im; a.vy += ny * im; b.vx -= nx * im; b.vy -= ny * im; } }
        }
      }
      t += dt;
    };
    const quadro = (dt) => { if (!cv.isConnected) { rodando = false; return true; } passo(dt); desenha(); const fim = t > 7; if (fim) rodando = false; return fim; };   // v1.17 · para quando a tela redesenha
    const roda = () => {
      tam(); solta();
      if (M().calmo()) { for (let k = 0; k < 360; k++) passo(1 / 60); desenha(); return; }
      if (!rodando) { rodando = true; M().anima(quadro); }
    };
    const legenda = (b) => {
      if (!b) { cap.textContent = DICA; return; }
      cap.innerHTML = `<b>${brl2(b.v)}</b> · ${String(b.d).replace(/[<>&]/g, '')} · ${String(b.m || '').split('-').reverse().join('/')} · ${String(modo ? GR[b.gr] : FX[b.fx]).replace(/[<>&]/g, '')}`;
    };
    const acha = (e) => { const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * W / (r.width || W), y = (e.clientY - r.top) * H / (r.height || H); let best = null, bd = 1e9; L.forEach((b) => { const d = Math.hypot(b.x - x, b.y - y) - b.r; if (d < bd) { bd = d; best = b; } }); return bd < 8 ? best : null; };
    cv.addEventListener('pointermove', (e) => { if (!mouse(e)) return; const b = acha(e); if (b !== sel) { sel = b; legenda(b); if (!rodando) desenha(); } });
    cv.addEventListener('pointerleave', (e) => { if (mouse(e) && sel) { sel = null; legenda(null); if (!rodando) desenha(); } });
    cv.addEventListener('click', (e) => { const b = acha(e); sel = b && b !== sel ? b : null; legenda(sel); if (sel) M().buzz(4); if (!rodando) desenha(); });
    cv.addEventListener('keydown', (e) => {
      const ord = L.slice().sort((a, b) => col(a) - col(b) || b.v - a.v), k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (k) { e.preventDefault(); const i = sel ? ord.indexOf(sel) : (k > 0 ? -1 : ord.length); sel = ord[clamp(i + k, 0, ord.length - 1)]; legenda(sel); if (!rodando) desenha(); }
      else if (e.key === 'Escape') { sel = null; legenda(null); if (!rodando) desenha(); }
    });
    barra.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-m]'); if (!b) return; e.preventDefault();
      modo = +b.dataset.m; $$('button', barra).forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
      cv.setAttribute('aria-label', `Bolinhas: ${J.c.length} compras por ${modo ? 'grupo' : 'faixa de valor'}`);
      M().buzz(6);
      if (M().calmo()) { roda(); return; }
      L.forEach((q) => { q.vy = -700 - Math.random() * 300; }); t = 0;
      if (!rodando) { rodando = true; M().anima(quadro); }
    });
    if (typeof ResizeObserver !== 'undefined') { const ro = new ResizeObserver(() => { if (!cv.isConnected) { ro.disconnect(); return; } const w = cv.getBoundingClientRect().width; if (w && Math.abs(w - W) > 2) roda(); }); ro.observe(cv); }
    quandoVisivel(cv, roda);
  }

  // ---------- 19. moedinhas correndo nas fitas (Fluxo do dinheiro), como no mockup ----------
  // Cada fita leva moedas proporcionais ao dinheiro que passa (mais e mais rápidas onde vai mais). Elas nascem e somem
  // suavemente nas pontas. Com um caminho escolhido (toque ou mouse), só as moedas dele correm, douradas.
  function moedasFluxo(sv) {
    if (!uma(sv, 'fx') || M().calmo()) return;
    const NS2 = 'http://www.w3.org/2000/svg';
    let camada = null, fitas = [], assin = '';
    const monta = () => {
      const ps = $$('.fx-corre', sv), chave = ps.map((p) => p.getAttribute('data-k')).join('|');
      if (chave === assin && camada && camada.isConnected) return;
      assin = chave;
      if (camada) camada.remove();
      camada = document.createElementNS(NS2, 'g'); camada.setAttribute('class', 'mi-fx-m'); camada.setAttribute('pointer-events', 'none');
      const gc = $('.fx-gc', sv); if (gc && gc.nextSibling) sv.insertBefore(camada, gc.nextSibling); else sv.append(camada);
      fitas = ps.map((p) => {
        let L = 0; try { L = p.getTotalLength(); } catch (e) { L = 0; }
        const q = clamp(+p.getAttribute('data-q') || 0.05, 0.005, 1), n = Math.max(2, Math.round(q * 24)), moe = [];
        for (let i = 0; i < n; i++) { const c = document.createElementNS(NS2, 'circle'); c.setAttribute('r', '2.6'); c.setAttribute('class', 'mi-fx-c'); camada.append(c); moe.push({ t: i / n + Math.random() * 0.1, el: c }); }
        return { p, L, q, moe };
      });
      sv.classList.add('mi-fx-on');
    };
    let ult = 0, vivo = true;
    const pinta = () => {
      const foco = sv.classList.contains('foco');
      fitas.forEach((f) => {
        const on = f.p.classList.contains('on'), vis = !foco || on;
        f.moe.forEach((m) => {
          if (!vis || !f.L) { m.el.style.opacity = '0'; return; }
          const pt = f.p.getPointAtLength(m.t * f.L);
          m.el.setAttribute('cx', pt.x.toFixed(1)); m.el.setAttribute('cy', pt.y.toFixed(1));
          m.el.setAttribute('class', 'mi-fx-c' + (foco && on ? ' ouro' : ''));
          m.el.style.opacity = (Math.sin(m.t * Math.PI) * 0.9 + 0.1).toFixed(2);
        });
      });
    };
    let visivel = true;
    if (typeof IntersectionObserver !== 'undefined') new IntersectionObserver((es) => { visivel = es[0].isIntersecting; if (visivel && !vivo && sv.isConnected) liga(); }).observe(sv);
    const loop = (dt) => {
      if (!sv.isConnected) { vivo = false; return true; }
      if (!visivel) { vivo = false; return true; }
      ult += dt; if (ult > 0.8 || !camada) { ult = 0; monta(); }
      fitas.forEach((f) => f.moe.forEach((m) => { m.t += Math.min(dt, 0.05) * (0.18 + f.q * 0.9); if (m.t > 1) m.t -= 1; }));
      pinta(); return false;
    };
    const liga = () => { vivo = true; monta(); M().anima(loop); };
    liga();
  }

  // ---------- 18. calendário que vira de lado e abre o dia (Hoje › Gastos por dia e Mapa de calor) ----------
  // Arrastar o calendário para o lado (dedo ou mouse) vira a página para o mês anterior ou o seguinte, usando o mesmo
  // seletor de mês do topo; sem seletor, a página volta com elasticidade. No teclado: PageUp e PageDown.
  // Tocar num dia continua abrindo o detalhe dele: no celular ele sobe numa folha que se fecha puxando para baixo.
  const calUlt = { mes: '', sel: '', vira: 0, t: 0 };
  function calendarioVira(cal) {
    if (!uma(cal, 'cal')) return;
    const dias = $$('.dia[data-an^="calor:dia:"]', cal); if (!dias.length) return;
    const chave = (el) => el.dataset.an.slice(10), mes = chave(dias[0]).slice(0, 7), selEl = $('.dia.sel', cal), sel = selEl ? chave(selEl) : '';
    const botao = (k) => document.querySelector(`.seletor [data-mes="${k}"]`) || document.querySelector(`[data-mes="${k}"]:not([data-mes="0"])`);
    cal.classList.add('mi-cal');
    if (!cal.hasAttribute('tabindex')) cal.tabIndex = 0;
    cal.setAttribute('aria-roledescription', 'calendário: arraste para o lado ou use PageUp e PageDown para trocar o mês');
    // entrada depois de virar: a página nova chega do lado de onde o dedo puxou
    if (calUlt.vira && Date.now() - calUlt.t < 1600 && mes !== calUlt.mes && !M().calmo() && cal.animate) {
      const de = calUlt.vira > 0 ? 70 : -70;
      cal.animate([{ transform: `perspective(900px) rotateY(${de}deg)`, opacity: 0.2 }, { transform: `perspective(900px) rotateY(${-de * 0.08}deg)`, opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], { duration: 460, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
    // o dia que acabou de ser escolhido abre: o quadrado pula e o detalhe vira para a frente
    if (sel && sel !== calUlt.sel && !M().calmo()) {
      if (selEl.animate) selEl.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)', offset: 0.4 }, { transform: 'scale(1)' }], { duration: 360, easing: 'cubic-bezier(.3,1.4,.5,1)' });
      const lado = cal.closest('.cl-w') && $('.cl-b', cal.closest('.cl-w'));
      if (lado && lado.animate) lado.animate([{ transform: 'perspective(900px) rotateY(-80deg)', transformOrigin: 'left center', opacity: 0 }, { transform: 'none', transformOrigin: 'left center', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
    calUlt.mes = mes; calUlt.sel = sel; calUlt.vira = 0;
    const vira = (dir) => {
      const b = botao(dir > 0 ? 1 : -1);
      if (!b) { elastico(dir); return; }
      calUlt.vira = dir; calUlt.t = Date.now(); M().buzz(8);
      if (M().calmo() || !cal.animate) { b.click(); return; }
      const a = cal.animate([{ transform: cal.style.transform || 'none' }, { transform: `perspective(900px) rotateY(${dir > 0 ? -88 : 88}deg)`, opacity: 0.2 }], { duration: 200, easing: 'ease-in', fill: 'forwards' });
      let ja = false; const vai = () => { if (ja) return; ja = true; b.click(); };
      a.onfinish = vai; setTimeout(vai, 260);
    };
    const elastico = (dir) => {
      M().buzz([4, 30, 4]);
      if (M().calmo() || !cal.animate) { cal.style.transform = ''; return; }
      const d = dir > 0 ? -1 : 1, de = cal.style.transform || 'none'; cal.style.transform = '';
      cal.animate([{ transform: de }, { transform: `translateX(${d * 18}px) perspective(900px) rotateY(${-d * 10}deg)` }, { transform: `translateX(${-d * 6}px)` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.3,1.3,.5,1)' });
    };
    let x0 = 0, y0 = 0, arr = false, foi = false, id = null;
    cal.addEventListener('pointerdown', (e) => { if (e.button > 0) return; x0 = e.clientX; y0 = e.clientY; arr = false; foi = false; id = e.pointerId; });
    cal.addEventListener('pointermove', (e) => {
      if (id !== e.pointerId || (mouse(e) && !e.buttons)) return;
      const dx = e.clientX - x0, dy = e.clientY - y0;
      if (!arr) { if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.4) { arr = true; foi = true; try { cal.setPointerCapture(e.pointerId); } catch (er) { /* */ } cal.classList.add('mi-cal-arr'); } else return; }
      const w = cal.clientWidth || 320, f = clamp(dx / w, -1, 1);
      if (!M().calmo()) cal.style.transform = `translateX(${(dx * 0.25).toFixed(1)}px) perspective(900px) rotateY(${(f * 55).toFixed(1)}deg)`;
    });
    const fim = (e) => {
      if (id !== e.pointerId) return; id = null;
      if (!arr) return; arr = false; cal.classList.remove('mi-cal-arr');
      const dx = e.clientX - x0, w = cal.clientWidth || 320;
      if (Math.abs(dx) > w * 0.22) vira(dx < 0 ? 1 : -1); else elastico(dx < 0 ? 1 : -1);
      setTimeout(() => { foi = false; }, 350);
    };
    cal.addEventListener('pointerup', fim); cal.addEventListener('pointercancel', fim);
    cal.addEventListener('click', (e) => { if (foi) { foi = false; e.stopPropagation(); e.preventDefault(); } }, true);
    cal.addEventListener('keydown', (e) => { if (e.key === 'PageDown') { e.preventDefault(); vira(1); } else if (e.key === 'PageUp') { e.preventDefault(); vira(-1); } });
  }
  // folha do dia (celular): o detalhe que aparece embaixo do calendário sobe como uma folha; puxar para baixo, tocar
  // fora ou Esc fecha (o mesmo que tocar de novo no dia)
  function folhaDia(el) {
    if (!uma(el, 'fo')) return;
    const w = el.closest('.cl-w'), selEl = w && $('.dia.sel', w); if (!selEl) return;
    const fundo = document.createElement('div'); fundo.className = 'mi-folha-fundo';
    // a folha vai para o fim do body (um pai com transform prenderia o position: fixed) e some quando a tela redesenha
    const lugar = document.createComment('folha do dia'); el.before(lugar);
    const tira = () => { clearInterval(vigia); document.removeEventListener('keydown', esc); fundo.remove(); el.remove(); lugar.remove(); };   // v1.17 · tira o Esc junto
    const vigia = setInterval(() => { if (!selEl.isConnected) tira(); }, 400);
    const fecha = () => { const ok = selEl.isConnected; tira(); if (ok) selEl.click(); };
    document.body.append(fundo, el); el.classList.add('mi-folha'); el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Compras do dia');
    const al = document.createElement('button'); al.type = 'button'; al.className = 'mi-folha-al'; al.setAttribute('aria-label', 'Fechar o dia'); el.prepend(al);
    al.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); fecha(); });
    fundo.addEventListener('click', (e) => { e.preventDefault(); fecha(); });
    if (!M().calmo() && el.animate) { el.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' }); fundo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240 }); }
    const esc = (e) => { if (e.key === 'Escape' && el.isConnected) { e.preventDefault(); fecha(); } if (!el.isConnected) document.removeEventListener('keydown', esc); };
    document.addEventListener('keydown', esc);
    let y0 = 0, dy = 0, id = null;
    el.addEventListener('pointerdown', (e) => { if (el.scrollTop > 0 || e.button > 0) return; y0 = e.clientY; dy = 0; id = e.pointerId; });
    el.addEventListener('pointermove', (e) => { if (id !== e.pointerId) return; dy = Math.max(0, e.clientY - y0); if (dy > 6) { el.style.transition = 'none'; el.style.transform = `translateY(${dy}px)`; fundo.style.opacity = String(clamp(1 - dy / 300, 0, 1)); } });
    const solta = (e) => {
      if (id !== e.pointerId) return; id = null;
      if (dy > 90) { M().buzz(6); el.style.transition = 'transform .18s ease-in'; el.style.transform = 'translateY(110%)'; setTimeout(fecha, 170); }
      else { el.style.transition = 'transform .3s cubic-bezier(.3,1.3,.5,1)'; el.style.transform = ''; fundo.style.opacity = ''; }
    };
    el.addEventListener('pointerup', solta); el.addEventListener('pointercancel', solta);
    try { al.focus({ preventScroll: true }); } catch (er) { /* */ }
  }

  // ---------- 12. leque de cenários que cai como chuva (Monte Carlo da Liberdade e do Consolidado) ----------
  // Os cenários saem de hoje um a um, como riscos de chuva, e depois o leque (faixa de 80% e a mediana) aparece por cima.
  // O contador mostra quantos já terminaram chegando na meta. "Rodar de novo" repete.
  function chuvaMc(sv) {
    if (!uma(sv, 'mc')) return;
    const cs = $$('.mc-c', sv); if (!cs.length) return;
    const lq = $$('.mc-lq', sv), N = cs.length, ano = sv.dataset.ano || '';
    const baseLq = lq.map((l) => parseFloat(l.getAttribute('opacity') || '1') || 1);
    const cap = capDepois(sv, 'mi-mc-cap');
    cap.innerHTML = '<span class="mi-mc-c"></span><button type="button" class="btn peq mi-mc-b">' + icone('play') + `Rodar ${N} cenários</button>`;
    const cnt = $('.mi-mc-c', cap), bt = $('.mi-mc-b', cap);
    const PASSO = 0.011, DUR = 0.55, T1 = N * PASSO + DUR;
    const conta = (ok, feitos) => { cnt.innerHTML = !feitos ? 'Rodando…' : `<b>${ok} de ${feitos}</b> chegam na meta${ano && feitos === N ? ' até ' + ano : ''}`; };
    const okTotal = cs.filter((c) => c.classList.contains('ok')).length;
    const fim = () => { sv.classList.remove('mi-mc-rodando'); sv.classList.add('mi-mc-dim'); cs.forEach((c) => { c.style.opacity = ''; c.style.strokeDasharray = ''; c.style.strokeDashoffset = ''; }); lq.forEach((l) => { l.style.opacity = ''; }); conta(okTotal, N); };
    let cab = null, para = null;
    const roda = () => {
      if (para) para();
      if (M().calmo()) { fim(); return; }
      const lens = cs.map((c) => { try { return c.getTotalLength() || 600; } catch (e) { return 600; } });
      sv.classList.add('mi-mc-rodando'); sv.classList.remove('mi-mc-dim');
      if (cab) cab.remove(); cab = nsEl('g', { class: 'mi-mc-cab' }); sv.append(cab);
      const dots = cs.map((c) => { const d = nsEl('circle', { r: 2.2, class: c.classList.contains('ok') ? 'ok' : 'no' }); d.style.display = 'none'; cab.append(d); return d; });
      cs.forEach((c, i) => { c.style.strokeDasharray = lens[i]; c.style.strokeDashoffset = lens[i]; c.style.opacity = '0'; });
      lq.forEach((l) => { l.style.opacity = '0'; });
      let t = 0, vivo = true, ultimo = -1;
      para = () => { vivo = false; para = null; };
      M().buzz(6);
      M().anima((dt) => {
        if (!vivo) return true;
        t += dt;
        const f2 = clamp((t - T1 - 0.2) / 0.9, 0, 1);
        let ok = 0, feitos = 0;
        cs.forEach((c, i) => {
          const k = clamp((t - i * PASSO) / DUR, 0, 1);
          if (k <= 0) return;
          c.style.opacity = String(1 - f2 * 0.75);
          c.style.strokeDashoffset = String(lens[i] * (1 - k));
          const d = dots[i];
          if (k < 1) { let p; try { p = c.getPointAtLength(lens[i] * k); } catch (e) { p = null; } if (p) { d.style.display = ''; d.setAttribute('cx', p.x.toFixed(1)); d.setAttribute('cy', p.y.toFixed(1)); } }
          else { d.style.display = 'none'; feitos++; if (c.classList.contains('ok')) ok++; }
        });
        lq.forEach((l, i) => { l.style.opacity = String(baseLq[i] * f2); });
        if (feitos !== ultimo) { ultimo = feitos; conta(ok, feitos); if (feitos && feitos % 20 === 0) M().buzz(2); }
        if (t > T1 + 1.2) { vivo = false; para = null; if (cab) { cab.remove(); cab = null; } fim(); M().buzz([6, 30, 12]); return true; }
        return false;
      });
    };
    bt.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); roda(); });
    fim();
    quandoVisivel(sv, roda);
  }

  // ====================================================================== v0.81
  const MES3 = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const somaMes = (m, k) => { const a = +m.slice(0, 4), b = +m.slice(5, 7) - 1 + k; return (a + Math.floor(b / 12)) + '-' + String(((b % 12) + 12) % 12 + 1).padStart(2, '0'); };
  const icone = (k) => (root.IconesSvg ? root.IconesSvg.svg(k) : '');

  // ---------- 21. linhas que deslizam e se abrem (Explorar › Grupos e lista do Extrato) ----------
  // Arrastar a linha para a esquerda (dedo ou mouse) mostra as ações; ← e → fazem o mesmo no teclado; Esc fecha.
  // acoes: [{ t: 'Limite', ic: 'meta', cor: 'var(--acento)', f: () => {} }]
  function deslizaLinha(row, acoes) {
    if (!acoes.length) return null;
    // uma linha copiada de um render anterior pode chegar com a faixa velha (sem os ouvintes): sai antes de pôr a nova
    $$(':scope > .dz-ac', row).forEach((v) => v.parentNode.removeChild(v));
    const ac = document.createElement('div'); ac.className = 'dz-ac';
    ac.innerHTML = acoes.map((a, i) => `<button type="button" tabindex="-1" data-dzi="${i}" style="--dzc:${a.cor}">${icone(a.ic)}<span>${a.t}</span></button>`).join('');
    row.appendChild(ac); row.classList.add('dz');
    const A = 74 * acoes.length;
    const m = new (M().Mola)(0, { k: 300, c: 26, eps: 0.1, on: (v) => { row.style.setProperty('--dx', v.toFixed(1) + 'px'); ac.style.setProperty('--dq', clamp(-v / A, 0, 1).toFixed(3)); } });
    const abre = (sim) => { m.para(sim ? -A : 0, 0); row.classList.toggle('dz-on', sim); $$('button', ac).forEach((b) => { b.tabIndex = sim ? 0 : -1; }); };
    let ini = 0, x0 = 0, arr = false, iy = 0;
    M().arrasta(row, {
      down: (p, e) => { if (e.target.closest('.dz-ac, input, select, textarea')) return false; ini = p.x; iy = p.y; x0 = m.t; arr = false; return undefined; },
      move: (p) => { const d = p.x - ini; if (!arr && Math.abs(d) > 8 && Math.abs(d) > Math.abs(p.y - iy)) { arr = true; row.classList.add('dz-arr'); } if (!arr) return; let v = x0 + d; if (v > 0) v *= 0.25; if (v < -A) v = -A + (v + A) * 0.25; m.por(v); },
      up: () => { row.classList.remove('dz-arr'); if (!arr) return; row._dzArr = Date.now(); const sim = m.x < -A / 2; if (sim !== (m.t !== 0)) M().buzz(5); abre(sim); }
    });
    // o clique logo depois de arrastar (ou com as ações abertas) não abre a linha
    row.addEventListener('click', (e) => {
      if (e.target.closest('.dz-ac')) return;
      if (Date.now() - (row._dzArr || 0) < 350) { e.stopPropagation(); e.preventDefault(); return; }
      if (m.t !== 0) { e.stopPropagation(); e.preventDefault(); abre(false); }
    }, true);
    ac.addEventListener('click', (e) => { const b = e.target.closest('[data-dzi]'); if (!b) return; e.stopPropagation(); e.preventDefault(); const a = acoes[+b.dataset.dzi]; if (root.IconesSvg && b.querySelector('svg')) root.IconesSvg.mexe(b.querySelector('svg'), a.ic); M().buzz(6); abre(false); a.f(); });
    row.addEventListener('keydown', (e) => {
      if (e.target !== row) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); abre(true); } else if ((e.key === 'ArrowRight' || e.key === 'Escape') && m.t !== 0) { e.preventDefault(); abre(false); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); row.click(); }
    });
    if (!row.hasAttribute('tabindex')) row.tabIndex = 0;
    row.setAttribute('aria-keyshortcuts', 'ArrowLeft');
    return { abre };
  }
  // abre um painel embaixo da linha com altura em mola (fecha devolvendo a altura a zero)
  function gaveta(row, cls) {
    let x = row.nextElementSibling;
    if (!x || !x.classList.contains(cls)) { x = document.createElement('div'); x.className = cls; x.style.height = '0px'; row.after(x); }
    if (!x._mola) x._mola = new (M().Mola)(0, { k: 240, c: 24, eps: 0.3, on: (h) => { x.style.height = h <= 0.3 ? '0px' : h.toFixed(1) + 'px'; } });
    return x;
  }
  function gruposDesliza(lista, C) {
    $$('.gp-l[data-gnome]', lista).forEach((row) => {
      if (!uma(row, 'gs')) return;
      const nome = row.dataset.gnome, top = json(row, 'top') || [], lim = +row.dataset.lim || 0, junto = +row.dataset.n > 1;
      let modo = '';
      row.setAttribute('role', 'button'); row.setAttribute('aria-expanded', 'false');
      const mostra = (qual) => {
        const x = gaveta(row, 'gs-x');
        if (modo === qual) qual = '';
        modo = qual; row.setAttribute('aria-expanded', String(!!qual)); row.classList.toggle('gs-ab', !!qual);
        if (!qual) { x._mola.para(0); return; }
        if (qual === 'top') x.innerHTML = `<div class="gs-in">${top.length ? top.map(([d, q, v]) => `<div class="gs-it"><span>${C.esc(d)}</span><em>${q}</em><b>${brl2(v)}</b></div>`).join('') : '<div class="gs-it"><span>Sem compras para mostrar.</span></div>'}${+row.dataset.nt > top.length ? `<div class="gs-mais">e mais ${+row.dataset.nt - top.length} compras</div>` : ''}</div>`;
        else x.innerHTML = `<form class="gs-in gs-lim"><label>Limite de <b>${C.esc(nome)}</b> por mês<input class="campo" inputmode="decimal" placeholder="sem limite" value="${lim ? nf2.format(lim) : ''}"></label><button class="btn peq" type="submit">Salvar</button>${lim ? '<button class="btn peq sec" type="button" data-tira="1">Tirar</button>' : ''}<p class="gs-msg" aria-live="polite"></p></form>`;
        x._mola.para(x.scrollHeight);
        if (!M().calmo()) $$('.gs-it, .gs-lim > *', x).forEach((it, i) => it.animate([{ opacity: 0, transform: 'translateX(-12px)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: 40 + i * 60, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }));
        const fm = $('.gs-lim', x);
        if (fm) {
          const salva = (v) => { const L = root.Limites; if (!L) return; const err = L.definir(C.E.dados, nome, v); if (err) { $('.gs-msg', fm).textContent = err; M().buzz([10, 40, 10]); return; } M().buzz(12); C.mudou(); };
          fm.addEventListener('submit', (e) => { e.preventDefault(); salva($('input', fm).value); });
          const t = $('[data-tira]', fm); if (t) t.addEventListener('click', () => salva(''));
          setTimeout(() => { try { $('input', fm).focus({ preventScroll: true }); } catch (e) { /* */ } }, 60);
        }
      };
      const acoes = [{ t: 'Limite', ic: 'meta', cor: 'var(--acento)', f: () => mostra('lim') }];
      if (!junto) acoes.push({ t: 'Extrato', ic: 'extrato', cor: 'var(--cat4, var(--sub))', f: () => { const E = C.E; E.aba = 'lancamentos'; E.lista = 'gastos'; E.filtro = 'tudo'; E.fGrupo = nome; E.exPer = 'mes'; E.busca = ''; C.render(); if (C.rolarTopo) C.rolarTopo(); } });
      deslizaLinha(row, acoes);
      row.addEventListener('click', (e) => { if (e.defaultPrevented || e.target.closest('.dz-ac')) return; M().buzz(4); mostra('top'); });
    });
  }
  function extratoDesliza(card, C) {
    $$('.ex-l[data-gasto]', card).forEach((row) => {
      if (!uma(row, 'xd')) return;
      const grp = row.dataset.grp, E = C.E, acoes = [];
      if (grp && E.fGrupo !== grp) acoes.push({ t: 'Só ' + (grp.length > 9 ? grp.slice(0, 8) + '…' : grp), ic: 'camadas', cor: 'var(--acento)', f: () => { E.fGrupo = grp; C.render(); } });
      acoes.push({ t: 'Editar', ic: 'etiqueta', cor: 'var(--sub)', f: () => { row._dzArr = 0; row.click(); } });
      deslizaLinha(row, acoes);
    });
  }

  // ---------- 22. faixa do mês que filtra a lista (topo do Extrato) ----------
  // Os pedaços da faixa são botões (data-filtro, o mesmo filtro dos chips). Ao trocar, o pedaço escolhido pula e a lista entra deslizando.
  let feUlt = null;
  // v0.97 · igual ao protótipo: o pedaço tocado cresce empurrando os outros (flexGrow com mola k200 c20)
  // e a lista se reorganiza deslizando (FLIP de 420 ms): as posições são lidas no toque, antes de a tela redesenhar.
  let feFlex = null, feTops = null;
  function faixaExtrato(el) {
    if (!uma(el, 'fe')) return;
    const f = el.dataset.f || 'tudo', ant = feUlt; feUlt = f;
    const pcs = $$('.ex-barra i[data-filtro]', el);
    pcs.forEach((s) => s.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); s.click(); } }));
    // grava onde cada lançamento estava antes do clique (fase de captura: roda antes do redesenho)
    el.addEventListener('click', (e) => {
      if (!e.target.closest('[data-filtro]')) return;
      feFlex = {}; pcs.forEach((p) => { feFlex[p.dataset.k] = parseFloat(getComputedStyle(p).flexGrow) || 0; });
      const lista = el.parentElement && $('.ex-lista', el.parentElement);
      feTops = {};
      if (lista) $$('.ex-l[data-gasto]', lista).forEach((l) => { const r = l.getBoundingClientRect(); if (r.bottom > -200 && r.top < innerHeight + 200) feTops[l.dataset.gasto] = r.top; });
    }, true);
    const tot = pcs.reduce((a, p) => a + (+p.dataset.fx || 0), 0) || 1;
    const alvo = (p) => (f === 'tudo' ? +p.dataset.fx || 0 : p.dataset.k === f ? tot * 4 : tot * 0.05);
    const calmo = M().calmo();
    pcs.forEach((p) => {
      const de = feFlex && feFlex[p.dataset.k] !== undefined ? feFlex[p.dataset.k] : alvo(p), para = alvo(p);
      p.style.flexGrow = de;
      if (calmo || Math.abs(de - para) < 1e-6) { p.style.flexGrow = para; return; }
      new (M().Mola)(de, { k: 200, c: 20, eps: tot * 1e-4, on: (x) => { p.style.flexGrow = Math.max(0, x); } }).para(para);
    });
    const antesT = feTops; feFlex = null; feTops = null;
    if (ant === null || ant === f) return;
    M().buzz(5);
    if (calmo || !antesT) return;
    const lista = el.parentElement && $('.ex-lista', el.parentElement); if (!lista) return;
    let n = 0;
    $$('.ex-l[data-gasto]', lista).forEach((l) => {
      const r = l.getBoundingClientRect(); if (r.top > innerHeight + 100 || r.bottom < -100) return;
      const t0 = antesT[l.dataset.gasto];
      if (t0 !== undefined && Math.abs(t0 - r.top) > 0.5) l.animate([{ transform: `translateY(${t0 - r.top}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
      else if (t0 === undefined) l.animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: Math.min(n++, 10) * 20, fill: 'backwards' });
    });
  }

  // ---------- 23. bolinhas que flutuam e se empurram (Risco × retorno) ----------
  // Cada bolha flutua devagar em volta do lugar dela; arrastar uma (dedo ou mouse) empurra as vizinhas; soltar, ela volta.
  function bolhasFlutuam(svg) {
    if (!uma(svg, 'fl')) return;
    const vb = (svg.getAttribute('viewBox') || '0 0 300 200').split(/[\s,]+/).map(Number), W = vb[2], H = vb[3];
    const B = [];
    [...svg.children].filter((g) => g.tagName.toLowerCase() === 'g' && g.querySelector('circle')).forEach((g) => {
      const c = g.querySelector('circle'), x0 = +c.getAttribute('cx'), y0 = +c.getAttribute('cy'), R = +c.getAttribute('r') || 6;
      const w = nsEl('g', { class: 'fl-b' }); svg.insertBefore(w, g); w.appendChild(g);
      const nx = w.nextElementSibling; if (nx && nx.tagName.toLowerCase() === 'text' && !nx.querySelector('*')) w.appendChild(nx);   // o rótulo anda junto
      B.push({ w, x0, y0, x: x0, y: y0, vx: 0, vy: 0, R, ph: Math.random() * 6.3, e: 1, et: 1 });
    });
    if (B.length < 2) return;
    svg.classList.add('fl-on');
    let pega = null, t = 0, vis = false, ativo = false, moveu = false;
    const tick = (dt) => {
      dt = Math.min(dt, 0.033); t += dt; const cm = M().calmo();
      B.forEach((b) => {
        b.e += (b.et - b.e) * Math.min(1, dt * 12);
        if (b === pega) { b.vx = b.vy = 0; return; }
        const hx = b.x0 + (cm ? 0 : Math.sin(t * 0.7 + b.ph) * 2.2), hy = b.y0 + (cm ? 0 : Math.cos(t * 0.9 + b.ph) * 2.2);
        b.vx += (-90 * (b.x - hx) - 9 * b.vx) * dt; b.vy += (-90 * (b.y - hy) - 9 * b.vy) * dt;
      });
      if (pega) for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
        const a = B[i], b = B[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, min = a.R * a.e + b.R * b.e + 3;
        if (d < min && (a === pega || b === pega || d < min * 0.8)) { const o = (min - d) * 18 * dt * 60; if (a !== pega) { a.vx -= dx / d * o; a.vy -= dy / d * o; } if (b !== pega) { b.vx += dx / d * o; b.vy += dy / d * o; } }
      }
      let quieto = true;
      B.forEach((b) => { if (b !== pega) { b.x += b.vx * dt; b.y += b.vy * dt; } if (Math.abs(b.vx) + Math.abs(b.vy) > 0.5 || Math.abs(b.x - b.x0) > 0.6 || Math.abs(b.y - b.y0) > 0.6 || Math.abs(b.e - b.et) > 0.01) quieto = false;
        const s = b.e, tx = b.x - b.x0 * s, ty = b.y - b.y0 * s; b.w.setAttribute('transform', `translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${s.toFixed(3)})`); });
      const fim = !pega && !svg.isConnected ? true : !pega && (cm || !vis) && quieto;
      if (fim) ativo = false;
      return fim;
    };
    const liga = () => { if (!ativo) { ativo = true; M().anima(tick); } };
    if (typeof IntersectionObserver !== 'undefined') new IntersectionObserver((es) => { vis = es.some((e) => e.isIntersecting); if (vis) liga(); }).observe(svg);
    const pos = (p) => ({ x: p.x / p.w * W + vb[0], y: p.y / p.h * H + vb[1] });
    M().arrasta(svg, {
      down: (p) => { const q = pos(p); pega = B.find((b) => Math.hypot(b.x - q.x, b.y - q.y) < b.R * b.e + 8) || null; if (!pega) return false; moveu = false; pega.ix = q.x; pega.iy = q.y; pega.et = 1.3; svg.classList.add('fl-pega'); M().buzz(5); liga(); return undefined; },
      move: (p) => { if (!pega) return; const q = pos(p); if (!moveu && Math.hypot(q.x - pega.ix, q.y - pega.iy) > 5) moveu = true; if (moveu) { pega.x = clamp(q.x, vb[0] + 6, vb[0] + W - 6); pega.y = clamp(q.y, vb[1] + 6, vb[1] + H - 6); } },
      up: () => { if (!pega) return; pega.et = 1; if (moveu) svg._flArr = Date.now(); pega = null; svg.classList.remove('fl-pega'); liga(); }
    });
    // depois de arrastar, o clique não seleciona a classe
    svg.addEventListener('click', (e) => { if (Date.now() - (svg._flArr || 0) < 300) { e.stopPropagation(); e.preventDefault(); } }, true);
    // teclado: Tab passa pelas bolhas; as setas empurram a escolhida e Esc devolve
    B.forEach((b) => {
      b.w.setAttribute('tabindex', '0'); b.w.setAttribute('role', 'img');
      const tip = b.w.querySelector('[data-tip]'); if (tip) b.w.setAttribute('aria-label', String(tip.dataset.tip).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
      b.w.addEventListener('focus', () => { b.et = 1.25; liga(); }); b.w.addEventListener('blur', () => { b.et = 1; if (pega === b) pega = null; liga(); });
      b.w.addEventListener('keydown', (e) => {
        const d = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key];
        if (e.key === 'Escape') { pega = null; liga(); return; }
        if (!d) return; e.preventDefault(); if (pega !== b) { pega = b; } b.x = clamp(b.x + d[0], vb[0] + 6, vb[0] + W - 6); b.y = clamp(b.y + d[1], vb[1] + 6, vb[1] + H - 6); liga();
      });
    });
    liga();
  }
  // Peso × parte do risco (barras): tocar ou passar o mouse numa classe faz as duas barras pularem e diz quantas vezes o risco pesa mais que o dinheiro
  function pesoRisco(el) {
    if (!uma(el, 'pp')) return;
    const cap = capDepois(el, 'mi-pp-cap'), orig = 'Toque numa classe para comparar o peso com a parte do risco.';
    cap.textContent = orig;
    const mostra = (row) => {
      $$('.co-p', el).forEach((r) => r.classList.toggle('pp-on', r === row));
      if (!row) { cap.textContent = orig; return; }
      const p = +row.dataset.pp, r = +row.dataset.pr, nome = txtHtml(row.dataset.pn || '');
      cap.innerHTML = `<b>${nome}</b>: ${(p * 100).toFixed(1).replace('.', ',')}% do dinheiro e ${(r * 100).toFixed(1).replace('.', ',')}% do risco` + (p > 0.001 ? ` (${(r / p).toFixed(1).replace('.', ',')} vez${r / p >= 1.95 ? 'es' : ''} o tamanho)` : '');
      if (!M().calmo()) $$('.co-pb b', row).forEach((b, i) => b.animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(1.6)' }, { transform: 'none' }], { duration: 380, delay: i * 70, easing: 'cubic-bezier(.3,1.4,.5,1)' }));
      M().buzz(4);
    };
    $$('.co-p', el).forEach((row) => {
      row.tabIndex = 0;
      row.addEventListener('click', () => mostra(row.classList.contains('pp-on') ? null : row));
      row.addEventListener('pointerenter', (e) => { if (mouse(e)) mostra(row); });
      row.addEventListener('focus', () => mostra(row));
      row.addEventListener('keydown', (e) => { if (e.key === 'Escape') mostra(null); });
    });
    el.addEventListener('pointerleave', (e) => { if (mouse(e)) mostra(null); });
  }

  // ---------- 24. minigráfico que abre ao segurar (saldo projetado de cada caixinha) ----------
  // Segurar o minigráfico (ou passar o mouse) faz ele crescer; passando o dedo lê cada mês; soltar volta ao tamanho de cartão.
  function sparkAbre(sv) {
    if (!uma(sv, 'sp')) return;
    const V = json(sv, 'j') || [], m0 = sv.dataset.m0 || ''; if (V.length < 3) return;
    const card = sv.parentElement, cap = document.createElement('div'); cap.className = 'mi-sp-cap'; cap.setAttribute('aria-live', 'polite'); sv.after(cap);
    const vb = (sv.getAttribute('viewBox') || '0 0 200 40').split(/\s+/).map(Number), cur = nsEl('line', { class: 'mi-sp-cl', y1: 0, y2: vb[3], 'vector-effect': 'non-scaling-stroke', opacity: 0 }); sv.appendChild(cur);
    const h = new (M().Mola)(0, { k: 230, c: 20, eps: 0.002, on: (q) => {
      // v0.97 · igual ao protótipo: o gráfico vai de 40 a 150 px e o cartão inteiro cresce 3% com sombra
      sv.style.height = (40 + q * 110).toFixed(1) + 'px'; sv.classList.toggle('mi-sp-ab', q > 0.02);
      if (card) { card.style.transform = q > 0.001 ? `scale(${(1 + q * 0.03).toFixed(4)})` : ''; card.style.boxShadow = q > 0.001 ? `0 ${(q * 18).toFixed(1)}px ${(q * 40).toFixed(1)}px -18px color-mix(in srgb, var(--txt) ${(q * 50).toFixed(0)}%, transparent)` : ''; card.style.position = q > 0.001 ? 'relative' : ''; card.style.zIndex = q > 0.001 ? '3' : ''; }
    } });
    const rot = (i) => (i === 0 ? 'hoje' : m0 ? (() => { const m = somaMes(m0, i - 1); return 'fim de ' + MES3[+m.slice(5) - 1] + '/' + m.slice(2, 4); })() : 'mês ' + i);
    const le = (fx) => { const i = clamp(Math.round(fx * (V.length - 1)), 0, V.length - 1), x = i / (V.length - 1) * vb[2]; cur.setAttribute('x1', x); cur.setAttribute('x2', x); cur.setAttribute('opacity', 1);
      const d = i ? V[i] - V[i - 1] : 0; cap.innerHTML = `<b>${rot(i)}</b>: ${brl(V[i])}${i && Math.abs(d) >= 1 ? ` <span class="${d >= 0 ? 'bom' : 'ruim'}">${d >= 0 ? '+' : '−'}${brl(Math.abs(d))}</span>` : ''}`; cap.classList.add('on'); };
    let tm = 0, aberto = false, segurou = 0;
    const abre = (p) => { aberto = true; sv.classList.add('noscroll'); M().buzz(10); h.para(1); le(p.x / p.w); };
    const fecha = () => { clearTimeout(tm); if (!aberto) return; aberto = false; sv.classList.remove('noscroll'); h.para(0); cur.setAttribute('opacity', 0); cap.classList.remove('on'); };
    sv.addEventListener('pointerenter', (e) => { if (mouse(e)) { const r = sv.getBoundingClientRect(); abre({ x: e.clientX - r.left, w: r.width }); } });
    sv.addEventListener('pointermove', (e) => { if (mouse(e) && aberto) { const r = sv.getBoundingClientRect(); le((e.clientX - r.left) / (r.width || 1)); } });
    sv.addEventListener('pointerleave', (e) => { if (mouse(e)) fecha(); });
    const alvo = card && card.tagName.toLowerCase() !== 'body' ? card : sv;
    const naSv = (e) => { const r = sv.getBoundingClientRect(); return { x: clamp(e.clientX - r.left, 0, r.width), w: r.width || 1 }; };
    let y0 = 0;
    M().arrasta(alvo, {
      down: (p, e) => { if (mouse(e)) return false; y0 = p.y; const q = naSv(e); tm = setTimeout(() => { segurou = Date.now(); abre(q); }, M().calmo() ? 0 : 280); return undefined; },
      move: (p, e) => { if (aberto) { const q = naSv(e); le(q.x / q.w); } else if (Math.abs(p.y - y0) > 12) clearTimeout(tm); },
      up: () => { clearTimeout(tm); if (aberto) fecha(); }
    });
    // segurar não abre o cartão ao soltar
    if (card) card.addEventListener('click', (e) => { if (Date.now() - segurou < 400) { e.stopPropagation(); e.preventDefault(); } }, true);
    sv.removeAttribute('aria-hidden'); sv.setAttribute('role', 'img'); sv.setAttribute('aria-label', 'Saldo projetado: ' + V.map((v, i) => rot(i) + ' ' + brl(v)).join(', '));
  }

  // ---------- 25. chips com bolha elástica (todos os grupos de botões com um ativo) e selo carimbado (compra marcada como paga) ----------
  // Ao trocar a escolha, uma bolha estica na direção do toque e depois alcança, como uma gota.
  const CHIPS = '.seg-graf, .seg-dir, .filtros, .ex-vis, .ex-chs, .lb-abas, .pp-meses, .ds-chips, .qd-filtro';
  const ATIVO = (b) => b.classList.contains('ativo') || b.classList.contains('sel') || b.classList.contains('on');
  const chipUlt = {};
  function bolhaChips(raiz) {
    const cont = {};
    $$(CHIPS, raiz).forEach((g) => {
      const bs = [...g.children].filter((b) => b.tagName === 'BUTTON'); if (bs.length < 2) return;
      const base = g.getAttribute('aria-label') || g.className.replace(/\s*mi-bolhando/g, ''), n = cont[base] = (cont[base] || 0) + 1, key = base + '#' + n;
      const i = bs.findIndex(ATIVO); if (i < 0) return;
      const ant = chipUlt[key]; chipUlt[key] = i;
      if (g._miBol === i) return; g._miBol = i;
      if (ant === undefined || ant === i || !bs[ant] || M().calmo() || !g.offsetParent) return;
      const nb = bs[i], ob = bs[ant], cor = getComputedStyle(nb).backgroundColor; if (!cor || cor === 'rgba(0, 0, 0, 0)' || cor === 'transparent') return;
      relativo(g);
      const bol = document.createElement('span'); bol.className = 'mi-bolha'; bol.style.background = cor; g.prepend(bol); g.classList.add('mi-bolhando');
      const lado = (b) => [b.offsetLeft, b.offsetLeft + b.offsetWidth, b.offsetTop, b.offsetHeight];
      const [l0, r0] = lado(ob), [l1, r1, t1, h1] = lado(nb), dir = l1 > l0;
      bol.style.top = t1 + 'px'; bol.style.height = h1 + 'px';
      let fim = 0;
      const pinta = () => { bol.style.left = L.x + 'px'; bol.style.width = Math.max(4, R.x - L.x) + 'px'; };
      const acaba = () => { if (++fim === 2) { bol.remove(); g.classList.remove('mi-bolhando'); } };
      const L = new (M().Mola)(l0, { k: dir ? 140 : 420, c: dir ? 18 : 30, eps: 0.3, on: pinta }), R = new (M().Mola)(r0, { k: dir ? 420 : 140, c: dir ? 30 : 18, eps: 0.3, on: pinta });
      pinta();
      const espera = (m, alvo) => { m.para(alvo); const f = () => { if (Math.abs(m.x - alvo) < 0.5 && Math.abs(m.v) < 1) { acaba(); return true; } return false; }; M().anima(f); };
      espera(L, l1); espera(R, r1);
      setTimeout(() => { if (bol.isConnected) { bol.remove(); g.classList.remove('mi-bolhando'); } }, 1400);
    });
  }
  let ctUlt = null;
  function seloPaga(raiz) {
    const its = $$('.ct-item[data-ct]', raiz); if (!its.length) { ctUlt = null; return; }
    const agora = new Set(its.filter((x) => x.classList.contains('sel')).map((x) => x.dataset.ct));
    const ant = ctUlt; ctUlt = agora; if (!ant) return;
    // v0.97 · igual ao protótipo: o selo PAGA desce girado (2,4× → 0,92 → 1 em 360 ms), a linha afunda 3 px e sobe poeira (14 grãos)
    let n = 0;
    its.forEach((x) => {
      if (!x.classList.contains('sel') || ant.has(x.dataset.ct) || x._miSelo) return; x._miSelo = true;
      const s = $('.selo', x) || $('.ck', x); if (!s) return;
      const atraso = Math.min(n++, 12) * 40;
      if (n === 1) M().buzz([30]);
      if (M().calmo()) return;
      s.animate([{ transform: 'rotate(-14deg) scale(2.4)', opacity: 0 }, { transform: 'rotate(-14deg) scale(.92)', opacity: 1, offset: 0.7 }, { transform: 'rotate(-14deg) scale(1)', opacity: 1 }], { duration: 360, delay: atraso, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'backwards' });
      setTimeout(() => {
        x.animate([{ transform: 'none' }, { transform: 'translateY(3px)' }, { transform: 'none' }], { duration: 180 });
        relativo(x);
        const sr = s.getBoundingClientRect(), pr = x.getBoundingClientRect(), cx = sr.left - pr.left + sr.width / 2, cy = sr.top - pr.top + sr.height / 2;
        for (let k = 0; k < 14; k++) {
          const d = document.createElement('i'); d.className = 'mi-po'; d.style.left = cx + 'px'; d.style.top = cy + 'px'; x.appendChild(d);
          const a = Math.random() * 6.28, v = 30 + Math.random() * 40;
          const an = d.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 0.7 }, { transform: `translate(calc(-50% + ${(Math.cos(a) * v).toFixed(1)}px),calc(-50% + ${(Math.sin(a) * v * 0.6).toFixed(1)}px)) scale(.3)`, opacity: 0 }], { duration: 500 + Math.random() * 300, easing: 'cubic-bezier(.2,.7,.3,1)' });
          an.onfinish = () => { if (d.parentNode) d.parentNode.removeChild(d); };
        }
      }, atraso + 250);
    });
  }

  // ---------- 26. marcos que crescem no centro (Liberdade › Marcos e Explorar › Marcos) ----------
  // O marco mais perto do dedo (ou do mouse) cresce; ← e → passam de um marco a outro; tocar num marco já alcançado comemora.
  function marcosCrescem(el) {
    if (!uma(el, 'mk')) return;
    const svg = el.tagName.toLowerCase() === 'svg' ? el : $('svg', el); if (!svg) return;
    const D = json(el, 'j') || [], cs = $$('circle.mk-c', svg); if (!D.length || cs.length !== D.length) return;
    const caixa = svg.parentElement, cap = capDepois(svg, 'mi-mk-cap');
    const ms = cs.map((c) => new (M().Mola)(1, { k: 260, c: 16, eps: 0.003, on: (s) => { c.style.transform = `scale(${s.toFixed(3)})`; } }));
    let at = -1;
    const proximo = Math.max(0, D.findIndex((d) => !d.ok));
    let vai = (i, quieto) => {
      i = clamp(i, 0, D.length - 1); if (i === at) return; at = i;
      ms.forEach((m, k) => m.para(k === i ? 1.9 : 1));
      cs.forEach((c, k) => c.classList.toggle('mk-on', k === i));
      const d = D[i]; cap.innerHTML = d.ok ? `<b>${d.r}</b>: já alcançado.` : `<b>${d.r}</b>: ${d.a ? 'daqui a ' + d.a : 'no caminho'}.`;
      if (!quieto) M().buzz(3);
    };
    const perto = (e) => { const q = noSvg(svg, e); let b = -1, bd = 1e9; D.forEach((d, k) => { const dd = Math.abs(d.x - q.x); if (dd < bd) { bd = dd; b = k; } }); return bd < 70 ? b : -1; };
    svg.addEventListener('pointermove', (e) => { const k = perto(e); if (k >= 0) vai(k); });
    svg.addEventListener('pointerdown', (e) => { const k = perto(e); if (k >= 0) vai(k); });
    svg.addEventListener('click', (e) => { const k = perto(e); if (k < 0 || !D[k].ok) return; const host = caixa.closest('.painel, section, .sl') || caixa; relativo(host);
      const r = cs[k].getBoundingClientRect(), pr = host.getBoundingClientRect(); M().confete(host, r.left - pr.left + r.width / 2, r.top - pr.top, 40); M().buzz(15); });
    svg.addEventListener('pointerleave', (e) => { if (mouse(e)) vai(proximo, true); });
    if (!el.hasAttribute('tabindex')) el.tabIndex = 0;
    el.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight');
    el.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') { e.preventDefault(); vai(at + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); vai(at - 1); } else if (e.key === 'Home') { e.preventDefault(); vai(0); } else if (e.key === 'End') { e.preventDefault(); vai(D.length - 1); } });
    // v0.97 · fileira de cartões como no mockup 25: o do centro cresce e o ícone dele pula; tocar num alcançado comemora
    const ICS = ['caixinha', 'cadeado', 'invest', 'casa', 'escudo', 'nuvem', 'brilho', 'sol', 'meta'];
    const fil = document.createElement('div'); fil.className = 'mk-r'; fil.setAttribute('role', 'list');
    fil.innerHTML = '<span class="mk-sp" aria-hidden="true"></span>' + D.map((d, i) => `<button type="button" class="mk-k${d.ok ? ' ok' : ''}" role="listitem" data-i="${i}"><span class="tile">${icone(ICS[i % ICS.length])}</span><b>${String(d.r).replace(/[<>&]/g, '')}</b><small>${d.ok ? 'alcançado' : d.a ? 'daqui a ' + String(d.a).replace(/[<>&]/g, '') : 'no caminho'}</small>${d.ok ? `<span class="mk-ck">${icone('ok')}</span>` : ''}</button>`).join('') + '<span class="mk-sp" aria-hidden="true"></span>';
    svg.before(fil);
    const ks = $$('.mk-k', fil); let atK = -1, deFila = false;
    const pintaK = () => {
      const c = fil.scrollLeft + fil.clientWidth / 2; let best = 0, bd = 1e9;
      ks.forEach((k, i) => { const m = k.offsetLeft + k.offsetWidth / 2, d = Math.abs(m - c), q = clamp(1 - d / 220, 0, 1); k.style.transform = `scale(${(0.84 + q * 0.18).toFixed(3)})`; k.style.opacity = (0.55 + q * 0.45).toFixed(2); if (d < bd) { bd = d; best = i; } });
      if (best !== atK) { atK = best; const sv2 = $('.tile svg', ks[best]); if (sv2 && root.IconesSvg) root.IconesSvg.mexe(sv2, 'pulo'); deFila = true; vai(best, true); deFila = false; M().buzz(3); }
    };
    fil.addEventListener('scroll', () => requestAnimationFrame(pintaK), { passive: true });
    const centra = (i, suave) => { const k = ks[i]; if (!k) return; fil.scrollTo({ left: k.offsetLeft + k.offsetWidth / 2 - fil.clientWidth / 2, behavior: suave && !M().calmo() ? 'smooth' : 'auto' }); };
    ks.forEach((k, i) => k.addEventListener('click', () => {
      centra(i, true);
      if (D[i].ok) { const host = caixa.closest('.painel, section, .sl') || caixa; relativo(host); const r = k.getBoundingClientRect(), pr = host.getBoundingClientRect(); M().confete(host, r.left - pr.left + r.width / 2, r.top - pr.top + 20, 40); M().buzz(15); }
    }));
    const vai0 = vai;
    vai = (i, quieto) => { vai0(i, quieto); if (!deFila && ks[at]) centra(at, true); };
    requestAnimationFrame(() => { centra(proximo, false); pintaK(); });
    // o próximo marco cresce sozinho quando o gráfico aparece
    quandoVisivel(el, () => setTimeout(() => vai(proximo, true), M().calmo() ? 0 : 700));
  }

  // ---------- melhorias de interface ----------
  // centavos menores: "R$ 1.234,56" vira "R$ 1.234" + ",56" menor (o texto continua o mesmo para quem lê ou copia)
  const RX_CT = /^(\s*−?-?R\$\s?[\d.]+)(,\d{2})(\s*)$/;
  function centavos(raiz) {
    if (typeof document === 'undefined' || !document.createTreeWalker) return;
    const w = document.createTreeWalker(raiz, 4), achou = [];
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const p = n.parentElement; if (!p || !RX_CT.test(n.nodeValue)) continue;
      if (p.closest('svg, textarea, select, option, .odo, [data-contar], .cts, .hero-val, [contenteditable]')) continue;
      achou.push(n);
    }
    achou.forEach((n) => { const m = n.nodeValue.match(RX_CT), s = document.createElement('span'); s.className = 'cts'; s.textContent = m[2]; const f = document.createDocumentFragment(); f.append(m[1], s); if (m[3]) f.append(m[3]); n.replaceWith(f); });
  }
  // v1.11 · "R$" e o número ficam juntos na mesma linha (antes um valor podia quebrar em "−R$" numa linha e "1.086" na outra)
  const RX_RS = /R\$ (?=[\d−-])/g;
  const RX_MIL = /(\d) (?=(mil|mi)\b)/g;   // e "956 mil" também não quebra
  function rsJunto(raiz) {
    if (typeof document === 'undefined' || !document.createTreeWalker) return;
    const w = document.createTreeWalker(raiz, 4), achou = [];
    for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeValue.indexOf('R$ ') >= 0 && n.parentElement && !n.parentElement.closest('textarea, [contenteditable]')) achou.push(n);
    achou.forEach((n) => { n.nodeValue = n.nodeValue.replace(RX_RS, 'R$\u00a0').replace(RX_MIL, '$1\u00a0'); });
  }
  // folhas: as janelas (dialog) fecham puxando a alça para baixo, com o dedo ou o mouse
  function folhasPuxam() {
    if (typeof document === 'undefined' || document._miFolhas) return; document._miFolhas = true;
    document.addEventListener('pointerdown', (e) => {
      const d = e.target.closest && e.target.closest('dialog[open]'); if (!d || e.button > 0 || e.target.closest('input, select, textarea, button, a, label, [contenteditable]')) return;
      const r = d.getBoundingClientRect(); if (e.clientY - r.top > 36 || d.classList.contains('qd-ver')) return;
      const y0 = e.clientY; let dy = 0;
      const mv = (ev) => { dy = Math.max(0, ev.clientY - y0); d.style.transform = `translateY(${dy}px)`; d.style.transition = 'none'; };
      const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
        if (dy > 90) { M().buzz(6); d.style.transition = 'transform .18s ease-in'; d.style.transform = `translateY(${r.height}px)`; setTimeout(() => { d.style.transform = ''; d.style.transition = ''; try { d.close(); } catch (er) { /* */ } }, M().calmo() ? 0 : 170); }
        else { d.style.transition = 'transform .32s cubic-bezier(.3,1.4,.5,1)'; d.style.transform = ''; setTimeout(() => { d.style.transition = ''; }, 340); } };
      document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
    });
  }
  // v0.94 · números que não cabem: um valor (muitas vezes negativo, o "−" ocupa espaço) que passa da caixa diminui a letra até caber,
  // no máximo até 60% do tamanho; quem rola de lado (tabelas) fica como está. Vale para telas, folhas e janelas.
  const RX_NUM = /^[−+-]?\s?(R\$\s?)?\d[\d.]*(,\d+)?(\s?(mil|mi|%|x|\/dia))?$/;
  const MIN_CABE = 0.6;
  // fator para a letra de um valor de largura "w" que passa "sobra" px da caixa (0.6 a 1)
  function fatorCabe(w, sobra) {
    if (!(w > 0) || !(sobra > 1)) return 1;
    return Math.max(MIN_CABE, Math.min(1, (w - sobra) / w * 0.97));
  }
  const textoNum = (el) => String(el.textContent || '').replace(/^[\s!✓▲▼•]+/, '').replace(/\s+/g, ' ').trim();
  function numerosCabem() {
    if (typeof document === 'undefined' || document._miCabe || typeof MutationObserver === 'undefined') return; document._miCabe = true;
    const RX_INL = /^(inline|contents)$/, PULA = 'svg, textarea, select, option, script, style, .mi-sem-cabe';
    const rolaLado = (el) => { const o = getComputedStyle(el).overflowX; return o === 'auto' || o === 'scroll'; };
    function achar() {
      const vistos = new Set(), w = document.createTreeWalker(document.body, 4);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        if (!/\d/.test(n.nodeValue)) continue;
        let el = n.parentElement; if (!el || vistos.has(el) || el.closest(PULA)) continue;
        if (!RX_NUM.test(textoNum(el))) continue;
        // sobe enquanto o pai ainda é o mesmo valor (ex.: "R$" + "47.078" + ",15")
        for (let i = 0; i < 3 && el.parentElement && el.parentElement.childElementCount <= 4 && RX_NUM.test(textoNum(el.parentElement)); i++) el = el.parentElement;
        vistos.add(el);
      }
      // fica só o de fora quando um está dentro do outro
      return [...vistos].filter((el) => { for (let p = el.parentElement; p; p = p.parentElement) if (vistos.has(p)) return false; return true; });
    }
    function medir(el) {
      if (!el.isConnected || !el.getClientRects().length) return null;
      const cs = getComputedStyle(el), px = parseFloat(cs.fontSize) || 0; if (!px) return null;
      if (!RX_INL.test(cs.display) && cs.overflowX !== 'visible' && !rolaLado(el) && el.scrollWidth > el.clientWidth + 1) return { el, px, f: fatorCabe(el.scrollWidth, el.scrollWidth - el.clientWidth) };
      let cx = el.parentElement; for (let i = 0; cx && i < 4 && RX_INL.test(getComputedStyle(cx).display); i++) cx = cx.parentElement;
      if (!cx || rolaLado(cx) || cx.scrollWidth <= cx.clientWidth + 1) return null;
      const r = el.getBoundingClientRect(), rc = cx.getBoundingClientRect(), cc = getComputedStyle(cx);
      const dir = rc.right - (parseFloat(cc.borderRightWidth) || 0) - (parseFloat(cc.paddingRight) || 0);
      const sobra = r.right - dir; return sobra > 1 ? { el, px, f: fatorCabe(r.width, sobra) } : null;
    }
    function campos() {
      document.querySelectorAll('input').forEach((i) => {
        if (i.dataset.miFs) { i.style.fontSize = ''; delete i.dataset.miFs; }
        if (!/^\s*[−-]/.test(i.value || '') || i.type === 'hidden' || !i.getClientRects().length) return;
        if (i.scrollWidth > i.clientWidth + 1) { const px = parseFloat(getComputedStyle(i).fontSize) || 0; if (px) { i.style.fontSize = (px * fatorCabe(i.scrollWidth, i.scrollWidth - i.clientWidth)).toFixed(1) + 'px'; i.dataset.miFs = '1'; } }
      });
    }
    let rodando = false;
    function passa() {
      rodando = true;
      try {
        document.querySelectorAll('[data-mi-fs]').forEach((el) => { el.style.fontSize = ''; el.removeAttribute('data-mi-fs'); });
        for (let volta = 0; volta < 2; volta++) {
          const med = achar().map(medir).filter(Boolean);
          if (!med.length) break;
          med.forEach((m) => { m.el.style.fontSize = (m.px * m.f).toFixed(1) + 'px'; m.el.setAttribute('data-mi-fs', ''); });
        }
        campos();
      } catch (e) { /* */ }
      setTimeout(() => { rodando = false; }, 0);
    }
    let pend = 0;
    const pede = (ms) => { if (pend || rodando || (Array.isArray(ms) && ms.every(naViva))) return; pend = setTimeout(() => { pend = 0; requestAnimationFrame(passa); }, 90); };
    new MutationObserver(pede).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['open', 'hidden'] });
    addEventListener('resize', pede); document.addEventListener('input', pede, true);
    pede();
  }
  // vibração curta ao trocar de aba, filtro ou escolha (sem vibração no aparelho, não faz nada)
  function vibraEscolhas() {
    if (typeof document === 'undefined' || document._miVibra) return; document._miVibra = true;
    document.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('.seg-graf button, .seg-dir button, .filtros button, .ex-vis button, .ex-ch, .ex-barra [data-filtro], .lb-abas button, .abas-int button, .menu-topo button, .ds-chips button, .pp-meses button');
      if (b && !ATIVO(b)) M().buzz(4);
    });
    document.addEventListener('submit', (e) => { if (e.target.closest && e.target.closest('dialog')) M().buzz(10); });
  }

  // v0.97 · ícones em todo lugar: um conjunto só (IconesSvg, traço 1,8). Entram sozinhos depois de cada render, nos títulos,
  // nos números, nos botões de ação, nos status e nas abas que ainda eram só texto. Onde o ícone já diz tudo, o texto sai.
  const semAc = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const TITULO_IC = [
    [/^ritmo|^projec|^previsao/, 'futuro'], [/gasto por grupo|^por grupo|^grupos|natureza|estratific|para onde vai/, 'camadas'],
    [/orcamento|tamanho dos gastos|^por dia|^por semana/, 'barras'], [/^parcela/, 'parcela'], [/^assinatura/, 'assin'],
    [/^caixinha|^deposito|divisao da renda/, 'caixinha'], [/^cart(oes|ao)|fatura/, 'cartao'], [/conta corrente|^patrimon|^saldo/, 'banco'],
    [/^fluxo/, 'fluxo'], [/calor/, 'calor'], [/liberdade|^meta|^marcos/, 'meta'], [/carteira|aporte|^invest|rebalanc/, 'invest'], [/^essencial/, 'casa'], [/^escolha/, 'coracao'],
    [/^risco/, 'escudo'], [/^saude/, 'saude'], [/custo de vida/, 'casa'], [/^pessoas|conjunta|dividir/, 'pessoas'],
    [/^previsto|^plano|virada|dias a frente|programad|proximos/, 'calendario'], [/^desejo/, 'coracao'], [/pendenc|lembrete|^avis/, 'sino'],
    [/monte carlo|cenario/, 'pontos'], [/historico|conferencia/, 'pendente'], [/^livre|pode gastar|sobra/, 'dinheiro'],
    [/^renda/, 'renda'], [/gasto real|^gastos?\b|extrato|lancamento/, 'extrato'], [/rigidez|fixo/, 'cadeado'], [/^nota|observ/, 'editar'],
    [/^hoje|este mes/, 'hoje'], [/reembolso|a receber/, 'reembolso'], [/^importar|exportar|backup/, 'nuvem'],
  ];
  const tituloIc = (t) => { const s = semAc(t); const a = TITULO_IC.find(([re]) => re.test(s)); return a ? a[1] : ''; };
  const GRAF_IC = { grupos: 'camadas', fluxo: 'fluxo', calor: 'calor', parcelas: 'parcela', plano: 'calendario', carteira: 'invest', saude: 'saude', risco: 'escudo' };
  const ACAO_IC = [[/^editar/, 'editar'], [/^(apagar|excluir|remover)/, 'apagar'], [/^filtr/, 'filtro'], [/^(\+|novo|nova|adicionar)/, 'mais'],
    [/^conferir/, 'conferido'], [/^desfazer/, 'voltar'], [/^cancelar/, 'fechar'], [/^(salvar|confirmar)/, 'ok'], [/^(ver|abrir) /, 'olho']];
  const STATUS_IC = [[/^em aberto/, 'pendente'], [/atrasad/, 'atrasado'], [/^tudo pago|^paga?\b/, 'pago'], [/agendad/, 'calendario'], [/^bateu/, 'conferido'], [/^previsto/, 'pendente']];
  const ISv = () => root.IconesSvg;
  const GLIFO_IC = { '⚙': ['engrenagem', 'Ajustes'], '×': ['fechar', 'Fechar'], '+': ['mais', 'Mais'], '−': ['menos', 'Menos'], '‹': ['antes', 'Anterior'], '›': ['depois', 'Próximo'], '⧉': ['copiar', 'Copiar'], '↻': ['recarregar', 'Recarregar'], '⤢': ['ampliar', 'Ampliar'] };
  const temIc = (el) => !!(el.querySelector(':scope > svg, :scope > .tt-ic, :scope > .ic, :scope > .hi-ic, :scope > img'));
  function poeIc(el, k, cls) {
    if (!k || !ISv() || !ISv().IC[k] || el._ttIc || temIc(el)) return null; el._ttIc = 1;
    const s = document.createElement('span'); s.className = 'tt-ic' + (cls ? ' ' + cls : ''); s.dataset.ic = k; s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ISv().svg(k, 'ic'); el.insertBefore(s, el.firstChild); return s;
  }
  const textoProprio = (el) => Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join(' ').trim() || (el.textContent || '').trim();
  function enfeita(base) {
    if (typeof document === 'undefined' || !ISv() || !base || !base.querySelectorAll) return;
    // títulos de cartões e de números
    base.querySelectorAll('.painel h2, .painel h3, dialog h2, dialog h3, .folha h2, .folha h3, .cx-gb h3, .kpi .rot, .td-rot > span, .sh-m > small, .ost > span, .ol-t > span:first-child').forEach((el) => {
      if (el._ttIc || el.closest('.no-ic, .ex-l, .ct-item')) return; poeIc(el, tituloIc(textoProprio(el)));
    });
    // abas dos gráficos (Grupos, Fluxo, Calor…)
    base.querySelectorAll('.seg-graf button[data-dir]').forEach((b) => poeIc(b, GRAF_IC[b.dataset.dir], 'mini'));
    // abas dos cartões: o nome do cartão leva o cartão; Pagos, Conferências e Parcelas levam o seu
    base.querySelectorAll('.ct-abas button').forEach((b) => {
      const a = b.dataset.ctaba, k = a === '#Pagos' ? 'pago' : a === '#Hist' ? 'conferido' : b.dataset.ir === 'parcelas' ? 'parcela' : a ? 'cartao' : tituloIc(b.textContent);
      poeIc(b, k, 'mini');
    });
    // compras do cartão: ícone da categoria pelo nome
    base.querySelectorAll('.ct-item .ds').forEach((d) => { let k = ISv().porNome(textoProprio(d), '-'); if (k === '-') k = ISv().porNome((d.querySelector('small') || {}).textContent || '', '-'); if (k !== '-') poeIc(d, k, 'cat'); });
    // botões de ação pelo verbo; o "+ " do texto sai (o ícone já diz)
    base.querySelectorAll('button.btn, button.lk, .pilula, button.peq, .ex-fbt').forEach((b) => {
      if (b._ttIc || temIc(b) || b.dataset.dia !== undefined) return; const t = semAc(b.textContent); const a = ACAO_IC.find(([re]) => re.test(t)); if (!a) return;
      const s = poeIc(b, a[1], 'acao'); if (!s) return;
      const tn = Array.from(b.childNodes).find((n) => n.nodeType === 3 && /^\s*\+\s*/.test(n.nodeValue)); if (tn) tn.nodeValue = tn.nodeValue.replace(/^\s*\+\s*/, '');
    });
    // botão só com um caractere (⚙ × + − ‹ › ⧉ ↻ ⤢): a letra da fonte nunca fica no meio da forma, então vira o ícone desenhado,
    // e todo botão só com ícone ganha .b-ic, que põe o desenho no centro da forma
    base.querySelectorAll('button, [role="button"]').forEach((b) => {
      if (!b._ttIc && !b.children.length) {
        const g = GLIFO_IC[b.textContent.trim()];
        if (g) { b._ttIc = 1; if (!b.getAttribute('aria-label')) b.setAttribute('aria-label', g[1]); b.innerHTML = ISv().svg(g[0], 'ic'); b.dataset.ic = g[0]; }
      }
      if (b.children.length === 1 && !textoProprio(b).trim() && b.firstElementChild.matches('svg, .ic, .tt-ic') && !b.closest('nav.abas')) b.classList.add('b-ic');
    });
    // status: em aberto, falta pagar, pago, agendado, bateu
    base.querySelectorAll('.ct-selo, .ct-mes > span, .ex-hoje.fut').forEach((el) => {
      if (el._ttIc || temIc(el)) return; const t = semAc(el.textContent);
      let k = (STATUS_IC.find(([re]) => re.test(t)) || [])[1];
      if (!k && /falta pagar/.test(t)) k = el.parentNode.classList.contains('atrasado') ? 'atrasado' : 'pendente';
      if (k) poeIc(el, k, 'st');
    });
  }
  // o ícone mexe quando o dono é tocado (cada nome tem o seu jeito: lixeira treme, sino balança, cartão vira…)
  function iconesMexem() {
    if (typeof document === 'undefined' || document._miIcMexe) return; document._miIcMexe = true;
    document.addEventListener('pointerdown', (e) => {
      if (!ISv() || e.button > 0) return;
      const dono = e.target.closest && e.target.closest('button, .ex-l, .ct-item, .cx-card, .kpi, .ha-it, .hub-it, .lat-it, a'); if (!dono) return;
      const ic = dono.querySelector('.tt-ic, .ex-ic, .hi-ic, .cx-ic, .ic'); if (!ic) return;
      ISv().mexe(ic, (ic.dataset && ic.dataset.ic) || dono.dataset.ic || 'hoje');
    }, { passive: true });
    // folhas e janelas que abrem depois do render também ganham ícones
    document.addEventListener('click', () => setTimeout(() => { document.querySelectorAll('dialog[open], .folha').forEach(enfeita); }, 40), true);
  }
  const calmoMi = () => { try { return M().calmo(); } catch (e) { return false; } };
  // onda do toque: um círculo sai do ponto tocado em botões, linhas do Extrato, números e atalhos (nada com menos movimento)
  function ondaToque() {
    if (typeof document === 'undefined' || document._miOnda) return; document._miOnda = true;
    document.addEventListener('pointerdown', (e) => {
      if (calmoMi() || e.button > 0) return;
      const el = e.target.closest && e.target.closest('.btn, .ex-l, .kpi, .ha-it, .hub-it, .ct-item, .cx-card, .lat-it, .ct-abas button, .seg-graf button, .ob'); if (!el || el.disabled) return;
      const r = el.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2;
      const o = document.createElement('span'); o.className = 'onda-toque'; o.setAttribute('aria-hidden', 'true');
      const c = document.createElement('i'); c.style.cssText = `left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px;width:${d}px;height:${d}px`;
      o.appendChild(c); if (getComputedStyle(el).position === 'static') el.classList.add('com-onda');
      el.appendChild(o); setTimeout(() => { if (o.parentNode) o.parentNode.removeChild(o); }, 640);
    }, { passive: true });
  }

  // v0.97 · barras que crescem ao aparecer: toda barra de largura (i/b com width no style) que nenhuma outra microinteração já anima
  function barrasCrescem(raiz) {
    if (calmoMi()) return;
    $$('i[style^="width:"], b[style^="width:"]', raiz).forEach((b) => {
      if (b._miCresce || b.closest('[data-mi]') || !b.animate) return; b._miCresce = 1;
      quandoVisivel(b, () => { if (getComputedStyle(b).display === 'inline') return; b.style.transformOrigin = 'left center'; b.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1.03)', offset: 0.75 }, { transform: 'scaleX(1)' }], { duration: 650, easing: 'cubic-bezier(.3,.7,.3,1)', delay: Math.random() * 120 }); });
    });
  }
  // ---------- v1.15 · Orçamento: colunas que sobem quando aparecem, a luz que corre até o mês tocado, as linhas que enchem ----------
  // HTML: <section class="orc" data-mi="orc"> com .orc-cols > button.ob[data-orcmes] (o escolhido tem .on) e .orc-lin > .ol[data-ln][data-g].
  // Tocar num mês redesenha a tela inteira; a memória abaixo guarda o que estava antes para a troca parecer um movimento só.
  let orcMem = null;
  const brlOrc = (v) => { v = Math.round(v || 0); return (v < 0 ? '−R$ ' : 'R$ ') + nf0.format(Math.abs(v)); };   // igual ao brl do app.js
  const larguraOl = (d) => parseFloat(d && d.style.width) || 0;
  function orcamento(sec) {
    if (!uma(sec, 'orc')) return;
    const cols = $('.orc-cols', sec), obs = $$('.ob[data-orcmes]', sec), lin = $('.orc-lin', sec); if (!cols || !obs.length) return;
    const on = obs.find((b) => b.classList.contains('on')) || obs[obs.length - 1], sel = on.dataset.orcmes;
    const chave = obs[0].dataset.orcmes + '>' + obs[obs.length - 1].dataset.orcmes + '#' + obs.length;
    const ols = lin ? $$('.ol', lin) : [], barra = (ol) => $('.ol-tr > div', ol);
    const alvo = {}; ols.forEach((ol) => { if (ol.dataset.ln) alvo[ol.dataset.ln] = { w: larguraOl(barra(ol)), g: +ol.dataset.g || 0 }; });
    const ant = orcMem, novo = !sec.closest('.fluir') && ant && ant.chave === chave ? ant : null;
    const calmo = M().calmo(), dirMes = novo && novo.sel !== sel ? (sel > novo.sel ? 1 : -1) : 0;
    orcMem = { chave, sel, alvo, viu: !!(novo && novo.viu) || calmo, foco: false };
    const mem = orcMem;
    // as barras das linhas enchem com mola (passam um pouco e assentam); a que passou do plano treme no fim
    const enche = (ol, de, atraso) => {
      const b = barra(ol), a = alvo[ol.dataset.ln]; if (!b || !a) return;
      const m = new (M().Mola)(de, { k: 140, c: 13, eps: 0.05, on: (w) => { b.style.width = Math.max(0, Math.min(100, w)).toFixed(2) + '%'; } }).por(de);
      setTimeout(() => { m.para(a.w); if (b.classList.contains('passou')) setTimeout(() => { const tr = b.parentElement; tr.classList.remove('treme'); void tr.offsetWidth; tr.classList.add('treme'); }, 620); }, atraso);
    };
    // o valor gasto da linha conta do número de antes até o novo
    const conta = (ol, de) => {
      const el = $('.ol-t b', ol), a = alvo[ol.dataset.ln]; if (!el || !a || Math.abs(a.g - de) < 1) return;
      const fim = el.textContent; let t = 0;
      M().anima((dt) => { if (!el.isConnected) return true; t += dt; const k = Math.min(1, t / 0.5), e = 1 - Math.pow(1 - k, 3); el.textContent = k >= 1 ? fim : brlOrc(de + (a.g - de) * e); return k >= 1; });
    };
    if (!calmo) {
      if (dirMes) {
        // troca de mês: a luz corre da coluna de antes até a tocada (a ponta da frente vai na frente), a coluna dá um pulinho,
        // as barras vão das larguras de antes até as novas, os números contam e as linhas chegam pelo lado do mês tocado
        M().buzz(5);
        const velho = obs.find((b) => b.dataset.orcmes === novo.sel);
        if (velho) {
          relativo(cols);
          const luz = document.createElement('span'); luz.className = 'orc-luz'; luz.setAttribute('aria-hidden', 'true'); cols.prepend(luz); on.classList.add('ob-indo');
          const L0 = velho.offsetLeft, R0 = L0 + velho.offsetWidth, L1 = on.offsetLeft, R1 = L1 + on.offsetWidth, frente = dirMes > 0;
          luz.style.top = on.offsetTop + 'px'; luz.style.height = on.offsetHeight + 'px';
          let fim = 0; const acaba = () => { if (++fim === 2 || !luz.isConnected) { luz.remove(); on.classList.remove('ob-indo'); } };
          const pinta = () => { luz.style.transform = `translateX(${Le.x}px)`; luz.style.width = Math.max(6, Ri.x - Le.x) + 'px'; };
          const Le = new (M().Mola)(L0, { k: frente ? 120 : 380, c: frente ? 17 : 28, eps: 0.3, on: pinta }), Ri = new (M().Mola)(R0, { k: frente ? 380 : 120, c: frente ? 28 : 17, eps: 0.3, on: pinta });
          pinta();
          [[Le, L1], [Ri, R1]].forEach(([m, x]) => { m.para(x); M().anima(() => { if (Math.abs(m.x - x) < 0.5 && Math.abs(m.v) < 1) { acaba(); return true; } return false; }); });
          setTimeout(() => { luz.remove(); on.classList.remove('ob-indo'); }, 1200);
        }
        const pl = $('.ob-pilha', on); if (pl && pl.animate) pl.animate([{ transform: 'scaleY(.9)' }, { transform: 'scaleY(1.05)', offset: 0.55 }, { transform: 'scaleY(1)' }], { duration: 420, easing: 'cubic-bezier(.3,.7,.3,1)' });
        const sub = $('.orc-cab .sub', sec); if (sub && sub.animate) sub.animate([{ opacity: 0, transform: `translateX(${dirMes * 10}px)` }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
        if (lin && lin.animate) lin.animate([{ opacity: 0.35, transform: `translateX(${dirMes * 18}px)` }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
        ols.forEach((ol) => { const a = novo.alvo[ol.dataset.ln]; if (!ol.dataset.ln) return; enche(ol, a ? a.w : 0, 0); conta(ol, a ? a.g : 0); });
      } else if (!mem.viu) {
        // entrada (a tela abriu ou mudou de assunto): espera o painel aparecer na tela; até lá fica tudo embaixo, sem piscar cheio
        const segs = obs.map((b) => $$('.ob-pilha > i', b)), rendas = $$('.ob-renda', sec), vs = $$('.ob-v', sec), sts = $$('.ost', sec);
        if (segs[0] && segs[0][0] && segs[0][0].animate) {
          segs.forEach((L) => L.forEach((i) => { i.style.transform = 'scaleY(0)'; }));
          rendas.concat(vs).forEach((x) => { x.style.opacity = '0'; });
          ols.forEach((ol) => { const b = barra(ol); if (b && ol.dataset.ln) b.style.width = '0%'; });
          quandoVisivel(sec, () => {
            if (!sec.isConnected) return; mem.viu = true;
            const passo = Math.min(34, 420 / obs.length);
            segs.forEach((L, c) => L.forEach((i, k) => {
              const an = i.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1.06)', offset: 0.7 }, { transform: 'scaleY(1)' }], { duration: 560, delay: c * passo + k * 55, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'backwards' });
              i.style.transform = ''; an.onfinish = () => { i.style.transform = ''; };
            }));
            const fimCols = obs.length * passo + 380;
            rendas.forEach((r, k) => { r.style.opacity = ''; r.animate([{ opacity: 0, transform: 'translateY(-8px) scaleX(.4)' }, { opacity: 0.7, transform: 'none' }], { duration: 360, delay: fimCols * 0.6 + k * 20, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }); });
            vs.forEach((v, k) => { v.style.opacity = ''; v.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: k * passo + 300, fill: 'backwards' }); });
            sts.forEach((s, k) => s.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: 80 + k * 70, easing: 'ease-out', fill: 'backwards' }));
            ols.filter((ol) => ol.dataset.ln).forEach((ol, k) => enche(ol, 0, 160 + k * 70));
          });
        }
      }
    }
    // resposta ao toque: a coluna afunda um pouco no dedo e volta com mola; no computador as outras ficam mais claras (CSS)
    obs.forEach((b) => {
      const pl = $('.ob-pilha', b); if (!pl) return;
      const sq = new (M().Mola)(1, { k: 420, c: 16, eps: 0.002, on: (s) => { pl.style.transform = Math.abs(s - 1) < 0.002 ? '' : `scale(${(1 + (1 - s) * 0.4).toFixed(3)},${s.toFixed(3)})`; } });
      b.addEventListener('pointerdown', (e) => { if (e.button > 0 || M().calmo()) return; sq.para(0.92); });
      const solta = () => { if (sq.t !== 1) sq.para(1, -1.2); };
      b.addEventListener('pointerup', solta); b.addEventListener('pointercancel', solta); b.addEventListener('pointerleave', solta);
      // teclado: setas, Home e End andam pelos meses (o redesenho devolve o foco ao mês escolhido)
      b.addEventListener('keydown', (e) => {
        const i = obs.indexOf(b), j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? obs.length - 1 : -2;
        if (j === -2) return; e.preventDefault(); if (j < 0 || j >= obs.length || j === i) return; mem.foco = true; obs[j].click();
      });
    });
    if (novo && novo.foco) { mem.foco = false; try { on.focus({ preventScroll: true }); } catch (e) { /* */ } }
    // arrastar as linhas para o lado troca de mês (para a esquerda = o mês seguinte), como virar a folha do calendário
    if (lin) {
      let x0 = 0, y0 = 0, dx = 0, lado = false;
      const volta = new (M().Mola)(0, { k: 260, c: 22, eps: 0.3, on: (x) => { lin.style.transform = Math.abs(x) < 0.3 ? '' : `translateX(${x.toFixed(1)}px)`; } });
      M().arrasta(lin, {
        down: (p, e) => { if (mouse(e)) return false; x0 = p.x; y0 = p.y; dx = 0; lado = false; volta.por(0); return undefined; },
        move: (p) => { dx = p.x - x0; const dy = p.y - y0; if (!lado && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.4) lado = true; if (lado && !M().calmo()) volta.por(dx * 0.35); },
        up: () => {
          const i = obs.indexOf(on), j = dx < 0 ? i + 1 : i - 1;
          if (lado && Math.abs(dx) > 56 && obs[j]) { lin.style.transform = ''; obs[j].click(); return; }
          if (lado && Math.abs(dx) > 56) M().buzz([6, 40, 6]);   // não há mês para esse lado
          volta.para(0);
        },
      });
    }
  }

  // o que os enfeites acrescentam (ícone, onda) não pede outro liga
  const naViva = (m) => { const t = m.target && (m.target.nodeType === 1 ? m.target : m.target.parentElement); return !!(t && t.closest && t.closest('.mi-viva')); };
  const soEnfeite = (m) => naViva(m) || [...m.addedNodes, ...m.removedNodes].every((n) => n.nodeType === 1 && (n.classList.contains('onda-toque') || n.classList.contains('tt-ic')));
  // v0.98 · vira 'relative' só para posicionar algo dentro, sem andar: um 'top' que sobrou de outra regra (o seletor de
  // gráficos tinha top: 52px de quando grudava no topo) empurrava o elemento para baixo, por cima do título do cartão.
  function relativo(el) { if (!el || getComputedStyle(el).position !== 'static') return; el.style.position = 'relative'; el.style.inset = '0'; }
  function liga(raiz, C) {
    if (!root.Micro || !raiz) return;
    // v1.17 · com uma folha aberta, a tela de baixo é uma cópia parada (inert): não liga nada nela, senão cada toque dentro
    // da folha fazia as barras do fundo sumirem e crescerem de novo
    const fo = raiz.querySelector && raiz.querySelector(':scope > .folha');
    if (fo && raiz.querySelector(':scope > .folha-base')) raiz = fo;
    const E = C && C.E;
    $$('[data-mi="ob"]', raiz).forEach(barraOb);
    $$('[data-mi="as"]', raiz).forEach((el) => assinatura(el, C));
    $$('[data-mi="ap"]', raiz).forEach(aporte);
    $$('[data-mi="de"]', raiz).forEach((el) => desejo(el, C));
    $$('[data-mi="hj"]', raiz).forEach((el) => diasHoje(el, C));
    $$('[data-mi="lb"]', raiz).forEach(anelLiberdade);
    $$('[data-mi="seg"]', raiz).forEach((el) => anelPedacos(el, C));
    $$('[data-mi="bi"]', raiz).forEach(barrasInclinam);
    $$('[data-mi="pc"]', raiz).forEach(puxaCurva);
    $$('[data-mi="mc"]', raiz).forEach(chuvaMc);
    $$('[data-mi="pr"]', raiz).forEach(previsaoRastro);
    $$('[data-mi="cs"]', raiz).forEach(cascataBlocos);
    $$('[data-mi="pa"]', raiz).forEach(parcelasVoam);
    $$('[data-mi="pq"]', raiz).forEach((el) => parcelasPilha(el, C));
    $$('[data-mi="pj"]', raiz).forEach(programadosOnda);
    $$('[data-mi="bl"]', raiz).forEach(bolinhasFaixas);
    $$('[data-mi="fx"]', raiz).forEach(moedasFluxo);
    $$('.cal7', raiz).forEach(calendarioVira);
    $$('.cl-abaixo', raiz).forEach(folhaDia);
    if (E) { moedaCx(raiz, E); moedaAporte(raiz, E); }
    // v0.81
    $$('.gp-lista[data-mi="gs"]', raiz).forEach((el) => gruposDesliza(el, C));
    $$('.ex-lista', raiz).forEach((el) => extratoDesliza(el, C));
    $$('[data-mi="fe"]', raiz).forEach(faixaExtrato);
    $$('[data-mi="fl"]', raiz).forEach(bolhasFlutuam);
    $$('.co-pr', raiz).forEach(pesoRisco);
    $$('[data-mi="sp"]', raiz).forEach(sparkAbre);
    $$('[data-mi="mk"]', raiz).forEach(marcosCrescem);
    $$('[data-mi="dv"]', raiz).forEach((el) => divisorias(el, C));
    $$('[data-mi="orc"]', raiz).forEach(orcamento);   // v1.15
    bolhaChips(raiz); seloPaga(raiz); rsJunto(raiz); centavos(raiz); folhasPuxam(); vibraEscolhas(); numerosCabem();
    // v0.97 · ícones em todo lugar, ícone que mexe ao toque e a onda do toque
    try { enfeita(raiz); if (typeof document !== 'undefined') document.querySelectorAll('dialog[open], .folha').forEach(enfeita); } catch (e) { /* */ }
    iconesMexem(); ondaToque(); barrasCrescem(raiz);
    // gráficos que as telas desenham depois do render (medidos na largura real): liga quando aparecem
    if (!raiz._miObs && typeof MutationObserver !== 'undefined') {
      let pend = 0;
      raiz._miObs = new MutationObserver((ms) => { if (pend || ms.every(soEnfeite)) return; pend = setTimeout(() => { pend = 0; try { liga(raiz, raiz._miC); } catch (e) { /* */ } }, 60); });
      raiz._miObs.observe(raiz, { childList: true, subtree: true });
    }
    raiz._miC = C;
  }

  function voarAntecipacao(ch, qtd) {
    const gr = document.querySelector('.pc-grade[data-mi="pa"]'); if (!gr || !gr._paVoa) return 0;
    try { gr.closest('.painel').scrollIntoView({ block: 'nearest', behavior: 'auto' }); } catch (e) { /* */ }
    return gr._paVoa(ch, qtd) || 0;
  }
  const api = { liga, trilho, firme, ESC, fatorCabe, RX_NUM, voarAntecipacao, etiqueta, rastroRitmo };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MicroApp = api;
})(typeof window !== 'undefined' ? window : globalThis);
