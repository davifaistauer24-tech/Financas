// Microinterações: peças de base (mola, arrastar, odômetro, confete, vibração). Sem dependências.
// Uso: Micro.Mola, Micro.arrasta(el, {down, move, up}), Micro.Odo(el).set('R$ 58,40'), Micro.confete(cartao, x, y).
// Respeita prefers-reduced-motion: com movimento reduzido as molas pulam direto para o ponto final.
(function (root) {
  'use strict';
const RM = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : { matches: true }, calmo = () => RM.matches;
const buzz = (ms = 8) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* sem vibração */ } };
const nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }), nf2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const brl = (v) => (v < -0.5 ? '−' : '') + 'R$ ' + nf0.format(Math.abs(Math.round(v)));
const brl2 = (v) => (v < -0.005 ? '−' : '') + 'R$ ' + nf2.format(Math.abs(v));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t;
const NS = 'http://www.w3.org/2000/svg';
function S(tag, at, pai) { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (pai) pai.appendChild(e); return e; }
function semente(n) { let s = n >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const cor = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || '#2F5D8A';

// um laço só de animação: cada função devolve true quando terminou
const ativos = new Set(); let raf = 0, tAnt = 0;
function quadro(t) {
  const dt = Math.min(0.033, (t - tAnt) / 1000 || 0.016); tAnt = t;
  for (const f of [...ativos]) { let fim = true; try { fim = f(dt, t); } catch (e) { console.error(e); } if (fim) ativos.delete(f); }
  raf = ativos.size ? requestAnimationFrame(quadro) : 0;
}
function anima(f) { ativos.add(f); if (!raf) { tAnt = performance.now(); raf = requestAnimationFrame(quadro); } }
function solta(f) { ativos.delete(f); }

// mola amortecida (massa 1): k = rigidez, c = atrito
class Mola {
  constructor(x, o = {}) { this.x = x; this.v = 0; this.t = x; this.k = o.k ?? 170; this.c = o.c ?? 18; this.eps = o.eps ?? 0.002; this.on = o.on || null; this.f = (dt) => this.passo(dt); }
  para(t, v) { this.t = t; if (v !== undefined) this.v = v; if (calmo()) { this.x = t; this.v = 0; if (this.on) this.on(t); return this; } anima(this.f); return this; }
  por(x) { solta(this.f); this.x = this.t = x; this.v = 0; if (this.on) this.on(x); return this; }
  chute(v) { this.v += v; if (!calmo()) anima(this.f); return this; }
  passo(dt) {
    const n = 4, h = dt / n;
    for (let i = 0; i < n; i++) { const a = -this.k * (this.x - this.t) - this.c * this.v; this.v += a * h; this.x += this.v * h; }
    const fim = Math.abs(this.x - this.t) < this.eps && Math.abs(this.v) < this.eps * 10;
    if (fim) { this.x = this.t; this.v = 0; }
    if (this.on) this.on(this.x);
    return fim;
  }
}
// arrastar com o dedo ou o mouse; as coordenadas são relativas ao elemento
function arrasta(el, o) {
  el.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    const r = el.getBoundingClientRect();
    const P = (ev) => ({ x: ev.clientX - r.left, y: ev.clientY - r.top, w: r.width, h: r.height, t: ev.timeStamp });
    if (o.down && o.down(P(e), e) === false) return;
    try { el.setPointerCapture(e.pointerId); } catch (er) { /* */ }
    const mv = (ev) => { if (o.move) o.move(P(ev), ev); };
    const up = (ev) => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); if (o.up) o.up(P(ev), ev); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  });
}
// número que rola como odômetro, cada dígito com a sua mola
function Odo(el) {
  let cols = [], forma = '';
  el.classList.add('odo');
  function monta(s) {
    el.textContent = ''; cols = [];
    for (const ch of s) {
      const sp = document.createElement('span');
      if (/\d/.test(ch)) {
        const em = document.createElement('em'); em.innerHTML = '0123456789'.split('').map((d) => `<i>${d}</i>`).join('');
        sp.appendChild(em);
        cols.push(new Mola(+ch, { k: 150, c: 17, eps: 0.003, on: (x) => { em.style.transform = `translateY(${-x * 1.1}em)`; } }).por(+ch));
      } else { sp.className = 'sep'; sp.textContent = ch; cols.push(null); }
      el.appendChild(sp);
    }
    forma = s.replace(/\d/g, '0');
  }
  return { set(s) { el.setAttribute('aria-label', s); if (s.replace(/\d/g, '0') !== forma) monta(s); [...s].forEach((ch, i) => { if (cols[i]) cols[i].para(+ch); }); } };
}
// confete por cima do cartão
function confete(ph, x, y, n = 70) {
  if (calmo()) return;
  const cv = document.createElement('canvas'), r = ph.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = r.width * dpr; cv.height = r.height * dpr; cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:5';
  ph.appendChild(cv);
  const g = cv.getContext('2d'), cs = ['--acento', '--bom', '--aviso', '--cat1', '--cat2', '--cat5', '--cat3'].map(cor), rr = Math.random;
  const P = Array.from({ length: n }, () => ({ x, y, vx: (rr() - 0.5) * 520, vy: -rr() * 560 - 160, a: rr() * 6, va: (rr() - 0.5) * 14, c: cs[(rr() * cs.length) | 0], w: 4 + rr() * 5, h: 3 + rr() * 4, vida: 1.6 + rr() * 0.8 }));
  anima((dt) => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, r.width, r.height); let vivo = false;
    for (const p of P) {
      p.vida -= dt; if (p.vida <= 0) continue; vivo = true;
      p.vy += 900 * dt; p.vx *= 0.99; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt;
      g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.globalAlpha = Math.min(1, p.vida * 2); g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.a * 1.7)) + 1); g.restore();
    }
    if (!vivo) cv.remove(); return !vivo;
  });
}
// cartão visível? (animações contínuas param fora da tela)
const io = typeof IntersectionObserver === 'undefined' ? { observe() {}, unobserve() {} } : new IntersectionObserver((es) => es.forEach((e) => { e.target._vis = e.isIntersecting; if (e.isIntersecting && e.target._volta) e.target._volta(); }), { rootMargin: '80px' });

  const api = { calmo, buzz, nf0, nf2, brl, brl2, clamp, lerp, S, semente, cor, anima, solta, Mola, arrasta, Odo, confete, io };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Micro = api;
})(typeof window !== 'undefined' ? window : globalThis);
