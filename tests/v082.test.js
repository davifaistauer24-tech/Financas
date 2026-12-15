// v0.82 (item 27 no computador): a lateral tem a gota que escorre até a seção e o Novo abre um leque.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'style.css'), 'utf8');

test('lateral: gota, botão Novo com leque de Gasto, Entrada e Programado', () => {
  assert.match(app, /class="lat-g"/);
  assert.match(app, /id="latNovo" aria-expanded="false" aria-controls="latLeque"/);
  for (const k of ['gasto', 'renda', 'planej']) assert.match(app, new RegExp(`id="latLeque"[^]*data-novo="${k}"`));
  assert.match(app, /data-aba="\$\{sk\}"/);
});

test('lateral: a gota anda em mola, o leque fecha com Esc e clique fora e aceita G, E e P', () => {
  assert.match(app, /function moverGotaLat\(\)/);
  assert.match(app, /moverGota\(\); moverGotaLat\(\);/);
  assert.match(app, /function latLeque\(abrir\)/);
  assert.match(app, /case 'latNovo': latLeque\(\); break;/);
  assert.match(app, /\{ g: 'gasto', e: 'renda', p: 'planej' \}/);
  assert.match(app, /if \(latAberto && !ev\.target\.closest\('#latNovo,#latLeque'\)\) latLeque\(false\);/);
});

test('lateral: estilo só no computador', () => {
  const bloco = css.slice(css.indexOf('v0.82 · item 27'));
  assert.match(bloco, /\.lat-g \{ display: none; \}/);
  assert.match(bloco, /@media \(min-width: 1000px\)/);
});
