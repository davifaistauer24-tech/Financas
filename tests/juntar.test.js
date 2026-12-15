// v0.76: juntar a versão deste aparelho com a da nuvem sem perguntar, quando dá.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const J = require(path.join(__dirname, '..', 'src', 'juntar.js'));
const Sincro = require(path.join(__dirname, '..', 'src', 'sincro.js'));

const g = (desc, valor, data, extra) => Object.assign({ data: data || '2026-12-10', desc, valor, forma: 'PIX', grupo: 'Mercado', obs: '' }, extra || {});
const clone = (x) => JSON.parse(JSON.stringify(x));
function base() {
  return {
    versao: 1, atualizadoEm: '2026-12-14T23:00:00.000Z', faseProj: 'A',
    gastos: [g('Pão', 10), g('Uber', 25), g('Luz', 180), g('Cinema', 40)],
    renda: [{ data: '2026-12-05', desc: 'Salário', valor: 5400 }],
    caixinhas: [{ nome: 'Viagem', saldoApp: 1000, saldoEm: '2026-12-01' }],
    log: [{ em: '2026-12-14T20:00', txt: 'a' }],
  };
}
const descs = (d) => d.gastos.map((x) => x.desc);

test('trechos reconstrói a lista nova (aleatório)', () => {
  let s = 7; const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  for (let it = 0; it < 400; it++) {
    const a = Array.from({ length: Math.floor(rnd() * 12) }, () => String(Math.floor(rnd() * 5)));
    const b = Array.from({ length: Math.floor(rnd() * 12) }, () => String(Math.floor(rnd() * 5)));
    const out = []; let p = 0;
    for (const t of J.trechos(a, b)) { for (; p < t.b0; p++) out.push(a[p]); t.novos.forEach((j) => out.push(b[j])); p = t.b1; }
    for (; p < a.length; p++) out.push(a[p]);
    assert.deepEqual(out, b, JSON.stringify({ a, b }));
  }
});

test('gasto novo dos dois lados: entram os dois', () => {
  const b = base(), l = clone(b), r = clone(b);
  l.gastos.push(g('Farmácia', 30)); r.gastos.push(g('Gasolina', 200));
  const j = J.juntar(b, l, r);
  assert.ok(j.ok); assert.deepEqual(descs(j.dados), ['Pão', 'Uber', 'Luz', 'Cinema', 'Farmácia', 'Gasolina']);
});

test('o mesmo gasto lançado igual nos dois lados entra uma vez', () => {
  const b = base(), l = clone(b), r = clone(b);
  l.gastos.push(g('Netflix', 55)); r.gastos.push(g('Netflix', 55));
  const j = J.juntar(b, l, r);
  assert.ok(j.ok); assert.equal(j.dados.gastos.filter((x) => x.desc === 'Netflix').length, 1);
});

test('edição aqui + mudança automática na nuvem (fase do Ritmo, log, aporte) junta sem perguntar', () => {
  const b = base(), l = clone(b), r = clone(b);
  l.gastos[1].valor = 27.5;                                   // corrigiu o Uber aqui
  r.faseProj = 'B'; r.log.unshift({ em: '2026-12-14T23:03', txt: 'Fase mudou' }); r.caixinhas[0].saldoApp = 1100;
  r.atualizadoEm = '2026-12-15T02:03:00.000Z'; l.atualizadoEm = '2026-12-15T02:20:00.000Z';
  const j = J.juntar(b, l, r);
  assert.ok(j.ok, j.conflitos.join());
  assert.equal(j.dados.gastos[1].valor, 27.5); assert.equal(j.dados.faseProj, 'B'); assert.equal(j.dados.caixinhas[0].saldoApp, 1100);
  assert.equal(j.dados.log.length, 2);
});

test('campos diferentes do mesmo gasto nos dois lados: junta campo a campo', () => {
  const b = base(), l = clone(b), r = clone(b);
  l.gastos[2].valor = 175; r.gastos[2].obs = 'conta de dezembro'; r.gastos[2].idCartao = 'C000012';
  const j = J.juntar(b, l, r);
  assert.ok(j.ok); assert.deepEqual(j.dados.gastos[2], Object.assign(g('Luz', 175), { obs: 'conta de dezembro', idCartao: 'C000012' }));
});

test('apagado de um lado e gasto novo do outro', () => {
  const b = base(), l = clone(b), r = clone(b);
  l.gastos.splice(0, 1); r.gastos.push(g('Padaria', 12));
  const j = J.juntar(b, l, r);
  assert.ok(j.ok); assert.deepEqual(descs(j.dados), ['Uber', 'Luz', 'Cinema', 'Padaria']);
});

test('editou um gasto aqui e a nuvem acrescentou outro logo depois dele', () => {
  const b = base(), l = clone(b), r = clone(b);
  l.gastos[3].valor = 45; r.gastos.push(g('Pipoca', 20));
  const j = J.juntar(b, l, r);
  assert.ok(j.ok); assert.deepEqual(descs(j.dados), ['Pão', 'Uber', 'Luz', 'Cinema', 'Pipoca']); assert.equal(j.dados.gastos[3].valor, 45);
});

test('apagados diferentes dos dois lados: saem os dois', () => {
  const b = base(), l = clone(b), r = clone(b);
  l.gastos.splice(1, 1); r.gastos.splice(2, 1);
  const j = J.juntar(b, l, r);
  assert.ok(j.ok); assert.deepEqual(descs(j.dados), ['Pão', 'Cinema']);
});

