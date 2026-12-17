// v0.97 · microinterações fiéis ao mockup, ícones em todo lugar, barras sóbrias, "pode gastar" sem salto, Extrato lembra o grupo.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const IS = src('icones_svg.js');

test('ícone pelo nome: comida, celular, mercado e compras não se confundem', () => {
  assert.equal(IS.porNome('Restaurante'), 'prato');
  assert.equal(IS.porNome('Almoço no centro'), 'prato');
  assert.equal(IS.porNome('iFood'), 'delivery');
  assert.equal(IS.porNome('Celular (1/10)'), 'celular');
  assert.equal(IS.porNome('Internet fibra'), 'internet');
  assert.equal(IS.porNome('Mercado'), 'mercado');
  assert.equal(IS.porNome('Mercado Livre'), 'compras');
  assert.equal(IS.porNome('Combustível'), 'gasolina');
  assert.equal(IS.porNome('PIX'), 'pix');
  assert.equal(IS.porNome('Cartão Azul'), 'cartao');
  assert.equal(IS.porNome('qualquer coisa'), 'etiqueta');
  assert.equal(IS.porNome('qualquer coisa', '-'), '-');
});

test('todo ícone que o porNome devolve existe no conjunto e tem jeito de mexer', () => {
  const nomes = ['Restaurante', 'iFood', 'Celular', 'Internet', 'Mercado', 'Uber', 'Farmácia', 'Academia', 'Netflix', 'Spotify', 'Aluguel', 'Presente', 'Viagem', 'Gato', 'Café', 'Roupa'];
  nomes.forEach((n) => { const k = IS.porNome(n); assert.ok(IS.IC[k], n + ' → ' + k); });
  assert.ok(IS.MEXE_DE.prato);
  assert.match(IS.svg('prato'), /^<svg class="ic"/);
});

test('Extrato: forma de pagamento vira ícone (PIX só ícone, cartão com o nome) e previsto vira relógio', () => {
  const t = ler('tela_extrato.js');
  assert.match(t, /class="ex-fm"/);
  assert.match(t, /soIc = \{ pix: 1, dinheiro: 1, assin: 1, invest: 1 \}/);
  assert.match(t, /IS\.svg\('pendente', 'ic'\)/);
  assert.match(t, /porNome\(p \? p\.base : g\.desc, '-'\)/);
});

test('ícones em todo lugar: títulos, abas, ações e status ganham ícone e o + do texto sai', () => {
  const m = ler('micro_app.js');
  ['function enfeita(', '.kpi .rot', '.seg-graf button[data-dir]', '.ct-abas button', '.ct-item .ds', "'engrenagem'", 'GLIFO_IC', ".ct-selo, .ct-mes > span, .ex-hoje.fut"].forEach((s) => assert.ok(m.includes(s), s));
  assert.match(m, /replace\(\/\^\\s\*\\\+\\s\*\/, ''\)/);
  // o que os enfeites acrescentam não dispara outro liga
  assert.match(m, /ms\.every\(soEnfeite\)/);
});

test('onda do toque, ícone que mexe e barras que crescem respeitam menos movimento', () => {
  const m = ler('micro_app.js'), css = ler('style.css');
  assert.match(m, /function ondaToque\(\)[\s\S]{0,200}calmoMi\(\)/);
  assert.match(m, /function barrasCrescem\(raiz\) \{\s*if \(calmoMi\(\)\) return;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.onda-toque \{ display: none; \} \}/);
  assert.match(css, /\.ct-item\.sel \.ck \{ animation: none; \}/);
});

test('linha que desliza não fica com duas faixas de ações', () => {
  const m = ler('micro_app.js');
  assert.match(m, /\$\$\(':scope > \.dz-ac', row\)\.forEach/);
});
