// v1.18 · sexta busca: contas, junção de aparelhos, telas de uso e visual (dados inventados)
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const m = (f) => require('../src/' + f + '.js');
const Motor = m('engine'), N = m('novogasto'), C = m('cartoes'), A = m('auto'), J = m('juntar'), Cx = m('caixinhas'), R = m('rendas'), Ca = m('carteira'), G = m('grupos'), PA = m('planejados_ano'), Pe = m('pendencias'), Pt = m('patrimonio');
const H = '2026-12-22', cl = (x) => JSON.parse(JSON.stringify(x));

function dados() {
  const d = { versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [], entradas: { ajuste: {}, pago: {} },
    cartoes: { pagamentos: [], alocacoes: [], conferencias: [] }, cartoesCfg: [{ nome: 'Azul', ativo: true }], renda: [], cxOpcoes: {}, assinaturas: [],
    caixinhas: [{ nome: 'Viagem', criada: '2026-09', ativa: true, saldoApp: 500, saldoEm: '2026-12-01', tipo: 'Reserva' }],
    caixinhasPct: [{ nome: 'Viagem', mes: '2026-09', pct: 0.08 }], caixinhasSaldo: [], caixinhasSaidas: [], caixinhasDela: [], gastos: [] };
  ['2026-09', '2026-10', '2026-11', '2026-12', '2027-01'].forEach((k) => d.renda.push({ data: k + '-05', desc: 'Salário', valor: 5400, situacao: k <= '2026-12' ? 'Real' : 'Previsto', pctInvestir: 0.2 }));
  ['2026-09', '2026-10', '2026-11', '2026-12'].forEach((k) => { for (let i = 1; i <= 20; i++) d.gastos.push({ data: k + '-' + String(i).padStart(2, '0'), desc: 'Mercado', valor: 50 + i, precisava: 'Sim', forma: 'PIX', obs: '', idCartao: '' }); });
  return d;
}
const gasto = (d, desc, valor, forma, data) => { const g = { data: data || H, desc, valor, precisava: 'Sim', forma: forma || 'PIX', obs: '', idCartao: '' }; d.gastos.push(g); return g; };
// dois aparelhos partem da mesma cópia, cada um muda a sua, e a junção recebe as três
function dois(f, g, prep) {
  const b = dados(); if (prep) prep(b); J.garantirIds(b, true);
  const x = cl(b), y = cl(b); f(x); g(y); J.garantirIds(x, true); J.garantirIds(y, true);
  return J.juntar(b, x, y);
}

test('compra nova não nasce paga com o número de uma compra paga e apagada', () => {
  const d = dados(), a = gasto(d, 'Tênis', 300, 'Cartão Azul'); C.atribuirIDs(d);
  assert.ok(a.idCartao); C.pagar(C.carregar(d, H), 'Azul', 300, [a.idCartao]);
  d.gastos.splice(d.gastos.indexOf(a), 1);
  const n = gasto(d, 'Jantar', 80, 'Cartão Azul'); C.atribuirIDs(d);
  assert.notEqual(n.idCartao, a.idCartao);
  const s = C.carregar(d, H), x = s.compras.find((q) => q.id === n.idCartao || q.desc === 'Jantar');
  assert.ok(x && !C.quitada(x));
});

test('programado novo não herda o número de um apagado que ainda aparece nos gastos ou nos meses', () => {
  const d = dados(); d.planejados = { itens: [{ id: 1, nome: 'A' }], meses: [{ id: 4, mes: '2026-11', valor: 10 }] };
  const novo = (nome) => { const r = A.salvarItem(d, { nome, tipo: 'Recorrente', valor: 10, cada: 1, ini: '2027-01', lancar: '' }); assert.ok(r.ok, r.erro); return d.planejados.itens.find((x) => x.nome === nome).id; };
  assert.equal(novo('B'), 5);
  d.gastos.push({ data: H, desc: 'Dentista', valor: 1, obs: 'planejado: 9', forma: 'PIX' });
  assert.equal(novo('C'), 10);
});

test('gastos novos nos dois aparelhos se juntam sem pedir para escolher um dos lados', () => {
  const r = dois((x) => { gasto(x, 'Mercado A', 10); x.ultimoLanc = { desc: 'Mercado A' }; }, (y) => { gasto(y, 'Padaria B', 20); y.ultimoLanc = { desc: 'Padaria B' }; }, (b) => { b.ultimoLanc = { desc: 'x' }; });
  assert.ok(r.ok, String(r.conflitos)); const n = r.dados.gastos.map((g) => g.desc);
  assert.ok(n.includes('Mercado A') && n.includes('Padaria B'));
});

