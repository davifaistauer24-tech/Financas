// Renda e entradas num lugar só (itens 35 e 41 da revisão): o tipo de cada entrada e a gravação do formulário "Lançar renda".
// Salário, 13º e Extra ficam em dados.renda (contam como renda, com o % de investir); Reembolso e Outra entrada continuam em
// dados.ganhos (somam só no dinheiro livre do mês). O campo "tipo" é opcional: sem ele, o tipo sai da descrição, como antes.
(function (root) {
  'use strict';
  const TIPOS = ['Salário', '13º', 'Extra', 'Reembolso', 'Outra entrada'];
  const NA_RENDA = ['Salário', '13º', 'Extra'];
  const DESC_TIPO = { 'Salário': 'Salário', '13º': '13º salário' };   // descrição que o formulário já traz
  const vaiParaRenda = (t) => NA_RENDA.includes(t);
  const r2 = (x) => Math.round(x * 100) / 100;
  // v1.18 · a mesma leitura do resto do app: "5.500" é cinco mil e quinhentos (aqui virava R$ 5,50)
  const Mt = () => (typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Motor);
  const lerValor = (s) => (typeof s === 'number' ? s : Mt().lerValor(s));
  const tipoDaRenda = (r) => Mt().tipoDaRenda(r);   // v1.20 · a mesma regra das contas (engine.js)
  // ---------- v1.20 · % para investir de cada tipo ----------
  const normPct = (p) => (+p > 1 ? +p / 100 : +p), temPct = (p) => p !== null && p !== undefined && p !== '' && isFinite(+p);
  // o % que vale para uma renda sem % próprio, em cada tipo, no mês
  function padroes(res, mes) { const o = {}; NA_RENDA.forEach((t) => { o[t] = res && res.renda ? res.renda.pctDoTipo(t, mes) : Mt().PCT_PADRAO[t]; }); return o; }
  // rendas de um tipo, do mês em diante, com % próprio diferente do novo
  const comPctProprio = (dados, tipo, desde, pct) => (dados.renda || []).filter((r) => String(r.data || '').slice(0, 7) >= desde && tipoDaRenda(r) === tipo && temPct(r.pctInvestir) && Math.abs(normPct(r.pctInvestir) - pct) > 1e-6);
  // grava o % do tipo a partir do mês. O que estava gravado para meses depois sai: o novo vale daí em diante.
  // junto = as rendas com % próprio desse mês em diante passam a seguir o do tipo
  function definirPct(dados, tipo, desde, pct, junto) {
    if (!NA_RENDA.includes(tipo) || !/^\d{4}-\d{2}$/.test(desde || '') || !(pct >= 0 && pct <= 1)) return false;
    const R = dados.rendaPct = dados.rendaPct || {}, L = R[tipo] = R[tipo] || {};
    Object.keys(L).forEach((k) => { if (k > desde) delete L[k]; });
    L[desde] = Math.round(pct * 1e6) / 1e6;
    if (junto) comPctProprio(dados, tipo, desde, pct).forEach((r) => { r.pctInvestir = null; });
    return true;
  }
  function tipoDaEntrada(g) {
    if (g && (g.tipo === 'Reembolso' || g.tipo === 'Outra entrada')) return g.tipo;
    return /reembolso|devolvid|acerto|estorno/i.test(String((g && g.desc) || '')) ? 'Reembolso' : 'Outra entrada';
  }
  // rótulo curto do Extrato › Renda (o salário fica sem rótulo)
  function rotulo(item, ehGanho) {
    if (!ehGanho) { const t = tipoDaRenda(item); return t === 'Salário' ? '' : t === '13º' && !/13|d[eé]cimo/i.test(String(item.desc || '')) ? '13º' : 'extra'; }
    const t = tipoDaEntrada(item);
    if (t === 'Reembolso') return 'reembolso';
    return /rendimento/i.test(String(item.desc || '')) ? 'rendimento' : 'entrada';
  }
  // f = { tipo, desc, valor, data, pct, obs } (texto do formulário). Grava em dados.renda ou dados.ganhos.
  // i = índice ao editar (na lista do tipo); devolve { ok, lista, item } ou { erro, campo }.
  function gravar(dados, f, hoje, i) {
    const tipo = TIPOS.includes(f.tipo) ? f.tipo : 'Salário', naRenda = vaiParaRenda(tipo);
    const desc = String(f.desc || '').trim() || DESC_TIPO[tipo] || '';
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
  const api = { TIPOS, NA_RENDA, DESC_TIPO, padroes, comPctProprio, definirPct, vaiParaRenda, tipoDaRenda, tipoDaEntrada, rotulo, gravar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Rendas = api;
})(typeof window !== 'undefined' ? window : globalThis);
