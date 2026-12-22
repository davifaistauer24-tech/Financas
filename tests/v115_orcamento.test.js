// v1.15 · Orçamento com microinterações (Davi: "O orçamento não tem nenhuma microinteração"): as colunas sobem quando o
// painel aparece na tela (antes subiam no render, longe da vista), a luz corre até o mês tocado, as barras das linhas enchem
// com mola, os valores contam, a coluna afunda no dedo, setas do teclado e arrastar as linhas trocam de mês.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const corpo = (txt, fn) => { const ini = txt.indexOf('function ' + fn + '('); assert.ok(ini > 0, fn); return txt.slice(ini, txt.indexOf('\n  function ', ini + 10)); };

test('o painel do Orçamento marca o que as microinterações usam', () => {
  const f = corpo(ler('app.js'), 'orcamentoPainel');
  assert.match(f, /<section class="painel orc" data-mi="orc">/);
  assert.match(f, /<div class="ol" data-ln="\$\{esc\(l\.linha\)\}" data-g="\$\{Math\.round\(l\.gastei\)\}">/);   // a linha e o valor, para a troca de mês ir do número de antes ao novo
  assert.match(f, /data-orcmes="\$\{d\.m\}"/);
});

test('MicroApp liga o Orçamento e cada parte respeita "reduzir movimento"', () => {
  const app = ler('micro_app.js'), f = corpo(app, 'orcamento');
  assert.match(app, /\$\$\('\[data-mi="orc"\]', raiz\)\.forEach\(orcamento\);/);
  assert.match(f, /if \(!uma\(sec, 'orc'\)\) return;/);                       // o MutationObserver chama liga de novo: liga uma vez por painel
  assert.match(f, /const calmo = M\(\)\.calmo\(\)/); assert.match(f, /if \(!calmo\) \{/);
  assert.match(f, /if \(e\.button > 0 \|\| M\(\)\.calmo\(\)\) return; sq\.para\(0\.92\)/);
  assert.match(f, /if \(lado && !M\(\)\.calmo\(\)\) volta\.por/);
  // entrada: espera aparecer na tela e só anima uma vez por quadro de meses (tocar num mês não faz as colunas subirem de novo)
  assert.match(f, /quandoVisivel\(sec, \(\) => \{/);
  assert.match(f, /ant\.chave === chave/); assert.match(f, /!sec\.closest\('\.fluir'\)/);
  assert.match(f, /else if \(!mem\.viu\)/);
  // troca de mês: luz que corre, barras que vão das larguras de antes às novas, números que contam
  assert.match(f, /orc-luz/); assert.match(f, /enche\(ol, a \? a\.w : 0, 0\); conta\(ol, a \? a\.g : 0\)/);
  // teclado e arrastar
  assert.match(f, /keydown/); assert.match(f, /'ArrowRight'/); assert.match(f, /'Home'/); assert.match(f, /on\.focus\(\{ preventScroll: true \}\)/);
  assert.match(f, /arrasta\(lin,/); assert.match(f, /if \(mouse\(e\)\) return false/);   // no computador o mouse não arrasta as linhas (seleciona texto)
  // a onda do toque também sai das colunas
  assert.match(app, /\.seg-graf button, \.ob'\)/);
});

test('o mesmo jeito de escrever dinheiro do app (o número que conta termina igual ao do render)', () => {
  const app = ler('micro_app.js'), a = ler('app.js');
  const nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const mk = (src, rx) => new Function('nf0', 'return ' + src.match(rx)[1])(nf0);
  const doMicro = mk(app, /const brlOrc = (\(v\) => \{[^\n]*?\});/), doApp = mk(a, /const brl = (\(v\) => \{[^\n]*?\});/);
  [0, 12.4, 999.5, 1234, -56.7, 98765.4].forEach((v) => assert.equal(doMicro(v), doApp(v), String(v)));
});

test('CSS: sem a subida no render, sem transição que atrase a mola, luz atrás das colunas, movimento reduzido', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'style.css'), 'utf8');
  assert.doesNotMatch(css, /\.ob-pilha i \{[^}]*animation: sobe/);
  assert.match(css, /\.orc \.ol-tr > div \{ transition: none; \}/);
  assert.match(css, /\.fluir \.orc \.ol-tr > div \{ animation: none; \}/);
  assert.match(css, /\.orc-cols > \.ob \{ position: relative; z-index: 1; \}/);
  assert.match(css, /\.orc-luz \{ position: absolute;[^}]*z-index: 0;[^}]*pointer-events: none;/);
  assert.match(css, /\.orc-lin \{ touch-action: pan-y; \}/);   // rolar a página para cima e para baixo continua com o dedo nas linhas
  assert.match(css, /@media \(hover: hover\) \{\n  \.orc-cols \.ob-pilha/);   // o clarear das outras colunas é só com mouse
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.orc-luz \{ display: none; \}/);
});
