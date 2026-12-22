// v1.15 · meses futuros: o consumo que o modelo ainda espera aparece listrado na Cascata e no Orçamento,
// e as Caixinhas previstas do Fluxo abrem em cada caixinha
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const Motor = require('../src/engine.js'), Projecao = require('../src/projecao.js'), Fluxo = require('../src/fluxo.js');
const HOJE = '2026-12-22';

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

// recorta uma função do app.js pelo nome (conta as chaves; o app não tem chave solta dentro de texto)
function funcao(s, nome) {
  const i = s.indexOf('function ' + nome + '('); assert.ok(i >= 0, nome);
  let k = s.indexOf('{', i), n = 0;
  for (let j = k; j < s.length; j++) { if (s[j] === '{') n++; else if (s[j] === '}' && --n === 0) return s.slice(i, j + 1); }
  throw new Error('sem fim: ' + nome);
}
const linhaConst = (s, nome) => { const m = s.match(new RegExp('  const ' + nome + ' = [^\\n]*(\\n    [^\\n]*)*\\n  };')); assert.ok(m, nome); return m[0]; };

test('Projeção: cada mês da tabela diz o consumo já lançado e quanto o modelo espera a mais', () => {
  const d = dados(), res = Motor.calcular(d, HOJE), P = Projecao.calcular(d, res);
  assert.ok(P.tabela, P.erro);
  const jan = P.tabela.find((l) => l.chave === '2027-01'), fev = P.tabela.find((l) => l.chave === '2027-02');
  assert.ok(jan && fev, 'as linhas têm a chave do mês');
  assert.strictEqual(jan.consumoLancado, 300, 'o dentista lançado conta; a parcela não');
  assert.strictEqual(fev.consumoLancado, 0);
  assert.ok(Math.abs(jan.consumoLancado + jan.consumoPrevisto - jan.consumo) < 0.01, 'lançado + previsto = consumo da Projeção');
  assert.ok(Math.abs(fev.consumoPrevisto - fev.consumo) < 0.01, 'sem nada lançado, o previsto é o consumo inteiro');
  assert.ok(jan.consumoPrevisto < fev.consumoPrevisto, 'o que já está lançado sai do previsto');
  // nada além do lançado: o previsto não fica negativo
  const d2 = dados(); d2.gastos.push({ data: '2027-02-10', desc: 'Viagem cara', valor: 9000, precisava: 'Não', forma: 'PIX', obs: '' });
  const P2 = Projecao.calcular(d2, Motor.calcular(d2, HOJE)), f2 = P2.tabela.find((l) => l.chave === '2027-02');
  assert.strictEqual(f2.consumoPrevisto, 0);
  assert.strictEqual(f2.consumoLancado, 9000);
});

