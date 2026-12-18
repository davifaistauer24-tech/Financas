// v0.69 (contas): números que passam a bater entre telas. Dados sintéticos.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const Motor = src('engine.js'), Projecao = src('projecao.js'), Liberdade = src('liberdade.js');

const HOJE = '2026-12-14';
const perto = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, a + ' ≠ ' + b);
function dadosBase(extra) {
  return Object.assign({
    versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [], entradas: { ajuste: {}, pago: {} },
    cartoes: { pagamentos: [], alocacoes: [], conferencias: [] }, premissas: { cvMeses: 6 },
    renda: [], cxOpcoes: {}, caixinhas: [], caixinhasPct: [], caixinhasSaldo: [], caixinhasSaidas: [], caixinhasDela: [], gastos: [], assinaturas: [],
  }, extra || {});
}
const g = (data, desc, valor, o) => Object.assign({ data, desc, valor, forma: 'Pix', precisava: 'Sim', obs: '' }, o || {});

// Consumo do dia a dia: jun caro (3.000), jul a nov 1.000 (metade essencial, metade escolha).
// Parcelas: 300/mês de jun a nov (já pagas) e só 120 em jan e fev/27 (futuras).
// v0.86: o histórico dos modelos começa em set/26; "desloca" leva os meses sintéticos para depois disso
// (com um "hoje" deslocado junto), sem mudar a forma dos dados.
const somaM = (m, k) => { const t = +m.slice(0, 4) * 12 + (+m.slice(5, 7) - 1) + k; return Math.floor(t / 12) + '-' + String(t % 12 + 1).padStart(2, '0'); };
const hojeDesl = (k) => somaM('2026-12', k) + '-14';
function dadosConsumo(desloca) {
  const k = desloca || 0, gastos = [];
  ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'].forEach((m0, i) => {
    const m = somaM(m0, k);
    if (i === 0) gastos.push(g(m + '-10', 'Mercado', 3000));
    else { gastos.push(g(m + '-10', 'Mercado', 500)); gastos.push(g(m + '-12', 'Cinema', 500, { precisava: 'Não' })); }
    gastos.push(g(m + '-05', 'Notebook (' + (i + 6) + '/12)', 300));
  });
  gastos.push(g(somaM('2027-01', k) + '-05', 'Fone (1/2)', 120), g(somaM('2027-02', k) + '-05', 'Fone (2/2)', 120));
  return dadosBase({ gastos });
}

test('consumo típico: mediana dos meses fechados, recentes pesam mais; meses no rótulo', () => {
  const d = dadosConsumo(3), res = Motor.calcular(d, hojeDesl(3));
  const T = Projecao.consumoTipico(d, res);
  assert.equal(T.n, 6);
  perto(T.valor, 1000);                 // a média simples seria 1.333,33
  assert.ok(T.media > 1000 && T.media < 1333.34);
  assert.equal(T.texto, 'set/26 a fev/27');
  assert.equal(Projecao.textoMeses(['2026-06', '2026-08', '2026-09']), 'jun/26, ago/26 e set/26');
});

test('custo de vida usa o consumo típico e as parcelas futuras (não as já pagas)', () => {
  const d = dadosConsumo(3), H = hojeDesl(3), res = Motor.calcular(d, H), cv = res.custoVida();
  perto(cv.consEss + cv.consEsc + cv.consPend, 1000);
  perto(cv.parcFut, 240 / 6);           // 120 + 120 nos próximos 6 meses
  perto(cv.parcHist, 300);              // só para comparar
  perto(cv.vida, 1000 + 40);
  assert.equal(cv.mesesTxt, 'set/26 a fev/27');
  // essencial: jun 3.000 (tudo essencial) pesa pouco; jul a nov metade essencial
  assert.ok(cv.consEss > 500 && cv.consEss < 1000);
  // a meta da Liberdade acompanha (custo × 12 / taxa)
  const L = Liberdade.calcular(d, res, H);
  perto(L.custoPlan, cv.vida - cv.ticket);
  assert.match(L.janela, /set\/26 a fev\/27/);
});

