// v1.17 · quinta rodada de caça a bugs: a Cascata do mês futuro, o Fluxo que começa no mês atual, datas depois das 21h,
// valores gravados em texto e ouvintes/animações que sobravam depois de redesenhar a tela
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const Motor = require('../src/engine.js'), Projecao = require('../src/projecao.js'), Fluxo = require('../src/fluxo.js');
const HOJE = '2026-12-22';
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

// dados inventados (os mesmos do teste do consumo previsto): renda de R$ 5.400, quatro caixinhas, mercado todo dia,
// e em janeiro um notebook parcelado e um dentista; dezembro deixa saldo para janeiro
function dados() {
  const cx = [['Casa', 0.05], ['Viagem', 0.08], ['Reserva', 0.04], ['Carro', 0.03]];
  const d = { versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [], entradas: { ajuste: {}, pago: {} },
    cartoes: { pagamentos: [], alocacoes: [], conferencias: [] }, renda: [], cxOpcoes: {}, assinaturas: [],
    caixinhas: cx.map(([n]) => ({ nome: n, criada: '2026-09', ativa: true, saldoApp: 0, saldoEm: '2026-09-01', tipo: 'Reserva' })),
    caixinhasPct: cx.map(([n, p]) => ({ nome: n, mes: '2026-09', pct: p })), caixinhasSaldo: [], caixinhasSaidas: [], caixinhasDela: [], gastos: [] };
  ['2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03'].forEach((m) => d.renda.push({ data: m + '-05', desc: 'Salário', valor: 5400, situacao: m <= '2026-12' ? 'Real' : 'Previsto', pctInvestir: 0.2 }));
  ['2026-09', '2026-10', '2026-11', '2026-12'].forEach((m, i) => {
    for (let dd = 1; dd <= (m === '2026-12' ? 22 : 30); dd++) d.gastos.push({ data: m + '-' + String(dd).padStart(2, '0'), desc: 'Mercado', valor: 60 + ((dd * 7 + i * 3) % 40), precisava: dd % 3 ? 'Sim' : 'Não', forma: 'PIX', obs: '' });
  });
  d.gastos.push({ data: '2027-01-15', desc: 'Notebook (1/2)', valor: 350, precisava: 'Sim', forma: 'PIX', obs: '' });
  d.gastos.push({ data: '2027-02-15', desc: 'Notebook (2/2)', valor: 350, precisava: 'Sim', forma: 'PIX', obs: '' });
  d.gastos.push({ data: '2027-01-20', desc: 'Dentista', valor: 300, precisava: 'Sim', forma: 'PIX', obs: '' });
  return d;
}
const lpVisto = (l) => (l && l.previsto ? Object.assign({}, l, l.previsto, { temPrevisto: true }) : l);
function funcao(s, nome) {
  const i = s.indexOf('function ' + nome + '('); assert.ok(i >= 0, nome);
  let k = s.indexOf('{', i), n = 0;
  for (let j = k; j < s.length; j++) { if (s[j] === '{') n++; else if (s[j] === '}' && --n === 0) return s.slice(i, j + 1); }
  throw new Error('sem fim: ' + nome);
}
const linhaConst = (s, nome) => { const m = s.match(new RegExp('  const ' + nome + ' = [^\\n]*(\\n    [^\\n]*)*\\n  };')); assert.ok(m, nome); return m[0]; };
const linha1 = (s, nome) => { const m = s.match(new RegExp('  const ' + nome + ' = [^\\n]*')); assert.ok(m, nome); return m[0]; };

// a Cascata do mês futuro, montada com o código do app.js
function cascata(d, mes) {
  const res = Motor.calcular(d, HOJE), P = Projecao.calcular(d, res), s = src('app.js');
  const corpo = [linha1(s, 'nf0'), linha1(s, 'brl'), linha1(s, 'pct'), linha1(s, 'esc'), linha1(s, 'info'), linhaConst(s, 'consumoPrevistoMes'), linha1(s, 'seguro'), funcao(s, 'painelCascata'), 'return painelCascata;'].join('\n');
  const E = { hoje: HOJE, mes, res, proj: P, dados: d };
  const h = new Function('E', 'Motor', 'MESES', corpo)(E, Motor, MESES)(lpVisto(res.painel.find((x) => x.mes === mes)), mes);
  const cols = [...h.matchAll(/data-v="(-?\d+)" data-k="(\w+)" data-n="([^"]*)"/g)].map((x) => ({ n: x[3], v: +x[1], k: x[2] }));
  return { h, cols, res };
}
const degraus = (cols) => cols.filter((c) => c.k !== 'tot').reduce((a, c) => a + c.v, 0);

