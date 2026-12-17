// v0.91: sistema de design (escala 8pt, tipos 12/13/15/20/28/44), 3 abas, Liberdade no Hoje, detalhe por cima.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const corpo = (txt, nome) => { const i = txt.indexOf('function ' + nome + '('); assert.ok(i > 0, nome); return txt.slice(i, txt.indexOf('\n  function ', i + 10)); };

test('3 abas embaixo: Hoje, Extrato, Novo e Futuro; Planejar sumiu sem perder telas', () => {
  const app = ler('app.js');
  const b = corpo(app, 'barraBaixo');
  for (const r of ['Hoje', 'Extrato', 'Futuro']) assert.ok(b.includes(r), r);
  assert.ok(!b.includes('Planejar'));
  assert.match(app, /planejar: 'painel'/);
  // as telas do antigo Planejar continuam alcançáveis
  for (const t of ["'plano'", "'caixinhas'", "'virada'", "'assin'", "'parcelas'", "'planej'", "'desejos'"]) assert.ok(app.includes(t), t);
  assert.match(ler('style.css'), /nav\.abas[^}]*repeat\(5/);   // v0.99: + Menu, para o + ficar no meio
});

test('Hoje traz o cartão Liberdade e os atalhos do mês', () => {
  const app = ler('app.js');
  const p = corpo(app, 'telaPainel');
  assert.match(p, /cartaoLiberdade\(\)/);
  assert.match(p, /atalhosMes\(\)/);
  const l = corpo(app, 'cartaoLiberdade');
  assert.match(l, /Liberdade\.calcular/);
  assert.match(l, /'kpi-lib'/);
  assert.match(l, /preencha as premissas/);
  const a = corpo(app, 'atalhosMes');
  assert.match(a, /linhasHub\('mes'\)/);
  assert.match(app, /mes: \[\['', \[\['cartoes'.*\['plano'.*\['caixinhas'.*\['assin'.*\['virada'/);
});

test('detalhe abre por cima: folha no celular, painel à direita no computador', () => {
  const app = ler('app.js');
  assert.match(app, /ehFolha/);
  assert.match(app, /folha-veu/);
  assert.match(app, /role="dialog"/);
  assert.match(app, /com-folha/);
  assert.match(app, /Escape/);
  const css = ler('style.css');
  assert.match(css, /\.folha\s*\{/);
  assert.match(css, /@keyframes folhaSobe/);
  assert.match(css, /@keyframes folhaLado/);
  assert.match(css, /@media \(min-width: 1000px\)[\s\S]*?\.folha\s*\{[^}]*width: min\(880px/);
});

test('escala: só tamanhos 11/12/13/15/20/28/44 (mais o número grande) e pesos 500/700/800', () => {
  const css = ler('style.css').replace(/@font-face\s*\{[^}]*\}/g, '');
  const tams = new Set([...css.matchAll(/font-size:\s*(\d+)px/g)].map((m) => +m[1]));
  for (const t of tams) assert.ok([11, 12, 13, 15, 20, 28, 44, 84].includes(t), 'tamanho ' + t);
  const pesos = new Set([...css.matchAll(/font-weight:\s*(\d+)/g)].map((m) => +m[1]));
  for (const p of pesos) assert.ok([500, 700, 800].includes(p), 'peso ' + p);
  assert.match(css, /--r-l: 16px/);
  assert.match(css, /--r-xl: 24px/);
});

test('Por dia em superfície tonal: cada estilo de tema tem a sua, e os temas seguem diferentes', () => {
  const t = ler('temas.js');
  assert.match(t, /'--hero-sup'/);
  assert.match(t, /'--hero-cor'/);
  const n = (t.match(/v\['--hero-sup'\] =/g) || []).length;
  assert.ok(n >= 5, 'um --hero-sup por estilo (' + n + ')');
  const css = ler('style.css');
  assert.match(css, /background-color: var\(--hero-cor, var\(--hero-base\)\)/);
});
