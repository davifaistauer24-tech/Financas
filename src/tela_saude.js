// Tela Saúde (porte da aba "Saúde" do ModuloSaude) e o quadro "Saúde" do seletor da direita do Consolidado.
// Recebe o contexto C do app.js: { E, $, esc, brl, pct, MESES, nomeMes, mesCurto, dataBR, mudou, render }.
(function (root) {
  'use strict';
  const S_ = () => (typeof module !== 'undefined' && module.exports ? require('./saude.js') : root.Saude);
  const L_ = () => (typeof module !== 'undefined' && module.exports ? require('./liberdade.js') : root.Liberdade);
  const Pal_ = () => root.Paleta || (typeof require !== 'undefined' ? require('./graf.js').Paleta : null);

  const ler = (s) => root.Motor.lerValor(s);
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
  const st = { sel: '', cfg: false };
  const GIF = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  const r0 = (v) => (v < 0 ? '−R$ ' : 'R$ ') + new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }).format(Math.abs(v));
  const cl = (f) => Math.max(0, Math.min(1, isFinite(f) ? f : 0));
  const corDe = (al, neutro) => (neutro ? 'var(--sub)' : al ? 'var(--ruim)' : 'var(--bom)');
  const ring = (f, cor, mid) => `<svg class="sh-ring" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" class="bg"/><circle cx="20" cy="20" r="16" class="fg" style="stroke:${cor};stroke-dasharray:${(cl(f) * 100.53).toFixed(1)} 100.53"/>${mid ? `<text x="20" y="24" text-anchor="middle">${mid}</text>` : ''}</svg>`;
  const chip = (t, c) => `<span class="sh-chip ${c || ''}">${t}</span>`;
  const mini = (rot, val, c) => `<div class="sh-m"><small>${rot}</small><b class="${c || ''}">${val}</b></div>`;
  const barraH = (rot, f, cor, val, tip, i, marca) => `<div class="sh-bh" data-tip="${tip}"><span class="sh-bl">${rot}</span><div class="sh-bt"><i style="width:${(cl(f) * 100).toFixed(1)}%;background:${cor};animation-delay:${i * 90}ms"></i>${marca !== undefined ? `<u style="left:${(cl(marca) * 100).toFixed(1)}%"></u>` : ''}</div><b>${val}</b></div>`;
  const vazio = (t, C) => `<p class="sh-vazio">${t}</p>`;

  function itensDe(C, S) {
    const R = S.reserva, PA = S.parcelas, EV = S.estilo, CA = S.carteira, PO = S.poupanca, LI = S.liberdade, CD = S.cdi, l4 = LI.ok ? LI.linhas.find((x) => x.destaque) || LI.linhas[0] : null;
    return [
      { id: 'reserva', rot: 'Reserva', big: R.temRes && R.custoEss > 0 ? n1(R.mesesRes) + ' meses' : '—', sub: 'meta ' + Math.round(S.meta), al: !!R.alerta, f: R.mesesRes / S.meta, neutro: !R.temRes },
      { id: 'parcelas', rot: 'Parcelas', big: PA.pctPico >= 0 ? Math.round(PA.pctProx * 100) + '% da renda' : '—', sub: PA.pctPico >= 0 ? 'pico ' + Math.round(PA.pctPico * 100) + '%' : 'sem renda', al: !!PA.alerta, f: PA.pctPico / PA.limite, neutro: PA.pctPico < 0 },
      { id: 'estilo', rot: 'Estilo de vida', big: EV.ok ? 'custo ' + sg(EV.vc) : '—', sub: EV.ok ? 'renda ' + sg(EV.vr) : 'poucos meses', al: !!EV.alerta, f: EV.pc1 || 0, neutro: !EV.ok },
      { id: 'carteira', rot: 'Carteira', big: CA.tirOk ? (CA.curto ? p1(CA.tirPer) + ' em ' + Math.round(CA.dias) + 'd' : p1(CA.tir) + ' a.a.') : '—', sub: CA.tirOk && CA.cdiOk ? 'CDI ' + p1(CA.curto ? CA.cdiPer : CA.tirCdi) : 'sem medição', al: !!CA.alerta, f: CA.tirOk && CA.cdiOk && CA.tirCdi > 0 ? CA.tir / CA.tirCdi : 0, neutro: !CA.tirOk },
      { id: 'poupanca', rot: 'Poupança', big: PO.ok ? Math.round(PO.taxaInv * 100) + '% investido' : '—', sub: 'regra 25%', al: PO.ok && PO.taxaInv < 0.25, f: PO.ok ? PO.taxaInv / 0.25 : 0, neutro: !PO.ok },
      { id: 'liberdade', rot: 'Liberdade', big: l4 ? Math.round(l4.pct * 100) + '% da meta' : '—', sub: l4 && typeof l4.anos === 'number' ? n1(l4.anos) + ' anos' : 'a 4%', al: false, f: l4 ? l4.pct : 0, neutro: !l4 },
      { id: 'cdi', rot: 'CDI', big: CD.cdi > 0 ? p2(CD.cdi) : '—', sub: 'sua caixinha ' + Math.round(CD.pct) + '%', al: false, f: 0, neutro: true, mid: '%' }
    ];
  }

  function detReserva(C, S) {
    const R = S.reserva, brl = C.brl, esc = C.esc;
    if (!R.temRes) return vazio('Nenhuma caixinha marcada como reserva. Marque em Caixinhas e ela aparece aqui.');
    const nB = Math.max(Math.ceil(S.meta * 1.5), Math.ceil(R.mesesRes) + 1, 6), cheios = Math.floor(R.mesesRes), fr = R.mesesRes - cheios, partes = R.linhas.filter((l) => l.parte > 0).map((l) => ({ n: l.nome, v: l.parte })).concat(R.extra > 0 ? [{ n: 'Outras reservas', v: R.extra }] : []);
    const PAL = Pal_().categorias(), tot = partes.reduce((q, x) => q + x.v, 0) || 1;
    let h = `<div class="sh-blocos">${Array.from({ length: nB }, (_, i) => `<i class="${i < cheios ? 'on' : i === cheios && fr > 0.05 ? 'meio' : ''} ${i === Math.round(S.meta) - 1 ? 'meta' : ''}" style="animation-delay:${i * 45}ms;${i === cheios && fr > 0.05 ? '--f:' + (fr * 100).toFixed(0) + '%' : ''}" data-tip="${i + 1}º mês${i === Math.round(S.meta) - 1 ? ' · meta' : ''}"></i>`).join('')}</div>`;
    h += `<div class="sh-leg"><span>${n1(R.mesesRes)} de ${Math.round(S.meta)} meses (custo mínimo)</span></div>`;
    h += `<div class="sh-comp">${partes.map((x, i) => `<i style="flex:${x.v};background:${PAL[i % PAL.length]};animation-delay:${i * 80}ms" data-tip="${esc(x.n)} · ${brl(x.v)}"></i>`).join('')}</div><div class="sh-lg2">${partes.map((x, i) => `<span><i style="background:${PAL[i % PAL.length]}"></i>${esc(x.n)} <b>${r0(x.v)}</b>${R.linhas.find((l) => l.nome === x.n && l.velho) ? ' <em>saldo velho</em>' : ''}</span>`).join('')}</div>`;
    h += `<div class="sh-ms">${mini('Total', r0(R.total))}${mini('Falta', R.falta > 0 ? r0(R.falta) : 'nada', R.falta > 0 ? 'ruim' : 'ok')}${mini('Custo mínimo', r0(R.custoEss) + '/mês')}${mini('No estilo atual', n1(R.mesesEss) + ' meses')}</div>`;
    return h;
  }
  function detParcelas(C, S) {
    const PA = S.parcelas;
    if (!PA.temRenda) return vazio('Sem renda lançada para comparar.');
    const mx = Math.min(PA.limite * 1.25, Math.max(PA.pctPico * 1.35, 0.08)), perto = PA.limite / mx <= 1;
    let h = `<div class="sh-cols">${perto ? `<span class="sh-lim" style="bottom:${(PA.limite / mx * 100).toFixed(1)}%"><em>limite ${Math.round(PA.limite * 100)}%</em></span>` : ''}${PA.linhas.map((l, i) => { const f = Math.min(1, (l.pct || 0) / mx), ruim = l.pct !== null && l.pct > PA.limite;
      return `<div class="sh-col" data-tip="${C.mesCurto(l.mes)} · parcelas ${C.brl(l.parcelas)} · ${l.pct === null ? '—' : Math.round(l.pct * 100) + '% de ' + C.brl(l.renda)}"><span class="v">${l.pct === null ? '' : Math.round(l.pct * 100)}</span><i class="${ruim ? 'ruim' : ''}" style="height:${(f * 100).toFixed(1)}%;animation-delay:${i * 40}ms"></i><small>${C.mesCurto(l.mes).slice(0, 3)}</small></div>`; }).join('')}</div>`;
    h += `<div class="sh-ms">${mini('Este mês', Math.round(PA.pctProx * 100) + '%')}${mini('Pico', Math.round(PA.pctPico * 100) + '% em ' + C.mesCurto(PA.mesPico), PA.alerta ? 'ruim' : '')}${mini('Já parcelado', r0(PA.total))}</div>`;
    if (!perto) h += `<div class="sh-leg"><span>escala ampliada · limite de referência ${Math.round(PA.limite * 100)}%, bem longe</span></div>`;
    return h;
  }
  function detEstilo(C, S) {
    const EV = S.estilo;
    if (!EV.ok) return vazio('Precisa de 3 meses fechados com renda em cada janela de 12 meses.');
    const mx = Math.max(EV.c1, EV.c2, EV.r1, EV.r2) * 1.12 || 1;
    const par = (rot, a, b, cor, v, i) => `<div class="sh-par"><div class="sh-pb">${[[a, 'antes'], [b, 'agora']].map(([x, t], k) => `<div class="sh-pc" data-tip="${rot} · ${t === 'agora' ? 'últimos 12m' : '12m anteriores'} · ${C.brl(x)}/mês"><span class="v">${r0(x)}</span><i class="${t}" style="height:${(x / mx * 100).toFixed(1)}%;background:${cor};animation-delay:${(i * 2 + k) * 90}ms"></i></div>`).join('')}</div><small>${rot}</small></div>`;
    let h = `<div class="sh-pars">${par('Custo de vida', EV.c2, EV.c1, 'var(--ruim)', 0, 0)}${par('Renda', EV.r2, EV.r1, 'var(--bom)', 0, 1)}</div><div class="sh-leg"><span><i class="ant"></i>12 meses anteriores</span><span><i class="ago"></i>últimos 12 meses</span></div>`;
    h += `<div class="sh-ms">${mini('Custo', sg(EV.vc), EV.alerta ? 'ruim' : '')}${mini('Renda', sg(EV.vr))}${EV.temIpca ? mini('IPCA 12m', sg(EV.ipca)) : ''}${mini('Custo ÷ renda', EV.pc1 === null ? '—' : Math.round(EV.pc1 * 100) + '%')}</div>`;
    return h;
  }
  function detCarteira(C, S) {
    const CA = S.carteira;
    if (!S.temCarteira) return vazio(C.esc(CA.sem));
    if (!CA.tirOk) return vazio(C.esc(CA.nota || 'Sem dados para medir a TIR.') + ' <a href="#" data-sa="cfg">Abrir premissas</a>');
    const cu = !!CA.curto, quando = cu ? ' no período' : ' ao ano';   // v0.69: menos de 6 meses = variação do período
    const bs = [['Sua carteira', cu ? CA.tirPer : CA.tir, 'var(--acento)'], CA.cdiOk ? ['CDI', cu ? CA.cdiPer : CA.tirCdi, 'var(--sub)'] : null, CA.ipcaOk ? ['IPCA', cu ? CA.ipcaPer : CA.tirIpca, 'var(--aviso)'] : null].filter(Boolean), mx = Math.max(...bs.map((x) => Math.abs(x[1])), 0.01) * 1.1;
    let h = bs.map(([r, v, c], i) => barraH(r, Math.abs(v) / mx, v < 0 ? 'var(--ruim)' : c, p1(v), r + ' · ' + p1(v) + quando, i)).join('');
    const realV = cu ? CA.realPer : CA.real;
    h += `<div class="sh-ms">${realV !== null && realV !== undefined ? mini('Real (acima da inflação)', p1(realV), realV < 0 ? 'ruim' : 'ok') : ''}${mini('Ganho', r0(CA.ganho))}${mini('Valor hoje', r0(CA.atual))}${CA.cdiOk ? mini('Vs. tudo no CDI', (CA.difCdi < 0 ? '−' : '+') + r0(Math.abs(CA.difCdi)).replace('−', ''), CA.difCdi < 0 ? 'ruim' : 'ok') : ''}</div>`;
    return h + (CA.nota ? `<p class="sh-nota">${C.esc(CA.nota)}</p>` : '');
  }
  function detPoupanca(C, S) {
    const PO = S.poupanca;
    if (!PO.ok) return vazio('Sem renda lançada nos últimos 12 meses.');
    const mx = Math.max(PO.taxa, 0.25, PO.taxaInv) * 1.15;
    let h = barraH('Investido', PO.taxaInv / mx, PO.taxaInv < 0.25 ? 'var(--ruim)' : 'var(--bom)', Math.round(PO.taxaInv * 100) + '%', 'Aportes ÷ renda', 0, 0.25 / mx) + barraH('Com caixinhas', PO.taxa / mx, 'var(--acento)', Math.round(PO.taxa * 100) + '%', 'Aportes + caixinhas ÷ renda', 1, 0.25 / mx);
    h += `<div class="sh-leg"><span><u></u>regra: 25% da renda</span></div><div class="sh-ms">${mini('Renda 12m', r0(PO.renda))}${mini('Guardado 12m', r0(PO.poupado))}${mini('Meses', PO.nMeses)}</div>`;
    return h;
  }
  function detLiberdade(C, S) {
    const LI = S.liberdade;
    if (!LI.ok) return vazio('Preencha as premissas da Liberdade. <a href="#" data-ir="liberdade">Abrir</a>');
    let h = LI.linhas.map((l, i) => barraH(l.rot, l.pct, l.destaque ? 'var(--acento)' : 'color-mix(in srgb, var(--acento) 55%, var(--card))', Math.round(l.pct * 100) + '%', 'Retirada ' + l.rot + ' · meta ' + C.brl(l.meta) + (typeof l.anos === 'number' ? ' · ' + n1(l.anos) + ' anos' : ''), i, 1)).join('');
    return h + `<div class="sh-ms">${LI.linhas.map((l) => mini('Meta a ' + l.rot, r0(l.meta))).join('')}</div><p class="sh-nota"><a href="#" data-ir="liberdade">Abrir a Liberdade financeira</a></p>`;
  }
  function detCdi(C, S) {
    const CD = S.cdi;
    if (!(CD.cdi > 0)) return vazio('Sem CDI guardado: importe o Gastos.xlsm de novo.');
    const mx = CD.cdi * 1.1;
    let h = CD.faixas.map((f, i) => barraH(f.faixa, f.liq / mx, 'var(--acento)', p2(f.liq), 'Líquida após IR de ' + p1(f.ir), i)).join('');
    return h + `<div class="sh-ms">${mini('CDI hoje', p2(CD.cdi))}${CD.c12ok ? mini('CDI 12m', p2(CD.c12)) : ''}${CD.ipcaOk ? mini('IPCA 12m', p2(CD.ipca)) : ''}</div><p class="sh-nota">Taxa líquida ao ano, para o prazo do dinheiro guardado.</p>`;
  }

  function cfgBox(C, S) {
    const P = S.P, R = S.reserva, CD = S.cdi, CA = S.carteira, D = C.E.dados;
    const c = (rot, campoHtml) => `<label class="sh-c"><span>${rot}</span>${campoHtml}</label>`;
    return `<section class="sh-cfg"><div class="sh-ct"><b>Premissas</b><button class="sh-x" data-sa="cfg" aria-label="Fechar">×</button></div><div class="sh-cg">
      ${c('Meta da reserva (meses)', campo('mesesMeta', String(P.mesesMeta).replace('.', ','), '6'))}
      ${c('Outras reservas (R$)', campo('extra', R.extra ? num2(R.extra) : '', '0'))}
      ${c('Caixinha rende (% do CDI)', campo('pctCdi', num2(CD.pct), '100'))}
      ${S.temCarteira ? c('Valor da carteira hoje (R$)', S_().carteiraSomada(D) ? `<b class="sh-soma">${C.brl(CA.atual)}</b>` : campo('carteiraHoje', num2(CA.atual), '0')) + c('Data-base da carteira', campo('baseData', CA.baseData || '', '', 'date')) + c('Valor na data-base (R$)', campo('baseValor', CA.baseValor ? num2(CA.baseValor) : '', '0')) : ''}
    </div><small class="sh-ch">Meta: CLT 6 meses, autônomo 12. Data-base só se havia carteira antes do histórico.${S.temCarteira && S_().carteiraSomada(D) ? ' O valor da carteira é a soma dos ativos e muda na Carteira.' : ''}</small></section>`;
  }

  function tela(C) {
    const E = C.E, esc = C.esc;
    if (!E.res) return '';
    const D = E.dados;
    let h = '<div class="sl sh">';
    if (!D.saude && !D.cdi && !D.carteira) return h + '<h1 class="sl-t">Saúde financeira</h1><div class="msg" data-ir="config">Dados importados antes da Saúde: importe o Gastos.xlsm de novo (Config) para trazer a carteira, o CDI e as premissas.</div></div>';
    const S = calc(C), it = itensDe(C, S), al = it.filter((x) => x.al);
    if (!it.some((x) => x.id === st.sel)) st.sel = (al[0] || it[0]).id;
    h += `<div class="sh-top"><h1 class="sl-t">Saúde financeira</h1><button class="sh-gear ${st.cfg ? 'on' : ''}" data-sa="cfg" aria-label="Premissas"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></button></div>`;
    if (st.cfg) h += cfgBox(C, S);
    // v0.79 · um pedaço do anel por checagem: girar a bolinha (ou tocar num pedaço) abre o detalhe daquela checagem
    const jseg = esc(JSON.stringify({ it: it.map((x) => [x.id, x.rot, x.al ? 1 : 2]), sel: st.sel }));
    h += `<section class="sh-hero ${al.length ? 'aten' : 'ok'}"><span class="mi-seg-w" data-mi="seg" data-alvo="sa" data-j="${jseg}" tabindex="0" role="slider" aria-label="Checagens: gire a bolinha ou use as setas e Enter para abrir uma"><span class="sh-dot"></span></span><div><b>${al.length ? al.length + (al.length > 1 ? ' pontos de atenção' : ' ponto de atenção') : 'Tudo em ordem'}</b>${al.length ? `<div class="sh-pend">${al.map((x) => `<button data-sa="sel:${x.id}">${x.rot}</button>`).join('')}</div>` : `<small>${esc(S.indicesTxt)}</small>`}</div></section>`;
    h += `<div class="sh-tiles">${it.map((x, i) => `<button class="sh-t ${x.id === st.sel ? 'sel' : ''} ${x.al ? 'al' : ''}" data-sa="sel:${x.id}" style="animation-delay:${i * 40}ms">${ring(x.f, corDe(x.al, x.neutro), x.mid)}<span class="sh-tx"><small>${x.rot}</small><b>${esc(x.big)}</b><em>${esc(x.sub)}</em></span></button>`).join('')}</div>`;
    const cur = it.find((x) => x.id === st.sel), det = { reserva: detReserva, parcelas: detParcelas, estilo: detEstilo, carteira: detCarteira, poupanca: detPoupanca, liberdade: detLiberdade, cdi: detCdi }[st.sel];
    h += `<section class="sh-det" key="${st.sel}"><div class="sh-dt"><h2>${cur.rot}</h2>${cur.al ? chip('atenção', 'ruim') : chip('ok', 'ok')}</div>${det(C, S)}</section>`;
    return h + `<img class="pp-gancho" src="${GIF}" onload="TelaSaude.depois()"></div>`;
  }
  function depois() { const t = document.querySelector('.sh-t.sel'); if (t && t.scrollIntoView) t.scrollIntoView({ inline: 'center', block: 'nearest' }); }
  function acao(C, a) {
    if (a === 'cfg') st.cfg = !st.cfg;
    else if (a.startsWith('sel:')) st.sel = a.slice(4);
    else return false;
    C.render(); return true;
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

  const api = { tela, resumoConsolidado, entrada, calc, acao, depois };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TelaSaude = api;
})(typeof window !== 'undefined' ? window : globalThis);
