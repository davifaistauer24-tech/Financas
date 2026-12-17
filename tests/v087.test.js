// v0.87: ao marcar o depósito do mês como feito, a moeda cai na caixinha e o selo FEITO carimba o cartão.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');

test('depósito do mês: o cartão leva a chave e marcar como feito pede a moeda e o selo', () => {
  const cx = ler('tela_caixinhas.js');
  assert.match(cx, /data-apk="\$\{esc\(r\.nome \+ '\|' \+ r\.mes \+ '\|' \+ r\.tipo\)\}"/);
  const ini = cx.indexOf('function gravarLinha('), fim = cx.indexOf('\n  function ', ini + 10), g = cx.slice(ini, fim);
  // só quando vira feito; voltar a previsto não anima
  assert.match(g, /C\.E\.microAp = r\.feito \? \{ k: r\.nome \+ '\|' \+ r\.mes \+ '\|' \+ r\.tipo, t: Date\.now\(\) \} : null;/);
  // o pedido vem antes do mudou(), que redesenha e liga as microinterações
  assert.ok(g.indexOf('C.E.microAp') < g.lastIndexOf('C.mudou()'));
});

test('moedaAporte: acha o cartão pela chave, respeita movimento reduzido e não fica pendurada', () => {
  const app = ler('micro_app.js');
  const ini = app.indexOf('function moedaAporte('), fim = app.indexOf('\n  function ', ini + 10), f = app.slice(ini, fim);
  assert.ok(ini > 0);
  assert.match(f, /\.ap-c\[data-apk\]/);
  assert.match(f, /calmo\(\)/);
  assert.match(f, /Date\.now\(\) - q\.t > 3000/);            // um pedido velho é descartado
  assert.match(f, /mi-moeda/); assert.match(f, /mi-selo/); assert.match(f, /'FEITO'/);
  assert.match(app, /moedaCx\(raiz, E\); moedaAporte\(raiz, E\);/);
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'style.css'), 'utf8');
  assert.match(css, /\.mi-selo \{/);
  assert.match(css, /\.ap-ic\.pulo \{ display: grid; \}/);   // o ícone pula sem sair do lugar
});
