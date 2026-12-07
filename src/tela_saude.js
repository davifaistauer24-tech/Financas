// Tela Saúde (porte da aba "Saúde" do ModuloSaude) e o quadro "Saúde" do seletor da direita do Consolidado.
// Recebe o contexto C do app.js: { E, $, esc, brl, pct, MESES, nomeMes, mesCurto, dataBR, mudou, render }.
(function (root) {
  'use strict';
  const S_ = () => (typeof module !== 'undefined' && module.exports ? require('./saude.js') : root.Saude);
  const L_ = () => (typeof module !== 'undefined' && module.exports ? require('./liberdade.js') : root.Liberdade);

  const ler = (s) => { s = String(s === undefined || s === null ? '' : s).trim().replace(/\s|R\$|%/g, ''); if (s === '') return NaN; if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); const n = Number(s); return isFinite(n) ? n : NaN; };
  const n1 = (x) => x.toFixed(1).replace('.', ','), p1 = (x) => (x * 100).toFixed(1).replace('.', ',') + '%', p2 = (x) => (x * 100).toFixed(2).replace('.', ',') + '%';
  const num2 = (x) => String(Math.round(x * 100) / 100).replace('.', ',');
  const sg = (x) => (x >= 0 ? '+' : '−') + (Math.abs(x) * 100).toFixed(1).replace('.', ',') + '%';

  function calc(C) { return S_().calcular(C.E.dados, C.E.res, C.E.hoje); }
  const campo = (nome, valor, ph, tipo) => `<input class="campo-am" ${tipo === 'date' ? 'type="date"' : 'inputmode="decimal"'} data-sain="${nome}" value="${valor}" placeholder="${ph || ''}">`;
  const lin = (rot, val, nota, extra) => `<div class="sl-lin${extra || ''}"><span>${rot}</span><span class="v">${val}</span>${nota ? `<small>${nota}</small>` : ''}</div>`;
  const kpi = (c) => `<div class="kpi"><div class="rot">${c.rot}</div><div class="val ${c.alerta ? 'ruim' : ''}">${c.txt}</div><div class="det">${c.det}</div></div>`;

  // ---------- quadro do Consolidado (seletor da direita) ----------
  function resumoConsolidado(C) {
    if (!C.E.dados.saude && !C.E.dados.cdi && !C.E.dados.carteira) return '<h2>Saúde financeira</h2><p class="det">Importe o Gastos.xlsm de novo (Config) para trazer a carteira, o CDI e as premissas da Saúde.</p>';
    const S = calc(C);
    let h = `<h2>Saúde financeira</h2><div class="sub ${S.alerta ? 'ruim' : ''}">${C.esc(S.resumo)}</div><div class="sl-mini">${S.cards.map(kpi).join('')}</div>`;
    h += `<div class="decomp" style="margin-top:8px">`;
    if (S.poupanca.ok) h += `<div><span>Taxa de investimento (12 meses)</span><span class="${S.poupanca.taxaInv < 0.25 ? 'ruim' : ''}">${(S.poupanca.taxaInv * 100).toFixed(0)}%</span></div><div><span>Poupança com caixinhas</span><span>${(S.poupanca.taxa * 100).toFixed(0)}%</span></div>`;
    if (S.liberdade.ok) { const l = S.liberdade.linhas.find((x) => x.destaque); h += `<div><span>Liberdade a 4% (meta ${C.brl(l.meta)})</span><span>${(l.pct * 100).toFixed(0)}% · ${typeof l.anos === 'number' ? n1(l.anos) + ' anos' : '—'}</span></div>`; }
    return h + `</div><p class="det" style="margin-top:8px"><a href="#" data-ir="saude">Abrir a Saúde completa</a> · <a href="#" data-ir="liberdade">Liberdade</a></p>`;
  }

  // ---------- tela ----------
  function tela(C) {
    const E = C.E, esc = C.esc, brl = C.brl;
    if (!E.res) return '';
    const D = E.dados;
    let h = '<div class="sl"><a href="#" class="so-mobile" data-ir="mais">‹ Mais</a>';
    if (!D.saude && !D.cdi && !D.carteira) return h + '<h1 class="sl-t">Saúde financeira</h1><div class="msg" data-ir="config">Dados importados antes da Saúde: importe o Gastos.xlsm de novo (Config) para trazer a carteira, o CDI e as premissas.</div></div>';
    const S = calc(C), R = S.reserva, PA = S.parcelas, EV = S.estilo, CA = S.carteira, CD = S.cdi, LI = S.liberdade, PO = S.poupanca, P = S.P;
    h += `<h1 class="sl-t">Saúde financeira</h1><div class="det">${esc(S.indicesTxt)}  ·  campos amarelos são seus; CDI e IPCA são os da última importação do Gastos.xlsm</div>`;
    h += `<div class="kpis sl-kpis" style="margin-top:8px">${S.cards.map(kpi).join('')}</div><div class="sl-grade"><div class="sl-col">`;

    // 1. Reserva de emergência
    h += '<section class="painel"><h2>Reserva de emergência</h2><div class="sub">meses de custo de vida guardados; só a sua parte</div><div class="rolar"><table><thead><tr><th>Caixinha marcada</th><th>Sua parte hoje</th><th>Saldo do app em</th><th></th></tr></thead><tbody>';
    if (R.linhas.length) R.linhas.forEach((l) => { h += `<tr><td>${esc(l.nome)}</td><td>${l.parte === null ? '—' : C.brl(l.parte)}</td><td>${l.saldoEm ? C.dataBR(l.saldoEm) : ''}</td><td>${l.nota ? l.nota : l.velho ? '<span class="aviso">saldo velho</span>' : ''}</td></tr>`; });
    else h += '<tr><td colspan="4">nenhuma caixinha marcada <small>(marque em Caixinhas > Geral)</small></td></tr>';
    h += '</tbody></table></div><div class="sl-lins">';
    h += lin('Outras reservas (R$)', campo('extra', R.extra ? num2(R.extra) : '', '0'), 'conta, Tesouro Selic... (você digita)');
    h += lin('<b>Reserva total</b>', `<b>${brl(R.total)}</b>`);
    h += lin('Custo de vida hoje (R$/mês)', brl(R.custoMedio), esc(R.notaVida));
    h += lin('Custo mínimo (R$/mês)', brl(R.custoEss), esc(R.notaMin));
    h += lin('Meses na média', R.nMeses, 'ajuste em Config > Custo de vida');
    h += lin('<b>Meses cobertos</b>', `<b class="${R.mesesRes < S.meta ? 'ruim' : ''}">${n1(R.mesesRes)} meses</b>`, 'no custo mínimo (se perder o emprego)');
    h += lin('Meses no estilo atual', n1(R.mesesEss) + ' meses', 'sem cortar nada');
    h += lin('Meta (meses)', campo('mesesMeta', String(P.mesesMeta).replace('.', ','), '6'), 'CLT: 6 · autônomo/PJ: 12');
    h += lin('Falta para a meta', brl(R.falta), esc(R.metaTxt));
    h += '</div>';
    if (R.semSaldo) h += `<p class="det">Sem saldo do app (fora da soma): ${esc(R.semSaldo)}</p>`;
    h += '</section>';

    // 2. Parcelas x renda
    h += `<section class="painel"><h2>Parcelas x renda</h2><div class="sub">próximos 12 meses: parcelas já lançadas ÷ renda do mês; limite de referência ${(PA.limite * 100).toFixed(0)}%</div><div class="rolar"><table><thead><tr><th>Mês</th><th>Parcelas</th><th>Renda</th><th>% da renda</th></tr></thead><tbody>`;
    PA.linhas.forEach((l) => { h += `<tr><td>${C.mesCurto(l.mes)}</td><td>${brl(l.parcelas)}</td><td>${brl(l.renda)}</td><td class="${l.pct !== null && l.pct > PA.limite ? 'ruim' : ''}">${l.pct === null ? '—' : Math.round(l.pct * 100) + '%'}</td></tr>`; });
    h += `</tbody></table></div>${lin('Total já parcelado', brl(PA.total), 'nos 12 meses')}<p class="det">Renda futura: aba Renda; mês sem lançamento repete a última renda.</p></section>`;

    // 3. Inflação do estilo de vida
    h += `<section class="painel"><h2>Inflação do estilo de vida</h2><div class="sub">médias por mês: últimos 12 meses fechados x os 12 anteriores</div><div class="rolar"><table><thead><tr><th></th><th>Últimos 12m</th><th>12m anteriores</th><th>Variação</th></tr></thead><tbody>
      <tr><td>Custo de vida (R$/mês)</td><td>${brl(EV.c1)}</td><td>${brl(EV.c2)}</td><td class="${EV.ok && EV.vc > EV.vr + 0.005 ? 'ruim' : ''}">${EV.ok ? sg(EV.vc) : '—'}</td></tr>
      <tr><td>Renda (R$/mês)</td><td>${brl(EV.r1)}</td><td>${brl(EV.r2)}</td><td>${EV.ok ? sg(EV.vr) : '—'}</td></tr>
      <tr><td>Custo ÷ renda</td><td>${EV.pc1 === null ? '' : Math.round(EV.pc1 * 100) + '%'}</td><td>${EV.pc2 === null ? '' : Math.round(EV.pc2 * 100) + '%'}</td><td></td></tr>
      <tr><td>Meses usados</td><td>${EV.n1}</td><td>${EV.n2}</td><td></td></tr>
      <tr><td>IPCA 12 meses (inflação oficial)</td><td></td><td></td><td>${EV.temIpca ? sg(EV.ipca) : '—'}</td></tr></tbody></table></div><p class="det">${esc(EV.nota)}</p></section>`;
    h += '</div><div class="sl-col">';

    // 4. Rentabilidade da carteira
    h += '<section class="painel"><h2>Rentabilidade da carteira</h2><div class="sub">TIR das compras (Carteira_Compras) + valor de hoje, contra CDI e IPCA nas mesmas datas</div>';
    if (!S.temCarteira) h += `<p class="det">${esc(CA.sem)}</p>`;
    else {
      h += '<div class="sl-lins">';
      h += lin('Data-base', campo('baseData', CA.baseData || '', '', 'date'), 'início da medição (opcional)');
      h += lin('Valor da carteira na data-base', campo('baseValor', CA.baseValor ? num2(CA.baseValor) : '', '0'), CA.precisaBase ? 'necessário: há posição anterior ao histórico' : 'deixe vazio se a carteira começou no histórico');
      h += lin('Compras no período', brl(CA.aportes), 'Carteira_Compras');
      h += lin('Valor de hoje', campo('carteiraHoje', num2(CA.atual), '0'), D.carteira.manual ? 'digitado por você' : 'soma da aba Carteira na importação de ' + C.dataBR(D.carteira.em || '') + ' (o app não tem cotações: digite para atualizar)');
      if (CA.ganho !== undefined) {
        h += lin('Ganho (R$)', brl(CA.ganho));
        h += lin('<b>TIR da carteira (ao ano)</b>', CA.tirOk ? `<b class="${CA.tirRuim ? 'ruim' : ''}">${p1(CA.tir)}</b>` : '—', 'período de ' + CA.dias + ' dias');
        h += lin('CDI no mesmo período (ao ano)', CA.cdiOk ? p1(CA.tirCdi) : '—', CA.cdiOk ? '' : 'sem CDI do período: importe de novo');
        h += lin('IPCA no mesmo período (ao ano)', CA.ipcaOk ? p1(CA.tirIpca) : '—');
        h += lin('TIR real (acima do IPCA)', CA.real !== null ? p1(CA.real) : '—');
        h += lin('Se tudo tivesse ido para o CDI', CA.cdiOk ? brl(CA.fvCdi) : '—', CA.cdiOk ? 'diferença: ' + (CA.difCdi < 0 ? '−' : '') + brl(Math.abs(CA.difCdi)).replace('−', '') : '');
      }
      h += '</div>';
      if (CA.nota) h += `<p class="det">${esc(CA.nota)}</p>`;
    }
    h += '</section>';

    // 5. CDI e taxa das caixinhas
    h += `<section class="painel"><h2>CDI e taxa das caixinhas</h2><div class="sub">Banco Central (SGS 12); IR regressivo sobre o rendimento</div><div class="sl-lins">`;
    h += lin('CDI hoje (ao ano)', CD.cdi > 0 ? p2(CD.cdi) : '—', CD.cdi > 0 ? 'taxa de ' + C.dataBR(CD.quando) : 'importe o Gastos.xlsm de novo');
    h += lin('CDI acumulado 12 meses', CD.c12ok ? p2(CD.c12) : '—');
    h += lin('IPCA 12 meses', CD.ipcaOk ? p2(CD.ipca) : '—');
    h += lin('Sua caixinha rende (% do CDI)', campo('pctCdi', num2(CD.pct), '100'), 'ex.: 100, 102, 110');
    h += '</div><div class="rolar"><table><thead><tr><th>Dinheiro guardado há</th><th>IR</th><th>Líquida a.a.</th></tr></thead><tbody>';
    CD.faixas.forEach((f) => { h += `<tr><td>${f.faixa}</td><td>${p1(f.ir)}</td><td>${f.liq === null ? '—' : p2(f.liq)}</td></tr>`; });
    h += '</tbody></table></div><p class="det">Use a líquida na engrenagem de cada caixinha (botão "Pelo CDI") ou na taxa geral (Exibição).</p></section>';

    // 6. Liberdade com 3 taxas de retirada
    h += '<section class="painel"><h2>Liberdade: taxa de retirada</h2><div class="sub">quanto precisa juntar para viver de renda, por taxa</div>';
    if (!LI.ok) h += '<p class="det">Preencha as premissas da Liberdade.</p>';
    else {
      h += '<div class="rolar"><table><thead><tr><th>Retirada ao ano</th><th>Meta</th><th>% do caminho</th><th>Anos até a meta</th></tr></thead><tbody>';
      LI.linhas.forEach((l) => { h += `<tr${l.destaque ? ' style="font-weight:700"' : ''}><td>${l.rot}</td><td>${brl(l.meta)}</td><td>${Math.round(l.pct * 100)}%</td><td>${typeof l.anos === 'number' ? n1(l.anos) : '—'}</td></tr>`; });
      h += `</tbody></table></div><p class="det">4% vem de estudos com 30 anos de retirada (EUA). Aposentadoria cedo e longa: 3,5% é mais seguro.</p><p class="det">${esc(LI.resumo)} · <a href="#" data-ir="liberdade">abrir a Liberdade</a></p>`;
    }
    h += '</section>';

    // 7. Poupança
    h += '<section class="painel"><h2>Poupança</h2><div class="sub">últimos 12 meses fechados: o que ficou guardado ÷ renda</div>';
    if (!PO.ok) h += '<p class="det">Sem renda lançada nos últimos 12 meses.</p>';
    else h += '<div class="sl-lins">' + lin('Renda (12 meses)', brl(PO.renda), PO.nMeses + ' meses com renda') + lin('Guardado (12 meses)', brl(PO.poupado), 'investimentos + caixinhas, sem os resgates') +
      lin('<b>Taxa de investimento</b>', `<b class="${PO.taxaInv < 0.25 ? 'ruim' : ''}">${Math.round(PO.taxaInv * 100)}%</b>`, 'aportes ÷ renda (como o cartão); a sua regra é 25%') + lin('Poupança com caixinhas', Math.round(PO.taxa * 100) + '%', 'aportes + caixinhas (viagem, carro, casa...) ÷ renda') + '</div>';
    h += '</section></div></div></div>';
    return h;
  }

  // campos amarelos (change): grava em dados.saude e recalcula
  function entrada(C, el) {
    const k = el.dataset.sain, Sa = S_(), D = C.E.dados, v = el.value;
    if (k === 'extra') { const x = v.trim() === '' ? 0 : ler(v); if (!isFinite(x) || x < 0) { C.render(); return true; } Sa.definir(D, 'extra', x); }
    else if (k === 'mesesMeta') { const x = ler(v); if (!(x >= 1 && x <= 60)) { C.render(); return true; } Sa.definir(D, 'mesesMeta', x); }
    else if (k === 'pctCdi') { const x = ler(v); if (!(x > 0 && x <= 300)) { C.render(); return true; } Sa.definir(D, 'pctCdi', x); }
    else if (k === 'baseData') { if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) { C.render(); return true; } Sa.definir(D, 'baseData', v || ''); }
    else if (k === 'baseValor') { const x = v.trim() === '' ? 0 : ler(v); if (!isFinite(x) || x < 0) { C.render(); return true; } Sa.definir(D, 'baseValor', x); }
    else if (k === 'carteiraHoje') { const x = ler(v); if (!isFinite(x) || x < 0) { C.render(); return true; } Sa.definirCarteira(D, x, C.E.hoje); }
    else return false;
    C.mudou();
    return true;
  }

  const api = { tela, resumoConsolidado, entrada, calc };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TelaSaude = api;
})(typeof window !== 'undefined' ? window : globalThis);
