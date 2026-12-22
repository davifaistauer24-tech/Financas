// v0.83 · o aporte no Fluxo: a linha "Carteira: aportes" abre no que foi comprado, nas taxas do envio ao exterior e no
// que ficou parado na conta lá fora; o aporte em andamento aparece na dica. Dados sintéticos.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const Motor = src('engine.js'), Ap = src('aporte.js'), Fx = src('fluxo.js');

const HOJE = '2026-12-14';
const G = (data, desc, valor, forma) => ({ data, desc, valor, precisava: 'Não', forma, obs: '', idCartao: '' });

function dados(bova) {
  return {
    versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [],
    entradas: { ajuste: {}, pago: {} }, cartoes: { pagamentos: [], alocacoes: [], conferencias: [] },
    renda: [{ data: '2026-12-05', desc: 'Salário', valor: 5400, situacao: 'Real', pctInvestir: 0.2 }],
    caixinhas: [], caixinhasPct: [], caixinhasSaldo: [], caixinhasSaidas: [], caixinhasDela: [],
    gastos: [G('2026-12-02', 'Mercado', 300, 'PIX')],
    carteira: {
      classes: [{ classe: 'Ações', meta: 0.5, fracao: true }, { classe: 'Internacional', meta: 0.5, fracao: true }], cambio: { USD: 5.4 },
      ativos: [{ ticker: 'BOVA11', classe: 'Ações', qtd: 10, valor: bova, nota: 1, moeda: 'BRL' }, { ticker: 'IVV', classe: 'Internacional', qtd: 2, valor: 1000, nota: 1, moeda: 'USD' }, { ticker: 'VOO', classe: 'Internacional', qtd: 1, valor: 3000, nota: 1, moeda: 'USD' }],
    },
  };
}
const fluxo = (d) => { Ap.sincronizarGastos(d); const F = Fx.calcular(d, Motor.calcular(d, HOJE), HOJE, '2026-12'); return { F, inv: F.destinos.find((x) => x.nome === 'Investimentos') }; };
const soma = (o) => Object.values(o).reduce((s, v) => s + v, 0);

test('envio ao exterior: o que virou ativo, as taxas e o que ficou parado na conta', () => {
  const d = dados(9000);
  const r = Ap.calcular(d, { aporte: 3000 }); Ap.guardarPlano(d, r, { aporte: 3000 }, '2026-12-03');
  assert.equal(Ap.registrarRemessa(d, 2000, 360, '2026-12-05'), '');          // 360 × 5,40 = 1.944; taxa 56
  assert.equal(Ap.aportar(d, 'IVV', 0.2, 1000, '2026-12-08'), '');
  const { F, inv } = fluxo(d);
  const it = F.itens.Investimentos;
  assert.equal(it['Carteira: aportes'], undefined);
  assert.equal(Math.round(it['IVV (exterior)']), 1000);
  assert.equal(Math.round(it['Taxas do envio ao exterior']), 56);
  assert.equal(Math.round(it['Parado na conta no exterior']), 944);
  assert.ok(Math.abs(soma(it) - inv.v) < 0.01, 'a soma bate com o bloco');
  assert.equal(Fx.abertura(F, 'Investimentos', inv.v, 8).length, 3, 'o bloco abre nos três itens');
  assert.deepEqual({ n: F.aporteAtivo.n, feitas: F.aporteAtivo.feitas }, { n: 1, feitas: 1 }, 'o VOO ainda falta comprar');
});

test('compra no Brasil: cada ativo pelo nome, já sem os rendimentos parados', () => {
  const d = dados(1000);
  const r = Ap.calcular(d, { aporte: 600, rendBR: 100 }); Ap.guardarPlano(d, r, { aporte: 600, rendBR: 100 }, '2026-12-03');
  assert.ok(d.carteiraPlano.linhas.some((l) => l.ticker === 'BOVA11'));
  assert.equal(Ap.aportar(d, 'BOVA11', 3, 390, '2026-12-03'), '');
  const { F, inv } = fluxo(d);
  assert.equal(Math.round(F.itens.Investimentos.BOVA11), 290);                 // 390 − 100 que já estavam na corretora
  const prev = Object.keys(F.itens.Investimentos).filter((k) => /^Investir previsto/.test(k)).reduce((s, k) => s + F.itens.Investimentos[k], 0);
  assert.ok(Math.abs(inv.v - prev - 290) < 0.01);                               // v1.06: o bloco também leva o Investir previsto
});

test('sem carteira: o Fluxo continua como antes', () => {
  const d = dados(1000); delete d.carteira;
  d.gastos.push(G('2026-12-06', 'Tesouro Selic', 500, 'Investimento'));
  const { F, inv } = fluxo(d);
  // v1.06: o Investir previsto (1.080 do plano − 500 já investidos) fica dentro de Investimentos
  assert.equal(inv.v, 1080); assert.deepEqual(F.itens.Investimentos, { 'Tesouro Selic': 500, 'Investir previsto · sem ativo definido': 580 }); assert.equal(F.aporteAtivo, null);
});

test('a dica de Investimentos explica as linhas e mostra o aporte em andamento', () => {
  const TA = src('tela_analises.js');
  const d = dados(9000);
  const r = Ap.calcular(d, { aporte: 3000 }); Ap.guardarPlano(d, r, { aporte: 3000 }, '2026-12-03');
  Ap.registrarRemessa(d, 2000, 360, '2026-12-05'); Ap.aportar(d, 'IVV', 0.2, 1000, '2026-12-08');
  const { F } = fluxo(d);
  const C = { esc: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'), brl: (v) => 'R$ ' + Math.round(v) };
  const h = TA._fluxoDica(C, F, 'd:Investimentos');
  assert.match(h, /IVV \(exterior\)/); assert.match(h, /Parado na conta no exterior/); assert.match(h, /Taxas do envio ao exterior/);
  assert.match(h, /acima do dólar comercial/);
  assert.match(h, /Aporte 2026-12-03<\/b> em andamento: 1 compra feita, falta 1/);
});
