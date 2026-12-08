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

// Virada do mês: recalibração do Modelo do Ritmo, grupos, plano do mês, Fechamentos e a lista da Virada
{
  const Md = require('../src/modelo.js'), V = require('../src/virada.js'), Mo = require('../src/engine.js');
  const clone = () => JSON.parse(JSON.stringify(dados));
  let falhas = 0; const ck = (c, m) => { if (!c) { falhas++; console.log('VIRADA FALHA', m); } };
  // 1. recalibração × Aux_ModeloRitmo gravado (tolerância 1e-6)
  const g = dados.modeloRitmo;
  if (!g) { console.log('Modelo do Ritmo: sem Aux_ModeloRitmo no xlsm, nada a comparar'); } else {
    const r = Md.recalibrar(clone(), hoje); ck(r.ok, 'recalibrar: ' + r.motivo);
    if (r.ok) {
      const m = r.modelo; let n = 0, max = 0, nd = 0;
      const cmp = (nome, a, b) => { n++; const d = Math.abs(a - b); if (d > max) max = d; if (d > 1e-6) { nd++; console.log('MODELO DIF', nome, a, b); } };
      ['meses', 'kz'].forEach((k) => cmp(k, m[k], g[k]));
      ck(m.baseDe === g.baseDe && m.baseAte === g.baseAte, 'base ' + m.baseDe + '-' + m.baseAte + ' x ' + g.baseDe + '-' + g.baseAte);
      m.trechos.forEach((t, j) => { const o = g.trechos[j]; ['venc', 'erro', 'q10', 'q90', 'lam'].forEach((k) => cmp('t' + (j + 1) + k, t[k], o[k])); ['mae', 'peso', 'b', 'mu', 'sd'].forEach((k) => t[k].forEach((x, i) => cmp('t' + (j + 1) + k + i, x, o[k][i]))); });
      console.log('Modelo do Ritmo recalibrado × Aux_ModeloRitmo: comparações', n, 'maior diferença', max.toExponential(2), 'acima de 1e-6:', nd);
      ck(nd === 0, 'modelo igual ao gravado');
    }
    // a recalibração só dispara em mês novo
    let d = clone(); ck(!Md.recalibrarSeMesNovo(d, hoje).feito, 'mesmo mês não recalibra'); const r2_ = Md.recalibrarSeMesNovo(d, '2027-01-03');
    ck(r2_.feito && d.modeloRitmo.baseAte === '2026-12' && d.modeloRitmo.meses === g.meses + 1, 'mês novo recalibra e entra dezembro: ' + JSON.stringify(r2_));
    ck(Mo.calcular(d, '2027-01-03').ritmo, 'motor roda com o modelo novo');
  }
  // 2. grupos × coluna Grupo da Distribuição
  const G = V.criarGrupos(dados), dist = XLSX.utils.sheet_to_json(wb.Sheets['Distribuição'], { header: 1, raw: true }).slice(1).filter((r) => r[0] != null);
  const kg = (m, d_, v, gr) => m + '|' + d_ + '|' + (Math.round(v * 100) / 100) + '|' + gr, A_ = {}, B_ = {};
  dist.forEach((r) => { const k = kg(Imp.serialParaISO(r[0]).slice(0, 7), r[1], r[2], r[7]); A_[k] = (A_[k] || 0) + 1; });
  res.distribuicao.forEach((x) => { const b = res.base.g[x.origem], k = kg(x.mes, x.desc, x.valor, G.grupoDe(b.desc, b.obs)); B_[k] = (B_[k] || 0) + 1; });
  let dg = 0; new Set([...Object.keys(A_), ...Object.keys(B_)]).forEach((k) => { if (A_[k] !== B_[k]) { dg++; if (dg < 6) console.log('GRUPO DIF', k, A_[k] || 0, B_[k] || 0); } });
  console.log('Grupos × Distribuição: linhas', dist.length, 'diferenças', dg); ck(dg === 0, 'grupos');
  // 3. plano do mês × DB_PlanoCongelado do mês atual
  const mes0 = hoje.slice(0, 7), grav = dados.planoCongelado.filter((p) => p.mes === mes0);
  if (grav.length) {
    const p = V.planoDoMes(dados, res, mes0); let dp = 0, np = 0;
    ck(!!p, 'plano do mês calcula');
    if (p) V.LINHAS.concat([V.SOBRA_PLAN]).forEach((nome, i) => {
      const x = grav.find((y) => y.linha === nome); if (!x) return;
      np += 2; const pr = Math.round(p.pct[i + 1] * 10 + 1e-9) / 10, rs = Math.round(p.rs[i + 1] * 100 + 1e-9) / 100;
      if (Math.abs(pr - x.pct) > 0.0001) { dp++; console.log('PLANO DIF %', nome, x.pct, pr); }
      if (Math.abs(rs - x.rs) > 0.006) { dp++; console.log('PLANO DIF R$', nome, x.rs, rs); }
    });
    console.log('Plano do mês × DB_PlanoCongelado (' + mes0 + '): comparações', np, 'diferenças', dp); ck(dp === 0, 'plano igual ao gravado');
    // regra do dia 7 a 10
    let d = clone(); d.planoCongelado = d.planoCongelado.filter((p_) => p_.mes !== mes0); const rr = Mo.calcular(d, '2026-12-06');
    ck(!V.planoAutoCongelar(d, rr, '2026-12-06') && V.planoEstado(d, mes0, '2026-12-06') === 'rascunho', 'antes do dia 7 não congela');
    ck(V.planoAutoCongelar(d, rr, '2026-12-07') && V.planoEstado(d, mes0, '2026-12-07') === 'ajustavel', 'dia 7 congela sozinho');
    ck(V.planoCongelar(d, rr, mes0, 'manual', '2026-12-10') && V.planoInfo(d, mes0).como === 'ajuste', 'até o dia 10 ajusta (como = ajuste)');
    ck(V.planoEstado(d, mes0, '2026-12-11') === 'travado' && !V.planoCongelar(d, rr, mes0, 'manual', '2026-12-11'), 'dia 11 trava');
    ck(Mo.calcular(d, '2026-12-11').orcamento(mes0).congelado, 'orçamento enxerga o plano congelado');
  }
  // 4. Fechamentos × aba gravada
  const cf = V.compararFechamentos(dados, res, hoje), fech = cf.difs.filter((x) => x.situacao === 'fechado').length;
  console.log('Fechamentos × aba da planilha: meses', cf.meses, 'células', cf.comparacoes, 'diferenças', cf.difs.length, '(em linhas "fechado", congeladas na época:', fech + ')');
  cf.difs.forEach((x) => console.log('  FECH', x.mes, x.col, JSON.stringify(x.planilha), '→', JSON.stringify(x.app)));
  { const d = clone(), r0 = V.atualizarFechamentos(d, res, hoje); ck(!r0.mudou && d.fechamentos.length === dados.fechamentos.length, 'Fechamentos: nada a mudar hoje'); }
  { const d = clone(), nv = '2027-01-03', rr = Mo.calcular(d, nv), r1 = V.atualizarFechamentos(d, rr, nv);
    ck(r1.novas.join() === '2026-12' && d.fechamentos[0].mes === '2026-12' && /aberto até 05\/01/.test(d.fechamentos[0].situacao) && /Renda R\$/.test(r1.resumo), 'Fechamentos: dezembro fecha em janeiro com resumo');
    const rr2 = Mo.calcular(d, '2027-01-06'); V.atualizarFechamentos(d, rr2, '2027-01-06'); ck(d.fechamentos[0].situacao === 'fechado', 'Fechamentos: depois do dia 5 congela'); }
  // 5. Lista da Virada e pergunta Sim/Não (de trás para frente)
  { const chk = V.checklist(dados, res, hoje); ck(chk.itens.length === 12 && chk.fim === '2026-11' && chk.ini === '2026-12', 'lista da Virada: ' + chk.itens.length); console.log('Virada (' + hoje + '):', chk.feitos + '/' + chk.itens.length, V.faltaTexto(chk)); }
  { const Au = require('../src/auto.js'), d = clone(), nv = '2027-07-15';
    Au.salvarItem(d, { nome: 'Teste Virada', tipo: 'Recorrente', valor: 50, cada: 1, ini: mes0, lancar: 'Escolha', dia: 28 }); Au.sincronizarPlanejados(d, hoje);
    const lista = Au.provisoesVencidas(d, nv), n0 = d.gastos.length;
    if (lista.length >= 2) {
      lista.slice().sort((a, b) => b.idx - a.idx).forEach((x, k) => Au.provisaoResolver(d, x.idx, k % 2 === 0));      // alterna Sim/Não, de trás para frente
      const sim = Math.ceil(lista.length / 2), nao = lista.length - sim;
      ck(Au.provisoesVencidas(d, nv).length === 0 && d.gastos.length === n0 - nao, 'responder de trás para frente zera a lista (' + lista.length + ': ' + sim + ' sim, ' + nao + ' não)');
      ck(V.checklist(d, Mo.calcular(d, nv), nv).itens.find((x) => x.chave === 'provis').estado === 2, 'item das provisões marca feito');
    } else ck(false, 'esperava 2+ provisões vencidas no teste');
  }
  console.log('Virada: falhas', falhas);
}

