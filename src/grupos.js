// Regras de grupos — porte de ModuloGrupos (regras), frm_RegrasGrupos, frm_ClassificarGrupos e frm_ExplorarGrupos (lógica).
// Opera sobre dados.regrasGrupos [{chave, grupo, tipo:'Contém'|'Exata'}] e as Observações dos gastos ("grupo: X").
(function (root) {
  'use strict';
  const mod = (nome, arq) => (typeof module !== 'undefined' && module.exports ? require('./' + arq) : root[nome]);
  const COM = 'áàâãäéèêëíìîïóòôõöúùûüçñ', SEM = 'aaaaaeeeeiiiiooooouuuucn';
  const norm = (s) => String(s || '').trim().toLowerCase().split('').map((c) => { const i = COM.indexOf(c); return i >= 0 ? SEM[i] : c; }).join('');
  const semParcela = (s) => String(s || '').replace(/\s*\(\s*\d{1,3}\s*\/\s*\d{1,3}\s*\)\s*$/, '').trim();
  const semParcelaQualquer = (s) => String(s || '').replace(/\s*\(\s*\d{1,3}\s*\/\s*\d{1,3}\s*\)/g, '').trim();   // Explorar: tira de qualquer ponto
  const G0 = 'Sem grupo';
  const exata = (r) => norm(r.tipo) === 'exata';

  // GrupoDeRegras: lista de grupos existentes (ordem alfabética sem caixa)
  function listaDeGrupos(dados) {
    const m = new Map();
    (dados.regrasGrupos || []).forEach((r) => { const g = String(r.grupo || '').trim(); if (g && !m.has(g.toLowerCase())) m.set(g.toLowerCase(), g); });
    return [...m.values()].sort((a, b) => a.localeCompare(b, 'pt', { sensitivity: 'base' }));
  }
  const minimoLetras = (ex) => (ex ? 2 : 3);

  // ChaveQueCasa: a regra que classificou a descrição ('' se nenhuma)
  function chaveQueCasa(dados, desc) {
    const d = norm(semParcela(desc)), rs = dados.regrasGrupos || [];
    const ex = rs.find((r) => exata(r) && norm(r.chave) === d); if (ex) return norm(ex.chave);
    const cont = rs.filter((r) => !exata(r) && norm(r.chave)).sort((a, b) => norm(b.chave).length - norm(a.chave).length);
    const c = cont.find((r) => d.indexOf(norm(r.chave)) >= 0); return c ? norm(c.chave) : '';
  }

  // RegraGrupoSalvar (linha 0-based, -1 = nova). Devolve '' se deu certo, senão a mensagem.
  function salvarRegra(dados, linha, chave, grupo, ehExata) {
    chave = norm(chave); grupo = String(grupo || '').trim();
    if (!grupo) return 'Escolha ou digite um grupo.';
    if (chave.length < minimoLetras(ehExata)) return 'A palavra-chave precisa de pelo menos ' + minimoLetras(ehExata) + ' letras.';
    dados.regrasGrupos = dados.regrasGrupos || [];
    const outra = dados.regrasGrupos.findIndex((r, i) => i !== linha && norm(r.chave) === chave);
    if (outra >= 0) return 'Já existe a regra "' + chave + '" (grupo ' + dados.regrasGrupos[outra].grupo + '). Edite aquela.';
    const nova = { chave, grupo, tipo: ehExata ? 'Exata' : 'Contém' };
    if (linha < 0) dados.regrasGrupos.push(nova);
    else if (linha >= dados.regrasGrupos.length) return 'A regra não está mais na tabela (feche e abra de novo).';
    else dados.regrasGrupos[linha] = nova;
    return '';
  }
  // AdicionarRegraGrupo: atualiza a regra existente com a mesma chave, senão acrescenta
  function adicionarRegra(dados, chave, grupo, ehExata) {
    chave = norm(chave); grupo = String(grupo || '').trim(); if (!chave || !grupo) return;
    dados.regrasGrupos = dados.regrasGrupos || [];
    const i = dados.regrasGrupos.findIndex((r) => norm(r.chave) === chave);
    const nova = { chave, grupo, tipo: ehExata ? 'Exata' : 'Contém' };
    if (i >= 0) dados.regrasGrupos[i] = nova; else dados.regrasGrupos.push(nova);
  }
  function excluirRegra(dados, linha) {
    if (!dados.regrasGrupos || linha < 0 || linha >= dados.regrasGrupos.length) return 'A regra não está mais na tabela (feche e abra de novo).';
    dados.regrasGrupos.splice(linha, 1); return '';
  }

  // Prévia de uma regra: descrições (sem parcela) de consumo/assinatura que casariam, e como estão classificadas hoje
  function previa(dados, res, chave, ehExata) {
    const k = norm(chave); if (!k) return { itens: [], qtd: 0, total: 0 };
    const G = mod('Virada', 'virada.js').criarGrupos(dados), m = new Map();
    res.base.g.forEach((b) => {
      if (!b.ok || b.status === 2 || (b.tipo !== 'Consumo' && b.tipo !== 'Assinatura')) return;
      const d = norm(semParcela(b.desc)); const casa = ehExata ? d === k : d.indexOf(k) >= 0; if (!casa) return;
      const x = m.get(d) || { descricao: semParcela(b.desc), grupoAtual: G.grupoDe(b.desc, b.obs), vezes: 0, total: 0 };
      x.vezes++; x.total += b.valor; m.set(d, x);
    });
    const itens = [...m.values()].sort((a, b) => b.total - a.total);
    return { itens, qtd: itens.reduce((s, x) => s + x.vezes, 0), total: itens.reduce((s, x) => s + x.total, 0) };
  }

  // Fila do Classificar: descrições sem grupo (consumo e assinatura), maiores primeiro
  function filaSemGrupo(dados, res) {
    const G = mod('Virada', 'virada.js').criarGrupos(dados), m = new Map();
    res.base.g.forEach((b, i) => {
      if (!b.ok || b.status === 2 || (b.tipo !== 'Consumo' && b.tipo !== 'Assinatura')) return;
      if (G.grupoDe(b.desc, b.obs) !== G0) return;
      const k = norm(semParcela(b.desc)), x = m.get(k) || { descricao: semParcela(b.desc), vezes: 0, total: 0, linhas: [] };
      x.vezes++; x.total += b.valor; x.linhas.push(i); m.set(k, x);
    });
    return [...m.values()].sort((a, b) => b.total - a.total);
  }

  // Explorar: tudo que caiu em um grupo ('Sem grupo' ou '*todos*'), por descrição, com o motivo
  // periodo: 0 = últimos 12 meses completos + mês atual até hoje, 1 = tudo até hoje, 2 = tudo (inclui futuro)
  function explorar(dados, res, alvo, periodo, hoje) {
    const G = mod('Virada', 'virada.js').criarGrupos(dados), todos = alvo === '*todos*', ix = new Map(), lista = [];
    let desde = '0000-01-01', ate = hoje;
    if (periodo === 0) { const a = +hoje.slice(0, 4), m = +hoje.slice(5, 7) - 12; const d = new Date(Date.UTC(a, m - 1, 1)); desde = d.toISOString().slice(0, 10); }
    if (periodo === 2) ate = '2999-12-31';
    let soma = 0, qtd = 0; const meses = new Set();
    res.base.g.forEach((b) => {
      if (!b.ok || b.status === 2 || b.data < desde || b.data > ate) return;
      if (b.tipo !== 'Consumo' && b.tipo !== 'Assinatura') return;
      const man = G.manual(b.obs); let grupo, origem;
      if (man) { grupo = man; origem = 'manual (Observações)'; }
      else { grupo = G.classificar(b.desc); origem = grupo === G0 ? 'nenhuma regra' : 'regra: ' + chaveQueCasa(dados, b.desc); }
      if (todos) origem = grupo + ' · ' + origem;
      else if (norm(grupo) !== norm(alvo)) return;
      const base = semParcelaQualquer(b.desc); let k = norm(base); if (todos) k = norm(grupo) + '|' + k;
      let x = ix.get(k); if (!x) { x = { descricao: base, chave: k, origem, vezes: 0, total: 0, linhas: [], detalhe: [] }; ix.set(k, x); lista.push(x); }
      if (x.origem !== origem) x.origem = 'vários (regra e manual)';
      x.vezes++; x.total += b.valor; x.linhas.push(b.idx);
      x.detalhe.push({ data: b.data, valor: b.valor, desc: b.desc });
      soma += b.valor; qtd++; meses.add(b.mes);
    });
    lista.sort((a, b) => b.total - a.total);
    return { itens: lista, qtd, total: soma, meses: meses.size };
  }

  // Mover só estes: grava "grupo: Destino" nas Observações (troca o anterior)
  const tirarGrupoManual = (obs) => { let o = String(obs || '').replace(/\s*;?\s*grupo\s*:\s*[^;\r\n]*/gi, '').trim(); if (o.startsWith(';')) o = o.slice(1).trim(); return o; };
  // frm_RegrasGrupos "Sem uso": quantos lançamentos cada regra decide hoje (pela chave)
  function usosDasRegras(dados) {
    const n = new Map();
    (dados.gastos || []).forEach((g) => { const k = chaveQueCasa(dados, g.desc); if (k) n.set(k, (n.get(k) || 0) + 1); });
    return n;
  }
  function moverLinhas(dados, linhas, grupo) {
    linhas.forEach((i) => { const g = dados.gastos[i]; if (!g) return; const o = tirarGrupoManual(g.obs); g.obs = (o === '' ? '' : o + '; ') + 'grupo: ' + grupo; });
  }
  function voltarARegra(dados, linhas) { linhas.forEach((i) => { const g = dados.gastos[i]; if (g) g.obs = tirarGrupoManual(g.obs); }); }

  const api = { listaDeGrupos, minimoLetras, chaveQueCasa, salvarRegra, adicionarRegra, excluirRegra, previa, filaSemGrupo, explorar, usosDasRegras, moverLinhas, voltarARegra, tirarGrupoManual };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Grupos = api;
})(typeof window !== 'undefined' ? window : globalThis);
