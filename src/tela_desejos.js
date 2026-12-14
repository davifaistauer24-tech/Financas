// Tela Desejos — funcional, sem design final.
(function (root) {
  'use strict';
  const De = () => (typeof module !== 'undefined' && module.exports ? require('./desejos.js') : root.Desejos);
  const nf = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rs = (v) => 'R$ ' + nf.format(v);
  const dBR = (iso) => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(2, 4) : '');
  const st = { f: { item: '', valor: '', prio: 'Média', obs: '' }, msg: '' };
  const ler = (s) => root.Motor.lerValor(s);
  const COR = { Alta: 'var(--ruim)', 'Média': 'var(--aviso)', Media: 'var(--aviso)', Baixa: 'var(--bom)' };
  function tela(C) {
    const E = C.E, esc = C.esc; if (!E.res) return '';
    const x = De().calcular(E.dados, E.res, E.hoje), f = st.f, filtro = st.filtro || 'abertos';
    const dec = (l) => !!l.decisao, aberto = x.linhas.filter((l) => !dec(l));
    const vis = x.linhas.filter((l) => (filtro === 'todos' ? true : filtro === 'decididos' ? dec(l) : filtro === 'liberados' ? !dec(l) && l.situacao === 'Liberado' : !dec(l)));
    const ordP = { Alta: 0, 'Média': 1, Media: 1, Baixa: 2 };
    vis.sort((p, q) => (ordP[p.prioridade] ?? 1) - (ordP[q.prioridade] ?? 1) || q.valor - p.valor);
    const chip = (k, t, n) => `<button class="${filtro === k ? 'sel' : ''}" data-ds="filtro:${k}">${t}${n !== undefined ? ` <em>${n}</em>` : ''}</button>`;
    let h = `<div class="sl ds"><h1 class="sl-t">Desejos</h1>
      <section class="ds-hero"><div class="ds-k"><span class="rot">Sobra do mês</span><b>${rs(x.sobra)}</b></div>
        <div class="ds-km"><span data-tip="Itens esperando liberar"><b>${x.nEsperando}</b>esperando</span><span data-tip="Itens que já cabem"><b>${x.nLiberados}</b>liberados</span><span data-tip="Valor liberado"><b>${rs(+x.valLiberados || 0).replace(',00', '')}</b>liberado</span><span data-tip="Economizado desistindo"><b>${rs(+x.economizado || 0).replace(',00', '')}</b>poupado</span></div></section>`;
    if (st.msg) h += `<div class="msg">${esc(st.msg)}</div>`;
    h += `<details class="ds-novo"${st.novoAberto ? ' open' : ''}><summary data-ds="novoabre">+ Novo desejo</summary><div class="ds-form"><input placeholder="O que você quer?" data-dsin="item" value="${esc(f.item)}"><input placeholder="Valor" inputmode="decimal" data-dsin="valor" value="${esc(f.valor)}">
      <div class="ds-pr">${De().PRI.map((p) => `<button type="button" class="${f.prio === p ? 'sel' : ''}" style="--c:${COR[p] || 'var(--sub)'}" data-ds="prio:${p}">${p}</button>`).join('')}</div><input placeholder="Obs. (opcional)" data-dsin="obs" value="${esc(f.obs)}"><button class="btn pri" data-ds="novo">Adicionar</button></div></details>
      <div class="ds-chips">${chip('abertos', 'Em aberto', aberto.length)}${chip('liberados', 'Liberados', x.nLiberados)}${chip('decididos', 'Decididos', x.linhas.length - aberto.length)}${chip('todos', 'Todos')}</div><div class="ds-lista">`;
    h += vis.map((l, k) => {
      const c = COR[l.prioridade] || 'var(--sub)', pc = l.valor > 0 ? Math.max(0, Math.min(100, x.sobra / l.valor * 100)) : 0, lib = l.situacao === 'Liberado', d = dec(l);
      return `<article class="ds-c${d ? ' dec' : ''}${lib && !d ? ' lib' : ''}" style="--c:${c};animation-delay:${Math.min(k, 12) * 40}ms"><div class="ds-ct"><div class="ds-nm"><b>${esc(l.item)}</b><small><i class="ds-pri">${esc(l.prioridade)}</i> · desde ${dBR(l.adicionado)}${l.liberado ? ' · liberado ' + dBR(l.liberado) : ''}</small></div><div class="ds-vl"><b>${rs(l.valor)}</b><span class="ds-sit ${d ? 'd' : lib ? 'ok' : ''}">${esc(d ? l.decisao === 'Desisti' ? 'Desisti' : l.decisao : l.situacao)}</span></div></div>
        ${d ? '' : `<div class="ds-bar" data-tip="Sobra do mês cobre ${pc.toFixed(0)}% deste item"><i style="width:${pc.toFixed(0)}%"></i></div><small class="ds-cabe">${esc(l.cabe || '')}${l.faltam != null && l.faltam !== '' ? ' · faltam ' + esc(String(l.faltam)) : ''}</small>`}
        ${l.obs ? `<small class="ds-obs">${esc(l.obs)}</small>` : ''}
        <div class="ds-ac">${d ? `<button class="btn peq" data-ds="dec:${l.i}:">Reabrir</button>` : `<button class="btn peq pri" data-ds="dec:${l.i}:Comprado">Comprei</button><button class="btn peq" data-ds="dec:${l.i}:Desisti">Desisti</button>`}<button class="ac-x" data-ds="del:${l.i}" aria-label="Apagar">×</button></div></article>`;
    }).join('') || '<p class="det" style="text-align:center">Nada aqui.</p>';
    return h + '</div><p class="peq">"Comprei" abre o Novo gasto já preenchido com o item e o valor.</p></div>';
  }
  function entrada(C, el) { st.f[el.dataset.dsin] = el.value; }
  function acao(C, v) {
    const p = v.split(':'), a = p[0], D = C.E.dados; D.desejos = D.desejos || [];
    if (a === 'novo') {
      const f = st.f, val = ler(f.valor);
      if (!f.item.trim() || !(val > 0)) { st.msg = 'Preencha item e valor.'; C.render(); return true; }
      D.desejos.push({ item: f.item.trim(), valor: val, prioridade: f.prio, adicionado: C.E.hoje, decisao: '', obs: f.obs }); st.f = { item: '', valor: '', prio: 'Média', obs: '' }; st.msg = 'Desejo anotado.'; C.mudou(); return true;
    }
    if (a === 'filtro') { st.filtro = p[1]; C.render(); return true; }
    if (a === 'prio') { st.f.prio = p[1]; st.novoAberto = true; C.render(); return true; }
    if (a === 'novoabre') { st.novoAberto = !st.novoAberto; return false; }
    if (a === 'dec') {
      const x = D.desejos[+p[1]]; if (!x) return true;
      x.decisao = p[2] || ''; st.msg = ''; C.mudou();
      // item 24 · "Comprei" já abre o Novo gasto com o item e o valor (a forma, a data e o essencial ficam para conferir)
      if (p[2] === 'Comprado' && C.abrirGasto) C.abrirGasto(null, { desc: String(x.item || ''), valor: +x.valor || 0, aviso: 'Desejo marcado como comprado. Confira o valor, a forma e a data, e salve o gasto.' });
      return true;
    }
    if (a === 'del') {
      const x = D.desejos[+p[1]]; if (!x) return true;
      root.Pergunta.confirmar('Apagar este desejo?', String(x.item || '') + (+x.valor > 0 ? ' · ' + rs(+x.valor) : ''), 'Apagar', 'Voltar', true).then((sim) => { if (sim && D.desejos[+p[1]] === x) { D.desejos.splice(+p[1], 1); C.mudou(); } });
      return true;
    }
    return false;
  }
  const api = { tela, acao, entrada };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaDesejos = api;
})(typeof window !== 'undefined' ? window : globalThis);