// Caixinhas: saldos, plano de 12 meses e Planejar % contra o que a planilha tem gravado
{
  const Cx = require('../src/caixinhas.js'), PP = require('../src/planejarpct.js'), Mo = require('../src/engine.js');
  const clone = () => JSON.parse(JSON.stringify(dados));
  let falhas = 0; const ck = (c, m) => { if (!c) { falhas++; console.log('CAIXINHAS FALHA', m); } };
  const S = Cx.carregar(dados, res.renda, hoje), mes0 = hoje.slice(0, 7);
  ck(S.itens.length === dados.caixinhas.filter((c) => c.ativa).length, 'ativas: ' + S.itens.length);
  // 1. Saldo: Saúde (gravada em 02/12) → o "calculado" de 06/12 que gerou a Diferença na conferência gravada no cadastro
  let ds = 0, ns = 0;
  const sa = XLSX.utils.sheet_to_json(wb.Sheets['Saúde'], { header: 1, raw: true });
  const iSa = sa.findIndex((r) => r[1] === 'Caixinha marcada');
  const dSaude = sa[1] && /Atualizada em (\d\d)\/(\d\d)\/(\d{4})/.exec(String(sa[1][1]));
  if (iSa >= 0 && dSaude) {
    const dia = dSaude[3] + '-' + dSaude[2] + '-' + dSaude[1];
    for (let r = iSa + 1; r < sa.length && typeof sa[r][2] === 'number' && sa[r][1] !== 'Outras reservas (R$)'; r++) {
      const c = dados.caixinhas.find((x) => x.nome === sa[r][1]); if (!c || typeof c.dif !== 'number' || !/^\d{4}-\d{2}-\d{2}$/.test(c.saldoEm)) continue;
      const d = clone(); d.caixinhas.forEach((x) => { if (x.nome === c.nome) { x.saldoApp = sa[r][2]; x.saldoEm = dia; } });
      // saldo do app gravado em c.saldoEm foi digitado nesse dia: a Diferença = digitado - calculado (a partir do "Hoje" da Saúde, que é sem a parte dela)
      const S2 = Cx.carregar(d, res.renda, c.saldoEm), it = S2.itens.find((x) => x.nome === c.nome), difApp = Math.round((c.saldoApp - (it.hoje - it.hojeDela)) * 100) / 100;
      ns++; if (Math.abs(difApp - c.dif) > 0.011) { ds++; console.log('SALDO DIF', c.nome, 'planilha', c.dif, 'app', difApp); }
    }
  }
  console.log('Saldos (Saúde de ' + (dSaude ? dSaude[0].slice(14) : '?') + ' → Diferença na conferência): comparações', ns, 'diferenças', ds); ck(ns >= 2 && ds === 0, 'saldos: ' + ns + ' comparações');
  // 2. Plano de 12 meses × Projeção (Renda, Investimentos, Caixinhas, Assinaturas, Parcelas) e Painel mensal (Separado + assin.)
  const pr = XLSX.utils.sheet_to_json(wb.Sheets['Projeção'], { header: 1, raw: true });
  const iPr = pr.findIndex((r) => r[0] === 'Mês' && r[1] === 'Renda');
  const pm = XLSX.utils.sheet_to_json(wb.Sheets['Painel_Mensal'], { header: 1, raw: true }), iPm = pm.findIndex((r) => r[0] === 'Mês');
  const P = PP.carregar(dados, res, S), e = PP.novoEstado(P, dados);
  let dp = 0, np = 0; const cmp = (nome, esp, got, m) => { np++; if (Math.abs(esp - got) > 0.006) { dp++; console.log('PLANO DIF', m, nome, 'planilha', esp, 'app', got); } };
  for (let m = 0; m < 12; m++) {
    const l = pr[iPr + 1 + m]; if (!l) { dp++; continue; }
    cmp('renda', l[1], P.rendaM[m], P.ch[m]); cmp('investir', l[2], P.investir(m), P.ch[m]); cmp('caixinhas', l[3], PP.caixinhas(P, e, m), P.ch[m]);
    cmp('caixinhas (aporte do cálculo)', l[3], S.aporteMes(null, m + 1), P.ch[m]); cmp('assinaturas', l[4], P.assin[m], P.ch[m]); cmp('parcelas', l[5], P.parc[m], P.ch[m]);
    const lp = pm.slice(iPm + 1).find((r) => typeof r[0] === 'number' && Imp.serialParaISO(r[0]).slice(0, 7) === P.ch[m]);
    if (lp) { cmp('Painel: renda', lp[1], P.rendaM[m], P.ch[m]); cmp('Painel: separado + assin.', lp[2], P.investir(m) + PP.caixinhas(P, e, m) + P.assin[m], P.ch[m]); }
  }
  console.log('Plano (Planejar %) × Projeção e Painel_Mensal: comparações', np, 'diferenças', dp); ck(dp === 0, 'plano igual ao gravado');
  // 3. Caixinhas_Config (todo % gravado das ativas) e vigência (o último até o mês); DB_Percentuais não entra no Planejar % (é do orçamento, conferido no Painel e no plano congelado)
  let dc = 0, nc = 0;
  (dados.caixinhasPct || []).forEach((x) => {
    const it = S.itens.find((y) => y.nome.toLowerCase() === String(x.nome).toLowerCase()); if (!it || x.pct === null || !x.mes) return;
    nc++; if (Math.abs(S.pct(it, x.mes) - x.pct) > 1e-9 && it.tipo !== 'Saldo') { dc++; console.log('PCT DIF', x.nome, x.mes, x.pct, S.pct(it, x.mes)); }
  });
  console.log('Caixinhas_Config: % gravados conferidos', nc, 'diferenças', dc); ck(dc === 0, 'pct igual ao gravado');
  { const v = S.itens.find((x) => x.nome === 'Viagens'); ck(S.pct(v, '2027-12') === 0.09 && S.pct(v, '2026-11') === 0.04, 'vigência: nov/26 4%, dez/27 repete 9% (célula vazia)'); }
  // 4. Saldo de Saldo (Caixinhas_Saldo): igual ao que o "na conta" já usa
  { const g = S.saldoContaGuardado(), g2 = res.naConta ? res.naConta().guardado : null;
    console.log('Caixinhas de Saldo guardado (app)', Math.round(g.total * 100) / 100, 'na conta', g2 === null ? 'n/d' : Math.round(g2 * 100) / 100); if (g2 !== null) ck(Math.abs(g.total - g2) < 0.006, 'guardado = na conta'); }
  // 5. Operações
  { // Aportes: só vira lançamento quando marca a transferência; desmarcar no mês atual/futuro apaga a linha
    const d = clone(), Sx = Cx.carregar(d, res.renda, hoje), it = Sx.itens.find((x) => x.nome === 'Viagens'), n0 = d.gastos.length;
    ck(Sx.meuLancado(it, '2027-01') === 0 && it.aporteProj[1], 'jan/27 é só previsão');
    ck(Cx.adiantarMeu(Sx, it, '2027-01', it.aporte[1], '2026-12-07') === '' && d.gastos.length === n0 + 1, 'marcar cria a linha');
    const g = d.gastos.find((x) => x.desc === 'Caixinha: Viagens' && x.data === '2027-01-01'); ck(g && g.obs === 'transferido em 07/12/2026' && g.forma === 'Reserva', 'linha no dia 1 com "transferido em"');
    const S3 = Cx.carregar(d, Mo.calcular(d, hoje).renda, hoje), i3 = S3.itens.find((x) => x.nome === 'Viagens');
    ck(!i3.aporteProj[1] && Math.abs(S3.meuAdiantado(i3, '2027-01').v - it.aporte[1]) < 0.006 && Math.abs(i3.aporte[1] - it.aporte[1]) < 0.006, 'depois de marcar deixa de ser previsão e conta no mês de competência');
    ck(S3.dados.gastos.length === n0 + 1 && Cx.adiantarMeu(S3, i3, '2027-01', 0, '') === '' && d.gastos.length === n0, 'desmarcar apaga a linha (volta a ser previsão)');
    // parte dela só conta quando marca
    const p = Sx.itens.find((x) => x.nome === 'Casa'), k = 3; const antes = p.delaProj[k];
    Cx.salvarDelaMes(Sx, p, Sx.meses[k], 1000, '2026-12-07', true); const S4 = Cx.carregar(d, res.renda, hoje), p4 = S4.itens.find((x) => x.nome === 'Casa');
    ck(antes && !p4.delaProj[k] && p4.delaReg[k] && Math.abs(p4.delaMes[k] - 1000) < 0.006, 'parte dela: previsão vira registrada ao marcar');
    ck(Cx.apagarDelaMes(S4, p4, Sx.meses[k]) && Cx.carregar(d, res.renda, hoje).itens.find((x) => x.nome === 'Casa').delaProj[k], 'desmarcar volta a ser previsão');
    // guardar mais (avulso): entra no saldo mas não é o aporte do mês
    const S5 = Cx.carregar(d, res.renda, hoje), c5 = S5.itens.find((x) => x.nome === 'Carro'), h0 = c5.hoje, a0 = c5.aporte[0];
    Cx.guardarAvulso(S5, c5, 100); const S6 = Cx.carregar(d, Mo.calcular(d, hoje).renda, hoje), c6 = S6.itens.find((x) => x.nome === 'Carro');
    ck(Math.abs(c6.hoje - h0 - 100) < 0.01, 'avulso entra no saldo (' + (c6.hoje - h0).toFixed(2) + ')'); ck(c6.aporte[0] === a0 && S6.avulsoMes(c6, mes0) === 100, 'avulso não é o aporte do mês');
    // % : vale daquele mês em diante e os meses que repetiam o antigo vão junto
    const S7 = Cx.carregar(d, res.renda, hoje), c7 = S7.itens.find((x) => x.nome === 'Carro'), ex = S7.mesesParaCopiar(c7, '2027-01', 0.05);
    Cx.salvarPct(S7, c7, '2027-01', 0.05, ex.meses); const S8 = Cx.carregar(d, res.renda, hoje), c8 = S8.itens.find((x) => x.nome === 'Carro');
    ck(S8.pct(c8, '2026-12') === 0.04 && S8.pct(c8, '2027-01') === 0.05 && S8.pct(c8, '2027-08') === 0.05, '% vale do mês em diante');
    // sincronizar: aporte não transferido volta a % x base; transferido fica
    const d2 = clone(); const gx = d2.gastos.find((x) => x.desc === 'Caixinha: Casa' && x.data === '2026-12-01'); ck(!!gx, 'achou aporte de dez');
    const v0 = gx.valor; ck(Cx.sincronizarAportes(d2, res.renda, hoje) === 0 && gx.valor === v0, 'transferido fica como está');
    gx.obs = ''; gx.valor = 1; ck(Cx.sincronizarAportes(d2, res.renda, hoje) === 1 && Math.abs(gx.valor - v0) < 0.006, 'não transferido volta a % x base (' + v0 + ')');
  }
  { // gasto pago por caixinha: compra com "caixinha: nome" + "Resgate: nome" com "cobre:"; o orçamento do mês não pesa e o resgate neutraliza
    const d = clone(), Sx = Cx.carregar(d, res.renda, hoje), it = Sx.itens.find((x) => x.nome === 'Davi + Alice'), r0 = Mo.calcular(d, hoje), o0 = r0.orcamento(mes0);
    Cx.gastoDaCaixinha(Sx, it, { data: '2026-12-07', desc: 'Teste pizza', valorTotal: 80, valorCx: 50, forma: 'PIX', precisava: 'Não', obs: '' });
    const ult = d.gastos.filter((x) => x.desc === 'Teste pizza' || x.obs === 'cobre: Teste pizza');
    ck(ult.length === 3 && ult.some((x) => x.valor === 50 && x.obs === 'caixinha: Davi + Alice') && ult.some((x) => x.valor === 30 && x.obs === '') && ult.some((x) => x.valor === -50 && x.forma === 'Reserva'), 'gasto da caixinha grava compra, resto e resgate');
    const r1 = Mo.calcular(d, hoje), o1 = r1.orcamento(mes0); const lin = (o, n) => o.linhas.find((l) => l.linha === n);
    ck(Math.abs((lin(o1, 'Escolha').gastei - lin(o0, 'Escolha').gastei) - 30) < 0.006 && Math.abs((lin(o1, 'Caixinhas').gastei - lin(o0, 'Caixinhas').gastei)) < 0.006, 'só o resto (R$ 30) pesa em Escolha; a parte da caixinha se anula com o resgate');
    const sug = Cx.sugestoesPagosPorCaixinha(d, hoje, Mo.tipoMovimento);
    ck(Array.isArray(sug.sugestoes) && sug.semPar.every((x) => x.falta > 0), 'sugestões de marcar pagos');
    const d3 = clone(); const gg = d3.gastos.find((x) => x.desc === 'Xis Adelmo'); const o3 = gg.obs; d3.gastos.forEach((x) => { if (Cx.caixinhaQuePagou(x.obs) === 'Davi + Alice') x.obs = ''; }); const sg = Cx.sugestoesPagosPorCaixinha(d3, hoje, Mo.tipoMovimento);
    ck(sg.sugestoes.some((x) => x.candidatos.includes(d3.gastos.indexOf(gg))), 'achou o gasto sem marca do mesmo valor'); Cx.marcarPagoPorCaixinha(d3, d3.gastos.indexOf(gg), 'Davi + Alice'); ck(gg.obs === 'caixinha: Davi + Alice' && o3 === gg.obs, 'marcar devolve "caixinha: nome"');
  }
  console.log('Caixinhas: falhas', falhas);
}

