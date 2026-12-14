// Testes dos gráficos da caixinha (v0.56): próximos aportes com a sua parte e a da Alice empilhadas,
// saldo projetado com as duas áreas e o mini gráfico do cartão.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const Motor = src('engine.js'), Cx = src('caixinhas.js');
global.Motor = Motor;
const TC = src('tela_caixinhas.js'), Gr = TC._graf;

const HOJE = '2026-12-14';
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const C = { esc: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'), brl: (v) => 'R$ ' + Math.round(v).toLocaleString('pt-BR'),
  mesCurto: (m) => MESES[+m.slice(5, 7) - 1] + '/' + m.slice(2, 4) };
function dados(modo, soMinha) {
  return {
    versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [], entradas: { ajuste: {}, pago: {} }, cartoes: { pagamentos: [], alocacoes: [], conferencias: [] },
    renda: [{ data: '2026-11-05', desc: 'Salário', valor: 5400, situacao: 'Real', pctInvestir: 0.2 }, { data: '2026-12-05', desc: 'Salário', valor: 5400, situacao: 'Real', pctInvestir: 0.2 }],
    cxOpcoes: { renda: '3000', dia: '10' },
    caixinhas: [{ nome: 'Casa', criada: '2026-10', ativa: true, saldoApp: 2000, saldoEm: '2026-12-01', tipo: 'Reserva', delaModo: modo, delaValor: null, delaDesde: modo ? '2026-12' : '', soMinha: !!soMinha }],
    caixinhasPct: [{ nome: 'Casa', mes: '2026-10', pct: 0.05 }], caixinhasSaldo: [], caixinhasSaidas: [],
    caixinhasDela: modo ? [{ caixinha: 'Casa', mes: '2026-12', valor: 150, obs: '', depositado: '2026-12-11' }] : [],
    gastos: [{ data: '2026-12-06', desc: 'Caixinha: Casa', valor: 270, precisava: '—', forma: 'Reserva', obs: '', idCartao: '' }],
  };
}
const carregar = (d) => { const res = Motor.calcular(d, HOJE); return Cx.carregar(d, res.renda, HOJE); };

test('caixinha conjunta: cada mês mostra a sua parte e a da Alice, com legenda', () => {
  const S = carregar(dados('Mesmo %')), i = S.itens[0];
  assert.ok(i.aporte[0] > 0 && i.delaMes[0] > 0, 'os dados têm as duas partes');
  const h = Gr.barrasAportes(C, S, i, Cx);
  assert.match(h, /<i class="eu feito"/, 'a sua parte de dezembro (já feita) aparece');
  assert.match(h, /<i class="ela feito"/, 'a parte da Alice de dezembro (já feita) aparece');
  assert.match(h, /<i class="eu"/, 'a sua parte prevista dos próximos meses aparece');
  assert.match(h, /<i class="ela"/, 'a parte prevista da Alice dos próximos meses aparece');
  assert.match(h, /Você<\/span>.*Alice<\/span>/, 'legenda Você / Alice');
  assert.match(h, /você R\$ 270,00 \(feito\) · Alice R\$ 150,00 \(feito\) · total R\$ 420,00/, 'a dica de dezembro dá os dois valores e o total');
  const nEu = (h.match(/<i class="eu[^"]*" style/g) || []).length, nEla = (h.match(/<i class="ela[^"]*" style/g) || []).length;
  assert.equal(nEu, 6); assert.equal(nEla, 6, 'os 6 meses têm as duas partes');
});

