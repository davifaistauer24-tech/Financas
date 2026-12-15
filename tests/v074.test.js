// v0.74 · textos cortados: Fluxo do celular sem rótulo cortado nem encavalado (v0.80: num desenho só, com o cano).
// Rodar: node --test tests/
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Fx = require(path.join(__dirname, '..', 'src', 'fluxo.js'));
const TA = require(path.join(__dirname, '..', 'src', 'tela_analises.js'));
const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'style.css'), 'utf8');

// um mês parecido com o da tela do Davi (nomes compridos de propósito)
const F = {
  total: 9850, entrou: 9850, mFaltou: 0,
  fontes: [{ nome: 'Sobra de novembro', v: 1200, cor: 'naousado' }, { nome: 'Salário', v: 7800, cor: 'dest' }, { nome: 'Reembolsos e outras entradas', v: 850, cor: 'reemb' }],
  destinos: [{ nome: 'Livre p/ o mês', v: 3100, cor: 'livre' }, { nome: 'Investir previsto', v: 3325, cor: 'invp' }, { nome: 'Caixinha: Carro novo', v: 2385, cor: 'cx' }, { nome: 'Consumo fixo', v: 1007, cor: 'consumo' }, { nome: 'Arrasto previsto', v: 33, cor: 'ref' }],
  grupos: [{ nome: 'Mercado e padaria', v: 900 }, { nome: 'Restaurantes e delivery', v: 620 }, { nome: 'Transporte', v: 380 }, { nome: 'Livre (ainda não gasto)', v: 1200, livre: true }],
  itens: { 'Investir previsto': { 'Tesouro IPCA 2035': 2000, 'Ações': 1000, 'Reserva': 325 }, 'Consumo fixo': { Luz: 300, Internet: 120, 'Aluguel da garagem': 587 } },
};
const caixa = (r, larg) => ({ x1: r.x, x2: r.x + larg(r.nome, 12, true), y1: r.cy - 12, y2: r.cy + 15 });
const larg = (t, px, b) => String(t).length * px * (b ? 0.62 : 0.58);

for (const W of [330, 360, 412]) {
  for (const abrir of ['', 'Investir previsto', 'Consumo fixo']) {
    test(`fluxo no celular (${W}px, aberto: ${abrir || 'Livre'}): rótulos dentro da tela e sem encostar`, () => {
      const L = Fx.layoutCel(F, W, abrir, larg);
      assert.ok(L.cel && L.H > 200);
      // destinos somam o total; itens do destino aberto aparecem todos
      assert.equal(L.rotulos.filter((r) => r.k.startsWith('c1|')).length, F.destinos.length);
      const cx = L.rotulos.map((r) => caixa(r, larg));
      cx.forEach((c, i) => { assert.ok(c.x2 <= W + 0.5, `rótulo ${L.rotulos[i].nome} sai da tela`); });
      for (let i = 0; i < cx.length; i++) for (let j = i + 1; j < cx.length; j++) {
        const a = cx[i], b = cx[j];
        assert.ok(a.y2 <= b.y1 || b.y2 <= a.y1, `rótulos encostam: ${L.rotulos[i].nome} / ${L.rotulos[j].nome}`);
      }
      // nenhum nome comum fica cortado a 360px ou mais
      if (W >= 360) L.rotulos.forEach((r) => assert.equal(r.nome, r.titulo));
      // v0.80: um desenho só. Cada entrada chega ao cano, cada destino sai dele (o aberto segue no cano) e cada item do
      // aberto sai do cano dele; as faixas ficam entre o cano e os blocos, sem cruzar a coluna dos rótulos
      L.faixas.forEach((f) => { assert.ok(f.x1 >= 0 && f.x1 <= L.Tm + 0.01); assert.equal(f.x2, L.xB); assert.ok(L.xL > L.xB + L.nW); assert.ok(f.d && f.dc); });
      assert.equal(L.faixas.filter((f) => f.k === 'e').length, F.fontes.length, 'toda entrada chega ao cano');
      assert.equal(L.faixas.filter((f) => f.k === 'c1').length, F.destinos.length - 1, 'todo destino sai do cano, menos o aberto');
      assert.ok(L.tronco.length === 2, 'o cano liga as três partes');
      // os títulos ao lado do cano não encostam nos rótulos
      L.titulos.filter((t) => t.x > 0).forEach((t) => cx.forEach((c, i) => assert.ok(t.y + 4 <= c.y1 || t.y - 13 >= c.y2 || L.rotulos[i].segue, `título ${t.t} encosta em ${L.rotulos[i].nome}`)));
    });
  }
}

