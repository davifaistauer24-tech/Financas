// Tela Estratificação (+ Explorar grupos, Regras de grupos e Classificar) — funcional, sem design final.
// Contexto C do app.js: { E, $, esc, brl, pct, MESES, nomeMes, mesCurto, dataBR, mudou, render }.
(function (root) {
  'use strict';
  const mod = (nome, arq) => (typeof module !== 'undefined' && module.exports ? require('./' + arq) : root[nome]);
  const Es = () => mod('Estrat', 'estratificacao.js'), Gr = () => mod('Grupos', 'grupos.js');
  const st = { aba: 'resumo', meses: 0, explGrupo: 'Sem grupo', explPer: 0, explSel: '', msg: '', clsSel: '', clsMsg: '', previaChave: '', previaExata: false };
  const nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }), nf2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const n0 = (v) => nf0.format(v), rs = (v) => (v < 0 ? '−R$ ' : 'R$ ') + nf2.format(Math.abs(v));
  const p0 = (x) => Math.round(x * 100) + '%', sg = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + n0(Math.abs(v));
  const ler = (s) => root.Motor.lerValor(s);
  const mm = (k) => ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][+k.slice(5, 7) - 1] + '/' + k.slice(2, 4);
  const ultimo = (k) => { let a = +k.slice(0, 4), m = +k.slice(5, 7) - 1; if (m < 1) { m = 12; a--; } return a + '-' + String(m).padStart(2, '0'); };
  const volta = '<a href="#" class="so-mobile" data-ir="mais">‹ Mais</a>';

  function tabela(cab, linhas) {
    return `<div class="rolagem"><table><tr>${cab.map((c) => `<th>${c}</th>`).join('')}</tr>${linhas.map((l) => `<tr>${l.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table></div>`;
  }
  const abas = [['resumo', 'Estratificação'], ['explorar', 'Explorar grupos'], ['classificar', 'Classificar'], ['regras', 'Regras'], ['carro', 'Carro']];

  function tela(C) {
    const E = C.E, esc = C.esc; if (!E.res) return '';
    let h = `<div class="sl">${volta}<h1 class="sl-t">Estratificação dos gastos</h1><div class="filtros">${abas.map((a) => `<button class="${st.aba === a[0] ? 'ativo' : ''}" data-es="aba:${a[0]}">${a[1]}</button>`).join('')}</div>`;
    if (st.msg) h += `<div class="det">${esc(st.msg)}</div>`;
    h += st.aba === 'resumo' ? resumo(C) : st.aba === 'explorar' ? explorar(C) : st.aba === 'classificar' ? classificar(C) : st.aba === 'carro' ? carroCfg(C) : regras(C);
    return h + '</div>';
  }

  function resumo(C) {
    const E = C.E, esc = C.esc, e = Es().calcular(E.dados, E.res, E.hoje, st.meses || 0);
    let h = `<div class="det">Consumo e assinaturas pela data da compra, ${mm(e.mesIni)} a ${mm(ultimo(e.mesFim))}. Tendência = média mensal de ${mm(e.mesMeio)} em diante menos a dos meses anteriores.
      Meses completos: <input class="campo" size="3" inputmode="numeric" data-esin="meses" value="${e.nMeses}"></div>`;
    h += `<div class="kpis sl-kpis"><div class="kpi"><div class="rot">Média por mês</div><div class="val">${n0(e.kpis.mediaMes)}</div></div>
      <div class="kpi"><div class="rot">Essencial por mês</div><div class="val">${n0(e.kpis.essencialMes)}</div></div>
      <div class="kpi"><div class="rot">Escolha por mês</div><div class="val">${n0(e.kpis.escolhaMes)}</div></div>
      <div class="kpi"><div class="rot">Pendências</div><div class="val">${e.pendQ} · ${e.semQ}</div><div class="det">sem "Precisava?" · sem grupo</div></div></div>`;
    h += `<h3>Por grupo${e.nTopG ? `: ${e.nTopG} de ${e.grupos.length} grupos somam 80% (valores por mês)` : ' (valores por mês)'}</h3>` + tabela(['Grupo', 'Total', 'Essencial', 'Escolha', 'Fixo/Parcelas', '%', '% acum.', 'Vezes', 'Tendência', 'Sinal'],
      e.grupos.map((g, i) => [(i < e.nTopG ? '<b>' + esc(g.grupo) + '</b>' : esc(g.grupo)), n0(g.total), n0(g.essencial), n0(g.escolha), n0(g.fixo), p0(g.pct), p0(g.acum), g.vezes, sg(g.tendencia), esc(g.sinal)]));
    h += `<h3>Por descrição (Pareto)${e.nCorteD ? `: ${e.nCorteD} de ${e.nDesc} somam 80% (valores por mês)` : ''}</h3>` + tabela(['Descrição', 'Grupo', 'Natureza', 'R$/mês', 'Vezes', 'Ticket médio', '%', '% acum.'],
      e.pareto.map((p) => [esc(p.descricao), esc(p.grupo), esc(p.natureza), n0(p.mes), p.vezes, n0(p.ticket), p0(p.pct), p0(p.acum)]));
    h += '<h3>Por natureza</h3>' + tabela(['Natureza', 'R$/mês', '%', 'O que fazer'], e.naturezas.map((x) => [esc(x.natureza), n0(x.mes), p0(x.pct), esc(x.dica)]));
    h += '<h3>Tamanho dos gastos</h3>' + tabela(['Faixa', 'Lançamentos', 'R$ total', '% do valor'], e.faixas.map((x) => [esc(x.faixa), x.qtd, n0(x.total), p0(x.pct)]));
    h += '<h3>Plano do dia 1 × realizado</h3><div class="det">% = gastei ÷ plano congelado</div>' + tabela(['Mês', 'Plano', 'Gastei', 'Diferença', 'Investir', 'Caixinhas', 'Fixos', 'Essencial', 'Escolha'],
      e.planoRealizado.map((x) => [mm(x.mes) + (x.atual ? ' (parcial)' : ''), n0(x.plano), n0(x.gastei), sg(x.dif), ...x.pcts.map((p) => (p === null ? '' : p0(p)))]));
    const c = e.carro;
    h += `<h3>Carro: ${mm(c.mesIni)} a ${mm(c.meses[11].mes)}</h3>`;
    if (!c.temPalavras) h += '<div class="det">Sem palavras-chave do carro (aba Carro_Config): reimporte o Gastos.xlsm.</div>';
    else {
      h += `<div class="det"><b>R$ ${n0(c.mesMedio)} por mês · R$ ${n0(c.total)} em 12 meses${c.pctSalario !== null ? ' · ' + (c.pctSalario * 100).toFixed(1).replace('.', ',') + '% do salário' : ''}</b><br>Seguro anual pago à vista entra no mês do pagamento; a média de 12 meses já dilui.</div>`;
      h += tabela(['Tipo', 'R$/mês', '12 meses', '%', 'Lançamentos'], c.tipos.map((x) => [esc(x.tipo), n0(x.mes), n0(x.total), p0(x.pct), x.qtd]));
      h += '<h4>Carro por mês</h4>' + tabela(['Mês', 'Total', 'Combust.', 'Outros'], c.meses.map((x) => [mm(x.mes), n0(x.total), n0(x.combustivel), n0(x.outros)]));
      h += '<h4>O que entrou como carro</h4><div class="det">Algo errado? Troque a palavra na aba Carro_Config da planilha e reimporte.</div>' + tabela(['Descrição', 'Tipo', 'Palavra', 'Vezes', 'Total'], c.auditoria.map((x) => [esc(x.descricao), esc(x.tipo), esc(x.palavra), x.vezes, n0(x.total)]));
    }
    if (e.pendQ > 0) h += `<div class="det">Precisava? vazio: ${e.pendQ} lançamento(s), R$ ${n0(e.pendV)}. Em Lançamentos, responda Sim ou Não.</div>`;
    if (e.semQ > 0) h += '<h3>Sem grupo</h3>' + tabela(['Descrição', 'Vezes', 'R$ total'], e.semGrupo.map((x) => [esc(x.descricao), x.vezes, n0(x.total)]));
    return h;
  }

  // ---------- Explorar grupos ----------
  function explorar(C) {
    const E = C.E, esc = C.esc, D = E.dados, G = Gr(), grupos = G.listaDeGrupos(D);
    const r = G.explorar(D, E.res, st.explGrupo, st.explPer, E.hoje);
    const opt = (v, t) => `<option value="${esc(v)}"${st.explGrupo === v ? ' selected' : ''}>${esc(t)}</option>`;
    let h = `<div class="det">Escolha um grupo e veja tudo que caiu nele, por descrição, com o motivo.</div>
      <div class="filtros"><select data-esin="expgrupo">${opt('Sem grupo', '(Sem grupo)')}${opt('*todos*', '(Todos)')}${grupos.map((g) => opt(g, g)).join('')}</select>
      <select data-esin="expper"><option value="0"${st.explPer === 0 ? ' selected' : ''}>Últimos 12 meses</option><option value="1"${st.explPer === 1 ? ' selected' : ''}>Tudo até hoje</option><option value="2"${st.explPer === 2 ? ' selected' : ''}>Tudo (com futuro)</option></select></div>
      <div class="det">${r.itens.length} descrição(ões) · ${r.qtd} lançamento(s) · R$ ${n0(r.total)} · ${r.meses} mês(es)</div>`;
    h += tabela(['Descrição', 'Vezes', 'Total', 'Motivo'], r.itens.map((x) => [`<a href="#" data-es="sel:${esc(x.chave)}">${esc(x.descricao)}</a>`, x.vezes, rs(x.total), esc(x.origem)]));
    const sel = r.itens.find((x) => x.chave === st.explSel);
    if (sel) {
      h += `<div class="msg" style="cursor:default"><b>${esc(sel.descricao)}</b> · ${sel.vezes} lançamento(s)<br>${sel.detalhe.slice(0, 12).map((d) => C.dataBR(d.data) + ' ' + nf2.format(d.valor)).join(' · ')}
        <div class="filtros" style="margin-top:6px"><input class="campo" list="gruposLista" placeholder="Mover para…" data-esin="destino" value="${esc(st.destino || '')}"><datalist id="gruposLista">${grupos.map((g) => `<option value="${esc(g)}">`).join('')}</datalist>
        <button class="btn peq" data-es="mover">Mover só estes</button><button class="btn peq" data-es="tirar">Voltar a seguir as regras</button></div>
        <div class="filtros"><input class="campo" placeholder="Palavra-chave da regra" data-esin="chave" value="${esc(st.previaChave || '')}">
        <label><input type="checkbox" data-esin="exata"${st.previaExata ? ' checked' : ''}> Exata</label><button class="btn peq" data-es="criar">Criar regra para o destino</button></div></div>`;
    }
    return h;
  }

  // ---------- Classificar (fila sem grupo) ----------
  function classificar(C) {
    const E = C.E, esc = C.esc, D = E.dados, G = Gr(), fila = G.filaSemGrupo(D, E.res), grupos = G.listaDeGrupos(D);
    if (!st.clsSel && fila.length) st.clsSel = fila[0].descricao;
    const sel = fila.find((x) => x.descricao === st.clsSel) || fila[0];
    let h = `<div class="det">${fila.length} descrição(ões) sem grupo. Clique numa para trazer a palavra-chave; salve a regra e ela sai da fila.</div>`;
    if (!fila.length) return h + '<div class="det">Tudo classificado.</div>';
    h += tabela(['Descrição', 'Vezes', 'R$ total'], fila.slice(0, 40).map((x) => [`<a href="#" data-es="cls:${esc(x.descricao)}">${esc(x.descricao)}</a>`, x.vezes, rs(x.total)]));
    const chave = st.clsChave !== undefined && st.clsChave !== null ? st.clsChave : (sel ? Es().normTxt(sel.descricao) : '');
    const pv = G.previa(D, E.res, chave, st.clsExata);
    h += `<div class="msg" style="cursor:default"><b>Nova regra</b><div class="filtros"><input class="campo" data-esin="clschave" value="${esc(chave)}" placeholder="Palavra-chave">
      <label><input type="checkbox" data-esin="clsexata"${st.clsExata ? ' checked' : ''}> Exata</label>
      <input class="campo" list="gruposLista2" data-esin="clsgrupo" placeholder="Grupo" value="${esc(st.clsGrupo || '')}"><datalist id="gruposLista2">${grupos.map((g) => `<option value="${esc(g)}">`).join('')}</datalist>
      <button class="btn pri" data-es="clssalvar">Salvar regra</button><button class="btn" data-es="clsso" title="Grava &quot;grupo: X&quot; nas Observações só dos lançamentos desta descrição, sem criar regra">Só nestes</button><button class="btn" data-es="clspular" title="Vai para a próxima descrição sem mudar nada">Pular</button></div>
      <div class="det">${pv.itens.length ? `Pegaria ${pv.itens.length} descrição(ões), ${pv.qtd} lançamento(s), R$ ${n0(pv.total)}: ${pv.itens.slice(0, 6).map((x) => esc(x.descricao) + ' (' + esc(x.grupoAtual) + ')').join(', ')}` : 'Nenhuma descrição casa com essa palavra.'}</div>
      ${st.clsMsg ? `<div class="det ruim">${esc(st.clsMsg)}</div>` : ''}</div>`;
    return h;
  }

  // ---------- Regras de grupos ----------
  const TIPOS_CARRO = ['Seguro', 'Impostos e taxas', 'Combustível', 'Manutenção', 'Estacionamento'];
  function carroCfg(C) {
    const D = C.E.dados, esc = C.esc, L = D.carroPalavras || [], tipos = TIPOS_CARRO.concat(L.map((x) => x.tipo)).filter((t, i, a) => t && a.indexOf(t) === i);
    return `<div class="det">Lançamento cuja descrição tem a palavra (início de palavra, sem acento) conta como carro. A primeira linha que bater define o tipo.</div>
      <div class="det"><input placeholder="Palavra" data-esin="cpal" value="${esc(st.cPal || '')}"> <input list="tpcarro" placeholder="Tipo" data-esin="ctipo" value="${esc(st.cTipo || '')}"><datalist id="tpcarro">${tipos.map((t) => `<option value="${esc(t)}">`).join('')}</datalist> <button class="btn pri" data-es="cnova">Adicionar</button></div>
      ${tabela(['Palavra', 'Tipo', ''], L.map((x, i) => [esc(x.palavra), esc(x.tipo), `<button data-es="cdel:${i}">Excluir</button>`]))}`;
  }
  function regras(C) {
    const E = C.E, esc = C.esc, D = E.dados, G = Gr(), lista = D.regrasGrupos || [], grupos = G.listaDeGrupos(D);
    let h = `<div class="det">${lista.length} regra(s). "Contém" pega toda descrição com a palavra (a mais longa vale primeiro); "Exata" só a igual. A regra vale também para os lançamentos já feitos; "grupo: X" nas Observações vence a regra.</div>
      <div class="msg" style="cursor:default"><b>Nova regra</b><div class="filtros"><input class="campo" data-esin="rchave" placeholder="Palavra-chave" value="${esc(st.rChave || '')}">
      <input class="campo" list="gruposLista3" data-esin="rgrupo" placeholder="Grupo" value="${esc(st.rGrupo || '')}"><datalist id="gruposLista3">${grupos.map((g) => `<option value="${esc(g)}">`).join('')}</datalist>
      <label><input type="checkbox" data-esin="rexata"${st.rExata ? ' checked' : ''}> Exata</label><button class="btn pri" data-es="rnova">Adicionar</button></div></div>`;
    const usos = G.usosDasRegras(D), nUso = (r) => usos.get(Es().normTxt(r.chave)) || 0;
    h += `<div class="filtros"><button class="${st.rSemUso ? '' : 'ativo'}" data-es="rver">Todas</button><button class="${st.rSemUso ? 'ativo' : ''}" data-es="rver">Sem uso (${lista.filter((r) => !nUso(r)).length})</button></div>`;
    const ord = lista.map((r, i) => ({ r, i })).filter((x) => !st.rSemUso || !nUso(x.r)).sort((a, b) => a.r.grupo.localeCompare(b.r.grupo, 'pt') || a.r.chave.localeCompare(b.r.chave, 'pt'));
    h += tabela(['Palavra-chave', 'Grupo', 'Tipo', 'Decide', ''], ord.map((x) => [esc(x.r.chave), esc(x.r.grupo), esc(x.r.tipo || 'Contém'), nUso(x.r), `<button class="btn peq" data-es="rdel:${x.i}">Excluir</button>`]));
    return h;
  }

  function acao(C, v) {
    const p = v.split(':'), a = p[0], rest = p.slice(1).join(':'), D = C.E.dados, G = Gr();
    if (a === 'aba') { st.aba = rest; st.msg = ''; C.render(); return true; }
    if (a === 'sel') { st.explSel = st.explSel === rest ? '' : rest; C.render(); return true; }
    if (a === 'mover' || a === 'tirar' || a === 'criar') {
      const r = G.explorar(D, C.E.res, st.explGrupo, st.explPer, C.E.hoje), it = r.itens.find((x) => x.chave === st.explSel); if (!it) return true;
      if (a === 'tirar') { G.voltarARegra(D, it.linhas); st.msg = '"' + it.descricao + '" volta a seguir as regras.'; C.mudou(); return true; }
      const dest = String(st.destino || '').trim(); if (!dest) { st.msg = 'Escolha o grupo de destino em "Mover para".'; C.render(); return true; }
      if (a === 'mover') { G.moverLinhas(D, it.linhas, dest); st.msg = '"' + it.descricao + '" → ' + dest + ' (' + it.linhas.length + ' lançamento(s)).'; C.mudou(); return true; }
      const er = G.salvarRegra(D, -1, st.previaChave, dest, st.previaExata); st.msg = er || 'Regra salva: "' + st.previaChave + '" → ' + dest + (st.previaExata ? ' (Exata)' : ' (Contém)') + '. Lançamentos com "grupo:" manual não mudam.';
      if (!er) C.mudou(); else C.render(); return true;
    }
    if (a === 'cls') { st.clsSel = rest; st.clsChave = null; st.clsMsg = ''; C.render(); return true; }
    if (a === 'clssalvar') {
      const chave = st.clsChave !== undefined && st.clsChave !== null ? st.clsChave : Es().normTxt(st.clsSel), er = G.salvarRegra(D, -1, chave, st.clsGrupo, st.clsExata);
      st.clsMsg = er; if (!er) { st.clsChave = null; st.clsSel = ''; C.mudou(); } else C.render(); return true;
    }
    if (a === 'clsso' || a === 'clspular') {
      const fila = G.filaSemGrupo(D, C.E.res), k = Math.max(0, fila.findIndex((x) => x.descricao === st.clsSel)), sel = fila[k]; if (!sel) return true;
      if (a === 'clspular') { st.clsSel = (fila[k + 1] || fila[0]).descricao; st.clsChave = null; st.clsMsg = ''; C.render(); return true; }
      const g = String(st.clsGrupo || '').trim(); if (!g) { st.clsMsg = 'Escolha ou digite um grupo.'; C.render(); return true; }
      G.moverLinhas(D, sel.linhas, g); st.clsMsg = ''; st.msg = '"' + sel.descricao + '" → ' + g + ' só nestes ' + sel.linhas.length + ' lançamento(s).'; st.clsSel = ''; st.clsChave = null; C.mudou(); return true;
    }
    if (a === 'rver') { st.rSemUso = !st.rSemUso; C.render(); return true; }
    if (a === 'rnova') { const er = G.salvarRegra(D, -1, st.rChave, st.rGrupo, st.rExata); st.msg = er || 'Regra salva.'; if (!er) { st.rChave = ''; C.mudou(); } else C.render(); return true; }
    if (a === 'cnova') { const pal = String(st.cPal || '').trim(), tp = String(st.cTipo || '').trim(); if (!pal || !tp) { st.msg = 'Preencha palavra e tipo.'; C.render(); return true; } (D.carroPalavras = D.carroPalavras || []).push({ palavra: pal, tipo: tp }); st.cPal = ''; st.msg = 'Palavra adicionada.'; C.mudou(); return true; }
    if (a === 'cdel') { D.carroPalavras.splice(+rest, 1); st.msg = 'Palavra excluída.'; C.mudou(); return true; }
    if (a === 'rdel') { const er = G.excluirRegra(D, +rest); st.msg = er || 'Regra excluída.'; if (!er) C.mudou(); else C.render(); return true; }
    return false;
  }
  function entrada(C, el) {
    const k = el.dataset.esin, v = el.type === 'checkbox' ? el.checked : el.value;
    if (k === 'meses') { const n = ler(v); st.meses = isFinite(n) ? Math.min(24, Math.max(2, Math.round(n))) : 0; C.E.dados.estratMeses = st.meses; C.mudou(); return; }
    if (k === 'expgrupo') { st.explGrupo = v; st.explSel = ''; C.render(); return; }
    if (k === 'expper') { st.explPer = +v; st.explSel = ''; C.render(); return; }
    if (k === 'cpal') { st.cPal = v; return; }
    if (k === 'ctipo') { st.cTipo = v; return; }
    if (k === 'destino') { st.destino = v; return; }
    if (k === 'chave') { st.previaChave = v; return; }
    if (k === 'exata') { st.previaExata = v; return; }
    if (k === 'clschave') { st.clsChave = v; C.render(); return; }
    if (k === 'clsexata') { st.clsExata = v; C.render(); return; }
    if (k === 'clsgrupo') { st.clsGrupo = v; return; }
    if (k === 'rchave') { st.rChave = v; return; }
    if (k === 'rgrupo') { st.rGrupo = v; return; }
    if (k === 'rexata') { st.rExata = v; return; }
  }

  const api = { tela, acao, entrada, st };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaEstrat = api;
})(typeof window !== 'undefined' ? window : globalThis);
