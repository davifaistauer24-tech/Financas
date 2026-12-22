// v1.17 · estorno (consumo negativo) lançado num mês futuro aumenta o Livre daquele mês, e todas as telas continuam batendo
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const Motor = require('../src/engine.js'), Projecao = require('../src/projecao.js'), Fluxo = require('../src/fluxo.js');
const HOJE = '2026-12-22';
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

// os mesmos dados inventados do teste do consumo previsto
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
function funcao(s, nome) {
  const i = s.indexOf('function ' + nome + '('); assert.ok(i >= 0, nome);
  let k = s.indexOf('{', i), n = 0;
  for (let j = k; j < s.length; j++) { if (s[j] === '{') n++; else if (s[j] === '}' && --n === 0) return s.slice(i, j + 1); }
  throw new Error('sem fim: ' + nome);
}
const linhaConst = (s, nome) => { const m = s.match(new RegExp('  const ' + nome + ' = [^\\n]*(\\n    [^\\n]*)*\\n  };')); assert.ok(m, nome); return m[0]; };
const linha1 = (s, nome) => { const m = s.match(new RegExp('  const ' + nome + ' = [^\\n]*')); assert.ok(m, nome); return m[0]; };

// tudo o que as telas mostram para janeiro: Livre do Hoje, Sobra da Cascata, Ainda livre do Fluxo, consumo previsto do Orçamento
function telas(d) {
  const res = Motor.calcular(d, HOJE), P = Projecao.calcular(d, res), s = src('app.js');
  const corpo = [linha1(s, 'nf0'), linha1(s, 'brl'), linha1(s, 'pct'), linha1(s, 'esc'), linha1(s, 'info'), linhaConst(s, 'consumoPrevistoMes'), linha1(s, 'seguro'), funcao(s, 'painelCascata'), 'return { painelCascata, consumoPrevistoMes };'].join('\n');
  const A = new Function('E', 'Motor', 'MESES', corpo)({ hoje: HOJE, mes: '2027-01', res, proj: P, dados: d }, Motor, MESES);
  const lp = lpVisto(res.painel.find((x) => x.mes === '2027-01')), pv = A.consumoPrevistoMes('2027-01');
  const h = A.painelCascata(lp, 'janeiro'), cols = [...h.matchAll(/data-v="(-?\d+)" data-k="(\w+)"/g)].map((x) => ({ v: +x[1], k: x[2] }));
  const prev = Fluxo.previstoDaProjecao(P, HOJE), F = Fluxo.calcular(d, res, HOJE, '2027-01', '', { consumoPrevisto: prev });
  const F3 = Fluxo.calcular(d, res, HOJE, '2026-12', '2027-02', { consumoPrevisto: prev }), t = P.tabela.find((x) => x.chave === '2027-01');
  return { livre: lp.sobra - (pv ? pv.v : 0), pv: pv ? pv.v : 0, cascata: cols[cols.length - 1].v, degraus: cols.filter((c) => c.k !== 'tot').reduce((a, c) => a + c.v, 0),
    fluxo: F.nu, fluxoSem: F3.nu, acuFev: P.tabela.find((x) => x.chave === '2027-02').acuP50, sobraP50: t.sobraP50, lancado: t.consumoLancado };
}

test('estorno lançado num mês futuro aumenta o Livre daquele mês (antes o consumo previsto subia o mesmo tanto)', () => {
  const a = telas(dados());
  const d = dados(); d.gastos.push({ data: '2027-01-12', desc: 'Estorno da loja', valor: -500, precisava: 'Sim', forma: 'PIX', obs: '' });
  const b = telas(d);
  assert.ok(Math.abs(b.livre - a.livre - 500) < 0.01, 'Livre +500: ' + a.livre.toFixed(2) + ' → ' + b.livre.toFixed(2));
  assert.ok(Math.abs(b.pv - a.pv) < 0.01, 'o consumo previsto do modelo não muda');
  assert.ok(Math.abs(b.lancado - (a.lancado - 500)) < 0.01, 'o lançado do mês desconta o estorno');
  assert.ok(Math.abs(b.sobraP50 - a.sobraP50 - 500) < 0.01, 'a Projeção também sobe 500');
  // todas as telas batem
  [a, b].forEach((x) => {
    assert.ok(Math.abs(x.cascata - Math.round(x.livre)) <= 1, 'Cascata = Livre');
    assert.ok(Math.abs(x.degraus - x.cascata) <= 3, 'degraus da Cascata chegam na Sobra');
    assert.ok(Math.abs(x.fluxo - x.livre) <= 0.5, 'Fluxo = Livre');
    assert.ok(Math.abs(x.fluxoSem - x.acuFev) <= 0.5, 'Fluxo dez–fev = Projeção');
  });
});

test('compra lançada num mês futuro continua sem mudar o Livre enquanto cabe no consumo típico; estorno de mês passado fica como era', () => {
  const a = telas(dados());
  const d = dados(); d.gastos.push({ data: '2027-01-12', desc: 'Loja', valor: 500, precisava: 'Sim', forma: 'PIX', obs: '' });
  const b = telas(d);
  assert.ok(Math.abs(b.livre - a.livre) < 0.01);
  assert.ok(Math.abs(b.pv - (a.pv - 500)) < 0.01);
  // o estorno no mês atual (dezembro) não entra no modelo dos meses futuros como estorno
  const d2 = dados(); d2.gastos.push({ data: '2026-12-10', desc: 'Estorno', valor: -200, precisava: 'Sim', forma: 'PIX', obs: '' });
  const c = telas(d2);
  assert.ok(Math.abs(c.pv - a.pv) < 0.01);
});