// Tendência do orçamento (ModuloOrcamentoPainel): app × formas "orp_" gravadas no desenho da aba Consolidado
{
  const { execFileSync } = require('child_process'); const Td = require('../src/tendencia.js');
  let falhas = 0, n = 0; const ck = (c, m) => { n++; if (!c) { falhas++; console.log('TENDÊNCIA DIF', m); } };
  let xml = '';
  try {
    const lista = execFileSync('unzip', ['-Z1', arq], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n').filter((x) => /^xl\/drawings\/drawing\d+\.xml$/.test(x));
    for (const f of lista) { const t = execFileSync('unzip', ['-p', arq, f], { encoding: 'utf8', maxBuffer: 1 << 28 }); if (t.includes('name="orp_')) { xml = t; break; } }
  } catch (e) { /* sem unzip */ }
  const T = Td.calcular(dados, res, hoje, hoje.slice(0, 7));
  if (!xml) console.log('Tendência: a planilha não tem as formas orp_ gravadas (ou sem unzip): números do app não conferidos, só calculados:', T.meses.map((m) => m.ch + ' ' + Math.round(m.g) + '/' + Math.round(m.R)).join(' | '));
  else {
    const formas = {};
    (xml.match(/<xdr:(sp|grpSp)\b[\s\S]*?<\/xdr:\1>/g) || []).forEach(() => {});
    const re = /<xdr:sp\b[\s\S]*?<\/xdr:sp>/g; let m;
    while ((m = re.exec(xml))) {
      const nome = (m[0].match(/<xdr:cNvPr [^>]*name="(orp_[^"]*)"/) || [])[1]; if (!nome) continue;
      const cy = +((m[0].match(/<a:ext cx="\d+" cy="(\d+)"/) || [])[1] || 0), cx = +((m[0].match(/<a:ext cx="(\d+)"/) || [])[1] || 0);
      formas[nome] = { cy, cx, t: (m[0].match(/<a:t>[^<]*<\/a:t>/g) || []).map((x) => x.replace(/<\/?a:t>/g, '')).join('') };
    }
    const num = (s) => +String(s).replace(/[^\d]/g, '');
    // escala: EMU por R$ = soma das alturas dos segmentos ÷ gasto do mês (igual em todos os meses)
    let kEmu = 0;
    T.meses.forEach((mm) => { const hs = [1, 2, 3, 4].map((k) => (formas['orp_s' + mm.ch + '_' + k] || {}).cy || 0), sh = hs.reduce((a, b) => a + b, 0); if (sh && mm.g > 0.5 && !kEmu) kEmu = sh / mm.g; });
    ck(kEmu > 0, 'escala das barras encontrada');
    T.meses.forEach((mm) => {
      const v = formas['orp_v' + mm.ch];
      ck(v ? num(v.t) === Math.round(mm.g) : mm.g <= 0.5, mm.ch + ' total do gasto planilha ' + (v && v.t) + ' app ' + Math.round(mm.g));
      const rv = formas['orp_rv' + mm.ch] || formas['orp_rc' + mm.ch];
      ck(rv ? num(rv.t) === Math.round(mm.R) : mm.R <= 0, mm.ch + ' renda planilha ' + (rv && rv.t) + ' app ' + Math.round(mm.R));
      ck(!!formas['orp_rc' + mm.ch] === (mm.R > T.vMax + 0.5), mm.ch + ' renda acima da escala (seta) igual');
      [mm.F, mm.E, mm.S, mm.C].forEach((val, k) => {
        const s = formas['orp_s' + mm.ch + '_' + (k + 1)];
        if (val > 0.5) ck(s && Math.abs(s.cy / kEmu - val) < 0.5, mm.ch + ' segmento ' + (k + 1) + ' planilha ' + (s ? (s.cy / kEmu).toFixed(2) : 'falta') + ' app ' + val.toFixed(2)); else ck(!s, mm.ch + ' segmento ' + (k + 1) + ' ausente');
      });
      const h = formas['orp_h' + mm.ch];
      if (mm.R > mm.g + 0.5 && !(mm.R > T.vMax + 0.5)) ck(h && Math.abs(h.cy / kEmu - (mm.R - mm.g)) < 0.5, mm.ch + ' guardado hachurado planilha ' + (h ? (h.cy / kEmu).toFixed(2) : 'falta') + ' app ' + (mm.R - mm.g).toFixed(2));
    });
    const c = T.cartoes, txt = (k) => (formas[k] || {}).t;
    ck(txt('orp_c1v') === c.gasto.val, 'Gasto real valor ' + txt('orp_c1v') + ' × ' + c.gasto.val); ck(txt('orp_c1u') === c.gasto.un, 'Gasto real unidade ' + txt('orp_c1u') + ' × ' + c.gasto.un); ck(txt('orp_c1d') === c.gasto.dir, 'Gasto real direita ' + txt('orp_c1d') + ' × ' + c.gasto.dir);
    ck(txt('orp_c2v') === c.rig.val && txt('orp_c2d') === c.rig.dir, 'Rigidez ' + txt('orp_c2v') + '/' + txt('orp_c2d') + ' × ' + c.rig.val + '/' + c.rig.dir);
    ck(txt('orp_c3v') === c.dias.val && txt('orp_c3u') === c.dias.un && txt('orp_c3d') === c.dias.dir && txt('orp_c3s') === c.dias.sub, 'Dias à frente ' + [txt('orp_c3v'), txt('orp_c3u'), txt('orp_c3d'), txt('orp_c3s')].join('/') + ' × ' + [c.dias.val, c.dias.un, c.dias.dir, c.dias.sub].join('/'));
    const bt = formas.orp_c3bt, bf = formas.orp_c3bf; ck(bt && bf && Math.abs(bf.cx / bt.cx - c.dias.barra / c.dias.meta) < 0.002, 'barra dos dias à frente planilha ' + (bt && bf ? (bf.cx / bt.cx).toFixed(4) : '?') + ' app ' + (c.dias.barra / c.dias.meta).toFixed(4) + ' (dias ' + c.dias.barra.toFixed(3) + ')');
    ck((txt('orp_plano') || '').includes(T.estPlano), 'pílula do plano "' + (txt('orp_plano') || '').trim() + '" × ' + T.estPlano);
    ['orp_lt1', 'orp_lt2', 'orp_lt3', 'orp_lt4', 'orp_lt5'].forEach((k, i) => ck(txt(k) === ['Fixos', 'Essencial', 'Escolha', 'Caixinha', 'renda'][i], 'legenda ' + k));
    T.meses.forEach((mm, i) => { const r = txt('orp_n' + (i + 1)), esp = !mm.ok ? Td.f0 && ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'][+mm.ch.slice(5) - 1] : ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'][+mm.ch.slice(5) - 1] + (mm.R > 0 ? ' · ' + Td.pc0(mm.g / mm.R) : ''); ck(r === esp, 'rótulo do mês ' + r + ' × ' + esp); });
    // nomes ocultos que a planilha grava para o resto previsto (usado nos dias à frente do mês seguinte)
    const nome = ((new RegExp('<definedName name="bd_RestantePrevisto"[^>]*>"([^"]*)"').exec(execFileSync('unzip', ['-p', arq, 'xl/workbook.xml'], { encoding: 'utf8', maxBuffer: 1 << 26 }))) || [])[1] || '';
    const rcm = res.ritmo.meses[hoje.slice(0, 7)];
    if (nome && rcm) ck(Math.abs(+nome.split('|')[1] - Math.round(rcm.restantePrevisto * 100) / 100) < 0.006, 'bd_RestantePrevisto planilha ' + nome + ' app ' + (rcm.restantePrevisto || 0).toFixed(2));
    console.log('Tendência: números do app', JSON.stringify({ meses: T.meses.map((x) => [x.ch, Math.round(x.g), Math.round(x.R)]), gasto: c.gasto.val, rig: c.rig.val, dias: T.dias.toFixed(3), livre: T.livre, diario: T.diario.toFixed(2), proxD: T.proxD.toFixed(2), vMax: T.vMax }));
  }
  console.log('Tendência: comparações', n, 'diferenças', falhas);
}

