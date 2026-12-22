// v1.11 · a linha do Ritmo é uma reta fixa de 0 até o marco da fase (no máximo a Sustentável): na troca de fase
// ela não recomeça do gasto da véspera, então não dá mais o salto. A régua interna (linhaFase) não muda.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const Motor = require(path.join(__dirname, '..', 'src', 'engine.js'));

const HOJE = '2026-12-14';
const perto = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, a + ' ≠ ' + b);
function mes(porDia) {
  const renda = ['2026-09', '2026-10', '2026-11', '2026-12'].map((m) => ({ data: m + '-05', desc: 'Salário', valor: 2000, situacao: 'Real', pctInvestir: 0 }));
  const gastos = []; for (let d = 1; d <= 14; d++) gastos.push({ data: '2026-12-' + String(d).padStart(2, '0'), desc: 'Mercado', valor: porDia, forma: 'Pix', precisava: 'Sim', obs: '' });
  const dados = {
    versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [{ linha: 'Sobra planejada', mes: '2026-09', pct: 20 }], entradas: { ajuste: {}, pago: {} },
    cartoes: { pagamentos: [], alocacoes: [], conferencias: [] }, premissas: { cvMeses: 6 },
    renda, cxOpcoes: {}, caixinhas: [], caixinhasPct: [], caixinhasSaldo: [], caixinhasSaidas: [], caixinhasDela: [], gastos, assinaturas: [],
  };
  const res = Motor.calcular(dados, HOJE);
  return { m: res.ritmo.meses['2026-12'], k: res.ritmo.cartao };
}

test('Passou da fase 1 (P = 1.600) sem chegar na Sustentável: a linha é a reta 0 → 2.000, sem salto', () => {
  const { m, k } = mes(130);                 // 1.820 no dia 14
  assert.equal(m.tipoLinhaVer, 'S');
  for (let d = 1; d <= 31; d++) perto(m.linhaVer[d], 2000 * d / 31);
  // antes: no dia da troca a linha recomeçava do gasto da véspera (o salto)
  assert.ok(Math.abs(m.linhaFase[14] - 2000 * 14 / 31) > 50, 'a régua interna continua como estava');
  perto(k.folgaDia, m.linhaVer[14] - m.real[14]);
});

test('Na fase 1 a linha é a reta 0 → P; acima da Sustentável continua parada na Sustentável', () => {
  const p = mes(100).m;                        // 1.400, fase P
  assert.equal(p.tipoLinhaVer, 'P'); perto(p.linhaVer[31], 1600); perto(p.linhaVer[10], 1600 * 10 / 31);
  const s = mes(150).m;                        // 2.100, passou da Sustentável
  assert.equal(s.tipoLinhaVer, 'S'); perto(s.linhaVer[31], 2000); perto(s.metaFixa, 8000);
});
