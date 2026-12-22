// Saúde financeira: porte do ModuloSaude (reserva de emergência, parcelas x renda, inflação do estilo de vida, carteira x CDI x IPCA,
// CDI e taxa líquida das caixinhas, liberdade por taxa de retirada, poupança e o resumo do mini-cartão do Consolidado).
// Sem internet no app: CDI e IPCA são os guardados na importação (Aux_Indices); os campos amarelos ficam em dados.saude.
(function (root) {
  'use strict';
  const CX = () => (typeof module !== 'undefined' && module.exports ? require('./caixinhas.js') : root.Caixinhas);
  const LB = () => (typeof module !== 'undefined' && module.exports ? require('./liberdade.js') : root.Liberdade);
  const SEM = '—', LIMITE_PARCELAS = 0.3, MESES_PADRAO = 6, DIA = 86400000;
  const PADRAO = { mesesMeta: MESES_PADRAO, extra: 0, baseData: '', baseValor: 0, pctCdi: 100 };

  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
  const dn = (iso) => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / DIA);        // dia absoluto
  const somaMes = (k, n) => { let a = +k.slice(0, 4), m = +k.slice(5, 7) - 1 + n; a += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return a + '-' + String(m + 1).padStart(2, '0'); };
  const fmtN = (x, d) => x.toFixed(d).replace('.', ',');
  const pc = (x, d) => fmtN(x * 100, d || 0) + '%';
  const brl0 = (x) => 'R$ ' + Math.round(x).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const dataBR = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
  const NOMES_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const mmmAA = (k) => NOMES_MES[+k.slice(5) - 1].slice(0, 3) + '/' + k.slice(2, 4);

  function premissas(dados) { return Object.assign({}, PADRAO, dados.saude || {}); }

  // SomarPorMes: consumo + assinaturas, parcelas "(n/m)" e renda, por mês (provisão "planejado:" fica fora)
  function somarPorMes(res) {
    const custo = {}, renda = {}, parc = {};
    const add = (o, k, v) => { o[k] = (o[k] || 0) + v; };
    res.base.g.forEach((b) => {
      if (!b.ok || b.status === 2) return;
      if (b.tipo === 'Consumo' || b.tipo === 'Assinatura') { add(custo, b.mes, b.valor); if (b.tipo === 'Consumo' && b.parcela && !b.pagoCx) add(parc, b.mes, b.valor); }
    });
    res.base.r.forEach((x) => { if (x.ok) add(renda, x.mes, x.valor); });
    return { custo, renda, parc };
  }
  const val = (o, k) => o[k] || 0;
  function ultimaRenda(renda, cur) { for (let k = 0; k <= 24; k++) { const v = val(renda, somaMes(cur, -k)); if (v > 0) return v; } return 0; }

  // ---------- índices ----------
  function indices(dados, hoje, opt) {
    const cdiRaw = (opt && opt.cdi) || dados.cdi || [], ipRaw = (opt && opt.ipca) || dados.ipca || [];
    const cdi = cdiRaw.map((x) => ({ d: x[0], n: dn(x[0]), v: x[1] })).sort((a, b) => a.n - b.n);
    const ip = ipRaw.map((x) => ({ d: x.mes + '-01', n: dn(x.mes + '-01'), v: x.pct })).sort((a, b) => a.n - b.n);
    const H = dn(hoje);
    const I = { cdi, ip, H };
    I.cdiAno = () => (cdi.length ? { taxa: Math.pow(1 + cdi[cdi.length - 1].v / 100, 252) - 1, quando: cdi[cdi.length - 1].d } : null);
    I.cdiCobre = (n) => cdi.length > 0 && cdi[0].n <= n + 5 && cdi[cdi.length - 1].n >= H - 10;
    I.cdiFator = (n1, n2) => { let f = 1; cdi.forEach((x) => { if (x.n >= n1 && x.n < n2) f *= 1 + x.v / 100; }); return f; };
    I.ipcaCobre = (iso) => ip.length > 0 && ip[0].n <= dn(iso.slice(0, 7) + '-01') && ip[ip.length - 1].n >= dn(somaMes(hoje.slice(0, 7), -3) + '-' + hoje.slice(8, 10));
    I.ipcaFator = (iso, n2) => { const m1 = dn(iso.slice(0, 7) + '-01'); let f = 1; ip.forEach((x) => { if (x.n >= m1 && x.n < n2) f *= 1 + x.v / 100; }); return f; };
    I.ipca12 = () => {
      if (ip.length < 12) return { ok: false, v: 0 };
      let f = 1; for (let i = ip.length - 12; i < ip.length; i++) f *= 1 + ip[i].v / 100;
      return { ok: ip[ip.length - 1].n >= dn(somaMes(hoje.slice(0, 7), -3) + '-' + hoje.slice(8, 10)), v: f - 1 };
    };
    return I;
  }
  // Xirr (bisseção como no VBA)
  function vpl(fl, r, d0) { let s = 0; fl.forEach((x) => { s += x.v / Math.pow(1 + r, (x.n - d0) / 365); }); return s; }
  function xirr(fl) {
    if (fl.length < 2) return { ok: false, v: 0 };
    const d0 = Math.min(...fl.map((x) => x.n));
    let lo = -0.99, hi = 10, fLo = vpl(fl, lo, d0), meio = 0;
    if (fLo * vpl(fl, hi, d0) > 0) return { ok: false, v: 0 };
    for (let it = 1; it <= 200; it++) {
      meio = (lo + hi) / 2;
      const fm = vpl(fl, meio, d0);
      if (Math.abs(fm) < 0.0001 || (hi - lo) < 0.0000001) break;
      if (fLo * fm < 0) hi = meio; else { lo = meio; fLo = fm; }
    }
    return { ok: true, v: meio };
  }

  function calcular(dados, res, hoje, opt) {
    opt = opt || {};
    const P = premissas(dados), cur = hoje.slice(0, 7), Cx = CX(), Lb = LB();
    const I = indices(dados, hoje, opt), H = I.H;
    const { custo, renda, parc } = somarPorMes(res);
    const cV = res.custoVida(), ticket = num(cV.ticket);
    let custoMedio = num(cV.vida) - ticket, custoEss = num(cV.minimo) - ticket;
    const nMesesCusto = Math.trunc(num(cV.meses));
    const meta = P.mesesMeta > 0 ? P.mesesMeta : MESES_PADRAO;
    const S = { P, meta, indices: I };
    const LIB = opt.lib || Lb.calcular(dados, res, hoje, opt.libOpt);

    // ---- 1. Reserva de emergência
    const R = { linhas: [], semSaldo: '' };
    const cx = Cx.carregar(dados, res.renda, hoje);
    let n = 0;
    cx.itens.forEach((x) => {
      if (!x.emerg) return; n++;
      if (x.temSaldo) R.linhas.push({ nome: x.nome, parte: Math.round((x.hoje - x.hojeDela) * 100) / 100, saldoEm: x.saldoEm, velho: cx.diasDoSaldo(x) > Cx.DIAS_VELHO });
      else R.linhas.push({ nome: x.nome, parte: null, nota: 'sem saldo do app' });
    });
    const re = cx.reservaEmergencia();
    R.semSaldo = re.semSaldo;
    let total = opt.reservaPartes ? opt.reservaPartes.reduce((a, b) => a + b, 0) : re.total;          // opt.reservaPartes: só a conferência com a planilha
    const extra = num(P.extra);
    total += extra;
    R.extra = extra;
    R.total = total;
    const notaTicket = ticket > 0 && custoMedio > 0 ? ' + ticket R$ ' + Math.round(ticket).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '';
    if (ticket > 0 && custoMedio > 0) custoMedio += ticket;
    if (custoEss > 0) custoEss += ticket;
    R.custoMedio = custoMedio; R.custoEss = custoEss; R.nMeses = nMesesCusto; R.notaTicket = notaTicket;
    R.temRes = n > 0 || extra > 0;
    R.mesesRes = custoEss > 0 ? total / custoEss : 0;
    R.mesesEss = custoMedio > 0 ? total / custoMedio : 0;
    R.falta = Math.max(0, meta * custoEss - total);
    R.metaRS = meta * custoEss;
    R.metaTxt = 'meta: ' + brl0(meta * custoEss) + ' (' + Math.round(meta) + ' meses do mínimo)';
    R.notaVida = nMesesCusto > 0 ? 'como você vive hoje, consumo típico de ' + (cV.mesesTxt || nMesesCusto + ' meses fechados') + notaTicket : 'sem meses fechados';
    R.notaMin = 'demitido amanhã: essencial + parcelas + assinaturas essenciais, sem investir nem caixinhas' + notaTicket;
    R.n = n;
    if (!R.temRes) { R.txt = SEM; R.det = 'nenhuma caixinha marcada como reserva'; R.alerta = true; }
    else if (custoEss <= 0) { R.txt = brl0(total); R.det = 'sem custo mínimo para comparar'; R.alerta = false; }
    else { R.txt = fmtN(R.mesesRes, 1) + ' meses'; R.det = 'meta ' + Math.round(meta) + '  ·  estilo atual ' + fmtN(R.mesesEss, 1) + 'm  ·  ' + brl0(total); R.alerta = R.mesesRes < meta; }
    S.reserva = R;

    // ---- 2. Parcelas x renda (12 meses a partir do atual)
    const PA = { linhas: [], pctPico: -1, pctProx: 0, mesPico: '', total: 0, temRenda: false };
    let ult = ultimaRenda(renda, cur);
    for (let k = 0; k < 12; k++) {
      const ch = somaMes(cur, k), p = val(parc, ch);
      let r = val(renda, ch);
      if (r <= 0) r = ult; else ult = r;
      const l = { mes: ch, parcelas: p, renda: r, pct: null };
      PA.total += p;
      if (r > 0) {
        PA.temRenda = true; l.pct = p / r;
        if (k === 0) PA.pctProx = l.pct;
        if (l.pct > PA.pctPico) { PA.pctPico = l.pct; PA.mesPico = ch; }
      }
      PA.linhas.push(l);
    }
    if (!PA.temRenda) { PA.txt = SEM; PA.det = 'sem renda lançada'; PA.pctPico = -1; PA.alerta = false; }
    else { PA.txt = pc(PA.pctProx) + ' da renda'; PA.det = NOMES_MES[+cur.slice(5) - 1] + '  ·  pico ' + pc(PA.pctPico) + ' (' + mmmAA(PA.mesPico) + ')  ·  limite ' + pc(LIMITE_PARCELAS); PA.alerta = PA.pctPico > LIMITE_PARCELAS; }
    PA.limite = LIMITE_PARCELAS;
    S.parcelas = PA;

    // ---- 3. Inflação do estilo de vida
    const EV = { n1: 0, n2: 0 };
    let c1 = 0, c2 = 0, r1 = 0, r2 = 0;
    for (let k = 1; k <= 24; k++) {
      const ch = somaMes(cur, -k);
      if (val(renda, ch) > 0) {
        if (k <= 12) { EV.n1++; c1 += val(custo, ch); r1 += val(renda, ch); } else { EV.n2++; c2 += val(custo, ch); r2 += val(renda, ch); }
      }
    }
    if (EV.n1 > 0) { c1 /= EV.n1; r1 /= EV.n1; }
    if (EV.n2 > 0) { c2 /= EV.n2; r2 /= EV.n2; }
    EV.c1 = c1; EV.c2 = c2; EV.r1 = r1; EV.r2 = r2;
    EV.ok = EV.n1 >= 3 && EV.n2 >= 3 && c2 > 0 && r2 > 0;
    if (EV.ok) { EV.vc = c1 / c2 - 1; EV.vr = r1 / r2 - 1; }
    EV.pc1 = r1 > 0 ? c1 / r1 : null; EV.pc2 = r2 > 0 ? c2 / r2 : null;
    const ip = I.ipca12(); EV.ipca = ip.v; EV.temIpca = ip.ok;
    EV.alerta = false;
    if (!EV.ok) { EV.nota = 'Precisa de pelo menos 3 meses fechados com renda em cada janela (últimos 24 meses).'; EV.txt = SEM; EV.det = 'poucos meses (' + EV.n1 + ' + ' + EV.n2 + ')'; }
    else {
      const sg = (x, d) => (x >= 0 ? '+' : '-') + fmtN(Math.abs(x) * 100, d || 0) + '%';
      if (EV.vc > EV.vr + 0.005) { EV.nota = 'O custo de vida cresceu mais rápido que a renda: ' + fmtN((EV.vc - EV.vr) * 100, 1) + ' p.p. acima. A sobra para investir está encolhendo.'; EV.alerta = true; }
      else if (EV.vc < 0) EV.nota = 'O custo de vida caiu, e a renda variou ' + sg(EV.vr, 1) + '.';
      else EV.nota = 'O custo de vida subiu menos que a renda: a sobra cresceu.';
      EV.txt = 'custo ' + (EV.vc === 0 ? '0%' : sg(EV.vc)); EV.det = 'renda ' + (EV.vr === 0 ? '0%' : sg(EV.vr)) + (EV.temIpca ? '  ·  IPCA ' + pc(EV.ipca, 1) : '');
    }
    S.estilo = EV;

    // ---- 4. Rentabilidade da carteira
    const CA = { atual: 0, aportes: 0 };
    const cart = dados.carteira;
    S.temCarteira = !!cart;
    if (!cart) { CA.txt = SEM; CA.det = 'sem carteira'; CA.sem = 'A aba Carteira ainda não existe (importe o Gastos.xlsm de novo).'; CA.alerta = false; }
    else {
      CA.atual = opt.atual !== undefined ? opt.atual : valorCarteira(dados);
      const precisaBase = (cart.ativos || []).some((a) => String(a.ticker || '').trim() !== '' && (num(a.qtdInicial) !== 0 || String(a.valorManual === null || a.valorManual === undefined ? '' : a.valorManual).trim() !== ''));
      const bd = /^\d{4}-\d{2}-\d{2}$/.test(P.baseData || '') ? P.baseData : '';
      const bv = num(P.baseValor);
      const temBase = bd !== '' && dn(bd) <= H;
      CA.baseData = temBase ? bd : ''; CA.baseValor = temBase ? bv : null; CA.precisaBase = precisaBase;
      const fl = [];
      if (temBase && bv > 0) fl.push({ n: dn(bd), v: -bv });
      (dados.carteiraCompras || []).forEach((c) => {
        const v = num(c.valor);
        if (/^\d{4}-\d{2}-\d{2}$/.test(c.data || '') && v !== 0 && dn(c.data) <= H && (!temBase || dn(c.data) > dn(bd))) { fl.push({ n: dn(c.data), v: -v }); CA.aportes += v; }
      });
      // v1.04 · vendas voltam como dinheiro recebido (fluxo positivo na TIR)
      CA.vendas = 0;
      (dados.carteiraVendas || []).forEach((c) => {
        const v = num(c.valor);
        if (/^\d{4}-\d{2}-\d{2}$/.test(c.data || '') && v > 0 && dn(c.data) <= H && (!temBase || dn(c.data) > dn(bd))) { fl.push({ n: dn(c.data), v }); CA.vendas += v; }
      });
      const nFl = fl.length;
      CA.compras = CA.aportes;
      const menor = () => (fl.length ? Math.min(...fl.map((x) => x.n)) : H);
      if (precisaBase && !(temBase && bv > 0)) { CA.nota = 'A carteira tem ativos com Qtd inicial ou Valor manual (comprados antes do histórico). Informe o valor dela numa data-base para medir a TIR a partir dali.'; CA.txt = SEM; CA.det = 'informe a data-base'; CA.alerta = false; }
      else if (nFl === 0 || CA.atual <= 0) { CA.nota = 'Sem compras no histórico para medir.'; CA.txt = SEM; CA.det = 'sem compras no histórico'; CA.alerta = false; }
      else if (H - menor() < 1) { CA.nota = 'Medição começou hoje: a TIR aparece a partir de amanhã e fica confiável depois de alguns meses.'; CA.txt = SEM; CA.det = 'medindo desde ' + dataBR(new Date(menor() * DIA).toISOString().slice(0, 10)); CA.alerta = false; }
      else {
        let fvCdi = 0, fvIpca = 0;
        const dataIso = (n_) => new Date(n_ * DIA).toISOString().slice(0, 10);
        fl.forEach((x) => { fvCdi += -x.v * I.cdiFator(x.n, H); fvIpca += -x.v * I.ipcaFator(dataIso(x.n), H); });
        const dMin = menor();
        let cdiOk = I.cdiCobre(dMin), ipcaOk = I.ipcaCobre(dataIso(dMin));
        const periodo = H - dMin;
        const f2 = fl.concat([{ n: H, v: CA.atual }]);
        const t = xirr(f2);
        let tirCdi = 0, tirIpca = 0;
        if (cdiOk) { const r = xirr(fl.concat([{ n: H, v: fvCdi }])); tirCdi = r.v; cdiOk = r.ok; }
        if (ipcaOk) { const r = xirr(fl.concat([{ n: H, v: fvIpca }])); tirIpca = r.v; ipcaOk = r.ok; }
        CA.ganho = CA.atual - CA.aportes - (temBase ? bv : 0);
        CA.tirOk = t.ok; CA.tir = t.v; CA.cdiOk = cdiOk; CA.tirCdi = tirCdi; CA.ipcaOk = ipcaOk; CA.tirIpca = tirIpca;
        CA.real = t.ok && ipcaOk ? (1 + t.v) / (1 + tirIpca) - 1 : null;
        CA.fvCdi = fvCdi; CA.difCdi = CA.atual - fvCdi; CA.dias = periodo; CA.difTxt = (CA.difCdi < 0 ? '-' : '') + brl0(Math.abs(CA.difCdi));
        if (CA.tirOk && CA.cdiOk && CA.tir < CA.tirCdi) CA.tirRuim = true;
        // v0.69: com menos de 6 meses a taxa ao ano exagera (61 dias de −9% viram −43% a.a.): mostra a variação do período
        // (a mesma TIR, sem anualizar). CA.tir continua ao ano para quem compara.
        const doPer = (r) => Math.pow(1 + r, periodo / 365) - 1;
        CA.curto = periodo < 180;
        if (CA.curto && t.ok) { CA.tirPer = doPer(t.v); CA.cdiPer = cdiOk ? doPer(tirCdi) : null; CA.ipcaPer = ipcaOk ? doPer(tirIpca) : null; CA.realPer = CA.real !== null ? doPer(CA.real) : null; }
        if (CA.curto) CA.nota = 'Menos de 6 meses: mostrando a variação do período (' + Math.round(periodo) + ' dias), não a taxa ao ano, que oscila muito' + (t.ok ? ' (seria ' + pc(t.v, 1) + ' a.a.)' : '') + '.';
        if (!t.ok) { CA.txt = SEM; CA.det = 'não deu para calcular a TIR'; CA.alerta = false; }
        else if (CA.curto) {
          CA.txt = pc(CA.tirPer, 1) + ' em ' + Math.round(periodo) + ' dias';
          if (cdiOk) { CA.det = 'CDI ' + pc(CA.cdiPer, 1) + ' no período'; CA.alerta = t.v < tirCdi; } else { CA.det = 'CDI sem dados'; CA.alerta = false; }
          if (ipcaOk) CA.det += '  ·  real ' + pc(CA.realPer, 1);
        } else {
          CA.txt = 'TIR ' + pc(t.v, 1) + ' a.a.';
          if (cdiOk) { CA.det = 'CDI ' + pc(tirCdi, 1); CA.alerta = t.v < tirCdi; } else { CA.det = 'CDI sem dados'; CA.alerta = false; }
          if (ipcaOk) CA.det += '  ·  real ' + pc(CA.real, 1);
        }
      }
    }
    S.carteira = CA;

    // ---- 5. CDI e taxa das caixinhas
    const CD = {};
    const ca = I.cdiAno();
    CD.cdi = ca ? ca.taxa : 0; CD.quando = ca ? ca.quando : '';
    CD.pct = P.pctCdi > 0 ? P.pctCdi : 100;
    const d1 = (() => { const a = +hoje.slice(0, 4) - 1; return dn(a + hoje.slice(4)); })();
    CD.c12ok = I.cdiCobre(d1); CD.c12 = I.cdiFator(d1, H) - 1;
    CD.ipca = ip.v; CD.ipcaOk = ip.ok;
    const bruto = CD.cdi * CD.pct / 100;
    CD.faixas = [['até 6 meses', 0.225], ['6 a 12 meses', 0.2], ['1 a 2 anos', 0.175], ['mais de 2 anos', 0.15]].map(([t, ir]) => ({ faixa: t, ir, liq: CD.cdi > 0 ? bruto * (1 - ir) : null }));
    S.cdi = CD;

    // ---- 6. Liberdade com 3 taxas de retirada
    const LI = Lb.taxas(LIB);
    S.liberdade = LI; S.lib = LIB;

    // ---- 7. Poupança (12 meses fechados)
    const PO = poupanca12m(res, hoje);
    S.poupanca = PO;

    // ---- Resumo do mini-cartão do Consolidado (sau_Resumo / sau_Alerta)
    let resumo, alerta;
    if (R.temRes) { resumo = 'reserva ' + fmtN(R.mesesRes, 1) + '/' + Math.round(meta) + 'm'; alerta = R.mesesRes < meta; } else { resumo = 'sem reserva'; alerta = true; }
    if (PA.pctPico >= 0) { resumo += ' · parc. ' + pc(PA.pctProx); if (PA.pctPico > LIMITE_PARCELAS) alerta = true; }
    S.resumo = resumo; S.alerta = alerta;
    S.indicesTxt = (I.cdi.length ? 'CDI de ' + dataBR(I.cdi[I.cdi.length - 1].d) : 'sem CDI guardado') + (I.ip.length ? ', IPCA de ' + I.ip[I.ip.length - 1].d.slice(5, 7) + '/' + I.ip[I.ip.length - 1].d.slice(0, 4) : '');
    S.cards = [['Reserva de emergência', R], ['Parcelas × renda', PA], ['Estilo de vida (12 meses)', EV], ['Carteira × CDI', CA]].map(([t, o]) => ({ rot: t, txt: o.txt, det: o.det, alerta: !!o.alerta }));
    return S;
  }

  // Poupanca12m: (investido + caixinhas, já sem os resgates) ÷ renda dos 12 meses fechados
  function poupanca12m(res, hoje) {
    const dInv = {}, dCx = {}, dRenda = {}, add = (o, k, v) => { o[k] = (o[k] || 0) + v; };
    res.base.g.forEach((b) => {
      if (!b.ok) return;                                                    // (gBsOk: a Poupança não exclui o previsto)
      if (b.tipo === 'Aporte' || b.tipo === 'Resgate') add(dInv, b.mes, b.valor);
      else if (b.tipo === 'Caixinha' || b.tipo === 'Resgate de caixinha') add(dCx, b.mes, b.valor);
    });
    res.base.r.forEach((x) => { if (x.ok) add(dRenda, x.mes, x.valor); });
    let renda = 0, inv = 0, cx = 0, n = 0; const cur = hoje.slice(0, 7);
    for (let k = 1; k <= 12; k++) { const ch = somaMes(cur, -k); if (val(dRenda, ch) > 0) { renda += val(dRenda, ch); inv += val(dInv, ch); cx += val(dCx, ch); n++; } }
    if (renda <= 0) return { ok: false };
    return { ok: true, renda, poupado: inv + cx, taxa: (inv + cx) / renda, taxaInv: inv / renda, nMeses: n };
  }

  // "Pelo CDI" da caixinha: taxa líquida (% ao ano) com IR de 20% (6 a 12 meses)
  function taxaLiquidaCaixinha(dados, hoje, pctCdi) {
    const I = indices(dados, hoje), c = I.cdiAno();
    if (!c || c.taxa <= 0) return { taxa: 0, nota: 'Sem CDI guardado: importe o Gastos.xlsm de novo.' };
    const bruto = c.taxa * pctCdi / 100, f = (x) => fmtN(x, 1);
    return { taxa: bruto * 80, nota: 'CDI ' + fmtN(c.taxa * 100, 2) + '% (' + c.quando.slice(8) + '/' + c.quando.slice(5, 7) + '). ' + Math.round(pctCdi) + '% do CDI sem IR: até 6m ' + f(bruto * 77.5) + ' · 6-12m ' + f(bruto * 80) + ' · 1-2a ' + f(bruto * 82.5) + ' · +2a ' + f(bruto * 85) + ' (no campo: 6-12m)' };
  }

  // valor de hoje da carteira: o app não tem cotações; vale o importado da planilha ou o que o Davi digitar
  const valorCarteira = (dados) => (typeof module !== 'undefined' && module.exports ? require('./carteira.js') : root.Carteira).valorTotal(dados);
  // v1.20 · com ativos na Carteira o valor vem da soma deles: não se digita
  const carteiraSomada = (dados) => ((dados.carteira || {}).ativos || []).some((a) => +a.valor > 0);
  function definirCarteira(dados, valor, hoje) { if (carteiraSomada(dados)) return; dados.carteira = Object.assign({ ativos: [] }, dados.carteira || {}); dados.carteira.valor = valor; dados.carteira.em = hoje; dados.carteira.manual = true; }
  function definir(dados, campo, valor) { dados.saude = Object.assign({}, PADRAO, dados.saude || {}); dados.saude[campo] = valor; }

  const api = { calcular, premissas, definir, definirCarteira, carteiraSomada, poupanca12m, taxaLiquidaCaixinha, indices, xirr, PADRAO, LIMITE_PARCELAS, SEM };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Saude = api;
})(typeof window !== 'undefined' ? window : globalThis);
