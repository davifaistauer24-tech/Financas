// v1.16 · quarta rodada de caça a bugs: números do mês futuro que não batiam entre telas, textos e acessibilidade
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const Motor = require('../src/engine.js'), Projecao = require('../src/projecao.js'), Fluxo = require('../src/fluxo.js');
const HOJE = '2026-12-22';
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

// os mesmos dados inventados do teste do consumo previsto: renda de R$ 5.400, quatro caixinhas, mercado todo dia,
// e em janeiro um notebook parcelado e um dentista; dezembro deixa saldo para janeiro
function dados() {
  const cx = [['Casa', 0.05], ['Viagem', 0.08], ['Reserva', 0.04], ['Carro', 0.03]];
  const d = { versao: 1, faseProj: '', ganhos: [], acertos: [], planoCongelado: [], percentuais: [], entradas: { ajuste: {}, pago: {} },
    cartoes: { pagamentos: [], alocacoes: [], conferencias: [] }, renda: [], cxOpcoes: {}, assinaturas: [],
    caixinhas: cx.map(([n]) => ({ nome: n, criada: '2026-09', ativa: true, saldoApp: 0, saldoEm: '2026-09-01', tipo: 'Reserva' })),
    caixinhasPct: cx.map(([n, p]) => ({ nome: n, mes: '2026-09', pct: p })), caixinhasSaldo: [], caixinhasSaidas: [], caixinhasDela: [], gastos: [] };
  ['2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03'].forEach((m) => d.renda.push({ data: m + '-05', desc: 'Salário', valor: 5400, situacao: m <= '2026-12' ? 'Real' : 'Previsto', pctInvestir: 0.2 }));
  ['2026-09', '2026-10', '2026-11', '2026-12'].forEach((m, i) => {
    for (let dd = 1; dd <= (m === '2026-12' ? 22 : 30); dd++) d.gastos.push({ data: m + '-' + String(dd).padStart(2, '0'), desc: 'Mercado', valor: 60 + ((dd * 7 + i * 3) % 40), precisava: dd % 3 ? 'Sim' : 'Não', forma: 'PIX', obs: '' });
  });
  d.gastos.push({ data: '2027-01-15', desc: 'Notebook (1/2)', valor: 350, precisava: 'Sim', forma: 'PIX', obs: '' });
  d.gastos.push({ data: '2027-02-15', desc: 'Notebook (2/2)', valor: 350, precisava: 'Sim', forma: 'PIX', obs: '' });
  d.gastos.push({ data: '2027-01-20', desc: 'Dentista', valor: 300, precisava: 'Sim', forma: 'PIX', obs: '' });
  return d;
}
const lpVisto = (l) => (l && l.previsto ? Object.assign({}, l, l.previsto, { temPrevisto: true }) : l);

// recorta uma função do app.js pelo nome (conta as chaves)
function funcao(s, nome) {
  const i = s.indexOf('function ' + nome + '('); assert.ok(i >= 0, nome);
  let k = s.indexOf('{', i), n = 0;
  for (let j = k; j < s.length; j++) { if (s[j] === '{') n++; else if (s[j] === '}' && --n === 0) return s.slice(i, j + 1); }
  throw new Error('sem fim: ' + nome);
}
const linhaConst = (s, nome) => { const m = s.match(new RegExp('  const ' + nome + ' = [^\\n]*(\\n    [^\\n]*)*\\n  };')); assert.ok(m, nome); return m[0]; };
const linha1 = (s, nome) => { const m = s.match(new RegExp('  const ' + nome + ' = [^\\n]*')); assert.ok(m, nome); return m[0]; };

// o cartão do computador (Por dia / Livre previsto), montado com o código do app.js
function cartaoDia(res, proj, mes) {
  const s = src('app.js'), nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const corpo = [linha1(s, 'centavos'), linha1(s, 'nomeMes'), linha1(s, 'lpVisto'), linhaConst(s, 'consumoPrevistoMes'), funcao(s, 'cartaoDia'), 'return cartaoDia();'].join('\n');
  const E = { hoje: HOJE, mes, res, proj };
  const brl = (v) => { v = Math.round(v || 0); return (v < 0 ? '−R$ ' : 'R$ ') + nf0.format(Math.abs(v)); };
  return new Function('E', 'brl', 'esc', 'info', 'nf0', 'MESES', corpo)(E, brl, (x) => String(x), (t) => `<i data-dica="${t}"></i>`, nf0, MESES);
}
const linhas = (h) => [...h.matchAll(/<div><span>([^<]*)<\/span><b>([^<]*)<\/b><\/div>/g)].reduce((o, m) => { o[m[1]] = m[2]; return o; }, {});
const reais = (t) => { const m = String(t).match(/(−?)R\$ ([\d.]+)/); return m ? (m[1] ? -1 : 1) * +m[2].replace(/\./g, '') : NaN; };

