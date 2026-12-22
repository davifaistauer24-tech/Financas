// v1.12 · rodada de caça a bugs: parcelas adiantadas, renda negativa, salário sem acento, hora da conferência, junção
// (campos automáticos e IDs repetidos), aporte recalculado em outro dia, remessa depois da última compra, débito em conta
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const C = require('../src/cartoes.js'), Rd = require('../src/rendas.js'), J = require('../src/juntar.js'), A = require('../src/aporte.js');

test('parcelas futuras pagas adiantadas não contam no "falta pagar"', () => {
  const d = { gastos: [
    { data: '2026-12-10', desc: 'TV (1/3)', valor: 100, forma: 'Cartão BTG', obs: 'parc: P001', idCartao: 'C000001' },
    { data: '2027-01-10', desc: 'TV (2/3)', valor: 100, forma: 'Cartão BTG', obs: 'parc: P001', idCartao: 'C000002' },
    { data: '2027-02-10', desc: 'TV (3/3)', valor: 100, forma: 'Cartão BTG', obs: 'parc: P001', idCartao: 'C000003' }] };
  let S = C.carregar(d, '2026-12-22');
  assert.strictEqual(C.faltaParcelas(S), 300);
  C.pagar(S, 'BTG', 300, ['C000001', 'C000002', 'C000003']);
  S = C.carregar(d, '2026-12-22');
  assert.strictEqual(C.faltaParcelas(S), 0);
});

test('renda negativa com a máscara "-R$ 100,00" grava', () => {
  const r = Rd.gravar({ renda: [] }, { tipo: 'Extra', desc: 'Correção', valor: '-R$ 100,00', data: '2026-12-01' }, '2026-12-22');
  assert.ok(!r || !r.erro, JSON.stringify(r));
});

test('Virada acha o salário escrito sem acento', () => {
  assert.match(src('virada.js'), /tipoDaRenda\(x\) === 'Salário'/);   // v1.20 · a mesma regra das contas
  assert.strictEqual(require('../src/engine.js').tipoDaRenda({ desc: ' salario de dezembro' }), 'Salário');
});

test('conferência guarda a hora local com o fuso (o dia não pula depois das 21h)', () => {
  const d = { gastos: [] };
  C.gravarConferencia(d, 'Conta', 100, 100, 'Bate', '');
  const em = d.cartoes.conferencias[0].em, agora = new Date(), p = (n) => String(n).padStart(2, '0');
  assert.match(em, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/);
  assert.strictEqual(em.slice(0, 10), agora.getFullYear() + '-' + p(agora.getMonth() + 1) + '-' + p(agora.getDate()));
  assert.ok(Math.abs(new Date(em) - agora) < 5000);
});

test('junção: correlação e risco recalculados nos dois aparelhos não viram conflito', () => {
  const base = { gastos: [], carteira: { classes: [{ classe: 'Ações', risco: 0.5 }], correlacao: { em: '2026-12-01', parteRisco: [0.5], matCls: [[1]] } } };
  const L = JSON.parse(JSON.stringify(base)), R = JSON.parse(JSON.stringify(base));
  L.carteira.correlacao = { em: '2026-12-22T10:00', parteRisco: [0.6], matCls: [[1.0]] }; L.carteira.classes[0].risco = 0.6;
  R.carteira.correlacao = { em: '2026-12-22T11:00', parteRisco: [0.7], matCls: [[0.9]] }; R.carteira.classes[0].risco = 0.7;
  L.gastos.push({ data: '2026-12-22', desc: 'Pão', valor: 10, forma: 'PIX' });
  const j = J.juntar(base, L, R);
  assert.ok(j.ok, JSON.stringify(j.conflitos));
  assert.strictEqual(j.dados.gastos.length, 1);
});

test('junção: o mesmo ID de compra no cartão criado nos dois aparelhos ganha número novo (v1.13; antes virava conflito)', () => {
  const g = (desc, valor, id) => ({ data: '2026-12-20', desc, valor, forma: 'Cartão BTG', obs: '', idCartao: id });
  const base = { gastos: [g('Pão', 10, 'C000001')], cartoes: { pagamentos: [], alocacoes: [], conferencias: [] } };
  const L = JSON.parse(JSON.stringify(base)), R = JSON.parse(JSON.stringify(base));
  L.gastos.push(g('Mercado', 100, 'C000002')); R.gastos.push(g('Farmácia', 50, 'C000002'));
  const j = J.juntar(base, L, R);
  assert.ok(j.ok, JSON.stringify(j.conflitos));
  const ids = j.dados.gastos.map((x) => x.desc + ':' + x.idCartao).sort();
  assert.deepStrictEqual(ids, ['Farmácia:C000002', 'Mercado:C000003', 'Pão:C000001'], 'o da nuvem fica, o daqui muda');
  // repetido que já vinha de um lado só não trava toda junção
  const B2 = { gastos: [], cartoes: { pagamentos: [{ cod: 'P00001', valor: 1 }, { cod: 'P00001', valor: 2 }] } };
  const L2 = JSON.parse(JSON.stringify(B2)); L2.gastos.push({ data: '2026-12-21', desc: 'x', valor: 1, forma: 'PIX' });
  assert.ok(J.juntar(B2, L2, JSON.parse(JSON.stringify(B2))).ok);
});

