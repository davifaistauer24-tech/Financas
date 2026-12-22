// Ações das parcelas — porte de ModuloParcelas (Gastos.xlsm): antecipar, trocar cartão, renomear, cancelar.
// As parcelas são lançamentos "Descrição (n/m)" em dados.gastos; as ações alteram esses lançamentos
// (o chamador recalcula). Cada compra é um grupo: o código "parc: P001" das Observações (ou, sem ele,
// a lista de IDs que Cartoes.parcelas() devolve em p.ids).
(function (root) {
  'use strict';
  const r2 = (x) => (x < 0 ? -1 : 1) * Math.round(Math.abs(x) * 100 + 1e-9) / 100;
  const mesDe = (iso) => String(iso || '').slice(0, 7);
  const Mt = () => (typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Motor);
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
    if (!Mt().dataValida(dataPag)) return { erro: 'Confira a data: o ano tem quatro números, como 2026.' };   // v1.21 · 0026 passava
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
      if (!g.antOrig) g.antOrig = { data: g.data, valor: +g.valor || 0 };   // v0.95 · guarda o de antes, para o Desfazer
      g.data = dataPag; g.valor = v;
    });
    ordenarGastos(dados);
    return { ok: true, qtd: pl.alvo.length, de: pl.de, ate: pl.ate, soma: pl.soma, pago, desconto: r2(pl.soma - pago) };
  }

  // ----- Desfazer antecipação (v0.95): volta a data e o valor de antes das parcelas da antecipação mais recente da compra.
  // Antecipações feitas a partir da v0.95 guardaram o de antes (antOrig). As anteriores não: a data volta a ser a da 1ª parcela
  // + (n − 1) meses (o mesmo dia, ou o último do mês) e o valor, o mais comum entre as parcelas que não foram antecipadas.
  const somaMesDia = (iso, k) => {
    const y = +iso.slice(0, 4), m = +iso.slice(5, 7) - 1 + k, d = +iso.slice(8, 10), ay = y + Math.floor(m / 12), am = ((m % 12) + 12) % 12;
    const ult = new Date(Date.UTC(ay, am + 1, 0)).getUTCDate();
    return ay + '-' + String(am + 1).padStart(2, '0') + '-' + String(Math.min(d, ult)).padStart(2, '0');
  };
  function planoDesfazer(dados, ids) {
    const l = linhas(dados, ids).filter((i) => numeroParcela(dados.gastos[i].desc) > 0 && ehData(dados.gastos[i].data))
      .sort((a, b) => numeroParcela(dados.gastos[a].desc) - numeroParcela(dados.gastos[b].desc));
    if (!l.length) return { erro: 'Nenhuma parcela encontrada.' };
    // base: a parcela de menor número que não foi antecipada (antecipar move sempre as últimas)
    const b = l.find((i) => !dados.gastos[i].antOrig); if (b === undefined) return { erro: 'Não achei a data da primeira parcela.' };
    const nb = numeroParcela(dados.gastos[b].desc), d1 = somaMesDia(dados.gastos[b].data, 1 - nb);
    const esperada = (i) => somaMesDia(d1, numeroParcela(dados.gastos[i].desc) - 1);
    const cand = l.filter((i) => { const g = dados.gastos[i]; return g.antOrig || mesDe(g.data) < mesDe(esperada(i)); });
    if (!cand.length) return { erro: 'Esta compra não tem antecipação para desfazer.' };
    const dataAnt = cand.reduce((m, i) => (dados.gastos[i].data > m ? dados.gastos[i].data : m), '');
    const alvo = cand.filter((i) => dados.gastos[i].data === dataAnt);
    const freq = {}; l.filter((i) => !cand.includes(i)).forEach((i) => { const v = r2(+dados.gastos[i].valor || 0); freq[v] = (freq[v] || 0) + 1; });
    const comum = Object.keys(freq).sort((a, c) => freq[c] - freq[a] || +c - +a)[0];
    let estimado = false;
    const volta = alvo.map((i) => {
      const g = dados.gastos[i];
      if (g.antOrig && ehData(g.antOrig.data)) return { i, data: g.antOrig.data, valor: r2(+g.antOrig.valor || 0) };
      estimado = true; return { i, data: esperada(i), valor: comum !== undefined ? +comum : r2(+g.valor || 0) };
    });
    const antes = r2(alvo.reduce((t, i) => t + (+dados.gastos[i].valor || 0), 0)), depois = r2(volta.reduce((t, v) => t + v.valor, 0));
    return { alvo, volta, dataAnt, estimado, antes, depois, de: numeroParcela(dados.gastos[alvo[0]].desc), ate: numeroParcela(dados.gastos[alvo[alvo.length - 1]].desc) };
  }
  function desfazerAntecipacao(dados, ids) {
    const pl = planoDesfazer(dados, ids); if (pl.erro) return pl;
    pl.volta.forEach((v) => { const g = dados.gastos[v.i]; g.data = v.data; g.valor = v.valor; delete g.antOrig; });
    ordenarGastos(dados);
    return { ok: true, qtd: pl.volta.length, de: pl.de, ate: pl.ate, dataAnt: pl.dataAnt, estimado: pl.estimado, antes: pl.antes, depois: pl.depois };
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
    antecipar, planoDesfazer, desfazerAntecipacao, cartaoDestino, trocarCartao, nomeAtual, renomear, futurasCancelar, cancelar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Parcelas = api;
})(typeof window !== 'undefined' ? window : globalThis);
