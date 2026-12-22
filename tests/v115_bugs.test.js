// v1.15 · terceira rodada de caça a bugs: sincronização (compras iguais nos dois aparelhos, ordem das chaves da nuvem,
// renumeração de programados e acertos, registro criado sozinho nos dois lados), lançamentos (cobrança de assinatura
// que já saiu, busca sem acento, filtro Escolha, número do acerto, parcelas de centavos), aporte (ativo do exterior
// tirado da carteira, segundo aporte no mesmo dia, remessa repetida apagada, nota de ativo novo) e caixinhas (desmarcar
// mês passado, meta depois de 60 meses, parte da Alice depois do resgate). Dados inventados (tests/previa_inventados.json).
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const S = (f) => require(path.join(__dirname, '..', 'src', f));
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const clone = (x) => JSON.parse(JSON.stringify(x));
const previa = () => JSON.parse(fs.readFileSync(path.join(__dirname, 'previa_inventados.json'), 'utf8'));
const J = S('juntar.js'), Sincro = S('sincro.js'), Au = S('auto.js'), Ac = S('acertos.js'), C = S('cartoes.js');
const Ap = S('aporte.js'), Ca = S('carteira.js'), Motor = S('engine.js'), Cx = S('caixinhas.js'), NG = S('novogasto.js');

// ---------- sincronização ----------
test('duas compras iguais de verdade, uma em cada aparelho, continuam duas depois de juntar', () => {
  const base = { gastos: [{ data: '2026-12-01', desc: 'Mercado', valor: 100, precisava: 'Sim', forma: 'PIX', obs: '', idCartao: '' }], ganhos: [], renda: [] };
  J.garantirIds(base);
  const loc = clone(base), rem = clone(base), cafe = { data: '2026-12-22', desc: 'Café', valor: 6.5, precisava: 'Não', forma: 'PIX', obs: '', idCartao: '' };
  loc.gastos.push(clone(cafe)); J.garantirIds(loc, true);
  rem.gastos.push(clone(cafe)); J.garantirIds(rem, true);
  assert.notEqual(loc.gastos[1].uid, rem.gastos[1].uid, 'lançado agora: uid sorteado');
  const j = J.juntar(base, loc, rem);
  assert.equal(j.ok, true);
  assert.equal(j.dados.gastos.filter((g) => g.desc === 'Café').length, 2);
  // sem o sorteio (registro antigo, ou criado sozinho), o uid continua saindo do conteúdo: o mesmo nos dois aparelhos
  const a = { gastos: [clone(cafe)] }, b = { gastos: [clone(cafe)] }; J.garantirIds(a); J.garantirIds(b);
  assert.equal(a.gastos[0].uid, b.gastos[0].uid);
  // o app sorteia só nas ações da pessoa, depois da migração deste navegador
  const app = ler('app.js');
  assert.match(app, /garantirUids\(true\);\s+\/\/ v1\.15/);
  assert.match(app, /Juntar\.garantirIds\(E\.dados, !!\(novos && ja\)\)/);
  assert.match(app, /E\.dados = d; garantirUids\(\); mudou\(\);/, 'backup restaurado: uid pelo conteúdo');
});

test('editar um lançamento depois de baixar da nuvem: as chaves em outra ordem não viram "mudou ou sumiu"', () => {
  const jsonb = (x) => Array.isArray(x) ? x.map(jsonb) : x && typeof x === 'object' ? Object.keys(x).sort((p, q) => p.length - q.length || (p < q ? -1 : 1)).reduce((o, k) => (o[k] = jsonb(x[k]), o), {}) : x;
  const d = { gastos: [{ data: '2026-12-22', desc: 'Farmácia', valor: 30, precisava: 'Sim', forma: 'PIX', obs: '', idCartao: 'C000009' }] };
  J.garantirIds(d);
  const g = d.gastos[0], foto = JSON.stringify(g), nuvem = jsonb(clone(d)).gastos;
  assert.equal(Sincro.acharRegistro(nuvem, g, foto, 0), 0, 'pelo uid');
  const sem = nuvem.map((x) => { const c = Object.assign({}, x); delete c.uid; return c; }), g2 = Object.assign({}, g); delete g2.uid;
  assert.equal(Sincro.acharRegistro(sem, g2, JSON.stringify(g2), 0), 0, 'pelo ID do cartão');
  sem[0].idCartao = ''; g2.idCartao = '';
  assert.equal(Sincro.acharRegistro(sem, g2, JSON.stringify(g2), 0), 0, 'pelo conteúdo');
  nuvem[0].valor = 31;
  assert.equal(Sincro.acharRegistro(nuvem, g, foto, 0), -1, 'mudou de verdade: não grava');
});