test('Cascata: o arrasto (compra que transbordou para o mês) não sai duas vezes e os degraus chegam na Sobra', () => {
  const d = dados(); d.gastos.push({ data: '2027-02-10', desc: 'TV', valor: 4000, precisava: 'Não', forma: 'Cartão', obs: '' });
  const { cols, res } = cascata(d, '2027-03');
  assert.ok(res.painel.find((x) => x.mes === '2027-03').arrasto > 500, 'março recebe arrasto da TV');
  const sobra = cols[cols.length - 1].v;
  assert.ok(Math.abs(degraus(cols) - sobra) <= 3, 'degraus ' + degraus(cols) + ' = Sobra ' + sobra + ' (antes: −1.352 contra −242)');
  // resto previsto de dezembro maior que a sobra vira arrasto previsto em janeiro: mesma conta
  const d2 = dados(); d2.gastos.push({ data: '2026-12-10', desc: 'Conserto', valor: 10300, precisava: 'Sim', forma: 'PIX', obs: '' });
  const c2 = cascata(d2, '2027-01').cols;
  assert.ok(c2.some((c) => c.n === 'Arrasto'));
  assert.ok(Math.abs(degraus(c2) - c2[c2.length - 1].v) <= 3);
});

test('Cascata: a parcela aparece só em Parcelas (não também dentro de Fixos) e a Sobra da renda não conta o saldo anterior', () => {
  const { h, cols } = cascata(dados(), '2027-01');
  assert.ok(!cols.some((c) => c.n === 'Fixos'), 'o notebook (parcela) era mostrado como Fixos −350 e de novo em Parcelas −350');
  assert.ok(cols.some((c) => c.n === 'Parcelas' && c.v === -350));
  assert.ok(!cols.some((c) => c.n === 'Plano'), 'Investir e Caixinhas inteiros (antes encolhiam num "Plano e outros" −1.810)');
  assert.ok(Math.abs(degraus(cols) - cols[cols.length - 1].v) <= 3);
  const sr = h.match(/Sobra da renda<\/small><b>([^<]*)/)[1];
  assert.match(sr, /^1\d%$/, 'janeiro sobra uns 10% da renda (antes 191%, com o saldo de dezembro) · ' + sr);
});

test('Fluxo de dezembro a fevereiro dá o mesmo "Ainda livre" que janeiro a fevereiro (o resto previsto de dezembro também sai)', () => {
  const d = dados(), res = Motor.calcular(d, HOJE), P = Projecao.calcular(d, res), prev = Fluxo.previstoDaProjecao(P, HOJE);
  const dezFev = Fluxo.calcular(d, res, HOJE, '2026-12', '2027-02', { consumoPrevisto: prev });
  const janFev = Fluxo.calcular(d, res, HOJE, '2027-01', '2027-02', { consumoPrevisto: prev });
  assert.ok(Math.abs(dezFev.nu - janFev.nu) <= 0.5, dezFev.nu.toFixed(2) + ' = ' + janFev.nu.toFixed(2));
  assert.ok(Math.abs(janFev.nu - P.tabela.find((x) => x.chave === '2027-02').acuP50) <= 0.5, 'bate com a Projeção');
  assert.ok(Math.abs(dezFev.soma.s - dezFev.soma.d - dezFev.nu) < 0.01, 'a conta fecha');
  // só o mês atual continua com o que está lançado (lá vale o Ritmo)
  const dez = Fluxo.calcular(d, res, HOJE, '2026-12', '2026-12', { consumoPrevisto: prev });
  assert.ok(!dez.grupos.some((x) => x.nome === 'Consumo previsto'));
});

test('Assinatura: a data da próxima cobrança não cai num dia que não existe (30/02)', () => {
  const s = src('app.js');
  const E = { hoje: '2027-01-31' };
  const f = new Function('E', 'Motor', funcao(s, 'cicloAss') + '; return cicloAss;')(E, Motor);
  const c = f({ ativa: true, dia: 30, frequencia: 'Mensal' }, '2027-01', 31, 31);
  assert.strictEqual(c.data, '28/02');
  assert.strictEqual(c.falta, 28);
  E.hoje = '2027-03-31'; assert.strictEqual(f({ ativa: true, dia: 31, frequencia: 'Mensal' }, '2027-03', 31, 31).data, '31/03', 'no próprio dia');
  E.hoje = '2027-04-30'; const c3 = f({ ativa: true, dia: 30, frequencia: 'Mensal' }, '2027-04', 30, 30); assert.strictEqual(c3.data, '30/04');
});

test('Cartões: pagamento e alocação gravam a hora daqui, e a exportação mostra a hora daqui mesmo nas gravadas em Greenwich', () => {
  const c = src('cartoes.js');
  assert.match(c, /const c = garantir\(S\.dados\), agora = agoraLocal\(\);/);
  assert.match(c, /snap: x\.valor, em: agoraLocal\(\) \}\);/);
  assert.doesNotMatch(funcao(c, 'gravar') + funcao(c, 'novaAlocacao'), /toISOString/);
  // exportar: 23/12 01:30 em Greenwich = 22/12 22:30 aqui (o fuso do teste é o da máquina: compara com o Date local)
  const X = require('../src/exportar.js'), iso = '2026-12-23T01:30:00.000Z', d = new Date(iso), p = (n) => String(n).padStart(2, '0');
  const local = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
  const T = X.tabelas({ cartoes: { pagamentos: [{ cod: 'P00001', data: '2026-12-22', cartao: 'BTG', valor: 100, obs: '', gravadoEm: iso }, { cod: 'P00002', data: '2026-12-22', cartao: 'BTG', valor: 5, obs: '', gravadoEm: '2026-12-22T22:30:00-03:00' }], alocacoes: [], conferencias: [] } });
  const aba = T.find((t) => t.arquivo === 'Aux_Cartoes_Pagamentos');
  assert.strictEqual(aba.linhas[0][5], local);
  assert.strictEqual(aba.linhas[1][5], '2026-12-22T22:30', 'a hora já gravada com o fuso fica como está');
});

