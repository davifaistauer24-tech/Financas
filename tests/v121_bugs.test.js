// v1.21 · sétima busca: Na conta na virada do mês e com datas futuras, preço de assinatura, datas digitadas errado e telas (dados inventados)
const test = require('node:test'), assert = require('node:assert');
const m = (f) => require('../src/' + f + '.js');
const Motor = m('engine'), C = m('cartoes'), A = m('auto'), N = m('novogasto'), Ap = m('aporte'), Ac = m('acertos'), Pa = m('parcelas'), Pe = m('pendencias');
const H = '2026-12-22', cl = (x) => JSON.parse(JSON.stringify(x));

function dados() {
  const d = { versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [], entradas: { ajuste: {}, pago: {} },
    cartoes: { pagamentos: [], alocacoes: [], conferencias: [] }, cartoesCfg: [{ nome: 'Azul', ativo: true }], renda: [], cxOpcoes: {}, assinaturas: [], assinaturasConfig: [],
    caixinhas: [{ nome: 'Viagem', criada: '2026-09', ativa: true, saldoApp: 500, saldoEm: '2026-12-01', tipo: 'Reserva' }],
    caixinhasPct: [{ nome: 'Viagem', mes: '2026-09', pct: 0.08 }], caixinhasSaldo: [], caixinhasSaidas: [], caixinhasDela: [], gastos: [] };
  ['2026-09', '2026-10', '2026-11', '2026-12', '2027-01'].forEach((k) => d.renda.push({ data: k + '-05', desc: 'Salário', valor: 5400, situacao: 'Real', pctInvestir: 0.2 }));
  ['2026-09', '2026-10', '2026-11', '2026-12'].forEach((k) => { for (let i = 1; i <= 20; i++) d.gastos.push({ data: k + '-' + String(i).padStart(2, '0'), desc: 'Mercado', valor: 50 + i, precisava: 'Sim', forma: 'PIX', obs: '', idCartao: '' }); });
  return d;
}
const gasto = (d, x) => { const g = { data: H, desc: 'X', valor: 300, precisava: 'Sim', forma: 'PIX', obs: '', idCartao: '', ...x }; d.gastos.push(g); return g; };
const conta = (d, h) => { C.atribuirIDs(d); return Motor.calcular(d, h || H).naConta(); };
// quanto "Na conta" muda com o que f faz nos dados
const muda = (f, h) => { const a = dados(), b = dados(); f(b); return Math.round((conta(b, h).conta - conta(a, h).conta) * 100) / 100; };
// um pagamento de cartão já marcado em outubro: a partir daí o app sabe o que está pago
const comCartao = (d) => {
  const o = gasto(d, { data: '2026-10-10', desc: 'Tênis', valor: 200, forma: 'Cartão Azul' }); C.atribuirIDs(d);
  C.pagar(C.carregar(d, '2026-11-08'), 'Azul', 200, [o.idCartao]); return d;
};

test('Na conta não cai na virada do mês com a fatura ainda sem pagar', () => {
  const d = comCartao(dados()); gasto(d, { data: '2026-12-10', desc: 'Geladeira', valor: 900, forma: 'Cartão Azul' });
  const a = conta(d, '2026-12-31'), b = conta(d, '2027-01-01');
  assert.ok(Math.abs(a.conta - b.conta) < 0.01, a.conta + ' > ' + b.conta);
  const p = b.partes.find((x) => /^faturas anteriores/.test(x[0])); assert.ok(p && Math.abs(p[1] - 900) < 0.01);
  // paga a fatura: sai da conta uma vez só
  const g = d.gastos.find((x) => x.desc === 'Geladeira'); C.pagar(C.carregar(d, '2027-01-08'), 'Azul', 900, [g.idCartao]);
  assert.ok(Math.abs(conta(d, '2027-01-01').conta - (a.conta - 900)) < 0.01);
});

test('Na conta sem pagamento marcado em Cartões segue como antes: fatura antiga não vira saldo', () => {
  const d = dados(); gasto(d, { data: '2026-10-10', valor: 700, forma: 'Cartão Azul' });
  assert.ok(!conta(d).partes.some((x) => /anteriores/.test(x[0]) && Math.abs(x[1]) > 0.004));
  const e = comCartao(dados()); gasto(e, { data: '2026-09-10', valor: 700, forma: 'Cartão Azul' });   // antes do 1º mês com pagamento
  assert.ok(!conta(e).partes.some((x) => /anteriores/.test(x[0]) && Math.abs(x[1]) > 0.004));
});

