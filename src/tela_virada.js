// Tela da Virada do mês: lista do que falta, pergunta Sim/Não das provisões vencidas, plano do mês congelado,
// Fechamentos (app × aba gravada na planilha) e recalibração do Modelo do Ritmo.
// Recebe o contexto C do app.js: { E, $, esc, brl, pct, MESES, nomeMes, mesCurto, dataBR, mudou, render }.
(function (root) {
  'use strict';
  const Gv = () => (typeof module !== 'undefined' && module.exports ? require('./gaveta.js') : root.Gaveta);
  const V = () => (typeof module !== 'undefined' && module.exports ? require('./virada.js') : root.Virada);
  const A = () => (typeof module !== 'undefined' && module.exports ? require('./auto.js') : root.Auto);
  const MD = () => (typeof module !== 'undefined' && module.exports ? require('./modelo.js') : root.Modelo);
  const NOME_COL = { renda: 'Renda', gasto: 'Assin. + consumo', xMedia: 'x média 6m', investido: 'Investido', taxa: 'Taxa invest.', caixinhas: 'Caixinhas', poupanca: 'Poupança', sobra: 'Sobra', essPlano: 'Essencial x orçamento', escPlano: 'Escolha x orçamento', acima: 'Acima do típico', pend: 'Pendências', patrimonio: 'Patrimônio', liberdade: 'Liberdade', situacao: 'Situação' };
  const ICONE = { 2: '✓', 1: '●', 0: '○' };
  const BOTAO_IR = { conta: 'cartoes', fatura: 'cartoes' };

  function agoraISO() { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes()); }

  function resumoBanner(C) {                       // linha no Painel quando a Virada está na janela e falta algo
    const E = C.E; if (!E.res) return '';
    if (E.viradaResumo && !E.viradaResumoVisto) return `<div class="msg" data-ir="virada">Fechamento de ${C.esc(V().mesExtenso(E.viradaResumo.ultimaNova))} pronto. <small>Toque para ver.</small></div>`;
    const chk = V().checklist(E.dados, E.res, E.hoje);
    const provPend = chk.itens.some((x) => x.chave === 'provis' && x.estado === 1);        // pergunta pendente aparece mesmo fora da janela
    if (!((chk.janela && chk.feitos < chk.itens.length) || provPend)) return '';
    return `<div class="msg" data-ir="virada">Virada do mês (${C.esc(V().mesExtenso(chk.fim))} → ${C.esc(V().mesExtenso(chk.ini))}): ${chk.feitos} de ${chk.itens.length} feitos · ${C.esc(V().faltaTexto(chk))}. <small>Toque para abrir.</small></div>`;
  }

  // ---------- tela nova: resumo em anel, tópicos clicáveis com ícone, abas Plano | Fechamentos | Ritmo ----------
  const st = { aba: 'plano', fech: '' };
  const sv = (d) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = {
    conta: sv('<path d="M3 9.5 12 4l9 5.5"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20.5h18"/>'),
    provis: sv('<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M8 3v4M16 3v4M3.5 10h17M9 15l2 2 4-4"/>'),
    fatura: sv('<rect x="2.5" y="5.5" width="19" height="13" rx="2.5"/><path d="M2.5 10h19M6 15h4"/>'),
    saldos: sv('<ellipse cx="12" cy="6.5" rx="7" ry="3"/><path d="M5 6.5v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5M5 11.5v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5"/>'),
    aportes: sv('<path d="M12 3v11M7.5 9.5 12 14l4.5-4.5"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>'),
    invest: sv('<path d="M4 18 9.5 12l3.5 3 7-8"/><path d="M15 7h5v5"/>'),
    salario: sv('<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M3 11h18M16 15.5h2"/><path d="M6 7l9-3.5L16 7"/>'),
    fech: sv('<rect x="4" y="10" width="16" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'),
    assin: sv('<path d="M4 11V9a3 3 0 0 1 3-3h11l-3-3M20 13v2a3 3 0 0 1-3 3H6l3 3"/>'),
    plano: sv('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".7" fill="currentColor"/>'),
    sobra: sv('<path d="M12 3v18M16.5 7.5c0-1.7-2-3-4.5-3s-4.5 1.3-4.5 3.2c0 4.3 9 2.2 9 6.6 0 1.900-2 3.200-4.500 3.200s-4.500-1.300-4.500-3"/>'),
    ritmo: sv('<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-5"/><circle cx="12" cy="17" r="1" fill="currentColor"/>'),
  };
  const CURTO = { conta: 'Conta', provis: 'Programados', fatura: 'Fatura', saldos: 'Caixinhas', aportes: 'Depósitos', invest: 'Investimento', salario: 'Salário', fech: 'Fechamento', assin: 'Assinaturas', sobra: 'Divisão da renda', plano: 'Orçamento', ritmo: 'Ritmo' };
  // cada tópico leva para onde se resolve: ir = tela do app, vir = ação desta tela
  // item 34: os depósitos levam para Caixinhas › Depósitos, o investimento para o Aporte do mês (carteira) e o % para Caixinhas › Divisão da renda
  const LINK = { conta: ['ir', 'cartoes'], fatura: ['ir', 'cartoes'], saldos: ['ir', 'caixinhas'], aportes: ['vir', 'cx:aportes'], invest: ['ir', 'aporte'], assin: ['ir', 'assin'], sobra: ['vir', 'cx:planejar'], plano: ['ir', 'plano'], provis: ['vir', 'provis'], salario: ['vir', 'renda'], ritmo: ['vir', 'ritmo'], fech: ['vir', 'aba:fech'] };
  const lk = (x) => { const l = LINK[x.chave]; return l ? `data-${l[0]}="${l[1]}"` : ''; };
  const ESTADO = { 2: 'feito', 1: 'falta', 0: 'aguarda' };

  function secaoHero(C, chk) {
    const { esc } = C, tot = chk.itens.length, ok = chk.feitos, pend = chk.itens.filter((x) => x.estado !== 2), R = 36, circ = 2 * Math.PI * R;
    const pronto = pend.length === 0;
    // v0.79 · um pedaço do anel por passo: girar a bolinha (ou tocar num pedaço) leva ao passo na lista
    const jseg = esc(JSON.stringify({ it: chk.itens.map((x) => [x.chave, x.titulo, x.estado]), sel: (pend[0] || chk.itens[0] || {}).chave }));
    let h = `<section class="vr-hero ${pronto ? 'ok' : ''}"><div class="vr-anel" data-mi="seg" data-alvo="vr" data-j="${jseg}" tabindex="0" role="slider" aria-label="Passos da virada: gire a bolinha ou use as setas e Enter para ir até um"><svg viewBox="0 0 88 88" width="96" height="96"><circle cx="44" cy="44" r="${R}" fill="none" stroke="color-mix(in srgb, var(--txt) 9%, var(--card))" stroke-width="9"/><circle class="vr-arco" cx="44" cy="44" r="${R}" fill="none" stroke="${pronto ? 'var(--bom)' : 'var(--acento)'}" stroke-width="9" stroke-linecap="round" transform="rotate(-90 44 44)" style="--c:${circ.toFixed(1)};--f:${(circ * (1 - ok / Math.max(1, tot))).toFixed(1)}" stroke-dasharray="${circ.toFixed(1)}"/></svg><b>${ok}<small>/${tot}</small></b></div>
      <div class="vr-ht"><div class="vr-mm"><span>${esc(V().mesExtenso(chk.fim))}</span><i>›</i><span>${esc(V().mesExtenso(chk.ini))}</span></div><div class="vr-sub">${pronto ? 'Tudo pronto para a virada.' : esc(V().faltaTexto(chk))}</div>`;
    if (!pronto) h += `<div class="vr-chips">${pend.map((x) => `<a href="#" class="vr-chip e${x.estado}" ${lk(x)}>${IC[x.chave] || ''}<span>${CURTO[x.chave] || esc(x.titulo)}</span></a>`).join('')}</div>`;
    return h + '</div></section>';
  }

  function secaoLista(C, chk) {
    const { esc, E } = C, grupos = [[1, 'Fechar ' + V().mesExtenso(chk.fim), 'fech'], [2, 'Abrir ' + V().mesExtenso(chk.ini), 'salario'], [3, 'Modelo do Ritmo', 'ritmo']];
    let h = '';
    grupos.forEach(([g, tit], gi) => {
      const its = chk.itens.filter((x) => x.grupo === g); if (!its.length) return;
      const f = its.filter((x) => x.estado === 2).length;
      h += `<section class="vr-gr"><div class="vr-gt"><b>${esc(tit)}</b><span class="sh-chip ${f === its.length ? 'ok' : ''}">${f}/${its.length}</span><i></i></div><div class="vr-tl">`;
      const linha = (x, k) => {
        const rot = x.chave === 'ritmo' && x.estado === 2 ? 'Recalibrar de novo' : '';
        return `<a href="#" class="vr-t e${x.estado}" data-chave="${esc(x.chave)}" ${lk(x)} style="animation-delay:${(gi * 3 + k) * 45}ms"><span class="vr-ic">${IC[x.chave] || ''}<em>${x.estado === 2 ? '<svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6.5 5 9.5 10 3"/></svg>' : x.estado === 1 ? '!' : ''}</em></span><span class="vr-tx"><b>${esc(x.titulo)}</b><small>${esc(x.detalhe)}</small></span><span class="vr-go" data-tip="${esc(rot || x.botao || '')}"><svg viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 2.5 9.5 7 5 11.5"/></svg></span></a>`;
      };
      // v1.21 · o que falta fica à vista; o que já foi feito vai para uma linha só
      const falta = its.filter((x) => x.estado !== 2), feitos = its.filter((x) => x.estado === 2);
      h += falta.map(linha).join('') + '</div>' + (feitos.length ? Gv().html('vi_ok' + g, feitos.length === 1 ? '1 já feito' : feitos.length + ' já feitos', esc(feitos.map((x) => CURTO[x.chave] || x.titulo).join(', ')), `<div class="vr-tl">${feitos.map(linha).join('')}</div>`, { cls: 'vr-ok' }) : '') + '</section>';
    });
    if (E.viradaMsg) h += `<div class="msg">${esc(E.viradaMsg)}</div>`;
    return h;
  }

  // item 42 · as pendências do app (menu do topo › Pendências) que pedem ação antes de fechar o mês, com o mesmo "Resolver";
  // a de gastos programados vencidos já é o tópico "Foi gasto?" acima, então não repete
  const PD = () => (typeof module !== 'undefined' && module.exports ? require('./pendencias.js') : root.Pendencias);
  function secaoPendencias(C, chk) {
    const { esc, E } = C;
    let l = [];
    try { l = PD().conferir(E.dados, E.res, E.hoje).itens.filter((x) => x.tipo !== 'ok' && x.ir !== 'virada'); } catch (e) { return ''; }
    if (!l.length) return '';
    const sino = sv('<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>');
    return `<section class="vr-gr vr-pend"><div class="vr-gt"><b>Pendências antes de fechar ${esc(V().mesExtenso(chk.fim))}</b><span class="sh-chip">${l.length}</span><i></i></div><div class="vr-tl">${l.map((x) => {
      const i = x.txt.indexOf(': '), tit = i > 0 ? x.txt.slice(0, i) : x.txt, sub = i > 0 ? x.txt.slice(i + 2) : '';
      return `<a href="#" class="vr-t e1"${x.ir ? ` data-ini="${esc(x.ir)}"` : ''}><span class="vr-ic">${sino}<em>!</em></span><span class="vr-tx"><b>${esc(tit)}</b><small>${esc(sub)}</small></span><span class="vr-go" data-tip="Resolver"><svg viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 2.5 9.5 7 5 11.5"/></svg></span></a>`;
    }).join('')}</div></section>`;
  }

  function abaPlano(C) {
    const { E, esc, brl } = C, Vi = V(), mes = E.hoje.slice(0, 7), est = Vi.planoEstado(E.dados, mes, E.hoje), dd = Vi.dias(E.dados), orc = E.res.orcamento(mes), info = Vi.planoInfo(E.dados, mes);
    const txt = { rascunho: 'Rascunho · congela sozinho no dia ' + dd.congela, ajustavel: 'Congelado ' + (info ? C.dataBR((info.primeiro || '').slice(0, 10)) : '') + ' · ajusta até o dia ' + dd.limite, travado: 'Orçamento travado' }[est] || '';
    let h = `<div class="sh-dt"><h2>Orçamento de ${esc(C.MESES[+mes.slice(5) - 1])}</h2><span class="sh-chip ${est === 'travado' ? 'ok' : ''}">${esc(est === 'rascunho' ? 'rascunho' : est === 'travado' ? 'travado' : 'congelado')}</span></div><p class="sh-nota">${esc(txt)}</p>`;
    if (orc.congelado) {
      const mx = Math.max(...orc.linhas.map((l) => Math.max(l.plano || 0, l.gastei || 0)), 1);
      h += '<div class="vr-pl">' + orc.linhas.map((l, i) => {
        const pl = l.plano || 0, ga = l.gastei || 0, estoura = l.linha !== 'Investir' && pl > 0 && ga > pl + 0.5;
        return `<div class="vr-p" data-tip="<b>${esc(l.linha)}</b><br>plano ${l.plano === null ? '·' : brl(l.plano)}${l.pct === null ? '' : ' (' + String(l.pct).replace('.', ',') + '%)'}<br>gastei ${brl(ga)}"><span>${esc(l.linha)}</span><div class="vr-pb"><i class="pl" style="width:${pl / mx * 100}%"></i><i class="ga ${estoura ? 'ruim' : ''}" style="width:${ga / mx * 100}%;animation-delay:${i * 60}ms"></i></div><em class="${estoura ? 'ruim' : ''}">${brl(ga)} <small>de ${l.plano === null ? '·' : brl(l.plano)}</small></em></div>`;
      }).join('') + '</div>';
      if (orc.sobraPlanejada !== null) h += `<div class="vr-sobra"><span>Sobra planejada</span><b>${brl(orc.sobraPlanejada)}</b></div>`;
      h += '<div class="sh-leg"><span><i style="background:color-mix(in srgb, var(--txt) 20%, var(--card))"></i>plano</span><span><i style="background:var(--acento)"></i>gastei</span><span><i style="background:var(--ruim)"></i>passou do plano</span></div>';
    } else h += '<p class="sh-vazio">O plano deste mês ainda não foi congelado.</p>';
    if (est === 'rascunho' || est === 'ajustavel') h += `<div class="seg"><button class="btn pri" data-vir="congelar">${est === 'rascunho' ? 'Congelar agora' : 'Atualizar com os valores de agora'}</button></div>`;
    return h;
  }

  const fmtCel = (c, v) => {
    if (v === null || v === undefined || v === '') return '·';
    if (['renda', 'gasto', 'investido', 'caixinhas', 'sobra', 'patrimonio'].indexOf(c) >= 0) return Math.round(v).toLocaleString('pt-BR');
    if (typeof v === 'number') return (c === 'xMedia' && v > 0 ? '+' : '') + (Math.round(v * 100) + '%').replace('-', '−');
    return String(v);
  };
  function abaFech(C) {
    const { E, esc } = C, Vi = V(), L = (E.dados.fechamentos || []).slice().sort((a, b) => (a.mes < b.mes ? -1 : 1));
    if (!L.length) return '<p class="sh-vazio">Nenhum mês fechado ainda.</p>';
    if (!L.some((l) => l.mes === st.fech)) st.fech = L[L.length - 1].mes;
    const mx = Math.max(...L.map((l) => Math.max(l.renda || 0, l.gasto || 0)), 1), sel = L.find((l) => l.mes === st.fech);
    let h = `<div class="sh-dt"><h2>Mês a mês</h2><span class="sh-chip">toque num mês</span></div><div class="vr-fc" data-mi="bi" data-bi-sel=".vr-fm" data-bi-g=".vr-fb" data-bi-o="gasto">${L.map((l, i) => `<button class="vr-fm ${l.mes === st.fech ? 'sel' : ''}" data-vir="fech:${l.mes}" data-bv="${Math.round(l.gasto || 0)}" data-br="${esc(C.mesCurto(l.mes))}" data-tip="<b>${esc(C.mesCurto(l.mes))}</b><br>renda ${Math.round(l.renda || 0).toLocaleString('pt-BR')}<br>gasto ${Math.round(l.gasto || 0).toLocaleString('pt-BR')}"><span class="vr-fb"><i class="r" style="height:${(l.renda || 0) / mx * 100}%;animation-delay:${i * 40}ms"></i><i class="g" style="height:${(l.gasto || 0) / mx * 100}%;animation-delay:${i * 40 + 60}ms"></i></span><small>${esc(C.mesCurto(l.mes).split('/')[0])}</small></button>`).join('')}</div><div class="sh-leg"><span><i style="background:var(--bom)"></i>renda</span><span><i style="background:var(--gasto)"></i>gasto (assinaturas + consumo)</span></div>`;
    const ruim = (c, v) => ((c === 'essPlano' || c === 'escPlano') && v > 1) || (c === 'xMedia' && v > 0.15) || (c === 'acima' && v !== '') || (c === 'pend' && v !== '✓');
    h += `<div class="vr-det"><div class="sh-dt"><h2>${esc(C.mesCurto(sel.mes))}</h2>${sel.situacao ? `<span class="sh-chip">${esc(sel.situacao)}</span>` : ''}</div><div class="sh-ms">${Vi.COLS.filter((c) => c !== 'situacao' && sel[c] !== '' && sel[c] !== null && sel[c] !== undefined).map((c) => `<div class="sh-m ${ruim(c, sel[c]) ? 'ruimm' : ''}${c === 'acima' ? ' larga' : ''}"><small>${esc(NOME_COL[c])}</small><b class="${ruim(c, sel[c]) ? 'ruim' : ''}" style="${c === 'acima' || c === 'pend' ? 'font-size:12.5px;white-space:normal' : ''}">${esc(fmtCel(c, sel[c]))}</b></div>`).join('')}</div></div>`;
    const ref = E.dados.fechamentosPlanilha || [];
    if (ref.length) {
      const cmp = Vi.compararFechamentos(E.dados, E.res, E.hoje);
      h += `<details class="vr-conf"><summary>Conferência com a planilha <span class="sh-chip ${cmp.difs.length ? 'ruim' : 'ok'}">${cmp.difs.length ? cmp.difs.length + ' diferentes' : 'tudo igual'}</span></summary><p class="sh-nota">${cmp.meses} meses, ${cmp.comparacoes} células. Mês fechado não muda mais; a diferença mostra o que mudou nos dados depois.</p>`;
      if (cmp.difs.length) {
        h += '<div class="rolar"><table><tr><th>Mês</th><th>Coluna</th><th>Planilha</th><th>App</th></tr>';
        cmp.difs.forEach((d) => { h += `<tr><td>${C.mesCurto(d.mes)}${d.situacao ? ' <span class="etq">' + esc(d.situacao) + '</span>' : ''}</td><td>${esc(NOME_COL[d.col] || d.col)}</td><td style="white-space:normal">${esc(fmtCel(d.col, d.planilha))}</td><td style="white-space:normal">${esc(fmtCel(d.col, d.app))}</td></tr>`; });
        h += '</table></div>';
      }
      h += '</details>';
    }
    return h;
  }

  function abaRitmo(C) {
    const { E, esc } = C, mr = E.dados.modeloRitmo, M = MD();
    let h = `<div class="sh-dt"><h2>Modelo do Ritmo</h2><button class="btn peq" data-vir="ritmo">Recalibrar</button></div>`;
    if (!mr) return h + '<p class="sh-vazio">Sem calibração ainda.</p>';
    h += `<p class="sh-nota">Calibrado em ${esc(C.dataBR(String(mr.calibradoEm).slice(0, 10)))} com ${mr.meses} ${mr.meses === 1 ? 'mês' : 'meses'} (${esc(mr.baseDe)} a ${esc(mr.baseAte)}). Recalibra sozinho quando entra mês novo.</p>`;
    const T = ['Dias 1 a 7', 'Dias 8 a 14', 'Dias 15 a 21', 'Dia 22 em diante'], emax = Math.max(...mr.trechos.map((t) => t.erro), 0.01);
    h += '<div class="vr-rt">' + mr.trechos.map((t, j) => `<div class="vr-r" style="animation-delay:${j * 60}ms" data-tip="erro médio ${(t.erro * 100).toFixed(1).replace('.', ',')}% · faixa de 90%: ${(t.q10 * 100).toFixed(0)}% a +${(t.q90 * 100).toFixed(0)}%"><b>${T[j]}</b><span class="sh-chip">${esc(M.NOMES[t.venc])}</span><div class="vr-eb"><i style="width:${t.erro / emax * 100}%"></i></div><small>erro ${(t.erro * 100).toFixed(1).replace('.', ',')}% · ${(t.q10 * 100).toFixed(0)}% a +${(t.q90 * 100).toFixed(0)}%</small></div>`).join('') + '</div>';
    return h;
  }

  function tela(C) {
    const E = C.E; if (!E.res) return '';
    const chk = V().checklist(E.dados, E.res, E.hoje);
    let resumo = '';
    if (E.viradaResumo) { resumo = `<section class="vr-res"><b>Fechamento de ${C.esc(V().mesExtenso(E.viradaResumo.ultimaNova))}</b><div style="white-space:pre-line">${C.esc(E.viradaResumo.resumo)}</div></section>`; E.viradaResumoVisto = true; }
    const ABAS = [['plano', 'Orçamento do mês'], ['fech', 'Fechamentos'], ['ritmo', 'Ritmo']];
    return `<div class="virada">${resumo}${secaoHero(C, chk)}${secaoLista(C, chk)}${secaoPendencias(C, chk)}<div id="viTabs">${Gv().html('vi_tabs', 'Orçamento e fechamentos', 'em números', `<div class="ex-vis lb-abas">${ABAS.map(([k, t]) => `<button class="${st.aba === k ? 'ativo' : ''}" data-vir="aba:${k}">${t}</button>`).join('')}</div>${st.aba === 'fech' ? abaFech(C) : st.aba === 'ritmo' ? abaRitmo(C) : abaPlano(C)}`)}</div></div>`;
  }

  // ---- pergunta Sim/Não das provisões vencidas ----
  function perguntar(C) {
    const { E, $, esc, brl, dataBR } = C, d = $('#dlg'), A_ = A();
    const lista = A_.provisoesVencidas(E.dados, E.hoje);
    if (!lista.length) { if (d.open) d.close(); E.viradaMsg = 'Nenhum gasto programado esperando resposta.'; C.render(); return; }
    d.className = '';
    d.innerHTML = `<form class="form" method="dialog"><h3>Foi gasto?</h3><p class="det">Gastos programados cuja data já passou. <b>Sim</b> vira gasto real. <b>Não</b> tira a linha e pula o mês desse item. Sem resposta, saem sozinhos até 5 dias depois do fim do mês.</p>
      ${lista.map((x, k) => `<div class="vi"><div class="d"><div>${esc(x.desc)} · ${brl(x.valor)}</div><div>${dataBR(x.data)} · sai em ${dataBR(x.prazo)}</div></div><button type="button" class="btn peq pri" data-prov="${x.idx}" data-sn="1">Sim</button><button type="button" class="btn peq" data-prov="${x.idx}" data-sn="0">Não</button></div>`).join('')}
      <div class="botoes"><button type="button" class="btn" id="btProvTodasSim">Sim para todos</button><button type="button" class="btn" id="btProvFechar">Fechar</button></div></form>`;
    if (!d.open) d.showModal();
    $('#btProvFechar', d).onclick = () => d.close();
    $('#btProvTodasSim', d).onclick = () => { responderTodas(C, true); };
    d.querySelectorAll('[data-prov]').forEach((b) => { b.onclick = () => { A_.provisaoResolver(E.dados, +b.dataset.prov, b.dataset.sn === '1'); C.mudou(); perguntar(C); }; });
  }
  // de trás para frente: "Não" remove a linha e os índices seguintes mudam
  function responderTodas(C, foiGasto) {
    const lista = A().provisoesVencidas(C.E.dados, C.E.hoje).sort((a, b) => b.idx - a.idx);
    lista.forEach((x) => A().provisaoResolver(C.E.dados, x.idx, foiGasto));
    C.mudou(); perguntar(C);
  }

  // ---- ações da tela ----
  function acao(C, a) {
    const E = C.E, Vi = V();
    if (a === 'provis') { perguntar(C); return true; }
    if (a.startsWith('aba:') || a.startsWith('fech:')) {
      Gv().marcar('vi_tabs', true);
      if (a.startsWith('aba:')) st.aba = a.slice(4); else { st.aba = 'fech'; st.fech = a.slice(5); }
      C.render(); if (a === 'aba:fech') setTimeout(() => { const el = document.getElementById('viTabs'); if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
      return true;
    }
    // item 35: o passo do salário abre direto o formulário de renda (por trás fica o Extrato › Renda do mês que abre)
    if (a === 'renda') { E.aba = 'lancamentos'; E.lista = 'renda'; E.mes = Vi.mesesDaVirada(E.hoje).ini; E.veioDe = { de: 'virada', para: 'lancamentos' }; C.render();
      // v1.18 · se o salário do mês já está previsto, abre ele (salvar confirma que entrou) em vez de uma renda nova, que dobrava o mês
      const jS = ((E.dados && E.dados.renda) || []).findIndex((x) => (x.data || '').slice(0, 7) === E.mes && /^sal[aá]rio/i.test(String(x.desc).trim()) && String(x.situacao || '').trim().toLowerCase() !== 'real');
      if (C.abrirRenda) C.abrirRenda(jS >= 0 && E.dados.renda[jS].data <= E.hoje ? jS : undefined); return true; }
    if (a.startsWith('cx:')) { E.cxTela = Object.assign(E.cxTela || {}, { sub: a.slice(3), sel: '', msg: '', ap: null, pp: null, desf: null }); E.aba = 'caixinhas'; E.veioDe = { de: 'virada', para: 'caixinhas' }; C.render(); return true; }
    if (a === 'congelar') {
      const ok = Vi.planoCongelar(E.dados, E.res, E.hoje.slice(0, 7), 'manual', E.hoje, agoraISO());
      E.viradaMsg = ok ? 'Orçamento do mês congelado com os valores de agora.' : 'Não deu para congelar (mês sem renda ou plano já travado).';
      C.mudou(); return true;
    }
    if (a === 'ritmo') {
      const r = MD().recalibrarSeMesNovo(E.dados, E.hoje, true);
      E.viradaMsg = r.ok ? 'Modelo recalibrado com ' + r.meses + ' ' + (r.meses === 1 ? 'mês' : 'meses') + '. Vencedores por trecho: ' + r.vencedores.map((v) => MD().NOMES[v]).join(', ') + '.' : 'Não consegui recalibrar: ' + r.motivo + '.';
      C.mudou(); return true;
    }
    return false;
  }

  const api = { tela, resumoBanner, perguntar, acao, agoraISO };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TelaVirada = api;
})(typeof window !== 'undefined' ? window : globalThis);
