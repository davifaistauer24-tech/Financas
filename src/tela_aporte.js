// Tela Aporte da Carteira (Calcular aporte, Aportar, remessa) — funcional, sem design final.
(function (root) {
  'use strict';
  const Ap = () => (typeof module !== 'undefined' && module.exports ? require('./aporte.js') : root.Aporte);
  const nf = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rs = (v) => 'R$ ' + nf.format(v);
  const ler = (s) => root.Motor.lerValor(s);
  const st = { nota: '', resp: [], msg: '', f: null, q: {}, rem: { env: '', rec: '' }, ext: false };
  // v0.61: sem um aporte em andamento, "Quanto vou aportar" já vem com o investimento planejado do mês (aba Renda), editável
  const planejado = (E) => { const p = E && E.res && E.res.plano && E.res.plano[E.hoje.slice(0, 7)]; return p && p.inv > 0.5 ? p.inv : 0; };
  function cfg(D, E) { if (!st.f) { const c = (D.carteira && D.carteira.cfg) || {}, pl = D.carteiraPlano ? 0 : planejado(E); st.f = { aporte: pl ? String(pl.toFixed(2)).replace('.', ',') : c.aporte || '', minimo: c.minimo === undefined ? 1 : c.minimo, rendBR: c.rendBR || '', rendUS: c.rendUS || '', minRem: c.minRem === undefined ? 500 : c.minRem, minBTC: c.minBTC === undefined ? 200 : c.minBTC }; } return st.f; }
  const Pal_ = () => root.Paleta || (typeof require !== 'undefined' ? require('./graf.js').Paleta : null);
  function tela(C) {
    const E = C.E, esc = C.esc; if (!E.res) return '';
    const D = E.dados, f = cfg(D, E), P = D.carteiraPlano, pl = planejado(E);
    const gear = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
    let h = `<div class="sl apo"><div class="sh-top"><h1 class="sl-t">Aporte do mês</h1><button class="sh-gear ${st.cfg ? 'on' : ''}" data-ap="cfg" aria-label="Ajustes, remessas e notas" data-tip="Ajustes, remessas e notas">${gear}</button></div>`;
    if (!D.carteira) return h + '<p>A carteira ainda está vazia.</p></div>';
    const cor = {}; try { root.Carteira.calcular(D).classes.forEach((c, i) => { cor[c.classe] = Pal_().cor(i); }); } catch (e) { /* sem cores */ }
    if (st.msg) h += `<div class="apo-msg">${esc(st.msg)}</div>`;
    const campo = (k, t, ic) => `<label class="apo-f"><span>${t}</span><input inputmode="decimal" data-apin="${k}" value="${esc(f[k])}"></label>`;
    h += `<section class="apo-hero"><div class="apo-q"><label class="apo-f grande"><span>Quanto vou aportar (R$)</span><input inputmode="decimal" data-apin="aporte" value="${esc(f.aporte)}" placeholder="0,00"></label>
      <button class="btn pri" data-ap="calc">${P ? 'Recalcular' : 'Calcular'}</button>${P ? '<button class="btn" data-ap="limpar">Descartar</button>' : ''}</div>
      ${pl ? `<small class="det">Planejado para ${esc(C.mesCurto(E.hoje.slice(0, 7)))}: ${rs(pl)} (aba Renda)</small>` : ''}</section>`;
    // v0.79 · prévia por classe: arrastar a moeda escolhe o aporte e cada classe enche o que falta para a meta; o valor vai para o campo de cima
    try {
      const K = root.Carteira.calcular(D), cl = K.classes.filter((c) => c.meta > 0), ap0 = ler(f.aporte) || pl || 0;
      if (cl.length && K.totalAtivos > 0) {
        const mx = Math.max(2000, Math.ceil(Math.max(ap0 * 2, 3000) / 1000) * 1000);
        const j = { tot: K.totalAtivos, max: mx, ap: ap0, cl: cl.map((c) => [c.classe, c.meta, c.atual, cor[c.classe] || 'var(--acento)']) };
        h += `<section class="apo-prev" data-mi="ap" data-j="${esc(JSON.stringify(j))}"><div class="ap-lt"><b>Como o aporte encaixa nas metas</b><b class="ap-v"></b></div>
          <div class="ap-s" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="${mx}" aria-label="Valor do aporte: arraste a moeda"><div class="ap-tr"><i class="ap-p"></i></div><b class="ap-k" aria-hidden="true">${root.IconesSvg ? root.IconesSvg.svg('invest', 'ic', 2) : ''}</b></div>
          <div class="ap-l"></div><small class="ap-cap det"></small><small class="det">Estimativa por classe, com a regra do Calcular (primeiro o que falta para a meta). Quanto comprar de cada ativo sai no Calcular.</small></section>`;
      }
    } catch (e) { /* sem prévia */ }
    if (P) {
      const feitos = P.linhas.filter((l) => l.feito).length, tot = P.linhas.length, pc = tot ? feitos / tot * 100 : 0;
      h += `<section class="apo-prog"><div class="apo-pt"><b>${esc(P.nome)}</b><span class="${feitos === tot ? 'ok' : ''}">${feitos}/${tot} feitos</span></div><div class="apo-bar"><i style="width:${pc.toFixed(0)}%"></i></div>
        <div class="apo-chips">${P.sobra > 0.5 ? `<span>sobra ${rs(P.sobra)}</span>` : ''}${P.extEnviar > 0.5 ? `<span class="ext">${root.IconesSvg ? root.IconesSvg.svg('globo', 'ic ic-in') : ''} enviar ${rs(P.extEnviar)}</span>` : ''}</div></section>`;
      if (P.semRemessa) h += '<p class="apo-msg">A remessa ficou abaixo do mínimo: o exterior ficou sem aporte e o valor foi para o Brasil.</p>';
      h += '<div class="apo-lista">' + P.linhas.map((l) => {
        const c = cor[l.classe] || 'var(--acento)', ph = esc(l.inteiro || l.preco > 0 ? l.comprar.replace(/ unidades?/, '') : nf.format(l.aporte));
        return `<div class="apo-c${l.feito ? ' feito' : ''}" style="--cor:${c}"><div class="apo-ct"><div><b>${esc(l.ticker)}${l.exterior ? ' ' + (root.IconesSvg ? root.IconesSvg.svg('globo', 'ic ic-in') : '') : ''}</b><small><i></i>${esc(l.classe)}</small></div><div class="apo-v"><b>${rs(l.aporte)}</b><small>${esc(l.comprar)}</small></div></div>` +
          (l.feito ? `<div class="apo-ok">✓ aportado ${rs(l.valorFeito)}</div>` : `<div class="apo-ac"><input inputmode="decimal" placeholder="${ph}" data-apin="q.${esc(l.ticker)}" value="${esc(st.q[l.ticker] || '')}"><button class="btn pri" data-ap="aportar:${esc(l.ticker)}">Aportar</button></div>`) + '</div>';
      }).join('') + '</div>';
    }
    // ⚙ (v0.61): ajustes do cálculo, remessas, notas e ativos no exterior saem da tela principal
    if (!st.cfg) return h + '</div>';
    const R = D.carteiraRemessas || [];
    h += `<section class="sh-cfg"><div class="sh-ct"><b>Ajustes, remessas e notas</b><button class="sh-x" data-ap="cfg" aria-label="Fechar">×</button></div>
      <details class="apo-sec"><summary>Ajustes do cálculo</summary><div class="apo-g">${campo('minimo', 'Mínimo por ativo')}${campo('rendBR', 'Rendimento R$')}${campo('rendUS', 'Rendimento US$')}${campo('minRem', 'Mín. remessa')}${campo('minBTC', 'Mín. BTC')}</div></details>`;
    h += `<details class="apo-sec"${st.abertas && st.abertas.rem ? ' open' : ''}><summary>Remessas ao exterior <small>custo ${(Ap().custoRemessa(D) * 100).toFixed(1).replace('.', ',')}%</small></summary>
      <div class="apo-g"><label class="apo-f"><span>Enviado (R$)</span><input inputmode="decimal" data-apin="rem.env" value="${esc(st.rem.env)}"></label><label class="apo-f"><span>Recebido (US$)</span><input inputmode="decimal" data-apin="rem.rec" value="${esc(st.rem.rec)}"></label></div><button class="btn" data-ap="remessa">Registrar remessa</button>`;
    if (R.length) h += '<div class="rolagem"><table><tr><th>Data</th><th>Enviado</th><th>US$</th><th>Câmbio</th><th>Custo</th></tr>' + R.slice().reverse().map((r) => `<tr><td>${esc(r.data)}</td><td>${rs(r.enviado)}</td><td>${nf.format(r.recebidoUsd)}</td><td>${r.cambioEfetivo}</td><td>${(r.custoPct * 100).toFixed(1).replace('.', ',')}%</td></tr>`).join('') + '</table></div>';
    h += '</details>';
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
    if (p[0] === 'q') st.q[k.slice(2)] = el.value;
    else if (p[0] === 'n') st.resp[+p[1]] = el.value;
    else if (p[0] === 'rem') st.rem[p[1]] = el.value;
    else if (p[0] === 'ext') { const t = k.slice(4); (D.carteira.exterior = D.carteira.exterior || {})[t] = el.checked; C.mudou(); }
    else { st.f = cfg(D); st.f[k] = el.value; }
  }
  function acao(C, v) {
    const p = v.split(':'), a = p[0], r = p.slice(1).join(':'), E = C.E, D = E.dados, A = Ap(), f = cfg(D);
    if (a === 'calc' || a === 'calcnovo') {
      const par = { aporte: ler(f.aporte) || 0, minimo: ler(f.minimo) || 0, rendBR: ler(f.rendBR) || 0, rendUS: ler(f.rendUS) || 0, minRem: ler(f.minRem) || 0, minBTC: ler(f.minBTC) || 0 };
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
    if (a === 'limpar') { A.limparPlano(D); st.msg = 'Plano descartado.'; C.mudou(); return true; }
    if (a === 'aportar') {
      const l = D.carteiraPlano.linhas.find((x) => x.ticker === r); if (!l) return true;
      const x = l.preco > 0 ? root.Motor.lerQtd(st.q[r]) : ler(st.q[r]); let qtd = 0, valor;   // com preço o campo é quantidade ("8.775" = 8,775)
      if (l.preco > 0) { qtd = isFinite(x) ? x : (l.qtd || 0); valor = qtd * l.preco; } else { valor = isFinite(x) ? x : l.aporte; }
      const m = A.aportar(D, r, qtd, valor, E.hoje); if (!m) A.sincronizarGastos(D);
      if (!m && A.pendentes(D) === 0) { st.msg = 'Aporte concluído! Compras no histórico e linha "Carteira: aportes" nos Lançamentos.'; D.carteiraPlano = null; } else st.msg = m || r + ' aportado.';
      delete st.q[r]; C.mudou(); return true;
    }
    if (a === 'remessa') {
      const m = A.registrarRemessa(D, ler(st.rem.env), ler(st.rem.rec), E.hoje);
      if (!m) { A.sincronizarGastos(D); st.rem = { env: '', rec: '' }; } const r = (D.carteiraRemessas || []).slice(-1)[0]; st.msg = m || ('Remessa registrada. Custo R$ ' + r.custoR.toFixed(2).replace('.', ',') + ' (' + (r.custoPct * 100).toFixed(1).replace('.', ',') + '%), câmbio efetivo ' + String(r.cambioEfetivo).replace('.', ',') + '. O próximo Calcular aporte usa esse custo.' + (D.carteiraPlano && D.carteiraPlano.ajustadoExterior ? ' Compras pendentes no exterior ajustadas ao que chegou.' : '')); C.mudou(); return true;
    }
    return false;
  }
  const api = { tela, acao, entrada };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaAporte = api;
})(typeof window !== 'undefined' ? window : globalThis);
