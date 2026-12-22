// v1.15 · Estratificação abre na aba Natureza.
// v1.15 · nas fases 2 e 3 do Ritmo, a reta de 0 até Sustentável − Sobra (a linha da fase 1) continua no gráfico,
// bem apagada, só como referência. A tracejada principal, o Por dia e a escala não mudam.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const Motor = require(path.join(__dirname, '..', 'src', 'engine.js'));
const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');

const HOJE = '2026-12-14';
const perto = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, a + ' ≠ ' + b);
function mes(porDia, sobra = 20) {
  const renda = ['2026-09', '2026-10', '2026-11', '2026-12'].map((m) => ({ data: m + '-05', desc: 'Salário', valor: 2000, situacao: 'Real', pctInvestir: 0 }));
  const gastos = []; for (let d = 1; d <= 14; d++) gastos.push({ data: '2026-12-' + String(d).padStart(2, '0'), desc: 'Mercado', valor: porDia, forma: 'Pix', precisava: 'Sim', obs: '' });
  const dados = {
    versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: sobra ? [{ linha: 'Sobra planejada', mes: '2026-09', pct: sobra }] : [], entradas: { ajuste: {}, pago: {} },
    cartoes: { pagamentos: [], alocacoes: [], conferencias: [] }, premissas: { cvMeses: 6 },
    renda, cxOpcoes: {}, caixinhas: [], caixinhasPct: [], caixinhasSaldo: [], caixinhasSaidas: [], caixinhasDela: [], gastos, assinaturas: [],
  };
  const res = Motor.calcular(dados, HOJE);
  return { m: res.ritmo.meses['2026-12'], k: res.ritmo.cartao };
}

test('Fase 1: sem linha de referência (a tracejada já é a de Sustentável − Sobra)', () => {
  const { m } = mes(100);                      // 1.400, abaixo de P = 1.600
  assert.equal(m.tipoLinhaVer, 'P');
  assert.equal(m.refSobra, 0);
});

test('Fase 2: a referência é Sustentável − Sobra; a tracejada principal continua indo até a Sustentável', () => {
  const { m, k } = mes(130);                   // 1.820: passou de P, não da Sustentável
  assert.equal(m.tipoLinhaVer, 'S');
  perto(m.refSobra, 1600);
  for (let d = 1; d <= 31; d++) perto(m.linhaVer[d], 2000 * d / 31);
  perto(k.linhaDia, 2000);
  perto(k.folgaDia, m.linhaVer[14] - m.real[14]);
});

test('Fase 3: a referência continua lá, junto da Meta', () => {
  const { m } = mes(150);                      // 2.100: passou da Sustentável
  assert.equal(m.tipoLinhaVer, 'S');
  perto(m.refSobra, 1600); perto(m.metaFixa, 8000);
});

test('Sem sobra planejada não há linha de referência', () => {
  const { m } = mes(130, 0);
  assert.equal(m.refSobra, 0);
});

test('No gráfico: reta fina e apagada, fora da escala, com rótulo apagado no computador', () => {
  const i = app.indexOf('function desenharRitmo('), corpo = app.slice(i, app.indexOf('\n  function ', i + 10));
  assert.match(corpo, /const refS = m\.refSobra > 0\.5 && m\.refSobra < marco - 0\.5 \? m\.refSobra : 0;/);
  assert.match(corpo, /class="rt-refsobra"[^`]*stroke-width="1"[^`]*opacity="\.3"/);
  const linhaMax = corpo.split('\n').find((l) => l.includes('let min = 0, max ='));
  assert.ok(!/refS/.test(linhaMax), 'a referência não entra na escala');
  assert.match(corpo, /rotsDir\.push\(\{ v: refS, t: '− sobra ' \+ brl\(refS\)/);
  assert.match(app, /Passou de Sustentável − Sobra, a reta até ela continua bem apagada, só como referência\./);
});

test('Estratificação abre na Natureza; trocar de aba continua valendo', () => {
  const t = fs.readFileSync(path.join(__dirname, '..', 'src', 'tela_estrat.js'), 'utf8');
  assert.match(t, /st\.vis = 'nat';/);
  assert.ok(!/st\.vis = 'grupos'/.test(t));
  assert.match(t, /if \(a === 'vis'\) \{ st\.vis = rest;/);
});
