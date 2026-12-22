// v1.19 · uso do app: o que é anotado, o que nunca pode ser anotado, e a sincronização (dados inventados)
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const U = require('../src/uso.js'), J = require('../src/juntar.js');
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const cl = (x) => JSON.parse(JSON.stringify(x)), H = '2026-12-22';
const aparelho = (id, sem) => ({ id, tipo: 'celular', desde: '2026-11-01', ate: H, semanas: sem });

test('nome da ação nunca leva nome, valor nem número seu', () => {
  assert.equal(U.nomeAcao([['cx', 'sel:Viagem da Fulana']]), 'cx:sel');
  assert.equal(U.nomeAcao([['cx', 'av:x:Carro']]), 'cx:av');
  assert.equal(U.nomeAcao([['ctaba', 'Cartão Azul']]), 'ctaba');
  assert.equal(U.nomeAcao([['forma', 'azul']]), 'forma');
  assert.equal(U.nomeAcao([['an', 'fluxo:f:mercado']]), 'an:fluxo');
  assert.equal(U.nomeAcao([['an', 'cart:sel:Ações']]), 'an:cart:sel');
  assert.equal(U.nomeAcao([['ini', 'gasto:12']]), 'ini:gasto');
  assert.equal(U.nomeAcao([['es', 'cls:padaria']]), 'es:cls');
  assert.equal(U.nomeAcao([['gasto', '57'], ['tip', 'Mercado R$ 80']]), 'gasto');
  assert.equal(U.nomeAcao([['tip', 'Mercado R$ 80'], ['v', '80']], 'x9 mercado', 'kpi clicavel'), '.kpi');
  assert.equal(U.nomeAcao([['cx', 'aluguel 900']]), 'cx');
});

test('nome da ação diz a parte da tela quando ela é fixa no código', () => {
  assert.equal(U.nomeAcao([['ir', 'cartoes']]), 'ir:cartoes');
  assert.equal(U.nomeAcao([['lb', 'aba:mc']]), 'lb:aba:mc');
  assert.equal(U.nomeAcao([['dir', 'fluxo']]), 'dir:fluxo');
  assert.equal(U.nomeAcao([], 'btBackup', 'btn pri'), 'btBackup');
});

test('o teclado do PIN e a pergunta por cima ficam de fora, e nenhum texto da tela é lido', () => {
  const s = src('uso.js');
  assert.match(s, /#bloqueio,\[data-bl\],#dlgPerg/);
  assert.doesNotMatch(s, /textContent|innerText|target\.value|el\.value/);
  assert.match(src('bloqueio.js'), /'financas\.uso'/);
});

test('guarda no máximo 8 semanas e as ações mais usadas', () => {
  const sem = {}; for (let i = 0; i < 12; i++) sem['2026-' + String(i + 1).padStart(2, '0') + '-01'] = { acoes: Object.fromEntries(Array.from({ length: 90 }, (_, k) => ['painel|a' + k, k])) };
  const u = U.podar(aparelho('a1', sem)), ks = Object.keys(u.semanas);
  assert.equal(ks.length, 8); assert.ok(ks.includes('2026-12-01') && !ks.includes('2026-04-01'));
  const ac = u.semanas['2026-12-01'].acoes; assert.equal(Object.keys(ac).length, 60); assert.equal(ac['painel|a89'], 89);
});

test('entra nos dados sem mexer no resto; aparelho parado há 120 dias sai', () => {
  const d = { gastos: [{ desc: 'x' }], uso: { velho: { ate: '2026-06-01', semanas: {} }, a2: { ate: '2026-12-01', semanas: {} } } }, antes = cl(d.gastos);
  U.porNosDados(d, aparelho('a1', { '2026-12-21': { aberturas: 1 } }), H);
  assert.deepEqual(Object.keys(d.uso).sort(), ['a1', 'a2']); assert.deepEqual(d.gastos, antes); assert.equal(d.uso.a1.id, undefined);
});

test('uso diferente em dois aparelhos se junta sozinho e nunca vira pergunta', () => {
  const b = { gastos: [], uso: { a1: { ate: H, semanas: { s: { aberturas: 1 } } }, a2: { ate: H, semanas: { s: { aberturas: 1 } } } } };
  const l = cl(b), r = cl(b); l.uso.a1.semanas.s.aberturas = 5; r.uso.a2.semanas.s.aberturas = 9;
  let j = J.juntar(b, l, r); assert.ok(j.ok, String(j.conflitos)); assert.equal(j.dados.uso.a1.semanas.s.aberturas, 5); assert.equal(j.dados.uso.a2.semanas.s.aberturas, 9);
  const semBase = J.juntar({ gastos: [] }, l, r); assert.ok(semBase.ok, String(semBase.conflitos));
  const off = cl(b); delete off.uso; off.usoDesligado = true; j = J.juntar(b, off, r); assert.ok(j.ok, String(j.conflitos)); assert.equal(j.dados.usoDesligado, true);
});

test('resumo soma os aparelhos e só fala do que é pouco usado depois de um mês', () => {
  const dias = (n) => Array.from({ length: n }, (_, i) => '2026-12-' + String(i + 1).padStart(2, '0'));
  const s = { aberturas: 3, dias: dias(12), telas: { painel: { n: 9, seg: 300 }, cartoes: { n: 2, voltas: 1 } }, acoes: { 'painel|ir:cartoes': 60 }, janelas: { fmNovo: { n: 5, salvou: 3, desistiu: 2 } } };
  const uso = { a1: Object.assign(aparelho('a1', { '2026-12-14': s }), { desde: '2026-12-01' }), a2: Object.assign(aparelho('a2', { '2026-12-14': s }), { desde: '2026-12-05', tipo: 'computador' }) };
  const r = U.resumo(uso, H, ['painel', 'cartoes', 'corr']);
  assert.equal(r.usadas[0].k, 'painel'); assert.equal(r.usadas[0].n, 18); assert.equal(r.dias, 12); assert.deepEqual(r.nunca, ['corr']);
  assert.deepEqual(r.desistencias, [{ k: 'fmNovo', n: 10, desistiu: 4 }]); assert.deepEqual(r.aparelhos, { celular: 3, computador: 3 });
  assert.equal(r.bastaMuito, true); assert.equal(r.bastaPouco, false);
});

test('a semana começa na segunda', () => { assert.equal(U.semanaDe(new Date(2026, 11, 27, 23)), '2026-12-21'); assert.equal(U.semanaDe(new Date(2026, 11, 28)), '2026-12-28'); });
