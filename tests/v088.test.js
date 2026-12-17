// v0.88 · o mês que fecha negativo no Dinheiro/PIX passa o negativo para o mês seguinte (antes sumia).
// O cartão que não couber vai adiante pela cascata, como sempre. Meses positivos não mudam. Dados sintéticos.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const Motor = src('engine.js'), Fluxo = src('fluxo.js');

const HOJE = '2026-12-14';
const perto = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, a + ' ≠ ' + b);
function base(gastos) {
  const renda = ['2026-10', '2026-11', '2026-12', '2027-01'].map((m) => ({ data: m + '-05', desc: 'Salário', valor: 3000, situacao: 'Real', pctInvestir: 0 }));
  return {
    versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [], entradas: { ajuste: {}, pago: {} },
    cartoes: { pagamentos: [], alocacoes: [], conferencias: [] }, premissas: { cvMeses: 6 },
    renda, cxOpcoes: {}, caixinhas: [], caixinhasPct: [], caixinhasSaldo: [], caixinhasSaidas: [], caixinhasDela: [], gastos, assinaturas: [],
  };
}
const g = (data, valor, forma) => ({ data, desc: 'Compra', valor, forma: forma || 'PIX', precisava: 'Sim', obs: '' });
const linha = (res, mes) => res.painel.find((l) => l.mes === mes);
function fluxoOk(d, res, mes) {
  const f = Fluxo.calcular(d, res, HOJE, mes, mes);
  assert.ok(!f.aviso, mes + ': ' + f.aviso);
  return f;
}

test('Mês negativo: out fecha em -500, nov começa em -500 e o cartão que não cabe vai para dez', () => {
  const d = base([g('2026-10-10', 3500), g('2026-11-10', 2000), g('2026-11-12', 800, 'Cartão BTG')]);
  const res = Motor.calcular(d, HOJE);
  assert.deepEqual(res.avisos, []);
  perto(linha(res, '2026-10').sobra, -500);
  const nov = linha(res, '2026-11'), dez = linha(res, '2026-12');
  perto(nov.saldoAnterior, -500); perto(nov.disponivel, 2500); perto(nov.consumo, 2500); perto(nov.sobra, 0);
  // antes: nov começava do zero, sobrava 200 e dez ficava com 3.200
  perto(dez.saldoAnterior, 0); perto(dez.arrasto, 300); perto(dez.sobra, 2700);
  perto(res.ritmo.meses['2026-12'].meta, 2700);
  const f = fluxoOk(d, res, '2026-11');
  perto(f.destinos.find((x) => /^Negativo de /.test(x.nome)).v, 500);
  fluxoOk(d, res, '2026-12');
});

test('Dois meses negativos seguidos somam; a Meta nunca fica abaixo de zero', () => {
  const d = base([g('2026-10-10', 3500), g('2026-11-10', 3500), g('2026-12-03', 1000)]);
  const res = Motor.calcular(d, HOJE);
  assert.deepEqual(res.avisos, []);
  perto(linha(res, '2026-11').sobra, -1000);
  const dez = linha(res, '2026-12');
  perto(dez.saldoAnterior, -1000); perto(dez.disponivel, 2000); perto(dez.sobra, 1000);
  assert.ok(res.ritmo.meses['2026-11'].meta >= 0);
  ['2026-10', '2026-11', '2026-12', '2027-01'].forEach((m) => fluxoOk(d, res, m));
});

test('Mês corrente negativo: o previsto do mês seguinte fecha a conta (disponível - consumo = sobra)', () => {
  const d = base([g('2026-10-10', 3000), g('2026-11-10', 3000), g('2026-12-03', 3500), g('2026-12-05', 300, 'Cartão BTG')]);
  const res = Motor.calcular(d, HOJE);
  assert.deepEqual(res.avisos, []);
  perto(linha(res, '2026-12').sobra, -500);
  const jan = linha(res, '2027-01'), p = jan.previsto;
  perto(jan.saldoAnterior, -500); perto(jan.arrasto, 300); perto(p.saldoAnterior, -500);
  perto(p.disponivel - p.consumo, p.sobra);
  perto(p.sobra, jan.sobra - p.restante);
  const f = fluxoOk(d, res, '2027-01');
  perto(f.destinos.find((x) => /^Negativo de /.test(x.nome)).v, 500);
});

test('Mês positivo: nada muda (a sobra passa como antes e não aparece negativo no Fluxo)', () => {
  const d = base([g('2026-10-10', 1000), g('2026-11-10', 2500), g('2026-12-03', 3400), g('2026-12-05', 200, 'Cartão BTG')]);
  const res = Motor.calcular(d, HOJE);
  assert.deepEqual(res.avisos, []);
  perto(linha(res, '2026-11').saldoAnterior, 2000); perto(linha(res, '2026-12').saldoAnterior, 2500);
  const jan = linha(res, '2027-01');
  perto(jan.saldoAnterior, 1900); assert.ok(jan.previsto.saldoAnterior >= 0);
  ['2026-11', '2026-12', '2027-01'].forEach((m) => {
    const f = fluxoOk(d, res, m);
    assert.ok(f.destinos.filter((x) => /^Negativo de /.test(x.nome)).every((x) => x.v < 0.5));
  });
});

test('Meses futuros continuam sem carregar nada, nem negativo', () => {
  const d = base([g('2027-01-10', 13000)]);
  const res = Motor.calcular(d, HOJE);
  perto(linha(res, '2027-01').sobra, -1000);
  const fev = linha(res, '2027-02');
  assert.ok(fev); perto(fev.saldoAnterior, 0);
});
