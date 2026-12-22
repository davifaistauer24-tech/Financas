// Fluxos (itens 20–42 da revisão de design): fatura do mês num toque, cartões vindos da configuração,
// renda com tipo, links da Virada, nomes novos e diálogos do app. Dados sintéticos.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const Cartoes = src('cartoes.js');

// ---------- item 32: marcar a fatura do mês inteira ----------
function estadoCartao() {
  const dados = {
    gastos: [
      { data: '2026-11-20', desc: 'Mercado', valor: 100, forma: 'Cartão Azul', idCartao: 'C000001' },
      { data: '2026-11-25', desc: 'Farmácia', valor: 50.5, forma: 'Cartão Azul', idCartao: 'C000002' },
      { data: '2026-12-02', desc: 'Padaria', valor: 20, forma: 'Cartão Azul', idCartao: 'C000003' },
      { data: '2026-12-03', desc: 'Livro', valor: 80, forma: 'Cartão Azul', idCartao: 'C000004' },
      { data: '2026-12-04', desc: 'Estorno', valor: -10, forma: 'Cartão Azul', idCartao: 'C000005' },
      { data: '2026-12-05', desc: 'Cinema', valor: 30, forma: 'Cartão Verde', idCartao: 'C000006' },
    ],
    cartoesCfg: { cartoes: ['Azul', 'Verde'], debito: [] },
    cartoes: { pagamentos: [{ cod: 'P1', data: '2026-11-30', cartao: 'Azul', valor: 100 }], alocacoes: [{ pg: 'P1', id: 'C000001', valor: 100, snap: 100 }], conferencias: [] },
  };
  const S = Cartoes.carregar(dados, '2026-12-14');
  const L = Cartoes.listaCartao(S, 'Azul', { tudo: true });
  return { dados, S, L };
}

test('fatura do mês: conta só as compras em aberto do mês, com estorno', () => {
  const { L } = estadoCartao();
  const nov = Cartoes.abertosDoMes(L.itens, '2026-11', L.sel);
  assert.deepEqual(nov.ids, ['C000002']);
  assert.equal(nov.total, 50.5);
  const dez = Cartoes.abertosDoMes(L.itens, '2026-12', L.sel);
  assert.equal(dez.n, 3);
  assert.equal(dez.total, 90);
  assert.equal(dez.todas, false);
});

test('fatura do mês: um toque marca todas, o segundo desmarca, e o rodapé soma igual a marcar uma por uma', () => {
  const { S, L } = estadoCartao();
  const sel1 = Cartoes.marcarMes(L.itens, '2026-12', L.sel);
  assert.equal(Cartoes.abertosDoMes(L.itens, '2026-12', sel1).todas, true);
  assert.equal(sel1.C000002, false, 'outro mês não muda');
  assert.equal(sel1.C000001, true, 'a já paga continua marcada');
  const um = Object.assign({}, L.sel, { C000003: true, C000004: true, C000005: true });
  assert.deepEqual(Cartoes.totais(S, 'Azul', L.itens, sel1), Cartoes.totais(S, 'Azul', L.itens, um));
  assert.equal(Cartoes.totais(S, 'Azul', L.itens, sel1).novos, 90);
  const sel2 = Cartoes.marcarMes(L.itens, '2026-12', sel1);
  assert.equal(sel2.C000003, false);
  assert.equal(sel2.C000001, true);
  assert.notEqual(sel1, L.sel, 'não altera a seleção original');
});

test('fatura do mês: salvar depois de marcar tudo paga as compras e o desfazer devolve', () => {
  const { dados, S, L } = estadoCartao();
  const sel = Cartoes.marcarMes(L.itens, '2026-12', L.sel);
  const r = Cartoes.salvar(S, 'Azul', L.itens, sel, 90);
  assert.equal(r.ok, true);
  const S2 = Cartoes.carregar(dados, '2026-12-14');
  ['C000003', 'C000004', 'C000005'].forEach((id) => assert.ok(Cartoes.quitada(S2.compras[S2.idx[id]]), id));
  const cod = dados.cartoes.pagamentos[dados.cartoes.pagamentos.length - 1].cod;
  Cartoes.desfazerPagamento(S2, cod);
  const S3 = Cartoes.carregar(dados, '2026-12-14');
  assert.equal(Cartoes.quitada(S3.compras[S3.idx.C000004]), false);
});

