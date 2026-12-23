// v1.23 · oitava busca: dois aparelhos, "Na conta", curva da Projeção e miudezas (dados inventados)
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..'), ler = (f) => fs.readFileSync(path.join(raiz, 'src', f), 'utf8'), m = (f) => require('../src/' + f + '.js');
const Motor = m('engine'), S = m('sincro'), J = m('juntar'), Ap = m('aporte'), Uso = m('uso'), Mi = m('micro_app'), app = ler('app.js');
const H = '2026-12-22', copia = (x) => JSON.parse(JSON.stringify(x));
const base = (o) => Object.assign({ versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [], entradas: { ajuste: {}, pago: {} }, cartoes: { pagamentos: [], alocacoes: [], conferencias: [] },
  premissas: { cvMeses: 6 }, renda: [], cxOpcoes: {}, caixinhas: [], caixinhasPct: [], caixinhasSaldo: [], caixinhasSaidas: [], caixinhasDela: [], gastos: [], assinaturas: [] }, o || {});
// o banco (jsonb) devolve as chaves em outra ordem
const virar = (x) => (Array.isArray(x) ? x.map(virar) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).reverse().map((k) => [k, virar(x[k])])) : x);

test('abrir o app sem mudar nada não reenvia tudo: a ordem das chaves que a nuvem devolve não é mudança', () => {
  const d = base({ gastos: [{ uid: 'a', data: H, desc: 'Pão', valor: 5, forma: 'Pix' }] });
  assert.ok(S.iguais(d, virar(d)));
  assert.ok(!S.iguais(d, virar(Object.assign(copia(d), { gastos: [] }))));
  const x = copia(d); x.gastos[0].valor = 6; assert.ok(!S.iguais(d, virar(x)));
});

test('janela aberta: a nuvem espera ela fechar, e o Novo gasto não espera', () => {
  const i = app.indexOf('const janelaPresa = '), corpo = app.slice(i, app.indexOf('\n', i));
  const presa = (ds) => new Function('document', corpo + '; return janelaPresa();')({ querySelectorAll: () => ds });
  const dlg = (open, novo) => ({ open, querySelector: () => (novo ? {} : null) });
  assert.equal(presa([]), false); assert.equal(presa([dlg(false)]), false); assert.equal(presa([dlg(true)]), true); assert.equal(presa([dlg(true, true)]), false);
  const f = app.slice(app.indexOf('async function aplicarDecisao'), app.indexOf('async function usarJuntado'));
  assert.ok(f.indexOf('janelaPresa()') > 0 && f.indexOf('janelaPresa()') < f.indexOf('usarRemoto(r)'), 'confere antes de trocar os dados');
  assert.match(f, /janelaPresa\(\)\) \{ sinalEspera = true;/);
});

test('Na conta: fatura que não cabe no mês seguinte inteiro continua descontada certo', () => {
  const renda = ['2026-11', '2026-12'].map((k) => ({ data: k + '-05', desc: 'Salário', valor: 1000, situacao: 'Real', pctInvestir: 0 }));
  const d = base({ renda, gastos: [{ data: '2026-11-10', desc: 'Conserto', valor: 5000, forma: 'Cartão', precisava: 'Sim', obs: '' }] });
  const r = Motor.calcular(d, H), l = r.painel.find((x) => x.mes === '2026-12');
  assert.ok(Math.abs(l.adiante - 3000) < 0.01, 'dezembro empurra 3.000 para janeiro, veio ' + l.adiante);
  assert.ok(Math.abs(r.painel.find((x) => x.mes === '2026-11').adiante - 4000) < 0.01);
});

test('uma compra de investimento em cada aparelho junta sozinha, e a linha do mês não duplica', () => {
  const compra = (id, v) => ({ id, uid: 'c' + id, data: '2026-12-1' + id, ticker: 'AAA', classe: 'Ações', qtd: 1, valor: v });
  const linha = (v, uid) => ({ uid, data: '2026-12-10', desc: Ap.DESC_APORTES, valor: v, precisava: '', forma: 'Investimento', obs: '' });
  const b = base({ gastos: [linha(100, 'z')], carteiraCompras: [compra(1, 100)] }), a = copia(b), r = copia(b);
  a.gastos[0].valor = 150; a.carteiraCompras.push(compra(2, 50)); r.gastos[0].valor = 170; r.carteiraCompras.push(compra(3, 70));
  const j = J.juntar(b, a, r); assert.deepEqual(j.conflitos, []); assert.ok(j.ok); assert.equal(j.dados.gastos.length, 1);
  // valor diferente num gasto comum continua perguntando
  [b, a, r].forEach((x) => { x.gastos[0].desc = 'Mercado'; x.gastos[0].forma = 'Pix'; }); assert.ok(!J.juntar(b, a, r).ok);
  const d = base({ carteira: { ativos: [] }, gastos: [linha(100, 'x'), linha(100, 'y')], carteiraRemessas: [{ data: '2026-12-10', enviado: 100 }] });
  Ap.sincronizarGastos(d); assert.equal(d.gastos.filter((g) => g.desc === Ap.DESC_APORTES).length, 1);
});

