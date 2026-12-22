// v1.22 · telas mais simples: o que foi guardado continua no app e a poucos toques (dados inventados)
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..'), src = (f) => fs.readFileSync(path.join(raiz, 'src', f), 'utf8');
const Gaveta = require('../src/gaveta.js'), app = src('app.js');
// lê uma constante literal do app.js (listas de abas e de gráficos)
const literal = (nome, fim) => { const i = app.indexOf('const ' + nome + ' = '); assert.ok(i > 0, nome); const j = app.indexOf(fim, i); return new Function('return ' + app.slice(i + ('const ' + nome + ' = ').length, j + fim.length - 1))(); };

test('gaveta: fechada por padrão, com nome, resumo e o conteúdo dentro', () => {
  const h = Gaveta.html('t_a', 'Ajustes', 'dia 7', '<p>corpo</p>');
  assert.match(h, /^<details class="gv painel" data-gv="t_a"><summary data-abre="t_a">/);
  assert.match(h, /gv-t">Ajustes</); assert.match(h, /gv-r">dia 7</); assert.match(h, /<div class="gv-c"><p>corpo<\/p><\/div><\/details>$/);
  assert.match(Gaveta.html('t_b', 'X', '', ''), /^(?!.*gv-r)/);
  assert.match(Gaveta.html('t_c', 'X', '', '', { dentro: true, cls: 'z' }), /class="gv gv-in z"/);
});

test('gaveta: abre sozinha quando algo pede atenção, e o toque da pessoa manda depois', () => {
  assert.equal(Gaveta.aberta('t_d', true), true); assert.equal(Gaveta.aberta('t_d', false), false);
  Gaveta.marcar('t_d', false); assert.equal(Gaveta.aberta('t_d', true), false);
  Gaveta.marcar('t_d', true); assert.match(Gaveta.html('t_d', 'X', '', ''), / open>/);
});

test('abas: toda tela do Extrato e do Futuro está à vista ou no botão Análises', () => {
  const T = literal('ABAS_INT', '\n  };'), A = literal('ANALISES', '\n  };');
  Object.keys(T).forEach((s) => {
    const todas = T[s].map((x) => x[0]), guardadas = Object.keys(A[s]);
    guardadas.forEach((k) => assert.ok(todas.includes(k), 'Análises aponta para uma aba que não existe: ' + k));
    assert.ok(todas.length - guardadas.length <= 3, 'no máximo três abas à vista em ' + s);
  });
  assert.deepEqual(T.extrato.map((x) => x[0]).filter((k) => !A.extrato[k]), ['lancamentos', 'mensal', 'acertos']);
  assert.deepEqual(T.futuro.map((x) => x[0]).filter((k) => !A.futuro[k]), ['patrimonio', 'carteira', 'aporte']);
});

test('gráficos do Hoje: os oito continuam, três à vista e o resto no Mais', () => {
  const G = literal('GRAF', ']];'), M = literal('GRAF_MAIS', '] };');
  const ks = G.map((x) => x[0]); assert.equal(ks.length, 8);
  Object.keys(M).forEach((k) => assert.ok(ks.includes(k), k));
  assert.deepEqual(ks.filter((k) => !M[k]), ['grupos', 'fluxo', 'calor']);
});

test('nada sumiu: cada função guardada continua no código da sua tela', () => {
  const tem = (f, L) => { const t = src(f); L.forEach((x) => assert.ok(t.includes(x), f + ' perdeu ' + x)); };
  tem('app.js', ['data-ctop="comp"', 'data-ctop="tudo"', 'id="rtRastro"', 'btAssNova', 'id="btImportar"', 'id="btExportarCsv"', 'data-atualizarapp', 'data-temaacao']);
  tem('tela_planejados.js', ['data-pa="novo"', 'data-pa="sug"', 'data-pa="copia"', 'data-pa="copiar"']);
  tem('tela_plano.js', ['data-plin="d1"', 'data-plin="d2"']);
  tem('tela_analises.js', ['data-mi="dv"', 'data-anin="movtk"']);
  tem('tela_cv.js', ["'ass:'", "'cx:'"]);
});

test('cada gaveta tem um nome só seu', () => {
  const ks = fs.readdirSync(path.join(raiz, 'src')).filter((f) => f.endsWith('.js') && f !== 'gaveta.js').flatMap((f) => [...new Set([...src(f).matchAll(/\.html\('([^']+)'/g)].map((m) => m[1]))]);   // a mesma tela pode desenhar a gaveta em dois estados
  assert.ok(ks.length >= 18, 'achei só ' + ks.length); assert.equal(new Set(ks).size, ks.length);
  ks.forEach((k) => assert.match(k, /^[a-z]+_[a-z]+$/));
});

test('Hoje: o que decide o mês fica fora de gaveta', () => {
  // do Hoje, só o histórico da previsão, a rigidez/dias à frente e os grupos pequenos são guardados
  const hoje = [...(app + src('explorar.js')).matchAll(/\.html\('(hj_[a-z]+)'/g)].map((m) => m[1]).sort();
  assert.deepEqual(hoje, ['hj_grupos', 'hj_orc', 'hj_rastro']);
});

test('uso do app: abrir uma gaveta fica anotado com o nome dela, sem dado nenhum', () => {
  const Uso = require('../src/uso.js');
  assert.equal(Uso.nomeAcao([['abre', 'cf_dados']], '', ''), 'abre:cf_dados');
  assert.match(Gaveta.html('ct_vendo', 'X', '', ''), /<summary data-abre="ct_vendo">/);
  assert.equal(Uso.nomeAcao([['gv', 'ct_vendo']], '', ''), '');
});
