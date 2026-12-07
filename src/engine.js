// Motor de cálculo — porte do VBA do Gastos.xlsm (ModuloBase, ModuloCascata,
// ModuloPlanoFuturo, ModuloPlanoInvestimento, parte do ModuloCaixinhas).
// Puro: recebe os dados e a data de hoje ("aaaa-mm-dd"), devolve os resultados.
(function (root) {
  'use strict';

  // ---------- utilidades ----------
  const r2 = (x) => {                       // Application.Round(x, 2): meio para longe do zero
    const s = x < 0 ? -1 : 1;
    return s * Math.round(Math.abs(x) * 100 + 1e-9) / 100;
  };
  const mesDe = (iso) => iso.slice(0, 7);
  const somaMes = (k, n) => {
    let a = +k.slice(0, 4), m = +k.slice(5, 7) - 1 + n;
    a += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    return a + '-' + String(m + 1).padStart(2, '0');
  };
  const diasNoMes = (k) => new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7), 0)).getUTCDate();
  const difMeses = (a, b) => (+b.slice(0, 4) * 12 + +b.slice(5, 7)) - (+a.slice(0, 4) * 12 + +a.slice(5, 7));
  const norm = (s) => String(s || '').trim().toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '');
  const chaveTxt = (s) => norm(s).replace(/ {2,}/g, ' ').trim();
  const eq = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();
  const add = (o, k, v) => { o[k] = (o[k] || 0) + v; };
  const val = (o, k) => o[k] || 0;
  const vbVal = (s) => { const m = String(s).trim().match(/^[+-]?\d+(\.\d+)?/); return m ? Number(m[0]) : 0; };

  // ---------- classificação (ModuloCascata) ----------
  function tipoMovimento(forma, valor) {
    forma = String(forma || '').trim() || 'Dinheiro';
    if (eq(forma, 'Investimento')) return valor < 0 ? 'Resgate' : 'Aporte';
    if (eq(forma, 'Reserva')) return valor < 0 ? 'Resgate de caixinha' : 'Caixinha';
    if (eq(forma, 'Assinatura')) return 'Assinatura';
    return 'Consumo';
  }
  const RE_PARC = /\(\s*\d{1,3}\s*\/\s*\d{1,3}\s*\)/;
  const ehParcela = (d) => RE_PARC.test(d || '');
  function caixinhaQuePagou(obs) {
    const s = String(obs || '');
    const p = s.toLowerCase().indexOf('caixinha:');
    if (p < 0) return '';
    let b = s.slice(p + 9);
    for (const sep of ['\r', '\n', ';']) { const c = b.indexOf(sep); if (c >= 0) b = b.slice(0, c); }
    return b.trim();
  }
  function tagPlanejado(obs) {
    const s = String(obs || '');
    const p = s.toLowerCase().indexOf('planejado:');
    if (p < 0) return 0;
    return Math.trunc(vbVal(s.slice(p + 10)));
  }
  function natureza(tipo, parcela, pagoCx, precisava) {
    if (tipo === 'Consumo' && pagoCx) return 'Pago por caixinha';
    if (tipo === 'Aporte' || tipo === 'Resgate') return 'Investir';
    if (tipo === 'Caixinha' || tipo === 'Resgate de caixinha') return 'Caixinhas';
    if (tipo === 'Assinatura') return 'Fixos';
    if (parcela) return 'Fixos';
    const p = norm(precisava);
    if (p === 'sim') return 'Essencial';
    if (p === 'nao') return 'Escolha';
    return 'Pendente';
  }

  // ---------- Base (ModuloBase) ----------
  function montarBase(dados, hoje) {
    const g = (dados.gastos || []).map((x, idx) => {
      const ok = /^\d{4}-\d{2}-\d{2}$/.test(x.data || '') && String(x.desc || '').trim() !== '';
      const forma = String(x.forma || '').trim();
      const tipo = tipoMovimento(forma, x.valor);
      const parcela = ehParcela(x.desc);
      const pagoCx = x.obs ? caixinhaQuePagou(x.obs) !== '' : false;
      const planId = x.obs ? tagPlanejado(x.obs) : 0;
      let status = 0;
      if (planId > 0) status = 2; else if (ok) status = x.data > hoje ? 1 : 0;
      return {
        idx, ok, data: x.data, mes: ok ? mesDe(x.data) : '', desc: x.desc || '', valor: +x.valor || 0,
        precisava: String(x.precisava || '').trim(), forma, obs: x.obs || '', tipo, parcela, pagoCx, planId, status,
        natureza: natureza(tipo, parcela, pagoCx, x.precisava),
      };
    });
    const r = (dados.renda || []).map((x) => ({
      ok: /^\d{4}-\d{2}-\d{2}$/.test(x.data || ''), data: x.data, mes: (x.data || '').slice(0, 7),
      desc: String(x.desc || ''), valor: +x.valor || 0, pct: x.pctInvestir,
    }));
    return { g, r, hoje };
  }
  function consumoRitmo(b, hoje) {
    if (!b.ok || b.tipo !== 'Consumo' || b.parcela || b.pagoCx) return false;
    if (b.status === 2 && b.data <= hoje) return false;
    return true;
  }
  const consumoReal = (b, hoje) => consumoRitmo(b, hoje) && b.status === 0;

  // ---------- Renda e plano de investimento (ModuloPlanoInvestimento) ----------
  const ehSalario = (d) => norm(d).startsWith('salario');
  const temPct = (p) => p !== null && p !== undefined && p !== '' && isFinite(+p);
  const normPct = (p) => { const n = +p; return n > 1 ? n / 100 : n; };

  function criarRenda(base) {
    const linhas = base.r.filter((x) => x.ok && x.desc.trim() !== '');
    const salPorMes = {};
    linhas.forEach((x) => { if (ehSalario(x.desc)) add(salPorMes, x.mes, x.valor); });
    const mesesSal = Object.keys(salPorMes).sort();
    function ultimoSalarioAte(k) {
      let melhor = '';
      for (const m of mesesSal) if (m <= k) melhor = m;
      return melhor ? salPorMes[melhor] : 0;
    }
    function pctSalarioVigente(k) {
      let melhor = '', pct = 0, ok = false;
      linhas.forEach((x) => {
        if (x.mes <= k && x.mes >= melhor && ehSalario(x.desc) && temPct(x.pct)) { melhor = x.mes; pct = normPct(x.pct); ok = true; }
      });
      return { ok, pct };
    }
    function planoInvestimentoMes(k) {
      const v = pctSalarioVigente(k);
      if (!v.ok) return null;
      let plano = 0, receita = 0;
      linhas.forEach((x) => {
        if (x.mes !== k) return;
        receita += x.valor;
        const pct = temPct(x.pct) ? normPct(x.pct) : (ehSalario(x.desc) ? v.pct : 1);
        plano += x.valor * pct;
      });
      if (receita <= 0) return null;
      return { plano, receita };
    }
    function baseCaixinhasMes(k) {
      let extra = 0;
      linhas.forEach((x) => {
        if (x.mes !== k || ehSalario(x.desc)) return;
        const pct = temPct(x.pct) ? normPct(x.pct) : 1;
        if (x.valor > 0 && pct < 1) extra += x.valor * (1 - pct);
      });
      return { base: ultimoSalarioAte(k) + extra, extra };
    }
    // Renda por mês da cascata (gBsROk e descrição preenchida)
    const porMes = {};
    linhas.forEach((x) => add(porMes, x.mes, x.valor));
    return { ultimoSalarioAte, pctSalarioVigente, planoInvestimentoMes, baseCaixinhasMes, porMes, linhas };
  }

  // ---------- Caixinhas: aporte previsto (parte do ModuloCaixinhas) ----------
  function prefixoCaixinha(desc) {
    const d = chaveTxt(desc);
    for (const p of ['resgate da caixinha ', 'resgate caixinha ', 'resgate:', 'caixinha:', 'caixinha ']) {
      if (d.startsWith(p)) return d.slice(p.length).trim();
    }
    return '';
  }
  function tipoCx(s) {
    s = String(s || '').trim().toLowerCase();
    if (s.startsWith('cons')) return 'Consumo';
    if (s.startsWith('sald')) return 'Saldo';
    if (s.startsWith('res') || s.startsWith('meta')) return 'Reserva';
    return '';
  }
  function criarCaixinhas(dados, renda, hoje) {
    const ativas = (dados.caixinhas || []).filter((c) => c.ativa && String(c.nome || '').trim() !== '')
      .map((c) => ({ ...c, chave: chaveTxt(c.nome), tipoN: tipoCx(c.tipo) }));
    const conf = dados.caixinhasPct || [];
    const ehSaldoNome = (nome) => ativas.some((c) => c.tipoN === 'Saldo' && eq(c.nome.trim(), nome));
    function pctDe(nome, k) {
      if (ehSaldoNome(nome)) return 0;
      let origem = '', pct = 0;
      conf.forEach((x) => {
        if (!eq(String(x.nome).trim(), nome) || x.pct === null || x.pct === undefined || x.pct === '') return;
        const mc = x.mes || '';
        if (mc <= k && mc > origem) { origem = mc; pct = +x.pct || 0; }
      });
      return pct;
    }
    const mesHoje = mesDe(hoje);
    // movimentos (forma Reserva) por caixinha
    const mov = {};
    (dados.gastos || []).forEach((x) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(x.data || '') || !eq(String(x.forma || '').trim(), 'Reserva')) return;
      const ch = prefixoCaixinha(x.desc);
      const v = +x.valor || 0;
      if (!ch || v === 0) return;
      (mov[ch] = mov[ch] || []).push({ mes: mesDe(x.data), v, avulso: v > 0 && /avulso/i.test(x.obs || '') });
    });
    const bases = {};
    const baseMes = (k) => (bases[k] = bases[k] || renda.baseCaixinhasMes(k)).base;
    function aportesPrevistos(k) {         // k = meses à frente (0 = mês atual)
      const m = somaMes(mesHoje, k);
      let soma = 0;
      const lista = [];
      ativas.forEach((c) => {
        let tem = false;
        if (c.tipoN !== 'Saldo') (mov[c.chave] || []).forEach((it) => {
          if (difMeses(mesHoje, it.mes) === k && !it.avulso && it.v > 0) tem = true;
        });
        if (!tem && m >= (c.criada || '')) {
          const v = r2(pctDe(c.nome.trim(), m) * baseMes(m));
          if (v > 0) { soma += v; lista.push({ nome: c.nome, valor: v }); }
        }
      });
      return { soma, lista };
    }
    function pctTotal(k) {
      let s = 0;
      ativas.forEach((c) => { if (k >= (c.criada || '')) s += pctDe(c.nome.trim(), k); });
      return s;
    }
    return { ativas, pctDe, aportesPrevistos, pctTotal, baseMes };
  }

  // ---------- Plano futuro (ModuloPlanoFuturo) ----------
  const PLANO_MESES = 12;
  function planoFuturo(base, renda, cx, hoje) {
    const investido = {};
    base.g.forEach((b) => { if (b.ok && (b.tipo === 'Aporte' || b.tipo === 'Resgate')) add(investido, b.mes, b.valor); });
    const res = {};
    for (let k = 0; k <= PLANO_MESES; k++) {
      const ch = somaMes(mesDe(hoje), k);
      const p = renda.planoInvestimentoMes(ch);
      let plano;
      if (p) plano = p.plano;
      else {
        let pct = renda.pctSalarioVigente(ch).pct;
        if (pct < 0.25) pct = 0.25;
        plano = pct * renda.ultimoSalarioAte(ch);
      }
      let v = plano - val(investido, ch);
      if (v < 0.005) v = 0;
      const ap = cx.aportesPrevistos(k);
      res[ch] = { inv: r2(v), cx: r2(ap.soma), cxLista: ap.lista, pct: cx.pctTotal(ch), planoInvestir: plano };
    }
    return res;
  }

  // ---------- Resgates que cobrem gasto pago por caixinha ----------
  function nomeDoResgate(desc) {
    let s = String(desc || '').trim();
    const l = s.toLowerCase();
    if (l.startsWith('resgate:')) s = s.slice(8);
    else if (l.startsWith('resgate caixinha ')) s = s.slice(17);
    else if (l.startsWith('resgate ')) s = s.slice(8);
    return s.trim();
  }
  function neutroCaixinhaPorMes(base) {
    const d = {}, cobre = {}, semCobre = {}, gastosCx = {};
    base.g.forEach((b) => {
      if (!b.ok) return;
      if (b.tipo === 'Resgate de caixinha') {
        const k = b.mes + '|' + nomeDoResgate(b.desc).toLowerCase();
        if (b.obs.toLowerCase().includes('cobre:')) add(cobre, k, Math.abs(b.valor)); else add(semCobre, k, Math.abs(b.valor));
      } else if (b.tipo === 'Consumo' && caixinhaQuePagou(b.obs) !== '' && !ehParcela(b.desc)) {
        add(gastosCx, b.mes + '|' + caixinhaQuePagou(b.obs).toLowerCase(), b.valor);
      }
    });
    Object.keys(cobre).forEach((k) => add(d, k.split('|')[0], cobre[k]));
    Object.keys(semCobre).forEach((k) => {
      let n = val(gastosCx, k) - val(cobre, k);
      if (n > 0) { if (n > semCobre[k]) n = semCobre[k]; add(d, k.split('|')[0], n); }
    });
    return d;
  }

  // ---------- Cascata (DistribuirGastosEmCascata) ----------
  function cascata(dados, hoje) {
    const base = montarBase(dados, hoje);
    const renda = criarRenda(base);
    const cx = criarCaixinhas(dados, renda, hoje);
    const mesHoje = mesDe(hoje);
    const naFaturaAteHoje = (d) => (mesDe(d) === mesHoje ? d <= hoje : true);

    const obrig = {}, fila = {}, resultados = [];
    const cartaoBTG = {}, cartaoNu = {}, assinatura = {};
    let somaEntrada = 0, nEntrada = 0;
    const linha = (mes, desc, valor, prec, forma, data, origem) => resultados.push({ mes, desc, valor, prec, forma, data, origem });

    base.g.forEach((b) => {
      if (!b.ok) return;
      somaEntrada += b.valor; nEntrada++;
      let forma = b.forma || 'Dinheiro';
      const ehNu = forma.toLowerCase().includes('nubank');
      if (forma.slice(0, 6).toLowerCase() === 'cartão') forma = 'Cartão';
      const ch = b.mes;
      if (forma === 'Cartão' && (naFaturaAteHoje(b.data) || ehParcela(b.desc))) add(ehNu ? cartaoNu : cartaoBTG, ch, b.valor);
      const tipo = tipoMovimento(forma, b.valor);
      if (tipo !== 'Consumo') {
        add(obrig, ch, b.valor);
        linha(ch, b.desc, b.valor, b.precisava, forma, b.data, b.idx);
        if (tipo === 'Assinatura' && naFaturaAteHoje(b.data)) add(assinatura, ch, b.valor);
      } else if (b.pagoCx && !b.parcela) {
        linha(ch, b.desc, b.valor, b.precisava, forma, b.data, b.idx);
      } else {
        const g = { data: b.data, valor: b.valor, prec: b.precisava, origem: b.idx, transbordo: false };
        if (forma === 'Dinheiro' || eq(forma, 'PIX') || forma === 'Cartão') { g.desc = b.desc; g.forma = eq(forma, 'PIX') ? 'PIX' : forma; }
        else { g.desc = b.desc + ' (forma de pagamento não reconhecida: ' + forma + ')'; g.forma = 'Dinheiro'; }
        (fila[ch] = fila[ch] || []).push(g);
      }
    });

    const plano = planoFuturo(base, renda, cx, hoje);
    for (let k = 0; k <= PLANO_MESES; k++) {
      const ch = somaMes(mesHoje, k);
      add(obrig, ch, plano[ch].inv + plano[ch].cx);
    }

    const prio = (g) => (g.valor < 0 ? 0 : g.forma === 'Cartão' ? 2 : 1);
    Object.keys(fila).forEach((k) => {
      fila[k] = fila[k].map((g, i) => [g, i]).sort((a, b) => prio(a[0]) - prio(b[0]) || (a[0].data < b[0].data ? -1 : a[0].data > b[0].data ? 1 : 0) || a[1] - b[1]).map((x) => x[0]);
    });
    const inserirNoTopo = (ch, item) => {
      const f = (fila[ch] = fila[ch] || []);
      let pos = f.length;
      for (let i = 0; i < f.length; i++) if (prio(f[i]) >= prio(item)) { pos = i; break; }
      f.splice(pos, 0, item);
    };

    const neutro = neutroCaixinhaPorMes(base);
    const ajuste = (dados.entradas && dados.entradas.ajuste) || {};
    const pago = (dados.entradas && dados.entradas.pago) || {};
    const ganho = {};
    (dados.ganhos || []).forEach((x) => { if (/^\d{4}-\d{2}/.test(x.data || '')) add(ganho, mesDe(x.data), +x.valor || 0); });

    const todas = [...Object.keys(renda.porMes), ...Object.keys(obrig), ...Object.keys(fila)].sort();
    let mes = todas.length ? todas[0] : mesHoje;
    const ultimo = todas.length ? todas[todas.length - 1] : mesHoje;
    const rendaMesDe = (k) => {
      if (k in renda.porMes) return renda.porMes[k];
      const s = renda.ultimoSalarioAte(k);
      if (s > 0) return s;
      let melhor = '';
      Object.keys(renda.porMes).forEach((c) => { if (c < k && c > melhor) melhor = c; });
      return melhor ? renda.porMes[melhor] : 0;
    };

    const gastoMes = {}, rendaFinal = {}, saldoCarregado = {}, transbordo = {}, dispInicialMes = {};
    let saldoExtra = 0, seg = 0;
    while (mes <= ultimo || (fila[mes] && fila[mes].length > 0)) {
      if (++seg > 240) break;
      const rendaMes = rendaMesDe(mes);
      const obrigMes = val(obrig, mes);
      if (mes in ajuste) saldoExtra += ajuste[mes];
      if (mes in ganho) saldoExtra += ganho[mes];
      const dispIni = rendaMes - obrigMes + saldoExtra - val(neutro, mes);
      let disp = dispIni;
      saldoExtra = 0;
      const f = fila[mes] || [];
      for (let i = 0; i < f.length; i++) {
        const g = f[i];
        if (g.valor < 0) {
          linha(mes, g.desc, g.valor, g.prec, g.forma, g.data, g.origem); disp -= g.valor;
        } else if (g.valor <= disp && disp > 0) {
          linha(mes, g.desc, g.valor, g.prec, g.forma, g.data, g.origem); disp -= g.valor;
          if (g.transbordo) add(transbordo, mes, g.valor);
        } else if (g.forma === 'Cartão' && disp > 0) {
          const parte = disp, resto = g.valor - disp;
          linha(mes, g.desc + ' (parte)', parte, g.prec, g.forma, g.data, g.origem);
          disp = 0;
          if (g.transbordo) add(transbordo, mes, parte);
          inserirNoTopo(somaMes(mes, 1), { ...g, desc: g.desc + ' (transbordo)', valor: resto, transbordo: true });
        } else if (g.forma === 'Cartão') {
          inserirNoTopo(somaMes(mes, 1), { ...g, desc: g.desc + ' (transbordo)', transbordo: true });
        } else {
          linha(mes, g.desc, g.valor, g.prec, g.forma, g.data, g.origem); disp -= g.valor;
        }
      }
      gastoMes[mes] = dispIni - disp;
      dispInicialMes[mes] = dispIni;
      rendaFinal[mes] = rendaMes;
      saldoCarregado[mes] = dispIni - rendaMes + obrigMes + val(neutro, mes);
      if (mes > mesHoje) saldoExtra = 0; else if (disp > 0) saldoExtra = disp; else saldoExtra = 0;
      mes = somaMes(mes, 1);
    }

    // integridade
    const avisos = [];
    const somaSaida = resultados.reduce((s, x) => s + x.valor, 0);
    if (seg > 240) avisos.push('Simulação parada na trava de 240 meses.');
    if (Math.abs(somaSaida - somaEntrada) > 0.01) avisos.push('Total não bateu: entrou ' + somaEntrada.toFixed(2) + ', saiu ' + somaSaida.toFixed(2));
    const vistos = new Set(resultados.map((x) => x.origem));
    if (vistos.size !== nEntrada) avisos.push((nEntrada - vistos.size) + ' lançamento(s) sem resultado na distribuição.');

    // Distribuição (natureza e tipo)
    const distribuicao = resultados.map((x) => {
      const b = base.g[x.origem];
      const tipo = tipoMovimento(x.forma, x.valor);
      return { ...x, tipo, orcamento: natureza(tipo, ehParcela(b.desc), caixinhaQuePagou(b.obs) !== '' && tipo === 'Consumo', x.prec) };
    });

    // Painel mensal
    const parcMes = {};
    base.g.forEach((b) => { if (b.ok && b.parcela && b.tipo === 'Consumo') add(parcMes, b.mes, b.valor); });
    const painel = Object.keys(gastoMes).sort().map((k) => {
      const rd = val(rendaFinal, k), ob = val(obrig, k), st = val(saldoCarregado, k);
      const aj = val(ajuste, k), gs = val(gastoMes, k), gn = val(ganho, k);
      const disp = rd - ob + st - val(neutro, k);
      const linhaP = {
        mes: k, renda: r2(rd), separado: r2(ob), saldoAnterior: r2(st - aj - gn), ajuste: k in ajuste ? aj : null,
        disponivel: r2(disp), consumo: r2(gs), arrasto: r2(val(transbordo, k)), sobra: r2(disp - gs),
        assinaturas: r2(val(assinatura, k)), cartaoBTG: r2(val(cartaoBTG, k)), cartaoNubank: r2(val(cartaoNu, k)),
        pago: k in pago ? pago[k] : null, ganhos: gn,
        paraConsumo: r2(disp - val(transbordo, k) - val(parcMes, k)),
      };
      linhaP.faturaEsperada = r2(linhaP.assinaturas + linhaP.cartaoBTG + linhaP.cartaoNubank - (linhaP.pago || 0));
      return linhaP;
    });

    return {
      hoje, base, renda, cx, plano, distribuicao, painel, avisos,
      mapas: { obrig, transbordo, saldoCarregado, neutro, parcMes, gastoMes, rendaMesDe, dispInicialMes },
    };
  }

  // ---------- Sobra planejada (Processamento) ----------
  function percentualDoMes(dados, k, linha, padrao) {
    let melhor = '', v = padrao;
    (dados.percentuais || []).forEach((p) => { if (p.linha === linha && p.mes <= k && p.mes > melhor) { melhor = p.mes; v = +p.pct; } });
    return v;
  }
  function sobraPlanejadaRs(dados, res, k) {
    let pc = percentualDoMes(dados, k, 'Sobra planejada', 0);
    if (pc < 0) pc = 0;
    if (pc <= 0) return 0;
    let baseO = res.renda.baseCaixinhasMes(k).base;
    if (baseO <= 0) {
      const lp = res.painel.find((x) => x.mes === k);
      baseO = (lp && lp.renda) || res.renda.ultimoSalarioAte(k);
    }
    return pc / 100 * baseO;
  }

  // ---------- Ritmo (EscreverBurndown, sem a Projeção e o modelo) ----------
  function marcosDoMes(sust, sobra, meta) {
    const v = [], t = [];
    if (sobra > 0.5) {
      if (sobra > sust) sobra = sust;
      if (sust - sobra < meta - 0.5) { v.push(sust - sobra); t.push('P'); }
    }
    if (sust < meta - 0.5) {
      if (v.length === 0 || sust > v[v.length - 1] + 0.5) { v.push(sust); t.push('S'); }
      v.push(meta); t.push('M');
    } else if (v.length > 0) { v.push(meta); t.push('S'); } else { v.push(meta); t.push('M'); }
    return { v, t };
  }
  function faseProjNoDia(evs, chave, d) {
    let melhor = -1, f = 0;
    String(evs || '').split(';').forEach((p) => {
      const c = p.split('|');
      if (c.length >= 3 && c[0] === chave && vbVal(c[1]) <= d && vbVal(c[1]) >= melhor) { melhor = vbVal(c[1]); f = Math.trunc(vbVal(c[2])); }
    });
    return f;
  }
  function tirarEventosDoDia(evs, chave, d) {
    return String(evs || '').split(';').filter((p) => {
      const c = p.split('|');
      return p && c.length >= 3 && !(c[0] === chave && Math.trunc(vbVal(c[1])) === d);
    }).map((p) => ';' + p).join('');
  }
  function faseDoMes(chave, n, diaFim, real, mV, evs) {
    const nm = mV.length, fase = new Array(n + 1), linha = new Array(n + 1);
    let faseRealHoje = 0;
    diaFim = Math.min(Math.max(diaFim, 1), n);
    for (let d = 1; d <= n; d++) {
      if (d <= diaFim) {
        let fr = 0;
        for (let k = 0; k <= nm - 2; k++) if (real[d] > mV[k] + 0.005) fr = k + 1;
        const fP = faseProjNoDia(evs, chave, d);
        fase[d] = Math.min(fP > fr ? fP : fr, nm - 1);
        if (d === diaFim) faseRealHoje = fr;
      } else fase[d] = fase[diaFim];
    }
    let ds = 0, vs = 0, fS = fase[1];
    const segs = [{ dia: 0, valor: 0, fase: fS }];
    for (let d = 1; d <= n; d++) {
      if (d >= 2 && d <= diaFim && d <= n - 2 && fase[d] !== fS) {
        ds = d - 1; vs = real[d - 1]; fS = fase[d]; segs.push({ dia: ds, valor: vs, fase: fS });
      }
      linha[d] = r2(vs + (mV[fS] - vs) * (d - ds) / (n - ds));
    }
    return { linha, segs, faseFim: fase[n], faseRealHoje, fase };
  }

  function ritmo(dados, res) {
    const hoje = res.hoje, mesHoje = mesDe(hoje), diaHoje = +hoje.slice(8, 10);
    const M = res.mapas;
    const varRitmo = {}, parcelas = {};
    let mesMin = '';
    res.base.g.forEach((b) => {
      if (!b.ok || b.tipo !== 'Consumo') return;
      if (b.parcela) add(parcelas, b.mes, b.valor);
      else if (consumoRitmo(b, hoje)) add(varRitmo, b.data, b.valor);
      if (!mesMin || b.mes < mesMin) mesMin = b.mes;
    });
    if (!mesMin) return { meses: {} };
    const evsBase = tirarEventosDoDia(dados.faseProj || '', mesHoje, diaHoje);
    const meses = {};
    for (let mes = mesMin; mes <= mesHoje; mes = somaMes(mes, 1)) {
      const n = diasNoMes(mes);
      const rendaM = M.rendaMesDe(mes);
      let disp = rendaM - val(M.obrig, mes) - val(M.transbordo, mes) + val(M.saldoCarregado, mes) - val(parcelas, mes) - val(M.neutro, mes);
      let sobraPlan = sobraPlanejadaRs(dados, res, mes);
      if (disp < 0) disp = 0;
      let sust = rendaM - val(M.obrig, mes) - val(parcelas, mes) - val(M.neutro, mes);
      if (sust < 0) sust = 0;
      const mk = marcosDoMes(sust, sobraPlan, disp);
      const real = [0];
      let ac = 0;
      for (let d = 1; d <= n; d++) { ac += val(varRitmo, mes + '-' + String(d).padStart(2, '0')); real[d] = ac; }
      const corrente = mes === mesHoje;
      const f = faseDoMes(mes, n, corrente ? diaHoje : n, real, mk.v, evsBase);
      meses[mes] = {
        mes, dias: n, meta: disp, sustentavel: sust, sobraPlanejada: Math.min(sobraPlan, sust),
        marcos: mk.v, tipos: mk.t, real, linhaFase: f.linha, faseFim: f.faseFim, segs: f.segs,
        refDiaria: disp / n, corrente,
      };
    }
    // cartão Ritmo do mês atual
    const c = meses[mesHoje];
    let cartao = null;
    if (c) {
      const dispC = M.rendaMesDe(mesHoje) - val(M.obrig, mesHoje) - val(M.transbordo, mesHoje) + val(M.saldoCarregado, mesHoje) - val(parcelas, mesHoje) - val(M.neutro, mesHoje);
      const gasto = c.real[diaHoje];
      const diasRest = Math.max(1, c.dias - diaHoje + 1);
      const ritmoMeta = (dispC - gasto) / diasRest;
      const ritmoFase = (c.marcos[c.faseFim] - gasto) / diasRest;
      const folga = c.linhaFase[diaHoje] - gasto;
      cartao = {
        gasto, dispMeta: dispC, diasRestantes: diasRest, ritmoMeta, ritmoFase, folga,
        estourou: ritmoMeta < 0 ? gasto - dispC : 0, arrasto: val(M.transbordo, mesHoje),
        marcoFase: c.marcos[c.faseFim], tipoFase: c.tipos[c.faseFim], fase: c.faseFim, nFases: c.marcos.length,
        sustAnterior: c.faseFim > 0 ? c.marcos[c.faseFim - 1] : null,
      };
    }
    return { meses, cartao, varRitmo };
  }

  // ---------- Resumo do mês para os cartões ----------
  function resumoMes(dados, res, mes) {
    const hoje = res.hoje;
    const lp = res.painel.find((x) => x.mes === mes) || {};
    let cReal = 0, cAgendado = 0, cPrevisto = 0, investido = 0, caixinhas = 0, assin = 0, parcelasM = 0, pagoCx = 0;
    const porNat = {};
    res.base.g.forEach((b) => {
      if (!b.ok || b.mes !== mes) return;
      if (b.tipo === 'Aporte' || b.tipo === 'Resgate') investido += b.valor;
      if (b.tipo === 'Caixinha' || b.tipo === 'Resgate de caixinha') caixinhas += b.valor;
      if (b.tipo === 'Assinatura') assin += b.valor;
      if (b.tipo === 'Consumo' && b.parcela) parcelasM += b.valor;
      if (b.tipo === 'Consumo' && b.pagoCx && !b.parcela) pagoCx += b.valor;
      if (consumoReal(b, hoje)) cReal += b.valor;
      else if (consumoRitmo(b, hoje)) { if (b.status === 1) cAgendado += b.valor; else cPrevisto += b.valor; }
      add(porNat, b.natureza, b.valor);
    });
    const rendaMes = res.renda.porMes[mes] || 0;
    const p = res.plano[mes];
    return {
      mes, painel: lp, rendaMes, investido, investidoPrevisto: p ? p.inv : 0, caixinhas, caixinhasPrevistas: p ? p.cx : 0,
      assinaturas: assin, parcelas: parcelasM, pagoPorCaixinha: pagoCx,
      consumoReal: cReal, consumoAgendado: cAgendado, consumoPrevisto: cPrevisto, porNatureza: porNat,
      taxaInvestimento: rendaMes > 0 ? investido / rendaMes : null,
    };
  }

  // ---------- Orçamento do mês (linhas da tabela do Consolidado) ----------
  const LINHAS_ORC = ['Investir', 'Caixinhas', 'Fixos', 'Essencial', 'Escolha'];
  function orcamento(dados, res, mes) {
    const soma = {};
    res.distribuicao.forEach((x) => { if (x.mes === mes) add(soma, x.orcamento, x.valor); });
    const congelado = (dados.planoCongelado || []).filter((p) => p.mes === mes);
    const rendaPainel = (res.painel.find((x) => x.mes === mes) || {}).renda || 0;
    const linhas = LINHAS_ORC.map((l) => {
      let gastei = val(soma, l);
      if (l === 'Caixinhas') gastei += val(soma, 'Pago por caixinha');
      const p = congelado.find((c) => c.linha === l);
      return { linha: l, pct: p ? p.pct : null, plano: p ? p.rs : null, gastei, pctRenda: rendaPainel > 0 ? gastei / rendaPainel : null };
    });
    const sobraP = congelado.find((c) => c.linha === 'Sobra planejada');
    const pendente = val(soma, 'Pendente');
    const total = linhas.reduce((s, x) => s + x.gastei, 0) + pendente;
    const totalPlano = congelado.length ? linhas.reduce((s, x) => s + (x.plano || 0), 0) : null;
    return { mes, linhas, pendente, total, totalPlano, sobraPlanejada: sobraP ? sobraP.rs : null, pagoPorCaixinha: val(soma, 'Pago por caixinha'), congelado: congelado.length > 0, rendaPainel };
  }

  // ---------- "Na conta" (ModuloIndicadores.SaldoContaEstimado) ----------
  function dataTransferida(obs) {
    const p = String(obs || '').toLowerCase().indexOf('transferido em ');
    if (p < 0) return '';
    const m = String(obs).slice(p + 15, p + 25).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
    if (!m) return '';
    let a = +m[3]; if (a < 100) a += 2000;
    return a + '-' + String(+m[2]).padStart(2, '0') + '-' + String(+m[1]).padStart(2, '0');
  }
  function guardadoSaldo(dados, hoje) {
    let total = 0; const nomes = [];
    (dados.caixinhas || []).forEach((c) => {
      if (!c.ativa || tipoCx(c.tipo) !== 'Saldo') return;
      const ch = chaveTxt(c.nome);
      const temApp = typeof c.saldoApp === 'number' && /^\d{4}-\d{2}-\d{2}$/.test(c.saldoEm || '');
      let s = temApp ? c.saldoApp : 0; const d0 = temApp ? c.saldoEm : '';
      const movs = [];
      (dados.gastos || []).forEach((x) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(x.data || '') || !eq(String(x.forma || '').trim(), 'Reserva')) return;
        if (prefixoCaixinha(x.desc) !== ch || !(+x.valor)) return;
        movs.push({ data: dataTransferida(x.obs) || x.data, v: +x.valor });
      });
      (dados.caixinhasSaldo || []).forEach((x) => { if (chaveTxt(x.caixinha) === ch && +x.valor) movs.push({ data: x.data, v: +x.valor }); });
      movs.forEach((m) => { if (m.data > d0 && m.data <= hoje) s += m.v; });
      total += s; nomes.push(c.nome);
    });
    return { total, nomes };
  }
  function naConta(dados, res) {
    const hoje = res.hoje, mes = mesDe(hoje);
    const lp = res.painel.find((x) => x.mes === mes);
    if (!lp) return null;
    let consumoLanc = 0, futuro = 0, assin = 0, rendaF = 0, ganhosF = 0;
    res.base.g.forEach((b) => {
      if (!b.ok || b.mes !== mes) return;
      if (b.tipo === 'Consumo' && !(b.pagoCx && !b.parcela)) consumoLanc += b.valor;
      if (b.data > hoje && !b.parcela && (b.forma === 'PIX' || b.forma === 'Dinheiro' || b.forma.slice(0, 6) === 'Cartão')) futuro += b.valor;
      if (b.forma === 'Assinatura' && b.data > hoje) assin += b.valor;
    });
    res.base.r.forEach((x) => { if (x.ok && x.mes === mes && x.data > hoje && x.valor > 0) rendaF += x.valor; });
    (dados.ganhos || []).forEach((x) => { if ((x.data || '').slice(0, 7) === mes && x.data > hoje) ganhosF += +x.valor || 0; });
    let transb = consumoLanc + lp.arrasto - lp.consumo;
    if (transb < 0.5) transb = 0;
    let devo = 0;
    (dados.acertos || []).forEach((a) => {
      if (a.tipo === 'Eu devo' && a.situacao === 'Aberto') { const f = r2(a.valor - a.acertado); if (f > 0.004) devo += f; }
    });
    const plano = res.plano[mes] || { inv: 0, cx: 0 };
    const g = guardadoSaldo(dados, hoje);
    const fatura = lp.faturaEsperada;
    const partes = [
      ['Saldo (fora da conta)', -g.total], ['PIX/compras futuras', futuro], ['assinaturas a cobrar', assin],
      [fatura < 0 ? 'fatura paga adiantada' : 'fatura até hoje', fatura], ['investir não aportado', plano.inv],
      ['caixinhas não aportadas', plano.cx], ['você deve', devo], ['renda a entrar', -rendaF],
      ['outras entradas', -ganhosF], ['foi p/ o próximo mês', -transb],
    ];
    const conta = lp.sobra + partes.reduce((s, p) => s + p[1], 0);
    return { livre: lp.sobra, guardado: g.total, nomesSaldo: g.nomes, conta, aSair: conta - (lp.sobra - g.total), partes };
  }

  // ---------- Taxa de investimento (ModuloIndicadores.SomarPorMes) ----------
  function taxaInvestimento(res, mes) {
    const inv = {}, ren = {};
    res.base.g.forEach((b) => { if (b.ok && (b.tipo === 'Aporte' || b.tipo === 'Resgate')) add(inv, b.mes, b.valor); });
    res.base.r.forEach((x) => { if (x.ok) add(ren, x.mes, x.valor); });
    const mesHoje = mesDe(res.hoje);
    let si = 0, sr = 0, n = 0;
    for (let k = 0; k <= 11; k++) {
      const ch = somaMes(mes, -k);
      if (ch < mesHoje && val(ren, ch) > 0) { si += val(inv, ch); sr += val(ren, ch); n++; }
    }
    return { mes: val(ren, mes) > 0 ? val(inv, mes) / val(ren, mes) : null, media: sr > 0 ? si / sr : null, meses: n, investido: val(inv, mes), renda: val(ren, mes) };
  }

  function calcular(dados, hoje) {
    const res = cascata(dados, hoje);
    res.ritmo = ritmo(dados, res);
    res.resumoMes = (mes) => resumoMes(dados, res, mes);
    res.orcamento = (mes) => orcamento(dados, res, mes);
    res.naConta = () => naConta(dados, res);
    res.taxa = (mes) => taxaInvestimento(res, mes);
    return res;
  }

  const api = { calcular, cascata, tipoMovimento, ehParcela, natureza, caixinhaQuePagou, tagPlanejado, somaMes, diasNoMes, r2, mesDe };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Motor = api;
})(typeof window !== 'undefined' ? window : globalThis);
