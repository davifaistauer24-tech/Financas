// v0.81 (microinterações 21 a 26 e melhorias de interface): o que as telas entregam às microinterações.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const Explorar = src('explorar.js');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const brl = (v) => 'R$ ' + Math.round(v);
const attr = (h, k) => [...h.matchAll(new RegExp(`${k}="([^"]*)"`, 'g'))].map((m) => m[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));

test('21. grupos: cada linha leva o nome, o limite e as maiores compras para a gaveta', () => {
  const C = { E: { dados: { limitesGrupo: { mercado: 500 } } }, esc, brl, pct: (x) => Math.round(x * 100) + '%', nomeMes: () => 'Dezembro', mesCurto: () => 'dez', MESES: [] };
  const L = [
    { nome: 'Mercado', valor: 900, n: 1, itens: [1, 2, 3, 4, 5, 6, 7].map((k) => ({ desc: 'Compra ' + k, data: '2026-12-0' + k, valor: k * 10 })) },
    { nome: 'Lazer', valor: 100, n: 1, itens: [{ desc: 'Cinema "3D"', data: '2026-12-05', valor: 100 }] },
  ];
  const h = Explorar.html(C, 'grupos', { L, mes: '2026-12', renda: 5000 });
  assert.match(h, /class="gp-lista" data-mi="gs"/);
  assert.deepEqual(attr(h, 'data-gnome'), ['Mercado', 'Lazer']);
  assert.deepEqual(attr(h, 'data-lim').map(Number), [500, 0]);                  // o limite vale sem diferenciar maiúsculas
  assert.deepEqual(attr(h, 'data-nt').map(Number), [7, 1]);
  const tops = attr(h, 'data-top').map((s) => JSON.parse(s));
  assert.equal(tops[0].length, 5);                                              // as 5 maiores, da maior para a menor
  assert.deepEqual(tops[0].map((x) => x[2]), [70, 60, 50, 40, 30]);
  assert.deepEqual(tops[1][0], ['Cinema "3D"', '05/12', 100]);
});

test('microinterações 21 a 26: cada tela marca o seu elemento e o MicroApp liga todos', () => {
  const app = ler('micro_app.js');
  [['explorar.js', 'gs'], ['tela_extrato.js', 'fe'], ['explorar.js', 'fl'], ['tela_correlacao.js', 'fl'], ['tela_caixinhas.js', 'sp'], ['explorar.js', 'mk'], ['tela_liberdade.js', 'mk']]
    .forEach(([f, k]) => {
      assert.match(ler(f), new RegExp(`data-mi=\\\\?"${k}"`), f + ' marca ' + k);
      assert.match(app, new RegExp(`data-mi=\\\\?"${k}\\\\?"`), 'liga ' + k);
    });
  // a faixa do Extrato usa o mesmo filtro dos chips, e o pedaço escolhido volta para "tudo"
  assert.match(ler('tela_extrato.js'), /data-filtro="\$\{filtro === x\.k \? 'tudo' : x\.k\}"/);
  ['extratoDesliza(el, C)', 'pesoRisco', 'bolhaChips(raiz)', 'seloPaga(raiz)', 'centavos(raiz)', 'folhasPuxam()', 'vibraEscolhas()'].forEach((s) => assert.ok(app.includes(s), 'liga ' + s));
  // movimento reduzido: cada microinteração nova consulta calmo()
  ['gruposDesliza', 'faixaExtrato', 'bolhasFlutuam', 'pesoRisco', 'sparkAbre', 'bolhaChips', 'seloPaga', 'marcosCrescem', 'folhasPuxam'].forEach((fn) => {
    const ini = app.indexOf('function ' + fn + '('), fim = app.indexOf('\n  function ', ini + 10);
    assert.ok(ini > 0, fn);
    assert.match(app.slice(ini, fim), /calmo\(\)/, fn + ' respeita movimento reduzido');
  });
  // toque e mouse: o que se arrasta usa pointer events (dedo e mouse); o minigráfico abre também ao passar o mouse
  ['deslizaLinha', 'bolhasFlutuam', 'sparkAbre'].forEach((fn) => { const ini = app.indexOf('function ' + fn + '('); assert.match(app.slice(ini, app.indexOf('\n  function ', ini + 10)), /arrasta\(/, fn); });
  assert.match(app, /pointerenter', \(e\) => \{ if \(mouse\(e\)\)/);
  // teclado
  ['deslizaLinha', 'bolhasFlutuam', 'marcosCrescem', 'pesoRisco'].forEach((fn) => { const ini = app.indexOf('function ' + fn + '('); assert.match(app.slice(ini, app.indexOf('\n  function ', ini + 10)), /keydown/, fn + ' tem teclado'); });
});

test('centavos menores: só valores em reais com centavos, e o texto continua o mesmo', () => {
  const app = ler('micro_app.js'), rx = new RegExp(app.match(/const RX_CT = \/(.+)\/;/)[1]);
  ['R$ 1.234,56', '−R$ 12,00', 'R$1,50 '].forEach((s) => { const m = s.match(rx); assert.ok(m, s); assert.equal(m[1] + m[2] + m[3], s); });
  ['R$ 1.234', '12,50', 'R$ 1.234,56 por dia', '1,5%'].forEach((s) => assert.ok(!rx.test(s), s));
});
