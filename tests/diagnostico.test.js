// Diagnóstico (Config → Gerar diagnóstico): a composição explica o saldo e o arquivo não leva cartão nem conta.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const Motor = src('engine.js'), Cx = src('caixinhas.js'), Diag = src('diagnostico.js');
const HOJE = '2026-12-14', CX = 'Davi + Alice';
const G = (data, desc, valor, forma, obs, extra) => ({ data, desc, valor, precisava: forma === 'Reserva' ? '—' : 'Não', forma, obs: obs || '', idCartao: '', ...(extra || {}) });
function dados(saldoEm, saldoApp) {
  return {
    versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [], entradas: { ajuste: {}, pago: {} }, cartoes: { pagamentos: [], alocacoes: [], conferencias: [] },
    renda: [{ data: '2026-12-05', desc: 'Salário', valor: 5400, situacao: 'Real', pctInvestir: 0.2 }],
    caixinhas: [{ nome: CX, criada: '2026-12', ativa: true, saldoApp, saldoEm, tipo: 'Reserva', obsSaldo: 'conta 12345678' }],
    caixinhasPct: [], caixinhasSaldo: [], caixinhasSaidas: [],
    caixinhasDela: [{ caixinha: CX, mes: '2026-12', valor: 192.07, obs: '', depositado: '2026-12-11' }],
    gastos: [
      G('2026-12-03', 'Caixinha: ' + CX, 170.15, 'Reserva'),
      G('2026-12-05', 'Strike', 53, 'PIX', '', { cx: CX }),
      G('2026-12-10', 'Cinema', 31, 'Cartão Nubank', 'cartão 5162 9201 1234 5678', { cx: CX }),
      G('2026-12-12', 'Pizza', 24.6, 'PIX', '', { cx: CX }),
      G('2026-12-13', 'Bless', 108, 'PIX', '', { cx: CX }),
    ],
    cxCampo: 1,
  };
}
const gerar = (d) => Diag.gerar({ dados: d, res: Motor.calcular(d, HOJE), hoje: HOJE, versao: 'teste' });

test('composição: saldo do app + o que conta = saldo de hoje', () => {
  const r = gerar(dados('2026-12-01', 0)), c = r.json.caixinhas.find((x) => x.nome === CX);
  assert.equal(c.hoje, 145.62);
  assert.equal(c.somaQueConta, 145.62);
  assert.ok(c.movimentos.every((m) => m.conta === 'sim'));
  assert.equal(c.movimentos.filter((m) => m.origem === 'pago com caixinha').length, 4);
  assert.ok(r.resumo.includes('✓ 13/12 −R$ 108,00 pago com caixinha · Bless'));
});

test('saldo do app digitado depois dos gastos: eles aparecem como fora do saldo', () => {
  const c = gerar(dados('2026-12-13', 254.22)).json.caixinhas.find((x) => x.nome === CX);
  assert.equal(c.hoje, 254.22);
  assert.equal(c.movimentos.filter((m) => m.conta === 'não: até a data do saldo do app').length, 6);
});

test('o arquivo não leva cartão nem conta', () => {
  const txt = JSON.stringify(gerar(dados('2026-12-01', 0)).json);
  assert.ok(!/5162|12345678/.test(txt));
  assert.equal(Diag.limpa('pago 03/12/2026 · R$ 1.234,56'), 'pago 03/12/2026 · R$ 1.234,56');
});
