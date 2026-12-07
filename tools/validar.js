const XLSX = require('xlsx'); const fs = require('fs');
const Imp = require('../src/importer.js'); const Motor = require('../src/engine.js');
const arq = process.argv[2]; const hoje = process.argv[3] || '2026-12-07';
const buf = fs.readFileSync(arq);
const wb = XLSX.read(buf, { type: 'buffer', cellDates: false });
const dados = Imp.importarWorkbook(wb, XLSX);
console.log('gastos', dados.gastos.length, 'renda', dados.renda.length, 'faseProj', JSON.stringify(dados.faseProj), dados.avisos);
const res = Motor.calcular(dados, hoje);
console.log('avisos motor', res.avisos);
// Painel
const pm = XLSX.utils.sheet_to_json(wb.Sheets['Painel_Mensal'], { header: 1, raw: true });
const cab = pm.findIndex(r => r[0] === 'Mês');
const cols = ['mes','renda','separado','saldoAnterior','ajuste','disponivel','consumo','arrasto','sobra','assinaturas','cartaoBTG','cartaoNubank','pago','faturaEsperada','paraConsumo'];
let dif = 0, n = 0;
pm.slice(cab + 1).forEach(r => {
  if (typeof r[0] !== 'number') return;
  const mes = Imp.serialParaISO(r[0]).slice(0, 7);
  const l = res.painel.find(x => x.mes === mes);
  if (!l) { console.log('falta mês', mes); dif++; return; }
  cols.slice(1).forEach((c, i) => {
    const esp = r[i + 1] == null ? null : r[i + 1]; const got = l[c];
    n++;
    if ((esp == null && got != null && got !== 0 && c !== 'faturaEsperada') || (esp != null && Math.abs((got || 0) - esp) > 0.006)) { dif++; console.log('DIF', mes, c, 'planilha', esp, 'app', got); }
  });
});
console.log('Painel: comparações', n, 'diferenças', dif, 'meses app', res.painel.length);
// Distribuição
const di = XLSX.utils.sheet_to_json(wb.Sheets['Distribuição'], { header: 1, raw: true }).slice(1).filter(r => r[0] != null);
const key = (m, d, v, o) => m + '|' + d + '|' + (Math.round(v * 100) / 100) + '|' + o;
const setP = {}; di.forEach(r => { const k = key(Imp.serialParaISO(r[0]).slice(0, 7), r[1], r[2], r[3]); setP[k] = (setP[k] || 0) + 1; });
const setA = {}; res.distribuicao.forEach(x => { const k = key(x.mes, x.desc, x.valor, x.orcamento); setA[k] = (setA[k] || 0) + 1; });
let dd = 0; Object.keys(setP).forEach(k => { if (setP[k] !== setA[k]) { dd++; if (dd < 15) console.log('DIST planilha', k, setP[k], 'app', setA[k] || 0); } });
Object.keys(setA).forEach(k => { if (!setP[k]) { dd++; if (dd < 25) console.log('DIST só app', k); } });
console.log('Distribuição: linhas planilha', di.length, 'app', res.distribuicao.length, 'diferenças', dd);
// Burndown
const bd = XLSX.utils.sheet_to_json(wb.Sheets['Aux_Burndown'], { header: 1, raw: true }).slice(1).filter(r => typeof r[0] === 'number');
let db = 0;
bd.forEach(r => {
  const dia = Imp.serialParaISO(r[0]); const mes = dia.slice(0, 7); const d = +dia.slice(8);
  const m = res.ritmo.meses[mes]; if (!m) { db++; return; }
  const real = r[2] === '' || r[2] == null ? null : r[2];
  const chk = (nome, esp, got) => { if (esp != null && Math.abs(esp - got) > 0.011) { db++; if (db < 20) console.log('BD', dia, nome, esp, got); } };
  if (real != null) chk('real', real, m.real[d]);
  chk('meta', r[3], m.refDiaria * d);
  chk('fase', r[5], m.linhaFase[d]);
});
console.log('Burndown: dias', bd.length, 'diferenças', db);
console.log('cartão ritmo', JSON.stringify(res.ritmo.cartao));
// Projeção (coluna E) e faixa do modelo (bd_FaixaPrevisao)
{
  const mesH = hoje.slice(0, 7), m = res.ritmo.meses[mesH];
  let dp = 0, np = 0;
  bd.forEach((r) => {
    const dia = Imp.serialParaISO(r[0]); if (dia.slice(0, 7) !== mesH || r[4] == null || r[4] === '') return;
    np++; const got = m.projecao ? m.projecao[+dia.slice(8)] : undefined;
    if (got == null || Math.abs(got - r[4]) > 0.011) { dp++; if (dp < 10) console.log('PROJ', dia, r[4], got); }
  });
  console.log('Projeção: dias', np, 'diferenças', dp);
  const nm = (wb.Workbook.Names || []).find((n) => n.Name === 'bd_FaixaPrevisao');
  console.log('Faixa planilha', nm && nm.Ref, '| app', m.faixa && [m.faixa.p10, m.faixa.fim, m.faixa.p90, m.faixa.venc].map((x) => Math.round(x * 100) / 100).join('|'));
  const nr = (wb.Workbook.Names || []).find((n) => n.Name === 'bd_RestantePrevisto');
  console.log('Restante planilha', nr && nr.Ref, '| app', m.restantePrevisto && m.restantePrevisto.toFixed(2), '| faseProj app', JSON.stringify(res.ritmo.faseProjNovo));
  console.log('cartão fim', JSON.stringify(res.ritmo.cartao.fim));
}
// Cartões: Pago calculado x Pago da planilha; esperado no app; na conta
{
  const CT = require('../src/cartoes.js');
  const S = CT.carregar(dados, hoje);
  const pg = CT.pagoPorMes(S); let dpg = 0;
  const meses = new Set([...Object.keys(pg), ...Object.keys(dados.entradas.pago)]);
  meses.forEach((m) => { const a = pg[m] || 0, b = dados.entradas.pago[m] || 0; if (Math.abs(a - b) > 0.006) { dpg++; console.log('PAGO', m, 'planilha', b, 'app', a); } });
  console.log('Pago: meses', meses.size, 'diferenças', dpg, '| compras', S.compras.length, 'pagamentos', S.pags.length, 'alocações', S.alocs.length);
  S.cartoes.forEach((c) => console.log('cartão', c, 'esperado app', CT.esperadoApp(S, c), JSON.stringify(CT.resumo(S, c))));
  const nc = res.naConta(); console.log('na conta', nc && nc.conta.toFixed(2), 'livre', nc && nc.livre.toFixed(2));
  console.log('últimas conferências', JSON.stringify(dados.cartoes.conferencias.slice(-4)));
  console.log('parcelas ativas', CT.parcelas(S).length, JSON.stringify(CT.parcelas(S)[0]));
}
{ const cv = res.custoVida(); console.log('custo de vida', Math.round(cv.vida), 'mínimo', Math.round(cv.minimo), 'básico', Math.round(cv.basico), '(planilha 4020 / 2106 / 1814)'); }
// Projeção / cartão "Caixinhas até dez/27": app x Projeção!Z3:Z12 e tabela (B:N das linhas 7-18)
{
  const Proj = require('../src/projecao.js');
  const pl = dados.projecaoPlanilha, p = Proj.calcular(dados, res);
  if (!pl || !p || p.erro) console.log('Projeção do cartão: sem dados para comparar', p && p.erro);
  else {
    let dp = 0, n = 0;
    p.tabela.forEach((t, i) => {
      const q = pl.tabela[i]; if (!q) { dp++; return; }
      ['renda', 'inv', 'cx', 'assin', 'parc', 'consumo', 'sobraP10', 'sobraP50', 'sobraP90', 'acuP10', 'acuP50', 'acuP90'].forEach((k) => {
        n++; if (Math.abs(t[k] - q[k]) > 0.011) { dp++; if (dp < 15) console.log('PROJ-TAB', t.mes, k, 'planilha', q[k], 'app', t[k]); }
      });
    });
    const z = [['faltaP50', Math.round(p.faltaP50), pl.faltaP50], ['faltaP90', Math.round(p.faltaP90), pl.faltaP90], ['pctPlano', p.pctPlano, pl.pctPlano], ['chanceDeficit', p.chanceDeficit, pl.chanceDeficit],
      ['piorValor', Math.round(p.piorValor), pl.piorValor], ['piorCenario', Math.round(p.piorCenario), pl.piorCenario]];
    z.forEach(([k, a, b]) => { n++; if (Math.abs(a - b) > 0.0001) { dp++; console.log('PROJ-Z', k, 'planilha', b, 'app', a); } });
    n++; if (p.texto1 !== pl.texto1.replace(/R\$\s/g, 'R$ ') && p.texto1.replace(/\s+/g, ' ') !== pl.texto1.replace(/\s+/g, ' ')) { dp++; console.log('PROJ-T1', '\n planilha', pl.texto1, '\n app     ', p.texto1); }
    n++; if (p.texto2.replace(/\s+/g, ' ') !== pl.texto2.replace(/\s+/g, ' ')) { dp++; console.log('PROJ-T2', '\n planilha', pl.texto2, '\n app     ', p.texto2); }
    console.log('Projeção das caixinhas: comparações', n, 'diferenças', dp, '|', p.texto1);
  }
}
// Ações das parcelas: nenhuma deve quebrar os totais além do esperado
{
  const Par = require('../src/parcelas.js'), CT = require('../src/cartoes.js');
  const clone = () => JSON.parse(JSON.stringify(dados));
  const S0 = CT.carregar(dados, hoje), ps = CT.parcelas(S0).filter((x) => x.faltam >= 2);
  let falhas = 0; const ck = (c, m) => { if (!c) { falhas++; console.log('PARCELAS FALHA', m); } };
  ck(ps.length > 0, 'nenhuma compra com 2+ parcelas a vencer para testar');
  if (ps.length) {
    const p = ps[0], soma = (d, ids) => Par.linhas(d, ids).reduce((s, i) => s + d.gastos[i].valor, 0);
    const tot0 = soma(dados, p), n0 = dados.gastos.length;
    let d = clone(), r = Par.antecipar(d, p, hoje, p.faltam, 0.01 + Math.round(p.restante * 90) / 100);
    ck(r.ok && r.qtd === p.faltam, 'antecipar ok'); ck(Par.pendentesAntecipar(d, p, hoje).length === 0, 'antecipar: nada mais a vencer'); ck(Math.abs(soma(d, p) - (tot0 - p.restante + r.pago)) < 0.006, 'antecipar: soma = antes - restante + pago');
    d = clone(); r = Par.antecipar(d, p, hoje, 1, 0.01 + Math.round(p.valor * 100) / 100 * 0.9);
    ck(r.ok && r.qtd === 1, 'antecipar 1 parcela'); ck(Par.pendentesAntecipar(d, p, hoje).length === p.faltam - 1, 'antecipar 1: uma sai das futuras');
    d = clone(); const cartA = d.gastos[Par.linhas(d, p)[0]].forma; r = Par.trocarCartao(d, p);
    ck(r.ok && Par.linhas(d, p).every((i) => d.gastos[i].forma === r.novo) && r.novo !== cartA, 'trocar cartão');
    d = clone(); r = Par.renomear(d, p, 'Novo nome teste');
    ck(r.ok && Par.linhas(d, p).every((i) => d.gastos[i].desc.startsWith('Novo nome teste (')), 'renomear mantém (i/n)');
    d = clone(); r = Par.cancelar(d, p, hoje);
    ck(r.ok && r.n === p.faltam && d.gastos.length === n0 - p.faltam && Math.abs(r.soma - p.restante) < 0.006, 'cancelar apaga só as futuras');
    const Mo = require('../src/engine.js'); Mo.calcular(d, hoje);  // recalcula sem quebrar
    ck(Par.proximoCodigo(dados) > 'P', 'proximoCodigo'); ck(Par.sufixo('Tablet (3/18)') === ' (3/18)' && Par.sufixo('Sem parcela') === '', 'sufixo');
  }
  console.log('Ações das parcelas: falhas', falhas, ps.length ? '| compra testada: ' + ps[0].nome + ' (' + ps[0].faltam + ' a vencer, restante ' + ps[0].restante + ')' : '');
}

