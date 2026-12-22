// v1.05 · dinheiro na corretora: transferir da conta para a corretora tira do "Na conta" na hora; o saldo parado na corretora
// aparece à parte; o "Investir previsto" do Fluxo abre nos ativos que faltam comprar; o Rendimento R$ de um aporte novo vem do
// saldo estimado na corretora (não repete o último valor). Dados sintéticos com números parecidos com os de dez/2026.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const Motor = src('engine.js'); globalThis.Motor = Motor;
const Ap = src('aporte.js'), Fx = src('fluxo.js'), TA = src('tela_aporte.js');
const HOJE = '2026-12-19';

function dados() {
  return {
    versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [],
    entradas: { ajuste: {}, pago: {} }, cartoes: { pagamentos: [], alocacoes: [], conferencias: [] },
    renda: [{ data: '2026-12-05', desc: 'Salário', valor: 15580.7, situacao: 'Real', pctInvestir: 0.2 }],
    caixinhas: [], caixinhasPct: [], caixinhasSaldo: [], caixinhasSaidas: [], caixinhasDela: [],
    gastos: [{ data: '2026-12-02', desc: 'Mercado', valor: 300, precisava: 'Não', forma: 'PIX', obs: '', idCartao: '' }],
    carteira: {
      classes: [{ classe: 'Cripto', meta: 0.3, fracao: true }, { classe: 'Ações', meta: 0.7, fracao: true }], cambio: { USD: 5 },
      ativos: [{ ticker: 'BTC', classe: 'Cripto', qtd: 0.02, valor: 1000, nota: 1, moeda: 'BRL' }, { ticker: 'TOTS3', classe: 'Ações', qtd: 100, valor: 3000, nota: 1, moeda: 'BRL' }],
    },
  };
}
function comPlano() {
  const d = dados(), r = Ap.calcular(d, { aporte: 3116.14, minimo: 1, rendBR: 399.88, minRem: 0 });
  Ap.guardarPlano(d, r, { rendBR: 399.88 }, HOJE);
  const btc = d.carteiraPlano.linhas.find((l) => l.ticker === 'BTC');
  assert.equal(Ap.aportar(d, 'BTC', 0, 1360.12, HOJE), ''); Ap.sincronizarGastos(d);
  return { d, btc };
}
const linhaAportes = (d) => d.gastos.filter((g) => g.desc === 'Carteira: aportes').reduce((s, g) => s + g.valor, 0);
const inv = (d) => Motor.calcular(d, HOJE).plano['2026-12'].inv;

test('sem transferência continua como antes: a compra menos o rendimento parado', () => {
  const { d } = comPlano();
  assert.equal(linhaAportes(d), 960.24);
  assert.equal(Ap.saldoCorretora(d).valor, 0);
});

test('transferir para a corretora tira do Na conta na hora (v1.10: sem saldo "na corretora" ao lado do Na conta)', () => {
  const { d } = comPlano(); const antes = inv(d);
  assert.equal(Ap.registrarTransferencia(d, 3116.14, HOJE), ''); Ap.sincronizarGastos(d);
  assert.equal(linhaAportes(d), 3116.14, 'sai da conta o que foi transferido');
  assert.ok(Math.abs(inv(d) - (antes - (3116.14 - 960.24))) < 0.01, 'investir não aportado cai junto');
  assert.equal(Ap.saldoCorretora(d).valor, 2155.9, '399,88 + 3.116,14 − 1.360,12');
  const nc = Motor.calcular(d, HOJE).naConta(); assert.equal(nc.corretora, 0);
  const det = Ap.saidasBR(d); assert.ok(det.some((e) => e.rot === 'BTC' && Math.abs(e.v - 960.24) < 0.01));
  assert.ok(det.some((e) => /Na corretora/.test(e.rot) && Math.abs(e.v - 2155.9) < 0.01));
  assert.equal(Ap.apagarTransferencia(d, 0), ''); Ap.sincronizarGastos(d); assert.equal(linhaAportes(d), 960.24, 'apagar volta como antes');
});

