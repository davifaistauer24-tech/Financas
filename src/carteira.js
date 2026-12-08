// Carteira (porte do ModuloCarteira): ativos por classe, alocação x meta, valor, compras e retorno.
// Valor de cada ativo: cotação automática (cotacoes.js), o do xlsm ou digitado. Aporte/remessas: aporte.js; Correlação: cotacoes.js.
(function (root) {
  'use strict';
  const r2 = (x) => Math.round(x * 100) / 100;
  const eqi = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

  // Classes: as da tabela da planilha (ordem e meta); classe que só aparece nos ativos entra no fim com meta 0
  function calcular(dados) {
    const C = dados && dados.carteira;
    if (!C || !(C.ativos || []).length) return { ok: false, sem: 'A aba Carteira ainda não foi importada: importe o Gastos.xlsm de novo (Config).' };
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
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c.data || '')) return 'Data inválida.';
    if (!(c.valor > 0)) return 'Valor inválido.';
    const qtd = isFinite(c.qtd) ? c.qtd : 0;
    a.qtd = r2000((a.qtd !== undefined ? a.qtd : (+a.qtdInicial || 0)) + qtd);
    a.valor = (+a.valor || 0) + c.valor;
    somarTotal(C); C.em = hoje;
    (dados.carteiraCompras = dados.carteiraCompras || []).push({ data: c.data, classe: a.classe, ticker: a.ticker, qtd, valor: c.valor, aporte: 'app' });
    return '';
  }
  const r2000 = (x) => Math.round(x * 1e6) / 1e6;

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
    C.ativos.push({ classe: (C.classes.find((c) => eqi(c.classe, cl)) || {}).classe || cl, ticker: tk, qtdInicial: 0, valorManual: '', valor, qtd, nota: null, digitado: valor > 0 });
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

  const api = { calcular, definirValor, registrarCompra, novoAtivo, definirQtd, removerAtivo, trocarClasse, definirMeta, removerClasse };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Carteira = api;
})(typeof window !== 'undefined' ? window : globalThis);
