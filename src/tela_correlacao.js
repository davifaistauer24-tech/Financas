// Correlação da carteira: retrato gravado pela planilha (cotações vêm do STOCKHISTORY do Excel; o app não baixa).
(function (root) {
  'use strict';
  const pc = (v, d) => (v === null || v === undefined ? '' : (v * 100).toFixed(d === undefined ? 0 : d).replace('.', ',') + '%');
  const cor = (v) => (v === null || v === undefined ? '' : v >= 0.9999 ? '' : v > 0 ? `background:rgba(220,60,60,${Math.min(v, 1) * 0.5})` : `background:rgba(60,110,220,${Math.min(-v, 1) * 0.5})`);
  const st = { ativos: false };
  function tela(C) {
    const E = C.E, esc = C.esc, c = E.dados && E.dados.carteira && E.dados.carteira.correlacao;
    if (!c) return '<div class="sl"><a href="#" data-ir="mais">‹ Mais</a><h1 class="sl-t">Correlação</h1><div class="det">Ainda sem correlação. <button data-cot="hist">Calcular agora</button> (precisa estar logado e da função "cotacoes" no Supabase) ou reimporte o Gastos.xlsm.' + (E.cot && E.cot.msg ? '<br>' + esc(E.cot.msg) : '') + '</div></div>';
    const D = E.dados.carteira, anos = D.correlacaoAnos || 5;
    let h = `<div class="sl"><a href="#" data-ir="mais">‹ Mais</a><h1 class="sl-t">Correlação da carteira</h1><p class="peq">${c.auto ? 'Calculada no app com cotações do Yahoo (preço ajustado, com dividendos) em ' + C.dataBR(c.em) : 'Retrato gravado na planilha'} · ${esc(c.periodo)}. Peso = valor atual de cada ativo. 1 = andam juntos · 0 = sem relação · −1 = ao contrário. Recalcula sozinha 1×/mês.</p>
      <p>Anos <input size="2" type="number" min="1" max="5" data-coin="anos" value="${anos}"> <button data-cot="hist">${E.cot && E.cot.rodando ? 'Buscando…' : 'Recalcular agora'}</button>${E.cot && E.cot.msg ? ' <span class="peq">' + esc(E.cot.msg) + '</span>' : ''}</p>`;
    h += '<table>' + c.resumo.map((x) => `<tr><td>${esc(x.k)}</td><td>${Math.abs(x.v) < 10 && !/Razão/.test(x.k) ? pc(x.v, 1) : String(Math.round(x.v * 100) / 100).replace('.', ',')}</td></tr>`).join('') + '</table>';
    h += '<h3>Entre classes</h3><div class="rolagem"><table><tr><th></th>' + c.classes.map((x) => `<th>${esc(x.slice(0, 9))}</th>`).join('') + '<th>Peso</th></tr>' +
      c.classes.map((n, i) => `<tr><td>${esc(n)}</td>` + c.matCls[i].map((v) => `<td style="${cor(v)}">${v === null ? '' : v.toFixed(2).replace('.', ',')}</td>`).join('') + `<td>${pc(c.pesoCls[i], 1)}</td></tr>`).join('') + '</table></div>';
    if (c.volCls) {
      const W = 600, H = 240, l = 44, b = 26, xs = c.volCls.filter((v) => v !== null), ys = c.retCls.filter((v) => v !== null), xm = Math.max(...xs, 0.05) * 1.1, y0 = Math.min(0, ...ys), y1 = Math.max(...ys, 0.05) * 1.1;
      const px = (v) => l + (W - l - 8) * v / xm, py = (v) => 8 + (H - 8 - b) * (1 - (v - y0) / (y1 - y0)), pm = Math.max(...c.pesoCls, 0.01);
      let g = `<line x1="${l}" x2="${W - 8}" y1="${py(0)}" y2="${py(0)}" stroke="var(--linha)"/>`;
      c.classes.forEach((n, i) => { if (c.volCls[i] === null || c.retCls[i] === null) return; const r = 4 + 14 * Math.sqrt(c.pesoCls[i] / pm); g += `<circle cx="${px(c.volCls[i])}" cy="${py(c.retCls[i])}" r="${r}" fill="var(--acento)" opacity=".55"/><text x="${px(c.volCls[i]) + r + 2}" y="${py(c.retCls[i]) + 4}" font-size="11" fill="var(--txt)">${esc(n)}</text>`; });
      for (let k = 0; k <= 4; k++) { const vx = xm * k / 4, vy = y0 + (y1 - y0) * k / 4; g += `<text x="${px(vx)}" y="${H - 8}" font-size="10" fill="var(--sub)" text-anchor="middle">${pc(vx)}</text><text x="${l - 4}" y="${py(vy) + 3}" font-size="10" fill="var(--sub)" text-anchor="end">${pc(vy)}</text>`; }
      h += `<h3>Risco x retorno por classe</h3><svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${W}px">${g}</svg><p class="peq">horizontal = volatilidade ao ano; vertical = retorno médio ao ano em R$; bolha = peso.</p>`;
      h += '<table><tr><th>Classe</th><th>Peso</th><th>Vol.</th><th>Retorno</th><th>Parte do risco</th></tr>' + c.classes.map((n, i) => `<tr><td>${esc(n)}</td><td>${pc(c.pesoCls[i], 1)}</td><td>${pc(c.volCls[i], 1)}</td><td>${pc(c.retCls[i], 1)}</td><td>${pc(c.parteRisco[i])}</td></tr>`).join('') + '</table>';
    }
    h += `<h3>Ativos</h3><div class="rolagem"><table><tr><th>Ativo</th><th>Classe</th><th>Peso</th><th>Meses</th><th>Vol.</th><th>Corr. carteira</th><th>Usar</th></tr>` +
      c.ativos.map((a) => `<tr><td>${esc(a.ativo)}</td><td>${esc(a.classe)}</td><td>${pc(a.peso, 1)}</td><td>${a.meses}${a.saltos ? ' (' + a.saltos + ' salto)' : ''}</td><td>${pc(a.vol)}</td><td>${a.corr === null ? '' : a.corr.toFixed(2).replace('.', ',')}</td><td><a href="#" data-co="usar:${esc(a.ativo)}">${((D.correlacaoUsar || {})[a.ativo] === 'Não') ? 'Não' : 'Sim'}</a></td></tr>`).join('') + '</table></div>';
    h += `<p><button data-co="mat">${st.ativos ? 'Esconder' : 'Ver'} matriz entre ativos</button></p>`;
    if (st.ativos) h += '<div class="rolagem"><table><tr><th></th>' + c.nomes.map((x) => `<th>${esc(x.slice(0, 5))}</th>`).join('') + '</tr>' + c.nomes.map((n, i) => `<tr><td>${esc(n)}</td>` + c.matAt[i].map((v) => `<td style="${cor(v)}">${v === null ? '' : v.toFixed(1).replace('.', ',')}</td>`).join('') + '</tr>').join('') + '</table></div>';
    return h + '</div>';
  }
  function acao(C, v) {
    if (v === 'mat') { st.ativos = !st.ativos; C.render(); return true; }
    if (v.startsWith('usar:')) { const D = C.E.dados.carteira, tk = v.slice(5); D.correlacaoUsar = D.correlacaoUsar || {}; if (D.correlacaoUsar[tk] === 'Não') delete D.correlacaoUsar[tk]; else D.correlacaoUsar[tk] = 'Não'; C.E.cot = { msg: 'Vale no próximo "Recalcular agora".' }; C.mudou(); return true; }
    return false;
  }
  function entrada(C, el) { if (el.dataset.coin === 'anos') { const n = Math.max(1, Math.min(5, Math.round(+el.value) || 5)); C.E.dados.carteira.correlacaoAnos = n; C.E.cot = { msg: 'Vale no próximo "Recalcular agora".' }; C.mudou(); } }
  const api = { tela, acao, entrada };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaCorrelacao = api;
})(typeof window !== 'undefined' ? window : globalThis);
