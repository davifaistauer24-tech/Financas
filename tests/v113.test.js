// v1.13 · sincronização: identificador fixo dos lançamentos (uid), números repetidos renomeados na junção, Desfazer depois
// de outra aba, envio que só grava se a nuvem não mudou, preço novo de assinatura depois da cobrança do mês
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const J = require('../src/juntar.js'), C = require('../src/cartoes.js'), Au = require('../src/auto.js'), S = require('../src/sincro.js');
const clone = (x) => JSON.parse(JSON.stringify(x));
const g = (data, desc, valor, o) => Object.assign({ data, desc, valor, forma: 'PIX', grupo: '', obs: '' }, o || {});

test('uid: todo gasto, renda e entrada ganha um; o mesmo conteúdo dá o mesmo uid em qualquer aparelho; repetido é refeito', () => {
  const d = { gastos: [g('2026-12-10', 'Pão', 10), g('2026-12-10', 'Pão', 10), g('2026-12-11', 'Luz', 80)], renda: [{ data: '2026-12-05', desc: 'Salário', valor: 5400 }], ganhos: [] };
  const d2 = clone(d);
  assert.strictEqual(J.garantirIds(d), 4); J.garantirIds(d2);
  assert.deepStrictEqual(d.gastos.map((x) => x.uid), d2.gastos.map((x) => x.uid));
  assert.strictEqual(new Set(d.gastos.map((x) => x.uid)).size, 3, 'dois pães iguais têm uids diferentes');
  const u = d.gastos[2].uid; d.gastos[2].valor = 90; J.garantirIds(d); assert.strictEqual(d.gastos[2].uid, u, 'editar não troca o uid');
  d.gastos.push(Object.assign({}, d.gastos[0])); J.garantirIds(d); assert.strictEqual(new Set(d.gastos.map((x) => x.uid)).size, 4, 'cópia com o mesmo uid ganha outro');
  assert.ok(J.igual(Object.assign({}, d.gastos[0], { uid: 'x' }), d.gastos[0]), 'uid não conta como conteúdo');
});

test('junção por uid: apagar e lançar num aparelho enquanto o outro edita não mistura os registros', () => {
  const base = { gastos: [g('2026-12-10', 'Pão', 10), g('2026-12-12', 'Uber', 25), g('2026-12-15', 'Luz', 180)] }; J.garantirIds(base);
  const L = clone(base); L.gastos.splice(1, 1, g('2026-12-12', 'Farmácia', 25, { grupo: 'Saúde' })); J.garantirIds(L);
  const R = clone(base); R.gastos[1].valor = 32; R.gastos[1].obs = 'ida ao trabalho';
  const j = J.juntar(base, L, R);
  assert.strictEqual(j.ok, false, 'editado de um lado e apagado do outro é pergunta');
  const far = j.dados.gastos.find((x) => x.desc === 'Farmácia');
  assert.ok(far && far.valor === 25 && far.obs === '', JSON.stringify(j.dados.gastos));
});

test('junção por uid: edição, apagado e lançado em registros diferentes dos dois lados juntam sozinhos', () => {
  const base = { gastos: [g('2026-12-01', 'A', 1), g('2026-12-02', 'B', 2), g('2026-12-03', 'C', 3), g('2026-12-04', 'D', 4)] }; J.garantirIds(base);
  const L = clone(base); L.gastos[0].valor = 11; L.gastos.splice(2, 1); L.gastos.push(g('2026-12-05', 'E', 5)); J.garantirIds(L);
  const R = clone(base); R.gastos[1].valor = 22; R.gastos.splice(1, 0, g('2026-12-02', 'F', 6)); J.garantirIds(R);
  const j = J.juntar(base, L, R);
  assert.ok(j.ok, JSON.stringify(j.conflitos));
  assert.deepStrictEqual(j.dados.gastos.map((x) => x.desc + x.valor), ['A11', 'F6', 'B22', 'D4', 'E5']);
});

test('junção: base antiga sem uid e os dois lados já com uid (primeira sincronização depois de atualizar) não duplica', () => {
  const base = { gastos: [g('2026-12-01', 'A', 1), g('2026-12-02', 'B', 2)] };
  const L = clone(base); J.garantirIds(L); L.gastos[0].valor = 10;
  const R = clone(base); R.gastos[0].uid = 'outro'; R.gastos.push(g('2026-12-03', 'C', 3));
  const j = J.juntar(base, L, R);
  assert.ok(j.ok, JSON.stringify(j.conflitos)); assert.deepStrictEqual(j.dados.gastos.map((x) => x.desc + x.valor), ['A10', 'B2', 'C3']);
});

