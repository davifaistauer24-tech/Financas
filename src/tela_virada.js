// Tela da Virada do mês: lista do que falta, pergunta Sim/Não das provisões vencidas, plano do mês congelado,
// Fechamentos (app × aba gravada na planilha) e recalibração do Modelo do Ritmo.
// Recebe o contexto C do app.js: { E, $, esc, brl, pct, MESES, nomeMes, mesCurto, dataBR, mudou, render }.
(function (root) {
  'use strict';
  const V = () => (typeof module !== 'undefined' && module.exports ? require('./virada.js') : root.Virada);
  const A = () => (typeof module !== 'undefined' && module.exports ? require('./auto.js') : root.Auto);
  const MD = () => (typeof module !== 'undefined' && module.exports ? require('./modelo.js') : root.Modelo);
  const NOME_COL = { renda: 'Renda', gasto: 'Assin. + consumo', xMedia: 'x média 6m', investido: 'Investido', taxa: 'Taxa invest.', caixinhas: 'Caixinhas', poupanca: 'Poupança', sobra: 'Sobra', essPlano: 'Essencial x plano', escPlano: 'Escolha x plano', acima: 'Acima do típico', pend: 'Pendências', patrimonio: 'Patrimônio', liberdade: 'Liberdade', situacao: 'Situação' };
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

  function secaoLista(C, chk) {
    const { esc } = C, E = C.E;
    const grupos = [[1, 'Fechar ' + V().mesExtenso(chk.fim)], [2, 'Abrir ' + V().mesExtenso(chk.ini)], [3, 'Modelo do Ritmo']];
    let h = `<section class="painel"><h2>Virada do mês</h2><div class="sub">${esc(V().mesExtenso(chk.fim))} fecha, ${esc(V().mesExtenso(chk.ini))} abre · ${chk.feitos} de ${chk.itens.length} feitos · ${esc(V().faltaTexto(chk))}</div>`;
    grupos.forEach(([g, tit]) => {
      const its = chk.itens.filter((x) => x.grupo === g); if (!its.length) return;
      h += `<div class="vi-grupo">${esc(tit)}</div>`;
      its.forEach((x) => {
        let bt = '';
        if (x.chave === 'provis' && x.estado === 1) bt = '<button class="btn peq pri" data-vir="provis">Responder</button>';
        else if (x.chave === 'ritmo') bt = '<button class="btn peq" data-vir="ritmo">' + (x.estado === 2 ? 'Recalibrar de novo' : 'Recalibrar') + '</button>';
        else if (BOTAO_IR[x.chave] && x.estado !== 2) bt = `<button class="btn peq" data-ir="${BOTAO_IR[x.chave]}">${esc(x.botao)}</button>`;
        else if (x.chave === 'salario' && x.estado !== 2) bt = '<button class="btn peq" data-vir="renda">Renda</button>';
        else if (x.chave === 'assin' && x.estado !== 2) bt = '<button class="btn peq" data-ir="config">Assinaturas</button>';
        h += `<div class="vi e${x.estado}"><span class="vi-ic">${ICONE[x.estado]}</span><div class="d"><div>${esc(x.titulo)}</div><div>${esc(x.detalhe)}</div></div>${bt}</div>`;
      });
    });
    if (E.viradaMsg) h += `<div class="det" style="margin-top:8px">${esc(E.viradaMsg)}</div>`;
    return h + '</section>';
  }

  function secaoPlano(C) {
    const { E, esc, brl } = C, Vi = V(), mes = E.hoje.slice(0, 7), est = Vi.planoEstado(E.dados, mes, E.hoje), dd = Vi.dias(E.dados);
    const orc = E.res.orcamento(mes), info = Vi.planoInfo(E.dados, mes);
    const txtEst = { rascunho: 'Rascunho: congela sozinho no dia ' + dd.congela + '.', ajustavel: 'Congelado ' + (info ? C.dataBR((info.primeiro || '').slice(0, 10)) : '') + ' (' + (info ? info.como : '') + '). Acompanha o que você salvar até o dia ' + dd.limite + '; depois trava.', travado: 'Travado: passou do dia ' + dd.limite + '.', semplano: 'Mês sem plano.' }[est];
    let h = `<section class="painel"><h2>Plano de ${esc(C.MESES[+mes.slice(5) - 1])} (congelado)</h2><div class="sub">${esc(txtEst)}</div>`;
    if (orc.congelado) {
      h += '<div class="rolar"><table><tr><th>Linha</th><th>%</th><th>Plano</th><th>Gastei</th></tr>';
      orc.linhas.forEach((l) => { h += `<tr><td>${esc(l.linha)}</td><td>${l.pct === null ? '·' : String(l.pct).replace('.', ',') + '%'}</td><td>${l.plano === null ? '·' : brl(l.plano)}</td><td class="${l.plano !== null && l.linha !== 'Investir' && l.gastei > l.plano + 0.5 ? 'ruim' : ''}">${brl(l.gastei)}</td></tr>`; });
      if (orc.sobraPlanejada !== null) h += `<tr><td>Sobra planejada</td><td></td><td>${brl(orc.sobraPlanejada)}</td><td></td></tr>`;
      h += '</table></div>';
    }
    if (est === 'rascunho' || est === 'ajustavel') h += `<div class="seg" style="margin-top:8px"><button class="btn pri" data-vir="congelar">${est === 'rascunho' ? 'Congelar agora' : 'Atualizar o congelado com os valores de agora'}</button></div>`;
    return h + '</section>';
  }

  const fmtCel = (c, v) => {
    if (v === null || v === undefined || v === '') return '·';
    if (['renda', 'gasto', 'investido', 'caixinhas', 'sobra', 'patrimonio'].indexOf(c) >= 0) return Math.round(v).toLocaleString('pt-BR');
    if (typeof v === 'number') return (c === 'xMedia' && v > 0 ? '+' : '') + Math.round(v * 100) + '%';
    return String(v);
  };
  function secaoFechamentos(C) {
    const { E, esc } = C, Vi = V(), L = E.dados.fechamentos || [];
    let h = `<section class="painel" id="secFech"><h2>Fechamentos</h2><div class="sub">Um mês por linha, pelo mês de impacto. Fica aberto até o dia 5 do mês seguinte; depois congela.</div>`;
    if (!L.length) return h + '<p class="det">Nenhum mês fechado ainda.</p></section>';
    h += '<div class="rolar"><table><tr><th>Mês</th>' + Vi.COLS.map((c) => `<th>${esc(NOME_COL[c])}</th>`).join('') + '</tr>';
    L.forEach((l) => {
      h += `<tr><td>${C.mesCurto(l.mes)}</td>` + Vi.COLS.map((c) => {
        const ruim = (c === 'essPlano' || c === 'escPlano') && l[c] > 1 || (c === 'xMedia' && l[c] > 0.15) || (c === 'acima' && l[c] !== '') || (c === 'pend' && l[c] !== '✓');
        return `<td class="${ruim ? 'ruim' : ''}" style="${c === 'acima' || c === 'pend' ? 'white-space:normal;min-width:150px' : ''}">${esc(fmtCel(c, l[c]))}</td>`;
      }).join('') + '</tr>';
    });
    h += '</table></div>';
    // conferência com a aba gravada na planilha
    const ref = E.dados.fechamentosPlanilha || [];
    if (ref.length) {
      const cmp = Vi.compararFechamentos(E.dados, E.res, E.hoje);
      h += `<h2 style="margin-top:14px">Conferência com a aba Fechamentos da planilha</h2><div class="sub">${cmp.meses} meses, ${cmp.comparacoes} células: ${cmp.difs.length === 0 ? 'o app recalcula tudo igual' : cmp.difs.length + ' diferentes'}. Mês "fechado" não muda mais; a diferença mostra o que mudou nos dados depois do fechamento.</div>`;
      if (cmp.difs.length) {
        h += '<div class="rolar"><table><tr><th>Mês</th><th>Coluna</th><th>Planilha</th><th>App agora</th></tr>';
        cmp.difs.forEach((d) => { h += `<tr><td>${C.mesCurto(d.mes)}${d.situacao ? ' <span class="etq">' + esc(d.situacao) + '</span>' : ''}</td><td>${esc(NOME_COL[d.col] || d.col)}</td><td style="white-space:normal">${esc(fmtCel(d.col, d.planilha))}</td><td style="white-space:normal">${esc(fmtCel(d.col, d.app))}</td></tr>`; });
        h += '</table></div>';
      }
    }
    return h + '</section>';
  }

  function secaoRitmo(C) {
    const { E, esc } = C, mr = E.dados.modeloRitmo, M = MD();
    let h = '<section class="painel"><h2>Modelo do Ritmo</h2>';
    if (!mr) return h + '<p class="det">Sem calibração. Recalibre na lista acima.</p></section>';
    h += `<div class="sub">Calibrado em ${esc(C.dataBR(String(mr.calibradoEm).slice(0, 10)))} com ${mr.meses} ${mr.meses === 1 ? 'mês' : 'meses'} (${esc(mr.baseDe)} a ${esc(mr.baseAte)}). Recalibra sozinho quando entra mês novo.</div>`;
    h += '<div class="rolar"><table><tr><th>Dias</th><th>Vencedor</th><th>Erro</th><th>Faixa 90%</th></tr>';
    const T = ['1 a 7', '8 a 14', '15 a 21', '22 em diante'];
    mr.trechos.forEach((t, j) => { h += `<tr><td>${T[j]}</td><td>${esc(M.NOMES[t.venc])}</td><td>${(t.erro * 100).toFixed(1).replace('.', ',')}%</td><td>${(t.q10 * 100).toFixed(0)}% a +${(t.q90 * 100).toFixed(0)}%</td></tr>`; });
    return h + '</table></div></section>';
  }

  function tela(C) {
    const E = C.E; if (!E.res) return '';
    const chk = V().checklist(E.dados, E.res, E.hoje);
    let resumo = '';
    if (E.viradaResumo) { resumo = `<section class="painel"><h2>Fechamento de ${C.esc(V().mesExtenso(E.viradaResumo.ultimaNova))}</h2><div style="white-space:pre-line;margin-top:6px">${C.esc(E.viradaResumo.resumo)}</div></section>`; E.viradaResumoVisto = true; }
    return '<div class="virada">' + resumo + secaoLista(C, chk) + secaoPlano(C) + secaoFechamentos(C) + secaoRitmo(C) + '</div>';
  }

  // ---- pergunta Sim/Não das provisões vencidas ----
  function perguntar(C) {
    const { E, $, esc, brl, dataBR } = C, d = $('#dlg'), A_ = A();
    const lista = A_.provisoesVencidas(E.dados, E.hoje);
    if (!lista.length) { if (d.open) d.close(); E.viradaMsg = 'Nenhum gasto planejado esperando resposta.'; C.render(); return; }
    d.className = '';
    d.innerHTML = `<form class="form" method="dialog"><h3>Foi gasto?</h3><p class="det">Gastos planejados cuja data já passou. <b>Sim</b> vira gasto real. <b>Não</b> tira a linha e pula o mês desse item. Sem resposta, saem sozinhos até 5 dias depois do fim do mês.</p>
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
    if (a === 'renda') { E.aba = 'lancamentos'; E.lista = 'renda'; E.mes = Vi.mesesDaVirada(E.hoje).ini; C.render(); return true; }
    if (a === 'congelar') {
      const ok = Vi.planoCongelar(E.dados, E.res, E.hoje.slice(0, 7), 'manual', E.hoje, agoraISO());
      E.viradaMsg = ok ? 'Plano do mês congelado com os valores de agora.' : 'Não deu para congelar (mês sem renda ou plano já travado).';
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
