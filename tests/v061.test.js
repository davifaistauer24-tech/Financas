// Testes da v0.61 (o que o Davi aprovou no mockup): lista das caixinhas enxuta, detalhe em tela própria,
// aporte gravado a cada toque com Desfazer, e o "falta pagar" das parcelas somando tudo.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const Motor = src('engine.js'), Ct = src('cartoes.js');
global.Motor = Motor; global.Icones = src('icones.js');
global.window = global.window || { scrollTo() {} };
global.document = global.document || { querySelector: () => null };
const TC = src('tela_caixinhas.js');

const HOJE = '2026-12-14', MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
function ctx() {
  const d = {
    versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [], entradas: { ajuste: {}, pago: {} }, cartoes: { pagamentos: [], alocacoes: [], conferencias: [] },
    renda: [{ data: '2026-11-05', desc: 'Salário', valor: 5400, situacao: 'Real', pctInvestir: 0.2 }, { data: '2026-12-05', desc: 'Salário', valor: 5400, situacao: 'Real', pctInvestir: 0.2 }],
    cxOpcoes: { renda: '3000', dia: '10' },
    caixinhas: [{ nome: 'Casa', criada: '2026-10', ativa: true, saldoApp: 2000, saldoEm: '2026-12-01', tipo: 'Reserva', delaModo: 'Mesmo %', delaValor: null, delaDesde: '2026-12', meta: 10000 },
      { nome: 'Viagem', criada: '2026-10', ativa: true, saldoApp: 500, saldoEm: '2026-12-01', tipo: 'Reserva' }],
    caixinhasPct: [{ nome: 'Casa', mes: '2026-10', pct: 0.05 }, { nome: 'Viagem', mes: '2026-10', pct: 0.03 }], caixinhasSaldo: [], caixinhasSaidas: [],
    caixinhasDela: [{ caixinha: 'Casa', mes: '2026-12', valor: 150, obs: '', depositado: '2026-12-11' }],
    gastos: [{ data: '2026-12-06', desc: 'Caixinha: Casa', valor: 270, precisava: '—', forma: 'Reserva', obs: '', idCartao: '' }],
  };
  const E = { dados: d, res: Motor.calcular(d, HOJE), hoje: HOJE };
  return { E, esc: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'), brl: (v) => 'R$ ' + Math.round(v).toLocaleString('pt-BR'),
    mesCurto: (m) => MESES[+m.slice(5, 7) - 1] + '/' + m.slice(2, 4), dataBR: (x) => String(x).split('-').reverse().join('/'),
    render() {}, mudou() { E.res = Motor.calcular(d, HOJE); } };
}

test('lista: sem a aba Planejados, sem o botão de gasto, com o aporte do mês numa linha', () => {
  const C = ctx(), h = TC.tela(C);
  assert.doesNotMatch(h, /Planejados/);
  assert.doesNotMatch(h, /Gasto pago por caixinha/);
  assert.doesNotMatch(h, /Importe o Gastos/);
  assert.match(h, /Depósito de dez\/26: <b>R\$ 420<\/b> de R\$ 582 · 2 de 3 feitos/);
  assert.doesNotMatch(h, /class="cx-ap"/, 'o cartão não repete o aporte');
});

test('detalhe abre numa tela própria, com Mais e uma linha de próximo aporte', () => {
  const C = ctx(); TC.acao(C, 'sel:Casa'); const h = TC.tela(C);
  assert.match(h, /‹ Caixinhas/);
  assert.match(h, /data-cx="mais"/);
  assert.doesNotMatch(h, /data-cx="sobe"|data-cx="desce"|class="cx-grade"/);
  assert.match(h, /Próximo depósito: <b>R\$ 420<\/b> em jan\/27 \(você R\$ 270 · Alice R\$ 150\)/);
  TC.acao(C, 'sel:'); assert.match(TC.tela(C), /class="cx-grade"/, 'a volta mostra a lista');
});

test('aportes: o toque grava na hora e o Desfazer volta ao que era', () => {
  const C = ctx(), d = C.E.dados; TC.acao(C, 'sub:aportes'); const h = TC.tela(C);
  assert.doesNotMatch(h, /ap:gravar|data-cxin="app:/, 'sem Gravar em lote e sem % editável aqui');
  assert.match(h, /data-cx="ap:salva:\d+"/, 'dá para lançar o valor real');
  const n = h.match(/data-cx="marca:(\d+)" aria-label="Feito"/)[1];
  TC.acao(C, 'marca:' + n);
  assert.equal(d.gastos.length, 0, 'desmarcou e gravou sem pedir Gravar');
  assert.match(TC.tela(C), /data-cx="ap:desf"/);
  TC.acao(C, 'ap:desf');
  assert.equal(d.gastos.length, 1); assert.equal(d.gastos[0].valor, 270);
});

test('parcelas: falta pagar soma os próximos meses e o que falta da parcela deste mês', () => {
  const c = (id, n, data, pago) => ({ id, parcela: true, obs: '', desc: 'TV (' + n + '/10)', card: 'BTG', data, valor: 100, pago: pago || 0 });
  const S = { hoje: HOJE, compras: [c(1, 3, '2026-12-10'), c(2, 4, '2027-01-10'), c(3, 5, '2027-02-10')] };
  assert.equal(Ct.faltaParcelas(S), 300);
  S.compras[0].pago = 100;
  assert.equal(Ct.faltaParcelas(S), 200);
});