// Histórico de fev a nov com o gasto caindo (2.000 → 900): o caso em que a Projeção ficava otimista demais.
// v0.86: deslocado 7 meses (set/26 a jun/27, hoje em jul/27), porque o histórico começa em set/26.
const DQ = 7, HOJE_Q = hojeDesl(DQ);
function dadosQueda() {
  const vals = { '2026-02': 2000, '2026-03': 2600, '2026-04': 1800, '2026-05': 2400, '2026-06': 1900, '2026-07': 2200, '2026-08': 1000, '2026-09': 950, '2026-10': 850, '2026-11': 1000 };
  const gastos = Object.keys(vals).map((m) => g(somaM(m, DQ) + '-10', 'Mercado', vals[m]));
  const renda = [];
  for (let k = 0; k < 36; k++) renda.push({ data: somaM('2026-09', k) + '-05', desc: 'Salário', valor: 5000, situacao: 'Real', pctInvestir: 0.2 });
  return dadosBase({ gastos, renda });
}

test('Projeção de 12 meses: o cenário do meio é o consumo típico e nenhum fica abaixo de 80% do menor mês', () => {
  const d = dadosQueda(), res = Motor.calcular(d, HOJE_Q);
  const T = Projecao.consumoTipico(d, res, { semPlanejados: true });
  const P = Projecao.calcular(d, res);
  assert.ok(!P.erro, P.erro);
  perto(P.tipico, T.valor);
  perto(P.consumoMediana, T.valor, 1);
  assert.equal(P.tipicoMeses, 'jan/27 a jun/27');
  assert.ok(P.consumoMedia >= 0.8 * 850);
  // a mediana dos cenários não fica abaixo do menor mês recente (antes: abaixo de qualquer mês vivido)
  assert.ok(P.consumoMediana >= 850, String(P.consumoMediana));
});

test('Planejar % usa o mesmo consumo típico', () => {
  const Cx = src('caixinhas.js'), PP = src('planejarpct.js');
  const d = dadosQueda(), res = Motor.calcular(d, HOJE_Q), S = Cx.carregar(d, res.renda, HOJE_Q);
  const PPA = PP.carregar(d, res, S), T = Projecao.consumoTipico(d, res, { semPlanejados: true });
  perto(PPA.tipico, T.valor);
  assert.equal(PPA.tipicoMeses, 'jan/27 a jun/27');
});

test('Plano × Realizado usa os mesmos números do Orçamento do mês (o que a caixinha pagou volta para Caixinhas)', () => {
  const Estrat = src('estratificacao.js');
  const d = dadosBase({
    renda: [{ data: '2026-12-05', desc: 'Salário', valor: 5000, situacao: 'Real', pctInvestir: 0.2 }],
    caixinhas: [{ nome: 'Viagem', criada: '2026-01', ativa: true, tipo: 'Reserva' }],
    planoCongelado: [{ mes: '2026-12', linha: 'Caixinhas', pct: 0.1, rs: 500 }, { mes: '2026-12', linha: 'Essencial', pct: 0.1, rs: 500 }],
    gastos: [g('2026-12-06', 'Viagem', 500, { forma: 'Reserva', precisava: '' }), g('2026-12-08', 'Hotel', 200, { cx: 'Viagem' }), g('2026-12-09', 'Mercado', 250)],
  });
  const res = Motor.calcular(d, HOJE), o = res.orcamento('2026-12');
  const pr = Estrat.planoRealizado(d, res, HOJE).find((x) => x.mes === '2026-12');
  const cx = o.linhas.find((x) => x.linha === 'Caixinhas');
  perto(cx.gastei, 500);
  perto(pr.pcts[1], cx.gastei / 500);      // antes: 300/500 (sem o que a caixinha pagou)
  perto(pr.pcts[3], 250 / 500);
  perto(pr.gastei, o.total);
});