// a Cascata do mês futuro, montada com o código do app.js
function cascata(proj, lp) {
  const s = src('app.js'), MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const corpo = `${linhaConst(s, 'consumoPrevistoMes')}\n${funcao(s, 'painelCascata')}\nreturn painelCascata(lp, 'fevereiro');`;
  const E = { hoje: HOJE, proj, res: { orcamento: () => ({ linhas: [] }) } };
  const brl = (v) => (v < 0 ? '−' : '') + 'R$ ' + nf0.format(Math.round(Math.abs(v)));
  return new Function('E', 'lp', 'brl', 'esc', 'info', 'pct', 'nf0', 'seguro', 'MESES', corpo)(E, lp, brl, (x) => String(x).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'),
    (t) => `<button data-dica="${t}">i</button>`, (v) => Math.round(v * 100) + '%', nf0, (f, d) => { try { return f(); } catch (e) { return d; } }, MESES);
}
test('Cascata do mês futuro: o consumo previsto entra listrado na coluna Consumo e a sobra prevista desconta ele', () => {
  const d = dados(), res = Motor.calcular(d, HOJE), P = Projecao.calcular(d, res);
  const lp = res.painel.find((l) => l.mes === '2027-02'), fev = P.tabela.find((l) => l.chave === '2027-02');
  const h = cascata(P, lp), prev = fev.consumoPrevisto;
  assert.match(h, /<i class="cs-prev"/, 'a coluna do consumo tem a parte listrada');
  assert.match(h, /repeating-linear-gradient\(45deg/);
  const sobraP = Math.round(lp.sobra - prev);
  assert.match(h, new RegExp('data-n="Sobra"'), 'a última coluna é a sobra');
  assert.ok(h.includes(`data-v="${sobraP}" data-k="tot"`), 'a sobra prevista = sobra do lançado − previsto');
  assert.match(h, /Sobra prevista/); assert.match(h, /só com o lançado/);
  assert.match(h, /lançado<\/span><span><i class="cs-lg-p"><\/i>previsto pelo modelo/, 'legenda das duas partes');
  assert.match(h, /com o consumo previsto/);
  // a coluna Consumo soma o lançado e o previsto (e o micro "tirar do mês" tira os dois juntos)
  const cons = h.match(/data-v="(-?\d+)" data-k="out" data-n="Consumo"/);
  assert.ok(cons && Math.abs(+cons[1] + prev) <= 1, 'Consumo = −(lançado + previsto)');
  // sem previsão (Projeção sem histórico), a cascata fica como era
  const h0 = cascata(null, lp);
  assert.doesNotMatch(h0, /cs-prev|cs-leg|Sobra prevista/);
  assert.ok(h0.includes(`data-v="${Math.round(lp.sobra)}" data-k="tot"`));
});

test('Orçamento: meses futuros ganham o segmento pontilhado do consumo previsto, com legenda e dica', () => {
  const s = src('app.js'), f = funcao(s, 'orcamentoPainel');
  assert.match(f, /prev: pv \? pv\.v : 0/);
  assert.match(f, /\['prev', 'Consumo previsto', ''\]/, 'legenda só quando há previsto (temPrev)');
  assert.match(f, /\+ previsto ' \+ brl\(d\.prev\)/, 'a dica do toque soma o previsto');
  assert.match(f, /d\.fixos \+ d\.ess \+ d\.esc \+ d\.prev \+ d\.cx \+ d\.guard/, 'a escala do gráfico conta o previsto');
  assert.match(f, /ol-prev/, 'a lista do mês escolhido mostra o previsto à parte');
  // o Gasto do mês e as linhas do plano não mudam: o previsto fica fora deles
  assert.match(f, /const consumo = d\.fixos \+ d\.ess \+ d\.esc \+ d\.cx;/);
  const css = src('style.css');
  assert.match(css, /\.seg-prev, \.orc-leg i\.seg-prev \{[^}]*dashed[^}]*radial-gradient/, 'pontilhado com contorno tracejado, diferente das listras do Guardado');
  // só meses depois do atual: o mês aberto continua com o Ritmo
  assert.match(linhaConst(s, 'consumoPrevistoMes'), /if \(!\(mes > E\.hoje\.slice\(0, 7\)\)\) return null;/);
});

test('Mês futuro: o Livre (cartão, destaque do celular e cartão do computador) desconta o mesmo consumo previsto da Cascata', () => {
  const s = src('app.js');
  assert.match(s, /const pvL = consumoPrevistoMes\(mes\), livre = lp\.sobra - \(pvL \? pvL\.v : 0\);/);
  assert.match(s, /h \+= kpi\('Livre', brl\(livre\), L, livre < -0\.5/);
  assert.match(s, /const pv = consumoPrevistoMes\(mes\), p = partes\(lp\.sobra - \(pv \? pv\.v : 0\)\);/, 'destaque do celular');
  assert.match(s, /const pv = consumoPrevistoMes\(mes\), sob = lp\.sobra - \(pv \? pv\.v : 0\);/, 'cartão do computador');
});

test('Fluxo: Caixinhas previstas abre em cada caixinha, com quanto vai para cada uma', () => {
  const d = dados(), res = Motor.calcular(d, HOJE), F = Fluxo.calcular(d, res, HOJE, '2027-02');
  const dest = F.destinos.find((x) => x.nome === 'Caixinhas previstas');
  assert.ok(dest && dest.v > 0);
  const it = F.itens['Caixinhas previstas'];
  assert.deepStrictEqual(Object.keys(it).sort(), ['Carro', 'Casa', 'Reserva', 'Viagem']);
  assert.ok(Math.abs(Object.values(it).reduce((a, v) => a + v, 0) - dest.v) <= 0.5, 'os itens somam o bloco');
  assert.ok(it.Viagem > it.Casa, '8% vai mais que 5%');
  // as quatro abrem por nome, sem juntar em "Outros", no celular e no computador
  const cel = Fluxo.layoutCel(F, 380, 'Caixinhas previstas', (t) => t.length * 7);
  const nomes = JSON.stringify(cel);
  ['Casa', 'Viagem', 'Reserva', 'Carro'].forEach((n) => assert.ok(nomes.includes('"gn":"' + n + '"'), n + ' no celular'));
  const L = Fluxo.layout(F, 900, 500, 'Caixinhas previstas');
  assert.strictEqual(L.sub.length, 4, '4 caixinhas na 4ª coluna');
  assert.ok(!L.sub.some((x) => x.nome === 'Outros'));
  // período de vários meses soma cada caixinha
  const F2 = Fluxo.calcular(d, res, HOJE, '2027-01', '2027-02');
  assert.ok(Math.abs(F2.itens['Caixinhas previstas'].Casa - 2 * it.Casa) < 0.02);
});
