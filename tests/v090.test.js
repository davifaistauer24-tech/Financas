// v0.90: a pílula de folga do Por dia fica legível em todo tema (fundo do cartão, texto normal).
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'style.css'), 'utf8');

test('folga do Por dia: fundo do cartão e texto normal, não o texto do botão a 18%', () => {
  assert.match(css, /\.hero-folga:not\(\.acima\) \{ background: var\(--card\); color: var\(--txt\);/);
  assert.match(css, /\.hero-folga:not\(\.acima\) b \{ color: var\(--bom\); \}/);
  // a regra nova vem depois da base, para valer
  assert.ok(css.indexOf('.hero-folga:not(.acima) {') > css.indexOf('.hero-folga {'));
});

test('centavos colados ao valor: a lista do Calor não pega o span dos centavos', () => {
  assert.match(css, /\.cl-g > span \{ overflow: hidden;/);
  assert.ok(!/\.cl-g span\b/.test(css), 'nenhuma regra solta de .cl-g span');
  assert.match(css, /span\.cts \{ display: inline; white-space: nowrap;/);
});
