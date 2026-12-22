// Virada do mês — porte de ModuloFechamento (aba Fechamentos), ModuloPlanoCongelado (plano do mês: congela
// no dia 7, ajuste até o dia 10, trava depois), PlanoDoMesCalc (Processamento), ModuloGrupos (grupo do gasto)
// e ModuloVirada (lista do que falta para fechar um mês e abrir o outro).
// Puro: mexe em dados.planoCongelado / dados.fechamentos (no lugar, para o motor enxergar) e devolve o que fez.
// A pergunta Sim/Não das provisões vencidas usa Auto.provisoesVencidas / Auto.provisaoResolver.
(function (root) {
  'use strict';
  const M = () => (typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Motor);
  const A = () => (typeof module !== 'undefined' && module.exports ? require('./auto.js') : root.Auto);
  const CTm = () => (typeof module !== 'undefined' && module.exports ? require('./cartoes.js') : root.Cartoes);
  const MD = () => (typeof module !== 'undefined' && module.exports ? require('./modelo.js') : root.Modelo);
  const r2 = (x) => (x < 0 ? -1 : 1) * Math.round(Math.abs(x) * 100 + 1e-9) / 100;
  const r1 = (x) => (x < 0 ? -1 : 1) * Math.round(Math.abs(x) * 10 + 1e-9) / 10;
  const roundXL = (x) => (x < 0 ? -1 : 1) * Math.round(Math.abs(x) + 1e-9);
  const val = (o, k) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : 0);
  const somaMes = (k, n) => { let a = +k.slice(0, 4), m = +k.slice(5, 7) - 1 + n; a += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return a + '-' + String(m + 1).padStart(2, '0'); };
  const pad = (n) => String(n).padStart(2, '0');
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const mesExtenso = (k) => MESES[+k.slice(5, 7) - 1];
  const ddmm = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7);
  const milhar = (v) => String(roundXL(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');            // Format(v, "#,##0") em pt-BR
  const rsTxt = (v) => 'R$ ' + milhar(typeof v === 'number' ? v : (Number(String(v).replace(',', '.')) || 0));   // v1.17 · valor gravado em texto não vira R$ NaN
  const LINHAS = ['Investir', 'Caixinhas', 'Fixos', 'Essencial', 'Escolha'];
  const SOBRA_PLAN = 'Sobra planejada';
  const PCT_ESSENCIAL_PADRAO = 20, PCT_ESCOLHA_PADRAO = 12;
  const CONSUMO = ['Fixos', 'Essencial', 'Escolha', 'Pendente', 'Pago por caixinha'];
  const GRUPO_PADRAO = 'Sem grupo';

  // ---------- grupos (ModuloGrupos) ----------
  const COM = 'áàâãäéèêëíìîïóòôõöúùûüçñ', SEM = 'aaaaaeeeeiiiiooooouuuucn';
  const normTxt = (s) => String(s || '').trim().toLowerCase().split('').map((c) => { const i = COM.indexOf(c); return i >= 0 ? SEM[i] : c; }).join('');
  const semParcela = (s) => String(s || '').replace(/\s*\(\s*\d{1,3}\s*\/\s*\d{1,3}\s*\)\s*$/, '').trim();
  function criarGrupos(dados) {
    const contem = [], exatas = new Map(), cache = new Map(), nomes = new Map();
    (dados.regrasGrupos || []).forEach((r) => {
      const k = normTxt(r.chave), g = String(r.grupo || '').trim(), t = normTxt(r.tipo);
      if (!k || !g) return;
      nomes.set(normTxt(g), nomes.get(normTxt(g)) || g);
      if (t === 'exata') { if (!exatas.has(k)) exatas.set(k, g); } else contem.push({ k, g });
    });
    contem.sort((a, b) => b.k.length - a.k.length);                  // ordenação estável: a mais longa primeiro
    const classificar = (desc) => {
      const d = normTxt(semParcela(desc));
      if (cache.has(d)) return cache.get(d);
      let r = GRUPO_PADRAO;
      if (exatas.has(d)) r = exatas.get(d);
      else for (const c of contem) if (d.indexOf(c.k) >= 0) { r = c.g; break; }
      cache.set(d, r);
      return r;
    };
    const manual = (obs) => {                                          // ExtrairGrupoManual
      const o = String(obs || ''), p = o.toLowerCase().indexOf('grupo:');
      if (p < 0) return '';
      let b = o.slice(p + 6);
      ['\r', '\n', ';'].forEach((s) => { const c = b.indexOf(s); if (c >= 0) b = b.slice(0, c); });
      b = b.trim();
      if (!b) return '';
      return nomes.get(normTxt(b)) || b;
    };
    return { classificar, manual, grupoDe: (desc, obs) => manual(obs) || classificar(desc) };
  }

  // ---------- plano do mês (PlanoDoMesCalc) ----------
  function percentualDoMes(dados, k, linha, padrao) {
    let melhor = '', v = padrao;
    (dados.percentuais || []).forEach((p) => { if (p.linha === linha && p.mes <= k && p.mes > melhor) { melhor = p.mes; v = +p.pct; } });
    return v;
  }
  function fecharCem(livre, piso, editouEsc, ess, esc) {
    if (livre < 0) livre = 0; if (piso < 0) piso = 0; if (piso > livre) piso = livre;
    if (ess < 0) ess = 0; if (esc < 0) esc = 0;
    if (editouEsc) { if (esc > livre - piso) esc = livre - piso; ess = livre - esc; } else { if (ess > livre) ess = livre; esc = livre - ess; }
    return { ess: r2(ess), esc: r2(esc) };
  }
  // pct/rs (índices 1..6) = Investir, Caixinhas, Fixos, Essencial, Escolha, Sobra planejada. null = sem renda.
  function planoDoMes(dados, res, chave, o) {
    o = o || {};
    const lp = res.painel.find((x) => x.mes === chave);
    let renda = lp ? lp.renda : 0;
    if (!renda) renda = res.renda.ultimoSalarioAte(chave);
    const lancado = [0, 0, 0, 0, 0, 0];
    const soma = {};
    res.distribuicao.forEach((x) => { if (x.mes === chave) { soma[x.orcamento] = (soma[x.orcamento] || 0) + x.valor; if (x.tipo) soma['tipo:' + x.tipo] = (soma['tipo:' + x.tipo] || 0) + x.valor; } });
    lancado[1] = val(soma, 'Investir'); lancado[2] = val(soma, 'tipo:Caixinha'); lancado[3] = val(soma, 'Fixos'); lancado[4] = val(soma, 'Essencial'); lancado[5] = val(soma, 'Escolha');
    if (renda <= 0) return null;
    let baseM = res.renda.baseCaixinhasMes(chave).base;
    if (baseM <= 0) baseM = renda;
    if (baseM <= 0) return null;
    const devo = [0, 0, 0, 0, 0, 0];
    const pi = res.renda.planoInvestimentoMes(chave);
    devo[1] = pi ? pi.plano : 0;
    const pctCx = res.plano[chave] ? res.plano[chave].pct : res.cx.pctTotal(chave);
    devo[2] = pctCx * res.renda.baseCaixinhasMes(chave).base;
    devo[3] = lancado[3];
    const ext = renda > baseM ? renda - baseM : 0;
    const parte = (v) => (baseM > 0 && v > 0 ? v / baseM * 100 : 0);
    const pct = [0, 0, 0, 0, 0, 0, 0], rs = [0, 0, 0, 0, 0, 0, 0];
    pct[1] = parte(devo[1] - ext); pct[2] = parte(devo[2]); pct[3] = parte(devo[3]);
    let livreP = 100 - pct[1] - pct[2] - pct[3]; if (livreP < 0) livreP = 0;
    for (let i = 1; i <= 3; i++) { rs[i] = devo[i]; pct[i] = r2(pct[i]); }
    let ess = percentualDoMes(dados, chave, 'Essencial', PCT_ESSENCIAL_PADRAO), esc = percentualDoMes(dados, chave, 'Escolha', PCT_ESCOLHA_PADRAO);
    let sob = percentualDoMes(dados, chave, SOBRA_PLAN, 0);
    if (o.ess >= 0) ess = o.ess; if (o.esc >= 0) esc = o.esc; if (o.sob >= 0) sob = o.sob;
    if (sob < 0) sob = 0; if (sob > livreP) sob = livreP;
    const piso = o.editouEsc ? -Math.floor(-lancado[4] / baseM * 100) : 0;
    const f = fecharCem(livreP - sob, piso, !!o.editouEsc, ess, esc);
    pct[4] = f.ess; pct[5] = f.esc; pct[6] = r2(sob);
    for (let i = 4; i <= 6; i++) rs[i] = pct[i] / 100 * baseM;
    return { pct, rs, renda, base: baseM, lancado };
  }

  // ---------- plano congelado (ModuloPlanoCongelado) ----------
  const dias = (dados) => ({ congela: (dados.planoDias && dados.planoDias.congela) || 7, limite: Math.max((dados.planoDias && dados.planoDias.limite) || 10, (dados.planoDias && dados.planoDias.congela) || 7) });
  const linhasDoMes = (dados, mes) => (dados.planoCongelado || []).filter((p) => p.mes === mes);
  const planoExiste = (dados, mes) => linhasDoMes(dados, mes).length > 0;
  // "rascunho" | "ajustavel" | "travado" | "semplano"
  function planoEstado(dados, mes, hoje) {
    if (planoExiste(dados, mes)) return hoje <= mes + '-' + pad(dias(dados).limite) ? 'ajustavel' : 'travado';
    return hoje < somaMes(mes, 1) + '-01' ? 'rascunho' : 'semplano';
  }
  function planoInfo(dados, mes) {
    const l = linhasDoMes(dados, mes); if (!l.length) return null;
    const sob = l.find((x) => x.linha === SOBRA_PLAN);
    return { ultimo: l[0].congeladoEm || '', primeiro: l[0].primeiro || l[0].congeladoEm || '', como: l[0].como || 'automático', pctSobra: sob ? sob.pct : 0, rsSobra: sob ? sob.rs : 0 };
  }
  function planoEstadoCurto(dados, mes, hoje) {
    const e = planoEstado(dados, mes, hoje);
    if (e === 'rascunho') return 'rascunho';
    if (e === 'semplano') return 'sem orçamento';
    const i = planoInfo(dados, mes); return 'congelado ' + ddmm((i.primeiro || '').slice(0, 10) || mes + '-01');
  }
  // Congela (ou, dentro do prazo, atualiza) com os valores de agora. como = "manual" | "automático" | "ajuste"
  function planoCongelar(dados, res, mes, como, hoje, agora, opcoes) {
    const est = planoEstado(dados, mes, hoje);
    if (est === 'travado' || est === 'semplano') return false;
    const p = planoDoMes(dados, res, mes, opcoes); if (!p) return false;
    agora = agora || hoje + 'T12:00';
    const ant = planoInfo(dados, mes);
    let primeiro = agora;
    if (ant) { primeiro = ant.primeiro || agora; if (como === 'manual') como = 'ajuste'; }
    dados.planoCongelado = dados.planoCongelado || [];
    for (let i = dados.planoCongelado.length - 1; i >= 0; i--) if (dados.planoCongelado[i].mes === mes) dados.planoCongelado.splice(i, 1);
    const nomes = LINHAS.concat([SOBRA_PLAN]);
    for (let i = 1; i <= 6; i++) dados.planoCongelado.push({ mes, linha: nomes[i - 1], pct: r1(p.pct[i]), rs: r2(p.rs[i]), base: r2(p.base), congeladoEm: agora, primeiro, como });
    return true;
  }
  // No Atualizar: mês atual em rascunho e já chegou o dia -> congela sozinho
  function planoAutoCongelar(dados, res, hoje, agora) {
    const mes = hoje.slice(0, 7);
    if (+hoje.slice(8, 10) < dias(dados).congela || planoExiste(dados, mes)) return false;
    return planoCongelar(dados, res, mes, 'automático', hoje, agora);
  }

  // ---------- Fechamentos (ModuloFechamento) ----------
  const DIA_PRAZO = 5, MESES_TIPICO = 6, MIN_ACIMA = 50, PCT_ACIMA = 0.3;
  function lerDistribuicao(dados, res) {
    const G = criarGrupos(dados), d = {}, chavesGrp = [], meses = new Set(), cont = {};
    res.distribuicao.forEach((x) => {
      meses.add(x.mes);
      const nat = x.orcamento, b = res.base.g[x.origem] || {};
      d[x.mes + '|nat:' + nat] = (d[x.mes + '|nat:' + nat] || 0) + x.valor;
      if (CONSUMO.indexOf(nat) >= 0) {
        let grupo = G.grupoDe(b.desc || x.desc, b.obs);
        if (grupo === '' || grupo === GRUPO_PADRAO) { cont[x.mes + '|semgrupo'] = (cont[x.mes + '|semgrupo'] || 0) + 1; if (grupo === '') grupo = '(sem grupo)'; }
        const k = x.mes + '|grp:' + grupo;
        if (!(k in d)) chavesGrp.push(k);
        d[k] = (d[k] || 0) + x.valor;
        if (nat === 'Pendente') cont[x.mes + '|pend'] = (cont[x.mes + '|pend'] || 0) + 1;
      }
    });
    return { d, cont, chavesGrp, meses: Array.from(meses).sort() };
  }
  const gastoDoMes = (d, mes) => CONSUMO.reduce((s, n) => s + val(d, mes + '|nat:' + n), 0);
  const mesesAnteriores = (mes, meses) => { const c = []; for (let i = meses.length - 1; i >= 0; i--) if (meses[i] < mes) { c.push(meses[i]); if (c.length >= MESES_TIPICO) break; } return c; };
  function tipicoDosGrupos(D, mes, fator, maxItens) {
    const ant = mesesAnteriores(mes, D.meses);
    if (ant.length < 3) return '';
    const pre = mes + '|grp:', itens = [];
    D.chavesGrp.forEach((k) => {
      if (k.slice(0, pre.length) !== pre) return;
      const grupo = k.slice(pre.length), total = D.d[k] * fator;
      let media = 0; ant.forEach((m) => { media += val(D.d, m + '|grp:' + grupo); }); media /= ant.length;
      if (total - media >= Math.max(MIN_ACIMA, PCT_ACIMA * media)) itens.push({ txt: grupo + ' R$ ' + milhar(total) + ' (+' + milhar(total - media) + ')', exc: total - media });
    });
    itens.sort((a, b) => b.exc - a.exc);                                // estável: maior excesso primeiro
    return itens.slice(0, maxItens).map((x) => x.txt).join(' · ');
  }
  function montarLinha(dados, res, D, mes, hoje) {
    const lp = res.painel.find((x) => x.mes === mes), renda = lp ? lp.renda : 0;
    const gasto = gastoDoMes(D.d, mes), invest = val(D.d, mes + '|nat:Investir');
    const L = { mes, renda: r2(renda), gasto: r2(gasto), xMedia: null, investido: r2(invest), taxa: null, caixinhas: r2(val(D.d, mes + '|nat:Caixinhas')), poupanca: null, sobra: null, essPlano: null, escPlano: null };
    const ant = mesesAnteriores(mes, D.meses);
    if (ant.length >= 3) { let md = 0; ant.forEach((m) => { md += gastoDoMes(D.d, m); }); md /= ant.length; if (md > 0) L.xMedia = gasto / md - 1; }
    if (renda > 0) { L.taxa = invest / renda; L.poupanca = (L.investido + L.caixinhas) / renda; }
    if (lp) L.sobra = r2(lp.sobra);
    const pl = linhasDoMes(dados, mes);
    if (pl.length) {
      const rs = (n) => { const x = pl.find((y) => y.linha === n); return x ? x.rs : 0; };
      if (rs('Essencial') > 0) L.essPlano = val(D.d, mes + '|nat:Essencial') / rs('Essencial');
      if (rs('Escolha') > 0) L.escPlano = val(D.d, mes + '|nat:Escolha') / rs('Escolha');
    }
    L.acima = tipicoDosGrupos(D, mes, 1, 3);
    const nPend = Math.trunc(val(D.cont, mes + '|pend')), nSem = Math.trunc(val(D.cont, mes + '|semgrupo'));
    L.pend = nPend + nSem > 0 ? nPend + ' sem Precisava · ' + nSem + ' sem grupo' : '✓';
    const f = (dados.fotosLiberdade || {})[mes];
    L.patrimonio = f ? f.pat : null; L.liberdade = f ? f.lib : null;
    const prazo = somaMes(mes, 1) + '-' + pad(DIA_PRAZO);
    L.situacao = hoje > prazo ? 'fechado' : 'aberto até ' + ddmm(prazo);
    return L;
  }
  // Calcula todas as linhas como o Atualizar calcularia (sem gravar); usada para comparar e para gravar
  function calcularFechamentos(dados, res, hoje) {
    const D = lerDistribuicao(dados, res), mesAtual = hoje.slice(0, 7), out = {};
    D.meses.forEach((m) => { if (m < mesAtual) out[m] = montarLinha(dados, res, D, m, hoje); });
    return out;
  }
  // Atualizar: refaz as linhas abertas, cria as que faltam (mês fechado com dados). Devolve { novas, ultimaNova, linha }.
  function atualizarFechamentos(dados, res, hoje) {
    const D = lerDistribuicao(dados, res), mesAtual = hoje.slice(0, 7);
    const atual = {}; (dados.fechamentos || []).forEach((l) => { atual[l.mes] = l; });
    const primeiro = Object.keys(atual).sort()[0] || '';
    const novas = []; let mudou = false;
    D.meses.forEach((m) => {
      if (m >= mesAtual) return;
      if (!(m in atual)) {
        if (primeiro && m < primeiro) return;                        // mês antes do 1º da tabela: foi apagado à mão, não volta
        atual[m] = montarLinha(dados, res, D, m, hoje); novas.push(m); mudou = true;
      } else if (atual[m].situacao !== 'fechado') {
        const n = montarLinha(dados, res, D, m, hoje);
        if (JSON.stringify(n) !== JSON.stringify(atual[m])) mudou = true;
        atual[m] = n;
      }
    });
    if (mudou || !dados.fechamentos) dados.fechamentos = Object.keys(atual).sort().reverse().map((m) => atual[m]);
    const ultimaNova = novas.length ? novas[novas.length - 1] : '';
    return { novas, ultimaNova, mudou, linha: ultimaNova ? atual[ultimaNova] : null, resumo: ultimaNova === somaMes(mesAtual, -1) ? textoResumo(atual[ultimaNova]) : '' };
  }
  const mesTxt = (k) => (/^\d{4}-\d{2}$/.test(k || '') ? ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][+k.slice(5) - 1] + '/' + k.slice(2, 4) : String(k || ''));
  const pctTxt = (v) => (Math.round(v * 100) + '%').replace('-', '−');
  function textoResumo(L) {
    let s = 'Renda ' + rsTxt(L.renda) + '   ·   gasto ' + rsTxt(L.gasto);
    if (L.xMedia !== null) s += ' (' + (L.xMedia >= 0 ? '+' : '') + pctTxt(L.xMedia) + ' x média)';
    s += '\nInvestido ' + rsTxt(L.investido);
    if (L.taxa !== null) s += ' (' + pctTxt(L.taxa) + ' da renda)';
    if (L.poupanca !== null) s += '   ·   guardado ao todo ' + pctTxt(L.poupanca);
    if (L.sobra !== null) s += '   ·   sobra ' + rsTxt(L.sobra);
    if (L.essPlano !== null || L.escPlano !== null) s += '\nDo orçamento: Essencial ' + (L.essPlano === null ? '-' : pctTxt(L.essPlano)) + '   ·   Escolha ' + (L.escPlano === null ? '-' : pctTxt(L.escPlano));
    if (L.acima) s += '\n\nAcima do típico: ' + L.acima;
    if (L.pend !== '✓') s += '\nPendências: ' + L.pend;
    if (L.patrimonio !== null) s += '\nPatrimônio da Liberdade: ' + rsTxt(L.patrimonio);
    if (L.liberdade !== null) s += '\nLiberdade: ' + pctTxt(L.liberdade) + ' do caminho';
    if (/^aberto/.test(L.situacao)) s += '\n\nLançamento atrasado ainda entra: o mês fica ' + L.situacao + '.';
    return s;
  }

  // Conferência: recalcula os meses e compara com as linhas da aba Fechamentos gravada pela planilha (dados.fechamentosPlanilha).
  // Linha "fechado" é congelada de propósito: a diferença mostra o que mudou nos dados depois que o mês fechou.
  const COLS_RS = ['renda', 'gasto', 'investido', 'caixinhas', 'sobra', 'patrimonio'];
  const COLS = ['renda', 'gasto', 'xMedia', 'investido', 'taxa', 'caixinhas', 'poupanca', 'sobra', 'essPlano', 'escPlano', 'acima', 'pend', 'patrimonio', 'liberdade', 'situacao'];
  function compararFechamentos(dados, res, hoje) {
    const calc = calcularFechamentos(dados, res, hoje), ref = dados.fechamentosPlanilha || [], difs = [];
    let n = 0;
    ref.forEach((g) => {
      const a = calc[g.mes];
      if (!a) { difs.push({ mes: g.mes, col: '(mês)', planilha: 'existe', app: 'não calculou' }); return; }
      COLS.forEach((c) => {
        n++; const x = g[c], y = a[c];
        const ok = typeof x === 'number' && typeof y === 'number' ? Math.abs(x - y) <= (COLS_RS.indexOf(c) >= 0 ? 0.006 : 1e-6) : (x === y || ((x === null || x === '') && (y === null || y === '')));
        if (!ok) difs.push({ mes: g.mes, col: c, planilha: x, app: y, situacao: g.situacao });
      });
    });
    return { meses: ref.length, comparacoes: n, difs };
  }

  // ---------- lista da Virada (ModuloVirada) ----------
  const naJanela = (hoje) => { const u = M().somaMes(hoje.slice(0, 7), 1) + '-01'; const ultimo = new Date(Date.parse(u + 'T00:00:00Z') - 864e5); return Date.parse(hoje + 'T00:00:00Z') >= ultimo.getTime() - 2 * 864e5 || +hoje.slice(8, 10) <= 5; };
  function mesesDaVirada(hoje) { const fim = +hoje.slice(8, 10) <= 10 ? somaMes(hoje.slice(0, 7), -1) : hoje.slice(0, 7); return { fim, ini: somaMes(fim, 1) }; }
  const dias_ = (a, b) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 864e5);
  // estado: 2 feito, 1 fazer, 0 ainda não. grupo 1 = fechar o mês, 2 = abrir o mês, 3 = modelo do Ritmo
  function checklist(dados, res, hoje) {
    const { fim, ini } = mesesDaVirada(hoje), mesHoje = hoje.slice(0, 7), it = [];
    const P = (chave, grupo, titulo, estado, detalhe, botao) => it.push({ chave, grupo, titulo, estado, detalhe, botao });
    const CT = CTm();
    // 1. conta conferida com o banco
    const confs = ((dados.cartoes && dados.cartoes.conferencias) || []).filter((c) => String(c.onde).toLowerCase() === 'conta' && ['Bate', 'Centavos', 'Ajustada'].indexOf(c.sit) >= 0);
    const dBateu = confs.length ? String(confs[confs.length - 1].em).slice(0, 10) : '';
    if (dBateu && dias_(hoje, dBateu) <= 5) P('conta', 1, 'Conferir a conta com o banco', 2, 'bateu em ' + ddmm(dBateu), 'Conferir');
    else if (dBateu) P('conta', 1, 'Conferir a conta com o banco', 1, 'bateu pela última vez em ' + ddmm(dBateu), 'Conferir');
    else P('conta', 1, 'Conferir a conta com o banco', 1, 'nenhuma conferência guardada ainda', 'Conferir');
    // 2. provisões que passaram
    const pv = A().provisoesVencidas(dados, hoje);
    if (!pv.length) P('provis', 1, 'Gastos programados que passaram da data', 2, 'nenhum esperando resposta', 'Ver');
    else {
      let s = pv[0].desc + ' ' + rsTxt(pv[0].valor) + ' (' + ddmm(pv[0].data) + ')'; if (pv.length > 1) s += ' e mais ' + (pv.length - 1);
      const prazo = pv.map((x) => x.prazo).sort()[0];
      P('provis', 1, 'Foi gasto? ' + pv.length + (pv.length === 1 ? ' gasto programado passou' : ' gastos programados passaram'), 1, s + ' · sem resposta, sai em ' + ddmm(prazo), 'Responder');
    }
    // 3. fatura dos cartões
    try {
      const S = CT.carregar(dados, hoje); let s = '', emDia = '';
      S.cartoes.forEach((c) => {
        let ab = 0, n = 0;
        S.compras.forEach((x) => { if (x.card.toLowerCase() === c.toLowerCase() && x.data.slice(0, 7) <= fim && CT.cobrada(S, x) && !CT.quitada(x)) { ab += CT.aberto(x); n++; } });
        if (ab >= 0.005) s += (s ? ' · ' : '') + c + ': falta ' + rsTxt(ab) + ' (' + n + ')'; else emDia += (emDia ? ' e ' : '') + c;
      });
      if (!s) P('fatura', 1, 'Pagar a fatura do cartão', 2, 'compras até ' + mesExtenso(fim) + ' pagas', 'Cartões');
      else P('fatura', 1, 'Pagar a fatura do cartão', 1, s + (emDia ? ' · ' + emDia + ' em dia' : ''), 'Cartões');
    } catch (e) { P('fatura', 1, 'Pagar a fatura do cartão', 1, 'não consegui ler os cartões', 'Cartões'); }
    // 4. saldo das caixinhas no app (7 dias)
    const ativas = (dados.caixinhas || []).filter((c) => c.ativa);
    let velhas = 0, nunca = 0, maisVelha = '', nomesNunca = '';
    ativas.forEach((c) => {
      if (/^\d{4}-\d{2}-\d{2}/.test(c.saldoEm || '')) { if (dias_(hoje, c.saldoEm.slice(0, 10)) > 7) { velhas++; if (!maisVelha || c.saldoEm < maisVelha) maisVelha = c.saldoEm.slice(0, 10); } }
      else { nunca++; nomesNunca += (nomesNunca ? ', ' : '') + c.nome; }
    });
    if (!velhas && !nunca) P('saldos', 1, 'Saldo das caixinhas no app', 2, 'as ' + ativas.length + ' conferidas nos últimos 7 dias', 'Caixinhas');
    else {
      let s = velhas ? velhas + ' há mais de 7 dias (desde ' + ddmm(maisVelha) + ')' : '';
      if (nunca) s += (s ? ' · ' : '') + (nunca <= 2 ? nomesNunca + ' nunca' : nunca + ' nunca conferidas');
      P('saldos', 1, 'Saldo das caixinhas no app', 1, s, 'Caixinhas');
    }
    // 5 e 6. aportes e investimento do mês (plano futuro)
    const pl = res.plano[fim];
    if (fim < mesHoje) { P('aportes', 1, 'Depósitos nas caixinhas', 2, mesExtenso(fim) + ' já virou: o plano não cobra mais', 'Depósitos'); P('invest', 1, 'Investimento do mês', 2, mesExtenso(fim) + ' já virou: o plano não cobra mais', 'Aporte do mês'); }
    else {
      const cx = pl ? pl.cx : 0, inv = pl ? pl.inv : 0;
      P('aportes', 1, 'Depósitos nas caixinhas', cx < 0.5 ? 2 : 1, cx < 0.5 ? 'todos marcados como transferidos' : rsTxt(cx) + ' ainda não marcados como transferidos', 'Depósitos');
      P('invest', 1, 'Investimento do mês', inv < 0.5 ? 2 : 1, inv < 0.5 ? 'o previsto de ' + mesExtenso(fim) + ' está lançado' : rsTxt(inv) + ' previstos, ainda não lançados', 'Aporte do mês');
    }
    // 7. salário do mês que abre como Real
    const tSal = 'Salário de ' + mesExtenso(ini) + ' como Real';
    const sal = (dados.renda || []).find((x) => (x.data || '').slice(0, 7) === ini && /^sal[aá]rio/i.test(String(x.desc).trim()));
    if (!sal) P('salario', 2, tSal, mesHoje >= ini ? 1 : 0, 'não há salário de ' + mesExtenso(ini) + ' na Renda', 'Renda');
    else if (String(sal.situacao).trim().toLowerCase() === 'real') P('salario', 2, tSal, 2, rsTxt(sal.valor) + ' recebido', 'Renda');
    else if (hoje >= sal.data) P('salario', 2, tSal, 1, 'chegou? está como Projetado (' + rsTxt(sal.valor) + ')', 'Renda');
    else P('salario', 2, tSal, 0, 'está como Projetado (' + rsTxt(sal.valor) + ') · libera em ' + ddmm(sal.data), 'Renda');
    // 8. fechamento do mês que fecha
    const tFech = 'Fechamento de ' + mesExtenso(fim);
    if ((dados.fechamentos || []).some((l) => l.mes === fim)) P('fech', 2, tFech, 2, 'pronto na aba Fechamentos', 'Fechamentos');
    else if (mesHoje > fim) P('fech', 2, tFech, 1, 'abra o app para fechar ' + mesExtenso(fim), 'Fechamentos');
    else P('fech', 2, tFech, 0, 'feito sozinho no 1º dia de ' + mesExtenso(ini), 'Fechamentos');
    // 9. % das caixinhas do mês que abre cabem na renda
    const tSobra = '% das caixinhas para ' + mesExtenso(ini), lpi = res.painel.find((x) => x.mes === ini);
    if (!lpi) P('sobra', 2, tSobra, 0, mesExtenso(ini) + ' ainda não está no Painel', 'Divisão da renda');
    else if (lpi.sobra >= 0) P('sobra', 2, tSobra, 2, 'cabem na renda · sobra prevista ' + rsTxt(lpi.sobra), 'Divisão da renda');
    else P('sobra', 2, tSobra, 1, 'falta ' + rsTxt(-lpi.sobra) + ' no mês: ajuste os % na Divisão da renda', 'Divisão da renda');
    // 10. assinaturas do mês que abre lançadas
    const nAss = (dados.gastos || []).filter((g) => (g.data || '').slice(0, 7) === ini && String(g.forma).trim() === 'Assinatura').length;
    const tAss = 'Assinaturas de ' + mesExtenso(ini);
    if (nAss) P('assin', 2, tAss, 2, nAss + (nAss === 1 ? ' lançada' : ' lançadas') + ' pelo app', 'Assinaturas');
    else if (mesHoje >= ini) P('assin', 2, tAss, 1, 'nenhuma lançada', 'Assinaturas');
    else P('assin', 2, tAss, 0, 'o app lança a partir do dia 1º', 'Assinaturas');
    // 11. plano do mês congelado (dia 7 a 10)
    const mp = ini <= mesHoje ? ini : mesHoje, est = planoEstado(dados, mp, hoje), dd = dias(dados);
    const tPl = 'Orçamento de ' + mesExtenso(mp) + ' congelado';
    if (est === 'ajustavel') P('plano', 2, tPl, 2, planoEstadoCurto(dados, mp, hoje) + ' · ajusta até o dia ' + dd.limite, 'Orçamento');
    else if (est === 'travado') P('plano', 2, tPl, 2, planoEstadoCurto(dados, mp, hoje) + ' · travado', 'Orçamento');
    else if (est === 'rascunho') P('plano', 2, tPl, +hoje.slice(8, 10) >= dd.congela && mp === mesHoje ? 1 : 0, 'rascunho · congela sozinho no dia ' + dd.congela, 'Orçamento');
    else P('plano', 2, tPl, 0, 'o mês acabou sem orçamento', 'Orçamento');
    // 12. modelo do Ritmo
    const mr = dados.modeloRitmo, ultFechado = somaMes(mesHoje, -1);
    if (!mr) P('ritmo', 3, 'Recalibrar o Ritmo', 1, 'o modelo da previsão ainda não foi calibrado', 'Recalibrar');
    else if (mr.baseAte < ultFechado && String(mr.calibradoEm).slice(0, 7) < mesHoje) P('ritmo', 3, 'Recalibrar o Ritmo', 1, mesExtenso(ultFechado) + ' fechou e ainda não entrou no modelo', 'Recalibrar');
    else P('ritmo', 3, 'Ritmo recalibrado em ' + ddmm(String(mr.calibradoEm)), 2, 'base ' + mesTxt(mr.baseDe) + ' a ' + mesTxt(mr.baseAte) + ' (' + mr.meses + (mr.meses === 1 ? ' mês)' : ' meses)'), 'Resumo');
    return { fim, ini, itens: it, feitos: it.filter((x) => x.estado === 2).length, janela: naJanela(hoje) };
  }
  function faltaTexto(chk) {
    const nomes = { conta: 'conferir a conta', provis: 'gastos programados que passaram', fatura: 'fatura', saldos: 'saldos das caixinhas', aportes: 'depósitos nas caixinhas', invest: 'investimento', salario: 'salário', fech: 'fechamento', sobra: '% das caixinhas', assin: 'assinaturas', plano: 'orçamento do mês', ritmo: 'recalibrar o Ritmo' };
    const f = chk.itens.filter((x) => x.estado === 1).map((x) => nomes[x.chave]);
    return f.length ? 'falta: ' + f.join(', ') : 'nada para fazer agora';
  }

  // ---------- tudo que a Virada faz no Atualizar ----------
  // Chamar DEPOIS de Motor.calcular. Devolve { plano, fechamento } e o que mudou em dados (para salvar/enviar).
  function aoAtualizar(dados, res, hoje, agora) {
    const r = { plano: false, fechamento: null, mudou: false };
    try { r.plano = planoAutoCongelar(dados, res, hoje, agora); } catch (e) { console.error(e); }
    try { r.fechamento = atualizarFechamentos(dados, res, hoje); } catch (e) { console.error(e); }
    r.mudou = r.plano || !!(r.fechamento && r.fechamento.mudou);
    return r;
  }

  const api = {
    criarGrupos, planoDoMes, planoEstado, planoInfo, planoEstadoCurto, planoCongelar, planoAutoCongelar, planoExiste, dias,
    lerDistribuicao, calcularFechamentos, compararFechamentos, COLS, atualizarFechamentos, textoResumo, tipicoDosGrupos,
    checklist, faltaTexto, naJanela, mesesDaVirada, aoAtualizar, mesExtenso, LINHAS, SOBRA_PLAN,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Virada = api;
})(typeof window !== 'undefined' ? window : globalThis);
