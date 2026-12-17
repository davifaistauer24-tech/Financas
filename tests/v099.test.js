// v0.99: dinheiro de outra pessoa direto na caixinha, Desfazer do Guardar mais, filtro das outras entradas e o + no meio
// da barra de baixo. Dados sintéticos. Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const Motor = src('engine.js'), Cx = src('caixinhas.js');

const HOJE = '2026-12-17';
const G = (data, desc, valor, forma, obs) => ({ data, desc, valor, precisava: forma === 'Reserva' ? '—' : 'Não', forma, obs: obs || '', idCartao: '' });
function base(tipo) {
  return {
    versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [], entradas: { ajuste: {}, pago: {} },
    cartoes: { pagamentos: [], alocacoes: [], conferencias: [] },
    renda: [{ data: '2026-11-01', desc: 'Salário', valor: 6000, situacao: 'Real', pctInvestir: 0.2 }, { data: '2026-12-01', desc: 'Salário', valor: 6000, situacao: 'Real', pctInvestir: 0.2 }],
    caixinhas: [{ nome: 'Casa', criada: '2026-09', ativa: true, saldoApp: 10000, saldoEm: '2026-12-10', tipo: tipo || 'Reserva' }],
    caixinhasPct: [], caixinhasSaldo: [], caixinhasSaidas: [], caixinhasDela: [],
    gastos: [G('2026-11-05', 'Mercado', 600, 'PIX'), G('2026-11-20', 'Luz', 200, 'PIX'), G('2026-12-03', 'Mercado', 500, 'PIX'), G('2026-12-12', 'Farmácia', 80, 'PIX')],
  };
}
const copia = (d) => JSON.parse(JSON.stringify(d));
const casa = (d, hoje) => { const res = Motor.calcular(d, hoje || HOJE), S = Cx.carregar(d, res.renda, hoje || HOJE); return { res, S, it: S.itens.find((x) => x.nome === 'Casa') }; };
const numeros = (d) => {
  const r = Motor.calcular(d, HOJE), lp = r.painel.find((x) => x.mes === '2026-12'), k = r.ritmo.cartao || {};
  return { sobra: lp.sobra, separado: lp.separado, renda: lp.renda, sust: r.ritmo.meses['2026-12'].sustentavel, folga: k.folga, porDia: k.porDia };
};
// o jeito de antes: "Outra entrada" + "Guardar mais" no mesmo dia
function jeitoAntigo() {
  const d = base(), { S, it } = casa(d);
  d.ganhos.push({ data: HOJE, desc: 'Presente', tipo: 'Outra entrada', valor: 1200, obs: '' });
  Cx.guardarAvulso(S, it, 1200);
  return d;
}

test('dinheiro de outra pessoa entra no saldo da caixinha e não mexe em renda, livre, separado nem Ritmo', () => {
  const d0 = base(), d = base(), { S, it } = casa(d);
  const antes = it.hoje;
  assert.ok(Cx.aporteTerceiros(S, it, 1200, 'Ana', 'presente'));
  assert.deepEqual(d.caixinhasTerceiros, [{ data: HOJE, caixinha: 'Casa', valor: 1200, de: 'Ana', obs: 'presente' }]);
  const depois = casa(d).it;
  assert.ok(Math.abs(depois.hoje - antes - 1200) < 0.01, 'saldo +1200');
  assert.equal(depois.aporte[0], casa(d0).it.aporte[0], 'não vira o depósito do mês');
  assert.deepEqual(numeros(d), numeros(d0));
  assert.ok(depois.fluxos.some((f) => f.o === 'de Ana' && f.v === 1200));
  assert.equal(Cx.aporteTerceiros(S, it, 0, 'x'), false);
});

test('o jeito antigo distorcia o Ritmo; trocar o Guardar mais por "de outra pessoa" e apagar a entrada volta ao normal sem mudar o saldo', () => {
  const d0 = base(), d = jeitoAntigo();
  const ruim = numeros(d), certo = numeros(d0);
  assert.notEqual(ruim.sust, certo.sust, 'o separado de 1200 sem renda derrubava o sustentável');
  const saldoAntes = casa(d).it.hoje;
  const { S, it } = casa(d), av = Cx.avulsosDe(S, it);
  assert.equal(av.length, 1); assert.equal(av[0].tipo, 'guardar'); assert.equal(av[0].valor, 1200);
  assert.ok(Cx.converterEmTerceiros(S, it, av[0], 'Ana'));
  assert.equal(d.gastos.filter((g) => g.forma === 'Reserva').length, 0);
  assert.equal(d.caixinhasTerceiros[0].data, HOJE);
  const j = Cx.entradaIgual(d, HOJE, 1200);
  assert.equal(j, 0);
  d.ganhos.splice(j, 1);
  assert.ok(Math.abs(casa(d).it.hoje - saldoAntes) < 0.01, 'o saldo da Casa não muda');
  assert.deepEqual(numeros(d), certo);
  assert.equal(Cx.converterEmTerceiros(S, it, av[0], 'x'), false, 'o mesmo lançamento não troca duas vezes');
});