// Lupa do Ritmo (ModuloLupaRitmo): linhas do app × aba Aux_Lupa gravada (x, Real, fase, Projeção, a cada 0,1 dia) e regras da janela
{
  const Lp = require('../src/lupa_ritmo.js'); let falhas = 0, n = 0; const ck = (c, m) => { n++; if (!c) { falhas++; console.log('LUPA DIF', m); } };
  const mes = hoje.slice(0, 7), m = res.ritmo.meses[mes], dia = +hoje.slice(8, 10);
  const ws = wb.Sheets['Aux_Lupa'];
  if (!m || !m.corrente) console.log('Lupa: sem mês corrente');
  else {
    const S = Lp.preparar(m, dia, 40, 0.3, 232);
    ck(!!S, 'janela inicial criada');
    if (ws) {
      const L = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true }).filter((r) => typeof r[0] === 'number');
      ck(L.length === S.N, 'pontos da Aux_Lupa ' + L.length + ' × app ' + S.N);
      let md = 0;
      L.forEach((r, k) => {
        const i = k + 1, x = Math.round(r[0] * 10) / 10;
        if (Math.abs(S.X[i] - x) > 1e-9) { ck(false, 'x ' + x + ' × ' + S.X[i]); return; }
        const tR = typeof r[1] === 'number', tP = typeof r[3] === 'number';
        ck(tR === S.temR[i], 'dia ' + x + ' tem Real igual'); ck(tP === S.temP[i], 'dia ' + x + ' tem Projeção igual');
        if (tR && S.temR[i]) md = Math.max(md, Math.abs(r[1] - S.real[i]));
        if (typeof r[2] === 'number') md = Math.max(md, Math.abs(r[2] - S.fase[i]));
        if (tP && S.temP[i]) md = Math.max(md, Math.abs(r[3] - S.proj[i]));
      });
      ck(md < 0.01, 'maior diferença Real/fase/Projeção ' + md.toExponential(2) + ' (limite R$ 0,01)');
      console.log('Lupa: Aux_Lupa linhas', L.length, 'maior diferença R$', md.toExponential(2));
    } else console.log('Lupa: planilha sem Aux_Lupa gravada (linhas não conferidas)');
    // regras da janela e do arraste (porte de 238/241/243)
    ck(Math.abs(S.d0 - (dia + 3 - 6)) < 1e-9 && Math.abs(S.larg - 6) < 1e-9, 'janela inicial = 3 dias para cada lado de hoje (' + S.d0 + '+' + S.larg + ')');
    ck(Lp.limitar(S, -99) === -3 && Lp.limitar(S, 99) === S.n - 3, 'arraste passa das bordas até meia janela (dia 0 e fim do mês no centro)');
    S.d0 = -3; Lp.aplicarEixos(S); ck(S.yMin <= 1e-9 || S.yMin >= -S.vao / 2 - 1e-9, 'piso: R$ 0 chega ao centro, não passa (' + S.yMin.toFixed(1) + ')');
    S.yOff = -1e6; S.d0 = 2; Lp.aplicarEixos(S); ck(Math.abs(S.yMin + S.vao / 2) < 1e-6 && Math.abs(S.yMax - S.vao / 2) < 1e-6, 'descendo muito: R$ 0 fica no centro do círculo');
    S.d0 = S.d0Ini; S.yOff = S.yOffIni; Lp.aplicarEixos(S); ck(Math.abs((S.yMin + S.yMax) / 2 - (S.vao / 2 + S.yMin)) < 1e-9 && Lp.fora(S) === false, 'voltar ao início (◎) restaura a vista');
    ck(/^DIAS \d+–\d+/.test(Lp.titulo(S)), 'título ' + Lp.titulo(S));
    const dc = Lp.dica(S, dia); ck(dc.length === 4 && /^dia /.test(dc[0]) && /folga|acima/.test(dc[3]), 'dica no ponto de hoje ' + dc.join(' | '));
  }
  console.log('Lupa: comparações', n, 'diferenças', falhas);
}

