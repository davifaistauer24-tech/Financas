// Funções novas da v0.69 (B6, itens 43–49): ciclo do cartão, limite por grupo, visão conjunta, patrimônio,
// desfazer ao apagar gasto e lembretes. Dados sintéticos.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const Ciclo = src('ciclo.js');

// ---------------------------------------------------------------- 43 · ciclo do cartão
test('ciclo: compra antes do fechamento fica na fatura do mês; no dia do fechamento já vai para a próxima', () => {
  const cfg = { fecha: 5, vence: 12 };
  assert.deepEqual(Ciclo.faturaDe('2026-12-04', cfg), { ini: '2026-11-05', fecha: '2026-12-05', vence: '2026-12-12', chave: '2026-12' });
  assert.deepEqual(Ciclo.faturaDe('2026-12-05', cfg), { ini: '2026-12-05', fecha: '2027-01-05', vence: '2027-01-12', chave: '2027-01' });
  assert.equal(Ciclo.faturaDe('2026-12-31', cfg).fecha, '2027-01-05');
});

test('ciclo: vencimento antes do dia do fechamento cai no mês seguinte', () => {
  const f = Ciclo.faturaDe('2026-11-20', { fecha: 25, vence: 3 });
  assert.equal(f.fecha, '2026-11-25');
  assert.equal(f.vence, '2026-12-03');
});

test('ciclo: dia 31 e dia 30 viram o último dia em fevereiro (comum e bissexto) e em abril', () => {
  const c31 = { fecha: 31, vence: 8 };
  assert.equal(Ciclo.faturaDe('2027-02-10', c31).fecha, '2027-02-28');
  assert.equal(Ciclo.faturaDe('2028-02-10', c31).fecha, '2028-02-29');
  assert.equal(Ciclo.faturaDe('2027-04-10', c31).fecha, '2027-04-30');
  // a compra no último dia de fevereiro (que é o dia do fechamento) vai para março
  const f = Ciclo.faturaDe('2027-02-28', c31);
  assert.equal(f.ini, '2027-02-28'); assert.equal(f.fecha, '2027-03-31'); assert.equal(f.vence, '2027-04-08');
  // dia 30 com vencimento 31: em fevereiro os dois caem no dia 28
  const f2 = Ciclo.faturaDe('2027-02-01', { fecha: 30, vence: 31 });
  assert.equal(f2.fecha, '2027-02-28'); assert.equal(f2.vence, '2027-02-28');
  // virada do ano
  assert.equal(Ciclo.faturaDe('2026-12-31', c31).fecha, '2027-01-31');
});

test('ciclo: estado mostra a fatura fechada até vencer, a atual, a próxima e o melhor dia', () => {
  const cfg = { fecha: 5, vence: 12 };
  let e = Ciclo.estado('2026-12-08', cfg);
  assert.equal(e.fechada.fecha, '2026-12-05'); assert.equal(e.fechada.vence, '2026-12-12');
  assert.equal(e.atual.fecha, '2027-01-05'); assert.equal(e.proxima.fecha, '2027-02-05');
  assert.equal(e.melhorDia, '2027-01-05'); assert.equal(e.hojeMelhor, false);
  e = Ciclo.estado('2026-12-13', cfg);                          // venceu: não há mais fatura fechada pendente
  assert.equal(e.fechada, null);
  e = Ciclo.estado('2026-12-05', cfg);                          // hoje é o dia do fechamento = melhor dia
  assert.equal(e.hojeMelhor, true); assert.equal(e.melhorDia, '2026-12-05');
  assert.equal(e.fechada.fecha, '2026-12-05');
});

test('ciclo: resumo soma total e em aberto de cada fatura', () => {
  const compras = [
    { data: '2026-11-04', valor: 50, pago: 50 },   // fatura que fechou 05/11
    { data: '2026-11-05', valor: 100, pago: 100 }, // fechada (05/11 a 04/12)
    { data: '2026-12-04', valor: 40, pago: 0 },
    { data: '2026-12-05', valor: 70, pago: 0 },    // atual
    { data: '2027-01-05', valor: 30, pago: 0 },    // próxima (parcela futura)
  ];
  const r = Ciclo.resumo(compras, '2026-12-08', { fecha: 5, vence: 12 });
  assert.equal(r.fechada.total, 140); assert.equal(r.fechada.aberto, 40); assert.equal(r.fechada.diasVence, 4);
  assert.equal(r.atual.total, 70); assert.equal(r.proxima.total, 30);
});