test('Na conta: o que está agendado para depois de hoje não mexe no saldo de hoje', () => {
  const f = '2026-12-28';
  assert.equal(muda((d) => gasto(d, { data: f })), 0);
  assert.equal(muda((d) => gasto(d, { data: f, cx: 'Viagem' })), 0, 'pago com caixinha');
  assert.equal(muda((d) => gasto(d, { data: f, desc: 'Curso (1/3)' })), 0, 'parcelado no PIX');
  assert.equal(muda((d) => gasto(d, { data: f, forma: '' })), 0, 'sem forma');
  assert.equal(muda((d) => gasto(d, { data: f, desc: 'Tesouro', precisava: 'Inv', forma: 'Investimento' })), 0, 'investimento');
  assert.equal(muda((d) => gasto(d, { data: f, desc: 'Caixinha: Viagem', forma: 'Reserva' })), 0, 'caixinha');
  assert.equal(muda((d) => gasto(d, { data: f, desc: 'TV (1/3)', forma: 'Cartão Azul' })), 0, 'parcela do cartão');
  assert.equal(muda((d) => gasto(d, {})), -300, 'hoje sai');
  assert.equal(muda((d) => gasto(d, { desc: 'Tesouro', forma: 'Investimento' })), -300, 'investimento de hoje sai');
});

test('Na conta: depósito do mês que vem já transferido hoje sai do saldo', () => {
  assert.equal(muda((d) => gasto(d, { data: '2027-01-01', desc: 'Caixinha: Viagem', valor: 540, forma: 'Reserva', obs: 'transferido em 22/12/2026' })), -540);
  assert.equal(muda((d) => gasto(d, { data: '2027-01-01', desc: 'Caixinha: Viagem', valor: 540, forma: 'Reserva' })), 0);
});

const comAss = () => { const d = dados(); d.assinaturas = [{ nome: 'Música', frequencia: 'Mensal', ativa: true, dia: 10, inicio: '', essencial: '' }]; d.assinaturasConfig = [{ nome: 'Música', valor: 20, vig: '2026-10' }]; A.gerarAssinaturas(d, H); return d; };
test('preço de assinatura digitado errado para o mês que vem pode voltar', () => {
  const d = comAss();
  A.editarAssinatura(d, 'Música', { nome: 'Música', valor: 200, dia: 10 }, H); assert.equal(A.valorAssinatura(d, 'Música', '2027-01'), 200);
  assert.equal(A.mesDoPreco(d, 'Música', H), '2027-01');
  A.editarAssinatura(d, 'Música', { nome: 'Música', valor: 20, dia: 10 }, H); A.gerarAssinaturas(d, H);
  assert.equal(A.valorAssinatura(d, 'Música', '2027-01'), 20);
  assert.equal(d.gastos.find((g) => g.desc === 'Música' && g.data.startsWith('2027-02')).valor, 20);
  assert.equal(A.valorAssinatura(d, 'Música', '2026-12'), 20, 'o deste mês não mexe');
});

test('ano digitado com dois números não passa: assinatura, transferência, acerto e antecipação de parcelas', () => {
  const d = comAss(), n = d.gastos.length;
  assert.ok(!A.novaAssinatura(d, 'Nova', 'Mensal', 10, '0026-12-01', H).ok); assert.equal(d.gastos.length, n);
  assert.ok(!A.reativarAssinatura(d, 'Música', '0026-12-01', 10).ok); assert.equal(d.assinaturas[0].inicio, '');
  d.carteiraPlano = { nome: 'Aporte 2026-12-20', criado: '2026-12-20', linhas: [] };
  assert.match(Ap.registrarTransferencia(d, 100, '0026-12-20', 'br', H), /ano/); assert.match(Ap.registrarTransferencia(d, 100, '2027-12-20', 'br', H), /depois de hoje/);
  assert.equal(Ap.registrarTransferencia(d, 100, '2026-12-20', 'br', H), '');
  d.acertos = [{ id: 1, tipo: 'Me devem', data: '2026-12-01', desc: 'Pizza', pessoa: 'Rui', valor: 40, acertado: 0, situacao: 'Aberto', prec: 'Sim' }];
  assert.match(Ac.editar(d, 1, { data: '0026-12-01', desc: 'Pizza', pessoa: 'Rui', valor: 40 }, H), /ano/); assert.equal(d.acertos[0].data, '2026-12-01');
  assert.match(Pa.planoAntecipar(d, [], '0026-12-01', 1).erro, /ano/);
});