// Saúde e Liberdade: cada número do app contra a célula gravada nas abas Saúde e Liberdade
{
  const Sa = require('../src/saude.js'), Lb = require('../src/liberdade.js');
  let n = 0, dif = 0; const maiores = [];
  const nt = (s) => String(s === undefined || s === null ? '' : s).replace(/ /g, ' ').replace(/\r?\n/g, '\n').replace(/[ \t]+/g, ' ').trim();
  const cmp = (aba, cel, got, tol, rot) => {
    const w = wb.Sheets[aba], c = w && w[cel]; const esp = c ? c.v : undefined; n++;
    let ruim = false, tam = 0;
    if (typeof esp === 'number') { tam = Math.abs((typeof got === 'number' ? got : NaN) - esp); ruim = !(tam <= (tol || 1e-6) * Math.max(1, Math.abs(esp))); }
    else { ruim = nt(esp) !== nt(got); tam = NaN; }
    if (ruim) { dif++; maiores.push([aba + '!' + cel, rot || '', esp, got, tam]); }
  };
  // ----- Saúde: a aba foi gravada em 02/12 (reserva, carteira e CDI daquele dia); o app é refeito para aquele dia
  const ws = wb.Sheets['Saúde'];
  if (!ws || !dados.saude) console.log('Saúde: planilha sem a aba (nada conferido)');
  else {
    const v = (c) => (ws[c] ? ws[c].v : undefined);
    const m = /Atualizada em (\d{2})\/(\d{2})\/(\d{4})/.exec(v('B2') || ''); const dia = m ? m[3] + '-' + m[2] + '-' + m[1] : hoje;
    const res0 = dia === hoje ? res : Motor.calcular(dados, dia);
    const ate = /CDI de (\d{2})\/(\d{2})\/(\d{4})/.exec(v('B2') || ''); const cdiAte = ate ? ate[3] + '-' + ate[2] + '-' + ate[1] : '9999';
    const lib0 = { carteira: v('H12') };
    const S = Sa.calcular(dados, res0, dia, { cdi: dados.cdi.filter((x) => x[0] <= cdiAte), atual: v('H12'), reservaPartes: [v('C10'), v('C11')].filter((x) => typeof x === 'number'), libOpt: lib0 });
    const R = S.reserva, PA = S.parcelas, EV = S.estilo, CA = S.carteira, CD = S.cdi, LI = S.liberdade, PO = S.poupanca;
    cmp('Saúde', 'B5', R.txt); cmp('Saúde', 'B6', R.det); cmp('Saúde', 'C5', PA.txt); cmp('Saúde', 'C6', PA.det); cmp('Saúde', 'G5', EV.txt); cmp('Saúde', 'G6', EV.det); cmp('Saúde', 'H5', CA.txt); cmp('Saúde', 'H6', CA.det);
    cmp('Saúde', 'C12', R.extra); cmp('Saúde', 'C13', R.total); cmp('Saúde', 'C14', R.custoMedio); cmp('Saúde', 'C15', R.custoEss); cmp('Saúde', 'C16', R.nMeses); cmp('Saúde', 'C17', R.mesesRes); cmp('Saúde', 'C18', R.mesesEss);
    cmp('Saúde', 'C19', S.meta); cmp('Saúde', 'C20', R.falta); cmp('Saúde', 'D20', R.metaTxt); cmp('Saúde', 'D14', R.notaVida); cmp('Saúde', 'D15', R.notaMin);
    R.linhas.forEach((l, i) => { cmp('Saúde', 'B' + (10 + i), l.nome); });
    PA.linhas.forEach((l, i) => { const r = 24 + i; const w = ws['B' + r]; n++; if (!w || Imp.serialParaISO(w.v).slice(0, 7) !== l.mes) { dif++; maiores.push(['Saúde!B' + r, 'mês', w && w.v, l.mes]); } cmp('Saúde', 'C' + r, l.parcelas); cmp('Saúde', 'D' + r, l.renda); cmp('Saúde', 'E' + r, l.pct); });
    cmp('Saúde', 'C36', PA.total);
    cmp('Saúde', 'C41', EV.c1); cmp('Saúde', 'D41', EV.c2); cmp('Saúde', 'C42', EV.r1); cmp('Saúde', 'D42', EV.r2); cmp('Saúde', 'C43', EV.pc1); cmp('Saúde', 'C44', EV.n1); cmp('Saúde', 'D44', EV.n2); cmp('Saúde', 'E45', EV.ipca, 1e-9); cmp('Saúde', 'B46', EV.nota);
    cmp('Saúde', 'H9', dados.saude.baseData ? Math.round(Date.UTC(+dados.saude.baseData.slice(0, 4), +dados.saude.baseData.slice(5, 7) - 1, +dados.saude.baseData.slice(8)) / 86400000) + 25569 : null);
    cmp('Saúde', 'H10', CA.baseValor); cmp('Saúde', 'H11', CA.compras); cmp('Saúde', 'H12', CA.atual); cmp('Saúde', 'H13', CA.ganho); cmp('Saúde', 'H14', CA.tir, 1e-9); cmp('Saúde', 'I14', 'período de ' + CA.dias + ' dias');
    cmp('Saúde', 'H15', CA.tirCdi, 1e-9); cmp('Saúde', 'H16', CA.tirIpca, 1e-9); cmp('Saúde', 'H17', CA.real, 1e-9); cmp('Saúde', 'H18', CA.fvCdi); cmp('Saúde', 'I18', 'diferença: ' + CA.difTxt.replace(/^(-?)R\$/, '$1R$')); cmp('Saúde', 'G19', CA.nota);
    cmp('Saúde', 'H22', CD.cdi, 1e-9); cmp('Saúde', 'I22', 'taxa de ' + CD.quando.slice(8) + '/' + CD.quando.slice(5, 7) + '/' + CD.quando.slice(0, 4)); cmp('Saúde', 'H23', CD.c12, 1e-9); cmp('Saúde', 'H24', CD.ipca, 1e-9); cmp('Saúde', 'H25', CD.pct);
    CD.faixas.forEach((f, i) => { cmp('Saúde', 'G' + (27 + i), f.faixa); cmp('Saúde', 'H' + (27 + i), f.ir); cmp('Saúde', 'I' + (27 + i), f.liq, 1e-9); });
    LI.linhas.forEach((l, i) => { cmp('Saúde', 'G' + (35 + i), l.rot); cmp('Saúde', 'H' + (35 + i), l.meta); cmp('Saúde', 'I' + (35 + i), l.pct, 1e-9); cmp('Saúde', 'J' + (35 + i), l.anos, 1e-9); });
    cmp('Saúde', 'G39', LI.resumo);
    cmp('Saúde', 'H42', PO.renda); cmp('Saúde', 'I42', PO.nMeses + ' meses com renda'); cmp('Saúde', 'H43', PO.poupado); cmp('Saúde', 'H44', PO.taxaInv, 1e-9); cmp('Saúde', 'H45', PO.taxa, 1e-9);
    // resumo do mini-cartão e alerta (nomes ocultos sau_Resumo / sau_Alerta)
    const nm = (k) => { const x = (wb.Workbook.Names || []).find((q) => q.Name === k); const t = x && /^"(.*)"$/.exec(x.Ref || ''); return t ? t[1] : undefined; };
    n++; if (nt(nm('sau_Resumo')) !== nt(S.resumo.replace(/ /g, ' '))) { dif++; maiores.push(['sau_Resumo', '', nm('sau_Resumo'), S.resumo]); }
    n++; if (nm('sau_Alerta') !== (S.alerta ? '1' : '0')) { dif++; maiores.push(['sau_Alerta', '', nm('sau_Alerta'), S.alerta]); }
    // o app hoje (07/12) × o que a planilha gravou em 02/12: só informativo
    const Sh = Sa.calcular(dados, res, hoje);
    const lin = Sh.reserva.linhas.map((l, i) => l.nome + ' ' + (l.parte === null ? '—' : l.parte.toFixed(2)) + ' (planilha ' + (v('C' + (10 + i)) || 0).toFixed(2) + ')').join(' · ');
    console.log('Saúde: gravada em', dia, '| hoje no app: reserva', Sh.reserva.txt, '(' + lin + ') · carteira', Sh.carteira.txt, '· resumo "' + Sh.resumo + '"');
  }
  // ----- Liberdade: as fórmulas da aba estão com o valor do último cálculo do Excel (ao vivo): compara tudo com o app de hoje
  const wl = wb.Sheets['Liberdade'];
  if (!wl || !dados.liberdade) console.log('Liberdade: planilha sem a aba (nada conferido)');
  else {
    const L = Lb.calcular(dados, res, hoje), T = L.txt, Mc = L.marcos, p = L.p;
    const k = (c, g, t, r) => cmp('Liberdade', c, g, t, r);
    k('B5', L.pct, 1e-9); k('C5', T.em); k('C6', T.emDet); k('G5', T.bas); k('G6', T.basDet); k('J5', L.meta); k('J6', T.metaDet); k('N5', L.aporte); k('N6', T.aporteDet);
    k('B6', T.pctDet); k('B8', L.pct, 1e-9); k('J8', L.pctBas, 1e-9); k('B9', T.frase1); k('J9', T.frase2);
    k('H28', L.pat); k('H29', L.custoPlan); k('H30', L.extra); k('H31', L.custoMes); k('H32', L.meta); k('H33', L.pct, 1e-9); k('H34', L.aporteAuto); k('H35', L.aporte); k('H36', L.txMes, 1e-9);
    k('H37', L.anos, 1e-9); k('H38', L.anosPess, 1e-9); k('H39', L.anosOtim, 1e-9); k('H40', L.anosMais, 1e-9); k('H41', L.anoFI); k('H42', L.idadeFI); k('H43', L.rendaHoje); k('H44', L.custoBas);
    k('H45', L.metaBas); k('H46', L.pctBas, 1e-9); k('H47', L.anosBas, 1e-9); k('H48', L.anoBas); k('H49', L.janela);
    L.patLinhas.forEach((x, i) => { if (x.auto) k('C' + (38 + i), x.valor); });
    k('C42', L.pat); k('D70', L.medias.linhas.reduce((s, x) => s + (x.conta === 'Sim' ? x.valor : 0), 0));
    L.medias.linhas.forEach((x, i) => { k('B' + (47 + i), x.grupo); k('C' + (47 + i), x.conta); k('D' + (47 + i), x.valor); });
    // projeção ano a ano AA..AG (linhas 2 a 47) e marcos AK..AS
    L.proj.forEach((x, i) => { const r = 2 + i; k('AA' + r, x.anos); k('AB' + r, x.ano); k('AC' + r, x.pess, 1e-9); k('AD' + r, x.base, 1e-9); k('AE' + r, x.otim, 1e-9); k('AF' + r, x.meta); k('AG' + r, x.metaBas); });
    k('AK2', Math.pow(1 + Mc.ret, 1 / 12) - 1, 1e-12); k('AK3', Mc.aporte); k('AK4', Mc.passo); k('AK5', Mc.n); k('AK6', Mc.topo); k('AK7', Mc.anosTopo, 1e-9); k('AK8', Mc.voce, 1e-9);
    Mc.pontos.forEach((x, i) => { const r = 11 + i; k('AK' + r, x.valor); k('AL' + r, x.anos, 1e-9); k('AM' + r, x.y, 1e-9); k('AN' + r, x.rotulo); k('AO' + r, x.antes, 1e-9); k('AR' + r, x.trechoTxt); });
    Mc.curva.forEach((x, i) => { const r = 23 + i; k('AK' + r, x.anos, 1e-9); k('AL' + r, x.y, 1e-9); });
    k('AM8', Mc.voceTxt); k('N11', Mc.nota);
    // histórico: o app grava a foto do mês; a planilha gravou a dela no último cálculo
    const f = dados.fotosLiberdade[hoje.slice(0, 7)]; const mesF = Object.keys(dados.fotosLiberdade).sort();
    const cp = JSON.parse(JSON.stringify(dados)); Lb.registrarMes(cp, L, hoje); const g = cp.fotosLiberdade[hoje.slice(0, 7)];
    const fd = [];                                                                // a foto da planilha é de outro momento (cotações da Carteira mudam): só informativo, fora da contagem
    if (f) ['pat', 'lib', 'custo', 'meta', 'aporte', 'anos'].forEach((c) => { if (typeof f[c] === 'number' && Math.abs(f[c] - g[c]) > (c === 'lib' ? 1e-4 : c === 'anos' ? 0.051 : 0.01)) fd.push(c + ' planilha ' + f[c] + ' app ' + g[c]); });
    if (fd.length) console.log('Liberdade: foto de ' + hoje.slice(0, 7) + ' gravada antes (carteira com outra cotação), não contada:', fd.join(' · '));
    console.log('Liberdade: patrimônio', Math.round(L.pat), 'meta', Math.round(L.meta), '% do caminho', (L.pct * 100).toFixed(1) + '%', 'anos', L.anos.toFixed(1), '| fotos', mesF.length);
  }
  console.log('Saúde e Liberdade: comparações', n, 'diferenças', dif);
  maiores.slice(0, 40).forEach((x) => console.log('  DIF', x[0], x[1], 'planilha', JSON.stringify(x[2]), 'app', JSON.stringify(x[3]), isFinite(x[4]) ? 'tamanho ' + x[4] : ''));
}

