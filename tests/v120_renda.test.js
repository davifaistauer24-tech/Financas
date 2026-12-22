// v1.20 · % para investir por tipo de renda, cobrança apagada que não volta e carteira igual em todas as telas (dados inventados)
const test = require('node:test'), assert = require('node:assert');
const m = (f) => require('../src/' + f + '.js');
const Motor = m('engine'), R = m('rendas'), A = m('auto'), Sa = m('saude'), Li = m('liberdade'), Ca = m('carteira'), Pa = m('patrimonio'), J = m('juntar'), V = m('virada'), PP = m('planejarpct'), Cx = m('caixinhas'), D = m('desfazer');
const H = '2026-12-22', cl = (x) => JSON.parse(JSON.stringify(x)), perto = (a, b) => assert.ok(Math.abs(a - b) < 0.006, a + ' ≠ ' + b);

function dados(renda) {
  const d = { versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [], entradas: { ajuste: {}, pago: {} },
    cartoes: { pagamentos: [], alocacoes: [], conferencias: [] }, cartoesCfg: [{ nome: 'Azul', ativo: true }], cxOpcoes: {}, assinaturas: [], assinaturasConfig: [],
    planejados: { itens: [], meses: [] }, caixinhas: [], caixinhasPct: [], caixinhasSaldo: [], caixinhasSaidas: [], caixinhasDela: [], gastos: [],
    renda: renda || ['2026-10', '2026-11', '2026-12'].map((k) => ({ data: k + '-05', desc: 'Salário', valor: 5000, situacao: 'Real', pctInvestir: 0.25 })) };
  ['2026-10', '2026-11', '2026-12'].forEach((k) => { for (let i = 1; i <= 8; i++) d.gastos.push({ data: k + '-0' + i, desc: 'Mercado', valor: 50 + i, precisava: 'Sim', forma: 'PIX', obs: '', idCartao: '' }); });
  return d;
}
const plano = (d, mes) => Motor.calcular(d, H).renda.planoInvestimentoMes(mes);
const renda = (data, desc, valor, x) => Object.assign({ data, desc, valor, situacao: 'Real', pctInvestir: null }, x);

test('salário com outro nome segue o % do salário e entra na base das caixinhas; não vai 100% para investir', () => {
  const d = dados(); d.renda[2] = renda('2026-12-05', 'Pagamento da empresa', 5400, { tipo: 'Salário' });
  const r = Motor.calcular(d, H).renda;
  perto(r.planoInvestimentoMes('2026-12').plano, 1350);
  assert.equal(r.ultimoSalarioAte('2026-12'), 5400); assert.equal(r.ultimoSalarioAte('2027-03'), 5400);
  assert.equal(r.baseCaixinhasMes('2026-12').base, 5400);
});

test('13º nunca soma no salário do mês (nem lançado como Salário) e vai 100% por padrão', () => {
  for (const desc of ['13º salário', '13o salário', 'Salário 13º', '13 salário', 'Décimo terceiro', '1ª parcela do 13°']) {
    assert.equal(R.tipoDaRenda({ desc, tipo: 'Salário' }), '13º', desc);
    const d = dados(); d.renda.push(renda('2026-12-20', desc, 3000, { tipo: 'Salário' }));
    const r = Motor.calcular(d, H).renda;
    assert.equal(r.ultimoSalarioAte('2027-01'), 5000, desc); perto(r.planoInvestimentoMes('2026-12').plano, 1250 + 3000);
  }
  for (const desc of ['Salário', 'Salário do dia 13', 'Bônus 2013', 'Freela 130']) assert.notEqual(R.tipoDaRenda({ desc }), '13º', desc);
});

test('sem % em lugar nenhum: salário 25%, o resto 100%, e a tela sabe que é o padrão', () => {
  const d = dados([renda('2026-12-05', 'Salário', 4000), renda('2026-12-10', 'Bônus', 1000)]);
  perto(plano(d, '2026-12').plano, 2000); assert.equal(plano(d, '2026-12').padrao, true);
  assert.deepEqual(R.padroes(Motor.calcular(d, H), '2026-12'), { 'Salário': 0.25, '13º': 1, 'Extra': 1 });
});

