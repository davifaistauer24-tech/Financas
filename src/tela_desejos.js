// Tela Desejos — funcional, sem design final.
(function (root) {
  'use strict';
  const De = () => (typeof module !== 'undefined' && module.exports ? require('./desejos.js') : root.Desejos);
  const nf = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rs = (v) => 'R$ ' + nf.format(v);
  const dBR = (iso) => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(2, 4) : '');
  const st = { f: { item: '', valor: '', prio: 'Média', obs: '' }, msg: '' };
  const ler = (s) => { s = String(s || '').trim(); return s === '' ? NaN : +s.replace(/\./g, '').replace(',', '.'); };
  function tela(C) {
    const E = C.E, esc = C.esc; if (!E.res) return '';
    const x = De().calcular(E.dados, E.res, E.hoje), f = st.f;
    let h = `<div class="sl"><a href="#" class="so-mobile" data-ir="mais">‹ Mais</a><h1 class="sl-t">Desejos</h1><div class="det">Esperando: ${x.nEsperando} · Liberados: ${x.nLiberados} (R$ ${x.valLiberados}) · Economizado desistindo: R$ ${x.economizado}<br>Sobra do mês atual: ${rs(x.sobra)}</div>`;
    if (st.msg) h += `<div class="det">${esc(st.msg)}</div>`;
    h += `<div class="det"><b>Novo desejo</b><br><input placeholder="Item" data-dsin="item" value="${esc(f.item)}"> <input placeholder="Valor" inputmode="decimal" data-dsin="valor" value="${esc(f.valor)}"> <select data-dsin="prio">${De().PRI.map((p) => `<option${f.prio === p ? ' selected' : ''}>${p}</option>`).join('')}</select> <input placeholder="Obs." data-dsin="obs" value="${esc(f.obs)}"> <button data-ds="novo">Adicionar</button></div>`;
    h += '<div class="rolagem"><table><tr><th>Item</th><th>Valor</th><th>Prior.</th><th>Adicionado</th><th>Liberado em</th><th>Faltam</th><th>Situação</th><th>Cabe?</th><th>Obs.</th><th></th></tr>' +
      x.linhas.map((l) => `<tr><td>${esc(l.item)}</td><td>${rs(l.valor)}</td><td>${esc(l.prioridade)}</td><td>${dBR(l.adicionado)}</td><td>${dBR(l.liberado)}</td><td>${l.faltam == null ? '' : l.faltam}</td><td>${l.situacao}</td><td>${esc(l.cabe)}</td><td>${esc(l.obs || '')}</td><td>` +
        (l.decisao ? `<button data-ds="dec:${l.i}:">Reabrir</button>` : `<button data-ds="dec:${l.i}:Comprado">Comprado</button><button data-ds="dec:${l.i}:Desisti">Desisti</button>`) + `<button data-ds="del:${l.i}">Apagar</button></td></tr>`).join('') + '</table></div><p class="peq">"Comprado" não lança gasto: lance em Lançamentos.</p></div>';
    return h;
  }
  function entrada(C, el) { st.f[el.dataset.dsin] = el.value; }
  function acao(C, v) {
    const p = v.split(':'), a = p[0], D = C.E.dados; D.desejos = D.desejos || [];
    if (a === 'novo') {
      const f = st.f, val = ler(f.valor);
      if (!f.item.trim() || !(val > 0)) { st.msg = 'Preencha item e valor.'; C.render(); return true; }
      D.desejos.push({ item: f.item.trim(), valor: val, prioridade: f.prio, adicionado: C.E.hoje, decisao: '', obs: f.obs }); st.f = { item: '', valor: '', prio: 'Média', obs: '' }; st.msg = 'Desejo anotado.'; C.mudou(); return true;
    }
    if (a === 'dec') { D.desejos[+p[1]].decisao = p[2] || ''; st.msg = ''; C.mudou(); return true; }
    if (a === 'del') { if (!confirm('Apagar este desejo?')) return true; D.desejos.splice(+p[1], 1); C.mudou(); return true; }
    return false;
  }
  const api = { tela, acao, entrada };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaDesejos = api;
})(typeof window !== 'undefined' ? window : globalThis);
