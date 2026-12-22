// v1.08 · celular: a lista não rola sozinha ao marcar uma compra e a barra "Saiu da conta / Salvar"
// fica opaca, no pé da folha, sem cobrir as compras. O teclado encolhe a tela em vez de empurrá-la.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const raiz = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(raiz, 'src', 'style.css'), 'utf8');
const bloco = css.slice(css.indexOf('v1.08 · celular'));

test('âncora de rolagem desligada no documento e na folha (o render troca a tela inteira)', () => {
  assert.match(bloco, /html, \.folha-corpo \{ overflow-anchor: none; \}/);
});

test('barra de pagamento: fundo sólido que vence a regra de transparência da v1.02', () => {
  assert.match(bloco, /\.ct-corpo > \.ct-rodape\.ct-rodape \{ background-color: var\(--card-solido, var\(--card\)\)/);
});

test('na folha a barra encosta no pé (desconta o respiro de baixo da folha), não fica na altura da barra de abas', () => {
  assert.match(bloco, /\.folha-corpo \{ --folha-pb: calc\(32px \+ env\(safe-area-inset-bottom\)\); padding-bottom: var\(--folha-pb\); \}/);
  assert.match(bloco, /\.folha \.ct-rodape \{ bottom: calc\(-1 \* var\(--folha-pb\)\)/);
});

test('teclado do celular encolhe a tela (index.html e build.py)', () => {
  for (const f of ['index.html', path.join('tools', 'build.py')]) {
    const t = fs.readFileSync(path.join(raiz, f), 'utf8');
    assert.match(t, /name="viewport" content="[^"]*interactive-widget=resizes-content/, f);
  }
});
