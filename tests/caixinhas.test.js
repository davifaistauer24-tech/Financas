// Testes do "pago com caixinha" (v0.39): migração, saldo, mesmo número nas telas, renomear.
// Rodar: node --test tests/
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const Motor = src('engine.js'), Cx = src('caixinhas.js'), NG = src('novogasto.js'), Estrat = src('estratificacao.js'), Exp = src('exportar.js');

const HOJE = '2026-12-14', CX = 'Davi + Alice';
const G = (data, desc, valor, forma, obs, extra) => ({ data, desc, valor, precisava: forma === 'Reserva' ? '—' : 'Não', forma, obs: obs || '', idCartao: '', ...(extra || {}) });
const r2 = (x) => Math.round(x * 100) / 100;

// Dados como estavam até a v0.38: marca nas Observações + "Resgate: X" com "cobre:" (só o Bless tinha)
function dadosAntigos() {
  return {
    versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [],
    entradas: { ajuste: {}, pago: {} }, cartoes: { pagamentos: [], alocacoes: [], conferencias: [] },
    renda: [{ data: '2026-11-05', desc: 'Salário', valor: 5400, situacao: 'Real', pctInvestir: 0.2 }, { data: '2026-12-05', desc: 'Salário', valor: 5400, situacao: 'Real', pctInvestir: 0.2 }],
    caixinhas: [{ nome: CX, criada: '2026-12', ativa: true, saldoApp: 0, saldoEm: '2026-12-01', tipo: 'Reserva' }],
    caixinhasPct: [], caixinhasSaldo: [], caixinhasSaidas: [],
    caixinhasDela: [{ caixinha: CX, mes: '2026-12', valor: 192.07, obs: '', depositado: '2026-12-11' }],
    gastos: [
      G('2026-12-03', 'Caixinha: ' + CX, 170.15, 'Reserva'),
      G('2026-12-02', 'Mercado', 80, 'PIX'),
      G('2026-12-05', 'Strike', 53, 'PIX', 'caixinha: ' + CX),
      G('2026-12-05', 'Resgate da caixinha ' + CX, -53, 'Reserva'),            // resgate sem "cobre:", grafia diferente
      G('2026-12-10', 'Cinema', 31, 'Cartão Nubank', 'caixinha: davi + alice; com a Alice'),   // marca em minúsculas, sem resgate
      G('2026-12-12', 'Pizza', 25, 'PIX', 'caixinha: Davi + Alice'),          // sem resgate
      G('2026-12-13', 'Bless', 108, 'PIX', 'caixinha: Davi + Alice'),
      G('2026-12-13', 'Resgate: Davi + Alice', -108, 'Reserva', 'cobre: Bless'),
    ],
  };
}
const migrado = () => { const d = dadosAntigos(); Cx.migrarPagosCx(d); return d; };
const saldo = (d, nome) => {
  const res = Motor.calcular(d, HOJE), S = Cx.carregar(d, res.renda, HOJE);
  return S.itens.find((i) => i.nome === (nome || CX));
};

test('migração: marca vira campo, resgates que pagavam gasto somem, Observações ficam limpas', () => {
  const d = dadosAntigos(), R = Cx.migrarPagosCx(d);
  assert.equal(R.marcados, 4);
  assert.equal(R.resgates, 2);                                                   // Bless (cobre:) e Strike (pelo valor)
  const pagos = d.gastos.filter((g) => g.cx);
  assert.deepEqual(pagos.map((g) => g.desc).sort(), ['Bless', 'Cinema', 'Pizza', 'Strike']);
  assert.ok(pagos.every((g) => g.cx === CX), 'nome igual ao do cadastro, mesmo com a marca em minúsculas');
  assert.ok(!d.gastos.some((g) => /caixinha:|cobre:/i.test(g.obs)), 'nenhum código nas Observações');
  assert.equal(d.gastos.find((g) => g.desc === 'Cinema').obs, 'com a Alice');
  assert.ok(!d.gastos.some((g) => g.forma === 'Reserva' && g.valor < 0), 'nenhuma linha de resgate sobra');
});