test('Livre previsto do computador: o gasto previsto não fica negativo quando o mês recebe saldo do anterior', () => {
  const d = dados(), res = Motor.calcular(d, HOJE), P = Projecao.calcular(d, res);
  const lp = lpVisto(res.painel.find((l) => l.mes === '2027-01')), pv = P.tabela.find((l) => l.chave === '2027-01').consumoPrevisto;
  assert.ok(lp.saldoAnterior > 1000, 'janeiro recebe o saldo de dezembro');
  const L = linhas(cartaoDia(res, P, '2027-01'));
  const gasto = reais(L['gasto previsto']);
  // tudo o que sai em janeiro: separado (fixos, caixinhas e investimento) + consumo lançado + consumo previsto
  const esperado = Math.round(lp.separado + lp.consumo + pv);
  assert.ok(gasto > 0, 'antes dava −R$ 5.015 (renda − sobra, e a sobra traz o saldo de dezembro)');
  assert.ok(Math.abs(gasto - esperado) <= 1, 'gasto previsto ' + gasto + ' = ' + esperado);
  assert.ok(Math.abs(reais(L['saldo anterior']) - lp.saldoAnterior) <= 1, 'o saldo que veio de dezembro aparece no cartão');
  // a conta fecha: renda + saldo anterior − gasto previsto = livre previsto
  assert.ok(Math.abs(reais(L.renda) + reais(L['saldo anterior']) - gasto - (lp.sobra - pv)) <= 2);
  // mês sem saldo anterior: só renda e gasto, como antes
  const Lf = linhas(cartaoDia(res, P, '2027-02')), lf = res.painel.find((l) => l.mes === '2027-02');
  assert.strictEqual(Lf['saldo anterior'], undefined);
  assert.ok(Math.abs(reais(Lf['gasto previsto']) - (lf.renda - (lf.sobra - P.tabela.find((l) => l.chave === '2027-02').consumoPrevisto))) <= 1);
});

test('Mês futuro: o nome do mês anterior no meio da frase vem em minúscula ("resto previsto de dezembro 2026")', () => {
  const d = dados(), res = Motor.calcular(d, HOJE), P = Projecao.calcular(d, res);
  const h = cartaoDia(res, P, '2027-01');
  assert.match(h, /resto previsto de dezembro 2026/);
  assert.doesNotMatch(h, /de Dezembro 2026/);
  assert.match(src('app.js'), /' \(e o resto previsto de ' \+ nomeMes\(lp\.mesAnterior\)\.toLowerCase\(\)/, 'destaque do celular');
});

