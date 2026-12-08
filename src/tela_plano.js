// Tela Plano do mês (porte de frm_Orcamento): % de Essencial / Escolha / Sobra planejada, congelar e dias de prazo.
(function (root) {
  'use strict';
  const Vi = () => (typeof module !== 'undefined' && module.exports ? require('./virada.js') : root.Virada);
  const nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }), nf1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
  const rs = (v) => 'R$ ' + nf0.format(v);
  const ler = (s) => root.Motor.lerValor(String(s === undefined || s === null ? '' : s));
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
  function tela(C) {
    const E = C.E, esc = C.esc; if (!E.res) return '';
    inicia(C);
    const V = Vi(), p = V.planoDoMes(E.dados, E.res, st.mes, { ess: ler(st.ess), esc: ler(st.esc), sob: ler(st.sob), editouEsc: false });
    const est = V.planoEstado(E.dados, st.mes, E.hoje), chip = { rascunho: 'rascunho', ajustavel: 'congelado', travado: 'travado', semplano: 'sem plano' }[est];
    let h = `<div class="sl"><a href="#" class="so-mobile" data-ir="mais">‹ Mais</a><h1 class="sl-t">Plano de ${esc(C.nomeMes ? C.nomeMes(st.mes) : st.mes)} · ${chip}</h1><div class="filtros"><button data-pl="mes:-1">‹ mês anterior</button><button data-pl="mes:0">mês atual</button><button data-pl="mes:1">próximo mês ›</button></div>`;
    if (st.msg) h += `<div class="det">${esc(st.msg)}</div>`;
    if (!p) return h + '<p>Sem renda neste mês: lance o salário para montar o plano.</p></div>';
    const ed = est === 'rascunho' || est === 'ajustavel', inp = (k) => `<input size="5" inputmode="decimal" data-plin="${k}" value="${esc(nf1.format(+st[k] || 0).replace('.', ''))}"${ed ? '' : ' disabled'}> %`;
    h += `<div class="rolagem"><table><tr><th>Linha</th><th>%</th><th>R$</th><th>Já lançado</th></tr>` + [1, 2, 3, 4, 5, 6].map((i) => {
      const edit = i === 4 ? inp('ess') : i === 5 ? inp('esc') : i === 6 ? inp('sob') : nf1.format(p.pct[i]) + '%';
      return `<tr><td>${NOMES[i]}</td><td>${edit}</td><td>${rs(p.rs[i])}</td><td>${i <= 5 ? rs(p.lancado[i]) : '—'}</td></tr>`;
    }).join('') + `<tr><td><b>Total</b></td><td>${nf1.format(p.pct.slice(1).reduce((a, b) => a + b, 0))}%</td><td>${rs(p.rs.slice(1).reduce((a, b) => a + b, 0))}</td><td></td></tr></table></div><p class="peq">Base ${rs(p.base)} (renda ${rs(p.renda)}). Essencial + Escolha + Sobra = ${nf1.format(p.pct[4] + p.pct[5] + p.pct[6])}% (o que Investir, Caixinhas e Fixos deixam).</p>`;
    if (ed) h += `<div class="det"><button data-pl="salvar">${est === 'rascunho' ? 'Salvar rascunho' : 'Salvar no congelado'}</button>${est === 'rascunho' && st.mes === E.hoje.slice(0, 7) ? ' <button data-pl="congelar">Congelar agora</button>' : ''}</div>`;
    h += `<div class="det">Congela sozinho no dia <input size="2" data-plin="d1" value="${esc(st.d1)}"> e aceita ajuste até o dia <input size="2" data-plin="d2" value="${esc(st.d2)}"> <button data-pl="dias">Salvar dias</button></div>`;
    h += indicadores(C);
    return h + '</div>';
  }
  // aba Indicadores do frm_Orcamento: dias à frente (só consumo × consumo + assinaturas) e a meta
  function indicadores(C) {
    const E = C.E, esc = C.esc, T = root.Tendencia || (typeof require === 'function' ? require('./tendencia.js') : null); if (!T) return '';
    const op = T.opcoes(E.dados); if (st.opc === '') { st.opc = op.comAssin ? '2' : '1'; st.meta = String(op.meta); }
    const atual = st.mes === E.hoje.slice(0, 7), mn = (k) => (C.nomeMes ? C.nomeMes(k) : k);
    const calc = (assin) => { try { return T.calcular({ ...E.dados, orcCfg: { ...(E.dados.orcCfg || {}), assin: assin ? '1' : '0' } }, E.res, E.hoje, st.mes); } catch (e) { return null; } };
    let h = '<h3>Indicadores · dias à frente</h3><div class="det">';
    [[1, 'Só consumo', 'O dia a dia que o dinheiro livre paga (coluna Consumo do Painel).'], [2, 'Consumo + assinaturas', 'Também as assinaturas, que hoje saem do salário no dia 1.']].forEach(([n, rot, txt]) => {
      const r = calc(n === 2), ok = r && r.temDias;
      h += `<div style="margin:4px 0"><button class="btn${st.opc === String(n) ? ' pri' : ''}" data-pl="opc:${n}">${rot}${ok ? ' · R$ ' + nf0.format(r.diario) + '/dia' : ''}</button> <span class="peq">${txt} ${ok ? (atual ? 'Próximo mês ≈ ' + nf0.format(r.proxD) + ' dias à frente.' : nf0.format(r.dias) + ' dias à frente em ' + esc(mn(st.mes)) + '.') : 'Precisa de pelo menos 1 mês completo e fechado.'}</span></div>`;
    });
    h += `Meta de dias à frente <input size="3" data-plin="meta" value="${esc(st.meta)}"> <button data-pl="ind">Salvar</button></div>`;
    return h;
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
      D.percentuais = D.percentuais || [];
      [['Essencial', ess], [V.SOBRA_PLAN, sob], ['Escolha', esc2]].forEach(([linha, pct]) => { const i = D.percentuais.findIndex((x) => x.mes === st.mes && x.linha === linha); if (i >= 0) D.percentuais[i].pct = pct; else D.percentuais.push({ mes: st.mes, linha, pct }); });
      const est = V.planoEstado(D, st.mes, E.hoje);
      if (est === 'ajustavel') V.planoCongelar(D, E.res, st.mes, 'ajuste', E.hoje);
      else if (est === 'rascunho' && v === 'congelar') V.planoCongelar(D, E.res, st.mes, 'manual', E.hoje);
      st.msg = 'Plano salvo.'; st.ess = ''; st.carregado = ''; C.mudou(); return true;
    }
    return false;
  }
  const api = { tela, acao, entrada };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaPlano = api;
})(typeof window !== 'undefined' ? window : globalThis);
