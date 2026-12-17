// v0.89: Hoje mais enxuto (opção A). Em cima: Por dia, Livre, Investido e Caixinhas; Cartões vira uma faixa de atalho.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const corpo = (txt, nome) => { const i = txt.indexOf('function ' + nome + '('); assert.ok(i > 0, nome); return txt.slice(i, txt.indexOf('\n  function ', i + 10)); };

test('topo do Hoje: Livre, Investido e Caixinhas; saíram Gasto do mês, Consumo, Custo de vida e o cartão Cartões', () => {
  const app = ler('app.js');
  const p = corpo(app, 'telaPainel');
  assert.match(p, /kpi\('Livre'/);
  assert.match(p, /kpi\('Investido'/);
  assert.match(p, /cartaoProjecao\(\)/);
  assert.match(p, /'kpi-livre'/);
  for (const r of ["kpi('Consumo'", "kpi('Custo de vida'", "kpi('Cartões'", "'chance de estourar'", "'com o plano'"]) assert.ok(!p.includes(r), r);
  // Livre leva Na conta e Sobras, e a barra do gasto do mês
  assert.match(p, /'Na conta'/); assert.match(p, /'Sobras'/); assert.match(p, /gasto /);
});

test('consumo e fim do mês viram uma linha no Por dia (celular e computador)', () => {
  const app = ler('app.js');
  assert.match(corpo(app, 'heroHoje'), /hero-meta">\$\{linhaConsumo\(\)\}/);
  assert.match(corpo(app, 'cartaoDia'), /kpi-meta">\$\{linhaConsumo\(\)\}/);
  assert.match(corpo(app, 'linhaConsumo'), /fim do mês/);
});

test('Cartões: faixa de atalho que abre a tela Cartões, só no mês atual', () => {
  const app = ler('app.js');
  const f = corpo(app, 'faixaCartoes');
  assert.match(f, /class="cart-faixa" data-acao="cartoes"/);
  assert.match(f, /aria-label="Abrir Cartões"/);
  assert.match(corpo(app, 'telaPainel'), /cartaoProjecao\(\)[\s\S]{0,80}faixaCartoes\(\)/);
  const css = ler('style.css');
  assert.match(css, /\.cart-faixa \{[^}]*min-height: 48px/);
});

test('Ritmo: as barras de mês e linha da fase saíram; o gráfico fica', () => {
  const app = ler('app.js');
  assert.ok(!/class="progs"/.test(corpo(app, 'telaPainel')));
});

test('gráficos: 12 meses sai do seletor do Hoje e continua no Futuro', () => {
  const app = ler('app.js');
  const g = (app.match(/const GRAF = \[[\s\S]*?\];/) || [''])[0];
  assert.ok(!g.includes("'proj'"));
  assert.match(app, /'proj'/);   // a tela 12 meses do Futuro continua
});

test('grade do topo: 3 cartões até 999px (Livre largo no celular) e 4 no computador', () => {
  const css = ler('style.css');
  assert.match(css, /@media \(max-width: 640px\) \{\s*\.kpis-topo \.kpi-livre \{ grid-column: span 2; \}/);
  assert.match(css, /@media \(min-width: 641px\) \{\s*\.kpis-topo \{ grid-template-columns: repeat\(3, minmax\(0, 1fr\)\); \}/);
  assert.match(css, /\.kpis-topo \{ grid-template-columns: minmax\(0, 1\.15fr\) repeat\(3, minmax\(0, 1fr\)\); \}/);
  assert.ok(!/repeat\(6, minmax\(0, 1fr\)\); \}\s*\.kpis-topo \.kpi-dia/.test(css));
});
