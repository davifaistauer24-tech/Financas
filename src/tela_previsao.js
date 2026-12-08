// Tela Previsão (fim do mês dia a dia, meses fechados, Modelo do Ritmo) — porte de ModuloPrevisao, sem design final.
(function (root) {
  'use strict';
  const mod = (nome, arq) => (typeof module !== 'undefined' && module.exports ? require('./' + arq) : root[nome]);
  const nf = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), n0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const rs = (v) => (v == null || v === false ? '–' : 'R$ ' + nf.format(v));
  const r0 = (v) => (v == null || v === false ? '–' : 'R$ ' + n0.format(v));
  const sg = (v) => (v >= 0 ? '+' : '−') + 'R$ ' + n0.format(Math.abs(v));
  const pc = (v) => (v == null ? '–' : Math.round(v * 100) + '%');
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const nm = (k) => MESES[+k.slice(5, 7) - 1] + '/' + k.slice(0, 4);
  const st = { mes: '', msg: '' };
  function tela(C) {
    const E = C.E, esc = C.esc; if (!E.res) return '';
    const P = mod('Previsao', 'previsao.js'), lista = P.meses(E.dados, E.res);
    if (!st.mes || !lista.includes(st.mes)) st.mes = lista[0];
    const s = st.mes ? P.serieMes(E.dados, E.res, st.mes) : null;
    let h = '<div class="sl"><a href="#" class="so-mobile" data-ir="mais">‹ Mais</a><h1 class="sl-t">Previsão do fim do mês</h1>';
    if (!s) return h + '<p>Sem dados do mês.</p></div>';
    h += `<div class="filtros"><select data-pvin="mes">${lista.map((m) => `<option value="${m}"${m === st.mes ? ' selected' : ''}>${nm(m)}</option>`).join('')}</select> <span class="peq">${s.fechado ? 'fechado · gasto final ' + r0(s.final) + ' · modelo testado sem ver o próprio mês' : 'em andamento · meta ' + r0(s.meta)}</span></div>`;
    const pr = (l) => (l && l.modelo !== false ? l.modelo : l && l.proj);
    if (!s.fechado) {
      const u = s.linhas[s.ate - 1], d7 = Math.max(1, s.ate - 5), a7 = s.linhas[d7 - 1];
      let pulo = 0, dp = 0; for (let d = 2; d <= s.ate; d++) { const a = pr(s.linhas[d - 2]), b = pr(s.linhas[d - 1]); if (a != null && b != null && Math.abs(b - a) > Math.abs(pulo)) { pulo = b - a; dp = d; } }
      h += `<div class="det"><b>Previsão hoje: ${r0(pr(u))}</b>${u.modelo !== false ? ` · faixa ${r0(u.p10)}–${n0.format(u.p90)}` : ''} · meta ${r0(s.meta)} · gasto até hoje ${r0(u.gasto)}<br>`;
      h += s.ate > 1 ? `Mudou em ${s.ate - d7} dia(s): ${pr(u) != null && pr(a7) != null ? sg(pr(u) - pr(a7)) + ' (de ' + r0(pr(a7)) + ' no dia ' + d7 + ')' : '—'}` : 'Primeiro dia do mês';
      h += dp ? ` · maior pulo no mês: ${sg(pulo)} no dia ${dp} (gasto do dia ${r0(s.linhas[dp - 1].gasto - s.linhas[dp - 2].gasto)})` : '';
      h += '</div>';
    }
    h += grafico(s, pr);
    h += '<div class="rolagem"><table><tr><th>Dia</th><th>Gasto até o dia</th><th>Modelo</th><th>Faixa 80%</th><th>Projeção atual</th><th>x meta</th></tr>' +
      s.linhas.slice(0, s.ate).reverse().map((l) => `<tr><td>${l.d}</td><td>${rs(l.gasto)}</td><td>${rs(l.modelo)}</td><td>${l.p10 != null ? n0.format(l.p10) + '–' + n0.format(l.p90) : '–'}</td><td>${rs(l.proj)}${l.freio ? ' ⏸' : ''}</td><td>${s.meta > 0 && pr(l) != null ? pc(pr(l) / s.meta - 1) : '–'}</td></tr>`).join('') + '</table></div>';
    // todos os meses
    const res = lista.map((m) => P.serieMes(E.dados, E.res, m));
    h += '<h3>Todos os meses</h3><table><tr><th>Mês</th><th>Gasto final</th><th>Previsão dia 10</th><th>Previsão dia 20</th><th>Erro médio</th></tr>' +
      res.map((x) => `<tr${x.mes === st.mes ? ' style="font-weight:700"' : ''}><td><a href="#" data-pv="mes:${x.mes}">${nm(x.mes)}</a></td><td>${x.fechado ? r0(x.final) : 'em andamento'}</td><td>${r0(x.dia10)}</td><td>${r0(x.dia20)}</td><td${x.erro >= 0.1 ? ' class="ruim"' : ''}>${x.fechado ? pc(x.erro) : '—'}</td></tr>`).join('') +
      '</table><p class="peq">Erro médio: média, em todos os dias do mês, de quanto a previsão errou o gasto final.</p>';
    // Modelo do Ritmo (resumo da recalibração)
    const Md = mod('Modelo', 'modelo.js'), mr = E.dados.modeloRitmo;
    h += '<h3>Modelo do Ritmo · erro por trecho</h3>';
    if (mr && mr.trechos) {
      const tr = ['dias 1–7', '8–14', '15–21', '22+'];
      h += '<div class="rolagem"><table><tr><th>Modelo</th>' + tr.map((t) => `<th>${t}</th>`).join('') + '</tr>' +
        Md.NOMES.map((n, m) => `<tr><td>${esc(n)}</td>` + mr.trechos.map((t) => `<td${t.venc === m ? ' style="font-weight:700;color:var(--acento)"' : ''}>${pc(t.mae[m])}</td>`).join('') + '</tr>').join('') +
        `<tr><td>Faixa 80%</td>${mr.trechos.map((t) => `<td>${pc(t.q10)} a +${pc(t.q90)}</td>`).join('')}</tr></table></div>`;
      const e3 = (mr.trechos.slice(0, 3).reduce((a, t) => a + t.erro, 0)) / 3, a3 = mr.trechos.slice(0, 3).reduce((a, t) => a + t.mae[0], 0) / 3;
      h += `<p class="peq">Em negrito, o vencedor de cada trecho. Até o dia 21 o modelo erra ${pc(e3)} (a Projeção atual errava ${pc(a3)}). Calibrado em ${C.dataBR(mr.calibradoEm)} · base: ${mr.meses} meses (${esc(mr.baseDe)} a ${esc(mr.baseAte)})${mr.meses < 6 ? ' · com menos de 6 meses fica a Mistura fixa' : ''} · k = ${mr.kz}.</p>`;
    } else h += '<p>Ainda não calibrado.</p>';
    h += `<p>Meses fora do modelo <input size="20" placeholder="ex.: 2026-10;2026-11" data-pvin="fora" value="${esc(E.dados.mesesForaModelo || '')}"> <button data-pv="recal">Recalibrar agora</button>${st.msg ? ' <span class="peq">' + esc(st.msg) + '</span>' : ''}</p><p class="peq">Mês fora continua nas contas; só o modelo deixa de aprender com ele.</p></div>`;
    return h;
  }
  // gráfico da aba Previsão: gasto até o dia, previsão do modelo com a faixa de 80%, Projeção atual e meta
  function grafico(s, pr) {
    const L = s.linhas.slice(0, s.ate), n = s.linhas.length; if (L.length < 2) return '';
    const vals = []; L.forEach((l) => { [l.gasto, l.p90, pr(l), l.proj].forEach((v) => { if (typeof v === 'number') vals.push(v); }); });
    if (s.meta > 0) vals.push(s.meta); if (s.fechado && s.final) vals.push(s.final);
    const W = 340, H = 150, ml = 4, mt = 8, mb = 16, mx = Math.max(...vals, 1) * 1.05;
    const X = (d) => ml + (d - 1) / Math.max(1, n - 1) * (W - ml - 4), Y = (v) => mt + (1 - v / mx) * (H - mt - mb);
    const linha = (f, cor, tr) => { let d = ''; L.forEach((l) => { const v = f(l); if (typeof v !== 'number') return; d += (d ? 'L' : 'M') + X(l.d).toFixed(1) + ' ' + Y(v).toFixed(1); }); return d ? `<path d="${d}" fill="none" stroke="${cor}" stroke-width="2"${tr ? ' stroke-dasharray="4 3"' : ''}/>` : ''; };
    const fx = L.filter((l) => typeof l.p10 === 'number' && typeof l.p90 === 'number');
    const banda = fx.length > 1 ? `<path d="${fx.map((l, k) => (k ? 'L' : 'M') + X(l.d).toFixed(1) + ' ' + Y(l.p90).toFixed(1)).join('')}${fx.slice().reverse().map((l) => 'L' + X(l.d).toFixed(1) + ' ' + Y(l.p10).toFixed(1)).join('')}Z" fill="var(--acento)" opacity=".12"/>` : '';
    const hl = (v, cor, t) => (v > 0 ? `<line x1="${ml}" x2="${W - 4}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="${cor}" stroke-dasharray="2 3"/><text x="${W - 6}" y="${(Y(v) - 3).toFixed(1)}" text-anchor="end" font-size="9" fill="${cor}">${t}</text>` : '');
    const eixo = [1, 10, 20, n].map((d) => `<text x="${X(d).toFixed(1)}" y="${H - 3}" text-anchor="middle" font-size="9" fill="var(--sub)">${d}</text>`).join('');
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:640px;margin:6px 0" role="img" aria-label="Previsão do fim do mês">${banda}${hl(s.meta, 'var(--aviso)', 'meta ' + r0(s.meta))}${s.fechado ? hl(s.final, 'var(--sub)', 'final ' + r0(s.final)) : ''}${linha((l) => l.proj, 'var(--sub)', true)}${linha(pr, 'var(--acento)')}${linha((l) => l.gasto, 'var(--ruim)')}<text x="${ml + 2}" y="${mt + 8}" font-size="9" fill="var(--sub)">${r0(mx)}</text>${eixo}</svg>
      <p class="peq">— gasto até o dia · — previsão (faixa de 80% sombreada) · - - Projeção atual</p>`;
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
  const api = { tela, entrada, acao };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaPrevisao = api;
})(typeof window !== 'undefined' ? window : globalThis);