test('migração roda uma vez: de novo não muda nada, e resgate novo não é engolido', () => {
  const d = migrado(), antes = JSON.stringify(d);
  assert.equal(Cx.migrarPagosCx(d), null);
  assert.equal(JSON.stringify(d), antes);
  d.gastos.push(G('2026-12-14', 'Resgate: ' + CX, -25, 'Reserva'));         // resgate de verdade (dinheiro para a conta)
  assert.equal(Cx.migrarPagosCx(d), null);
  assert.equal(d.gastos.filter((g) => g.forma === 'Reserva' && g.valor < 0).length, 1);
});

test('saldo: aportes dele e dela menos o que os gastos pagaram (145,22)', () => {
  const it = saldo(migrado());
  assert.equal(r2(it.hoje), r2(170.15 + 192.07 - 53 - 31 - 25 - 108));
  assert.equal(r2(it.hoje), 145.22);
});

test('saldo pode ficar negativo', () => {
  const d = migrado();
  d.gastos.push(G('2026-12-14', 'Hotel', 300, 'Cartão Nubank', '', { cx: CX }));
  assert.equal(r2(saldo(d).hoje), r2(145.22 - 300));
});

test('apagar o gasto devolve o dinheiro à caixinha (não sobra resgate órfão)', () => {
  const d = migrado();
  d.gastos.splice(d.gastos.findIndex((g) => g.desc === 'Bless'), 1);
  assert.equal(r2(saldo(d).hoje), r2(145.22 + 108));
});

test('o mesmo número em todo lugar: Extrato, orçamento, resumo do mês, Estratificação e o "saiu" da caixinha', () => {
  const d = migrado(), res = Motor.calcular(d, HOJE), mes = '2026-12';
  const extrato = d.gastos.filter((g, i) => res.base.g[i].pagoCx && g.data.slice(0, 7) === mes).reduce((s, g) => s + g.valor, 0);
  const orc = res.orcamento(mes).pagoPorCaixinha, resumo = res.resumoMes(mes).pagoPorCaixinha;
  const es = Estrat.calcular(d, res, '2027-01-10', 2);                         // Estratificação olha meses fechados
  const linhaEs = es.naturezas.find((x) => x.natureza === 'Pago por caixinha');
  const it = Cx.carregar(d, res.renda, HOJE).itens[0];
  assert.equal(r2(extrato), 217);
  assert.equal(r2(orc), 217);
  assert.equal(r2(resumo), 217);
  assert.equal(r2(it.saiu[0]), 217);
  assert.equal(r2(linhaEs.mes * 2), 217);
  assert.equal(Estrat.naturezaLanc('Bless', 'Consumo', 'Não', false, true), 'Pago por caixinha');
});

test('fora do orçamento: o mês com e sem a caixinha só muda o "Pago por caixinha"', () => {
  const d = migrado(), sem = JSON.parse(JSON.stringify(d));
  sem.gastos = sem.gastos.filter((g) => !g.cx);
  const a = Motor.calcular(d, HOJE).painel.find((x) => x.mes === '2026-12'), b = Motor.calcular(sem, HOJE).painel.find((x) => x.mes === '2026-12');
  assert.equal(r2(a.sobra), r2(b.sobra));
});

test('renomear a caixinha leva junto os gastos pagos por ela e não muda o saldo', () => {
  const d = migrado(), res = Motor.calcular(d, HOJE), S = Cx.carregar(d, res.renda, HOJE);
  Cx.renomear(S, S.itens[0], 'Nós dois');
  assert.ok(d.gastos.filter((g) => g.cx).every((g) => g.cx === 'Nós dois'));
  assert.equal(r2(saldo(d, 'Nós dois').hoje), 145.22);
});

test('Novo gasto com caixinha: a parte dela leva o campo, o resto é compra normal, sem linha de resgate', () => {
  const d = migrado(), n = d.gastos.length;
  const r = NG.gravar(d, { tipo: NG.T.VISTA, data: '2026-12-14', desc: 'Jantar', valor: '90', prec: 'Não', forma: 'PIX', cx: CX, saiuCx: '60' }, HOJE, { confirmar: () => true });
  assert.ok(r.ok, r.erro);
  const novos = d.gastos.filter((g) => g.desc === 'Jantar');
  assert.equal(d.gastos.length, n + 2);
  assert.deepEqual(novos.map((g) => [g.valor, g.cx || '']).sort(), [[30, ''], [60, CX]]);
  assert.equal(r2(saldo(d).hoje), r2(145.22 - 60));
  const p = NG.gravar(d, { tipo: NG.T.PARC, data: '2026-12-14', desc: 'TV', valor: '900', prec: 'Não', forma: 'Cartão Nubank', parcelas: '3', cx: CX }, HOJE, { confirmar: () => true });
  assert.ok(p.erro, 'parcelado com caixinha é recusado');
});

