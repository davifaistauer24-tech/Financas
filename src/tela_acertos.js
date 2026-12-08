// Tela Acertos (Me devem / Eu devo / Pessoas) e Outras entradas — funcional, sem design final.
(function (root) {
  'use strict';
  const Ac = () => (typeof module !== 'undefined' && module.exports ? require('./acertos.js') : root.Acertos);
  const nf = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rs = (v) => (v < 0 ? '−R$ ' : 'R$ ') + nf.format(Math.abs(v));
  const st = { aba: 'Me devem', msg: '', f: { tipo: 'Me devem', data: '', desc: '', pessoa: '', valor: '', pago: '' }, q: {}, qd: {}, ed: 0, ef: {}, ver: 0, g: { data: '', desc: '', valor: '', obs: '' } };
  const dBR = (iso) => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(2, 4) : '');
  const ler = (s) => root.Motor.lerValor(s);
  const abas = ['Me devem', 'Eu devo', 'Pessoas', 'Outras entradas'];
  function tela(C) {
    const E = C.E, esc = C.esc; if (!E.res) return '';
    const A = Ac(), D = E.dados; D.acertos = D.acertos || [];
    let h = `<div class="sl"><a href="#" class="so-mobile" data-ir="mais">‹ Mais</a><h1 class="sl-t">Acertos${esc(A.textoNaConta(D, 0))}</h1><div class="filtros">${abas.map((a) => `<button class="${st.aba === a ? 'on' : ''}" data-ac="aba:${a}">${a}</button>`).join('')}</div>`;
    if (st.msg) h += `<div class="det">${esc(st.msg)}</div>`;
    if (st.aba === 'Pessoas') {
      h += '<div class="rolagem"><table><tr><th>Pessoa</th><th>Emprestei</th><th>Recebi</th><th>Perdoado</th><th>Me deve</th><th>Eu devo</th></tr>' + A.pessoas(D).map((p) => `<tr><td>${esc(p.nome)}</td><td>${rs(p.emprestado)}</td><td>${rs(p.recebido)}</td><td>${rs(p.perdoado)}</td><td>${rs(p.aberto)}</td><td>${rs(p.deve)}</td></tr>`).join('') + '</table></div>';
      return h + `<p class="peq">Perdoado no total: ${rs(A.perdoadoTotal(D))}</p></div>`;
    }
    if (st.aba === 'Outras entradas') {
      const g = st.g, gs = (D.ganhos || []).map((x, i) => ({ x, i })).sort((a, b) => (b.x.data > a.x.data ? 1 : -1));
      h += `<div class="det"><b>Nova entrada</b><br><input type="date" data-acin="g.data" value="${esc(g.data)}"> <input placeholder="Descrição" data-acin="g.desc" value="${esc(g.desc)}"> <input placeholder="Valor" inputmode="decimal" data-acin="g.valor" value="${esc(g.valor)}"> <input placeholder="Obs." data-acin="g.obs" value="${esc(g.obs)}"> <button data-ac="gadd">Adicionar</button></div>`;
      h += '<div class="rolagem"><table><tr><th>Data</th><th>Descrição</th><th>Valor</th><th>Obs.</th><th></th></tr>' + gs.map((o) => `<tr><td>${dBR(o.x.data)}</td><td>${esc(o.x.desc)}</td><td>${rs(o.x.valor)}</td><td>${esc(o.x.obs || '')}</td><td><button data-ac="gdel:${o.i}">Apagar</button></td></tr>`).join('') + '</table></div></div>';
      return h;
    }
    const f = st.f; f.tipo = st.aba;
    h += `<div class="det"><b>Novo acerto (${esc(f.tipo)})</b><br><input type="date" data-acin="f.data" value="${esc(f.data || E.hoje)}"> <input placeholder="Descrição" data-acin="f.desc" value="${esc(f.desc)}"> <input placeholder="Pessoa" list="acPessoas" data-acin="f.pessoa" value="${esc(f.pessoa)}"><datalist id="acPessoas">${[...new Set(D.acertos.map((a) => String(a.pessoa || '').trim()).filter(Boolean))].map((n) => `<option value="${esc(n)}">`).join('')}</datalist> <input placeholder="Valor" inputmode="decimal" data-acin="f.valor" value="${esc(f.valor)}">${f.tipo === 'Me devem' ? ` <input type="date" title="Já recebeu em" data-acin="f.pago" value="${esc(f.pago)}">` : ''} <button data-ac="novo">Registrar</button></div>`;
    const ab = D.acertos.filter((a) => a.tipo === st.aba && a.situacao === 'Aberto'), fe = D.acertos.filter((a) => a.tipo === st.aba && a.situacao !== 'Aberto');
    const dias = (iso) => { const n = Math.round((Date.parse(E.hoje) - Date.parse(iso)) / 86400000); return n <= 0 ? 'hoje' : n === 1 ? '1 dia' : n < 60 ? n + ' dias' : Math.floor(n / 30) + ' meses'; };
    const linha = (a) => {
      let r = `<tr><td>${dBR(a.data)}</td><td><a href="#" data-ac="ver:${a.id}">${esc(a.desc)}</a></td><td>${esc(a.pessoa)}</td><td>${rs(a.valor)}</td><td>${rs(a.acertado)}</td><td>${rs(A.falta(a))}</td><td>${a.situacao === 'Aberto' ? dias(a.data) : esc(a.situacao)}</td><td>` +
        (a.situacao === 'Aberto' ? `<input size="7" inputmode="decimal" placeholder="${nf.format(A.falta(a))}" data-acin="q.${a.id}" value="${esc(st.q[a.id] || '')}"> <input type="date" max="${E.hoje}" data-acin="qd.${a.id}" value="${esc(st.qd[a.id] || E.hoje)}"><button data-ac="quitar:${a.id}">${a.tipo === 'Me devem' ? 'Recebi' : 'Paguei'}</button><button data-ac="perdoar:${a.id}">Perdoar</button>` : '') +
        `<button data-ac="editar:${a.id}">Editar</button><button data-ac="excluir:${a.id}">Apagar</button></td></tr>`;
      if (st.ver === a.id) r += `<tr><td colspan="8" class="peq">Histórico: ${esc(String(a.hist || '').trim().split(';').map((x) => x.trim()).filter(Boolean).join(' · ') || '—')}</td></tr>`;
      if (st.ed === a.id) {
        const ef = st.ef;
        r += `<tr><td colspan="8"><div class="det"><b>Editar acerto</b> (muda só o registro; data ou valor da compra: corrija o gasto) <select data-acin="ef.tipo">${['Me devem', 'Eu devo'].map((t) => `<option${ef.tipo === t ? ' selected' : ''}>${t}</option>`).join('')}</select> <input type="date" data-acin="ef.data" value="${esc(ef.data)}"> <input data-acin="ef.desc" value="${esc(ef.desc)}"> <input list="acPessoas" data-acin="ef.pessoa" value="${esc(ef.pessoa)}"> <input size="8" inputmode="decimal" data-acin="ef.valor" value="${esc(ef.valor)}"> <button data-ac="edsalvar">Salvar</button><button data-ac="edfechar">Cancelar</button><br><span class="peq">já acertado: ${rs(a.acertado)}</span></div></td></tr>`;
      }
      return r;
    };
    const cab = '<tr><th>Data</th><th>Descrição</th><th>Pessoa</th><th>Valor</th><th>Acertado</th><th>Falta</th><th>Situação</th><th></th></tr>';
    h += `<h3>Em aberto (${ab.length}) — ${rs(A.aberto(D, st.aba).valor)}</h3><div class="rolagem"><table>${cab}${ab.map(linha).join('')}</table></div>`;
    if (fe.length) h += `<h3>Encerrados (${fe.length})</h3><div class="rolagem"><table>${cab}${fe.map(linha).join('')}</table></div>`;
    return h + '</div>';
  }
  function entrada(C, el) {
    const k = el.dataset.acin, v = el.value, p = k.split('.');
    if (p[0] === 'q' || p[0] === 'qd') st[p[0]][p[1]] = v; else st[p[0]][p[1]] = v;
  }
  function acao(C, v) {
    const p = v.split(':'), a = p[0], r = p.slice(1).join(':'), E = C.E, D = E.dados, A = Ac();
    const dataOk = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
    if (a === 'aba') { st.aba = r; st.msg = ''; C.render(); return true; }
    if (a === 'novo') {
      const f = st.f, m = A.novo(D, f.tipo, dataOk(f.data) ? f.data : E.hoje, f.desc, f.pessoa, ler(f.valor), '', dataOk(f.pago) ? f.pago : '', E.hoje);
      st.msg = m || 'Acerto registrado.'; if (!m) { st.f = { tipo: f.tipo, data: '', desc: '', pessoa: '', valor: '', pago: '' }; } C.mudou(); return true;
    }
    if (a === 'ver') { st.ver = st.ver === +r ? 0 : +r; C.render(); return true; }
    if (a === 'editar') { const x = D.acertos.find((y) => String(y.id) === r); if (!x) return true; st.ed = x.id; st.ef = { tipo: x.tipo, data: x.data, desc: x.desc, pessoa: x.pessoa, valor: nf.format(x.valor) }; C.render(); return true; }
    if (a === 'edfechar') { st.ed = 0; C.render(); return true; }
    if (a === 'edsalvar') { const m = A.editar(D, st.ed, { ...st.ef, valor: ler(st.ef.valor) }, E.hoje); st.msg = m || 'Acerto editado.'; if (!m) st.ed = 0; m ? C.render() : C.mudou(); return true; }
    if (a === 'quitar' || a === 'perdoar' || a === 'excluir') {
      const ac = D.acertos.find((x) => String(x.id) === r); if (!ac) return true;
      if (a === 'excluir') { if (!confirm('Apagar este acerto?')) return true; A.excluir(D, ac.id); st.msg = 'Acerto apagado.'; C.mudou(); return true; }
      if (a === 'perdoar') {
        const fl = 'R$ ' + nf.format(A.falta(ac));
        if (!confirm(ac.tipo === 'Me devem' ? 'Perdoar ' + fl + ' de ' + ac.pessoa + '?\n\nFica como perda (o gasto já está lançado) e marcado como não pago no histórico dela.' : ac.pessoa + ' disse que você não precisa pagar ' + fl + '?\n\nO valor volta como lançamento negativo hoje (o dinheiro não saiu da sua conta).')) return true;
        A.perdoar(D, ac, E.hoje); st.msg = ac.tipo === 'Me devem' ? fl + ' de ' + ac.pessoa + ' perdoado (anotado como não pago).' : ac.pessoa + ' perdoou ' + fl + '.'; C.mudou(); return true;
      }
      const val = st.q[ac.id] ? ler(st.q[ac.id]) : A.falta(ac), quando = dataOk(st.qd[ac.id]) ? st.qd[ac.id] : E.hoje;
      if (!(val > 0)) { st.msg = 'Digite quanto ' + (ac.tipo === 'Me devem' ? 'você recebeu' : 'você pagou') + '.'; C.render(); return true; }
      if (quando > E.hoje) { st.msg = 'A data não pode ser depois de hoje.'; C.render(); return true; }
      let m = A.quitar(D, ac, val, quando, E.hoje, false);
      if (m.startsWith('EXTRA:')) { const ex = m.slice(6); if (!confirm('Valor R$ ' + ex + ' a mais do que faltava. ' + (ac.tipo === 'Me devem' ? 'A diferença entra em Outras entradas.' : 'A diferença entra como gasto (PIX).') + ' Continuar?')) { st.msg = 'Cancelado.'; C.render(); return true; } m = A.quitar(D, ac, val, quando, E.hoje, true); }
      delete st.q[ac.id]; delete st.qd[ac.id]; st.msg = m || (ac.tipo === 'Me devem' ? ac.pessoa + ' te pagou R$ ' + nf.format(val) + ': reembolso lançado.' : 'Você pagou R$ ' + nf.format(val) + ' para ' + ac.pessoa + '.'); C.mudou(); return true;
    }
    if (a === 'gadd') {
      const g = st.g, val = ler(g.valor);
      if (!(val > 0) || !String(g.desc).trim()) { st.msg = 'Preencha descrição e valor.'; C.render(); return true; }
      (D.ganhos = D.ganhos || []).push({ data: dataOk(g.data) ? g.data : E.hoje, desc: g.desc.trim(), valor: val, obs: g.obs || '' }); st.g = { data: '', desc: '', valor: '', obs: '' }; st.msg = 'Entrada registrada.'; C.mudou(); return true;
    }
    if (a === 'gdel') { D.ganhos.splice(+r, 1); st.msg = 'Entrada apagada.'; C.mudou(); return true; }
    return false;
  }
  const api = { tela, acao, entrada, st };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaAcertos = api;
})(typeof window !== 'undefined' ? window : globalThis);
