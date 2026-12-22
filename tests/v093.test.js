// v0.93 · a linha tracejada do Ritmo para na Sustentável (a mesma do Por dia): passou dela, não recomeça do
// gasto de hoje rumo à Meta. A Meta vira uma reta fixa e fina de 0 até ela. A régua interna (linhaFase) não muda.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const Motor = src('engine.js');

const HOJE = '2026-12-14';
const perto = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, a + ' ≠ ' + b);
function base(extra) {
  return Object.assign({
    versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [], entradas: { ajuste: {}, pago: {} },
    cartoes: { pagamentos: [], alocacoes: [], conferencias: [] }, premissas: { cvMeses: 6 },
    renda: [], cxOpcoes: {}, caixinhas: [], caixinhasPct: [], caixinhasSaldo: [], caixinhasSaidas: [], caixinhasDela: [], gastos: [], assinaturas: [],
  }, extra || {});
}
const g = (data, valor) => ({ data, desc: 'Mercado', valor, forma: 'Pix', precisava: 'Sim', obs: '' });

// renda 2.000 desde set, nada gasto até dez: P = 1.600, Sustentável = 2.000, Meta = 8.000
function mesGastando(porDia, ate) {
  const renda = ['2026-09', '2026-10', '2026-11', '2026-12'].map((m) => ({ data: m + '-05', desc: 'Salário', valor: 2000, situacao: 'Real', pctInvestir: 0 }));
  const gastos = []; for (let d = 1; d <= (ate || 14); d++) gastos.push(g('2026-12-' + String(d).padStart(2, '0'), porDia));
  const res = Motor.calcular(base({ renda, gastos, percentuais: [{ linha: 'Sobra planejada', mes: '2026-09', pct: 20 }] }), HOJE);
  return { m: res.ritmo.meses['2026-12'], k: res.ritmo.cartao };
}

test('Passou da Sustentável: a tracejada fica na Sustentável e a Meta vira reta fixa', () => {
  const { m, k } = mesGastando(150);           // 2.100 no dia 14, acima da Sustentável
  assert.deepEqual(m.tipos, ['P', 'S', 'M']);
  assert.equal(m.tipos[m.faseFim], 'M', 'a fase interna continua indo para a Meta');
  perto(m.linhaFase[31], 8000);
  // antes: a linha recomeçava do gasto do dia 13 rumo à Meta, e hoje ficava "na linha"
  assert.ok(m.linhaFase[14] > m.real[13]);
  perto(m.linhaVer[31], 2000); assert.equal(m.tipoLinhaVer, 'S');
  assert.ok(m.linhaVer[14] < m.real[14], 'a linha de hoje mostra que passou');
  perto(m.metaFixa, 8000);
  perto(k.folgaDia, m.linhaVer[14] - m.real[14]);
  // gastar mais não move o fim da linha para cima
  const bem = mesGastando(250).m;
  perto(bem.linhaVer[31], 2000); assert.ok(bem.linhaVer[14] < bem.real[14]);
});

test('Abaixo da Sustentável: a tracejada é a mesma de antes; a Meta só fica guardada (v0.95: a reta aparece na fase 3)', () => {
  const { m } = mesGastando(100);              // 1.400 no dia 14, na fase P
  for (let d = 1; d <= 31; d++) perto(m.linhaVer[d], m.linhaFase[d]);
  assert.equal(m.tipoLinhaVer, 'P'); assert.equal(m.metaFixa, 0); perto(m.metaRef, 8000);
});

test('Sem Meta acima da Sustentável: nada muda e não há reta da Meta', () => {
  const renda = [{ data: '2026-12-05', desc: 'Salário', valor: 2000, situacao: 'Real', pctInvestir: 0 }];
  const res = Motor.calcular(base({ renda, gastos: [g('2026-12-03', 2500)] }), HOJE);
  const m = res.ritmo.meses['2026-12'];
  assert.equal(m.metaFixa, 0); perto(m.linhaVer[m.dias], m.linhaFase[m.dias]);   // v1.11: a linha é a reta até o mesmo marco
});

test('O gráfico, a pílula, a lupa e os dias usam a linha que para na Sustentável', () => {
  const app = ler('app.js'), lupa = ler('lupa_ritmo.js');
  assert.ok(!/(m|rt)\.linhaFase/.test(app), 'o app não desenha mais a linhaFase');
  assert.ok(!/m\.linhaFase/.test(lupa));
  assert.match(app, /metaFixa/);
  assert.match(app, /'da Sustentável'/);
  assert.match(lupa, /'Sustentável'/);
  // a régua interna do Modelo continua a mesma
  assert.match(ler('modelo.js'), /c\.linhaFase\[n\]/);
});
