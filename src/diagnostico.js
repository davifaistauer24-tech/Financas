// Diagnóstico (Config → "Gerar diagnóstico"): um JSON com os fatos que explicam o saldo das caixinhas, para o Davi
// baixar ou copiar e mandar ao Claude. Não leva cartão nem conta: textos com sequência longa de números saem mascarados.
// Puro: recebe os dados, o resultado do motor, "hoje" e o estado do app; devolve { json, resumo }.
(function (root) {
  'use strict';
  const Cx = () => (typeof module !== 'undefined' && module.exports ? require('./caixinhas.js') : root.Caixinhas);
  const dn = (iso) => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000);
  const isoDe = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
  const r2 = (v) => Math.round((+v || 0) * 100) / 100;
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  // cartão (12+ dígitos, com ou sem espaço/ponto/traço) e conta (6+ dígitos seguidos) saem do texto
  const limpa = (s) => String(s == null ? '' : s).replace(/(?:\d[ .-]?){12,}\d/g, '[número]').replace(/\d{6,}/g, '[número]');
  const brl = (v) => (v < 0 ? '−' : '+') + 'R$ ' + Math.abs(r2(v)).toFixed(2).replace('.', ',');
  const dataBR = (iso) => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '');
  const somaMes = (k, n) => { let a = +k.slice(0, 4), m = +k.slice(5, 7) - 1 + n; a += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return a + '-' + String(m + 1).padStart(2, '0'); };

  const ehDeCaixinha = (g) => !!(g.cx || /caixinha|cobre:|resgate/i.test((g.obs || '') + ' ' + (g.desc || '')) || norm(g.forma) === 'reserva');
  const linhaGasto = (g, i) => {
    const o = { i, data: g.data || '', desc: limpa(g.desc), valor: r2(g.valor), forma: limpa(g.forma), precisava: g.precisava || '', obs: limpa(g.obs) };
    if (g.cx) o.cx = g.cx;
    return o;
  };

  // um item de Caixinhas.carregar -> como o saldo de hoje foi montado
  function composicao(it, hoje) {
    const hojeN = dn(hoje), desdeN = it.temSaldo ? dn(it.saldoEm) : null;
    const f = (it.fluxos || []).map((x) => ({ data: isoDe(x.dn), valor: r2(x.v), origem: x.o || '', desc: limpa(x.desc || ''),
      conta: it.temSaldo ? (x.dn > desdeN && x.dn <= hojeN ? 'sim' : x.dn <= desdeN ? 'não: até a data do saldo do app' : 'não: data futura') : 'não: sem saldo do app' }))
      .sort((a, b) => a.data.localeCompare(b.data));
    const somaConta = r2(f.filter((x) => x.conta === 'sim').reduce((s, x) => s + x.valor, 0));
    return {
      nome: it.nome, tipo: it.tipo, temSaldo: it.temSaldo, soGuardado: !!it.soGuardado, soMinha: !!it.soMinha,
      inicio: it.temSaldo ? { saldoDoApp: r2(it.saldo), em: it.saldoEm, lancadoNoDiaDepois: it.saldoDia === null || it.saldoDia === undefined ? 'sem registro (versão antiga)' : r2(it.saldoDepois || 0) } : null,
      hoje: r2(it.hoje), hojeDela: r2(it.hojeDela), somaQueConta: somaConta, rendimento: it.temSaldo ? r2(it.hoje - it.saldo - (it.saldoDepois || 0) - somaConta) : 0,
      movimentos: f,
    };
  }

  // texto curto para a tela: começo, o que entra e o que fica de fora
  function resumoCaixinha(c) {
    const L = [c.nome + ': ' + (c.temSaldo ? 'R$ ' + c.hoje.toFixed(2).replace('.', ',') : 'sem saldo')];
    if (!c.temSaldo) { L.push('  sem "saldo do app": nada conta até você digitar o saldo.'); return L.join('\n'); }
    L.push('  começa em R$ ' + c.inicio.saldoDoApp.toFixed(2).replace('.', ',') + (c.soGuardado ? ' (só o guardado)' : ' (saldo do app em ' + dataBR(c.inicio.em) + ')'));
    c.movimentos.forEach((m) => L.push('  ' + (m.conta === 'sim' ? '✓' : '✗') + ' ' + dataBR(m.data) + ' ' + brl(m.valor) + ' ' + m.origem + (m.desc ? ' · ' + m.desc : '') + (m.conta === 'sim' ? '' : ' (' + m.conta.replace('não: ', 'não conta: ') + ')')));
    if (Math.abs(c.rendimento) >= 0.01) L.push('  rendimento ' + brl(c.rendimento));
    return L.join('\n');
  }

  function gerar(o) {             // o = { dados, res, hoje, versao, sync: {...}, backups: [{dia, n, dados}] }
    const d = o.dados || {}, hoje = o.hoje, mes = hoje.slice(0, 7), mesAnt = somaMes(mes, -1);
    let itens = [], erro = '';
    try { itens = Cx().carregar(d, o.res.renda, hoje).itens; } catch (e) { erro = String(e && e.message || e); }
    const caixinhas = itens.map((it) => composicao(it, hoje));
    const gastos = d.gastos || [];
    const relevantes = gastos.map(linhaGasto).filter((x, k) => ehDeCaixinha(gastos[k]) || (x.data || '').slice(0, 7) === mes || (x.data || '').slice(0, 7) === mesAnt);
    // cópias automáticas deste aparelho: só as linhas de caixinha, para ver como era antes da migração
    const copias = (o.backups || []).map((b) => {
      const g = (b.dados && b.dados.gastos) || [];
      return { dia: b.dia, gastos: g.length, cxCampo: !!(b.dados && b.dados.cxCampo), atualizadoEm: (b.dados && b.dados.atualizadoEm) || '',
        caixinhas: ((b.dados && b.dados.caixinhas) || []).map((c) => ({ nome: c.nome, saldoApp: c.saldoApp, saldoEm: c.saldoEm })),
        linhas: g.map(linhaGasto).filter((x, k) => ehDeCaixinha(g[k])) };
    });
    const cad = (d.caixinhas || []).map((c) => { const x = {}; Object.keys(c).forEach((k) => { x[k] = typeof c[k] === 'string' ? limpa(c[k]) : c[k]; }); return x; });
    const json = {
      diagnostico: 'caixinhas', versaoApp: o.versao || '', geradoEm: new Date().toISOString(), hoje,
      dados: { atualizadoEm: d.atualizadoEm || '', importadoEm: d.importadoEm || '', cxCampo: d.cxCampo || 0, gastos: gastos.length },
      sync: o.sync || {}, erroCarregar: erro,
      log: (d.log || []).filter((l) => /caixinha|resgate/i.test(l.txt || '')).slice(0, 40),
      caixinhas, cadastro: cad,
      caixinhasDela: (d.caixinhasDela || []).map((x) => ({ caixinha: x.caixinha, mes: x.mes, valor: x.valor, depositado: x.depositado || '', obs: limpa(x.obs) })),
      caixinhasSaldo: (d.caixinhasSaldo || []).map((x) => ({ caixinha: x.caixinha, data: x.data, valor: x.valor, desc: limpa(x.desc) })),
      caixinhasSaidas: d.caixinhasSaidas || [], caixinhasPct: d.caixinhasPct || [],
      caixinhasTerceiros: (d.caixinhasTerceiros || []).map((x) => ({ caixinha: x.caixinha, data: x.data, valor: x.valor })),
      gastos: relevantes, copiasDoAparelho: copias,
    };
    const resumo = (erro ? 'Erro ao calcular as caixinhas: ' + erro + '\n\n' : '') + caixinhas.filter((c) => c.movimentos.length || c.temSaldo).map(resumoCaixinha).join('\n\n');
    return { json, resumo };
  }

  const api = { gerar, limpa, composicao };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Diagnostico = api;
})(typeof window !== 'undefined' ? window : globalThis);