test('Editar gasto: pagar parte com a caixinha separa o resto; tirar a caixinha devolve', () => {
  const d = migrado(), i = d.gastos.findIndex((g) => g.desc === 'Mercado');
  assert.equal(Cx.pagarComCaixinha(d, i, CX, 50), 50);
  const m = d.gastos.filter((g) => g.desc === 'Mercado');
  assert.deepEqual(m.map((g) => [g.valor, g.cx || '']).sort(), [[30, ''], [50, CX]]);
  assert.equal(r2(saldo(d).hoje), r2(145.22 - 50));
  Cx.tirarCaixinha(d, d.gastos.findIndex((g) => g.desc === 'Mercado' && g.cx));
  assert.equal(r2(saldo(d).hoje), 145.22);
});

test('parcela paga com caixinha segue a mesma regra (fora do orçamento e das parcelas)', () => {
  const d = migrado();
  d.gastos.push(G('2026-12-14', 'Curso (1/3)', 100, 'Cartão Nubank', '', { cx: CX }));
  const res = Motor.calcular(d, HOJE), mes = '2026-12';
  assert.equal(r2(res.orcamento(mes).pagoPorCaixinha), 317);
  assert.equal(r2(res.resumoMes(mes).parcelas), 0);
  assert.equal(r2(saldo(d).hoje), r2(145.22 - 100));
});

test('resgate que não pagou gasto continua sendo resgate (sai da caixinha, entra na conta)', () => {
  const d = migrado();
  d.gastos.push(G('2026-12-14', 'Resgate: ' + CX, -40, 'Reserva'));
  assert.equal(r2(saldo(d).hoje), r2(145.22 - 40));
});

test('exportar para a planilha recria a marca e o resgate', () => {
  const d = migrado(), t = Exp.tabelas ? Exp.tabelas(d) : null;
  if (!t) return;
  const linhas = t.find((x) => x.aba === 'Gastos').linhas;
  assert.ok(linhas.some((l) => l[1] === 'Bless' && /^caixinha: Davi \+ Alice/.test(l[5])));
  assert.ok(linhas.some((l) => l[1] === 'Resgate: ' + CX && l[2] === '-108' && l[5] === 'cobre: Bless'));
});

// v0.55: casos vindos do diagnóstico do Davi
test('migração: par de valor exato ganha de um resgate maior e mais antigo (Woking de 16/06)', () => {
  const d = dadosAntigos();
  d.gastos = [
    G('2026-06-01', 'Caixinha: ' + CX, 400, 'Reserva'),
    G('2026-06-12', 'Resgate caixinha ' + CX, -125.55, 'Reserva'),
    G('2026-06-16', 'Resgate caixinha ' + CX, -78.9, 'Reserva'),
    G('2026-06-16', 'Woking', 78.9, 'Cartão BTG', 'caixinha: ' + CX),
  ];
  const R = Cx.migrarPagosCx(d);
  assert.equal(R.soltos, 0);
  const res = d.gastos.filter((g) => g.forma === 'Reserva' && g.valor < 0);
  assert.deepEqual(res.map((g) => [g.data, g.valor]), [['2026-06-12', -125.55]], 'o de 16/06 some; o de 12/06 fica inteiro');
  assert.equal(d.gastos.find((g) => g.desc === 'Woking').cx, CX);
});

test('migração: resgate "cobre:" sem o gasto fica e conta; quando o gasto é marcado, junta na próxima abertura', () => {
  const d = migrado();
  d.gastos.push(G('2026-12-14', 'Lanche da tarde', 40, 'PIX'));                     // ainda sem marca, nome diferente do "cobre:"
  d.gastos.push(G('2026-12-14', 'Resgate: ' + CX, -40, 'Reserva', 'cobre: Lanche'));
  assert.equal(Cx.migrarPagosCx(d), null);
  const r = d.gastos.find((g) => g.forma === 'Reserva' && g.valor === -40);
  assert.ok(r && /cobre: Lanche/.test(r.obs), 'o "cobre:" continua no resgate');
  assert.equal(r2(saldo(d).hoje), r2(145.22 - 40));
  Cx.pagarComCaixinha(d, d.gastos.findIndex((g) => g.desc === 'Lanche da tarde'), CX, 40);
  const R = Cx.migrarPagosCx(d);
  assert.equal(R.resgates, 1);
  assert.ok(!d.gastos.some((g) => g.forma === 'Reserva' && g.valor === -40), 'resgate repetido some');
  assert.equal(r2(saldo(d).hoje), r2(145.22 - 40), 'sai uma vez só');
});

