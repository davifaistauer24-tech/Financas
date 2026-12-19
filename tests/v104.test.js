// v1.04 · quantidades fracionárias com até 8 casas: BTC (até o satoshi) e cotas no exterior não perdem casas
// nem no plano do aporte, nem ao aportar, nem na tela da carteira. Dados sintéticos.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const Motor = src('engine.js'), Ap = src('aporte.js'), Ca = src('carteira.js');

function dados() {
  return {
    carteira: {
      classes: [{ classe: 'Criptomoedas', meta: 0.5, fracao: true }, { classe: 'Internacional', meta: 0.5, fracao: true }], cambio: { USD: 5.4 },
      ativos: [{ ticker: 'BTC', classe: 'Criptomoedas', qtd: 0.02439, valor: 1000, nota: 1, preco: 266129.15, moeda: 'BRL' }, { ticker: 'CSPX.L', classe: 'Internacional', qtd: 0.6284, valor: 2816, nota: 1, preco: 4481.41, moeda: 'BRL' }],
      exterior: { 'CSPX.L': true },
    },
  };
}

test('o plano sugere a quantidade com até 8 casas, que bate com o valor do aporte', () => {
  const r = Ap.calcular(dados(), { aporte: 3000, minimo: 1, minRem: 0 });
  const btc = r.linhas.find((l) => l.ticker === 'BTC');
  assert.ok(btc, 'BTC entra no plano');
  assert.ok(Math.abs(btc.qtd * btc.preco - btc.aporte) < 0.01, `qtd × preço ≈ aporte (${btc.qtd})`);
  assert.ok(String(btc.qtd).split('.')[1].length > 4, 'mais de 4 casas');
  assert.equal(btc.comprar, Motor.fmtQtd(btc.qtd));
  assert.match(btc.comprar, /^0,\d{5,8}$/);
});

test('aportar soma a fração toda no ativo e no histórico', () => {
  const d = dados(); const r = Ap.calcular(d, { aporte: 3000, minimo: 1, minRem: 0 }); Ap.guardarPlano(d, r, {}, '2026-12-19');
  assert.equal(Ap.aportar(d, 'BTC', 0.00518616, 1380.18, '2026-12-19'), '');
  const a = d.carteira.ativos.find((x) => x.ticker === 'BTC');
  assert.equal(a.qtd, 0.02957616);
  assert.equal(d.carteiraCompras[0].qtd, 0.00518616);
});

test('editar a quantidade na carteira guarda 8 casas', () => {
  const d = dados(); assert.ok(Ca.definirQtd(d, 'BTC', 0.12345678));
  assert.equal(d.carteira.ativos[0].qtd, 0.12345678);
});

test('fmtQtd: vírgula, até 8 casas, sem notação científica', () => {
  assert.equal(Motor.fmtQtd(0.00531752), '0,00531752');
  assert.equal(Motor.fmtQtd(0.0000001), '0,0000001');
  assert.equal(Motor.fmtQtd(34.8889), '34,8889');
  assert.equal(Motor.fmtQtd(12), '12');
  assert.equal(Motor.lerQtd(Motor.fmtQtd(0.00518616)), 0.00518616, 'o que aparece volta igual quando lido');
});

test('a tela da carteira mostra a quantidade sem cortar em 4 casas', () => {
  const t = ler('tela_analises.js');
  assert.doesNotMatch(t, /Math\.round\(a\.qtd \* 1e4\)/);
  assert.match(t, /Motor\.fmtQtd\(a\.qtd\)/);
});
