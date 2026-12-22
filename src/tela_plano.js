// Tela Plano do mês (porte de frm_Orcamento): % de Essencial / Escolha / Sobra planejada, congelar e dias de prazo.
(function (root) {
  'use strict';
  const Gv = () => (typeof module !== 'undefined' && module.exports ? require('./gaveta.js') : root.Gaveta);
  const Vi = () => (typeof module !== 'undefined' && module.exports ? require('./virada.js') : root.Virada);
  const nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }), nf1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
  const rs = (v) => 'R$ ' + nf0.format(v);
  const ler = (s) => (typeof s === 'number' ? s : root.Motor.lerValor(String(s === undefined || s === null ? '' : s)));   // v1.21 · número fica como está (12.125 virava 12125)
  const st = { mes: '', carregado: '', ess: '', esc: '', sob: '', msg: '', d1: '', d2: '', opc: '', meta: '' };
  const NOMES = ['', 'Investir', 'Caixinhas', 'Fixos', 'Essencial', 'Escolha', 'Sobra planejada'];
  function inicia(C) {
    const E = C.E, V = Vi();
    if (!st.mes) st.mes = E.hoje.slice(0, 7);
    if (st.carregado === st.mes && st.ess !== '') return;
    st.carregado = st.mes; const mes = st.mes, p = V.planoDoMes(E.dados, E.res, mes, {});
    if (p) { st.ess = p.pct[4]; st.esc = p.pct[5]; st.sob = p.pct[6]; }
    const d = V.dias(E.dados); st.d1 = d.congela; st.d2 = d.limite;
  }
  function recalc(C, quem) {
    const V = Vi(), E = C.E, o = { ess: ler(st.ess), esc: ler(st.esc), sob: ler(st.sob), editouEsc: quem === 'esc' };
    [['ess', 'esc', 'sob']].forEach(() => {});
    if (!(o.ess >= 0)) o.ess = -1; if (!(o.esc >= 0)) o.esc = -1; if (!(o.sob >= 0)) o.sob = -1;
    const p = V.planoDoMes(E.dados, E.res, st.mes, o); if (!p) return null;
    if (quem !== 'ess') st.ess = p.pct[4]; if (quem !== 'esc') st.esc = p.pct[5]; if (quem !== 'sob') st.sob = p.pct[6];
    return p;
  }
  const COR = ['', 'var(--c-guard)', 'var(--c-cx)', 'var(--c-fixos)', 'var(--c-ess)', 'var(--c-esc)', 'var(--ref)'];
  function tela(C) {
    const E = C.E, esc = C.esc; if (!E.res) return '';
    inicia(C);
    const V = Vi(), p = V.planoDoMes(E.dados, E.res, st.mes, { ess: ler(st.ess), esc: ler(st.esc), sob: ler(st.sob), editouEsc: false });
    const est = V.planoEstado(E.dados, st.mes, E.hoje), chip = { rascunho: 'rascunho', ajustavel: 'congelado', travado: 'travado', semplano: 'sem orçamento' }[est];
    const ehHoje = st.mes === E.hoje.slice(0, 7);
    let h = `<div class="sl pm">
      <div class="pq-cab"><h1 class="sl-t">Orçamento do mês<span class="pq-chip ${est}">${chip}</span></h1>
      <div class="pq-mes"><button data-pl="mes:-1" aria-label="Mês anterior">‹</button><button data-pl="mes:0" class="pq-nome" aria-label="Voltar ao mês atual" data-tip="Voltar ao mês atual">${esc(C.nomeMes ? C.nomeMes(st.mes) : st.mes)}</button><button data-pl="mes:1" aria-label="Próximo mês">›</button></div></div>`;
    if (st.msg) h += `<div class="pq-msg">${esc(st.msg)}</div>`;
    if (!p) return h + '<p>Sem renda neste mês: lance o salário para montar o orçamento.</p></div>';
    const ed = est === 'rascunho' || est === 'ajustavel';
    const inp = (k) => `<span class="pq-in"><input inputmode="decimal" data-moeda="nao" data-plin="${k}" value="${esc(nf1.format(ler(st[k]) || 0).replace('.', ''))}"${ed ? '' : ' disabled'} aria-label="Percentual"><i>%</i></span>`;
    const totPct = p.pct.slice(1).reduce((a, b) => a + b, 0), totRs = p.rs.slice(1).reduce((a, b) => a + b, 0);
    const barra = [1, 2, 3, 4, 5, 6].map((i) => (p.pct[i] > 0.05 ? `<i style="flex:${p.pct[i]};background:${COR[i]}" data-tip="${NOMES[i]} ${nf1.format(p.pct[i])}%"></i>` : '')).join('');
    const linhas = [1, 2, 3, 4, 5, 6].map((i) => {
      const edit = i === 4 ? inp('ess') : i === 5 ? inp('esc') : i === 6 ? inp('sob') : `<span class="pq-fx">${nf1.format(p.pct[i])}%</span>`;
      const lan = i <= 5 ? p.lancado[i] : null, feito = lan !== null && p.rs[i] > 0 ? Math.min(100, Math.max(0, lan / p.rs[i] * 100)) : 0, passou = lan !== null && lan > p.rs[i] + 0.5;
      return `<div class="pq-l" style="--c:${COR[i]}"><span class="pq-n"><i></i>${NOMES[i]}</span><span class="pq-p">${edit}</span><b class="pq-r">${rs(p.rs[i])}</b>
        <span class="pq-lan">${lan === null ? '<small>sem lançamento</small>' : `<span class="pq-tr"><i class="${passou ? 'passou' : ''}" style="width:${feito.toFixed(1)}%"></i></span><small>${rs(lan)} lançado</small>`}</span></div>`;
    }).join('');
    h += `<div class="pq-grade"><section class="pq-card pq-plano"><div class="pq-barra">${barra}</div><div class="pq-lin">${linhas}</div>
      <div class="pq-tot"><span>Total</span><span>${nf1.format(totPct)}%</span><b>${rs(totRs)}</b></div>
      <p class="pq-nota">Base ${rs(p.base)} (renda ${rs(p.renda)}). Essencial + Escolha + Sobra = ${nf1.format(p.pct[4] + p.pct[5] + p.pct[6])}%: o que Investir, Caixinhas e Fixos deixam.</p>
      ${ed ? `<div class="pq-acoes"><button class="btn pri" data-pl="salvar">${est === 'rascunho' ? 'Salvar rascunho' : 'Salvar no congelado'}</button>${est === 'rascunho' && ehHoje ? '<button class="btn" data-pl="congelar">Congelar agora</button>' : ''}</div>` : '<p class="pq-nota">Orçamento travado: não dá mais para ajustar este mês.</p>'}</section>
      <div class="pq-lado">${Gv().html('pl_aj', 'Ajustes do orçamento', `congela dia ${esc(st.d1)}`, `<section class="pq-card"><h3>Congelamento</h3><div class="pq-dias"><label>Congela no dia<input inputmode="numeric" data-moeda="nao" data-plin="d1" value="${esc(st.d1)}"></label><label>Ajusta até o dia<input inputmode="numeric" data-moeda="nao" data-plin="d2" value="${esc(st.d2)}"></label><button class="btn" data-pl="dias">Salvar</button></div></section>
      ${indicadores(C)}`)}</div></div>`;
    return h + '</div>';
  }
  // aba Indicadores do frm_Orcamento: dias à frente (só consumo × consumo + assinaturas) e a meta
  function indicadores(C) {
    const E = C.E, esc = C.esc, T = root.Tendencia || (typeof require === 'function' ? require('./tendencia.js') : null); if (!T) return '';
    const op = T.opcoes(E.dados); if (st.opc === '') { st.opc = op.comAssin ? '2' : '1'; st.meta = String(op.meta); }
    const atual = st.mes === E.hoje.slice(0, 7), mn = (k) => (C.nomeMes ? C.nomeMes(k) : k);
    const calc = (assin) => { try { return T.calcular({ ...E.dados, orcCfg: { ...(E.dados.orcCfg || {}), assin: assin ? '1' : '0' } }, E.res, E.hoje, st.mes); } catch (e) { return null; } };
    let h = '<section class="pq-card"><h3>Dias à frente</h3><div class="pq-ops">';
    [[1, 'Só consumo', 'O dia a dia que o dinheiro livre paga.'], [2, 'Consumo + assinaturas', 'Inclui as assinaturas, que saem do salário no dia 1.']].forEach(([n, rot, txt]) => {
      const r = calc(n === 2), ok = r && r.temDias;
      const dias = ok ? (atual ? 'Próximo mês ≈ ' + nf0.format(r.proxD) + ' dias à frente.' : nf0.format(r.dias) + ' dias à frente em ' + esc(mn(st.mes)) + '.') : 'Precisa de pelo menos 1 mês completo e fechado.';
      h += `<button class="pq-op${st.opc === String(n) ? ' sel' : ''}" data-pl="opc:${n}"><span class="pq-ot">${rot}</span><b>${ok ? 'R$ ' + nf0.format(r.diario) + '/dia' : '—'}</b><small>${txt} ${dias}</small></button>`;
    });
    return h + `</div><div class="pq-dias"><label>Meta de dias à frente<input inputmode="numeric" data-moeda="nao" data-plin="meta" value="${esc(st.meta)}"></label><button class="btn" data-pl="ind">Salvar</button></div></section>`;
  }
  function entrada(C, el) {
    const k = el.dataset.plin; st[k] = el.value;
    if (k === 'ess' || k === 'esc' || k === 'sob') { recalc(C, k); C.render(); }
  }
  function acao(C, v) {
    const E = C.E, D = E.dados, V = Vi();
    if (v.startsWith('mes:')) { const n = +v.slice(4); st.mes = n === 0 ? E.hoje.slice(0, 7) : root.Motor.somaMes(st.mes || E.hoje.slice(0, 7), n); st.msg = ''; C.render(); return true; }
    if (v.startsWith('opc:')) { st.opc = v.slice(4); C.render(); return true; }
    if (v === 'ind') {
      const m = Math.round(ler(st.meta));
      if (!(m >= 5 && m <= 180)) { st.msg = 'Meta de dias à frente: de 5 a 180.'; C.render(); return true; }
      D.orcCfg = { ...(D.orcCfg || {}), assin: st.opc === '2' ? '1' : '0', meta: String(m) }; st.msg = 'Indicadores salvos.'; C.mudou(); return true;
    }
    if (v === 'dias') {
      const a = Math.round(ler(st.d1)), b = Math.round(ler(st.d2));
      if (!(a >= 1 && a <= 28 && b >= a && b <= 28)) { st.msg = 'Dias inválidos: o de congelar vai de 1 a 28 e o de ajuste não pode ser antes dele.'; C.render(); return true; }
      D.planoDias = { congela: a, limite: b }; st.msg = 'Dias salvos.'; C.mudou(); return true;
    }
    if (v === 'salvar' || v === 'congelar') {
      const ess = ler(st.ess), esc2 = ler(st.esc), sob = ler(st.sob); if (![ess, esc2, sob].every((x) => x >= 0)) { st.msg = 'Preencha os três percentuais.'; C.render(); return true; }
      const pp = V.planoDoMes(D, E.res, st.mes, { ess, esc: esc2, sob, editouEsc: false }), cabe = pp ? pp.pct[4] + pp.pct[5] + pp.pct[6] : 100;
      if (ess > 100 || esc2 > 100 || sob > 100 || ess + esc2 + sob > cabe + 0.11) { st.msg = 'Essencial + Escolha + Sobra podem somar até ' + nf1.format(cabe) + '%. Agora somam ' + nf1.format(ess + esc2 + sob) + '%.'; C.render(); return true; }   // v1.18
      D.percentuais = D.percentuais || [];
      [['Essencial', ess], [V.SOBRA_PLAN, sob], ['Escolha', esc2]].forEach(([linha, pct]) => { const i = D.percentuais.findIndex((x) => x.mes === st.mes && x.linha === linha); if (i >= 0) D.percentuais[i].pct = pct; else D.percentuais.push({ mes: st.mes, linha, pct }); });
      const est = V.planoEstado(D, st.mes, E.hoje);
      if (est === 'ajustavel') V.planoCongelar(D, E.res, st.mes, 'ajuste', E.hoje);
      else if (est === 'rascunho' && v === 'congelar') V.planoCongelar(D, E.res, st.mes, 'manual', E.hoje);
      st.msg = 'Orçamento salvo.'; st.ess = ''; st.carregado = ''; C.mudou(); return true;
    }
    return false;
  }
  const api = { tela, acao, entrada };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaPlano = api;
})(typeof window !== 'undefined' ? window : globalThis);
