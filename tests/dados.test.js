// Perda de dados e sincronização (revisão de bugs v0.67, itens 1–10, 12 e 13). Dados sintéticos.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const S = src('sincro.js');
const Motor = src('engine.js');
global.Motor = Motor;

const gasto = (data, desc, valor, extra) => Object.assign({ data, desc, valor, precisava: 'Sim', forma: 'PIX', obs: '', idCartao: '' }, extra || {});
const dados = (gastos, extra) => Object.assign({ versao: 1, gastos, renda: [], ganhos: [], atualizadoEm: '2026-12-01T10:00:00.000Z' }, extra || {});
const appJs = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');

// ---------- 1: todo caminho que grava atualiza atualizadoEm e marca pendente; a decisão não depende do relógio ----------
test('1: no app.js não sobra nenhum "salvarLocal(); agendarEnvio()" fora do salvarEEnviar/mudou', () => {
  assert.doesNotMatch(appJs, /salvarLocal\(\);\s*(recalcular\(\);\s*|aplicarTema\(\);\s*)*agendarEnvio\(\)/);
  const chamadas = appJs.match(/agendarEnvio\(\)/g).length;   // definição + salvarEEnviar + mudou
  assert.equal(chamadas, 3);
  assert.match(appJs, /function salvarEEnviar\(tipo\) \{\n\s+E\.dados\.atualizadoEm = new Date\(\)\.toISOString\(\);/);
});
test('1: nota escrita no celular (mesmo atualizadoEm) é baixada no PC, não apagada', () => {
  const pc = dados([gasto('2026-12-01', 'Mercado', 50)]);
  const cel = dados([gasto('2026-12-01', 'Mercado', 50)], { notasMes: { '2026-12': 'nota do mês' } });   // mesmo atualizadoEm (T0)
  const dec = S.decidirSincronizar({ local: pc, remoto: { dados: cel, atualizado_em: '2026-12-02T09:00:00+00:00' }, baseRemota: '2026-12-01T10:00:01+00:00', pendente: false });
  assert.equal(dec, 'baixar');   // antes: datas iguais → não baixava, e a próxima edição do PC apagava a nota da nuvem
});
test('1: relógio adiantado no aparelho não faz a versão dele "ganhar"', () => {
  const local = dados([gasto('2026-12-01', 'A', 1)], { atualizadoEm: '2030-01-01T00:00:00.000Z' });
  const nuvem = dados([gasto('2026-12-01', 'B', 2)]);
  assert.equal(S.decidirSincronizar({ local, remoto: { dados: nuvem, atualizado_em: '2026-12-03T00:00:00+00:00' }, baseRemota: '2026-12-02T00:00:00+00:00', pendente: false }), 'baixar');
});

// ---------- 2: duas abas no mesmo navegador ----------
test('2: aba com dados velhos não passa por cima do que a outra aba gravou', () => {
  const v0 = dados([gasto('2026-12-01', 'A', 1)]);
  const ultimoDaB = JSON.stringify(v0);
  const daA = JSON.stringify(dados([gasto('2026-12-01', 'A', 1), gasto('2026-12-02', 'Feito na aba A', 9)]));
  const bEditou = dados([gasto('2026-12-01', 'A editado na B', 1)]);
  assert.equal(S.decidirGravarAba(daA, ultimoDaB, bEditou), 'conflito');
  const bSemMudar = JSON.parse(ultimoDaB); bSemMudar.atualizadoEm = '2026-12-05T00:00:00.000Z';
  assert.equal(S.decidirGravarAba(daA, ultimoDaB, bSemMudar), 'adotar');
  assert.equal(S.decidirGravarAba(ultimoDaB, ultimoDaB, bEditou), 'gravar');   // ninguém mais gravou
  assert.equal(S.decidirGravarAba(daA, undefined, bEditou), 'gravar');         // aba ainda não tinha lido
  assert.equal(S.decidirGravarAba(daA, ultimoDaB, JSON.parse(daA)), 'gravar');  // as duas chegaram ao mesmo conteúdo
});
test('2: o app ouve o evento storage e confere antes de gravar', () => {
  assert.match(appJs, /addEventListener\('storage'/);
  assert.match(appJs, /Sincro\.decidirGravarAba\(antes, ultimoLS, E\.dados\)/);
});

// ---------- 3: "falta subir" guardado; abrir não deixa a nuvem passar por cima sem perguntar ----------
test('3: estado da sincronização sobrevive a fechar o app', () => {
  const t = S.gravarEstado('u1', '2026-12-02T00:00:00+00:00', true);
  assert.deepEqual(S.lerEstado(t, 'u1'), { u: 'u1', base: '2026-12-02T00:00:00+00:00', pendente: true });
  assert.equal(S.lerEstado(t, 'outro').base, null);   // base de outro usuário não vale
  assert.equal(S.lerEstado(t, 'outro').pendente, true);
  assert.equal(S.lerEstado(S.gravarEstado('u1', 'x', 'auto')).pendente, 'auto');
  assert.deepEqual(S.lerEstado('lixo{'), { u: '', base: null, pendente: false });
  assert.equal(S.juntarPendente('auto', true), true);
  assert.equal(S.juntarPendente(true, 'auto'), true);
  assert.equal(S.juntarPendente(false, 'auto'), 'auto');
});
test('3: abrir com mudança local não enviada e nuvem mudada → pergunta (antes ficava a nuvem calada)', () => {
  const local = dados([gasto('2026-12-01', 'Feito offline', 7)]);
  const nuvem = dados([gasto('2026-12-01', 'Feito no outro', 8)]);
  const o = { local, remoto: { dados: nuvem, atualizado_em: '2026-12-03T00:00:00+00:00' }, baseRemota: '2026-12-02T00:00:00+00:00' };
  assert.equal(S.decidirSincronizar(Object.assign({ pendente: true }, o)), 'perguntar');
  assert.equal(S.decidirSincronizar(Object.assign({ pendente: 'auto' }, o)), 'baixar');   // só mudanças automáticas: refazem-se
  assert.equal(S.decidirSincronizar(Object.assign({}, o, { pendente: true, baseRemota: '2026-12-03T00:00:00.000Z' })), 'enviar');
  assert.equal(S.decidirSincronizar(Object.assign({}, o, { pendente: true, remoto: { dados: Object.assign({}, local, { atualizadoEm: 'x' }), atualizado_em: 'y' } })), 'base');
});
test('3: sem base guardada (1ª vez com esta versão) nunca troca sem cópia', () => {
  const local = dados([gasto('2026-12-01', 'A', 1)]), nuvem = dados([gasto('2026-12-01', 'B', 1)]);
  assert.equal(S.decidirSincronizar({ local, remoto: { dados: nuvem, atualizado_em: 'z' }, baseRemota: null, pendente: false }), 'baixarComCopia');
  local.atualizadoEm = '2026-12-09T00:00:00.000Z';
  assert.equal(S.decidirSincronizar({ local, remoto: { dados: nuvem, atualizado_em: 'z' }, baseRemota: null, pendente: false }), 'perguntar');
  assert.equal(S.decidirSincronizar({ local, remoto: null }), 'enviar');
  assert.equal(S.decidirSincronizar({ local: dados([]), remoto: { dados: nuvem, atualizado_em: 'z' } }), 'baixar');
});
test('3: cópias de segurança não empurram as diárias para fora', () => {
  let L = [];
  for (let i = 1; i <= 6; i++) L = S.comCopia(L, dados([gasto('2026-12-01', 'd' + i, i)]), '2026-12-0' + i);
  assert.equal(L.length, 5);
  for (let i = 1; i <= 4; i++) L = S.comCopia(L, dados([gasto('2026-12-01', 's' + i, i)]), '2026-12-07', 'antes de baixar', '10:0' + i);
  assert.equal(L.filter((b) => b.motivo).length, 3);
  assert.equal(L.filter((b) => !b.motivo).length, 5);
  assert.equal(L[0].dados.gastos[0].desc, 's4');
  assert.equal(L[0].hora, '10:04');
  assert.equal(S.temDiaria(L, '2026-12-07'), false);   // a cópia de segurança do dia não conta como a diária
  assert.equal(S.temDiaria(L, '2026-12-06'), true);
  assert.equal(S.comCopia(L, dados([]), '2026-12-08').length, L.length);   // sem gastos, sem cópia
});
test('3: antes de subir, nuvem mudada desde a base → confere (baixa e decide)', () => {
  assert.equal(S.decidirEnviar({ existeRemoto: true, remotoEm: '2026-12-03T00:00:00+00:00', baseRemota: '2026-12-02T00:00:00+00:00' }), 'conferir');
  assert.equal(S.decidirEnviar({ existeRemoto: true, remotoEm: '2026-12-02T00:00:00+00:00', baseRemota: '2026-12-02T00:00:00.000Z' }), 'enviar');
  assert.equal(S.decidirEnviar({ existeRemoto: true, remotoEm: 'x', baseRemota: null }), 'conferir');
  assert.equal(S.decidirEnviar({ existeRemoto: false }), 'enviar');
});

// ---------- 4: editar/apagar acha o lançamento de novo ----------
test('4: lista trocada com o diálogo aberto → acha o mesmo lançamento, não o do índice antigo', () => {
  const g = gasto('2026-12-05', 'Padaria', 12);
  const L0 = [gasto('2026-12-01', 'A', 1), g, gasto('2026-12-09', 'C', 3)];
  const foto = JSON.stringify(g), i = 1;
  // a sincronização trocou E.dados: objetos novos, um gasto novo antes (o índice 1 agora é outro)
  const L1 = JSON.parse(JSON.stringify([L0[0], gasto('2026-12-03', 'Novo', 5), L0[1], L0[2]]));
  assert.equal(L1[i].desc, 'Novo');                           // o código antigo gravava aqui
  assert.equal(S.acharRegistro(L1, g, foto, i), 2);
  assert.equal(S.acharRegistro(L0, g, foto, i), 1);           // nada mudou: o mesmo objeto
  const L2 = JSON.parse(JSON.stringify([L0[0], L0[2]]));      // apagado no outro aparelho
  assert.equal(S.acharRegistro(L2, g, foto, i), -1);
  const L3 = JSON.parse(JSON.stringify(L0)); L3[1].valor = 99; // mudado no outro aparelho
  assert.equal(S.acharRegistro(L3, g, foto, i), -1);
});
test('4: compra no cartão é achada pelo ID (atribuirIDs) mesmo reordenada', () => {
  const c = gasto('2026-12-05', 'Loja', 30, { forma: 'Cartão BTG', idCartao: 'C000007' });
  const L = JSON.parse(JSON.stringify([gasto('2026-12-08', 'X', 1), gasto('2026-12-01', 'Y', 2), c]));
  assert.equal(S.acharRegistro(L, c, JSON.stringify(c), 0), 2);
  L[2].valor = 31;
  assert.equal(S.acharRegistro(L, c, JSON.stringify(c), 0), -1);
});
test('4: o app usa acharRegistro em gasto, renda e entrada', () => {
  assert.equal((appJs.match(/Sincro\.acharRegistro\(E\.dados\.gastos/g) || []).length, 2);
  // v0.71: renda e entradas usam o mesmo formulário (lst() é a lista do tipo, lida na hora de gravar)
  assert.equal((appJs.match(/Sincro\.acharRegistro\(lst\(\)/g) || []).length, 2);
  assert.doesNotMatch(appJs, /gastos\.splice\(i, 1\)|renda\.splice\(i,? ?1\)|lst\.splice\(i, 1\)/);
});

// ---------- 5: checar versão sem baixar a página toda a cada volta ----------
test('5: checagem limitada por intervalo e pela marca (ETag) da página', () => {
  assert.equal(S.podeChecar(1000, 0, 60e3), true);
  assert.equal(S.podeChecar(30e3, 1000, 60e3), false);
  assert.equal(S.podeChecar(61e3 + 1000, 1000, 60e3), true);
  const h = (o) => ({ get: (k) => o[k] || null });
  assert.equal(S.marcaDaPagina(h({ etag: 'W/"abc"' })), 'W/"abc"');
  assert.equal(S.marcaDaPagina(h({ 'last-modified': 'Mon' })), 'Mon');
  assert.equal(S.marcaDaPagina(h({})), '');
  assert.equal(S.precisaBaixarPagina('W/"abc"', { marca: 'W/"abc"', versao: 'v1' }), false);
  assert.equal(S.precisaBaixarPagina('W/"abd"', { marca: 'W/"abc"', versao: 'v1' }), true);
  assert.equal(S.precisaBaixarPagina('', { marca: '', versao: 'v1' }), true);
  assert.equal(S.precisaBaixarPagina('W/"abc"', null), true);
  assert.doesNotMatch(appJs, /visibilitychange[\s\S]{0,400}versaoPublicada\(\)/);
});

// ---------- 6: virada de dia/mês com o app aberto ----------
test('6: virada de dia e de mês com o app aberto', () => {
  assert.deepEqual(S.viradaDia('2026-12-14', '2026-12-14', '2026-12'), { mudou: false, mes: '2026-12' });
  assert.deepEqual(S.viradaDia('2026-12-14', '2026-12-15', '2026-12'), { mudou: true, mes: '2026-12' });
  assert.deepEqual(S.viradaDia('2026-12-31', '2027-01-01', '2026-12'), { mudou: true, mes: '2027-01' });
  assert.deepEqual(S.viradaDia('2026-12-31', '2027-01-01', '2026-10'), { mudou: true, mes: '2026-10' });   // olhando outro mês: fica
  assert.match(appJs, /setInterval\(conferirDia, 60e3\)/);
});

// ---------- 7: quantidade com ponto ----------
test('7: quantidade "8.775" é 8,775 cotas (lerValor dava 8775)', () => {
  assert.equal(Motor.lerValor('8.775'), 8775);
  assert.equal(Motor.lerQtd('8.775'), 8.775);
  assert.equal(Motor.lerQtd('6.032'), 6.032);
  assert.equal(Motor.lerQtd('1.500'), 1.5);
  assert.equal(Motor.lerQtd('0.630'), 0.63);
  assert.equal(Motor.lerQtd('8,7748'), 8.7748);
  assert.equal(Motor.lerQtd('1.234,5'), 1234.5);
  assert.equal(Motor.lerQtd('1.234.567'), 1234567);
  assert.equal(Motor.lerQtd('12'), 12);
  assert.ok(isNaN(Motor.lerQtd('abc')));
  const ta = fs.readFileSync(path.join(__dirname, '..', 'src', 'tela_analises.js'), 'utf8');
  assert.match(ta, /qtd: lerQ\(C\.\$\('#naQt'\)\.value\)/);
  assert.match(ta, /qt = lerQ\(C\.\$\('#anQt'\)\.value\)/);
  assert.match(ta, /indexOf\('qtd:'\) === 0\) \{ const x = lerQ\(el\.value\)/);
});

// ---------- 8: formato do atualizado_em ----------
test('8: "…Z" do navegador e "…+00:00" do Postgres são o mesmo instante', () => {
  assert.equal(S.mesmoInstante('2026-12-14T12:00:00.123Z', '2026-12-14T12:00:00.123+00:00'), true);
  assert.equal(S.mesmoInstante('2026-12-14T12:00:00.123Z', '2026-12-14T12:00:00.124+00:00'), false);
  assert.equal(S.mesmoInstante('', '2026-12-14T12:00:00Z'), false);
  assert.equal(S.mesmoInstante('lixo', 'lixo2'), false);
  assert.doesNotMatch(appJs, /atualizado_em === E\.baseRemota|atualizado_em > E\.baseRemota/);
});

// ---------- 9: ETF cotado em pence ----------
test('9: ativo em GBp: editar a quantidade não multiplica o valor por 100', () => {
  global.Cotacoes = src('cotacoes.js');
  const Ca = src('carteira.js');
  const d = { carteira: { ativos: [{ classe: 'Ações', ticker: 'VUSA.L', qtd: 10, valor: 0, valorManual: '' }], classes: [{ classe: 'Ações', meta: 1 }], cambio: {} } };
  const r = Cotacoes.aplicar(d, { cot: { 'GBPBRL=X': { preco: 7, moeda: 'BRL' }, 'VUSA.L': { preco: 9000, moeda: 'GBp' } } }, '2026-12-14');
  assert.equal(r.n, 1);
  const a = d.carteira.ativos[0];
  assert.equal(a.valor, 10 * 90 * 7);          // 10 cotas × £90 × R$7
  assert.equal(a.moeda, 'GBP');
  assert.ok(Ca.definirQtd(d, 'VUSA.L', 20));
  assert.equal(a.valor, 20 * 90 * 7);          // antes: 20 × 9000 × 7 = 100× maior
});

// ---------- 10: pergunta por cima de pergunta ----------
function domFalso() {
  const d = {
    id: 'dlgPerg', open: false, _html: '', botoes: [], onclose: null, oncancel: null,
    set innerHTML(h) { this._html = h; this.botoes = [...h.matchAll(/data-i="(\d+)"/g)].map((m) => ({ dataset: { i: m[1] }, onclick: null, focus() {} })); },
    get innerHTML() { return this._html; },
    showModal() { this.open = true; },
    close() { if (!this.open) return; this.open = false; setTimeout(() => this.onclose && this.onclose(), 0); },
    querySelectorAll(s) { return s === '[data-i]' ? this.botoes : []; },
    querySelector(s) { return s === '[data-i]' ? this.botoes[0] || null : null; },
  };
  return { d, document: { getElementById: (id) => (id === 'dlgPerg' && d.criado ? d : null), createElement: () => { d.criado = true; return d; }, body: { appendChild() {} } } };
}
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
test('10: a 2ª pergunta espera a 1ª; as duas respondem (antes a 1ª ficava pendurada)', async () => {
  const f = domFalso(), docAntes = global.document; global.document = f.document;
  try {
    const P = src('pergunta.js');
    let r1 = 'nada', r2 = 'nada';
    const p1 = P.escolher({ titulo: 'Primeira', fechar: '', botoes: [{ v: 'a', t: 'A' }] }).then((v) => { r1 = v; });
    const p2 = P.escolher({ titulo: 'Segunda', fechar: '', botoes: [{ v: 'b', t: 'B' }] }).then((v) => { r2 = v; });
    await espera(5);
    assert.match(f.d.innerHTML, /Primeira/);
    f.d.botoes[0].onclick();
    await espera(5);
    assert.equal(r1, 'a');
    assert.match(f.d.innerHTML, /Segunda/);
    assert.equal(f.d.open, true);
    f.d.close();                                   // fechar sem escolher → valor de "fechar"
    await Promise.race([Promise.all([p1, p2]), espera(200)]);
    assert.equal(r2, '');
  } finally { global.document = docAntes; }
});

// ---------- 12: excluir palavra do carro e regra pede confirmação ----------
test('12: excluir palavra do carro e regra de grupo só depois de confirmar', async () => {
  const docAntes = global.document, winAntes = global.window;
  global.window = global.window || { scrollTo() {} }; global.document = global.document || { querySelector: () => null };
  global.Grupos = src('grupos.js'); global.Estrat = src('estratificacao.js');
  const TE = src('tela_estrat.js');
  const D = { gastos: [], carroPalavras: [{ palavra: 'posto', tipo: 'Combustível' }, { palavra: 'oficina', tipo: 'Manutenção' }], regrasGrupos: [{ chave: 'mercado', grupo: 'Mercado', tipo: 'Contém' }] };
  let resposta = false, perguntas = 0, mudou = 0;
  global.Pergunta = global.window.Pergunta = { confirmar: () => { perguntas++; return Promise.resolve(resposta); } };   // o módulo usa o window como root
  const C = { E: { dados: D, res: null }, mudou: () => { mudou++; }, render() {} };
  try {
    TE.acao(C, 'cdel:0'); await espera(1);
    assert.equal(perguntas, 1); assert.equal(D.carroPalavras.length, 2); assert.equal(mudou, 0);   // antes: apagava no 1º toque
    resposta = true; TE.acao(C, 'cdel:1'); await espera(1);
    assert.deepEqual(D.carroPalavras.map((x) => x.palavra), ['posto']); assert.equal(mudou, 1);
    resposta = false; TE.acao(C, 'rdel:0'); await espera(1);
    assert.equal(D.regrasGrupos.length, 1);
    resposta = true; TE.acao(C, 'rdel:0'); await espera(1);
    assert.equal(D.regrasGrupos.length, 0); assert.equal(perguntas, 4);
  } finally { delete global.Pergunta; delete global.window.Pergunta; global.document = docAntes; global.window = winAntes; }
});

// ---------- 13: apagar acerto quitado ----------
test('13: apagar acerto pode levar junto o reembolso que ele lançou; lançamentos entram na ordem de data', () => {
  const A = src('acertos.js');
  const d = { gastos: [gasto('2026-11-01', 'Jantar', 100), gasto('2026-11-20', 'Outro', 10)], ganhos: [], acertos: [] };
  A.novo(d, A.RECEBER, '2026-11-01', 'Jantar', 'Pessoa X', 50, '', '', '2026-11-05');
  A.quitar(d, d.acertos[0], 60, '2026-11-10', '2026-11-10', true);   // R$ 10 a mais vira entrada
  assert.deepEqual(d.gastos.map((g) => g.data), ['2026-11-01', '2026-11-10', '2026-11-20']);   // antes: o reembolso ia para o fim
  const L = A.ligados(d, 1);
  assert.deepEqual(L, { gastos: [1], ganhos: [0] });
  const copia = JSON.parse(JSON.stringify(d));
  A.excluir(copia, 1, false);
  assert.equal(copia.acertos.length, 0); assert.equal(copia.gastos.length, 3);   // só o registro (como antes)
  A.excluir(d, 1, true);
  assert.equal(d.acertos.length, 0);
  assert.deepEqual(d.gastos.map((g) => g.desc), ['Jantar', 'Outro']);
  assert.equal(d.ganhos.length, 0);
  // acerto 12 não leva o lançamento do acerto 1
  const e = { gastos: [gasto('2026-11-01', 'x', -5, { obs: 'reembolso de Y (acerto 1)' })], ganhos: [], acertos: [{ id: 12 }] };
  assert.deepEqual(A.ligados(e, 12).gastos, []);
});
