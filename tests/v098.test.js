// v0.98 · chips do gráfico não sobem no título depois de um toque; divisórias da Carteira só gravam no Salvar.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const MA = ler('micro_app.js');
const CSS = ler('style.css');

test('virar relative não deixa um top antigo empurrar o elemento', () => {
  assert.match(MA, /function relativo\(el\)[^\n]*inset = '0'/);
  assert.doesNotMatch(MA, /position === 'static'\) \w+\.style\.position = 'relative'/);
  assert.match(CSS, /\.g-dir \.seg-dir\.seg-graf \{ position: static; top: auto;/);
});

test('divisórias: mudança vira rascunho, com Salvar e Descartar', () => {
  const i = MA.indexOf('function divisorias('), f = MA.indexOf('// ---------- 14.', i);
  const dv = MA.slice(i, f);
  assert.ok(i > 0 && f > i);
  assert.match(dv, /data-dva="s"/);
  assert.match(dv, /data-dva="x"/);
  assert.doesNotMatch(dv, /setTimeout/, 'nada pode gravar sozinho depois de um tempo');
  const grava = dv.slice(dv.indexOf('function grava()'), dv.indexOf('function salva()'));
  assert.doesNotMatch(grava, /definirMeta/, 'grava só mostra o rascunho');
  assert.match(dv.slice(dv.indexOf('function salva()')), /definirMeta/);
  assert.match(dv, /function descarta\(\) \{\s*q = q0\.slice\(\)/);
  assert.match(CSS, /\.dv-ac\[hidden\] \{ display: none; \}/);
});
