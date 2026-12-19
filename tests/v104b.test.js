// v1.04 · histórico de compras e vendas com desfazer e editar; desfazer um item do aporte; rascunho da quantidade
// digitada no Aporte fica salvo nos dados (sincroniza entre aparelhos) até confirmar. Dados sintéticos.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const Motor = src('engine.js'); globalThis.Motor = Motor;
const Ap = src('aporte.js'), Ca = src('carteira.js'), TA = src('tela_aporte.js');

function dados() {
  return {
    gastos: [],
    carteira: {
      classes: [{ classe: 'Cripto', meta: 0.5, fracao: true }, { classe: 'Ações', meta: 0.5, fracao: true }], cambio: { USD: 5 },
      ativos: [{ ticker: 'BTC', classe: 'Cripto', qtd: 0.02, valor: 5000, nota: 1, preco: 50000, moeda: 'USD' }, { ticker: 'XPTO3', classe: 'Ações', qtd: 100, valor: 10000, nota: 1, moeda: 'BRL' }],
    },
  };
}
const btc = (d) => d.carteira.ativos[0], xp = (d) => d.carteira.ativos[1];

test('venda tira a quantidade do ativo e entra no histórico; desfazer devolve', () => {
  const d = dados();
  assert.equal(Ca.registrarVenda(d, { data: '2026-12-19', ticker: 'XPTO3', qtd: 10, valor: 1100 }, '2026-12-19'), '');
  assert.equal(xp(d).qtd, 90); assert.equal(xp(d).valor, 9000);
  const m = Ca.movimentos(d); assert.equal(m.length, 1); assert.equal(m[0].tipo, 'venda');
  assert.match(Ca.registrarVenda(d, { data: '2026-12-19', ticker: 'XPTO3', qtd: 500, valor: 1 }, '2026-12-19'), /não dá para vender/);
  assert.equal(Ca.desfazerMovimento(d, 'venda', 0, '2026-12-19'), '');
  assert.equal(xp(d).qtd, 100); assert.equal(xp(d).valor, 10000); assert.equal(d.carteiraVendas.length, 0);
});

test('editar compra ajusta só a diferença; com cotação o valor vem do preço', () => {
  const d = dados();
  assert.equal(Ca.registrarCompra(d, { data: '2026-12-19', ticker: 'BTC', qtd: 0.004, valor: 1000 }, '2026-12-19'), '');
  assert.equal(Ca.editarMovimento(d, 'compra', 0, { data: '2026-12-20', qtd: 0.006, valor: 1500 }, '2026-12-20'), '');
  assert.equal(btc(d).qtd, 0.026); assert.equal(btc(d).valor, 6500);   // 0,026 × 50.000 × 5
  assert.deepEqual([d.carteiraCompras[0].data, d.carteiraCompras[0].qtd, d.carteiraCompras[0].valor], ['2026-12-20', 0.006, 1500]);
});

test('desfazer um item do aporte em andamento: sai do ativo, do histórico e dos Lançamentos, e volta a pendente', () => {
  const d = dados(); const r = Ap.calcular(d, { aporte: 2000, minimo: 1, minRem: 0 }); Ap.guardarPlano(d, r, {}, '2026-12-19');
  const l = d.carteiraPlano.linhas.find((x) => x.ticker === 'BTC'); assert.ok(l);
  assert.equal(Ap.aportar(d, 'BTC', 0.003, 750, '2026-12-19'), ''); Ap.sincronizarGastos(d);
  assert.ok(d.gastos.some((g) => g.desc === 'Carteira: aportes'));
  assert.equal(Ca.desfazerMovimento(d, 'compra', 0, '2026-12-19'), ''); Ap.sincronizarGastos(d);
  assert.equal(l.feito, false); assert.equal(btc(d).qtd, 0.02); assert.equal(btc(d).valor, 5000); assert.equal((d.carteiraCompras || []).length, 0);
  assert.ok(!d.gastos.some((g) => g.desc === 'Carteira: aportes'), 'a linha some quando não sobra compra');
});

test('rascunho: o que é digitado no Aporte fica salvo no plano, sobrevive ao recalcular e é usado no Confirmar', () => {
  const d = dados(); const r = Ap.calcular(d, { aporte: 2000, minimo: 1, minRem: 0 }); Ap.guardarPlano(d, r, {}, '2026-12-19');
  let salvou = 0; const C = { E: { dados: d, hoje: '2026-12-19' }, guardar: () => { salvou++; }, mudou: () => {}, render: () => {} };
  TA.entrada(C, { dataset: { apin: 'q.BTC' }, value: '0,6' });
  const l = () => d.carteiraPlano.linhas.find((x) => x.ticker === 'BTC');
  assert.equal(l().rascunho, '0,6'); assert.equal(l().rascunhoEm, '2026-12-19'); assert.equal(salvou, 1, 'salva sem redesenhar');
  Ap.guardarPlano(d, Ap.calcular(d, { aporte: 2500, minimo: 1, minRem: 0 }), {}, '2026-12-19');
  assert.equal(l().rascunho, '0,6', 'recalcular mantém o rascunho');
  TA.entrada(C, { dataset: { apin: 'q.BTC' }, value: '' });
  assert.equal(l().rascunho, undefined, 'apagar o campo descarta o rascunho');
});

test('a TIR conta a venda como dinheiro de volta', () => {
  const t = ler('saude.js');
  assert.match(t, /carteiraVendas/); assert.match(t, /fl\.push\(\{ n: dn\(c\.data\), v \}\)/);
});

test('telas: histórico com editar e desfazer, Desfazer no item aportado, aviso do rascunho', () => {
  const an = ler('tela_analises.js'), ap = ler('tela_aporte.js');
  assert.match(an, /Histórico de compras e vendas/); assert.match(an, /cart:movdesfaz/); assert.match(an, /cart:movsalva/); assert.match(an, /registrarVenda/);
  assert.match(ap, /data-ap="desfaz:/); assert.match(ap, /Aguardando a corretora/); assert.match(ap, /C\.guardar/);
  assert.match(ler('app.js'), /function guardar\(\) \{ nMudou\+\+; salvarEEnviar\(\); \}/);
});
