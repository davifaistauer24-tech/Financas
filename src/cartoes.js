// Cartões e conta — porte de ModuloCartoes + regras do frm_Cartoes (Gastos.xlsm, zips 050–068, 131).
// Pagamento com lastro: cada compra no crédito tem um ID; pagamentos e o que cada um cobriu
// ficam em dados.cartoes = { pagamentos: [], alocacoes: [], conferencias: [] }.
// Crédito do cartão = pagamentos − alocado. Pago do Painel mensal = alocado nas compras do mês
// + crédito livre dos pagamentos do mês (CtRecalcPago).
(function (root) {
  'use strict';
  const CARTAO_ASSINATURA = 'BTG';
  const DIAS_CARTAO = 35, DIAS_PIX = 3, MAX_CAND = 30;
  const r2 = (x) => (x < 0 ? -1 : 1) * Math.round(Math.abs(x) * 100 + 1e-9) / 100;
  const mesDe = (iso) => String(iso || '').slice(0, 7);
  const ehData = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
  const eqi = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();
  const somaDias = (iso, n) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + n)).toISOString().slice(0, 10);
  const somaMes = (k, n) => { let a = +k.slice(0, 4), m = +k.slice(5, 7) - 1 + n; a += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return a + '-' + String(m + 1).padStart(2, '0'); };
  const ehParcela = (d) => /\(\s*\d{1,3}\s*\/\s*\d{1,3}\s*\)/.test(String(d || ''));
  const tagPlanejado = (obs) => { const m = String(obs || '').match(/planejado\s*:\s*(\d+)/i); return m ? +m[1] : 0; };
  const rs = (v) => (v < 0 ? '−R$ ' : 'R$ ') + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const ddmm = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7);

  // v1.15 · cartão das assinaturas: o escolhido em cartoesCfg.assinatura; senão o BTG, se ele estiver nos cartões (como na
  // planilha); senão o primeiro cartão configurado. Antes era sempre "BTG", e quem não tem BTG ganhava uma aba BTG fantasma.
  function cartaoAssinatura(dados) {
    const c = (dados && dados.cartoesCfg) || {}, cs = config(dados).cartoes;
    const esc = String(c.assinatura || '').trim(), achado = esc && cs.find((x) => eqi(x, esc)); if (achado) return achado;
    return cs.find((x) => eqi(x, CARTAO_ASSINATURA)) || cs[0] || CARTAO_ASSINATURA;
  }
  function cartaoDaForma(forma, dados) {
    forma = String(forma || '').trim();
    if (forma.slice(0, 7).toLowerCase() === 'cartão ') return forma.slice(7).trim();
    if (eqi(forma, 'Assinatura')) return cartaoAssinatura(dados);
    return '';
  }
  const ehCompraCartao = (g, dados) => ehData(g.data) && String(g.desc || '').trim() !== '' && (+g.valor || 0) !== 0 && cartaoDaForma(g.forma, dados) !== '';
  function garantir(dados) {
    if (!dados.cartoes) dados.cartoes = { pagamentos: [], alocacoes: [], conferencias: [] };
    const c = dados.cartoes;
    c.pagamentos = c.pagamentos || []; c.alocacoes = c.alocacoes || []; c.conferencias = c.conferencias || [];
    return c;
  }

  // IDs "C000001" para compras no crédito sem ID ou com ID repetido (AtribuirIDs). true = mudou.
  function atribuirIDs(dados) {
    let maxN = 0, mudou = false;
    (dados.gastos || []).forEach((g) => { const m = String(g.idCartao || '').match(/^C(\d+)$/); if (m && +m[1] > maxN) maxN = +m[1]; });
    // v1.18 · passa também dos números que já foram pagos: o de uma compra paga e apagada voltava numa compra nova, que nascia paga
    ((dados.cartoes && dados.cartoes.alocacoes) || []).forEach((a) => { const m = String((a && a.id) || '').trim().match(/^C(\d+)$/); if (m && +m[1] > maxN) maxN = +m[1]; });
    const vistos = new Set();
    (dados.gastos || []).forEach((g) => {
      if (!ehCompraCartao(g, dados)) return;
      let s = String(g.idCartao || '').trim();
      if (!s || vistos.has(s)) { maxN++; s = 'C' + String(maxN).padStart(6, '0'); g.idCartao = s; mudou = true; }
      vistos.add(s);
    });
    return mudou;
  }

  // Estado (CtCarregar + AplicarAlocacoes). hoje = "aaaa-mm-dd".
  // cartões e contas de débito que o usuário escolheu usar (dados.cartoesCfg); padrão = o que a planilha sempre teve
  function config(dados) {
    const c = (dados && dados.cartoesCfg) || {};
    const o = { cartoes: Array.isArray(c.cartoes) && c.cartoes.length ? c.cartoes.slice() : ['BTG', 'Nubank'], debito: Array.isArray(c.debito) ? c.debito.slice() : [] };
    if (String(c.assinatura || '').trim()) o.assinatura = String(c.assinatura).trim();   // v1.15 · cartão das assinaturas
    return o;
  }
  const formas = (dados) => { const c = config(dados); return c.cartoes.map((x) => 'Cartão ' + x).concat(c.debito.map((x) => 'Débito ' + x), ['PIX', 'Dinheiro']); };
  function carregar(dados, hoje) {
    const c = garantir(dados);
    const compras = [], idx = {}, cartoes = config(dados).cartoes;
    (dados.gastos || []).forEach((g, lin) => {
      if (!ehCompraCartao(g, dados) || !String(g.idCartao || '').trim()) return;
      const card = cartaoDaForma(g.forma, dados);
      if (!cartoes.some((x) => eqi(x, card))) cartoes.push(card);
      const desc = String(g.desc).trim(), parcela = ehParcela(desc), obs = String(g.obs || '');
      const tags = [];
      if (eqi(String(g.forma).trim(), 'Assinatura')) tags.push('assinatura');
      if (parcela) tags.push('parcela');
      if (String(g.cx || '').trim()) tags.push('caixinha');
      if (+g.valor < 0) tags.push('estorno');
      const x = { id: String(g.idCartao).trim(), lin, data: g.data, desc, valor: r2(+g.valor), card, obs, parcela, tag: tags.join(' · '), pago: 0, snap: r2(+g.valor), temAloc: false };
      idx[x.id] = compras.length; compras.push(x);
    });
    const pags = c.pagamentos.filter((p) => p && p.cod).map((p) => ({ ...p, data: ehData(p.data) ? p.data : hoje, valor: r2(+p.valor || 0), livre: r2(+p.valor || 0), qtd: 0 }));
    const pIdx = {}; pags.forEach((p, i) => { pIdx[p.cod] = i; });
    const alocs = c.alocacoes.filter((a) => a && a.pg && tem(idx, a.id) && tem(pIdx, a.pg));
    alocs.forEach((a) => {
      const x = compras[idx[a.id]], p = pags[pIdx[a.pg]];
      x.pago = r2(x.pago + (+a.valor)); x.temAloc = true; x.snap = r2(+a.snap);
      p.livre = r2(p.livre - (+a.valor)); p.qtd++;
    });
    return { dados, hoje, compras, idx, pags, pIdx, alocs, cartoes };
  }
  const tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const aberto = (x) => r2(x.valor - x.pago);
  const quitada = (x) => Math.abs(aberto(x)) < 0.005;
  const temDiferenca = (x) => x.temAloc && Math.abs(x.snap - x.valor) >= 0.005;
  const cobrada = (S, x) => x.data <= S.hoje || (x.parcela && mesDe(x.data) <= mesDe(S.hoje));
  const credito = (S, card) => r2(S.pags.reduce((s, p) => s + (eqi(p.cartao, card) ? p.livre : 0), 0));
  function esperadoApp(S, card) {
    let s = 0;
    S.compras.forEach((x) => { if (eqi(x.card, card)) s += cobrada(S, x) ? aberto(x) : -x.pago; });
    return r2(s - credito(S, card));
  }
  function resumo(S, card) {
    const mh = mesDe(S.hoje);
    let fatura = 0, pago = 0, ab = 0;
    S.compras.forEach((x) => {
      if (!eqi(x.card, card)) return;
      if (mesDe(x.data) === mh) { fatura += x.valor; pago += x.pago; }
      if (mesDe(x.data) <= mh) ab += aberto(x);
    });
    return { fatura: r2(fatura), pago: r2(pago), aberto: r2(ab), credito: credito(S, card) };
  }
  // Pago do Painel mensal (CtRecalcPago)
  function pagoPorMes(S) {
    const o = {};
    S.compras.forEach((x) => { if (Math.abs(x.pago) >= 0.005) o[mesDe(x.data)] = r2((o[mesDe(x.data)] || 0) + x.pago); });
    S.pags.forEach((p) => { if (Math.abs(p.livre) >= 0.005) o[mesDe(p.data)] = r2((o[mesDe(p.data)] || 0) + p.livre); });
    Object.keys(o).forEach((k) => { if (Math.abs(o[k]) < 0.005) delete o[k]; });
    return o;
  }

  // ---------- gravar (estado -> dados.cartoes) ----------
  function gravar(S) {
    const c = garantir(S.dados), agora = agoraLocal();   // v1.17 · hora local (antes: Greenwich, o dia virava às 21h)
    c.pagamentos = S.pags.map((p) => ({ cod: p.cod, data: p.data, cartao: p.cartao, valor: p.valor, obs: p.obs || '', gravadoEm: p.gravadoEm || agora }));
    c.alocacoes = S.alocs.map((a) => ({ pg: a.pg, id: a.id, valor: r2(+a.valor), snap: r2(+a.snap), em: a.em || agora }));
  }
  function novoCodigo(S) {
    let m = 0;
    S.pags.forEach((p) => { const k = String(p.cod).match(/^P(\d+)$/); if (k && +k[1] > m) m = +k[1]; });
    return 'P' + String(m + 1).padStart(5, '0');
  }
  function novoPagamento(S, card, valor, obs) {
    const p = { cod: novoCodigo(S), data: S.hoje, cartao: card, valor: r2(valor), obs: obs || '', livre: r2(valor), qtd: 0 };
    S.pIdx[p.cod] = S.pags.length; S.pags.push(p);
    return p;
  }
  function novaAlocacao(S, p, x, valor) {
    S.alocs.push({ pg: p.cod, id: x.id, valor: r2(valor), snap: x.valor, em: agoraLocal() });
    x.pago = r2(x.pago + valor); x.temAloc = true; x.snap = x.valor;
    p.livre = r2(p.livre - valor); p.qtd++;
  }
  // Recarrega a partir de dados.cartoes depois de mexer nas alocações
  const recarregar = (S) => { gravar(S); return carregar(S.dados, S.hoje); };

  // CtPagar: paga as compras ids (na ordem dada) com o crédito e depois com "saiu".
  function pagar(S, card, saiu, ids) {
    saiu = r2(+saiu || 0);
    if (saiu < 0) return { ok: false, msg: 'O valor que saiu da conta não pode ser negativo.' };
    if (saiu >= 0.01) novoPagamento(S, card, saiu, '');
    let nPagas = 0, parcial = '';
    for (const id of ids) {
      const x = S.compras[S.idx[id]];
      let falta = aberto(x);
      if (Math.abs(falta) >= 0.005) {
        if (falta < 0) {
          let p = S.pags.find((q) => eqi(q.cartao, card));
          if (!p) p = novoPagamento(S, card, 0, 'estorno');
          novaAlocacao(S, p, x, falta);
        } else {
          while (falta >= 0.005) {
            const p = S.pags.find((q) => eqi(q.cartao, card) && q.livre >= 0.005);
            if (!p) break;
            const v = Math.min(falta, p.livre);
            novaAlocacao(S, p, x, v); falta = r2(falta - v);
          }
          if (falta >= 0.005) { if (x.pago >= 0.005) parcial = x.desc + ' (falta ' + rs(falta) + ')'; break; }
        }
      }
      nPagas++;
    }
    gravar(S);
    let msg = '';
    if (nPagas < ids.length) { msg = 'O dinheiro deu para ' + nPagas + ' de ' + ids.length + (ids.length === 1 ? ' compra.' : ' compras.'); if (parcial) msg += ' Paga em parte: ' + parcial + '.'; }
    return { ok: true, msg };
  }
  function desmarcar(S, id) { S.alocs = S.alocs.filter((a) => a.id !== id); return recarregar(S); }
  function atualizarValor(S, id) {
    const x = S.compras[S.idx[id]];
    let exc = r2(x.pago - x.valor);
    if (x.valor >= 0 && exc > 0) {
      for (let k = S.alocs.length - 1; k >= 0 && exc >= 0.005; k--) {
        const a = S.alocs[k]; if (a.id !== id) continue;
        const v = Math.min(+a.valor, exc); a.valor = r2(a.valor - v); exc = r2(exc - v);
      }
    }
    S.alocs.forEach((a) => { if (a.id === id) a.snap = x.valor; });
    S.alocs = S.alocs.filter((a) => Math.abs(+a.valor) >= 0.005);
    return recarregar(S);
  }
  function voltarValor(S, id) {
    const x = S.compras[S.idx[id]];
    S.dados.gastos[x.lin].valor = x.snap;
    return carregar(S.dados, S.hoje);
  }
  function desfazerPagamento(S, cod) {
    S.alocs = S.alocs.filter((a) => a.pg !== cod);
    S.pags = S.pags.filter((p) => p.cod !== cod);
    return recarregar(S);
  }
  function comprasDoPagamento(S, cod) {
    return S.alocs.filter((a) => a.pg === cod && tem(S.idx, a.id)).map((a) => ({ compra: S.compras[S.idx[a.id]], valor: +a.valor }));
  }

  // ---------- lista do cartão (MontarLista do frm_Cartoes) ----------
  // opts: { tudo, ocultar, futuras }. Devolve itens em ordem de data e a pré-marcação pelo crédito.
  function listaCartao(S, card, opts) {
    opts = opts || {};
    const mh = mesDe(S.hoje);
    let inicio = mh;
    S.compras.forEach((x) => { if (eqi(x.card, card) && mesDe(x.data) < inicio && (!quitada(x) || temDiferenca(x))) inicio = mesDe(x.data); });
    const itens = []; let nOcultas = 0, nPagas = 0;
    S.compras.forEach((x) => {
      if (!eqi(x.card, card)) return;
      const m = mesDe(x.data);
      let entra;
      if (m <= mh) { entra = opts.tudo || m >= inicio; if (!entra) nOcultas++; }
      else entra = opts.futuras || Math.abs(x.pago) >= 0.005;
      if (entra && opts.ocultar && quitada(x) && !temDiferenca(x)) { entra = false; nPagas++; }
      if (entra) itens.push(x);
    });
    itens.sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : a.lin - b.lin));
    const sel = {};
    itens.forEach((x) => { sel[x.id] = quitada(x); });
    let cred = credito(S, card);
    for (const x of itens) {
      if (cred < 0.005) break;
      if (!sel[x.id] && cobrada(S, x) && aberto(x) > 0 && aberto(x) <= cred + 0.004) { sel[x.id] = true; cred -= aberto(x); }
    }
    return { itens, sel, inicio, nOcultas, nPagas };
  }
  // Fatura do mês de uma vez: as compras em aberto do mês m na lista (quantas, quanto falta e se já estão todas marcadas).
  // marcarMes devolve uma cópia da seleção com todas elas marcadas (ou desmarcadas, se já estavam todas).
  function abertosDoMes(itens, m, sel) {
    const l = (itens || []).filter((x) => mesDe(x.data) === m && !quitada(x));
    return { ids: l.map((x) => x.id), n: l.length, total: r2(l.reduce((s, x) => s + aberto(x), 0)), todas: l.length > 0 && l.every((x) => !!(sel && sel[x.id])) };
  }
  function marcarMes(itens, m, sel) {
    const a = abertosDoMes(itens, m, sel), novo = Object.assign({}, sel || {});
    a.ids.forEach((id) => { novo[id] = !a.todas; });
    return novo;
  }
  // Totais do rodapé: novos (marcados agora), volta (desmarcados), crédito usado e "saiu"
  function totais(S, card, itens, sel) {
    let novos = 0, volta = 0, nN = 0, nV = 0;
    itens.forEach((x) => {
      const orig = quitada(x);
      if (sel[x.id] && !orig) { novos += aberto(x); nN++; } else if (!sel[x.id] && orig) { volta += x.pago; nV++; }
    });
    novos = r2(novos); volta = r2(volta);
    const cred = r2(credito(S, card) + volta);
    const usa = Math.max(0, Math.min(novos, cred));
    const saiu = Math.max(0, r2(novos - cred));
    return { novos, volta, nN, nV, cred, usa, saiu };
  }
  // Salvar do painel: desmarcadas voltam ao crédito; marcadas pagam na ordem da data
  function salvar(S, card, itens, sel, saiu) {
    const t = totais(S, card, itens, sel);
    if (t.nN === 0 && t.nV === 0 && !(saiu >= 0.005)) return { S, ok: false, msg: 'Nada para salvar.' };
    itens.forEach((x) => { if (!sel[x.id] && quitada(x)) S = desmarcar(S, x.id); });
    const ids = itens.filter((x) => { const y = S.compras[S.idx[x.id]]; return sel[x.id] && y && !quitada(y); })
      .map((x) => S.compras[S.idx[x.id]]).sort((a, b) => ((aberto(a) < 0) !== (aberto(b) < 0) ? (aberto(a) < 0 ? -1 : 1) : a.data < b.data ? -1 : a.data > b.data ? 1 : a.lin - b.lin)).map((x) => x.id);   // estornos primeiro: o crédito deles ajuda a pagar as compras da mesma fatura
    const r = pagar(S, card, saiu, ids);
    if (!r.ok) return { S, ok: false, msg: r.msg };
    S = carregar(S.dados, S.hoje);
    return { S, ok: true, msg: r.msg || ('Salvo.' + (saiu >= 0.005 ? ' Pagamento de ' + rs(saiu) + ' no ' + card + '.' : '')), erro: !!r.msg };
  }

  // ---------- conferência (candidatos e veredito) ----------
  function guardarCandidatos(t) {
    t.sort((a, b) => a.pri - b.pri || (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
    return t.slice(0, MAX_CAND).map((c) => ({ txt: c.txt, cent: Math.round(c.val * 100) }));
  }
  function candidatosApp(S, card) {
    const t = [], lim = somaDias(S.hoje, -DIAS_CARTAO), lim7 = somaDias(S.hoje, -7), mProx = somaMes(mesDe(S.hoje), 1);
    S.compras.forEach((x) => {
      if (!eqi(x.card, card)) return;
      if (cobrada(S, x)) {
        if (x.data >= lim) t.push({ txt: ddmm(x.data) + ' ' + x.desc + ' ' + rs(x.valor) + ': ainda não apareceu no app', val: -x.valor, data: x.data,
          pri: x.data >= lim7 ? 1 : (x.parcela || x.tag.includes('assinatura')) ? 2 : 3 });
      } else if (mesDe(x.data) <= mProx) t.push({ txt: ddmm(x.data) + ' ' + x.desc + ' ' + rs(x.valor) + ': o app já lançou antes da data', val: x.valor, data: x.data, pri: 4 });
    });
    return guardarCandidatos(t);
  }
  // v1.09 · só o recente pode "ainda não ter entrado/saído": renda e investimento de dias atrás já caíram no banco.
  // A linha automática "Carteira: aportes" nunca é candidata: ela nasce das compras e transferências já feitas.
  // extra: candidatos que o app calcula (ex.: investimento planejado ainda não registrado)
  function candidatosConta(dados, hoje, extra) {
    const t = (extra || []).filter((c) => Math.abs(+c.val || 0) >= 0.005).map((c) => ({ pri: 1, data: hoje, ...c })), mh = mesDe(hoje), limPix = somaDias(hoje, -DIAS_PIX);
    (dados.gastos || []).forEach((g) => {
      if (!ehData(g.data) || !String(g.desc || '').trim()) return;
      const forma = String(g.forma || '').trim() || 'Dinheiro', v = +g.valor || 0, obs = String(g.obs || '').toLowerCase(), desc = String(g.desc).trim();
      if (!v || mesDe(g.data) !== mh) return;
      if (forma === 'Reserva' || forma === 'Investimento') {
        if (!obs.includes('transferido em') && !obs.startsWith('automático:') && g.data >= limPix) t.push({ data: g.data, pri: 1, val: v, txt: ddmm(g.data) + ' ' + desc + ' ' + rs(Math.abs(v)) + (v > 0 ? ': ainda não saiu da conta' : ': ainda não entrou na conta') });
      }
      if (String(g.cx || '').trim() && v > 0 && forma !== 'Reserva' && forma !== 'Investimento' && forma !== 'Assinatura') {   // pago com caixinha: o resgate dela
        t.push({ data: g.data, pri: 1, val: -v, txt: ddmm(g.data) + ' Resgate: ' + String(g.cx).trim() + ' (' + desc + ') ' + rs(v) + ': ainda não entrou na conta' });
      }
      if (forma === 'Reserva' || forma === 'Investimento') { /* acima */
      } else if ((forma === 'PIX' || forma === 'Dinheiro' || /^d[ée]bito\b/i.test(forma)) && tagPlanejado(obs) === 0) {
        if (g.data > hoje) t.push({ data: g.data, pri: 2, val: -v, txt: ddmm(g.data) + ' ' + desc + ' ' + rs(v) + ': já saiu antes da data' });
        else if (g.data >= limPix) t.push({ data: g.data, pri: 3, val: v, txt: ddmm(g.data) + ' ' + desc + ' ' + rs(v) + ': ainda não saiu da conta' });
      }
    });
    (dados.renda || []).forEach((r) => {
      const v = +r.valor || 0;
      if (ehData(r.data) && mesDe(r.data) === mh && r.data <= hoje && r.data >= limPix && v) t.push({ data: r.data, pri: 1, val: -v, txt: ddmm(r.data) + ' ' + r.desc + ' ' + rs(v) + ': ainda não entrou na conta' });
    });
    return guardarCandidatos(t);
  }
  // v1.09 · uma explicação com itens de sinais opostos só vale se eles não forem muito maiores que a diferença
  // (senão 3.111 que "não saiu" menos 3.116 que "não entrou" explicaria qualquer diferença de R$ 4,78)
  const plausivel = (v, idx, alvo) => { const s = idx.map((i) => Math.sign(v[i])); if (s.every((x) => x === s[0])) return true; return idx.reduce((a, i) => a + Math.abs(v[i]), 0) <= 2 * Math.abs(alvo) + 100; };
  function combinar(cand, alvo, tol) { const r = combinar0(cand, alvo, tol); return r.length && plausivel(cand.map((c) => c.cent), r, alvo) ? r : []; }
  function combinar0(cand, alvo, tol) {
    const n = cand.length, v = cand.map((c) => c.cent);
    for (let a = 0; a < n; a++) if (Math.abs(v[a] - alvo) <= tol) return [a];
    for (let a = 0; a < n - 1; a++) for (let b = a + 1; b < n; b++) if (Math.abs(v[a] + v[b] - alvo) <= tol) return [a, b];
    for (let a = 0; a < n - 2; a++) for (let b = a + 1; b < n - 1; b++) for (let c = b + 1; c < n; c++) if (Math.abs(v[a] + v[b] + v[c] - alvo) <= tol) return [a, b, c];
    for (let a = 0; a < n - 3; a++) for (let b = a + 1; b < n - 2; b++) for (let c = b + 1; c < n - 1; c++) for (let d = c + 1; d < n; d++) if (Math.abs(v[a] + v[b] + v[c] + v[d] - alvo) <= tol) return [a, b, c, d];
    return [];
  }
  // Veredito: { sit: Bate | Centavos | Explicada | Sem explicação, dif, txt, exp }
  function veredito(banco, esperado, cand, nome, ultimaVezBateu) {
    const dif = r2(banco - esperado), base = nome ? nome + ' ' + rs(esperado) : '';
    if (Math.abs(dif) < 0.005) return { sit: 'Bate', dif, txt: '✓ Bate' + (base ? ' (' + base + ')' : '') + '.', exp: '' };
    if (Math.abs(dif) <= 1) return { sit: 'Centavos', dif, txt: '✓ Bate, diferença de centavos (' + rs(dif) + (base ? '; ' + base : '') + ').', exp: '' };
    const alvo = Math.round(dif * 100);
    let esc = combinar(cand, alvo, 0);
    if (!esc.length) esc = combinar(cand, alvo, 50);
    if (esc.length) {
      const resto = esc.reduce((s, k) => s - cand[k].cent, alvo);
      const exp = esc.map((k) => cand[k].txt).join('; ');
      return { sit: 'Explicada', dif, exp, txt: 'Diferença ' + rs(dif) + (base ? ' (' + base + ')' : '') + ', explicada por: ' + exp + (Math.abs(resto) >= 1 ? ' (+ ' + rs(Math.abs(resto) / 100) + ' de centavos digitados errado?)' : '') };
    }
    let txt = 'Diferença ' + rs(dif) + ' sem explicação' + (base ? ' (' + base + ')' : '') + ': ' + (dif > 0 ? 'o banco tem mais. Falta lançar uma entrada ou um valor está maior no app.' : 'o banco tem menos. Falta lançar um gasto ou um valor está menor no app.');
    if (ultimaVezBateu) txt += ' Bateu pela última vez em ' + ddmm(ultimaVezBateu) + ': procure no que foi lançado ou pago depois disso.';
    return { sit: 'Sem explicação', dif, txt, exp: '' };
  }
  const OK_SIT = ['Bate', 'Centavos', 'Ajustada'];
  function ultimaVezQueBateu(dados, onde) {
    const l = garantir(dados).conferencias.filter((c) => eqi(c.onde, onde) && OK_SIT.includes(c.sit));
    return l.length ? String(l[l.length - 1].em).slice(0, 10) : '';
  }
  function ultimaConferencia(dados, onde, curto) {
    const l = garantir(dados).conferencias.filter((c) => eqi(c.onde, onde));
    if (!l.length) return '';
    const u = l[l.length - 1], ok = l.filter((c) => OK_SIT.includes(c.sit));
    // v0.95 · versão curta para a tela: { data, ok, txt } (o ícone diz se bateu; a frase longa fica em Conferências)
    if (curto) return { data: ddmm(String(u.em).slice(0, 10)), ok: OK_SIT.includes(u.sit), txt: { Bate: 'bateu', Centavos: 'bateu', Explicada: 'explicada', Ajustada: 'ajustada ' + rs(+u.dif) }[u.sit] || 'diferença ' + rs(+u.dif) };
    const sitTxt = { Bate: 'bateu', Centavos: 'bateu, centavos', Explicada: 'diferença ' + rs(+u.dif) + ' explicada', Ajustada: 'ajustada em ' + rs(+u.dif) }[u.sit] || 'diferença ' + rs(+u.dif) + ' sem explicação';
    let s = 'Última conferência: ' + ddmm(String(u.em).slice(0, 10)) + ' (' + sitTxt + ')';
    if (ok.length && ok[ok.length - 1] !== u) s += '; bateu pela última vez em ' + ddmm(String(ok[ok.length - 1].em).slice(0, 10));
    else if (!ok.length) s += '; ainda não bateu nenhuma vez';
    return s + '.';
  }
  // v1.12 · hora local com o fuso (ex.: 2026-12-22T22:30:05-03:00): o dia (slice 0,10) é o daqui, não o de Greenwich, e new Date() lê igual
  function agoraLocal() {
    const d = new Date(), p = (n) => String(Math.abs(n)).padStart(2, '0'), o = -d.getTimezoneOffset();
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()) + (o >= 0 ? '+' : '-') + p(Math.trunc(o / 60)) + ':' + p(o % 60);
  }
  function gravarConferencia(dados, onde, banco, plan, sit, exp) {
    garantir(dados).conferencias.push({ em: agoraLocal(), onde, banco: r2(banco), plan: r2(plan), dif: r2(banco - plan), sit, exp: String(exp || '').slice(0, 250) });
  }

  // ---------- parcelas (CtParcelas) ----------
  function parcelas(S) {
    const mh = mesDe(S.hoje), g = {}, lista = [];
    S.compras.forEach((x) => {
      if (!x.parcela) return;
      const cm = x.obs.match(/parc\s*:\s*(P\d+)/i), cod = cm ? cm[1] : '';
      const base = x.desc.replace(/\s*\(\s*\d{1,3}\s*\/\s*\d{1,3}\s*\)/g, '').trim();
      const k = cod || '~' + base.toLowerCase() + '|' + x.card;
      let p = g[k];
      if (!p) { p = g[k] = { cod, nome: base, card: x.card, atual: '', valor: 0, restante: 0, fim: '', faltam: 0, adiant: 0, numAt: 0, ids: [] }; lista.push(p); }
      p.ids.push(x.id);
      if (x.data > p.fim) p.fim = x.data;
      const m = x.desc.match(/\(\s*(\d{1,3})\s*\/\s*(\d{1,3})\s*\)/), num = m ? +m[1] : 0, tot = m ? +m[2] : 0;
      if (mesDe(x.data) > mh) {
        p.faltam++; p.restante = r2(p.restante + x.valor);
        if (Math.abs(x.pago) >= 0.005) p.adiant++;
        if (!p.atual) { p.atual = '0/' + tot; p.valor = x.valor; }
      } else {
        (p.ns || (p.ns = [])).push(num); (p.vs || (p.vs = {}))[num] = x.valor;
        if (num >= p.numAt) { p.numAt = num; p.atual = num + '/' + tot; p.valor = x.valor; }
      }
    });
    // v0.95 · antecipadas trazem as últimas para o mês atual: a parcela "atual" é a da sequência sem salto (1/10, não 10/10),
    // e as que vieram adiantadas contam à parte
    lista.forEach((p) => {
      const ns = (p.ns || []).filter((n) => n > 0).sort((a, b) => a - b), vs = p.vs || {}; delete p.ns; delete p.vs;
      if (ns.length < 2) return;
      let fim = ns[0]; for (let i = 1; i < ns.length && ns[i] === fim + 1; i++) fim = ns[i];
      const fora = ns.filter((n) => n > fim).length;
      if (fora && p.faltam) { p.antec = fora; p.atual = fim + '/' + p.atual.split('/')[1]; p.valor = vs[fim]; }
    });
    return lista.filter((p) => p.faltam > 0 || mesDe(p.fim) === mh);
  }
  // v0.61 · falta pagar de todas as compras parceladas: as parcelas dos próximos meses + o que ainda não foi pago da deste mês
  function faltaParcelas(S) {
    const mh = mesDe(S.hoje), porId = {}; S.compras.forEach((x) => { porId[x.id] = x; });
    // v1.12 · parcela futura já paga adiantada (pagamento do cartão que cobriu) não falta mais: conta valor − pago, como a do mês
    return r2(parcelas(S).reduce((s, p) => s + p.ids.reduce((a, id) => { const x = porId[id]; return x && mesDe(x.data) >= mh ? a + Math.max(0, x.valor - (x.pago || 0)) : a; }, 0), 0));
  }

  const api = { config, formas,
    cartaoDaForma, cartaoAssinatura, atribuirIDs, carregar, aberto, quitada, temDiferenca, cobrada, credito, esperadoApp, resumo, pagoPorMes,
    pagar, desmarcar, atualizarValor, voltarValor, desfazerPagamento, comprasDoPagamento, listaCartao, abertosDoMes, marcarMes, totais, salvar,
    candidatosApp, candidatosConta, combinar, veredito, ultimaVezQueBateu, ultimaConferencia, gravarConferencia, parcelas, faltaParcelas, rs,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Cartoes = api;
})(typeof window !== 'undefined' ? window : globalThis);