test('com o saldo digitado depois, no mesmo dia (saldoDia), a troca também não muda o saldo', () => {
  const d = jeitoAntigo();
  Object.assign(d.caixinhas[0], { saldoApp: 8000, saldoEm: HOJE, saldoDia: 1200 });
  const antes = casa(d).it.hoje;
  const { S, it } = casa(d);
  Cx.converterEmTerceiros(S, it, Cx.avulsosDe(S, it)[0], 'Ana');
  assert.ok(Math.abs(casa(d).it.hoje - antes) < 0.01);
  assert.ok(Math.abs(casa(d).it.hoje - 8000) < 0.01);
});

test('Desfazer tira o Guardar mais ou o de outra pessoa; o saldo digitado no mesmo dia depois fica como foi digitado', () => {
  const d = base(); let { S, it } = casa(d);
  Cx.guardarAvulso(S, it, 300); Cx.aporteTerceiros(S, it, 200, 'Mãe');
  ({ S, it } = casa(d));
  let av = Cx.avulsosDe(S, it);
  assert.deepEqual(av.map((a) => a.tipo).sort(), ['guardar', 'terceiros']);
  const antes = it.hoje;
  assert.ok(Cx.desfazerAvulso(S, it, av.find((a) => a.tipo === 'terceiros')));
  ({ S, it } = casa(d));
  assert.ok(Math.abs(it.hoje - (antes - 200)) < 0.01);
  assert.ok(Cx.desfazerAvulso(S, it, Cx.avulsosDe(S, it)[0]));
  assert.equal(d.gastos.filter((g) => g.forma === 'Reserva').length, 0);
  assert.equal(d.caixinhasTerceiros.length, 0);
  // saldo digitado hoje depois do Guardar mais: desfazer mantém o número digitado
  const d2 = base(); ({ S, it } = casa(d2));
  Cx.guardarAvulso(S, it, 500);
  Object.assign(d2.caixinhas[0], { saldoApp: 12000, saldoEm: HOJE, saldoDia: 500 });
  ({ S, it } = casa(d2));
  assert.ok(Cx.desfazerAvulso(S, it, Cx.avulsosDe(S, it)[0]));
  assert.equal(d2.caixinhas[0].saldoDia, 0);
  assert.ok(Math.abs(casa(d2).it.hoje - 12000) < 0.01);
  // o que é velho (mais de 2 meses) não aparece para desfazer
  const d3 = base(); d3.gastos.push(G('2026-09-01', 'Caixinha: Casa', 100, 'Reserva', 'avulso (fora do aporte do mês)'));
  ({ S, it } = casa(d3));
  assert.equal(Cx.avulsosDe(S, it).length, 0);
});

test('caixinha de Saldo: o de outra pessoa não sai do "na conta" (não estava no livre)', () => {
  const d0 = base('Saldo'), d = base('Saldo'), { S, it } = casa(d);
  Cx.aporteTerceiros(S, it, 1000, 'Pai');
  const c0 = Motor.calcular(d0, HOJE).naConta(), c = Motor.calcular(d, HOJE).naConta();
  assert.ok(Math.abs(c.conta - c0.conta) < 0.01);
  assert.ok(Math.abs(c.livre - c0.livre) < 0.01);
});

test('renomear leva junto o de outra pessoa; exportar e importar têm a aba Caixinhas_Terceiros', () => {
  const d = base(), { S, it } = casa(d);
  Cx.aporteTerceiros(S, it, 50, 'Vó');
  Cx.renomear(S, it, 'Casa própria');
  assert.equal(d.caixinhasTerceiros[0].caixinha, 'Casa própria');
  const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
  assert.match(ler('exportar.js'), /'Caixinhas_Terceiros'/);
  assert.match(ler('importer.js'), /aba\('Caixinhas_Terceiros'\)/);
  assert.match(ler('importer.js'), /caixinhasSaidas, caixinhasTerceiros,/);
});

test('telas: Mais › Dinheiro de outra pessoa, Guardado a mais com Desfazer, filtro Outras entradas e o + no meio da barra', () => {
  const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
  const tc = ler('tela_caixinhas.js'), ex = ler('tela_extrato.js'), app = ler('app.js'), css = ler('style.css');
  assert.match(tc, /b\('terceiros', 'Dinheiro de outra pessoa'/);
  assert.match(tc, /data-cx="av:x:\$\{n\}">Desfazer/);
  assert.match(tc, /data-cx="av:t:\$\{n\}">Era de outra pessoa/);
  assert.match(tc, /tirarEntradaIgual\(C, data, v\)/);
  assert.match(ex, /data-rout="1"/);
  assert.match(ex, /soOut \? \[\] : E\.dados\.renda/);
  assert.match(app, /t\.dataset\.rout/);
  // 5 colunas: Hoje, Extrato, +, Futuro, Menu; o leque abre no meio; o menu do topo saiu (o id não repete)
  assert.match(css, /nav\.abas \{[^}]*repeat\(5, minmax\(0, 1fr\)\)/);
  assert.match(css, /nav\.abas \.leque \{ position: absolute; left: 50%;/);
  const bb = app.slice(app.indexOf('function barraBaixo('), app.indexOf('let gotaX'));
  assert.ok(bb.indexOf('id="fab"') < bb.indexOf("b('futuro'") && bb.indexOf("b('futuro'") < bb.indexOf('id="btMenu"'));
  assert.equal((app.match(/id="btMenu"/g) || []).length, 1);
});