test('Investimentos leva o Investir previsto: comprado pelo ticker, o que falta como "Investir previsto · TICKER"', () => {
  const { d } = comPlano(); let F = Fx.calcular(d, Motor.calcular(d, HOJE), HOJE, '2026-12');
  assert.ok(!F.destinos.some((x) => x.nome === 'Investir previsto' && x.v > 0.5), 'não é mais um bloco separado');
  let iv = F.destinos.find((x) => x.nome === 'Investimentos'), it = F.itens.Investimentos;
  assert.ok(it['Investir previsto · TOTS3'] > 0, 'TOTS3 ainda falta'); assert.ok(it.BTC > 0, 'BTC já comprado');
  assert.ok(Math.abs(Object.values(it).reduce((s, v) => s + v, 0) - iv.v) < 0.5, 'os itens somam o bloco');
  // depois de transferir, o que falta continua como Investir previsto
  Ap.registrarTransferencia(d, 3116.14, HOJE); Ap.sincronizarGastos(d);
  F = Fx.calcular(d, Motor.calcular(d, HOJE), HOJE, '2026-12'); it = F.itens.Investimentos; iv = F.destinos.find((x) => x.nome === 'Investimentos');
  assert.ok(it['Investir previsto · TOTS3'] > 2000, 'TOTS3 continua como previsto mesmo já na corretora');
  assert.ok(Math.abs(Object.values(it).reduce((s, v) => s + v, 0) - iv.v) < 0.5);
  // comprou: passa para o ticker
  assert.equal(Ap.aportar(d, 'TOTS3', 0, 2155.9, HOJE), ''); Ap.sincronizarGastos(d);
  F = Fx.calcular(d, Motor.calcular(d, HOJE), HOJE, '2026-12'); it = F.itens.Investimentos;
  assert.ok(!it['Investir previsto · TOTS3'] && it.TOTS3 > 2000);
});

test('Rendimento R$ de um aporte novo começa vazio (v1.10: você confere na corretora e digita)', () => {
  const { d } = comPlano(); d.carteira.cfg = { rendBR: 399.88 };
  d.carteiraPlano = null;   // aporte terminado; o próximo começa do zero
  TA._reset && TA._reset();
  assert.equal(TA._rendInicial(d, d.carteira.cfg), '', 'o rendimento já foi usado na compra do BTC');
  assert.equal(Ap.registrarTransferencia(d, 1, HOJE), '', 'sem aporte em andamento vai para o último aporte');
  assert.equal(d.carteiraTransferencias[d.carteiraTransferencias.length - 1].aporte, 'Aporte 2026-12-19');
});

test('telas: histórico de transferências no Aporte; nada de "Na corretora" no Na conta (v1.10)', () => {
  const t = ler('tela_aporte.js'), a = ler('app.js');
  assert.match(t, /Histórico de transferências e remessas/); assert.match(t, /data-ap="transf"/); assert.match(t, /data-ap="transfapaga:/);
  assert.doesNotMatch(t, /Na corretora \(Brasil\)/); assert.doesNotMatch(a, /\['Na corretora'/);
});

test('v1.07 · barras intermediárias: Investir previsto e a classe dos comprados viram galhos no celular e no computador', () => {
  const { d } = comPlano(); d.gastos.push({ data: '2026-12-15', desc: 'Fundo de investimento Verallia', valor: 500, precisava: '', forma: 'Investimento', obs: '', idCartao: '' });
  const F = Fx.calcular(d, Motor.calcular(d, HOJE), HOJE, '2026-12'), G = F.galhos.Investimentos;
  const prev = G.find((g) => g.nome === 'Investir previsto'), cr = G.find((g) => g.nome === 'Cripto');
  assert.ok(prev && prev.filhos.TOTS3 > 0, 'TOTS3 sai do Investir previsto'); assert.ok(cr && cr.filhos.BTC > 0, 'BTC sai da barra Cripto');
  assert.ok(G.some((g) => g.nome === 'Fundo de investimento Verallia' && !g.filhos), 'o Fundo sai direto de Investimentos');
  assert.equal(G[G.length - 1].nome, 'Investir previsto', 'Investir previsto por último');
  const iv = F.destinos.find((x) => x.nome === 'Investimentos');
  assert.ok(Math.abs(G.reduce((s, g) => s + g.v, 0) - iv.v) < 0.5);
  const Lc = Fx.layoutCel(F, 390, 'Investimentos');
  assert.ok(Lc.blocos.some((b) => /^c3:Investir previsto\|TOTS3/.test(b.k)), 'celular: TOTS3 numa linha abaixo do galho');
  assert.ok(Lc.tronco.some((t) => t.k === 't3|Investir previsto'), 'celular: cano do galho');
  // v1.11 · computador: as faixas que saem de Investimentos (folhas e galhos) seguem a ordem de chegada, sem se cruzar
  const Ll = Fx.layoutLargo(F, 1400, 500, 1400, 'Investimentos');
  if (Ll) {
    const iv2 = Ll.faixas.filter((f) => f.dn === 'Investimentos' && f.x1 < Ll.xc[3] - 100 && Math.abs(f.x1 - (Ll.xc[2] + 12)) < 1).sort((a, b) => a.y1 - b.y1);
    for (let i = 1; i < iv2.length; i++) assert.ok(iv2[i].y2 >= iv2[i - 1].y2, 'faixas cruzadas: ' + iv2.map((f) => f.gn).join(', '));
  }
});
