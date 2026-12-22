// v1.10 · da conta sai o total transferido para a corretora; folga no Calcular; histórico de todas as transferências
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const A = require('../src/aporte.js');
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const base = () => ({ carteira: { cfg: { aporte: 4.78 }, classes: [{ classe: 'Ações Nacionais', meta: 1, fracao: true }], cambio: { USD: 5.6 },
  ativos: [{ ticker: 'TOTS3', classe: 'Ações Nacionais', moeda: 'BRL', qtd: 10, valor: 300, nota: 1 }] },
  carteiraCompras: [], carteiraRendimentos: [], carteiraTransferencias: [] });
const comCompra = () => { const d = base();
  d.carteiraRendimentos.push({ aporte: 'Aporte 2026-12-19', rendBR: 400, rendUS: 0, aporteValor: 3000 });
  d.carteiraCompras.push({ ticker: 'TOTS3', classe: 'Ações Nacionais', qtd: 100, valor: 3395, data: '2026-12-21', aporte: 'Aporte 2026-12-19' }); return d; };
const tot = (d) => A.saidasBR(d).reduce((a, x) => a + x.v, 0);

test('aporte com transferência: sai da conta o total transferido, não quantidade × cotação', () => {
  const d = comCompra();
  assert.ok(Math.abs(tot(d) - 3000) < 0.01, 'sem transferência: compras − rendimento + sobra = aporte ' + tot(d));
  assert.strictEqual(A.registrarTransferencia(d, 3036, '2026-12-22'), '');
  assert.strictEqual(d.carteiraTransferencias[0].aporte, 'Aporte 2026-12-19', 'sem aporte em andamento vai para o último');
  assert.ok(Math.abs(tot(d) - 3036) < 0.01, String(tot(d)));
  d.carteiraTransferencias[0].valor = 2500;   // transferiu menos que a estimativa das compras: vale o transferido
  assert.ok(Math.abs(tot(d) - 2500) < 0.01, String(tot(d)));
});
test('folga: o Calcular distribui o aporte menos a folga, e a folga entra no que falta transferir', () => {
  const d = base();
  const r0 = A.calcular(d, { aporte: 1000, minimo: 1 }), r1 = A.calcular(d, { aporte: 1000, minimo: 1, folga: 30 });
  const s = (r) => r.linhas.reduce((a, l) => a + (+l.aporte || 0), 0);
  assert.ok(Math.abs(s(r0) - 1000) < 0.01 && Math.abs(s(r1) - 970) < 0.01, s(r0) + ' ' + s(r1));
  A.guardarPlano(d, r1, { aporte: 1000, minimo: 1, folga: 30 }, '2026-12-22');
  assert.strictEqual(d.carteiraPlano.folga, 30);
  assert.ok(Math.abs(A.faltaTransferir(d) - 1000) < 0.01, String(A.faltaTransferir(d)));
});
test('telas: sem campo de R$ pago; folga nos ajustes; todas as transferências com Apagar', () => {
  const s = src('tela_aporte.js');
  assert.doesNotMatch(s, /R\$ pago/); assert.match(s, /campo\('folga', 'Folga \(R\$\)'\)/);
  assert.match(s, /\(D\.carteiraTransferencias \|\| \[\]\)\.map\(\(t, i\) => \(\{ \.\.\.t, i \}\)\)\.sort/);
  assert.doesNotMatch(s, /filter\(\(t\) => t\.aporte === P\.nome\)/); assert.match(s, /data-ap="transfapaga:/);
});
