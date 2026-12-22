// v1.10 · aporte que custou mais que o previsto: valor pago de verdade no Aportar e o balanço do aporte (passou / sobrou)
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const A = require('../src/aporte.js');
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const base = () => ({ carteira: { cfg: { aporte: 4.78 }, classes: [{ classe: 'Ações Nacionais', meta: 1 }], ativos: [{ ticker: 'TOTS3', classe: 'Ações Nacionais', moeda: 'BRL' }] },
  carteiraCompras: [], carteiraRendimentos: [], carteiraTransferencias: [] });

test('balancoAporte: compras acima do aporte dão o que passou', () => {
  const d = base();
  d.carteiraRendimentos.push({ aporte: 'Aporte 2026-12-19', rendBR: 400, rendUS: 0, aporteValor: 3000 });
  d.carteiraCompras.push({ ticker: 'TOTS3', classe: 'Ações Nacionais', qtd: 100, valor: 3436, data: '2026-12-21', aporte: 'Aporte 2026-12-19' });
  const b = A.balancoAporte(d);
  assert.strictEqual(b.passou, 36); assert.strictEqual(b.sobra, 0); assert.strictEqual(b.valor, 3000);
});
test('balancoAporte: sobra quando as compras ficam abaixo', () => {
  const d = base();
  d.carteiraRendimentos.push({ aporte: 'Aporte 2026-12-19', rendBR: 400, rendUS: 0, aporteValor: 3000 });
  d.carteiraCompras.push({ ticker: 'TOTS3', classe: 'Ações Nacionais', qtd: 100, valor: 3395, data: '2026-12-21', aporte: 'Aporte 2026-12-19' });
  assert.strictEqual(A.balancoAporte(d).sobra, 5);
});
test('balancoAporte: aporte antigo sem aporteValor usa as transferências, nunca o Calcular atual (cfg)', () => {
  const d = base();
  d.carteiraRendimentos.push({ aporte: 'Aporte 2026-12-19', rendBR: 400, rendUS: 0 });
  d.carteiraCompras.push({ ticker: 'TOTS3', classe: 'Ações Nacionais', qtd: 100, valor: 3436, data: '2026-12-21', aporte: 'Aporte 2026-12-19' });
  assert.strictEqual(A.balancoAporte(d), null);   // cfg.aporte 4,78 é de outro Calcular
  d.carteiraTransferencias.push({ aporte: 'Aporte 2026-12-19', valor: 3000, data: '2026-12-19' });
  assert.strictEqual(A.balancoAporte(d).passou, 36);
});
test('o que passou já sai do Na conta pela linha Carteira: aportes', () => {
  const d = base();
  d.carteiraRendimentos.push({ aporte: 'Aporte 2026-12-19', rendBR: 400, rendUS: 0, aporteValor: 3000 });
  d.carteiraCompras.push({ ticker: 'TOTS3', classe: 'Ações Nacionais', qtd: 100, valor: 3436, data: '2026-12-21', aporte: 'Aporte 2026-12-19' });
  const tot = A.saidasBR(d).reduce((a, x) => a + x.v, 0);
  assert.ok(Math.abs(tot - 3036) < 0.01, String(tot));
});
test('Aportar usa o R$ pago quando preenchido, e o campo fica no rascunho', () => {
  const s = src('tela_aporte.js');
  assert.match(s, /data-apin="vp\./);
  assert.match(s, /valor = isFinite\(vp\) && vp > 0 \? vp : qtd \* l\.preco/);
  assert.match(s, /l\.rascunhoValor = v/);
  assert.match(s, /balancoAporte/);
});
test('aporte antigo sem valor: o app pergunta uma vez e guarda em aporteValor', () => {
  const d = base();
  d.carteiraRendimentos.push({ aporte: 'Aporte 2026-12-19', rendBR: 400, rendUS: 0 });
  d.carteiraCompras.push({ ticker: 'TOTS3', classe: 'Ações Nacionais', qtd: 100, valor: 3436, data: '2026-12-21', aporte: 'Aporte 2026-12-19' });
  assert.strictEqual(A.aporteSemValor(d), 'Aporte 2026-12-19');
  assert.strictEqual(A.definirAporteValor(d, 'Aporte 2026-12-19', 3000), '');
  assert.strictEqual(A.aporteSemValor(d), '');
  assert.strictEqual(A.balancoAporte(d).passou, 36);
  assert.match(src('tela_aporte.js'), /data-ap="balsalva:/);
});
test('transferência sem aporte em andamento vai para o último aporte e não conta em dobro com as compras', () => {
  const d = base();
  d.carteiraRendimentos.push({ aporte: 'Aporte 2026-12-19', rendBR: 400, rendUS: 0, aporteValor: 3000 });
  d.carteiraCompras.push({ ticker: 'TOTS3', classe: 'Ações Nacionais', qtd: 100, valor: 3436, data: '2026-12-21', aporte: 'Aporte 2026-12-19' });
  assert.strictEqual(A.registrarTransferencia(d, 36, '2026-12-22'), '');
  assert.strictEqual(d.carteiraTransferencias[0].aporte, 'Aporte 2026-12-19');
  const tot = A.saidasBR(d).reduce((a, x) => a + x.v, 0);
  assert.ok(Math.abs(tot - 3036) < 0.01, 'o que saiu continua sendo compras − rendimento: ' + tot);
});
test('tela Aporte mostra todas as transferências, não só as do aporte em andamento', () => {
  const s = src('tela_aporte.js');
  assert.match(s, /\(D\.carteiraTransferencias \|\| \[\]\)\.map\(\(t, i\) => \(\{ \.\.\.t, i \}\)\)\.sort/);
  assert.doesNotMatch(s, /filter\(\(t\) => t\.aporte === P\.nome\)/);
});
