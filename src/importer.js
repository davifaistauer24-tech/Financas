// Importa o Gastos.xlsm (SheetJS) para o formato do app.
// Funciona no navegador (window.XLSX) e no node (require('xlsx')).
(function (root) {
  'use strict';

  function serialParaISO(v) {
    if (v === null || v === undefined || v === '') return '';
    if (typeof v === 'number' && isFinite(v)) {
      const ms = Math.round((v - 25569) * 86400000); // 25569 = 1970-01-01
      const d = new Date(ms);
      return d.toISOString().slice(0, 10);
    }
    if (v instanceof Date) {
      return v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0');
    }
    const s = String(v).trim();
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return m[1] + '-' + m[2] + '-' + m[3];
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
    return '';
  }

  // Serial do Excel com hora -> "aaaa-mm-ddThh:mm" (hora local da planilha, sem fuso)
  function serialParaDataHora(v) {
    if (typeof v !== 'number' || !isFinite(v)) return serialParaISO(v);
    return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 16);
  }

  function mesTexto(v) {
    if (v === null || v === undefined || v === '') return '';
    if (typeof v === 'number') return serialParaISO(v).slice(0, 7);
    const s = String(v).trim();
    const m = s.match(/^(\d{4})-(\d{2})/);
    return m ? m[1] + '-' + m[2] : s;
  }

  function num(v) {
    if (typeof v === 'number' && isFinite(v)) return v;
    if (v === null || v === undefined || v === '') return 0;
    // v1.17 · célula de texto com número brasileiro ("1.234,56", "R$ 50,00") virava 0
    let s = String(v).trim().replace(/R\$|\s|\u00a0/g, '').replace(/\u2212/g, '-');
    if (/,\d*$/.test(s) && s.indexOf('.') >= 0) s = s.replace(/\./g, '');
    const n = Number(s.replace(',', '.'));
    return isFinite(n) ? n : 0;
  }

  function txt(v) {
    return v === null || v === undefined ? '' : String(v);
  }

  // Intervalo realmente usado: o !ref da aba pode ir até XFC (16 mil colunas, ex.: Renda), o que no celular
  // estoura a memória. Mantém o início do !ref (os índices de coluna dependem dele) e corta o fim no último valor.
  function refUtil(ws, XLSX) {
    if (!ws || !ws['!ref']) return undefined;
    const R = XLSX.utils.decode_range(ws['!ref']); let mr = R.s.r, mc = R.s.c;
    for (const k in ws) { if (k[0] === '!') continue; const c = ws[k]; if (!c || c.v === undefined || c.v === null || c.v === '') continue; const a = XLSX.utils.decode_cell(k); if (a.r > mr) mr = a.r; if (a.c > mc) mc = a.c; }
    return XLSX.utils.encode_range({ s: R.s, e: { r: Math.min(mr, R.e.r), c: Math.min(mc, R.e.c) } });
  }
  function linhas(ws, XLSX) {
    if (!ws) return [];
    return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: false, range: refUtil(ws, XLSX) });
  }

  function importarWorkbook(wb, XLSX) {
    const avisos = [];
    const aba = (n) => wb.Sheets[n];

    // Gastos (Tabela1): Data | Descrição | Valor | Precisava? | Forma | Observações | ID cartão
    const gastos = [];
    linhas(aba('Gastos'), XLSX).slice(1).forEach((r) => {
      const data = serialParaISO(r[0]);
      const desc = txt(r[1]).trim();
      if (!data && !desc) return;   // linha sem data e sem descrição = linha de total da tabela do Excel, não é lançamento (Quadro #7)
      gastos.push({
        data, desc, valor: num(r[2]), precisava: txt(r[3]).trim(),
        forma: txt(r[4]).trim(), obs: txt(r[5]), idCartao: txt(r[6]),
      });
    });

    // Renda (Tabela2): Data | Descrição | Renda | Situação | % investir
    const renda = [];
    linhas(aba('Renda'), XLSX).slice(1).forEach((r) => {
      const data = serialParaISO(r[0]);
      if (!data && !txt(r[1]).trim()) return;   // a linha de total da Tabela2 (R$ 83 mil) entrava como renda sem data (Quadro #7)
      const pct = r[4] === null || r[4] === '' ? null : num(r[4]);
      renda.push({ data, desc: txt(r[1]).trim(), valor: num(r[2]), situacao: txt(r[3]), pctInvestir: pct });
    });

    // Ajuste e Pago do Painel_Mensal (linha 4 = cabeçalho) e DB_Entradas
    const ajuste = {}, pago = {};
    const db = linhas(aba('DB_Entradas'), XLSX).slice(1);
    db.forEach((r) => {
      const campo = txt(r[0]), mes = mesTexto(r[1]);
      if (!mes || r[2] === null || r[2] === '') return;
      if (campo === 'pm_ajuste') ajuste[mes] = num(r[2]);
      if (campo === 'pm_pago') pago[mes] = num(r[2]);
    });
    const pm = linhas(aba('Painel_Mensal'), XLSX);
    let cab = pm.findIndex((r) => txt(r[0]) === 'Mês');
    if (cab >= 0) {
      const iAj = pm[cab].findIndex((c) => txt(c).toLowerCase().startsWith('ajuste'));
      const iPg = pm[cab].findIndex((c) => txt(c).toLowerCase().startsWith('pago'));
      pm.slice(cab + 1).forEach((r) => {
        const mes = mesTexto(r[0]);
        if (!/^\d{4}-\d{2}$/.test(mes)) return;
        if (iAj >= 0 && typeof r[iAj] === 'number') ajuste[mes] = r[iAj];
        if (iPg >= 0 && typeof r[iPg] === 'number') pago[mes] = r[iPg];
      });
    }

    // Outras entradas: Data | Descrição | Valor | Observações
    const ganhos = [];
    linhas(aba('Outras entradas'), XLSX).slice(1).forEach((r) => {
      const data = serialParaISO(r[0]);
      if (!data || typeof r[2] !== 'number') return;
      ganhos.push({ data, desc: txt(r[1]), valor: r[2], obs: txt(r[3]) });
    });

    // Caixinhas
    const caixinhas = [];
    const cxLin = linhas(aba('Caixinhas_Cadastro'), XLSX), cxCab = (cxLin[0] || []).map((h) => txt(h).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
    const cxCol = (pref, def) => { const j = cxCab.findIndex((h) => h.startsWith(pref)); return j >= 0 ? j : def; };   // colunas pelo rótulo (a planilha ganhou colunas com o tempo)
    const C = { saldo: cxCol('saldo no app', 3), saldoEm: cxCol('saldo em', 4), meta: cxCol('meta (r', 5), metaAte: cxCol('meta ate', 6), obs: cxCol('obs. do saldo', 7), tipo: cxCol('tipo', 8),
      proj: cxCol('projetar', 9), ordem: cxCol('ordem', 10), taxa: cxCol('rende', 11), delaModo: cxCol('aporte dela', 12), delaValor: cxCol('dela: valor', 13), delaDesde: cxCol('dela desde', 14),
      dif: cxCol('diferenca', 15), emerg: cxCol('reserva de emerg', 16), cv: cxCol('custo de vida', 17), icone: cxCol('icone', 18), cor: cxCol('cor', 19) };
    const numOuNull = (v) => (typeof v === 'number' ? v : null);
    cxLin.slice(1).forEach((r) => {
      const nome = txt(r[0]).trim();
      if (!nome) return;
      caixinhas.push({
        nome, criada: mesTexto(r[1]), ativa: txt(r[2]).trim() === 'Sim',
        saldoApp: numOuNull(r[C.saldo]), saldoEm: serialParaISO(r[C.saldoEm]),
        meta: numOuNull(r[C.meta]), tipo: txt(r[C.tipo]).trim(), custoVida: txt(r[C.cv]).trim(),
        obsSaldo: txt(r[C.obs]).trim(), metaAte: mesTexto(r[C.metaAte]), proj: mesTexto(r[C.proj]), ordem: numOuNull(r[C.ordem]), taxa: numOuNull(r[C.taxa]),
        delaModo: txt(r[C.delaModo]).trim(), delaValor: numOuNull(r[C.delaValor]), delaDesde: mesTexto(r[C.delaDesde]), dif: numOuNull(r[C.dif]),
        emerg: txt(r[C.emerg]).trim(), icone: txt(r[C.icone]).trim(), cor: numOuNull(r[C.cor]),
      });
    });
    // Aporte dela (Caixinhas_Dela: Caixinha | Mês | Valor | Obs. | Depositado em) e saídas planejadas (Caixinhas_Saidas: Caixinha | Mês | Valor | Descrição)
    const caixinhasDela = [];
    linhas(aba('Caixinhas_Dela'), XLSX).slice(1).forEach((r) => {
      const nome = txt(r[0]).trim(), mes = mesTexto(r[1]);
      if (!nome || mes.length !== 7) return;
      caixinhasDela.push({ caixinha: nome, mes, valor: typeof r[2] === 'number' ? r[2] : null, obs: txt(r[3]), depositado: serialParaISO(r[4]) || '' });
    });
    const caixinhasSaidas = [];
    linhas(aba('Caixinhas_Saidas'), XLSX).slice(1).forEach((r) => {
      const nome = txt(r[0]).trim(), mes = mesTexto(r[1]);
      if (!nome || mes.length !== 7 || typeof r[2] !== 'number') return;
      caixinhasSaidas.push({ caixinha: nome, mes, valor: Math.abs(r[2]), desc: txt(r[3]).trim() });
    });
    const caixinhasPct = [];
    linhas(aba('Caixinhas_Config'), XLSX).slice(1).forEach((r) => {
      const nome = txt(r[0]).trim();
      if (!nome) return;
      caixinhasPct.push({ nome, mes: mesTexto(r[1]), pct: r[2] === null || r[2] === '' ? null : num(r[2]) });
    });

    // Guardar/tirar das caixinhas de Saldo: Data | Caixinha | Valor | Obs.
    const caixinhasSaldo = [];
    linhas(aba('Caixinhas_Saldo'), XLSX).slice(1).forEach((r) => {
      const data = serialParaISO(r[0]);
      if (!data || typeof r[2] !== 'number') return;
      caixinhasSaldo.push({ data, caixinha: txt(r[1]).trim(), valor: r[2], obs: txt(r[3]) });
    });

    // v0.99 · dinheiro de outra pessoa direto na caixinha: Data | Caixinha | Valor | De quem | Obs.
    const caixinhasTerceiros = [];
    linhas(aba('Caixinhas_Terceiros'), XLSX).slice(1).forEach((r) => {
      const data = serialParaISO(r[0]);
      if (!data || typeof r[2] !== 'number' || !(r[2] > 0)) return;
      caixinhasTerceiros.push({ data, caixinha: txt(r[1]).trim(), valor: r[2], de: txt(r[3]).trim(), obs: txt(r[4]) });
    });

    // Acertos: ID | Tipo | Data | Descrição | Pessoa | Valor | Acertado | Situação
    const acertos = [];
    linhas(aba('Acertos'), XLSX).slice(1).forEach((r) => {
      if (r[1] === null || r[1] === '') return;
      acertos.push({ id: r[0], tipo: txt(r[1]), data: serialParaISO(r[2]), desc: txt(r[3]), pessoa: txt(r[4]),
        valor: num(r[5]), acertado: num(r[6]), situacao: txt(r[7]), quando: typeof r[8] === 'number' ? serialParaISO(r[8]) : '', prec: txt(r[9]), hist: txt(r[10]) });
    });

    // Plano do mês congelado e % do orçamento
    const planoCongelado = [];
    linhas(aba('DB_PlanoCongelado'), XLSX).slice(1).forEach((r) => {
      const mes = mesTexto(r[0]);
      if (!mes) return;
      planoCongelado.push({ mes, linha: txt(r[1]), pct: num(r[2]), rs: num(r[3]), base: num(r[4]),
        congeladoEm: serialParaDataHora(r[5]), primeiro: serialParaDataHora(r[6]) || serialParaDataHora(r[5]), como: txt(r[7]) });
    });

    // Virada do mês: dias do plano congelado, regras de grupos (Aux_Grupos), foto da Liberdade e a aba Fechamentos gravada
    let planoDias = { congela: 7, limite: 10 };
    ((wb.Workbook && wb.Workbook.Names) || []).forEach((n) => {
      const t = (String(n.Ref || '').match(/^"(.*)"$/) || [])[1];
      if (n.Name === 'cfg_PlanoDiaCongela' && +t >= 1 && +t <= 28) planoDias.congela = +t;
      if (n.Name === 'cfg_PlanoDiaLimite' && +t >= 1 && +t <= 28) planoDias.limite = +t;
    });
    if (planoDias.limite < planoDias.congela) planoDias.limite = planoDias.congela;
    // Tendência do orçamento (cfg_Orc* / cfg_DiasFrente*, nomes ocultos): sem eles valem os padrões do módulo
    const orcCfg = {};
    ((wb.Workbook && wb.Workbook.Names) || []).forEach((n) => {
      const t = (String(n.Ref || '').match(/^"(.*)"$/) || [])[1];
      if (t === undefined) return;
      if (n.Name === 'cfg_OrcInicio') orcCfg.inicio = t;
      if (n.Name === 'cfg_OrcMediaMeses') orcCfg.media = t;
      if (n.Name === 'cfg_DiasFrenteAssin') orcCfg.assin = t;
      if (n.Name === 'cfg_DiasFrenteMeta') orcCfg.meta = t;
    });
    const carroPalavras = [];
    if (aba('Carro_Config')) { let on = false; linhas(aba('Carro_Config'), XLSX).forEach((r) => { if (!on) { if (txt(r[0]).trim() === 'Palavra') on = true; return; } if (txt(r[0]).trim()) carroPalavras.push({ palavra: txt(r[0]).trim(), tipo: txt(r[1]).trim() }); }); }
    let estratMeses = 0;
    if (aba('Estratificação')) { const v = linhas(aba('Estratificação'), XLSX)[2]; if (v && isFinite(+v[2]) && +v[2] > 0) estratMeses = +v[2]; }
    // Desejos: Item | Valor | Prioridade | Adicionado em | (Liberado) | (Faltam) | Decisão | (Situação) | (Cabe?) | Obs. ; faixas em O:P; valor-hora = plan_ValorHoraCent/100
    const desejos = [], desejosFaixas = [];
    {
      const dl = linhas(aba('Desejos'), XLSX); const ci = dl.findIndex((r) => r[1] === 'Item');
      if (ci >= 0) dl.slice(ci + 1).forEach((r) => { if (r[1] === null || r[1] === '') return; desejos.push({ item: txt(r[1]), valor: num(r[2]), prioridade: txt(r[3]) || 'Média', adicionado: typeof r[4] === 'number' ? serialParaISO(r[4]) : '', decisao: txt(r[7]), obs: txt(r[10]) }); });
      const fi = dl.findIndex((r) => r[14] === 'Valor a partir de');
      if (fi >= 0) for (let i = fi + 1; i < dl.length && typeof dl[i][14] === 'number'; i++) desejosFaixas.push({ de: dl[i][14], dias: dl[i][15] });
    }
    const vhNome = ((wb.Workbook && wb.Workbook.Names) || []).find((q) => q.Name === 'plan_ValorHoraCent');
    const valorHora = vhNome && isFinite(+vhNome.Ref) ? +vhNome.Ref / 100 : 0;
    const regrasGrupos = [];
    linhas(aba('Aux_Grupos'), XLSX).slice(1).forEach((r) => { if (txt(r[0]).trim() && txt(r[1]).trim()) regrasGrupos.push({ chave: txt(r[0]), grupo: txt(r[1]).trim(), tipo: txt(r[2]).trim() }); });
    const fotosLiberdade = {};
    const lib = linhas(aba('Liberdade'), XLSX);
    lib.forEach((r, i) => {
      if (txt(r[9]) !== 'Mês' || txt(r[10]) !== 'Patrimônio') return;
      for (let k = i + 1; k < lib.length; k++) {
        const x = lib[k]; const mes = typeof x[9] === 'number' ? serialParaISO(x[9]).slice(0, 7) : '';
        if (!mes) break;
        if (typeof x[10] === 'number') fotosLiberdade[mes] = { pat: x[10], lib: typeof x[13] === 'number' ? x[13] : null,
          custo: typeof x[11] === 'number' ? x[11] : null, meta: typeof x[12] === 'number' ? x[12] : null, aporte: typeof x[14] === 'number' ? x[14] : null, anos: typeof x[15] === 'number' ? x[15] : null };
      }
    });
    const fechamentos = [];
    const fl = linhas(aba('Fechamentos'), XLSX), iF = fl.findIndex((r) => txt(r[0]) === 'Mês');
    if (iF >= 0) fl.slice(iF + 1).forEach((r) => {
      if (typeof r[0] !== 'number') return;
      const g = (i) => (r[i] === null || r[i] === undefined || r[i] === '' ? null : r[i]);
      fechamentos.push({ mes: serialParaISO(r[0]).slice(0, 7), renda: num(r[1]), gasto: num(r[2]), xMedia: g(3), investido: num(r[4]), taxa: g(5), caixinhas: num(r[6]), poupanca: g(7),
        sobra: g(8), essPlano: g(9), escPlano: g(10), acima: txt(r[11]), pend: txt(r[12]), patrimonio: g(13), liberdade: g(14), situacao: txt(r[15]) });
    });

    // % do orçamento (DB_Percentuais): Ano | Mês (nome) | Linha | %
    const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    const percentuais = [];
    linhas(aba('DB_Percentuais'), XLSX).slice(1).forEach((r) => {
      const ano = Number(r[1]);
      const m = MESES.indexOf(txt(r[2]).trim().toLowerCase()) + 1;
      if (!ano || !m || r[4] === null || r[4] === '') return;
      percentuais.push({ mes: ano + '-' + String(m).padStart(2, '0'), linha: txt(r[3]), pct: num(r[4]) });
    });

    // Trocas de fase do Ritmo pela Projeção (nome oculto bd_FaseProj)
    let faseProj = '';
    const nomes = (wb.Workbook && wb.Workbook.Names) || [];
    let mesesForaModelo = '';
    const nomeTexto = (n) => { const m = String(n.Ref || '').match(/^"(.*)"$/); return m ? m[1] : ''; };
    nomes.forEach((n) => {
      if (n.Name === 'bd_FaseProj') faseProj = nomeTexto(n);
      if (n.Name === 'cfg_MesesForaModelo') mesesForaModelo = nomeTexto(n);
    });

    // Opções das caixinhas (nomes ocultos cx_* e pp_*, texto)
    const cxOpcoes = {};
    const mapaOp = { cx_Rendimento: 'rendimento', cx_TaxaAno: 'taxa', cx_Alvo: 'alvo', cx_Modo: 'modo', cx_Parte: 'parte', cx_ConsumoNoTotal: 'cons', cx_Historico: 'hist', cx_GrafDela: 'grafDela',
      cx_LimitePct: 'limite', cx_RendaDela: 'renda', cx_DiaDela: 'dia', cx_VisaoConsumo: 'visaoCons', cx_PeriodoGastos: 'periodoGastos', pp_ConsumoModo: 'ppModo', pp_ConsumoPct: 'ppPct' };
    nomes.forEach((n) => { if (mapaOp[n.Name]) cxOpcoes[mapaOp[n.Name]] = nomeTexto(n); });

    // Modelo do Ritmo (Aux_ModeloRitmo, gravado pela Virada) e IPCA (Aux_Indices D:E)
    let modeloRitmo = null;
    const mr = linhas(aba('Aux_ModeloRitmo'), XLSX);
    const rot = (t) => (mr.find((r) => txt(r[0]) === t) || [])[1];
    const iTr = mr.findIndex((r) => txt(r[0]) === 'Trecho');
    if (iTr >= 0 && mr.length >= iTr + 5 && num(rot('Versão')) === 1) {
      const trechos = [];
      for (let j = 0; j < 4; j++) {
        const r = mr[iTr + 1 + j] || [];
        trechos.push({ venc: Math.trunc(num(r[1])), erro: num(r[3]), q10: num(r[4]), q90: num(r[5]), lam: num(r[6]),
          mae: r.slice(7, 14).map(num), peso: r.slice(14, 20).map(num), b: r.slice(20, 25).map(num),
          mu: r.slice(25, 29).map(num), sd: r.slice(29, 33).map((x) => num(x) || 1) });
      }
      modeloRitmo = { versao: 1, calibradoEm: serialParaISO(rot('Calibrado em')), baseDe: txt(rot('Base de')), baseAte: txt(rot('Base até')),
        meses: num(rot('Meses')), kz: num(rot('k da mistura')) || 30, trechos };
    }
    const ipca = [];
    linhas(aba('Aux_Indices'), XLSX).slice(1).forEach((r) => {
      const d = serialParaISO(r[3]);
      if (d && typeof r[4] === 'number') ipca.push({ mes: d.slice(0, 7), pct: r[4] });
    });

    // Cartões (Aux_Cartoes): A:F pagamentos, H:L alocações, N:T conferências
    let cartoes = null;
    const ac = linhas(aba('Aux_Cartoes'), XLSX);
    if (ac.length) {
      cartoes = { pagamentos: [], alocacoes: [], conferencias: [] };
      ac.slice(1).forEach((r) => {
        if (txt(r[0]).trim()) cartoes.pagamentos.push({ cod: txt(r[0]).trim(), data: serialParaISO(r[1]), cartao: txt(r[2]).trim(), valor: num(r[3]), obs: txt(r[4]), gravadoEm: serialParaDataHora(r[5]) });
        if (txt(r[7]).trim()) cartoes.alocacoes.push({ pg: txt(r[7]).trim(), id: txt(r[8]).trim(), valor: num(r[9]), snap: num(r[10]), em: serialParaDataHora(r[11]) });
        if (typeof r[13] === 'number') cartoes.conferencias.push({ em: serialParaDataHora(r[13]), onde: txt(r[14]), banco: num(r[15]), plan: num(r[16]), dif: num(r[17]), sit: txt(r[18]), exp: txt(r[19]) });
      });
    }
    // Temas (cada coluna é um tema; linhas = papéis) e o tema escolhido (Consolidado!Z1)
    const temas = {};
    const tm = linhas(aba('Temas'), XLSX);
    const iCab = tm.findIndex((r) => txt(r[1]) === 'Papel');
    if (iCab >= 0) {
      const cab = tm[iCab];
      for (let c = 3; c < cab.length; c++) {
        const nome = txt(cab[c]).trim();
        if (!nome || /^Column\d+$/.test(nome)) continue;
        const t = {};
        tm.slice(iCab + 1).forEach((r) => { const papel = txt(r[1]).trim(); if (papel && r[c] !== null && r[c] !== undefined) t[papel] = txt(r[c]).trim(); });
        if (t.fundo && /^#[0-9a-f]{6}$/i.test(t.fundo)) temas[nome] = t;
      }
    }
    const z1 = aba('Consolidado') && aba('Consolidado').Z1;
    const tema = z1 && temas[txt(z1.v).trim()] ? txt(z1.v).trim() : '';

    // Assinaturas (cadastro): Nome | Frequência | Ativa? | Dia | | Essencial?
    const assinaturas = [];
    const assL = linhas(aba('Assinaturas_Cadastro'), XLSX), assH = (assL[0] || []).map((x) => txt(x).trim().toLowerCase()), cIc = assH.indexOf('ícone (grade)'), cCo = assH.indexOf('cor (grade)');
    assL.slice(1).forEach((r) => {
      const nome = txt(r[0]).trim();
      if (nome) assinaturas.push({ nome, frequencia: txt(r[1]), ativa: txt(r[2]).trim() === 'Sim', dia: num(r[3]), inicio: mesTexto(r[4]), essencial: txt(r[5]).trim(), categoria: cIc >= 0 ? txt(r[cIc]).trim() : '', cor: cCo >= 0 ? +r[cCo] || 0 : 0 });
    });
    // Preços por vigência (Assinaturas_Config): Nome | Valor | Vigência (aaaa-mm)
    const assinaturasConfig = [];
    linhas(aba('Assinaturas_Config'), XLSX).slice(1).forEach((r) => {
      const nome = txt(r[0]).trim();
      if (nome && mesTexto(r[2])) assinaturasConfig.push({ nome, valor: num(r[1]), vig: mesTexto(r[2]) });
    });
    // Premissas do custo de vida: meses (cv_Meses) e ticket (lib_Extra)
    let cvMeses = 6, ticket = 0;
    nomes.forEach((n) => {
      if (n.Name === 'cv_Meses') cvMeses = num(nomeTexto(n)) || 6;
      if (n.Name === 'lib_Extra') {
        const m = String(n.Ref || '').match(/^'?([^'!]+)'?!\$?([A-Z]+)\$?(\d+)$/);
        const c = m && wb.Sheets[m[1]] && wb.Sheets[m[1]][m[2] + m[3]];
        if (c && typeof c.v === 'number') ticket = c.v;
      }
    });

    // Gastos planejados (Aux_Planejados): itens A:O e valores de mês mudados à mão R:T (colunas por rótulo)
    const planejados = { itens: [], meses: [] };
    const ap = linhas(aba('Aux_Planejados'), XLSX);
    if (ap.length) {
      const cab = ap[0].map((x) => txt(x).trim()), ci = (n, de) => cab.indexOf(n, de || 0);
      const c = { id: ci('ID'), nome: ci('Nome'), tipo: ci('Tipo'), valor: ci('Valor'), cada: ci('A cada'), ini: ci('Início'), fim: ci('Fim'),
        grupo: ci('Grupo'), cx: ci('Caixinha'), reaj: ci('Reajuste'), pal: ci('Palavra'), ativo: ci('Ativo'), obs: ci('Obs'), lancar: ci('Lançar'), dia: ci('Dia') };
      const cm = { id: ci('ID', c.dia + 1), mes: ci('Mês'), valor: ci('Valor', c.dia + 1) };
      ap.slice(1).forEach((r) => {
        if (c.id >= 0 && num(r[c.id]) > 0 && txt(r[c.nome]).trim()) planejados.itens.push({
          id: num(r[c.id]), nome: txt(r[c.nome]).trim(), tipo: txt(r[c.tipo]).trim(), valor: num(r[c.valor]), cada: num(r[c.cada]),
          ini: mesTexto(r[c.ini]), fim: mesTexto(r[c.fim]), grupo: txt(r[c.grupo]).trim(), caixinha: txt(r[c.cx]).trim(),
          reajuste: num(r[c.reaj]), palavra: txt(r[c.pal]).trim(), ativo: txt(r[c.ativo]).trim().toLowerCase() !== 'não', obs: txt(r[c.obs]),
          lancar: txt(r[c.lancar]).trim(), dia: c.dia >= 0 ? num(r[c.dia]) : 0 });
        if (cm.id >= 0 && cm.mes >= 0 && num(r[cm.id]) > 0 && mesTexto(r[cm.mes]) && r[cm.valor] !== null && r[cm.valor] !== undefined && r[cm.valor] !== '')
          planejados.meses.push({ id: num(r[cm.id]), mes: mesTexto(r[cm.mes]), valor: num(r[cm.valor]) });
      });
    }
    // Resultado gravado da Projeção (aba Projeção, Z3:Z15, linhas 7-18): o app compara com o que ele calcula
    let projecaoPlanilha = null;
    const wp = aba('Projeção');
    if (wp) {
      const zv = (n) => (wp['Z' + n] ? wp['Z' + n].v : null);
      const tab = [];
      for (let r = 7; r <= 18; r++) { const g = (col) => (wp[col + r] ? wp[col + r].v : null); if (typeof g('M') === 'number') tab.push({ mes: txt(g('A')), renda: g('B'), inv: g('C'), cx: g('D'), assin: g('E'), parc: g('F'), consumo: g('G'), sobraP10: g('H'), sobraP50: g('I'), sobraP90: g('J'), acuP10: g('L'), acuP50: g('M'), acuP90: g('N') }); }
      if (zv(3)) projecaoPlanilha = { texto1: txt(zv(3)), texto2: txt(zv(4)), faltaP50: zv(6), pctPlano: zv(7), chanceDeficit: zv(8), faltaP90: zv(9), piorMes: txt(zv(10)), piorValor: zv(11), piorCenario: zv(12), tabela: tab };
    }

    // Saúde e Liberdade: premissas (campos amarelos, por rótulo), CDI (Aux_Indices A:B), Carteira e Carteira_Compras
    const saudeLib = lerSaudeLiberdade(wb, XLSX, aba, avisos);

    if (!gastos.length) avisos.push('Nenhum gasto encontrado na aba Gastos.');
    if (!renda.length) avisos.push('Nenhuma renda encontrada na aba Renda.');

    return {
      versao: 1,
      importadoEm: new Date().toISOString(),
      gastos, renda, entradas: { ajuste, pago }, ganhos, caixinhas, caixinhasPct, planoCongelado, planoDias, orcCfg, regrasGrupos, carroPalavras, estratMeses, desejos, desejosFaixas, valorHora, fotosLiberdade, fechamentos, fechamentosPlanilha: JSON.parse(JSON.stringify(fechamentos)),
      percentuais, faseProj, caixinhasSaldo, caixinhasDela, caixinhasSaidas, caixinhasTerceiros, cxOpcoes, acertos, modeloRitmo, ipca, mesesForaModelo, cartoes, temas, tema, assinaturas, assinaturasConfig, premissas: { cvMeses, ticket }, planejados, projecaoPlanilha, ...saudeLib, avisos,
    };
  }

  // Saúde (ModuloSaude) e Liberdade (ModuloLiberdade): o que a planilha guarda e o app não calcula sozinho.
  // Tudo por rótulo (célula de texto e o valor logo à direita), não por posição fixa.
  function lerSaudeLiberdade(wb, XLSX, aba, avisos) {
    const lin = (n) => { const w = aba(n); if (!w) return []; const c0 = w['!ref'] ? XLSX.utils.decode_range(w['!ref']).s.c : 0; const rows = XLSX.utils.sheet_to_json(w, { header: 1, raw: true, defval: null, range: refUtil(w, XLSX) }); return c0 ? rows.map((r) => Array(c0).fill(null).concat(r)) : rows; };
    const T = (v) => (v === null || v === undefined ? '' : String(v));
    const vazio = (v) => v === null || v === undefined || v === '';
    // valor à direita do rótulo (até 3 colunas: células mescladas)
    const rot = (rows, texto) => {
      const t = texto.toLowerCase();
      for (const r of rows) for (let j = 0; j < r.length; j++) if (T(r[j]).trim().toLowerCase() === t) { for (let k = 1; k <= 3; k++) if (!vazio(r[j + k])) return r[j + k]; return null; }
      return undefined;                                          // rótulo não existe
    };
    const out = {};
    // ---- Saúde
    const sa = lin('Saúde');
    if (sa.length) {
      const nome = (n) => { const x = ((wb.Workbook && wb.Workbook.Names) || []).find((q) => q.Name === n); const m = x && String(x.Ref || '').match(/^"(.*)"$/); return m ? m[1] : ''; };
      const pega = (rotulo, nm) => { const v = rot(sa, rotulo); return v === undefined ? (nome(nm) === '' ? null : nome(nm)) : v; };
      const n0 = (v) => (typeof v === 'number' ? v : (v !== null && v !== '' && isFinite(+v) ? +v : null));
      const meses = n0(pega('Meta (meses)', 'sau_MesesMeta')), extra = n0(pega('Outras reservas (R$)', 'sau_ReservaExtra')), pct = n0(pega('Sua caixinha rende (% do CDI)', 'sau_PctCdi'));
      const bd = pega('Data-base', 'sau_BaseData'), bv = n0(pega('Valor da carteira na data-base', 'sau_BaseValor'));
      out.saude = { mesesMeta: meses > 0 ? meses : 6, extra: extra || 0, baseData: typeof bd === 'number' ? serialParaISO(bd) : (/^\d{4}-\d{2}-\d{2}$/.test(T(bd)) ? T(bd) : ''), baseValor: bv || 0, pctCdi: pct > 0 ? pct : 100 };
    } else avisos.push('Aba Saúde não encontrada: premissas da Saúde com os padrões.');
    // ---- CDI diário (Aux_Indices A:B)
    const ai = lin('Aux_Indices'), cdi = [];
    ai.slice(1).forEach((r) => { if (typeof r[0] === 'number' && typeof r[1] === 'number') cdi.push([serialParaISO(r[0]), r[1]]); });
    if (cdi.length) out.cdi = cdi;
    // ---- Carteira (ativos) e compras
    const ca = lin('Carteira');
    const hi = ca.findIndex((r) => T(r[2]) === 'Ticker' && T(r[8]) === 'Valor R$');
    if (hi >= 0) {
      const c = {}; ca[hi].forEach((x, j) => { if (x !== null) c[T(x)] = j; });
      const ativos = [];
      for (let i = hi + 1; i < ca.length; i++) {
        const r = ca[i]; if (vazio(r[c['Classe']]) || vazio(r[c['Ticker']])) break;
        ativos.push({ classe: T(r[c['Classe']]), ticker: T(r[c['Ticker']]), qtdInicial: typeof r[c['Qtd inicial']] === 'number' ? r[c['Qtd inicial']] : 0,
          valorManual: vazio(r[c['Valor manual']]) ? '' : r[c['Valor manual']], valor: typeof r[c['Valor R$']] === 'number' ? r[c['Valor R$']] : 0,
          qtd: typeof r[c['Qtd']] === 'number' ? r[c['Qtd']] : 0, nota: typeof r[c['Nota']] === 'number' ? r[c['Nota']] : null });
      }
      out.carteira = { ativos, valor: ativos.reduce((s, a) => s + a.valor, 0), em: new Date().toISOString().slice(0, 10) };
      // tabela de classes (acima dos ativos): meta, questionário, fração e o risco % gravado (vem da Correlação; o app não recalcula)
      const hk = ca.findIndex((r) => T(r[1]) === 'Classe' && T(r[2]) === 'Meta %');
      if (hk >= 0) {
        const k = {}; ca[hk].forEach((x, j) => { if (x !== null) k[T(x)] = j; });
        const classes = [];
        for (let i = hk + 1; i < ca.length; i++) {
          const r = ca[i]; const nome = T(r[k['Classe']]); if (nome === '' || nome === 'Total') break;
          classes.push({ classe: nome, meta: +r[k['Meta %']] || 0, questionario: T(r[k['Questionário']]), fracao: T(r[k['Fração']]) !== 'Não', risco: typeof r[k['Risco %']] === 'number' ? r[k['Risco %']] : null });
        }
        if (classes.length) out.carteira.classes = classes;
      }
      // câmbio (tabela Moeda | Par | Manual | Taxa, à direita das classes) e parâmetros do aporte (K2:K6, N2:N3)
      const cam = {}; const hm = ca.findIndex((r) => T(r[24]) === 'Moeda');
      if (hm >= 0) for (let i = hm + 1; i < ca.length && !vazio(ca[i][24]); i++) { const v = typeof ca[i][26] === 'number' ? ca[i][26] : ca[i][27]; if (typeof v === 'number') cam[T(ca[i][24])] = v; }
      const pn = (i, j) => (ca[i] && typeof ca[i][j] === 'number' ? ca[i][j] : null);
      out.carteira.cambio = cam;
      out.carteira.cfg = { aporte: pn(4, 10) || 0, minimo: pn(5, 10) === null ? 1 : pn(5, 10), rendBR: pn(1, 10) || 0, rendUS: pn(2, 10) || 0, minRem: pn(1, 13) === null ? 500 : pn(1, 13), minBTC: pn(2, 13) === null ? 200 : pn(2, 13) };
    }
    // Carteira_Notas: perguntas (Questionário | Nº | Pergunta) e respostas por ticker (R1..R11)
    {
      const nl = lin('Carteira_Notas'), hn = nl.findIndex((r) => T(r[1]) === 'Ticker' && T(r[2]) === 'Questionário');
      if (hn >= 0) {
        const perguntas = [], respostas = {};
        for (let i = hn + 1; i < nl.length; i++) {
          const r = nl[i];
          if (T(r[19]) !== '' && T(r[21]) !== '') perguntas.push({ questionario: T(r[19]), n: +r[20] || 0, pergunta: T(r[21]) });
          if (T(r[1]) !== '') respostas[T(r[1])] = { questionario: T(r[2]), r: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((j) => T(r[j])), em: typeof r[16] === 'number' ? serialParaISO(r[16]) : '' };
        }
        if (out.carteira) { out.carteira.perguntas = perguntas; out.carteira.respostas = respostas; }
      }
    }
    // Carteira_Correlacao: retrato gravado pela planilha (o app não baixa cotações)
    {
      const cl = lin('Carteira_Correlacao'), hr = cl.findIndex((r) => T(r[1]) === 'Resumo'), ha = cl.findIndex((r) => T(r[1]) === 'Ativo' && T(r[2]) === 'Classe');
      if (hr >= 0 && ha > hr && out.carteira) {
        const num = (v) => (typeof v === 'number' ? v : null), resumo = [];
        for (let i = hr + 1; i < ha && T(cl[i][1]) !== ''; i++) if (num(cl[i][9]) !== null) resumo.push({ k: T(cl[i][1]), v: cl[i][9] });
        const periodo = T(cl[hr + 1][9]), hc = cl.findIndex((r, i) => i >= hr && T(r[12]) === 'Classe');
        const classes = [], matCls = [], pesoCls = [];
        if (hc >= 0) { const cab = cl[hc]; let ce = 13; while (T(cab[ce]) !== '' && T(cab[ce]) !== 'Peso') { classes.push(T(cab[ce])); ce++; }
          for (let i = hc + 1; i < cl.length && T(cl[i][12]) !== '' && classes.includes(T(cl[i][12])); i++) { matCls.push(classes.map((_, j) => num(cl[i][13 + j]))); pesoCls.push(num(cl[i][13 + classes.length])); } }
        const ativos = [], nomes = [], matAt = [];
        for (let i = ha + 1; i < cl.length && T(cl[i][1]) !== ''; i++) { const r = cl[i];
          ativos.push({ ativo: T(r[1]), classe: T(r[2]), serie: T(r[3]), moeda: T(r[4]), usar: T(r[5]), peso: num(r[6]) || 0, meses: num(r[7]) || 0, saltos: num(r[8]) || 0, vol: num(r[9]), corr: num(r[10]) });
          nomes.push(T(r[12])); const lin2 = []; for (let j = 13; j < 13 + 200; j++) { if (j - 13 >= 0 && lin2.length >= 0 && cl[ha][j] === undefined) break; if (T(cl[ha][j]) === '') break; lin2.push(num(r[j])); } matAt.push(lin2); }
        out.carteira.correlacao = { periodo, resumo, classes, matCls, pesoCls, ativos, nomes, matAt };
      }
    }
    // DB_Notas: nota do mês (Chave "aaaa|mês" | Texto)
    { const MESN = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'], nm = {};
      lin('DB_Notas').forEach((r) => { const k = T(r[0]), t = T(r[1]).trim(); const m = k.match(/^(\d{4})\|(.+)$/); if (m && t) { const i = MESN.indexOf(m[2].trim().toLowerCase()); if (i >= 0) nm[m[1] + '-' + String(i + 1).padStart(2, '0')] = t; } });
      out.notasMes = nm; }
    const cc = lin('Carteira_Compras'), hc = cc.findIndex((r) => T(r[1]) === 'Data' && T(r[2]) === 'Classe' && T(r[5]) === 'Valor R$');
    if (hc >= 0) {
      const compras = [];
      for (let i = hc + 1; i < cc.length; i++) { const r = cc[i]; if (typeof r[1] !== 'number') continue; compras.push({ data: serialParaISO(r[1]), classe: T(r[2]), ticker: T(r[3]), qtd: +r[4] || 0, valor: +r[5] || 0, aporte: T(r[6]) }); }
      out.carteiraCompras = compras;
      // TabelaRendimentos (Aporte | Rend. R$ | Rend. US$): rendimentos usados em cada plano de aporte
      const rr = []; cc.forEach((r, i) => { const j = r.findIndex((x) => T(x) === 'Aporte'); if (j >= 0 && T(r[j + 1]) === 'Rend. R$' && T(r[j + 2]) === 'Rend. US$') for (let k = i + 1; k < cc.length && T(cc[k][j]) !== ''; k++) rr.push({ aporte: T(cc[k][j]), rendBR: +cc[k][j + 1] || 0, rendUS: +cc[k][j + 2] || 0 }); });
      out.carteiraRendimentos = rr;
    }
    // ---- Liberdade
    const li = lin('Liberdade');
    if (li.length) {
      const n0 = (v) => (typeof v === 'number' ? v : null);
      const taxa = n0(rot(li, 'Taxa de retirada (ao ano)')), ret = n0(rot(li, 'Retorno real (ao ano)')), man = n0(rot(li, 'Aporte mensal'));
      const meses = n0(rot(li, 'Meses na média')), nasc = n0(rot(li, 'Ano de nascimento'));
      const mret = n0(rot(li, 'retorno real (ao ano)')), maporte = n0(rot(li, 'aporte (R$/mês; vazio = o das premissas)')), mate = rot(li, 'mostrar até');
      const lib = { taxa: taxa > 0 ? taxa : 0.04, ret: ret > 0 ? ret : 0.05, aporteMan: man, meses: meses >= 1 ? Math.trunc(meses) : 12, nasc: nasc || 0,
        marcos: { ret: mret, aporte: maporte, ate: T(mate) === '5 milhões' ? '5 milhões' : '1 milhão' }, pat: [], custoConta: {} };
      const hp = li.findIndex((r) => T(r[1]) === 'Item' && T(r[2]) === 'Valor R$' && T(r[3]) === 'Conta?');
      for (let i = hp + 1; hp >= 0 && i < li.length; i++) {
        const r = li[i]; if (vazio(r[1]) || T(r[1]).startsWith('Total')) break;
        lib.pat.push({ item: T(r[1]), valor: typeof r[2] === 'number' ? r[2] : null, conta: T(r[3]) === 'Não' ? 'Não' : 'Sim', obs: T(r[4]), auto: T(r[1]) === 'Carteira' });
      }
      const hg = li.findIndex((r) => T(r[1]) === 'Grupo' && T(r[2]) === 'Conta?');
      for (let i = hg + 1; hg >= 0 && i < li.length; i++) { const r = li[i]; if (vazio(r[1]) || T(r[1]).startsWith('Total')) break; if (T(r[2]) === 'Não' || (T(r[1]).startsWith('Caixinhas (') && T(r[2]) === 'Sim')) lib.custoConta[T(r[1])] = T(r[2]); }
      if (!lib.pat.length) lib.pat = [{ item: 'Carteira', valor: null, conta: 'Sim', obs: 'automático (aba Carteira)', auto: true }, { item: 'Verallia (Amundi)', valor: null, conta: 'Sim', obs: '' }, { item: 'Previdência', valor: null, conta: 'Não', obs: '' }, { item: 'Outros', valor: null, conta: 'Sim', obs: '' }];
      out.liberdade = lib;
    } else avisos.push('Aba Liberdade não encontrada: premissas da Liberdade com os padrões.');
    return out;
  }

  function importarArrayBuffer(buf, XLSX) {
    const wb = XLSX.read(buf, { type: 'array', cellDates: false, bookVBA: false });
    return importarWorkbook(wb, XLSX);
  }

  const api = { importarArrayBuffer, importarWorkbook, serialParaISO };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Importador = api;
})(typeof window !== 'undefined' ? window : globalThis);
