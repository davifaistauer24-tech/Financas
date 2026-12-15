// v0.80 (microinterações 10 a 18): dados que as telas entregam às microinterações. Dados sintéticos.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const Motor = src('engine.js'), Estrat = src('estratificacao.js');

const HOJE = '2026-12-14';
const g = (data, desc, valor, o) => Object.assign({ data, desc, valor, forma: 'Pix', precisava: 'Sim', obs: '' }, o || {});
const dados = (gastos) => ({
  versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [], entradas: { ajuste: {}, pago: {} },
  cartoes: { pagamentos: [], alocacoes: [], conferencias: [] }, premissas: { cvMeses: 6 },
  renda: [], cxOpcoes: {}, caixinhas: [], caixinhasPct: [], caixinhasSaldo: [], caixinhasSaidas: [], caixinhasDela: [], gastos, assinaturas: [],
});

test('16. bolinhas: cada compra do período vem com valor, faixa e grupo, e somam o mesmo que as faixas', () => {
  const d = dados([g('2026-10-10', 'Mercado', 400), g('2026-10-11', 'Café', 12), g('2026-11-10', 'Loja', 200), g('2026-11-12', 'Pizza', 60), g('2026-11-13', 'Reembolso loja', -100)]);
  const e = Estrat.calcular(d, Motor.calcular(d, HOJE), HOJE, 2);
  assert.equal(e.compras.length, 4);                                            // o reembolso (negativo) não vira bolinha
  e.faixas.forEach((f, i) => {
    const cs = e.compras.filter((c) => c.f === i);
    assert.equal(cs.length, f.qtd);
    assert.ok(Math.abs(cs.reduce((s, c) => s + c.v, 0) - f.total) < 0.01);
  });
  assert.ok(e.compras.every((c) => typeof c.g === 'string' && /^\d{4}-\d{2}/.test(c.m)));
});

test('microinterações 10 a 18: cada tela marca o seu gráfico e o MicroApp liga todas', () => {
  const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
  const app = ler('micro_app.js');
  [['tela_liberdade.js', 'pc'], ['tela_liberdade.js', 'mc'], ['explorar.js', 'mc'], ['tela_previsao.js', 'pr'], ['app.js', 'cs'], ['explorar.js', 'pa'], ['tela_planejados.js', 'pj'], ['tela_estrat.js', 'bl']]
    .forEach(([f, k]) => {
      assert.match(ler(f), new RegExp(`data-mi['"]?,? ?['"=]+${k}['"]`), f + ' marca ' + k);
      assert.match(app, new RegExp(`\\[data-mi="${k}"\\]`), 'liga ' + k);
    });
  assert.match(app, /\$\$\('\.cal7', raiz\)\.forEach\(calendarioVira\)/);
  // movimento reduzido: cada microinteração nova consulta calmo()
  ['puxaCurva', 'chuvaMc', 'previsaoRastro', 'cascataBlocos', 'parcelasVoam', 'bolinhasFaixas', 'calendarioVira', 'folhaDia'].forEach((fn) => {
    const ini = app.indexOf('function ' + fn + '('), fim = app.indexOf('\n  function ', ini + 10);
    assert.ok(ini > 0, fn);
    if (fn !== 'puxaCurva') assert.match(app.slice(ini, fim), /calmo\(\)/, fn + ' respeita movimento reduzido');
  });
});
