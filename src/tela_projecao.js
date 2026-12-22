// Tela Projeção (12 meses à frente) — funcional, sem design final.
(function (root) {
  'use strict';
  const nf = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const rs = (v) => (v < 0 ? '−R$\u00a0' : 'R$\u00a0') + nf.format(Math.abs(Math.round(v)));   // v0.74: espaço que não quebra (o valor não parte no meio)
  const st = { vis: 'acum' };
  const C0 = (m) => String(m || '').replace(/^(\d{4})-(\d{2})$/, (x, a, b) => b + '/' + a.slice(2));
  // ---------- painel "Projeção" do Hoje: 3 visões, gráfico interativo na largura real ----------
  const GIF = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  let CT = null;
  const MES3 = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const m3 = (m) => String(m);                                            // a tabela já traz 'jan/27'
  const COR = [['inv', 'Investir', 'var(--c-guard)'], ['cx', 'Caixinhas', 'var(--c-cx)'], ['assin', 'Assinaturas', 'var(--assin)'], ['parc', 'Parcelas', 'var(--c-fixos)'], ['consumo', 'Consumo', 'var(--c-esc)']];
  function resumo(C) {
    CT = C; const P = C.E.proj;
    if (!P || !P.tabela) return `<h2>Projeção de 12 meses</h2><p class="det">${C.esc((P && P.erro) || 'Sem projeção ainda.')}</p>`;
    const T = P.tabela, u = T[T.length - 1], neg = T.filter((l) => l.sobraP50 < 0).length;
    const kp = (r, v, d, cls) => `<div class="pv-k"><span class="rot">${r}</span><b class="${cls || ''}">${v}</b><small>${d}</small></div>`;
    const info = P.bt ? ` data-tip="${C.esc('Teste no passado: erro médio ' + rs(P.bt.mae) + ' (o ingênuo erraria ' + rs(P.bt.maeIngenuo) + '); ' + Math.round(P.bt.dentro * 100) + '% dos pontos caíram dentro da faixa.')}"` : '';
    return `<div class="ex-cab"><div><h2>Próximos 12 meses</h2></div><div class="ex-vis">${[['acum', 'Acumulado'], ['mensal', '<span class="lg">Sobra por mês</span><span class="ct">Por mês</span>'], ['compr', 'Compromissos']].map(([k, t]) => `<button class="${st.vis === k ? 'ativo' : ''}" data-pj="${k}">${t}</button>`).join('')}</div></div>
      <div class="pj12-kpis">${kp('Em ' + m3(u.mes), rs(u.acuP50), 'faixa ' + rs(u.acuP10) + ' a ' + rs(u.acuP90), u.acuP50 < 0 ? 'ruim' : 'ok')}${kp('Sobra mediana por mês', rs(T.reduce((a, l) => a + l.sobraP50, 0) / T.length), neg ? neg + (neg === 1 ? ' mês no vermelho' : ' meses no vermelho') : 'nenhum mês no vermelho', neg ? 'ruim' : '')}${P.podeP25 > 0 ? kp('Pode gastar a mais', rs(P.podeP25), 'ou ' + rs(P.podeMes) + ' por mês') : ''}</div>
      ${P.tipicoMeses ? `<p class="sh-nota">Consumo do dia a dia: típico ${rs(P.consumoMediana)}/mês (média dos cenários ${rs(P.consumoMedia)}), a partir de ${C.esc(P.tipicoMeses)}.</p>` : ''}
      <div class="pv-g pj12-g" data-pjg${info}></div><div class="legenda pv-leg">${st.vis === 'compr' ? COR.map((c) => `<span><i class="lg-l" style="background:${c[2]};height:8px"></i>${c[1]}</span>`).join('') + '<span><i class="lg-l" style="background:var(--txt)"></i>renda</span>' : '<span><i class="lg-l" style="background:var(--acento)"></i>mediana</span><span><i class="lg-l" style="background:var(--acento);opacity:.3;height:8px"></i>faixa provável (P10 a P90)</span>'}</div>
      <img class="pp-gancho" alt="" src="${GIF}" onload="TelaProjecao.depois()">`;
  }
  function depois() {
    const C = CT, alvo = document.querySelector('[data-pjg]'); if (!C || !alvo || !C.E.proj || !C.E.proj.tabela) return;
    const T = C.E.proj.tabela, n = T.length, G = root.Graf, W = Math.max(300, alvo.clientWidth || 600), H = W < 480 ? 230 : 300, l0 = 50, r0 = 12, t0 = 12, b0 = 26;
    const draw = 'pathLength="1" class="pv-draw"';
    let vals = [0];
    if (st.vis === 'acum') T.forEach((l) => vals.push(l.acuP10, l.acuP90)); else if (st.vis === 'mensal') T.forEach((l) => vals.push(l.sobraP10, l.sobraP90)); else T.forEach((l) => vals.push(l.renda, l.inv + l.cx + l.assin + l.parc + l.consumo));
    let mx = Math.max(...vals), mn = Math.min(...vals); const pad = (mx - mn) * 0.06 || 1; mx += pad; if (mn < 0) mn -= pad;
    const X = (i) => l0 + (i + 0.5) / n * (W - l0 - r0), Y = (v) => t0 + (mx - v) / (mx - mn) * (H - t0 - b0), bw = (W - l0 - r0) / n;
    const nice = (mx - mn) > 40000 ? 10000 : (mx - mn) > 16000 ? 5000 : (mx - mn) > 6000 ? 2000 : (mx - mn) > 2500 ? 1000 : 500;
    let sv = ''; for (let v = Math.ceil(mn / nice) * nice; v <= mx; v += nice) sv += `<line x1="${l0}" x2="${W - r0}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="${v === 0 ? 'var(--fio-forte)' : 'var(--fio)'}"/><text x="${l0 - 6}" y="${(Y(v) + 3.5).toFixed(1)}" text-anchor="end" font-size="11" fill="var(--sub)">${v === 0 ? '0' : (Math.abs(v) >= 1000 ? (v / 1000).toString().replace('.', ',').replace('-', '−') + ' mil' : v)}</text>`;
    T.forEach((l, i) => { if (W > 520 || i % 2 === 0) sv += `<text x="${X(i).toFixed(1)}" y="${H - 7}" text-anchor="middle" font-size="11" fill="var(--sub)">${m3(l.mes)}</text>`; });
    let info;
    if (st.vis === 'compr') {
      const bwid = Math.min(40, bw * 0.62);
      T.forEach((l, i) => { let acc = 0; COR.forEach(([k, , c], j) => { const v = Math.max(0, l[k] || 0); if (v > 0) sv += `<rect class="pv-bar" x="${(X(i) - bwid / 2).toFixed(1)}" y="${Y(acc + v).toFixed(1)}" width="${bwid.toFixed(1)}" height="${(Y(acc) - Y(acc + v)).toFixed(1)}" fill="${c}" style="transform-origin:${X(i).toFixed(1)}px ${Y(0).toFixed(1)}px;animation-delay:${i * 35}ms"/>`; acc += v; }); });
      sv += `<path ${draw} d="${G.suave(T.map((l, i) => [X(i), Y(l.renda)]))}" fill="none" stroke="var(--txt)" stroke-width="2.4" stroke-linecap="round"/>`;
      info = (i) => { const l = T[i]; return { x: X(i), pts: [{ y: Y(l.renda), cor: 'var(--txt)' }], html: `<strong>${m3(l.mes)}</strong><div>renda<b>${rs(l.renda)}</b></div>` + COR.map((c) => `<div>${c[1]}<b>${rs(l[c[0]] || 0)}</b></div>`).join('') + `<div>sobra<b>${rs(l.renda - COR.reduce((a, c) => a + (l[c[0]] || 0), 0))}</b></div>` }; };
    } else {
      const a = st.vis === 'acum' ? ['acuP10', 'acuP50', 'acuP90'] : ['sobraP10', 'sobraP50', 'sobraP90'];
      if (st.vis === 'mensal') {
        const bwid = Math.min(34, bw * 0.55);
        T.forEach((l, i) => { const v = l[a[1]], neg = v < 0; sv += `<line x1="${X(i).toFixed(1)}" x2="${X(i).toFixed(1)}" y1="${Y(l[a[2]]).toFixed(1)}" y2="${Y(l[a[0]]).toFixed(1)}" stroke="var(--sub)" stroke-width="1.6" opacity=".55"/><rect class="pv-bar" x="${(X(i) - bwid / 2).toFixed(1)}" y="${Math.min(Y(v), Y(0)).toFixed(1)}" width="${bwid.toFixed(1)}" height="${Math.max(2, Math.abs(Y(v) - Y(0))).toFixed(1)}" rx="4" fill="${neg ? 'var(--ruim)' : 'var(--bom)'}" opacity=".82" style="transform-origin:${X(i).toFixed(1)}px ${Y(0).toFixed(1)}px;animation-delay:${i * 35}ms"/>`; });
      } else {
        sv += `<path class="pv-area" d="${G.faixa(T.map((l, i) => [X(i), Y(l[a[2]])]), T.map((l, i) => [X(i), Y(l[a[0]])]))}" fill="var(--acento)" opacity=".16"/><path ${draw} d="${G.suave(T.map((l, i) => [X(i), Y(l[a[1]])]))}" fill="none" stroke="var(--acento)" stroke-width="2.8" stroke-linecap="round"/><circle class="pv-pop" cx="${X(n - 1).toFixed(1)}" cy="${Y(T[n - 1][a[1]]).toFixed(1)}" r="5" fill="var(--acento)"/>`;
      }
      info = (i) => { const l = T[i]; return { x: X(i), pts: [{ y: Y(l[a[1]]), cor: 'var(--acento)' }], html: `<strong>${m3(l.mes)}</strong><div>mediana<b>${rs(l[a[1]])}</b></div><div>faixa<b>${rs(l[a[0]])} a ${rs(l[a[2]])}</b></div>` + (st.vis === 'acum' ? `<div>sobra do mês<b>${rs(l.sobraP50)}</b></div>` : `<div>renda<b>${rs(l.renda)}</b></div>`) }; };
    }
    alvo.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Projeção de 12 meses" style="display:block;overflow:visible;cursor:crosshair">${sv}</svg>`;
    G.cursor({ alvo, W, H, x0: l0, x1: W - r0, T: t0, B: b0, idx: (xs) => Math.max(0, Math.min(n - 1, Math.floor((xs - l0) / bw))), info });
  }
  function acao(C, v) { if (['acum', 'mensal', 'compr'].includes(v)) { st.vis = v; C.render(); return true; } return false; }
  function tela(C) {
    return `<div class="sl"><h1 class="sl-t">Projeção de 12 meses</h1><div class="painel">${resumo(C)}</div></div>`;
  }
  const api = { tela, acao, resumo, depois };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaProjecao = api;
})(typeof window !== 'undefined' ? window : globalThis);