test('caixinha de Consumo: o que ela paga sai também da parte da Alice (pro rata)', () => {
  const Cx = src('caixinhas.js');
  const mk = (tipo) => dadosBase({
    renda: [{ data: '2026-10-05', desc: 'Salário', valor: 5000, situacao: 'Real', pctInvestir: 0.2 }],
    cxOpcoes: { renda: '5000', dia: '6' },
    caixinhas: [{ nome: 'Casal', criada: '2026-10', ativa: true, saldoApp: 0, saldoEm: '2026-10-01', tipo, taxa: 0, delaModo: 'Mesmo %', delaValor: null, delaDesde: '2026-10' }],
    caixinhasPct: [{ nome: 'Casal', mes: '2026-10', pct: 0.02 }],
    caixinhasDela: [{ caixinha: 'Casal', mes: '2026-10', valor: 100, obs: '', depositado: '2026-10-06' }],
    gastos: [g('2026-10-05', 'Caixinha: Casal', 100, { forma: 'Reserva', precisava: '' }), g('2026-10-20', 'Jantar', 150, { cx: 'Casal' })],
  });
  const d = mk('Consumo'), res = Motor.calcular(d, HOJE), S = Cx.carregar(d, res.renda, HOJE), it = S.itens[0];
  perto(it.hoje, 50);
  perto(it.hojeDela, 25);                       // antes: 100 (a parte dela nunca diminuía)
  perto(S.hojeDe(it) - it.hojeDela, 25);        // a parte dele não fica negativa
  // Reserva (sem resgates) continua como antes: a parte dela é a soma dos aportes dela
  const d2 = mk('Reserva'); d2.gastos.pop();
  const r2 = Motor.calcular(d2, HOJE), S2 = Cx.carregar(d2, r2.renda, HOJE);
  perto(S2.itens[0].hojeDela, 100);
});

test('Painel mensal: Separado bruto e Outras entradas fecham com o Disponível', () => {
  const d = dadosBase({
    renda: [{ data: '2026-12-05', desc: 'Salário', valor: 5000, situacao: 'Real', pctInvestir: 0 }],
    caixinhas: [{ nome: 'Viagem', criada: '2026-01', ativa: true, tipo: 'Reserva' }],
    ganhos: [{ data: '2026-12-07', desc: 'Venda', valor: 80, obs: '' }],
    gastos: [g('2026-12-06', 'Caixinha: Viagem', 500, { forma: 'Reserva', precisava: '' }), g('2026-12-08', 'Hotel', 200, { cx: 'Viagem' }), g('2026-12-09', 'Mercado', 250)],
  });
  const l = Motor.calcular(d, HOJE).painel.find((x) => x.mes === '2026-12');
  perto(l.outrasEntradas, 80);
  perto(l.renda - l.separado + l.saldoAnterior + (l.ajuste || 0) + l.outrasEntradas, l.disponivel);
  assert.ok(l.separado >= 500 - 0.01, String(l.separado));   // antes: 300 (o pago pela caixinha descontado)
});

test('mês que vem: a sobra que chega já desconta o resto previsto do consumo deste mês', () => {
  const d = dadosConsumo();
  for (let m = 6; m <= 13; m++) { const a = m > 12 ? 2027 : 2026, mm = String(m > 12 ? m - 12 : m).padStart(2, '0'); d.renda.push({ data: a + '-' + mm + '-05', desc: 'Salário', valor: 5000, situacao: 'Real', pctInvestir: 0.1 }); }
  d.gastos.push(g('2026-12-03', 'Mercado', 200), g('2026-12-10', 'Padaria', 100));
  const res = Motor.calcular(d, HOJE), rc = res.ritmo.meses['2026-12'], prox = res.painel.find((l) => l.mes === '2027-01');
  assert.ok(rc && rc.restantePrevisto > 0, 'sem resto previsto');
  assert.ok(prox.previsto, 'sem previsto');
  const rest = rc.restantePrevisto, P = prox.previsto;
  perto(P.sobra, prox.sobra - rest);
  perto(P.saldoAnterior, Math.max(0, prox.saldoAnterior - rest));
  perto(P.disponivel - P.consumo, P.sobra);
  // o mesmo ponto de partida da Projeção (sobra do mês − arrasto − resto previsto)
  const pj = Projecao.calcular(d, res);
  if (!pj.erro && pj.arrastoProx === 0) perto(P.saldoAnterior, Math.max(0, pj.s0), 0.02);
  // os outros meses não mudam
  assert.equal(res.painel.find((l) => l.mes === '2027-02').previsto, undefined);
});

test('Investido: a meta é o % de investir das rendas do mês, pesado pelo valor (não 25% fixo)', () => {
  const d = dadosBase({
    renda: [{ data: '2026-12-05', desc: 'Salário', valor: 5000, situacao: 'Real', pctInvestir: 0.2 }, { data: '2026-12-20', desc: '13º salário', valor: 3000, situacao: 'Previsto', pctInvestir: 1 }],
    gastos: [g('2026-12-10', 'Tesouro', 1000, { forma: 'Investimento', precisava: '' })],
  });
  const tx = Motor.calcular(d, HOJE).taxa('2026-12');
  perto(tx.mes, 1000 / 8000);
  perto(tx.meta, (5000 * 0.2 + 3000) / 8000);
  perto(tx.planoPct, 0.5);
  assert.equal(tx.metaPadrao, false);
  const sem = Motor.calcular(dadosBase({ renda: [{ data: '2026-12-05', desc: 'Salário', valor: 5000, situacao: 'Real' }] }), HOJE).taxa('2026-12');
  perto(sem.meta, 0.25);
  assert.equal(sem.metaPadrao, true);
});