// ===== Carteira, Mapa de calor e Fluxo (porte 6b): compara com o que as abas e o desenho do Fluxo têm gravado =====
{
  const Ca = require('../src/carteira.js'), Mc = require('../src/mapacalor.js'), Fx = require('../src/fluxo.js');
  let n = 0, dif = 0; const lista = [];
  const cmp = (sec, ref, esp, got, tol) => {
    n++; const nume = typeof esp === 'number' && typeof got === 'number';
    const ruim = nume ? Math.abs(esp - got) > (tol === undefined ? 0.006 : tol) : String(esp === undefined || esp === null ? '' : esp) !== String(got === undefined || got === null ? '' : got);
    if (ruim) { dif++; lista.push([sec, ref, esp, got, nume ? Math.abs(esp - got) : '']); }
  };
  const rowsOf = (nome) => XLSX.utils.sheet_to_json(wb.Sheets[nome], { header: 1, raw: true, defval: null });
  // ---- Carteira
  {
    const cw = wb.Sheets['Carteira'], v = (a) => (cw[a] ? cw[a].v : null), C = Ca.calcular(dados);
    if (!C.ok) { console.log('Carteira: sem dados importados'); }
    else {
      const rows = rowsOf('Carteira'); const hk = rows.findIndex((r) => r[1] === 'Classe' && r[2] === 'Meta %'), ha = rows.findIndex((r) => r[2] === 'Ticker' && r[8] === 'Valor R$');
      C.classes.forEach((c, i) => {
        const r = hk + 2 + i;                         // linha da planilha (1-based)
        cmp('Carteira', 'B' + r, v('B' + r), c.classe); cmp('Carteira', 'C' + r, v('C' + r), c.meta, 1e-9); cmp('Carteira', 'F' + r, v('F' + r), c.atual, 0.006);
        cmp('Carteira', 'G' + r, v('G' + r), c.pct, 1e-9); cmp('Carteira', 'H' + r, v('H' + r), c.dif, 1e-9);
        if (c.risco !== null) cmp('Carteira', 'I' + r, v('I' + r), c.risco, 1e-9);
      });
      const rt = hk + 2 + C.classes.length; cmp('Carteira', 'F' + rt, v('F' + rt), C.total, 0.006); cmp('Carteira', 'C' + rt, v('C' + rt), C.metaTotal, 1e-9);
      let k = ha + 2;
      C.classes.forEach((c) => c.ativos.forEach((a) => { if (typeof v('I' + k) === 'number') { cmp('Carteira', 'C' + k, v('C' + k), a.ticker); cmp('Carteira', 'H' + k, v('H' + k), a.qtd, 1e-9); cmp('Carteira', 'I' + k, v('I' + k), a.valor, 0.006); cmp('Carteira', 'J' + k, v('J' + k), a.pctClasse, 1e-9); if (a.nota !== null) cmp('Carteira', 'K' + k, v('K' + k), a.nota, 1e-9); } k++; }));
      cmp('Carteira', 'ativos', rows.slice(ha + 1).filter((r) => r[2] && typeof r[8] === 'number').length, C.nAtivos);
      cmp('Carteira', 'B2 (patrimônio)', v('B2').replace(/\s+/g, ' ').split('·')[0].trim(), 'Patrimônio na carteira: R$ ' + Math.round(C.totalAtivos).toLocaleString('pt-BR'));
      cmp('Carteira', 'Carteira_Compras (linhas)', rows.length ? rowsOf('Carteira_Compras').slice(5).filter((r) => typeof r[1] === 'number').length : 0, C.compras.length);
      // compra e valor digitado: soma o valor e leva à TIR da Saúde (sem mexer nos dados reais)
      const cp = JSON.parse(JSON.stringify(dados)), t0 = cp.carteira.ativos[0].ticker, v0 = cp.carteira.ativos[0].valor, tot0 = cp.carteira.valor;
      cmp('Carteira', 'registrarCompra', '', Ca.registrarCompra(cp, { data: hoje, ticker: t0, qtd: 1, valor: 100 }, hoje));
      cmp('Carteira', 'compra: valor do ativo', v0 + 100, cp.carteira.ativos[0].valor, 1e-9); cmp('Carteira', 'compra: total', tot0 + 100, cp.carteira.valor, 1e-6);
      cmp('Carteira', 'compra: histórico', dados.carteiraCompras.length + 1, cp.carteiraCompras.length);
      cmp('Carteira', 'valor digitado', true, Ca.definirValor(cp, t0, 5000, hoje)); cmp('Carteira', 'valor digitado: total', tot0 + 100 - v0 - 100 + 5000, cp.carteira.valor, 1e-6);
      console.log('Carteira: patrimônio', C.total.toFixed(2), 'ativos', C.nAtivos, 'classes', C.classes.length, 'compras', C.compras.length);
    }
  }
  // ---- Mapa de calor (aba): a aba conta tudo (incluindo agendado/previsto); o app mostra o real e deixa o por vir à parte
  {
    const mw = wb.Sheets['Mapa de calor'], v = (a) => (mw[a] ? mw[a].v : null), col = (c) => XLSX.utils.encode_col(c - 1), G = Mc.grade(res, hoje, { comVir: true });
    const txtMes = (m) => ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][+m.slice(5) - 1] + '/' + m.slice(2, 4);
    // a aba foi gravada em "Atualizado em dd/mm hh:mm" (02/12): células de dias depois disso são do app mais novo (informativas, fora da contagem)
    const at = /Atualizado em (\d{2})\/(\d{2})/.exec(v('B2') || ''), atISO = at ? hoje.slice(0, 4) + '-' + at[2] + '-' + at[1] : hoje; const novas = [];
    G.meses.forEach((l, i) => {
      const r = 6 + i; cmp('Mapa de calor', 'B' + r, v('B' + r), txtMes(l.mes) + (l.andamento ? ' *' : ''));
      let totE = 0;
      for (let d = 1; d <= 31; d++) {
        const a = col(2 + d) + r, e = v(a), got = d <= 31 && l.dias[d] !== null && l.dias[d] !== 0 ? Math.round(Math.abs(l.dias[d]) + 1e-9) * (l.dias[d] < 0 ? -1 : 1) : null;
        if (l.mes + '-' + String(d).padStart(2, '0') > atISO) { if ((e || 0) !== (got || 0)) novas.push(a + ' planilha ' + (e || 0) + ' app ' + (got || 0)); continue; }
        cmp('Mapa de calor', a, e === null ? 0 : e, got === null ? 0 : got, 0);
      }
      const totAte = l.dias.reduce((s2, x, d) => (d > 0 && x !== null && l.mes + '-' + String(d).padStart(2, '0') <= atISO ? s2 + x : s2), 0);
      if (l.andamento) { if (Math.round(totAte) !== (v('AI' + r) || 0)) { cmp('Mapa de calor', 'AI' + r + ' (até ' + atISO + ')', v('AI' + r), Math.round(totAte), 0); } }
      else cmp('Mapa de calor', 'AI' + r, v('AI' + r), l.totalArred, 0);
    });
    const rm = 6 + G.meses.length;
    cmp('Mapa de calor', 'B' + rm, v('B' + rm), 'Média');
    for (let d = 1; d <= 31; d++) { const a = col(2 + d) + rm, e = v(a); cmp('Mapa de calor', a, e === null ? 0 : e, G.media[d] === null ? 0 : G.media[d], 0); }
    cmp('Mapa de calor', 'AI' + rm, v('AI' + rm), G.mediaTotal, 0);
    const rr = rm + 3;
    G.semana.forEach((x, i) => { cmp('Mapa de calor', 'B' + (rr + 1 + i), v('B' + (rr + 1 + i)), x.rot); cmp('Mapa de calor', 'E' + (rr + 1 + i), v('E' + (rr + 1 + i)), x.rs, 1e-6); cmp('Mapa de calor', 'H' + (rr + 1 + i), v('H' + (rr + 1 + i)), x.pct, 1e-9); });
    G.dow.forEach((x, i) => { cmp('Mapa de calor', 'N' + (rr + 1 + i), v('N' + (rr + 1 + i)), x.rot); cmp('Mapa de calor', 'Q' + (rr + 1 + i), v('Q' + (rr + 1 + i)), x.rs, 1e-6); cmp('Mapa de calor', 'T' + (rr + 1 + i), v('T' + (rr + 1 + i)), x.pct, 1e-9); });
    // o que o app mostra (só o real): diferença para a aba, só informativo (a aba conta o agendado e o previsto)
    const Gr = Mc.grade(res, hoje); let so = 0; Gr.meses.forEach((l, i) => { so += l.totalArred - G.meses[i].totalArred; });
    const cal = Mc.calendario(res, hoje, hoje.slice(0, 7), 'hist'), calM = Mc.calendario(res, hoje, '2026-11', 'hist');
    if (novas.length) console.log('Mapa de calor: gravado em ' + atISO + '; depois disso o app tem a mais (fora da contagem):', novas.join(' · '));
    console.log('Mapa de calor: aba × app (regra da aba) ok; só o real difere da aba em R$', so.toFixed(0), '(agendado/previsto de dez) · calendário dez: real', cal.total.toFixed(2), 'por vir', cal.totVir.toFixed(2), 'P95', cal.ref.toFixed(2), '· nov: total', calM.total.toFixed(2), 'P95', calM.ref.toFixed(2), 'maior dia', calM.maiorDia);
    // total do calendário de um mês fechado = total da aba (mesmo critério para meses passados)
    const lN = G.meses.find((l) => l.mes === '2026-11'); cmp('Mapa de calor', 'calendário nov × aba', lN.total, calM.total, 1e-6);
    cmp('Mapa de calor', 'calendário: dias', 30, calM.dias.length); cmp('Mapa de calor', 'calendário: 1º dia (nov/26 = domingo)', 6, calM.desloc);
  }
  // ---- Fluxo: o desenho do Consolidado (formas Flx_n, altura do bloco = valor × escala) gravado na planilha
  {
    const wbF = XLSX.read(buf, { type: 'buffer', bookFiles: true }); let xml = '';
    Object.keys(wbF.files).filter((k) => /xl\/drawings\/drawing\d+\.xml$/.test(k)).forEach((k) => { const c = String(wbF.files[k].content); if (c.includes('"Flx_1"')) xml = c; });
    if (!xml) console.log('Fluxo: a planilha não tem o Fluxo desenhado (nada conferido)');
    else {
      const sh = []; (xml.match(/<xdr:sp\b[\s\S]*?<\/xdr:sp>/g) || []).forEach((b) => {
        const nm = /name="(Flx_\d+)"/.exec(b); if (!nm) return; const off = /<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"/.exec(b); if (!off) return;
        sh.push({ nome: nm[1], texto: (b.match(/<a:t>([^<]*)<\/a:t>/g) || []).map((t) => t.replace(/<\/?a:t>/g, '')).join('').replace(/&amp;/g, '&'), x: +off[1], y: +off[2], w: +off[3], h: +off[4] });
      });
      const rotulos = sh.filter((s) => s.texto && s.h > 200000 && s.h < 400000 && s.w > 1500000).map((s) => ({ ...s, titulo: s.texto.split(/\r?\n/)[0].trim(), rs: (/R\$ ([\d.]+)/.exec(s.texto.split(/\r?\n/)[1] || '') || [])[1] })), blocos = sh.filter((s) => !s.texto && s.w === 152400);
      const dx = (r, b) => Math.min(Math.abs(r.x - b.x), Math.abs(r.x + r.w - (b.x + b.w)));
      const bloco = (r) => blocos.filter((b) => Math.abs(b.y - (r.y + 304930)) < 40).sort((a, b) => dx(r, a) - dx(r, b))[0];
            const mesesFx = ['2026-12']; const F = Fx.calcular(dados, res, hoje, mesesFx[0]);
      const todos = [].concat(F.fontes.map((x) => ['entrada', x]), F.destinos.filter((x) => x.v > 0.005).map((x) => ['destino', x]), F.grupos.map((x) => ['grupo', x]));
      const meioR = rotulos.find((r) => /^Dinheiro do|^Gasto do/.test(r.titulo)), meioB = meioR && bloco(meioR);
      const sobraApp = F.fontes.find((x) => x.nome.slice(0, 5) === 'Sobra');
      const escala = meioB ? meioB.h / (F.total - (sobraApp && sobraApp.v <= F.destinos[0].v + 0.005 && F.fontes.length > 1 ? sobraApp.v : 0)) : 0;     // EMU por R$, do bloco do meio
      const nomeEsp = (nm) => nm;
      todos.forEach(([t, x]) => {
        const r = rotulos.find((q) => q.titulo === nomeEsp(x.nome)); const b = r && bloco(r);
        n++; if (!b) { dif++; lista.push(['Fluxo', t + ' ' + x.nome, 'bloco não achado no desenho', x.v.toFixed(2), '']); return; }
        if (r.rs !== undefined) { n++; const esp = Number(r.rs.replace(/\./g, '')), got = Math.round(x.v + 1e-9); if (esp !== got) { dif++; lista.push(['Fluxo', t + ' ' + x.nome + ' (rótulo R$)', esp, got, Math.abs(esp - got)]); } }
        const vPl = b.h / escala, minimo = b.h <= 25400 + 2; if (minimo) { if (x.v * escala > 25400 + 2) { dif++; lista.push(['Fluxo', t + ' ' + x.nome, 'bloco mínimo (<= 2 pt)', x.v.toFixed(2), '']); } return; }
        if (Math.abs(vPl - x.v) > 0.05) { dif++; lista.push(['Fluxo', t + ' ' + x.nome, vPl.toFixed(2), x.v.toFixed(2), Math.abs(vPl - x.v).toFixed(2)]); }
      });
      cmp('Fluxo', 'blocos no desenho (entradas + sobra + meio + destinos + grupos)', sh.filter((s) => !s.texto && s.w === 152400).length, todos.length + 1);
      const cab = sh.find((s) => /entrou no período/.test(s.texto)); const tot = cab && /R\$ ([\d.]+,\d{2})/.exec(cab.texto);
      cmp('Fluxo', 'total "entrou no período"', tot ? Number(tot[1].replace(/\./g, '').replace(',', '.')) : null, F.entrou, 0.006);
      const sb = painelSobra = res.painel.find((l) => l.mes === '2026-12');
      cmp('Fluxo', 'Ainda livre × Sobra do Painel (conferência da própria macro)', sb.sobra, F.nu - F.alem, 0.5);
      // conservação: entradas = destinos em qualquer mês, e o Não usado = Sobra do Painel nos meses fechados e no atual
      res.painel.filter((l) => l.mes >= '2026-01' && l.mes <= hoje.slice(0, 7)).forEach((l) => { const f = Fx.calcular(dados, res, hoje, l.mes); cmp('Fluxo', 'Painel ' + l.mes + ': Não usado − além = Sobra', l.sobra, f.nu - f.alem, 0.5); });
      res.painel.forEach((l) => { const f = Fx.calcular(dados, res, hoje, l.mes); cmp('Fluxo', 'soma ' + l.mes + ': entradas = saídas', f.soma.s + f.alem, f.soma.d + f.nu + f.alem, 1e-6); });
      console.log('Fluxo: dez/26 entrou', F.entrou.toFixed(2), 'blocos', todos.length, 'escala', (escala / 12700).toFixed(4), 'pt/R$');
    }
  }
  console.log('Carteira, Mapa de calor e Fluxo: comparações', n, 'diferenças', dif);
  lista.slice(0, 40).forEach((x) => console.log('  DIF', x[0], x[1], 'planilha', JSON.stringify(x[2]), 'app', JSON.stringify(x[3]), x[4] !== '' ? 'tamanho ' + x[4] : ''));
}

