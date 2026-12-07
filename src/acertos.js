// Acertos: quem me deve / eu devo (porte de ModuloAcertos). Lógica pura sobre dados.acertos, dados.gastos e dados.ganhos.
(function (root) {
  'use strict';
  const RECEBER = 'Me devem', PAGAR = 'Eu devo', ABERTO = 'Aberto', PAGO = 'Pago', PERDOADO = 'Perdoado';
  const r2 = (v) => Math.round((v + Number.EPSILON) * 100) / 100;
  const br = (iso) => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(2, 4) : '');
  const lista = (d) => (d.acertos = d.acertos || []);
  const falta = (a) => Math.max(0, r2((a.valor || 0) - (a.acertado || 0)));
  function aberto(d, tipo) { let v = 0, q = 0; lista(d).forEach((a) => { if (a.tipo === tipo && a.situacao === ABERTO && falta(a) > 0.004) { v += falta(a); q++; } }); return { valor: r2(v), qtd: q }; }
  function perdoadoTotal(d) { return r2(lista(d).filter((a) => a.tipo === RECEBER && a.situacao === PERDOADO).reduce((s, a) => s + falta(a), 0)); }
  function textoNaConta(d, aSairExtra) {
    const rec = aberto(d, RECEBER).valor, pag = aberto(d, PAGAR).valor + (aSairExtra || 0), p = [];
    if (pag >= 0.5) p.push('R$ ' + Math.round(pag) + ' a sair'); if (rec >= 0.5) p.push('R$ ' + Math.round(rec) + ' a receber');
    return p.length ? ' (' + p.join(' · ') + ')' : '';
  }
  function precisavaDoGasto(d, data, desc) {
    for (let i = d.gastos.length - 1; i >= 0; i--) { const g = d.gastos[i]; if (g.data === data && +g.valor > 0 && String(g.desc || '').trim().toLowerCase() === String(desc || '').trim().toLowerCase()) return String(g.precisava || '').trim(); }
    return '';
  }
  function pessoas(d) {
    const m = {};
    lista(d).forEach((a) => {
      const k = String(a.pessoa || '').trim() || '(sem nome)', p = m[k] = m[k] || { nome: k, qtdMeDevem: 0, emprestado: 0, recebido: 0, perdoado: 0, aberto: 0, deve: 0 };
      if (a.tipo === RECEBER) { p.qtdMeDevem++; p.emprestado += a.valor; p.recebido += a.acertado; if (a.situacao === PERDOADO) p.perdoado += falta(a); else if (a.situacao === ABERTO) p.aberto += falta(a); }
      else if (a.situacao === ABERTO) p.deve += falta(a);
    });
    return Object.values(m).sort((x, y) => (y.aberto + y.deve) - (x.aberto + x.deve));
  }
  function novo(d, tipo, data, desc, pessoa, valor, precisava, pagoEm, hoje) {
    valor = r2(+valor);
    if (!(valor > 0)) return 'Valor precisa ser maior que zero.';
    if (!String(pessoa || '').trim()) return 'Falta o nome da pessoa.';
    const id = lista(d).reduce((m, a) => Math.max(m, +a.id || 0), 0) + 1;
    const a = { id, tipo, data, desc: String(desc || '').trim(), pessoa: String(pessoa).trim(), valor, acertado: 0, situacao: ABERTO, quando: '', prec: precisava || precisavaDoGasto(d, data, desc), hist: 'registrado em ' + br(hoje) + ';' };
    d.acertos.push(a);
    if (tipo === RECEBER && pagoEm) return quitar(d, a, valor, pagoEm, hoje, true);
    return '';
  }
  // extraOk: o app confirma antes (valor a mais vira Outras entradas / gasto PIX)
  function quitar(d, a, valor, quando, hoje, extraOk) {
    const fl = falta(a); valor = r2(+valor);
    if (!(valor > 0)) return 'Valor precisa ser maior que zero.';
    let extra = 0;
    if (valor > fl + 0.004) { extra = r2(valor - fl); if (!extraOk) return 'EXTRA:' + extra; valor = fl; }
    if (a.tipo === RECEBER) {
      if (valor > 0.004) d.gastos.push({ data: quando, desc: a.desc, valor: -valor, precisava: a.prec, forma: 'PIX', obs: 'reembolso de ' + a.pessoa + ' (acerto ' + a.id + ')', idCartao: '' });
      if (extra > 0) (d.ganhos = d.ganhos || []).push({ data: quando, desc: 'A mais no acerto: ' + a.desc, valor: extra, obs: 'devolvido a mais por ' + a.pessoa + ' (acerto ' + a.id + ')' });
    } else if (extra > 0) d.gastos.push({ data: quando, desc: a.desc + ' (a mais no acerto)', valor: extra, precisava: a.prec, forma: 'PIX', obs: 'pago a mais para ' + a.pessoa + ' (acerto ' + a.id + ')', idCartao: '' });
    a.acertado = r2(a.acertado + valor);
    a.hist = (a.hist || '') + ' ' + br(quando) + (a.tipo === RECEBER ? ' recebido ' : ' pago ') + 'R$ ' + (valor + extra).toFixed(2).replace('.', ',') + (extra > 0 ? ' (R$ ' + extra.toFixed(2).replace('.', ',') + ' a mais)' : '') + ';';
    if (a.acertado >= a.valor - 0.004) { a.situacao = PAGO; a.quando = quando; }
    return '';
  }
  function perdoar(d, a, hoje) {
    const fl = falta(a);
    if (a.tipo === PAGAR && fl > 0.004) d.gastos.push({ data: hoje, desc: a.desc, valor: -fl, precisava: a.prec, forma: 'PIX', obs: 'perdoado por ' + a.pessoa + ' (acerto ' + a.id + ')', idCartao: '' });
    a.situacao = PERDOADO; a.quando = hoje;
    a.hist = (a.hist || '') + ' ' + br(hoje) + (a.tipo === RECEBER ? ' perdoado (não pagou) ' : ' ela perdoou ') + 'R$ ' + fl.toFixed(2).replace('.', ',') + ';';
  }
  function excluir(d, id) { d.acertos = lista(d).filter((a) => a.id !== id); }
  // lançamento de gasto ligado ao acerto (pessoa/Eu devo); "temGasto" = existe compra com mesma data/desc/valor
  function semGasto(d) { return lista(d).filter((a) => !d.gastos.some((g) => g.data === a.data && +g.valor > 0 && String(g.desc || '').trim().toLowerCase() === a.desc.toLowerCase())); }
  const api = { RECEBER, PAGAR, ABERTO, PAGO, PERDOADO, falta, aberto, perdoadoTotal, textoNaConta, pessoas, novo, quitar, perdoar, excluir, semGasto, precisavaDoGasto };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Acertos = api;
})(typeof window !== 'undefined' ? window : globalThis);