test('Extrato: a barra de composição não soma de novo o que a caixinha pagou', () => {
  global.window = global.window || { scrollTo() {} };
  const TE = src('tela_extrato.js');
  const C = { esc: (s) => String(s) };
  const it = (tp, v) => ({ tp, g: { valor: v } });
  const h = TE.faixa(C, [it('consumo', 300), it('pagocx', 200), it('caixa', 500)], 'tudo');
  const barra = h.slice(h.indexOf('ex-barra'), h.indexOf('ex-chs'));
  assert.match(barra, /Consumo<\/strong><div>R\$ 300,00<b>38%<\/b>/);       // 300 de 800 (antes: de 1.000)
  assert.match(barra, /Caixinhas<\/strong><div>R\$ 500,00<b>63%<\/b>/);
  assert.doesNotMatch(barra, /Pago por caixinha/);
  assert.match(h, /data-filtro="pagocx"/);                                   // o filtro continua
});

test('Estratificação: as faixas dizem que são das compras e quanto de reembolso fica fora', () => {
  const Estrat = src('estratificacao.js');
  const d = dadosBase({ gastos: [g('2026-10-10', 'Mercado', 400), g('2026-11-10', 'Loja', 200), g('2026-11-12', 'Reembolso loja', -100)] });
  const e = Estrat.calcular(d, Motor.calcular(d, HOJE), HOJE, 2);
  perto(e.total, 500);
  perto(e.faixasBase, 600);
  perto(e.reembolsos, 100);
  perto(e.faixas.reduce((s, x) => s + x.pct, 0), 1);
});

test('Mapa de calor: a linha Média soma a média do mês e a semana tem R$ por dia', () => {
  const MC = src('mapacalor.js');
  const d = dadosBase({ gastos: [g('2026-09-01', 'Mercado', 90), g('2026-10-01', 'Mercado', 90), g('2026-11-01', 'Mercado', 90), g('2026-10-31', 'Bar', 60), g('2026-11-25', 'Loja', 30)] });
  const G = MC.grade(Motor.calcular(d, HOJE), HOJE);
  assert.equal(G.nFechados, 3);
  assert.equal(G.media[31], 20);                                  // 60 ÷ 3 meses (antes: 60 ÷ 1)
  assert.equal(G.media.reduce((s, x) => s + (x || 0), 0), G.mediaTotal);
  const s4 = G.semana[3];
  perto(s4.dias, (9 + 10 + 9) / 3);                               // set e nov: 22 a 30; out: 22 a 31
  perto(s4.rsDia, 90 / 28);
  perto(G.semana[0].rsDia, 270 / 21);
});