// ---------- Estratificação × aba gravada (03/12: mês atual dez, set–nov) ----------
{
  const Es = require('../src/estratificacao.js'); let n = 0, dif = 0; const lista = [];
  const ws = wb.Sheets['Estratificação'];
  if (!ws) console.log('Estratificação: aba ausente');
  else {
    const A = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
    const e = Es.calcular(dados, Motor.calcular(dados, hoje), hoje);
    const eq = (nome, a, b, tol) => { n++; const ok = typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= (tol || 0.005) : String(a) === String(b); if (!ok) { dif++; lista.push([nome, a, b]); } };
    const achar = (txt, col) => A.findIndex((r) => String(r[col]) === txt);
    // por grupo (B..K)
    let r0 = achar('Grupo', 1) + 1; e.grupos.forEach((g, i) => { const r = A[r0 + i]; ['grupo', 'total', 'essencial', 'escolha', 'fixo', 'pct', 'acum', 'vezes', 'tendencia', 'sinal'].forEach((k, j) => eq('grupo ' + g.grupo + ' ' + k, r[1 + j], g[k], 0.005)); });
    eq('qtd grupos', A.slice(r0).findIndex((r) => String(r[1]) === ''), e.grupos.length);
    // Pareto (N..U)
    r0 = achar('Descrição', 13) + 1; e.pareto.forEach((p, i) => { const r = A[r0 + i]; ['descricao', 'grupo', 'natureza', 'mes', 'vezes', 'ticket', 'pct', 'acum'].forEach((k, j) => eq('pareto ' + p.descricao + ' ' + k, r[13 + j], p[k], 0.005)); });
    eq('pareto linhas', A.slice(r0).findIndex((r) => String(r[13]) === ''), e.pareto.length);
    // natureza
    r0 = achar('Natureza', 1) + 1; e.naturezas.forEach((x, i) => { const r = A[r0 + i]; eq('nat ' + x.natureza, r[1], x.natureza); eq('nat mes ' + x.natureza, r[2], x.mes); eq('nat pct ' + x.natureza, r[3], x.pct); eq('nat dica ' + x.natureza, String(r[4]).slice(0, 20), x.dica.slice(0, 20)); });
    // faixas
    r0 = achar('Faixa', 13) + 1; e.faixas.forEach((x, i) => { const r = A[r0 + i]; eq('faixa ' + x.faixa, r[13], x.faixa); eq('faixa qtd', r[14], x.qtd); eq('faixa total', r[15], x.total); eq('faixa pct', r[16], x.pct); });
    // KPIs (linha 6: B, D, F)
    eq('kpi média', String(A[5][1]).replace(/\./g, ''), Math.round(e.kpis.mediaMes).toLocaleString('pt-BR').replace(/\./g, ''));
    eq('kpi essencial', String(A[5][3]).replace(/\./g, ''), Math.round(e.kpis.essencialMes).toLocaleString('pt-BR').replace(/\./g, ''));
    eq('kpi escolha', String(A[5][5]).replace(/\./g, ''), Math.round(e.kpis.escolhaMes).toLocaleString('pt-BR').replace(/\./g, ''));
    // plano × realizado: só meses fechados (o mês atual mudou desde 03/12)
    r0 = achar('Mês', 1) + 1; e.planoRealizado.filter((x) => !x.atual).forEach((x, i) => { const r = A[r0 + 1 + i]; eq('plano ' + x.mes + ' plano', r[2], x.plano); eq('plano gastei ' + x.mes, r[3], x.gastei, 0.01); eq('plano dif ' + x.mes, r[4], x.dif, 0.01); x.pcts.forEach((p, j) => eq('plano pct ' + x.mes + ' ' + j, r[5 + j], p === null ? '' : p, 0.005)); });
    // carro: tipos, meses, auditoria
    r0 = achar('Tipo', 1) + 1; e.carro.tipos.forEach((x, i) => { const r = A[r0 + i]; eq('carro tipo ' + x.tipo, r[1], x.tipo); eq('carro mes ' + x.tipo, r[2], x.mes); eq('carro total ' + x.tipo, r[3], x.total); eq('carro pct ' + x.tipo, r[4], x.pct); eq('carro qtd ' + x.tipo, r[5], x.qtd); });
    r0 = achar('Mês', 13) + 1; e.carro.meses.forEach((x, i) => { const r = A[r0 + i]; eq('carro mês total ' + x.mes, r[14], x.total); eq('carro mês comb ' + x.mes, r[15], x.combustivel); eq('carro mês outros ' + x.mes, r[16], x.outros); });
    r0 = A.findIndex((r) => String(r[1]) === 'Descrição' && String(r[2]) === 'Tipo') + 1; e.carro.auditoria.forEach((x, i) => { const r = A[r0 + i]; eq('aud ' + x.descricao, r[1], x.descricao); eq('aud tipo', r[2], x.tipo); eq('aud palavra', r[3], x.palavra); eq('aud vezes', r[4], x.vezes); eq('aud total', r[5], x.total); });
    eq('carro auditoria linhas', A.slice(r0).filter((r) => String(r[1]) !== '').length, e.carro.auditoria.length);
  }
  console.log('Estratificação × aba gravada: comparações', n, 'diferenças', dif);
  lista.slice(0, 30).forEach((x) => console.log('  DIF', x[0], 'planilha', JSON.stringify(x[1]), 'app', JSON.stringify(x[2])));
}