// Assinaturas e planejados automáticos: o app regera os lançamentos que a planilha gravou
{
  const Auto = require('../src/auto.js'), Mo = require('../src/engine.js');
  const clone = () => JSON.parse(JSON.stringify(dados));
  let falhas = 0; const ck = (c, m) => { if (!c) { falhas++; console.log('AUTO FALHA', m); } };
  const nl = (s) => String(s || '').replace(/\r\n/g, '\n');
  const ehPl = (g) => Mo.tagPlanejado(g.obs) > 0;
  const ehAs = (g) => String(g.forma).trim() === 'Assinatura';
  const mes0 = hoje.slice(0, 7), lim = Mo.somaMes(mes0, 12);
  // 1. idempotência: nada a mudar na planilha tal como está
  let d = clone(); const r0 = Auto.atualizar(d, hoje);
  ck(!r0.mudou && d.gastos.length === dados.gastos.length, 'idempotência: ' + JSON.stringify(r0));
  // 2. apaga o que o Atualizar gera (de hoje até +12 meses; planejados: só o futuro) e regera
  const ass0 = (g) => ehAs(g) && g.data.slice(0, 7) >= mes0 && g.data.slice(0, 7) <= lim;
  const pl0 = (g) => ehPl(g) && g.data > hoje;
  d = clone(); d.gastos = d.gastos.filter((g) => !ass0(g) && !pl0(g));
  const apagados = dados.gastos.length - d.gastos.length;
  const r1 = Auto.atualizar(d, hoje);
  const chave = (g) => [g.data, g.desc, (Math.round(g.valor * 100) / 100), g.precisava, g.forma, nl(g.obs)].join('|');
  const conta = (arr) => arr.reduce((o, g) => { const k = chave(g); o[k] = (o[k] || 0) + 1; return o; }, {});
  const A = conta(dados.gastos.filter((g) => ass0(g) || pl0(g))), B = conta(d.gastos.filter((g) => ass0(g) || pl0(g)));
  let dif = 0; new Set([...Object.keys(A), ...Object.keys(B)]).forEach((k) => { if (A[k] !== B[k]) { dif++; console.log('AUTO DIF', k, 'planilha', A[k] || 0, 'app', B[k] || 0); } });
  console.log('Assinaturas/planejados regerados: apagados', apagados, 'criados', r1.assinaturas.criadas, 'assinaturas +', r1.planejados, 'planejados | diferenças', dif);
  ck(dif === 0, 'lançamentos regerados iguais aos da planilha');
  // 3. Painel mensal com os lançamentos regerados
  const resD = Mo.calcular(d, hoje); let dpm = 0, npm = 0;
  res.painel.forEach((l) => { const o = resD.painel.find((x) => x.mes === l.mes); cols.slice(1).forEach((c) => { npm++; if (!o || Math.abs((o[c] || 0) - (l[c] || 0)) > 0.006) { dpm++; if (dpm < 10) console.log('AUTO PAINEL', l.mes, c, l[c], o && o[c]); } }); });
  console.log('Painel com lançamentos regerados: comparações', npm, 'diferenças', dpm); ck(dpm === 0, 'painel igual');
  // 4. mudanças: preço, dia, desativar, planejado novo, vencida
  const ass = Auto.listarAssinaturas(dados, hoje).filter((x) => x.ativa && x.frequencia === 'Mensal')[0];
  d = clone(); Auto.editarAssinatura(d, ass.nome, { valor: ass.valor + 10, dia: 5 }, hoje); const r2_ = Auto.gerarAssinaturas(d, hoje);
  ck(r2_.atualizadas > 0 && r2_.redatadas > 0, 'editar valor e dia reajusta e muda a data: ' + JSON.stringify(r2_));
  d = clone(); const pend = Auto.desativarAssinatura(d, ass.nome, hoje); const nApag = Auto.apagarIndices(d, pend.futuros);
  ck(nApag > 0 && !Auto.gerarAssinaturas(d, hoje).mudou, 'desativar apaga os futuros e não regera');
  d = clone(); const rp = Auto.salvarItem(d, { nome: 'Teste', tipo: 'Recorrente', valor: 50, cada: 3, ini: mes0, lancar: 'Escolha', dia: 28 });
  const np = Auto.sincronizarPlanejados(d, hoje); ck(rp.ok && np >= 4, 'planejado novo lança as ocorrências: ' + np);
  const vc = Auto.provisoesVencidas(d, '2027-07-15'); ck(vc.length >= 1 && vc.every((x) => x.data < '2027-07-15'), 'provisões vencidas');
  const i0 = vc[0].idx, id0 = vc[0].id; Auto.provisaoResolver(d, i0, true); ck(/planejado #/.test(d.gastos[i0].obs), 'Sim vira planejado #N');
  if (vc.length > 1) {
    const ult = vc[vc.length - 1], n0 = d.gastos.length;
    ck(Auto.provisaoResolver(d, ult.idx, false) && d.gastos.length === n0 - 1, 'Não remove a linha');
    ck(d.planejados.meses.some((m) => m.id === ult.id && m.mes === ult.data.slice(0, 7) && m.valor === 0), 'Não pula o mês do item');
    Auto.sincronizarPlanejados(d, '2027-07-15'); ck(!d.gastos.some((g) => Mo.tagPlanejado(g.obs) === ult.id && g.data === ult.data), 'Não: o Atualizar não recria');
  }
  ck(Auto.provisaoPrazo('2026-12-09') === '2027-01-05' && Auto.provisaoPrazo('2026-12-31') === '2027-01-10', 'prazo da provisão');
  console.log('Auto: falhas', falhas);
}
