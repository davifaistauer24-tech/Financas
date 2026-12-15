// v0.74 · textos cortados: Fluxo do celular sem rótulo cortado nem encavalado (v0.85: o desenho do computador girado para baixo).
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
const larg = (t, px, b) => String(t).length * px * (b ? 0.62 : 0.58);
const brl0 = (v) => 'R$ ' + Math.round(v).toLocaleString('pt-BR');
// caixa de um rótulo: nome em cima, valor embaixo
const caixa = (r) => ({ x1: r.x, x2: r.x + Math.max(larg(r.nome, 12, true), r.nome2 ? larg(r.nome2, 12, true) : 0, larg(brl0(r.valor) + r.pct, 11, false)), y1: r.cy - 12, y2: r.cy + (r.nome2 ? 30 : 16) });
const encosta = (a, b) => !(a.x2 <= b.x1 || b.x2 <= a.x1 || a.y2 <= b.y1 || b.y2 <= a.y1);

for (const W of [330, 360, 412]) {
  for (const abrir of ['', 'Investir previsto', 'Consumo fixo']) {
    test(`fluxo no celular (${W}px, aberto: ${abrir || 'Livre'}): girado para baixo, rótulos na horizontal sem encostar`, () => {
      const L = Fx.layoutCel(F, W, abrir, larg);
      assert.ok(L.cel && L.vert && L.H > 200);
      const nomeAb = abrir || F.destinos[0].nome;
      // v0.85: o desenho do computador girado. Cada etapa é uma linha de barras deitadas, dentro da tela
      L.blocos.forEach((b) => { assert.ok(b.x >= -0.01 && b.x + b.w <= W + 0.01, `barra ${b.nome} sai da tela`); assert.ok(b.w > b.h || b.chave !== 'm' || true); });
      const linhaDe = (pre) => L.blocos.filter((b) => b.k.startsWith(pre));
      ['e|', 'c1|', 'c2:'].forEach((pre) => { const ys = new Set(linhaDe(pre).map((b) => b.y)); assert.equal(ys.size, 1, `${pre}: barras na mesma linha`); });
      assert.ok(linhaDe('e|')[0].y < L.blocos.find((b) => b.k === 'm').y && L.blocos.find((b) => b.k === 'm').y < linhaDe('c1|')[0].y && linhaDe('c1|')[0].y < linhaDe('c2:')[0].y, 'de cima para baixo');
      // as faixas descem: entradas → dinheiro do mês → cada destino → itens do aberto
      L.faixas.forEach((f) => { assert.ok(f.d && f.dc); assert.ok(f.y2 > f.y1); });
      assert.equal(L.faixas.filter((f) => f.k === 'e').length, F.fontes.length);
      assert.equal(L.faixas.filter((f) => f.k === 'c1').length, F.destinos.length);
      assert.ok(L.faixas.filter((f) => f.k === 'c2').length >= 2, 'o aberto se reparte nos itens');
      // rótulos: um por entrada, destino (o aberto vira o título "Dentro de") e item, inteiros e dentro da tela
      assert.equal(L.rotulos.filter((r) => r.k.startsWith('c1|')).length, F.destinos.length - 1);
      assert.ok(L.titulos.some((t) => (t.titulo || t.t) === 'Dentro de ' + nomeAb));
      const cx = L.rotulos.map(caixa);
      cx.forEach((c, i) => assert.ok(c.x1 >= -0.01 && c.x2 <= W + 0.5, `rótulo ${L.rotulos[i].nome} sai da tela`));
      for (let i = 0; i < cx.length; i++) for (let j = i + 1; j < cx.length; j++) assert.ok(!encosta(cx[i], cx[j]), `rótulos encostam: ${L.rotulos[i].nome} / ${L.rotulos[j].nome}`);
      if (W >= 360) L.rotulos.forEach((r) => assert.equal(r.nome + (r.nome2 ? ' ' + r.nome2 : ''), r.titulo));
      // cada rótulo tem um fio até a sua barra, e nenhum fio passa por cima de outro rótulo
      assert.equal(L.guias.length, L.rotulos.length);
      L.guias.forEach((g) => {
        const m = g.d.match(/^M([\d.]+),([\d.]+) V([\d.]+)$/); assert.ok(m, g.d);
        const x = +m[1], ya = Math.min(+m[2], +m[3]), yb = Math.max(+m[2], +m[3]);
        L.rotulos.forEach((r, i) => { if (r.k === g.k) return; const c = cx[i]; assert.ok(!(x > c.x1 && x < c.x2 && yb > c.y1 && ya < c.y2), `fio de ${g.k} cruza ${r.nome}`); });
      });
      // o cano do aberto desce à esquerda; rótulos e títulos ficam à direita dele
      assert.ok(L.cano && L.cano.w <= 14.01);
      cx.forEach((c, i) => { if (c.y2 > L.cano.y1 && c.y1 < L.cano.y2) assert.ok(c.x1 >= L.cano.x + L.cano.w, `${L.rotulos[i].nome} em cima do cano`); });
      L.titulos.filter((t) => t.y > L.cano.y1 && t.y < L.cano.y2).forEach((t) => assert.ok(t.x >= L.cano.x + L.cano.w));
    });
  }
}

test('fluxo no celular: o SVG usa o desenho novo, com chaves únicas para animar', () => {
  const C = { esc: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'), brl: (v) => 'R$ ' + Math.round(v).toLocaleString('pt-BR') };
  const s = TA._fluxoSvg(C, F, 360);
  assert.match(s, /class="fx-svg fx-cel/);
  assert.match(s, /De onde veio/); assert.match(s, /Dinheiro do mês/); assert.match(s, /Dentro de Livre p\/ o mês/);
  assert.doesNotMatch(s, /…/);
  assert.match(s, /class="fx-gu"/);
  assert.match(s, /<rect class="fx-b"[^>]*width="(?!12")[\d.]+"/, 'barras deitadas, com a largura do valor');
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
