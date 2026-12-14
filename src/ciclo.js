// Ciclo real da fatura do cartão (v0.69): dia de fechamento e dia de vencimento por cartão, opcionais.
// Sem os dois dias, nada muda: o app segue somando a fatura pelo mês da compra (competência).
// Guardado em dados.cartoesCiclo = { BTG: { fecha: 5, vence: 12 } } (campo novo, opcional).
// Regras: a compra feita NO dia do fechamento já entra na fatura seguinte (por isso ele é o "melhor dia de compra");
// dia que não existe no mês (31 em abril, 30 em fevereiro) vira o último dia do mês; o vencimento cai no mesmo mês
// do fechamento quando o dia dele é maior que o do fechamento, senão no mês seguinte.
(function (root) {
  'use strict';
  const pad = (n) => String(n).padStart(2, '0');
  const somaMes = (k, n) => { const t = +k.slice(0, 4) * 12 + (+k.slice(5, 7) - 1) + n; return Math.floor(t / 12) + '-' + pad((t % 12) + 1); };
  const ultimoDia = (k) => new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7), 0)).getUTCDate();
  const dataNoMes = (k, dia) => k + '-' + pad(Math.min(Math.max(1, dia), ultimoDia(k)));
  const diaOk = (v) => Number.isInteger(v) && v >= 1 && v <= 31;
  const eqi = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();
  const r2 = (x) => Math.round(x * 100) / 100;
  const dias = (a, b) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 864e5);

  // ciclos válidos guardados (os dois dias preenchidos)
  function config(dados) {
    const c = (dados && dados.cartoesCiclo) || {}, out = {};
    Object.keys(c).forEach((k) => { const x = c[k] || {}; if (diaOk(+x.fecha) && diaOk(+x.vence)) out[k] = { fecha: +x.fecha, vence: +x.vence }; });
    return out;
  }
  function doCartao(dados, card) { const c = config(dados), k = Object.keys(c).find((x) => eqi(x, card)); return k ? c[k] : null; }
  // grava um dia ('fecha' ou 'vence'); vazio apaga. Devolve '' ou a mensagem de erro
  function definir(dados, card, campo, valor) {
    if (campo !== 'fecha' && campo !== 'vence') return 'Campo desconhecido.';
    const s = String(valor === null || valor === undefined ? '' : valor).trim();
    const v = s === '' ? null : Number(s);
    if (v !== null && !diaOk(v)) return 'Use um dia de 1 a 31.';
    dados.cartoesCiclo = dados.cartoesCiclo || {};
    const k = Object.keys(dados.cartoesCiclo).find((x) => eqi(x, card)) || card;
    const x = Object.assign({}, dados.cartoesCiclo[k]);
    if (v === null) delete x[campo]; else x[campo] = v;
    if (x.fecha === undefined && x.vence === undefined) delete dados.cartoesCiclo[k]; else dados.cartoesCiclo[k] = x;
    if (!Object.keys(dados.cartoesCiclo).length) delete dados.cartoesCiclo;
    return '';
  }

  // a fatura em que cai uma compra feita em "data": { ini (1º dia), fecha (dia do fechamento, já é da próxima), vence, chave }
  function faturaDe(data, cfg) {
    const mes = data.slice(0, 7), c = dataNoMes(mes, cfg.fecha);
    const fecha = data < c ? c : dataNoMes(somaMes(mes, 1), cfg.fecha);
    const mf = fecha.slice(0, 7), ini = dataNoMes(somaMes(mf, -1), cfg.fecha);
    const vence = dataNoMes(cfg.vence > cfg.fecha ? mf : somaMes(mf, 1), cfg.vence);
    return { ini, fecha, vence, chave: vence.slice(0, 7) };
  }
  function somaDias(iso, n) { return new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + n)).toISOString().slice(0, 10); }

  // onde o cartão está hoje: fatura fechada esperando pagamento (até o vencimento), a atual (aberta), a próxima e o melhor dia
  function estado(hoje, cfg) {
    const atual = faturaDe(hoje, cfg), ant = faturaDe(somaDias(atual.ini, -1), cfg), proxima = faturaDe(atual.fecha, cfg);
    const fechada = ant.vence >= hoje ? ant : null;
    const melhorDia = hoje === atual.ini ? hoje : atual.fecha;
    return { atual, proxima, fechada, melhorDia, hojeMelhor: melhorDia === hoje, diaMelhor: cfg.fecha };
  }
  // totais de cada fatura com as compras do cartão: [{ data, valor, pago }]
  function resumo(compras, hoje, cfg) {
    const e = estado(hoje, cfg);
    const soma = (f) => { if (!f) return null; let total = 0, aberto = 0, n = 0; compras.forEach((x) => { if (x.data >= f.ini && x.data < f.fecha) { total += +x.valor || 0; aberto += (+x.valor || 0) - (+x.pago || 0); n++; } }); return Object.assign({}, f, { total: r2(total), aberto: r2(aberto), n, diasVence: dias(f.vence, hoje), diasFecha: dias(f.fecha, hoje) }); };
    return { atual: soma(e.atual), proxima: soma(e.proxima), fechada: soma(e.fechada), melhorDia: e.melhorDia, hojeMelhor: e.hojeMelhor, diaMelhor: e.diaMelhor };
  }
  // para o app: o resumo de cada cartão com ciclo, a partir do estado de Cartoes.carregar (S.compras: { card, data, valor, pago })
  function doEstado(dados, S) {
    const cf = config(dados), out = {};
    if (!S) return out;
    S.cartoes.forEach((card) => { const k = Object.keys(cf).find((x) => eqi(x, card)); if (k) out[card] = resumo(S.compras.filter((x) => eqi(x.card, card)), S.hoje, cf[k]); });
    return out;
  }

  const api = { config, doCartao, definir, faturaDe, estado, resumo, doEstado, dataNoMes };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Ciclo = api;
})(typeof window !== 'undefined' ? window : globalThis);