test('% de cada tipo escolhido no app vale do mês escolhido em diante; o % próprio de uma renda ganha', () => {
  const d = dados(); d.renda.push(renda('2026-11-20', '13º salário', 2000), renda('2026-12-20', '13º salário', 3000), renda('2026-12-21', 'Bônus', 1000, { pctInvestir: 0.1 }));
  const nov = plano(d, '2026-11').plano;
  assert.ok(R.definirPct(d, '13º', '2026-12', 0.5)); assert.ok(R.definirPct(d, 'Extra', '2026-12', 0));
  perto(plano(d, '2026-12').plano, 1250 + 1500 + 100); perto(plano(d, '2026-11').plano, nov);
  assert.equal(R.definirPct(d, '13º', '2026-12', 1.2), false); assert.equal(R.definirPct(d, 'Reembolso', '2026-12', 0.2), false);
  // a parte do 13º que não vai para investir entra na base das caixinhas, como já era com o % próprio
  perto(Motor.calcular(d, H).renda.baseCaixinhasMes('2026-12').extra, 1500 + 900);
});

test('% do salário escolhido no app manda nos meses à frente, mesmo abaixo de 25%, e o mês com % próprio fica', () => {
  const d = dados(); d.renda.push(renda('2027-02-05', 'Salário', 5000, { situacao: 'Projetado', pctInvestir: 0.4 }));
  R.definirPct(d, 'Salário', '2027-01', 0.1);
  const res = Motor.calcular(d, H), r = res.renda;
  assert.equal(r.pctSalarioVigente('2026-12').pct, 0.25); assert.equal(r.pctSalarioVigente('2027-01').pct, 0.1);
  assert.equal(r.pctSalarioVigente('2027-02').pct, 0.4); assert.equal(r.pctSalarioVigente('2027-03').pct, 0.1);
  perto(res.plano['2027-01'].inv, 500); perto(res.plano['2027-02'].inv, 2000); perto(res.plano['2027-03'].inv, 500);
  const pp = PP.carregar(d, res, Cx.carregar(d, res.renda, H)); perto(pp.investir(0), 500); perto(pp.investir(1), 2000);
});

test('trocar o % pode levar junto as rendas que já têm % próprio, e o novo substitui o que estava marcado para depois', () => {
  const d = dados(); d.renda.push(renda('2027-01-05', 'Salário', 5000, { situacao: 'Projetado', pctInvestir: 0.25 }));
  R.definirPct(d, 'Salário', '2027-03', 0.4);
  assert.equal(R.comPctProprio(d, 'Salário', '2026-12', 0.3).length, 2);
  R.definirPct(d, 'Salário', '2026-12', 0.3, true);
  assert.deepEqual(d.rendaPct['Salário'], { '2026-12': 0.3 });
  perto(plano(d, '2026-12').plano, 1500); perto(plano(d, '2027-01').plano, 1500); perto(plano(d, '2026-11').plano, 1250);
  assert.equal(d.renda[1].pctInvestir, 0.25);                  // o passado não muda
});

test('% por tipo mudado em cada aparelho: a junção fica com os dois', () => {
  const b = dados(); J.garantirIds(b, true); const x = cl(b), y = cl(b);
  R.definirPct(x, 'Salário', '2026-12', 0.3); R.definirPct(y, '13º', '2026-12', 0.6);
  const j = J.juntar(b, x, y); assert.equal((j.conflitos || []).length, 0);
  assert.deepEqual(j.dados.rendaPct, { 'Salário': { '2026-12': 0.3 }, '13º': { '2026-12': 0.6 } });
});

