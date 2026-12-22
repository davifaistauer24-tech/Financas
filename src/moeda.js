// Campo de valor em reais: já abre em "R$ 0,00" e só se digitam números (os centavos entram pela direita, como no banco e na planilha). Liga sozinho nos campos de valor (rótulo "(R$…)", ids de saldo de cartão) que não aceitam vazio; os que têm "vazio = …" ficam como texto livre. O valor continua sendo lido por Motor.lerValor ("R$ 1.234,56" e "-R$ 5,00" funcionam). Atribuir .value pelo código também formata.
(function (root) {
  'use strict';
  const nf = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const IDS = ['ctConta', 'ctApp', 'ctSaiu'];
  // v0.47 · campos de dinheiro que aceitam vazio (vazio quer dizer algo, como "tudo"): mesma máscara, mas o vazio continua vazio
  const NOMES_VAZIO = ['saiuCx', 'parte', 'cxValor', 'vc'];
  const ACIN_VAZIO = /(^|\.)valor$|^q\./;                          // valores de Acertos (data-acin)
  // campos que podem ser negativos: ganham um botão ± (o teclado numérico do celular não tem o sinal de menos)
  const IDS_NEG = ['ctConta', 'ctApp'];
  const vazioOk = (el) => el.dataset.moeda === 'vazio' || NOMES_VAZIO.includes(el.name) || ACIN_VAZIO.test(el.dataset.acin || '');
  const negOk = (el) => el.dataset.moedaNeg === 'sim' || IDS_NEG.includes(el.id) || (el.name === 'valor' && !!el.closest('#fmGasto'));
  const formatar = (v) => { v = Math.round((+v || 0) * 100) / 100; return (v < 0 ? '-R$ ' : 'R$ ') + nf.format(Math.abs(v)); };
  const ler = (s) => { const n = root.Motor ? root.Motor.lerValor(s) : NaN; return isFinite(n) ? n : null; };
  const nativo = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');

  function ehMoeda(el) {
    if (!el || el.tagName !== 'INPUT' || el.dataset.moeda === 'nao' || el.getAttribute('inputmode') !== 'decimal') return false;
    if (el.dataset.moeda === 'sim' || IDS.includes(el.id) || vazioOk(el)) return true;
    if (/vazio/i.test(el.placeholder || '')) return false;
    const rot = el.closest('label'), t = rot ? rot.textContent : '';
    return /\(R\$/.test(t) && !/vazio/i.test(t);
  }
  const doTexto = (s, vz) => {
    const t = String(s === undefined || s === null ? '' : s);
    if (t.trim() === '') return vz ? '' : formatar(0);
    const n = ler(t); return n === null ? t : formatar(n);
  };
  function aplicar(el, texto) {
    nativo.set.call(el, texto);
    if (el.required || el.dataset.moedaReq) { const n = ler(texto); el.setCustomValidity(n === null || (Math.abs(n) < 0.005 && el.dataset.moedaZero !== 'sim') ? 'Informe o valor' : ''); }
  }
  function ligarUm(el) {
    if (el._moeda || !ehMoeda(el)) return;
    el._moeda = true; el.setAttribute('inputmode', 'numeric'); el.setAttribute('autocomplete', 'off');
    const vz = vazioOk(el);
    Object.defineProperty(el, 'value', { configurable: true, get() { return nativo.get.call(this); }, set(v) { aplicar(this, doTexto(v, vz)); } });
    aplicar(el, doTexto(nativo.get.call(el), vz));
    if (negOk(el) && !(el.parentElement && el.parentElement.classList.contains('moeda-par'))) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'moeda-sinal'; b.textContent = '±'; b.title = 'Trocar o sinal (positivo / negativo)'; b.setAttribute('aria-label', 'Trocar o sinal');
      b.addEventListener('pointerdown', (ev) => ev.preventDefault());           // não tira o foco do campo
      b.addEventListener('click', (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        const n = ler(el.value); if (n === null || Math.abs(n) < 0.005) { el.focus(); return; }
        aplicar(el, formatar(-n)); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
      });
      const par = document.createElement('span'); par.className = 'moeda-par';
      el.insertAdjacentElement('beforebegin', par); par.append(el, b);
    }
    el._vz = vz;
    // ao entrar por teclado o cursor vai para o fim; ao tocar/clicar fica onde o dedo caiu (dá para editar no meio)
    el.addEventListener('pointerdown', () => { el._toque = true; });
    el.addEventListener('focus', () => { if (el._toque) { el._toque = false; return; } setTimeout(() => { const n = el.value.length; try { el.setSelectionRange(n, n); } catch (e) { /* ok */ } }, 0); });
  }
  // v0.47 · formata na captura, no document: roda antes dos ouvintes do próprio formulário, que assim já leem 'R$ 12,34' e não os dígitos crus
  function aoDigitar(ev) {
    const el = ev.target; if (!el || el.tagName !== 'INPUT') return;
    if (!el._moeda) ligarUm(el);
    if (!el._moeda) return;
    const vz = el._vz;
    const bruto = nativo.get.call(el), neg = /[-−]/.test(bruto), cent = parseInt(bruto.replace(/\D/g, '') || '0', 10);
    if (vz && !cent) { aplicar(el, ''); return; }
    // o cursor fica no mesmo lugar em relação aos dígitos (conta quantos dígitos há depois dele)
    let ini = bruto.length; try { ini = el.selectionStart; } catch (e) { /* */ }
    const depois = (bruto.slice(ini).match(/\d/g) || []).length;
    aplicar(el, (neg && cent ? '-' : '') + 'R$ ' + nf.format(cent / 100));
    const t = el.value; let i = t.length, c = 0;
    while (i > 0 && c < depois) { if (/\d/.test(t[i - 1])) c++; i--; }
    try { el.setSelectionRange(i, i); } catch (e) { /* tipo sem seleção */ }
  }
  function ligar(raiz) {
    if (!raiz || !raiz.querySelectorAll) return;
    if (raiz.tagName === 'INPUT') ligarUm(raiz);
    raiz.querySelectorAll('input[inputmode=decimal]').forEach(ligarUm);
  }
  function iniciar() {
    ligar(document.body);
    document.addEventListener('input', aoDigitar, true);
    new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1) ligar(n); }))).observe(document.body, { childList: true, subtree: true });
  }
  const api = { formatar, ligar, iniciar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else { root.Moeda = api; if (typeof document !== 'undefined') { if (document.body) iniciar(); else document.addEventListener('DOMContentLoaded', iniciar); } }
})(typeof window !== 'undefined' ? window : globalThis);
