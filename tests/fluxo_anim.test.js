// Testes da animação do Fluxo (v0.52): ao clicar, a faixa nova escorre (recorte que começa com largura 0)
// e as faixas que ficam deslizam até o lugar novo, sem redesenhar o gráfico.
// Sem navegador: um DOM mínimo de mentira e um requestAnimationFrame controlado à mão.
// Rodar: node --test tests/
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const TA = require(path.join(__dirname, '..', 'src', 'tela_analises.js'));
const A = TA._anim;

// ---------- DOM mínimo: só o que o morfar usa ----------
class El {
  constructor(tag, doc) { this.tagName = tag; this.ownerDocument = doc; this.attrs = {}; this.children = []; this.parentNode = null; this.style = {}; this.inner = ''; }
  setAttribute(k, v) { this.attrs[k] = String(v); } getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  hasAttribute(k) { return k in this.attrs; } removeAttribute(k) { delete this.attrs[k]; }
  appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; }
  insertBefore(c, ref) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; const i = this.children.indexOf(ref); this.children.splice(i < 0 ? this.children.length : i, 0, c); return c; }
  removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; }
  get firstChild() { return this.children[0] || null; }
  get innerHTML() { return this.inner; }
  querySelector(sel) {
    const ok = (e) => (sel[0] === '.' ? (e.attrs.class || '').split(/\s+/).includes(sel.slice(1)) : e.tagName === sel);
    const busca = (e) => { for (const c of e.children) { if (ok(c)) return c; const r = busca(c); if (r) return r; } return null; };
    return busca(this);
  }
}
const doc = { createElementNS: (ns, tag) => new El(tag, doc) };
const mk = (tag, attrs, kids, inner) => { const e = new El(tag, doc); Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v)); (kids || []).forEach((c) => e.appendChild(c)); e.inner = inner || ''; return e; };
const faixaD = (x1, y1, x2, y2, h) => { const xm = (x1 + x2) / 2; return `M${x1},${y1} C${xm},${y1} ${xm},${y2} ${x2},${y2} L${x2},${y2 + h} C${xm},${y2 + h} ${xm},${y1 + h} ${x1},${y1 + h} Z`; };
function svg(faixas, blocos) {
  return mk('svg', { class: 'fx-svg', viewBox: '0 0 1000 480' }, [
    mk('defs'),
    mk('g', { class: 'fx-gf' }, faixas.map(([k, d]) => mk('path', { class: 'fx-f', 'data-k': k, d, fill: 'red' }))),
    mk('g', { class: 'fx-gc' }), mk('g', { class: 'fx-gb' }, blocos.map(([k, y, h]) => mk('rect', { class: 'fx-b', 'data-k': k, x: 10, y, width: 14, height: h }))),
    mk('g', { class: 'fx-gt' })]);
}
// requestAnimationFrame à mão: guarda o próximo passo e roda quando o teste manda
let fila = [];
global.requestAnimationFrame = (f) => { fila.push(f); return fila.length; };
const roda = (ms) => { const f = fila; fila = []; f.forEach((cb) => cb(ms)); };

test('a largura do escorrer começa em 0 e termina na faixa inteira', () => {
  assert.equal(A.larguraEscorre(500, 700, 0, A.ANIM.iniEscorre, A.ANIM.escorre), 0);
  assert.equal(A.larguraEscorre(500, 700, A.ANIM.iniEscorre, A.ANIM.iniEscorre, A.ANIM.escorre), 0);
  const meio = A.larguraEscorre(500, 700, A.ANIM.iniEscorre + A.ANIM.escorre / 2, A.ANIM.iniEscorre, A.ANIM.escorre);
  assert.ok(meio > 0 && meio < 204, 'no meio está parcialmente aberta: ' + meio);
  assert.equal(A.larguraEscorre(500, 700, 1e6, A.ANIM.iniEscorre, A.ANIM.escorre), 204);
});

test('misturar caminhos: começa no velho, termina no novo, passa pelo meio', () => {
  const a = faixaD(100, 50, 300, 80, 10), b = faixaD(100, 150, 300, 180, 30);
  assert.equal(A.misturaD(a, b, 0), a); assert.equal(A.misturaD(a, b, 1), b);
  assert.match(A.misturaD(a, b, 0.5), /^M100,100 /);
});

test('clicar abre uma faixa nova: primeiro quadro com largura 0, depois cresce, no fim sem recorte', () => {
  const dA0 = faixaD(100, 50, 300, 80, 20), dA1 = faixaD(100, 50, 300, 120, 20), dB = faixaD(500, 200, 700, 260, 15);
  const velho = svg([['f|A', dA0]], [['b|A', 80, 20]]), novo = svg([['f|A', dA1], ['f|B', dB]], [['b|A', 120, 20]]);
  A.morfar(velho, novo);
  const gf = velho.querySelector('.fx-gf'), B = gf.children.find((e) => e.getAttribute('data-k') === 'f|B');
  assert.ok(B, 'a faixa nova entrou no gráfico que já estava na tela (não foi recriado)');
  assert.equal(gf.children[0].getAttribute('data-k'), 'f|A', 'a faixa que ficou é o mesmo elemento de antes');
  const id = (B.getAttribute('clip-path') || '').match(/#(\w+)/)[1], cp = velho.querySelector('defs').children.find((c) => c.getAttribute('id') === id), r = cp.children[0];
  assert.equal(r.getAttribute('width'), '0', 'antes do primeiro quadro a faixa nova está escondida');
  assert.equal(B.style.animation, 'none', 'a animação de entrada do CSS não aparece por cima');
  roda(1000); assert.equal(r.getAttribute('width'), '0', 'primeiro quadro: largura 0');
  assert.equal(gf.children[0].getAttribute('d'), dA0, 'primeiro quadro: a faixa que fica ainda está no lugar antigo');
  roda(1000 + A.ANIM.iniEscorre + A.ANIM.escorre / 2);
  const w = +r.getAttribute('width'); assert.ok(w > 0 && w < 204, 'no meio a faixa nova está escorrendo: ' + w);
  const dMeio = gf.children[0].getAttribute('d'); assert.ok(dMeio !== dA0 && dMeio !== dA1, 'a faixa que fica está a caminho: ' + dMeio);
  const ret = velho.querySelector('.fx-gb').children[0]; assert.ok(+ret.getAttribute('y') > 80, 'o bloco desliza');
  roda(1000 + 5000);
  assert.equal(B.getAttribute('clip-path'), null, 'no fim o recorte sai');
  assert.equal(velho.querySelector('defs').children.length, 0);
  assert.equal(gf.children[0].getAttribute('d'), dA1); assert.equal(ret.getAttribute('y'), '120');
  assert.equal(fila.length, 0, 'a animação parou');
});

test('fechar: a faixa que sai recua e é removida; clique no meio termina a animação anterior', () => {
  const dA = faixaD(100, 50, 300, 80, 20), dB = faixaD(500, 200, 700, 260, 15);
  const velho = svg([['f|A', dA], ['f|B', dB]], []);
  A.morfar(velho, svg([['f|A', dA]], []));
  const gf = velho.querySelector('.fx-gf'); assert.equal(gf.children.length, 2, 'a faixa que sai ainda está lá, recuando');
  roda(0); roda(A.ANIM.recua / 2);
  A.morfar(velho, svg([['f|A', dA]], []));                 // novo clique antes de acabar
  assert.equal(gf.children.length, 1, 'a anterior terminou na hora e a faixa saiu');
  roda(0); roda(5000); assert.equal(fila.length, 0);
});