test('o mesmo valor mudado diferente nos dois lados é conflito', () => {
  const b = base(), l = clone(b), r = clone(b);
  l.gastos[0].valor = 11; r.gastos[0].valor = 12;
  const j = J.juntar(b, l, r);
  assert.equal(j.ok, false); assert.deepEqual(j.conflitos, ['gastos.0.valor']);
});

test('editado aqui e apagado na nuvem é conflito', () => {
  const b = base(), l = clone(b), r = clone(b);
  l.gastos[1].valor = 99; r.gastos.splice(1, 1);
  const j = J.juntar(b, l, r);
  assert.equal(j.ok, false);
});

test('campo novo só de um lado (ex.: caixinha nova, opção nova) entra', () => {
  const b = base(), l = clone(b), r = clone(b);
  l.caixinhas.push({ nome: 'Carro', saldoApp: 0 }); r.cxOpcoes = { dia: '10' };
  const j = J.juntar(b, l, r);
  assert.ok(j.ok); assert.equal(j.dados.caixinhas.length, 2); assert.deepEqual(j.dados.cxOpcoes, { dia: '10' });
});

test('ordem das chaves não conta como mudança', () => {
  const b = base(), l = clone(b), r = clone(b);
  r.gastos[0] = { valor: 10, desc: 'Pão', obs: '', grupo: 'Mercado', forma: 'PIX', data: '2026-12-10' };
  l.gastos[0].valor = 9;
  const j = J.juntar(b, l, r);
  assert.ok(j.ok); assert.equal(j.dados.gastos[0].valor, 9);
});

test('lista grande (3000 gastos) junta rápido', () => {
  const b = base(); for (let i = 0; i < 3000; i++) b.gastos.push(g('G' + i, i, '2026-0' + (1 + (i % 9)) + '-10'));
  const l = clone(b), r = clone(b);
  l.gastos.find((x) => x.desc === 'G500').valor = 1; l.gastos.push(g('Novo aqui', 1)); r.gastos.find((x) => x.desc === 'G2500').obs = 'x'; r.gastos.splice(10, 1); r.gastos.push(g('Novo lá', 2));
  const t0 = Date.now(); const j = J.juntar(b, l, r);
  assert.ok(j.ok); assert.ok(Date.now() - t0 < 2000);
  assert.equal(j.dados.gastos.length, b.gastos.length + 1);
  assert.equal(j.dados.gastos.find((x) => x.desc === 'G500').valor, 1);
  assert.equal(j.dados.gastos.find((x) => x.desc === 'G2500').obs, 'x');
});

test('sem base: não junta (o app pergunta como antes)', () => {
  assert.equal(J.juntar(null, base(), base()).ok, false);
});

test('base guardada: só vale para o mesmo instante da nuvem', () => {
  const txt = Sincro.gravarBase('2026-12-15T02:03:00.000Z', { gastos: [1] });
  assert.deepEqual(Sincro.lerBase(txt, '2026-12-15T02:03:00+00:00'), { gastos: [1] });
  assert.equal(Sincro.lerBase(txt, '2026-12-15T02:04:00Z'), null);
  assert.equal(Sincro.lerBase('lixo', '2026-12-15T02:03:00Z'), null);
});

test('sinal de outro aparelho: só sincroniza se o instante for novo', () => {
  assert.equal(Sincro.sinalNovo({ em: '2026-12-15T02:03:00Z' }, '2026-12-15T02:03:00+00:00'), false);
  assert.equal(Sincro.sinalNovo({ em: '2026-12-15T02:04:00Z' }, '2026-12-15T02:03:00Z'), true);
  assert.equal(Sincro.sinalNovo(null, 'x'), true);
});

test('aleatório: edições, apagados e novos em registros diferentes nunca se perdem', () => {
  let s = 11; const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  for (let it = 0; it < 200; it++) {
    const b = base(); b.gastos = Array.from({ length: 5 + Math.floor(rnd() * 40) }, (_, i) => g('G' + i, i));
    const l = clone(b), r = clone(b), n = b.gastos.length;
    const lado = b.gastos.map(() => (rnd() < 0.5 ? 'l' : 'r'));   // cada registro só é mexido por um lado
    const esperado = new Map(b.gastos.map((x) => [x.desc, x.valor]));
    for (let i = n - 1; i >= 0; i--) {
      const q = rnd(), alvo = lado[i] === 'l' ? l : r;
      if (q < 0.2) { alvo.gastos.splice(i, 1); esperado.delete('G' + i); }
      else if (q < 0.45) { alvo.gastos[i].valor = 1000 + i; esperado.set('G' + i, 1000 + i); }
    }
    const nl = Math.floor(rnd() * 3), nr = Math.floor(rnd() * 3);
    for (let k = 0; k < nl; k++) { const pos = Math.floor(rnd() * (l.gastos.length + 1)); l.gastos.splice(pos, 0, g('L' + it + '_' + k, 1)); esperado.set('L' + it + '_' + k, 1); }
    for (let k = 0; k < nr; k++) { const pos = Math.floor(rnd() * (r.gastos.length + 1)); r.gastos.splice(pos, 0, g('R' + it + '_' + k, 2)); esperado.set('R' + it + '_' + k, 2); }
    const j = J.juntar(b, l, r);
    if (!j.ok) continue;                                       // inserção colada num registro que o outro lado mexeu pode virar conflito: pergunta, sem perder nada
    const got = new Map(j.dados.gastos.map((x) => [x.desc, x.valor]));
    assert.deepEqual([...got.entries()].sort(), [...esperado.entries()].sort(), 'it ' + it);
    assert.equal(j.dados.gastos.length, got.size, 'duplicado na it ' + it);
  }
});