test('programado renumerado na junção leva junto os meses mudados à mão', () => {
  const base = { gastos: [], ganhos: [], renda: [], planejados: { itens: [], meses: [] } };
  const loc = clone(base), rem = clone(base);
  Au.salvarItem(rem, { nome: 'IPVA', tipo: 'Anual', valor: 1200, ini: '2027-03' });
  Au.salvarItem(loc, { nome: 'Academia', tipo: 'Recorrente', valor: 100, cada: 1, ini: '2027-01' });
  Au.definirMes(loc, 1, '2027-03', 0);
  const j = J.juntar(base, loc, rem), it = (n) => j.dados.planejados.itens.find((x) => x.nome === n);
  assert.equal(it('Academia').id, 2);
  assert.equal(Au.valorMes(j.dados, it('Academia'), '2027-03').valor, 0);
  assert.equal(Au.valorMes(j.dados, it('IPVA'), '2027-03').valor, 1200);
});

test('acerto renumerado na junção não mexe nas entradas que vieram da nuvem', () => {
  const base = { gastos: [], ganhos: [], renda: [], acertos: [] };
  const loc = clone(base), rem = clone(base);
  Ac.novo(rem, Ac.RECEBER, '2026-12-10', 'Almoço', 'Ana', 50, 'Sim', '', '2026-12-10'); Ac.quitar(rem, rem.acertos[0], 80, '2026-12-11', '2026-12-11', true);
  Ac.novo(loc, Ac.RECEBER, '2026-12-12', 'Uber', 'Bia', 20, 'Sim', '', '2026-12-12'); Ac.quitar(loc, loc.acertos[0], 25, '2026-12-12', '2026-12-12', true);
  J.garantirIds(rem); J.garantirIds(loc);
  const j = J.juntar(base, loc, rem), id = (p) => j.dados.acertos.find((a) => a.pessoa === p).id;
  const L = (p) => Ac.ligados(j.dados, id(p));
  assert.equal(L('Ana').gastos.length + L('Ana').ganhos.length, 2, 'reembolso e valor a mais da Ana');
  assert.equal(L('Bia').gastos.length + L('Bia').ganhos.length, 2);
});

test('assinatura criada sozinha nos dois aparelhos: a edição de um lado vale, e o ID do cartão não vira pergunta', () => {
  const ass = { assinaturas: [{ nome: 'Academia', frequencia: 'Mensal', ativa: true, dia: 10, inicio: '' }], assinaturasConfig: [{ nome: 'Academia', valor: 99.9, vig: '2026-01' }] };
  const base = Object.assign({ gastos: [{ data: '2026-12-05', desc: 'Mercado', valor: 100, precisava: 'Sim', forma: 'PIX', obs: '', idCartao: '' }], ganhos: [], renda: [] }, clone(ass));
  Au.gerarAssinaturas(base, '2026-12-20'); J.garantirIds(base);
  const loc = clone(base), rem = clone(base);
  Au.gerarAssinaturas(rem, '2027-01-01'); J.garantirIds(rem);
  Au.gerarAssinaturas(loc, '2027-01-01'); J.garantirIds(loc);
  loc.gastos.find((g) => g.data.startsWith('2028-01')).obs = 'mudar de plano';
  const j = J.juntar(base, loc, rem);
  assert.equal(j.ok, true, String(j.conflitos));
  assert.equal(j.dados.gastos.find((g) => g.data.startsWith('2028-01')).obs, 'mudar de plano');
  // no cartão: compra offline deste lado + a assinatura nova dos dois lados, com ID diferente em cada um
  const b2 = Object.assign({ gastos: [{ data: '2026-12-05', desc: 'Mercado', valor: 100, precisava: 'Sim', forma: 'Cartão BTG', obs: '', idCartao: 'C000100' }], ganhos: [], renda: [] }, clone(ass));
  b2.assinaturas[0].nome = 'Spotify'; b2.assinaturasConfig[0].nome = 'Spotify';
  Au.gerarAssinaturas(b2, '2026-12-20'); C.atribuirIDs(b2); J.garantirIds(b2);
  const l2 = clone(b2), r2 = clone(b2);
  l2.gastos.push({ data: '2026-12-31', desc: 'Farmácia', valor: 30, precisava: 'Sim', forma: 'Cartão BTG', obs: '', idCartao: '' }); C.atribuirIDs(l2); J.garantirIds(l2, true);
  Au.gerarAssinaturas(l2, '2027-01-01'); J.garantirIds(l2); C.atribuirIDs(l2);
  Au.gerarAssinaturas(r2, '2027-01-01'); J.garantirIds(r2); C.atribuirIDs(r2);
  const j2 = J.juntar(b2, l2, r2);
  assert.equal(j2.ok, true, String(j2.conflitos));
  const ids = j2.dados.gastos.map((g) => g.idCartao).filter(Boolean);
  assert.equal(new Set(ids).size, ids.length, 'sem ID de cartão repetido');
});

