// Tela Aporte da Carteira (Calcular aporte, Aportar, remessa) — funcional, sem design final.
(function (root) {
  'use strict';
  const Ap = () => (typeof module !== 'undefined' && module.exports ? require('./aporte.js') : root.Aporte);
  const Ca = () => (typeof module !== 'undefined' && module.exports ? require('./carteira.js') : root.Carteira);
  const nf = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rs = (v) => 'R$ ' + nf.format(v);
  const ler = (s) => root.Motor.lerValor(s);
  const dm = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(iso || '') ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(2, 4) : String(iso || ''));
  const pc = (x) => (x * 100).toFixed(1).replace('.', ',') + '%';
  const st = { nota: '', resp: [], msg: '', f: null, q: {}, rem: { env: '', rec: '', data: '', ed: -1 }, ext: false, tr: { valor: '', data: '' } };
  // v0.61: sem um aporte em andamento, "Quanto vou aportar" já vem com o investimento planejado do mês (aba Renda), editável
  const planejado = (E) => { const p = E && E.res && E.res.plano && E.res.plano[E.hoje.slice(0, 7)]; return p && p.inv > 0.5 ? p.inv : 0; };
  // v1.05 · Rendimento R$ = dinheiro já na corretora. Num aporte novo vem o saldo estimado na corretora (rendimento que sobrou e
  // o transferido ainda não comprado), não o último valor digitado, para o mesmo dinheiro não ser descontado duas vezes.
  // v1.10 · sem estimativa automática: o saldo da corretora oscila com as cotações, então você confere e digita 1x por mês
  function rendInicial(D, c) {
    if (D.carteiraPlano) return D.carteiraPlano.rendBR || c.rendBR || '';
    return '';
  }
  // v1.21 · "Quanto vou investir" vem do planejado do mês e acompanha quando ele muda, enquanto você não digitar outro valor
  // (antes o campo ficava com o de quando a tela abriu e a nota embaixo mostrava o novo)
  function acompanhaPlano(D, E) {
    if (!E || !D || D.carteiraPlano) return;
    const v = planejado(E), t = v ? String(v.toFixed(2)).replace('.', ',') : '';
    if (st.f && t && st.fPlano && t !== st.fPlano && st.f.aporte === st.fPlano) st.f.aporte = t;
    st.fPlano = t || st.fPlano;
  }
  function cfg(D, E) { acompanhaPlano(D, E); if (!st.f) { const c = (D.carteira && D.carteira.cfg) || {}, pl = D.carteiraPlano ? 0 : planejado(E); st.f = { aporte: pl ? String(pl.toFixed(2)).replace('.', ',') : c.aporte || '', minimo: c.minimo === undefined ? 1 : c.minimo, rendBR: rendInicial(D, c), rendUS: c.rendUS || '', minRem: c.minRem === undefined ? 500 : c.minRem, minBTC: c.minBTC === undefined ? 200 : c.minBTC, folga: c.folga === undefined ? 30 : c.folga }; } return st.f; }
  const Pal_ = () => root.Paleta || (typeof require !== 'undefined' ? require('./graf.js').Paleta : null);
  // v1.03 · a prévia "Como o aporte encaixa nas metas" usa o mesmo Aporte.calcular do botão Calcular
  // (rendimento parado, custo e mínimo de remessa, mínimo por ativo e cotas inteiras), então os números batem.
  // Devolve null se não der para calcular; aí a prévia cai na estimativa simples por classe.
  function previa(a, D, f) {
    D = D || st.D; f = f || st.f; if (!D || !D.carteira) return null;
    const n = (k) => { const v = f ? root.Motor.lerValor(f[k]) : 0; return isFinite(v) ? v : 0; };
    const p = { aporte: Math.max(0, +a || 0), minimo: n('minimo'), rendBR: n('rendBR'), rendUS: n('rendUS'), minRem: n('minRem'), minBTC: n('minBTC'), folga: n('folga') };
    let r; try { r = Ap().calcular(D, p); } catch (e) { return null; }
    if (!r || r.erro) return p.aporte > 0 ? null : { porClasse: {}, extEnviar: 0, extValor: 0, rendBR: p.rendBR, custoRem: 0, semRemessa: false, minRem: p.minRem };
    const porClasse = {};
    r.linhas.forEach((l) => { const k = String(l.classe).trim().toLowerCase(); porClasse[k] = (porClasse[k] || 0) + l.aporte; });
    return { porClasse, extEnviar: r.extEnviar, extValor: r.extValor, rendBR: p.rendBR, custoRem: r.custoRem, semRemessa: !!r.semRemessa, minRem: p.minRem };
  }
  function tela(C) {
    const E = C.E, esc = C.esc; if (!E.res) return '';
    const D = E.dados, f = cfg(D, E), P = D.carteiraPlano, pl = planejado(E);
    st.D = D;
    const gear = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
    let h = `<div class="sl apo"><div class="sh-top"><h1 class="sl-t">Aporte do mês</h1><button class="sh-gear ${st.cfg ? 'on' : ''}" data-ap="cfg" aria-label="Ajustes e notas" data-tip="Ajustes e notas">${gear}</button></div>`;
    if (!D.carteira) return h + '<p>A carteira ainda está vazia.</p></div>';
    const cor = {}; try { root.Carteira.calcular(D).classes.forEach((c, i) => { cor[c.classe] = Pal_().cor(i); }); } catch (e) { /* sem cores */ }
    if (st.msg) h += `<div class="apo-msg">${esc(st.msg)}</div>`;
    const campo = (k, t, ic) => `<label class="apo-f"><span>${t}</span><input inputmode="decimal" data-apin="${k}" value="${esc(f[k])}"></label>`;
    // v1.11 · o mês em 4 passos, de cima para baixo: atualizar a carteira, calcular, transferir e comprar
    const ok = (b) => `<span class="apo-st${b ? ' ok' : ''}">${b ? '✓ feito' : 'a fazer'}</span>`;
    const passo = (n, t, estado, corpo, off) => `<section class="apo-passo${off ? ' off' : ''}"><div class="apo-pn"><b class="apo-num">${n}</b><b class="apo-pt1">${t}</b>${estado || ''}</div>${corpo}</section>`;
    const cq = D.carteira.cotEm, quando = cq ? new Date(cq).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
    // 1 · carteira: as cotações atualizam sozinhas e a qualquer hora; o que está parado nas corretoras você digita a cada aporte
    h += passo(1, 'Atualizar a carteira', P ? ok(true) : '', `<div class="apo-ac"><span class="det apo-cq">${quando ? 'Cotações de ' + esc(quando) : 'Cotações ainda não buscadas'}</span><button class="btn" data-cot="1">Atualizar cotações</button></div>
      <div class="apo-g">${campo('rendBR', 'Parado na corretora (R$)')}${campo('rendUS', 'Parado lá fora (US$)')}</div>
      <small class="det">Confira nas corretoras a cada aporte o que ficou sem investir e digite aqui. O Calcular usa esse dinheiro antes do que sai da conta.</small>`);
    // 2 · calcular
    h += passo(2, 'Calcular', P ? ok(true) : '', `<div class="apo-q"><label class="apo-f grande"><span>Quanto vou investir (R$)</span><input inputmode="decimal" data-apin="aporte" value="${esc(f.aporte)}" placeholder="0,00"></label>
      <label class="apo-f apo-fol"><span>Folga (R$)</span><input inputmode="decimal" data-apin="folga" value="${esc(f.folga)}"></label></div>
      <div class="apo-ac"><button class="btn pri" data-ap="calc">${P ? 'Recalcular' : 'Calcular'}</button>${P ? '<button class="btn" data-ap="limpar">Descartar</button>' : ''}</div>
      <small class="det">${pl ? `Planejado para ${esc(C.mesCurto(E.hoje.slice(0, 7)))}: ${rs(pl)} (aba Renda). ` : ''}A folga fica sem comprar no Brasil e lá fora, para a compra não passar do que você transferiu se a cotação subir. O BTC não leva folga.</small>`);
    // v0.79 · prévia por classe (recolhida): arrastar a moeda escolhe o aporte e cada classe enche o que falta para a meta
    try {
      const K = root.Carteira.calcular(D), cl = K.classes.filter((c) => c.meta > 0), ap0 = ler(f.aporte) || pl || 0;
      if (!P && cl.length && K.totalAtivos > 0) {
        const mx = Math.max(2000, Math.ceil(Math.max(ap0 * 2, 3000) / 1000) * 1000);
        const j = { tot: K.totalAtivos, max: mx, ap: ap0, cl: cl.map((c) => [c.classe, c.meta, c.atual, cor[c.classe] || 'var(--acento)']) };
        h += `<details class="apo-sec apo-pvd"><summary>Como o aporte encaixa nas metas</summary><section class="apo-prev" data-mi="ap" data-j="${esc(JSON.stringify(j))}"><div class="ap-lt"><b>Por classe</b><b class="ap-v"></b></div>
          <div class="ap-s" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="${mx}" aria-label="Valor do aporte: arraste a moeda"><div class="ap-tr"><i class="ap-p"></i></div><b class="ap-k" aria-hidden="true">${root.IconesSvg ? root.IconesSvg.svg('invest', 'ic', 2) : ''}</b></div>
          <div class="ap-l"></div><small class="ap-cap det"></small><small class="det">Mesma conta do Calcular. Quanto comprar de cada ativo sai no Calcular.</small></section></details>`;
      }
    } catch (e) { /* sem prévia */ }
    // 3 · transferir: o total do aporte repartido pelas corretoras
    const T = P ? Ap().transferirPorCorretora(D) : null;
    if (!T) h += passo(3, 'Transferir', '', '<small class="det">Depois do Calcular, aparece quanto mandar para cada corretora.</small>', true);
    else {
      const lin = (rot, x, extra) => x.precisa < 0.5 && x.feito < 0.5 ? '' : `<div class="apo-trl${x.falta < 0.5 ? ' ok' : ''}"><span>${rot}</span><b>${x.falta < 0.5 ? '✓ ' + rs(x.feito) : rs(x.falta)}</b>${extra || ''}</div>`;
      const TRp = (D.carteiraTransferencias || []).map((t, i) => ({ ...t, i })).filter((t) => t.aporte === P.nome);
      const falta = T.br.falta + T.cripto.falta + T.exterior.falta, cor0 = st.tr.cor || (T.br.falta < 0.5 && T.cripto.falta > 0.5 ? 'cripto' : 'br');
      const sug = cor0 === 'cripto' ? T.cripto.falta : T.br.falta;
      h += passo(3, 'Transferir', ok(falta < 0.5), `<div class="apo-pt"><b>Total do aporte</b><span>${rs(T.total)}</span></div>
        ${lin('Brasil (ações e FIIs)', T.br)}${lin('Cripto (BTC)', T.cripto)}${lin('Exterior (remessa)', T.exterior, T.exterior.falta >= 0.5 ? '<button class="btn" data-acao="remessas">Registrar</button>' : '')}
        ${T.br.falta + T.cripto.falta >= 0.5 ? `<div class="apo-ac"><select data-apin="tr.cor" aria-label="Corretora"><option value="br"${cor0 === 'br' ? ' selected' : ''}>Brasil</option><option value="cripto"${cor0 === 'cripto' ? ' selected' : ''}>Cripto</option></select><input inputmode="decimal" data-apin="tr.valor" placeholder="${sug > 0 ? nf.format(sug) : '0,00'}" value="${esc(st.tr.valor)}" aria-label="Valor transferido"><input type="date" data-apin="tr.data" value="${esc(st.tr.data || E.hoje)}" aria-label="Data"><button class="btn pri" data-ap="transf">Transferi</button></div>` : ''}
        ${TRp.map((t) => `<div class="apo-tr"><span>${esc(dm(t.data))} · ${t.corretora === 'cripto' ? 'Cripto' : 'Brasil'} · ${rs(+t.valor || 0)}</span><button class="btn" data-ap="transfapaga:${t.i}">Apagar</button></div>`).join('')}
        <small class="det">O que você transfere é o que sai do Na conta.${T.br.precisa > 0.5 && P.rendBR > 0.5 ? ` No Brasil já desconta os ${rs(P.rendBR)} parados lá.` : ''}</small>`);
    }
    // 4 · comprar: só a quantidade
    if (!P) h += passo(4, 'Comprar', '', '<small class="det">Depois do Calcular, aparece o que comprar de cada ativo.</small>', true);
    else {
      const feitos = P.linhas.filter((l) => l.feito).length, tot = P.linhas.length, pc = tot ? feitos / tot * 100 : 0;
      let corpo = `<div class="apo-pt"><b>${feitos === tot ? 'Aporte concluído' : 'Digite a quantidade comprada e confirme'}</b><span class="${feitos === tot ? 'ok' : ''}">${feitos}/${tot}</span></div><div class="apo-bar"><i style="width:${pc.toFixed(0)}%"></i></div>`;
      if (P.semRemessa) corpo += P.extValor > 0.5 && P.rendUS > 0
        ? `<p class="apo-msg">Sem remessa este mês: o envio ficaria abaixo do mínimo. Lá fora você compra só com os US$ ${nf.format(P.rendUS)} parados (${rs(P.extValor)}); o resto foi para o Brasil.</p>`
        : '<p class="apo-msg">A remessa ficou abaixo do mínimo: o exterior ficou sem aporte e o valor foi para o Brasil.</p>';
      corpo += '<div class="apo-lista">' + P.linhas.map((l) => {
        const c = cor[l.classe] || 'var(--acento)', ph = esc(l.inteiro || l.preco > 0 ? l.comprar.replace(/ unidades?/, '') : nf.format(l.aporte));
        return `<div class="apo-c${l.feito ? ' feito' : ''}" style="--cor:${c}"><div class="apo-ct"><div><b>${esc(l.ticker)}${l.exterior ? ' ' + (root.IconesSvg ? root.IconesSvg.svg('globo', 'ic ic-in') : '') : ''}</b><small><i></i>${esc(l.classe)}</small></div><div class="apo-v"><b>${esc(l.comprar)}</b><small>${rs(l.aporte)}</small></div></div>` +
          (l.feito ? `<div class="apo-ok">✓ comprado ${l.qtdFeita !== undefined && l.preco > 0 ? esc(root.Motor.fmtQtd(l.qtdFeita)) : rs(l.valorFeito)} <button class="btn" data-ap="desfaz:${esc(l.ticker)}">Desfazer</button></div>`
            : `<div class="apo-ac"><input inputmode="decimal" placeholder="${ph}" data-apin="q.${esc(l.ticker)}" value="${esc(st.q[l.ticker] !== undefined ? st.q[l.ticker] : l.rascunho || '')}" aria-label="${l.preco > 0 ? 'Quantidade' : 'Valor'}">` +
              `<button class="btn pri" data-ap="aportar:${esc(l.ticker)}">Confirmar</button></div>` +
              (l.rascunho ? `<small class="apo-ras">Aguardando a corretora: ${esc(l.rascunho)}${l.preco > 0 ? '' : ' (R$)'}, anotado em ${esc(dm(l.rascunhoEm))}. Confirme quando a ordem entrar.</small>` : '')) + '</div>';
      }).join('') + '</div>';
      h += passo(4, 'Comprar', ok(feitos === tot), corpo);
    }
    // histórico (recolhido): todas as transferências e as remessas, com Apagar
    { const TR = (D.carteiraTransferencias || []).map((t, i) => ({ ...t, i })).sort((x, y) => (y.data || '').localeCompare(x.data || '')), R = D.carteiraRemessas || [];
      if (TR.length || R.length) h += `<details class="apo-sec apo-hist"><summary>Histórico de transferências e remessas <small>${TR.length + R.length}</small></summary>
        ${TR.map((t) => `<div class="apo-tr"><span>${esc(dm(t.data))} · ${t.corretora === 'cripto' ? 'Cripto' : 'Brasil'} · ${rs(+t.valor || 0)}<small class="det"> ${esc(String(t.aporte || '').replace(/^Aporte (\d{4})-(\d{2})-(\d{2})$/, 'aporte de $3/$2'))}</small></span><button class="btn" data-ap="transfapaga:${t.i}">Apagar</button></div>`).join('')}
        <button class="apo-rem" data-acao="remessas"><span class="hi-ic">${root.IconesSvg ? root.IconesSvg.svg('globo', 'ic') : ''}</span><span class="ha-tx"><b class="ha-t">Remessas ao exterior</b><small class="ha-s">${R.length ? R.length + (R.length === 1 ? ' remessa' : ' remessas') + ' · última ' + esc(dm(R[R.length - 1].data)) : 'nenhuma ainda'}</small></span><b>${pc(Ap().custoRemessa(D))}</b><small class="det">de custo</small></button>
        <small class="det">Compras e vendas ficam na Carteira, em Histórico.</small></details>`; }
    // ⚙ (v0.61): ajustes do cálculo, remessas, notas e ativos no exterior saem da tela principal
    if (!st.cfg) return h + '</div>';
    const R = D.carteiraRemessas || [];
    h += `<section class="sh-cfg"><div class="sh-ct"><b>Ajustes e notas</b><button class="sh-x" data-ap="cfg" aria-label="Fechar">×</button></div>
      <details class="apo-sec"><summary>Ajustes do cálculo</summary><div class="apo-g">${campo('minimo', 'Mínimo por ativo')}${campo('minRem', 'Mín. remessa')}${campo('minBTC', 'Mín. BTC')}</div></details>`;
    const AQ = Ap().ativosComQuestionario(D);
    h += `<details class="apo-sec"><summary>Notas dos ativos <small>${AQ.length}</small></summary><div class="apo-notas">${AQ.map((a) => `<button class="apo-nt${st.nota === a.ticker ? ' sel' : ''}" data-ap="nota:${esc(a.ticker)}" style="--cor:${cor[a.classe] || 'var(--acento)'}"><b>${esc(a.ticker)}</b><span>${a.nota === null || a.nota === undefined ? 'responder' : 'nota ' + a.nota}</span></button>`).join('')}</div>`;
    if (st.nota) {
      const a = AQ.find((x) => x.ticker === st.nota), perg = a ? Ap().perguntasDe(D, a.questionario) : [];
      h += `<div class="det"><b>${esc(st.nota)}</b> (${a ? esc(a.questionario) : ''}) · nota = 2 × Sim − ${perg.length}<br>${perg.map((p, i) => `<div>${p.n}. ${esc(p.pergunta)} <select data-apin="n.${i}"><option value="">—</option><option${st.resp[i] === 'Sim' ? ' selected' : ''}>Sim</option><option${st.resp[i] === 'Não' ? ' selected' : ''}>Não</option></select></div>`).join('')}<button class="btn pri" data-ap="notasalvar">Salvar nota</button> <button class="btn" data-ap="notafechar">Fechar</button></div>`;
    }
    h += '</details>';
    h += `<details class="apo-sec"><summary>Ativos no exterior <small>toque para marcar os comprados lá fora</small></summary><div class="apo-chipsx">${D.carteira.ativos.map((a) => { const on = Ap().ehExterior(D.carteira, a); return `<label class="apo-x${on ? ' on' : ''}"><input type="checkbox" data-apin="ext.${esc(a.ticker)}"${on ? ' checked' : ''}>${esc(a.ticker)}</label>`; }).join('')}</div></details></section></div>`;
    return h;
  }
  function entrada(C, el) {
    const k = el.dataset.apin, p = k.split('.'), D = C.E.dados;
    if (p[0] === 'q') {   // v1.04 · o que você digita fica salvo no plano (rascunho), igual em todos os aparelhos, até confirmar
      const t = k.slice(2), l = D.carteiraPlano && D.carteiraPlano.linhas.find((x) => x.ticker === t), v = String(el.value || '').trim();
      delete st.q[t];
      if (l && !l.feito && v !== (l.rascunho || '')) { if (v) { l.rascunho = v; l.rascunhoEm = C.E.hoje; } else { delete l.rascunho; delete l.rascunhoEm; } (C.guardar || C.mudou)(); }
    }
    else if (p[0] === 'n') st.resp[+p[1]] = el.value;
    else if (p[0] === 'rem') st.rem[p[1]] = el.value;
    else if (p[0] === 'tr') { st.tr[p[1]] = el.value; if (p[1] === 'cor') { st.tr.valor = ''; C.render(); } }
    else if (p[0] === 'ext') { const t = k.slice(4); (D.carteira.exterior = D.carteira.exterior || {})[t] = el.checked; C.mudou(); }
    else { st.f = cfg(D); st.f[k] = el.value; }
  }
  function acao(C, v) {
    const p = v.split(':'), a = p[0], r = p.slice(1).join(':'), E = C.E, D = E.dados, A = Ap(), f = cfg(D);
    if (a === 'calc' || a === 'calcnovo') {
      const par = { aporte: ler(f.aporte) || 0, minimo: ler(f.minimo) || 0, rendBR: ler(f.rendBR) || 0, rendUS: ler(f.rendUS) || 0, minRem: ler(f.minRem) || 0, minBTC: ler(f.minBTC) || 0, folga: ler(f.folga) || 0 };
      if (a === 'calc' && A.pendentes(D) > 0) {
        root.Pergunta.confirmar('Há um aporte em andamento', 'Descartar o que falta e calcular um novo?', 'Descartar e calcular', 'Voltar', true).then((sim) => { if (sim) acao(C, 'calcnovo'); });
        return true;
      }
      const res = A.calcular(D, par);
      if (res.erro) { st.msg = res.erro; C.render(); return true; }
      A.guardarPlano(D, res, par, E.hoje); D.carteira.cfg = { ...par }; st.q = {};
      st.msg = res.semAtivo.length ? 'Classe com meta mas sem ativo com nota > 0: ' + res.semAtivo.join(', ') + '.' : (res.semPreco.length ? 'Sem cotação/valor manual: ' + res.semPreco.join(', ') + ' (contam como R$ 0).' : 'Plano calculado: ' + res.nAtivos + ' ativos.');
      C.mudou(); return true;
    }
    if (a === 'cfg') { st.cfg = !st.cfg; C.render(); return true; }
    if (a === 'nota') { st.nota = r; const R = (D.carteira.respostas || {})[r]; st.resp = R ? R.r.slice() : []; st.msg = ''; C.render(); return true; }
    if (a === 'notafechar') { st.nota = ''; C.render(); return true; }
    if (a === 'notasalvar') {
      const q = A.ativosComQuestionario(D).find((x) => x.ticker === st.nota), n = q ? A.perguntasDe(D, q.questionario).length : 0;
      if (!q || st.resp.slice(0, n).filter((x) => x === 'Sim' || x === 'Não').length < n) { st.msg = 'Responda todas as perguntas.'; C.render(); return true; }
      st.msg = A.salvarRespostas(D, st.nota, q.questionario, st.resp, E.hoje) || 'Nota de ' + st.nota + ' salva.'; st.nota = ''; C.mudou(); return true;
    }
    if (a === 'limpar') {   // v1.18 · com compra já confirmada, um toque só perdia o plano
      const fim = () => { A.limparPlano(C.E.dados); st.msg = 'Plano descartado.'; C.mudou(); }, ft = ((D.carteiraPlano && D.carteiraPlano.linhas) || []).filter((l) => l.feito).length;
      if (!ft) { fim(); return true; }
      root.Pergunta.confirmar('Descartar este aporte?', (ft === 1 ? 'A compra já confirmada continua' : 'As ' + ft + ' compras já confirmadas continuam') + ' na carteira; o que falta comprar sai do plano.', 'Descartar', 'Voltar', true).then((sim) => { if (sim) fim(); });
      return true;
    }
    if (a === 'transf') {
      const T = A.transferirPorCorretora(D), cor = st.tr.cor || (T && T.br.falta < 0.5 && T.cripto.falta > 0.5 ? 'cripto' : 'br');
      const v = st.tr.valor ? ler(st.tr.valor) : (T ? T[cor].falta : 0), m = A.registrarTransferencia(D, v, st.tr.data || E.hoje, cor, E.hoje);
      if (!m) { A.sincronizarGastos(D); st.tr = { valor: '', data: '' }; }
      st.msg = m || 'Transferência de ' + rs(v) + ' registrada: saiu do Na conta.'; m ? C.render() : C.mudou(); return true;
    }
    if (a === 'transfapaga') {
      const t = (D.carteiraTransferencias || [])[+r]; if (!t) return true;
      root.Pergunta.confirmar('Apagar a transferência de ' + dm(t.data) + '?', rs(+t.valor || 0) + ' voltam a contar como na conta.', 'Apagar', 'Voltar', true).then((sim) => {
        if (!sim) return; const m = A.apagarTransferencia(D, +r); if (!m) A.sincronizarGastos(D); st.msg = m || 'Transferência apagada.'; C.mudou();
      });
      return true;
    }
    if (a === 'desfaz') {   // v1.04 · desfaz a compra deste item: tira do ativo, apaga do histórico e o item volta a pendente
      const P = D.carteiraPlano, l = P && P.linhas.find((x) => x.ticker === r); if (!l || !l.feito) return true;
      const CC = D.carteiraCompras || []; let ix = -1; CC.forEach((c, i) => { if (c.aporte === P.nome && String(c.ticker).toLowerCase() === r.toLowerCase()) ix = i; });
      const c = CC[ix];
      root.Pergunta.confirmar('Desfazer o aporte em ' + r + '?', c ? 'Tira ' + root.Motor.fmtQtd(c.qtd) + ' de ' + r + ' (' + rs(+c.valor || 0) + ') da carteira e apaga a compra do histórico. O item volta a pendente.' : 'O item volta a pendente.', 'Desfazer', 'Voltar', true).then((sim) => {
        if (!sim) return;
        const m = ix >= 0 ? Ca().desfazerMovimento(D, 'compra', ix, E.hoje) : ''; if (ix < 0) { l.feito = false; delete l.valorFeito; delete l.qtdFeita; }
        if (!m) A.sincronizarGastos(D); st.msg = m || 'Aporte em ' + r + ' desfeito.'; C.mudou();
      });
      return true;
    }
    if (a === 'aportar') {
      const l = D.carteiraPlano.linhas.find((x) => x.ticker === r); if (!l) return true;
      const txt = st.q[r] !== undefined ? st.q[r] : l.rascunho, x = l.preco > 0 ? root.Motor.lerQtd(txt) : ler(txt); let qtd = 0, valor;
      if (String(txt === undefined || txt === null ? '' : txt).trim() !== '' && !(x > 0)) { st.msg = r + ': não entendi "' + String(txt).trim() + '". Digite só o número.'; C.render(); return true; }
      // com preço o campo é quantidade ("8.775" = 8,775)
      if (l.preco > 0) { qtd = isFinite(x) ? x : (l.qtd || 0); valor = qtd * l.preco; } else { valor = isFinite(x) ? x : l.aporte; }
      const m = A.aportar(D, r, qtd, valor, E.hoje); if (!m) { delete l.rascunho; delete l.rascunhoEm; A.sincronizarGastos(D); }
      if (!m && A.pendentes(D) === 0) { st.msg = 'Aporte concluído! Compras no histórico e linha "Carteira: aportes" nos Lançamentos.'; D.carteiraPlano = null; } else st.msg = m || r + ' aportado.';
      delete st.q[r]; C.mudou(); return true;
    }
    if (/^rem/.test(a)) return acaoRem(C, a, r);
    return false;
  }
  // v0.95 · painel Remessas ao exterior: registrar (com a data), corrigir e apagar.
  // O custo da última remessa (por data) é o que o Calcular usa para descontar a taxa do que vai para o exterior.
  const ICX = {
    lapis: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>',
    lixo: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  };
  function remessas(C) {
    const E = C.E, esc = C.esc, D = E.dados; if (!D) return '';
    const R = D.carteiraRemessas || [], ed = st.rem.ed >= 0 && R[st.rem.ed] ? st.rem.ed : -1, u = R[R.length - 1];
    if (!st.rem.data) st.rem.data = E.hoje;
    let h = '<div class="sl rem"><h1 class="sl-t">Remessas ao exterior</h1>';
    if (st.msg) h += `<div class="apo-msg">${esc(st.msg)}</div>`;
    h += `<section class="rem-top"><div><b class="rem-pc">${pc(Ap().custoRemessa(D))}</b><small class="det">${u ? 'custo da remessa de ' + esc(dm(u.data)) : 'custo padrão, sem remessa registrada'}</small></div>
      <button class="info" type="button" data-dica="${esc('O Calcular desconta este custo do que vai para o exterior: o que sai do bolso (Brasil + exterior ÷ (1 − custo)) fecha com o aporte. Ao registrar uma remessa do aporte em andamento, as compras do exterior que faltam passam a somar o que chegou.')}" aria-label="O que é isto?">i</button></section>`;
    h += `<section class="rem-form${ed >= 0 ? ' editando' : ''}"><div class="apo-g">
      <label class="apo-f"><span>Data</span><input type="date" data-apin="rem.data" value="${esc(st.rem.data)}"></label>
      <label class="apo-f"><span>Enviado (R$)</span><input inputmode="decimal" data-apin="rem.env" value="${esc(st.rem.env)}" placeholder="0,00"></label>
      <label class="apo-f"><span>Recebido (US$)</span><input inputmode="decimal" data-apin="rem.rec" value="${esc(st.rem.rec)}" placeholder="0,00"></label></div>
      <div class="botoes">${ed >= 0 ? '<button class="btn" data-ap="remcancela">Cancelar</button><button class="btn pri" data-ap="remsalva">Salvar correção</button>' : '<button class="btn pri" data-ap="remessa">Registrar remessa</button>'}</div></section>`;
    if (R.length) {
      h += '<section class="rem-lista" aria-label="Remessas registradas">' + R.map((r, i) => ({ r, i })).reverse().map(({ r, i }) => `<div class="rem-it${i === ed ? ' sel' : ''}">
        <span class="rem-d">${esc(dm(r.data))}</span><span class="rem-v"><b>${rs(+r.enviado || 0)}</b><small>US$ ${nf.format(+r.recebidoUsd || 0)} · câmbio ${String(r.cambioEfetivo).replace('.', ',')}</small></span>
        <b class="rem-c">${pc(+r.custoPct || 0)}</b>
        <button class="ic-bt" data-ap="remed:${i}" aria-label="Corrigir a remessa de ${esc(dm(r.data))}" data-tip="Corrigir">${ICX.lapis}</button><button class="ic-bt perigo" data-ap="remapaga:${i}" aria-label="Apagar a remessa de ${esc(dm(r.data))}" data-tip="Apagar">${ICX.lixo}</button></div>`).join('') + '</section>';
    }
    return h + '</div>';
  }
  function acaoRem(C, a, r) {
    const E = C.E, D = E.dados, A = Ap(), R = D.carteiraRemessas || [];
    const fim = (m, ok) => { st.msg = m; if (ok) { A.sincronizarGastos(D); C.mudou(); } else C.render(); return true; };
    if (a === 'remessa' || a === 'remsalva') {
      const env = ler(st.rem.env), rec = ler(st.rem.rec), data = st.rem.data || E.hoje;
      if (!root.Motor.dataValida(data)) return fim('Confira a data da remessa.'); if (data > E.hoje) return fim('A remessa não pode ser depois de hoje.');
      const m = a === 'remessa' ? A.registrarRemessa(D, env, rec, data) : A.editarRemessa(D, st.rem.ed, env, rec, data);
      if (m) return fim(m);
      if (a === 'remsalva') { const P = D.carteiraPlano; if (P) A.ajustarExteriorAoRecebido(D, P.nome, (D.carteira.cambio || {}).USD || 0); }
      const x = (D.carteiraRemessas || []).find((y) => y.data === data && Math.abs(y.enviado - env) < 0.005) || {};
      st.rem = { env: '', rec: '', data: '', ed: -1 };
      return fim((a === 'remessa' ? 'Remessa registrada' : 'Remessa corrigida') + (x.custoR !== undefined ? ': custo ' + rs(x.custoR) + ' (' + pc(+x.custoPct || 0) + ').' : '.'), true);
    }
    if (a === 'remed') { const x = R[+r]; if (!x) return true; st.rem = { env: nf.format(+x.enviado || 0), rec: nf.format(+x.recebidoUsd || 0), data: x.data || E.hoje, ed: +r }; st.msg = ''; C.render(); return true; }
    if (a === 'remcancela') { st.rem = { env: '', rec: '', data: '', ed: -1 }; st.msg = ''; C.render(); return true; }
    if (a === 'remapaga') {
      const x = R[+r]; if (!x) return true;
      const ult = +r === R.length - 1, ant = ult && R.length > 1 ? R[R.length - 2] : null;
      const custo = !ult ? '' : ant ? ' O Calcular passa a usar o custo da remessa de ' + dm(ant.data) + ' (' + pc(+ant.custoPct || 0) + ').' : ' O Calcular volta ao custo padrão.';
      root.Pergunta.confirmar('Apagar a remessa de ' + dm(x.data) + '?', rs(+x.enviado || 0) + ' enviados, US$ ' + nf.format(+x.recebidoUsd || 0) + ' recebidos.' + custo, 'Apagar remessa', 'Voltar', true).then((sim) => {
        if (!sim) return; const m = A.apagarRemessa(D, +r); st.rem = { env: '', rec: '', data: '', ed: -1 }; fim(m || 'Remessa apagada.', !m);
      });
      return true;
    }
    return false;
  }
  const api = { tela, acao, entrada, remessas, previa, _rendInicial: rendInicial };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaAporte = api;
})(typeof window !== 'undefined' ? window : globalThis);
