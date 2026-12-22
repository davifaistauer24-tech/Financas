// Caixinhas — porte de ModuloCaixinhas (cálculo e gravação), ModuloPagoCaixinha e a regra do Planejar % (ModuloPlanejarPct).
// Saldo de hoje = saldo do app (digitado, com data) + aportes e resgates lançados depois dele + o que ela depositou
// + rendimento (juros compostos por dia). Só Reserva é projetada (60 meses); Consumo fica no saldo de hoje; Saldo é a parte
// do livre guardada no banco (Caixinhas_Saldo, fora da aba Gastos). Tudo puro: recebe os dados, a renda do motor e "hoje".
(function (root) {
  'use strict';
  const HOR = 60, LONGE = 360, HIST_MAX = 12, DIAS_VELHO = 31, DIAS_DUVIDA = 10, ALVO_PADRAO = 12, HIST_PADRAO = 6, LIMITE_PADRAO = 30, ALVO_MAX = 36;
  const MARCA_AVULSO = 'avulso (fora do aporte do mês)', MARCA_TRANSF = 'transferido em ';
  const T_RES = 'Reserva', T_CONS = 'Consumo', T_SALDO = 'Saldo';
  const D_NAO = 0, D_IGUAL = 1, D_PCT = 2, D_FIXO = 3;
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

  // ---------- utilidades ----------
  const r2 = (x) => (x < 0 ? -1 : 1) * Math.round(Math.abs(x) * 100 + 1e-9) / 100;
  const norm = (s) => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const chave = (s) => norm(s).replace(/ {2,}/g, ' ').trim();
  const eqTxt = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  const vbVal = (s) => { const m = String(s).trim().match(/^[+-]?(\d+(\.\d*)?|\.\d+)/); return m ? Number(m[0]) : 0; };
  const somaMes = (k, n) => { let a = +k.slice(0, 4), m = +k.slice(5, 7) - 1 + n; a += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return a + '-' + String(m + 1).padStart(2, '0'); };
  const dn = (iso) => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000);
  const isoDe = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
  const ultimoDia = (a, m) => new Date(Date.UTC(a, m, 0)).getUTCDate();                 // m = 1..12 ; m = 0 = dezembro do ano anterior
  const rotuloMes = (k) => (k && k.length === 7 ? MESES[+k.slice(5, 7) - 1] + '/' + k.slice(2, 4) : '');
  const brInt = (v) => Math.abs(Math.round(v)).toLocaleString('pt-BR');
  const rs = (v) => (v < -0.5 ? '-R$ ' : 'R$ ') + brInt(v);
  const rs2 = (v) => (v < 0 ? '-R$ ' : 'R$ ') + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pctTexto = (p) => { const x = Math.round(p * 1000) / 10; return String(x).replace('.', ',') + '%'; };
  const dataBR = (iso) => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '');
  const tempoTexto = (m) => {
    if (m < 12) return m + (m === 1 ? ' mês' : ' meses');
    const a = Math.floor(m / 12), r = m % 12;
    return a + (a === 1 ? ' ano' : ' anos') + (r > 0 ? ' e ' + r + (r === 1 ? ' mês' : ' meses') : '');
  };
  const tipoNormal = (s) => {
    s = String(s || '').trim().toLowerCase();
    if (s.startsWith('cons')) return T_CONS;
    if (s.startsWith('sald')) return T_SALDO;
    if (s.startsWith('res') || s.startsWith('meta')) return T_RES;
    return '';
  };
  const delaCodigo = (s) => {
    s = String(s || '').trim().toLowerCase();
    if (s === '' || s === 'não' || s === 'nao') return D_NAO;
    if (s.startsWith('mesmo') || s === 'igual') return D_IGUAL;
    if (s.startsWith('r$') || s.startsWith('fixo')) return D_FIXO;
    if (s.includes('%')) return D_PCT;
    return D_NAO;
  };
  const delaTexto = (m) => (m === D_IGUAL ? 'Mesmo %' : m === D_PCT ? '% próprio' : m === D_FIXO ? 'R$ fixo' : '');
  const CLASSES_CV = ['Gasto essencial', 'Gasto escolha', 'Patrimônio'];

  // "Caixinha: Viagens", "Resgate: Viagens", "Resgate caixinha Viagens"... -> nome normalizado; "" se não for de caixinha
  function caixinhaDoTexto(descricao) {
    const d = chave(descricao);
    for (const p of ['resgate da caixinha ', 'resgate caixinha ', 'resgate:', 'caixinha:', 'caixinha ']) if (d.startsWith(p)) return d.slice(p.length).trim();
    return '';
  }
  const obsAvulso = (obs) => String(obs || '').toLowerCase().includes('avulso');
  function dataTransferida(obs) {                                // "transferido em 27/10/2026" nas Observações -> ISO ('' = não tem)
    obs = String(obs || '');
    const p = obs.toLowerCase().indexOf(MARCA_TRANSF);
    if (p < 0) return '';
    const partes = obs.slice(p + MARCA_TRANSF.length, p + MARCA_TRANSF.length + 10).trim().split('/');
    if (partes.length < 3) return '';
    const dia = vbVal(partes[0]), m = vbVal(partes[1]);
    let a = vbVal(String(partes[2]).slice(0, 4));
    if (a > 0 && a < 100) a += 2000;
    if (dia < 1 || dia > 31 || m < 1 || m > 12 || a < 2000) return '';
    return isoDe(Date.UTC(a, m - 1, dia) / 86400000);
  }
  const marcaTransf = (iso) => MARCA_TRANSF + dataBR(iso);
  function tirarMarcaTransf(obs) {
    obs = String(obs || '');
    const p = obs.toLowerCase().indexOf(MARCA_TRANSF);
    if (p < 0) return obs.trim();
    let antes = obs.slice(0, p).trim(), depois = obs.slice(p + MARCA_TRANSF.length + 10).trim();
    while (antes && '·|;'.includes(antes.slice(-1))) antes = antes.slice(0, -1).trim();
    while (depois && '·|;'.includes(depois.slice(0, 1))) depois = depois.slice(1).trim();
    return antes && depois ? antes + ' · ' + depois : antes + depois;
  }

  // ---------- opções (nomes ocultos cx_*) ----------
  function opcoes(dados) {
    const o = dados.cxOpcoes || {};
    const hist = o.hist === undefined || o.hist === '' ? HIST_PADRAO : Math.max(0, Math.min(HIST_MAX, vbVal(o.hist)));
    let dia = o.dia === undefined || o.dia === '' ? 1 : vbVal(o.dia);
    if (dia < 1) dia = 1; else if (dia > 31) dia = 31;
    return {
      rendimento: o.rendimento === 'Sim', taxa: vbVal(o.taxa || ''), alvo: o.alvo || '', modo: o.modo || '', soMinha: o.parte === 'Minha', consNoTotal: o.cons === 'Sim',
      hist, grafDela: o.grafDela !== 'Não', limite: o.limite === undefined || o.limite === '' ? LIMITE_PADRAO : vbVal(o.limite), rendaDela: vbVal(o.renda || ''), diaDela: dia,
      visaoCons: o.visaoCons === 'saldo' || o.visaoCons === 'gastos' ? o.visaoCons : 'es', periodoGastos: [3, 6, 12].includes(vbVal(o.periodoGastos || '')) ? vbVal(o.periodoGastos) : 1,
    };
  }
  const numNome = (x) => String(x).replace(',', '.');

  // =========================================================
  // LEITURA E CÁLCULO
  // =========================================================
  function carregar(dados, renda, hoje) {
    const op = opcoes(dados);
    const hojeN = dn(hoje), cur = hoje.slice(0, 7);
    const mesRel = (k) => (k && k.length === 7 ? (+k.slice(0, 4) - +cur.slice(0, 4)) * 12 + (+k.slice(5, 7) - +cur.slice(5, 7)) : -9999);
    const mesRelData = (iso) => (+iso.slice(0, 4) - +cur.slice(0, 4)) * 12 + (+iso.slice(5, 7) - +cur.slice(5, 7));
    const meses = [], fim = [], fimAnt = [];
    for (let k = 0; k <= HOR; k++) { const m = somaMes(cur, k); meses.push(m); fim.push(dn(m + '-01') + ultimoDia(+m.slice(0, 4), +m.slice(5, 7)) - 1); }
    for (let j = 1; j <= HIST_MAX; j++) { const m = somaMes(cur, -j); fimAnt[j] = dn(m + '-01') + ultimoDia(+m.slice(0, 4), +m.slice(5, 7)) - 1; }

    // ativas na ordem da coluna Ordem (sem ordem: a das linhas, depois das com ordem)
    const ordenadas = (dados.caixinhas || []).map((c, idx) => ({ c, idx })).filter((x) => x.c.ativa && String(x.c.nome || '').trim() !== '')
      .map((x) => ({ ...x, ord: typeof x.c.ordem === 'number' ? x.c.ordem : 1e6 + x.idx + 2 }));
    ordenadas.sort((a, b) => a.ord - b.ord);
    const itens = ordenadas.map(({ c, idx }) => {
      const nome = String(c.nome).trim();
      const temSaldo = typeof c.saldoApp === 'number' && /^\d{4}-\d{2}-\d{2}$/.test(c.saldoEm || '');
      return {
        idx, nome, chave: chave(nome), criada: c.criada || '', temSaldo, saldo: temSaldo ? c.saldoApp : 0, saldoEm: temSaldo ? c.saldoEm : '', obs: c.obsSaldo || '', saldoDia: temSaldo && typeof c.saldoDia === 'number' ? c.saldoDia : null,
        soGuardado: false, ultGuardar: '', meta: typeof c.meta === 'number' && c.meta > 0 ? c.meta : 0, metaAte: c.metaAte || '', tipo: tipoNormal(c.tipo), proj: c.proj || '',
        temTaxa: typeof c.taxa === 'number', taxaCx: typeof c.taxa === 'number' ? c.taxa : 0, delaModo: delaCodigo(c.delaModo), delaValor: typeof c.delaValor === 'number' ? c.delaValor : 0,
        delaDesde: c.delaDesde || '', temDif: typeof c.dif === 'number', dif: typeof c.dif === 'number' ? c.dif : 0, emerg: String(c.emerg || '').trim().toLowerCase() === 'sim',
        soMinha: c.soMinha === true, icone: c.icone || '', cor: typeof c.cor === 'number' ? c.cor : 0, custoVida: c.custoVida || '',
        hoje: 0, hojeDela: 0, serie: [], serieDela: [], aporte: [], aporteProj: [], delaMes: [], delaProj: [], delaReg: [], temResg: [], saidaPlan: [], contrib: [], contribDela: [],
        hist: [], histDela: [], histOk: [], entrou: [], saiu: [],
      };
    });
    const idxPorChave = {}; itens.forEach((it, i) => { idxPorChave[it.chave] = i; });
    const ehSaldoNome = (nome) => itens.some((it) => it.tipo === T_SALDO && eqTxt(it.nome, nome));

    // config de % (Caixinhas_Config)
    const conf = (dados.caixinhasPct || []);
    function pctDe(nome, mesK) {
      if (ehSaldoNome(nome)) return { pct: 0, origem: '' };
      let origem = '', pct = 0;
      conf.forEach((x) => {
        if (!eqTxt(x.nome, nome) || x.pct === null || x.pct === undefined || x.pct === '') return;
        const mc = x.mes || '';
        if (mc <= mesK && mc > origem) { origem = mc; pct = +x.pct || 0; }
      });
      return { pct, origem };
    }
    const pctMes = (it, mesK) => pctDe(it.nome, mesK).pct;
    const salMemo = {}, baseMemo = {};
    const salario = (mesK) => (mesK in salMemo ? salMemo[mesK] : (salMemo[mesK] = renda.ultimoSalarioAte(mesK)));
    const baseObj = (mesK) => (mesK in baseMemo ? baseMemo[mesK] : (baseMemo[mesK] = renda.baseCaixinhasMes(mesK)));
    const base = (mesK) => baseObj(mesK).base;

    // movimentos (forma Reserva da aba Gastos + Caixinhas_Saldo): { data real, valor, mês de competência, adiantado?, avulso? }
    const mov = {};
    (dados.gastos || []).forEach((x) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(x.data || '') || !eqTxt(x.forma, 'Reserva')) return;
      const ch = caixinhaDoTexto(x.desc), v = +x.valor || 0;
      if (!ch || v === 0) return;
      let d = x.data, marcado = false;
      const dt = dataTransferida(x.obs);
      if (dt) { d = dt; marcado = true; }
      (mov[ch] = mov[ch] || []).push({ d, v, mes: x.data.slice(0, 7), marcado, avulso: v > 0 && obsAvulso(x.obs), o: v > 0 ? 'aporte' : 'resgate', desc: x.desc });
    });
    (dados.gastos || []).forEach((x) => {                          // gasto pago com a caixinha: sai dela no dia do gasto
      if (!podeCx(x) || !caixinhaQuePagou(x)) return;
      const ch = chave(caixinhaQuePagou(x));
      (mov[ch] = mov[ch] || []).push({ d: x.data, v: -(+x.valor), mes: x.data.slice(0, 7), marcado: false, avulso: false, pago: true, o: 'pago com caixinha', desc: x.desc });
    });
    (dados.caixinhasSaldo || []).forEach((x) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(x.data || '')) return;
      const ch = chave(x.caixinha), v = +x.valor || 0;
      if (!ch || v === 0) return;
      (mov[ch] = mov[ch] || []).push({ d: x.data, v, mes: x.data.slice(0, 7), marcado: false, avulso: false, o: 'guardar/tirar', desc: x.desc || '' });
    });
    // v0.99 · dinheiro de outra pessoa direto na caixinha (Caixinhas_Terceiros): entra no saldo como avulso, mas não é renda,
    // não sai do livre e não mexe no Ritmo (o motor nem lê essa lista)
    (dados.caixinhasTerceiros || []).forEach((x) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(x.data || '')) return;
      const ch = chave(x.caixinha), v = +x.valor || 0;
      if (!ch || v <= 0) return;
      (mov[ch] = mov[ch] || []).push({ d: x.data, v, mes: x.data.slice(0, 7), marcado: false, avulso: true, terceiros: true, o: x.de ? 'de ' + x.de : 'de outra pessoa', desc: x.obs || '' });
    });
    // aporte dela (Caixinhas_Dela); linha "previsto (...)" feita sozinha em versões antigas não conta
    const dela = {}, delaLinha = {};
    (dados.caixinhasDela || []).forEach((x, idx) => {
      const ch = chave(x.caixinha), mes = String(x.mes || '');
      if (!ch || mes.length !== 7) return;
      delaLinha[ch + '|' + mes] = idx;
      if (typeof x.valor === 'number' && String(x.obs || '').trim().toLowerCase().slice(0, 9) !== 'previsto ') (dela[ch] = dela[ch] || []).push({ mes, v: x.valor, idx, dReal: x.depositado || '' });
    });
    // saídas planejadas (em ordem de mês)
    const saidas = {};
    (dados.caixinhasSaidas || []).forEach((x, idx) => {
      const ch = chave(x.caixinha), mes = String(x.mes || '');
      if (!ch || mes.length !== 7 || typeof x.valor !== 'number') return;
      const lista = (saidas[ch] = saidas[ch] || []);
      let p = 0; while (p < lista.length && lista[p].mes <= mes) p++;
      lista.splice(p, 0, { mes, v: Math.abs(x.valor), desc: x.desc || '', idx });
    });

    // Caixinha de Saldo sem saldo do app mas com guardar/tirar: o saldo é o que foi guardado (zip 234)
    itens.forEach((it) => {
      if (it.tipo !== T_SALDO || it.temSaldo || !mov[it.chave]) return;
      let d1 = '', dU = '';
      mov[it.chave].forEach((m) => { if (m.d <= hoje) { if (!d1 || m.d < d1) d1 = m.d; if (m.d > dU) dU = m.d; } });
      if (d1) { it.temSaldo = true; it.saldo = 0; it.saldoEm = isoDe(dn(d1) - 1); it.soGuardado = true; it.ultGuardar = dU; }
    });

    const taxaDe = (it) => (!op.rendimento ? 0 : it.temTaxa ? it.taxaCx / 100 : op.taxa > 0 ? op.taxa / 100 : 0);
    const dataDela = (mesK) => {
      const a = +mesK.slice(0, 4), m = +mesK.slice(5, 7); let dia = op.diaDela;
      const ult = ultimoDia(a, m); if (dia < 1) dia = 1; if (dia > ult) dia = ult;
      return dn(mesK + '-' + String(dia).padStart(2, '0'));
    };
    const valorDela = (it, mesK) => {
      if (it.delaModo === D_IGUAL) return r2(pctMes(it, mesK) * op.rendaDela);
      if (it.delaModo === D_PCT) return r2(it.delaValor * op.rendaDela);
      if (it.delaModo === D_FIXO) return r2(it.delaValor);
      return 0;
    };
    const saidaPlanejada = (it, mesK) => { let s = 0; (saidas[it.chave] || []).forEach((x) => { if (x.mes === mesK) s += x.v; }); return s; };

    function calcularUma(it) {
      const taxa = taxaDe(it);
      const fator = (dias) => (taxa <= 0 || dias <= 0 ? 1 : Math.pow(1 + taxa, dias / 365));
      const cresce = (v, dias) => (v <= 0 ? v : v * fator(dias));
      // fluxos: { dn (data real), v, dela?, mes (competência), avulso? }
      const fl = [];
      (mov[it.chave] || []).forEach((m) => fl.push({ dn: dn(m.d), v: m.v, dela: false, mes: m.mes, avulso: m.avulso, o: m.o, desc: m.desc }));
      (dela[it.chave] || []).forEach((m) => fl.push({ dn: m.dReal ? dn(m.dReal) : dataDela(m.mes), v: m.v, dela: true, mes: m.mes, avulso: false, o: 'aporte da Alice' + (m.dReal ? '' : ' (data prevista)'), desc: '' }));
      it.fluxos = fl;                                              // diagnóstico: de onde vem o saldo
      it.deTerceiros = r2((mov[it.chave] || []).reduce((a, m) => a + (m.terceiros && m.d <= hoje ? m.v : 0), 0));   // v0.99: não veio do livre
      for (let k = 0; k <= HOR; k++) {
        it.aporte[k] = 0; it.aporteProj[k] = false; it.delaMes[k] = 0; it.delaProj[k] = false; it.delaReg[k] = false; it.temResg[k] = false; it.saidaPlan[k] = 0;
        it.contrib[k] = 0; it.contribDela[k] = 0; it.serie[k] = 0; it.serieDela[k] = 0;
      }
      for (let j = 0; j <= HIST_MAX; j++) { it.hist[j] = 0; it.histDela[j] = 0; it.histOk[j] = false; it.entrou[j] = 0; it.saiu[j] = 0; }
      const temAporte = new Array(HOR + 1).fill(false);
      const saldoEmN = it.temSaldo ? dn(it.saldoEm) : 0;
      // v0.55: o que entrou no dia do saldo depois de digitado (saldoDia = soma do dia quando foi salvo) também conta
      const doDia = () => r2(fl.reduce((a, f) => a + (f.dn === saldoEmN ? f.v : 0), 0));
      const base0 = it.temSaldo && it.saldoDia !== null && !it.soGuardado ? it.saldo + r2(doDia() - it.saldoDia) : it.saldo;
      it.saldoDepois = r2(base0 - it.saldo);

      // 1. lançamentos por mês (competência) e o que entrou e saiu (pela data real)
      fl.forEach((f) => {
        let k = mesRel(f.mes);
        if (k >= 0 && k <= HOR && it.tipo !== T_SALDO) {
          if (f.dela) it.delaMes[k] += f.v;
          else if (f.avulso) { /* entra no saldo, mas não é o aporte do mês */ }
          else if (f.v > 0) { temAporte[k] = true; it.aporte[k] += f.v; } else it.temResg[k] = true;
        }
        k = mesRelData(isoDe(f.dn));
        if (k <= 0 && k >= -HIST_MAX) { if (f.v > 0) it.entrou[-k] += f.v; else it.saiu[-k] -= f.v; }
      });
      (dela[it.chave] || []).forEach((m) => { const k = mesRel(m.mes); if (k >= 0 && k <= HOR) it.delaReg[k] = true; });

      // saldo numa data (a partir do "Saldo em"): lançamentos depois dele em ordem de data; só o positivo rende
      const saldoNaData = (tFim) => {
        const l = fl.filter((f) => f.dn > saldoEmN && f.dn <= tFim).map((f) => ({ d: f.dn, v: f.v })).sort((a, b) => a.d - b.d);
        let b = base0, tAnt = saldoEmN;
        l.forEach((x) => { b = cresce(b, x.d - tAnt) + x.v; tAnt = x.d; });
        return cresce(b, tFim - tAnt);
      };

      // v0.69: na caixinha de Consumo o dinheiro sai (gastos pagos por ela, resgates). Cada saída leva das duas partes
      // na proporção de cada uma naquele dia (regra pro rata), então a parte dela também diminui. Fração dela numa
      // data = o que sobra dos depósitos dela ÷ o que sobra de todos os depósitos, em ordem de data; a parte dela é
      // essa fração × o saldo. Sem depósito dela, fração 0. Nas outras caixinhas a parte dela continua a soma dos aportes dela.
      const consumo = it.tipo === T_CONS;
      const fracDela = (tFim) => {
        const l = fl.filter((f) => f.dn <= tFim).sort((x, y) => x.dn - y.dn || y.v - x.v);
        let tot = 0, dl = 0;
        l.forEach((f) => {
          if (f.v > 0) { tot += f.v; if (f.dela) dl += f.v; }
          else if (tot > 0) { const sai = Math.min(-f.v, tot); dl -= sai * (dl / tot); tot -= sai; }
        });
        return tot > 0.005 ? Math.max(0, Math.min(1, dl / tot)) : 0;
      };
      const parteDela = (saldo, t) => (saldo > 0 ? saldo * fracDela(t) : 0);
      // v1.15 · nas outras caixinhas, a parte dela é a soma dos depósitos dela (com o rendimento) até o primeiro resgate; cada
      // resgate (seu) sai das duas partes na proporção de cada uma naquele dia. Antes o resgate saía só da sua parte, e depois
      // de pagar a viagem a parte dela passava do total.
      const saldoQualquer = (t) => {
        if (t >= saldoEmN) return saldoNaData(t);
        let x = base0; fl.forEach((f) => { if (f.dn > t && f.dn <= saldoEmN) x -= f.v * fator(saldoEmN - f.dn); });
        return x > 0 ? x / fator(saldoEmN - t) : x;
      };
      const parteOutras = (T) => {
        const l = fl.filter((f) => f.dn <= T).sort((x, y) => x.dn - y.dn || y.v - x.v);
        let H = 0, tA = null, resgatou = false;
        l.forEach((f, i) => {
          if (tA !== null) H *= fator(f.dn - tA); tA = f.dn;
          if (f.dela) { H += f.v; return; }
          if (f.v >= 0) return;
          let resto = 0; for (let j = i; j < l.length && l[j].dn === f.dn; j++) resto += l[j].v;
          const antes = saldoQualquer(f.dn) - resto, depois = antes + f.v;
          H = antes > 0.005 ? H * Math.max(0, depois) / antes : 0; resgatou = true;
        });
        if (tA !== null) H *= fator(T - tA);
        return { H, resgatou };
      };

      // 2. hoje e a parte dela hoje
      let b = 0, h = 0;
      if (it.temSaldo) {
        b = saldoNaData(hojeN);
        if (consumo) h = parteDela(b, hojeN);
        else h = parteOutras(hojeN).H;
      }
      // v1.15 · a parte dela nunca passa do saldo: depois de um resgate grande (pagar a viagem), a soma dos depósitos dela
      // passava do total e a sua parte ficava negativa
      const teto = (x, sal) => Math.max(0, Math.min(x, Math.max(0, sal)));
      h = teto(h, b);
      it.hoje = b; it.hojeDela = h;

      // 3. histórico: fim de cada mês passado = hoje, desfazendo o que veio depois
      if (it.temSaldo) {
        for (let j = 1; j <= HIST_MAX; j++) {
          const t = fimAnt[j];
          if (isoDe(t).slice(0, 7) < it.criada) continue;
          let s;
          if (t >= saldoEmN) s = saldoNaData(t);
          else {
            s = base0;
            fl.forEach((f) => { if (f.dn > t && f.dn <= saldoEmN) s -= f.v * fator(saldoEmN - f.dn); });
            if (s > 0) s = s / fator(saldoEmN - t);
          }
          it.hist[j] = s; it.histOk[j] = true;
          if (consumo) it.histDela[j] = parteDela(s, t);
          else it.histDela[j] = parteOutras(t).H;
          it.histDela[j] = teto(it.histDela[j], s);
        }
      }

      // 4. seu aporte previsto (% x base) nos meses sem lançamento
      for (let k = 0; k <= HOR; k++) {
        if (!temAporte[k] && meses[k] >= it.criada) {
          const v = r2(pctMes(it, meses[k]) * base(meses[k]));
          if (v > 0) { it.aporte[k] = v; it.aporteProj[k] = true; }
        }
      }
      // 4b. aporte previsto dela nos meses sem lançamento (v0.66: antes só era calculado na projeção, e a Consumo, que não projeta, ficava sem)
      for (let k = 0; k <= HOR; k++) {
        if (!it.delaReg[k] && it.delaModo !== D_NAO && it.delaDesde !== '' && meses[k] >= it.delaDesde) {
          const v = valorDela(it, meses[k]);
          if (v !== 0) { it.delaMes[k] = v; it.delaProj[k] = true; }
        }
      }
      if (it.tipo === T_CONS) {                                   // Consumo não é projetada: fica no saldo de hoje
        for (let k = 0; k <= HOR; k++) { it.serie[k] = b; it.serieDela[k] = h; }
        return;
      }
      // 5. fim de cada mês
      let tAnt = hojeN, soma = 0, somaDela = 0;
      for (let k = 0; k <= HOR; k++) {
        if (!it.temResg[k]) it.saidaPlan[k] = saidaPlanejada(it, meses[k]);
        const dIni = k === 0 ? hojeN : dn(meses[k] + '-01');
        b = cresce(b, fim[k] - tAnt); h = cresce(h, fim[k] - tAnt);
        fl.forEach((f) => {
          if (f.dn > hojeN && f.dn <= fim[k] && f.dn > tAnt) {
            b += f.v * fator(fim[k] - f.dn); soma += f.v;
            if (f.dela) { h += f.v * fator(fim[k] - f.dn); somaDela += f.v; }
          }
        });
        if (it.aporteProj[k]) { b += it.aporte[k] * fator(fim[k] - dIni); soma += it.aporte[k]; }
        if (it.delaProj[k]) {
          let d = dataDela(meses[k]); if (d < hojeN) d = hojeN;
          const v = it.delaMes[k];
          b += v * fator(fim[k] - d); h += v * fator(fim[k] - d); soma += v; somaDela += v;
        }
        if (it.saidaPlan[k] > 0) { const b0 = b; b -= it.saidaPlan[k] * fator(fim[k] - dIni); soma -= it.saidaPlan[k]; h = b0 > 0.005 ? h * Math.max(0, b) / b0 : 0; }   // saída planejada: das duas partes, na proporção
        h = teto(h, b);
        it.serie[k] = b; it.serieDela[k] = h; it.contrib[k] = soma; it.contribDela[k] = somaDela;
        tAnt = fim[k];
      }
    }
    itens.forEach(calcularUma);

    // ---------- consultas ----------
    const noTotal = (it) => it.tipo !== T_CONS || op.consNoTotal;
    const parte = (it, total, d) => (it && it.soMinha ? total - d : total);   // "só a minha parte" é por caixinha (v0.34)
    const S = { dados, hoje, cur, op, itens, meses, mov, dela, delaLinha, saidas, pctDe, pctMes, salario, base, baseExtra: (mesK) => baseObj(mesK).extra, mesRel, idxPorChave,
      noTotal, parte, taxaDe, valorDela, ehSaldoNome };
    S.indiceDoNome = (nome) => { const i = idxPorChave[chave(nome)]; return i === undefined ? -1 : i; };
    S.diasDoSaldo = (it) => (it.soGuardado ? hojeN - dn(it.ultGuardar) : it.temSaldo ? hojeN - dn(it.saldoEm) : 0);
    // Hoje: it = null soma só as caixinhas com saldo do app (e que entram no Total)
    S.hojeDe = (it) => (it ? parte(it, it.hoje, it.hojeDela) : itens.reduce((s, x) => s + (x.temSaldo && noTotal(x) ? parte(x, x.hoje, x.hojeDela) : 0), 0));
    S.hojeDelaDe = (it) => (it ? it.hojeDela : itens.reduce((s, x) => s + (x.temSaldo && noTotal(x) ? x.hojeDela : 0), 0));
    S.noMes = (it, k) => (k < 0 || k > HOR ? 0 : it ? parte(it, it.serie[k], it.serieDela[k]) : itens.reduce((s, x) => s + (noTotal(x) ? parte(x, x.serie[k], x.serieDela[k]) : 0), 0));
    S.noMesDela = (it, k) => (k < 0 || k > HOR ? 0 : it ? it.serieDela[k] : itens.reduce((s, x) => s + (noTotal(x) ? x.serieDela[k] : 0), 0));
    S.aporteMes = (it, k) => (k < 0 || k > HOR ? 0 : it ? it.aporte[k] : itens.reduce((s, x) => s + x.aporte[k], 0));       // todas, inclusive Consumo: é o que sai do salário
    S.aporteDelaMes = (it, k) => (k < 0 || k > HOR ? 0 : it ? it.delaMes[k] : itens.reduce((s, x) => s + x.delaMes[k], 0));
    S.rendimentoAte = (it, k) => {
      if (k < 0 || k > HOR) return 0;
      let t = 0;
      itens.forEach((x) => { if ((!it && noTotal(x)) || it === x) t += parte(x, x.serie[k] - x.hoje - x.contrib[k], x.serieDela[k] - x.hojeDela - x.contribDela[k]); });
      return t;
    };
    S.pct = (it, mesK) => (it ? pctMes(it, mesK) : itens.reduce((s, x) => s + (mesK >= x.criada ? pctMes(x, mesK) : 0), 0));
    S.pctAcimaDoLimite = (mesK) => op.limite > 0 && S.pct(null, mesK) > op.limite / 100 + 0.00001;
    S.alvo = () => { const k = mesRel(op.alvo); return k < 1 || k > ALVO_MAX ? ALVO_PADRAO : k; };
    S.alvoDe = (it, geral) => { const k = mesRel(it.proj); return k >= 1 && k <= ALVO_MAX ? k : geral; };
    S.temConsumo = () => itens.some((x) => x.tipo === T_CONS);
    S.meuLancado = (it, mesK) => (it.tipo === T_SALDO ? 0 : (mov[it.chave] || []).reduce((s, m) => s + (m.mes === mesK && m.v > 0 && !m.avulso ? m.v : 0), 0));
    S.meuAdiantado = (it, mesK) => { let r = null; (mov[it.chave] || []).forEach((m) => { if (m.mes === mesK && m.v > 0 && m.marcado) r = { d: m.d, v: m.v }; }); return r; };
    S.avulsoMes = (it, mesK) => (mov[it.chave] || []).reduce((s, m) => s + (m.mes === mesK && m.avulso ? m.v : 0), 0);
    S.delaRegistrado = (it, mesK) => { let v = 0, ok = false; (dela[it.chave] || []).forEach((m) => { if (m.mes === mesK) { v += m.v; ok = true; } }); return ok ? { v } : null; };
    S.delaDataReal = (it, mesK) => { let d = ''; (dela[it.chave] || []).forEach((m) => { if (m.mes === mesK && m.dReal) d = m.dReal; }); return d; };
    S.saidasDe = (it) => saidas[it.chave] || [];
    S.reservaEmergencia = () => {
      let total = 0, n = 0, semSaldo = '';
      itens.forEach((x) => { if (!x.emerg) return; n++; if (x.temSaldo) total += x.hoje - x.hojeDela; else semSaldo += (semSaldo ? ', ' : '') + x.nome; });
      return { total, n, semSaldo };
    };
    S.pendencias = () => {
      let semSaldo = '', velhos = '', n = 0;
      itens.forEach((x) => {
        if (!x.temSaldo) { semSaldo += (semSaldo ? ', ' : '') + x.nome; n++; }
        else if (S.diasDoSaldo(x) > DIAS_VELHO) { velhos += (velhos ? ', ' : '') + x.nome + ' (' + S.diasDoSaldo(x) + ' dias)'; n++; }
      });
      return { n, semSaldo, velhos };
    };
    // Aportes deste mês já lançados até hoje e recentes (até 10 dias): pode ser que ainda não apareçam no saldo do app
    S.aportesRecentes = (it) => {
      let total = 0, quando = '';
      (mov[it.chave] || []).forEach((m) => { if (m.v > 0 && m.d <= hoje && dn(m.d) >= hojeN - DIAS_DUVIDA && m.d.slice(0, 7) === meses[0]) { total += m.v; quando = m.d.slice(8, 10) + '/' + m.d.slice(5, 7); } });
      return { tem: total > 0, total, quando };
    };
    S.mudancasPct = (it, k0) => {
      let pAnt = pctMes(it, somaMes(cur, k0)), n = 0;
      let s = 'de ' + rotuloMes(somaMes(cur, k0)) + ' em diante: ' + pctTexto(pAnt);
      for (let k = k0 + 1; k <= k0 + 36; k++) {
        const p = pctMes(it, somaMes(cur, k));
        if (Math.abs(p - pAnt) > 0.00001) { s += ' · ' + rotuloMes(somaMes(cur, k)) + ': ' + pctTexto(p); pAnt = p; n++; if (n === 3) break; }
      }
      return s;
    };
    // Mês (0 = atual) em que o saldo projetado chega em "valor"; depois dos 60 segue com o aporte do último mês até 360; -1 = não chega
    S.mesQueChega = (it, valor) => {
      if (valor <= 0) return -1;
      for (let k = 0; k <= HOR; k++) if (it.serie[k] >= valor) return k;
      if (it.tipo === T_CONS) return -1;
      let b = it.serie[HOR];
      const R = taxaDe(it), f = R > 0 ? Math.pow(1 + R, 1 / 12) : 1, aP = it.aporte[HOR], dl = it.delaMes[HOR];
      for (let k = HOR + 1; k <= LONGE; k++) { if (b > 0) b *= f; b += aP + dl; if (b >= valor) return k; }
      return -1;
    };
    function serieEm(it, k) {
      if (k <= HOR || it.tipo === T_CONS) return it.serie[Math.min(k, HOR)];
      let b = it.serie[HOR];
      const R = taxaDe(it), f = R > 0 ? Math.pow(1 + R, 1 / 12) : 1, aP = it.aporte[HOR], dl = it.delaMes[HOR];
      for (let j = HOR + 1; j <= k; j++) { if (b > 0) b *= f; b += aP + dl; }
      return b;
    }
    function planoComExtra(it, kT, pp) {
      if (kT < 1) return '';
      let kIni = 1, pAtual = pctMes(it, meses[1]), t = '', n = 0;
      for (let k = 2; k <= kT + 1; k++) {
        const pk = k <= kT ? pctMes(it, meses[k]) : 0;
        if (k > kT || Math.abs(pk - pAtual) > 0.00001) {
          n++;
          if (n > 3) { t += ' · ...'; break; }
          t += ' · ' + rotuloMes(meses[kIni]) + (k - 1 > kIni ? '–' + rotuloMes(meses[k - 1]) : '') + ' ' + pctTexto(pAtual) + ' → ' + pctTexto(pAtual + pp);
          kIni = k; pAtual = pk;
        }
      }
      return t ? t.slice(3) : '';
    }
    // Meta: duas linhas de texto, estado (1 ok, -1 falta, 0 neutro) e fração hoje/meta (-1 = sem barra). tem=false: sem meta
    S.analiseMeta = (it) => {
      const R = { tem: false, linha1: '', linha2: '', estado: 0, frac: -1 };
      if (it.meta <= 0 || it.tipo === T_CONS) return R;
      R.tem = true;
      if (!it.temSaldo) { R.linha1 = 'Digite o saldo do app para acompanhar a meta.'; return R; }
      R.frac = Math.max(0, Math.min(1, it.hoje / it.meta));
      if (it.hoje >= it.meta) { R.estado = 1; R.linha1 = '✓ Meta batida: ' + rs(it.hoje) + ' hoje.'; return R; }
      if (it.metaAte) {
        let kT = mesRel(it.metaAte); if (kT < 0) kT = -1;
        if (kT < 0) { R.estado = -1; R.linha1 = 'O prazo (' + rotuloMes(it.metaAte) + ') já passou.'; R.linha2 = 'Escolha outro mês para a meta.'; return R; }
        // v1.15 · prazo depois dos 60 meses da série: segue a conta além dela (como o "chega em"), em vez de usar o mês 60
        const p = serieEm(it, kT);
        if (p >= it.meta - 0.5) { R.estado = 1; R.linha1 = '✓ No ritmo: chega a ' + rs(p) + ' em ' + rotuloMes(it.metaAte) + '.'; R.linha2 = 'Sobram ' + rs(p - it.meta) + ' acima da meta.'; }
        else {
          R.estado = -1;
          const falta = it.meta - p;
          R.linha1 = 'Atrasada: faltam ' + rs(falta) + ' em ' + rotuloMes(it.metaAte) + ' (chega a ' + rs(p) + ').';
          if (kT < 1) R.linha2 = 'O prazo é este mês.';
          else {
            const extra = falta / kT, sal = salario(meses[1]);
            R.linha2 = 'Aporte necessário: +' + rs(extra) + '/mês além do plano, até ' + rotuloMes(it.metaAte) + '.';
            if (sal > 0) R.linha2 += '\n= +' + pctTexto(extra / sal) + ' do salário em cada mês: ' + planoComExtra(it, Math.min(kT, HOR), extra / sal);
          }
        }
        return R;
      }
      const k = S.mesQueChega(it, it.meta);
      if (k >= 0) { R.estado = 1; R.linha1 = 'No ritmo atual, chega em ' + rotuloMes(meses[0] && somaMes(cur, k)) + '.'; R.linha2 = k <= 1 ? 'Já no próximo fechamento.' : 'Daqui a ' + tempoTexto(k) + '.'; return R; }
      R.estado = -1; R.linha1 = 'No ritmo atual, não chega em 30 anos.'; R.linha2 = 'Suba o % do salário ou escolha um prazo.';
      return R;
    };
    // Selo da meta: 0 sem meta (ou sem saldo), 1 batida, 2 no ritmo, 3 atrasada
    S.statusMeta = (it) => {
      const a = S.analiseMeta(it);
      if (!a.tem || !it.temSaldo) return 0;
      if (it.hoje >= it.meta) return 1;
      return a.estado === 1 ? 2 : a.estado === -1 ? 3 : 0;
    };
    // Meses depois de "mesK" que repetiam o % antigo (ou herdam o % e já têm aporte lançado); para no primeiro mês com outro % definido
    S.mesesParaCopiar = (it, mesK, pctNovo) => {
      const col = [], pctAntigo = pctDe(it.nome, mesK).pct;
      if (Math.abs(pctAntigo - pctNovo) < 0.00001) return { meses: col, pctAntigo, rotulos: '' };
      const comAporte = {};
      (mov[it.chave] || []).forEach((m) => { if (m.v > 0) comAporte[m.mes] = true; });
      for (let k = 1; k <= HOR; k++) {
        const chMes = somaMes(mesK, k);
        const expl = conf.find((x) => eqTxt(x.nome, it.nome) && x.mes === chMes && x.pct !== null && x.pct !== undefined && x.pct !== '');
        if (expl) { if (Math.abs((+expl.pct || 0) - pctAntigo) < 0.00001) col.push(chMes); else break; }
        else if (comAporte[chMes]) col.push(chMes);
      }
      const rot = col.map((m, i) => (i === 0 ? '' : i === col.length - 1 ? ' e ' : ', ') + rotuloMes(m)).join('');
      return { meses: col, pctAntigo, rotulos: rot };
    };
    S.aportesJaFeitos = (it, mesK) => {                              // aportes que a desativação apagaria e que podem já ter sido feitos
      const r = [];
      (mov[it.chave] || []).forEach((m) => { if (m.v > 0 && !m.terceiros && m.mes >= mesK && m.d <= hoje) r.push({ mes: m.mes, valor: m.v, d: m.d, adiantado: m.marcado }); });
      return r;
    };
    S.resumoDesativar = (it, mesK) => {
      let n = 0, soma = 0;
      (mov[it.chave] || []).forEach((m) => { if (m.v > 0 && !m.terceiros && m.mes >= mesK) { n++; soma += m.v; } });
      return { n, soma };
    };
    S.contarLancamentos = (it) => (mov[it.chave] || []).length;
    // Guardado (Saldo) sem o rendimento estimado: saldo do app + guardar/tirar depois dele até hoje
    S.saldoSemRendimento = (it) => {
      let s = it.temSaldo ? it.saldo + (it.saldoDepois || 0) : 0; const d0 = it.temSaldo ? it.saldoEm : '';
      (mov[it.chave] || []).forEach((m) => { if (m.d > d0 && m.d <= hoje) s += m.v; });
      return s;
    };
    S.saldoContaGuardado = () => {
      let total = 0, n = 0, nomes = '';
      itens.forEach((x) => { if (x.tipo === T_SALDO) { total += S.saldoSemRendimento(x); n++; nomes = x.nome; } });
      return { total, nomes: n > 1 ? n + ' caixinhas' : nomes };
    };
    S.mesesHistorico = () => op.hist;
    return S;
  }

  // =========================================================
  // GRAVAÇÃO (mexe em dados; quem chama roda mudou())
  // =========================================================
  const ordenaGastos = (dados) => dados.gastos.sort((a, c) => (a.data || '').localeCompare(c.data || ''));
  const cadastro = (S, it) => S.dados.caixinhas[it.idx];
  const opSet = (dados, k, v) => { dados.cxOpcoes = dados.cxOpcoes || {}; dados.cxOpcoes[k] = v; };

  // Saldo do app (com a data de hoje); dif = saldo digitado - calculado (undefined = não houve). Devolve { rendimento } (caixinha de Saldo)
  function salvarSaldo(S, it, valor, obs, dif) {
    const c = cadastro(S, it); let rend = 0;
    if (it.tipo === T_SALDO && it.temSaldo) {                              // o que passou do guardado vira "Rendimento: <nome>" em Outras entradas
      rend = r2(valor - S.saldoSemRendimento(it));
      // v1.18 · corrigir no mesmo dia um saldo digitado errado acerta o rendimento que o app criou hoje, em vez de deixar o errado somando no livre
      const doDia = (g) => g && g.data === S.hoje && g.desc === 'Rendimento: ' + it.nome && g.obs === 'caixinha de Saldo (atualizou o saldo)', ja = (S.dados.ganhos || []).filter(doDia);
      if (ja.length) { rend = r2(rend + ja.reduce((t, g) => t + (+g.valor || 0), 0)); S.dados.ganhos = S.dados.ganhos.filter((g) => !doDia(g)); }
      if (rend >= 0.01) (S.dados.ganhos = S.dados.ganhos || []).push({ data: S.hoje, desc: 'Rendimento: ' + it.nome, tipo: 'Outra entrada', valor: rend, obs: 'caixinha de Saldo (atualizou o saldo)' });
    }
    c.saldoApp = r2(valor); c.saldoEm = S.hoje; c.obsSaldo = obs || '';
    const hn = dn(S.hoje); c.saldoDia = r2((it.fluxos || []).reduce((a, f) => a + (f.dn === hn ? f.v : 0), 0));   // o que já estava lançado hoje: o resto do dia conta depois
    c.dif = dif === undefined || dif === null ? null : r2(dif);
    return { rendimento: rend };
  }
  // Confere o saldo digitado: se há aporte recente (até 10 dias) o chamador pergunta se já aparece no app; "esperado" = o calculado hoje
  function conferirSaldo(S, it, valor) { return { esperado: it.hoje, dif: it.temSaldo ? r2(valor - it.hoje) : undefined }; }
  function salvarMeta(S, it, valor, mesAte) { const c = cadastro(S, it); if (valor > 0) { c.meta = r2(valor); c.metaAte = mesAte || ''; } else { c.meta = null; c.metaAte = ''; } }
  function salvarTipo(S, it, tipo) { cadastro(S, it).tipo = tipo || ''; }
  function salvarEmergencia(S, it, sim) { cadastro(S, it).emerg = sim ? 'Sim' : ''; }
  function salvarSoMinha(S, it, sim) { const c = cadastro(S, it); if (sim) c.soMinha = true; else delete c.soMinha; }
  function salvarTaxa(S, it, tem, pctAno) { cadastro(S, it).taxa = tem ? pctAno : null; }
  function salvarDela(S, it, modo, valor, desde) {
    const c = cadastro(S, it);
    if (modo === D_NAO) { c.delaModo = ''; return; }
    c.delaModo = delaTexto(modo); c.delaValor = modo === D_PCT ? valor : modo === D_FIXO ? r2(valor) : null; c.delaDesde = desde || '';
  }
  function salvarCustoVida(S, it, classe) { cadastro(S, it).custoVida = CLASSES_CV.includes(classe) ? classe : ''; }
  function salvarVisual(S, it, icone, cor) { const c = cadastro(S, it); c.icone = icone || ''; c.cor = cor > 0 ? cor : null; }
  function definirOpcao(dados, qual, valor) {                            // modo, parte, cons, hist, grafDela, limite, renda, dia
    const ok = ['modo', 'parte', 'cons', 'hist', 'grafDela', 'limite', 'renda', 'dia'];
    if (ok.includes(qual)) opSet(dados, qual, String(valor));
  }
  function definirRendimento(dados, ligado) { opSet(dados, 'rendimento', ligado ? 'Sim' : 'Não'); }
  function definirTaxa(dados, pctAno) { opSet(dados, 'taxa', numNome(pctAno)); }
  function definirAlvo(dados, mesK) { opSet(dados, 'alvo', mesK || ''); }
  function definirVisaoConsumo(dados, v) { opSet(dados, 'visaoCons', v); }
  function definirPeriodoGastos(dados, k) { opSet(dados, 'periodoGastos', String(k)); }

  // "Guardar mais": aporte avulso de hoje ("Caixinha: <nome>", Reserva, Observações "avulso ..."): sai do livre e entra no saldo, não é o aporte do mês
  function guardarAvulso(S, it, valor) {
    if (!(valor > 0)) return false;
    S.dados.gastos.push({ data: S.hoje, desc: 'Caixinha: ' + it.nome, valor: r2(valor), precisava: '—', forma: 'Reserva', obs: MARCA_AVULSO, idCartao: '' });
    ordenaGastos(S.dados); return true;
  }
  // v0.99 · dinheiro de outra pessoa direto na caixinha: entra no saldo; não é renda, não sai do livre, não mexe no Ritmo
  function aporteTerceiros(S, it, valor, de, obs, data) {
    if (!(valor > 0)) return false;
    const dados = S.dados; dados.caixinhasTerceiros = dados.caixinhasTerceiros || [];
    dados.caixinhasTerceiros.push({ data: data || S.hoje, caixinha: it.nome, valor: r2(valor), de: String(de || '').trim(), obs: String(obs || '').trim() });
    return true;
  }
  // avulsos recentes da caixinha (Guardar mais e de outra pessoa), os mais novos primeiro: para desfazer ou trocar
  function avulsosDe(S, it, dias) {
    const lim = isoDe(dn(S.hoje) - (dias || 62)), out = [];
    (S.dados.gastos || []).forEach((x, idx) => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(x.data || '') && x.data >= lim && eqTxt(x.forma, 'Reserva') && caixinhaDoTexto(x.desc) === it.chave && (+x.valor || 0) > 0 && obsAvulso(x.obs)) out.push({ tipo: 'guardar', idx, data: x.data, valor: +x.valor });
    });
    (S.dados.caixinhasTerceiros || []).forEach((x, idx) => {
      if (String(x.data || '') >= lim && chave(x.caixinha) === it.chave) out.push({ tipo: 'terceiros', idx, data: x.data, valor: +x.valor || 0, de: x.de || '' });
    });
    return out.sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : b.idx - a.idx));
  }
  const avulsoAinda = (L, a) => { const x = L && L[a.idx]; return !!x && x.data === a.data && Math.abs((+x.valor || 0) - a.valor) < 0.005; };
  // Desfazer: tira o lançamento. Se o saldo do app foi digitado no mesmo dia depois dele, o saldo digitado fica como está.
  function desfazerAvulso(S, it, a) {
    const L = a.tipo === 'terceiros' ? S.dados.caixinhasTerceiros : S.dados.gastos;
    if (!avulsoAinda(L, a)) return false;
    L.splice(a.idx, 1);
    const c = cadastro(S, it);
    if (c && c.saldoEm === a.data && typeof c.saldoDia === 'number' && c.saldoDia >= a.valor - 0.005) c.saldoDia = r2(c.saldoDia - a.valor);
    return true;
  }
  // "Era de outra pessoa": troca um Guardar mais pelo mesmo valor, no mesmo dia, vindo de outra pessoa (o saldo da caixinha não muda)
  function converterEmTerceiros(S, it, a, de) {
    if (a.tipo !== 'guardar' || !avulsoAinda(S.dados.gastos, a)) return false;
    S.dados.gastos.splice(a.idx, 1);
    return aporteTerceiros(S, it, a.valor, de, '', a.data);
  }
  // outra entrada (dados.ganhos) do mesmo dia e valor: o mesmo dinheiro lançado também como entrada no livre
  const entradaIgual = (dados, data, valor) => (dados.ganhos || []).findIndex((g) => g.data === data && Math.abs((+g.valor || 0) - valor) < 0.005 && g.tipo !== 'Reembolso');
  // Caixinha de Saldo: guardar (+) ou tirar (-), com a data de hoje (Caixinhas_Saldo). Só muda o "na conta".
  function moverSaldo(S, it, valor) {
    if (!valor) return false;
    const v = r2(valor), dados = S.dados;
    dados.caixinhasSaldo = dados.caixinhasSaldo || [];
    dados.caixinhasSaldo.push({ data: S.hoje, caixinha: it.nome, valor: v, obs: v > 0 ? 'guardou' : 'tirou' });
    if (it.temSaldo && !it.soGuardado && it.saldoDia === null && it.saldoEm >= S.hoje) cadastro(S, it).saldoApp = r2(it.saldo + v);   // saldo do app digitado hoje: o guardar/tirar de hoje já muda o que o app mostra
    return true;
  }
  const linhasAporte = (S, nome, mesK) => {
    const ch = chave(nome), r = [];
    S.dados.gastos.forEach((x, idx) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(x.data || '') || !eqTxt(x.forma, 'Reserva')) return;
      if (x.data.slice(0, 7) === mesK && (+x.valor || 0) > 0 && caixinhaDoTexto(x.desc) === ch && !obsAvulso(x.obs)) r.push(idx);
    });
    return r;
  };
  // Marca o SEU aporte de mesK como já transferido em dataReal (ISO): a linha fica no dia 1 do mês, com "transferido em dd/mm/aaaa". '' desfaz. Devolve '' se deu certo, senão o motivo.
  function adiantarMeu(S, it, mesK, valor, dataReal) {
    const dados = S.dados, linhas = linhasAporte(S, it.nome, mesK);
    if (linhas.length > 1) return rotuloMes(mesK) + ' tem mais de 1 aporte desta caixinha na aba Gastos: deixe só um.';
    if (linhas.length === 0) {
      if (!dataReal) return '';
      dados.gastos.push({ data: mesK + '-01', desc: 'Caixinha: ' + it.nome, valor: r2(valor), precisava: '—', forma: 'Reserva', obs: marcaTransf(dataReal), idCartao: '' });
      ordenaGastos(dados); return '';
    }
    const g = dados.gastos[linhas[0]];
    let obs = tirarMarcaTransf(g.obs);
    // desfazer no mês atual/futuro sem outra observação: volta a ser só previsão. v1.15 · num mês que já passou, a linha que o
    // próprio app criou ao marcar (dia 1º, só com "transferido em") também sai; antes ficava, e o depósito seguia no saldo.
    if (!dataReal && obs.trim() === '' && (mesK >= S.cur || (dataTransferida(g.obs) && String(g.data || '') === mesK + '-01'))) { dados.gastos.splice(linhas[0], 1); return ''; }
    if (!dataReal && mesK < S.cur) return 'esse depósito está lançado na aba Gastos; para desfazer, apague ou corrija pelo Extrato.';
    if (dataReal) { g.valor = r2(valor); if (obs) obs += ' · '; obs += marcaTransf(dataReal); }
    g.obs = obs;
    return '';
  }
  // O que ela depositou num mês (cria ou corrige a linha da Caixinhas_Dela). mexerData: grava a data real do depósito ('' = apaga)
  function salvarDelaMes(S, it, mesK, valor, dataReal, mexerData) {
    const dados = S.dados; dados.caixinhasDela = dados.caixinhasDela || [];
    let idx = S.delaLinha[it.chave + '|' + mesK], row;
    if (idx === undefined) { row = { caixinha: it.nome, mes: mesK, valor: 0, obs: '', depositado: '' }; dados.caixinhasDela.push(row); }
    else row = dados.caixinhasDela[idx];
    row.valor = r2(valor); row.obs = 'informado em ' + dataBR(S.hoje);
    if (mexerData) {
      if (dataReal) { row.depositado = dataReal; row.obs = 'adiantado: depositou em ' + dataBR(dataReal); } else row.depositado = '';
    }
    return true;
  }
  function apagarDelaMes(S, it, mesK) {
    const idx = S.delaLinha[it.chave + '|' + mesK];
    if (idx === undefined) return true;
    S.dados.caixinhasDela.splice(idx, 1);
    return true;
  }
  function adicionarSaida(S, it, mesK, valor, desc) {
    (S.dados.caixinhasSaidas = S.dados.caixinhasSaidas || []).push({ caixinha: it.nome, mes: mesK, valor: r2(Math.abs(valor)), desc: desc || '' });
    return true;
  }
  function removerSaida(S, it, n) {                                       // n = posição (0..) na lista em ordem de mês
    const s = S.saidasDe(it)[n]; if (!s) return false;
    S.dados.caixinhasSaidas.splice(s.idx, 1); return true;
  }
  // Troca a caixinha com a vizinha (delta -1 sobe, +1 desce); grava a ordem de todas as ativas
  function mover(S, it, delta) {
    const i = S.itens.indexOf(it), alvo = i + delta;
    if (alvo < 0 || alvo >= S.itens.length) return i;
    S.itens.forEach((x, j) => { cadastro(S, x).ordem = j + 1; });
    cadastro(S, it).ordem = alvo + 1; cadastro(S, S.itens[alvo]).ordem = i + 1;
    return alvo;
  }
  // % de um mês (+ os meses "extras" aceitos). Só grava o %: não cria lançamento em Gastos (o aporte é previsão até marcar a transferência)
  function salvarPct(S, it, mesK, pct, extras) {
    const dados = S.dados; dados.caixinhasPct = dados.caixinhasPct || [];
    const grava = (mes) => {
      const r = dados.caixinhasPct.find((x) => eqTxt(x.nome, it.nome) && x.mes === mes);
      if (r) r.pct = pct; else dados.caixinhasPct.push({ nome: it.nome, mes, pct });
    };
    grava(mesK);
    (extras || []).forEach((m) => { const r = dados.caixinhasPct.find((x) => eqTxt(x.nome, it.nome) && x.mes === m); if (r && r.pct !== null && r.pct !== undefined && r.pct !== '') grava(m); });
    return it.nome + ': ' + pctTexto(pct) + ' em ' + rotuloMes(mesK) + ((extras || []).length ? ' e mais ' + extras.length + (extras.length === 1 ? ' mês' : ' meses') : '') + '. Fica como previsto até você marcar a transferência.';
  }
  // 0 não existe, 1 ativa, 2 desativada
  function situacaoNome(dados, nome) { const c = (dados.caixinhas || []).find((x) => chave(x.nome) === chave(nome)); return c ? (c.ativa ? 1 : 2) : 0; }
  function criar(dados, nome, hoje) {                                    // nova caixinha (criada no mês atual) ou reativação de uma desativada
    nome = String(nome || '').trim(); if (!nome) return false;
    dados.caixinhas = dados.caixinhas || [];
    const c = dados.caixinhas.find((x) => chave(x.nome) === chave(nome));
    if (c) { c.ativa = true; c.criada = hoje.slice(0, 7); return true; }
    dados.caixinhas.push({ nome, criada: hoje.slice(0, 7), ativa: true, saldoApp: null, saldoEm: '', meta: null, tipo: '', custoVida: '', obsSaldo: '', metaAte: '', proj: '', ordem: null, taxa: null, delaModo: '', delaValor: null, delaDesde: '', dif: null, emerg: '', icone: '', cor: null });
    return true;
  }
  // Renomeia no cadastro, no histórico de %, nos lançamentos da aba Gastos (aporte vira "Caixinha: <novo>", resgate "Resgate: <novo>") e nas abas dela/saídas/saldo
  function renomear(S, it, novo) {
    novo = String(novo || '').trim(); if (!novo) return false;
    const dados = S.dados, antigo = it.nome;
    cadastro(S, it).nome = novo;
    (dados.caixinhasPct || []).forEach((x) => { if (eqTxt(x.nome, antigo)) x.nome = novo; });
    dados.gastos.forEach((x) => { if (eqTxt(x.forma, 'Reserva') && caixinhaDoTexto(x.desc) === it.chave) x.desc = ((+x.valor || 0) < 0 ? 'Resgate: ' : 'Caixinha: ') + novo; });
    dados.gastos.forEach((x) => { if (x.cx && chave(x.cx) === it.chave) x.cx = novo; });
    [dados.caixinhasDela, dados.caixinhasSaidas, dados.caixinhasTerceiros].forEach((l) => (l || []).forEach((x) => { if (chave(x.caixinha) === it.chave) x.caixinha = novo; }));
    (dados.caixinhasSaldo || []).forEach((x) => { if (chave(x.caixinha) === it.chave) x.caixinha = novo; });
    ((dados.planejados && dados.planejados.itens) || []).forEach((x) => { if (x.caixinha && chave(x.caixinha) === it.chave) x.caixinha = novo; });   // v1.18
    return true;
  }
  // Desativa a partir de mesK: cadastro "Não", % desse mês em diante e os aportes lançados desse mês em diante. manter = { 'aaaa-mm': true } (já feitos, ficam lançados)
  function desativar(S, it, mesK, manter) {
    const dados = S.dados; cadastro(S, it).ativa = false;
    let nConf = 0, nMant = 0, nApag = 0;
    dados.caixinhasPct = (dados.caixinhasPct || []).filter((x) => { if (eqTxt(x.nome, it.nome) && (x.mes || '') >= mesK) { nConf++; return false; } return true; });
    dados.gastos = dados.gastos.filter((x) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(x.data || '') || !eqTxt(x.forma, 'Reserva')) return true;
      if (x.data.slice(0, 7) >= mesK && (+x.valor || 0) > 0 && caixinhaDoTexto(x.desc) === it.chave) {
        if (manter && manter[x.data.slice(0, 7)]) { nMant++; return true; }
        nApag++; return false;
      }
      return true;
    });
    return it.nome + ' desativada: ' + nConf + (nConf === 1 ? ' mês' : ' meses') + ' de % e ' + nApag + (nApag === 1 ? ' lançamento removido' : ' lançamentos removidos') + (nMant > 0 ? ' (' + (nMant === 1 ? '1 já feito, mantido' : nMant + ' já feitos, mantidos') + ')' : '') + '.';
  }
  // Atualizar: os SEUS aportes do mês atual em diante que ainda não foram feitos (sem "transferido em") voltam a % x base com a renda de agora.
  // Só corrige o valor: não cria nem apaga linha, nem mexe em mês com mais de 1 aporte da mesma caixinha. Devolve quantos atualizou.
  function sincronizarAportes(dados, renda, hoje) {
    const S = carregar(dados, renda, hoje);
    const grupos = {};
    dados.gastos.forEach((x, idx) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(x.data || '') || !eqTxt(x.forma, 'Reserva')) return;
      const mesL = x.data.slice(0, 7);
      if (mesL < S.cur || !((+x.valor || 0) > 0) || obsAvulso(x.obs)) return;
      const ch = caixinhaDoTexto(x.desc);
      if (S.idxPorChave[ch] === undefined) return;
      (grupos[ch + '|' + mesL] = grupos[ch + '|' + mesL] || []).push(idx);
    });
    let n = 0;
    Object.keys(grupos).forEach((k) => {
      const col = grupos[k];
      if (col.length !== 1) return;
      const g = dados.gastos[col[0]];
      if (dataTransferida(g.obs)) return;
      const [ch, mesL] = k.split('|'), it = S.itens[S.idxPorChave[ch]];
      const pct = S.pctMes(it, mesL);
      if (pct > 0 && S.salario(mesL) > 0) {
        const v = r2(pct * S.base(mesL));
        if (Math.abs(v - (+g.valor || 0)) > 0.004) { g.valor = v; n++; }
      }
    });
    return n;
  }

  // ---------- gasto pago por caixinha (v0.39: campo próprio "cx" no gasto) ----------
  // O gasto guarda o nome da caixinha que o pagou em g.cx (a linha inteira saiu dela; pagou só uma parte = duas linhas).
  // O saldo da caixinha desconta o gasto no dia dele; o motor monta o "Resgate" sozinho, nada a mais é gravado.
  const okData = (x) => /^\d{4}-\d{2}-\d{2}$/.test(x.data || '');
  const ehConsumo = (forma) => !['investimento', 'reserva', 'assinatura'].includes(norm(forma));
  const podeCx = (g) => !!g && okData(g) && (+g.valor || 0) > 0 && ehConsumo(g.forma);
  const Mo = () => (typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Motor);
  const caixinhaQuePagou = (g) => Mo().caixinhaQuePagou(g);           // uma só regra (engine.js)
  const nomeCadastro = (dados, nome) => { const c = (dados.caixinhas || []).find((x) => chave(x.nome) === chave(nome)); return c ? String(c.nome).trim() : String(nome || '').trim(); };
  // marca antiga "caixinha: <nome>" nas Observações (planilha e app até a v0.38)
  const marcaNaObs = (obs) => {
    const s = String(obs || ''), p = s.toLowerCase().indexOf('caixinha:');
    if (p < 0) return '';
    let b = s.slice(p + 9);
    for (const sep of ['\r', '\n', ';']) { const c = b.indexOf(sep); if (c >= 0) b = b.slice(0, c); }
    return b.trim();
  };
  const semCodigo = (obs, re) => String(obs || '').replace(re, '').replace(/^\s*;\s*/, '').replace(/;\s*$/, '').trim();
  const tirarMarcaObs = (obs) => semCodigo(obs, /(^|;\s*)caixinha:[^;\r\n]*/i);
  const textoCobre = (obs) => { const m = String(obs || '').match(/cobre:\s*([^;\r\n]*)/i); return m ? m[1].trim() : null; };
  const tirarCobre = (obs) => semCodigo(obs, /(^|;\s*)cobre:[^;\r\n]*/i);

  // Separa o gasto: vCx fica com a caixinha (g.cx), o resto vira outra linha sem caixinha. Devolve o valor da caixinha.
  function separar(dados, g, nome, valorCx) {
    const total = +g.valor || 0, vCx = r2(Math.min(Math.abs(+valorCx || 0), total));
    if (!(vCx > 0)) return 0;
    const resto = r2(total - vCx);
    if (resto >= 0.01) { const r = { ...g, valor: resto }; delete r.cx; delete r.uid; dados.gastos.push(r); }
    g.valor = vCx; g.cx = nome;
    return vCx;
  }

  // Migração (roda sozinha ao abrir): marca nas Observações vira o campo; o "Resgate" com "cobre:" que pagava o gasto some
  // (o gasto já desconta); resgate sem gasto da caixinha fica como resgate de verdade. Só na 1ª vez (dados.cxCampo), os resgates
  // sem "cobre:" que cobriam gasto marcado também somem, como a planilha contava. Devolve o resumo, ou null se nada mudou.
  function migrarPagosCx(dados) {
    const g = dados.gastos || [], R = { marcados: 0, resgates: 0, separados: 0, soltos: 0 }, fora = new Set(), usado = new Set(), eraCobre = new Set();
    // 1. marca -> campo
    g.slice().forEach((x) => {
      const m = marcaNaObs(x.obs); if (!m) return;
      if (!podeCx(x)) return;                                       // reembolso etc.: a marca fica nas Observações, como estava
      if (!caixinhaQuePagou(x)) { x.cx = nomeCadastro(dados, m); R.marcados++; }
      x.obs = tirarMarcaObs(x.obs);
    });
    const resgates = g.filter((x) => okData(x) && eqTxt(x.forma, 'Reserva') && (+x.valor || 0) < 0 && caixinhaDoTexto(x.desc));
    const JAN = 31;
    const pagosDe = (ch, d) => g.filter((y) => !fora.has(y) && !usado.has(y) && podeCx(y) && chave(caixinhaQuePagou(y)) === ch && Math.abs(dn(y.data) - d) <= JAN)
      .sort((a, b) => Math.abs(dn(a.data) - d) - Math.abs(dn(b.data) - d));
    // gasto y pagou (parte de) o resgate r: some o que casou; o resto do resgate fica como resgate de verdade
    const casar = (r, y) => {
      const vr = -(+r.valor), vy = +y.valor;
      if (vy > vr + 0.004) { separar(dados, y, y.cx, vr); R.separados++; }
      usado.add(y);
      const sobra = r2(vr - Math.min(vr, +y.valor));
      if (sobra >= 0.01) { r.valor = -sobra; r.obs = tirarCobre(r.obs); R.soltos++; } else { fora.add(r); R.resgates++; }
    };
    // 2. resgates com "cobre:"
    resgates.forEach((r) => {
      const cobre = textoCobre(r.obs); if (cobre === null) return;
      eraCobre.add(r);
      const ch = caixinhaDoTexto(r.desc), d = dn(r.data), vr = -(+r.valor), dc = chave(cobre);
      const l = pagosDe(ch, d);
      let y = l.find((z) => chave(z.desc) === dc && Math.abs(+z.valor - vr) < 0.01) || l.find((z) => chave(z.desc) === dc) || l.find((z) => Math.abs(+z.valor - vr) < 0.01);
      if (!y) {                                                      // gasto sem marca, mas o resgate diz qual é: marca
        y = g.filter((z) => !fora.has(z) && !usado.has(z) && podeCx(z) && !caixinhaQuePagou(z) && chave(z.desc) === dc && Math.abs(dn(z.data) - d) <= JAN)
          .sort((a, b) => Math.abs(dn(a.data) - d) - Math.abs(dn(b.data) - d))[0];
        if (y) { y.cx = nomeCadastro(dados, ch); R.marcados++; }
      }
      if (y) casar(r, y);                                            // sem o gasto ainda: o "cobre:" fica e o resgate conta como resgate;
                                                                     // quando o gasto for marcado (ou voltar), a próxima abertura junta os dois
    });
    // 3. 1ª vez: resgates sem "cobre:" que cobriam gasto marcado (pelo valor; senão, gastos que somam até o valor dele)
    if (!dados.cxCampo) {
      const livres = () => resgates.filter((r) => !fora.has(r) && !eraCobre.has(r));
      // primeiro os pares de valor exato (o resgate do dia da compra), em todos os resgates; só depois a soma de vários gastos.
      // Antes, um resgate maior e mais antigo pegava o gasto do par exato que vinha depois (v0.55: Woking 78,90 de 16/06)
      livres().forEach((r) => {
        const exato = pagosDe(caixinhaDoTexto(r.desc), dn(r.data)).find((z) => Math.abs(+z.valor + (+r.valor)) < 0.01);
        if (exato) casar(r, exato);
      });
      livres().forEach((r) => {
        const ch = caixinhaDoTexto(r.desc), d = dn(r.data), l = pagosDe(ch, d);
        if (!l.length) return;
        let falta = -(+r.valor);
        for (const y of l) { if (+y.valor <= falta + 0.004) { usado.add(y); falta = r2(falta - +y.valor); } if (falta < 0.01) break; }
        if (falta < 0.01) { fora.add(r); R.resgates++; } else if (falta < -(+r.valor) - 0.004) { r.valor = -falta; R.soltos++; }
      });
    }
    const mudou = R.marcados || R.resgates || R.separados || R.soltos || !dados.cxCampo;
    if (fora.size) dados.gastos = g.filter((x) => !fora.has(x));
    dados.cxCampo = 1;
    if (!mudou) return null;
    ordenaGastos(dados);
    return R;
  }

  // Novo gasto "Da caixinha" (tela da caixinha): a parte dela leva o campo, o resto é compra normal
  function gastoDaCaixinha(S, it, f) {      // f = { data, desc, valorTotal, valorCx, forma, precisava, obs }
    const dados = S.dados, total = Math.abs(+f.valorTotal || 0);
    if (!(total > 0) || !f.desc) return false;
    const g = { data: f.data, desc: f.desc, valor: r2(total), precisava: f.precisava || '', forma: f.forma, obs: String(f.obs || '').trim(), idCartao: '' };
    dados.gastos.push(g);
    if (!separar(dados, g, it.nome, f.valorCx)) { dados.gastos.pop(); return false; }
    ordenaGastos(dados); return true;
  }
  // Resgates (sem gasto) dos últimos 6 meses e os gastos sem caixinha do mesmo valor (até 31 dias antes ou depois). Nada muda sem confirmar.
  function sugestoesPagosPorCaixinha(dados, hoje) {
    const M = 6, JAN = 31, limite = somaMes(hoje.slice(0, 7), -M) + '-01', g = dados.gastos;
    const r = [], semPar = [];
    g.forEach((x, i) => {
      if (!okData(x) || !eqTxt(x.forma, 'Reserva') || (+x.valor || 0) >= 0) return;
      const ch = caixinhaDoTexto(x.desc); if (!ch || x.data < limite || x.data > hoje) return;
      const nome = nomeCadastro(dados, ch), falta = -(+x.valor), dR = dn(x.data);
      const cand = [];
      g.forEach((y, k) => { if (podeCx(y) && !caixinhaQuePagou(y) && Math.abs(dn(y.data) - dR) <= JAN && Math.abs((+y.valor || 0) - falta) <= 0.009) cand.push(k); });
      if (cand.length) r.push({ resgate: i, nome, falta, data: x.data, candidatos: cand }); else semPar.push({ resgate: i, nome, falta, data: x.data });
    });
    return { sugestoes: r, semPar };
  }
  // "Sim" numa sugestão: o gasto passa a ser da caixinha e o resgate some (senão o saldo desconta duas vezes)
  function trocarResgatePorGasto(dados, iResgate, iGasto, nome) {
    const r = dados.gastos[iResgate], y = dados.gastos[iGasto];
    if (!r || !podeCx(y) || caixinhaQuePagou(y)) return false;
    y.cx = nomeCadastro(dados, nome);
    const sobra = r2(-(+r.valor) - (+y.valor));
    if (sobra >= 0.01) r.valor = -sobra; else dados.gastos.splice(iResgate, 1);
    return true;
  }
  // Gastos de consumo sem caixinha dos últimos 62 dias (para marcar os que saíram da caixinha)
  function gastosParaMarcar(dados, hoje) {
    const lim = dn(hoje) - 62, h = dn(hoje), l = [];
    (dados.gastos || []).forEach((y, k) => { if (podeCx(y) && !caixinhaQuePagou(y) && dn(y.data) >= lim && dn(y.data) <= h) l.push(k); });
    return l;
  }
  // Marca os gastos escolhidos como pagos (inteiros) pela caixinha
  function marcarPagos(dados, idxs, nome) {
    let n = 0; nome = nomeCadastro(dados, nome);
    idxs.forEach((k) => { const y = dados.gastos[k]; if (podeCx(y) && !caixinhaQuePagou(y)) { y.cx = nome; n++; } });
    return n;
  }
  // Editar gasto: põe ou troca a caixinha (vCx < valor separa o resto como compra normal). Devolve o valor que saiu dela (0 = nada feito).
  function pagarComCaixinha(dados, idx, nome, valorCx) {
    const g = dados.gastos[idx]; if (!podeCx(g) || !nome) return 0;
    const v = separar(dados, g, nomeCadastro(dados, nome), valorCx);
    if (v) ordenaGastos(dados);
    return v;
  }
  function tirarCaixinha(dados, idx) { const g = dados.gastos[idx]; if (!g || !g.cx) return false; delete g.cx; return true; }
  // Gastos pagos com a caixinha (para a lista "Pagos com a caixinha")
  const pagosPor = (dados, nome) => (dados.gastos || []).filter((g) => podeCx(g) && chave(caixinhaQuePagou(g)) === chave(nome));

  const api = { carregar, opcoes, T_RES, T_CONS, T_SALDO, D_NAO, D_IGUAL, D_PCT, D_FIXO, HOR, DIAS_VELHO, CLASSES_CV, rotuloMes, rs, rs2, pctTexto, tempoTexto, delaTexto, delaCodigo, tipoNormal, caixinhaDoTexto, dataTransferida,
    salvarSaldo, conferirSaldo, salvarMeta, salvarTipo, salvarEmergencia, salvarSoMinha, salvarTaxa, salvarDela, salvarCustoVida, salvarVisual, definirOpcao, definirRendimento, definirTaxa, definirAlvo,
    definirVisaoConsumo, definirPeriodoGastos, guardarAvulso, aporteTerceiros, avulsosDe, desfazerAvulso, converterEmTerceiros, entradaIgual, moverSaldo, adiantarMeu, salvarDelaMes, apagarDelaMes, adicionarSaida, removerSaida, mover, salvarPct, situacaoNome, criar, renomear,
    desativar, sincronizarAportes, gastoDaCaixinha, sugestoesPagosPorCaixinha, trocarResgatePorGasto, gastosParaMarcar, marcarPagos, pagarComCaixinha, tirarCaixinha, pagosPor, migrarPagosCx, caixinhaQuePagou, podeCx, somaMes };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Caixinhas = api;
})(typeof window !== 'undefined' ? window : globalThis);
