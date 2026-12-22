// Acertos: quem me deve / eu devo (porte de ModuloAcertos). Lógica pura sobre dados.acertos, dados.gastos e dados.ganhos.
(function (root) {
  'use strict';
  const RECEBER = 'Me devem', PAGAR = 'Eu devo', ABERTO = 'Aberto', PAGO = 'Pago', PERDOADO = 'Perdoado';
  const r2 = (v) => Math.round((v + Number.EPSILON) * 100) / 100;
  const br = (iso) => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(2, 4) : '');
  const Mt = () => (typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Motor);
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
    // v1.15 · o número novo passa também dos "(acerto N)" que ficaram nos lançamentos de um acerto apagado ("Apagar só o
    // acerto"): senão o acerto novo herda os lançamentos do antigo, e apagá-lo com os lançamentos apaga os do outro
    let id = lista(d).reduce((m, a) => Math.max(m, +a.id || 0), 0);
    (d.gastos || []).concat(d.ganhos || []).forEach((x) => { const m = /\(acerto (\d+)\)\s*$/.exec(String((x && x.obs) || '')); if (m) id = Math.max(id, +m[1]); });
    id++;
    const a = { id, tipo, data, desc: String(desc || '').trim(), pessoa: String(pessoa).trim(), valor, acertado: 0, situacao: ABERTO, quando: '', prec: precisava || precisavaDoGasto(d, data, desc), hist: 'registrado em ' + br(hoje) + ';' };
    d.acertos.push(a);
    if (tipo === RECEBER && pagoEm) return quitar(d, a, valor, pagoEm, hoje, true);
    return '';
  }
  // extraOk: o app confirma antes (valor a mais vira Outras entradas / gasto PIX)
  // gasto novo entra na ordem de data (depois dos do mesmo dia), como os lançados pela tela
  function inserirGasto(d, g) {
    let i = d.gastos.length; while (i > 0 && String(d.gastos[i - 1].data || '') > String(g.data || '')) i--;
    d.gastos.splice(i, 0, g);
  }
  function quitar(d, a, valor, quando, hoje, extraOk) {
    const fl = falta(a); valor = r2(+valor);
    if (!(valor > 0)) return 'Valor precisa ser maior que zero.';
    let extra = 0;
    if (valor > fl + 0.004) { extra = r2(valor - fl); if (!extraOk) return 'EXTRA:' + extra; valor = fl; }
    if (a.tipo === RECEBER) {
      if (valor > 0.004) inserirGasto(d, { data: quando, desc: a.desc, valor: -valor, precisava: a.prec, forma: 'PIX', obs: 'reembolso de ' + a.pessoa + ' (acerto ' + a.id + ')', idCartao: '' });
      if (extra > 0) (d.ganhos = d.ganhos || []).push({ data: quando, desc: 'A mais no acerto: ' + a.desc, tipo: 'Reembolso', valor: extra, obs: 'devolvido a mais por ' + a.pessoa + ' (acerto ' + a.id + ')' });
    } else if (extra > 0) inserirGasto(d, { data: quando, desc: a.desc + ' (a mais no acerto)', valor: extra, precisava: a.prec, forma: 'PIX', obs: 'pago a mais para ' + a.pessoa + ' (acerto ' + a.id + ')', idCartao: '' });
    a.acertado = r2(a.acertado + valor);
    a.hist = (a.hist || '') + ' ' + br(quando) + (a.tipo === RECEBER ? ' recebido ' : ' pago ') + 'R$ ' + (valor + extra).toFixed(2).replace('.', ',') + (extra > 0 ? ' (R$ ' + extra.toFixed(2).replace('.', ',') + ' a mais)' : '') + ';';
    if (a.acertado >= a.valor - 0.004) { a.situacao = PAGO; a.quando = quando; }
    return '';
  }
  function perdoar(d, a, hoje) {
    const fl = falta(a);
    if (a.tipo === PAGAR && fl > 0.004) inserirGasto(d, { data: hoje, desc: a.desc, valor: -fl, precisava: a.prec, forma: 'PIX', obs: 'perdoado por ' + a.pessoa + ' (acerto ' + a.id + ')', idCartao: '' });
    a.situacao = PERDOADO; a.quando = hoje;
    a.hist = (a.hist || '') + ' ' + br(hoje) + (a.tipo === RECEBER ? ' perdoado (não pagou) ' : ' ela perdoou ') + 'R$ ' + fl.toFixed(2).replace('.', ',') + ';';
  }
  // AcEditar: muda o registro (não o gasto); valor não fica abaixo do já acertado; tipo só muda sem pagamento
  function editar(d, id, x, hoje) {
    const a = lista(d).find((y) => y.id === id); if (!a) return 'Registro não encontrado (foi apagado?).';
    const desc = String(x.desc || '').trim(), pessoa = String(x.pessoa || '').trim(), valor = r2(+x.valor), tipo = x.tipo || a.tipo;
    if (!(valor > 0)) return 'Valor precisa ser maior que zero.';
    if (!pessoa) return 'Falta o nome da pessoa.';
    if (!desc) return 'Falta a descrição.';
    if (!Mt().dataValida(x.data)) return 'Confira a data: o ano tem quatro números, como 2026.';   // v1.21 · 0026 passava
    if (valor < (a.acertado || 0) - 0.004) return 'Já foram acertados R$ ' + (a.acertado || 0).toFixed(2).replace('.', ',') + ': o valor não pode ser menor.';
    if (tipo !== a.tipo && (a.acertado || 0) > 0.004) return 'Já tem pagamento registrado: o tipo (Me devem / Eu devo) não pode mudar.';
    const m = [], f = (v) => 'R$ ' + v.toFixed(2).replace('.', ',');
    if (tipo !== a.tipo) m.push('tipo ' + a.tipo + ' > ' + tipo);
    if (x.data !== a.data) m.push('data ' + br(a.data) + ' > ' + br(x.data));
    if (desc !== a.desc) m.push('descrição ' + a.desc + ' > ' + desc);
    if (pessoa !== a.pessoa) m.push('pessoa ' + a.pessoa + ' > ' + pessoa);
    if (Math.abs(valor - a.valor) > 0.004) m.push('valor ' + f(a.valor) + ' > ' + f(valor));
    if (!m.length) return '';
    let sit = a.situacao;
    if (sit === ABERTO && a.acertado > 0.004 && a.acertado >= valor - 0.004) sit = PAGO;
    else if (sit === PAGO && valor > a.acertado + 0.004) sit = ABERTO;
    const mudouChave = x.data !== a.data || desc !== a.desc;
    Object.assign(a, { tipo, data: x.data, desc, pessoa, valor });
    if (sit !== a.situacao) { a.situacao = sit; if (sit === PAGO && !a.quando) a.quando = hoje; if (sit === ABERTO) a.quando = ''; m.push('agora ' + sit); }
    if (!String(a.prec || '').trim() && mudouChave) a.prec = precisavaDoGasto(d, a.data, a.desc);
    a.hist = (a.hist || '') + ' ' + br(hoje) + ' editado: ' + m.join(', ') + ';';
    return '';
  }
  // lançamentos criados pelo quitar/perdoar deste acerto (obs termina em "(acerto N)"): índices em gastos e ganhos
  function ligados(d, id) {
    const re = new RegExp('\\(acerto ' + id + '\\)\\s*$'), ix = (L) => (L || []).reduce((a, x, i) => (x && re.test(String(x.obs || '')) ? a.concat(i) : a), []);
    return { gastos: ix(d.gastos), ganhos: ix(d.ganhos) };
  }
  // comLancamentos: apaga também o reembolso/valor a mais/perdão lançado por este acerto (senão eles ficam nos gastos sem o registro)
  function excluir(d, id, comLancamentos) {
    if (comLancamentos) {
      const L = ligados(d, id), fora = (lst, ix) => (lst || []).filter((_, i) => !ix.includes(i));
      d.gastos = fora(d.gastos, L.gastos); if (d.ganhos) d.ganhos = fora(d.ganhos, L.ganhos);
    }
    d.acertos = lista(d).filter((a) => a.id !== id);
  }
  // lançamento de gasto ligado ao acerto (pessoa/Eu devo); "temGasto" = existe compra com mesma data/desc/valor
  function semGasto(d) { return lista(d).filter((a) => !d.gastos.some((g) => g.data === a.data && +g.valor > 0 && String(g.desc || '').trim().toLowerCase() === a.desc.toLowerCase())); }
  const api = { RECEBER, PAGAR, ABERTO, PAGO, PERDOADO, falta, aberto, perdoadoTotal, textoNaConta, pessoas, novo, editar, quitar, perdoar, excluir, ligados, semGasto, precisavaDoGasto };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Acertos = api;
})(typeof window !== 'undefined' ? window : globalThis);
