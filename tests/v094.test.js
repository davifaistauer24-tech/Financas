// v0.94 · rolagem discreta (sem setas, dentro do raio), botões das folhas e diálogos longe da borda,
// e números (negativos com "−") que diminuem a letra até caber na caixa, no máximo até 60%.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const MicroApp = require(path.join(__dirname, '..', 'src', 'micro_app.js'));

test('fatorCabe: diminui só o que passa, e nunca abaixo de 60%', () => {
  const { fatorCabe } = MicroApp;
  assert.ok(Math.abs(fatorCabe(100, 20) - 0.776) < 1e-9);
  assert.equal(fatorCabe(100, 80), 0.6);
  assert.equal(fatorCabe(100, 0), 1);
  assert.equal(fatorCabe(100, 1), 1);
  assert.equal(fatorCabe(0, 20), 1);
});

test('RX_NUM: reconhece valores, negativos e percentuais, mas não texto', () => {
  const { RX_NUM } = MicroApp;
  for (const s of ['−R$ 32.875', '−R$ 1.234,56', 'R$ 47.078,15', '17%', '-12', '+R$ 3,2 mil']) assert.ok(RX_NUM.test(s), s);
  for (const s of ['Na conta', 'Mercado', 'R$', '', 'dia 12 de dez']) assert.ok(!RX_NUM.test(s), s);
});

test('style.css: barra fina sem setas, só com mouse; diálogos com respiro', () => {
  const css = ler('style.css');
  const v = css.slice(css.indexOf('v0.94'));
  assert.ok(v.length > 100, 'bloco v0.94 no fim do css');
  assert.match(v, /@media \(hover: hover\) and \(pointer: fine\)/);
  assert.match(v, /::-webkit-scrollbar-button \{ display: none/);
  assert.match(v, /scrollbar-width: thin/);
  assert.match(v, /dialog \{ border: solid transparent; border-width: 12px 4px calc\(16px \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(v, /\.form \.botoes \{[^}]*box-shadow/);
});

test('micro_app: liga mede os números depois de cada render', () => {
  const js = ler('micro_app.js');
  assert.match(js, /vibraEscolhas\(\); numerosCabem\(\);/);
  assert.match(js, /document\._miCabe/);
});