test('uso do app: a tela que só tem tempo não aparece como "undefined"', () => {
  const uso = { a: { tipo: 'celular', desde: '2026-12-22', semanas: { '2026-12-21': { aberturas: 1, dias: ['2026-12-22'], telas: { config: { seg: 12 }, painel: { n: 2, seg: 5 } }, acoes: {}, janelas: {} } } } };
  const r = Uso.resumo(uso, H, ['config', 'painel', 'plano']);
  assert.deepEqual(r.usadas.map((x) => [x.k, x.n]), [['painel', 2]]); assert.deepEqual(r.nunca, ['plano']);
});

test('importar a planilha não apaga o que só existe no app', () => {
  const i = app.indexOf('async function importarXlsm'), f = app.slice(i, app.indexOf('function baixarBackup', i));
  ['limitesGrupo', 'cartoesCfg', 'cartoesCiclo', 'notasMes', 'assMexidas', 'usoDesligado'].forEach((k) => assert.ok(f.includes("'" + k + "'"), k));
});

test('Reembolso guarda a compra escolhida, não a posição dela na lista', () => {
  const t = ler('tela_novogasto.js'); assert.match(t, /const g = reembLista\[i\]/); assert.ok(!/E\.dados\.gastos\[i\]/.test(t));
});

test('teclado: o que se toca com o dedo entra no Tab e responde ao Enter e ao espaço', () => {
  ['data-mespick', 'data-acao', 'data-ct', 'data-cx', 'data-pg', 'data-ajuste'].forEach((k) => assert.ok(app.slice(app.indexOf('const TECLA = '), app.indexOf('function comTeclado')).includes("'" + k + "'"), k));
  assert.match(app, /seguro\(\(\) => comTeclado\(root\), null\)/);
});

// ---------- curva da Projeção (Futuro › Liberdade) ----------
const curva = () => { const r = 0.06, rm = Math.pow(1 + r, 1 / 12) - 1, x = [], b = [], ap = 1500; for (let i = 0; i <= 20; i++) { x.push(52 + i * 13); b.push(124000 * Math.pow(1 + r, i) + ap * (Math.pow(1 + rm, 12 * i) - 1) / rm); } return { x, b, r, ap, t: 12, h: 212, mx: 1740000 }; };

test('curva: chegando no topo, arrastar para a esquerda continua aumentando o aporte', () => {
  const T = Mi.trilho(curva()), k = T.fim(0), g = T.gesto(k, 0), sobe = g({ x: k.x, y: 12 });
  assert.ok(sobe > 0); let ant = sobe;
  for (let x = k.x - 5; x > 150; x -= 5) { const v = g({ x, y: 5 }); assert.ok(v > ant, 'cresce em x=' + x); ant = v; const f = T.fim(v); assert.ok(Math.abs(f.x - x) < 0.5 && f.y === 12, 'a bolinha fica embaixo do dedo'); }
});

test('curva: ida e volta no mesmo caminho, sem salto na quina, e nunca passa de R$ 50 mil', () => {
  const T = Mi.trilho(curva()), k = T.fim(0), P = [];
  for (let y = k.y; y > -40; y -= 3) P.push({ x: k.x, y }); for (let x = k.x; x > 120; x -= 3) P.push({ x, y: -40 });
  for (const [cam, volta] of [[P.concat(P.slice().reverse()), true], [P.concat(P.slice().reverse().map((p, i) => ({ x: p.x, y: p.y + i * 0.7 }))), false]]) {   // a segunda volta descendo torto
    const g = T.gesto(k, 0), v = cam.map(g); let maior = 0;
    for (let i = 1; i < v.length; i++) { const a = T.fim(v[i - 1]), b = T.fim(v[i]); maior = Math.max(maior, Math.hypot(a.x - b.x, a.y - b.y)); }
    assert.ok(maior < 6, 'maior passo da bolinha: ' + maior); if (volta) assert.ok(Math.abs(v[v.length - 1]) < 0.01);
  }
  assert.equal(T.noTopo(53), 50000);
});

test('curva: pegar a bolinha fora do centro não muda nada, e recomeçar no topo continua de onde estava', () => {
  const T = Mi.trilho(curva()), k = T.fim(0);
  assert.ok(Math.abs(T.gesto({ x: k.x - 12, y: k.y + 15 }, 0)({ x: k.x - 12, y: k.y + 15 })) < 0.01);
  const v = T.noTopo(200), f = T.fim(v); assert.ok(Math.abs(T.gesto({ x: f.x + 9, y: 20 }, v)({ x: f.x + 9, y: 20 }) - v) < 1);
});

test('curva: a página não rola com o dedo na bolinha, e a legenda não refaz o botão', () => {
  const s = ler('micro_app.js'), f = s.slice(s.indexOf('function puxaCurva'), s.indexOf('function previsaoRastro'));
  assert.match(f, /addEventListener\('touchstart'[^\n]*preventDefault\(\)[^\n]*passive: false/);
  assert.equal((f.match(/mi-pc-volta">/g) || []).length, 0); assert.equal((f.match(/cap\.innerHTML = /g) || []).length, 1, 'monta uma vez só');
  assert.match(s, /const soEnfeite = \(m\) => naViva\(m\)/);
  assert.match(ler('style.css'), /\.mi-pc-zona, svg\[data-mi="pc"\] \.mi-pc-k \{ display: block; touch-action: none; \}/);
});