test('formulário: 13º é um tipo, já traz a descrição, e a Virada acha o salário com outro nome', () => {
  const d = dados(); assert.ok(R.TIPOS.includes('13º') && R.vaiParaRenda('13º'));
  assert.equal(R.gravar(d, { tipo: '13º', desc: '', valor: '2.500', data: H, pct: '' }, H).item.desc, '13º salário');
  d.renda = [renda('2027-01-05', 'Pagamento da empresa', 5000, { tipo: 'Salário' })];
  assert.match(require('fs').readFileSync(require.resolve('../src/virada.js'), 'utf8'), /tipoDaRenda\(x\) === 'Salário'/);
  assert.equal(typeof V.mesesDaVirada, 'function');
});

// ---------- cobrança apagada ou mudada ----------
const ass = (d, mes) => d.gastos.filter((g) => g.desc === 'Academia' && g.data.startsWith(mes));
function comAss() { const d = dados(); A.novaAssinatura(d, 'Academia', 'Mensal', 100, '2026-12-10'); A.atualizar(d, H); return d; }
const apagar = (d, g) => { const i = d.gastos.indexOf(g), r = D.apagar(d, i); A.aoApagar(d, g, H); A.atualizar(d, H); return r; };
const editar = (d, g, x) => { const n = Object.assign({}, g, x); d.gastos[d.gastos.indexOf(g)] = n; A.aoEditar(d, g, n, H); A.atualizar(d, H); return n; };

test('assinatura: cobrança apagada não volta, as dos outros meses ficam, e dá para voltar', () => {
  const d = comAss(); assert.equal(ass(d, '2026-12').length, 1);
  const r = apagar(d, ass(d, '2026-12')[0]); apagar(d, ass(d, '2027-02')[0]); A.atualizar(d, H);
  assert.equal(ass(d, '2026-12').length, 0); assert.equal(ass(d, '2027-02').length, 0); assert.equal(ass(d, '2027-01').length, 1); assert.equal(ass(d, '2027-03').length, 1);
  assert.equal(A.marcaAss(d, 'academia', '2027-02'), 'tirada');
  A.marcarAss(d, 'Academia', '2027-02', ''); A.atualizar(d, H); assert.equal(ass(d, '2027-02').length, 1);
  const v = D.desfazer(r, true); A.atualizar(v, H); assert.equal(ass(v, '2026-12').length, 1);   // o Desfazer do aviso leva a marca junto
});

test('assinatura: trocar a forma ou o mês não duplica, e o valor mudado numa cobrança futura fica', () => {
  const d = comAss();
  editar(d, ass(d, '2026-12')[0], { forma: 'PIX' }); assert.equal(ass(d, '2026-12').length, 1);
  editar(d, ass(d, '2027-01')[0], { valor: 80, data: '2027-01-12' }); assert.deepEqual(ass(d, '2027-01').map((g) => [g.valor, g.data]), [[80, '2027-01-12']]);
  const dez = comAss(); editar(dez, ass(dez, '2026-12')[0], { data: '2026-11-30' }); assert.equal(ass(dez, '2026-12').length, 0); assert.equal(ass(dez, '2026-11').length, 1);
  // preço novo da assinatura vale também para a cobrança mudada à mão; salvar sem mudar nada não mexe nela
  A.editarAssinatura(d, 'Academia', { nome: 'Academia', valor: 100, dia: 10 }, H); A.atualizar(d, H); assert.equal(ass(d, '2027-01')[0].valor, 80);
  A.editarAssinatura(d, 'Academia', { nome: 'Academia', valor: 120, dia: 10 }, H); A.atualizar(d, H); assert.equal(ass(d, '2027-01')[0].valor, 120);
});

test('assinatura renomeada, desativada e reativada: as marcas acompanham e saem na hora certa', () => {
  const d = comAss(); apagar(d, ass(d, '2027-01')[0]);
  A.renomearAssinatura(d, 'Academia', 'Ginásio'); A.atualizar(d, H); assert.equal(d.gastos.filter((g) => g.desc === 'Ginásio' && g.data.startsWith('2027-01')).length, 0);
  const p = A.desativarAssinatura(d, 'Ginásio', H); A.apagarIndices(d, p.futuros); A.reativarAssinatura(d, 'Ginásio', '2027-01-10'); A.atualizar(d, H);
  assert.equal(d.gastos.filter((g) => g.desc === 'Ginásio' && g.data.startsWith('2027-01')).length, 1);
});

