// Tela Custo de vida (porte de frm_CustoVida): meses, classificar assinaturas e caixinhas. Sem design final.
(function (root) {
  'use strict';
  const Gv = () => (typeof module !== 'undefined' && module.exports ? require('./gaveta.js') : root.Gaveta);
  const nf = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }), rs = (v) => 'R$ ' + nf.format(v);
  const st = { msg: '' };
  const GEAR = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
  st.cfg = false;
  const seg = (atual, opts, pre) => `<div class="cv-seg">${opts.map(([v, t, c, ct]) => `<button class="${atual === v ? 'lig' : ''}" ${c ? `style="--c:${c};--ct:${ct || 'var(--acento-txt)'}"` : ''} data-cv="${pre}:${v}">${t}</button>`).join('')}</div>`;
  function tela(C) {
    const E = C.E, esc = C.esc; if (!E.res) return '';
    const D = E.dados, cv = E.res.custoVida(), n = cv.meses;
    const minimo = Math.max(0, cv.minimo), basico = Math.max(minimo, cv.basico), vida = Math.max(basico, cv.vida), tot = vida || 1;
    const pend = (cv.pendAss || 0) + (cv.pendCx || 0);
    let h = `<div class="sl"><div class="sh-top"><h1 class="sl-t">Custo de vida</h1><button class="sh-gear ${st.cfg ? 'on' : ''}" data-cv="cfg" aria-label="Período">${GEAR}</button></div>`;
    if (st.msg) h += `<div class="msg">${esc(st.msg)}</div>`;
    if (st.cfg) h += `<section class="sh-cfg"><div class="sh-ct"><b>Período</b><button class="sh-x" data-cv="cfg" aria-label="Fechar">×</button></div><div class="cv-step"><button data-cv="meses:-1" aria-label="Menos um mês">−</button><b>${cv.mesesPedidos || n}</b><button data-cv="meses:1" aria-label="Mais um mês">+</button><span>${(cv.mesesPedidos || n) === 1 ? 'mês' : 'meses'} (${esc(cv.mesesTxt || cv.periodo)})</span></div><p class="sh-nota">Consumo típico dos últimos meses completos (a mediana; os meses recentes pesam mais); assinaturas e parcelas entram pelos próximos meses.</p></section>`;
    h += `<section class="lb-hero cv-hero"><div class="lb-nums"><div class="lb-em"><small>Custo de vida · por mês</small><b>${rs(vida)}</b>${cv.mesesTxt ? `<span>consumo típico de ${esc(cv.mesesTxt)}</span>` : ''}</div>
      <div class="sh-comp es-comp"><i style="flex:${minimo};background:var(--acento)" data-tip="Mínimo · ${rs(minimo)}"></i><i style="flex:${basico - minimo};background:var(--aviso);animation-delay:.1s" data-tip="Básico · ${rs(basico)}"></i><i style="flex:${vida - basico};background:color-mix(in srgb, var(--txt) 38%, var(--card));animation-delay:.2s" data-tip="Vida · ${rs(vida)}"></i></div>
      <div class="cv-3"><div data-tip="Só o essencial"><i style="background:var(--acento)"></i><small>Mínimo</small><b>${rs(minimo)}</b><em>${(minimo / tot * 100).toFixed(0)}%</em></div><div data-tip="Essencial + parte das escolhas"><i style="background:var(--aviso)"></i><small>Básico</small><b>${rs(basico)}</b><em>${(basico / tot * 100).toFixed(0)}%</em></div><div data-tip="Tudo que você gasta no dia a dia"><i style="background:color-mix(in srgb, var(--txt) 38%, var(--card))"></i><small>Vida</small><b>${rs(vida)}</b><em>100%</em></div></div>
      ${pend ? `<div class="es-pend"><span class="vr-chip e1"><b>${pend}</b> sem classificar · toque abaixo</span></div>` : ''}</div></section>`;
    const ass = (D.assinaturas || []).map((a, i) => [a, i]).filter(([a]) => a.ativa);
    const cxs = (D.caixinhas || []).map((c, i) => [c, i]).filter(([c]) => c.ativa && String(c.nome || '').trim());
    // v1.21 · classificar é raro: as duas listas ficam guardadas e só abrem sozinhas enquanto falta alguma resposta
    const semA = ass.filter(([a]) => !a.essencial).length, semC = cxs.filter(([c]) => !c.custoVida).length;
    h += Gv().html('cv_ass', 'Classificar assinaturas', semA ? semA + ' sem resposta' : ass.filter(([a]) => a.essencial === 'Sim').length + ' essenciais de ' + ass.length, `<div class="cv-l">${ass.map(([a, i], k) => `<div class="cv-r ${a.essencial ? '' : 'pen'}" style="animation-delay:${Math.min(k, 12) * 30}ms"><span class="cv-n">${esc(a.nome)}</span>${seg(a.essencial, [['Sim', 'Essencial', 'var(--acento)'], ['Não', 'Escolha', 'var(--aviso)', 'var(--sobre-aviso)']], 'ass:' + i)}</div>`).join('') || '<p class="sh-vazio">Nenhuma assinatura ativa.</p>'}</div>`, { aberta: semA > 0, cls: semA ? 'pede' : '' });
    h += Gv().html('cv_cx', 'Classificar caixinhas', semC ? semC + ' sem resposta' : cxs.length + ' classificadas', `<div class="cv-l">${cxs.map(([c, i], k) => `<div class="cv-r ${c.custoVida ? '' : 'pen'}" style="animation-delay:${Math.min(k, 12) * 30}ms"><span class="cv-n">${esc(c.nome)}</span>${seg(c.custoVida, [['Gasto essencial', 'Essencial', 'var(--acento)'], ['Gasto escolha', 'Escolha', 'var(--aviso)', 'var(--sobre-aviso)'], ['Patrimônio', 'Patrimônio', 'var(--bom)', 'var(--sobre-bom)']], 'cx:' + i)}</div>`).join('') || '<p class="sh-vazio">Nenhuma caixinha ativa.</p>'}</div>`, { aberta: semC > 0, cls: semC ? 'pede' : '' });
    return h + '</div>';
  }
  function acao(C, v) {
    const p = v.split(':'), D = C.E.dados;
    if (p[0] === 'cfg') { st.cfg = !st.cfg; C.render(); return true; }
    if (p[0] === 'meses') { const n = Math.min(12, Math.max(1, (+((D.premissas || {}).cvMeses) || 6) + +p[1])); D.premissas = D.premissas || {}; D.premissas.cvMeses = n; st.msg = ''; C.mudou(); return true; }
    if (p[0] === 'ass') { const a = D.assinaturas[+p[1]]; a.essencial = a.essencial === p[2] ? '' : p[2]; C.mudou(); return true; }
    if (p[0] === 'cx') { const c = D.caixinhas[+p[1]]; c.custoVida = c.custoVida === p[2] ? '' : p[2]; C.mudou(); return true; }
    return false;
  }
  const api = { tela, acao };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaCV = api;
})(typeof window !== 'undefined' ? window : globalThis);