// ---------- item 36: cartões vêm da configuração ----------
const Motor = src('engine.js');
const Parcelas = src('parcelas.js');
const NG = src('novogasto.js');
function dadosCartoes(cfg) {
  return {
    versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [], entradas: { ajuste: {}, pago: {} }, cartoes: { pagamentos: [], alocacoes: [], conferencias: [] },
    caixinhas: [], caixinhasPct: [], caixinhasSaldo: [],
    renda: [{ data: '2026-11-05', desc: 'Salário', valor: 4000, situacao: 'Real', pctInvestir: 0.1 }],
    gastos: [
      { data: '2026-11-06', desc: 'Mercado', valor: 100, forma: 'Cartão Azul', precisava: 'Sim' },
      { data: '2026-11-07', desc: 'Farmácia', valor: 40, forma: 'Cartão Verde', precisava: 'Sim' },
      { data: '2026-11-08', desc: 'Lanche', valor: 25, forma: 'Cartão Roxo', precisava: 'Não' },
      { data: '2026-11-09', desc: 'Feira', valor: 30, forma: 'PIX', precisava: 'Sim' },
    ],
    cartoesCfg: cfg,
  };
}
test('painel mensal: um valor por cartão (porCartao) e a fatura soma todos', () => {
  const R = Motor.calcular(dadosCartoes({ cartoes: ['Azul', 'Verde', 'Roxo'], debito: [] }), '2026-12-14');
  const l = R.painel.find((x) => x.mes === '2026-11');
  assert.deepEqual(l.porCartao, { Azul: 100, Verde: 40, Roxo: 25 });
  assert.equal(l.faturaEsperada, 165);
  assert.equal(l.cartaoBTG + l.cartaoNubank, 165, 'campos antigos continuam (compatibilidade)');
});
test('painel mensal: com BTG e Nubank o resultado é o mesmo de antes', () => {
  const d = dadosCartoes(undefined);
  d.gastos = [{ data: '2026-11-06', desc: 'A', valor: 70, forma: 'Cartão BTG', precisava: 'Sim' }, { data: '2026-11-07', desc: 'B', valor: 30, forma: 'Cartão Nubank', precisava: 'Sim' }];
  const l = Motor.calcular(d, '2026-12-14').painel.find((x) => x.mes === '2026-11');
  assert.equal(l.porCartao.BTG, l.cartaoBTG);
  assert.equal(l.porCartao.Nubank, l.cartaoNubank);
});
test('trocar cartão das parcelas usa os cartões configurados', () => {
  const d = { gastos: [{ data: '2026-12-01', desc: 'TV (1/2)', valor: 100, forma: 'Cartão Azul' }, { data: '2027-01-01', desc: 'TV (2/2)', valor: 100, forma: 'Cartão Azul' }], cartoesCfg: { cartoes: ['Azul', 'Verde', 'Roxo'], debito: [] } };
  const ids = [0, 1].map((i) => d.gastos[i]);
  const ds = Parcelas.cartaoDestino(d, { ids: [], cod: '' }) || null;
  assert.equal(ds, null, 'sem parcelas não há destino');
  // grupo pelas linhas: usa a mesma busca do app (lista de IDs vinda de Cartoes.parcelas)
  Cartoes.atribuirIDs(d);
  const P = Cartoes.parcelas(Cartoes.carregar(d, '2026-12-14'))[0];
  const dest = Parcelas.cartaoDestino(d, P);
  assert.equal(dest.novo, 'Cartão Verde');
  assert.deepEqual(dest.outros, ['Cartão Verde', 'Cartão Roxo']);
  const r = Parcelas.trocarCartao(d, P, 'Cartão Roxo');
  assert.equal(r.ok, true);
  assert.ok(ids.every((g) => g.forma === 'Cartão Roxo'));
  const dois = { gastos: [{ data: '2026-12-01', desc: 'TV (1/2)', valor: 100, forma: 'Cartão Nubank' }, { data: '2027-01-01', desc: 'TV (2/2)', valor: 100, forma: 'Cartão Nubank' }] };
  Cartoes.atribuirIDs(dois);
  assert.equal(Parcelas.cartaoDestino(dois, Cartoes.parcelas(Cartoes.carregar(dois, '2026-12-14'))[0]).novo, 'Cartão BTG');
});
test('novo gasto: formas padrão vêm da configuração padrão dos cartões', () => {
  assert.deepEqual(NG.FORMAS, Cartoes.formas({}));
  const app = ler('app.js');
  assert.ok(!/'BTG'|'Cartão BTG'|'Cartão Nubank'|\['BTG'|<th>BTG<\/th>/.test(app), 'app.js sem BTG/Nubank fixos');
});

// ---------- item 34: links da Virada ----------
test('virada: Depósitos nas caixinhas abre Caixinhas na aba Depósitos e o investimento abre o Aporte do mês', () => {
  const TV = src('tela_virada.js');
  const E = { aba: 'virada', hoje: '2026-12-02', cxTela: { sub: 'caixinhas', sel: 'Casa' } };
  let desenhou = 0;
  const C = { E, render: () => { desenhou++; } };
  assert.equal(TV.acao(C, 'cx:aportes'), true);
  assert.equal(E.aba, 'caixinhas');
  assert.equal(E.cxTela.sub, 'aportes');
  assert.equal(E.cxTela.sel, '');
  assert.deepEqual(E.veioDe, { de: 'virada', para: 'caixinhas' });
  assert.equal(desenhou, 1);
  const t = ler('tela_virada.js');
  assert.match(t, /aportes: \['vir', 'cx:aportes'\]/);
  assert.match(t, /invest: \['ir', 'aporte'\]/);
});

test('virada: o passo do salário abre o formulário de renda direto', () => {
  const TV = src('tela_virada.js');
  const E = { aba: 'virada', hoje: '2026-12-02' };
  let abriu = 0;
  TV.acao({ E, render: () => {}, abrirRenda: () => { abriu++; } }, 'renda');
  assert.equal(E.aba, 'lancamentos');
  assert.equal(E.lista, 'renda');
  assert.equal(abriu, 1);
});

// ---------- itens 38 e 39: nomes novos só na tela (chaves e rotas iguais) ----------
test('nomes: Orçamento do mês, Gastos programados, Depósitos e Divisão da renda, com as mesmas rotas', () => {
  const app = ler('app.js'), cx = ler('tela_caixinhas.js');
  assert.match(app, /plano: 'Orçamento do mês'/);
  assert.match(app, /planej: 'Gastos programados'/);
  assert.match(app, /\['plano', 'Previsto'\]/);
  assert.match(cx, /aba\('aportes', 'Depósitos'\)/);
  assert.match(cx, /aba\('planejar', 'Divisão da renda'\)/);
  assert.doesNotMatch(app + cx, /'Plano do mês'|'Gastos planejados'|'Planejar %'|'Plano futuro'/);
  assert.match(app, /planejar: 'painel'/);                // v0.91 · a aba Planejar saiu; o endereço antigo abre o Hoje
});

// ---------- itens 35 e 41: renda e entradas com tipo ----------
const Rendas = src('rendas.js');
test('renda: Salário e Extra vão para a renda, Reembolso e Outra entrada para as entradas', () => {
  const d = { renda: [{ data: '2026-11-05', desc: 'Salário', valor: 3000, situacao: 'Real', pctInvestir: 0.2 }], ganhos: [] };
  assert.equal(Rendas.gravar(d, { tipo: 'Salário', desc: '', valor: '3.100,50', data: '2026-12-05', pct: '' }, '2026-12-14').lista, 'renda');
  assert.equal(Rendas.gravar(d, { tipo: 'Extra', desc: 'Freela', valor: '500', data: '2026-12-10', pct: '100' }, '2026-12-14').lista, 'renda');
  assert.equal(Rendas.gravar(d, { tipo: 'Reembolso', desc: 'Empresa', valor: '80', data: '', obs: 'táxi' }, '2026-12-14').lista, 'ganhos');
  assert.equal(Rendas.gravar(d, { tipo: 'Outra entrada', desc: 'Presente', valor: '50', data: '2026-12-01' }, '2026-12-14').lista, 'ganhos');
  assert.deepEqual(d.renda.map((r) => [r.data, r.desc, r.valor, r.tipo, r.pctInvestir]), [
    ['2026-11-05', 'Salário', 3000, undefined, 0.2], ['2026-12-05', 'Salário', 3100.5, 'Salário', null], ['2026-12-10', 'Freela', 500, 'Extra', 1]]);
  assert.deepEqual(d.ganhos.map((g) => [g.data, g.desc, g.valor, g.tipo, g.obs]), [['2026-12-14', 'Empresa', 80, 'Reembolso', 'táxi'], ['2026-12-01', 'Presente', 50, 'Outra entrada', '']]);
});

test('renda: validações viram mensagem com o campo, sem gravar', () => {
  const d = { renda: [], ganhos: [] };
  assert.deepEqual(Rendas.gravar(d, { tipo: 'Extra', desc: '', valor: '10' }, '2026-12-14'), { erro: 'Escreva a descrição.', campo: 'desc' });
  assert.equal(Rendas.gravar(d, { tipo: 'Salário', desc: 'Salário', valor: 'abc' }, '2026-12-14').campo, 'valor');
  assert.equal(Rendas.gravar(d, { tipo: 'Reembolso', desc: 'X', valor: '0' }, '2026-12-14').campo, 'valor');
  assert.equal(Rendas.gravar(d, { tipo: 'Extra', desc: 'X', valor: '10', pct: '150' }, '2026-12-14').campo, 'pct');
  assert.equal(d.renda.length + d.ganhos.length, 0);
});

test('renda: editar mantém os outros campos e a lista; entradas antigas sem tipo continuam com rótulo', () => {
  const d = { renda: [{ data: '2026-12-05', desc: 'Salário', valor: 3000, situacao: 'Projetado', pctInvestir: 0.25, id: 7 }], ganhos: [{ data: '2026-12-02', desc: 'A mais no acerto: pizza', valor: 5, obs: '' }, { data: '2026-12-03', desc: 'Rendimento: Casa', valor: 2, obs: '' }, { data: '2026-12-04', desc: 'Venda', valor: 9, obs: '' }] };
  Rendas.gravar(d, { tipo: 'Salário', desc: 'Salário', valor: '3200', data: '2026-12-05', pct: '25' }, '2026-12-14', 0);
  assert.deepEqual(d.renda[0], { data: '2026-12-05', desc: 'Salário', valor: 3200, situacao: 'Real', pctInvestir: 0.25, id: 7, tipo: 'Salário' });   // v1.18 · o dia já chegou: salvar confirma que entrou
  assert.deepEqual(d.ganhos.map((g) => Rendas.rotulo(g, true)), ['reembolso', 'rendimento', 'entrada']);
  assert.equal(Rendas.rotulo({ desc: 'Salário' }, false), '');
  assert.equal(Rendas.rotulo({ desc: '13º' }, false), 'extra');
  assert.equal(Rendas.tipoDaRenda({ desc: 'Pagamento', tipo: 'Salário' }), 'Salário');
});

test('extrato › renda: salário, extra e entradas na mesma lista, com o rótulo do tipo', () => {
  global.Rendas = Rendas;
  const TE = src('tela_extrato.js');
  const E = { hoje: '2026-12-14', mes: '2026-12', busca: '', rPer: 'mes', lista: 'renda',
    dados: { renda: [{ data: '2026-12-05', desc: 'Salário', valor: 3000 }, { data: '2026-12-08', desc: 'Bônus', valor: 400, tipo: 'Extra' }], ganhos: [{ data: '2026-12-09', desc: 'Empresa', valor: 80, tipo: 'Reembolso' }] } };
  const h = TE.html({ E, esc: (s) => String(s), nomeMes: (m) => m, dataBR: (x) => x });
  assert.match(h, /Bônus<\/span><span class="ex-pl rot">extra<\/span>/);
  assert.match(h, /Empresa<\/span><span class="ex-pl rot">reembolso<\/span>/);
  assert.match(h, /3 entradas/);
});

test('acertos: só dívidas entre pessoas (sem a aba Outras entradas)', () => {
  const t = ler('tela_acertos.js');
  assert.match(t, /const abas = \['Me devem', 'Eu devo', 'Pessoas'\];/);
  assert.doesNotMatch(t, /'gadd'|confirm\(/);
});

// ---------- item 42: a Virada mostra as pendências do mês que fecha ----------
test('virada: lista as pendências (com Resolver) sem repetir o "Foi gasto?"', () => {
  const Motor = src('engine.js'); global.Motor = Motor;
  const TV = src('tela_virada.js');
  const dados = { versao: 1, gastos: [
    { data: '2026-11-20', desc: 'Mercado', valor: 100, precisava: '', forma: 'PIX', obs: '' },
    { data: '2026-11-21', desc: 'Coisa', valor: 10, precisava: 'Sim', forma: 'Boleto estranho', obs: '' },
  ], renda: [{ data: '2026-11-05', desc: 'Salário', valor: 3000, situacao: 'Real', pctInvestir: 0.2 }, { data: '2026-12-05', desc: 'Salário', valor: 3000, situacao: 'Real', pctInvestir: 0.2 }],
  entradas: { ajuste: {}, pago: {} }, ganhos: [], caixinhas: [], caixinhasPct: [], planoCongelado: [], percentuais: [], faseProj: '', caixinhasSaldo: [], acertos: [], cartoes: { pagamentos: [], alocacoes: [], conferencias: [] } };
  const E = { dados, hoje: '2026-12-02', res: Motor.calcular(dados, '2026-12-02') };
  const C = { E, esc: (s) => String(s), brl: (v) => 'R$ ' + Math.round(v), pct: (v) => Math.round(v * 100) + '%', MESES: ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'], mesCurto: (m) => m, dataBR: (x) => x, nomeMes: (m) => m };
  const h = TV.tela(C);
  assert.match(h, /Pendências antes de fechar/);
  assert.match(h, /data-ini="lancamentos"[^>]*><span class="vr-ic">[\s\S]*?forma de pagamento desconhecida/);
  assert.doesNotMatch(h, /data-ini="virada"/);
});

// ---------- item 31 + bugs 11: sem alert/confirm/prompt do navegador ----------
test('diálogos: nenhum alert/confirm/prompt nativo no código do app', () => {
  const nativo = /(^|[^.\w$])(window\.)?(alert|confirm|prompt)\s*\(/;
  const ruins = [];
  fs.readdirSync(path.join(__dirname, '..', 'src')).filter((f) => f.endsWith('.js')).forEach((f) => {
    ler(f).split('\n').forEach((l, i) => { if (nativo.test(l.replace(/\/\/.*$/, ''))) ruins.push(f + ':' + (i + 1)); });
  });
  assert.deepEqual(ruins, []);
});

test('diálogos: Pergunta.erro escreve a mensagem no formulário, antes dos botões, e devolve false', () => {
  const P = src('pergunta.js');
  // DOM mínimo, só o que erro() usa
  const el = (tag) => ({ tagName: tag, kids: [], className: '', textContent: '', attrs: {}, parentNode: null,
    setAttribute(k, v) { this.attrs[k] = v; },
    appendChild(c) { c.parentNode = this; this.kids.push(c); return c; },
    insertBefore(c, ref) { c.parentNode = this; this.kids.splice(this.kids.indexOf(ref), 0, c); return c; },
    querySelector(sel) { const cls = sel.slice(1); const busca = (n) => { for (const k of n.kids) { if ((' ' + k.className + ' ').includes(' ' + cls + ' ')) return k; const r = busca(k); if (r) return r; } return null; }; return busca(this); } });
  const form = el('FORM'), botoes = el('DIV'); botoes.className = 'botoes'; form.appendChild(botoes);
  const antes = global.document; global.document = { getElementById: () => null, createElement: (t) => el(t.toUpperCase()) };
  try {
    assert.equal(P.erro(form, 'Valor inválido'), false);
    const s = form.querySelector('.ng-status');
    assert.ok(s); assert.equal(s.textContent, 'Valor inválido'); assert.match(s.className, /ruim/);
    assert.equal(form.kids.indexOf(s), 0);                 // antes dos botões
    P.erro(form, 'Outra');                                  // reaproveita a mesma linha
    assert.equal(form.kids.filter((k) => /ng-status/.test(k.className)).length, 1);
    P.erro(form, ''); assert.equal(s.className, 'ng-status');
  } finally { global.document = antes; }
});

// ---------- itens 26–30 e 17: código morto e dicas ----------
test('projeção de 12 meses: fica no Futuro (v0.78: aba interna e grupo Projeções), e não volta mais para o Hoje', () => {
  const a = ler('app.js');
  assert.match(a, /\['Projeções', \[\['proj', 'futuro', proj\]\]\]/);
  assert.match(a, /k: 'futuro'[^\n]*telas: \[[^\]]*'proj'/);
  assert.match(a, /\['proj', '12 meses', 'futuro'\]/);
  assert.doesNotMatch(a, /E\.aba === 'proj'\) \{ E\.aba = 'painel'/);
  assert.doesNotMatch(a, /const IC = \{|const ABAS = \[/);         // navegação antiga
  assert.doesNotMatch(a, /const pl = null/);                       // comparação com a planilha desligada
});

test('sem links "‹ Mais" escondidos e sem o painel Pareto morto', () => {
  fs.readdirSync(path.join(__dirname, '..', 'src')).filter((f) => f.endsWith('.js')).forEach((f) => {
    assert.doesNotMatch(ler(f), /so-mobile|‹ Mais/, f);
  });
  const ex = ler('explorar.js');
  assert.doesNotMatch(ex, /paretoHtml|paretoSvg|case 'pareto'/);
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'src', 'style.css'), 'utf8'), /so-mobile|\.pr-b/);
});

test('dicas: as informativas usam data-tip (aparecem no toque), não title', () => {
  const a = ler('app.js');
  assert.match(a, /<td data-tip="Vem do painel Cartões e conta">/);
  assert.match(a, /id="btExportarCsv" data-tip=/);
  ['tela_extrato.js', 'tela_planejados.js', 'tela_estrat.js', 'tendencia.js', 'explorar.js'].forEach((f) => assert.doesNotMatch(ler(f), / title="/, f));
});

test('previsão: a tabela "Todos os meses" fica dentro de .rolagem', () => {
  assert.match(ler('tela_previsao.js'), /<h3>Todos os meses<\/h3><div class="rolagem"><table>[\s\S]*?<\/table><\/div><p class="peq">Erro médio/);
});

// ---------- item 20: visual do Novo gasto sem mexer na data do computador ----------
test('novo gasto: fichas de 44px, valor grande e seletor Gasto | Renda; o bloco de data do computador fica igual', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'style.css'), 'utf8');
  assert.match(css, /\.ng \.seg:not\(\.ng-cxq\) \.btn \{[^}]*min-height: 44px/);
  assert.match(css, /\.ng-valor input \{[^}]*font-size: 28px; font-weight: 800/);
  assert.match(css, /\.ng-modo button \{[^}]*min-height: 44px/);
  // as regras do bloco −1 / data / +1 / Hoje continuam as mesmas
  assert.match(css, /\.ng-data \{ display: flex; gap: 6px; \}\n\.ng-data input \{ flex: 1; min-width: 0; \}/);
  assert.match(css, /\.ng-data \.btn \{ padding: 0 12px; min-height: 46px; \}/);
  assert.equal((css.match(/\.ng-data\b/g) || []).length, 7);
  assert.match(ler('tela_novogasto.js'), /<div class="ng-data"><button type="button" class="btn" data-dia="-1">−1<\/button><input name="data" type="date" value="\$\{valor\}"><button type="button" class="btn" data-dia="1">\+1<\/button><button type="button" class="btn" data-dia="0">Hoje<\/button><\/div>/);
});