// ---------- lançamentos ----------
test('assinatura: a cobrança que já saiu fica como a pessoa corrigiu, e trocar o dia não a move', () => {
  const hoje = '2026-12-22', d = { gastos: [] };
  Au.novaAssinatura(d, 'Spotify', 'Mensal', 21.9, '2026-10-15'); Au.atualizar(d, hoje);
  Au.editarAssinatura(d, 'Spotify', { valor: 23.9 }, hoje);
  const dez = () => d.gastos.find((x) => x.desc === 'Spotify' && x.data.startsWith('2026-12'));
  dez().valor = 23.9; Au.atualizar(d, hoje);
  assert.equal(dez().valor, 23.9, 'o reajuste que veio na fatura de dezembro fica');
  dez().data = '2026-12-16'; Au.atualizar(d, hoje);
  assert.equal(dez().data, '2026-12-16');
  Au.editarAssinatura(d, 'Spotify', { dia: 28 }, hoje); Au.atualizar(d, hoje);
  assert.equal(dez().data, '2026-12-16', 'a de dezembro já saiu');
  assert.ok(d.gastos.some((x) => x.desc === 'Spotify' && x.data === '2027-01-28'), 'as próximas vão para o dia 28');
  assert.equal(d.gastos.find((x) => x.desc === 'Spotify' && x.data.startsWith('2027-01')).valor, 23.9);
});

