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

test('grade do topo (v0.92): 2 × 2 até 999px e, no computador, Por dia ao lado do 2 × 2', () => {
  const css = ler('style.css');
  assert.match(css, /\.kpis-topo \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \}/);
  assert.match(css, /\.hoje-grade \.kpis-topo \{ grid-template-columns: repeat\(4, minmax\(0, 1fr\)\); \}/);
  assert.match(css, /@media \(min-width: 1300px\) \{[\s\S]*?\.hoje-grade \.kpis-topo \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \}/);
  assert.ok(!/\.kpis-topo \.kpi-livre \{ grid-column: span 2; \}/.test(css), 'o Livre não ocupa mais a linha toda');
});
