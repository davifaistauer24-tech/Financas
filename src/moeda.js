// Campo de valor em reais: já abre em "R$ 0,00" e só se digitam números (os centavos entram pela direita, como no banco e na planilha). Liga sozinho nos campos de valor (rótulo "(R$…)", ids de saldo de cartão) que não aceitam vazio; os que têm "vazio = …" ficam como texto livre. O valor continua sendo lido por Motor.lerValor ("R$ 1.234,56" e "-R$ 5,00" funcionam). Atribuir .value pelo código também formata.
(function (root) {
  'use strict';
  const nf = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const IDS = ['ctConta', 'ctApp'];
  const formatar = (v) => { v = Math.round((+v || 0) * 100) / 100; return (v < 0 ? '-R$ ' : 'R$ ') + nf.format(Math.abs(v)); };
  const ler = (s) => { const n = root.Motor ? root.Motor.lerValor(s) : NaN; return isFinite(n) ? n : null; };
  const nativo = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');

  function ehMoeda(el) {
    if (!el || el.tagName !== 'INPUT' || el.dataset.moeda === 'nao' || el.getAttribute('inputmode') !== 'decimal') return false;
    if (el.dataset.moeda === 'sim' || IDS.includes(el.id)) return true;
    if (/vazio/i.test(el.placeholder || '')) return false;
    const rot = el.closest('label'), t = rot ? rot.textContent : '';
    return /\(R\$/.test(t) && !/vazio/i.test(t);
  }
  const doTexto = (s) => {
    const t = String(s === undefined || s === null ? '' : s);
    if (t.trim() === '') return formatar(0);
    const n = ler(t); return n === null ? t : formatar(n);
  };
  function aplicar(el, texto) {
    nativo.set.call(el, texto);
    if (el.required || el.dataset.moedaReq) { const n = ler(texto); el.setCustomValidity(n === null || Math.abs(n) < 0.005 ? 'Informe o valor' : ''); }
  }
  function ligarUm(el) {
    if (el._moeda || !ehMoeda(el)) return;
    el._moeda = true; el.setAttribute('inputmode', 'numeric'); el.setAttribute('autocomplete', 'off');
    Object.defineProperty(el, 'value', { configurable: true, get() { return nativo.get.call(this); }, set(v) { aplicar(this, doTexto(v)); } });
    aplicar(el, doTexto(nativo.get.call(el)));
    el.addEventListener('input', () => {
      const bruto = nativo.get.call(el), neg = /[-−]/.test(bruto), cent = parseInt(bruto.replace(/\D/g, '') || '0', 10);
      // o cursor fica no mesmo lugar em relação aos dígitos (conta quantos dígitos há depois dele)
      let ini = bruto.length; try { ini = el.selectionStart; } catch (e) { /* */ }
      const depois = (bruto.slice(ini).match(/\d/g) || []).length;
      aplicar(el, (neg && cent ? '-' : '') + 'R$ ' + nf.format(cent / 100));
      const t = el.value; let i = t.length, c = 0;
      while (i > 0 && c < depois) { if (/\d/.test(t[i - 1])) c++; i--; }
      try { el.setSelectionRange(i, i); } catch (e) { /* tipo sem seleção */ }
    });
    // ao entrar por teclado o cursor vai para o fim; ao tocar/clicar fica onde o dedo caiu (dá para editar no meio)
    el.addEventListener('pointerdown', () => { el._toque = true; });
    el.addEventListener('focus', () => { if (el._toque) { el._toque = false; return; } setTimeout(() => { const n = el.value.length; try { el.setSelectionRange(n, n); } catch (e) { /* ok */ } }, 0); });
  }
  function ligar(raiz) {
    if (!raiz || !raiz.querySelectorAll) return;
    if (raiz.tagName === 'INPUT') ligarUm(raiz);
    raiz.querySelectorAll('input[inputmode=decimal]').forEach(ligarUm);
  }
  function iniciar() {
    ligar(document.body);
    new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1) ligar(n); }))).observe(document.body, { childList: true, subtree: true });
  }
  const api = { formatar, ligar, iniciar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else { root.Moeda = api; if (typeof document !== 'undefined') { if (document.body) iniciar(); else document.addEventListener('DOMContentLoaded', iniciar); } }
})(typeof window !== 'undefined' ? window : globalThis);
