// Tela Acertos (Me devem / Eu devo / Pessoas): só dívidas entre pessoas. As outras entradas (dados.ganhos) ficam no Extrato › Renda (item 41).
(function (root) {
  'use strict';
  const Ac = () => (typeof module !== 'undefined' && module.exports ? require('./acertos.js') : root.Acertos);
  const nf = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rs = (v) => (v < 0 ? '−R$ ' : 'R$ ') + nf.format(Math.abs(v));
  const st = { aba: 'Me devem', msg: '', f: { tipo: 'Me devem', data: '', desc: '', pessoa: '', valor: '', pago: '' }, q: {}, qd: {}, ed: 0, ef: {}, ver: 0 };
  const dBR = (iso) => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(2, 4) : '');
  const ler = (s) => root.Motor.lerValor(s);
  const abas = ['Me devem', 'Eu devo', 'Pessoas'];
  // v0.69: cor do avatar = paleta única de categorias (graf.js), com o texto em branco ou escuro conforme o contraste
  const Pal_ = () => root.Paleta || (typeof require !== 'undefined' ? require('./graf.js').Paleta : null);
  const corDe = (n) => { let h = 0; for (const c of String(n)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return Pal_().cor(h % 10); };
  const avStyle = (n) => { const c = corDe(n); return `background:${c};color:${Pal_().sobre(c)}`; };
  const ini = (n) => String(n).trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase() || '?';
  const r0 = (v) => (v < 0 ? '−R$ ' : 'R$ ') + new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }).format(Math.abs(v));
  function tela(C) {
    const E = C.E, esc = C.esc; if (!E.res) return '';
    const A = Ac(), D = E.dados; D.acertos = D.acertos || [];
    const dias = (iso) => Math.max(0, Math.round((Date.parse(E.hoje) - Date.parse(iso)) / 86400000));
    const idade = (iso) => { const n = dias(iso); return n === 0 ? 'hoje' : n === 1 ? '1 dia' : n < 60 ? n + ' dias' : Math.floor(n / 30) + ' meses'; };
    const aMe = A.aberto(D, 'Me devem'), aEu = A.aberto(D, 'Eu devo'), tot = (aMe.valor + aEu.valor) || 1, liq = aMe.valor - aEu.valor;
    let h = `<div class="sl ac"><h1 class="sl-t">Acertos</h1>
      <section class="ac-hero"><div class="ac-saldo"><div><span class="rot">Me devem</span><b class="ok">${rs(aMe.valor)}</b><small>${aMe.qtd} em aberto</small></div><div class="ac-liq"><span class="rot">Saldo</span><b class="${liq < 0 ? 'ruim' : 'ok'}">${liq < 0 ? '−' : '+'}${r0(Math.abs(liq))}</b></div><div class="dir"><span class="rot">Eu devo</span><b class="${aEu.valor > 0 ? 'ruim' : ''}">${rs(aEu.valor)}</b><small>${aEu.qtd} em aberto</small></div></div>
      <div class="ac-bar"><i class="me" style="flex:${aMe.valor || 0.001}" data-tip="Me devem ${rs(aMe.valor)}"></i><i class="eu" style="flex:${aEu.valor || 0.001}" data-tip="Eu devo ${rs(aEu.valor)}"></i></div></section>
      <div class="ex-vis">${abas.map((x) => `<button class="${st.aba === x ? 'ativo' : ''}" data-ac="aba:${x}">${x}</button>`).join('')}</div>`;
    if (st.msg) h += `<div class="msg">${esc(st.msg)}</div>`;
    if (st.aba === 'Pessoas') {
      const P = A.pessoas(D).sort((x, y) => (y.aberto + y.deve) - (x.aberto + x.deve) || y.emprestado - x.emprestado);
      h += `<div class="ac-grade">${P.map((p, i) => { const base = Math.max(p.emprestado, 0.01), pr = Math.min(100, p.recebido / base * 100), pd = Math.min(100 - pr, p.perdoado / base * 100), pa = Math.min(100 - pr - pd, p.aberto / base * 100);
        return `<div class="ac-p" style="animation-delay:${Math.min(i, 12) * 40}ms"><div class="ac-pt"><span class="ac-av" style="${avStyle(p.nome)}">${esc(ini(p.nome))}</span><b>${esc(p.nome)}</b><span class="ac-v ${p.aberto > 0.5 ? 'ok' : ''}">${p.aberto > 0.5 ? rs(p.aberto) : p.deve > 0.5 ? '−' + rs(p.deve) : '✓ em dia'}</span></div>
          ${p.emprestado > 0 ? `<div class="ac-bar sm" data-tip="Emprestei ${rs(p.emprestado)} · recebi ${rs(p.recebido)} · perdoado ${rs(p.perdoado)} · falta ${rs(p.aberto)}"><i class="rec" style="width:${pr}%"></i><i class="per" style="width:${pd}%"></i><i class="abe" style="width:${pa}%"></i></div><small>recebi ${r0(p.recebido)} de ${r0(p.emprestado)}${p.perdoado > 0.5 ? ' · perdoado ' + r0(p.perdoado) : ''}</small>` : ''}${p.deve > 0.5 ? `<small class="ruim">você deve ${rs(p.deve)}</small>` : ''}</div>`; }).join('')}</div>`;
      return h + `<p class="det">Perdoado no total: ${rs(A.perdoadoTotal(D))}</p></div>`;
    }
    const f = st.f; f.tipo = st.aba;
    h += `<details class="ac-novo"><summary>+ Novo acerto (${esc(f.tipo)})</summary><div class="ac-form"><label>Data<input type="date" data-acin="f.data" value="${esc(f.data || E.hoje)}"></label><label>Descrição<input data-acin="f.desc" value="${esc(f.desc)}"></label><label>Pessoa<input list="acPessoas" data-acin="f.pessoa" value="${esc(f.pessoa)}"></label><datalist id="acPessoas">${[...new Set(D.acertos.map((x) => String(x.pessoa || '').trim()).filter(Boolean))].map((n) => `<option value="${esc(n)}">`).join('')}</datalist><label>Valor<input inputmode="decimal" data-acin="f.valor" value="${esc(f.valor)}"></label>${f.tipo === 'Me devem' ? `<label>Já recebeu em<input type="date" data-acin="f.pago" value="${esc(f.pago)}"></label>` : ''}<button class="btn pri" data-ac="novo">Registrar</button></div></details>`;
    const ab = D.acertos.filter((x) => x.tipo === st.aba && x.situacao === 'Aberto'), fe = D.acertos.filter((x) => x.tipo === st.aba && x.situacao !== 'Aberto');
    const grupos = {}; ab.forEach((x) => { const k = String(x.pessoa || '').trim() || '(sem nome)'; (grupos[k] = grupos[k] || []).push(x); });
    const ordem = Object.keys(grupos).sort((x, y) => grupos[y].reduce((q, z) => q + A.falta(z), 0) - grupos[x].reduce((q, z) => q + A.falta(z), 0));
    const verbo = st.aba === 'Me devem' ? 'Recebi' : 'Paguei';
    const linha = (x) => {
      const n = dias(x.data), cls = n > 60 ? 'ruim' : n > 30 ? 'aviso' : '', pg = x.valor > 0 ? Math.min(100, x.acertado / x.valor * 100) : 0;
      let r = `<div class="ac-r"><div class="ac-rt"><a href="#" data-ac="ver:${x.id}" class="ac-ds">${esc(x.desc)}<small>${dBR(x.data)}</small></a><span class="ac-idade ${cls}">${idade(x.data)}</span><b>${rs(A.falta(x))}</b></div>
        ${x.acertado > 0.004 ? `<div class="ac-bar sm" data-tip="Acertado ${rs(x.acertado)} de ${rs(x.valor)}"><i class="rec" style="width:${pg}%"></i></div>` : ''}
        <div class="ac-ac"><button class="btn peq pri" data-ac="quitar:${x.id}:tudo">${verbo} tudo</button><details class="ac-mais"><summary class="btn peq">Mais</summary><div class="ac-mp"><label>Valor<input size="7" inputmode="decimal" placeholder="${nf.format(A.falta(x))}" data-acin="q.${x.id}" value="${esc(st.q[x.id] || '')}"></label><label>Data<input type="date" max="${E.hoje}" data-acin="qd.${x.id}" value="${esc(st.qd[x.id] || E.hoje)}"></label><button class="btn peq" data-ac="quitar:${x.id}">${verbo} esse valor</button><button class="btn peq" data-ac="perdoar:${x.id}">Perdoar</button><button class="btn peq" data-ac="editar:${x.id}">Editar</button><button class="btn peq perigo" data-ac="excluir:${x.id}">Apagar</button></div></details></div>`;
      if (st.ver === x.id) r += `<div class="ac-hist">${esc(String(x.hist || '').trim().split(';').map((q) => q.trim()).filter(Boolean).join(' · ') || 'sem histórico')}</div>`;
      if (st.ed === x.id) {
        const ef = st.ef;
        r += `<div class="ac-form ed"><label>Tipo<select data-acin="ef.tipo">${['Me devem', 'Eu devo'].map((t) => `<option${ef.tipo === t ? ' selected' : ''}>${t}</option>`).join('')}</select></label><label>Data<input type="date" data-acin="ef.data" value="${esc(ef.data)}"></label><label>Descrição<input data-acin="ef.desc" value="${esc(ef.desc)}"></label><label>Pessoa<input list="acPessoas" data-acin="ef.pessoa" value="${esc(ef.pessoa)}"></label><label>Valor<input size="8" inputmode="decimal" data-acin="ef.valor" value="${esc(ef.valor)}"></label><button class="btn pri" data-ac="edsalvar">Salvar</button><button class="btn" data-ac="edfechar">Cancelar</button></div>`;
      }
      return r + '</div>';
    };
    h += `<div class="ac-grade">${ordem.map((nm2, i) => { const L = grupos[nm2], falta = L.reduce((q, z) => q + A.falta(z), 0), vt = L.reduce((q, z) => q + z.valor, 0), velho = Math.max(...L.map((z) => dias(z.data)));
      return `<section class="ac-p aberto" style="animation-delay:${Math.min(i, 10) * 50}ms"><div class="ac-pt"><span class="ac-av" style="${avStyle(nm2)}">${esc(ini(nm2))}</span><div class="ac-pn"><b>${esc(nm2)}</b><small>${L.length} ${L.length === 1 ? 'acerto' : 'acertos'} · mais antigo ${idade(L.reduce((m2, z) => (z.data < m2 ? z.data : m2), L[0].data))}${velho > 60 ? ' ⚠' : ''}</small></div><span class="ac-v ${st.aba === 'Me devem' ? 'ok' : 'ruim'}">${rs(falta)}</span></div>${L.map(linha).join('')}</section>`; }).join('') || `<p class="ac-vazio">${st.aba === 'Me devem' ? 'Ninguém te deve nada.' : 'Você não deve nada a ninguém.'}</p>`}</div>`;
    if (fe.length) h += `<details class="ac-enc"><summary>Encerrados (${fe.length})</summary><div class="ac-lista">${fe.map((x) => `<div class="ac-l"><span class="ac-dt">${dBR(x.data)}</span><span class="ac-ds">${esc(x.desc)}<small>${esc(x.pessoa)} · ${esc(x.situacao)}</small></span><b>${rs(x.valor)}</b><button class="ac-x" data-ac="excluir:${x.id}" aria-label="Apagar">×</button></div>`).join('')}</div></details>`;
    return h + '<p class="det">Dinheiro que entrou fora do salário (reembolso, presente, rendimento) fica no <a href="#" data-ac="renda">Extrato › Renda</a>.</p></div>';
  }
  function entrada(C, el) {
    const k = el.dataset.acin, v = el.value, p = k.split('.');
    if (p[0] === 'q' || p[0] === 'qd') st[p[0]][p[1]] = v; else st[p[0]][p[1]] = v;
  }
  function acao(C, v) {
    const p = v.split(':'), a = p[0], r = p.slice(1).join(':'), E = C.E, D = E.dados, A = Ac();
    const dataOk = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
    if (a === 'aba') { st.aba = abas.includes(r) ? r : 'Me devem'; st.msg = ''; C.render(); return true; }
    if (a === 'renda') { E.aba = 'lancamentos'; E.lista = 'renda'; C.render(); return true; }
    if (a === 'novo') {
      const f = st.f, erro = (t) => { st.msg = t; C.render(); return true; };
      if (!String(f.desc || '').trim()) return erro('Falta a descrição.');
      if ((f.data && !root.Motor.dataValida(f.data)) || (f.pago && !root.Motor.dataValida(f.pago))) return erro('Confira a data: o ano tem quatro números, como 2026.');
      if (f.pago && f.pago > E.hoje) return erro('A data em que você já recebeu não pode ser depois de hoje.');
      const m = A.novo(D, f.tipo, dataOk(f.data) ? f.data : E.hoje, f.desc, f.pessoa, ler(f.valor), '', dataOk(f.pago) ? f.pago : '', E.hoje);
      st.msg = m || 'Acerto registrado.'; if (!m) { st.f = { tipo: f.tipo, data: '', desc: '', pessoa: '', valor: '', pago: '' }; } C.mudou(); return true;
    }
    if (a === 'ver') { st.ver = st.ver === +r ? 0 : +r; C.render(); return true; }
    if (a === 'editar') { const x = D.acertos.find((y) => String(y.id) === r); if (!x) return true; st.ed = x.id; st.ef = { tipo: x.tipo, data: x.data, desc: x.desc, pessoa: x.pessoa, valor: nf.format(x.valor) }; C.render(); return true; }
    if (a === 'edfechar') { st.ed = 0; C.render(); return true; }
    if (a === 'edsalvar') { const m = A.editar(D, st.ed, { ...st.ef, valor: ler(st.ef.valor) }, E.hoje); st.msg = m || 'Acerto editado.'; if (!m) st.ed = 0; m ? C.render() : C.mudou(); return true; }
    if (a === 'quitar' || a === 'perdoar' || a === 'excluir') {
      const ac = D.acertos.find((x) => String(x.id) === p[1]), tudo = p[2] === 'tudo'; if (!ac) return true;
      if (a === 'excluir') {
        const L = A.ligados(D, ac.id), n = L.gastos.length + L.ganhos.length, quem = [ac.desc, ac.pessoa].filter(Boolean).join(' · ');
        const fim = (v) => { if (!v) return; const D2 = C.E.dados, x = (D2.acertos || []).find((y) => y.id === ac.id); if (!x) { st.msg = 'O acerto não está mais na lista.'; C.render(); return; } A.excluir(D2, ac.id, v === 'tudo'); st.msg = v === 'tudo' ? (n === 1 ? 'Acerto e o lançamento dele apagados.' : 'Acerto e os ' + n + ' lançamentos dele apagados.') : 'Acerto apagado.'; C.mudou(); };
        if (!n) { root.Pergunta.confirmar('Apagar este acerto?', quem, 'Apagar', 'Voltar', true).then((sim) => fim(sim ? 'so' : '')); return true; }
        root.Pergunta.escolher({ titulo: 'Apagar este acerto?', fechar: '',
          texto: quem + '\n' + (n === 1 ? '1 lançamento foi criado' : n + ' lançamentos foram criados') + ' por ele (reembolso, valor a mais ou perdão) e ' + (n === 1 ? 'continua' : 'continuam') + ' nos gastos se você apagar só o acerto.',
          botoes: [{ v: '', t: 'Voltar' }, { v: 'so', t: 'Apagar só o acerto' }, { v: 'tudo', t: 'Apagar acerto e lançamentos', tipo: 'pri perigo-pri' }] }).then(fim);
        return true;
      }
      if (a === 'perdoar') {
        const fl = 'R$ ' + nf.format(A.falta(ac));
        const tit = ac.tipo === 'Me devem' ? 'Perdoar ' + fl + ' de ' + ac.pessoa + '?' : ac.pessoa + ' disse que você não precisa pagar ' + fl + '?';
        const txt = ac.tipo === 'Me devem' ? 'Fica como perda (o gasto já está lançado) e marcado como não pago no histórico dela.' : 'O valor volta como lançamento negativo hoje (o dinheiro não saiu da sua conta).';
        root.Pergunta.confirmar(tit, txt, ac.tipo === 'Me devem' ? 'Perdoar' : 'Sim, não preciso pagar', 'Voltar').then((sim) => {
          if (!sim) return;
          A.perdoar(D, ac, E.hoje); st.msg = ac.tipo === 'Me devem' ? fl + ' de ' + ac.pessoa + ' perdoado (anotado como não pago).' : ac.pessoa + ' perdoou ' + fl + '.'; C.mudou();
        });
        return true;
      }
      const val = !tudo && st.q[ac.id] ? ler(st.q[ac.id]) : A.falta(ac),   // v1.18 · "tudo" não usa o valor parcial que ficou digitado
         quando = dataOk(st.qd[ac.id]) ? st.qd[ac.id] : E.hoje;
      if (!(val > 0)) { st.msg = 'Digite quanto ' + (ac.tipo === 'Me devem' ? 'você recebeu' : 'você pagou') + '.'; C.render(); return true; }
      if (!root.Motor.dataValida(quando)) { st.msg = 'Confira a data: o ano tem quatro números, como 2026.'; C.render(); return true; }   // v1.21
      if (quando > E.hoje) { st.msg = 'A data não pode ser depois de hoje.'; C.render(); return true; }
      const fim = (m) => { delete st.q[ac.id]; delete st.qd[ac.id]; st.msg = m || (ac.tipo === 'Me devem' ? ac.pessoa + ' te pagou R$ ' + nf.format(val) + ': reembolso lançado.' : 'Você pagou R$ ' + nf.format(val) + ' para ' + ac.pessoa + '.'); C.mudou(); };
      const m = A.quitar(D, ac, val, quando, E.hoje, false);
      if (!m.startsWith('EXTRA:')) { fim(m); return true; }
      const ex = m.slice(6);
      root.Pergunta.confirmar(rs(+ex) + ' a mais do que faltava', ac.tipo === 'Me devem' ? 'A diferença entra no Extrato › Renda como reembolso.' : 'A diferença entra como gasto (PIX).', 'Lançar com a diferença', 'Voltar').then((sim) => {
        if (!sim) { st.msg = 'Cancelado.'; C.render(); return; }
        fim(A.quitar(D, ac, val, quando, E.hoje, true));
      });
      return true;
    }
    return false;
  }
  const api = { tela, acao, entrada, st };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaAcertos = api;
})(typeof window !== 'undefined' ? window : globalThis);
