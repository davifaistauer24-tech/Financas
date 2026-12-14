// Tela do Novo gasto (frm_NovoGasto): fica aberta depois de salvar, mantém data e forma. Sem design final.
// Contexto C do app.js: { E, $, esc, brl, mudou, classificar() }.
(function (root) {
  'use strict';
  const N = () => root.NovoGasto;

  function abrir(C) {
    const E = C.E, esc = C.esc, X = N(), T = X.T, d = C.$('#dlg');
    let H = X.preparar(E.dados);
    try { X.FORMAS.splice(0, X.FORMAS.length, ...root.Cartoes.formas(E.dados)); } catch (e) { /* mantém padrão */ }
    const st = { data: E.hoje, forma: X.FORMAS[0], prec: '', auto: false };
    const cxs = (E.dados.caixinhas || []).filter((c) => c.ativa && String(c.nome || '').trim()).map((c) => X.PREF_CX + String(c.nome).trim());
    const pessoas = [...new Set((E.dados.acertos || []).map((a) => String(a.pessoa || '').trim()).filter(Boolean))];
    d.innerHTML = `<form class="form ng" id="fmNovo" autocomplete="off" novalidate><h3>Novo gasto</h3>
      <div class="ng-alt">Recebeu salário ou outra renda? <button type="button" class="lnk" data-acao="novarenda">Lançar renda</button></div>
      <label>Tipo<select name="tipo">${Object.values(T).concat(cxs).map((t) => `<option>${esc(t)}</option>`).join('')}</select></label>
      <label>Descrição<input name="desc" enterkeyhint="next"></label>
      <div class="ng-sug" id="ngSug" hidden></div><div class="ng-info" id="ngGrupo"></div>
      <div id="ngReemb" hidden><div class="ng-cap">De qual compra?</div><div class="ng-rlist" id="ngRList"></div></div>
      <div class="lado"><label>Valor (R$)<input name="valor" inputmode="decimal"></label>
        <label id="ngParcL" hidden>Parcelas<select name="parcelas">${Array.from({ length: 47 }, (_, i) => `<option value="${i + 2}">${i + 2}x</option>`).join('')}</select></label></div>
      ${cxs.length ? `<div id="ngCxB"><div class="ng-cap">Pago com caixinha?</div><div class="seg-dir ng-cx"><button type="button" data-cxsel="">Não</button>${cxs.map((t) => `<button type="button" data-cxsel="${esc(t)}">${esc(t.slice(X.PREF_CX.length))}</button>`).join('')}</div></div>` : ''}
      <div id="ngCxL" hidden><label>Quanto saiu da caixinha<input name="saiuCx" inputmode="decimal"></label><div class="seg ng-cxq"><button type="button" class="btn peq" data-cxtudo>Tudo</button></div><div class="ng-info" id="ngCxInfo"></div></div>
      <label id="ngRestoL" class="ng-check" hidden><input type="checkbox" name="restoDevolvem">O resto é de alguém que vai devolver (ou já devolveu)</label>
      <div id="ngAcerto" hidden><div class="lado"><label><span id="ngQuemT">Quem te deve</span><input name="quem" list="ngPessoas"></label><label><span id="ngParteT">Parte dela</span><input name="parte" inputmode="decimal"></label></div>
        <label id="ngPagouL">Já te pagou em (vazio = ainda não)<input name="pagouEm" type="date"></label></div>
      <datalist id="ngPessoas">${pessoas.map((p) => `<option value="${esc(p)}">`).join('')}</datalist>
      <div><div class="ng-cap">Data</div><div class="ng-data"><button type="button" class="btn" data-dia="-1">−1</button><input name="data" type="date" value="${st.data}"><button type="button" class="btn" data-dia="1">+1</button><button type="button" class="btn" data-dia="0">Hoje</button></div></div>
      <div id="ngPrecB"><div class="ng-cap">Precisava?</div><div class="seg">${[['Sim', 'Sim'], ['Não', 'Não'], ['Inv', 'Investimento']].map(([v, t]) => `<button type="button" class="btn" data-prec="${v}">${t}</button>`).join('')}</div><div class="ng-info" id="ngDica"></div></div>
      <div id="ngFormaB"><div class="ng-cap">Forma de pagamento</div><div class="seg">${X.FORMAS.map((f) => `<button type="button" class="btn" data-forma="${f}">${f}</button>`).join('')}</div></div>
      <label>Observações<input name="obs"></label>
      <div class="ng-status" id="ngStatus" role="status"></div>
      <div class="botoes"><button type="button" class="btn" id="ngFechar">Fechar</button><button class="btn pri">Salvar</button></div></form>`;
    const f = C.$('#fmNovo', d), q = (s) => C.$(s, d), el = (n) => f.elements[n];
    const status = (txt, classe) => { const s = q('#ngStatus'); s.textContent = txt; s.className = 'ng-status ' + (classe || ''); };

    function pintar() {
      const inv = st.prec === 'Inv';
      d.querySelectorAll('[data-prec]').forEach((b) => b.classList.toggle('pri', b.dataset.prec === st.prec));
      d.querySelectorAll('[data-forma]').forEach((b) => { b.classList.toggle('pri', !inv && b.dataset.forma === st.forma); b.disabled = inv || el('tipo').value === T.DEVO; });
      d.querySelectorAll('[data-cxsel]').forEach((b) => { const t = el('tipo').value; b.classList.toggle('on', b.dataset.cxsel === '' ? !t.startsWith(X.PREF_CX) : b.dataset.cxsel === t); });
    }
    function campos() {
      const t = el('tipo').value, cx = t.startsWith(X.PREF_CX), v = X.lerValor(el('valor').value), s = el('saiuCx').value.trim();
      const sobra = cx && s !== '' && v - X.lerValor(s) >= 0.01;
      const acerto = t === T.DIVIDIDO || t === T.DEVO || (sobra && el('restoDevolvem').checked);
      q('#ngParcL').hidden = t !== T.PARC;
      q('#ngCxL').hidden = !cx; q('#ngRestoL').hidden = !sobra; q('#ngAcerto').hidden = !acerto;
      q('#ngPrecB').hidden = t === T.GANHO; q('#ngFormaB').hidden = t === T.GANHO;
      q('#ngPagouL').hidden = t === T.DEVO;
      q('#ngQuemT').textContent = t === T.DEVO ? 'Quem pagou' : 'Quem te deve';
      q('#ngParteT').textContent = t === T.DEVO ? 'Sua parte' : 'Parte dela';
      const rs = (x) => 'R$ ' + x.toFixed(2).replace('.', ',');
      if (cx) {                                     // v0.36: deixa claro quanto sai da caixinha e quanto é compra normal
        const vc = s === '' ? v : X.lerValor(s), nm = t.slice(X.PREF_CX.length);
        el('saiuCx').placeholder = v > 0 ? 'tudo: ' + v.toFixed(2).replace('.', ',') : 'tudo';
        q('#ngCxInfo').textContent = !(v > 0) ? 'Digite o valor da compra.' : !(vc > 0 && vc <= v + 0.004) ? 'Digite entre 0,01 e ' + v.toFixed(2).replace('.', ',') + '.'
          : 'Sai ' + rs(Math.min(vc, v)) + ' da caixinha ' + nm + (v - vc >= 0.01 ? ' · ' + rs(v - vc) + ' é compra normal' : ' · paga inteira pela caixinha');
      }
      const sug = cx ? v - X.lerValor(s) : t === T.DIVIDIDO ? v / 2 : v;
      el('parte').placeholder = isFinite(sug) && sug > 0 ? sug.toFixed(2).replace('.', ',') : '';
    }
    // v0.45 · Reembolso: escolher a compra numa lista, em vez de redigitar a descrição igual
    let reembSel = null;
    function compras() {
      if (el('tipo').value !== T.REEMB) { q('#ngReemb').hidden = true; return; }
      const de = new Date(Date.parse(E.hoje) - 120 * 86400000).toISOString().slice(0, 10), t = el('desc').value.trim().toLowerCase();
      const l = (E.dados.gastos || []).map((g, i) => ({ g, i })).filter(({ g }) => +g.valor > 0 && g.data >= de && g.data <= E.hoje && !/reembolso/i.test(g.obs || '') && (!t || String(g.desc || '').toLowerCase().includes(t)))
        .sort((a, b) => (b.g.data || '').localeCompare(a.g.data || '') || b.i - a.i).slice(0, 6);
      const rs = (x) => 'R$ ' + (+x).toFixed(2).replace('.', ',');
      q('#ngRList').innerHTML = l.length ? l.map(({ g, i }) => `<button type="button" class="${reembSel === i ? 'on' : ''}" data-reemb="${i}"><span>${esc(g.desc)}</span><small>${rs(g.valor)} · ${g.data.slice(8, 10)}/${g.data.slice(5, 7)}</small></button>`).join('')
        : '<div class="ng-info">Nenhuma compra parecida nos últimos 4 meses. Digite a descrição igual à da compra.</div>';
      q('#ngReemb').hidden = false;
    }
    function escolherCompra(i) {
      const g = E.dados.gastos[i]; if (!g) return;
      reembSel = i; el('desc').value = g.desc; fecharSugestoes();
      const pv = String(g.precisava || '').trim().toLowerCase();
      if (pv.startsWith('s')) { st.prec = 'Sim'; st.auto = false; } else if (pv.startsWith('n')) { st.prec = 'Não'; st.auto = false; }
      grupo(); pintar(); compras();
      status('Reembolso de "' + g.desc + '" (R$ ' + (+g.valor).toFixed(2).replace('.', ',') + ' em ' + g.data.slice(8, 10) + '/' + g.data.slice(5, 7) + '). Digite quanto voltou.', 'suave');
      el('valor').focus();
    }
    function tipoMudou() {
      const t = el('tipo').value;
      if (t === T.PARC && !st.forma.startsWith('Cartão')) st.forma = X.FORMAS[0];
      if (t === T.REEMB && st.forma.startsWith('Cartão')) st.forma = 'PIX';
      if (t === T.DEVO) st.forma = 'PIX';
      reembSel = null; compras();
      status(t === T.REEMB ? 'Reembolso: toque na compra abaixo e digite quanto voltou. PIX = alguém te pagou · Cartão = estorno.'
        : t.startsWith(X.PREF_CX) ? 'Da caixinha: grava a compra + o resgate. Não pesa no orçamento do mês.'
        : t === T.DIVIDIDO ? 'Dividido: digite o valor CHEIO da compra (o que voltar é lucro).'
        : t === T.DEVO ? 'Alguém pagou por você: digite a SUA parte. Fica "a pagar" em Acertos.'
        : t === T.GANHO ? 'Entrada: dinheiro que alguém te deu. Não é renda nem gasto: soma só no dinheiro livre do mês.' : '');
      campos(); pintar();
    }
    function grupo() {
      const t = el('desc').value.trim(), g = t.length < 2 ? null : X.grupoDe(H, t, el('obs').value);
      q('#ngGrupo').textContent = g === null ? '' : !g || g === 'Sem grupo' ? 'sem grupo ainda' : 'grupo: ' + g;
    }
    // sugestão automática do Precisava?: só enquanto você não clicou
    function sugerir() {
      if (st.prec && !st.auto) { q('#ngDica').textContent = ''; return; }
      const s = X.sugerirPrecisava(H, el('desc').value, el('obs').value, E.hoje);
      st.prec = s ? s.r : ''; st.auto = !!s;
      q('#ngDica').textContent = s ? s.dica : '';
      pintar();
    }
    let lista = [], idx = 0;
    const marcar = () => q('#ngSug').querySelectorAll('button').forEach((b, k) => b.classList.toggle('on', k === idx));
    function mostrarSugestoes() {
      const t = el('desc').value;
      lista = X.sugestoes(H, t);
      if (lista.length === 1 && lista[0].toLowerCase() === t.trim().toLowerCase()) lista = [];
      q('#ngSug').innerHTML = lista.map((x, i) => `<button type="button" data-sug="${i}">${esc(x)}</button>`).join('');
      q('#ngSug').hidden = !lista.length; idx = 0; marcar();
    }
    function fecharSugestoes() { lista = []; q('#ngSug').hidden = true; }
    function aplicar(desc) {
      el('desc').value = desc;
      const h = H.hist.get(desc.toLowerCase()), t = el('tipo').value;
      if (h && X.FORMAS.includes(h.forma) && t !== T.DEVO && (t !== T.PARC || h.forma.startsWith('Cartão'))) st.forma = h.forma;
      fecharSugestoes(); grupo(); sugerir(); pintar(); anteriores(); campos();
      el('valor').focus();
    }
    function anteriores() {
      const a = X.valoresAnteriores(H, el('desc').value);
      if (!a) return;
      if (a.repetido !== null && !(X.lerValor(el('valor').value) > 0)) el('valor').value = a.repetido.toFixed(2).replace('.', ',');
      status(a.texto, 'suave');
    }

    el('desc').addEventListener('input', () => { grupo(); sugerir(); if (el('tipo').value === T.REEMB) { reembSel = null; compras(); } else mostrarSugestoes(); });
    el('desc').addEventListener('keydown', (ev) => {
      if ((ev.key === 'ArrowDown' || ev.key === 'ArrowUp') && lista.length) { ev.preventDefault(); idx = (idx + (ev.key === 'ArrowDown' ? 1 : lista.length - 1)) % lista.length; marcar(); }
      else if (ev.key === 'Enter') { ev.preventDefault(); if (lista.length) aplicar(lista[idx] || lista[0]); else el('valor').focus(); }
      else if (ev.key === 'Escape' && lista.length) { ev.preventDefault(); fecharSugestoes(); }
    });
    el('desc').addEventListener('blur', () => setTimeout(fecharSugestoes, 200));
    el('valor').addEventListener('focus', () => { fecharSugestoes(); if (H.hist.has(el('desc').value.trim().toLowerCase())) anteriores(); });
    el('valor').addEventListener('input', campos);
    el('saiuCx').addEventListener('input', campos);
    el('restoDevolvem').addEventListener('change', campos);
    el('tipo').addEventListener('change', tipoMudou);
    el('obs').addEventListener('input', () => { grupo(); sugerir(); });
    f.addEventListener('keydown', (ev) => {
      if (!ev.altKey) return;
      const v = ev.code === 'KeyS' ? 'Sim' : ev.code === 'KeyN' ? 'Não' : '';
      if (v) { ev.preventDefault(); st.prec = v; st.auto = false; q('#ngDica').textContent = ''; pintar(); }
    });
    // o toque na sugestão não pode tirar o foco antes do clique
    q('#ngSug').addEventListener('pointerdown', (ev) => ev.preventDefault());
    f.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      if (b.dataset.sug !== undefined) aplicar(lista[+b.dataset.sug]);
      else if (b.dataset.reemb !== undefined) escolherCompra(+b.dataset.reemb);
      else if (b.dataset.prec) { st.prec = b.dataset.prec; st.auto = false; q('#ngDica').textContent = ''; pintar(); }
      else if (b.dataset.forma) { st.forma = b.dataset.forma; pintar(); }
      else if (b.dataset.cxsel !== undefined) { const t = el('tipo').value; if (b.dataset.cxsel) el('tipo').value = b.dataset.cxsel; else if (t.startsWith(X.PREF_CX)) el('tipo').value = T.VISTA; el('saiuCx').value = ''; tipoMudou(); }
      else if (b.dataset.cxtudo !== undefined) { el('saiuCx').value = ''; campos(); }
      else if (b.dataset.dia !== undefined) {
        const n = +b.dataset.dia, atual = el('data').value || E.hoje;
        el('data').value = n === 0 ? E.hoje : new Date(Date.parse(atual) + n * 86400000).toISOString().slice(0, 10);
      } else if (b.id === 'ngFechar') d.close();
    });
    f.addEventListener('submit', (ev) => {
      ev.preventDefault();
      fecharSugestoes();
      const dd = {};
      ['tipo', 'data', 'desc', 'valor', 'parcelas', 'obs', 'quem', 'parte', 'pagouEm', 'saiuCx'].forEach((n) => { dd[n] = el(n).value; });
      dd.restoDevolvem = el('restoDevolvem').checked; dd.prec = st.prec; dd.forma = st.forma;
      gravarPerguntando(dd).then((r) => { if (r) depois(r); });
    });
    // v0.45 · as perguntas do gravar (valor negativo, assinatura repetida, é o planejado?) saem em janela própria.
    // gravar é síncrono: roda numa cópia para descobrir a pergunta, pergunta, e repete; só grava de verdade com todas respondidas.
    async function gravarPerguntando(dd) {
      const resp = new Map(), PARA = {};
      for (let k = 0; k < 6; k++) {
        let falta = null;
        try { X.gravar(JSON.parse(JSON.stringify(E.dados)), dd, E.hoje, { confirmar: (m) => { if (resp.has(m)) return resp.get(m); falta = m; throw PARA; } }); }
        catch (e) { if (e !== PARA) throw e; }
        if (falta === null) return X.gravar(E.dados, dd, E.hoje, { confirmar: (m) => !!resp.get(m) });
        resp.set(falta, await perguntar(falta));
      }
      status('Não consegui gravar: perguntas demais.', 'ruim'); return null;
    }
    function perguntar(m) {
      const [tit, ...resto] = m.split('\n\n'), txt = resto.join('\n\n');
      const bt = /^Valor negativo/.test(m) ? [{ v: false, t: 'Voltar' }, { v: true, t: 'Gravar negativo', tipo: 'pri' }]
        : /^A assinatura/.test(m) ? [{ v: false, t: 'Voltar' }, { v: true, t: 'Lançar mesmo assim', tipo: 'pri' }]
        : /planejado/.test(m) ? [{ v: false, t: 'Não, é outro gasto' }, { v: true, t: 'Sim, é o planejado', tipo: 'pri' }]
        : [{ v: false, t: 'Não' }, { v: true, t: 'Sim', tipo: 'pri' }];
      const txt2 = /planejado/.test(m) ? 'Se for, a provisão sai e o gasto conta como realizado.' : txt;
      return root.Pergunta.escolher({ titulo: tit, texto: txt2, botoes: bt, fechar: false }).then((v) => !!v);
    }
    function depois(r) {
      if (r.erro) { status(r.erro, 'ruim'); if (r.campo) el(r.campo).focus(); return; }
      if (r.cancelado) { status('Cancelado: nada foi gravado.', 'suave'); return; }
      C.mudou();
      // limpa para o próximo; data e forma ficam
      ['desc', 'valor', 'obs', 'quem', 'parte', 'pagouEm', 'saiuCx'].forEach((n) => { el(n).value = ''; });
      el('restoDevolvem').checked = false; el('tipo').selectedIndex = 0; reembSel = null;
      st.prec = ''; st.auto = false; H = X.preparar(E.dados);
      campos(); pintar(); grupo(); q('#ngDica').textContent = '';
      status('✓ Salvo: ' + r.resumo, 'bom');
      if (r.semGrupo) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'btn peq'; b.textContent = 'Sem grupo ainda: classificar';
        b.onclick = () => { d.close(); C.classificar(); };
        q('#ngStatus').append(' ', b);
      }
      el('desc').focus();
    }

    tipoMudou();
    const u = X.ultimoLancamento(E.dados, E.hoje);
    if (u) status('Último lançamento: ' + u, 'suave');
    d.showModal();
    el('desc').focus();
  }

  root.TelaNovoGasto = { abrir };
})(typeof window !== 'undefined' ? window : globalThis);