// ---------- Grupos (regras, explorar, mover) ----------
{
  const Gr = require('../src/grupos.js'), Vi = require('../src/virada.js'); let falhas = 0, n = 0; const ck = (c, m) => { n++; if (!c) { falhas++; console.log('GRUPOS FALHA', m); } };
  const clone = () => JSON.parse(JSON.stringify(dados)); const d = clone(); const r = Motor.calcular(d, hoje); const G = Vi.criarGrupos(d);
  // a regra citada em "Explorar" é a que de fato classificou
  let ok = 0, tot = 0; r.base.g.forEach((b) => { if (!b.ok || (b.tipo !== 'Consumo' && b.tipo !== 'Assinatura') || G.manual(b.obs)) return; const g = G.classificar(b.desc); if (g === 'Sem grupo') return; tot++; const k = Gr.chaveQueCasa(d, b.desc); const reg = d.regrasGrupos.find((x) => Gr.chaveQueCasa({ regrasGrupos: [x] }, b.desc) === k && x.grupo === g); if (k && reg) ok++; });
  ck(tot > 100 && ok === tot, 'chaveQueCasa coerente com classificar: ' + ok + '/' + tot);
  const ex = Gr.explorar(d, r, 'Alimentação', 0, hoje); ck(ex.itens.length > 5 && ex.itens.every((x) => x.linhas.length === x.vezes), 'explorar Alimentação');
  const todos = Gr.explorar(d, r, '*todos*', 1, hoje); ck(todos.qtd >= ex.qtd, 'explorar todos >= grupo');
  // validações de salvar
  ck(Gr.salvarRegra(d, -1, 'ab', 'X', false) !== '', 'mínimo 3 letras (Contém)'); ck(Gr.salvarRegra(d, -1, 'ab', 'X', true) === '', 'mínimo 2 letras (Exata)'); d.regrasGrupos.pop();
  ck(Gr.salvarRegra(d, -1, 'zzzxx', '', false) !== '', 'grupo vazio'); ck(Gr.salvarRegra(d, -1, d.regrasGrupos[0].chave, 'Y', false).startsWith('Já existe'), 'duplicada');
  // mover só estes e voltar
  const it = ex.itens[0], antes = d.gastos[it.linhas[0]].obs; Gr.moverLinhas(d, it.linhas, 'Grupo Novo');
  const r2 = Motor.calcular(d, hoje); const ex2 = Gr.explorar(d, r2, 'Grupo Novo', 0, hoje); ck(ex2.qtd === it.vezes && ex2.itens[0].origem.startsWith('manual'), 'mover grava grupo: nas Observações');
  Gr.voltarARegra(d, it.linhas); ck(String(d.gastos[it.linhas[0]].obs || '').trim() === String(antes || '').replace(/\s*;?\s*grupo\s*:\s*[^;]*/gi, '').trim(), 'voltar a seguir as regras');
  // regra nova pega as descrições sem grupo
  const d3 = clone(); d3.gastos.push({ data: '2026-11-20', desc: 'Loja Zeta teste', valor: 10, precisava: 'Não', forma: 'PIX', obs: '' }); const r3 = Motor.calcular(d3, hoje);
  ck(Gr.filaSemGrupo(d3, r3).some((x) => x.descricao === 'Loja Zeta teste'), 'fila sem grupo');
  ck(Gr.salvarRegra(d3, -1, 'loja zeta', 'Lazer', false) === '' && !Gr.filaSemGrupo(d3, Motor.calcular(d3, hoje)).some((x) => x.descricao === 'Loja Zeta teste'), 'regra tira da fila');
  console.log('Grupos: checagens', n, 'falhas', falhas);
}
// Previsão por dia × aba Previsão (03/12 a 06/12/2026, gravada em 07/12)
{ const P = require('../src/previsao.js'); const s = P.serieMes(dados, res); let f = 0;
  const esp = { 3: [587.71, 990.61, 864.87, 1118.21], 4: [849.68, 982.31, 857.63, 1108.84], 5: [771.95, 984.61, 859.63, 1111.43], 6: [894.83, 972.21, 848.81, 1097.45] };
  Object.keys(esp).forEach((d) => { const l = s.linhas[d - 1]; [l.proj, l.modelo, l.p10, l.p90].forEach((v, i) => { if (Math.abs(v - esp[d][i]) > 0.006) { f++; console.log('DIF previsão dia', d, i, v, esp[d][i]); } }); });
  console.log('Previsão por dia: 16 comparações,', f, 'diferenças'); }
// Desejos × aba Desejos (gravada 07/12)
{ const De = require('../src/desejos.js'); const x = De.calcular(dados, res, hoje); let f = 0;
  const esp = [['Watch8', 'Liberado', 'falta R$ 34 · 43 h de trabalho'], ['Pintar teto', 'Liberado', 'cabe · 10 h de trabalho'], ['Pintar paredes', 'Liberado', 'cabe · 10 h de trabalho']];
  esp.forEach((e, i) => { const l = x.linhas[i]; if (!l || l.item !== e[0] || l.situacao !== e[1] || l.cabe !== e[2]) { f++; console.log('DIF desejo', i, l); } });
  if (x.sobra !== 1265.03 || x.valLiberados !== 1899) { f++; console.log('DIF desejos resumo', x.sobra, x.valLiberados); }
  console.log('Desejos: 5 comparações,', f, 'diferenças'); }
// Aporte (invariantes: sem plano gravado na planilha para comparar)
{ const Ap = require('../src/aporte.js'); const c = dados.carteira.cfg; const r = Ap.calcular(dados, c); let f = 0;
  const soma = r.linhas.reduce((s, l) => s + l.aporte, 0), esperado = c.aporte + c.rendBR;
  if (r.erro || Math.abs(soma - esperado) > 0.05 + r.sobra) { f++; console.log('DIF aporte soma', soma, esperado, r.erro); }
  if (r.linhas.some((l) => l.aporte < c.minimo)) { f++; console.log('DIF aporte abaixo do mínimo'); }
  console.log('Aporte: invariantes (soma = aporte + rendimentos, mínimo),', f, 'falhas |', r.nAtivos, 'ativos, sobra', r.sobra); }
// Pode gastar a mais × Projeção!Z13:Z15 (gravados 0 em 07/12: falta dinheiro no plano)
{ const Pj = require('../src/projecao.js'); const p = Pj.calcular(dados, res); const f = (p.podeP25 !== 0 ? 1 : 0) + (p.podeP50 !== 0 ? 1 : 0) + (Math.round(p.podeMes) !== 0 ? 1 : 0); console.log('Pode gastar a mais: 3 comparações,', f, 'diferenças'); }
// Correlação calculada no app (Cotacoes.correlacao) × aba Carteira_Correlacao, usando os preços em R$ que a planilha guarda (BH:...)
{ const Q = require('../src/cotacoes.js'), ws = wb.Sheets['Carteira_Correlacao'];
  if (ws && dados.carteira && dados.carteira.correlacao) {
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, range: XLSX.utils.decode_range(ws['!ref']).s.r });
    const c0 = XLSX.utils.decode_range(ws['!ref']).s.c, col = (j) => 59 - c0 + j;      // BH = coluna 60 (índice 59)
    const ih = rows.findIndex((r) => r[col(0)] === 'Mês'), hist = {};
    if (ih >= 0) {
      const dt = rows.slice(ih + 1).filter((r) => typeof r[col(0)] === 'number');
      for (let j = 5; rows[ih][col(j)]; j++) { const t = String(rows[ih][col(j)]); const m = [], cc = []; dt.forEach((r) => { if (typeof r[col(j)] === 'number') { const d = new Date(Math.round((r[col(0)] - 25569) * 864e5)); m.push(d.toISOString().slice(0, 7)); cc.push(r[col(j)]); } }); hist[t] = { moeda: 'BRL', m, c: cc }; }
      const ref = dados.carteira.correlacao, D2 = JSON.parse(JSON.stringify(dados)); D2.carteira.yahoo = {}; D2.carteira.ativos.forEach((a) => { D2.carteira.yahoo[a.ticker] = a.ticker; });
      const c = Q.correlacao(D2, hist, hoje); let f = 0, n = 0;
      const cmp = (a, b) => { n++; if (a === null || b === null ? a !== b : Math.abs(a - b) > 1e-6) f++; };
      c.resumo.forEach((x, i) => cmp(x.v, ref.resumo[i].v));
      c.ativos.forEach((a) => { const r = ref.ativos.find((x) => x.ativo === a.ativo); if (!r) { f++; return; } cmp(a.vol, r.vol); cmp(a.corr, r.corr); cmp(a.peso, r.peso); cmp(a.meses, r.meses); cmp(a.saltos, r.saltos); });
      c.matCls.forEach((l, i) => l.forEach((v, j) => cmp(v, ref.matCls[i][j])));
      (dados.carteira.classes || []).forEach((k) => { const i = c.classes.indexOf(k.classe); if (i >= 0 && k.risco !== null) cmp(c.parteRisco[i], k.risco); });
      console.log('Correlação (app × planilha):', n, 'comparações,', f, 'diferenças |', c.periodo);
    }
  } }
// Previsão dos meses fechados (modelo sem ver o próprio mês) × aba Previsão (Todos os meses: final, dia 10, dia 20)
{ const P = require('../src/previsao.js'), ws = wb.Sheets['Previsão'], rows = ws ? XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null }) : [];
  const c0 = ws ? XLSX.utils.decode_range(ws['!ref']).s.c : 0, ih = rows.findIndex((r) => r.includes('Previsão dia 10')); let f = 0, n = 0;
  if (ih >= 0) { const j = rows[ih].indexOf('Gasto final'); const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    for (let i = ih + 1; i < rows.length && rows[i][j - 1]; i++) { const t = String(rows[i][j - 1]).split('/'); const mes = t[1] + '-' + String(MES.indexOf(t[0]) + 1).padStart(2, '0'); const s = P.serieMes(dados, res, mes); if (!s || !s.fechado) continue;
      [[s.final, rows[i][j]], [s.dia10, rows[i][j + 1]], [s.dia20, rows[i][j + 2]]].forEach(([a, b]) => { n++; if (typeof b !== 'number' || Math.abs(a - b) > 0.01) { f++; console.log('DIF previsão', mes, a, b); } }); } }
  console.log('Previsão dos meses fechados:', n, 'comparações,', f, 'diferenças (erro médio difere ~0,1 ponto: dias congelados no histórico da planilha)'); }
// Gastos e receitas do semestre (ModuloGrafico3D) × Aux_Burndown!N:P
{ const ws = wb.Sheets['Aux_Burndown'], MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']; let f = 0, n = 0;
  const gs = {}, rc = {}; res.distribuicao.forEach((x) => { if (x.mes) gs[x.mes] = (gs[x.mes] || 0) + x.valor; }); res.base.r.forEach((x) => { if (x.ok) rc[x.mes] = (rc[x.mes] || 0) + x.valor; });
  for (let r = 2; ws && ws['N' + r]; r++) { const m = hoje.slice(0, 4) + '-' + String(MES.indexOf(String(ws['N' + r].v)) + 1).padStart(2, '0'); [[gs[m] || 0, ws['O' + r].v], [rc[m] || 0, ws['P' + r].v]].forEach(([a, b]) => { n++; if (Math.abs(a - b) > 0.01) { f++; console.log('DIF semestre', m, a, b); } }); }
  console.log('Semestre (gasto × receita):', n, 'comparações,', f, 'diferenças'); }
