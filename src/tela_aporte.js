// Tela Aporte da Carteira (Calcular aporte, Aportar, remessa) — funcional, sem design final.
(function (root) {
  'use strict';
  const Ap = () => (typeof module !== 'undefined' && module.exports ? require('./aporte.js') : root.Aporte);
  const nf = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rs = (v) => 'R$ ' + nf.format(v);
  const ler = (s) => { s = String(s === undefined || s === null ? '' : s).trim(); return s === '' ? NaN : +s.replace(/\./g, '').replace(',', '.'); };
  const st = { nota: '', resp: [], msg: '', f: null, q: {}, rem: { env: '', rec: '' }, ext: false };
  function cfg(D) { if (!st.f) { const c = (D.carteira && D.carteira.cfg) || {}; st.f = { aporte: c.aporte || '', minimo: c.minimo === undefined ? 1 : c.minimo, rendBR: c.rendBR || '', rendUS: c.rendUS || '', minRem: c.minRem === undefined ? 500 : c.minRem, minBTC: c.minBTC === undefined ? 200 : c.minBTC }; } return st.f; }
  function tela(C) {
    const E = C.E, esc = C.esc; if (!E.res) return '';
    const D = E.dados, f = cfg(D), P = D.carteiraPlano;
    let h = `<div class="sl"><a href="#" class="so-mobile" data-ir="mais">‹ Mais</a><h1 class="sl-t">Aporte da Carteira</h1>`;
    if (!D.carteira) return h + '<p>Importe o Gastos.xlsm (Config).</p></div>';
    if (st.msg) h += `<div class="det">${esc(st.msg)}</div>`;
    const campo = (k, t) => `<label>${t} <input size="8" inputmode="decimal" data-apin="${k}" value="${esc(f[k])}"></label> `;
    h += `<div class="det">${campo('aporte', 'Aporte R$')}${campo('minimo', 'Mínimo R$')}${campo('rendBR', 'Rend. R$')}${campo('rendUS', 'Rend. US$')}${campo('minRem', 'Mín. remessa')}${campo('minBTC', 'Mín. BTC')}<button data-ap="calc">Calcular aporte</button>${P ? ' <button data-ap="limpar">Descartar plano</button>' : ''}</div>`;
    if (P) {
      const feitos = P.linhas.filter((l) => l.feito).length;
      h += `<h3>${esc(P.nome)} · ${feitos} de ${P.linhas.length} feitos${P.sobra > 0.5 ? ' · sobra ' + rs(P.sobra) : ''}${P.extEnviar > 0.5 ? ' · enviar ao exterior ' + rs(P.extEnviar) : ''}</h3>`;
      if (P.semRemessa) h += '<p class="peq">A remessa ficou abaixo do mínimo: o exterior ficou sem aporte e o valor foi para o Brasil.</p>';
      h += '<div class="rolagem"><table><tr><th>Ativo</th><th>Classe</th><th>Aporte R$</th><th>Comprar</th><th></th></tr>' + P.linhas.map((l) => `<tr><td>${esc(l.ticker)}${l.exterior ? ' 🌎' : ''}</td><td>${esc(l.classe)}</td><td>${rs(l.aporte)}</td><td>${esc(l.comprar)}</td><td>` +
        (l.feito ? '✓ ' + rs(l.valorFeito) : `<input size="7" inputmode="decimal" placeholder="${esc(l.inteiro || l.preco > 0 ? l.comprar.replace(/ unidades?/, '') : nf.format(l.aporte))}" data-apin="q.${esc(l.ticker)}" value="${esc(st.q[l.ticker] || '')}"><button data-ap="aportar:${esc(l.ticker)}">Aportar</button>`) + '</td></tr>').join('') + '</table></div>';
    }
    const R = D.carteiraRemessas || [];
    h += `<h3>Remessas ao exterior</h3><div class="det"><input size="9" placeholder="Enviado R$" inputmode="decimal" data-apin="rem.env" value="${esc(st.rem.env)}"> <input size="9" placeholder="Recebido US$" inputmode="decimal" data-apin="rem.rec" value="${esc(st.rem.rec)}"> <button data-ap="remessa">Registrar remessa</button><br>Custo usado: ${(Ap().custoRemessa(D) * 100).toFixed(1).replace('.', ',')}%${R.length ? '' : ' (padrão)'}</div>`;
    if (R.length) h += '<div class="rolagem"><table><tr><th>Data</th><th>Enviado</th><th>Recebido US$</th><th>Câmbio</th><th>Custo R$</th><th>Custo %</th></tr>' + R.slice().reverse().map((r) => `<tr><td>${esc(r.data)}</td><td>${rs(r.enviado)}</td><td>${nf.format(r.recebidoUsd)}</td><td>${r.cambioEfetivo}</td><td>${rs(r.custoR)}</td><td>${(r.custoPct * 100).toFixed(1).replace('.', ',')}%</td></tr>`).join('') + '</table></div>';
    const AQ = Ap().ativosComQuestionario(D);
    h += `<h3>Notas dos ativos</h3><div class="rolagem"><table><tr><th>Ativo</th><th>Classe</th><th>Nota</th><th></th></tr>${AQ.map((a) => `<tr><td>${esc(a.ticker)}</td><td>${esc(a.classe)}</td><td>${a.nota === null || a.nota === undefined ? '' : a.nota}</td><td><button data-ap="nota:${esc(a.ticker)}">Responder</button></td></tr>`).join('')}</table></div>`;
    if (st.nota) {
      const a = AQ.find((x) => x.ticker === st.nota), perg = a ? Ap().perguntasDe(D, a.questionario) : [];
      h += `<div class="det"><b>${esc(st.nota)}</b> (${a ? esc(a.questionario) : ''}) · nota = 2 × Sim − ${perg.length}<br>${perg.map((p, i) => `<div>${p.n}. ${esc(p.pergunta)} <select data-apin="n.${i}"><option value="">—</option><option${st.resp[i] === 'Sim' ? ' selected' : ''}>Sim</option><option${st.resp[i] === 'Não' ? ' selected' : ''}>Não</option></select></div>`).join('')}<button data-ap="notasalvar">Salvar nota</button> <button data-ap="notafechar">Fechar</button></div>`;
    }
    h += `<h3>Ativos no exterior</h3><p class="peq">Marque os que são comprados lá fora (remessa em US$).</p><div>${D.carteira.ativos.map((a) => `<label style="display:inline-block;margin:2px 8px 2px 0"><input type="checkbox" data-apin="ext.${esc(a.ticker)}"${Ap().ehExterior(D.carteira, a) ? ' checked' : ''}> ${esc(a.ticker)}</label>`).join('')}</div></div>`;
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
    if (a === 'calc') {
      const par = { aporte: ler(f.aporte) || 0, minimo: ler(f.minimo) || 0, rendBR: ler(f.rendBR) || 0, rendUS: ler(f.rendUS) || 0, minRem: ler(f.minRem) || 0, minBTC: ler(f.minBTC) || 0 };
      if (A.pendentes(D) > 0 && !confirm('Há um aporte em andamento. Descartar o que falta e calcular um novo?')) return true;
      const res = A.calcular(D, par);
      if (res.erro) { st.msg = res.erro; C.render(); return true; }
      A.guardarPlano(D, res, par, E.hoje); D.carteira.cfg = { ...par }; st.q = {};
      st.msg = res.semAtivo.length ? 'Classe com meta mas sem ativo com nota > 0: ' + res.semAtivo.join(', ') + '.' : (res.semPreco.length ? 'Sem cotação/valor manual: ' + res.semPreco.join(', ') + ' (contam como R$ 0).' : 'Plano calculado: ' + res.nAtivos + ' ativos.');
      C.mudou(); return true;
    }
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
      const x = ler(st.q[r]); let qtd = 0, valor;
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
