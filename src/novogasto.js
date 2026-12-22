// Novo gasto — porte do comportamento do frm_NovoGasto (sugestões, Precisava? por voto, tipos, gravação).
// Puro: recebe os dados e o que foi digitado; as perguntas Sim/Não vêm de opc.confirmar(msg).
(function (root) {
  'use strict';
  const no = typeof module !== 'undefined' && module.exports;
  const M = () => (no ? require('./engine.js') : root.Motor);
  const Au = () => (no ? require('./auto.js') : root.Auto);
  const Vi = () => (no ? require('./virada.js') : root.Virada);
  const Ac = () => (no ? require('./acertos.js') : root.Acertos);
  const Pa = () => (no ? require('./parcelas.js') : root.Parcelas);

  const T = { VISTA: 'À vista', PARC: 'Parcelado no cartão', REEMB: 'Reembolso recebido', DIVIDIDO: 'Dividido (me devem uma parte)', DEVO: 'Alguém pagou por mim (devo)', GANHO: 'Entrada (ganhei)' };
  const PREF_CX = 'Da caixinha: ';
  // padrão = os cartões padrão da configuração; a tela troca pelos cartões configurados (Cartoes.formas)
  const FORMAS = (() => { try { const C = no ? require('./cartoes.js') : root.Cartoes; return C.config({}).cartoes.map((c) => 'Cartão ' + c).concat(['PIX', 'Dinheiro']); } catch (e) { return ['PIX', 'Dinheiro']; } })();
  const PESO = 0.8, PESO_GRUPO = 0.9, PCT_GRUPO = 0.75, SEM_GRUPO = 'Sem grupo';

  const norm = (s) => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const base = (s) => String(s || '').replace(/\s*\(\s*\d{1,3}\s*\/\s*\d{1,3}\s*\)\s*$/, '').trim();
  const dataOk = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
  const brl = (v) => (v < 0 ? '−' : '') + 'R$ ' + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const nf2 = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const ddmm = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);

  const lerValor = (x) => M().lerValor(x);

  // PrepararAutocompletar
  function preparar(dados) {
    const G = Vi().criarGrupos(dados), hist = new Map(), resp = new Map(), respG = new Map(), ult = new Map();
    const junta = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
    (dados.gastos || []).forEach((g) => {
      if (M().tagPlanejado(g.obs) > 0) return;
      const valor = +g.valor || 0, forma = String(g.forma || '').trim(), d = valor < 0 ? '' : base(g.desc);
      if (d.length < 2 || !(forma === 'Dinheiro' || forma === 'PIX' || forma.startsWith('Cartão') || /^d[ée]bito\b/i.test(forma))) return;
      const k = d.toLowerCase(), pv = String(g.precisava || '').trim(), ok = dataOk(g.data) && String(g.desc || '').trim() !== '';
      if (ok && (pv === 'Sim' || pv === 'Não')) {
        junta(resp, k, { data: g.data, r: pv });
        const gr = G.grupoDe(g.desc, g.obs);
        if (gr) junta(respG, gr.toLowerCase(), { data: g.data, r: pv });
      }
      if (valor > 0 && ok) { junta(ult, k, valor); if (ult.get(k).length > 3) ult.get(k).shift(); }
      const h = hist.get(k);
      if (h) { h.desc = d; h.forma = forma; h.usos++; } else hist.set(k, { desc: d, forma, usos: 1 });
    });
    return { G, hist, resp, respG, ult };
  }

  function sugestoes(H, texto) {
    const t = norm(texto);
    if (t.length < 2) return [];
    const l = [];
    H.hist.forEach((h) => { const n = norm(h.desc); if (n.includes(t)) l.push({ d: h.desc, p: h.usos + (n.startsWith(t) ? 100000 : 0) + (n === t ? 1000000 : 0) }); });
    return l.sort((a, b) => b.p - a.p).slice(0, 8).map((x) => x.d);
  }

  // VotoPrecisava: mais recente pesa 1, cada anterior × peso; empate = a mais recente
  function voto(lista, peso, minPct, minN, hoje) {
    const l = lista.slice().sort((a, b) => b.data.localeCompare(a.data));
    let w = 1, sim = 0, nao = 0, usados = 0, nSim = 0, r = '';
    for (const x of l) {
      if (x.data > hoje) continue;
      if (!usados) r = x.r;
      usados++;
      if (x.r === 'Sim') { sim += w; nSim++; } else nao += w;
      w *= peso;
      if (w < 0.001) break;
    }
    if (!usados || usados < minN) return null;
    if (sim > nao) r = 'Sim'; else if (nao > sim) r = 'Não';
    if ((r === 'Sim' ? sim : nao) / (sim + nao) < minPct) return null;
    return { r, texto: (r === 'Sim' ? 'essencial em ' + nSim : 'escolha em ' + (usados - nSim)) + ' de ' + usados };
  }

  const grupoDe = (H, desc, obs) => H.G.manual(obs) || H.G.classificar(String(desc || '').trim());
  // PrecisavaPeloTexto: pela descrição; descrição nova = pelo grupo (≥ 75% e 3+ respostas)
  function sugerirPrecisava(H, desc, obs, hoje) {
    const k = base(desc).toLowerCase();
    if (k.length < 2) return null;
    if (H.resp.has(k)) {
      const v = voto(H.resp.get(k), PESO, 0, 0, hoje);
      if (v) return { r: v.r, dica: 'Pelo histórico: ' + v.texto + ' (os recentes pesam mais).' };
    }
    const g = grupoDe(H, desc, obs);
    if (g && g !== SEM_GRUPO && H.respG.has(g.toLowerCase())) {
      const v = voto(H.respG.get(g.toLowerCase()), PESO_GRUPO, PCT_GRUPO, 3, hoje);
      if (v) return { r: v.r, dica: 'Pelo grupo ' + g + ': ' + v.texto + '.' };
    }
    return null;
  }

  // MostrarValoresAnteriores: os 3 últimos; os três iguais = preenche sozinho
  function valoresAnteriores(H, desc) {
    const l = H.ult.get(base(desc).toLowerCase());
    if (!l || !l.length) return null;
    const repetido = l.length >= 3 && l.every((v) => Math.abs(v - l[l.length - 1]) < 0.005);
    return { repetido: repetido ? l[l.length - 1] : null, texto: 'Últimos de ' + String(desc).trim() + ': R$ ' + l.slice().reverse().map(nf2).join(' · ') + (repetido ? '  ·  valor repetido: já preenchido' : '') };
  }

  function ultimoLancamento(dados, hoje) {
    if (dados.ultimoLanc) return dados.ultimoLanc;
    let m = null;
    (dados.gastos || []).forEach((g) => {
      if (M().tagPlanejado(g.obs) > 0 || !dataOk(g.data) || g.data > hoje || !(g.valor > 0) || M().tipoMovimento(g.forma) !== 'Consumo') return;
      if (!m || g.data >= m.data) m = g;
    });
    return m ? m.desc + ' · ' + brl(m.valor) + ' · ' + m.forma + ' · ' + ddmm(m.data) : '';
  }

  // ConfirmarSeAssinaturaDuplicada
  function assinaturaDuplicada(dados, desc, data) {
    const nd = norm(base(desc));
    if (nd.length < 4) return null;
    for (const c of dados.assinaturas || []) {
      const nn = norm(c.nome);
      if (nn.length < 4 || !c.ativa || !(nd.includes(nn) || nn.includes(nd))) continue;
      const g = (dados.gastos || []).find((x) => x.forma === 'Assinatura' && String(x.data).slice(0, 7) === data.slice(0, 7) && norm(x.desc) === nn);
      if (g) return { nome: String(c.nome).trim(), data: g.data, valor: +g.valor };
    }
    return null;
  }

  const dias = (a, b) => Math.abs((Date.parse(a) - Date.parse(b)) / 86400000);
  function provisoes(dados) {
    const itens = new Map(Au().lista(dados).map((i) => [+i.id, i]));
    return (dados.gastos || []).map((g) => ({ g, id: M().tagPlanejado(g.obs) })).filter((x) => x.id > 0 && dataOk(x.g.data) && +x.g.valor > 0 && itens.has(x.id)).map((x) => ({ ...x, it: itens.get(x.id) }));
  }
  // PlanProvisaoPelaDescricao (mesmo mês: nome igual ou palavra do item na descrição) — liga sozinho
  function provisaoPelaDescricao(dados, desc, data) {
    const t = norm(desc);
    let m = null;
    if (t.length < 2) return null;
    provisoes(dados).forEach(({ g, id, it }) => {
      const pal = norm(it.palavra || it.nome);
      if (g.data.slice(0, 7) !== data.slice(0, 7) || !(t === norm(it.nome) || (pal && t.includes(pal)))) return;
      const dif = dias(g.data, data);
      if (!m || dif < m.dif) m = { dif, id, nome: it.nome, valor: +g.valor, data: g.data };
    });
    return m;
  }
  // PlanCandidatoParaGasto (±15 dias, valor ±30%, sem ser de outro grupo) — pergunta
  function provisaoCandidata(dados, H, desc, data, valor, obs) {
    const t = norm(desc), limpo = (g) => (g === SEM_GRUPO ? '' : g || '');
    const gg = limpo(grupoDe(H, desc, obs));
    let m = null;
    provisoes(dados).forEach(({ g, id, it }) => {
      const dif = Math.abs(valor - g.valor);
      if (dias(g.data, data) > 15 || dif > 0.3 * g.valor || (m && dif >= m.dif)) return;
      const gp = limpo(H.G.grupoDe(g.desc, g.obs)), gr = limpo(H.G.classificar(it.nome)), pal = norm(it.palavra || it.nome);
      if (gg && (gp || gr) && gg.toLowerCase() !== gp.toLowerCase() && gg.toLowerCase() !== gr.toLowerCase()) return;
      if (pal && t.includes(pal)) return;
      m = { dif, id, nome: it.nome, valor: +g.valor, data: g.data };
    });
    return m;
  }

  // btnSalvar_Click. f = { tipo, data, desc, valor (texto), prec ('Sim'|'Não'|'Inv'|''), forma, parcelas, obs,
  //   quem, parte (texto), pagouEm, saiuCx (texto), restoDevolvem }
  // Devolve { erro, campo } | { cancelado } | { ok, resumo, semGrupo }. opc.confirmar(msg) -> bool
  function gravar(dados, f, hoje, opc) {
    const confirmar = (opc && opc.confirmar) || (() => false);
    const erro = (msg, campo) => ({ erro: msg, campo });
    // caixinha: f.cx (v0.39); "Da caixinha: X" no Tipo ainda vale (versões antigas da tela)
    const t0 = f.tipo || T.VISTA, cx = t0.startsWith(PREF_CX) ? t0.slice(PREF_CX.length).trim() : String(f.cx || '').trim();
    const tipo = t0.startsWith(PREF_CX) ? T.VISTA : t0;
    const acerto = tipo === T.DIVIDIDO || tipo === T.DEVO, inv = f.prec === 'Inv', desc = String(f.desc || '').trim();
    const r2 = M().r2;
    if (!M().dataValida(f.data)) return erro('Confira a data: o ano tem quatro números, como 2026.', 'data');
    if (!desc) return erro('Preencha a descrição.', 'desc');
    if (!f.prec && tipo !== T.GANHO) return erro('Escolha Essencial ou Escolha (ou Investimento, em Mais opções).');
    if (cx && tipo !== T.VISTA) return erro('Pago com caixinha: só para compra à vista.');
    if ((tipo === T.REEMB || cx || acerto) && inv) return erro('Reembolso, compra da caixinha e acertos não são investimento: responda Sim ou Não.');
    if (tipo === T.PARC && !String(f.forma).startsWith('Cartão')) return erro('Compra parcelada: escolha um cartão de crédito.');
    let valor = lerValor(f.valor);
    if (!isFinite(valor)) return erro('Valor inválido.', 'valor');
    valor = r2(valor);
    if (!valor) return erro('O valor não pode ser zero.', 'valor');
    const obsUsuario = String(f.obs || '').trim();

    if (tipo === T.GANHO) {
      if (valor < 0) return erro('Entrada: digite o valor positivo (quanto você recebeu).', 'valor');
      (dados.ganhos = dados.ganhos || []).push({ data: f.data, desc, valor, obs: obsUsuario, tipo: 'Outra entrada' });
      return { ok: true, resumo: desc + ' · ' + brl(valor) + ' · ' + ddmm(f.data) + ' · entrada (fora da renda e dos gastos)' };
    }
    if (tipo === T.REEMB) valor = -Math.abs(valor);
    else if (valor < 0) {
      if (cx || acerto) return erro('Digite o valor positivo.', 'valor');
      if (!confirmar('Valor negativo: ' + brl(valor) + '\n\nPara reembolso, use o Tipo "Reembolso recebido". Gravar negativo mesmo assim?')) return { cancelado: true };
    }
    if (valor > 0 && !inv) {
      const a = assinaturaDuplicada(dados, desc, f.data);
      if (a && !confirmar('A assinatura "' + a.nome + '" já está lançada em ' + ddmm(a.data) + ' (' + brl(a.valor) + '), e ela é cobrada sozinha no cartão.\n\nLançar "' + desc + '" mesmo assim?')) return { cancelado: true };
    }

    // caixinha: quanto saiu dela; o resto é compra normal
    let valorCx = 0, resto = 0, comAcerto = acerto;
    if (cx) {
      valorCx = String(f.saiuCx || '').trim() === '' ? valor : r2(lerValor(f.saiuCx));
      if (!(valorCx > 0 && valorCx <= valor + 0.004)) return erro('Da caixinha: digite um valor entre R$ 0,01 e ' + brl(valor) + '.', 'saiuCx');
      valorCx = Math.min(valorCx, valor);
      resto = r2(valor - valorCx);
      if (resto >= 0.01 && f.restoDevolvem) comAcerto = true;
    }
    let quem = '', parte = 0, pagouEm = '';
    if (comAcerto) {
      quem = String(f.quem || '').trim();
      if (!quem) return erro('Diga o nome da pessoa.', 'quem');
      if (tipo === T.DIVIDIDO && lerValor(f.parte) > valor + 0.004) return erro('A parte não pode passar do valor da compra.', 'parte');   // v1.18
      const sugerida = cx ? resto : tipo === T.DIVIDIDO ? r2(valor / 2) : valor;
      parte = String(f.parte || '').trim() === '' ? sugerida : r2(lerValor(f.parte));
      if (!(parte > 0)) return erro('Digite o valor da parte, ex.: 42,50', 'parte');
      if (tipo !== T.DEVO && f.pagouEm) {
        if (!M().dataValida(f.pagouEm) || f.pagouEm > hoje) return erro('O pagamento não pode ser depois de hoje.', 'pagouEm');
        pagouEm = f.pagouEm;
      }
    }

    const forma = inv ? 'Investimento' : tipo === T.DEVO ? 'PIX' : f.forma;
    const n = tipo === T.PARC ? Math.max(1, Math.min(48, +f.parcelas || 1)) : 1;
    const parcelado = n > 1;
    // v1.15 · cada parcela precisa de pelo menos 1 centavo (R$ 0,10 em 12x deixava a última negativa)
    if (parcelado && Math.round(Math.abs(cx ? valorCx : valor) * 100) < n) return erro('Valor pequeno demais para ' + n + ' parcelas: cada uma precisa de pelo menos R$ 0,01.', 'valor');
    let obs = obsUsuario;
    if (tipo === T.REEMB) obs = ('reembolso ' + obs).trim();
    if (parcelado) obs = Pa().obsComCodigo(obs, Pa().proximoCodigo(dados));

    let plan = null;
    if (tipo === T.VISTA && valor > 0 && !inv && !cx) {
      plan = provisaoPelaDescricao(dados, desc, f.data);
      if (!plan) {
        const c = provisaoCandidata(dados, preparar(dados), desc, f.data, valor, obs);
        if (c && confirmar('Este gasto é o programado "' + c.nome + '" (' + brl(c.valor) + ' em ' + ddmm(c.data) + ')?\n\nOK: a provisão sai e o gasto conta como realizado.')) plan = c;
      }
      if (plan) obs = (obs ? obs + '; ' : '') + 'planejado #' + plan.id;
    }

    // GravarLancamento: Assinatura, Reserva e Investimento gravam "—" no Precisava?
    const grava = (data, d, v, prec, fm, o, c) => { const g = { data, desc: String(d).trim(), valor: r2(v), precisava: ['Assinatura', 'Reserva', 'Investimento'].includes(fm) ? '—' : prec === 'Sim' || prec === 'Não' ? prec : '', forma: fm, obs: o, idCartao: '' }; if (c) g.cx = c; dados.gastos.push(g); };
    const nomeCx = cx ? ((dados.caixinhas || []).find((c) => String(c.nome || '').trim().toLowerCase() === cx.toLowerCase()) || { nome: cx }).nome.trim() : '';
    const principal = cx ? valorCx : valor;
    let cada = r2(principal / n);
    if (n > 1 && r2(principal - cada * (n - 1)) < 0.01) cada = Math.floor(principal * 100 / n + 1e-6) / 100;   // v1.18 · valor pequeno em muitas vezes: a última saía zero ou negativa
    for (let i = 1; i <= n; i++) {
      const mes = M().somaMes(f.data.slice(0, 7), i - 1), dia = Math.min(+f.data.slice(8), M().diasNoMes(mes));
      grava(mes + '-' + String(dia).padStart(2, '0'), parcelado ? desc + ' (' + i + '/' + n + ')' : desc,
        parcelado && i === n ? principal - cada * (n - 1) : cada, f.prec, forma, obs, nomeCx);
    }
    if (cx && resto >= 0.01) grava(f.data, desc, resto, f.prec, forma, obs);
    let msgAcerto = '';
    if (comAcerto) msgAcerto = Ac().novo(dados, tipo === T.DEVO ? Ac().PAGAR : Ac().RECEBER, f.data, desc, quem, parte, f.prec, pagouEm, hoje);
    dados.gastos.sort((a, b) => (a.data || '').localeCompare(b.data || ''));
    if (plan) Au().sincronizarPlanejados(dados, hoje);

    let resumo = desc + ' · ' + brl(valor) + (parcelado ? ' em ' + n + 'x' : '') + ' · ' + forma + ' · ' + ddmm(f.data) +
      ' · ' + (inv ? 'investimento' : f.prec === 'Sim' ? 'essencial' : f.prec === 'Não' ? 'escolha' : 'precisava: ' + f.prec) + (tipo === T.REEMB ? ' · reembolso' : '') + (cx ? ' · ' + brl(valorCx) + ' da caixinha ' + cx : '');
    if (comAcerto) resumo += msgAcerto ? ' · acerto NÃO gravado: ' + msgAcerto : tipo === T.DEVO ? ' · a pagar ' + brl(parte) + ' a ' + quem : pagouEm ? ' · ' + quem + ' já pagou ' + brl(parte) : ' · ' + brl(parte) + ' a receber de ' + quem;
    if (plan) resumo += ' · provisão ' + plan.nome + ' (' + ddmm(plan.data) + ') saiu';
    if (f.data > hoje && tipo !== T.PARC) resumo += ' · agendado: entra no consumo e no Ritmo em ' + ddmm(f.data);
    dados.ultimoLanc = resumo;
    const G = Vi().criarGrupos(dados);
    return { ok: true, resumo, semGrupo: !inv && tipo !== T.REEMB && !G.manual(obsUsuario) && G.classificar(desc) === SEM_GRUPO };
  }

  const api = { T, PREF_CX, FORMAS, lerValor, base, preparar, sugestoes, voto, sugerirPrecisava, grupoDe, valoresAnteriores, ultimoLancamento, assinaturaDuplicada, provisaoPelaDescricao, provisaoCandidata, gravar };
  if (no) module.exports = api; else root.NovoGasto = api;
})(typeof window !== 'undefined' ? window : globalThis);