test('ciclo: sem os dois dias o cartão fica sem ciclo; definir valida e apaga', () => {
  const d = {};
  assert.deepEqual(Ciclo.config(d), {});
  assert.equal(Ciclo.definir(d, 'BTG', 'fecha', '5'), '');
  assert.deepEqual(Ciclo.config(d), {});                         // só o fechamento: ainda sem ciclo
  assert.equal(Ciclo.definir(d, 'BTG', 'vence', 12), '');
  assert.deepEqual(Ciclo.config(d), { BTG: { fecha: 5, vence: 12 } });
  assert.deepEqual(Ciclo.doCartao(d, 'btg'), { fecha: 5, vence: 12 });
  assert.match(Ciclo.definir(d, 'BTG', 'vence', '32'), /1 a 31/);
  Ciclo.definir(d, 'BTG', 'fecha', ''); Ciclo.definir(d, 'BTG', 'vence', '');
  assert.equal(d.cartoesCiclo, undefined);
});

test('ciclo: doEstado só devolve cartões com os dois dias e usa as compras de cada um', () => {
  const S = { hoje: '2026-12-08', cartoes: ['BTG', 'Nubank'], compras: [
    { card: 'BTG', data: '2026-12-01', valor: 10, pago: 0 }, { card: 'Nubank', data: '2026-12-01', valor: 99, pago: 0 }, { card: 'btg', data: '2026-12-06', valor: 5, pago: 0 }] };
  assert.deepEqual(Ciclo.doEstado({}, S), {});
  const r = Ciclo.doEstado({ cartoesCiclo: { btg: { fecha: 5, vence: 12 }, Nubank: { fecha: 3 } } }, S);
  assert.deepEqual(Object.keys(r), ['BTG']);
  assert.equal(r.BTG.fechada.total, 10); assert.equal(r.BTG.atual.total, 5);
  assert.deepEqual(Ciclo.doEstado({ cartoesCiclo: { BTG: { fecha: 5, vence: 12 } } }, null), {});
});

// ---------------------------------------------------------------- 44 · limite por grupo
const Motor = src('engine.js'); global.Motor = global.Motor || Motor;
const Limites = src('limites.js');
function dadosLim() {
  return {
    versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [], entradas: { ajuste: {}, pago: {} }, cartoes: { pagamentos: [], alocacoes: [], conferencias: [] },
    renda: [{ data: '2026-12-05', desc: 'Salário', valor: 4000, situacao: 'Real', pctInvestir: 0.1 }], caixinhas: [], caixinhasPct: [], caixinhasSaldo: [], caixinhasSaidas: [], caixinhasDela: [],
    regrasGrupos: [{ chave: 'pizza', grupo: 'Delivery', tipo: 'Contém' }, { chave: 'mercado', grupo: 'Mercado', tipo: 'Contém' }],
    gastos: [
      { data: '2026-12-02', desc: 'Pizza Norte', valor: 90, precisava: 'Não', forma: 'PIX', obs: '', idCartao: '' },
      { data: '2026-12-09', desc: 'Pizza Sul', valor: 160, precisava: 'Não', forma: 'PIX', obs: '', idCartao: '' },
      { data: '2026-11-20', desc: 'Pizza Velha', valor: 500, precisava: 'Não', forma: 'PIX', obs: '', idCartao: '' },     // outro mês: não conta
      { data: '2026-12-03', desc: 'Mercado Bairro', valor: 100, precisava: 'Sim', forma: 'PIX', obs: '', idCartao: '' },
      { data: '2026-12-04', desc: 'Lanche', valor: 30, precisava: 'Não', forma: 'PIX', obs: 'grupo: Delivery', idCartao: '' },   // grupo manual
    ],
  };
}
test('limite: sem limite não há nada; com limite soma o gasto do grupo no mês', () => {
  const d = dadosLim(), res = Motor.calcular(d, '2026-12-14');
  assert.deepEqual(Limites.doMes(d, res, '2026-12'), []);
  assert.deepEqual(Limites.alertas(d, res, '2026-12'), []);
  assert.equal(Limites.definir(d, 'Delivery', '300'), '');
  assert.equal(Limites.definir(d, 'mercado', 1000), '');
  const L = Limites.doMes(d, res, '2026-12');
  assert.equal(L[0].grupo, 'Delivery'); assert.equal(L[0].gasto, 280); assert.equal(L[0].nivel, 1);   // 93%
  assert.equal(L[1].grupo, 'mercado'); assert.equal(L[1].gasto, 100); assert.equal(L[1].nivel, 0);
  assert.deepEqual(Limites.alertas(d, res, '2026-12').map((x) => x.grupo), ['Delivery']);
});
test('limite: passou de 100% é nível 2; 80% exato já avisa; apagar volta ao normal', () => {
  const d = dadosLim(), res = Motor.calcular(d, '2026-12-14');
  Limites.definir(d, 'Delivery', '250');
  assert.equal(Limites.doMes(d, res, '2026-12')[0].nivel, 2);
  Limites.definir(d, 'Delivery', '350');
  assert.equal(Limites.doMes(d, res, '2026-12')[0].nivel, 1);                    // 280/350 = 80%
  assert.match(Limites.definir(d, 'Delivery', 'abc'), /reais/);
  Limites.definir(d, 'Delivery', ''); Limites.definir(d, 'Mercado', '');
  assert.equal(d.limitesGrupo, undefined);
});

