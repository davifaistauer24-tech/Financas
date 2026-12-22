// Tela Previsão (fim do mês dia a dia, meses fechados, Modelo do Ritmo) — porte de ModuloPrevisao, sem design final.
(function (root) {
  'use strict';
  const mod = (nome, arq) => (typeof module !== 'undefined' && module.exports ? require('./' + arq) : root[nome]);
  const nf = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), n0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const rs = (v) => (v == null || v === false ? '–' : 'R$ ' + nf.format(v));
  const r0 = (v) => (v == null || v === false ? '–' : 'R$ ' + n0.format(v));
  const sg = (v) => (v >= 0 ? '+' : '−') + 'R$ ' + n0.format(Math.abs(v));
  const pc = (v) => (v == null ? '–' : (Math.round(v * 100) + '%').replace('-', '−'));
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const nm = (k) => MESES[+k.slice(5, 7) - 1] + '/' + k.slice(0, 4);
  const st = { mes: '', msg: '' }; let CT = null;
  const GIF = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  const pr = (l) => (l && l.modelo !== false ? l.modelo : l && l.proj);
  const curto = (k) => MESES[+k.slice(5, 7) - 1].slice(0, 3) + '/' + k.slice(2, 4);
  function detalhes(C, s, lista, P) {
    const E = C.E, esc = C.esc; let h = '';
    h += '<div class="rolagem"><table><tr><th>Dia</th><th>Gasto até o dia</th><th>Modelo</th><th>Faixa 80%</th><th>Projeção atual</th><th>x meta</th></tr>' +
      s.linhas.slice(0, s.ate).reverse().map((l) => `<tr><td>${l.d}</td><td>${rs(l.gasto)}</td><td>${rs(l.modelo)}</td><td>${l.p10 != null ? n0.format(l.p10) + '–' + n0.format(l.p90) : '–'}</td><td>${rs(l.proj)}${l.freio ? ' ⏸' : ''}</td><td>${s.meta > 0 && pr(l) != null ? pc(pr(l) / s.meta - 1) : '–'}</td></tr>`).join('') + '</table></div>';
    // todos os meses
    const res = lista.map((m) => P.serieMes(E.dados, E.res, m));
    h += '<h3>Todos os meses</h3><div class="rolagem"><table><tr><th>Mês</th><th>Gasto final</th><th>Previsão dia 10</th><th>Previsão dia 20</th><th>Erro médio</th></tr>' +
      res.map((x) => `<tr${x.mes === st.mes ? ' style="font-weight:700"' : ''}><td><a href="#" data-pv="mes:${x.mes}">${nm(x.mes)}</a></td><td>${x.fechado ? r0(x.final) : 'em andamento'}</td><td>${r0(x.dia10)}</td><td>${r0(x.dia20)}</td><td${x.erro >= 0.1 ? ' class="ruim"' : ''}>${x.fechado ? pc(x.erro) : '—'}</td></tr>`).join('') +
      '</table></div><p class="peq">Erro médio: média, em todos os dias do mês, de quanto a previsão errou o gasto final.</p>';
    // Modelo do Ritmo (resumo da recalibração)
    const Md = mod('Modelo', 'modelo.js'), mr = E.dados.modeloRitmo;
    h += '<h3>Modelo do Ritmo · erro por trecho</h3>';
    if (mr && mr.trechos) {
      const tr = ['dias 1–7', '8–14', '15–21', '22+'];
      h += '<div class="rolagem"><table><tr><th>Modelo</th>' + tr.map((t) => `<th>${t}</th>`).join('') + '</tr>' +
        Md.NOMES.map((n, m) => `<tr><td>${esc(n)}</td>` + mr.trechos.map((t) => `<td${t.venc === m ? ' style="font-weight:700;color:var(--acento)"' : ''}>${pc(t.mae[m])}</td>`).join('') + '</tr>').join('') +
        `<tr><td>Faixa 80%</td>${mr.trechos.map((t) => `<td>${pc(t.q10)} a ${t.q90 > 0 ? '+' : ''}${pc(t.q90)}</td>`).join('')}</tr></table></div>`;
      const e3 = (mr.trechos.slice(0, 3).reduce((a, t) => a + t.erro, 0)) / 3, a3 = mr.trechos.slice(0, 3).reduce((a, t) => a + t.mae[0], 0) / 3;
      h += `<p class="peq">Em negrito, o vencedor de cada trecho. Até o dia 21 o modelo erra ${pc(e3)} (a Projeção atual errava ${pc(a3)}). Calibrado em ${C.dataBR(mr.calibradoEm)} · base: ${mr.meses} meses (${esc(mr.baseDe)} a ${esc(mr.baseAte)})${mr.meses < 6 ? ' · com menos de 6 meses fica a Mistura fixa' : ''} · k = ${mr.kz}.</p>`;
    } else h += '<p>Ainda não calibrado.</p>';
    h += `<p>Meses fora do modelo <input size="20" placeholder="ex.: 2026-10;2026-11" data-pvin="fora" value="${esc(E.dados.mesesForaModelo || '')}"> <button data-pv="recal">Recalibrar agora</button>${st.msg ? ' <span class="peq">' + esc(st.msg) + '</span>' : ''}</p><p class="peq">Mês fora continua nas contas; só o modelo deixa de aprender com ele.</p></div>`;
    return h;
  }
  function tela(C) {
    const E = C.E; if (!E.res) return ''; CT = C;
    const P = mod('Previsao', 'previsao.js'), lista = P.meses(E.dados, E.res);
    if (!st.mes || !lista.includes(st.mes)) st.mes = lista[0];
    const s = st.mes ? P.serieMes(E.dados, E.res, st.mes) : null;
    let h = '<div class="sl pv"><h1 class="sl-t">Previsão do mês</h1>';
    if (!s) return h + '<p>Sem dados do mês.</p></div>';
    h += `<div class="pp-meses pv-meses">${lista.slice().reverse().map((m) => `<button class="${m === st.mes ? 'sel' : ''}" data-pv="mes:${m}">${curto(m)}</button>`).join('')}</div>`;
    const u = s.linhas[s.ate - 1], prev = s.fechado ? s.final : pr(u), dm = prev - s.meta;
    const dentro = dm <= 0.5;
    // v0.69: vermelho e laranja só quando passa da meta; abaixo dela o gasto fica na cor do Ritmo e a meta em cinza
    const acima = (s.fechado ? s.final : (prev != null ? prev : u.gasto)) > s.meta + 0.5;
    if (!s.fechado) {
      const d7 = Math.max(1, s.ate - 5), a7 = s.linhas[d7 - 1], mud = pr(u) != null && pr(a7) != null && s.ate > 1 ? pr(u) - pr(a7) : null;
      h += `<div class="pv-hero"><div class="pv-k main"><span class="rot">Previsão para o fim do mês</span><b class="pv-n ${dentro ? 'ok' : 'ruim'}">${r0(prev)}</b><span class="pp-chip ${dentro ? 'ok' : 'ruim'}">${dentro ? r0(-dm) + ' abaixo da meta' : r0(dm) + ' acima da meta'}</span>${u.modelo !== false ? `<small>faixa provável ${r0(u.p10)} a ${r0(u.p90)}</small>` : ''}</div>
        <div class="pv-k"><span class="rot">Gasto até hoje</span><b>${r0(u.gasto)}</b><div class="pp-tr"><i style="width:${Math.min(100, u.gasto / (s.meta || 1) * 100)}%;background:var(--acento)"></i></div><small>${Math.round(u.gasto / (s.meta || 1) * 100)}% da meta de ${r0(s.meta)}</small></div>
        <div class="pv-k"><span class="rot">Mudou em ${s.ate - d7} ${s.ate - d7 === 1 ? 'dia' : 'dias'}</span><b class="${mud == null ? '' : mud > 0 ? 'ruim' : 'ok'}">${mud == null ? '—' : sg(mud)}</b><small>${mud == null ? 'primeiros dias' : 'a previsão era ' + r0(pr(a7)) + ' no dia ' + d7}</small></div></div>`;
    } else {
      h += `<div class="pv-hero"><div class="pv-k main"><span class="rot">Gasto final de ${nm(s.mes)}</span><b class="pv-n ${dentro ? 'ok' : 'ruim'}">${r0(s.final)}</b><span class="pp-chip ${dentro ? 'ok' : 'ruim'}">${dentro ? r0(-dm) + ' abaixo da meta' : r0(dm) + ' acima da meta'}</span></div>
        <div class="pv-k"><span class="rot">Previsão no dia 10</span><b>${r0(s.dia10)}</b><small>${s.dia10 ? 'errou ' + Math.round(Math.abs(s.dia10 / s.final - 1) * 100) + '%' : ''}</small></div>
        <div class="pv-k"><span class="rot">Previsão no dia 20</span><b>${r0(s.dia20)}</b><small>${s.dia20 ? 'errou ' + Math.round(Math.abs(s.dia20 / s.final - 1) * 100) + '%' : ''}</small></div></div>`;
    }
    h += `<section class="pp-card"><div class="pp-tt"><h2>${s.fechado ? 'Gasto acumulado no mês' : 'Gasto e caminho até o fim do mês'}</h2></div><div class="pv-g" data-pvg="traj"></div><div class="legenda pv-leg"><span><i class="lg-l" style="background:${acima ? 'var(--ruim)' : 'var(--burn)'}"></i>gasto</span>${s.fechado ? '' : '<span><i class="lg-l tr" style="border-color:var(--acento)"></i>caminho previsto</span><span><i class="lg-l" style="background:var(--acento);opacity:.3;height:8px"></i>faixa provável</span>'}<span><i class="lg-l tr" style="border-color:${acima ? 'var(--aviso)' : 'var(--sub)'}"></i>meta</span>${s.regua && s.regua < s.meta - 1 ? '<span><i class="lg-l tr" style="border-color:var(--sub);opacity:.6"></i>sustentável</span>' : ''}</div></section>`;
    if (s.linhas.some((l) => l.modelo !== false)) h += `<section class="pp-card"><div class="pp-tt"><h2>Como a previsão foi mudando</h2></div><div class="pv-g" data-pvg="evol"></div></section>`;
    h += `<section class="pp-card"><div class="pp-tt"><h2>Todos os meses</h2><span class="det">toque para abrir</span></div><div class="pv-g" data-pvg="meses"></div><div class="legenda pv-leg"><span><i class="lg-l" style="background:var(--acento);height:8px"></i>gasto final</span><span><i class="lg-l" style="background:var(--ruim);height:8px"></i>acima da meta</span><span><i class="lg-p" style="border-color:var(--txt)"></i>previsão no dia 10</span><span><i class="lg-p" style="background:var(--txt);border-color:var(--txt)"></i>previsão no dia 20</span></div></section>`;
    h += `<details class="pv-det"><summary>Tabela dia a dia, modelo e calibração</summary>${detalhes(C, s, lista, P)}</details>`;
    return h + `<img class="pp-gancho" alt="" src="${GIF}" onload="TelaPrevisao.depois()"></div>`;
  }
  // ---------- gráficos (SVG medido na largura real) ----------
  const draw = (d) => `pathLength="1" class="pv-draw" style="animation-delay:${d || 0}ms"`;
  function esq(C, W, H) {
    const l = 46, r = 12, t = 10, b = 24; return { l, r, t, b, W, H, w: W - l - r, h: H - t - b };
  }
  // eixo "redondo" que cobre [lo, hi] com ~4 marcas: passo 1-2-2,5-5 × 10^n, folga de 10% de cada lado, sem ir abaixo de zero
  function eixoFolgado(lo, hi) {
    if (!(hi > lo)) { hi = lo + 100; }
    const fol = (hi - lo) * 0.1; lo = Math.max(0, lo - fol); hi += fol;
    const bruto = (hi - lo) / 4, mag = Math.pow(10, Math.floor(Math.log10(bruto))), f = bruto / mag;
    const passo = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
    return { min: Math.floor(lo / passo) * passo, max: Math.ceil(hi / passo) * passo, passo };
  }
  function grades(g, mx, Y, W, r, l) {
    const passo = mx > 4000 ? 1000 : mx > 1500 ? 500 : mx > 600 ? 200 : 100; let s = '';
    for (let v = 0; v <= mx; v += passo) s += `<line x1="${l}" x2="${W - r}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="var(--fio)"/><text x="${l - 6}" y="${(Y(v) + 3).toFixed(1)}" text-anchor="end" font-size="11" fill="var(--sub)">${n0.format(v)}</text>`;
    return s;
  }
  function gTraj(C, s, alvo) {
    const W = Math.max(300, alvo.clientWidth || 600), H = W < 480 ? 230 : 290, g = esq(C, W, H), n = s.dias, L = s.linhas;
    const u = L[s.ate - 1], fim = pr(u), tem = !s.fechado && typeof fim === 'number';
    const acima = (s.fechado ? s.final : (tem ? fim : u.gasto)) > s.meta + 0.5, corG = acima ? 'var(--ruim)' : 'var(--burn)', corM = acima ? 'var(--aviso)' : 'var(--sub)';
    const vals = [s.meta, s.final || 0, ...L.slice(0, s.ate).map((l) => l.gasto)]; if (tem) vals.push(fim, u.p90 || 0);
    const mx = Math.max(...vals, 1) * 1.08, X = (d) => g.l + (d - 1) / (n - 1) * g.w, Y = (v) => g.t + (1 - v / mx) * g.h;
    let sv = grades(null, mx, Y, W, g.r, g.l);
    [1, 5, 10, 15, 20, 25, n].filter((d, i, a) => a.indexOf(d) === i && (W > 420 || [1, 10, 20, n].includes(d)) && (d === n || X(n) - X(d) > 18) && (!tem || Math.abs(X(d) - X(s.ate)) > 26)).forEach((d) => { sv += `<text x="${X(d).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="var(--sub)">${d}</text>`; });
    sv += `<line x1="${g.l}" x2="${W - g.r}" y1="${Y(s.meta).toFixed(1)}" y2="${Y(s.meta).toFixed(1)}" stroke="${corM}" stroke-width="1.6" stroke-dasharray="5 4"/><text x="${g.l + 6}" y="${(Y(s.meta) - 5).toFixed(1)}" text-anchor="start" font-size="11" font-weight="700" fill="${corM}">meta ${r0(s.meta)}</text>`;
    if (s.regua && s.regua < s.meta - 1) sv += `<line x1="${g.l}" x2="${W - g.r}" y1="${Y(s.regua).toFixed(1)}" y2="${Y(s.regua).toFixed(1)}" stroke="var(--sub)" stroke-width="1" stroke-dasharray="2 4"/><text x="${g.l + 6}" y="${(Y(s.regua) - 5).toFixed(1)}" text-anchor="start" font-size="11" fill="var(--sub)">sustentável ${r0(s.regua)}</text>`;
    const A = L.slice(0, s.ate).map((l) => [X(l.d), Y(l.gasto)]);
    const pts = A.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1));
    sv += `<defs><linearGradient id="pvg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${corG}" stop-opacity=".28"/><stop offset="1" stop-color="${corG}" stop-opacity="0"/></linearGradient></defs>`;
    sv += `<path class="pv-area" d="M${pts.join('L')}L${A[A.length - 1][0].toFixed(1)} ${Y(0).toFixed(1)}L${A[0][0].toFixed(1)} ${Y(0).toFixed(1)}Z" fill="url(#pvg)"/>`;
    if (tem) {
      const x0 = X(s.ate), y0 = Y(u.gasto);
      if (typeof u.p10 === 'number') sv += `<path class="pv-cone" d="M${x0.toFixed(1)} ${y0.toFixed(1)}L${X(n).toFixed(1)} ${Y(u.p90).toFixed(1)}L${X(n).toFixed(1)} ${Y(u.p10).toFixed(1)}Z" fill="var(--acento)" opacity=".16"/>`;
      const T0 = s.traj && s.traj[n] > u.gasto + 0.5 ? (fim - u.gasto) / (s.traj[n] - u.gasto) : 1;
      s.cam = (d) => (s.traj && typeof s.traj[d] === 'number' ? u.gasto + (s.traj[d] - u.gasto) * T0 : null);          // o caminho diário, esticado para terminar na previsão do modelo
      let tr = `M${x0.toFixed(1)} ${y0.toFixed(1)}`; for (let d = s.ate + 1; d <= n; d++) { const v = s.cam(d); if (typeof v === 'number') tr += `L${X(d).toFixed(1)} ${Y(v).toFixed(1)}`; }
      sv += `<path class="pv-fade" d="${tr}" fill="none" stroke="var(--acento)" stroke-width="2.4" stroke-dasharray="6 5"/>`;
      sv += `<circle class="pv-pop" cx="${X(n).toFixed(1)}" cy="${Y(fim).toFixed(1)}" r="5.5" fill="var(--card)" stroke="var(--acento)" stroke-width="3"/><text x="${(X(n) - 10).toFixed(1)}" y="${Math.max(g.t + 10, Y(fim) - 10).toFixed(1)}" text-anchor="end" font-size="12.5" font-weight="800" fill="var(--acento)">${r0(fim)}</text>`;
      sv += `<line x1="${x0.toFixed(1)}" x2="${x0.toFixed(1)}" y1="${g.t}" y2="${H - g.b}" stroke="var(--sub)" stroke-dasharray="2 3" opacity=".6"/><text x="${x0.toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="11" font-weight="800" fill="var(--txt)">hoje</text>`;
    }
    sv += `<path ${draw(0)} d="M${pts.join('L')}" fill="none" stroke="${corG}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`;
    if (s.fechado) sv += `<circle class="pv-pop" cx="${X(n).toFixed(1)}" cy="${Y(s.final).toFixed(1)}" r="5" fill="${corG}"/>`;
    alvo.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Gasto acumulado e previsão" style="display:block;overflow:visible;cursor:crosshair">${sv}</svg>`;
    root.Graf.cursor({ alvo, W, H, x0: g.l, x1: W - g.r, T: g.t, B: g.b, idx: (xs) => Math.max(1, Math.min(n, Math.round(1 + (xs - g.l) / g.w * (n - 1)))),
      info: (d) => {
        const l = L[d - 1], fut = d > s.ate, v = fut ? (s.traj && s.traj[d]) : l.gasto;
        const pts2 = typeof v === 'number' ? [{ y: Y(v), cor: fut ? 'var(--acento)' : corG }] : [];
        return { x: X(d), pts: pts2, html: `<strong>dia ${d}</strong>${fut ? `<div>caminho previsto<b>${r0(v)}</b></div>` : `<div>gasto até o dia<b>${r0(l.gasto)}</b></div>`}<div>meta<b>${r0(s.meta)}</b></div>${!fut && pr(l) != null && l.modelo !== false ? `<div>previsão do dia<b>${r0(pr(l))}</b></div>` : ''}` };
      } });
  }
  function gEvol(C, s, alvo) {
    const L = s.linhas.slice(0, s.ate).filter((l) => l.modelo !== false); if (L.length < 2) { alvo.innerHTML = ''; return; }
    const W = Math.max(300, alvo.clientWidth || 600), H = W < 480 ? 190 : 230, g = esq(C, W, H), n = s.dias;
    // v0.69: o eixo vai do menor ao maior valor (com a meta sempre à vista) em vez de começar no zero, que achatava a curva
    const vals = [s.meta, ...(s.fechado ? [s.final] : []), ...L.map((l) => l.modelo), ...L.map((l) => (typeof l.p10 === 'number' ? l.p10 : l.modelo)), ...L.map((l) => (typeof l.p90 === 'number' ? l.p90 : l.modelo))].filter((v) => typeof v === 'number' && isFinite(v));
    const ef = eixoFolgado(Math.min(...vals), Math.max(...vals)), passo = ef.passo, mxv = ef.max, mnv = ef.min;
    const fimEv = s.fechado ? s.final : L[L.length - 1].modelo, acimaEv = fimEv > s.meta + 0.5, X = (d) => g.l + (d - L[0].d) / Math.max(1, s.ate - L[0].d) * g.w, Y = (v) => g.t + (1 - (v - mnv) / (mxv - mnv || 1)) * g.h;
    let sv = '';
    for (let v = mnv; v <= mxv + 1e-6; v += passo) sv += `<line x1="${g.l}" x2="${W - g.r}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="var(--fio)"/><text x="${g.l - 6}" y="${(Y(v) + 3).toFixed(1)}" text-anchor="end" font-size="11" fill="var(--sub)">${n0.format(v)}</text>`;
    const G = root.Graf, fx = L.filter((l) => typeof l.p10 === 'number');
    if (fx.length > 1) sv += `<path d="${G.faixa(fx.map((l) => [X(l.d), Y(l.p90)]), fx.map((l) => [X(l.d), Y(l.p10)]))}" fill="var(--acento)" opacity=".15"/>`;
    sv += `<line x1="${g.l}" x2="${W - g.r}" y1="${Y(s.meta).toFixed(1)}" y2="${Y(s.meta).toFixed(1)}" stroke="${acimaEv ? 'var(--aviso)' : 'var(--sub)'}" stroke-width="1.6" stroke-dasharray="5 4"/><text x="${g.l + 6}" y="${(Y(s.meta) - 5).toFixed(1)}" text-anchor="start" font-size="11" font-weight="700" fill="${acimaEv ? 'var(--aviso)' : 'var(--sub)'}">meta ${r0(s.meta)}</text>`;
    if (s.fechado) sv += `<line x1="${g.l}" x2="${W - g.r}" y1="${Y(s.final).toFixed(1)}" y2="${Y(s.final).toFixed(1)}" stroke="${acimaEv ? 'var(--ruim)' : 'var(--bom)'}" stroke-width="1.6"/><text x="${W - g.r}" y="${(Y(s.final) - 5).toFixed(1)}" text-anchor="end" font-size="11" font-weight="700" fill="${acimaEv ? 'var(--ruim)' : 'var(--bom)'}">final ${r0(s.final)}</text>`;
    sv += `<path ${draw(0)} d="${G.suave(L.map((l) => [X(l.d), Y(l.modelo)]))}" fill="none" stroke="var(--acento)" stroke-width="2.6" stroke-linecap="round"/>`;
    [L[0].d, 10, 20, s.ate].filter((d, i, a) => d >= L[0].d && d <= s.ate && a.indexOf(d) === i && (d === s.ate || X(s.ate) - X(d) > 44) && (d === L[0].d || X(d) - X(L[0].d) > 44)).forEach((d) => { sv += `<text x="${X(d).toFixed(1)}" y="${H - 6}" text-anchor="${d === s.ate && d !== L[0].d ? 'end' : 'middle'}" font-size="11" fill="var(--sub)">dia ${d}</text>`; });
    alvo.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Evolução da previsão" style="display:block;overflow:visible;cursor:crosshair">${sv}</svg>`;
    // v0.80 · 11. previsão com rastro: pontos da linha para a régua do dia (MicroApp)
    const sv0 = alvo.firstElementChild;
    if (sv0) { sv0.setAttribute('data-mi', 'pr'); sv0.setAttribute('data-j', JSON.stringify({ x: L.map((l) => +X(l.d).toFixed(1)), y: L.map((l) => +Y(l.modelo).toFixed(1)), d: L.map((l) => l.d), v: L.map((l) => Math.round(l.modelo)), meta: Math.round(s.meta) })); }
    G.cursor({ alvo, W, H, x0: g.l, x1: W - g.r, T: g.t, B: g.b, idx: (xs) => { const d = Math.round(L[0].d + (xs - g.l) / g.w * (s.ate - L[0].d)); return Math.max(L[0].d, Math.min(s.ate, d)); },
      info: (d) => { const l = L.find((x) => x.d === d) || L[0]; return { x: X(l.d), pts: [{ y: Y(l.modelo), cor: 'var(--acento)' }], html: `<strong>dia ${l.d}</strong><div>previsão<b>${r0(l.modelo)}</b></div>${l.p10 != null ? `<div>faixa<b>${r0(l.p10)} a ${r0(l.p90)}</b></div>` : ''}<div>gasto até o dia<b>${r0(l.gasto)}</b></div>`, }; } });
  }
  function gMeses(C, alvo) {
    const P = mod('Previsao', 'previsao.js'), E = C.E, lista = P.meses(E.dados, E.res).slice().reverse(), S = lista.map((m) => P.serieMes(E.dados, E.res, m)).filter(Boolean);
    if (!S.length) { alvo.innerHTML = ''; return; }
    const W = Math.max(300, alvo.clientWidth || 600), H = W < 480 ? 200 : 240, g = esq(C, W, H);
    const mx = Math.max(...S.map((x) => Math.max(x.fechado ? x.final : x.linhas[x.ate - 1].gasto, x.dia10 || 0, x.dia20 || 0, x.meta))) * 1.1, Y = (v) => g.t + (1 - v / mx) * g.h;
    const bw = g.w / S.length, nc = W < 480 ? 3 : 6, pr = root.Graf ? root.Graf.passoRotulo(S.length, g.w, nc * 7) : 1; let sv = grades(null, mx, Y, W, g.r, g.l);
    S.forEach((x, i) => {
      const cx = g.l + bw * (i + .5), v = x.fechado ? x.final : x.linhas[x.ate - 1].gasto, sel = x.mes === st.mes, w = Math.min(46, bw * .6);
      const tip = `${nm(x.mes)}: ${x.fechado ? 'gasto final ' + r0(x.final) : 'em andamento, gasto ' + r0(v)} · meta ${r0(x.meta)}${x.dia10 ? ' · dia 10: ' + r0(x.dia10) : ''}${x.dia20 ? ' · dia 20: ' + r0(x.dia20) : ''}${x.erro != null ? ' · erro médio ' + Math.round(x.erro * 100) + '%' : ''}`;
      sv += `<g data-pv="mes:${x.mes}" data-tip="${C.esc(tip)}" style="cursor:pointer"><rect x="${(cx - bw / 2).toFixed(1)}" y="${g.t}" width="${bw.toFixed(1)}" height="${g.h}" fill="${sel ? 'var(--acento)' : 'transparent'}" opacity="${sel ? .1 : 0}"/>
        <rect class="pv-bar" x="${(cx - w / 2).toFixed(1)}" y="${Y(v).toFixed(1)}" width="${w.toFixed(1)}" height="${(Y(0) - Y(v)).toFixed(1)}" rx="4" fill="${x.fechado && x.final > x.meta + 0.5 ? 'var(--ruim)' : 'var(--acento)'}" opacity="${x.fechado ? (sel ? 1 : .55) : .3}" style="transform-origin:${cx.toFixed(1)}px ${Y(0).toFixed(1)}px;animation-delay:${i * 40}ms"/>
        <line x1="${(cx - w / 2 - 3).toFixed(1)}" x2="${(cx + w / 2 + 3).toFixed(1)}" y1="${Y(x.meta).toFixed(1)}" y2="${Y(x.meta).toFixed(1)}" stroke="var(--txt)" stroke-width="1.6" opacity=".7"/>
        ${x.dia10 ? `<circle cx="${(cx - w / 4).toFixed(1)}" cy="${Y(x.dia10).toFixed(1)}" r="3.6" fill="var(--card)" stroke="var(--txt)" stroke-width="1.6"/>` : ''}${x.dia20 ? `<circle cx="${(cx + w / 4).toFixed(1)}" cy="${Y(x.dia20).toFixed(1)}" r="3.6" fill="var(--txt)" stroke="var(--card)" stroke-width="1.2"/>` : ''}
        <text x="${cx.toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="11" ${sel ? 'font-weight="800" fill="var(--txt)"' : 'fill="var(--sub)"'}>${sel || (S.length - 1 - i) % pr === 0 ? curto(x.mes).slice(0, nc) : ''}</text></g>`;
    });
    alvo.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Todos os meses" style="display:block;overflow:visible">${sv}</svg>`;
  }
  function depois() {
    if (!CT) return; const E = CT.E, P = mod('Previsao', 'previsao.js'), s = P.serieMes(E.dados, E.res, st.mes);
    const q = (k) => document.querySelector(`[data-pvg="${k}"]`); if (!s) return;
    if (q('traj')) gTraj(CT, s, q('traj')); if (q('evol')) gEvol(CT, s, q('evol')); if (q('meses')) gMeses(CT, q('meses'));
    const sel = document.querySelector('.pv-meses .sel'); if (sel && sel.parentNode) sel.parentNode.scrollLeft = sel.offsetLeft - sel.parentNode.clientWidth / 2 + sel.offsetWidth / 2;
  }
  function entrada(C, el) {
    if (el.dataset.pvin === 'mes') { st.mes = el.value; C.render(); }
    if (el.dataset.pvin === 'fora') { const v = el.value.split(/[;, ]+/).filter((x) => /^\d{4}-\d{2}$/.test(x)).join(';'); C.E.dados.mesesForaModelo = v; st.msg = 'Clique em Recalibrar para valer.'; C.mudou(); }
  }
  function acao(C, v) {
    if (v.startsWith('mes:')) { st.mes = v.slice(4); C.render(); return true; }
    if (v === 'recal') { const r = mod('Modelo', 'modelo.js').recalibrar(C.E.dados, C.E.hoje); if (r.ok) { C.E.dados.modeloRitmo = r.modelo; st.msg = 'Recalibrado: vencedores ' + r.vencedores.map((m) => mod('Modelo', 'modelo.js').NOMES[m]).join(' · ') + '.'; } else st.msg = 'Não deu: ' + r.motivo; C.mudou(); return true; }
    return false;
  }
  const api = { tela, entrada, acao, depois, eixoFolgado };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaPrevisao = api;
})(typeof window !== 'undefined' ? window : globalThis);
