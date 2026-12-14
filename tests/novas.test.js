// Funções novas da v0.69 (B6, itens 43–49): ciclo do cartão, limite por grupo, visão conjunta, patrimônio,
// desfazer ao apagar gasto e lembretes. Dados sintéticos.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const Ciclo = src('ciclo.js');

// ---------------------------------------------------------------- 43 · ciclo do cartão
test('ciclo: compra antes do fechamento fica na fatura do mês; no dia do fechamento já vai para a próxima', () => {
  const cfg = { fecha: 5, vence: 12 };
  assert.deepEqual(Ciclo.faturaDe('2026-12-04', cfg), { ini: '2026-11-05', fecha: '2026-12-05', vence: '2026-12-12', chave: '2026-12' });
  assert.deepEqual(Ciclo.faturaDe('2026-12-05', cfg), { ini: '2026-12-05', fecha: '2027-01-05', vence: '2027-01-12', chave: '2027-01' });
  assert.equal(Ciclo.faturaDe('2026-12-31', cfg).fecha, '2027-01-05');
});

test('ciclo: vencimento antes do dia do fechamento cai no mês seguinte', () => {
  const f = Ciclo.faturaDe('2026-11-20', { fecha: 25, vence: 3 });
  assert.equal(f.fecha, '2026-11-25');
  assert.equal(f.vence, '2026-12-03');
});

test('ciclo: dia 31 e dia 30 viram o último dia em fevereiro (comum e bissexto) e em abril', () => {
  const c31 = { fecha: 31, vence: 8 };
  assert.equal(Ciclo.faturaDe('2027-02-10', c31).fecha, '2027-02-28');
  assert.equal(Ciclo.faturaDe('2028-02-10', c31).fecha, '2028-02-29');
  assert.equal(Ciclo.faturaDe('2027-04-10', c31).fecha, '2027-04-30');
  // a compra no último dia de fevereiro (que é o dia do fechamento) vai para março
  const f = Ciclo.faturaDe('2027-02-28', c31);
  assert.equal(f.ini, '2027-02-28'); assert.equal(f.fecha, '2027-03-31'); assert.equal(f.vence, '2027-04-08');
  // dia 30 com vencimento 31: em fevereiro os dois caem no dia 28
  const f2 = Ciclo.faturaDe('2027-02-01', { fecha: 30, vence: 31 });
  assert.equal(f2.fecha, '2027-02-28'); assert.equal(f2.vence, '2027-02-28');
  // virada do ano
  assert.equal(Ciclo.faturaDe('2026-12-31', c31).fecha, '2027-01-31');
});

test('ciclo: estado mostra a fatura fechada até vencer, a atual, a próxima e o melhor dia', () => {
  const cfg = { fecha: 5, vence: 12 };
  let e = Ciclo.estado('2026-12-08', cfg);
  assert.equal(e.fechada.fecha, '2026-12-05'); assert.equal(e.fechada.vence, '2026-12-12');
  assert.equal(e.atual.fecha, '2027-01-05'); assert.equal(e.proxima.fecha, '2027-02-05');
  assert.equal(e.melhorDia, '2027-01-05'); assert.equal(e.hojeMelhor, false);
  e = Ciclo.estado('2026-12-13', cfg);                          // venceu: não há mais fatura fechada pendente
  assert.equal(e.fechada, null);
  e = Ciclo.estado('2026-12-05', cfg);                          // hoje é o dia do fechamento = melhor dia
  assert.equal(e.hojeMelhor, true); assert.equal(e.melhorDia, '2026-12-05');
  assert.equal(e.fechada.fecha, '2026-12-05');
});

test('ciclo: resumo soma total e em aberto de cada fatura', () => {
  const compras = [
    { data: '2026-11-04', valor: 50, pago: 50 },   // fatura que fechou 05/11
    { data: '2026-11-05', valor: 100, pago: 100 }, // fechada (05/11 a 04/12)
    { data: '2026-12-04', valor: 40, pago: 0 },
    { data: '2026-12-05', valor: 70, pago: 0 },    // atual
    { data: '2027-01-05', valor: 30, pago: 0 },    // próxima (parcela futura)
  ];
  const r = Ciclo.resumo(compras, '2026-12-08', { fecha: 5, vence: 12 });
  assert.equal(r.fechada.total, 140); assert.equal(r.fechada.aberto, 40); assert.equal(r.fechada.diasVence, 4);
  assert.equal(r.atual.total, 70); assert.equal(r.proxima.total, 30);
});

