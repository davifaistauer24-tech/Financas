// Patrimônio líquido no topo do hub Patrimônio (v0.69): carteira + caixinhas (só a sua parte), e a evolução mês a mês
// pelas fotos que a Liberdade já grava (dados.fotosLiberdade[mes].pat). Não grava nada.
(function (root) {
  'use strict';
  const mod = (nome, arq) => (typeof module !== 'undefined' && module.exports ? require('./' + arq) : root[nome]);
  const r2 = (x) => Math.round(x * 100) / 100;

  function atual(dados, res, hoje) {
    let carteira = 0, temCarteira = false, caixinhas = 0, ela = 0, temCx = false;
    try { const K = mod('Carteira', 'carteira.js').calcular(dados); if (K.ok) { carteira = K.total; temCarteira = true; } } catch (e) { /* */ }
    try {
      if ((dados.caixinhas || []).length) {
        const S = mod('Caixinhas', 'caixinhas.js').carregar(dados, res.renda, hoje);
        S.itens.forEach((x) => { if (!x.temSaldo || !S.noTotal(x)) return; temCx = true; caixinhas += x.hoje - x.hojeDela; ela += x.soMinha ? 0 : x.hojeDela; });
      }
    } catch (e) { /* */ }
    return { carteira: r2(carteira), caixinhas: r2(caixinhas), ela: r2(ela), total: r2(carteira + caixinhas), temCarteira, temCx, vazio: !temCarteira && !temCx };
  }
  // [{ mes, v }] das fotos da Liberdade, em ordem
  function serie(dados) {
    const F = (dados && dados.fotosLiberdade) || {};
    return Object.keys(F).filter((m) => /^\d{4}-\d{2}$/.test(m) && F[m] && typeof F[m].pat === 'number' && isFinite(F[m].pat)).sort().map((mes) => ({ mes, v: F[mes].pat }));
  }
  // variação do último mês sobre o anterior e sobre o primeiro
  function variacao(s) {
    if (s.length < 2) return null;
    const a = s[s.length - 2].v, u = s[s.length - 1].v, p = s[0].v;
    return { mes: r2(u - a), desde: r2(u - p), pctMes: a > 0 ? (u - a) / a : null };
  }

  // gráfico de linha pequeno (SVG) da série; fmt(v) escreve o valor, mes(k) o mês curto. Letras de 11 px ou mais.
  function svg(s, fmt, mes, larg) {
    if (s.length < 2) return '';
    const G = mod('Graf', 'graf.js'), W = Math.max(280, Math.round(larg || 320)), H = W > 480 ? 140 : 104, L = 6, R = 6, T = 22, B = 20, n = s.length;
    const vs = s.map((p) => p.v), mx = Math.max(...vs), mn = Math.min(...vs), pad = (mx - mn) * 0.12 || Math.max(1, mx * 0.05);
    const y0 = mn - pad, y1 = mx + pad, X = (i) => L + i * (W - L - R) / (n - 1), Y = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
    const pts = s.map((p, i) => [X(i), Y(p.v)]), d = G.suave(pts), ult = pts[n - 1];
    const area = d + 'L' + ult[0].toFixed(1) + ',' + (H - B) + 'L' + pts[0][0].toFixed(1) + ',' + (H - B) + 'Z';
    const passo = Math.max(1, Math.ceil(n / 6));                                      // no máximo ~6 meses escritos no eixo
    const eixo = s.map((p, i) => (i % passo === 0 || i === n - 1) && !(i !== n - 1 && n - 1 - i < passo) ? `<text x="${X(i).toFixed(1)}" y="${H - 5}" font-size="11" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}" style="fill:var(--sub)">${mes(p.mes)}</text>` : '').join('');
    const bolas = s.map((p, i) => `<circle cx="${pts[i][0].toFixed(1)}" cy="${pts[i][1].toFixed(1)}" r="${i === n - 1 ? 4 : 2.6}" style="fill:${i === n - 1 ? 'var(--acento)' : 'var(--card)'};stroke:var(--acento)" stroke-width="2" data-tip="${mes(p.mes)} · ${fmt(p.v)}"/><circle cx="${pts[i][0].toFixed(1)}" cy="${pts[i][1].toFixed(1)}" r="12" fill="transparent" data-tip="${mes(p.mes)} · ${fmt(p.v)}"/>`).join('');
    const rot = `<text x="${Math.min(W - R, ult[0]).toFixed(1)}" y="${Math.max(12, ult[1] - 9).toFixed(1)}" font-size="12" text-anchor="end" style="fill:var(--txt);font-weight:700">${fmt(s[n - 1].v)}</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Evolução do patrimônio mês a mês"><defs><linearGradient id="ptG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--acento)" stop-opacity=".28"/><stop offset="1" stop-color="var(--acento)" stop-opacity=".02"/></linearGradient></defs>`
      + `<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" style="stroke:var(--fio)"/><path d="${area}" fill="url(#ptG)"/><path d="${d}" fill="none" style="stroke:var(--acento)" stroke-width="2.4" stroke-linecap="round"/>${bolas}${rot}${eixo}</svg>`;
  }

  const api = { atual, serie, variacao, svg };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Patrimonio = api;
})(typeof window !== 'undefined' ? window : globalThis);
