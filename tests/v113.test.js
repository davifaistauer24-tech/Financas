// v1.13 · segunda rodada de caça a bugs: centavos do Por dia, cartão da Projeção sem projeção, cache da Previsão
// e lembrete do depósito da Alice na virada do mês
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const Motor = require('../src/engine.js'), Projecao = require('../src/projecao.js'), Lembretes = require('../src/lembretes.js');

test('Por dia: arredonda para o centavo antes de separar reais e centavos (12,996 é 13,00)', () => {
  const m = src('app.js').match(/const centavos = \(v\) => \{[^\n]*\};/);
  assert.ok(m, 'centavos() no app.js');
  const centavos = new Function('return ' + m[0].replace(/^const centavos = /, '').replace(/;$/, ''))();
  const txt = (v) => { const c = centavos(v); return (c.neg ? '−' : '') + c.i + ',' + c.c; };
  assert.strictEqual(txt(12.996), '13,00');
  assert.strictEqual(txt(12.994), '12,99');
  assert.strictEqual(txt(1234.5), '1234,50');
  assert.strictEqual(txt(-7.999), '−8,00');
  assert.strictEqual(txt(-0.004), '0,00', 'sem "−0,00"');
  assert.strictEqual(txt(0.1 + 0.2), '0,30');
  // nenhum lugar separa os centavos do jeito antigo (que mostrava 12,00 para 12,996)
  ['app.js', 'micro_app.js'].forEach((f) => assert.doesNotMatch(src(f), /c === 100 \? 0 : c/, f));
});

test('Projeção sem 3 meses de consumo: o cartão do Hoje não mostra "cabe até undefined"', () => {
  const d = { versao: 1, gastos: [{ data: '2026-12-10', desc: 'Mercado', valor: 50, precisava: 'Sim', forma: 'PIX', obs: '' }], renda: [] };
  const p = Projecao.calcular(d, Motor.calcular(d, '2026-12-22'));
  assert.ok(p && p.erro && !p.tabela, 'a projeção volta só { erro }');
  const s = src('app.js');
  assert.match(s, /if \(!P \|\| !P\.tabela\) return kpi\('Caixinhas 12m'/);
  assert.match(s, /const P = E\.proj; if \(!P \|\| !P\.tabela\) return;/);
});

test('Previsão: mudar a data de um gasto (mesmo valor) refaz a vista dos meses fechados', () => {
  const Mod = require('../src/modelo.js'), Prev = require('../src/previsao.js'), orig = Mod.recalibrar;
  let n = 0; Mod.recalibrar = () => { n++; return { ok: true, fechados: {} }; };
  try {
    const d = { gastos: [{ data: '2026-10-10', desc: 'Mercado', valor: 50, forma: 'PIX' }], mesesForaModelo: '' };
    Prev.fechados(d, '2026-12-22'); Prev.fechados(d, '2026-12-22');
    assert.strictEqual(n, 1, 'mesmos dados: usa o que já calculou');
    d.gastos[0].data = '2026-11-10';
    Prev.fechados(d, '2026-12-22');
    assert.strictEqual(n, 2, 'data mudou: calcula de novo');
    d.gastos[0].forma = 'Cartão BTG';
    Prev.fechados(d, '2026-12-22');
    assert.strictEqual(n, 3, 'forma mudou: calcula de novo');
  } finally { Mod.recalibrar = orig; }
});

function dadosCx(dia) {
  return {
    versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [], entradas: { ajuste: {}, pago: {} }, cartoes: { pagamentos: [], alocacoes: [], conferencias: [] },
    renda: ['2026-11', '2026-12', '2027-01', '2027-02', '2027-03'].map((m) => ({ data: m + '-05', desc: 'Salário', valor: 5000, situacao: 'Real', pctInvestir: 0.2 })),
    cxOpcoes: { renda: '3000', dia: String(dia) },
    caixinhas: [{ nome: 'Casa', criada: '2026-10', ativa: true, saldoApp: 2000, saldoEm: '2026-12-01', tipo: 'Reserva', meta: 10000, delaModo: 'Mesmo %', delaValor: null, delaDesde: '2026-11' }],
    caixinhasPct: [{ nome: 'Casa', mes: '2026-10', pct: 0.05 }], caixinhasSaldo: [], caixinhasSaidas: [], caixinhasDela: [], gastos: [],
  };
}
const lemb = (d, h) => Lembretes.deposito(d, Motor.calcular(d, h), h).map((x) => x.txt);

test('lembrete do depósito no dia 1º: avisa "amanhã" no último dia do mês anterior', () => {
  const d = dadosCx(1);
  assert.match(lemb(d, '2026-12-31')[0], /^Alice deposita amanhã \(dia 1\): Casa ainda sem o depósito de janeiro$/);
  assert.match(lemb(d, '2027-01-01')[0], /deposita hoje \(dia 1\).*janeiro/);
  assert.match(lemb(d, '2027-01-04')[0], /dia 1 não registrado.*janeiro/);
  assert.deepStrictEqual(lemb(d, '2027-01-05'), []);
});

test('lembrete do depósito no fim do mês: continua cobrando nos primeiros dias do mês seguinte', () => {
  const d = dadosCx(30);
  assert.match(lemb(d, '2026-12-30')[0], /deposita hoje \(dia 30\).*dezembro/);
  assert.match(lemb(d, '2027-01-02')[0], /Depósito da Alice do dia 30 não registrado: Casa ainda sem o depósito de dezembro/);
  assert.deepStrictEqual(lemb(d, '2027-01-03'), []);
  const f = dadosCx(31);                                         // fevereiro: o dia 31 vira 28, e cobra até 3 de março
  assert.match(lemb(f, '2027-02-27')[0], /amanhã \(dia 28\).*fevereiro/);
  assert.match(lemb(f, '2027-03-03')[0], /dia 28 não registrado.*fevereiro/);
  f.caixinhasDela.push({ caixinha: 'Casa', mes: '2027-02', valor: 150, obs: '', depositado: '2027-03-01' });
  assert.deepStrictEqual(lemb(f, '2027-03-03'), [], 'registrado: sem lembrete');
});
