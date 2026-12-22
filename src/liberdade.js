// Liberdade financeira: porte do ModuloLiberdade (cálculo das fórmulas da aba, CalcularMedias, AtualizarCustosLiberdade, RegistrarMes e os marcos).
// Liberdade = os investimentos pagam o custo de vida para sempre. Meta = custo de 1 ano ÷ taxa de retirada; tempo com juro REAL (reais de hoje).
(function (root) {
  'use strict';
  const V = () => (typeof module !== 'undefined' && module.exports ? require('./virada.js') : root.Virada);
  const SEM = '—', APORTE_EXTRA = 500, ANOS_MAX = 45, TXT_CAIXINHAS = 'Caixinhas (guardado - resgatado)';
  const PADRAO = { taxa: 0.04, ret: 0.05, aporteMan: null, meses: 12, nasc: 0, marcos: { ret: null, aporte: null, ate: '1 milhão' }, custoConta: {},
    pat: [{ item: 'Carteira', valor: null, conta: 'Sim', obs: 'automático (aba Carteira)', auto: true }, { item: 'Verallia (Amundi)', valor: null, conta: 'Sim', obs: 'atualize às vezes' },
      { item: 'Previdência', valor: null, conta: 'Não', obs: 'só na aposentadoria' }, { item: 'Outros', valor: null, conta: 'Sim', obs: '' }] };

  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);                 // N()
  const eNum = (v) => typeof v === 'number' && isFinite(v);
  const r2 = (x) => Math.round(x * 100) / 100;
  const somaMes = (k, n) => { let a = +k.slice(0, 4), m = +k.slice(5, 7) - 1 + n; a += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return a + '-' + String(m + 1).padStart(2, '0'); };
  // formatos pt-BR da planilha: TEXT(x,"#.##0"), TEXT(x,"0,0"), TEXT(x,"0%")
  const mil = (x) => Math.round(x).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const dec = (x, n) => x.toFixed(n).replace('.', ',');
  const pc = (x) => Math.round(x * 100) + '%';

  // NPER(taxa, -pgto, -pv, vf) em anos*12; NaN quando o Excel daria erro
  function nper(r, pgto, pv, vf) {
    if (r === 0) return pgto > 0 ? (vf - pv) / pgto : NaN;
    const num_ = vf * r + pgto, den = pv * r + pgto;
    if (!(den !== 0) || !(num_ / den > 0)) return NaN;
    return Math.log(num_ / den) / Math.log(1 + r);
  }
  const fv = (r, n, pgto, pv) => (r === 0 ? pv + pgto * n : pv * Math.pow(1 + r, n) + pgto * (Math.pow(1 + r, n) - 1) / r);      // com sinais invertidos (pgto e pv positivos = o que se guarda)
  // FormulaAnos: anos até a meta, ou SEM
  function anosAte(meta, ret, aporte, pat) {
    if (!(meta > 0)) return SEM;
    if (pat >= meta) return 0;
    const tx = Math.pow(1 + ret, 1 / 12) - 1, a = nper(tx, aporte, pat, meta) / 12;
    return isFinite(a) && a >= 0 && a <= 100 ? a : SEM;
  }
  // EDATE(hoje, ROUNDUP(anos*12, 0)) -> ano
  function anoDaLiberdade(hoje, anos) {
    if (!eNum(anos)) return SEM;
    const m = Math.ceil(anos * 12 - 1e-9), a = +hoje.slice(0, 4), mm = +hoje.slice(5, 7) - 1 + m;
    return a + Math.floor(mm / 12);
  }

  function premissas(dados) {
    const L = dados.liberdade || {};
    const p = Object.assign({}, PADRAO, L);
    p.marcos = Object.assign({}, PADRAO.marcos, L.marcos || {});
    p.custoConta = L.custoConta || {};
    p.pat = (L.pat && L.pat.length ? L.pat : PADRAO.pat).map((x) => Object.assign({}, x));
    p.extra = +((dados.premissas || {}).ticket) || 0;                                   // lib_Extra = ticket (premissa compartilhada com o custo de vida)
    return p;
  }

  // CalcularMedias: aporte médio e o custo por grupo (média por mês dos meses fechados da janela)
  function medias(dados, res, hoje, p) {
    const nm = p.meses >= 1 && p.meses <= 60 ? Math.trunc(p.meses) : 12;
    const cur = hoje.slice(0, 7), fim = cur + '-01', ini = somaMes(cur, -nm) + '-01';
    const G = V().criarGrupos(dados);
    const grupos = {}, meses = new Set(); let caixa = 0, aporte = 0;
    res.base.g.forEach((b) => {
      if (!b.ok || b.status === 2) return;
      if (b.data < ini || b.data >= fim) return;
      meses.add(b.mes);
      if (b.tipo === 'Consumo' || b.tipo === 'Assinatura') {
        let g = G.grupoDe(b.desc, b.obs); if (String(g).trim() === '') g = '(sem grupo)';
        grupos[g] = (grupos[g] || 0) + b.valor;
      } else if (b.tipo === 'Caixinha' || b.tipo === 'Resgate de caixinha') caixa += b.valor;
      else if (b.tipo === 'Aporte' || b.tipo === 'Resgate') aporte += b.valor;
    });
    const n = meses.size;
    const nomes = Object.keys(grupos).map((k, i) => ({ k, i, v: n > 0 ? grupos[k] / n : 0 }));
    nomes.sort((a, b) => b.v - a.v || a.i - b.i);                                       // do maior para o menor (insertion sort estável)
    const esc = (g, pad) => { const s = String(p.custoConta[g] || '').toLowerCase(); return s === 'não' || s === 'nao' || s === 'n' ? 'Não' : s === 'sim' || s === 's' ? 'Sim' : pad; };
    const linhas = nomes.map((x) => ({ grupo: x.k, conta: esc(x.k, 'Sim'), valor: r2(x.v) }));
    linhas.push({ grupo: TXT_CAIXINHAS, conta: esc(TXT_CAIXINHAS, 'Não'), valor: n > 0 ? r2(caixa / n) : 0 });
    return { aporteAuto: n > 0 ? r2(aporte / n) : 0, linhas, nMeses: n, janelaIni: ini, janelaFim: fim };
  }

  function calcular(dados, res, hoje, opt) {
    opt = opt || {};
    const p = premissas(dados), cV = res.custoVida(), M = medias(dados, res, hoje, p);
    const carteira = opt.carteira !== undefined ? opt.carteira : (typeof module !== 'undefined' && module.exports ? require('./carteira.js') : root.Carteira).valorTotal(dados);
    const taxa = p.taxa, ret = p.ret, extra = p.extra;
    const C = { p, medias: M, carteira };
    // Patrimônio
    C.patLinhas = p.pat.map((x) => ({ item: x.item, valor: x.auto ? carteira : (eNum(x.valor) ? x.valor : null), conta: x.conta, obs: x.obs, auto: !!x.auto }));
    C.pat = C.patLinhas.reduce((s, x) => s + (x.conta === 'Sim' ? num(x.valor) : 0), 0);
    // Custos (AtualizarCustosLiberdade)
    C.custoPlan = r2(cV.vida - cV.ticket);
    C.custoBas = r2(cV.basico);
    C.janela = cV.mesesTxt ? 'consumo típico de ' + cV.mesesTxt + ' (' + cV.meses + ' meses fechados)' : cV.periodo ? periodoTxt(cV.periodo) + ' (' + cV.meses + ' meses fechados)' : '';
    C.custoMes = C.custoPlan + extra;
    C.extra = extra;
    C.meta = taxa > 0 ? C.custoMes * 12 / taxa : 0;
    C.pct = C.meta > 0 ? C.pat / C.meta : 0;
    C.aporteAuto = M.aporteAuto;
    C.aporteMan = eNum(p.aporteMan) ? p.aporteMan : null;
    C.aporte = C.aporteMan !== null ? C.aporteMan : C.aporteAuto;
    C.txMes = Math.pow(1 + ret, 1 / 12) - 1;
    C.anos = anosAte(C.meta, ret, C.aporte, C.pat);
    C.anosPess = anosAte(C.meta, ret - 0.02, C.aporte, C.pat);
    C.anosOtim = anosAte(C.meta, ret + 0.02, C.aporte, C.pat);
    C.anosMais = anosAte(C.meta, ret, C.aporte + APORTE_EXTRA, C.pat);
    C.anoFI = anoDaLiberdade(hoje, C.anos);
    C.idadeFI = eNum(C.anoFI) && p.nasc > 0 ? C.anoFI - p.nasc : SEM;
    C.rendaHoje = C.pat * taxa / 12;
    C.metaBas = taxa > 0 ? C.custoBas * 12 / taxa : 0;
    C.pctBas = C.metaBas > 0 ? C.pat / C.metaBas : 0;
    C.anosBas = anosAte(C.metaBas, ret, C.aporte, C.pat);
    C.anoBas = eNum(C.anosBas) ? anoDaLiberdade(hoje, C.anosBas) : SEM;
    // % do caminho em TEMPO (zip 067)
    const pctTempo = (meta) => {
      if (!(meta > 0)) return null; if (C.pat >= meta) return 1;
      const a = nper(C.txMes, C.aporte, 0, C.pat) / nper(C.txMes, C.aporte, 0, meta); return isFinite(a) ? a : null;
    };
    C.pctTempo = pctTempo(C.meta); C.pctTempoBas = pctTempo(C.metaBas);
    // Textos dos cartões (as mesmas frases da planilha)
    const T = {};
    T.pct = pc(C.pct);
    T.pctDet = 'R$ ' + mil(C.pat) + ' de R$ ' + mil(C.meta) + (C.pctTempo !== null ? '  ·  ' + pc(C.pctTempo) + ' do tempo' : '');
    T.em = !(C.meta > 0) ? SEM : C.pct >= 1 ? 'chegou!' : eNum(C.anos) ? dec(C.anos, 1) + ' anos' : 'sem previsão';
    T.emDet = !(C.meta > 0) ? 'preencha as premissas' : C.pct >= 1 ? 'os investimentos já pagam a vida' : eNum(C.anoFI) ? 'em ' + C.anoFI + (eNum(C.idadeFI) ? ', aos ' + C.idadeFI + ' anos' : '') : 'sem aporte nem retorno';
    T.bas = !(C.metaBas > 0) ? SEM : C.pctBas >= 1 ? 'chegou!' : eNum(C.anosBas) ? dec(C.anosBas, 1) + ' anos' : 'sem previsão';
    T.basDet = !(C.metaBas > 0) ? '' : pc(C.pctBas) + ' do caminho' + (C.pctTempoBas !== null ? ' (' + pc(C.pctTempoBas) + ' do tempo)' : '') + '  ·  meta R$ ' + mil(C.metaBas) + (C.pctBas < 1 && eNum(C.anoBas) ? '  ·  em ' + C.anoBas : '');
    const ca = C.custoMes * 12, ma = ca / 0.035, mb = ca / 0.05;
    const mm = (x) => (x >= 1000000 ? dec(x / 1000000, 2) + ' mi' : Math.round(x / 1000) + ' mil');
    T.metaDet = 'com ' + dec(taxa * 100, 1) + '%  ·  3,5%: ' + mm(ma) + '  ·  5%: ' + mm(mb);
    T.aporteDet = (C.aporteMan !== null ? 'definido por você' : 'média lançada') + (eNum(C.anosMais) ? '  ·  +R$ ' + APORTE_EXTRA + ': ' + dec(C.anosMais, 1) + ' anos' : '');
    T.frase1 = 'Hoje os investimentos pagariam R$ ' + mil(C.rendaHoje) + ' por mês, para sempre, dos R$ ' + mil(C.custoMes) + ' que a sua vida custa. Tudo em reais de hoje (o retorno já é acima da inflação).';
    T.frase2 = !(C.metaBas > 0) ? '' : (C.pctBas >= 1 ? 'Você já chegou! ' : '') + 'Básica = só o essencial (R$ ' + mil(C.custoBas) + '/mês, sem investir nem caixinhas de escolha): meta R$ ' + mil(C.metaBas) +
      (C.pctBas < 1 && eNum(C.anoBas) ? ', em ' + C.anoBas + (eNum(C.anosBas) ? ' (' + dec(C.anosBas, 1) + ' anos)' : '') : '') + '.';
    C.txt = T;
    // Projeção ano a ano (AA..AG): 3 retornos e a meta, em reais de hoje
    C.proj = [];
    for (let a = 0; a <= ANOS_MAX; a++) {
      const f = (r) => fv(Math.pow(1 + r, 1 / 12) - 1, a * 12, C.aporte, C.pat);
      C.proj.push({ anos: a, ano: +hoje.slice(0, 4) + a, pess: f(ret - 0.02), base: f(ret), otim: f(ret + 0.02), meta: C.meta, metaBas: C.metaBas });
    }
    C.marcos = marcos(C, p);
    return C;
  }
  // "Liberdade: taxa de retirada" (SecaoLiberdade da Saúde): meta, % do caminho e anos com 3,5 / 4 / 5%
  function taxas(C) {
    const out = { ok: C.custoMes > 0, linhas: [] };
    if (!out.ok) return out;
    [[0.035, '  (conservadora)'], [0.04, '  (clássica)'], [0.05, '  (otimista)']].forEach(([tx, nm]) => {
      const m = C.custoMes * 12 / tx;
      out.linhas.push({ rot: dec(tx * 100, 1) + '%' + nm, meta: m, pct: C.pat / m, anos: anosAte(m, C.p.ret, C.aporte, C.pat), destaque: tx === 0.04 });
    });
    out.resumo = 'Custo R$ ' + mil(C.custoMes) + '/mês · patrimônio R$ ' + mil(C.pat) + ' · retorno real ' + dec(C.p.ret * 100, 1) + '% · aporte R$ ' + mil(C.aporte) + '/mês';
    return out;
  }
  function periodoTxt(periodo) {                                                      // "2026-06 a 2026-11" -> "jun/26 a nov/26"
    const ab = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
    return String(periodo).replace(/(\d{4})-(\d{2})/g, (m, a, mm) => ab[+mm - 1] + '/' + a.slice(2));
  }

  // Marcos (AK2:AS20 e a curva): retorno, aporte e "mostrar até" do próprio gráfico, vazios = os das premissas
  function marcos(C, p) {
    const m = p.marcos || {}, rr = eNum(m.ret) ? m.ret : p.ret, tx = Math.pow(1 + rr, 1 / 12) - 1;
    const A = eNum(m.aporte) ? m.aporte : C.aporte;
    const cinco = m.ate === '5 milhões', passo = cinco ? 1000000 : 100000, N = cinco ? 5 : 10, topo = passo * N;
    const anosDe = (v) => { const a = nper(tx, A, 0, v) / 12; return isFinite(a) ? a : null; };
    const pontos = [];
    let ant = 0;
    for (let k = 1; k <= N; k++) {
      const v = k * passo, a = anosDe(v);
      pontos.push({ k, valor: v, anos: a, antes: ant, trecho: a !== null ? a - ant : null, y: v / topo });
      if (a !== null) ant = a;
    }
    const anosTopo = pontos.reduce((mx, x) => (x.anos !== null && (mx === null || x.anos > mx) ? x.anos : mx), null);
    const voce = C.pat > 0 ? (() => { const a = nper(tx, A, 0, C.pat) / 12; return isFinite(a) ? a : null; })() : null;
    pontos.forEach((x) => {                                                           // AN (rótulo) e AR (trecho)
      x.rotulo = x.valor >= 1000000 ? (x.valor === 1000000 ? '1 milhão' : Math.round(x.valor / 1000000) + ' milhões') : Math.round(x.valor / 1000) + ' mil';
      if (x.anos !== null && anosTopo !== null) { const dd = x.trecho; x.trechoTxt = dd >= 0.12 * anosTopo ? (dd >= 9.95 ? Math.round(dd) + '' : dec(dd, 1)) + ' anos' : dec(dd, 1); } else x.trechoTxt = '';
    });
    let voceTxt = 'você · R$ ' + mil(C.pat);                                          // AM8
    if (voce !== null && anosTopo !== null) {
      const prox = (Math.floor(C.pat / passo) + 1) * passo, a = nper(tx, A, 0, prox) / 12 - voce;
      if (isFinite(a) && prox <= topo) voceTxt += '\nfaltam R$ ' + mil(prox - C.pat) + ' · ' + (a < 1 ? Math.round(a * 12) + (Math.round(a * 12) === 1 ? ' mês' : ' meses') : dec(a, 1) + ' anos');
    }
    const curva = [];
    if (anosTopo !== null) for (let i = 0; i <= 60; i++) { const t = i / 60 * anosTopo; const v = (tx === 0 ? A * 12 * t : A * (Math.pow(1 + tx, 12 * t) - 1) / tx); curva.push({ anos: t, y: v / topo }); }
    return { ret: rr, aporte: A, passo, n: N, topo, pontos, anosTopo, voce, voceTxt, vocePat: C.pat, voceNoGrafico: voce !== null && C.pat <= topo * 1.02, curva,
      nota: voce !== null ? 'a bolinha é você: ' + dec(voce, 1) + ' anos de curva' : 'a curva parte do zero, só com o aporte' };
  }

  // RegistrarMes: 1 foto por mês (o mês atual é reescrito até o mês virar). Devolve true se mudou.
  function registrarMes(dados, C, hoje) {
    if (!(C.pat > 0) || !(C.meta > 0)) return false;
    const mes = hoje.slice(0, 7);
    dados.fotosLiberdade = dados.fotosLiberdade || {};
    const f = { pat: r2(C.pat), lib: C.pct, custo: r2(C.custoMes), meta: r2(C.meta), aporte: r2(C.aporte), anos: eNum(C.anos) ? Math.round(C.anos * 10) / 10 : null };
    const a = dados.fotosLiberdade[mes];
    if (a && Object.keys(f).every((k) => a[k] === f[k])) return false;
    dados.fotosLiberdade[mes] = f;
    return true;
  }
  function historico(dados) {
    const F = dados.fotosLiberdade || {};
    return Object.keys(F).sort().map((mes) => Object.assign({ mes }, F[mes]));
  }

  // edição das premissas (campos amarelos)
  function definir(dados, campo, valor) {
    const L = dados.liberdade = dados.liberdade || JSON.parse(JSON.stringify(PADRAO));
    if (campo === 'extra') { dados.premissas = dados.premissas || {}; dados.premissas.ticket = valor; return; }
    L[campo] = valor;
  }

  // Monte Carlo da meta (ModuloGraficosExtra.MontarMonteCarlo): 1000 cenários mensais por 20 anos.
  // Gerador com semente (o Excel usa Randomize 2026; os números exatos diferem, a faixa não).
  function monteCarlo(L, ret, vol, hoje, nSim, anos) {
    nSim = nSim || 1000; anos = anos || 20; const m = anos * 12;
    if (!(vol > 0.001 && vol <= 1)) vol = 0.12;
    let a = 2026 >>> 0; const rnd = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const gauss = () => { let u = 0; while (u === 0) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); };
    const mU = Math.pow(1 + ret, 1 / 12) - 1, sg = vol / Math.sqrt(12), meta = L.meta, sims = [];
    let chega = 0; const bateu_ = [];
    for (let k = 0; k < nSim; k++) {
      let v = L.pat; const tr = [v]; let bateu = false;
      for (let t = 1; t <= m; t++) { let r = mU + sg * sg / 2 + sg * gauss(); if (r < -0.5) r = -0.5; v = v * (1 + r) + L.aporte; if (v < 0) v = 0; tr.push(v); if (meta > 0 && (t % 3 === 0 || t === m) && v >= meta) bateu = true; }
      if (bateu) chega++; bateu_.push(bateu); sims.push(Float64Array.from(tr));
    }
    const q = [0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95], bandas = [];
    for (let t = 0; t <= m; t += 3) { const col = sims.map((x) => x[t]).sort((x, y) => x - y); bandas.push({ t, p: q.map((f) => col[Math.max(1, Math.floor(nSim * f)) - 1]) }); }
    const ano0 = +hoje.slice(0, 4); let anoMed = 0;
    if (meta > 0) { const b = bandas.find((x) => x.p[3] >= meta); if (b) anoMed = ano0 + Math.floor(((+hoje.slice(5, 7) - 1) + b.t) / 12); }
    const passoC = Math.max(1, Math.floor(nSim / 100)), caminhos = [];            // 100 dos cenários, 1 ponto a cada 3 meses (como o gráfico da planilha)
    for (let k = 0; k < nSim && caminhos.length < 100; k += passoC) { const v = []; for (let t = 0; t <= m; t += 3) v.push(sims[k][t]); caminhos.push({ v, bateu: bateu_[k] }); }
    return { bandas, caminhos, meta, vol, nSim, anos, chega: chega / nSim, anoMed, ano0 };
  }
  const api = { monteCarlo, calcular, premissas, medias, marcos, taxas, registrarMes, historico, definir, nper, fv, anosAte, anoDaLiberdade, mil, dec, pc, PADRAO, SEM, APORTE_EXTRA };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Liberdade = api;
})(typeof window !== 'undefined' ? window : globalThis);
