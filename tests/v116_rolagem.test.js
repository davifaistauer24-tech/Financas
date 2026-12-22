// v1.16 · tocar num mês do Orçamento não leva a tela até o Fluxo (Davi: "Consegue fazer o clique no orçamento não scrollar
// para o gráfico de fluxo?"). Causa: o render troca a página inteira e, enquanto o Ritmo e o Fluxo ainda estão vazios, as medidas
// deles forçam o navegador a calcular uma página mais curta; a rolagem é puxada para cima e, quando os gráficos voltam, a tela
// mostra o Fluxo. Agora o redesenho da mesma tela segura a altura de antes e devolve a rolagem ao lugar.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');

test('render: a mesma tela redesenhada segura a altura da página e volta para a mesma rolagem', () => {
  const ini = app.indexOf('  function render() {'), fim = app.indexOf('\n  function renderSync()', ini), r = app.slice(ini, fim);
  assert.ok(ini > 0 && fim > ini);
  // só quando é a mesma tela, sem folha aberta, e já havia uma página desenhada
  assert.match(r, /travar = !trocou && !fAntes && !!\(root && root\.firstElementChild\);/);
  // a altura é presa antes de trocar o HTML e solta só depois dos gráficos que medem a largura (Ritmo, Fluxo) e das microinterações
  const prende = r.indexOf("if (travar) root.style.minHeight = root.offsetHeight + 'px';"), troca = r.indexOf('root.innerHTML = `<div class="casca">');
  const desenha = r.indexOf('desenharRitmo(); Explorar.depois(ctxVirada());'), liga = r.indexOf('MicroApp.liga(root, ctxVirada())'), solta = r.indexOf("root.style.minHeight = '';");
  assert.ok(prende > 0 && prende < troca, 'prende antes do innerHTML');
  assert.ok(solta > desenha && solta > liga, 'solta depois de desenhar');
  // a rolagem volta sem a animação suave do html
  assert.match(r.slice(solta), /h\.style\.scrollBehavior = 'auto'; window\.scrollTo\(0, yAntes\);/);
  // nada entre prender e soltar sai do render no meio (a altura ficaria presa)
  assert.doesNotMatch(r.slice(prende, solta), /\breturn\b/);
});

test('o toque num mês do Orçamento continua só escolhendo o mês e redesenhando', () => {
  assert.match(app, /if \(om\) \{ E\.orcSel = om\.dataset\.orcmes; render\(\); return; \}/);
});