const prog = (d, id, mes) => d.gastos.filter((g) => Motor.tagPlanejado(g.obs) === id && g.data.startsWith(mes));
function comProg(f) { const d = dados(); const r = A.salvarItem(d, Object.assign({ nome: 'Vacina', tipo: 'Provisão', valor: 300, ini: '2027-01', dia: 15, lancar: 'Essencial' }, f)); assert.ok(r.ok); A.atualizar(d, H); d.id = r.id; return d; }

test('programado: apagado não volta; mudado de mês e de valor fica como a pessoa pôs', () => {
  const d = comProg(); assert.equal(prog(d, d.id, '2027-01').length, 1);
  apagar(d, prog(d, d.id, '2027-01')[0]); assert.equal(prog(d, d.id, '2027-01').length, 0);
  const e = comProg(); editar(e, prog(e, e.id, '2027-01')[0], { data: '2027-02-02', valor: 120 });
  assert.equal(prog(e, e.id, '2027-01').length, 0); assert.deepEqual(prog(e, e.id, '2027-02').map((g) => [g.data, g.valor]), [['2027-02-02', 120]]);
});

test('programado de todo mês: tirar um mês não mexe nos outros, e mudar para um mês que já tem o dele soma os dois', () => {
  const d = comProg({ nome: 'Barbeiro', tipo: 'Recorrente', valor: 60, cada: 1, ini: '2027-01', dia: 10 });
  apagar(d, prog(d, d.id, '2027-01')[0]); assert.deepEqual(['2027-01', '2027-02', '2027-03'].map((k) => prog(d, d.id, k).length), [0, 1, 1]);
  editar(d, prog(d, d.id, '2027-02')[0], { data: '2027-03-01' });
  assert.deepEqual(prog(d, d.id, '2027-03').map((g) => g.valor), [120]); assert.equal(prog(d, d.id, '2027-02').length, 0); assert.equal(prog(d, d.id, '2027-04')[0].valor, 60);
  // salvar o item depois não desfaz o valor mudado à mão
  editar(d, prog(d, d.id, '2027-04')[0], { valor: 75 }); A.sincronizarPlanejados(d, H, { soId: d.id, refazer: true }); assert.equal(prog(d, d.id, '2027-04')[0].valor, 75);
});

test('gasto comum e meses que já passaram não ganham marca nenhuma', () => {
  const d = comAss(), antes = JSON.stringify([d.assMexidas, d.planejados]);
  apagar(d, d.gastos[0]); editar(d, d.gastos.find((g) => g.desc === 'Mercado' && g.data.startsWith('2026-12')), { valor: 9 });
  assert.equal(JSON.stringify([d.assMexidas, d.planejados]), antes);
});

// ---------- carteira ----------
test('valor da carteira: Saúde, Liberdade, Carteira e Patrimônio mostram a soma dos ativos', () => {
  const d = dados(); d.carteira = { valor: 70000, manual: true, ativos: [{ ticker: 'AAAA3', classe: 'Ações', qtd: 10, valor: 1000.5 }, { ticker: 'BBBB11', classe: 'FIIs', qtd: 5, valor: 499.5 }], classes: [] };
  d.carteiraCompras = [{ data: '2026-06-01', ticker: 'AAAA3', qtd: 10, valor: 900 }];
  const res = Motor.calcular(d, H);
  assert.equal(Ca.valorTotal(d), 1500); assert.equal(Ca.calcular(d).total, 1500); assert.equal(Sa.calcular(d, res, H).carteira.atual, 1500);
  assert.equal(Pa.atual(d, res, H).carteira, 1500); assert.equal(Li.calcular(d, res, H).patLinhas.find((x) => x.auto).valor, 1500);
  Sa.definirCarteira(d, 99999, H); assert.equal(Sa.calcular(d, res, H).carteira.atual, 1500);
  d.carteira.ativos = []; Sa.definirCarteira(d, 99999, H); assert.equal(Ca.valorTotal(d), 99999);   // sem ativos, vale o digitado
});