test('Quadro: item criado depois das 21h não aparece como "hoje" no dia seguinte', () => {
  const s = src('tela_quadro.js');
  const corpo = [linha1(s, 'hojeISO'), linha1(s, 'diaLocal'), linha1(s, 'dBR'), funcao(s, 'idade'), 'return { idade, dBR };'].join('\n');
  const Q = new Function(corpo)();
  // criado agora, gravado como o app grava (toISOString): é "hoje"; criado exatamente 24 h antes: "ontem"
  assert.strictEqual(Q.idade(new Date().toISOString()), 'hoje');
  assert.strictEqual(Q.idade(new Date(Date.now() - 864e5).toISOString()), 'ontem');
  const d = new Date(Date.now() - 40 * 864e5), esperado = String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');
  assert.strictEqual(Q.idade(d.toISOString()), esperado);
  assert.strictEqual(Q.dBR('2026-12-22'), '22/12');
});

test('Valores gravados em texto não viram NaN (assinaturas, programados, salário da Virada) e o importador lê número brasileiro', () => {
  const A = require('../src/auto.js');
  const D = { assinaturasConfig: [{ nome: 'Spotify', vig: '2026-01', valor: '39,90' }] };
  assert.strictEqual(A.valorAssinatura(D, 'Spotify', '2026-12'), 39.9);
  assert.match(src('auto.js'), /return r\(numero\(it\.valor\) \* Math\.pow\(1 \+ \(\+it\.reajuste \|\| 0\)/);
  assert.match(src('virada.js'), /const rsTxt = \(v\) => 'R\$ ' \+ milhar\(typeof v === 'number' \? v : \(Number\(String\(v\)\.replace\(',', '\.'\)\) \|\| 0\)\);/);
  // importador: célula de texto
  const s = src('importer.js'), num = new Function(funcao(s, 'num') + '; return num;')();
  assert.strictEqual(num('1.234,56'), 1234.56);
  assert.strictEqual(num('R$ 50,00'), 50);
  assert.strictEqual(num('12,5'), 12.5);
  assert.strictEqual(num('1.5'), 1.5);
  assert.strictEqual(num('-1.234,56'), -1234.56);
  assert.strictEqual(num(42), 42);
  assert.strictEqual(num('abc'), 0);
});

test('Microinterações: a tela parada atrás da folha não anima de novo, e ouvintes e animações não sobram depois de redesenhar', () => {
  const m = src('micro_app.js');
  const liga = funcao(m, 'liga');
  assert.match(liga, /const fo = raiz\.querySelector && raiz\.querySelector\(':scope > \.folha'\);\n    if \(fo && raiz\.querySelector\(':scope > \.folha-base'\)\) raiz = fo;/);
  assert.ok(liga.indexOf('raiz = fo') < liga.indexOf("$$('[data-mi=\"ob\"]', raiz)"), 'antes de ligar qualquer coisa');
  // programados: um ouvinte por grade que ainda está na tela
  const pj = funcao(m, 'programadosOnda');
  assert.match(pj, /foraPj = foraPj\.filter\(\(\[g, f\]\) => \{ if \(g\.isConnected\) return true; document\.removeEventListener\('pointerdown', f\); return false; \}\);/);
  // folha do dia: o Esc sai junto com a folha
  assert.match(funcao(m, 'folhaDia'), /const tira = \(\) => \{ clearInterval\(vigia\); document\.removeEventListener\('keydown', esc\);/);
  // bolinhas: a animação para e o ResizeObserver desliga quando o desenho some
  const bl = funcao(m, 'bolinhasFaixas');
  assert.match(bl, /const quadro = \(dt\) => \{ if \(!cv\.isConnected\) \{ rodando = false; return true; \}/);
  assert.match(bl, /if \(!cv\.isConnected\) \{ ro\.disconnect\(\); return; \}/);
});

test('render: um redesenho que deu erro no meio não deixa a altura da página presa nas outras telas', () => {
  const a = src('app.js'), ini = a.indexOf('  function render() {'), r = a.slice(ini, a.indexOf('\n  function renderSync()', ini));
  const limpa = r.indexOf("if (root) root.style.removeProperty('min-height');"), prende = r.indexOf("if (travar) root.style.minHeight = root.offsetHeight + 'px';");
  assert.ok(limpa > 0 && limpa < prende, 'solta a altura de antes logo no começo');
  assert.match(r, /seguro\(\(\) => \{ desenharRitmo\(\); Explorar\.depois\(ctxVirada\(\)\); \}, null\);/);
});
