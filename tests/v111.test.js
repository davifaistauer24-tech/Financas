// v1.11 · revisão de design: topo com o fundo da página, "R$" grudado no número, rótulos dos cartões sem corte no celular,
// "Até a Meta" do Por dia cabendo (sem centavos, "/dia" no rótulo), menu lateral em uma linha e nomes repetidos na pendência.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const MicroApp = require(path.join(__dirname, '..', 'src', 'micro_app.js'));
const css = ler('style.css'), bloco = css.slice(css.indexOf('/* v1.11 · revisão de design'));

test('topo das abas: fundo da página, sem desfoque transparente', () => {
  assert.ok(bloco.length > 100);
  assert.match(bloco, /header\.topo \{ background-color: var\(--fundo\); background-image: var\(--bg-img, none\); background-attachment: fixed;/);
  assert.match(bloco, /backdrop-filter: none/);
});

test('cartões do Hoje no celular: rótulo sem reticências, valor desce quando não cabe', () => {
  assert.match(bloco, /@media \(max-width: 640px\) \{\s*\.kpi \.kl > div \{ flex-wrap: wrap;/);
  assert.match(bloco, /\.kpi \.kl span \{ white-space: normal; overflow: visible; \}/);
});

test('RX_NUM: "R$ 1.027,28/dia" também diminui até caber; R$ com espaço fixo também vale', () => {
  const { RX_NUM } = MicroApp;
  for (const s of ['R$ 1.027,28/dia', 'R$\u00a01.027,28/dia', '−R$\u00a01.086', 'R$\u00a047.078,15']) assert.ok(RX_NUM.test(s), s);
  assert.ok(!RX_NUM.test('por dia'));
});

test('rsJunto: troca o espaço depois de "R$" por espaço fixo e roda antes dos centavos', () => {
  const s = ler('micro_app.js');
  const rx = /R\$ (?=[\d−-])/g;
  assert.ok(s.includes('const RX_RS = /R\\$ (?=[\\d−-])/g;'));
  assert.equal('gasto R$ 3.788 de R$ 6.000 · −R$ 12'.replace(rx, 'R$\u00a0'), 'gasto R$\u00a03.788 de R$\u00a06.000 · −R$\u00a012');
  assert.equal('R$ ou R$ mil'.replace(rx, 'R$\u00a0'), 'R$ ou R$ mil');
  assert.match(s, /rsJunto\(raiz\); centavos\(raiz\);/);
  assert.equal('R$ 48 mil de R$ 956 mil'.replace(/(\d) (?=(mil|mi)\b)/g, '$1\u00a0'), 'R$ 48\u00a0mil de R$ 956\u00a0mil');
  assert.ok(s.includes('const RX_MIL = /(\\d) (?=(mil|mi)\\b)/g;'));
});

test('pendência "sem grupo": cada nome uma vez só', () => {
  const s = ler('pendencias.js');
  const m = s.match(/const nomes = (.+);\n/); assert.ok(m);
  const nomes = eval(m[1]);
  assert.equal(nomes(['Mercado', 'Mercado', 'Restaurante', 'Combustível', 'Mercado']), 'Mercado, Restaurante, Combustível');
  assert.equal(nomes(['a', 'b', 'c', 'd', 'e', 'a']), 'a, b, c, d…');
});

test('menu lateral mais largo e ano no mês do Orçamento', () => {
  assert.match(bloco, /:root \{ --lateral: 264px; \} \.lat-it \{ white-space: nowrap; \}/);
  assert.match(bloco, /\.ob-m small::before \{ content: '\/'; \}/);
});

test('Por dia no computador: "Até a Meta /dia" sem centavos', () => {
  assert.ok(ler('app.js').includes("L.push(['Até a Meta /dia', brl(c.ateMetaDia), ''])"));
});
