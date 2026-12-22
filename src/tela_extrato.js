// Extrato (lista de lançamentos): cada lançamento ganha tipo, ícone e cor (consumo, assinatura, parcela, pago por caixinha, caixinha, investimento); faixa de composição do mês que também filtra; lista por dia; filtros num botão só (v0.60); Renda agrupada por mês. Contexto C do app.js: { E, $, esc, brl, pct, MESES, nomeMes, mesCurto, dataBR, mudou, render }.
(function (root) {
  'use strict';
  const nf2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  // v1.16 · valor gravado em texto ("12,50") conta como o motor conta (+valor || 0), sem virar R$ NaN
  const rs2 = (v) => { v = Math.round((+v || 0) * 100) / 100; return (v < 0 ? '−R$ ' : 'R$ ') + nf2.format(Math.abs(v)); };
  const rs0 = (v) => { v = Math.round(+v || 0); return (v < 0 ? '−R$ ' : 'R$ ') + new Intl.NumberFormat('pt-BR').format(Math.abs(v)); };
  const sv = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

  // Tipos na ordem em que aparecem na faixa.
  const TIPOS = [
    { k: 'consumo', t: 'Consumo', cor: 'var(--acento)', ic: sv('<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>') },
    { k: 'assin', t: 'Assinaturas', cat: 2, ic: sv('<path d="m17 3 3 3-3 3"/><path d="M4 11V9a3 3 0 0 1 3-3h13"/><path d="m7 21-3-3 3-3"/><path d="M20 13v2a3 3 0 0 1-3 3H4"/>') },
    { k: 'parcela', t: 'Parcelas', cat: 1, ic: sv('<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>') },
    { k: 'pagocx', t: 'Pago por caixinha', cat: 4, ic: sv('<path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="m4 7 11-3v3"/><circle cx="16" cy="13.5" r="1"/>') },
    { k: 'caixa', t: 'Caixinhas', cat: 3, ic: sv('<path d="M4 9h16v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/><path d="M3 5h18v4H3z"/><path d="M10 13h4"/>') },
    { k: 'invest', t: 'Investimentos', cat: 5, ic: sv('<path d="m4 18 5.5-6 3.5 3 7-8"/><path d="M15 7h5v5"/>') },
  ];
  // v0.69: as cores vêm da paleta única de categorias (graf.js), clara ou escura conforme o tema; consumo fica com o destaque
  const Pal_ = () => root.Paleta || (typeof require !== 'undefined' ? require('./graf.js').Paleta : null);
  TIPOS.forEach((x) => {
    Object.defineProperty(x, 'cor', { get: () => (x.cat === undefined ? 'var(--acento)' : Pal_().cor(x.cat)), enumerable: true });
    Object.defineProperty(x, 'sobre', { get: () => (x.cat === undefined ? 'var(--acento-txt)' : Pal_().sobre(Pal_().cor(x.cat))), enumerable: true });
  });
  const POR_K = {}; TIPOS.forEach((x) => { POR_K[x.k] = x; });
  const ICO_RENDA = sv('<path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M5 20h14"/>');

  // Tipo visual de um lançamento (base = E.res.base.g[i]).
  function tipoDe(base) {
    if (base.tipo === 'Aporte' || base.tipo === 'Resgate') return 'invest';
    if (base.tipo === 'Caixinha' || base.tipo === 'Resgate de caixinha') return 'caixa';
    if (base.tipo === 'Assinatura') return 'assin';
    if (base.pagoCx) return 'pagocx';                         // pago com caixinha vence parcela (Motor.natureza)
    if (base.parcela) return 'parcela';
    return 'consumo';
  }
  // Observação sem os códigos que o app/planilha escreve (parc:, grupo:, planejado:, caixinha:, cobre:).
  function obsLimpa(obs) {
    return String(obs || '').split(/[;\n\r]/).map((s) => s.trim()).filter((s) => s && !/^(parc|grupo|planejado|caixinha|id)\s*[:#]/i.test(s))
      .map((s) => s.replace(/^cobre\s*:\s*/i, 'cobre ').replace(/transferido em (\d{2}\/\d{2})\/\d{4}/i, 'transferido $1')).join(' · ');
  }
  function parcelaDe(desc) {
    const m = String(desc || '').match(/\(\s*(\d{1,3})\s*\/\s*(\d{1,3})\s*\)/);
    return m ? { n: +m[1], t: +m[2], base: String(desc).replace(m[0], '').trim() } : null;
  }
  const SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const diaSem = (iso) => SEM[new Date(iso + 'T12:00:00Z').getUTCDay()];
  const dm = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7);

  function linha(C, it, i) {
    const esc = C.esc, { g, idx, base, tp } = it, T = POR_K[tp], p = tp === 'parcela' ? parcelaDe(g.desc) : null;
    const prev = base.status === 2, fut = base.status === 1 && !prev, saida = +g.valor < 0;
    const nat = base.natureza;
    const prec = tp === 'consumo' || tp === 'pagocx' || tp === 'parcela' ? (nat === 'Essencial' ? '<span class="ex-pl ess" data-tip="Precisava: sim">essencial</span>' : nat === 'Escolha' ? '<span class="ex-pl esc" data-tip="Precisava: não">escolha</span>' : nat === 'Pendente' ? '<span class="ex-pl pend" data-tip="Sem resposta em Precisava?">precisava?</span>' : '') : '';
    const grupo = it.grupo && (tp === 'consumo' || tp === 'pagocx' || tp === 'parcela') ? `<span class="ex-pl gr">${esc(it.grupo)}</span>` : '';
    const forma = g.forma || 'Dinheiro';
    const cxNome = tp === 'pagocx' ? root.Motor.caixinhaQuePagou(g) : '';
    // v0.97 · forma de pagamento e categoria viram ícone (o texto só fica onde o ícone não diz tudo)
    const IS = root.IconesSvg;
    const fk = IS ? IS.porNome(forma, 'dinheiro') : '';
    // PIX, dinheiro, assinatura e investimento: só o ícone; cartão: ícone + nome do cartão; o resto (ex.: caixinha) leva o nome
    const soIc = { pix: 1, dinheiro: 1, assin: 1, invest: 1 };
    const fNome = /^cart[aã]o\s+/i.test(forma) ? forma.replace(/^cart[aã]o\s+/i, '') : soIc[fk] ? '' : forma;
    const fIc = IS ? `<span class="ex-fm" data-tip="${esc(forma)}" aria-label="${esc(forma)}">${IS.svg(IS.IC[fk] ? fk : 'dinheiro', 'ic')}${fNome ? esc(fNome) : ''}</span>` : '';
    const subTxt = [IS ? '' : forma, cxNome ? 'caixinha ' + cxNome : '', obsLimpa(g.obs)].filter(Boolean).join(' · ');
    const sub = subTxt;
    let rowIc = T.ic;
    if (IS && (tp === 'consumo' || tp === 'pagocx' || tp === 'parcela' || tp === 'assin')) {
      let k = IS.porNome(p ? p.base : g.desc, '-');
      if (k === '-' && it.grupo) k = IS.porNome(it.grupo, '-');
      if (k && IS.IC[k]) rowIc = IS.svg(k, 'ic');
    }
    const rot = tp === 'invest' ? (saida ? 'resgate' : 'aporte') : tp === 'caixa' ? (saida ? 'resgate' : 'aporte') : '';
    const st = prev ? `<span class="ex-st prev" data-tip="previsto" aria-label="previsto">${IS ? IS.svg('pendente', 'ic') : 'previsto'}</span>` : '';
    const titulo = p ? p.base : g.desc;
    const prog = p ? `<span class="ex-pg" data-tip="${p.n} de ${p.t}"><i style="width:${Math.min(100, p.n / p.t * 100).toFixed(1)}%"></i></span><span class="ex-pn"><b>${p.n}</b>/${p.t}${p.t > p.n ? (p.t - p.n === 1 ? ' · falta 1' : ' · faltam ' + (p.t - p.n)) : ' · última'}</span>` : '';
    return `<div class="ex-l tp-${tp}${prev ? ' prev' : ''}${fut ? ' fut' : ''}" style="--tp:${T.cor};--i:${i}" data-gasto="${idx}"${grupo ? ` data-grp="${esc(it.grupo)}"` : ''}>
      <span class="ex-ic">${rowIc}</span>
      <div class="ex-m"><div class="ex-t"><span class="ex-nome">${esc(titulo)}</span>${rot ? `<span class="ex-pl rot">${rot}</span>` : ''}${st}</div>
        ${p ? `<div class="ex-sub ex-prog">${prog}</div>` : ''}<div class="ex-sub">${fIc}${sub ? `<span>${esc(sub)}</span>` : ''}</div></div>
      <div class="ex-meta">${prec}${grupo}</div>
      <div class="ex-v${saida ? ' bom' : ''}"><b>${rs2(g.valor)}</b></div></div>`;
  }

  // Faixa de composição do mês: barra empilhada por tipo + um botão por tipo (filtra).
  function faixa(C, itens, filtro) {
    const esc = C.esc, soma = {}, cont = {};
    TIPOS.forEach((x) => { soma[x.k] = 0; cont[x.k] = 0; });
    itens.forEach((it) => { soma[it.tp] += +it.g.valor || 0; cont[it.tp]++; });   // v1.16 · o mesmo número que o motor usa (+valor || 0)
    // v0.69: o que a caixinha pagou fica fora da barra (o dinheiro já saiu como aporte na caixinha; somar os dois contava duas vezes)
    const FORA = { pagocx: true };
    const pos = TIPOS.map((x) => (FORA[x.k] ? 0 : Math.max(0, soma[x.k]))), tot = pos.reduce((a, b) => a + b, 0) || 1;
    const barra = TIPOS.map((x, i) => (pos[i] > 0.5 ? `<i class="${filtro === x.k ? 'on' : ''}" role="button" tabindex="0" aria-pressed="${filtro === x.k}" aria-label="${esc(x.t)}: ${rs2(soma[x.k])}. Toque para ${filtro === x.k ? 'ver tudo' : 'filtrar a lista'}" data-filtro="${filtro === x.k ? 'tudo' : x.k}" style="flex:${pos[i]};background:${x.cor};color:${x.sobre || '#fff'};--i:${i}" data-fx="${pos[i].toFixed(2)}" data-k="${x.k}" data-tip="${esc(`<strong>${x.t}</strong><div>${rs2(soma[x.k])}<b>${Math.round(pos[i] / tot * 100)}%</b></div><div>${cont[x.k]} lançamento${cont[x.k] === 1 ? '' : 's'}</div>`)}"><span>${esc(x.t)}</span></i>` : '')).join('');
    const chips = `<button class="ex-ch${filtro === 'tudo' ? ' ativo' : ''}" style="--tp:var(--txt)" data-filtro="tudo"><span class="ex-chn">Tudo</span><b>${itens.length}</b></button>` + TIPOS.filter((x) => cont[x.k] || filtro === x.k).map((x) =>
      `<button class="ex-ch${filtro === x.k ? ' ativo' : ''}" style="--tp:${x.cor};--tp-txt:${x.sobre}" data-filtro="${x.k}"${FORA[x.k] ? ' data-tip="Fora da barra: o dinheiro já saiu como aporte na caixinha"' : ''}><span class="ex-chi">${x.ic}</span><span class="ex-chn">${x.t}</span><b>${rs0(soma[x.k])}</b><em>${cont[x.k]}</em></button>`).join('');
    return `<div class="ex-comp" data-mi="fe" data-f="${filtro}"><div class="ex-barra${filtro !== 'tudo' ? ' tem-on' : ''}">${barra || '<i style="flex:1;background:var(--fio)"></i>'}</div><div class="ex-chs">${chips}</div></div>`;
  }

  function noPeriodo(E, per, d) {
    if (per === 'tudo') return !!d;
    if (per === 'ano') return d.slice(0, 4) === E.mes.slice(0, 4);
    if (per === 'custom') return d >= (E.exDe || E.mes.slice(0, 4) + '-01-01') && d <= (E.exAte || E.hoje);
    return d.slice(0, 7) === E.mes;
  }
  function gastos(C) {
    const E = C.E, esc = C.esc, V = root.Virada, M = root.Motor;
    // v0.60 · busca + um botão Filtros (período, grupo, forma, essencial/escolha, valor mínimo); o que estiver ligado vira chip que se tira com um toque
    let h = `<div class="ex-topo"><div class="filtros"><button class="${E.lista === 'gastos' ? 'ativo' : ''}" data-lista="gastos">Gastos</button><button class="${E.lista === 'renda' ? 'ativo' : ''}" data-lista="renda">Renda</button></div></div>`;
    const per = ['mes', 'ano', 'tudo', 'custom'].includes(E.exPer) ? E.exPer : 'mes', ano = E.mes.slice(0, 4);
    const GR = V.criarGrupos(E.dados);
    const grs = [...new Set(E.dados.gastos.map((g) => GR.grupoDe(g.desc, g.obs)))].sort((a, c) => a.localeCompare(c, 'pt'));
    const formas = [...new Set(E.dados.gastos.map((g) => g.forma).filter(Boolean))].sort();
    const sel = (k, rot, ops) => `<select data-fl="${k}"><option value="">${rot}</option>${ops.map(([v, t]) => `<option value="${esc(v)}"${E['f' + k] === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    const PREC = { sim: 'Essencial', nao: 'Escolha', vazio: 'Sem resposta' };
    const perT = { ano: 'Ano ' + ano, tudo: 'Todo o tempo', custom: (E.exDe || ano + '-01-01').split('-').reverse().join('/') + ' a ' + (E.exAte || E.hoje).split('-').reverse().join('/') };
    const ativos = [per !== 'mes' ? ['per', perT[per]] : null, E.fGrupo ? ['Grupo', E.fGrupo] : null, E.fForma ? ['Forma', E.fForma] : null,
      PREC[E.fPrec] ? ['Prec', PREC[E.fPrec]] : null, (E.fMin || '').trim() ? ['Min', 'valor ≥ ' + E.fMin.trim()] : null].filter(Boolean);
    h += `<div class="ex-busca"><input class="busca" id="busca" placeholder="Buscar em todos os meses" value="${esc(E.busca)}"><button class="ex-fbt${E.exFil ? ' aberto' : ''}${ativos.length ? ' ativo' : ''}" data-exfil="1" aria-expanded="${!!E.exFil}">Filtros${ativos.length ? ' · ' + ativos.length : ''}</button></div>`;
    if (ativos.length) h += `<div class="ex-ativos">${ativos.map(([k, t]) => `<button class="ex-ch ativo" style="--tp:var(--acento)" data-exlimpa="${k}" aria-label="Tirar filtro ${esc(t)}"><span class="ex-chn">${esc(t)}</span><em>×</em></button>`).join('')}</div>`;
    if (E.exFil) {
      h += `<div class="ex-fpainel"><div class="ng-cap">Período</div><div class="seg-dir" role="group" aria-label="Período">${[['mes', 'Mês do topo'], ['ano', 'Ano ' + ano], ['tudo', 'Todo o tempo'], ['custom', 'De… até…']].map(([k, t]) => `<button class="${per === k ? 'ativo' : ''}" data-perx="${k}">${t}</button>`).join('')}</div>${per === 'custom' ? `<div class="ex-datas"><label>de<input type="date" data-exd="De" value="${esc(E.exDe || ano + '-01-01')}"></label><label>até<input type="date" data-exd="Ate" value="${esc(E.exAte || E.hoje)}"></label></div>` : ''}
        <div class="ng-cap">Grupo e forma</div><div class="filtros ex-sel">${sel('Grupo', 'Todos os grupos', grs.map((x) => [x, x]))}${sel('Forma', 'Todas as formas', formas.map((x) => [x, x]))}</div>
        <div class="ng-cap">Essencial ou escolha</div><div class="seg-dir" role="group" aria-label="Essencial ou escolha">${[['', 'Tanto faz'], ['sim', 'Essencial'], ['nao', 'Escolha'], ['vazio', 'Sem resposta']].map(([k, t]) => `<button class="${(E.fPrec || '') === k ? 'ativo' : ''}" data-fprec="${k || 'todos'}">${t}</button>`).join('')}</div>
        <div class="ng-cap">Valor mínimo</div><input class="busca ex-min" inputmode="decimal" placeholder="R$ 0,00" data-fl="Min" value="${esc(E.fMin || '')}"></div>`;
    }
    // v1.15 · busca sem acento: "combustivel" acha "Combustível" (no celular quase ninguém digita o acento)
    const semAc = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const b = semAc(E.busca.trim()), fMin = Math.abs(M.lerValor(E.fMin)) || 0;
    // v0.62 · Notas do mês (saíram do seletor de gráficos do Hoje): fechadas, abrem com um toque; salva ao sair do campo
    if (!b && per === 'mes') {
      const nota = String((E.dados.notasMes || {})[E.mes] || ''), nomeM = C.MESES[+E.mes.slice(5) - 1];
      h += `<details class="ex-nota ${nota ? 'painel' : 'vazia'}"${E.exNota === E.mes ? ' open' : ''} data-exnota="${E.mes}"><summary><b>${nota ? '' : '+ '}Nota de ${nomeM}</b><span>${nota ? esc(nota.length > 60 ? nota.slice(0, 58) + '…' : nota) : ''}</span></summary>
        <textarea class="campo" data-nota="${E.mes}" rows="5" placeholder="O que aconteceu ou o que planejou neste mês…">${esc(nota)}</textarea><p class="det">Salva ao sair do campo.</p></details>`;
    }
    let itens = E.dados.gastos.map((g, idx) => ({ g, idx, base: E.res.base.g[idx] })).filter(({ g }) => (b ? semAc(g.desc + ' ' + (g.obs || '')).includes(b) : noPeriodo(E, per, g.data || '')));
    itens = itens.filter(({ g }) => {
      if (E.fGrupo && GR.grupoDe(g.desc, g.obs) !== E.fGrupo) return false;
      if (E.fForma && g.forma !== E.fForma) return false;
      // v1.15 · '—' (assinatura, investimento, caixinha) não é Escolha nem "sem resposta"
      if (E.fPrec) { const q = String(g.precisava || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''), k = q === '' ? 'vazio' : q.startsWith('s') ? 'sim' : q.startsWith('n') ? 'nao' : 'outro'; if (k !== E.fPrec) return false; }
      if (fMin && Math.abs(+g.valor || 0) < fMin) return false;
      return true;
    });
    itens.forEach((it) => { it.tp = tipoDe(it.base); it.grupo = GR.grupoDe(it.g.desc, it.g.obs); });
    const filtro = !b && POR_K[E.filtro] ? E.filtro : 'tudo';   // v1.18 · a busca procura em todos os tipos, como em todos os meses
    h += faixa(C, itens, filtro);
    if (filtro !== 'tudo') itens = itens.filter((it) => it.tp === filtro);
    itens.sort((a, c) => (c.g.data || '').localeCompare(a.g.data || '') || c.idx - a.idx);
    const MAX = E.exMax || 1200, sobram = Math.max(0, itens.length - MAX);
    if (sobram) itens = itens.slice(0, MAX);
    if (!itens.length) return h + `<div class="lista painel"><div class="vazio">${b ? 'Nada encontrado para “' + esc(E.busca.trim()) + '”.' : filtro !== 'tudo' ? `Nada em ${esc(POR_K[filtro].nome || POR_K[filtro].t || filtro)} com estes filtros.<br><button class="btn peq" data-filtro="tudo">Ver todos os tipos</button>` : ativos.length ? 'Nada com estes filtros.' : 'Nenhum gasto neste período.'}</div></div>`;
    h += `<div class="ex-lista">`;
    let n = 0;
    const dias = []; itens.forEach((it) => { const u = dias[dias.length - 1]; if (u && u.d === it.g.data) u.l.push(it); else dias.push({ d: it.g.data, l: [it] }); });
    dias.forEach((d) => {
      const gasto = d.l.filter((x) => (x.tp === 'consumo' || x.tp === 'assin' || x.tp === 'parcela') && x.base.status !== 2 && +x.g.valor > 0).reduce((s, x) => s + (+x.g.valor || 0), 0);
      const rot = d.d === E.hoje ? '<span class="ex-hoje">hoje</span>' : d.d > E.hoje ? '<span class="ex-hoje fut">agendado</span>' : '';
      h += `<section class="ex-dia"><header><b>${dm(d.d)}</b><span>${diaSem(d.d)}${b || per !== 'mes' ? ' · ' + d.d.slice(0, 4) : ''}</span>${rot}<em>${gasto > 0.5 ? rs2(gasto) + ' <small>gasto</small>' : ''}</em></header><div class="ex-card">${d.l.map((x) => linha(C, x, n++)).join('')}</div></section>`;
    });
    return h + '</div>' + (sobram ? `<button class="btn" style="margin:16px auto;display:block" data-exmais="${MAX + 1200}">Mostrar mais (faltam ${sobram.toLocaleString('pt-BR')})</button>` : '');
  }

  // Renda: por padrão do mês atual para frente (crescente); filtros Mês, Ano, Todo o tempo e "só salário"
  function renda(C) {
    const semAc = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const E = C.E, esc = C.esc, b = semAc(E.busca.trim()), mesH = E.hoje.slice(0, 7), ano = E.mes.slice(0, 4);
    const per = ['prox', 'mes', 'ano', 'tudo'].includes(E.rPer) ? E.rPer : 'prox', soSal = !!E.rSal, soOut = !soSal && !!E.rOut, Rd = typeof module !== 'undefined' && module.exports ? require('./rendas.js') : root.Rendas, ehSal = (r) => Rd.tipoDaRenda(r) === 'Salário';
    let h = `<div class="ex-topo"><div class="filtros"><button data-lista="gastos">Gastos</button><button class="ativo" data-lista="renda">Renda</button></div><div class="ex-novos"><button class="btn" data-acao="novarenda">+ Lançar renda</button><button class="btn" data-ganho="">+ Outra entrada</button></div></div>`;
    h += `<input class="busca" id="busca" placeholder="Buscar em todos os meses" value="${esc(E.busca)}">`;
    h += `<div class="ex-per"><div class="seg-dir" role="group" aria-label="Período">${[['prox', 'Deste mês em diante'], ['mes', 'Mês'], ['ano', 'Ano ' + ano], ['tudo', 'Tudo']].map(([k, t]) => `<button class="${per === k ? 'ativo' : ''}" data-rper="${k}">${t}</button>`).join('')}</div><button class="ex-ch ex-sal${soSal ? ' ativo' : ''}" style="--tp:var(--acento)" data-rsal="1" aria-pressed="${soSal}"><span class="ex-chn">Só salário</span></button><button class="ex-ch ex-sal${soOut ? ' ativo' : ''}" style="--tp:var(--bom)" data-rout="1" aria-pressed="${soOut}"><span class="ex-chn">Outras entradas</span></button></div>`;
    // v1.20 · quanto vai para investir de cada tipo de renda, à vista e a um toque de mudar
    const pp = Rd.padroes(E.res, mesH);
    h += `<button type="button" class="ex-pp" data-pctrenda="1"><span class="ex-ppt">Quanto vai para investir</span><span class="ex-ppv">${Rd.NA_RENDA.map((t) => `<span>${esc(t)} <b>${String(Math.round(pp[t] * 1000) / 10).replace('.', ',')}%</b></span>`).join('')}</span><u>Mudar</u></button>`;
    const noPer = (d) => (per === 'tudo' ? true : per === 'ano' ? d.slice(0, 4) === ano : per === 'mes' ? d.slice(0, 7) === E.mes : d.slice(0, 7) >= mesH);
    // v0.45: as outras entradas (dados.ganhos) aparecem junto da renda; tocar abre para editar ou apagar
    const ganhos = soSal ? [] : (E.dados.ganhos || []).map((g, gi) => ({ r: { data: g.data || '', desc: String(g.desc || ''), valor: +g.valor || 0, obs: g.obs || '', tipo: g.tipo }, gi }));
    let itens = (soOut ? [] : E.dados.renda.map((r, i) => ({ r, i }))).concat(ganhos).filter(({ r }) => (b ? semAc(r.desc + ' ' + (r.obs || '')).includes(b) : noPer(r.data || '9999')) && (!soSal || ehSal(r)));
    const asc = per === 'prox' && !b; itens.sort((a, c) => (asc ? 1 : -1) * (a.r.data || '').localeCompare(c.r.data || ''));
    if (!itens.length) return h + '<div class="lista painel"><div class="vazio">Nada aqui.</div></div>';
    const meses = []; itens.forEach((it) => { const k = (it.r.data || '').slice(0, 7), u = meses[meses.length - 1]; if (u && u.k === k) u.l.push(it); else meses.push({ k, l: [it] }); });
    h += '<div class="ex-lista">'; let n = 0;
    meses.forEach((m) => {
      const tm = m.l.reduce((s, x) => s + (+x.r.valor || 0), 0);
      h += `<section class="ex-dia"><header><b>${m.k ? C.nomeMes(m.k) : 'Sem data'}</b><span>${m.l.length} entrada${m.l.length === 1 ? '' : 's'}${m.k === mesH ? ' · mês atual' : ''}</span><em>${rs2(tm)}</em></header><div class="ex-card">`;
      m.l.forEach(({ r, i, gi }) => {
        if (gi !== undefined) {
          const rot = Rd.rotulo(r, true), fut = r.data > E.hoje;
          h += `<div class="ex-l${fut ? ' fut' : ''}" style="--tp:var(--bom);--i:${n++}" data-ganho="${gi}"><span class="ex-ic">${ICO_RENDA}</span>
          <div class="ex-m"><div class="ex-t"><span class="ex-nome">${esc(r.desc)}</span><span class="ex-pl rot">${rot}</span>${fut ? '<span class="ex-st fut">futura</span>' : ''}</div><div class="ex-sub">${r.data ? C.dataBR(r.data) : 'sem data'}${r.obs ? ' · ' + esc(r.obs) : ''}</div></div>
          <div class="ex-meta"></div><div class="ex-v"><b>${rs2(r.valor)}</b></div></div>`;
          return;
        }
        const sal = ehSal(r), cor = sal ? 'var(--acento)' : 'var(--bom)', fut = r.data > E.hoje;
        const pi = r.pctInvestir !== null && r.pctInvestir !== undefined ? (r.pctInvestir > 1 ? r.pctInvestir / 100 : r.pctInvestir) : null;
        h += `<div class="ex-l${fut ? ' fut' : ''}" style="--tp:${cor};--i:${n++}" data-renda="${i}"><span class="ex-ic">${ICO_RENDA}</span>
          <div class="ex-m"><div class="ex-t"><span class="ex-nome">${esc(r.desc)}</span>${sal ? '' : `<span class="ex-pl rot">${Rd.rotulo(r, false)}</span>`}${fut ? '<span class="ex-st fut">futura</span>' : ''}</div><div class="ex-sub">${r.data ? C.dataBR(r.data) : 'sem data'}</div></div>
          <div class="ex-meta">${pi !== null ? `<span class="ex-pl inv" data-tip="Parte desta renda que vai para investimento">investir ${Math.round(pi * 100)}%</span>` : ''}</div>
          <div class="ex-v"><b>${rs2(r.valor)}</b></div></div>`;
      });
      h += '</div></section>';
    });
    return h + '</div>';
  }

  function html(C) { return C.E.lista === 'renda' ? renda(C) : gastos(C); }

  const api = { html, tipoDe, obsLimpa, parcelaDe, TIPOS, faixa };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaExtrato = api;
})(typeof window !== 'undefined' ? window : globalThis);
