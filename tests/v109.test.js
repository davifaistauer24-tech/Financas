// v1.09 · conferência da conta corrente sem explicações absurdas: renda e investimento de dias atrás não contam como
// "ainda não entrou/saiu", a linha automática da Carteira nunca é candidata, e itens grandes de sinais opostos não
// explicam uma diferença pequena. O cartão não mostra mais "(planilha …)". Dados sintéticos com números de dez/2026.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const Ct = src('cartoes.js');
const HOJE = '2026-12-22';
const G = (data, desc, valor, forma, obs) => ({ data, desc, valor, precisava: '', forma, obs: obs || '', idCartao: '' });
const dados = () => ({
  gastos: [G('2026-12-15', 'Fundo de investimento Verallia', 1680.86, 'Investimento'), G('2026-12-19', 'Carteira: aportes', 3111.36, 'Investimento', 'automático: compras no Brasil + remessas da Carteira')],
  renda: [{ data: '2026-12-01', desc: 'Adiantamento 13º', valor: 105.6 }, { data: '2026-12-18', desc: '13º Salário', valor: 3010.54 }],
});

test('renda e aportes de dias atrás não explicam a diferença; o investimento não registrado explica', () => {
  const sem = Ct.veredito(264.57, 269.35, Ct.candidatosConta(dados(), HOJE), 'na conta', '');
  assert.equal(sem.sit, 'Sem explicação'); assert.doesNotMatch(sem.txt, /13º|Carteira: aportes|Adiantamento/);
  const extra = [{ val: -4.78, txt: 'investimento planejado ainda não registrado R$ 4,78' }];
  const com = Ct.veredito(264.57, 269.35, Ct.candidatosConta(dados(), HOJE, extra), 'na conta', '');
  assert.equal(com.sit, 'Explicada'); assert.match(com.txt, /investimento planejado/); assert.doesNotMatch(com.txt, /13º/);
});

test('renda de hoje ainda pode não ter entrado', () => {
  const d = dados(); d.renda.push({ data: HOJE, desc: 'PIX da mãe', valor: 50 });
  const v = Ct.veredito(100, 150, Ct.candidatosConta(d, HOJE), 'na conta', '');
  assert.equal(v.sit, 'Explicada'); assert.match(v.txt, /PIX da mãe/);
});

test('itens grandes de sinais opostos não explicam uma diferença pequena', () => {
  const cand = [{ txt: 'a', cent: 311136 }, { txt: 'b', cent: -301054 }, { txt: 'c', cent: -10560 }];
  assert.equal(Ct.veredito(264.57, 269.35, cand, 'na conta', '').sit, 'Sem explicação');
  assert.equal(Ct.veredito(0, 30, [{ txt: 'x', cent: -4000 }, { txt: 'y', cent: 1000 }], 'na conta', '').sit, 'Explicada', 'sinais opostos perto da diferença ainda valem');
});

test('cartão sem "(planilha …)"', () => {
  const v = Ct.veredito(-285.49, -116.89, [], '', '');
  assert.doesNotMatch(v.txt, /planilha/); assert.match(v.txt, /^Diferença −?R\$ ?\S+ sem explicação: /);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8'), /candidatosApp\(S, card\), ''/);
});

const Motor = src('engine.js'); globalThis.Motor = Motor;
const Ap = src('aporte.js'), Fx = src('fluxo.js');
function dez() {
  const C = (t, cl, v, data) => ({ data, classe: cl, ticker: t, qtd: 1, valor: v, aporte: 'Aporte 2026-12-19' });
  return {
    versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [],
    entradas: { ajuste: {}, pago: {} }, cartoes: { pagamentos: [], alocacoes: [], conferencias: [] },
    renda: [{ data: '2026-12-01', desc: 'Salário', valor: 15580.7, situacao: 'Real', pctInvestir: 0.2 }],
    caixinhas: [], caixinhasPct: [], caixinhasSaldo: [], caixinhasSaidas: [], caixinhasDela: [],
    gastos: [G('2026-12-02', 'Mercado', 300, 'PIX'), G('2026-12-19', 'Carteira: aportes', 3111.36, 'Investimento', 'automático: compras no Brasil + remessas da Carteira')],
    carteira: { cfg: { aporte: 3116.14, rendBR: 399.88 }, classes: [{ classe: 'Cripto', meta: 0.5 }, { classe: 'Ações', meta: 0.5 }], cambio: { USD: 5 },
      ativos: [{ ticker: 'BTC', classe: 'Cripto', qtd: 1, valor: 2000, moeda: 'BRL' }, { ticker: 'TOTS3', classe: 'Ações', qtd: 1, valor: 2000, moeda: 'BRL' }] },
    carteiraRendimentos: [{ aporte: 'Aporte 2026-12-19', rendBR: 399.88, rendUS: 37.17 }],
    carteiraCompras: [C('BTC', 'Cripto', 1360.12, '2026-12-19'), C('TOTS3', 'Ações', 2151.12, '2026-12-21')],
    carteiraPlano: null,
  };
}

test('aporte terminado: a diferença para as compras se reparte pelos ativos (v1.11: sem "Na corretora"), não vai para Investir previsto', () => {
  const d = dez(); Ap.sincronizarGastos(d);
  assert.equal(d.gastos.find((g) => g.desc === 'Carteira: aportes').valor, 3116.14, 'saiu da conta o aporte todo');
  assert.equal(Ap.saldoCorretora(d).valor, 4.78, 'R$ 4,78 de troco na corretora');
  assert.equal(Motor.calcular(d, HOJE).plano['2026-12'].inv, 0, 'nada de Investir previsto');
  const F = Fx.calcular(d, Motor.calcular(d, HOJE), HOJE, '2026-12');
  assert.ok(!Object.keys(F.itens.Investimentos).some((k) => /Na corretora/.test(k)), 'sem sobra na corretora');
  const det = Ap.saidasBR(d); assert.ok(Math.abs(det.reduce((a, x) => a + x.v, 0) - 3116.14) < 0.01, 'o total não muda');
  assert.ok(!Object.keys(F.itens.Investimentos).some((k) => /^Investir previsto/.test(k)));
});

test('sobra grande num aporte antigo sem valor guardado não vira corretora; descartado também não', () => {
  const d = dez(); d.carteira.cfg.aporte = 5000; Ap.sincronizarGastos(d);
  assert.equal(d.gastos.find((g) => g.desc === 'Carteira: aportes').valor, 3111.36);
  const e = dez(); e.carteiraRendimentos[0].aporteValor = 3200; e.carteiraRendimentos[0].descartado = true; Ap.sincronizarGastos(e);
  assert.equal(e.gastos.find((g) => g.desc === 'Carteira: aportes').valor, 3111.36);
});
