'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const Temas = require('../src/temas.js');

test('v0.92 · Hoje no computador: Por dia e Ritmo à esquerda, números e atalhos à direita', () => {
  const app = ler('app.js'), css = ler('style.css');
  assert.match(app, /<div class="hoje-grade"><div class="hg-esq">' \+ cartaoDia\(\) \+ '%%RITMO%%<\/div><div class="hg-dir">'/);
  assert.match(app, /h\.replace\('%%RITMO%%', \(\) => gr\)/, 'o Ritmo entra por função (sem $ especiais)');
  assert.match(css, /@media \(min-width: 1300px\) \{[\s\S]*?\.hg-esq, \.hg-dir \{ display: flex; flex-direction: column;/);
  assert.match(css, /grid-template-areas: "dia" "kp" "cf" "at" "rit"/);
  assert.match(app, /function alturaRitmo\(alvo, padrao\)/);
  assert.match(css, /\.kpi\.kpi-dia \.dias-mini \{ margin-top: auto;/, 'os dias descem para a base do cartão');
  assert.match(css, /:root \{ --vao: 16px; \}/, 'vão do computador na grade de 8');
});

test('v0.92 · o Por dia se destaca do fundo e do cartão comum em temas claros, escuros e pastéis', () => {
  const C = Temas.contraste;
  const temas = {
    Claro: { modo: 'claro', fundo: '#f0f1f3', campo: '#ffffff', texto: '#222222', destaque: '#2F5D8A' },
    Menta: { modo: 'claro', fundo: '#eef5f1', campo: '#ffffff', texto: '#1f2a24', destaque: '#3c8f6a' },
    'Meia-noite': { modo: 'escuro', fundo: '#0f1420', campo: '#182032', texto: '#e8ecf4', destaque: '#6ea8ff' },
    'Algodão-doce': { modo: 'pastel', fundo: '#fbeff6', campo: '#ffffff', texto: '#3a2340', destaque: '#d0649e' },
  };
  for (const [n, t] of Object.entries(temas)) {
    const r = Temas.derivar(n, t), cor = r.vars['--hero-sup'].match(/#[0-9a-f]{6}/i)[0];
    if (r.estilo === 'vidro' || r.estilo === 'contorno') continue;
    assert.ok(C(cor, t.fundo) >= 1.1, n + ': Por dia x fundo ' + C(cor, t.fundo).toFixed(2));
    assert.ok(C(cor, t.campo) >= 1.08, n + ': Por dia x cartão ' + C(cor, t.campo).toFixed(2));
    assert.ok(C(t.texto, cor) >= 4.5, n + ': texto legível no Por dia');
  }
});
