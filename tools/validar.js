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
