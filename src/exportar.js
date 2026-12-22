// Exportar para a planilha: um CSV por aba (ou bloco de aba) que o app pode mudar, num .zip, para uma macro
// VBA gravar de volta no Gastos.xlsm. Formato descrito em docs/exportar.md (e no LEIA-ME.txt do zip).
// Cada CSV tem as colunas na mesma ordem da aba (o inverso do importer.js). Puro: gerar(dados) -> arquivos; zip(arquivos) -> bytes.
(function (root) {
  'use strict';
  const VERSAO = 1;
  const MESN = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const vazio = (v) => v === null || v === undefined || v === '';
  const num = (v) => (vazio(v) || !isFinite(+v) ? '' : String(Math.round(+v * 1e6) / 1e6));   // ponto decimal, sem milhar
  const qtd8 = (v) => (vazio(v) || !isFinite(+v) ? '' : (+v).toFixed(8).replace(/\.?0+$/, ''));   // v1.18 · quantidade com as 8 casas que o app guarda (cripto)
  const txt = (v) => (vazio(v) ? '' : String(v));
  const simNao = (b) => (b ? 'Sim' : 'Não');
  // v1.17 · hora gravada em Greenwich (termina em Z, de antes da v1.17) sai na hora local: depois das 21h ia com o dia seguinte
  const p2 = (n) => String(n).padStart(2, '0');
  const dataHora = (v) => {
    const s = txt(v);
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$/.test(s)) { const d = new Date(s); if (!isNaN(d)) return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
    return s.slice(0, 16);
  };

  // [arquivo, aba, onde na aba, cabeçalho, linhas]
  function tabelas(d) {
    const T = [], add = (arquivo, aba, onde, cab, linhas) => T.push({ arquivo, aba, onde, cab, linhas });
    add('Gastos', 'Gastos', 'Tabela1 (A:G), substitui todas as linhas', ['Data', 'Descrição', 'Valor [R$]', 'Precisava?', 'Forma de pagamento', 'Observações', 'ID cartão'],
      // pago com caixinha (campo do app): na planilha volta a ser "caixinha: nome" nas Observações + a linha "Resgate: nome"
      (d.gastos || []).flatMap((g) => {
        const cx = String(g.cx || '').trim(), obs = cx ? 'caixinha: ' + cx + (txt(g.obs) ? '; ' + txt(g.obs) : '') : txt(g.obs);
        const l = [[txt(g.data), txt(g.desc), num(g.valor), txt(g.precisava), txt(g.forma), obs, txt(g.idCartao)]];
        if (cx) l.push([txt(g.data), 'Resgate: ' + cx, num(-(+g.valor || 0)), '—', 'Reserva', 'cobre: ' + String(g.desc || '').trim(), '']);
        return l;
      }));
    add('Renda', 'Renda', 'Tabela2 (A:E)', ['Data', 'Descrição', 'Renda', 'Situação', '% investir'],
      (d.renda || []).map((r) => [txt(r.data), txt(r.desc), num(r.valor), txt(r.situacao), num(r.pctInvestir)]));
    add('Outras_entradas', 'Outras entradas', 'A:D a partir da linha 2', ['Data', 'Descrição', 'Valor (R$)', 'Observações'],
      (d.ganhos || []).map((g) => [txt(g.data), txt(g.desc), num(g.valor), txt(g.obs)]));
    add('Acertos', 'Acertos', 'A:K a partir da linha 2', ['ID', 'Tipo', 'Data', 'Descrição', 'Pessoa', 'Valor (R$)', 'Acertado (R$)', 'Situação', 'Acertado em', 'Precisava?', 'Histórico'],
      (d.acertos || []).map((a) => [num(a.id), txt(a.tipo), txt(a.data), txt(a.desc), txt(a.pessoa), num(a.valor), num(a.acertado), txt(a.situacao), txt(a.quando), txt(a.prec), txt(a.hist)]));
    const en = (d.entradas || {}), le = [];
    Object.keys(en.ajuste || {}).sort().forEach((m) => le.push(['pm_ajuste', m, num(en.ajuste[m])]));
    Object.keys(en.pago || {}).sort().forEach((m) => le.push(['pm_pago', m, num(en.pago[m])]));
    add('DB_Entradas', 'DB_Entradas', 'A:C a partir da linha 2 (Ajuste e Pago do Painel_Mensal)', ['Campo', 'Mês', 'Valor'], le);
    add('DB_Percentuais', 'DB_Percentuais', 'A:E a partir da linha 2', ['Chave (Ano|Mês|Linha)', 'Ano', 'Mês', 'Linha', 'Percentual'],
      (d.percentuais || []).map((p) => { const a = p.mes.slice(0, 4), m = MESN[+p.mes.slice(5, 7) - 1]; return [a + '|' + m + '|' + p.linha, a, m, txt(p.linha), num(p.pct)]; }));
    add('DB_PlanoCongelado', 'DB_PlanoCongelado', 'A:H a partir da linha 2', ['Mês (aaaa-mm)', 'Linha', '% planejado', 'R$ planejado', 'Renda base', 'Congelado em', 'Primeiro congelamento', 'Como'],
      (d.planoCongelado || []).map((p) => [txt(p.mes), txt(p.linha), num(p.pct), num(p.rs), num(p.base), dataHora(p.congeladoEm), dataHora(p.primeiro), txt(p.como)]));
    add('DB_Notas', 'DB_Notas', 'A:B a partir da linha 2', ['Chave', 'Texto'],
      Object.keys(d.notasMes || {}).sort().filter((m) => String(d.notasMes[m] || '').trim()).map((m) => [m.slice(0, 4) + '|' + MESN[+m.slice(5, 7) - 1], txt(d.notasMes[m])]));
    // caixinhas
    add('Caixinhas_Cadastro', 'Caixinhas_Cadastro', 'A:T a partir da linha 2 (colunas pelo cabeçalho)', ['Nome', 'Criada em (aaaa-mm)', 'Ativa?', 'Saldo no app (R$)', 'Saldo em', 'Meta (R$)', 'Meta até (aaaa-mm)', 'Obs. do saldo', 'Tipo (Reserva/Consumo)', 'Projetar até (aaaa-mm)', 'Ordem', 'Rende % ao ano (vazio = geral)', 'Aporte dela', 'Dela: valor', 'Dela desde (aaaa-mm)', 'Diferença na conferência (R$)', 'Reserva de emergência (Sim)', 'Custo de vida', 'Ícone (vazio = automático)', 'Cor (1-8; vazio = automática)'],
      (d.caixinhas || []).map((c) => [txt(c.nome), txt(c.criada), simNao(c.ativa), num(c.saldoApp), txt(c.saldoEm), num(c.meta), txt(c.metaAte), txt(c.obsSaldo), txt(c.tipo), txt(c.proj), num(c.ordem), num(c.taxa), txt(c.delaModo), num(c.delaValor), txt(c.delaDesde), num(c.dif), txt(c.emerg), txt(c.custoVida), txt(c.icone), num(c.cor)]));
    add('Caixinhas_Config', 'Caixinhas_Config', 'A:C a partir da linha 2 (% do salário por mês)', ['Caixa', 'Mês (aaaa-mm)', '% Renda'],
      (d.caixinhasPct || []).map((c) => [txt(c.nome), txt(c.mes), num(c.pct)]));
    add('Caixinhas_Dela', 'Caixinhas_Dela', 'A:E a partir da linha 2', ['Caixinha', 'Mês (aaaa-mm)', 'Valor (R$)', 'Obs.', 'Depositado em'],
      (d.caixinhasDela || []).map((c) => [txt(c.caixinha), txt(c.mes), num(c.valor), txt(c.obs), txt(c.depositado)]));
    add('Caixinhas_Saidas', 'Caixinhas_Saidas', 'A:D a partir da linha 2 (a aba é criada se não existir)', ['Caixinha', 'Mês (aaaa-mm)', 'Valor (R$)', 'Descrição'],
      (d.caixinhasSaidas || []).map((c) => [txt(c.caixinha), txt(c.mes), num(c.valor), txt(c.desc)]));
    add('Caixinhas_Saldo', 'Caixinhas_Saldo', 'A:D a partir da linha 2', ['Data', 'Caixinha', 'Valor', 'Obs.'],
      (d.caixinhasSaldo || []).map((c) => [txt(c.data), txt(c.caixinha), num(c.valor), txt(c.obs)]));
    add('Caixinhas_Terceiros', 'Caixinhas_Terceiros', 'A:E a partir da linha 2 (a aba é criada se não existir)', ['Data', 'Caixinha', 'Valor (R$)', 'De quem', 'Obs.'],
      (d.caixinhasTerceiros || []).map((c) => [txt(c.data), txt(c.caixinha), num(c.valor), txt(c.de), txt(c.obs)]));
    // cartões (três blocos lado a lado na mesma aba)
    const ct = d.cartoes || {};
    add('Aux_Cartoes_Pagamentos', 'Aux_Cartoes', 'A:F a partir da linha 2', ['Código', 'Data', 'Cartão', 'Valor', 'Obs.', 'Gravado em'],
      (ct.pagamentos || []).map((p) => [txt(p.cod), txt(p.data), txt(p.cartao), num(p.valor), txt(p.obs), dataHora(p.gravadoEm)]));
    add('Aux_Cartoes_Alocacoes', 'Aux_Cartoes', 'H:L a partir da linha 2', ['Pagamento', 'ID', 'Valor', 'Valor da compra', 'Gravado em'],
      (ct.alocacoes || []).map((a) => [txt(a.pg), txt(a.id), num(a.valor), num(a.snap), dataHora(a.em)]));
    add('Aux_Cartoes_Conferencias', 'Aux_Cartoes', 'N:T a partir da linha 2', ['Conferido em', 'Onde', 'Banco', 'Planilha', 'Diferença', 'Situação', 'Explicação'],
      (ct.conferencias || []).map((c) => [dataHora(c.em), txt(c.onde), num(c.banco), num(c.plan), num(c.dif), txt(c.sit), txt(c.exp)]));
    // assinaturas
    add('Assinaturas_Cadastro', 'Assinaturas_Cadastro', 'A:H a partir da linha 2 (G:H = ícone e cor da grade)', ['Nome', 'Frequência', 'Ativa?', 'Dia', 'Início (aaaa-mm)', 'Essencial?', 'Ícone (grade)', 'Cor (grade)'],
      (d.assinaturas || []).map((a) => [txt(a.nome), txt(a.frequencia), simNao(a.ativa), num(a.dia), txt(a.inicio), txt(a.essencial), txt(a.categoria), a.cor ? num(a.cor) : '']));
    add('Assinaturas_Config', 'Assinaturas_Config', 'A:C a partir da linha 2', ['Nome', 'Valor', 'Vigência (a partir de, aaaa-mm)'],
      (d.assinaturasConfig || []).map((a) => [txt(a.nome), num(a.valor), txt(a.vig)]));
    // planejados (itens A:O e meses mudados à mão R:T)
    const pl = d.planejados || {};
    add('Aux_Planejados_Itens', 'Aux_Planejados', 'A:O a partir da linha 2', ['ID', 'Nome', 'Tipo', 'Valor', 'A cada', 'Início', 'Fim', 'Grupo', 'Caixinha', 'Reajuste', 'Palavra', 'Ativo', 'Obs', 'Lançar', 'Dia'],
      (pl.itens || []).map((i) => [num(i.id), txt(i.nome), txt(i.tipo), num(i.valor), num(i.cada), txt(i.ini), txt(i.fim), txt(i.grupo), txt(i.caixinha), num(i.reajuste), txt(i.palavra), simNao(i.ativo !== false), txt(i.obs), txt(i.lancar), i.dia ? num(i.dia) : '']));
    add('Aux_Planejados_Meses', 'Aux_Planejados', 'R:T a partir da linha 2', ['ID', 'Mês', 'Valor'],
      (pl.meses || []).map((m) => [num(m.id), txt(m.mes), num(m.valor)]));
    add('Aux_Grupos', 'Aux_Grupos', 'A:C a partir da linha 2 (a coluna D, Natureza, fica como está)', ['Palavra-chave', 'Grupo', 'Tipo'],
      (d.regrasGrupos || []).map((r) => [txt(r.chave), txt(r.grupo), txt(r.tipo)]));
    // carteira
    const ca = d.carteira || {};
    add('Carteira_Classes', 'Carteira', 'tabela de classes (cabeçalho "Classe | Meta %"): Classe, Meta %, Questionário, Fração', ['Classe', 'Meta %', 'Questionário', 'Fração'],
      (ca.classes || []).map((c) => [txt(c.classe), num(c.meta), txt(c.questionario), c.fracao === false ? 'Não' : 'Sim']));
    add('Carteira_Ativos', 'Carteira', 'tabela de ativos (cabeçalho "Ticker ... Valor R$"): colunas pelo nome', ['Classe', 'Ticker', 'Qtd', 'Valor manual', 'Valor R$', 'Nota'],
      (ca.ativos || []).map((a) => [txt(a.classe), txt(a.ticker), qtd8(a.qtd !== undefined ? a.qtd : a.qtdInicial), a.digitado ? num(a.valor) : txt(a.valorManual), num(a.valor), num(a.nota)]));
    add('Carteira_Compras', 'Carteira_Compras', 'tabela "Data | Classe | Ticker | Qtd | Valor R$ | Aporte"', ['Data', 'Classe', 'Ticker', 'Qtd', 'Valor R$', 'Aporte'],
      (d.carteiraCompras || []).map((c) => [txt(c.data), txt(c.classe), txt(c.ticker), qtd8(c.qtd), num(c.valor), txt(c.aporte)]));
    if ((d.carteiraVendas || []).length) add('Carteira_Vendas', 'Carteira_Vendas', 'vendas registradas no app: "Data | Classe | Ticker | Qtd | Valor recebido R$"', ['Data', 'Classe', 'Ticker', 'Qtd', 'Valor recebido R$'],
      d.carteiraVendas.map((c) => [txt(c.data), txt(c.classe), txt(c.ticker), qtd8(c.qtd), num(c.valor)]));
    add('Carteira_Notas', 'Carteira_Notas', 'respostas por ticker (R1..R11) e a data', ['Ticker', 'Questionário', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9', 'R10', 'R11', 'Respondido em'],
      Object.keys(ca.respostas || {}).map((t) => { const r = ca.respostas[t] || {}, rr = (r.r || []).slice(0, 11); while (rr.length < 11) rr.push(''); return [t, txt(r.questionario)].concat(rr.map(txt), [txt(r.em)]); }));
    add('Desejos', 'Desejos', 'tabela "Item ..." (colunas B, C, D, E, H, K)', ['Item', 'Valor', 'Prioridade', 'Adicionado em', 'Decisão', 'Obs.'],
      (d.desejos || []).map((x) => [txt(x.item), num(x.valor), txt(x.prioridade), txt(x.adicionado), txt(x.decisao), txt(x.obs)]));
    add('Carro_Config', 'Carro_Config', 'linhas abaixo de "Palavra | Tipo"', ['Palavra', 'Tipo'],
      (d.carroPalavras || []).map((c) => [txt(c.palavra), txt(c.tipo)]));
    const fl = d.fotosLiberdade || {};
    add('Liberdade_Historico', 'Liberdade', 'tabela "Mês | Patrimônio | ..." (colunas J:P), uma foto por mês', ['Mês', 'Patrimônio', 'Custo', 'Meta', 'Liberdade', 'Aporte', 'Anos'],
      Object.keys(fl).sort().map((m) => { const f = fl[m] || {}; return [m, num(f.pat), num(f.custo), num(f.meta), num(f.lib), num(f.aporte), num(f.anos)]; }));
    // nomes ocultos e premissas (Nome = nome definido da planilha; "saude." e "liberdade." = campos das abas)
    const cfg = [], pc = (n, v) => { if (!vazio(v)) cfg.push([n, typeof v === 'number' ? num(v) : txt(v)]); };
    const pd = d.planoDias || {}; pc('cfg_PlanoDiaCongela', pd.congela); pc('cfg_PlanoDiaLimite', pd.limite);
    const oc = d.orcCfg || {}; pc('cfg_OrcInicio', oc.inicio); pc('cfg_OrcMediaMeses', oc.media); pc('cfg_DiasFrenteAssin', oc.assin); pc('cfg_DiasFrenteMeta', oc.meta);
    pc('cfg_MesesForaModelo', d.mesesForaModelo); pc('bd_FaseProj', d.faseProj);
    pc('cv_Meses', (d.premissas || {}).cvMeses); pc('lib_Extra', (d.premissas || {}).ticket);
    const mapaOp = { rendimento: 'cx_Rendimento', taxa: 'cx_TaxaAno', alvo: 'cx_Alvo', modo: 'cx_Modo', parte: 'cx_Parte', cons: 'cx_ConsumoNoTotal', hist: 'cx_Historico', grafDela: 'cx_GrafDela', limite: 'cx_LimitePct', renda: 'cx_RendaDela', dia: 'cx_DiaDela', visaoCons: 'cx_VisaoConsumo', periodoGastos: 'cx_PeriodoGastos', ppModo: 'pp_ConsumoModo', ppPct: 'pp_ConsumoPct' };
    Object.keys(d.cxOpcoes || {}).forEach((k) => { if (mapaOp[k]) pc(mapaOp[k], d.cxOpcoes[k]); });
    pc('plan_ValorHoraCent', d.valorHora ? Math.round(d.valorHora * 100) : '');
    pc('tema', d.tema);
    ['saude', 'liberdade'].forEach((s) => { const o = d[s] || {}; Object.keys(o).forEach((k) => { const v = o[k]; if (v === null || typeof v === 'object') return; pc(s + '.' + k, v); }); });
    add('Config', '(nomes definidos e campos de Saúde/Liberdade)', 'Nome | Valor', ['Nome', 'Valor'], cfg);
    return T;
  }

  // CSV: ";" entre campos, aspas quando precisa, CRLF, UTF-8 com BOM
  const campo = (v) => { const s = String(v); return /[;"\r\n]|^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csv = (t) => '﻿' + [t.cab].concat(t.linhas).map((l) => l.map(campo).join(';')).join('\r\n') + '\r\n';

  function leiaMe(T, hoje) {
    return '﻿' + ['Exportado do app Minhas finanças em ' + hoje + ' (formato ' + VERSAO + ').', '',
      'Cada arquivo .csv = uma aba (ou um bloco de uma aba) do Gastos.xlsm, com as colunas na mesma ordem da aba.',
      'Separador ";", texto entre aspas quando tem ";", aspas ou quebra de linha (aspas dobradas dentro). UTF-8 com BOM, linhas CRLF.',
      'Datas: aaaa-mm-dd; data e hora: aaaa-mm-ddThh:mm; mês: aaaa-mm. Números: ponto decimal, sem separador de milhar. Vazio = célula vazia.',
      'Cada arquivo traz a lista inteira daquela tabela: a importação substitui as linhas da tabela, não soma.', '',
      'Arquivo | aba | onde | linhas'].concat(T.map((t) => t.arquivo + '.csv | ' + t.aba + ' | ' + t.onde + ' | ' + t.linhas.length)).join('\r\n') + '\r\n';
  }

  function gerar(dados, hoje) {
    const T = tabelas(dados || {}), arqs = T.map((t) => ({ nome: t.arquivo + '.csv', texto: csv(t) }));
    arqs.unshift({ nome: 'LEIA-ME.txt', texto: leiaMe(T, hoje) });
    arqs.push({ nome: 'manifesto.json', texto: JSON.stringify({ formato: VERSAO, exportadoEm: hoje, arquivos: T.map((t) => ({ arquivo: t.arquivo + '.csv', aba: t.aba, onde: t.onde, colunas: t.cab, linhas: t.linhas.length })) }, null, 1) });
    return arqs;
  }

  // .zip sem compressão (método 0), suficiente para CSV e lido pelo Windows/Shell.Application
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const utf8 = (s) => (typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(s) : Uint8Array.from(Buffer.from(s, 'utf8')));
  function zip(arqs, quando) {
    const d = quando || new Date(), dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xffff, dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff;
    const partes = [], central = []; let off = 0;
    const u16 = (v) => [v & 0xff, (v >>> 8) & 0xff], u32 = (v) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];
    arqs.forEach((a) => {
      const nome = utf8(a.nome), dados = a.bytes || utf8(a.texto), c = crc32(dados);
      const loc = Uint8Array.from([].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(dt), u16(dd), u32(c), u32(dados.length), u32(dados.length), u16(nome.length), u16(0)));
      partes.push(loc, nome, dados);
      central.push(Uint8Array.from([].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(dt), u16(dd), u32(c), u32(dados.length), u32(dados.length), u16(nome.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(off))), nome);
      off += loc.length + nome.length + dados.length;
    });
    const tamC = central.reduce((s, x) => s + x.length, 0);
    const fim = Uint8Array.from([].concat(u32(0x06054b50), u16(0), u16(0), u16(arqs.length), u16(arqs.length), u32(tamC), u32(off), u16(0)));
    const tudo = partes.concat(central, [fim]), out = new Uint8Array(tudo.reduce((s, x) => s + x.length, 0));
    let p = 0; tudo.forEach((x) => { out.set(x, p); p += x.length; });
    return out;
  }

  const api = { VERSAO, tabelas, gerar, zip, csv, crc32 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Exportar = api;
})(typeof window !== 'undefined' ? window : globalThis);
