// Carteira (porte do ModuloCarteira): ativos por classe, alocação x meta, valor, compras e retorno.
// Valor de cada ativo: cotação automática (cotacoes.js), o do xlsm ou digitado. Aporte/remessas: aporte.js; Correlação: cotacoes.js.
(function (root) {
  'use strict';
  const r2 = (x) => Math.round(x * 100) / 100;
  const eqi = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

  // Classes: as da tabela da planilha (ordem e meta); classe que só aparece nos ativos entra no fim com meta 0
  function calcular(dados) {
    const C = dados && dados.carteira;
    if (!C || !(C.ativos || []).length) return { ok: false, sem: 'A carteira ainda está vazia.' };
    const ativos = C.ativos.filter((a) => String(a.ticker || '').trim() !== '');
    const tabela = (C.classes || []).map((c) => ({ ...c }));
    const temTabela = tabela.length > 0;
    ativos.forEach((a) => { if (!tabela.some((c) => eqi(c.classe, a.classe))) tabela.push({ classe: a.classe, meta: 0, questionario: '', fracao: true, risco: null }); });
    // o total da tabela (Atual R$) soma só as classes da tabela, como o SUMIFS da planilha; o % usa o total de TODOS os ativos (SUM(TabelaCarteira[Valor R$]))
    const totalAtivos = ativos.reduce((s, a) => s + (+a.valor || 0), 0);
    const classes = tabela.map((c) => {
      const lista = ativos.filter((a) => eqi(a.classe, c.classe));
      const atual = lista.reduce((s, a) => s + (+a.valor || 0), 0);
      const pct = totalAtivos > 0 ? atual / totalAtivos : 0;
      return {
        classe: c.classe, meta: c.meta, questionario: c.questionario, fracao: c.fracao, risco: c.risco, atual, pct, dif: pct - c.meta,
        falta: (c.meta - pct) * totalAtivos,                                   // quanto comprar (+) ou passar da meta (−) para a classe bater a meta
        ativos: lista.map((a) => ({ ticker: a.ticker, qtd: a.qtd !== undefined ? a.qtd : (+a.qtdInicial || 0), valor: +a.valor || 0, nota: a.nota === undefined ? null : a.nota,
          pctClasse: atual > 0 ? (+a.valor || 0) / atual : null, manual: a.valorManual !== '' && a.valorManual !== undefined, digitado: !!a.digitado })),
      };
    });
    const totClasses = classes.reduce((s, c) => s + c.atual, 0);
    const metaTotal = classes.reduce((s, c) => s + c.meta, 0);
    const compras = (dados.carteiraCompras || []).slice().sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
    return { ok: true, classes, total: totClasses, totalAtivos, nAtivos: ativos.length, metaTotal, temTabela, compras, em: C.em || '', manual: !!C.manual };
  }

  // v1.20 · o valor da carteira em todas as telas é a soma dos ativos. O campo solto (carteira.valor) só vale sem ativo nenhum com
  // valor: um número digitado na Saúde ficava diferente da Carteira e do Patrimônio
  function valorTotal(dados) {
    const C = (dados && dados.carteira) || {}, s = (C.ativos || []).reduce((t, a) => t + (+a.valor || 0), 0);
    return s > 0 ? r2(s) : (+C.valor || 0);
  }
  function somarTotal(C) { C.valor = C.ativos.reduce((s, a) => s + (+a.valor || 0), 0); }

  // Valor de um ativo digitado pelo Davi (o app não tem cotação)
  function definirValor(dados, ticker, valor, hoje) {
    const C = dados.carteira; if (!C) return false;
    const a = C.ativos.find((x) => eqi(x.ticker, ticker)); if (!a || !(valor >= 0)) return false;
    a.valor = r2(valor); a.digitado = true;
    somarTotal(C); C.em = hoje; C.manual = true;
    return true;
  }

  // Compra nova: soma qtd e valor ao ativo (sem cotação, o valor entra pelo que foi pago) e vai para Carteira_Compras
  // (que a Saúde usa na TIR). Devolve texto de erro ou ''.
  function registrarCompra(dados, c, hoje) {
    const C = dados.carteira; if (!C) return 'Sem carteira importada.';
    const a = C.ativos.find((x) => eqi(x.ticker, c.ticker)); if (!a) return 'Ticker não está na carteira.';
    if (!ehData(c.data)) return 'Confira a data da compra.'; if (hoje && c.data > hoje) return 'A compra não pode ser depois de hoje.';
    if (!(c.valor > 0)) return 'Valor inválido.';
    if (+a.preco > 0 && !(c.qtd > 0) && !(c.qtd < 0)) return 'Digite a quantidade comprada.';   // v1.18 · sem ela o valor sumia do ativo na cotação seguinte
    const qtd = isFinite(c.qtd) ? c.qtd : 0;
    if (qtd < 0) return 'Quantidade inválida (para vender, use Registrar venda).';   // v1.15
    a.qtd = r2000((a.qtd !== undefined ? a.qtd : (+a.qtdInicial || 0)) + qtd);
    a.valor = (+a.valor || 0) + c.valor;
    somarTotal(C); C.em = hoje;
    (dados.carteiraCompras = dados.carteiraCompras || []).push({ data: c.data, classe: a.classe, ticker: a.ticker, qtd, valor: c.valor, aporte: 'app' });
    return '';
  }
  const r2000 = (x) => Math.round(x * 1e8) / 1e8;   // v1.04 · 8 casas (BTC até o satoshi)

  // ---------- cadastro (na planilha, células da aba Carteira) ----------
  const Cot = () => (typeof module !== 'undefined' && module.exports ? require('./cotacoes.js') : root.Cotacoes);
  const qtdDe = (a) => (a.qtd !== undefined ? +a.qtd || 0 : +a.qtdInicial || 0);
  function garantirClasse(C, nome) {
    C.classes = C.classes || [];
    let c = C.classes.find((x) => eqi(x.classe, nome));
    if (!c) { c = { classe: String(nome).trim(), meta: 0, questionario: '', fracao: true, risco: null }; C.classes.push(c); }
    return c;
  }
  // Ativo novo: valor = digitado (ou qtd × preço na próxima cotação)
  function novoAtivo(dados, x) {
    const C = dados.carteira; if (!C) return 'Sem carteira importada.';
    const tk = String(x.ticker || '').trim().toUpperCase(), cl = String(x.classe || '').trim();
    if (!tk) return 'Digite o ticker.';
    if (!cl) return 'Escolha ou digite a classe.';
    if (C.ativos.some((a) => eqi(a.ticker, tk))) return 'Esse ticker já está na carteira.';
    const qtd = isFinite(x.qtd) && x.qtd >= 0 ? x.qtd : 0, valor = isFinite(x.valor) && x.valor >= 0 ? r2(x.valor) : 0;
    garantirClasse(C, cl);
    // v1.15 · classe sem questionário (renda fixa, cripto, exterior…): nota 1, como os outros ativos dela ganham na planilha.
    // Com nota vazia o Calcular nunca incluía o ativo, e o app não tem onde digitar a nota dessas classes.
    const cls = C.classes.find((c) => eqi(c.classe, cl)) || {}, comQuest = /^(ação|fii)$/i.test(String(cls.questionario || '').trim());
    C.ativos.push({ classe: cls.classe || cl, ticker: tk, qtdInicial: 0, valorManual: '', valor, qtd, nota: comQuest ? null : 1, digitado: valor > 0 });
    somarTotal(C);
    return '';
  }
  // Quantidade à mão (venda, desdobramento): o valor acompanha pelo último preço conhecido
  function definirQtd(dados, ticker, qtd) {
    const C = dados.carteira; if (!C) return false;
    const a = C.ativos.find((x) => eqi(x.ticker, ticker)); if (!a || !(qtd >= 0)) return false;
    const antes = qtdDe(a), f = a.preco > 0 ? Cot().fatorMoeda(C.cambio || {}, a.moeda || 'BRL') : 0;
    if (a.preco > 0 && f > 0) a.valor = r2(qtd * a.preco * f);
    else if (antes > 0) a.valor = r2((+a.valor || 0) * qtd / antes);
    a.qtd = r2000(qtd);
    somarTotal(C);
    return true;
  }
  function removerAtivo(dados, ticker) {
    const C = dados.carteira; if (!C) return false;
    const n = C.ativos.length; C.ativos = C.ativos.filter((a) => !eqi(a.ticker, ticker)); somarTotal(C);
    return C.ativos.length < n;
  }
  function trocarClasse(dados, ticker, classe) {
    const C = dados.carteira, a = C && C.ativos.find((x) => eqi(x.ticker, ticker)); if (!a || !String(classe || '').trim()) return false;
    a.classe = garantirClasse(C, classe).classe; return true;
  }
  // Meta da classe (fração 0–1); classe nova entra com a meta dada
  function definirMeta(dados, classe, meta) {
    const C = dados.carteira; if (!C || !(meta >= 0 && meta <= 1) || !String(classe || '').trim()) return false;
    garantirClasse(C, classe).meta = Math.round(meta * 1e6) / 1e6; return true;
  }
  function removerClasse(dados, classe) {
    const C = dados.carteira; if (!C) return 'Sem carteira.';
    if (C.ativos.some((a) => eqi(a.classe, classe))) return 'A classe ainda tem ativos: mova ou remova os ativos antes.';
    C.classes = (C.classes || []).filter((c) => !eqi(c.classe, classe)); return '';
  }

  // ---------- v1.04 · histórico de compras e vendas: vender, desfazer e editar ----------
  // Vendas ficam em dados.carteiraVendas ({data, classe, ticker, qtd, valor recebido, baixa = valor que saiu do ativo}).
  // O que já usa carteiraCompras (aportes nos Lançamentos, Fluxo, TIR) continua lendo só compras.
  const ehData = (s) => (typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Motor).dataValida(s);
  // muda a quantidade do ativo; com cotação o valor vem do preço, sem cotação soma dv (nunca abaixo de 0)
  function mexer(C, a, dq, dv) {
    const q = Math.max(0, r2000(qtdDe(a) + dq)), f = a.preco > 0 ? Cot().fatorMoeda(C.cambio || {}, a.moeda || 'BRL') : 0;
    a.qtd = q; a.valor = f > 0 ? r2(q * a.preco * f) : Math.max(0, r2((+a.valor || 0) + dv));
    somarTotal(C);
  }
  // quanto do valor do ativo sai ao vender qtd (antes de mexer)
  function baixaDe(C, a, qtd) {
    const antes = qtdDe(a), f = a.preco > 0 ? Cot().fatorMoeda(C.cambio || {}, a.moeda || 'BRL') : 0;
    if (f > 0) return r2(qtd * a.preco * f);
    return antes > 0 ? r2((+a.valor || 0) * Math.min(1, qtd / antes)) : 0;
  }
  function registrarVenda(dados, v, hoje) {
    const C = dados.carteira; if (!C) return 'Sem carteira importada.';
    const a = C.ativos.find((x) => eqi(x.ticker, v.ticker)); if (!a) return 'Ticker não está na carteira.';
    if (!ehData(v.data)) return 'Confira a data da venda.'; if (hoje && v.data > hoje) return 'A venda não pode ser depois de hoje.';
    if (!(v.qtd > 0)) return 'Quantidade inválida.';
    if (v.qtd > qtdDe(a) + 1e-9) return 'Você tem ' + qtdDe(a) + ' de ' + a.ticker + '; não dá para vender ' + v.qtd + '.';
    if (!(v.valor > 0)) return 'Valor inválido.';
    const baixa = baixaDe(C, a, v.qtd);
    mexer(C, a, -v.qtd, -baixa); C.em = hoje;
    (dados.carteiraVendas = dados.carteiraVendas || []).push({ data: v.data, classe: a.classe, ticker: a.ticker, qtd: r2000(v.qtd), valor: r2(v.valor), baixa });
    return '';
  }
  // compras e vendas juntas, as mais novas primeiro; i = posição na lista de origem
  function movimentos(dados) {
    const L = [];
    (dados.carteiraCompras || []).forEach((c, i) => L.push({ tipo: 'compra', i, data: c.data, ticker: c.ticker, classe: c.classe, qtd: +c.qtd || 0, valor: +c.valor || 0, aporte: c.aporte || '' }));
    (dados.carteiraVendas || []).forEach((c, i) => L.push({ tipo: 'venda', i, data: c.data, ticker: c.ticker, classe: c.classe, qtd: +c.qtd || 0, valor: +c.valor || 0, aporte: '' }));
    return L.sort((x, y) => (x.data < y.data ? 1 : x.data > y.data ? -1 : y.i - x.i));
  }
  const listaDe = (dados, tipo) => (tipo === 'venda' ? dados.carteiraVendas : dados.carteiraCompras) || [];
  // a linha do aporte em andamento que esta compra marcou como feita
  function linhaDoPlano(dados, c) { const P = dados.carteiraPlano; return P && c.aporte === P.nome ? (P.linhas || []).find((l) => l.feito && eqi(l.ticker, c.ticker)) : null; }
  // desfaz: tira (compra) ou devolve (venda) a quantidade e o valor do ativo e apaga o registro; a linha do aporte volta a pendente
  function desfazerMovimento(dados, tipo, i, hoje) {
    const L = listaDe(dados, tipo), c = L[i]; if (!c) return 'Registro não encontrado.';
    const C = dados.carteira, a = C && C.ativos.find((x) => eqi(x.ticker, c.ticker));
    if (a) { if (tipo === 'venda') mexer(C, a, +c.qtd || 0, +c.baixa || 0); else mexer(C, a, -(+c.qtd || 0), -(+c.valor || 0)); C.em = hoje; }
    if (tipo === 'compra') { const l = linhaDoPlano(dados, c); if (l) { l.feito = false; delete l.valorFeito; delete l.qtdFeita; } }
    L.splice(i, 1);
    return '';
  }
  // edita data, quantidade e valor: desfaz o efeito antigo no ativo e aplica o novo
  function editarMovimento(dados, tipo, i, n, hoje) {
    const L = listaDe(dados, tipo), c = L[i]; if (!c) return 'Registro não encontrado.';
    if (!ehData(n.data)) return 'Confira a data.'; if (hoje && n.data > hoje) return 'A data não pode ser depois de hoje.';
    if (!(n.valor > 0)) return 'Valor inválido.';
    if (!(n.qtd >= 0) || (tipo === 'venda' && !(n.qtd > 0))) return 'Quantidade inválida.';
    const C = dados.carteira, a = C && C.ativos.find((x) => eqi(x.ticker, c.ticker));
    if (!a) return 'Ticker não está mais na carteira.';
    if (tipo === 'venda') {
      if (n.qtd > qtdDe(a) + (+c.qtd || 0) + 1e-9) return 'Você não tem ' + n.qtd + ' de ' + a.ticker + ' para vender.';
      mexer(C, a, +c.qtd || 0, +c.baixa || 0);
      const baixa = baixaDe(C, a, n.qtd); mexer(C, a, -n.qtd, -baixa); c.baixa = baixa;
    } else {
      mexer(C, a, n.qtd - (+c.qtd || 0), n.valor - (+c.valor || 0));
      const l = linhaDoPlano(dados, c); if (l) { l.valorFeito = r2(n.valor); if (n.qtd > 0) l.qtdFeita = n.qtd; }
    }
    c.data = n.data; c.qtd = r2000(n.qtd); c.valor = r2(n.valor); C.em = hoje;
    return '';
  }

  const api = { valorTotal, registrarVenda, movimentos, desfazerMovimento, editarMovimento, calcular, definirValor, registrarCompra, novoAtivo, definirQtd, removerAtivo, trocarClasse, definirMeta, removerClasse };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Carteira = api;
})(typeof window !== 'undefined' ? window : globalThis);
