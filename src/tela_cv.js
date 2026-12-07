// Tela Custo de vida (porte de frm_CustoVida): meses, classificar assinaturas e caixinhas. Sem design final.
(function (root) {
  'use strict';
  const nf = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }), rs = (v) => 'R$ ' + nf.format(v);
  const st = { msg: '' };
  function tela(C) {
    const E = C.E, esc = C.esc; if (!E.res) return '';
    const D = E.dados, cv = E.res.custoVida();
    let h = `<div class="sl"><a href="#" class="so-mobile" data-ir="mais">‹ Mais</a><h1 class="sl-t">Custo de vida</h1>`;
    if (st.msg) h += `<div class="det">${esc(st.msg)}</div>`;
    h += `<div class="det"><b>Custo de vida ${rs(cv.vida)}/mês</b> · mínimo ${rs(cv.minimo)} · básico ${rs(cv.basico)}<br>Período: ${cv.meses} ${cv.meses === 1 ? 'mês' : 'meses'} (${esc(cv.periodo)}) <button data-cv="meses:-1">−</button><button data-cv="meses:1">+</button>${cv.pendAss || cv.pendCx ? `<br>Falta classificar: ${cv.pendAss} assinatura(s), ${cv.pendCx} caixinha(s).` : ''}</div>`;
    h += '<h3>Assinaturas ativas</h3><div class="rolagem"><table><tr><th>Assinatura</th><th>Essencial?</th><th></th></tr>' + (D.assinaturas || []).filter((a) => a.ativa).map((a, i) => `<tr><td>${esc(a.nome)}</td><td>${esc(a.essencial || '?')}</td><td><button data-cv="ass:${(D.assinaturas || []).indexOf(a)}:Sim">Essencial</button><button data-cv="ass:${(D.assinaturas || []).indexOf(a)}:Não">Escolha</button></td></tr>`).join('') + '</table></div>';
    h += '<h3>Caixinhas</h3><div class="rolagem"><table><tr><th>Caixinha</th><th>Classe</th><th></th></tr>' + (D.caixinhas || []).filter((c) => c.ativa && String(c.nome || '').trim()).map((c) => { const i = D.caixinhas.indexOf(c); return `<tr><td>${esc(c.nome)}</td><td>${esc(c.custoVida || '?')}</td><td><button data-cv="cx:${i}:Gasto essencial">Gasto essencial</button><button data-cv="cx:${i}:Gasto escolha">Gasto escolha</button><button data-cv="cx:${i}:Patrimônio">Patrimônio</button></td></tr>`; }).join('') + '</table></div></div>';
    return h;
  }
  function acao(C, v) {
    const p = v.split(':'), D = C.E.dados;
    if (p[0] === 'meses') { const n = Math.min(12, Math.max(1, (+((D.premissas || {}).cvMeses) || 6) + +p[1])); D.premissas = D.premissas || {}; D.premissas.cvMeses = n; st.msg = ''; C.mudou(); return true; }
    if (p[0] === 'ass') { D.assinaturas[+p[1]].essencial = p[2]; C.mudou(); return true; }
    if (p[0] === 'cx') { D.caixinhas[+p[1]].custoVida = p[2]; C.mudou(); return true; }
    return false;
  }
  const api = { tela, acao };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaCV = api;
})(typeof window !== 'undefined' ? window : globalThis);