const carteira = () => ({ classes: [{ classe: 'Ações', meta: 0.5, fracao: true }, { classe: 'FII', meta: 0.5, fracao: true }], cambio: { USD: 5.4 },
  ativos: [{ ticker: 'BOVA11', classe: 'Ações', qtd: 10, valor: 1000, nota: 1, moeda: 'BRL' }, { ticker: 'MXRF11', classe: 'FII', qtd: 100, valor: 1000, nota: 1, moeda: 'BRL' }] });
const tot = (d) => A.saidasBR(d).reduce((a, x) => a + x.v, 0);

test('aporte recalculado em outro dia do mesmo mês continua o mesmo aporte (transferência não conta duas vezes)', () => {
  const d = { gastos: [], carteira: carteira() }, p = { aporte: 1080, minimo: 1 };
  A.guardarPlano(d, A.calcular(d, p), p, '2026-12-03'); A.registrarTransferencia(d, 1080, '2026-12-03');
  A.guardarPlano(d, A.calcular(d, p), p, '2026-12-04');
  assert.strictEqual(d.carteiraPlano.nome, 'Aporte 2026-12-03');
  assert.strictEqual(A.faltaTransferir(d), 0);
  d.carteiraPlano.linhas.forEach((l) => A.aportar(d, l.ticker, l.qtd, l.aporte, '2026-12-05')); d.carteiraPlano = null;
  assert.ok(Math.abs(tot(d) - 1080) < 0.01, String(tot(d)));
});

test('plano de outro mês: o antigo vale como descartado (sem sobra fantasma)', () => {
  const d = { gastos: [], carteira: carteira() }, p = { aporte: 1000, minimo: 1 };
  A.guardarPlano(d, A.calcular(d, p), p, '2026-11-28');
  const l0 = d.carteiraPlano.linhas[0]; A.aportar(d, l0.ticker, l0.qtd, l0.aporte, '2026-11-28');
  A.guardarPlano(d, A.calcular(d, p), p, '2026-12-02');
  assert.strictEqual(d.carteiraPlano.nome, 'Aporte 2026-12-02');
  assert.ok(d.carteiraRendimentos.find((r) => r.aporte === 'Aporte 2026-11-28').descartado);
  d.carteiraPlano.linhas.forEach((l) => A.aportar(d, l.ticker, l.qtd, l.aporte, '2026-12-03')); d.carteiraPlano = null;
  assert.ok(Math.abs(tot(d) - 1500) < 0.01, 'compras 500 + 1000, sem sobra do aporte antigo: ' + tot(d));
});

test('remessa registrada depois da última compra fica no aporte do mês (não conta duas vezes)', () => {
  const d = { gastos: [], carteira: carteira(), carteiraCompras: [{ data: '2026-12-05', ticker: 'BOVA11', classe: 'Ações', qtd: 1, valor: 100, aporte: 'Aporte 2026-12-03' }] };
  assert.strictEqual(A.registrarRemessa(d, 500, 90, '2026-12-06'), '');
  assert.strictEqual(d.carteiraRemessas[0].aporte, 'Aporte 2026-12-03');
  assert.strictEqual(A.registrarRemessa(d, 500, 90, '2027-01-06'), '');
  assert.strictEqual(d.carteiraRemessas.find((r) => r.data === '2027-01-06').aporte, '', 'outro mês não liga');
});

test('débito em conta entra nas contas como saída da conta, não como forma desconhecida', () => {
  assert.match(src('engine.js'), /else if \(\/\^d\[ée\]bito\\b\/i\.test\(forma\)\) \{ g\.desc = b\.desc; g\.forma = 'PIX'; \}/);
  assert.match(src('cartoes.js'), /forma === 'Dinheiro' \|\| \/\^d\[ée\]bito\\b\/i\.test\(forma\)\) && tagPlanejado/);
});

test('Futuro: sem cadastro de assinaturas não mostra "0 ativas"; salvar sem espaço apaga cópias antes de desistir', () => {
  const s = src('app.js');
  assert.match(s, /V\.nAtivas \? V\.nAtivas \+ \(V\.nAtivas === 1 \? ' ativa' : ' ativas'\)/);
  assert.match(s, /if \(L\.length\) \{ L\.pop\(\);/);
  assert.match(s, /guardarCopia\(E\.dados, 'antes de importar o xlsm'\)/);
});

test('todo arquivo de src/ compila (um comentário no meio de uma linha já derrubou o app inteiro)', () => {
  const vm = require('vm'), dir = path.join(__dirname, '..', 'src');
  fs.readdirSync(dir).filter((f) => f.endsWith('.js')).forEach((f) => { assert.doesNotThrow(() => new vm.Script(fs.readFileSync(path.join(dir, f), 'utf8'), { filename: f }), f); });
});
