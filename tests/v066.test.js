// v0.66: caixinha do tipo Consumo com a Alice ("Mesmo % que o meu") passa a prever o aporte dela.
// Antes o aporte previsto dela só era calculado junto com a projeção do saldo, e a Consumo não projeta.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const Motor = src('engine.js');
global.Motor = Motor; global.Icones = src('icones.js');
global.window = global.window || { scrollTo() {} };
global.document = global.document || { querySelector: () => null };
const TC = src('tela_caixinhas.js');

const HOJE = '2026-12-14', MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
function ctx(tipo) {
  const d = {
    versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [], entradas: { ajuste: {}, pago: {} }, cartoes: { pagamentos: [], alocacoes: [], conferencias: [] },
    renda: [{ data: '2026-12-05', desc: 'Salário', valor: 5400, situacao: 'Real', pctInvestir: 0.2 }],
    cxOpcoes: { renda: '3000', dia: '10' },
    caixinhas: [{ nome: 'Davi + Alice', criada: '2026-10', ativa: true, saldoApp: 800, saldoEm: '2026-12-01', tipo, delaModo: 'Mesmo %', delaValor: null, delaDesde: '2026-12' }],
    caixinhasPct: [{ nome: 'Davi + Alice', mes: '2026-10', pct: 0.04 }], caixinhasSaldo: [], caixinhasSaidas: [], caixinhasDela: [], gastos: [],
  };
  const E = { dados: d, res: Motor.calcular(d, HOJE), hoje: HOJE };
  return { E, esc: (s) => String(s), brl: (v) => 'R$ ' + Math.round(v), mesCurto: (m) => MESES[+m.slice(5, 7) - 1] + '/' + m.slice(2, 4), dataBR: (x) => x, render() {}, mudou() {} };
}
const texto = (h) => h.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

for (const tipo of ['Consumo', 'Reserva']) {
  test('caixinha ' + tipo + ' com a Alice mostra o aporte previsto dela no detalhe', () => {
    const C = ctx(tipo);
    TC.acao(C, 'sel:Davi + Alice');
    const t = texto(TC.tela(C));
    assert.match(t, /Próximo depósito: R\$ 336 em dez\/26 \(você R\$ 216 · Alice R\$ 120\)/);
  });
}
