// Pendências e conferência (porte de ModuloResumo.DadosGastos/ResolverPendencias e ModuloVerificar.Conferir,
// só o que vale fora do Excel) + números do Início (ModuloInicio/ModuloResumo).
(function (root) {
  'use strict';
  const mod = (nome, arq) => (typeof module !== 'undefined' && module.exports ? require('./' + arq) : root[nome]);
  const somaMes = (k, n) => { const t = +k.slice(0, 4) * 12 + (+k.slice(5, 7) - 1) + n; return Math.floor(t / 12) + '-' + String((t % 12) + 1).padStart(2, '0'); };
  const FORMAS_OK = (f) => ['', 'Dinheiro', 'PIX', 'Assinatura', 'Reserva', 'Investimento'].includes(f) || f.startsWith('Cartão') || /^d[ée]bito\b/i.test(f);   // v1.18 · as contas de débito cadastradas no app também valem
  // v1.11 · cada nome uma vez só (era "Mercado, Mercado, Restaurante…")
  const nomes = (l, max) => { const u = [...new Set(l)]; return u.slice(0, max || 4).join(', ') + (u.length > (max || 4) ? '…' : ''); };
  const br = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7);
  function conferir(dados, res, hoje) {
    const B = res.base.g, G = mod('Virada', 'virada.js').criarGrupos(dados), mesA = hoje.slice(0, 7), mesP = somaMes(mesA, -1), itens = [];
    const add = (tipo, txt, ir, n) => itens.push({ tipo, txt, ir: ir || '', n: n || 0 });
    let l = B.filter((b) => b.ok && !FORMAS_OK(b.forma)).map((b) => b.desc + ' ' + br(b.data) + ' (' + b.forma + ')');
    l.length ? add('erro', l.length + ' com forma de pagamento desconhecida: ' + nomes(l), 'lancamentos', l.length) : add('ok', 'Formas de pagamento conhecidas');
    // v0.49: diz qual é o gasto pela descrição e pelo valor (não "linha 12") e o "resolver" abre o primeiro deles para corrigir
    const fora = B.filter((b) => !b.ok && (String(b.desc).trim() || b.valor));
    l = fora.map((b) => (String(b.desc).trim() ? '"' + String(b.desc).trim() + '"' : 'sem descrição') + (b.valor ? ' R$ ' + Math.abs(b.valor).toFixed(2).replace('.', ',') : '') + (/^\d{4}-\d{2}-\d{2}$/.test(b.data || '') ? '' : ' sem data'));
    l.length ? add('erro', l.length + (l.length === 1 ? ' gasto não entra' : ' gastos não entram') + ' em nenhuma conta (data inválida ou sem descrição): ' + nomes(l), 'gasto:' + fora[0].idx, l.length) : add('ok', 'Nenhum gasto com data inválida');
    const lim = new Date(Date.parse(hoje) - 60 * 864e5).toISOString().slice(0, 10), vis = new Set(); l = [];
    B.forEach((b) => { if (b.ok && b.tipo === 'Consumo' && !b.parcela && b.status !== 2 && b.data >= lim && b.valor > 0) { const k = b.data + '|' + b.desc.trim().toLowerCase() + '|' + b.valor.toFixed(2); if (vis.has(k)) l.push(b.desc + ' ' + br(b.data) + ' R$ ' + b.valor.toFixed(2).replace('.', ',')); else vis.add(k); } });
    const nRep = l.length; nRep ? add('aviso', nRep + (nRep === 1 ? ' possível lançamento repetido' : ' possíveis lançamentos repetidos') + ' (mesmo dia, descrição e valor): ' + nomes(l), 'lancamentos', nRep) : add('ok', 'Nenhum lançamento repetido nos últimos 60 dias');
    l = B.filter((b) => b.ok && b.status === 2 && b.data < hoje).map((b) => b.desc + ' ' + br(b.data));
    const nProv = l.length; nProv ? add('aviso', nProv + (nProv === 1 ? ' gasto programado passou' : ' gastos programados passaram') + ' da data (foi gasto?): ' + nomes(l), 'virada', nProv) : add('ok', 'Nenhuma provisão vencida');
    const sg = [], sp = [];
    B.forEach((b) => { if (b.ok && (b.mes === mesA || b.mes === mesP) && b.status !== 2 && (b.tipo === 'Consumo' || b.tipo === 'Assinatura')) { const g = G.grupoDe(b.desc, b.obs); if (!g || g === 'Sem grupo') sg.push(b.desc); if (b.natureza === 'Pendente') sp.push(b.desc + ' ' + br(b.data)); } });
    sg.length ? add('aviso', sg.length + ' sem grupo: ' + nomes(sg), 'estrat', sg.length) : add('ok', 'Todo consumo de ' + mesP + ' e ' + mesA + ' tem grupo');
    sp.length ? add('aviso', sp.length + ' sem Precisava?: ' + nomes(sp), 'lancamentos:prec', sp.length) : add('ok', 'Todo consumo de ' + mesP + ' e ' + mesA + ' tem Precisava?');
    const ac = mod('Acertos', 'acertos.js').semGasto(dados);
    if (ac.length) add('aviso', ac.length + (ac.length === 1 ? ' acerto' : ' acertos') + ' sem gasto: ' + nomes(ac.map((a) => a.desc)), 'acertos', ac.length);
    // (192) "acima do típico" saiu das pendências (10/12): não dá para resolver e ficava o mês todo; continua em Fechamentos/Virada e na Estratificação
    // v0.69 · lembretes (fatura vencendo, virada, depósito da Alice): só com o dado ou o ajuste que cada um usa
    try { mod('Lembretes', 'lembretes.js').lista(dados, res, hoje).forEach((x) => itens.push(x)); } catch (e) { /* sem lembretes */ }
    const nErros = itens.filter((x) => x.tipo === 'erro').length;
    return { itens, nErros, nRep, nProv, semGrupo: sg.length, semPrec: sp.length, semAc: ac.length, total: nErros + nRep + nProv + sg.length + sp.length + ac.length };
  }
  // v1.21 · os meses (este e o passado) que têm consumo sem Precisava?, para o Resolver abrir a lista certa
  function mesesSemPrec(res, hoje) {
    const mesA = hoje.slice(0, 7), mesP = somaMes(mesA, -1);
    return [...new Set(res.base.g.filter((b) => b.ok && (b.mes === mesA || b.mes === mesP) && b.status !== 2 && (b.tipo === 'Consumo' || b.tipo === 'Assinatura') && b.natureza === 'Pendente').map((b) => b.mes))].sort();
  }
  // números do Início (ModuloResumo)
  function resumo(dados, res, hoje) {
    const out = {}, mesA = hoje.slice(0, 7), mesP = somaMes(mesA, -1), B = res.base.g;
    try { const L = mod('Liberdade', 'liberdade.js').calcular(dados, res, hoje); out.liberdade = !(L.meta > 0) ? { txt: 'preencha as premissas', alerta: true } : { txt: Math.round(L.pct * 100) + '%' + (L.pct >= 1 ? ' · chegou!' : isFinite(L.anos) ? ' · ' + L.anos.toFixed(1).replace('.', ',') + ' anos (' + L.anoFI + ')' : '') }; } catch (e) { out.liberdade = { txt: '—' }; }
    const C = dados.carteira; if (C && C.ativos) { const P = dados.carteiraPlano; let t = 'R$ ' + Math.round(C.ativos.reduce((s, a) => s + (+a.valor || 0), 0)).toLocaleString('pt-BR'), al = false; if (P && P.linhas.length) { const f = P.linhas.filter((x) => !x.feito).length; if (f) { t += (f === 1 ? ' · falta ' : ' · faltam ') + f + ' de ' + P.linhas.length; al = true; } else t += ' · aporte ✓'; } out.carteira = { txt: t, alerta: al }; }
    try { const D = mod('Desejos', 'desejos.js').calcular(dados, res, hoje); const lib = D.linhas.filter((x) => x.situacao === 'Liberado'), esp = D.linhas.filter((x) => x.situacao === 'Esperando').length, cabe = lib.filter((x) => String(x.cabe).startsWith('cabe')).length;
      out.desejos = { txt: !lib.length && !esp ? 'lista vazia' : !lib.length ? esp + ' esperando' : lib.length + (lib.length === 1 ? ' liberado, ' : ' liberados, ') + cabe + (cabe === 1 ? ' cabe' : ' cabem') + ' · ' + esp + ' esperando' }; } catch (e) { out.desejos = { txt: '—' }; }
    let aA = 0, aP = 0, nA = 0; B.forEach((b) => { if (b.ok && b.tipo === 'Assinatura') { if (b.mes === mesA) { aA += b.valor; nA++; } else if (b.mes === mesP) aP += b.valor; } });
    const dif = Math.round(aA - aP); out.assinaturas = { txt: 'R$ ' + Math.round(aA).toLocaleString('pt-BR') + '/mês (' + nA + ')' + (aP > 0 && dif ? ' · ' + (dif > 0 ? '+' : '−') + 'R$ ' + Math.abs(dif) + ' x mês passado' : ''), alerta: aP > 0 && dif > 0 };
    const pm = (res.painel || []).find((x) => x.mes === mesA); if (pm) out.livre = { txt: 'R$ ' + Math.round(pm.sobra).toLocaleString('pt-BR'), alerta: pm.sobra < 0 };
    return out;
  }
  const api = { conferir, resumo, mesesSemPrec };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Pendencias = api;
})(typeof window !== 'undefined' ? window : globalThis);