test('ciclo: sem os dois dias o cartão fica sem ciclo; definir valida e apaga', () => {
  const d = {};
  assert.deepEqual(Ciclo.config(d), {});
  assert.equal(Ciclo.definir(d, 'BTG', 'fecha', '5'), '');
  assert.deepEqual(Ciclo.config(d), {});                         // só o fechamento: ainda sem ciclo
  assert.equal(Ciclo.definir(d, 'BTG', 'vence', 12), '');
  assert.deepEqual(Ciclo.config(d), { BTG: { fecha: 5, vence: 12 } });
  assert.deepEqual(Ciclo.doCartao(d, 'btg'), { fecha: 5, vence: 12 });
  assert.match(Ciclo.definir(d, 'BTG', 'vence', '32'), /1 a 31/);
  Ciclo.definir(d, 'BTG', 'fecha', ''); Ciclo.definir(d, 'BTG', 'vence', '');
  assert.equal(d.cartoesCiclo, undefined);
});

test('ciclo: doEstado só devolve cartões com os dois dias e usa as compras de cada um', () => {
  const S = { hoje: '2026-12-08', cartoes: ['BTG', 'Nubank'], compras: [
    { card: 'BTG', data: '2026-12-01', valor: 10, pago: 0 }, { card: 'Nubank', data: '2026-12-01', valor: 99, pago: 0 }, { card: 'btg', data: '2026-12-06', valor: 5, pago: 0 }] };
  assert.deepEqual(Ciclo.doEstado({}, S), {});
  const r = Ciclo.doEstado({ cartoesCiclo: { btg: { fecha: 5, vence: 12 }, Nubank: { fecha: 3 } } }, S);
  assert.deepEqual(Object.keys(r), ['BTG']);
  assert.equal(r.BTG.fechada.total, 10); assert.equal(r.BTG.atual.total, 5);
  assert.deepEqual(Ciclo.doEstado({ cartoesCiclo: { BTG: { fecha: 5, vence: 12 } } }, null), {});
});

// ---------------------------------------------------------------- 44 · limite por grupo
const Motor = src('engine.js'); global.Motor = global.Motor || Motor;
const Limites = src('limites.js');
function dadosLim() {
  return {
    versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [], entradas: { ajuste: {}, pago: {} }, cartoes: { pagamentos: [], alocacoes: [], conferencias: [] },
    renda: [{ data: '2026-12-05', desc: 'Salário', valor: 4000, situacao: 'Real', pctInvestir: 0.1 }], caixinhas: [], caixinhasPct: [], caixinhasSaldo: [], caixinhasSaidas: [], caixinhasDela: [],
    regrasGrupos: [{ chave: 'pizza', grupo: 'Delivery', tipo: 'Contém' }, { chave: 'mercado', grupo: 'Mercado', tipo: 'Contém' }],
    gastos: [
      { data: '2026-12-02', desc: 'Pizza Norte', valor: 90, precisava: 'Não', forma: 'PIX', obs: '', idCartao: '' },
      { data: '2026-12-09', desc: 'Pizza Sul', valor: 160, precisava: 'Não', forma: 'PIX', obs: '', idCartao: '' },
      { data: '2026-11-20', desc: 'Pizza Velha', valor: 500, precisava: 'Não', forma: 'PIX', obs: '', idCartao: '' },     // outro mês: não conta
      { data: '2026-12-03', desc: 'Mercado Bairro', valor: 100, precisava: 'Sim', forma: 'PIX', obs: '', idCartao: '' },
      { data: '2026-12-04', desc: 'Lanche', valor: 30, precisava: 'Não', forma: 'PIX', obs: 'grupo: Delivery', idCartao: '' },   // grupo manual
    ],
  };
}
test('limite: sem limite não há nada; com limite soma o gasto do grupo no mês', () => {
  const d = dadosLim(), res = Motor.calcular(d, '2026-12-14');
  assert.deepEqual(Limites.doMes(d, res, '2026-12'), []);
  assert.deepEqual(Limites.alertas(d, res, '2026-12'), []);
  assert.equal(Limites.definir(d, 'Delivery', '300'), '');
  assert.equal(Limites.definir(d, 'mercado', 1000), '');
  const L = Limites.doMes(d, res, '2026-12');
  assert.equal(L[0].grupo, 'Delivery'); assert.equal(L[0].gasto, 280); assert.equal(L[0].nivel, 1);   // 93%
  assert.equal(L[1].grupo, 'mercado'); assert.equal(L[1].gasto, 100); assert.equal(L[1].nivel, 0);
  assert.deepEqual(Limites.alertas(d, res, '2026-12').map((x) => x.grupo), ['Delivery']);
});
test('limite: passou de 100% é nível 2; 80% exato já avisa; apagar volta ao normal', () => {
  const d = dadosLim(), res = Motor.calcular(d, '2026-12-14');
  Limites.definir(d, 'Delivery', '250');
  assert.equal(Limites.doMes(d, res, '2026-12')[0].nivel, 2);
  Limites.definir(d, 'Delivery', '350');
  assert.equal(Limites.doMes(d, res, '2026-12')[0].nivel, 1);                    // 280/350 = 80%
  assert.match(Limites.definir(d, 'Delivery', 'abc'), /reais/);
  Limites.definir(d, 'Delivery', ''); Limites.definir(d, 'Mercado', '');
  assert.equal(d.limitesGrupo, undefined);
});
