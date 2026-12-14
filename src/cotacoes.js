// Cotações automáticas (Edge Function "cotacoes" do Supabase → Yahoo Finance + Banco Central).
// Substitui o tipo de dado "Ações/Moedas" e o STOCKHISTORY do Excel. Lógica pura: monta o pedido e aplica a resposta.
// Valor R$ = Qtd × cotação × câmbio da moeda (como TabelaCarteira); ativo com Valor manual (renda fixa) não muda.
// Correlação: porte do ModuloCorrelacao (retornos mensais em R$, saltos fora exceto cripto, peso = valor atual).
(function (root) {
  'use strict';
  const r2 = (x) => Math.round(x * 100) / 100;
  const manual = (a) => a.valorManual !== '' && a.valorManual !== undefined && a.valorManual !== null;
  const FX = { USD: 'USDBRL=X', GBP: 'GBPBRL=X', EUR: 'EURBRL=X' };
  // SeriePadrao (ModuloCorrelacao) em código do Yahoo
  function simbolo(C, a, paraCorrelacao) {
    const ov = (C.yahoo || {})[a.ticker]; if (ov) return ov;
    const u = String(a.ticker || '').trim().toUpperCase();
    if (manual(a)) { if (!paraCorrelacao) return ''; if (u.includes('IPCA')) return 'IMAB11.SA'; if (u.includes('PREFIX') || u.includes('PRÉ')) return 'IRFM11.SA'; return ''; }
    if (/\.L$/.test(u)) return u;
    if (/^[A-Z]{4}\d{1,2}$/.test(u)) return u + '.SA';
    if (u === 'BTC' || u === 'ETH') return u + '-USD';           // BTC-BRL dá 404 no Yahoo a partir do Supabase; em US$ × câmbio
    return u;
  }
  const somaMes = (k, n) => { const t = +k.slice(0, 4) * 12 + (+k.slice(5, 7) - 1) + n; return Math.floor(t / 12) + '-' + String((t % 12) + 1).padStart(2, '0'); };
  function pedido(dados, hoje, opt) {
    const C = dados.carteira || { ativos: [] }, q = new Set(Object.values(FX)), h = new Set();
    C.ativos.forEach((a) => { const s = simbolo(C, a, false); if (s) q.add(s); });
    if (opt && opt.hist) { Object.values(FX).forEach((s) => h.add(s)); C.ativos.forEach((a) => { if (+a.valor > 0) { const s = simbolo(C, a, true); if (s) h.add(s); } }); }
    const cdi = dados.cdi || [], ip = dados.ipca || [];
    const cdiDesde = cdi.length ? cdi[cdi.length - 1][0] : somaMes(hoje.slice(0, 7), -26) + '-01';
    const ipcaDesde = ip.length ? ip.map((x) => x.mes).sort().pop() : somaMes(hoje.slice(0, 7), -26);
    return { q: [...q], h: [...h], bcb: { cdiDesde, ipcaDesde } };
  }
  function fatorMoeda(cambio, moeda) {
    if (!moeda || moeda === 'BRL') return 1;
    if (moeda === 'GBp' || moeda === 'GBX') return cambio.GBP ? cambio.GBP / 100 : 0;
    return cambio[moeda] || 0;
  }
  // aplica a resposta; devolve { n, sem: [tickers sem cotação], erros }
  function aplicar(dados, resp, hoje) {
    const C = dados.carteira; if (!C || !resp) return { n: 0, sem: [], erros: ['sem carteira'] };
    const cot = resp.cot || {}, sem = []; let n = 0;
    C.cambio = C.cambio || {};
    Object.keys(FX).forEach((m) => { const x = cot[FX[m]]; if (x && x.preco > 0) C.cambio[m] = Math.round(x.preco * 1e4) / 1e4; });
    C.ativos.forEach((a) => {
      const s = simbolo(C, a, false); if (!s) return;
      const x = cot[s]; if (!x) { sem.push(a.ticker); return; }
      const f = fatorMoeda(C.cambio, x.moeda); if (!(f > 0)) { sem.push(a.ticker + ' (' + x.moeda + ')'); return; }
      // cotado em pence (GBp/GBX): guarda o preço em libras, para casar com a.moeda = 'GBP' (o definirQtd da carteira usa os dois)
      const pence = x.moeda === 'GBp' || x.moeda === 'GBX';
      a.preco = pence ? x.preco / 100 : x.preco; a.moeda = pence ? 'GBP' : x.moeda; a.cotEm = x.em || '';
      const q = +a.qtd || 0; a.valor = r2(q * x.preco * f); a.digitado = false; n++;
    });
    C.valor = C.ativos.reduce((t, a) => t + (+a.valor || 0), 0); C.em = hoje; C.manual = false; C.cotEm = new Date().toISOString();
    if (Array.isArray(resp.cdi) && resp.cdi.length) { const m = new Map((dados.cdi || []).map((x) => [x[0], x[1]])); resp.cdi.forEach((x) => m.set(x[0], x[1])); dados.cdi = [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)); }
    if (Array.isArray(resp.ipca) && resp.ipca.length) { const m = new Map((dados.ipca || []).map((x) => [x.mes, x.pct])); resp.ipca.forEach((x) => m.set(x.mes, x.pct)); dados.ipca = [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([mes, pct]) => ({ mes, pct })); }
    let corr = null;
    if (resp.hist && Object.keys(resp.hist).length) { corr = correlacao(dados, resp.hist, hoje); if (corr) { C.correlacao = corr; (C.classes || []).forEach((c) => { const i = corr.classes.indexOf(c.classe); c.risco = i >= 0 ? corr.parteRisco[i] : null; }); } }
    return { n, sem, erros: resp.erros || [], corr: !!corr };
  }

  // ---------- correlação ----------
  const media = (x) => x.reduce((a, b) => a + b, 0) / x.length;
  const desvio = (x) => { if (x.length < 2) return null; const m = media(x); return Math.sqrt(x.reduce((a, b) => a + (b - m) * (b - m), 0) / (x.length - 1)); };
  function correl(a, b, minimo) {
    const xa = [], xb = []; a.forEach((v, i) => { if (v !== null && b[i] !== null) { xa.push(v); xb.push(b[i]); } });
    if (xa.length < (minimo || 2)) return null;
    const ma = media(xa), mb = media(xb); let s = 0, sa = 0, sb = 0;
    xa.forEach((v, i) => { s += (v - ma) * (xb[i] - mb); sa += (v - ma) * (v - ma); sb += (xb[i] - mb) * (xb[i] - mb); });
    return sa > 0 && sb > 0 ? s / Math.sqrt(sa * sb) : null;
  }
  const num = (x) => x.filter((v) => v !== null);
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const mmAA = (k) => MES[+k.slice(5, 7) - 1] + '/' + k.slice(2, 4);
  function correlacao(dados, hist, hoje, anos) {
    const C = dados.carteira; anos = anos || (C.correlacaoAnos || 5);
    const fim = somaMes(hoje.slice(0, 7), -1), meses = []; for (let k = somaMes(fim, -anos * 12); k <= fim; k = somaMes(k, 1)) meses.push(k);
    const serieEm = (sym) => { const h = hist[sym]; if (!h) return null; const mp = {}; h.m.forEach((k, i) => { mp[k] = h.c[i]; }); return { moeda: h.moeda, v: meses.map((k) => (mp[k] > 0 ? mp[k] : null)) }; };
    const fx = { BRL: meses.map(() => 1) }; Object.keys(FX).forEach((m) => { const s = serieEm(FX[m]); if (s) fx[m] = s.v; });
    const usar = C.correlacaoUsar || {};
    const total = C.ativos.reduce((t, a) => t + (+a.valor || 0), 0);
    const ativos = [];
    C.ativos.filter((a) => +a.valor > 0).forEach((a) => {
      const sym = simbolo(C, a, true), s = sym ? serieEm(sym) : null;
      const moeda = s ? (s.moeda === 'GBp' || s.moeda === 'GBX' ? 'GBP' : s.moeda || 'BRL') : '';
      const div = s && (s.moeda === 'GBp' || s.moeda === 'GBX') ? 100 : 1, f = fx[moeda] || null;
      const px = s && f ? s.v.map((v, i) => (v !== null && f[i] ? v * f[i] / div : null)) : meses.map(() => null);
      const cripto = /cript/i.test(a.classe); let saltos = 0;
      const ret = px.slice(1).map((b, i) => { const p = px[i]; if (p === null || b === null) return null; const rx = b / p - 1; if (!cripto && (rx <= -0.45 || rx >= 0.8)) { saltos++; return null; } return rx; });
      const u = usar[a.ticker] === 'Não' ? 'Não' : 'Sim';
      ativos.push({ ativo: a.ticker, classe: a.classe, serie: sym, moeda, usar: u, peso: u === 'Não' || !(total > 0) ? 0 : a.valor / total, meses: num(ret).length, saltos, ret });
    });
    if (!ativos.some((a) => a.meses >= 12)) return null;
    const nR = meses.length - 1;
    const pond = (lista) => { const r = []; for (let t = 0; t < nR; t++) { let s = 0, w = 0; lista.forEach((a) => { if (a.ret[t] !== null && a.peso > 0) { s += a.ret[t] * a.peso; w += a.peso; } }); r.push(w > 0 ? s / w : null); } return r; };
    const RP = pond(ativos);
    ativos.forEach((a) => { const d = desvio(num(a.ret)); a.vol = d === null ? null : d * Math.sqrt(12); a.corr = correl(a.ret, RP); });
    const classes = [...new Set(ativos.filter((a) => a.peso > 0).map((a) => a.classe))];
    const CR = classes.map((c) => pond(ativos.filter((a) => a.classe === c)));
    const pesoCls = classes.map((c) => ativos.filter((a) => a.classe === c).reduce((t, a) => t + a.peso, 0));
    const matCls = classes.map((_, i) => classes.map((__, j) => (i === j ? 1 : correl(CR[i], CR[j]))));
    const volCls = CR.map((x) => { const d = desvio(num(x)); return d === null ? null : d * Math.sqrt(12); });
    const corrCls = CR.map((x) => correl(x, RP));
    const retCls = CR.map((x) => { const v = num(x); return v.length >= 12 ? Math.pow(v.reduce((p, y) => p * (1 + y), 1), 12 / v.length) - 1 : null; });
    const rp = num(RP), volC = desvio(rp) * Math.sqrt(12);
    let v = 1, pk = 1, queda = 0; rp.forEach((y) => { v *= 1 + y; pk = Math.max(pk, v); queda = Math.min(queda, v / pk - 1); });
    const qv = ativos.filter((a) => a.vol !== null), volMed = qv.reduce((t, a) => t + a.peso * a.vol, 0) / (qv.reduce((t, a) => t + a.peso, 0) || 1);
    const matAt = ativos.map((a, i) => ativos.map((b, j) => (i === j ? 1 : correl(a.ret, b.ret, 12))));
    const medPond = (mat, w) => { let s = 0, q = 0; mat.forEach((l, i) => l.forEach((c, j) => { if (i !== j && c !== null) { s += c * w[i] * w[j]; q += w[i] * w[j]; } })); return q > 0 ? s / q : null; };
    const parteRisco = classes.map((_, i) => (volC > 0 && volCls[i] !== null && corrCls[i] !== null ? pesoCls[i] * volCls[i] * corrCls[i] / volC : null));
    const resumo = [
      { k: 'Volatilidade da carteira (ao ano)', v: volC },
      { k: 'Retorno médio (ao ano, em R$)', v: Math.pow(rp.reduce((p, y) => p * (1 + y), 1), 12 / rp.length) - 1 },
      { k: 'Pior mês', v: Math.min(...rp) },
      { k: 'Maior queda (do pico ao fundo)', v: queda },
      { k: 'Volatilidade média dos ativos (ponderada)', v: volMed },
      { k: 'Razão de diversificação (vol. média / vol. da carteira)', v: volC > 0 ? volMed / volC : null },
      { k: 'Correlação média entre ativos (ponderada)', v: medPond(matAt, ativos.map((a) => a.peso)) },
      { k: 'Correlação média entre classes (ponderada)', v: medPond(matCls, pesoCls) },
    ];
    return { periodo: mmAA(meses[1]) + ' a ' + mmAA(fim) + '  ·  ' + rp.length + ' meses', em: hoje, anos, resumo, classes, matCls, pesoCls, volCls, retCls, corrCls, parteRisco,
      ativos: ativos.map(({ ret, ...x }) => x), nomes: ativos.map((a) => a.ativo), matAt, auto: true };
  }
  const api = { simbolo, pedido, aplicar, correlacao, fatorMoeda, FX };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Cotacoes = api;
})(typeof window !== 'undefined' ? window : globalThis);
