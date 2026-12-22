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

test('Fluxo no computador: faixas de um bloco com galhos saem na mesma ordem em que chegam (sem cruzar)', () => {
  const Fx = require(path.join(__dirname, '..', 'src', 'fluxo.js'));
  const galhos = [
    { nome: 'Ações Nacionais', v: 2151, filhos: { TOTS3: 663, KLBN11: 384, SLCE3: 293, EGIE3: 259, LEVE3: 216, BBAS3: 182, SAPR3: 107, WEGE3: 47 } },
    { nome: 'Fundo de investimento Verallia', v: 1681 },
    { nome: 'Criptomoedas', v: 960, filhos: { BTC: 960 } },
    { nome: 'Na corretora (ainda não comprado)', v: 5 },
  ];
  const F = { total: 9288, fontes: [{ nome: 'Salário', v: 9288, cor: 'renda' }],
    destinos: [{ nome: 'Livre para o mês', v: 1518, cor: 'livre' }, { nome: 'Caixinhas', v: 2973, cor: 'cx' }, { nome: 'Investimentos', v: 4797, cor: 'inv' }],
    grupos: [], grupoLista: { Gasolina: 331, Saúde: 229 }, itens: {}, galhos: { Investimentos: galhos } };
  const L = Fx.layoutLargo(F, 1500, 420, 900, 'Investimentos');
  assert.ok(L, 'o layout largo coube');
  const inv = L.dest.find((x) => x.nome === 'Investimentos');
  const saem = L.faixas.filter((f) => f.dn === 'Investimentos' && Math.abs(f.x1 - (L.xc[2] + L.nW)) < 0.01 && f.gn && !f.gn.includes('|'));
  assert.equal(saem.length, 4);
  const porSaida = saem.slice().sort((a, b) => a.y1 - b.y1).map((f) => f.gn), porChegada = saem.slice().sort((a, b) => a.y2 - b.y2).map((f) => f.gn);
  assert.deepEqual(porSaida, porChegada);
  assert.ok(saem.every((f) => f.y1 >= inv.y - 0.01 && f.y1 + f.h <= inv.y + inv.h + 0.01), 'tudo sai de dentro do bloco');
});

test('v1.12d · Cartões "(13)" junto do valor, busca do Extrato sem reticências, Caixinhas sem cartão dentro de cartão', () => {
  assert.ok(ler('app.js').includes("brl2(tot) + '\\u00a0(' + abertos.length + ')'"));
  const ex = ler('tela_extrato.js');
  assert.ok(!ex.includes('Buscar em todos os meses…') && ex.includes('placeholder="Buscar em todos os meses"'));
  assert.match(css, /\.cx \.ct-corpo > \.cx-hero \{ background: transparent;[^}]*border: 0;[^}]*box-shadow: none;/);
  assert.match(css, /@media \(max-width: 640px\) \{ \.ex-busca \.busca \{ padding-right: 12px; \} \.ex-fbt \{ padding: 8px 12px; \} \}/);
});