// ---------- telas ----------
globalThis.Motor = globalThis.Motor || Motor;
const ctx = (d, h) => { C.atribuirIDs(d); const E = { dados: d, hoje: h || H, mes: (h || H).slice(0, 7), res: Motor.calcular(d, h || H), busca: '', aba: '', filtro: 'tudo', lista: 'gastos' };
  return { E, esc: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'), render() {}, mudou() { E.res = Motor.calcular(d, E.hoje); }, brl: (v) => 'R$ ' + Math.round(v), mesCurto: (k) => k, dataBR: (s) => s, rolarTopo() {} }; };

test('Pendências sem "Precisava?" abre a lista de gastos no mês da pendência', () => {
  const d = dados(); gasto(d, { data: '2026-11-20', precisava: '' });
  const K = ctx(d); Object.assign(K.E, { lista: 'renda', fGrupo: 'Casa', exPer: 'ano' });
  m('tela_inicio').acao(K, 'lancamentos:prec');
  assert.deepEqual([K.E.aba, K.E.lista, K.E.exPer, K.E.mes, K.E.fGrupo, K.E.fPrec], ['lancamentos', 'gastos', 'mes', '2026-11', '', 'vazio']);
  gasto(d, { precisava: '' }); K.mudou(); assert.deepEqual(Pe.mesesSemPrec(K.E.res, H), ['2026-11', '2026-12']);
  m('tela_inicio').acao(K, 'lancamentos:prec'); assert.deepEqual([K.E.exPer, K.E.exDe, K.E.exAte], ['custom', '2026-11-01', '2026-12-31']);
});

test('Classificar: a regra salva é a da palavra que a tela mostra', () => {
  const d = dados(); d.regras = []; d.gastos = [];
  ['Farol', 'Zebra'].forEach((x, i) => { for (let k = 0; k <= 2 - i; k++) gasto(d, { desc: x }); });
  const K = ctx(d), T = m('tela_estrat');
  T.acao(K, 'aba:classificar'); T.acao(K, 'cls:Farol');
  d.gastos.filter((g) => g.desc === 'Farol').forEach((g) => { g.obs = 'grupo: Carro'; }); K.mudou();   // saiu da fila por outro caminho
  T.entrada(K, { dataset: { esin: 'clsgrupo' }, value: 'Passeio' }); T.acao(K, 'clssalvar');
  assert.deepEqual((d.regrasGrupos || []).map((r) => [r.chave, r.grupo]), [['zebra', 'Passeio']]);
});

test('Programados: valor do mês com texto ou negativo avisa e não muda nada', () => {
  const d = dados(); d.planejados = { itens: [], meses: [] };
  const r = A.salvarItem(d, { nome: 'Dentista', tipo: 'Recorrente', valor: 100, cada: 1, ini: '2027-01', lancar: '' }), K = ctx(d), T = m('tela_planejados');
  K.abrirPlanejado = () => {}; globalThis.document = globalThis.document || { querySelector: () => null };
  for (const v of ['abc', '-50', '']) { T.acao(K, 'cel:' + r.id + '|2027-03|100'); T.entrada(K, { dataset: { pain: 'val' }, value: v }); T.acao(K, 'celsalvar'); assert.deepEqual(d.planejados.meses, [], v); }
  T.entrada(K, { dataset: { pain: 'val' }, value: '80,50' }); T.acao(K, 'celsalvar'); assert.equal(d.planejados.meses[0].valor, 80.5);
});

test('Orçamento do mês: percentual com vírgula continua no campo', () => {
  const K = ctx(dados()), T = m('tela_plano'); T.tela(K);
  T.entrada(K, { dataset: { plin: 'ess' }, value: '30,5' });
  assert.match(T.tela(K), /data-plin="ess" value="30,5"/);
});

test('Aporte: "Quanto vou investir" acompanha o planejado enquanto não foi digitado', () => {
  const d = dados(); d.carteira = { ativos: [{ classe: 'FIIs', ticker: 'AAAA11', qtd: 1, valor: 100, nota: 1 }], valor: 100, classes: [{ classe: 'FIIs', meta: 1 }] };
  const K = ctx(d), T = m('tela_aporte'), campo = () => (/data-apin="aporte"[^>]*value="([^"]*)"/.exec(T.tela(K)) || /value="([^"]*)"[^>]*data-apin="aporte"/.exec(T.tela(K)) || [])[1];
  const v = campo(); assert.ok(v, 'campo na tela');
  gasto(d, { desc: 'Tesouro', valor: 100, precisava: 'Inv', forma: 'Investimento', data: '2026-12-10' }); K.mudou();
  const l = Motor.lerValor; assert.equal(Math.round((l(v) - l(campo())) * 100) / 100, 100);
  T.entrada(K, { dataset: { apin: 'aporte' }, value: '777' });
  gasto(d, { desc: 'Tesouro', valor: 50, precisava: 'Inv', forma: 'Investimento', data: '2026-12-11' }); K.mudou();
  assert.equal(campo(), '777', 'o que a pessoa digitou fica');
});

test('Mapa de calor sem mês fechado não diz qual é o dia mais caro', () => {
  const d = dados(); d.gastos = d.gastos.filter((g) => g.data >= '2026-12');
  const h = m('tela_analises').calor(ctx(d));
  assert.ok(!/Dias 1 a 7/.test(h)); assert.match(h, /depois de um mês fechado/);
});
