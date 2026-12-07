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
    const n = Number(String(v).replace(',', '.'));
    return isFinite(n) ? n : 0;
  }

  function txt(v) {
    return v === null || v === undefined ? '' : String(v);
  }

  function linhas(ws, XLSX) {
    if (!ws) return [];
    return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: false });
  }

  function importarWorkbook(wb, XLSX) {
    const avisos = [];
    const aba = (n) => wb.Sheets[n];

    // Gastos (Tabela1): Data | Descrição | Valor | Precisava? | Forma | Observações | ID cartão
    const gastos = [];
    linhas(aba('Gastos'), XLSX).slice(1).forEach((r) => {
      const data = serialParaISO(r[0]);
      const desc = txt(r[1]).trim();
      if (!data && !desc && (r[2] === null || r[2] === '')) return;
      gastos.push({
        data, desc, valor: num(r[2]), precisava: txt(r[3]).trim(),
        forma: txt(r[4]).trim(), obs: txt(r[5]), idCartao: txt(r[6]),
      });
    });

    // Renda (Tabela2): Data | Descrição | Renda | Situação | % investir
    const renda = [];
    linhas(aba('Renda'), XLSX).slice(1).forEach((r) => {
      const data = serialParaISO(r[0]);
      if (!data && (r[2] === null || r[2] === '')) return;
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
    linhas(aba('Caixinhas_Cadastro'), XLSX).slice(1).forEach((r) => {
      const nome = txt(r[0]).trim();
      if (!nome) return;
      caixinhas.push({
        nome, criada: mesTexto(r[1]), ativa: txt(r[2]).trim() === 'Sim',
        saldoApp: typeof r[3] === 'number' ? r[3] : null, saldoEm: serialParaISO(r[4]),
        meta: typeof r[5] === 'number' ? r[5] : null, tipo: txt(r[8]).trim(),
      });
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

    // Acertos: ID | Tipo | Data | Descrição | Pessoa | Valor | Acertado | Situação
    const acertos = [];
    linhas(aba('Acertos'), XLSX).slice(1).forEach((r) => {
      if (r[1] === null || r[1] === '') return;
      acertos.push({ id: r[0], tipo: txt(r[1]), data: serialParaISO(r[2]), desc: txt(r[3]), pessoa: txt(r[4]),
        valor: num(r[5]), acertado: num(r[6]), situacao: txt(r[7]) });
    });

    // Plano do mês congelado e % do orçamento
    const planoCongelado = [];
    linhas(aba('DB_PlanoCongelado'), XLSX).slice(1).forEach((r) => {
      const mes = mesTexto(r[0]);
      if (!mes) return;
      planoCongelado.push({ mes, linha: txt(r[1]), pct: num(r[2]), rs: num(r[3]), base: num(r[4]) });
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
    nomes.forEach((n) => {
      if (n.Name === 'bd_FaseProj') {
        const m = String(n.Ref || '').match(/^"(.*)"$/);
        if (m) faseProj = m[1];
      }
    });

    if (!gastos.length) avisos.push('Nenhum gasto encontrado na aba Gastos.');
    if (!renda.length) avisos.push('Nenhuma renda encontrada na aba Renda.');

    return {
      versao: 1,
      importadoEm: new Date().toISOString(),
      gastos, renda, entradas: { ajuste, pago }, ganhos, caixinhas, caixinhasPct, planoCongelado,
      percentuais, faseProj, caixinhasSaldo, acertos, avisos,
    };
  }

  function importarArrayBuffer(buf, XLSX) {
    const wb = XLSX.read(buf, { type: 'array', cellDates: false, bookVBA: false });
    return importarWorkbook(wb, XLSX);
  }

  const api = { importarArrayBuffer, importarWorkbook, serialParaISO };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Importador = api;
})(typeof window !== 'undefined' ? window : globalThis);
