// Estratificação dos gastos — porte de ModuloEstratificacao (grupos, Pareto, natureza, faixas, plano x realizado, carro).
// Puro: calcular(dados, res, hoje, nMeses) → tabelas. Requer Virada.criarGrupos (grupos por descrição).
(function (root) {
  'use strict';
  const mod = (nome, arq) => (typeof module !== 'undefined' && module.exports ? require('./' + arq) : root[nome]);
  const COM = 'áàâãäéèêëíìîïóòôõöúùûüçñ', SEM = 'aaaaaeeeeiiiiooooouuuucn';
  const normTxt = (s) => String(s || '').trim().toLowerCase().split('').map((c) => { const i = COM.indexOf(c); return i >= 0 ? SEM[i] : c; }).join('');
  const semParcela = (s) => String(s || '').replace(/\s*\(\s*\d{1,3}\s*\/\s*\d{1,3}\s*\)\s*$/, '').trim();
  const PARETO_CORTE = 0.8, PARETO_MIN = 10, PARETO_MAX = 30, TOP_SEM_GRUPO = 15;
  const NAT = { ESSENCIAL: 'Essencial', ESCOLHA: 'Escolha', FIXO: 'Fixo', PARCELAS: 'Parcelas', PENDENTE: 'Pendente', CAIXINHA: 'Pago por caixinha' };
  const DICA = { Escolha: 'Onde cortar primeiro', Essencial: 'Seu custo mínimo: otimizar, não zerar', Fixo: 'Revisar e cancelar o que não usa', Parcelas: 'Acaba sozinho; evitar novas', Pendente: 'Responder Precisava? na aba Gastos', 'Pago por caixinha': 'Saiu de caixinha: não pesa no mês' };
  const safeDiv = (a, b) => (b !== 0 ? a / b : 0);
  const somaMes = (k, n) => { let a = +k.slice(0, 4), m = +k.slice(5, 7) - 1 + n; a += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return a + '-' + String(m + 1).padStart(2, '0'); };

  // pagoCx (v0.39): gasto pago com caixinha vence tudo (mesma regra do orçamento e do Extrato: Motor.natureza)
  function naturezaLanc(desc, tipo, precisava, ehParcela, pagoCx) {
    if (tipo === 'Consumo' && pagoCx) return NAT.CAIXINHA;
    if (tipo === 'Assinatura') return NAT.FIXO;
    if (ehParcela) return NAT.PARCELAS;
    const p = normTxt(precisava);
    return p === 'sim' ? NAT.ESSENCIAL : p === 'nao' ? NAT.ESCOLHA : NAT.PENDENTE;
  }
  // ordenação por valor decrescente, estável (insertion sort do VBA)
  const chavesPorValor = (m) => [...m.keys()].map((k, i) => ({ k, i })).sort((a, b) => (m.get(b.k) - m.get(a.k)) || (a.i - b.i)).map((x) => x.k);
  const soma = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
  const get = (m, k) => m.get(k) || 0;

  // NormCarro: minúsculas, sem acento, só [a-z0-9] e espaço simples
  function normCarro(s) {
    s = normTxt(s); let o = '';
    for (const ch of s) { if (/[a-z0-9]/.test(ch)) o += ch; else if (o.slice(-1) !== ' ') o += ' '; }
    return o.trim();
  }
  function palavrasCarro(dados) {
    const out = [];
    (dados.carroPalavras || []).forEach((r) => { const k = normCarro(r.palavra); if (k) out.push({ k, tipo: String(r.tipo || '').trim() || 'Outros' }); });
    return out;
  }

  function calcular(dados, res, hoje, nMesesIn) {
    const G = mod('Virada', 'virada.js').criarGrupos(dados);
    let nMeses = Math.round(+nMesesIn || +dados.estratMeses || 6); if (nMeses < 2) nMeses = 2; if (nMeses > 24) nMeses = 24;
    const mesFim = hoje.slice(0, 7), mesIni = somaMes(mesFim, -nMeses);
    const h1 = Math.floor(nMeses / 2), h2 = nMeses - h1, mesMeio = somaMes(mesIni, h1);
    const gTot = new Map(), gT1 = new Map(), gT2 = new Map(), gEss = new Map(), gEsc = new Map(), gFix = new Map(), gVez = new Map();
    const nTot = new Map(), sgTot = new Map(), sgVez = new Map();
    const dsTot = new Map(), dsVez = new Map(), dsNome = new Map(), dsGrupo = new Map(), dsNat = new Map();
    const fxQ = [0, 0, 0, 0], fxV = [0, 0, 0, 0];
    const compras = [];   // v0.80: cada compra (valor, faixa, grupo, descrição, mês) para as bolinhas da tela
    let total = 0, qtd = 0, semQ = 0, pendQ = 0, pendV = 0, semV = 0;
    res.base.g.forEach((b) => {
      if (!b.ok || b.status === 2) return;
      const mes = b.mes; if (mes < mesIni || mes >= mesFim) return;
      if (b.tipo !== 'Consumo' && b.tipo !== 'Assinatura') return;
      const desc = String(b.desc).trim(), valor = b.valor, nat = naturezaLanc(desc, b.tipo, b.precisava, b.parcela, b.pagoCx);
      const grupo = G.grupoDe(desc, b.obs);
      total += valor; qtd++;
      soma(gTot, grupo, valor); soma(gVez, grupo, 1); soma(nTot, nat, valor);
      if (nat === NAT.ESSENCIAL) soma(gEss, grupo, valor); else if (nat === NAT.ESCOLHA) soma(gEsc, grupo, valor);
      else if (nat === NAT.FIXO || nat === NAT.PARCELAS) soma(gFix, grupo, valor); else if (nat === NAT.PENDENTE) { pendQ++; pendV += valor; }
      if (mes < mesMeio) soma(gT1, grupo, valor); else soma(gT2, grupo, valor);
      const sd = semParcela(desc), ch = normTxt(sd);
      soma(dsTot, ch, valor); soma(dsVez, ch, 1); dsNome.set(ch, sd); dsGrupo.set(ch, grupo);
      if (!dsNat.has(ch)) dsNat.set(ch, nat); else if (dsNat.get(ch) !== nat) dsNat.set(ch, 'Vários');
      if (grupo === 'Sem grupo') { semQ++; semV += valor; soma(sgTot, sd, valor); soma(sgVez, sd, 1); }
      if (valor > 0) { const f = valor <= 30 ? 0 : valor <= 100 ? 1 : valor <= 300 ? 2 : 3; fxQ[f]++; fxV[f] += valor; compras.push({ v: valor, f, g: grupo, d: sd, m: b.data || mes }); }
    });

    // por grupo
    const grupos = []; let acum = 0, nTopG = 0;
    chavesPorValor(gTot).forEach((k, i) => {
      acum += gTot.get(k);
      if (nTopG === 0 && safeDiv(acum, total) >= PARETO_CORTE) nTopG = i + 1;
      const a1 = get(gT1, k) / h1, a2 = get(gT2, k) / h2, esc = get(gEsc, k) / nMeses;
      let sinal = '';
      if (esc > 0 && a2 - a1 >= 30 && a2 - a1 >= 0.2 * a1) sinal = 'Subindo';
      if (gVez.get(k) / nMeses >= 4 && safeDiv(gTot.get(k), gVez.get(k)) <= 50 && esc > 0) sinal += (sinal === '' ? '' : ' · ') + 'Hábito frequente';
      if (k === 'Sem grupo') sinal = 'Classificar';
      grupos.push({ grupo: k, total: gTot.get(k) / nMeses, essencial: get(gEss, k) / nMeses, escolha: esc, fixo: get(gFix, k) / nMeses,
        pct: safeDiv(gTot.get(k), total), acum: safeDiv(acum, total), vezes: gVez.get(k), tendencia: a2 - a1, sinal });
    });

    // Pareto por descrição
    const ch = chavesPorValor(dsTot); let n = 0, nCorte = 0, ac = 0;
    for (let i = 0; i < ch.length; i++) {
      if (dsTot.get(ch[i]) <= 0) break;
      ac += dsTot.get(ch[i]); n = i + 1;
      if (nCorte === 0 && safeDiv(ac, total) >= PARETO_CORTE) nCorte = n;
      if (n >= PARETO_MAX) break;
      if (nCorte > 0 && n >= PARETO_MIN) break;
    }
    const pareto = []; ac = 0;
    for (let i = 0; i < n; i++) {
      const k = ch[i]; ac += dsTot.get(k);
      pareto.push({ descricao: dsNome.get(k), grupo: dsGrupo.get(k), natureza: dsNat.get(k), mes: dsTot.get(k) / nMeses, vezes: dsVez.get(k),
        ticket: safeDiv(dsTot.get(k), dsVez.get(k)), pct: safeDiv(dsTot.get(k), total), acum: safeDiv(ac, total) });
    }

    const naturezas = [NAT.ESCOLHA, NAT.ESSENCIAL, NAT.FIXO, NAT.PARCELAS, NAT.PENDENTE, NAT.CAIXINHA].filter((k) => nTot.has(k))
      .map((k) => ({ natureza: k, mes: nTot.get(k) / nMeses, pct: safeDiv(nTot.get(k), total), dica: DICA[k] }));
    const somaFx = fxV.reduce((s, x) => s + x, 0);
    const faixas = ['Até R$ 30', 'R$ 30 a 100', 'R$ 100 a 300', 'Acima de R$ 300'].map((r, i) => ({ faixa: r, qtd: fxQ[i], total: fxV[i], pct: safeDiv(fxV[i], somaFx) }));
    const semGrupo = chavesPorValor(sgTot).slice(0, TOP_SEM_GRUPO).map((k) => ({ descricao: k, vezes: sgVez.get(k), total: sgTot.get(k) }));

    return { mesIni, mesFim, mesMeio, nMeses, total, qtd, pendQ, pendV, semQ, semV,
      kpis: { mediaMes: safeDiv(total, nMeses), essencialMes: safeDiv(get(nTot, NAT.ESSENCIAL), nMeses), escolhaMes: safeDiv(get(nTot, NAT.ESCOLHA), nMeses) },
      // v0.69: as faixas contam só as compras (valores positivos); reembolsos = o que separa a base delas do total líquido
      grupos, nTopG, pareto, nCorteD: nCorte, nDesc: dsTot.size, naturezas, faixas, compras, faixasBase: somaFx, reembolsos: Math.max(0, somaFx - total), semGrupo,
      planoRealizado: planoRealizado(dados, res, hoje), carro: carro(dados, res, hoje) };
  }

  // Plano do dia 1 × realizado (EscreverPlanoXRealizado): % = gastei ÷ plano congelado
  function planoRealizado(dados, res, hoje) {
    const meses = [...new Set((dados.planoCongelado || []).map((p) => p.mes))].sort().slice(-12).reverse();   // como a aba: mais recente primeiro
    const linhas = ['Investir', 'Caixinhas', 'Fixos', 'Essencial', 'Escolha'];
    // v0.69: o gasto de cada linha e o total vêm do próprio Orçamento do mês (o que a caixinha pagou volta para
    // a linha Caixinhas), para as duas telas mostrarem os mesmos números.
    return meses.map((mes) => {
      const o = res.orcamento(mes);
      const rs = linhas.map((l) => (o.linhas.find((x) => x.linha === l) || {}));
      const totPlano = rs.reduce((s, x) => s + (x.plano || 0), 0), totGasto = o.total;
      return { mes, atual: mes === hoje.slice(0, 7), plano: totPlano, gastei: totGasto, dif: totGasto - totPlano,
        pcts: linhas.map((l, i) => (rs[i].plano > 0 ? (rs[i].gastei || 0) / rs[i].plano : null)) };
    });
  }

  // Custo do carro: últimos 12 meses fechados, por palavra-chave (Carro_Config)
  function carro(dados, res, hoje) {
    const kw = palavrasCarro(dados), mesFim = hoje.slice(0, 7), mesIni = somaMes(mesFim, -12);
    const porTipo = new Map(), vezTipo = new Map(), porMes = new Map(), combMes = new Map();
    const aNome = new Map(), aTipo = new Map(), aPal = new Map(), aVez = new Map(), aTot = new Map();
    let total = 0, nLanc = 0;
    if (kw.length) res.base.g.forEach((b) => {
      if (!b.ok || b.status === 2 || b.mes < mesIni || b.mes >= mesFim) return;
      if (b.tipo !== 'Consumo' && b.tipo !== 'Assinatura') return;
      const d = ' ' + normCarro(b.desc) + ' ';
      const k = kw.find((x) => d.indexOf(' ' + x.k) >= 0); if (!k) return;
      const chA = d.trim(); aNome.set(chA, semParcela(b.desc)); aTipo.set(chA, k.tipo); aPal.set(chA, k.k);
      soma(aVez, chA, 1); soma(aTot, chA, b.valor);
      soma(porTipo, k.tipo, b.valor); soma(vezTipo, k.tipo, 1); soma(porMes, b.mes, b.valor);
      if (normCarro(k.tipo) === 'combustivel') soma(combMes, b.mes, b.valor);
      total += b.valor; nLanc++;
    });
    const tipos = chavesPorValor(porTipo).map((k) => ({ tipo: k, mes: porTipo.get(k) / 12, total: porTipo.get(k), pct: safeDiv(porTipo.get(k), total), qtd: vezTipo.get(k) }));
    const meses = []; for (let m = 0; m < 12; m++) { const k = somaMes(mesIni, m); meses.push({ mes: k, total: get(porMes, k), combustivel: get(combMes, k), outros: get(porMes, k) - get(combMes, k) }); }
    const aud = chavesPorValor(aTot).map((k) => ({ descricao: aNome.get(k), tipo: aTipo.get(k), palavra: aPal.get(k), vezes: aVez.get(k), total: aTot.get(k) }));
    const V = mod('Motor', 'engine.js');
    let sal = 0; try { const r = res.renda; sal = r && r.ultimoSalarioAte ? r.ultimoSalarioAte(mesFim) : 0; } catch (e) { /* */ }
    return { mesIni, mesFim, total, nLanc, mesMedio: total / 12, pctSalario: sal > 0 ? total / (sal * 12) : null, tipos, meses, auditoria: aud, temPalavras: kw.length > 0 };
  }

  const api = { calcular, planoRealizado, carro, naturezaLanc, normCarro, normTxt, semParcela };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Estrat = api;
})(typeof window !== 'undefined' ? window : globalThis);
