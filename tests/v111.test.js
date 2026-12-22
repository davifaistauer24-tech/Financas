// v1.11 · Investir no mês em 4 passos: folga sem BTC, transferência por corretora, só quantidades
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const A = require('../src/aporte.js');
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const dados = () => ({ carteira: { cfg: {}, cambio: { USD: 5.6 }, exterior: { VXUS: true },
  classes: [{ classe: 'Ações Nacionais', meta: 0.5, fracao: false }, { classe: 'Criptomoedas', meta: 0.2, fracao: true }, { classe: 'Ações Internacionais', meta: 0.3, fracao: true }],
  ativos: [{ ticker: 'TOTS3', classe: 'Ações Nacionais', qtd: 10, valor: 300, nota: 1 }, { ticker: 'BTC', classe: 'Criptomoedas', qtd: 0.001, valor: 500, nota: 1 }, { ticker: 'VXUS', classe: 'Ações Internacionais', qtd: 2, valor: 700, nota: 1 }] },
  carteiraCompras: [], carteiraRendimentos: [], carteiraTransferencias: [], carteiraRemessas: [] });
const lin = (r, t) => r.linhas.find((l) => l.ticker === t);

test('folga sai do Brasil e do exterior, nunca do BTC', () => {
  const d = dados(), p = { aporte: 3000, minimo: 1, minRem: 0 };
  const r0 = A.calcular(d, p), r1 = A.calcular(d, { ...p, folga: 60 });
  assert.strictEqual(lin(r1, 'BTC').aporte, lin(r0, 'BTC').aporte, 'BTC igual com e sem folga');
  assert.ok(lin(r1, 'VXUS').aporte < lin(r0, 'VXUS').aporte, 'exterior leva menos');
  assert.ok(r1.folgaBR >= 0 && r1.folgaExt > 0);
});
test('Transferir reparte o aporte entre Brasil, Cripto e Exterior e desconta o que já foi', () => {
  const d = dados(), p = { aporte: 3000, minimo: 1, minRem: 0, folga: 60, rendBR: 100 };
  A.guardarPlano(d, A.calcular(d, p), p, '2026-12-22');
  let T = A.transferirPorCorretora(d);
  const btc = d.carteiraPlano.linhas.find((l) => l.ticker === 'BTC').aporte;
  assert.ok(Math.abs(T.cripto.falta - btc) < 0.01);
  assert.ok(Math.abs(T.total - 3000) < 2, 'o total fecha com o aporte: ' + T.total);
  assert.strictEqual(A.registrarTransferencia(d, btc, '2026-12-22', 'cripto'), '');
  T = A.transferirPorCorretora(d); assert.ok(T.cripto.falta < 0.01); assert.strictEqual(d.carteiraTransferencias[0].corretora, 'cripto');
  assert.ok(T.br.falta > 0);
});
test('tela: 4 passos, só quantidade e histórico recolhido', () => {
  const s = src('tela_aporte.js');
  ['Atualizar a carteira', 'Calcular', 'Transferir', 'Comprar', 'Histórico de transferências e remessas', 'Parado na corretora (R$)'].forEach((t) => assert.ok(s.includes(t), t));
  assert.match(s, /data-cot="1"/); assert.match(s, /data-apin="tr\.cor"/);
  assert.doesNotMatch(s, /campo\('rendBR', 'Rendimento R\$'\)/, 'o parado na corretora saiu da engrenagem');
});
test('tela renderiza sem plano, com plano e com o aporte concluído', () => {
  globalThis.Motor = require('../src/engine.js'); globalThis.Carteira = require('../src/carteira.js'); globalThis.Aporte = A;
  const TA = require('../src/tela_aporte.js'), d = dados();
  const C = { E: { dados: d, hoje: '2026-12-22', res: { plano: {} } }, esc: (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), mesCurto: (m) => m, render() {}, mudou() {} };
  let h = TA.tela(C); assert.match(h, /Depois do Calcular/); assert.match(h, /Aporte do mês/);
  const p = { aporte: 3000, minimo: 1, minRem: 0, folga: 60 }; A.guardarPlano(d, A.calcular(d, p), p, '2026-12-22');
  h = TA.tela(C); assert.match(h, /Total do aporte/); assert.match(h, /Cripto \(BTC\)/); assert.match(h, /data-ap="aportar:TOTS3"/);
  d.carteiraPlano.linhas.forEach((l) => { A.aportar(d, l.ticker, l.qtd || 0, l.aporte, '2026-12-22'); });
  h = TA.tela(C); assert.match(h, /Aporte concluído/); assert.match(h, /✓ comprado/);
});
test('transferência de aporte descartado, sem compras, vai para o aporte anterior e não aparece como sobra', () => {
  const d = dados();
  d.carteiraRendimentos.push({ aporte: 'Aporte 2026-12-19', rendBR: 400, rendUS: 0 }, { aporte: 'Aporte 2026-12-22', rendBR: 0, rendUS: 0, descartado: true, aporteValor: 4.78 });
  d.carteiraCompras.push({ ticker: 'TOTS3', classe: 'Ações Nacionais', qtd: 100, valor: 3000, data: '2026-12-21', aporte: 'Aporte 2026-12-19' }, { ticker: 'BTC', classe: 'Criptomoedas', qtd: 0.005, valor: 1000, data: '2026-12-19', aporte: 'Aporte 2026-12-19' });
  d.carteiraTransferencias.push({ data: '2026-12-22', valor: 4.78, aporte: 'Aporte 2026-12-22' });
  const det = A.saidasBR(d);
  assert.ok(!det.some((e) => /Na corretora/.test(e.rot)), JSON.stringify(det));
  assert.ok(Math.abs(det.reduce((a, x) => a + x.v, 0) - (3600 + 4.78)) < 0.01);
});