test('o depósito do mês marcado nos dois aparelhos entra uma vez só', () => {
  const dep = (d) => d.gastos.push({ data: H, desc: 'Caixinha: Viagem', valor: 432, precisava: 'Sim', forma: 'Reserva', obs: '', idCartao: '', mes: '2026-12' });
  const r = dois(dep, dep); assert.ok(r.ok, String(r.conflitos));
  assert.equal(r.dados.gastos.filter((g) => g.desc === 'Caixinha: Viagem').length, 1);
});

test('dois itens novos do Quadro, um em cada aparelho, ficam com números diferentes', () => {
  const q = (t) => (d) => { d.quadro.seq++; d.quadro.itens.push({ id: d.quadro.seq, t, tipo: 'bug', st: 'fazer', criado: H + t }); };
  const r = dois(q('aa'), q('bb'), (b) => { b.quadro = { seq: 3, itens: [{ id: 3, t: 'velho', tipo: 'bug', st: 'fazer', criado: H }] }; });
  assert.ok(r.ok, String(r.conflitos)); const ids = r.dados.quadro.itens.map((x) => x.id);
  assert.equal(new Set(ids).size, 3); assert.ok(r.dados.quadro.seq >= Math.max(...ids));
});

test('datas impossíveis ou digitadas errado (ano 0026, 2206) são recusadas em vez de sumir da lista', () => {
  assert.ok(Motor.dataValida('2026-12-22')); ['0026-12-22', '2206-12-22', '22/12/2026', ''].forEach((x) => assert.ok(!Motor.dataValida(x), x));
  const d = dados(), n = d.gastos.length;
  assert.ok(!N.gravar(d, { tipo: 'À vista', data: '0026-12-22', desc: 'X', valor: '10', prec: 'Sim', forma: 'PIX' }, H).ok);
  assert.equal(d.gastos.length, n);
});

test('parcelar um valor pequeno nunca cria parcela zerada ou negativa', () => {
  [['0,66', '12'], ['0,18', '12'], ['2,00', '48']].forEach(([v, p]) => {
    const d = dados(), r = N.gravar(d, { tipo: 'Parcelado no cartão', data: H, desc: 'Zz', valor: v, prec: 'Não', forma: 'Cartão Azul', parcelas: p }, H);
    if (r.ok) assert.ok(d.gastos.filter((g) => /^Zz/.test(g.desc)).every((g) => g.valor >= 0.01), v + ' em ' + p);
  });
});

test('renda de hoje ou de antes salva por cima de uma prevista passa a contar como recebida', () => {
  const d = dados(), i = d.renda.findIndex((r) => r.data === '2027-01-05');
  const r = R.gravar(d, { tipo: 'Salário', desc: 'Salário', valor: '5.500', data: H, pct: '20' }, H, i); assert.ok(!r.erro, r.erro);
  const x = d.renda.find((q) => q.data === H); assert.equal(x.situacao, 'Real'); assert.equal(x.valor, 5500);
  assert.ok(R.gravar(d, { tipo: 'Salário', desc: 'S', valor: '10', data: '0026-12-05', pct: '' }, H).erro);
});

test('copiar o ano dos programados não apaga um mês do destino já ajustado à mão', () => {
  const d = dados(); d.planejados = { itens: [{ id: 1, nome: 'IPVA', tipo: 'Recorrente', valor: 100, cada: 1, ini: '2026-01', fim: '', ativo: true, reajuste: 0 }], meses: [] };
  A.definirMes(d, 1, '2026-03', 150); A.definirMes(d, 1, '2027-03', 999);
  PA.copiarAno(d, 2026, 2027, 0);
  assert.equal(A.valorMes(d, d.planejados.itens[0], '2027-03').valor, 999);
});

test('renomear uma caixinha leva junto os programados pagos por ela', () => {
  const d = dados(); d.planejados = { itens: [{ id: 1, nome: 'Passagem', caixinha: 'Viagem', tipo: 'Provisão', valor: 10, ativo: true }], meses: [] };
  const S = Cx.carregar(d, Motor.calcular(d, H).renda, H), it = S.itens.find((x) => x.nome === 'Viagem');
  Cx.renomear(S, it, 'Férias'); assert.equal(d.planejados.itens[0].caixinha, 'Férias');
});

test('a observação de outra linha não some ao trocar o grupo manual', () => {
  const d = { gastos: [{ desc: 'X', obs: 'grupo: Casa\nnota fiscal na gaveta' }] };
  G.voltarARegra(d, [0]); assert.match(d.gastos[0].obs, /nota fiscal na gaveta/); assert.doesNotMatch(d.gastos[0].obs, /Casa/);
});

