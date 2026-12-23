// Sincronização e salvamento: decisões puras (sem DOM, sem rede), usadas pelo app.js e testadas no node.
// A regra: quem decide se a nuvem mudou é o atualizado_em do servidor comparado com a última base conhecida
// (baseRemota, guardada neste navegador), nunca o relógio de cada aparelho.
(function (root) {
  'use strict';
  const CHAVE_SYNC = 'financas.sync';
  const instante = (s) => { const t = Date.parse(s || ''); return isNaN(t) ? null : t; };
  // mesmo instante mesmo com formatos diferentes ("…Z" do navegador e "…+00:00" do Postgres)
  function mesmoInstante(a, b) {
    if (!a || !b) return false;
    if (a === b) return true;
    const x = instante(a), y = instante(b);
    return x !== null && x === y;
  }
  // v1.18 · conta também renda, entradas, assinaturas e caixinhas: quem começou lançando a renda via o app vazio, e a primeira
  // sincronização baixava a nuvem por cima dela sem cópia
  const temDados = (d) => !!(d && Array.isArray(d.gastos) && ['gastos', 'renda', 'ganhos', 'assinaturas', 'caixinhas'].some((k) => Array.isArray(d[k]) && d[k].length));
  // os dois lados têm o mesmo conteúdo (sem contar o carimbo atualizadoEm)
  // v1.23 · sem depender da ordem das chaves: a nuvem (jsonb) devolve as chaves em outra ordem, então o que veio dela nunca era
  // "igual" ao daqui, e cada abertura do app subia tudo de novo e fazia o outro aparelho baixar tudo sem nada ter mudado
  const emOrdem = (x) => (Array.isArray(x) ? '[' + x.map(emOrdem).join(',') + ']' : x && typeof x === 'object' ? '{' + Object.keys(x).filter((k) => x[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + emOrdem(x[k])).join(',') + '}' : x === undefined ? 'null' : JSON.stringify(x));
  function iguais(a, b) {
    if (!a || !b) return false;
    const s = (d) => emOrdem(Object.assign({}, d, { atualizadoEm: '' }));
    return s(a) === s(b);
  }
  // pendente: false (nada a subir) | 'auto' (só mudanças automáticas do recalcular, que se refazem sozinhas) | true (mudança sua)
  const normPendente = (p) => (p === 'auto' ? 'auto' : !!p);
  const juntarPendente = (atual, novo) => (normPendente(atual) === true || normPendente(novo) === true ? true : normPendente(atual) || normPendente(novo));
  // Ao abrir, ao voltar ao app ou ao conferir antes de subir. remoto = { dados, atualizado_em } ou null (sem linha na nuvem).
  // Devolve: 'nada' | 'base' (iguais: só anota a base) | 'enviar' (local sobe) | 'baixar' (nuvem fica) |
  // 'baixarComCopia' (nuvem fica, guardando a cópia local antes) | 'perguntar' (os dois mudaram).
  function decidirSincronizar(o) {
    const local = o.local, remoto = o.remoto, pend = normPendente(o.pendente);
    if (!remoto) return temDados(local) ? 'enviar' : 'nada';
    if (!temDados(local)) return 'baixar';
    if (iguais(local, remoto.dados)) return 'base';
    if (o.baseRemota) {
      if (mesmoInstante(remoto.atualizado_em, o.baseRemota)) return 'enviar';   // a nuvem não mudou desde a última vez: o local descende dela
      return pend === true ? 'perguntar' : 'baixar';                            // sem mudança sua pendente aqui, a nuvem é a continuação
    }
    // sem base guardada (1º acesso neste aparelho, ou versão antiga do app): não dá para saber quem descende de quem
    if (pend === true) return 'perguntar';
    const lt = instante(local.atualizadoEm), rt = instante(remoto.dados && remoto.dados.atualizadoEm);
    if (lt !== null && (rt === null || lt > rt)) return 'perguntar';
    return 'baixarComCopia';
  }
  // Antes de subir. remotoEm = atualizado_em da nuvem. Devolve 'enviar' ou 'conferir' (baixar e decidir com decidirSincronizar).
  function decidirEnviar(o) {
    if (o.forcar || !o.existeRemoto) return 'enviar';
    if (o.baseRemota && mesmoInstante(o.remotoEm, o.baseRemota)) return 'enviar';
    return 'conferir';
  }
  // estado da sincronização guardado neste navegador: { u: id do usuário, base, pendente }
  function lerEstado(texto, usuarioId) {
    let o = null; try { o = JSON.parse(texto || 'null'); } catch (e) { o = null; }
    if (!o || typeof o !== 'object') return { u: '', base: null, pendente: false };
    const u = typeof o.u === 'string' ? o.u : '';
    const base = typeof o.base === 'string' && o.base && (!usuarioId || !u || u === usuarioId) ? o.base : null;
    return { u, base, pendente: normPendente(o.pendente) };
  }
  function gravarEstado(usuarioId, base, pendente) { return JSON.stringify({ u: usuarioId || '', base: base || '', pendente: normPendente(pendente) }); }
  // Esta aba vai gravar no localStorage. lsAgora = o que está lá; ultimo = o texto que esta aba leu ou gravou por último
  // (undefined = ainda não leu); meus = E.dados desta aba. Devolve 'gravar' | 'adotar' (outra aba gravou e esta não mudou
  // nada: fica com o de lá) | 'conflito' (as duas mudaram: esta não pode passar por cima).
  function decidirGravarAba(lsAgora, ultimo, meus) {
    if (ultimo === undefined || lsAgora === ultimo || lsAgora === null || lsAgora === undefined) return 'gravar';
    let deLa = null, antes = null;
    try { deLa = JSON.parse(lsAgora); } catch (e) { return 'gravar'; }
    if (!deLa || iguais(deLa, meus)) return 'gravar';
    try { antes = JSON.parse(ultimo || 'null'); } catch (e) { antes = null; }
    if (antes && iguais(antes, meus)) return 'adotar';
    return 'conflito';
  }
  // cópias automáticas (financas.backups): diária (sem motivo) ou de segurança (com motivo, antes de trocar uma versão por outra).
  // Mais nova primeiro; no máximo 5 diárias e 3 de segurança.
  function comCopia(lista, dados, dia, motivo, hora) {
    const L = Array.isArray(lista) ? lista.slice() : [];
    if (!temDados(dados)) return L;
    const x = { dia, n: dados.gastos.length, dados }; if (motivo) { x.motivo = motivo; if (hora) x.hora = hora; }
    L.unshift(x);
    let nd = 0, ns = 0;
    return L.filter((b) => (b && b.motivo ? ++ns <= 3 : ++nd <= 5));
  }
  const temDiaria = (lista, dia) => (Array.isArray(lista) ? lista : []).some((b) => b && b.dia === dia && !b.motivo);
  // Editar ou apagar: acha de novo o lançamento que o diálogo abriu, mesmo que a lista tenha sido trocada (sincronização,
  // outra aba) ou reordenada. orig = o objeto de quando abriu; foto = JSON dele naquela hora; iAntigo = o índice de então.
  // Ordem: o mesmo objeto; o mesmo ID de compra no cartão (idCartao, do atribuirIDs); o mesmo conteúdo (o mais perto do
  // índice antigo). -1 = sumiu ou mudou: não grava.
  // v1.15 · compara pelo conteúdo, sem depender da ordem das chaves: a nuvem (jsonb) devolve as chaves em outra ordem
  const canon = (x) => Array.isArray(x) ? '[' + x.map(canon).join(',') + ']' : x && typeof x === 'object' ? '{' + Object.keys(x).filter((k) => x[k] !== undefined && k !== 'uid').sort().map((k) => JSON.stringify(k) + ':' + canon(x[k])).join(',') + '}' : JSON.stringify(x);
  function acharRegistro(lista, orig, foto, iAntigo) {
    if (!Array.isArray(lista) || !orig) return -1;
    let f0 = null; try { f0 = JSON.parse(foto); } catch (e) { /* */ }
    const cf = f0 ? canon(f0) : null, mesmo = (g) => cf !== null && canon(g) === cf;
    if (lista[iAntigo] === orig) return iAntigo;
    const j = lista.indexOf(orig); if (j >= 0) return j;
    // v1.13 · com identificador fixo: o mesmo uid; se o conteúdo mudou desde que o diálogo abriu, não grava
    if (orig.uid) { const u = lista.findIndex((g) => g && g.uid === orig.uid); if (u >= 0) return mesmo(lista[u]) ? u : -1; }
    const id = String(orig.idCartao || '').trim();
    if (id) {
      const k = lista.reduce((a, g, i) => (g && String(g.idCartao || '').trim() === id ? a.concat(i) : a), []);
      if (k.length === 1) return mesmo(lista[k[0]]) ? k[0] : -1;
    }
    let melhor = -1;
    lista.forEach((g, i) => { if (mesmo(g) && (melhor < 0 || Math.abs(i - iAntigo) < Math.abs(melhor - iAntigo))) melhor = i; });
    return melhor;
  }
  // virada de dia com o app aberto: novo E.mes (avança se estava no mês de hoje)
  function viradaDia(hojeAntes, hojeAgora, mes) {
    if (!hojeAntes || hojeAntes === hojeAgora) return { mudou: false, mes };
    return { mudou: true, mes: !mes || mes === hojeAntes.slice(0, 7) ? hojeAgora.slice(0, 7) : mes };
  }
  // checagem de versão do app: no máximo uma a cada intervalo; com ETag/Last-Modified igual ao último visto, não baixa a página
  function podeChecar(agora, ultima, intervaloMs) { return !ultima || agora - ultima >= intervaloMs; }
  function marcaDaPagina(headers) {
    if (!headers || typeof headers.get !== 'function') return '';
    return String(headers.get('etag') || headers.get('last-modified') || '');
  }
  // conhecida = { marca, versao } da última página baixada
  function precisaBaixarPagina(marcaAgora, conhecida) { return !marcaAgora || !conhecida || !conhecida.versao || marcaAgora !== conhecida.marca; }
  // v0.76 · base para juntar: a versão da nuvem que este aparelho conhece (a do instante baseRemota), guardada neste navegador.
  const CHAVE_BASE = 'financas.sync.dados';
  function gravarBase(em, dados) { return JSON.stringify({ em: em || '', dados }); }
  function lerBase(texto, baseRemota) {
    let o = null; try { o = JSON.parse(texto || 'null'); } catch (e) { return null; }
    return o && o.dados && typeof o.dados === 'object' && mesmoInstante(o.em, baseRemota) ? o.dados : null;
  }
  // sinal "a nuvem mudou" vindo de outro aparelho ({ em }): vale sincronizar se for um instante que este aparelho não tem
  function sinalNovo(p, baseRemota) { return !(p && p.em && mesmoInstante(p.em, baseRemota)); }
  const api = { CHAVE_SYNC, CHAVE_BASE, gravarBase, lerBase, sinalNovo, mesmoInstante, iguais, temDados, juntarPendente, decidirSincronizar, decidirEnviar, lerEstado, gravarEstado, decidirGravarAba, comCopia, temDiaria, acharRegistro, viradaDia, podeChecar, marcaDaPagina, precisaBaixarPagina };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Sincro = api;
})(typeof window !== 'undefined' ? window : globalThis);
