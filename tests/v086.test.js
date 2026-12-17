// v0.86 · "Por dia até o fim do mês" para na linha Sustentável (não pula para a Meta quando o gasto passa dela)
// e o histórico dos modelos começa em set/2026, com faixa padrão enquanto há menos de 6 meses. Dados sintéticos.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const Motor = src('engine.js'), Projecao = src('projecao.js');

const HOJE = '2026-12-14';
const perto = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, a + ' ≠ ' + b);
function base(extra) {
  return Object.assign({
    versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [], entradas: { ajuste: {}, pago: {} },
    cartoes: { pagamentos: [], alocacoes: [], conferencias: [] }, premissas: { cvMeses: 6 },
    renda: [], cxOpcoes: {}, caixinhas: [], caixinhasPct: [], caixinhasSaldo: [], caixinhasSaidas: [], caixinhasDela: [], gastos: [], assinaturas: [],
  }, extra || {});
}
const g = (data, desc, valor, o) => Object.assign({ data, desc, valor, forma: 'Pix', precisava: 'Sim', obs: '' }, o || {});

// renda 2.000 desde set, nada gasto até dez (a Meta de dez carrega a sobra: 8.000), sobra planejada 20% (P = 1.600, S = 2.000)
function gastandoPorDia(v) {
  const renda = ['2026-09', '2026-10', '2026-11', '2026-12'].map((m) => ({ data: m + '-05', desc: 'Salário', valor: 2000, situacao: 'Real', pctInvestir: 0 }));
  const gastos = []; for (let d = 1; d <= 14; d++) gastos.push(g('2026-12-' + String(d).padStart(2, '0'), 'Mercado', v));
  return Motor.calcular(base({ renda, gastos, percentuais: [{ linha: 'Sobra planejada', mes: '2026-09', pct: 20 }] }), HOJE).ritmo.cartao;
}

test('Por dia: passar da Sustentável não libera mais por dia', () => {
  const abaixo = gastandoPorDia(140), acima = gastandoPorDia(150), bem = gastandoPorDia(250);
  assert.deepEqual([abaixo.linhaDia, abaixo.sustentavel], [2000, 2000]);
  perto(abaixo.porDia, (2000 - 1960) / 18); assert.equal(abaixo.passouLinha, 0);
  // antes: 150/dia (2.100 no dia 14) passava para a Meta e o Por dia subia para ~328
  assert.ok(acima.ritmoFase > 300, 'a fase do Ritmo continua como estava');
  assert.equal(acima.linhaDia, 2000, 'o alvo fica na Sustentável');
  perto(acima.passouLinha, 100); assert.ok(acima.porDia < 0);
  assert.ok(acima.folgaDia < 0, 'a folga do cartão é contra a mesma linha');
  perto(acima.ateMetaDia, (8000 - 2100) / 18); assert.ok(acima.temMetaAcima);
  // gastar mais só aumenta o "passou"
  assert.ok(bem.passouLinha > acima.passouLinha);
});

test('Por dia: na fase planejada (P) o alvo continua sendo a P; sem Meta acima, nada muda', () => {
  const c = gastandoPorDia(100);
  assert.equal(c.tipoLinhaDia, 'P'); perto(c.porDia, (1600 - 1400) / 18); perto(c.porDia, c.ritmoFase);
  const renda = [{ data: '2026-12-05', desc: 'Salário', valor: 2000, situacao: 'Real', pctInvestir: 0 }];
  const so = Motor.calcular(base({ renda, gastos: [g('2026-12-03', 'Mercado', 500)] }), HOJE).ritmo.cartao;
  perto(so.porDia, so.ritmoFase); assert.equal(so.temMetaAcima, false);
});

// fev a ago bem caros (outra vida), set a nov parecidos: só set a nov contam
function dadosHist() {
  const vals = { '2026-02': 5000, '2026-03': 4000, '2026-04': 4500, '2026-05': 3000, '2026-06': 2500, '2026-07': 2600, '2026-08': 2800, '2026-09': 1050, '2026-10': 950, '2026-11': 1000 };
  const gastos = Object.keys(vals).map((m) => g(m + '-10', 'Mercado', vals[m]));
  const renda = []; for (let k = 0; k < 28; k++) { const t = 2026 * 12 + 1 + k; renda.push({ data: Math.floor(t / 12) + '-' + String(t % 12 + 1).padStart(2, '0') + '-05', desc: 'Salário', valor: 4000, situacao: 'Real', pctInvestir: 0.2 }); }
  return base({ gastos, renda });
}

test('Histórico: consumo típico e Projeção começam em set/26; os lançamentos antigos continuam lá', () => {
  const d = dadosHist(), res = Motor.calcular(d, HOJE);
  const T = Projecao.consumoTipico(d, res);
  assert.equal(T.texto, 'set/26 a nov/26');
  assert.ok(T.valor >= 950 && T.valor <= 1050, String(T.valor));
  assert.equal(d.gastos.length, 10);                                   // nada apagado
  const P = Projecao.calcular(d, res);
  assert.ok(!P.erro, P.erro);
  assert.equal(P.histIni, '2026-09');
  assert.equal(P.nHist, 3);
  assert.ok(P.faixaPadrao);
});

test('Histórico curto: a faixa padrão abre o leque para cerca de ±18% em volta do típico', () => {
  const d = dadosHist(), res = Motor.calcular(d, HOJE), P = Projecao.calcular(d, res), t = P.tabela[0];
  const c10 = t.sobraP50 - t.sobraP10, c90 = t.sobraP90 - t.sobraP50;    // quanto o consumo varia para cima e para baixo
  // só com os 3 meses (950 a 1.050) o leque seria de uns ±50
  assert.ok(c10 > 0.10 * P.tipico && c10 < 0.25 * P.tipico, 'P10: ' + c10);
  assert.ok(c90 > 0.10 * P.tipico && c90 < 0.25 * P.tipico, 'P90: ' + c90);
  perto(t.sobraP50, t.renda - t.inv - t.cx - t.assin - t.parc - P.tipico, 60);
});