// ---------------------------------------------------------------- 45 · visão conjunta com a Alice
const Cx = src('caixinhas.js'), Conjunta = src('conjunta.js');
function dadosCx(extra) {
  return Object.assign({
    versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [], entradas: { ajuste: {}, pago: {} }, cartoes: { pagamentos: [], alocacoes: [], conferencias: [] },
    renda: [{ data: '2026-11-05', desc: 'Salário', valor: 5000, situacao: 'Real', pctInvestir: 0.2 }, { data: '2026-12-05', desc: 'Salário', valor: 5000, situacao: 'Real', pctInvestir: 0.2 }],
    cxOpcoes: { renda: '3000' },
    caixinhas: [
      { nome: 'Casa', criada: '2026-10', ativa: true, saldoApp: 2000, saldoEm: '2026-12-01', tipo: 'Reserva', meta: 10000, delaModo: 'Mesmo %', delaValor: null, delaDesde: '2026-11' },
      { nome: 'Viagem', criada: '2026-10', ativa: true, saldoApp: 500, saldoEm: '2026-12-01', tipo: 'Reserva', delaModo: '', delaValor: null, delaDesde: '' },
    ],
    caixinhasPct: [{ nome: 'Casa', mes: '2026-10', pct: 0.05 }, { nome: 'Viagem', mes: '2026-10', pct: 0.02 }], caixinhasSaldo: [], caixinhasSaidas: [],
    caixinhasDela: [{ caixinha: 'Casa', mes: '2026-11', valor: 150, obs: '', depositado: '2026-11-16' }],
    gastos: [],
  }, extra || {});
}
const carregarCx = (d, hoje) => Cx.carregar(d, Motor.calcular(d, hoje).renda, hoje);

test('conjunta: só a caixinha com a Alice entra no resumo, com a parte de cada um e a meta', () => {
  const S = carregarCx(dadosCx(), '2026-12-14'), L = Conjunta.resumo(S);
  assert.deepEqual(L.map((x) => x.nome), ['Casa']);
  assert.ok(L[0].ela > 0, 'a parte dela vem do depósito registrado');
  assert.ok(Math.abs(L[0].eu + L[0].ela - L[0].total) < 0.01);
  const t = Conjunta.resumoTexto(S, '2026-12-14');
  assert.match(t, /^Caixinhas · 14\/12\/2026\nCasa: eu R\$ [\d.,]+ · Alice R\$ [\d.,]+ · total R\$ [\d.,]+ · meta R\$ 10\.000,00 \(\d+%\)$/);
  assert.doesNotMatch(t, /Viagem/);
});
test('conjunta: sem caixinha com a Alice, resumo vazio e nenhuma parte dela por mês', () => {
  const d = dadosCx({ caixinhasDela: [] }); d.caixinhas[0].delaModo = ''; d.caixinhas[0].delaDesde = '';
  const S = carregarCx(d, '2026-12-14');
  assert.equal(Conjunta.resumoTexto(S, '2026-12-14'), '');
  assert.deepEqual(Conjunta.delaPorMes(S), {});
});
test('conjunta: parte dela por mês soma as caixinhas e marca o estimado', () => {
  const S = { meses: ['2026-12', '2027-01'], itens: [
    { nome: 'Casa', criada: '2026-01', delaModo: 1, hojeDela: 0, delaMes: [100, 120] },
    { nome: 'Carro', criada: '2027-01', delaModo: 3, hojeDela: 0, delaMes: [50, 50] },
    { nome: 'Minha', criada: '2026-01', delaModo: 1, soMinha: true, hojeDela: 0, delaMes: [999, 999] }] };
  const df = (s, i) => ({ v: i.delaMes, est: i.nome === 'Casa' ? [false, true] : [] });
  const M = Conjunta.delaPorMes(S, df);
  assert.equal(M['2026-12'].v, 100);                                   // Carro ainda não existia
  assert.equal(M['2027-01'].v, 170);
  assert.deepEqual(M['2027-01'].lista.map((x) => [x.nome, x.est]), [['Casa', true], ['Carro', false]]);
});

