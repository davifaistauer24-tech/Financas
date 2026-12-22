// Assinaturas e gastos planejados automáticos — porte de ModuloAssinaturas, frm_GerenciarAssinaturas
// (só o que afeta cálculo) e ModuloPlanejados / clsPlanejados (provisões "planejado: N", realizado
// "planejado #N", lançamento automático, vencimento). Puro: mexe em dados.gastos / dados.assinaturas /
// dados.assinaturasConfig / dados.planejados e devolve contagens. O Atualizar da planilha roda as duas
// rotinas no começo da cascata (GerarLancamentosAssinaturas, depois PlanSincronizarGastos): aqui,
// Auto.atualizar(dados, hoje) faz o mesmo antes de cada recálculo.
(function (root) {
  'use strict';

  const M = () => (typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Motor);
  const r2 = (x) => { const s = x < 0 ? -1 : 1; return s * Math.round(Math.abs(x) * 100 + 1e-9) / 100; };
  const somaMes = (k, n) => { let a = +k.slice(0, 4), m = +k.slice(5, 7) - 1 + n; a += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return a + '-' + String(m + 1).padStart(2, '0'); };
  const difMeses = (a, b) => (+b.slice(0, 4) * 12 + +b.slice(5, 7)) - (+a.slice(0, 4) * 12 + +a.slice(5, 7));
  const diasNoMes = (k) => new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7), 0)).getUTCDate();
  const norm = (s) => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const dataNoMes = (k, dia) => k + '-' + String(Math.min(dia, diasNoMes(k))).padStart(2, '0');
  const MES_OK = /^\d{4}-(0[1-9]|1[0-2])$/;
  const mesValido = (s) => { s = String(s || '').trim(); return MES_OK.test(s) ? s : ''; };
  const INTERVALO = { Mensal: 1, Trimestral: 3, Semestral: 6, Anual: 12 };

  // =====================================================================
  // ASSINATURAS
  // =====================================================================
  // ChaveAssinatura: sem maiúsculas, acentos e espaços a mais (liga cadastro, preços e lançamentos)
  const chaveAss = (nome) => norm(String(nome || '').replace(/ /g, ' ')).replace(/ {2,}/g, ' ');
  const mesmaAss = (a, b) => chaveAss(a) === chaveAss(b) && chaveAss(a) !== '';
  const diaCobranca = (v) => { const n = Math.trunc(Number(v)); return isFinite(n) && n >= 1 && n <= 31 ? n : 1; };
  const ehAss = (g) => String(g.forma || '').trim() === 'Assinatura';

  // v1.20 · cobranças que a pessoa tirou ou mudou no Extrato: dados.assMexidas = { 'nome|aaaa-mm': 'tirada' | 'mudada' }.
  // Tirada não volta; mudada fica com o valor e a data que a pessoa pôs. Antes o recálculo refazia as duas.
  const marcaAss = (dados, nome, mes) => ((dados.assMexidas || {})[chaveAss(nome) + '|' + mes] || '');
  function marcarAss(dados, nome, mes, marca) {
    const k = chaveAss(nome) + '|' + mes;
    if (marca) (dados.assMexidas = dados.assMexidas || {})[k] = marca; else if (dados.assMexidas) delete dados.assMexidas[k];
  }
  // tira as marcas de uma assinatura do mês em diante (só as do tipo dado, se vier)
  function limparMarcasAss(dados, nome, desde, so) {
    const p = chaveAss(nome) + '|';
    Object.keys(dados.assMexidas || {}).forEach((k) => { if (k.startsWith(p) && k.slice(p.length) >= desde && (!so || dados.assMexidas[k] === so)) delete dados.assMexidas[k]; });
  }

  // GerarLancamentosAssinaturas: do mês atual a +12 meses, cria o que falta, reajusta o preço e a data.
  // Sem assinaturasConfig nos dados (importados por versão antiga): não faz nada.
  function gerarAssinaturas(dados, hoje) {
    const out = { criadas: 0, atualizadas: 0, redatadas: 0, puladas: 0 };
    if (!dados || !Array.isArray(dados.assinaturas) || !Array.isArray(dados.assinaturasConfig)) return out;
    const cad = dados.assinaturas, conf = dados.assinaturasConfig;
    const mesAtual = hoje.slice(0, 7), limite = somaMes(mesAtual, 12);
    const existentes = {};
    dados.gastos.forEach((g, i) => {
      if (!ehAss(g) || !/^\d{4}-\d{2}-\d{2}/.test(g.data || '')) return;
      const k = chaveAss(g.desc) + '|' + g.data.slice(0, 7);
      if (!(k in existentes)) existentes[k] = { i, valor: +g.valor || 0, data: g.data };
    });
    cad.forEach((c) => {
      const nome = String(c.nome || '').trim(); if (!nome) return;
      const chave = chaveAss(nome);
      if (c.ativa !== true && c.ativa !== 'Sim') return;
      const dia = diaCobranca(c.dia), iv = INTERVALO[c.frequencia];
      if (!iv) { out.puladas++; return; }
      const preços = conf.filter((x) => chaveAss(x.nome) === chave);
      let vigAnt = '';
      preços.forEach((x) => { if (vigAnt === '' || x.vig < vigAnt) vigAnt = x.vig; });
      if (vigAnt === '') { out.puladas++; return; }
      let ancora = vigAnt;
      if (/^\d{4}-\d{2}$/.test(String(c.inicio || '').trim())) ancora = String(c.inicio).trim();   // reativada: o ciclo recomeça
      let passos = Math.ceil(difMeses(ancora, mesAtual) / iv); if (passos < 0) passos = 0;
      let mes = somaMes(ancora, passos * iv), guarda = 0;
      while (mes <= limite) {
        if (++guarda > 50) break;
        let melhor = '', valor = -1;
        preços.forEach((x) => { if (x.vig <= mes && (melhor === '' || x.vig > melhor)) { melhor = x.vig; valor = x.valor; } });
        if (valor >= 0) {
          const k = chave + '|' + mes, data = dataNoMes(mes, dia);
          const marca = marcaAss(dados, nome, mes);
          if (!(k in existentes)) {
            if (marca === 'tirada') { mes = somaMes(mes, iv); continue; }
            dados.gastos.push({ data, desc: nome, valor: r2(valor), precisava: '—', forma: 'Assinatura', obs: '', idCartao: '' });
            existentes[k] = { i: dados.gastos.length - 1, valor, data };
            out.criadas++;
          } else {
            const e = existentes[k], g = dados.gastos[e.i];
            // v1.15 · cobrança que já saiu (hoje ou antes) fica como está: o valor e a data que a pessoa corrigiu no
            // Extrato não voltam, e trocar o dia da assinatura não move a cobrança que já aconteceu
            if (String(g.data || '') > hoje && marca !== 'mudada') {
              if (Math.abs(e.valor - valor) > 0.001) { g.valor = valor; out.atualizadas++; }
              if (e.data !== data) { g.data = data; out.redatadas++; }
              existentes[k] = { i: e.i, valor, data };
            }
          }
        }
        mes = somaMes(mes, iv);
      }
    });
    out.mudou = out.criadas + out.atualizadas + out.redatadas > 0;
    return out;
  }

  // Preço vigente no mês (ObterValorAtualAssinatura): a vigência mais recente <= mês; senão a 1ª
  // v1.17 · valor gravado em texto ("39,90") vira número: antes punha NaN na tela das Assinaturas e dos Programados
  const numero = (v) => (typeof v === 'number' ? (isFinite(v) ? v : 0) : (Number(String(v === undefined || v === null ? '' : v).trim().replace(',', '.')) || 0));
  function valorAssinatura(dados, nome, mes) {
    const l = (dados.assinaturasConfig || []).filter((x) => mesmaAss(x.nome, nome));
    let melhor = null;
    l.forEach((x) => { if (x.vig <= mes && (!melhor || x.vig >= melhor.vig)) melhor = x; });
    if (!melhor) l.forEach((x) => { if (!melhor || x.vig < melhor.vig) melhor = x; });
    return melhor ? numero(melhor.valor) : 0;
  }
  const dataValida = (s) => M().dataValida(s);
  const primeiraVigencia = (dados, nome) => (dados.assinaturasConfig || []).filter((x) => mesmaAss(x.nome, nome)).reduce((m, x) => (m === '' || x.vig < m ? x.vig : m), '');

  // Lista para a tela: uma linha por nome (a primeira do cadastro)
  function listarAssinaturas(dados, hoje) {
    const mes = hoje.slice(0, 7), vistos = new Set(), out = [];
    (dados.assinaturas || []).forEach((c, idx) => {
      const k = chaveAss(c.nome); if (!k || vistos.has(k)) return; vistos.add(k);
      const ativa = (dados.assinaturas || []).some((x) => chaveAss(x.nome) === k && x.ativa);
      const lanc = dados.gastos.filter((g) => ehAss(g) && chaveAss(g.desc) === k && g.data >= hoje).sort((a, b) => a.data.localeCompare(b.data));
      out.push({ idx, nome: c.nome, frequencia: c.frequencia, dia: diaCobranca(c.dia), ativa, valor: valorAssinatura(dados, c.nome, mes), inicio: c.inicio || '', proxima: lanc[0] ? lanc[0].data : '' });
    });
    return out;
  }

  // LimparAssinaturasInativas (só o cálculo): lançamentos de assinatura desativada (e não reativada)
  // ainda não cobrados: depois de hoje = sai; hoje = pergunta (a tela decide). Devolve os índices.
  function inativasPendentes(dados, hoje) {
    const ativas = new Set(), inativas = new Set();
    (dados.assinaturas || []).forEach((c) => { const k = chaveAss(c.nome); if (!k) return; (c.ativa ? ativas : inativas).add(k); });
    ativas.forEach((k) => inativas.delete(k));
    const futuros = [], hojeLista = [];
    dados.gastos.forEach((g, i) => {
      if (!ehAss(g) || !/^\d{4}-\d{2}-\d{2}/.test(g.data || '') || !inativas.has(chaveAss(g.desc))) return;
      if (g.data > hoje) futuros.push(i); else if (g.data === hoje) hojeLista.push(i);
    });
    return { futuros, hoje: hojeLista };
  }
  function apagarIndices(dados, idxs) {
    const s = new Set(idxs); const n = dados.gastos.length;
    dados.gastos = dados.gastos.filter((_, i) => !s.has(i));
    return n - dados.gastos.length;
  }

  // RenomearAssinatura: cadastro, preços e todos os lançamentos "Assinatura". Devolve os lançamentos mudados.
  function renomearAssinatura(dados, antigo, novo) {
    novo = String(novo || '').trim(); const k = chaveAss(antigo);
    if (!k || !novo) return 0;
    (dados.assinaturas || []).forEach((c) => { if (chaveAss(c.nome) === k) c.nome = novo; });
    (dados.assinaturasConfig || []).forEach((c) => { if (chaveAss(c.nome) === k) c.nome = novo; });
    let n = 0;
    dados.gastos.forEach((g) => { if (ehAss(g) && chaveAss(g.desc) === k && g.desc !== novo) { g.desc = novo; n++; } });
    if (chaveAss(novo) !== k) Object.keys(dados.assMexidas || {}).forEach((x) => { if (x.startsWith(k + '|')) { dados.assMexidas[chaveAss(novo) + x.slice(k.length)] = dados.assMexidas[x]; delete dados.assMexidas[x]; } });
    return n;
  }

  // Nova assinatura (frm_GerenciarAssinaturas "+ Nova"): dia e mês de início vêm da 1ª cobrança
  // v1.15 · passadas = hoje ('aaaa-mm-dd'): com a 1ª cobrança num mês que já passou, lança também as cobranças dos meses
  // passados (o gerar só cria do mês atual em diante). Mês que já tem um lançamento com esse nome fica como está.
  function novaAssinatura(dados, nome, freq, valor, primeira, passadas) {
    nome = String(nome || '').trim();
    if (!nome) return { ok: false, erro: 'Informe o nome.' };
    if (!INTERVALO[freq]) return { ok: false, erro: 'Frequência inválida.' };
    if (!(valor >= 0) || !isFinite(valor)) return { ok: false, erro: 'Valor inválido.' };
    if (!dataValida(primeira)) return { ok: false, erro: primeira ? ANO4 : 'Informe a data da 1ª cobrança.' };   // v1.21 · ano com dois números (0026) criava centenas de cobranças
    const ja = (dados.assinaturas || []).find((c) => mesmaAss(c.nome, nome));
    if (ja) return { ok: false, erro: ja.ativa ? 'Já existe uma assinatura ativa com esse nome.' : 'Essa assinatura existiu antes e foi desativada: use Reativar.' };
    dados.assinaturas = dados.assinaturas || []; dados.assinaturasConfig = dados.assinaturasConfig || [];
    limparMarcasAss(dados, nome, '');
    dados.assinaturas.push({ nome, frequencia: freq, ativa: true, dia: +primeira.slice(8), inicio: '', essencial: '' });
    dados.assinaturasConfig.push({ nome, valor: r2(valor), vig: primeira.slice(0, 7) });
    let criadas = 0;
    if (/^\d{4}-\d{2}-\d{2}$/.test(passadas || '')) {
      const mesAtual = passadas.slice(0, 7), dia = diaCobranca(+primeira.slice(8)), iv = INTERVALO[freq], tem = new Set();
      (dados.gastos = dados.gastos || []).forEach((g) => { if (mesmaAss(g.desc, nome)) tem.add(String(g.data || '').slice(0, 7)); });
      for (let mes = primeira.slice(0, 7), n = 0; mes < mesAtual && n < 600; mes = somaMes(mes, iv), n++) {
        if (tem.has(mes)) continue;
        dados.gastos.push({ data: dataNoMes(mes, dia), desc: nome, valor: r2(valor), precisava: '—', forma: 'Assinatura', obs: '', idCartao: '' }); criadas++;
      }
      if (criadas) dados.gastos.sort((a, b) => String(a.data || '').localeCompare(String(b.data || '')));
    }
    return { ok: true, passadas: criadas };
  }

  const ANO4 = 'Confira a data: o ano tem quatro números, como 2026.';
  // v1.21 · o mês em que um preço novo começa a valer: este, se a cobrança dele ainda não saiu; senão o que vem (ou a 1ª vigência)
  function mesDoPreco(dados, nome, hoje) {
    const mesAtual = hoje.slice(0, 7), p = primeiraVigencia(dados, nome); if (p > mesAtual) return p;
    const jaCobrou = dados.gastos.some((g) => ehAss(g) && mesmaAss(g.desc, nome) && String(g.data || '').slice(0, 7) === mesAtual && g.data <= hoje);
    return jaCobrou ? somaMes(mesAtual, 1) : mesAtual;
  }
  // Editar (nome, valor, dia). Valor novo vale a partir da próxima cobrança: o mês atual se a deste mês ainda não saiu, senão o
  // mês que vem (ou da 1ª vigência, se ainda não começou)
  function editarAssinatura(dados, nomeAtual, { nome, valor, dia }, hoje) {
    let nomeValor = nomeAtual, renomeados = 0;
    nome = String(nome || '').trim();
    if (nome && nome !== nomeAtual) {
      if (!mesmaAss(nome, nomeAtual) && (dados.assinaturas || []).some((c) => mesmaAss(c.nome, nome))) return { ok: false, erro: 'Já existe uma assinatura com esse nome.' };
      renomeados = renomearAssinatura(dados, nomeAtual, nome); nomeValor = nome;
    }
    if (dia !== undefined && dia !== null && dia !== '' && (dados.assinaturas || []).some((c) => mesmaAss(c.nome, nomeValor) && diaCobranca(c.dia) !== diaCobranca(dia))) limparMarcasAss(dados, nomeValor, hoje.slice(0, 7), 'mudada');
    if (dia !== undefined && dia !== null && dia !== '') (dados.assinaturas || []).forEach((c) => { if (mesmaAss(c.nome, nomeValor)) c.dia = diaCobranca(dia); });
    if (valor !== undefined && valor !== null && isFinite(valor)) {
      // v1.13 · a cobrança deste mês já saiu (dia de hoje ou antes): ela foi no preço antigo, então o novo vale do mês que vem.
      // Se a deste mês veio no preço novo, é só editar esse lançamento no Extrato.
      // v1.21 · compara com o preço do mês em que a mudança vale: antes era com o deste mês, e um preço digitado errado para o
      // mês que vem não voltava (o certo era igual ao deste mês, então "não mudou nada")
      const mes = mesDoPreco(dados, nomeValor, hoje);
      if (Math.abs(valor - valorAssinatura(dados, nomeValor, mes)) > 0.001) {
        const l = (dados.assinaturasConfig || []).find((x) => mesmaAss(x.nome, nomeValor) && x.vig === mes);
        if (l) l.valor = valor; else dados.assinaturasConfig.push({ nome: nomeValor, valor, vig: mes });
        limparMarcasAss(dados, nomeValor, mes, 'mudada');   // o preço novo vale também para a cobrança mudada à mão
      }
    }
    return { ok: true, renomeados };
  }

  // Desativa (todas as linhas com o nome) e devolve o que a limpeza pede
  function desativarAssinatura(dados, nome, hoje) {
    (dados.assinaturas || []).forEach((c) => { if (mesmaAss(c.nome, nome)) c.ativa = false; });
    return inativasPendentes(dados, hoje);
  }

  // ConferirAssinaturas: só aponta (não muda nada)
  function conferirAssinaturas(dados) {
    const cad = new Map(), out = { dup: [], orf: [], conf: [], cad: [] };
    (dados.assinaturas || []).forEach((c) => { const n = String(c.nome || '').trim(); if (!n) return; const k = chaveAss(n); if (cad.has(k)) out.cad.push(n + ' (linhas repetidas no cadastro)'); else cad.set(k, n); });
    (dados.assinaturasConfig || []).forEach((c) => { const n = String(c.nome || '').trim(); if (n && !cad.has(chaveAss(n))) out.conf.push(n + ' (preço de ' + c.vig + ')'); });
    const porMes = new Map(), orf = new Map();
    dados.gastos.forEach((g) => {
      if (!ehAss(g) || !/^\d{4}-\d{2}-\d{2}/.test(g.data || '')) return;
      const n = String(g.desc || '').trim(), k = chaveAss(n), km = k + '|' + g.data.slice(0, 7);
      porMes.set(km, (porMes.get(km) || 0) + 1);
      if (porMes.get(km) === 2) out.dup.push(n + ' em ' + g.data.slice(5, 7) + '/' + g.data.slice(0, 4));
      if (!cad.has(k)) orf.set(n, (orf.get(n) || 0) + 1);
    });
    orf.forEach((q, n) => out.orf.push(n + ': ' + q + (q === 1 ? ' lançamento' : ' lançamentos')));
    return out;
  }
  const COBRANCAS_ANO = { Mensal: 12, Trimestral: 4, Semestral: 2, Anual: 1 };
  // Visão do mês (RecarregarLista + ObterTotalAssinaturasMes do frm_GerenciarAssinaturas)
  function visaoMes(dados, mes, hoje) {
    const lanc = new Map(); let total = 0, cobrado = 0, qtd = 0;
    dados.gastos.forEach((g) => {
      if (!ehAss(g) || String(g.data || '').slice(0, 7) !== mes || !String(g.desc || '').trim()) return;
      const v = +g.valor || 0; total += v; qtd++; if (g.data <= hoje) cobrado += v;
      const k = chaveAss(g.desc), x = lanc.get(k);
      if (x) { x.valor += v; x.n++; } else lanc.set(k, { dia: +g.data.slice(8, 10), valor: v, n: 1 });
    });
    const vistos = new Set(), linhas = []; let totalAno = 0, nAtivas = 0;
    (dados.assinaturas || []).forEach((c, idx) => {
      const nome = String(c.nome || '').trim(), k = chaveAss(nome); if (!nome || vistos.has(k)) return;
      const ativa = (dados.assinaturas || []).some((x) => chaveAss(x.nome) === k && x.ativa);
      if (!ativa && !lanc.has(k)) return;
      vistos.add(k);
      const atual = valorAssinatura(dados, nome, mes), l = lanc.get(k), pv = primeiraVigencia(dados, nome);
      let quando = l ? 'dia ' + l.dia + (l.n > 1 ? ' · ' + l.n + 'x no mês' : '') : 'sem cobrança no mês';
      if (pv > mes) quando = 'dia ' + diaCobranca(c.dia) + ' · de ' + pv.slice(5, 7) + '/' + pv.slice(2, 4);
      if (!ativa) quando += ' · desativada';
      const ano = atual * (COBRANCAS_ANO[c.frequencia] || 12);
      if (ativa) { totalAno += ano; nAtivas++; }
      linhas.push({ idx, nome, frequencia: c.frequencia, valor: l ? l.valor : atual, quando, ano, ativa });
    });
    linhas.sort((a, b) => b.ano - a.ano);
    return { linhas, total: r2(total), cobrado: r2(cobrado), qtd, totalAno, nAtivas };
  }
  // Primeira cobrança prevista pelo ciclo antigo depois do último lançamento (ProximaCobrancaPrevista)
  function proximaCobrancaPrevista(dados, nome) {
    const c = (dados.assinaturas || []).find((x) => mesmaAss(x.nome, nome)); if (!c) return '';
    const iv = INTERVALO[c.frequencia]; if (!iv) return '';
    const dia = diaCobranca(c.dia);
    let ini = String(c.inicio || '').trim(); if (!/^\d{4}-\d{2}$/.test(ini)) ini = primeiraVigencia(dados, nome);
    if (!/^\d{4}-\d{2}$/.test(ini)) return '';
    let ultimo = '';
    dados.gastos.forEach((g) => { if (ehAss(g) && mesmaAss(g.desc, nome) && g.data > ultimo) ultimo = g.data; });
    for (let k = 0; k <= 600; k++) { const d = dataNoMes(somaMes(ini, k * iv), dia); if (d > ultimo) return d; }
    return '';
  }
  // v0.95 · a próxima cobrança de assinatura depois de hoje (lançada no mês ou prevista pelo ciclo): { data, nome, valor }
  function proximaCobranca(dados, hoje) {
    let m = null;
    const ver = (data, nome, valor) => { if (data > hoje && (!m || data < m.data)) m = { data, nome, valor }; };
    dados.gastos.forEach((g) => { if (ehAss(g) && /^\d{4}-\d{2}-\d{2}/.test(g.data || '')) ver(g.data.slice(0, 10), String(g.desc || '').trim(), +g.valor || 0); });
    (dados.assinaturas || []).forEach((c) => { if (!c.ativa) return; const d = proximaCobrancaPrevista(dados, c.nome); if (d) ver(d, String(c.nome || '').trim(), valorAssinatura(dados, c.nome, d.slice(0, 7))); });
    return m;
  }
  // Reativa: dia e início do ciclo vêm da data da próxima cobrança; valor novo vale desde esse mês
  function reativarAssinatura(dados, nome, primeira, valor) {
    if (!dataValida(primeira)) return { ok: false, erro: primeira ? ANO4 : 'Informe a data da próxima cobrança.' };
    limparMarcasAss(dados, nome, primeira.slice(0, 7));
    const mesIni = primeira.slice(0, 7), ant = valorAssinatura(dados, nome, mesIni);
    (dados.assinaturas || []).forEach((c) => { if (mesmaAss(c.nome, nome)) { c.ativa = true; c.dia = +primeira.slice(8); c.inicio = mesIni; } });
    if (valor !== undefined && valor !== null && isFinite(valor) && Math.abs(valor - ant) > 0.001) {
      const l = (dados.assinaturasConfig || []).find((x) => mesmaAss(x.nome, nome) && x.vig === mesIni);
      if (l) l.valor = valor; else dados.assinaturasConfig.push({ nome, valor, vig: mesIni });
    }
    return { ok: true };
  }

  // =====================================================================
  // PLANEJADOS
  // =====================================================================
  const TIPOS = ['Recorrente', 'Anual', 'Provisão'];
  const tipoValido = (s) => { const n = norm(s); return n === 'anual' ? 'Anual' : n === 'provisao' ? 'Provisão' : 'Recorrente'; };
  const itens = (dados) => ((dados.planejados && dados.planejados.itens) || []);
  // Item como PlanCarregar o lê (Anual = a cada 12; Recorrente < 1 = 1)
  function normItem(x) {
    const it = { ...x, tipo: tipoValido(x.tipo), ini: mesValido(x.ini), fim: mesValido(x.fim), dia: Math.trunc(+x.dia) > 0 && +x.dia <= 31 ? Math.trunc(+x.dia) : 0 };
    it.lancar = /^essencial$/i.test(it.lancar || '') ? 'Essencial' : /^escolha$/i.test(it.lancar || '') ? 'Escolha' : '';
    it.cada = Math.trunc(+x.cada) || 0;
    if (it.tipo === 'Anual') it.cada = 12; else if (it.tipo === 'Recorrente' && it.cada < 1) it.cada = 1;
    it.reajuste = +x.reajuste || 0; it.grupo = String(x.grupo || '').trim(); it.caixinha = String(x.caixinha || '').trim();
    it.ativo = x.ativo !== false;
    return it;
  }
  const lista = (dados) => itens(dados).map(normItem);

  // PlanValorMes: o mês mudado à mão, se houver; senão a regra do tipo com o reajuste dos anos desde o início
  function valorMes(dados, it, mes, soRegra) {
    if (!it || !it.ativo) return { valor: 0, mudado: false };
    const k = it.id + '|' + mes;
    if (!soRegra) {
      const m = ((dados.planejados && dados.planejados.meses) || []).find((x) => x.id === it.id && x.mes === mes);
      if (m) return { valor: +m.valor || 0, mudado: true };
    }
    const r = (valor) => ({ valor, mudado: false });
    if (!it.ini || mes < it.ini) return r(0);
    if (it.fim && mes > it.fim) return r(0);
    const n = difMeses(it.ini, mes);
    if (it.tipo === 'Provisão') { if (n !== 0) return r(0); } else { if (it.cada < 1 || n % it.cada !== 0) return r(0); }
    const anos = +mes.slice(0, 4) - +it.ini.slice(0, 4);
    return r(numero(it.valor) * Math.pow(1 + (+it.reajuste || 0), anos > 0 ? anos : 0));
  }
  const dataNoMesItem = (it, mes) => dataNoMes(mes, it.dia > 0 ? it.dia : 31);   // 0 = último dia do mês

  const tagPlanejado = (obs) => M().tagPlanejado(obs);
  function tagReal(obs) {
    const o = String(obs || ''), p = o.toLowerCase().indexOf('planejado #'); if (p < 0) return 0;
    const m = o.slice(p + 11).match(/^\s*(\d+)/); return m ? +m[1] : 0;
  }
  function grupoDaObs(obs) {
    const o = String(obs || ''), p = o.toLowerCase().indexOf('grupo:'); if (p < 0) return '';
    let b = o.slice(p + 6);
    for (const sep of ['\r', '\n', ';']) { const c = b.indexOf(sep); if (c >= 0) b = b.slice(0, c); }
    return b.trim();
  }
  function obsTrocarGrupo(obs, g) {
    const o = String(obs || ''), p = o.toLowerCase().indexOf('grupo:');
    if (p < 0) return o === '' ? 'grupo: ' + g : o + '\n' + 'grupo: ' + g;
    const resto = o.slice(p + 6); let q = -1;
    for (const sep of ['\r', '\n', ';']) { const c = resto.indexOf(sep); if (c >= 0 && (q < 0 || c < q)) q = c; }
    return o.slice(0, p) + 'grupo: ' + g + (q < 0 ? '' : resto.slice(q));
  }
  const obsDoItem = (it) => 'planejado: ' + it.id + (it.grupo ? '\n' + 'grupo: ' + it.grupo : '');
  const precisavaDe = (it) => (it.lancar === 'Escolha' ? 'Não' : 'Sim');
  const lancaNoGastos = (it) => it.lancar !== '' && it.ativo && it.caixinha === '';

  // PlanRealizadoMeses: consumo sem parcela por mês (e por item) cuja descrição/obs tem a palavra do item,
  // ou ligado pelo número ("planejado #N"); as provisões ("planejado: N") contam para o item delas
  // (a menos que soReais). Chaves "aaaa-mm" e "aaaa-mm|id".
  function realizadoMeses(dados, its, mesIni, mesFim, soReais) {
    const res = {}; if (!its.length) return res;
    const Mo = M();
    const pals = its.map((it) => (it.ativo ? norm(it.palavra || it.nome) : ''));
    const idx = (id) => its.findIndex((x) => x.id === id);
    const soma = (ch, i, v) => { res[ch] = (res[ch] || 0) + v; res[ch + '|' + its[i].id] = (res[ch + '|' + its[i].id] || 0) + v; };
    dados.gastos.forEach((g) => {
      if (!/^\d{4}-\d{2}-\d{2}/.test(g.data || '')) return;
      const ch = g.data.slice(0, 7); if (ch < mesIni || ch > mesFim) return;
      const v = +g.valor || 0;
      if (Mo.tipoMovimento(g.forma, v) !== 'Consumo' || Mo.ehParcela(g.desc)) return;
      let tx = norm(g.desc + ' ' + (g.obs || ''));
      const idTag = tagPlanejado(g.obs);
      if (idTag === 0) {
        const t = tagReal(g.obs), i = idx(t);
        if (t > 0 && i >= 0) { if (its[i].ativo) soma(ch, i, v); tx = ''; }
      }
      if (idTag > 0) {
        tx = ''; const i = idx(idTag);
        if (i >= 0 && !soReais && its[i].ativo) soma(ch, i, v);
      }
      if (tx !== '') for (let i = 0; i < its.length; i++) if (pals[i] !== '' && tx.includes(pals[i])) { soma(ch, i, v); break; }
    });
    return res;
  }

  // Quanto os planejados levam do mês sem contar duas vezes (PlanCompromissoMes)
  function compromissoMes(dados, mes, reais) {
    let t = 0;
    lista(dados).forEach((it) => {
      if (!it.ativo || it.caixinha !== '') return;
      const p = valorMes(dados, it, mes).valor, rl = (reais && reais[mes + '|' + it.id]) || 0;
      t += rl > p ? rl : p;
    });
    return t;
  }

  // (199) prazo da provisão sem resposta: dia 5 do mês seguinte, ou 10 dias depois da data se for depois
  const somaDias = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  function provisaoPrazo(d) { const a = somaMes(d.slice(0, 7), 1) + '-05', b = somaDias(d, 10); return a > b ? a : b; }
  // Log (aba Log da planilha): o que o app fez sozinho. Guarda os 300 últimos.
  function log(dados, txt) { const d = new Date(); (dados.log = dados.log || []).unshift({ em: new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16), txt: String(txt) }); if (dados.log.length > 300) dados.log.length = 300; }
  function guardarSemResposta(dados, desc, v, d) {
    log(dados, 'Gasto programado tirado sem resposta: ' + desc + ' R$ ' + (Math.round(v * 100) / 100).toFixed(2).replace('.', ',') + ' (' + d + ')');
    const item = { desc: String(desc).slice(0, 24).replace(/[|;]/g, ' '), valor: Math.round(v * 100) / 100, data: d };
    dados.provSemResposta = [item].concat(dados.provSemResposta || []).slice(0, 10);
  }
  // Conferência da conta: "Pode ser: ..." quando a diferença bate com provisão tirada sem resposta nos últimos 60 dias
  function dicaSemResposta(dados, dif, hoje) {
    if (dif > -1 || !(dados.provSemResposta || []).length) return '';
    const lim = somaDias(hoje, -60), L = dados.provSemResposta.filter((x) => x.data >= lim);
    const f = (x) => x.desc + ' R$ ' + x.valor.toFixed(2).replace('.', ',') + ' (' + x.data.slice(8) + '/' + x.data.slice(5, 7) + ')';
    for (const x of L) if (Math.abs(Math.abs(dif) - x.valor) <= 1) return ' Pode ser: ' + f(x) + ', gasto programado tirado por falta de resposta. Se foi gasto, lance no Novo gasto.';
    const soma = L.reduce((s, x) => s + x.valor, 0);
    if (soma > 0 && Math.abs(Math.abs(dif) - soma) <= 1) return ' Pode ser: ' + L.map(f).join(', ') + ', gastos programados tirados por falta de resposta.';
    return '';
  }

  // PlanSincronizarGastos: mantém na lista de gastos as provisões "planejado: N" dos itens com "Lançar"
  // (hoje até +12 meses). Sem refazer: só cria o que falta e tira o que não vale mais. Devolve as mudanças.
  function sincronizarPlanejados(dados, hoje, opc) {
    opc = opc || {}; const soId = opc.soId || 0, refazer = !!opc.refazer;
    const its = lista(dados); if (!its.length && !dados.gastos.some((g) => tagPlanejado(g.obs) > 0)) return 0;
    const mes0 = hoje.slice(0, 7), chFim = somaMes(mes0, 12);
    const reais = realizadoMeses(dados, its, mes0, chFim, true);
    const existe = {}, apagar = new Set(); let n = 0;
    const idxItem = (id) => its.findIndex((x) => x.id === id);
    dados.gastos.forEach((g, R) => {
      const id = tagPlanejado(g.obs);
      if (!(id > 0) || !/^\d{4}-\d{2}-\d{2}/.test(g.data || '') || (soId && id !== soId)) return;
      const ch = g.data.slice(0, 7), chave = id + '|' + ch, i = idxItem(id);
      if (g.data <= hoje) {
        // história, não recria; se o gasto real do item já foi lançado no mês, a provisão sai (senão conta duas vezes)
        if (i >= 0 && ((reais[ch + '|' + id]) !== undefined)) apagar.add(R);
        else if (hoje > provisaoPrazo(g.data)) { apagar.add(R); guardarSemResposta(dados, g.desc, +g.valor || 0, g.data); }
        else existe[chave] = R;
      } else {
        let v = 0;
        if (i >= 0 && lancaNoGastos(its[i]) && !(chave in existe) && reais[ch + '|' + id] === undefined) v = r2(valorMes(dados, its[i], ch).valor);
        if (v > 0) {
          existe[chave] = R; const it = its[i], dd = dataNoMesItem(it, ch);
          if (g.data !== dd && (refazer || (it.dia === 0 && g.data.slice(8) === '30'))) { g.data = dd; n++; }
          if (it.grupo !== '' && norm(grupoDaObs(g.obs)) !== norm(it.grupo)) { g.obs = obsTrocarGrupo(g.obs, it.grupo); n++; }
          if (refazer && (Math.abs((+g.valor || 0) - v) > 0.004 || g.desc !== it.nome || (g.precisava || '') !== precisavaDe(it))) {
            g.desc = it.nome; g.valor = v; g.precisava = precisavaDe(it); n++;
          }
        } else apagar.add(R);
      }
    });
    if (apagar.size) { n += apagar.size; dados.gastos = dados.gastos.filter((_, i) => !apagar.has(i)); }
    its.forEach((it) => {
      if ((soId && it.id !== soId) || !lancaNoGastos(it)) return;
      for (let k = 0; k <= 12; k++) {
        const ch = somaMes(mes0, k), d = dataNoMesItem(it, ch), chave = it.id + '|' + ch;
        if ((d >= hoje || k === 0) && !(chave in existe) && reais[ch + '|' + it.id] === undefined) {
          const v = r2(valorMes(dados, it, ch).valor);
          if (v > 0) { dados.gastos.push({ data: d, desc: it.nome, valor: v, precisava: precisavaDe(it), forma: 'PIX', obs: obsDoItem(it), idCartao: '' }); existe[chave] = -1; n++; }
        }
      }
    });
    return n;
  }

  // (199)/(201) Provisões que passaram da data: linha com "planejado: N" e data antes de hoje.
  // A pergunta Sim/Não da Virada usa estas duas funções (a tela fica para o próximo item).
  function provisoesVencidas(dados, hoje) {
    const out = [];
    dados.gastos.forEach((g, i) => { if (/^\d{4}-\d{2}-\d{2}/.test(g.data || '') && g.data < hoje && tagPlanejado(g.obs) > 0) out.push({ idx: i, id: tagPlanejado(g.obs), desc: g.desc, valor: +g.valor || 0, data: g.data, prazo: provisaoPrazo(g.data) }); });
    return out.sort((a, b) => a.data.localeCompare(b.data));
  }
  // Sim = vira gasto real ("planejado: N" -> "planejado #N"); Não = a linha sai e o mês do item fica pulado (0).
  // Cuidado: com "Não" os índices seguintes mudam: responda de trás para frente ou recarregue a lista.
  function provisaoResolver(dados, idx, foiGasto) {
    const g = dados.gastos[idx]; if (!g) return false;
    const id = tagPlanejado(g.obs); if (id === 0) return false;
    if (foiGasto) {
      const o = String(g.obs), p = o.toLowerCase().indexOf('planejado:');
      let q = p + 10; while (q < o.length && ' 0123456789'.includes(o[q])) q++;
      g.obs = o.slice(0, p) + 'planejado #' + id + o.slice(q);
    } else {
      const ch = g.data.slice(0, 7);
      dados.gastos.splice(idx, 1);
      definirMes(dados, id, ch, 0);
    }
    return true;
  }

  // ----- gravação dos itens (tela de planejados) -----
  // v1.18 · passa também dos números que ficaram nos lançamentos e nos meses mudados à mão de um programado apagado: senão o
  // novo nascia já realizado pelos gastos do antigo (o mesmo que os acertos corrigiram na v1.15)
  function proximoId(dados) {
    let m = itens(dados).reduce((a, x) => Math.max(a, +x.id || 0), 0);
    ((dados.planejados && dados.planejados.meses) || []).forEach((x) => { m = Math.max(m, +x.id || 0); });
    (dados.gastos || []).forEach((g) => { const r = /planejado\s*(?::|#)\s*(\d+)/gi, o = String((g && g.obs) || ''); let k; while ((k = r.exec(o))) m = Math.max(m, +k[1]); });
    return m + 1;
  }
  function salvarItem(dados, f) {
    dados.planejados = dados.planejados || { itens: [], meses: [] };
    const nome = String(f.nome || '').trim(); if (!nome) return { ok: false, erro: 'Informe o nome.' };
    if (!(+f.valor >= 0) || !isFinite(+f.valor)) return { ok: false, erro: 'Valor inválido.' };
    const tipo = tipoValido(f.tipo), ini = mesValido(f.ini);
    if (!ini) return { ok: false, erro: 'Informe o mês de início.' };
    const fim = mesValido(f.fim);
    if (fim && fim < ini) return { ok: false, erro: 'O fim vem antes do início.' };
    const it = { id: f.id || proximoId(dados), nome, tipo, valor: +f.valor, cada: tipo === 'Recorrente' ? Math.max(1, Math.trunc(+f.cada) || 1) : tipo === 'Anual' ? 12 : 0,
      ini, fim: tipo === 'Provisão' ? '' : fim, grupo: String(f.grupo || '').trim(), caixinha: String(f.caixinha || '').trim(), reajuste: (+f.reajuste || 0),
      palavra: String(f.palavra || '').trim(), ativo: f.ativo !== false, obs: String(f.obs || ''), lancar: f.lancar === 'Essencial' || f.lancar === 'Escolha' ? f.lancar : '', dia: Math.trunc(+f.dia) > 0 && +f.dia <= 31 ? Math.trunc(+f.dia) : 0 };
    const k = dados.planejados.itens.findIndex((x) => x.id === it.id);
    if (k >= 0) dados.planejados.itens[k] = it; else dados.planejados.itens.push(it);
    return { ok: true, id: it.id };
  }
  function removerItem(dados, id) {
    if (!dados.planejados) return false;
    dados.planejados.itens = dados.planejados.itens.filter((x) => x.id !== id);
    dados.planejados.meses = dados.planejados.meses.filter((x) => x.id !== id);
    return true;
  }
  // valor de um mês mudado à mão (null = volta para a regra)
  function definirMes(dados, id, mes, valor) {
    mes = mesValido(mes); if (!mes) return false;
    dados.planejados = dados.planejados || { itens: [], meses: [] };
    const L = dados.planejados.meses, k = L.findIndex((x) => x.id === id && x.mes === mes);
    if (valor === null || valor === undefined) { if (k >= 0) L.splice(k, 1); }
    else if (k >= 0) L[k].valor = +valor; else L.push({ id, mes, valor: +valor });
    return true;
  }

  // ---------- v1.20 · apagar ou editar no Extrato uma cobrança de assinatura ou um gasto programado ----------
  const mesDaLinha = (g) => (/^\d{4}-\d{2}-\d{2}/.test((g && g.data) || '') ? g.data.slice(0, 7) : '');
  const cadastrada = (dados, nome) => (dados.assinaturas || []).some((c) => mesmaAss(c.nome, nome) && (c.ativa === true || c.ativa === 'Sim'));
  // o que esta linha é: { tipo: 'ass' | 'prog', nome, id, mes } ou null (gasto comum, ou de um mês que o app não refaz)
  function automatica(dados, g, hoje) {
    const mes = mesDaLinha(g); if (!mes || mes < hoje.slice(0, 7)) return null;
    const id = tagPlanejado(g.obs);
    if (id > 0) { const it = lista(dados).find((x) => x.id === id); return it ? { tipo: 'prog', nome: it.nome, id, mes } : null; }
    return ehAss(g) && cadastrada(dados, g.desc) ? { tipo: 'ass', nome: g.desc, id: 0, mes } : null;
  }
  const outraIgual = (dados, a, fora) => dados.gastos.find((g) => g !== fora && mesDaLinha(g) === a.mes && (a.tipo === 'ass' ? ehAss(g) && mesmaAss(g.desc, a.nome) : tagPlanejado(g.obs) === a.id));
  // chamar depois de tirar a linha g de dados.gastos: a daquele mês não volta sozinha
  function aoApagar(dados, g, hoje) {
    const a = automatica(dados, g, hoje); if (!a || outraIgual(dados, a)) return null;
    if (a.tipo === 'ass') marcarAss(dados, a.nome, a.mes, 'tirada'); else definirMes(dados, a.id, a.mes, 0);
    return a;
  }
  // chamar depois de trocar a linha "antes" por "depois" em dados.gastos: a mudança fica, e o mês de onde ela saiu não ganha outra
  function aoEditar(dados, antes, depois, hoje) {
    const a = automatica(dados, antes, hoje), b = automatica(dados, depois, hoje);
    const mesmo = a && b && a.tipo === b.tipo && a.id === b.id && a.mes === b.mes && (a.tipo === 'prog' || mesmaAss(a.nome, b.nome));
    if (a && !mesmo) aoApagar(dados, antes, hoje);
    if (!b) return;
    if (b.tipo === 'ass') { if (!mesmo || antes.data !== depois.data || Math.abs(numero(antes.valor) - numero(depois.valor)) > 0.004) marcarAss(dados, b.nome, b.mes, 'mudada'); return; }
    if (mesmo) { if (Math.abs(numero(antes.valor) - numero(depois.valor)) > 0.004) definirMes(dados, b.id, b.mes, numero(depois.valor)); return; }
    // programado que mudou de mês: o mês novo passa a ter esse valor; se já tinha o dele, os dois viram uma linha só
    const o = outraIgual(dados, b, depois); let v = numero(depois.valor);
    if (o) { v = r2(v + numero(o.valor)); depois.valor = v; dados.gastos = dados.gastos.filter((g) => g !== o); }
    definirMes(dados, b.id, b.mes, v);
  }

  // Atualizar (começo da cascata): assinaturas, depois planejados. Nunca derruba quem chamou.
  function atualizar(dados, hoje) {
    const r = { assinaturas: null, planejados: 0, mudou: false };
    try { r.assinaturas = gerarAssinaturas(dados, hoje); } catch (e) { console.error(e); }
    try { r.planejados = sincronizarPlanejados(dados, hoje); } catch (e) { console.error(e); }
    r.mudou = !!(r.assinaturas && r.assinaturas.mudou) || r.planejados > 0;
    return r;
  }

  const api = {
    atualizar, log, TIPOS, automatica, aoApagar, aoEditar, marcaAss, marcarAss, INTERVALO,
    chaveAss, mesmaAss, gerarAssinaturas, valorAssinatura, mesDoPreco, listarAssinaturas, inativasPendentes, apagarIndices, renomearAssinatura,
    novaAssinatura, editarAssinatura, desativarAssinatura, reativarAssinatura, proximaCobrancaPrevista, proximaCobranca,
    lista, conferirAssinaturas, visaoMes, valorMes, dataNoMesItem, realizadoMeses, compromissoMes, sincronizarPlanejados, provisoesVencidas, provisaoResolver, provisaoPrazo,
    dicaSemResposta, salvarItem, removerItem, definirMes, tagReal,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Auto = api;
})(typeof window !== 'undefined' ? window : globalThis);