// v0.55: saldo do app digitado e, no mesmo dia, um gasto pago com a caixinha lançado depois (Bless de 11/12)
function dadosDoDia11() {
  const d = dadosAntigos(); d.cxCampo = 1;
  d.caixinhas[0].tipo = 'Consumo';
  d.gastos = [
    G('2026-12-03', 'Caixinha: ' + CX, 170.15, 'Reserva'),
    G('2026-12-04', 'Xis Adelmo', 31, 'Cartão BTG', '', { cx: CX }),
    G('2026-12-04', 'Gasolina', 24.6, 'Cartão BTG', '', { cx: CX }),
  ];
  return d;
}
const itemEm = (d, hoje, nome) => { const res = Motor.calcular(d, hoje), S = Cx.carregar(d, res.renda, hoje); return { S, it: S.itens.find((i) => i.nome === (nome || CX)) }; };

test('saldo do app: o que é lançado no mesmo dia depois de digitar também sai (Bless)', () => {
  const d = dadosDoDia11();
  let { S, it } = itemEm(d, '2026-12-11');
  assert.equal(r2(it.hoje), 306.62, 'com o aporte da Alice de 11/12, antes do Bless');
  Cx.salvarSaldo(S, it, 306.7, '', Cx.conferirSaldo(S, it, 306.7).dif);
  assert.equal(d.caixinhas[0].saldoDia, 192.07, 'o aporte dela já estava no saldo digitado');
  d.gastos.push(G('2026-12-11', 'Bless', 108, 'Cartão BTG', '', { cx: CX }));   // lançado depois, com a data do mesmo dia
  d.gastos.push(G('2026-12-12', 'Strike bowling', 53, 'Cartão BTG', '', { cx: CX }));
  ({ it } = itemEm(d, HOJE));
  assert.equal(r2(it.hoje), r2(306.7 - 108 - 53));
  delete d.caixinhas[0].saldoDia;                                                // saldo salvo por versão antiga: como antes
  ({ it } = itemEm(d, HOJE));
  assert.equal(r2(it.hoje), r2(306.7 - 53));
});

test('saldo do app digitado de novo no mesmo dia não conta duas vezes', () => {
  const d = dadosDoDia11();
  let { S, it } = itemEm(d, '2026-12-11');
  Cx.salvarSaldo(S, it, 306.7, '');
  ({ S, it } = itemEm(d, '2026-12-11'));
  Cx.guardarAvulso(S, it, 50);
  ({ S, it } = itemEm(d, '2026-12-11'));
  assert.equal(r2(it.hoje), 356.7, 'guardou depois de digitar: soma');
  Cx.salvarSaldo(S, it, 356.7, '');
  ({ it } = itemEm(d, '2026-12-11'));
  assert.equal(r2(it.hoje), 356.7, 'digitou de novo já com os 50: não soma outra vez');
});

test('caixinha de Saldo: guardar/tirar no dia do saldo conta uma vez só', () => {
  const d = dadosDoDia11();
  d.caixinhas.push({ nome: 'Saldo', criada: '2026-12', ativa: true, saldoApp: null, saldoEm: '', tipo: 'Saldo' });
  let { S, it } = itemEm(d, '2026-12-11', 'Saldo');
  Cx.salvarSaldo(S, it, 500, '');
  ({ S, it } = itemEm(d, '2026-12-11', 'Saldo'));
  Cx.moverSaldo(S, it, 20);
  assert.equal(d.caixinhas[1].saldoApp, 500, 'o saldo digitado não muda mais');
  ({ S, it } = itemEm(d, '2026-12-11', 'Saldo'));
  assert.equal(r2(it.hoje), 520);
  assert.equal(r2(S.saldoSemRendimento(it)), 520);
});
