// Renda e entradas num lugar só (itens 35 e 41 da revisão): o tipo de cada entrada e a gravação do formulário "Lançar renda".
// Salário e Extra continuam em dados.renda (contam como renda, com o % de investir); Reembolso e Outra entrada continuam em
// dados.ganhos (somam só no dinheiro livre do mês). O campo "tipo" é opcional: sem ele, o tipo sai da descrição, como antes.
(function (root) {
  'use strict';
  const TIPOS = ['Salário', 'Extra', 'Reembolso', 'Outra entrada'];
  const NA_RENDA = ['Salário', 'Extra'];
  const vaiParaRenda = (t) => NA_RENDA.includes(t);
  const r2 = (x) => Math.round(x * 100) / 100;
  // v1.18 · a mesma leitura do resto do app: "5.500" é cinco mil e quinhentos (aqui virava R$ 5,50)
  const Mt = () => (typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Motor);
  const lerValor = (s) => (typeof s === 'number' ? s : Mt().lerValor(s));
  function tipoDaRenda(r) {
    if (r && NA_RENDA.includes(r.tipo)) return r.tipo;
    return /^\s*sal[aá]rio/i.test(String((r && r.desc) || '')) ? 'Salário' : 'Extra';
  }
  function tipoDaEntrada(g) {
    if (g && (g.tipo === 'Reembolso' || g.tipo === 'Outra entrada')) return g.tipo;
    return /reembolso|devolvid|acerto|estorno/i.test(String((g && g.desc) || '')) ? 'Reembolso' : 'Outra entrada';
  }
  // rótulo curto do Extrato › Renda (o salário fica sem rótulo)
  function rotulo(item, ehGanho) {
    if (!ehGanho) return tipoDaRenda(item) === 'Salário' ? '' : 'extra';
    const t = tipoDaEntrada(item);
    if (t === 'Reembolso') return 'reembolso';
    return /rendimento/i.test(String(item.desc || '')) ? 'rendimento' : 'entrada';
  }
  // f = { tipo, desc, valor, data, pct, obs } (texto do formulário). Grava em dados.renda ou dados.ganhos.
  // i = índice ao editar (na lista do tipo); devolve { ok, lista, item } ou { erro, campo }.
  function gravar(dados, f, hoje, i) {
    const tipo = TIPOS.includes(f.tipo) ? f.tipo : 'Salário', naRenda = vaiParaRenda(tipo);
    const desc = String(f.desc || '').trim() || (tipo === 'Salário' ? 'Salário' : '');
    if (!desc) return { erro: 'Escreva a descrição.', campo: 'desc' };
    const valor = lerValor(f.valor);
    if (naRenda ? !isFinite(valor) : !(valor > 0)) return { erro: naRenda ? 'Valor inválido.' : 'Digite um valor maior que zero.', campo: 'valor' };
    if (f.data && !Mt().dataValida(f.data)) return { erro: 'Confira a data: o ano tem quatro números, como 2026.', campo: 'data' };
    const data = f.data || hoje;
    if (naRenda) {
      const p = String(f.pct === undefined || f.pct === null ? '' : f.pct).trim(), pv = p === '' ? null : lerValor(p) / 100;
      if (p !== '' && !(isFinite(pv) && pv >= 0 && pv <= 1)) return { erro: '% investir: de 0 a 100 (vazio = o de sempre).', campo: 'pct' };
      const L = dados.renda = dados.renda || [], antes = i === undefined || i === null ? null : L[i];
      const item = Object.assign({}, antes || {}, { data, desc, valor: r2(valor), situacao: data <= hoje ? 'Real' : (antes && antes.situacao) || 'Real',   // v1.18 · salvar uma renda prevista cujo dia já chegou confirma que ela entrou
         pctInvestir: p === '' ? null : pv, tipo });
      if (antes) L[i] = item; else L.push(item);
      L.sort((a, c) => (a.data || '').localeCompare(c.data || ''));
      return { ok: true, lista: 'renda', item };
    }
    const L = dados.ganhos = dados.ganhos || [], antes = i === undefined || i === null ? null : L[i];
    const item = Object.assign({}, antes || {}, { data, desc, valor: r2(valor), obs: String(f.obs || '').trim(), tipo });
    if (antes) L[i] = item; else L.push(item);
    return { ok: true, lista: 'ganhos', item };
  }
  const api = { TIPOS, vaiParaRenda, tipoDaRenda, tipoDaEntrada, rotulo, gravar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Rendas = api;
})(typeof window !== 'undefined' ? window : globalThis);
