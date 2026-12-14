// Perguntas do app em janela própria (no lugar de confirm/prompt do navegador): cada botão diz o que faz, e nenhuma escolha que apaga dados fica atrás de um "OK" ou "Cancelar". Usa um <dialog> só dela, que abre por cima de outro diálogo aberto.
(function (root) {
  'use strict';
  const esc = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const txt = (s) => esc(s).replace(/\n/g, '<br>');
  function janela() {
    let d = document.getElementById('dlgPerg');
    if (!d) { d = document.createElement('dialog'); d.id = 'dlgPerg'; d.className = 'perg'; document.body.appendChild(d); }
    return d;
  }
  // Uma pergunta por vez: a que chega com outra aberta espera a vez (antes ela trocava a janela e a 1ª promessa nunca terminava,
  // o que travava a sincronização no "salvando…").
  let fila = Promise.resolve();
  function naFila(abrir) {
    const p = fila.then(() => new Promise((r) => setTimeout(r, 0))).then(abrir);   // o setTimeout deixa passar o "close" da anterior
    fila = p.then(() => {}, () => {});
    return p;
  }
  // escolher({ titulo, texto, botoes: [{ v, t, tipo: 'pri'|'perigo'|'' }], fechar }) → Promise com o v do botão (ou o "fechar" se fechar a janela sem escolher)
  function escolher(o) { return naFila(() => abrirEscolher(o)); }
  function abrirEscolher(o) {
    const d = janela();
    return new Promise((ok) => {
      let feito = false;
      const fim = (v) => { if (feito) return; feito = true; if (d.open) d.close(); ok(v); };
      d.innerHTML = `<form class="form perg-f" method="dialog"><h3>${esc(o.titulo || '')}</h3>${o.texto ? `<p class="perg-t">${txt(o.texto)}</p>` : ''}
        <div class="botoes perg-b">${(o.botoes || []).map((b, i) => `<button type="button" class="btn${b.tipo ? ' ' + b.tipo : ''}" data-i="${i}">${esc(b.t)}</button>`).join('')}</div></form>`;
      d.querySelectorAll('[data-i]').forEach((b) => { b.onclick = () => fim(o.botoes[+b.dataset.i].v); });
      d.onclose = () => { if (!d.open) fim(o.fechar); };
      d.oncancel = (ev) => { ev.preventDefault(); fim(o.fechar); };
      d.showModal();
      const pri = d.querySelector('.btn.pri') || d.querySelector('[data-i]'); if (pri) pri.focus();
    });
  }
  // confirmar(titulo, texto, rotuloSim, rotuloNao, perigo) → Promise<boolean>
  function confirmar(titulo, texto, sim, nao, perigo) {
    return escolher({ titulo, texto, fechar: false, botoes: [{ v: false, t: nao || 'Voltar' }, { v: true, t: sim || 'Confirmar', tipo: perigo ? 'pri perigo-pri' : 'pri' }] });
  }
  // texto({ titulo, rotulo, valor, inputmode, dica, ok, vazio }) → Promise<string|null> (null = desistiu)
  function texto(o) { return naFila(() => abrirTexto(o)); }
  function abrirTexto(o) {
    const d = janela();
    return new Promise((ok) => {
      let feito = false;
      const fim = (v) => { if (feito) return; feito = true; if (d.open) d.close(); ok(v); };
      d.innerHTML = `<form class="form perg-f"><h3>${esc(o.titulo || '')}</h3><label>${esc(o.rotulo || '')}<input name="v" autocomplete="off"${o.tipo ? ` type="${esc(o.tipo)}"` : ''}${o.inputmode ? ` inputmode="${esc(o.inputmode)}"` : ''}${o.moeda ? ' data-moeda="' + esc(o.moeda) + '"' : ''} value="${esc(o.valor)}"></label>${o.dica ? `<p class="det">${txt(o.dica)}</p>` : ''}
        <div class="botoes perg-b"><button type="button" class="btn" data-x>Voltar</button><button class="btn pri">${esc(o.ok || 'Salvar')}</button></div></form>`;
      const f = d.querySelector('form'), inp = f.elements.v;
      d.querySelector('[data-x]').onclick = () => fim(null);
      f.onsubmit = (ev) => { ev.preventDefault(); fim(inp.value); };
      d.onclose = () => { if (!d.open) fim(null); };
      d.oncancel = (ev) => { ev.preventDefault(); fim(null); };
      d.showModal(); inp.focus(); try { inp.select(); } catch (e) { /* */ }
    });
  }
  // aviso(titulo, texto) → Promise: no lugar do alert, um botão só ("Entendi")
  function aviso(titulo, texto) { return escolher({ titulo, texto, fechar: true, botoes: [{ v: true, t: 'Entendi', tipo: 'pri' }] }); }
  // erro(form, texto): mensagem no próprio formulário (o .ng-status do Novo gasto), antes dos botões; sem form, usa o do diálogo aberto.
  // Texto vazio apaga. Sem formulário nenhum, vira aviso. Devolve false, para "return Pergunta.erro(...)" manter o diálogo aberto.
  function erro(alvo, t) {
    const dlg = typeof document !== 'undefined' ? document.getElementById('dlg') : null;
    const f = alvo && alvo.tagName === 'FORM' ? alvo : (alvo && alvo.querySelector && alvo.querySelector('form')) || (dlg && dlg.open && dlg.querySelector('form'));
    if (!f) { if (t) aviso(t); return false; }
    let s = f.querySelector('.ng-status');
    if (!s) { s = document.createElement('div'); s.setAttribute('role', 'status'); const b = f.querySelector('.botoes'); if (b) b.parentNode.insertBefore(s, b); else f.appendChild(s); }
    s.textContent = t || ''; s.className = 'ng-status' + (t ? ' ruim' : '');
    return false;
  }
  const api = { escolher, confirmar, texto, aviso, erro };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Pergunta = api;
})(typeof window !== 'undefined' ? window : globalThis);