function telaExtrato(d, hoje, extra) {
  global.Motor = Motor; global.Virada = S('virada.js'); global.Paleta = S('graf.js').Paleta;
  const TE = S('tela_extrato.js'), res = Motor.calcular(d, hoje);
  const E = Object.assign({ dados: d, res, mes: hoje.slice(0, 7), hoje, busca: '', lista: 'gastos', filtro: 'tudo' }, extra);
  return TE.html({ E, esc: (s) => String(s == null ? '' : s), MESES: ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'] });
}
test('Extrato: a busca acha com ou sem acento', () => {
  const d = previa(), n = (b) => (telaExtrato(d, '2026-12-22', { busca: b }).match(/data-gasto=/g) || []).length;
  assert.ok(n('combustível') > 0);
  assert.equal(n('combustivel'), n('combustível'));
  assert.equal(n('FARMACIA'), n('farmácia'));
});

test('Extrato: o filtro Escolha não traz assinatura, investimento nem caixinha', () => {
  const hoje = '2026-12-22', d = { gastos: [], renda: [], acertos: [], caixinhas: [], ganhos: [] };
  NG.gravar(d, { tipo: NG.T.VISTA, data: '2026-12-20', desc: 'Mercado', valor: '100,00', prec: 'Sim', forma: 'PIX' }, hoje, {});
  NG.gravar(d, { tipo: NG.T.VISTA, data: '2026-12-20', desc: 'Cinema', valor: '40,00', prec: 'Não', forma: 'PIX' }, hoje, {});
  NG.gravar(d, { tipo: NG.T.VISTA, data: '2026-12-20', desc: 'Tesouro Selic', valor: '500,00', prec: 'Inv', forma: 'PIX' }, hoje, {});
  Au.novaAssinatura(d, 'Netflix', 'Mensal', 55.9, '2026-12-10'); Au.gerarAssinaturas(d, hoje);
  const nomes = (f) => [...telaExtrato(d, hoje, { fPrec: f }).matchAll(/class="ex-nome">([^<]*)</g)].map((m) => m[1]);
  assert.deepEqual(nomes('nao'), ['Cinema']);
  assert.deepEqual(nomes('sim'), ['Mercado']);
});

test('acerto novo não reaproveita o número de um apagado que deixou lançamentos', () => {
  const hoje = '2026-12-22', d = { gastos: [{ data: '2026-12-01', desc: 'Jantar', valor: 200, precisava: 'Não', forma: 'PIX', obs: '', idCartao: '' }], ganhos: [], acertos: [] };
  Ac.novo(d, Ac.RECEBER, '2026-12-01', 'Jantar', 'Ana', 100, 'Não', '', hoje); Ac.quitar(d, d.acertos[0], 100, '2026-12-05', hoje, true);
  Ac.excluir(d, 1, false);
  Ac.novo(d, Ac.RECEBER, '2026-12-10', 'Uber', 'Bia', 30, 'Sim', '', hoje); Ac.quitar(d, d.acertos[0], 30, '2026-12-12', hoje, true);
  assert.equal(d.acertos[0].id, 2);
  Ac.excluir(d, 2, true);
  assert.ok(d.gastos.some((g) => /\(acerto 1\)/.test(g.obs)), 'o reembolso da Ana ficou');
});

test('parcelado: cada parcela precisa de pelo menos 1 centavo', () => {
  const d = { gastos: [], renda: [], acertos: [], caixinhas: [], ganhos: [] };
  const r = NG.gravar(d, { tipo: NG.T.PARC, data: '2026-12-20', desc: 'Chiclete', valor: '0,10', prec: 'Não', forma: 'Cartão BTG', parcelas: 12 }, '2026-12-22', {});
  assert.ok(r && r.erro && /pequeno demais/.test(r.erro), JSON.stringify(r));
  assert.equal(d.gastos.length, 0);
  const ok = NG.gravar(d, { tipo: NG.T.PARC, data: '2026-12-20', desc: 'Fone', valor: '0,12', prec: 'Não', forma: 'Cartão BTG', parcelas: 12 }, '2026-12-22', {});
  assert.ok(!ok.erro); assert.ok(d.gastos.every((g) => g.valor > 0));
});

test('editar renda e gasto: % sem ruído de vírgula e a parcela antecipada continua sabendo o de antes', () => {
  const app = ler('app.js');
  assert.match(app, /String\(Math\.round\(\(r\.pctInvestir > 1 \? r\.pctInvestir : r\.pctInvestir \* 100\) \* 1e6\) \/ 1e6\)/);
  assert.equal(String(Math.round(0.29 * 100 * 1e6) / 1e6), '29');
  assert.match(app, /if \(g\.antOrig\) item\.antOrig = g\.antOrig;/);
});

// ---------- aporte ----------
const P0 = { aporte: 3000, minimo: 1, rendBR: 0, rendUS: 0, minRem: 500, minBTC: 200, folga: 0 };
function comVOO() {
  const d = previa(); d.carteira.ativos.forEach((a) => { a.nota = 1; });
  d.carteira.ativos.push({ ticker: 'VOO', classe: 'Exterior', qtd: 2, valor: 1000, nota: 1 });
  d.carteira.ativos.find((a) => a.ticker === 'IVVB11').valor = 1000;
  return d;
}
test('vender e tirar da carteira um ativo do exterior não faz a compra dele virar saída da conta', () => {
  const d = comVOO(), hoje = '2026-12-05';
  Ap.guardarPlano(d, Ap.calcular(d, P0), P0, hoje);
  Ap.registrarTransferencia(d, Ap.transferirPorCorretora(d).br.falta, hoje, 'br');
  Ap.registrarRemessa(d, d.carteiraPlano.extEnviar, d.carteiraPlano.extEnviar * 0.98 / 5.4, hoje);
  d.carteiraPlano.linhas.slice().forEach((l) => Ap.aportar(d, l.ticker, l.qtd || 0, l.aporte, hoje));
  Ap.sincronizarGastos(d); d.carteiraPlano = null;
  const lin = () => d.gastos.filter((g) => g.desc === Ap.DESC_APORTES && g.data.startsWith('2026-12')).reduce((t, g) => t + g.valor, 0);
  const antes = lin();
  Ca.registrarVenda(d, { ticker: 'VOO', data: '2026-12-20', qtd: d.carteira.ativos.find((a) => a.ticker === 'VOO').qtd, valor: 1500 }, '2026-12-20');
  Ca.removerAtivo(d, 'VOO'); Ap.sincronizarGastos(d);
  assert.equal(lin(), antes);
  // compra antiga, sem o campo exterior: vale o ticker e a classe dela
  d.carteiraCompras.forEach((c) => { delete c.exterior; }); Ap.sincronizarGastos(d);
  assert.equal(lin(), antes);
});

test('segundo aporte no mesmo dia ganha nome próprio e não herda a transferência do primeiro', () => {
  const d = previa(), hoje = '2026-12-22', p = { ...P0, aporte: 1000 };
  d.carteira.ativos.forEach((a) => { a.nota = 1; });
  Ap.guardarPlano(d, Ap.calcular(d, p), p, hoje);
  Ap.registrarTransferencia(d, Ap.transferirPorCorretora(d).br.falta, hoje, 'br');
  d.carteiraPlano.linhas.slice().forEach((l) => Ap.aportar(d, l.ticker, l.qtd || 0, l.aporte, hoje));
  Ap.sincronizarGastos(d); d.carteiraPlano = null;
  const p2 = { ...P0, aporte: 500 };
  const nome = Ap.guardarPlano(d, Ap.calcular(d, p2), p2, hoje);
  assert.equal(nome, 'Aporte 2026-12-22 (2)');
  assert.equal(Ap.transferirPorCorretora(d).br.feito, 0);
  assert.ok(Ap.transferirPorCorretora(d).br.falta > 0);
  assert.equal(d.carteiraRendimentos.find((r) => r.aporte === 'Aporte 2026-12-22').aporteValor, 1000, 'o primeiro continua lá');
  // recalcular o segundo no mesmo dia mantém o nome dele
  assert.equal(Ap.guardarPlano(d, Ap.calcular(d, p2), p2, hoje), 'Aporte 2026-12-22 (2)');
});

test('remessa repetida e apagada: as compras do exterior voltam ao valor da remessa que ficou', () => {
  const d = comVOO(), hoje = '2026-12-22';
  Ap.guardarPlano(d, Ap.calcular(d, P0), P0, hoje);
  const voo = () => d.carteiraPlano.linhas.find((l) => l.ticker === 'VOO').aporte, plano = voo();
  const env = d.carteiraPlano.extEnviar, rec = +(env * 0.98 / 5.4).toFixed(2);
  Ap.registrarRemessa(d, env, rec, hoje); const uma = voo();
  Ap.registrarRemessa(d, env, rec, hoje); assert.ok(voo() > uma * 1.9, 'duas remessas: o dobro');
  Ap.apagarRemessa(d, d.carteiraRemessas.length - 1);
  assert.equal(voo(), uma);
  Ap.apagarRemessa(d, d.carteiraRemessas.findIndex((r) => r.aporte === d.carteiraPlano.nome));
  assert.equal(voo(), plano, 'sem remessa: o valor do plano');
});

test('ativo novo numa classe sem questionário entra no Calcular; compra com quantidade negativa é recusada', () => {
  const d = previa(); d.carteira.ativos.forEach((a) => { a.nota = 1; });
  Ca.definirMeta(d, 'Cripto', 0.05);
  assert.equal(Ca.novoAtivo(d, { classe: 'Cripto', ticker: 'BTC', qtd: 0.01, valor: 50 }), '');
  assert.equal(d.carteira.ativos.find((a) => a.ticker === 'BTC').nota, 1);
  const r = Ap.calcular(d, P0);
  assert.ok(!(r.semAtivo || []).includes('cripto'), JSON.stringify(r.semAtivo));
  assert.match(Ca.registrarCompra(d, { ticker: 'BTC', data: '2026-12-22', qtd: -5, valor: 10 }, '2026-12-22'), /Quantidade inválida/);
});

// ---------- caixinhas ----------
const caixas = (d, hoje) => { const res = Motor.calcular(d, hoje), Sx = Cx.carregar(d, res.renda, hoje); return { S: Sx, it: Sx.itens[0] }; };
test('desmarcar o depósito de um mês que passou desfaz de verdade', () => {
  const d = previa(), hoje = '2026-12-22';
  d.gastos = d.gastos.filter((g) => !(g.desc === 'Caixinha: Viagem' && g.data === '2026-11-06'));
  d.caixinhasPct = [{ nome: 'Viagem', mes: '2026-06', pct: 0.05 }];
  let { S: Sx, it } = caixas(d, hoje);
  assert.equal(Cx.adiantarMeu(Sx, it, '2026-11', 300, hoje), '');
  ({ S: Sx, it } = caixas(d, hoje)); assert.equal(Sx.meuLancado(it, '2026-11'), 300);
  assert.equal(Cx.adiantarMeu(Sx, it, '2026-11', 300, ''), '');
  ({ S: Sx, it } = caixas(d, hoje)); assert.equal(Sx.meuLancado(it, '2026-11'), 0);
  // depósito de mês passado que veio da planilha: não some com um toque, e a mensagem diz o que fazer
  ({ S: Sx, it } = caixas(d, hoje));
  const m = Cx.adiantarMeu(Sx, it, '2026-10', 300, '');
  assert.match(m, /Extrato/);
  ({ S: Sx, it } = caixas(d, hoje)); assert.equal(Sx.meuLancado(it, '2026-10'), 300);
});

test('meta com prazo depois de 60 meses: a conta vai até o mês do prazo', () => {
  const d = previa(), hoje = '2026-12-22';
  d.caixinhas[0].meta = 22000; d.caixinhas[0].metaAte = '2033-01'; d.caixinhasPct = [{ nome: 'Viagem', mes: '2026-12', pct: 0.05 }];
  const { S: Sx, it } = caixas(d, hoje), a = Sx.analiseMeta(it);
  assert.equal(a.estado, 1, a.linha1);       // sem prazo, chega em jul/32: com prazo jan/33, está no ritmo
  d.caixinhas[0].meta = 1e6; d.caixinhas[0].metaAte = '2035-01';
  const b = caixas(d, hoje), x = b.S.analiseMeta(b.it);
  const por = +/\+R\$ ([\d.]+)\/mês/.exec(x.linha2)[1].replace(/\./g, '');
  assert.ok(por < 12000, x.linha2);          // dividido pelos 97 meses até o prazo, não pelos 60 da série
});

test('caixinha com a Alice: depois de um resgate grande, a parte dela não passa do total', () => {
  const d = previa(), hoje = '2026-12-22', Cj = S('conjunta.js');
  d.caixinhasDela = [{ caixinha: 'Viagem', mes: '2026-10', valor: 1000, obs: '', depositado: '2026-10-10' }];
  Object.assign(d.caixinhas[0], { delaModo: 'R$ fixo', delaValor: 0, delaDesde: '2026-10' });
  d.gastos.push({ data: '2026-12-15', desc: 'Resgate: Viagem', valor: -2500, precisava: '—', forma: 'Reserva', obs: '', idCartao: '' });
  const { S: Sx, it } = caixas(d, hoje), r = Cj.resumo(Sx)[0];
  assert.ok(it.hojeDela <= it.hoje + 0.005);
  assert.ok(r.eu >= 0, JSON.stringify(r));
  assert.ok(it.serieDela.every((v, k) => v <= it.serie[k] + 0.005));
  assert.ok(r.ela < 600, 'não fica com tudo');
});

// ---------- os 3 pontos que tinham ficado de fora ----------
test('assinaturas entram no cartão configurado: o escolhido, o BTG se existir, senão o primeiro', () => {
  const d = previa(); C.atribuirIDs(d);                 // cartões: só Azul
  assert.equal(C.cartaoAssinatura(d), 'Azul');
  const S = C.carregar(d, '2026-12-22');
  assert.ok(!S.cartoes.some((x) => /btg/i.test(x)), 'sem aba BTG fantasma: ' + S.cartoes);
  assert.ok(S.compras.some((x) => x.card === 'Azul' && /assinatura/.test(x.tag)));
  d.cartoesCfg.cartoes = ['Azul', 'BTG']; assert.equal(C.cartaoAssinatura(d), 'BTG', 'com BTG: como na planilha');
  d.cartoesCfg.assinatura = 'Azul'; assert.equal(C.cartaoAssinatura(d), 'Azul', 'o escolhido');
  assert.equal(C.config(d).assinatura, 'Azul', 'a escolha não se perde ao gravar a configuração');
  d.cartoesCfg.cartoes = ['BTG']; assert.equal(C.cartaoAssinatura(d), 'BTG', 'escolhido removido: volta à regra');
  assert.equal(C.cartaoAssinatura({}), 'BTG', 'sem configuração: BTG, como antes');
  assert.match(ler('app.js'), /data-ctcfg="ass:\$\{esc\(n\)\}"/);
});

test('caixinha com a Alice: o resgate sai das duas partes na proporção de cada uma', () => {
  const d = previa(), hoje = '2026-12-22', Cj = S('conjunta.js');
  d.caixinhasDela = [{ caixinha: 'Viagem', mes: '2026-10', valor: 1000, obs: '', depositado: '2026-10-10' }];
  Object.assign(d.caixinhas[0], { delaModo: 'R$ fixo', delaValor: 0, delaDesde: '2026-10' });
  const antes = caixas(d, hoje).it, fr = antes.hojeDela / antes.hoje;
  d.gastos.push({ data: '2026-12-15', desc: 'Resgate: Viagem', valor: -2500, precisava: '—', forma: 'Reserva', obs: '', idCartao: '' });
  const { S: Sx, it } = caixas(d, hoje), r = Cj.resumo(Sx)[0];
  assert.ok(Math.abs(it.hojeDela - it.hoje * fr) < 1, it.hojeDela + ' ≈ ' + (it.hoje * fr));
  assert.ok(r.eu > 0 && r.ela > 0, JSON.stringify(r));
});

test('assinatura nova com a 1ª cobrança no passado lança os meses que já passaram, se a pessoa quiser', () => {
  const hoje = '2026-12-22', d = { gastos: [{ data: '2026-10-08', desc: 'Netflix', valor: 55.9, precisava: 'Não', forma: 'Cartão BTG', obs: '', idCartao: '' }] };
  const r = Au.novaAssinatura(d, 'Netflix', 'Mensal', 55.9, '2026-09-08', hoje);
  assert.equal(r.ok, true); assert.equal(r.passadas, 2, 'set e nov (out já tinha)');
  Au.atualizar(d, hoje);
  const meses = d.gastos.filter((g) => g.desc === 'Netflix').map((g) => g.data.slice(0, 7));
  ['2026-09', '2026-10', '2026-11', '2026-12', '2027-01'].forEach((m) => assert.equal(meses.filter((x) => x === m).length, 1, m));
  const sem = { gastos: [] }; Au.novaAssinatura(sem, 'Spotify', 'Mensal', 21.9, '2026-09-15'); Au.atualizar(sem, hoje);
  assert.ok(!sem.gastos.some((g) => g.data < '2026-12'), 'sem pedir: só do mês atual em diante, como antes');
  const tri = { gastos: [] }; Au.novaAssinatura(tri, 'Seguro', 'Trimestral', 90, '2026-03-31', hoje);
  assert.deepEqual(tri.gastos.map((g) => g.data), ['2026-03-31', '2026-06-30', '2026-09-30']);
  assert.match(ler('app.js'), /Lançar as cobranças desde/);
});