test('fluxo no celular: o SVG usa o desenho novo, com chaves únicas para animar', () => {
  const C = { esc: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'), brl: (v) => 'R$ ' + Math.round(v).toLocaleString('pt-BR') };
  const s = TA._fluxoSvg(C, F, 360);
  assert.match(s, /class="fx-svg fx-cel/);
  assert.match(s, /De onde veio/); assert.match(s, /Para onde foi/); assert.match(s, /Dentro de Livre p\/ o mês/);
  assert.doesNotMatch(s, /…/);
  const ks = [...s.matchAll(/data-k="([^"]*)"/g)].map((m) => m[1]);
  assert.equal(new Set(ks).size, ks.length, 'chaves repetidas');
  const sL = TA._fluxoSvg(C, F, 900);
  assert.doesNotMatch(sL, /fx-cel/);
});

const G = require(path.join(__dirname, '..', 'src', 'graf.js'));
test('Ritmo: linha alisada começa em 0, termina no gasto de hoje e nunca desce', () => {
  const inc = [0, 50, 0, 0, 320, 10, 0, 80, 0, 0, 0, 250, 40, 0, 0, 15], v = [0];
  for (let i = 1; i < inc.length; i++) v.push(v[i - 1] + inc[i]);
  const A = G.alisar(v, 3);
  assert.equal(A.v[0], 0); assert.equal(A.v[A.v.length - 1], v[v.length - 1]);
  for (let i = 1; i < A.v.length; i++) assert.ok(A.v[i] >= A.v[i - 1] - 1e-9);
  // mais lisa: a maior variação de um dia para o outro cai bastante
  const salto = (s) => Math.max(...s.slice(1).map((x, i) => x - s[i]));
  assert.ok(salto(A.v) < salto(v) / 2);
});
test('Ritmo: projeção sai com a inclinação da linha real e termina no mesmo valor', () => {
  const p = [1000, 1260]; for (let d = 2; d <= 15; d++) p.push(p[d - 1] + 45 + (d === 9 ? 400 : 0));
  for (const s0 of [0, 20, 40, 120]) {
    const q = G.emendar(p, s0, 3);
    assert.equal(q[0], p[0]); assert.equal(q[q.length - 1], p[p.length - 1]);
    for (let i = 1; i < q.length; i++) assert.ok(q[i] >= q[i - 1] - 1e-9);
    assert.ok(Math.abs((q[1] - q[0]) - s0) < Math.max(25, s0 * 0.6), `começo ${q[1] - q[0]} longe de ${s0}`);
  }
});
test('textos cortados: regras de CSS e marcação que evitam corte (v0.74)', () => {
  const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
  assert.match(css, /\.pq-nm \{[^}]*flex-wrap: wrap/); assert.doesNotMatch(css, /\.pq-nm b \{[^}]*nowrap/);
  assert.match(ler('tela_caixinhas.js'), /<em>\$\{nome\[i\]\}<\/em>/);
  assert.match(css, /\.ex-cab \{ flex-wrap: wrap; \}/);
  assert.match(css, /@container \(max-width: 560px\) \{ \.cl-w \.cal7 i\.rs/);
  assert.match(ler('tela_analises.js'), /<span class="cl-ct">Sem\.<\/span>/);
  assert.match(ler('tela_projecao.js'), /'−R\$\\u00a0' : 'R\$\\u00a0'/);
  assert.match(css, /\.g-dir \.seg-dir\.seg-graf \{ position: sticky; top: calc\(var\(--topo-h/);
  assert.match(css, /\.seg-dir\.seg-graf\.ro-d \{/);
  assert.match(ler('app.js'), /manterGrafico\(y0 < topoH \? topoH : y0\)/);
});

test('Ritmo v0.75: linha real só um pouco alisada, o gasto de cada dia continua visível', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');
  const sig = +(app.match(/const SIG_RITMO = ([\d.]+);/) || [])[1];
  assert.ok(sig > 0 && sig <= 0.8, 'sigma ' + sig);
  assert.match(app, /Graf\.alisar\([^;]*SIG_RITMO\)/);
  const inc = [0, 50, 0, 0, 320, 10, 0, 80, 0, 0, 0, 250, 40, 0, 0, 15], v = [0];
  for (let i = 1; i < inc.length; i++) v.push(v[i - 1] + inc[i]);
  const A = G.alisar(v, sig);
  // cada ponto fica perto do real: no máximo ~25% da compra do dia vizinho
  v.forEach((x, d) => assert.ok(Math.abs(A.v[d] - x) <= 0.25 * 320 + 1, `dia ${d}: ${A.v[d]} vs ${x}`));
  // o dia da compra grande continua sendo o maior salto da linha
  const saltos = A.v.slice(1).map((x, i) => x - A.v[i]);
  assert.equal(saltos.indexOf(Math.max(...saltos)), 3);
});

test('Calor v0.77: no celular, quadrados maiores e sem a coluna de totais da semana', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'style.css'), 'utf8');
  const i = css.indexOf('/* v0.77'), bloco = css.slice(i, css.indexOf('\n}\n', i));
  assert.ok(i > 0 && /@media \(max-width: 640px\)/.test(bloco));
  assert.match(bloco, /\.cl-w \.cal7\.cal8 \{ grid-template-columns: repeat\(7, minmax\(0, 1fr\)\); \}/);
  assert.match(bloco, /\.cl-w \.cal8 \.sem, \.cl-w \.cal8 \.sem-cab \{ display: none; \}/);
  assert.match(bloco, /gap: 3px; margin-left: -12px; margin-right: -12px/);
  // 7 colunas no celular: quadrado de pelo menos 38px a 330px de tela (16 + 16 de respiro, 12 devolvidos de cada lado)
  const lado = (W) => ((W - 64 + 24) - 6 * 3) / 7;
  assert.ok(lado(330) >= 38 && lado(360) >= 43, lado(330) + ' ' + lado(360));
});