// ---------------------------------------------------------------- 49 · lembretes
const Lembretes = src('lembretes.js');
test('lembrete do depósito da Alice: só com o dia preenchido, perto do dia e sem o depósito do mês', () => {
  const semDia = dadosCx();
  assert.deepEqual(Lembretes.deposito(semDia, Motor.calcular(semDia, '2026-12-16'), '2026-12-16'), []);
  const d = dadosCx({ cxOpcoes: { renda: '3000', dia: '16' } }), r = (h) => Lembretes.deposito(d, Motor.calcular(d, h), h);
  assert.deepEqual(r('2026-12-10'), []);
  assert.match(r('2026-12-15')[0].txt, /^Alice deposita amanhã \(dia 16\): Casa ainda sem o depósito de dezembro$/);
  assert.match(r('2026-12-16')[0].txt, /deposita hoje/);
  assert.match(r('2026-12-19')[0].txt, /não registrado/);
  assert.deepEqual(r('2026-12-20'), []);
  d.caixinhasDela.push({ caixinha: 'Casa', mes: '2026-12', valor: 150, obs: '', depositado: '2026-12-16' });
  assert.deepEqual(r('2026-12-16'), [], 'depósito registrado: sem lembrete');
});
test('lembrete do depósito: dia 31 em fevereiro vira o último dia', () => {
  const d = dadosCx({ cxOpcoes: { renda: '3000', dia: '31' } });
  d.renda.push({ data: '2027-02-05', desc: 'Salário', valor: 5000, situacao: 'Real', pctInvestir: 0.2 });
  const l = Lembretes.deposito(d, Motor.calcular(d, '2027-02-28'), '2027-02-28');
  assert.match(l[0].txt, /deposita hoje \(dia 28\)/);
});
test('lembrete da fatura: só cartão com ciclo, fatura fechada em aberto, até 5 dias antes de vencer', () => {
  const d = dadosCx({ gastos: [{ data: '2026-11-20', desc: 'Mercado', valor: 80, precisava: 'Sim', forma: 'Cartão BTG', obs: '', idCartao: 'C000001' }] });
  const l = (h) => Lembretes.fatura(d, Motor.calcular(d, h), h);
  assert.deepEqual(l('2026-12-08'), [], 'sem ciclo, nada');
  d.cartoesCiclo = { BTG: { fecha: 5, vence: 12 } };
  assert.deepEqual(l('2026-12-06'), [], '6 dias antes ainda não');
  assert.match(l('2026-12-07')[0].txt, /^Fatura do BTG vence em 5 dias \(12\/12\): falta pagar R\$ 80,00$/);
  assert.match(l('2026-12-12')[0].txt, /vence hoje/);
  assert.deepEqual(l('2026-12-13'), [], 'depois do vencimento a fatura fechada sai');
});
test('lembretes entram nas Pendências sem mexer na contagem de erros', () => {
  const P = src('pendencias.js');
  const d = dadosCx({ cxOpcoes: { renda: '3000', dia: '16' } }), res = Motor.calcular(d, '2026-12-16');
  const V = P.conferir(d, res, '2026-12-16');
  const lb = V.itens.filter((x) => x.tipo === 'lembrete');
  assert.ok(lb.some((x) => x.chave === 'deposito' && x.ir === 'caixinhas'));
  assert.equal(V.nErros, V.itens.filter((x) => x.tipo === 'erro').length);
});