test('números repetidos: compra no cartão, pagamento, parcelas, programado e acerto do outro aparelho ficam; os daqui mudam', () => {
  const comp = (desc, valor) => ({ data: '2026-12-10', desc, valor, precisava: 'Sim', forma: 'Cartão BTG', obs: '', idCartao: '' });
  const base = { gastos: [comp('Pão', 10)], cartoes: { pagamentos: [], alocacoes: [], conferencias: [] }, planejados: { itens: [] }, acertos: [] };
  C.atribuirIDs(base); J.garantirIds(base);
  const lado = (desc, valor, parc, plan, acerto) => {
    const d = clone(base); d.gastos.push(comp(desc, valor)); C.atribuirIDs(d);
    d.gastos.push(Object.assign(comp(desc + ' (1/2)', valor / 2), { obs: 'parc: P001' }), Object.assign(comp(desc + ' (2/2)', valor / 2), { data: '2027-01-10', obs: 'parc: P001' }));
    d.gastos.push(g('2026-12-20', plan, 50, { obs: 'planejado: 1' })); d.planejados.itens.push({ id: 1, nome: plan });
    d.acertos.push({ id: 1, desc: acerto }); d.ganhos = [g('2026-12-21', 'volta ' + acerto, 5, { obs: 'acerto (acerto 1)' })];
    J.garantirIds(d); const S0 = C.carregar(d, '2026-12-22'); C.pagar(S0, 'BTG', valor, [d.gastos.find((x) => x.desc === desc).idCartao]); return d;
  };
  const L = lado('Mercado', 100, 'P001', 'IPVA', 'Pizza'), R = lado('Farmácia', 50, 'P001', 'Dentista', 'Uber');
  const j = J.juntar(base, L, R);
  assert.ok(j.ok, JSON.stringify(j.conflitos));
  const d = j.dados, id = (desc) => d.gastos.find((x) => x.desc === desc).idCartao;
  assert.notStrictEqual(id('Mercado'), id('Farmácia'));
  const S1 = C.carregar(d, '2026-12-22'), pago = (desc) => S1.compras.find((x) => x.id === id(desc)).pago;
  assert.strictEqual(pago('Mercado'), 100); assert.strictEqual(pago('Farmácia'), 50);
  const cod = (desc) => /parc:\s*(P\d+)/.exec(d.gastos.find((x) => x.desc === desc).obs)[1];
  assert.strictEqual(cod('Farmácia (1/2)'), 'P001'); assert.notStrictEqual(cod('Mercado (1/2)'), 'P001'); assert.strictEqual(cod('Mercado (1/2)'), cod('Mercado (2/2)'));
  const it = (n) => d.planejados.itens.find((x) => x.nome === n).id;
  assert.strictEqual(it('Dentista'), 1); assert.notStrictEqual(it('IPVA'), 1);
  assert.ok(d.gastos.some((x) => x.desc === 'IPVA' && x.obs === 'planejado: ' + it('IPVA')));
  const ac = (n) => d.acertos.find((x) => x.desc === n).id;
  assert.strictEqual(ac('Uber'), 1); assert.notStrictEqual(ac('Pizza'), 1);
  assert.ok(d.ganhos.some((x) => x.desc === 'volta Pizza' && x.obs === 'acerto (acerto ' + ac('Pizza') + ')'));
  assert.ok(j.renomeados.length >= 5, JSON.stringify(j.renomeados));
});

test('editar acha o lançamento pelo uid mesmo com a lista trocada; muda o conteúdo = não grava', () => {
  const o = g('2026-12-10', 'Pão', 10, { uid: 'u1' }), foto = JSON.stringify(Object.assign({}, o, { uid: undefined }));
  const lista = [g('2026-12-01', 'X', 1, { uid: 'u0' }), Object.assign({}, o)];
  assert.strictEqual(S.acharRegistro(lista, o, JSON.stringify(o), 5), 1);
  assert.strictEqual(S.acharRegistro(lista, o, foto, 5), 1, 'foto de antes do uid ainda acha');
  lista[1].valor = 12; assert.strictEqual(S.acharRegistro(lista, o, JSON.stringify(o), 5), -1);
});

test('preço novo de assinatura: se a cobrança deste mês já saiu, vale do mês que vem', () => {
  const d = { gastos: [{ data: '2026-12-05', desc: 'Netflix', valor: 55.9, forma: 'Assinatura', obs: '', idCartao: '' }],
    assinaturas: [{ nome: 'Netflix', ativa: true, dia: 5, frequencia: 'Mensal' }], assinaturasConfig: [{ nome: 'Netflix', valor: 55.9, vig: '2026-01' }] };
  Au.editarAssinatura(d, 'Netflix', { valor: 59.9 }, '2026-12-22');
  assert.deepStrictEqual(d.assinaturasConfig.map((x) => x.vig + ':' + x.valor), ['2026-01:55.9', '2027-01:59.9']);
  Au.gerarAssinaturas(d, '2026-12-22');
  assert.strictEqual(d.gastos.find((x) => x.data === '2026-12-05').valor, 55.9, 'dezembro fica como foi cobrado');
  assert.strictEqual(d.gastos.find((x) => x.data.startsWith('2027-01')).valor, 59.9);
  const d2 = clone(d); d2.gastos = [{ data: '2026-12-25', desc: 'Netflix', valor: 55.9, forma: 'Assinatura', obs: '', idCartao: '' }]; d2.assinaturasConfig = [{ nome: 'Netflix', valor: 55.9, vig: '2026-01' }];
  Au.editarAssinatura(d2, 'Netflix', { valor: 59.9 }, '2026-12-22');
  assert.ok(d2.assinaturasConfig.some((x) => x.vig === '2026-12'), 'cobrança do mês ainda não saiu: vale já este mês');
});

test('app: grava uid com cópia antes; editar mantém o uid; Desfazer só se gravou aqui; envio com a data esperada da nuvem', () => {
  const s = src('app.js');
  assert.match(s, /guardarCopia\(JSON\.parse\(JSON\.stringify\(E\.dados\)\), 'antes do identificador fixo dos lançamentos'\)/);
  assert.match(s, /function salvarLocal\(auto\) \{\n    garantirUids\(\);/);
  assert.match(s, /if \(g\.uid\) item\.uid = g\.uid;/);
  assert.match(s, /if \(!salvou \|\| E\.dados !== antes\) \{ desfGasto = null; return; \}/);
  assert.match(s, /\.update\(\{ dados: linha\.dados, atualizado_em: agora \}\)\.eq\('user_id', E\.usuario\.id\)\.eq\('atualizado_em', esperado\)\.select\('atualizado_em'\)/);
  assert.match(s, /\.insert\(linha\)\.select\('atualizado_em'\)/);
});
