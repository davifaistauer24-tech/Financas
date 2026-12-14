// Ações das parcelas — porte de ModuloParcelas (Gastos.xlsm): antecipar, trocar cartão, renomear, cancelar.
// As parcelas são lançamentos "Descrição (n/m)" em dados.gastos; as ações alteram esses lançamentos
// (o chamador recalcula). Cada compra é um grupo: o código "parc: P001" das Observações (ou, sem ele,
// a lista de IDs que Cartoes.parcelas() devolve em p.ids).
(function (root) {
  'use strict';
  const r2 = (x) => (x < 0 ? -1 : 1) * Math.round(Math.abs(x) * 100 + 1e-9) / 100;
  const mesDe = (iso) => String(iso || '').slice(0, 7);
  const ehData = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
  const depoisDoMes = (data, ref) => ehData(data) && mesDe(data) > mesDe(ref);

  // "parc: P001" nas Observações (ExtrairCodigoParcela)
  function extrairCodigo(obs) {
    const s = String(obs || ''), p = s.toLowerCase().indexOf('parc:');
    if (p < 0) return '';
    let b = s.slice(p + 5);
    for (const sep of ['\r', '\n', ';']) { const c = b.indexOf(sep); if (c >= 0) b = b.slice(0, c); }
    return b.trim().toUpperCase();
  }
  // Próximo código livre: maior "P###" + 1 (ProximoCodigoParcela)
  function proximoCodigo(dados) {
    let maior = 0;
    (dados.gastos || []).forEach((g) => { const c = extrairCodigo(g.obs); if (/^P\d+$/.test(c) && +c.slice(1) > maior) maior = +c.slice(1); });
    return 'P' + String(maior + 1).padStart(3, '0');
  }
  // Acrescenta o código na mesma linha, separado por "; " (ObsComCodigoParcela)
  function obsComCodigo(obs, codigo) {
    obs = String(obs || '').trim();
    return obs === '' ? 'parc: ' + codigo : obs + '; parc: ' + codigo;
  }
  // " (3/12)" do fim da descrição; "" se não houver (SufixoParcela)
  function sufixo(d) {
    d = String(d || '').trim();
    const p = d.lastIndexOf(' (');
    if (p > 0 && d.endsWith(')') && /^\d.*\/\d.*$/.test(d.slice(p + 2, d.length - 1))) return d.slice(p);
    return '';
  }
  const descricaoBase = (d) => { d = String(d || '').trim(); return d.slice(0, d.length - sufixo(d).length).trim(); };
  const numeroParcela = (d) => { const s = sufixo(d); if (!s) return 0; const m = s.slice(2).match(/^\d+/); return m ? +m[0] : 0; };

  // posições em dados.gastos das parcelas do grupo. grupo = { cod, ids } (de Cartoes.parcelas) ou só a lista de IDs.
  // Com código ("parc: P004") valem TODOS os lançamentos com o código, como no VBA (inclusive uma parcela
  // lançada em outra forma de pagamento); sem código, os IDs de cartão do grupo.
  function linhas(dados, grupo) {
    const cod = grupo && !Array.isArray(grupo) ? grupo.cod : '';
    const ids = new Set(Array.isArray(grupo) ? grupo : (grupo && grupo.ids) || []);
    const r = [];
    (dados.gastos || []).forEach((g, i) => {
      if (cod ? extrairCodigo(g.obs) === String(cod).toUpperCase() : g.idCartao && ids.has(String(g.idCartao).trim())) r.push(i);
    });
    return r;
  }
  const ordenarGastos = (dados) => dados.gastos.sort((a, c) => (a.data || '').localeCompare(c.data || ''));

  // ----- Antecipar: as ÚLTIMAS parcelas (a vencer depois do mês do pagamento) vão para a data do pagamento;
  // com desconto, os valores caem na proporção e o centavo da divisão fica na última.
  function pendentesAntecipar(dados, ids, dataPag) {
    return linhas(dados, ids).filter((i) => depoisDoMes(dados.gastos[i].data, dataPag))
      .sort((a, b) => numeroParcela(dados.gastos[a].desc) - numeroParcela(dados.gastos[b].desc));
  }
  function planoAntecipar(dados, ids, dataPag, qtd) {
    if (!ehData(dataPag)) return { erro: 'Data inválida.' };
    const pend = pendentesAntecipar(dados, ids, dataPag);
    if (!pend.length) return { erro: 'Não há parcelas depois de ' + dataPag.slice(5, 7) + '/' + dataPag.slice(0, 4) + '.', pend };
    qtd = Math.trunc(+qtd);
    if (!(qtd >= 1 && qtd <= pend.length)) return { erro: 'Escolha de 1 a ' + pend.length + '.', pend };
    const alvo = pend.slice(pend.length - qtd);
    const soma = r2(alvo.reduce((s, i) => s + (+dados.gastos[i].valor || 0), 0));
    return { pend, alvo, soma, de: numeroParcela(dados.gastos[alvo[0]].desc), ate: numeroParcela(dados.gastos[alvo[alvo.length - 1]].desc) };
  }
  function antecipar(dados, ids, dataPag, qtd, pago) {
    const pl = planoAntecipar(dados, ids, dataPag, qtd);
    if (pl.erro) return pl;
    if (!(pago > 0)) return { erro: 'Valor inválido.' };
    let acum = 0;
    pl.alvo.forEach((i, k) => {
      const g = dados.gastos[i];
      const v = k < pl.alvo.length - 1 ? r2((+g.valor || 0) * pago / pl.soma) : r2(pago - acum);
      acum += v;
      g.data = dataPag; g.valor = v;
    });
    ordenarGastos(dados);
    return { ok: true, qtd: pl.alvo.length, de: pl.de, ate: pl.ate, soma: pl.soma, pago, desconto: r2(pl.soma - pago) };
  }

  // ----- Trocar cartão: todas as parcelas, inclusive as já pagas. Destino = o escolhido ou o próximo cartão configurado
  // (item 36: com os dois cartões padrão continua sendo um ↔ outro). outros = os cartões para onde dá para mover.
  const cartoesCfg = (dados) => { const C = typeof module !== 'undefined' && module.exports ? require('./cartoes.js') : root.Cartoes; return C.config(dados).cartoes; };
  function cartaoDestino(dados, ids, destino) {
    const l = linhas(dados, ids); if (!l.length) return null;
    const atual = String(dados.gastos[l[0]].forma || '').trim(), nomeAt = atual.replace(/^cartão\s+/i, '').toLowerCase();
    const cs = cartoesCfg(dados), i = cs.findIndex((c) => c.toLowerCase() === nomeAt);
    const outros = cs.filter((c) => c.toLowerCase() !== nomeAt).map((c) => 'Cartão ' + c);
    const novo = destino || (outros.length ? 'Cartão ' + (i >= 0 ? cs[(i + 1) % cs.length] : cs.find((c) => c.toLowerCase() !== nomeAt)) : '');
    return novo ? { atual, novo, n: l.length, outros } : null;
  }
  function trocarCartao(dados, ids, destino) {
    const d = cartaoDestino(dados, ids, destino); if (!d) return { erro: 'Nenhuma parcela encontrada ou não há outro cartão configurado.' };
    linhas(dados, ids).forEach((i) => { dados.gastos[i].forma = d.novo; });
    return { ok: true, ...d };
  }

  // ----- Renomear: troca a descrição de todas as parcelas, mantendo o "(i/n)"
  function nomeAtual(dados, ids) { const l = linhas(dados, ids); return l.length ? descricaoBase(dados.gastos[l[0]].desc) : ''; }
  function renomear(dados, ids, novo) {
    novo = String(novo || '').trim();
    const l = linhas(dados, ids); if (!l.length) return { erro: 'Nenhuma parcela encontrada.' };
    if (novo === '' || novo === descricaoBase(dados.gastos[l[0]].desc)) return { erro: 'Nada a mudar.' };
    l.forEach((i) => { const g = dados.gastos[i]; g.desc = novo + sufixo(g.desc); });
    return { ok: true, novo, n: l.length };
  }

  // ----- Cancelar: apaga as parcelas depois do mês de hoje (as deste mês e anteriores ficam)
  function futurasCancelar(dados, ids, hoje) {
    const fut = linhas(dados, ids).filter((i) => depoisDoMes(dados.gastos[i].data, hoje));
    return { fut, soma: r2(fut.reduce((s, i) => s + (+dados.gastos[i].valor || 0), 0)) };
  }
  function cancelar(dados, ids, hoje) {
    const { fut, soma } = futurasCancelar(dados, ids, hoje);
    if (!fut.length) return { erro: 'Não há parcelas depois deste mês.' };
    const set = new Set(fut);
    dados.gastos = dados.gastos.filter((g, i) => !set.has(i));
    return { ok: true, n: fut.length, soma };
  }

  const api = { extrairCodigo, proximoCodigo, obsComCodigo, sufixo, descricaoBase, numeroParcela, linhas, pendentesAntecipar, planoAntecipar,
    antecipar, cartaoDestino, trocarCartao, nomeAtual, renomear, futurasCancelar, cancelar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Parcelas = api;
})(typeof window !== 'undefined' ? window : globalThis);
