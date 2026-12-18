// v1.03 · a prévia "Como o aporte encaixa nas metas" usa o mesmo Aporte.calcular do botão Calcular:
// conta o rendimento parado, o custo da remessa e o mínimo de remessa, então o valor do exterior bate com o plano. Dados sintéticos.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const Motor = src('engine.js'); globalThis.Motor = Motor;
const Ap = src('aporte.js'), TA = src('tela_aporte.js');

function dados() {
  return {
    carteira: {
      classes: [{ classe: 'Ações', meta: 0.5, fracao: true }, { classe: 'Internacional', meta: 0.5, fracao: true }], cambio: { USD: 5.4 },
      ativos: [{ ticker: 'BOVA11', classe: 'Ações', qtd: 10, valor: 6000, nota: 1, moeda: 'BRL' }, { ticker: 'IVV', classe: 'Internacional', qtd: 2, valor: 4000, nota: 1, moeda: 'USD' }],
    },
  };
}
const porClasse = (r) => { const o = {}; r.linhas.forEach((l) => { const k = l.classe.toLowerCase(); o[k] = (o[k] || 0) + l.aporte; }); return o; };
const perto = (a, b, msg) => assert.ok(Math.abs(a - b) < 0.011, `${msg}: ${a} ≠ ${b}`);

test('a prévia dá por classe e para o exterior o mesmo que o Calcular, com rendimento parado e custo da remessa', () => {
  const d = dados(), f = { aporte: '3.000,00', minimo: 1, rendBR: '300', rendUS: '', minRem: 500, minBTC: 200 };
  const P = TA.previa(3000, d, f), r = Ap.calcular(d, { aporte: 3000, minimo: 1, rendBR: 300, rendUS: 0, minRem: 500, minBTC: 200 });
  const c = porClasse(r);
  for (const k of Object.keys(c)) perto(P.porClasse[k], c[k], k);
  perto(P.extEnviar, r.extEnviar, 'enviar');
  assert.ok(P.extEnviar > P.extValor, 'o envio inclui o custo da remessa');
  perto(P.porClasse['ações'] + P.extEnviar, 3000 + 300, 'do bolso sai o aporte; os R$ 300 parados entram por cima');
  assert.equal(P.rendBR, 300);
});

test('remessa abaixo do mínimo: a prévia mostra o exterior sem aporte, como o Calcular', () => {
  const d = dados(), f = { minimo: 1, rendBR: '', rendUS: '', minRem: 5000, minBTC: 200 };
  const P = TA.previa(3000, d, f);
  assert.equal(P.semRemessa, true);
  assert.equal(P.extEnviar, 0);
  assert.ok(!(P.porClasse.internacional > 0.005), 'nada vai para o exterior');
  perto(P.porClasse['ações'], 3000, 'tudo fica no Brasil');
});

test('sem carteira a prévia não inventa nada', () => {
  assert.equal(TA.previa(1000, {}, {}), null);
});

test('a prévia na tela usa a TelaAporte.previa e escreve o envio ao exterior na legenda', () => {
  const m = ler('micro_app.js');
  assert.match(m, /TA\.previa\(a\)/);
  assert.match(m, /Exterior: enviar/);
  assert.match(m, /abaixo do mínimo/);
  assert.match(m, /rendimento parado/);
  assert.match(ler('tela_aporte.js'), /Mesma conta do Calcular/);
});
