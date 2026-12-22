// Lembretes dentro do app (v0.69): aparecem em Pendências e na faixa do Hoje. Sem notificação no celular (o app não tem service worker).
// Cada um só existe com o dado ou o ajuste que ele usa:
//  · fatura do cartão vencendo: só cartões com dia de fechamento e vencimento (Ciclo), fatura fechada com algo em aberto, até 5 dias antes;
//  · virada do mês: só dentro da janela da Virada e com algo por fazer (o Hoje já tem a faixa própria dela);
//  · depósito da Alice: só com o "dia em que ela deposita" preenchido nas opções das caixinhas, numa caixinha com ela,
//    do dia anterior até 3 dias depois, enquanto o depósito do mês não está registrado.
(function (root) {
  'use strict';
  const mod = (nome, arq) => (typeof module !== 'undefined' && module.exports ? require('./' + arq) : root[nome]);
  const dm = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7);
  const emDias = (n) => (n === 0 ? 'hoje' : n === 1 ? 'amanhã' : 'em ' + n + ' dias');
  const nf2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const brl = (v) => 'R$ ' + nf2.format(v);
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const ANTES_FATURA = 5;

  function fatura(dados, res, hoje) {
    const Ci = mod('Ciclo', 'ciclo.js'); if (!Object.keys(Ci.config(dados)).length) return [];
    const S = (res && res.cartoes) || mod('Cartoes', 'cartoes.js').carregar(dados, hoje), r = Ci.doEstado(dados, S), out = [];
    Object.keys(r).forEach((card) => {
      const f = r[card].fechada;
      if (f && f.aberto >= 0.005 && f.diasVence >= 0 && f.diasVence <= ANTES_FATURA) out.push({ chave: 'fatura:' + card, tipo: 'lembrete', ir: 'cartoes', txt: 'Fatura do ' + card + ' vence ' + emDias(f.diasVence) + ' (' + dm(f.vence) + '): falta pagar ' + brl(f.aberto) });
    });
    return out;
  }
  function virada(dados, res, hoje) {
    const V = mod('Virada', 'virada.js'), chk = V.checklist(dados, res, hoje);
    if (!chk.janela || chk.feitos >= chk.itens.length) return [];
    return [{ chave: 'virada', tipo: 'lembrete', ir: 'virada', txt: 'Virada do mês aberta: ' + chk.feitos + ' de ' + chk.itens.length + ' feitos · ' + V.faltaTexto(chk) }];
  }
  function deposito(dados, res, hoje) {
    const o = dados.cxOpcoes || {}; if (o.dia === undefined || String(o.dia).trim() === '') return [];
    const Cx = mod('Caixinhas', 'caixinhas.js'), S = Cx.carregar(dados, res.renda, hoje), dia = S.op.diaDela;
    // v1.13 · a janela (véspera até 3 dias depois) passa da virada do mês: depósito no dia 1 avisa no último dia do mês
    // anterior, e o do dia 30 ainda cobra nos dias 1 e 2 do mês seguinte (antes os dois casos ficavam sem lembrete)
    const somaMes = (k, n) => { const t = +k.slice(0, 4) * 12 + (+k.slice(5, 7) - 1) + n; return Math.floor(t / 12) + '-' + String(t % 12 + 1).padStart(2, '0'); };
    const dn = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5;
    const dataAlvo = (k) => { const ult = new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7), 0)).getUTCDate(); return k + '-' + String(Math.min(dia, ult)).padStart(2, '0'); };
    const mesH = hoje.slice(0, 7), mes = [mesH, somaMes(mesH, 1), somaMes(mesH, -1)].find((k) => { const x = dn(hoje) - dn(dataAlvo(k)); return x >= -1 && x <= 3; });
    if (!mes) return [];
    const dAlvo = dataAlvo(mes), alvo = +dAlvo.slice(8, 10), dif = dn(hoje) - dn(dAlvo);
    const falta = S.itens.filter((i) => !i.soMinha && i.delaModo && i.delaDesde && mes >= i.delaDesde && mes >= i.criada && !S.delaRegistrado(i, mes)).map((i) => i.nome);
    if (!falta.length) return [];
    const tit = dif < 0 ? 'Alice deposita amanhã (dia ' + alvo + ')' : dif === 0 ? 'Alice deposita hoje (dia ' + alvo + ')' : 'Depósito da Alice do dia ' + alvo + ' não registrado';
    return [{ chave: 'deposito', tipo: 'lembrete', ir: 'caixinhas', txt: tit + ': ' + falta.join(', ') + ' ainda sem o depósito de ' + MESES[+mes.slice(5, 7) - 1] }];
  }
  function lista(dados, res, hoje) {
    const out = [];
    [fatura, virada, deposito].forEach((f) => { try { out.push(...f(dados, res, hoje)); } catch (e) { /* um lembrete com erro não derruba as pendências */ } });
    return out;
  }

  const api = { lista, fatura, virada, deposito };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Lembretes = api;
})(typeof window !== 'undefined' ? window : globalThis);