test('Fluxo do mês futuro: o "Ainda livre" desconta o consumo previsto, igual ao Livre previsto e à Cascata', () => {
  const d = dados(), res = Motor.calcular(d, HOJE), P = Projecao.calcular(d, res);
  const prev = Fluxo.previstoDaProjecao(P, HOJE);
  assert.ok(!('2026-12' in prev), 'o mês atual continua com o Ritmo');
  assert.ok(prev['2027-01'] > 0 && prev['2027-02'] > 0);
  const lp = lpVisto(res.painel.find((l) => l.mes === '2027-01'));
  const F = Fluxo.calcular(d, res, HOJE, '2027-01', '', { consumoPrevisto: prev });
  const livreHoje = lp.sobra - prev['2027-01'];        // o mesmo número do Hoje e da Cascata de janeiro
  assert.ok(Math.abs(F.nu - livreHoje) <= 0.5, 'Ainda livre ' + F.nu.toFixed(2) + ' = Livre previsto ' + livreHoje.toFixed(2));
  const g = F.grupos.find((x) => x.nome === 'Consumo previsto');
  assert.ok(g && Math.abs(g.v - prev['2027-01']) < 0.01, 'o previsto aparece como grupo dentro do Livre para o mês');
  assert.ok(Math.abs(F.soma.s - F.soma.d - F.nu) < 0.01, 'a conta continua fechando');
  // sem a Projeção (ou chamado como antes), o Fluxo fica como era
  const F0 = Fluxo.calcular(d, res, HOJE, '2027-01');
  assert.ok(Math.abs(F0.nu - lp.sobra) <= 0.5);
  assert.ok(!F0.grupos.some((x) => x.nome === 'Consumo previsto'));
  // o mês atual não ganha consumo previsto (lá vale o Ritmo)
  const Fd = Fluxo.calcular(d, res, HOJE, '2026-12', '', { consumoPrevisto: prev });
  assert.ok(!Fd.grupos.some((x) => x.nome === 'Consumo previsto'));
  // semestre: soma o previsto dos meses futuros do período
  const Fs = Fluxo.calcular(d, res, HOJE, '2027-01', '2027-02', { consumoPrevisto: prev });
  assert.ok(Math.abs(Fs.consumoPrevisto - prev['2027-01'] - prev['2027-02']) < 0.01);
  // a tela do Fluxo passa o previsto da Projeção
  const ta = src('tela_analises.js');
  assert.strictEqual((ta.match(/Fx\(\)\.calcular\(E\.dados, E\.res, E\.hoje, ini, fim, fxOpc\(E\)\)/g) || []).length, 2);
  assert.match(ta, /'g:Consumo previsto':/);
});

test('Fluxo: previsto maior que o livre vira "Falta no planejado", sem livre negativo', () => {
  const d = dados(), res = Motor.calcular(d, HOJE);
  const F = Fluxo.calcular(d, res, HOJE, '2027-02', '', { consumoPrevisto: { '2027-02': 50000 } });
  assert.strictEqual(F.nu, 0);
  assert.ok(F.alem > 40000);
  assert.ok(F.fontes.some((x) => x.nome === 'Falta no planejado'));
});

test('Aporte: classe que fica mais de 1 ponto acima da meta diz "acima da meta", como a Carteira', () => {
  const s = src('micro_app.js');
  assert.match(s, /const acima = x\.novo > x\.meta \+ 0\.01;/);
  assert.match(s, /\(acima \? ' · acima da meta \(' : ' · na meta \('\)/);
  assert.match(s, /classes na meta ou acima com esse aporte/);
});

test('Acessibilidade: botão Urgente do Quadro tem nome, o mês escolhido do Orçamento diz que está marcado e a lista de cópias tem rótulo', () => {
  assert.match(src('tela_quadro.js'), /data-q="pri" aria-pressed="\$\{f\.pri\}" aria-label="Urgente"/);
  const a = src('app.js');
  assert.match(funcao(a, 'orcamentoPainel'), /data-orcmes="\$\{d\.m\}" aria-pressed="\$\{d\.m === sel\.m\}"/);
  assert.match(a, /id="selBkp" aria-label="Cópia automática para voltar"/);
});

test('Extrato: valor gravado em texto ("12,50") não vira R$ NaN e conta como o motor conta', () => {
  global.Rendas = require('../src/rendas.js');
  const fresco = () => { delete require.cache[require.resolve('../src/tela_extrato.js')]; return require('../src/tela_extrato.js'); };
  const TE = fresco(), C = (E) => ({ E, esc: (s) => String(s), nomeMes: (m) => m, dataBR: (x) => x, brl: (v) => 'R$ ' + Math.round(v) });
  // Renda: uma entrada com valor em texto
  const Er = { hoje: HOJE, mes: '2026-12', busca: '', rPer: 'mes', lista: 'renda',
    dados: { renda: [{ data: '2026-12-05', desc: 'Salário', valor: 5400 }, { data: '2026-12-10', desc: 'Bônus', valor: '12,50' }], ganhos: [] } };
  const hr = TE.html(C(Er));
  assert.doesNotMatch(hr, /NaN/);
  assert.match(hr, /R\$ 5\.400,00<\/em>/, 'o total do mês soma o que o motor soma');
  // Gastos (a lista precisa do app inteiro): o total e cada linha usam +valor || 0
  const s = src('tela_extrato.js');
  assert.match(s, /const rs2 = \(v\) => \{ v = Math\.round\(\(\+v \|\| 0\) \* 100\) \/ 100;/);
  assert.match(s, /soma\[it\.tp\] \+= \+it\.g\.valor \|\| 0;/);
});