test('caixinha só sua: barras de uma cor, sem legenda', () => {
  const S = carregar(dados('')), i = S.itens[0], h = Gr.barrasAportes(C, S, i, Cx);
  assert.doesNotMatch(h, /class="ela/); assert.doesNotMatch(h, /cx-leg/);
  assert.equal((h.match(/<i class="eu[^"]*" style/g) || []).length, 6);
});

test('saldo projetado: duas áreas (você e Alice), total na borda, valor final e sem números quebrados', () => {
  const S = carregar(dados('Mesmo %')), i = S.itens[0], pts = Gr.pontosSaldo(C, S, i);
  assert.ok(pts.every((p) => Math.abs(p.eu + p.ela - p.v) < 0.01), 'você + Alice = total em cada ponto');
  assert.ok(pts[pts.length - 1].ela > pts.find((p) => p.hoje).ela, 'a parte dela cresce com os aportes previstos');
  for (const W of [360, 900]) {
    const s = Gr.svgSaldo(C, i, pts, W);
    assert.match(s, /class="pv-area cx-aeu"/); assert.match(s, /class="pv-area cx-aela"/);
    assert.match(s, /Você R\$ .*Alice R\$ .*Total/);
    assert.doesNotMatch(s, /NaN|undefined|Infinity/);
  }
});

test('"só a minha parte" ligada: o gráfico mostra só a sua parte, sem a faixa da Alice', () => {
  const S = carregar(dados('Mesmo %', true)), i = S.itens[0], pts = Gr.pontosSaldo(C, S, i), s = Gr.svgSaldo(C, i, pts, 600);
  assert.ok(pts.every((p) => p.ela === 0)); assert.doesNotMatch(s, /cx-aela/); assert.doesNotMatch(s, /NaN|undefined/);
});

test('mini gráfico do cartão: faixa da Alice em cima na conjunta, uma área na só sua', () => {
  global.Graf = src('graf.js');
  const a = Gr.spark(carregar(dados('Mesmo %')), carregar(dados('Mesmo %')).itens[0]);
  assert.match(a, /var\(--ela\)/); assert.doesNotMatch(a, /NaN|undefined/);
  const b = Gr.spark(carregar(dados('')), carregar(dados('')).itens[0]);
  assert.doesNotMatch(b, /--ela/);
});

// v0.57: como nos dados do Davi: "Mesmo %", depósitos dela em caixinhasDela ("adiantado: ...") e sem a renda dela em Opções
function dadosReais() {
  const d = dados('Mesmo %'); d.cxOpcoes = {};
  d.caixinhas[0].delaDesde = '2026-10';
  d.caixinhasPct = [{ nome: 'Casa', mes: '2026-10', pct: 0.2 }, { nome: 'Casa', mes: '2027-01', pct: 0.25 }];
  d.caixinhasDela = [{ caixinha: 'Casa', mes: '2026-11', valor: 1285.6, depositado: '2026-10-27', obs: 'adiantado: depositou em 27/10/2026' },
    { caixinha: 'Casa', mes: '2026-12', valor: 1280, depositado: '2026-12-06', obs: 'adiantado: depositou em 06/12/2026' }];
  return d;
}
test('dados reais: a parte da Alice aparece em dezembro e nos próximos meses (estimada sem a renda dela)', () => {
  const S = carregar(dadosReais()), i = S.itens[0];
  assert.equal(Math.round(i.delaMes[0]), 1280, 'dezembro tem o depósito dela');
  assert.equal(i.delaMes[1], 0, 'sem a renda dela, o cálculo não projeta janeiro');
  const DF = Gr.delaFutura(S, i);
  assert.ok(DF.usou); assert.equal(DF.v[1], 1600, 'janeiro: 1280 ÷ 20% × 25% = 1600'); assert.ok(DF.est[1]);
  const h = Gr.barrasAportes(C, S, i, Cx), nEla = (h.match(/<i class="ela[^"]*" style/g) || []).length;
  assert.equal(nEla, 6, 'as 6 barras têm a parte dela');
  assert.match(h, /Alice R\$ 1\.600,00 \(estimado\)/);
  assert.match(h, /preencha a renda dela em Opções/);
  // a barra dela é a total (por trás) e a sua vai na frente, mais baixa
  const m = h.match(/<i class="ela feito" style="height:([\d.]+)%"><\/i><i class="eu feito" style="height:([\d.]+)%"/);
  assert.ok(m && +m[1] > +m[2], 'em dezembro a dela sai por trás da sua: ' + (m && m.slice(1)));
  const pts = Gr.pontosSaldo(C, S, i), fim = pts[pts.length - 1], hoje = pts.find((p) => p.hoje);
  assert.ok(fim.ela > hoje.ela + 1000, 'o saldo projetado soma a parte estimada dela');
  assert.ok(pts.every((p) => Math.abs(p.eu + p.ela - p.v) < 0.01));
  assert.doesNotMatch(Gr.svgSaldo(C, i, pts, 400), /NaN|undefined/);
});
test('com a renda dela preenchida, vale o cálculo (sem estimativa)', () => {
  const d = dadosReais(); d.cxOpcoes = { renda: '6400' };
  const S = carregar(d), i = S.itens[0], DF = Gr.delaFutura(S, i);
  assert.equal(DF.usou, false); assert.ok(i.delaMes[1] > 0);
  assert.doesNotMatch(Gr.barrasAportes(C, S, i, Cx), /estimad/);
});
