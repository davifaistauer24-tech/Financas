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
  // Caixinha que pagou o gasto: campo próprio "cx" (v0.39). A marca "caixinha:" nas Observações é de antes e vira campo na migração.
  const caixinhaQuePagou = (g) => (g && typeof g === 'object' ? String(g.cx || '').trim() : '');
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
    const gastos = dados.gastos || [];
    const linhaBase = (x, idx) => {
      const ok = /^\d{4}-\d{2}-\d{2}$/.test(x.data || '') && String(x.desc || '').trim() !== '';
      const forma = String(x.forma || '').trim();
      const tipo = tipoMovimento(forma, x.valor);
      const parcela = ehParcela(x.desc);
      const cx = tipo === 'Consumo' ? caixinhaQuePagou(x) : '';
      const pagoCx = cx !== '';
      const planId = x.obs ? tagPlanejado(x.obs) : 0;
      let status = 0;
      if (planId > 0) status = 2; else if (ok) status = x.data > hoje ? 1 : 0;
      return {
        idx, ok, data: x.data, mes: ok ? mesDe(x.data) : '', desc: x.desc || '', valor: +x.valor || 0,
        precisava: String(x.precisava || '').trim(), forma, obs: x.obs || '', tipo, parcela, pagoCx, cx, planId, status,
        natureza: natureza(tipo, parcela, pagoCx, x.precisava),
      };
    };
    const g = gastos.map(linhaBase);
    // Gasto pago com caixinha: o dinheiro sai da caixinha no dia do gasto. Vira uma linha "Resgate: <caixinha>" só nas contas
    // (não é gravada; idx depois das linhas reais, "de" = linha do gasto), para o fluxo das caixinhas ficar igual ao de antes.
    g.slice().forEach((b) => {
      if (!b.ok || !b.pagoCx || !(b.valor > 0)) return;
      const v = linhaBase({ data: b.data, desc: 'Resgate: ' + b.cx, valor: -b.valor, precisava: '—', forma: 'Reserva', obs: '' }, g.length);
      v.virtual = true; v.de = b.idx; g.push(v);
    });
    const r = (dados.renda || []).map((x) => ({
      ok: /^\d{4}-\d{2}-\d{2}$/.test(x.data || ''), data: x.data, mes: (x.data || '').slice(0, 7),
      desc: String(x.desc || ''), valor: +x.valor || 0, pct: x.pctInvestir, tipo: tipoDaRenda(x),
    }));
    return { g, r, hoje, rendaPct: dados.rendaPct };
  }
  function consumoRitmo(b, hoje) {
    if (!b.ok || b.tipo !== 'Consumo' || b.parcela || b.pagoCx) return false;
    if (b.status === 2 && b.data <= hoje) return false;
    return true;
  }
  const consumoReal = (b, hoje) => consumoRitmo(b, hoje) && b.status === 0;

  // ---------- Renda e plano de investimento (ModuloPlanoInvestimento) ----------
  // v1.18 · data que o app aceita gravar: o formato e um ano possível. No computador, digitar "16/12/26" no campo de data grava o
  // ano 0026, e um gasto assim tirava o Por dia, o Livre e o Ritmo do Hoje
  const dataValida = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && s >= '2000-01-01' && s <= '2100-12-31';
  // v1.20 · o tipo de cada renda: vale o tipo escolhido no formulário e, sem ele, a descrição. Antes só a descrição contava: um
  // Salário com outro nome virava extra e ia 100% para investir. O 13º nunca entra no salário do mês (dobraria a base dos meses seguintes).
  const EH_13 = /(^|[^\d])13\s*([ºo°]|sal)|d[eé]cimo[\s-]*terceiro/i;
  function tipoDaRenda(r) {
    const d = String((r && r.desc) || ''), t = r && r.tipo;
    if (t === '13º' || EH_13.test(d)) return '13º';
    if (t === 'Salário' || t === 'Extra') return t;
    return norm(d).startsWith('salario') ? 'Salário' : 'Extra';
  }
  // v1.20 · % para investir de cada tipo de renda, escolhido no app: dados.rendaPct = { 'Salário': { 'aaaa-mm': 0.25 }, ... }. Vale do
  // mês gravado em diante, para a renda sem % próprio. Sem nada gravado: salário repete o % do último salário (ou 25%), o resto 100%.
  const PCT_PADRAO = { 'Salário': 0.25, '13º': 1, 'Extra': 1 };
  function pctGravado(rendaPct, tipo, mes) {
    const L = (rendaPct && rendaPct[tipo]) || {}; let m = '';
    Object.keys(L).forEach((k) => { if (k <= mes && k > m && temPct(L[k])) m = k; });
    return m ? Math.min(1, Math.max(0, +L[m])) : null;
  }
  const temPct = (p) => p !== null && p !== undefined && p !== '' && isFinite(+p);
  const normPct = (p) => { const n = +p; return n > 1 ? n / 100 : n; };

  function criarRenda(base) {
    const linhas = base.r.filter((x) => x.ok && x.desc.trim() !== '');
    const salPorMes = {};
    const ehSal = (x) => x.tipo === 'Salário';
    linhas.forEach((x) => { if (ehSal(x)) add(salPorMes, x.mes, x.valor); });
    const mesesSal = Object.keys(salPorMes).sort();
    function ultimoSalarioAte(k) {
      let melhor = '';
      for (const m of mesesSal) if (m <= k) melhor = m;
      return melhor ? salPorMes[melhor] : 0;
    }
    function pctSalarioVigente(k) {
      let melhor = '', pct = PCT_PADRAO['Salário'];   // sem % em lugar nenhum: 25%
      linhas.forEach((x) => {
        if (x.mes <= k && x.mes >= melhor && ehSal(x) && temPct(x.pct)) { melhor = x.mes; pct = normPct(x.pct); }
      });
      const g = pctGravado(base.rendaPct, 'Salário', k);
      if (g !== null && melhor !== k) return { ok: true, pct: g, gravado: true };
      return { ok: true, pct, padrao: !melhor };
    }
    // % de uma linha: o dela; vazio = o do tipo
    function pctDoTipo(tipo, k) {
      const g = pctGravado(base.rendaPct, tipo, k); if (g !== null) return g;
      return tipo === 'Salário' ? pctSalarioVigente(k).pct : PCT_PADRAO[tipo];
    }
    const pctDaLinha = (x) => (temPct(x.pct) ? normPct(x.pct) : pctDoTipo(x.tipo, x.mes));
    // mês sem renda lançada: 25% no mínimo, como na planilha, a não ser que a pessoa tenha escolhido o % do salário no app
    function pctPlano(k) { const v = pctSalarioVigente(k); return v.gravado ? v.pct : Math.max(0.25, v.pct); }
    function planoInvestimentoMes(k) {
      let plano = 0, receita = 0, padrao = true;
      linhas.forEach((x) => {
        if (x.mes !== k) return;
        receita += x.valor;
        plano += x.valor * pctDaLinha(x);
        if (temPct(x.pct) || pctGravado(base.rendaPct, x.tipo, k) !== null || (ehSal(x) && !pctSalarioVigente(k).padrao)) padrao = false;
      });
      if (receita <= 0) return null;
      return { plano, receita, padrao };   // padrao = nenhuma renda do mês tem % escolhido
    }
    function baseCaixinhasMes(k) {
      let extra = 0;
      linhas.forEach((x) => {
        if (x.mes !== k || ehSal(x)) return;
        const pct = pctDaLinha(x);
        if (x.valor > 0 && pct < 1) extra += x.valor * (1 - pct);
      });
      return { base: ultimoSalarioAte(k) + extra, extra };
    }
    // Renda por mês da cascata (gBsROk e descrição preenchida)
    const porMes = {};
    linhas.forEach((x) => add(porMes, x.mes, x.valor));
    return { ultimoSalarioAte, pctSalarioVigente, pctDoTipo, pctPlano, planoInvestimentoMes, baseCaixinhasMes, porMes, linhas };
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
        plano = renda.pctPlano(ch) * renda.ultimoSalarioAte(ch);
      }
      let v = plano - val(investido, ch);
      if (v < 0.005) v = 0;
      const ap = cx.aportesPrevistos(k);
      res[ch] = { inv: r2(v), cx: r2(ap.soma), cxLista: ap.lista, pct: cx.pctTotal(ch), planoInvestir: plano };
    }
    return res;
  }

  // Dinheiro que saiu da caixinha para pagar gasto: entra como resgate e não é renda do mês (anula o resgate na cascata)
  function neutroCaixinhaPorMes(base) {
    const d = {};
    base.g.forEach((b) => { if (b.ok && b.virtual) add(d, b.mes, Math.abs(b.valor)); });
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
    const cartaoBTG = {}, cartaoNu = {}, assinatura = {}, cartaoPor = {};   // cartaoPor[nome do cartão][mês]: a coluna de cada cartão configurado (item 36)
    let somaEntrada = 0, nEntrada = 0;
    const linha = (mes, desc, valor, prec, forma, data, origem) => resultados.push({ mes, desc, valor, prec, forma, data, origem });

    base.g.forEach((b) => {
      if (!b.ok) return;
      somaEntrada += b.valor; nEntrada++;
      let forma = b.forma || 'Dinheiro';
      const ehNu = forma.toLowerCase().includes('nubank');
      if (forma.slice(0, 6).toLowerCase() === 'cartão') forma = 'Cartão';
      const ch = b.mes;
      if (forma === 'Cartão' && (naFaturaAteHoje(b.data) || ehParcela(b.desc))) {
        add(ehNu ? cartaoNu : cartaoBTG, ch, b.valor);
        const nomeC = String(b.forma).slice(7).trim() || '?';
        add(cartaoPor[nomeC] = cartaoPor[nomeC] || {}, ch, b.valor);
      }
      const tipo = tipoMovimento(forma, b.valor);
      if (tipo !== 'Consumo') {
        add(obrig, ch, b.valor);
        linha(ch, b.desc, b.valor, b.precisava, forma, b.data, b.idx);
        if (tipo === 'Assinatura' && naFaturaAteHoje(b.data)) add(assinatura, ch, b.valor);
      } else if (b.pagoCx) {                                   // pago com caixinha (parcela também): fora do orçamento
        linha(ch, b.desc, b.valor, b.precisava, forma, b.data, b.idx);
      } else {
        const g = { data: b.data, valor: b.valor, prec: b.precisava, origem: b.idx, transbordo: false };
        if (forma === 'Dinheiro' || eq(forma, 'PIX') || forma === 'Cartão') { g.desc = b.desc; g.forma = eq(forma, 'PIX') ? 'PIX' : forma; }
        else if (/^d[ée]bito\b/i.test(forma)) { g.desc = b.desc; g.forma = 'PIX'; }   // v1.12 · débito em conta sai da conta como o PIX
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

    const gastoMes = {}, rendaFinal = {}, saldoCarregado = {}, transbordo = {}, dispInicialMes = {}, adiante = {};   // adiante = o que saiu do mês para o seguinte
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
          add(adiante, mes, resto);
          inserirNoTopo(somaMes(mes, 1), { ...g, desc: g.desc + ' (transbordo)', valor: resto, transbordo: true });
        } else if (g.forma === 'Cartão') {
          add(adiante, mes, g.valor);
          inserirNoTopo(somaMes(mes, 1), { ...g, desc: g.desc + ' (transbordo)', transbordo: true });
        } else {
          linha(mes, g.desc, g.valor, g.prec, g.forma, g.data, g.origem); disp -= g.valor;
        }
      }
      gastoMes[mes] = dispIni - disp;
      dispInicialMes[mes] = dispIni;
      rendaFinal[mes] = rendaMes;
      saldoCarregado[mes] = dispIni - rendaMes + obrigMes + val(neutro, mes);
      // v0.88: o mês que fecha negativo (Dinheiro/PIX além do disponível) passa o negativo para o mês seguinte, que
      // começa com saldo anterior negativo; o cartão que não couber lá vai adiante pela cascata, como sempre.
      // Antes o negativo sumia. Meses futuros continuam sem carregar nada.
      if (mes > mesHoje) saldoExtra = 0; else saldoExtra = Math.abs(disp) < 0.005 ? 0 : disp;
      mes = somaMes(mes, 1);
    }

    // integridade
    const avisos = [];
    const somaSaida = resultados.reduce((s, x) => s + x.valor, 0);
    if (seg > 240) avisos.push('Simulação parada na trava de 240 meses.');
    if (Math.abs(somaSaida - somaEntrada) > 0.01) avisos.push('Total não bateu: entrou ' + somaEntrada.toFixed(2) + ', saiu ' + somaSaida.toFixed(2));
    const vistos = new Set(resultados.map((x) => x.origem));
    if (vistos.size !== nEntrada) avisos.push((nEntrada - vistos.size) + (nEntrada - vistos.size === 1 ? ' lançamento' : ' lançamentos') + ' sem resultado na distribuição.');

    // Distribuição (natureza e tipo)
    const distribuicao = resultados.map((x) => {
      const b = base.g[x.origem];
      const tipo = tipoMovimento(x.forma, x.valor);
      return { ...x, tipo, orcamento: natureza(tipo, ehParcela(b.desc), b.pagoCx && tipo === 'Consumo', x.prec) };
    });

    // Painel mensal
    const parcMes = {};
    base.g.forEach((b) => { if (b.ok && b.parcela && !b.pagoCx && b.tipo === 'Consumo') add(parcMes, b.mes, b.valor); });
    const painel = Object.keys(gastoMes).sort().map((k) => {
      const rd = val(rendaFinal, k), ob = val(obrig, k), st = val(saldoCarregado, k);
      const aj = val(ajuste, k), gs = val(gastoMes, k), gn = val(ganho, k);
      const disp = rd - ob + st - val(neutro, k);
      // v0.69: "Separado" é o bruto (o que a caixinha pagou não desconta), e as outras entradas (ganhos) aparecem à parte:
      // renda − separado + saldo anterior + ajuste + outras entradas = disponível
      const linhaP = {
        mes: k, renda: r2(rd), separado: r2(ob + val(neutro, k)), saldoAnterior: r2(st - aj - gn), ajuste: k in ajuste ? aj : null, outrasEntradas: r2(gn),
        disponivel: r2(disp), consumo: r2(gs), arrasto: r2(val(transbordo, k)), adiante: r2(val(adiante, k)), sobra: r2(disp - gs),
        assinaturas: r2(val(assinatura, k)), cartaoBTG: r2(val(cartaoBTG, k)), cartaoNubank: r2(val(cartaoNu, k)),
        pago: k in pago ? pago[k] : null, ganhos: gn,
        porCartao: Object.keys(cartaoPor).reduce((o, c) => { if (k in cartaoPor[c]) o[c] = r2(cartaoPor[c][k]); return o; }, {}),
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

  // v0.86 · "Por dia até o fim do mês": o alvo para na linha Sustentável. Antes, quando o gasto passava da
  // Sustentável, a fase virava a Meta (que tem a sobra dos meses anteriores) e o Por dia voltava a subir:
  // gastar mais liberava mais por dia. Agora, nas fases 2 e 3, o alvo fica na Sustentável; passou dela, o
  // cartão mostra quanto passou, e a Meta vira só a linha de baixo ("até a Meta"). A fase e a linha do
  // gráfico do Ritmo continuam como estavam.
  function indiceSust(tipos) { const i = tipos.indexOf('S'); return i >= 0 ? i : tipos.length - 1; }
  // v0.93 · a linha que o gráfico do Ritmo mostra (linhaVer) para na Sustentável, a mesma do Por dia: passou dela,
  // a tracejada não recomeça mais do gasto de hoje rumo à Meta. A Meta (metaFixa) vira uma reta fixa de 0 até ela.
  // A linhaFase (régua interna da previsão e do Modelo) continua como estava.
  function linhaVisivel(c, chave, diaFim, evs) {
    const iS = indiceSust(c.tipos), ult = c.marcos.length - 1;
    // v1.11 · a linha do gráfico é uma reta fixa de 0 até o marco da fase (no máximo a Sustentável): na troca de fase
    // ela não recomeça mais do gasto da véspera (o salto que aparecia no dia da troca).
    const reta = (alvo) => { c.linhaVer = [0]; for (let d = 1; d <= c.dias; d++) c.linhaVer[d] = r2(c.marcos[alvo] * d / c.dias); c.tipoLinhaVer = c.tipos[alvo]; };
    // v1.15 · passou de Sustentável − Sobra (fases 2 e 3), a reta até ela continua no gráfico, bem apagada, só como referência
    const refP = () => { c.refSobra = c.tipos[0] === 'P' && c.tipoLinhaVer !== 'P' ? c.marcos[0] : 0; };
    if (iS >= ult) { reta(c.faseFim); refP(); c.metaFixa = 0; c.metaRef = 0; return; }
    const f = faseDoMes(chave, c.dias, diaFim, c.real, c.marcos.slice(0, iS + 1), evs);
    reta(f.faseFim); refP();
    // v0.95 · a reta da Meta só aparece na fase 3, quando o gasto real já passou da Sustentável (antes disso ela só puxava a escala para cima)
    const dReal = Math.min(Math.max(diaFim, 1), c.dias);
    c.metaRef = c.marcos[ult]; c.metaFixa = c.real[dReal] > c.marcos[iS] + 0.005 ? c.marcos[ult] : 0;
  }
  function porDiaNaLinha(k, c, mesHoje, dia, evs) {
    const iS = indiceSust(c.tipos), alvo = Math.min(c.faseFim, iS), diasRest = k.diasRestantes;
    k.linhaDia = c.marcos[alvo]; k.tipoLinhaDia = c.tipos[alvo]; k.sustentavel = c.marcos[iS];
    k.porDia = (k.linhaDia - k.gasto) / diasRest;
    k.passouLinha = Math.max(0, k.gasto - k.linhaDia);
    k.ateMetaDia = Math.max(0, k.ritmoMeta);
    k.temMetaAcima = k.dispMeta > k.linhaDia + 0.5;
    // v1.11 · a folga é contra a mesma reta que o gráfico mostra
    k.folgaDia = c.linhaVer[dia] - k.gasto;
  }
  function ritmo(dados, res) {
    const hoje = res.hoje, mesHoje = mesDe(hoje), diaHoje = +hoje.slice(8, 10);
    const M = res.mapas;
    const varRitmo = {}, parcelas = {};
    let mesMin = '';
    res.base.g.forEach((b) => {
      if (!b.ok || b.tipo !== 'Consumo') return;
      if (b.parcela && !b.pagoCx) add(parcelas, b.mes, b.valor);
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
        refDiaria: disp / n, corrente, faseRealHoje: f.faseRealHoje,
      };
      linhaVisivel(meses[mes], mes, corrente ? diaHoje : n, evsBase);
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
      porDiaNaLinha(cartao, c, mesHoje, diaHoje, evsBase);
    }
    return { meses, cartao, varRitmo, parcelas, evsBase, mesMin };
  }

  // ---------- Ritmo completo: Projeção, Modelo do Ritmo e trocas de fase pela previsão ----------
  // Porte de ModuloCascata.ProjetarFimDoMes / PrevisaoDoMes / AvaliarFaseProjecao /
  // AjustarCaminhoProjecao / PreverFimDoMes e ModuloModeloRitmo.ModeloRitmoPrever / ChancePassarDe.
  const PROJ = { meiaVida: 5, meiaVolta: 7, credib: 10, inicio: '2026-09', tetoPct: 0.85, tetoMin: 7, tetoJanela: 180 };
  const FASE = { diaProj: 20, margem1: 0.1, diaMargem2: 25, margem2: 0.07, volta: 0.05, minDias: 3 };
  const MOD = { inicio: '2026-09', meiaVidaMeses: 6 };
  const roundXL = (x) => (x < 0 ? -1 : 1) * Math.round(Math.abs(x) + 1e-9);      // ROUND(x;0) do Excel
  const diaSerial = (iso) => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5);
  const serialDia = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
  const chaveDia = (mes, d) => mes + '-' + String(d).padStart(2, '0');
  const tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  function percentil(v, p) {                // v ordenado; interpolação linear (Percentil do VBA)
    const n = v.length;
    if (n === 1) return v[0];
    const pos = p * (n - 1), lo = Math.floor(pos), fr = pos - lo;
    return lo >= n - 1 ? v[n - 1] : v[lo] + fr * (v[lo + 1] - v[lo]);
  }
  function normalCDF(z) {                   // NORM.S.DIST(z; VERDADEIRO), erro < 1,5e-7
    const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
    const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z / 2);
    return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
  }
  function chancePassarDe(limite, p10, p50, p90) {
    if (p90 <= p10) return p50 > limite ? 1 : 0;
    const sg = (limite >= p50 ? Math.max(p90 - p50, 0.01) : Math.max(p50 - p10, 0.01)) / 1.2816;
    return 1 - normalCDF((limite - p50) / sg);
  }

  function projetarFimDoMes(gasto, taxa, mesMin, disponivelMes, hoje, reguaHoje, semFuturo) {
    const mesHoje = mesDe(hoje), t = +hoje.slice(8, 10), nDias = diasNoMes(mesHoje);
    const proj = new Array(nDias + 1).fill(0);
    let acHoje = 0, acOntem = 0;
    for (let d = 1; d <= t; d++) { const v = val(gasto, chaveDia(mesHoje, d)); acHoje += v; if (d < t) acOntem += v; }
    // teto do dia de gasto alto: P85 dos dias com data real até ontem
    const sHoje = diaSerial(hoje);
    let dIni = diaSerial(PROJ.inicio + '-01');
    if (dIni < sHoje - PROJ.tetoJanela) dIni = sHoje - PROJ.tetoJanela;
    let teto = 0, temTeto = false;
    if (sHoje - dIni >= PROJ.tetoMin) {
      const dias = [];
      for (let s = dIni; s <= sHoje - 1; s++) { let v = val(taxa, serialDia(s)); if (v < 0) v = 0; dias.push(v); }
      dias.sort((a, b) => a - b);
      teto = percentil(dias, PROJ.tetoPct); temTeto = teto > 0;
    }
    // ritmo do mês nos dias completos
    const n = t - 1;
    let lamR = 0, lamM = 0, lamH = 0, temHist = false;
    if (n >= 1) {
      const phi = Math.pow(0.5, 1 / PROJ.meiaVida);
      let sw = 0, swv = 0, soma = 0;
      for (let i = 1; i <= n; i++) {
        let v = val(taxa, chaveDia(mesHoje, i));
        if (v < 0) v = 0;
        if (temTeto && v > teto) v = teto;
        const w = Math.pow(phi, n - i); sw += w; swv += w * v; soma += v;
      }
      lamR = swv / sw; lamM = soma / n;
    }
    // histórico: consumo por dia restante depois do mesmo ponto do mês
    const hist = [];
    for (let k = 1; k <= 12; k++) {
      const mt = somaMes(mesHoje, -k);
      if (mt < mesMin || mt < PROJ.inicio) break;
      const diasT = diasNoMes(mt), diaEq = roundXL(t / nDias * diasT);
      if (diaEq < diasT) {
        let resto = 0, temDado = false;
        for (let d = 1; d <= diasT; d++) { const ch = chaveDia(mt, d); if (tem(taxa, ch)) { temDado = true; if (d > diaEq) resto += taxa[ch]; } }
        if (temDado) hist.push(resto / (diasT - diaEq));
      }
    }
    if (hist.length) { hist.sort((a, b) => a - b); lamH = percentil(hist, 0.5); temHist = true; }
    if (n < 1) { if (!temHist) return null; lamR = lamH; lamM = lamH; }
    let z = 0, lam0;
    if (temHist) { z = n / (n + PROJ.credib); lam0 = z * lamM + (1 - z) * lamH; } else lam0 = lamM;
    if (lamR < 0) lamR = 0;
    if (lam0 < 0) lam0 = 0;
    let freio;
    if (reguaHoje >= 0) freio = acHoje > reguaHoje;
    else if (disponivelMes > 0) freio = acHoje > disponivelMes / nDias * t;
    else freio = true;
    const phiVolta = Math.pow(0.5, 1 / PROJ.meiaVolta);
    let restoHoje = 0;
    for (let d = t; d <= nDias; d++) {
      let tx;
      if (freio) { if (temHist) { tx = z * lamR + (1 - z) * lamH; if (tx < 0) tx = 0; } else tx = lamR; }
      else tx = lam0 + (lamR - lam0) * Math.pow(phiVolta, d - t);
      if (d === t) {
        if (t === nDias) { proj[d] = acOntem + tx; if (acHoje > proj[d]) proj[d] = acHoje; }
        else { proj[d] = acHoje; restoHoje = acOntem + tx - acHoje; if (restoHoje < 0) restoHoje = 0; }
      } else {
        const fut = semFuturo ? 0 : val(gasto, chaveDia(mesHoje, d));
        proj[d] = proj[d - 1] + tx + fut;
        if (d === t + 1) proj[d] += restoHoje;
      }
    }
    return { proj, freio, lamR, lamM, lamH, teto };
  }

  // Modelo do Ritmo (tabela da calibração da planilha: Aux_ModeloRitmo)
  function modeloRitmoPrever(dados, consumo, hoje, t, projAtualFim) {
    const tab = dados.modeloRitmo;
    if (!tab || tab.versao !== 1 || !Array.isArray(tab.trechos) || tab.trechos.length < 4) return null;
    const alvo = mesDe(hoje), nt = diasNoMes(alvo);
    if (t < 1 || t > nt) return null;
    const fora = ';' + String(dados.mesesForaModelo || '') + ';';
    const ipca = dados.ipca || [];
    const fatorIPCA = (ch) => ipca.reduce((f, x) => (x.mes > ch && x.mes < alvo ? f * (1 + x.pct / 100) : f), 1);
    const base = [];
    for (let m = MOD.inicio; m < alvo; m = somaMes(m, 1)) {
      if (fora.includes(';' + m + ';')) continue;
      const n = diasNoMes(m), infl = fatorIPCA(m), C = [0];
      let ac = 0;
      for (let i = 1; i <= n; i++) { ac += val(consumo, chaveDia(m, i)); C[i] = ac * infl; }
      base.push({ mes: m, n, C, F: C[n] });
    }
    if (base.length < 2) return null;
    const cT = [0]; let gd = 0, mX = 0;
    for (let i = 1; i <= t; i++) { const v = val(consumo, chaveDia(alvo, i)); cT[i] = cT[i - 1] + v; if (v > 0) gd++; if (v > mX) mX = v; }
    const j = t <= 7 ? 1 : t <= 14 ? 2 : t <= 21 ? 3 : 4;
    const tr = tab.trechos[j - 1];
    const kz = tab.kz > 0 ? tab.kz : 30;
    const peso = (b) => Math.pow(0.5, Math.abs(difMeses(b.mes, alvo)) / MOD.meiaVidaMeses);
    const diaEq = (d, na, nb) => Math.min(Math.max(roundXL(d * nb / na), 1), nb - 1);
    const prevHist = () => { let s = 0, w = 0; base.forEach((b) => { const p = peso(b); s += p * b.F * nt / b.n; w += p; }); const r = w > 0 ? s / w : 0; return r < cT[t] ? cT[t] : r; };
    const restoTipico = () => { let s = 0, w = 0; base.forEach((b) => { const p = peso(b); s += p * (b.F - b.C[diaEq(t, nt, b.n)]); w += p; }); return w > 0 ? s / w : 0; };
    const p = [];
    p[0] = projAtualFim;
    p[1] = prevHist();
    p[2] = cT[t] + restoTipico();
    const zz = t / (t + kz);
    p[3] = zz * (cT[t] + restoTipico()) + (1 - zz) * prevHist();
    const x = [0, cT[t] / t, restoTipico() / Math.max(1, nt - t), gd / t, cT[t] > 1 ? mX / cT[t] : 0];
    let R = tr.b[0];
    for (let c = 1; c <= 4; c++) R += tr.b[c] * (x[c] - tr.mu[c - 1]) / (tr.sd[c - 1] || 1);
    if (R < 0) R = 0;
    p[4] = cT[t] + R * (nt - t);
    let s = 0, ws = 0;
    base.forEach((b) => { const de = diaEq(t, nt, b.n); const w = peso(b) / (Math.abs(b.C[de] - cT[t]) + 20); s += w * (b.F - b.C[de]); ws += w; });
    p[5] = ws > 0 ? cT[t] + s / ws : cT[t];
    s = 0; ws = 0;
    for (let m = 0; m <= 5; m++) { s += tr.peso[m] * p[m]; ws += tr.peso[m]; }
    p[6] = ws > 0 ? s / ws : p[0];
    const venc = tr.venc >= 0 && tr.venc <= 6 ? tr.venc : 0;
    let pFim = p[venc];
    if (pFim < cT[t]) pFim = cT[t];
    let p10 = pFim * (1 + tr.q10);
    const p90 = pFim * (1 + tr.q90);
    if (p10 < cT[t]) p10 = cT[t];
    return { pFim, p10, p90, venc, modelos: p, trecho: j };
  }
  function previsaoDoMes(dados, consumo, hoje, t, proj) {
    const pf = proj[proj.length - 1];
    const m = modeloRitmoPrever(dados, consumo, hoje, t, pf);
    if (m) return { modelo: true, ...m };
    let p10 = -1;
    if (t >= FASE.diaMargem2) p10 = pf / (1 + FASE.margem2); else if (t >= FASE.diaProj) p10 = pf / (1 + FASE.margem1);
    return { modelo: false, pFim: pf, p10, p90: pf / (1 - FASE.volta), venc: 0 };
  }
  function ultimoEventoDia(evs, chave) {
    let u = 0;
    String(evs || '').split(';').forEach((p) => { const c = p.split('|'); if (c.length >= 3 && c[0] === chave && vbVal(c[1]) > u) u = Math.trunc(vbVal(c[1])); });
    return u;
  }
  function avaliarFaseProjecao(chave, hoje, p10, p90, realHoje, mV, fase, faseReal, evsBase) {
    const nm = mV.length;
    if (nm < 2 || hoje < 2) return null;
    let nova = fase;
    if (p10 > 0) while (nova < nm - 1 && p10 > mV[nova]) nova++;
    if (nova === fase && fase > faseReal && hoje - ultimoEventoDia(evsBase, chave) >= FASE.minDias) {
      if (realHoje < mV[fase - 1] && p90 < mV[fase - 1]) nova = fase - 1;
    }
    return nova !== fase ? evsBase + ';' + chave + '|' + hoje + '|' + nova : null;
  }
  function ajustarCaminhoProjecao(proj, t, pFim) {
    const n = proj.length - 1;
    if (t < 1) return;
    if (t >= n) { proj[n] = pFim; return; }
    const a = proj[t], z = proj[n] - a;
    for (let d = t + 1; d <= n; d++) proj[d] = z > 0.01 ? a + (pFim - a) * (proj[d] - a) / z : a + (pFim - a) * (d - t) / (n - t);
  }
  function eventosRecentesFase(evs, hoje) {
    const lim = somaMes(mesDe(hoje), -3);
    let s = String(evs || '').split(';').filter((p) => { const c = p.split('|'); return p && c.length >= 3 && c[0] >= lim; }).map((p) => ';' + p).join('');
    while (s.length > 240) { const i = s.indexOf(';', 1); if (i < 0) { s = ''; break; } s = s.slice(i); }
    return s;
  }
  // Curva típica (sem modelo): cenários = lançado no mês + o resto de cada mês passado
  function preverFimDoMesTipico(consumo, mesMin, disp, hoje) {
    const mes = mesDe(hoje), n = diasNoMes(mes), fr = +hoje.slice(8, 10) / n;
    let lancado = 0;
    for (let d = 1; d <= n; d++) lancado += val(consumo, chaveDia(mes, d));
    const cen = []; let nEst = 0;
    for (let k = 1; k <= 12; k++) {
      const mt = somaMes(mes, -k);
      if (mt < mesMin || mt < '2026-09') break;
      const diasT = diasNoMes(mt), diaEq = roundXL(fr * diasT);
      let resto = 0, temDado = false;
      for (let d = 1; d <= diasT; d++) { const ch = chaveDia(mt, d); if (tem(consumo, ch)) { temDado = true; if (d > diaEq) resto += consumo[ch]; } }
      if (temDado) { cen.push(lancado + resto); if (lancado + resto > disp) nEst++; }
    }
    if (cen.length < 3) return null;
    cen.sort((a, b) => a - b);
    return { p10: percentil(cen, 0.25), p50: percentil(cen, 0.5), p90: percentil(cen, 0.75), chance: nEst / cen.length };
  }

  // taxa do Ritmo por dia: sem reembolsos (só positivos) e sem a parte emprestada (Acertos "Me devem", não perdoados)
  function taxaRitmo(dados, res, hoje) {
    const taxa = {};
    res.base.g.forEach((b) => { if (b.ok && b.tipo === 'Consumo' && !b.parcela && consumoRitmo(b, hoje) && b.valor > 0) add(taxa, b.data, b.valor); });
    (dados.acertos || []).forEach((a) => {
      if (a.tipo === 'Me devem' && a.situacao !== 'Perdoado' && +a.valor > 0 && /^\d{4}-\d{2}-\d{2}$/.test(a.data || '') && tem(taxa, a.data)) taxa[a.data] -= +a.valor;
    });
    return taxa;
  }

  function previsaoRitmo(dados, res) {
    const R = res.ritmo, hoje = res.hoje, mesHoje = mesDe(hoje), t = +hoje.slice(8, 10);
    const c = R.meses && R.meses[mesHoje];
    if (!c) return;
    // taxa: sem reembolsos (só positivos) e sem a parte emprestada (Acertos "Me devem", não perdoados)
    const taxa = taxaRitmo(dados, res, hoje);
    const consumo = R.varRitmo;
    let temConsumoMes = false;
    for (let d = 1; d <= t; d++) if (val(consumo, chaveDia(mesHoje, d)) > 0) temConsumoMes = true;
    let disp = c.marcos[c.faseFim], regua = c.linhaFase[t];
    let pr = projetarFimDoMes(consumo, taxa, R.mesMin, disp, hoje, regua, false);
    let evs = R.evsBase, prev = null;
    if (pr) {
      prev = previsaoDoMes(dados, consumo, hoje, t, pr.proj);
      if (temConsumoMes) {
        const novo = avaliarFaseProjecao(mesHoje, t, prev.p10, prev.p90, c.real[t], c.marcos, c.faseFim, c.faseRealHoje, R.evsBase);
        if (novo) {
          evs = novo;
          const f = faseDoMes(mesHoje, c.dias, t, c.real, c.marcos, evs);
          c.linhaFase = f.linha; c.segs = f.segs; c.faseFim = f.faseFim; c.faseRealHoje = f.faseRealHoje;
          linhaVisivel(c, mesHoje, t, evs);
          disp = c.marcos[c.faseFim]; regua = c.linhaFase[t];
          pr = projetarFimDoMes(consumo, taxa, R.mesMin, disp, hoje, regua, false);
          prev = previsaoDoMes(dados, consumo, hoje, t, pr.proj);
        }
      }
      if (prev.modelo) ajustarCaminhoProjecao(pr.proj, t, prev.pFim);
      if (temConsumoMes) { c.projecao = []; for (let d = t; d <= c.dias; d++) c.projecao[d] = r2(pr.proj[d]); }
      let totalMes = 0;
      for (let d = 1; d <= c.dias; d++) totalMes += val(consumo, chaveDia(mesHoje, d));
      c.restantePrevisto = Math.max(0, pr.proj[c.dias] - totalMes);
      c.freio = pr.freio;
      if (prev.modelo && temConsumoMes) c.faixa = { p10: prev.p10, fim: prev.pFim, p90: prev.p90, venc: prev.venc, trecho: prev.trecho };
    }
    R.faseProjNovo = eventosRecentesFase(evs, hoje);
    // cartão: fase atual depois da previsão e o "Fim do mês"
    if (R.cartao) {
      const k = R.cartao, diasRest = k.diasRestantes;
      k.ritmoFase = (c.marcos[c.faseFim] - k.gasto) / diasRest;
      k.folga = c.linhaFase[t] - k.gasto;
      k.marcoFase = c.marcos[c.faseFim]; k.tipoFase = c.tipos[c.faseFim]; k.fase = c.faseFim;
      k.sustAnterior = c.faseFim > 0 ? c.marcos[c.faseFim - 1] : null;
      porDiaNaLinha(k, c, mesHoje, t, evs);
      if (c.faixa) {
        k.fim = { fonte: 'modelo', p10: c.faixa.p10, p50: c.faixa.fim, p90: c.faixa.p90, chance: k.ritmoMeta >= 0 ? chancePassarDe(k.dispMeta, c.faixa.p10, c.faixa.fim, c.faixa.p90) : null };
      } else {
        const tp = preverFimDoMesTipico(consumo, R.mesMin, k.dispMeta, hoje);
        if (tp) k.fim = { fonte: 'tipica', p10: tp.p10, p50: tp.p50, p90: tp.p90, chance: k.ritmoMeta >= 0 ? tp.chance : null };
      }
    }
  }

  // ---------- Custo de vida (ModuloCustoVida.CustoVidaCalcular) ----------
  // v0.69: o consumo do dia a dia é o "consumo típico" (Projecao.consumoTipico: mediana dos meses fechados
  // da janela, os recentes pesando mais), o mesmo da Projeção e do Planejar %, e não mais a média simples,
  // que um mês caro e antigo puxava para cima. As parcelas entram pelas que ainda faltam pagar (média dos
  // próximos meses), não pelas que já foram pagas. O que uma caixinha pagou fica fora: as caixinhas de
  // gasto já contam pelo aporte e as de patrimônio não são custo de vida.
  const PJ = () => root.Projecao || (typeof require === 'function' ? require('./projecao.js') : null);
  function custoVida(dados, res) {
    const hoje = res.hoje, cur = mesDe(hoje);
    let meses = Math.trunc(+((dados.premissas || {}).cvMeses) || 6);
    if (meses < 1 || meses > 12) meses = 6;
    const T = PJ().consumoTipico(dados, res, { janela: meses });
    const sel = {}; T.meses.forEach((m) => { sel[m.mes] = true; });
    const fut = {}, prox12 = {};
    for (let k = 1; k <= meses; k++) fut[somaMes(cur, k)] = true;
    for (let k = 1; k <= 12; k++) prox12[somaMes(cur, k)] = true;
    const simNao = (x) => { const t = norm(x); return t === 'sim' || t === 's' ? 'Sim' : t === 'nao' || t === 'n' ? 'Não' : ''; };
    const classe = (x) => { const t = norm(x); return t === 'gasto essencial' ? 'Gasto essencial' : t === 'gasto escolha' ? 'Gasto escolha' : t === 'patrimonio' ? 'Patrimônio' : ''; };
    const chAss = (x) => norm(String(x || '').replace(/\u00a0/g, ' ')).replace(/ {2,}/g, ' ');
    const ess = {}; let pendAss = 0, pendCx = 0;
    (dados.assinaturas || []).forEach((a) => { ess[chAss(a.nome)] = simNao(a.essencial); if (a.ativa && !simNao(a.essencial)) pendAss++; });
    const cxCl = {};
    (dados.caixinhas || []).filter((c) => c.ativa && String(c.nome || '').trim()).forEach((c) => { cxCl[norm(c.nome)] = classe(c.custoVida); if (!classe(c.custoVida)) pendCx++; });
    const R = { consEss: T.partes.ess, consEsc: T.partes.esc, consPend: T.partes.pend, parcHist: 0, parcFut: 0, assTot: 0, assEss: 0, cxEss: 0, cxEsc: 0 };
    res.base.g.forEach((b) => {
      if (!b.ok) return;
      if (b.tipo === 'Consumo') {
        if (b.parcela && !b.pagoCx) { if (sel[b.mes]) R.parcHist += b.valor; if (fut[b.mes]) R.parcFut += b.valor; }
      } else if (b.tipo === 'Assinatura' && prox12[b.mes]) {
        R.assTot += b.valor / 12;
        if (ess[chAss(b.desc)] === 'Sim') R.assEss += b.valor / 12;
      }
    });
    const sal = res.renda.ultimoSalarioAte(cur);
    res.cx.ativas.forEach((c) => {
      const v = res.cx.pctDe(c.nome.trim(), cur) * sal, cl = cxCl[norm(c.nome)] || '';
      if (cl === 'Gasto essencial') R.cxEss += v; else if (cl === 'Gasto escolha') R.cxEsc += v;
    });
    R.ticket = +((dados.premissas || {}).ticket) || 0;
    const n = T.n;
    if (n > 0) R.parcHist /= n;                                       // só para comparar: as parcelas já pagas na janela
    R.parcFut /= meses;
    R.consumo = T.valor; R.consumoMedia = T.media; R.tipico = T;
    R.vida = R.consEss + R.consEsc + R.consPend + R.parcFut + R.assTot + R.cxEss + R.cxEsc + R.ticket;
    R.minimo = R.consEss + R.parcFut + R.assEss + R.ticket;
    R.basico = R.consEss + R.assEss + R.cxEss + R.ticket;
    Object.assign(R, { meses: n, mesesPedidos: meses, periodo: n ? T.ini + ' a ' + T.fim : '', mesesTxt: T.texto, pendAss, pendCx });
    return R;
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
      if (b.tipo === 'Consumo' && b.parcela && !b.pagoCx) parcelasM += b.valor;
      if (b.tipo === 'Consumo' && b.pagoCx) pagoCx += b.valor;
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
      (dados.gastos || []).forEach((x) => {                     // gasto pago com esta caixinha
        if (/^\d{4}-\d{2}-\d{2}$/.test(x.data || '') && +x.valor > 0 && chaveTxt(caixinhaQuePagou(x)) === ch && tipoMovimento(x.forma, +x.valor) === 'Consumo') movs.push({ data: x.data, v: -x.valor });
      });
      (dados.caixinhasSaldo || []).forEach((x) => { if (chaveTxt(x.caixinha) === ch && +x.valor) movs.push({ data: x.data, v: +x.valor }); });
      let dia = 0;
      movs.forEach((m) => { if (m.data > d0 && m.data <= hoje) s += m.v; else if (m.data === d0) dia += m.v; });
      if (temApp && typeof c.saldoDia === 'number') s += Math.round((dia - c.saldoDia) * 100) / 100;   // v0.55: lançado no dia do saldo depois de digitado
      total += s; nomes.push(c.nome);
    });
    return { total, nomes };
  }
  // v0.69: o guardado nas caixinhas de Saldo é o mesmo número da tela Caixinhas (com o rendimento estimado).
  // Sem o módulo das caixinhas, fica a conta antiga (só os lançamentos, sem rendimento).
  const CXM = () => root.Caixinhas || (typeof require === 'function' ? require('./caixinhas.js') : null);
  const APM = () => root.Aporte || (typeof require === 'function' ? require('./aporte.js') : null);
  function guardadoComoCaixinhas(dados, res) {
    try {
      const M = CXM(); if (!M) return null;
      const S = M.carregar(dados, res.renda, res.hoje);
      let total = 0, semRend = 0; const nomes = [];
      // v1.02: "semRend" é o guardado sem o rendimento estimado. O rendimento fica na caixinha e só vira dinheiro livre quando o
      // saldo do app é atualizado ("Rendimento: <nome>" em Outras entradas); descontado da conta, deixava a conferência sempre
      // um pouco abaixo do banco. "total" (com o rendimento) segue igual ao da tela Caixinhas.
      S.itens.forEach((it) => { if (it.tipo === M.T_SALDO) { if (it.temSaldo) { total += it.hoje - (it.deTerceiros || 0); semRend += S.saldoSemRendimento(it) - (it.deTerceiros || 0); } nomes.push(it.nome); } });   // v0.99: o de outra pessoa não estava no livre
      return { total, semRend, nomes };
    } catch (e) { return null; }
  }
  function naConta(dados, res) {
    const hoje = res.hoje, mes = mesDe(hoje);
    const lp = res.painel.find((x) => x.mes === mes);
    if (!lp) return null;
    let consumoLanc = 0, futuro = 0, assin = 0, rendaF = 0, ganhosF = 0;
    // v1.21 · investimento e caixinha: o que vale é o dia em que o dinheiro saiu. Agendado para depois de hoje ainda está na conta;
    // depósito de um mês que vem já transferido ("transferido em") não está mais
    let agendado = 0, adiantado = 0;
    const deSaldo = new Set((dados.caixinhas || []).filter((c) => c.ativa && tipoCx(c.tipo) === 'Saldo').map((c) => chaveTxt(c.nome)));
    res.base.g.forEach((b) => {
      if (!b.ok || b.virtual || b.tipo === 'Consumo' || b.tipo === 'Assinatura') return;
      const saiu = dataTransferida(b.obs) || b.data;
      if (b.mes === mes && saiu > hoje) agendado += b.valor;
      else if (b.mes > mes && saiu <= hoje && !deSaldo.has(prefixoCaixinha(b.desc))) adiantado += b.valor;   // a de Saldo já sai em "Saldo (fora da conta)"
    });
    res.base.g.forEach((b) => {
      if (!b.ok || b.mes !== mes) return;
      if (b.tipo === 'Consumo' && !b.pagoCx) consumoLanc += b.valor;
      // v1.21 · todo consumo com data depois de hoje ainda não saiu da conta (também o parcelado no PIX e o sem forma). Fica de fora
      // o pago com caixinha, que não mexe no livre, e a parcela do cartão, que já está na fatura do mês
      if (b.data > hoje && b.tipo === 'Consumo' && !b.pagoCx && !(b.parcela && /^cart[ãa]o/i.test(b.forma))) futuro += b.valor;
      if (b.forma === 'Assinatura' && b.data > hoje) assin += b.valor;
    });
    res.base.r.forEach((x) => { if (x.ok && x.mes === mes && x.data > hoje && x.valor > 0) rendaF += x.valor; });
    (dados.ganhos || []).forEach((x) => { if ((x.data || '').slice(0, 7) === mes && x.data > hoje) ganhosF += +x.valor || 0; });
    // v1.23 · tudo o que passou para o mês seguinte. Antes saía de lançado + arrasto − consumo, que perdia a fatura que atravessa
    // o mês inteiro sem caber nele (estouro de dois meses ou mais): o Na conta ficava maior que o do banco por esse valor
    let transb = lp.adiante !== undefined ? lp.adiante : consumoLanc + lp.arrasto - lp.consumo;
    if (transb < 0.5) transb = 0;
    let devo = 0;
    (dados.acertos || []).forEach((a) => {
      if (a.tipo === 'Eu devo' && a.situacao === 'Aberto') { const f = r2(a.valor - a.acertado); if (f > 0.004) devo += f; }
    });
    const plano = res.plano[mes] || { inv: 0, cx: 0 };
    const g = guardadoComoCaixinhas(dados, res) || guardadoSaldo(dados, hoje);
    const fatura = lp.faturaEsperada;
    // v1.21 · fatura de um mês que já fechou e ainda não foi paga: o dinheiro segue na conta. Antes a virada do mês tirava esse valor
    // antes do pagamento. Só vale a partir do 1º mês com pagamento marcado em Cartões: antes dele não dá para saber o que foi pago
    const comPago = res.painel.filter((x) => x.pago !== null).map((x) => x.mes).sort()[0] || '';
    const faturaAnt = comPago ? r2(res.painel.reduce((t, x) => t + (x.mes >= comPago && x.mes < mes ? x.faturaEsperada : 0), 0)) : 0;
    const partes = [
      ['Saldo (fora da conta)', -(g.semRend !== undefined ? g.semRend : g.total)], ['PIX/compras futuras', futuro], ['assinaturas a cobrar', assin],
      [fatura < 0 ? 'fatura paga adiantada' : 'fatura até hoje', fatura],
      [faturaAnt < 0 ? 'pago a mais em faturas anteriores' : 'faturas anteriores não pagas', faturaAnt], ['investir não aportado', plano.inv],
      ['caixinhas não aportadas', plano.cx], ['investimentos e caixinhas com data futura', agendado], ['depósitos adiantados', -adiantado], ['você deve', devo], ['renda a entrar', -rendaF],
      ['outras entradas', -ganhosF], ['foi p/ o próximo mês', -transb],
    ];
    const conta = lp.sobra + partes.reduce((s, p) => s + p[1], 0);
    // v1.10 · o dinheiro de investimento fica à parte: o app não mostra um saldo "na corretora" (oscila com as cotações);
    // da conta sai o que você transferiu ou comprou, e o rendimento parado você atualiza no Calcular antes do aporte
    const corretora = 0;
    return { livre: lp.sobra, guardado: g.total, nomesSaldo: g.nomes, conta, aSair: conta - (lp.sobra - (g.semRend !== undefined ? g.semRend : g.total)), partes, corretora };
  }

  // ---------- Taxa de investimento (ModuloIndicadores.SomarPorMes) ----------
  const META_INVESTIR = 0.25;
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
    // v0.69: a meta do mês é o % de investir de cada renda do mês, pesado pelo valor (o 13º com 100% puxa para cima),
    // e não 25% fixo. Sem % na aba Renda, fica 25%. "planoPct" = quanto a taxa chega se o plano do mês for cumprido.
    const pl = res.renda.planoInvestimentoMes(mes);
    const meta = pl && pl.receita > 0 ? pl.plano / pl.receita : META_INVESTIR;
    const r = val(ren, mes);
    return { mes: r > 0 ? val(inv, mes) / r : null, media: sr > 0 ? si / sr : null, meses: n, investido: val(inv, mes), renda: r,
      meta, metaPadrao: !(pl && pl.receita > 0) || pl.padrao, planoPct: r > 0 && pl ? Math.max(val(inv, mes), pl.plano) / r : null };
  }

  const CT = typeof root.Cartoes !== 'undefined' ? root.Cartoes : (typeof require === 'function' ? require('./cartoes.js') : null);
  function calcular(dados, hoje) {
    // Pago do Painel mensal vem do painel de cartões (CtRecalcPago) quando há pagamentos
    let cartoes = null;
    if (CT && dados.cartoes && (dados.cartoes.pagamentos || []).length) {
      cartoes = CT.carregar(dados, hoje);
      dados = { ...dados, entradas: { ...dados.entradas, pago: CT.pagoPorMes(cartoes) } };
    }
    const res = cascata(dados, hoje);
    res.cartoes = cartoes;
    res.ritmo = ritmo(dados, res);
    previsaoRitmo(dados, res);
    sobraPrevistaProxMes(res, hoje);
    res.resumoMes = (mes) => resumoMes(dados, res, mes);
    res.orcamento = (mes) => orcamento(dados, res, mes);
    res.naConta = () => naConta(dados, res);
    res.taxa = (mes) => taxaInvestimento(res, mes);
    res.custoVida = () => custoVida(dados, res);
    return res;
  }

  // v0.69: o mês que vem recebe a sobra do mês atual inteira (a cascata não sabe o que ainda vai ser gasto). Para as
  // telas mostrarem o mesmo que o Fluxo, a Projeção e a Tendência, a linha do mês que vem ganha "previsto": os mesmos
  // números tirando o resto previsto do consumo do mês atual (quando passa da sobra, o que falta vira arrasto previsto).
  // Os campos originais ficam como estão (outros módulos já fazem essa conta a partir deles).
  function sobraPrevistaProxMes(res, hoje) {
    const mesHoje = mesDe(hoje), rc = res.ritmo && res.ritmo.meses && res.ritmo.meses[mesHoje];
    const prox = res.painel.find((l) => l.mes === somaMes(mesHoje, 1));
    if (!prox || !rc || typeof rc.restantePrevisto !== 'number' || !(rc.restantePrevisto > 0.005)) return;
    // v0.88: saldo anterior negativo continua negativo; só o resto previsto que passa da parte positiva vira arrasto previsto
    const rest = rc.restantePrevisto, bs = prox.saldoAnterior, alem = Math.max(0, rest - Math.max(0, bs));
    prox.previsto = {
      restante: r2(rest), mesAnterior: mesHoje,
      saldoAnterior: r2(bs < 0 ? bs : Math.max(0, bs - rest)), arrasto: r2(prox.arrasto + alem), consumo: r2(prox.consumo + alem),
      disponivel: r2(prox.disponivel - Math.min(rest, Math.max(0, bs))), sobra: r2(prox.sobra - rest), paraConsumo: r2(prox.paraConsumo - rest),
    };
  }

  // LerValorTexto: "1.234" = mil e pouco; "12.5" = doze e meio; NaN se não der para ler
  function lerValor(s) {
    let t = String(s === undefined || s === null ? '' : s).trim().replace(/US\$|R\$|\$|%|\s| /g, '').replace(/−/g, '-');
    let neg = false;
    if (t.length > 2 && t[0] === '(' && t.endsWith(')')) { neg = true; t = t.slice(1, -1); }
    if (t[0] === '-') { neg = !neg; t = t.slice(1); }
    if (!t || /[^0-9.,]/.test(t)) return NaN;
    const v = t.lastIndexOf(','), p = t.lastIndexOf('.');
    if (v >= 0 && p >= 0) t = v > p ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
    else if (v >= 0) { if (t.split(',').length > 2) return NaN; t = t.replace(',', '.'); }
    else if (p >= 0) {
      if (t.length - p - 1 === 3 && +t.slice(0, t.indexOf('.')) > 0) t = t.replace(/\./g, '');
      else if (t.split('.').length > 2) return NaN;
    }
    const n = Number(t);
    return isFinite(n) ? (neg ? -n : n) : NaN;
  }

  // Quantidade (cotas, ações): aceita fração com ponto no formato das corretoras de fora ("8.775" = 8,775 cotas).
  // Só com um ponto e sem vírgula o ponto é decimal; "1.234,5" e "1.234.567" seguem o lerValor.
  function lerQtd(s) {
    const t = String(s === undefined || s === null ? '' : s).trim().replace(/\s| /g, '');
    if (/^-?\d*\.\d+$/.test(t)) return Number(t);
    return lerValor(s);
  }

  // v1.04 · mostra uma quantidade com até 8 casas, vírgula decimal e sem notação 1e-7
  const nfQtd = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 8, useGrouping: false });
  function fmtQtd(x) { return nfQtd.format(Math.round((+x || 0) * 1e8) / 1e8); }

  const api = { tipoDaRenda, PCT_PADRAO, dataValida, lerValor, lerQtd, fmtQtd, projetarFimDoMes, modeloRitmoPrever, taxaRitmo, roundXL, chancePassarDe, calcular, cascata, tipoMovimento, ehParcela, natureza, caixinhaQuePagou, tagPlanejado, somaMes, diasNoMes, r2, mesDe };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Motor = api;
})(typeof window !== 'undefined' ? window : globalThis);