test('forma "Débito" cadastrada no app não vira pendência de forma desconhecida', () => {
  assert.match(src('pendencias.js'), /\^d\[ée\]bito\\b/i); assert.ok(Pe);
});

test('compra na carteira: ativo com preço pede a quantidade e não aceita data futura', () => {
  const d = dados(); d.carteira = { ativos: [{ classe: 'Ações', ticker: 'WEGE3', qtd: 10, valor: 520, preco: 52 }], classes: [{ classe: 'Ações', meta: 1 }] };
  assert.match(Ca.registrarCompra(d, { ticker: 'WEGE3', data: H, qtd: 0, valor: 100 }, H), /quantidade/);
  assert.match(Ca.registrarCompra(d, { ticker: 'WEGE3', data: '2027-12-22', qtd: 1, valor: 52 }, H), /depois de hoje/);
  assert.equal(d.carteira.ativos[0].qtd, 10);
  assert.equal(Ca.registrarCompra(d, { ticker: 'WEGE3', data: H, qtd: 1, valor: 52 }, H), '');
});

test('quantidade de cripto sai inteira na planilha exportada', () => { assert.match(src('exportar.js'), /toFixed\(8\)/); });

test('"Esqueci o PIN" apaga de verdade os dados do aparelho, só com a nuvem em dia', () => {
  const s = src('bloqueio.js'); assert.match(s, /CHAVES = \['financas\.dados\.v1'/); assert.match(s, /CHAVES\.forEach\(\(k\) => localStorage\.removeItem\(k\)\)/); assert.match(s, /ctx\.nuvem/);
});

test('patrimônio: o gráfico usa a largura que recebe, com 11 px de letra', () => {
  const s = [{ mes: '2026-10', v: 1 }, { mes: '2026-11', v: 2 }, { mes: '2026-12', v: 3 }];
  assert.match(Pt.svg(s, String, String, 1000), /viewBox="0 0 1000 /); assert.match(Pt.svg(s, String, String), /viewBox="0 0 320 /);
});

test('Custo de vida: valor e porcentagem do Básico saem da mesma conta', () => {
  const T = require('../src/tela_cv.js'), E = { dados: { assinaturas: [], caixinhas: [] }, res: { custoVida: () => ({ minimo: 2000, basico: 1700, vida: 2800, meses: 3, mesesTxt: 'set a nov' }) } };
  const h = T.tela({ E, esc: String }); assert.match(h, /<small>Básico<\/small><b>R\$ 2\.000<\/b><em>71%/);
});

test('nenhum texto da tela usa "(s)", "(ões)" ou "(es)" no lugar do plural', () => {
  const ruim = [];
  fs.readdirSync(path.join(__dirname, '..', 'src')).filter((f) => /\.js$/.test(f)).forEach((f) => src(f).split('\n').forEach((l, i) => {
    if (/[a-zà-ú]\((s|es|ões|is|ns)\)( |'|"|\.|,|:|<|\/)/.test(l.replace(/\b[\w.]+\((s|es)\)/g, (x) => (/^(gasto|resgate|ativo|pagamento|assinatura|caixinha|lançamento|depósito|compra|item|mês|foto|novo|aberto|descrição|parcela)/.test(x) ? x : ''))) && !/=> |function /.test(l.slice(0, 0))) ruim.push(f + ':' + (i + 1));
  }));
  assert.deepEqual(ruim, []);
});

test('visual: regras gerais não vazam para peças de outras telas', () => {
  const css = src('style.css');
  assert.doesNotMatch(css, /^svg text \{ fill: var\(--sub\)/m, 'a cor escrita no gráfico vale');
  assert.match(css, /\.pm-grade button\.vazio::before, \.pj-c\.vazio::before \{ content: none; \}/);
  assert.match(css, /\.folha \.pq-grade \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  assert.match(css, /html\[data-grupo=escuro\] \.campo-am \{/);
  assert.match(css, /\.ap-pills em\.ruim \{ color: var\(--sobre-ruim, #fff\) !important; \}/);
});

test('gráficos: a área da Liberdade segue a linha e a caixinha não junta os dois últimos meses do eixo', () => {
  assert.match(src('tela_liberdade.js'), /d="\$\{G\.suave\(pts\)\}L\$\{X\(n\)/);
  assert.match(src('tela_caixinhas.js'), /X\(n - 1\) - X\(k\) > 44/);
});

test('Fluxo tem o seletor de mês e a bolinha conta as compras de verdade, não a amostra', () => {
  assert.match(src('app.js'), /comMes = .*E\.aba === 'fluxo'/); assert.match(src('tela_estrat.js'), /nf: cs\.reduce/); assert.match(src('micro_app.js'), /J\.ng : J\.nf/);
});
