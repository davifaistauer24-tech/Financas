// Juntar duas versões dos dados (v0.76): a deste aparelho e a da nuvem, as duas vindas da mesma base (a última versão
// que este aparelho sincronizou). Puro (sem DOM, sem rede), testado no node.
// Regra: o que só um lado mudou entra; o que os dois mudaram igual entra uma vez; lançamentos novos dos dois lados
// entram todos; apagados dos dois lados saem. Conflito de verdade (o mesmo campo do mesmo registro mudado diferente
// nos dois lados, ou editado de um lado e apagado do outro) volta em `conflitos` e o app pergunta qual versão fica.
// Campos que o recalcular refaz sozinho (AUTO) nunca são conflito: fica o da nuvem e o recalcular acerta depois.
(function (root) {
  'use strict';
  const AUTO = new Set(['atualizadoEm', 'faseProj', 'log', 'modeloRitmo', 'mesesForaModelo', 'planoCongelado', 'planoDias', 'fechamentos',
    'fechamentosPlanilha', 'fotosLiberdade', 'ipca', 'cdi', 'provSemResposta', 'cxCampo']);
  // campos automáticos dentro de registros (cotação, preço, data da cotação)
  const AUTO_CAMPO = new Set(['cotEm', 'preco', 'cot', 'em', 'cambio', 'correlacao', 'snap', 'risco']);
  // v1.12 · dentro de um campo automático (carteira.correlacao.*, classes[i].risco…) nada é conflito, em qualquer nível:
  // junta normalmente e descarta os "conflitos" (antes a correlação recalculada nos dois aparelhos travava a junção)
  const ehAuto = (caminho) => AUTO.has(caminho[0]) || caminho.some((k) => typeof k === 'string' && AUTO_CAMPO.has(k));
  const ehObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  // JSON com chaves em ordem: o mesmo conteúdo dá o mesmo texto, seja qual for a ordem em que os campos foram criados
  function chave(x) {
    if (Array.isArray(x)) return '[' + x.map(chave).join(',') + ']';
    if (ehObj(x)) return '{' + Object.keys(x).filter((k) => x[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + chave(x[k])).join(',') + '}';
    return x === undefined ? 'undefined' : JSON.stringify(x);
  }
  const igual = (a, b) => a === b || chave(a) === chave(b);

  // Diferença entre duas listas de textos (Myers, O((n+m)·D)). Devolve os trechos trocados: { b0, b1, novos: [índices em b] }
  // = base[b0..b1) virou b[novos].
  function trechos(a, b) {
    const n = a.length, m = b.length;
    let ini = 0; while (ini < n && ini < m && a[ini] === b[ini]) ini++;
    let fa = n, fb = m; while (fa > ini && fb > ini && a[fa - 1] === b[fb - 1]) { fa--; fb--; }
    const A = a.slice(ini, fa), B = b.slice(ini, fb), N = A.length, M = B.length;
    const pares = [];                                         // casamentos [i em A, j em B], em ordem
    if (N && M) {
      const max = N + M, off = max + 1, V = new Int32Array(2 * max + 3), hist = [];
      let fim = false;
      for (let d = 0; d <= max && !fim; d++) {
        hist.push(V.slice());
        for (let k = -d; k <= d; k += 2) {
          let x = (k === -d || (k !== d && V[off + k - 1] < V[off + k + 1])) ? V[off + k + 1] : V[off + k - 1] + 1;
          let y = x - k;
          while (x < N && y < M && A[x] === B[y]) { x++; y++; }
          V[off + k] = x;
          if (x >= N && y >= M) { fim = true; break; }
        }
      }
      // volta pelo histórico para achar os casamentos
      let x = N, y = M;
      for (let d = hist.length - 1; d >= 0 && (x > 0 || y > 0); d--) {
        const Vd = hist[d], k = x - y;
        let kp;
        if (d === 0) kp = k; else kp = (k === -d || (k !== d && Vd[off + k - 1] < Vd[off + k + 1])) ? k + 1 : k - 1;
        const xs = d === 0 ? 0 : Vd[off + kp], ys = xs - kp;
        const xIni = d === 0 ? 0 : (kp === k + 1 ? xs : xs + 1);
        const yIni = xIni - k;
        while (x > xIni && y > yIni) { x--; y--; pares.push([x, y]); }
        x = xs; y = ys;
      }
      pares.reverse();
    }
    const out = [];
    let pa = 0, pb = 0;
    const fecha = (ia, ib) => { if (ia > pa || ib > pb) { const novos = []; for (let j = pb; j < ib; j++) novos.push(ini + j); out.push({ b0: ini + pa, b1: ini + ia, novos }); } };
    pares.forEach(([i, j]) => { fecha(i, j); pa = i + 1; pb = j + 1; });
    fecha(N, M);
    return out;
  }

  // junta uma lista (base, deste aparelho, da nuvem)
  function juntarLista(base, loc, rem, caminho, conflitos) {
    const kb = base.map(chave), kl = loc.map(chave), kr = rem.map(chave);
    const tl = trechos(kb, kl).map((t) => ({ ...t, lado: 'l' })), tr = trechos(kb, kr).map((t) => ({ ...t, lado: 'r' }));
    const todos = tl.concat(tr).sort((x, y) => x.b0 - y.b0 || x.b1 - y.b1);
    // grupos de trechos que se tocam na base (inserção no mesmo ponto também se toca)
    const grupos = [];
    todos.forEach((t) => {
      const g = grupos[grupos.length - 1];
      const toca = g && (t.b0 < g.b1 || (t.b0 === g.b1 && (t.b0 === t.b1 || g.b0 === g.b1 || g.temIns)) || (t.b0 === g.b0));
      if (toca) { g.itens.push(t); g.b1 = Math.max(g.b1, t.b1); g.temIns = g.temIns || t.b0 === t.b1; }
      else grupos.push({ b0: t.b0, b1: t.b1, itens: [t], temIns: t.b0 === t.b1 });
    });
    const out = [];
    let p = 0;
    for (const g of grupos) {
      for (; p < g.b0; p++) out.push(base[p]);
      const segBase = base.slice(g.b0, g.b1);
      const seg = (lado, lista) => {                          // como o trecho [b0,b1) ficou num lado
        const r = []; let q = g.b0;
        g.itens.filter((t) => t.lado === lado).forEach((t) => { for (; q < t.b0; q++) r.push(base[q]); t.novos.forEach((j) => r.push(lista[j])); q = t.b1; });
        for (; q < g.b1; q++) r.push(base[q]);
        return r;
      };
      const sl = seg('l', loc), sr = seg('r', rem);
      const so = (lado) => g.itens.filter((t) => t.lado === lado);
      const soInsere = (lado) => so(lado).every((t) => t.b0 === t.b1);
      const soApaga = (lado) => so(lado).every((t) => !t.novos.length);
      const mais = (seg, extra) => { const ja = new Map(); seg.forEach((x) => { const k = chave(x); ja.set(k, (ja.get(k) || 0) + 1); }); return seg.concat(extra.filter((x) => { const k = chave(x), c = ja.get(k) || 0; if (c) { ja.set(k, c - 1); return false; } return true; })); };
      const novosDe = (lado, lista) => [].concat(...so(lado).map((t) => t.novos.map((j) => lista[j])));
      let res = null;
      if (igual(sl, sr)) res = sl;
      else if (igual(sl, segBase)) res = sr;
      else if (igual(sr, segBase)) res = sl;
      else if (soInsere('r')) res = mais(sl, novosDe('r', rem));         // a nuvem só acrescentou: entra tudo
      else if (soInsere('l')) res = mais(sr, novosDe('l', loc));         // este aparelho só acrescentou
      else if (soApaga('l') && soApaga('r')) {                            // os dois só apagaram: sai o que qualquer um apagou
        const fora = new Set(); g.itens.forEach((t) => { for (let i = t.b0; i < t.b1; i++) fora.add(i); });
        res = segBase.filter((_, i) => !fora.has(g.b0 + i));
      } else if (sl.length === segBase.length && sr.length === segBase.length) {   // os dois editaram os mesmos registros: campo a campo
        res = segBase.map((b, i) => juntarValor(b, sl[i], sr[i], caminho.concat(g.b0 + i), conflitos));
      } else {
        // edição de um lado e apagado do outro, ou trocas diferentes: os registros novos dos dois lados entram;
        // os que um lado mudou e o outro apagou/mudou diferente são conflito
        conflitos.push(caminho.join('.') + '[' + g.b0 + '..' + g.b1 + ']');
        res = sr;
      }
      res.forEach((x) => out.push(x));
      p = Math.max(p, g.b1);
    }
    for (; p < base.length; p++) out.push(base[p]);
    return out;
  }

  // junta um valor qualquer; conflito vai para a lista (e fica o da nuvem, para o app decidir)
  function juntarValor(b, l, r, caminho, conflitos) {
    if (!conflitos.auto && caminho.length && ehAuto(caminho)) { const lixo = []; lixo.auto = true; return juntarValor(b, l, r, caminho, lixo); }
    if (igual(l, r)) return l;
    if (igual(b, l)) return r;
    if (igual(b, r)) return l;
    if (ehObj(l) && ehObj(r) && (ehObj(b) || b === undefined || b === null)) {
      const bb = ehObj(b) ? b : {}, out = {};
      const ks = new Set(Object.keys(l).concat(Object.keys(r)));
      ks.forEach((k) => {
        const v = juntarValor(bb[k], l[k], r[k], caminho.concat(k), conflitos);
        if (v !== undefined) out[k] = v;
      });
      return out;
    }
    if (Array.isArray(l) && Array.isArray(r)) return juntarLista(Array.isArray(b) ? b : [], l, r, caminho, conflitos);
    const ultimo = caminho[caminho.length - 1];
    if (AUTO.has(caminho[0]) || AUTO_CAMPO.has(ultimo)) return r;   // refeito pelo recalcular
    conflitos.push(caminho.join('.'));
    return r;
  }

  // v1.12 · os IDs de compra no cartão (C000123) e de pagamento (P00012) nascem como "maior + 1" em cada aparelho: se os dois
  // criaram um entre uma sincronização e outra, saem iguais e o pagamento de um cobre a compra do outro. Junção assim não é
  // automática: vira conflito e o app pergunta qual versão fica (a outra vai para as cópias de segurança).
  function idsRepetidos(d) {
    const out = [], rep = (lista, campo, nome) => { const visto = new Map(); (lista || []).forEach((x) => { const k = x && String(x[campo] || '').trim(); if (!k) return; const c = chave(x); if (visto.has(k) && visto.get(k) !== c) out.push(nome + ' ' + k + ' repetido'); else visto.set(k, c); }); };
    if (!ehObj(d)) return out;
    rep((d.gastos || []).filter((g) => g && /^C\d+$/.test(String(g.idCartao || '').trim())), 'idCartao', 'gastos.idCartao');
    rep(d.cartoes && d.cartoes.pagamentos, 'cod', 'cartoes.pagamentos');
    return [...new Set(out)];
  }
  // base, local, remoto = dados inteiros. Devolve { ok, dados, conflitos }. ok = nada em conflito (pode usar sem perguntar).
  function juntar(base, local, remoto) {
    if (!ehObj(base) || !ehObj(local) || !ehObj(remoto)) return { ok: false, dados: null, conflitos: ['sem base'] };
    const conflitos = [];
    const dados = juntarValor(base, local, remoto, [], conflitos);
    const jaTinha = new Set(idsRepetidos(local).concat(idsRepetidos(remoto)));   // repetido de antes (de um lado só) não trava
    idsRepetidos(dados).filter((c) => !jaTinha.has(c)).forEach((c) => conflitos.push(c));
    return { ok: conflitos.length === 0, dados, conflitos };
  }
  const api = { juntar, juntarLista, juntarValor, chave, igual, trechos, AUTO };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Juntar = api;
})(typeof window !== 'undefined' ? window : globalThis);