test('Calor (calendário): o previsto da semana conta também os dias que já têm gasto', () => {
  global.window = global.window || { scrollTo() {} };
  const TA = src('tela_analises.js');
  // dia 10/12 (semana de 7 a 13): gasto real 20 e uma linha de planejado de 40 no mesmo dia
  const d = dadosBase({ gastos: [g('2026-12-10', 'Mercado', 20), g('2026-12-10', 'Presente', 40, { obs: 'planejado: 1' })] });
  const E = { dados: d, res: Motor.calcular(d, HOJE), hoje: HOJE, mes: '2026-12' };
  const C = { E, esc: (x) => String(x).replace(/"/g, '&quot;'), brl: (v) => 'R$ ' + Math.round(v), nomeMes: () => 'Dezembro', mesCurto: (m) => m, dataBR: (x) => x };
  const h = TA.resumoCalor(C, {});
  assert.match(h, /Dias 7 a 13: R\$ 20,00 · previsto R\$ 40,00/);      // antes: o previsto do dia com gasto real ficava de fora
});

test('Tendência e Orçamento avisam quando Essencial/Escolha incluem arrasto do mês anterior', () => {
  const Tend = src('tendencia.js');
  const d = dadosBase({
    renda: [{ data: '2026-10-05', desc: 'Salário', valor: 1000, situacao: 'Real', pctInvestir: 0 }, { data: '2026-11-05', desc: 'Salário', valor: 2000, situacao: 'Real', pctInvestir: 0 }],
    gastos: [g('2026-10-10', 'Mercado', 1500, { forma: 'Cartão' })],
  });
  const res = Motor.calcular(d, HOJE), nov = res.painel.find((l) => l.mes === '2026-11');
  perto(nov.arrasto, 500);
  const T = Tend.calcular(d, res, HOJE, '2026-11');
  assert.match(T.dicas.meses['2026-11'], /incluem R\$ 500 de cartão que veio do mês anterior/);
});

test('Na conta usa o mesmo guardado da tela Caixinhas (com o rendimento estimado)', () => {
  const Cx = src('caixinhas.js');
  const d = dadosBase({
    renda: [{ data: '2026-12-05', desc: 'Salário', valor: 5000, situacao: 'Real', pctInvestir: 0 }],
    cxOpcoes: { rendimento: 'Sim' },
    caixinhas: [{ nome: 'Guardado', criada: '2026-01', ativa: true, tipo: 'Saldo', saldoApp: 1000, saldoEm: '2026-06-14', taxa: 10 }],
  });
  const res = Motor.calcular(d, HOJE), S = Cx.carregar(d, res.renda, HOJE), nc = res.naConta();
  assert.ok(S.itens[0].hoje > 1000);                      // rende
  perto(nc.guardado, S.itens[0].hoje);                     // antes: 1.000 (sem rendimento)
  assert.deepEqual(nc.nomesSaldo, ['Guardado']);
});

test('Na conta não desconta o rendimento estimado da caixinha de Saldo (ele fica na caixinha, não na conta)', () => {
  const base = { renda: [{ data: '2026-12-05', desc: 'Salário', valor: 5000, situacao: 'Real', pctInvestir: 0 }],
    caixinhas: [{ nome: 'Guardado', criada: '2026-01', ativa: true, tipo: 'Saldo', saldoApp: 1000, saldoEm: '2026-06-14', taxa: 10 }] };
  const com = Motor.calcular(dadosBase({ ...base, cxOpcoes: { rendimento: 'Sim' } }), HOJE).naConta();
  const sem = Motor.calcular(dadosBase({ ...base, cxOpcoes: { rendimento: 'Não' } }), HOJE).naConta();
  assert.ok(com.guardado > sem.guardado + 1);              // a tela mostra o rendimento
  perto(com.conta, sem.conta);                              // a conta corrente não
  perto(com.aSair, sem.aSair);
});

test('Saúde › Carteira: com menos de 6 meses mostra a variação do período, não a taxa ao ano', () => {
  const Saude = src('saude.js');
  const d = dadosBase({ carteira: { valor: 9100, ativos: [] }, saude: { baseData: '2026-10-14', baseValor: 10000 }, liberdade: {} });
  const S = Saude.calcular(d, Motor.calcular(d, HOJE), HOJE), CA = S.carteira;
  assert.ok(CA.tirOk);
  assert.equal(CA.curto, true);
  perto(CA.tirPer, -0.09, 0.0005);                          // −9% em 61 dias (a TIR ao ano passa de −40%)
  assert.ok(CA.tir < -0.4);
  assert.match(CA.txt, /^-9,0% em 61 dias$|^−9,0% em 61 dias$/);
});

test('Desejos: "cabe" soma os desejos da lista (dois de R$ 300 não cabem juntos em R$ 500)', () => {
  const Des = src('desejos.js');
  const d = dadosBase({
    renda: [{ data: '2026-12-05', desc: 'Salário', valor: 500, situacao: 'Real', pctInvestir: 0 }],
    desejos: [{ desc: 'Fone', valor: 300, adicionado: '2026-11-01', prioridade: 'Alta' }, { desc: 'Tênis', valor: 300, adicionado: '2026-11-02', prioridade: 'Média' }, { desc: 'Livro', valor: 50, adicionado: '2026-11-03', prioridade: 'Baixa' }],
  });
  const x = Des.calcular(d, Motor.calcular(d, HOJE), HOJE);
  perto(x.sobra, 500);
  const por = (n) => x.linhas.find((l) => l.desc === n).cabe;
  assert.equal(por('Fone'), 'cabe');
  assert.equal(por('Tênis'), 'cabe sozinho · junto falta R$ 100');   // antes: "cabe"
  assert.equal(por('Livro'), 'cabe');                                  // 300 + 50 ≤ 500
});