// ---------------------------------------------------------------- 46 · patrimônio líquido
const Patrimonio = src('patrimonio.js');
test('patrimônio: carteira + caixinhas (só a sua parte); vazio sem nenhum dos dois', () => {
  const vazio = dadosCx({ caixinhas: [] });
  assert.equal(Patrimonio.atual(vazio, Motor.calcular(vazio, '2026-12-14'), '2026-12-14').vazio, true);
  const d = dadosCx({ carteira: { ativos: [{ ticker: 'AAAA3', classe: 'Ações', valor: 1000 }, { ticker: 'BBBB11', classe: 'FII', valor: 500 }] } });
  const P = Patrimonio.atual(d, Motor.calcular(d, '2026-12-14'), '2026-12-14');
  const S = carregarCx(d, '2026-12-14'), cx = S.itens.reduce((a, x) => a + x.hoje - x.hojeDela, 0), ela = S.itens.reduce((a, x) => a + x.hojeDela, 0);
  assert.equal(P.carteira, 1500);
  assert.ok(Math.abs(P.caixinhas - cx) < 0.01 && ela > 0 && Math.abs(P.ela - ela) < 0.01, 'a parte da Alice fica de fora');
  assert.ok(Math.abs(P.total - (1500 + cx)) < 0.01);
});
test('patrimônio: série pelas fotos da Liberdade, em ordem, ignorando foto sem número; gráfico sem NaN', () => {
  const d = { fotosLiberdade: { '2026-11': { pat: 1200 }, '2026-09': { pat: 1000 }, '2026-10': { pat: null }, x: { pat: 5 }, '2026-12': { pat: 1100 } } };
  const s = Patrimonio.serie(d);
  assert.deepEqual(s, [{ mes: '2026-09', v: 1000 }, { mes: '2026-11', v: 1200 }, { mes: '2026-12', v: 1100 }]);
  assert.deepEqual(Patrimonio.variacao(s), { mes: -100, desde: 100, pctMes: -100 / 1200 });
  assert.equal(Patrimonio.variacao(s.slice(0, 1)), null);
  const g = Patrimonio.svg(s, (v) => 'R$ ' + v, (m) => m);
  assert.match(g, /^<svg viewBox="0 0 320 104"/); assert.doesNotMatch(g, /NaN|undefined|Infinity/);
  assert.equal((g.match(/data-tip=/g) || []).length, 6);
  assert.ok(!/font-size="(\d|10)(\.\d)?"/.test(g), 'letras de 11 px ou mais');
  assert.equal(Patrimonio.svg(s.slice(0, 1), String, String), '');
  const plano = Patrimonio.svg([{ mes: '2026-01', v: 0 }, { mes: '2026-02', v: 0 }], String, String);   // série constante em zero
  assert.doesNotMatch(plano, /NaN|Infinity/);
});

// ---------------------------------------------------------------- 48 · desfazer ao apagar gasto
const Desfazer = src('desfazer.js');
test('desfazer: apagar tira o gasto; desfazer devolve tudo igual, no mesmo lugar e com o mesmo ID', () => {
  const d = { gastos: [{ data: '2026-12-01', desc: 'A', valor: 1, idCartao: '' }, { data: '2026-12-02', desc: 'Mercado', valor: 50.5, forma: 'Cartão BTG', idCartao: 'C000007', obs: 'x' }, { data: '2026-12-03', desc: 'C', valor: 3 }],
    cartoes: { pagamentos: [], alocacoes: [{ pg: 'P1', id: 'C000007', valor: 50.5 }], conferencias: [] } };
  const copia = JSON.parse(JSON.stringify(d));
  const reg = Desfazer.apagar(d, 1);
  assert.equal(d.gastos.length, 2); assert.equal(reg.desc, 'Mercado'); assert.equal(reg.id, 'C000007');
  assert.deepEqual(Desfazer.desfazer(reg, true), copia);
  assert.equal(Desfazer.desfazer(reg, false), null, 'mudou depois: não desfaz');
  assert.equal(Desfazer.apagar(d, 9), null);
});

// ---------------------------------------------------------------- 47 · app instalável (PWA)
test('PWA: manifest válido, ícones existem e o modelo do index.html liga manifest e apple-touch-icon', () => {
  const fs = require('fs'), raiz = path.join(__dirname, '..');
  const m = JSON.parse(fs.readFileSync(path.join(raiz, 'manifest.json'), 'utf8'));
  assert.equal(m.name, 'Minhas finanças'); assert.equal(m.start_url, '.'); assert.equal(m.display, 'standalone');
  assert.match(m.theme_color, /^#[0-9A-F]{6}$/i); assert.match(m.background_color, /^#[0-9A-F]{6}$/i);
  m.icons.forEach((ic) => {
    const b = fs.readFileSync(path.join(raiz, ic.src));
    if (ic.type === 'image/png') { assert.equal(b.slice(1, 4).toString(), 'PNG'); const [w, h] = ic.sizes.split('x').map(Number); assert.equal(b.readUInt32BE(16), w); assert.equal(b.readUInt32BE(20), h); }
  });
  assert.ok(m.icons.some((i) => i.purpose === 'maskable'));
  const b = fs.readFileSync(path.join(raiz, 'icons', 'apple-touch-icon.png')); assert.equal(b.readUInt32BE(16), 180);
  const build = fs.readFileSync(path.join(raiz, 'tools', 'build.py'), 'utf8');
  assert.match(build, /<link rel="manifest" href="manifest.json">/);
  assert.match(build, /<link rel="apple-touch-icon" href="icons\/apple-touch-icon.png">/);
  assert.match(build, /<meta name="apple-mobile-web-app-capable" content="yes">/);
  assert.doesNotMatch(build, /serviceWorker/, 'sem service worker nesta versão');
});
