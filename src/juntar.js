// Juntar duas versões dos dados (v0.76): a deste aparelho e a da nuvem, as duas vindas da mesma base (a última versão
// que este aparelho sincronizou). Puro (sem DOM, sem rede), testado no node.
// Regra: o que só um lado mudou entra; o que os dois mudaram igual entra uma vez; lançamentos novos dos dois lados
// entram todos; apagados dos dois lados saem. Conflito de verdade (o mesmo campo do mesmo registro mudado diferente
// nos dois lados, ou editado de um lado e apagado do outro) volta em `conflitos` e o app pergunta qual versão fica.
// Campos que o recalcular refaz sozinho (AUTO) nunca são conflito: fica o da nuvem e o recalcular acerta depois.
(function (root) {
  'use strict';
  const AUTO = new Set(['atualizadoEm', 'faseProj', 'log', 'modeloRitmo', 'mesesForaModelo', 'planoCongelado', 'planoDias', 'fechamentos',
    'fechamentosPlanilha', 'fotosLiberdade', 'ipca', 'cdi', 'provSemResposta', 'cxCampo',
    'ultimoLanc', 'funcCotacoes', 'uso']);   // v1.18 · o rodapé "último lançamento" travava a junção de um gasto novo em cada aparelho
  // campos automáticos dentro de registros (cotação, preço, data da cotação)
  const AUTO_CAMPO = new Set(['cotEm', 'preco', 'cot', 'em', 'cambio', 'correlacao', 'snap', 'risco', 'uid']);
  // v1.12 · dentro de um campo automático (carteira.correlacao.*, classes[i].risco…) nada é conflito, em qualquer nível:
  // junta normalmente e descarta os "conflitos" (antes a correlação recalculada nos dois aparelhos travava a junção)
  const ehAuto = (caminho) => AUTO.has(caminho[0]) || caminho.some((k) => typeof k === 'string' && AUTO_CAMPO.has(k)) || (caminho[0] === 'quadro' && caminho[1] === 'seq');
  const ehObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  // JSON com chaves em ordem: o mesmo conteúdo dá o mesmo texto, seja qual for a ordem em que os campos foram criados
  function chave(x) {
    if (Array.isArray(x)) return '[' + x.map(chave).join(',') + ']';
    if (ehObj(x)) return '{' + Object.keys(x).filter((k) => x[k] !== undefined && k !== 'uid').sort().map((k) => JSON.stringify(k) + ':' + chave(x[k])).join(',') + '}';
    return x === undefined ? 'undefined' : JSON.stringify(x);
  }
  const igual = (a, b) => a === b || chave(a) === chave(b);
  // v1.15 · igual contando o uid: dois lançamentos com o mesmo conteúdo e uid diferente são dois (duas compras iguais)
  function chaveU(x) {
    if (Array.isArray(x)) return '[' + x.map(chaveU).join(',') + ']';
    if (ehObj(x)) return '{' + Object.keys(x).filter((k) => x[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + chaveU(x[k])).join(',') + '}';
    return x === undefined ? 'undefined' : JSON.stringify(x);
  }
  const igualU = (a, b) => a === b || chaveU(a) === chaveU(b);

  // ---------- v1.13 · identificador fixo dos lançamentos (uid) ----------
  // Cada gasto, renda e entrada ganha um uid que nunca muda, nem quando o lançamento é editado. A junção acha o mesmo
  // lançamento pelo uid (antes, pela posição na lista: apagar um e lançar outro num aparelho enquanto o outro editava podia
  // misturar os dois). O uid de quem ainda não tem sai do conteúdo (mesmo lançamento = mesmo uid nos dois aparelhos, inclusive
  // os criados sozinhos, como as assinaturas do mês que vem), e o uid não conta como conteúdo (chave ignora).
  const LISTAS_UID = ['gastos', 'renda', 'ganhos'];
  function hash(t) {                                             // cyrb53: 53 bits, rápido, sem dependência
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }
  // v1.15 · uid sorteado: para o que a pessoa acabou de lançar. Duas compras iguais de verdade (mesmo dia, nome e valor),
  // uma em cada aparelho, não podem ganhar o mesmo uid, senão a junção fica com uma só.
  function sorteado() {
    let t = '';
    try { const c = (typeof crypto !== 'undefined' && crypto) || null; if (c && c.getRandomValues) { const a = new Uint32Array(2); c.getRandomValues(a); t = a[0].toString(36) + a[1].toString(36); } } catch (e) { /* */ }
    if (!t) t = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2, 8);
    return 'r' + t + Date.now().toString(36);
  }
  // dá uid a quem não tem; devolve quantos ganharam. aleatorio = o que está sem uid foi lançado agora neste aparelho
  // (uid sorteado). Sem ele, o uid sai do conteúdo: o mesmo registro antigo, ou criado sozinho (assinatura do mês),
  // ganha o mesmo uid nos dois aparelhos.
  function garantirIds(dados, aleatorio) {
    let n = 0; if (!ehObj(dados)) return 0;
    LISTAS_UID.forEach((k) => {
      const L = dados[k]; if (!Array.isArray(L)) return;
      const usados = new Set(); L.forEach((x) => { if (ehObj(x) && typeof x.uid === 'string' && x.uid) { if (usados.has(x.uid)) delete x.uid; else usados.add(x.uid); } });
      L.forEach((x) => {
        if (!ehObj(x) || (typeof x.uid === 'string' && x.uid)) return;
        const h = aleatorio ? sorteado() : 'u' + hash(k + chave(x)); let u = h, i = 0; while (usados.has(u)) u = h + '-' + (++i);
        x.uid = u; usados.add(u); n++;
      });
    });
    return n;
  }
  const comUid = (L) => L.every((x) => ehObj(x) && typeof x.uid === 'string' && x.uid) && new Set(L.map((x) => x.uid)).size === L.length;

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
  // os três lados com uid em todos os registros: casa pelo uid (editar, apagar e lançar em qualquer ordem, sem misturar)
  // v1.15 · o mesmo registro novo dos dois lados (criado sozinho nos dois aparelhos, como a assinatura do mês): o lado que
  // ainda tem o conteúdo de quando nasceu (o uid sai dele) serve de base, então a edição do outro lado vale sem pergunta.
  // Sem esse lado, a base é o que os dois têm igual, e o ID de compra no cartão fica o da nuvem (o repararIds renumera o
  // daqui se repetir).
  function baseDosDois(l, r, lista) {
    const intacto = (x) => typeof x.uid === 'string' && x.uid.replace(/-\d+$/, '') === 'u' + hash(lista + chave(x));
    if (intacto(r)) return r;
    if (intacto(l)) return l;
    const b = {}; Object.keys(l).forEach((k) => { if (igual(l[k], r[k])) b[k] = l[k]; });
    if ('idCartao' in l) b.idCartao = l.idCartao;
    return b;
  }
  function juntarPorUid(base, loc, rem, caminho, conflitos) {
    const mapa = (L) => { const m = new Map(); L.forEach((x) => m.set(x.uid, x)); return m; };
    const B = mapa(base), L = mapa(loc), R = mapa(rem), val = new Map();
    new Set([...B.keys(), ...L.keys(), ...R.keys()]).forEach((u) => {
      const b = B.get(u), l = L.get(u), r = R.get(u), cam = caminho.concat(u);
      let v;
      if (!b) v = l && r ? juntarValor(baseDosDois(l, r, caminho[caminho.length - 1]), l, r, cam, conflitos) : l || r;
      else if (!l && !r) v = null;                                            // apagado dos dois lados
      else if (!l) { if (igual(b, r)) v = null; else { conflitos.push(cam.join('.') + ' (apagado aqui, mudado na nuvem)'); v = r; } }
      else if (!r) { if (igual(b, l)) v = null; else { conflitos.push(cam.join('.') + ' (mudado aqui, apagado na nuvem)'); v = l; } }
      else v = juntarValor(b, l, r, cam, conflitos);
      if (v) val.set(u, v);
    });
    // ordem: a da nuvem; o que só este aparelho tem entra logo depois do vizinho de cima dele aqui
    const out = rem.filter((x) => val.has(x.uid)).map((x) => x.uid), pos = new Set(out);
    let ant = null;
    loc.forEach((x) => {
      if (val.has(x.uid) && !pos.has(x.uid)) { const i = ant === null ? -1 : out.indexOf(ant); out.splice(i + 1, 0, x.uid); pos.add(x.uid); }
      if (pos.has(x.uid)) ant = x.uid;
    });
    return out.map((u) => val.get(u));
  }
  function juntarLista(base, loc, rem, caminho, conflitos) {
    if ((base.length || loc.length || rem.length) && comUid(base) && comUid(loc) && comUid(rem)) return juntarPorUid(base, loc, rem, caminho, conflitos);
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
    if (igualU(l, r)) return l;
    if (igualU(b, l)) return r;
    if (igualU(b, r)) return l;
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
    if (ehAuto(caminho) || AUTO_CAMPO.has(ultimo)) return r;   // refeito pelo recalcular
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
  // v1.13 · número repetido (IDs "maior + 1" criados nos dois aparelhos entre uma sincronização e outra): o da nuvem fica, o
  // que só este aparelho tinha ganha um número novo, e só as referências que também só este aparelho tinha mudam junto
  // (um pagamento daqui só pode apontar para uma compra que este aparelho conhecia). Devolve a lista do que renomeou.
  function repararIds(d, loc, rem) {
    const feito = []; if (!ehObj(d) || !ehObj(loc) || !ehObj(rem)) return feito;
    const marca = (x) => (ehObj(x) && typeof x.uid === 'string' && x.uid ? 'u:' + x.uid : 'c:' + chave(x));
    const conj = (L) => new Set((L || []).map(marca)), noRem = (L) => { const S = conj(L); return (x) => S.has(marca(x)); };
    const soAqui = (Lr, Lb) => { const R = noRem(Lr), B = noRem(Lb); return (x) => !R(x) && !B(x); };
    const g = d.gastos || [], cps = (d.cartoes && d.cartoes.pagamentos) || [], als = (d.cartoes && d.cartoes.alocacoes) || [];
    const remG = noRem(rem.gastos), aquiG = (x) => !remG(x), aquiAl = (() => { const R = noRem(rem.cartoes && rem.cartoes.alocacoes); return (x) => !R(x); })();
    // grupos com o mesmo número em registros diferentes, um deles da nuvem: devolve [velho, registros daqui]
    const repetidos = (L, ler, daNuvem) => {
      const m = new Map(); L.forEach((x) => { const k = ler(x); if (!k) return; (m.get(k) || m.set(k, []).get(k)).push(x); });
      const out = []; m.forEach((xs, k) => { const dif = new Set(xs.map(marca)); if (dif.size < 2 || !xs.some(daNuvem)) return; const aqui = xs.filter((x) => !daNuvem(x)); if (aqui.length) out.push([k, aqui]); });
      return out;
    };
    // 1. compra no cartão (C000123) e os pagamentos daqui que a cobriram
    let maxC = 0; g.forEach((x) => { const m = /^C(\d+)$/.exec(String(x.idCartao || '').trim()); if (m) maxC = Math.max(maxC, +m[1]); });
    repetidos(g.filter((x) => /^C\d+$/.test(String(x.idCartao || '').trim())), (x) => String(x.idCartao).trim(), remG).forEach(([k, aqui]) => {
      aqui.forEach((x) => {
        const novo = 'C' + String(++maxC).padStart(6, '0'); x.idCartao = novo; feito.push('compra ' + k + ' → ' + novo);
        als.forEach((a) => { if (String(a.id) === k && aquiAl(a)) a.id = novo; });
      });
    });
    // 2. pagamento do cartão (P00012) e as alocações daqui
    let maxP = 0; cps.forEach((x) => { const m = /^P(\d+)$/.exec(String(x.cod || '')); if (m) maxP = Math.max(maxP, +m[1]); });
    repetidos(cps, (x) => String(x.cod || ''), noRem(rem.cartoes && rem.cartoes.pagamentos)).forEach(([k, aqui]) => {
      aqui.forEach((x) => {
        const novo = 'P' + String(++maxP).padStart(5, '0'); x.cod = novo; feito.push('pagamento ' + k + ' → ' + novo);
        als.forEach((a) => { if (String(a.pg) === k && aquiAl(a)) a.pg = novo; });
      });
    });
    // 3. código das parcelas ("parc: P003" na obs): o grupo de parcelas daqui ganha outro código
    const codParc = (x) => { const o = String(x.obs || ''), p = o.toLowerCase().indexOf('parc:'); if (p < 0) return ''; let b = o.slice(p + 5); ['\r', '\n', ';'].forEach((c) => { const i = b.indexOf(c); if (i >= 0) b = b.slice(0, i); }); return b.trim().toUpperCase(); };
    const novosR = soAqui(loc.gastos, base0(d)), novosL = soAqui(rem.gastos, base0(d));
    let maxPa = 0; g.forEach((x) => { const c = codParc(x); if (/^P\d+$/.test(c)) maxPa = Math.max(maxPa, +c.slice(1)); });
    const porCod = new Map(); g.forEach((x) => { const c = codParc(x); if (/^P\d+$/.test(c)) (porCod.get(c) || porCod.set(c, []).get(c)).push(x); });
    porCod.forEach((xs, c) => {
      const daNuvem = xs.filter((x) => remG(x) && novosR(x)), daqui = xs.filter((x) => aquiG(x) && novosL(x));
      if (!daNuvem.length || !daqui.length) return;
      const novo = 'P' + String(++maxPa).padStart(3, '0'), re = new RegExp('(parc:\\s*)' + c + '\\b', 'i');
      daqui.forEach((x) => { x.obs = String(x.obs).replace(re, '$1' + novo); }); feito.push('parcelas ' + c + ' → ' + novo);
    });
    // 4. item programado (planejado: N / planejado #N) e 5. acerto (acerto N): número novo e as obs daqui junto
    const numero = (lista, campo, refs, nome) => {
      if (!Array.isArray(lista)) return;
      let mx = lista.reduce((m, x) => Math.max(m, +x[campo] || 0), 0);
      repetidos(lista, (x) => (+x[campo] ? String(+x[campo]) : ''), noRem(refs.rem)).forEach(([k, aqui]) => {
        aqui.forEach((x) => {
          const novo = ++mx; x[campo] = novo; feito.push(nome + ' ' + k + ' → ' + novo);
          const aquiGn = (() => { const R = noRem(rem.ganhos); return (y) => !R(y); })();
          refs.obs.forEach(([re, f]) => { [[g, aquiG], [d.ganhos || [], aquiGn]].forEach(([L, aqui]) => L.forEach((y) => { if (aqui(y) && re(k).test(String(y.obs || ''))) y.obs = String(y.obs).replace(re(k), f(novo)); })); });
          (refs.listas || []).forEach(([L, Lr]) => { const R = noRem(Lr); (L || []).forEach((y) => { if (String(+y.id) === k && !R(y)) y.id = novo; }); });
        });
      });
    };
    numero(d.planejados && d.planejados.itens, 'id', { rem: rem.planejados && rem.planejados.itens, listas: [[d.planejados && d.planejados.meses, rem.planejados && rem.planejados.meses]], obs: [[(k) => new RegExp('planejado: ' + k + '\\b', 'i'), (n) => 'planejado: ' + n], [(k) => new RegExp('planejado #' + k + '\\b', 'i'), (n) => 'planejado #' + n]] }, 'programado');
    numero(d.acertos, 'id', { rem: rem.acertos, obs: [[(k) => new RegExp('\\(acerto ' + k + '\\)'), (n) => '(acerto ' + n + ')']] }, 'acerto');
    // 6. v1.18 · item do Quadro (#N), que também nasce como "maior + 1"
    if (ehObj(d.quadro)) { numero(d.quadro.itens, 'id', { rem: rem.quadro && rem.quadro.itens, obs: [] }, 'quadro'); if (Array.isArray(d.quadro.itens)) d.quadro.seq = Math.max(+d.quadro.seq || 0, ...d.quadro.itens.map((x) => +x.id || 0)); }
    return feito;
  }
  // v1.18 · cotações atualizadas nos dois aparelhos (cada um busca sozinho a cada 4 h): o valor de um ativo com preço é
  // quantidade × preço, então não é escolha da pessoa. Fica o da nuvem, na quantidade que resultou da junção.
  function acertarCotacoes(d, base, rem, conflitos) {
    const C = d.carteira, B = base.carteira, Rm = rem.carteira; if (!ehObj(C) || !Array.isArray(C.ativos)) return;
    let mexeu = false;
    for (let i = conflitos.length - 1; i >= 0; i--) {
      if (conflitos[i] === 'carteira.valor' || conflitos[i] === 'carteira.manual') { conflitos.splice(i, 1); mexeu = true; continue; }
      const m = /^carteira\.ativos\.(\d+)\.(valor|digitado)$/.exec(conflitos[i]); if (!m) continue;
      const tk = B && Array.isArray(B.ativos) && B.ativos[+m[1]] && B.ativos[+m[1]].ticker, a = C.ativos.find((x) => x.ticker === tk);
      if (!a || !(+a.preco > 0)) continue;
      const r = Rm && Array.isArray(Rm.ativos) ? Rm.ativos.find((x) => x.ticker === tk) : null;
      if (m[2] === 'valor' && r && +r.qtd > 0 && isFinite(+a.qtd)) a.valor = Math.round((+r.valor || 0) * (+a.qtd) / +r.qtd * 100) / 100;
      conflitos.splice(i, 1); mexeu = true;
    }
    if (mexeu && C.ativos.length) C.valor = Math.round(C.ativos.reduce((t, a) => t + (+a.valor || 0), 0) * 100) / 100;
  }
  // v1.23 · a linha automática "Carteira: aportes" é a soma das compras do mês: com uma compra em cada aparelho, o valor dela
  // mudava dos dois lados e a junção parava para perguntar. Fica o da nuvem e o recalcular soma as duas compras.
  function acertarAportes(d, conflitos) {
    for (let i = conflitos.length - 1; i >= 0; i--) {
      const m = /^gastos\.([^.]+)\.(valor|data)$/.exec(conflitos[i]); if (!m) continue;
      const g = (d.gastos || []).find((x) => ehObj(x) && x.uid === m[1]);
      if (g && String(g.desc || '').trim().toLowerCase() === 'carteira: aportes' && g.forma === 'Investimento') conflitos.splice(i, 1);
    }
  }
  // v1.18 · a mesma coisa criada nos dois aparelhos (o depósito do mês de uma caixinha, o % do mês, a própria caixinha):
  // cada lado tinha no máximo uma e a junção ficou com duas. Iguais no que importa, fica a da nuvem; diferentes, pergunta.
  function tirarRepetidos(d, loc, rem, conflitos) {
    const n = (s) => String(s || '').trim().toLowerCase();
    const mes = (x) => String(x.mes || x.data || '').slice(0, 7);
    const REGRAS = [
      ['caixinhas', (x) => n(x.nome), () => 0],
      ['caixinhasPct', (x) => n(x.nome) + '|' + mes(x), (x) => +x.pct || 0],
      ['caixinhasDela', (x) => n(x.caixinha) + '|' + mes(x), (x) => +x.valor || 0],
      ['gastos', (x) => (n(x.forma) === 'reserva' && +x.valor > 0 && /^caixinha\s*:/i.test(String(x.desc || '').trim()) && !/avulso/i.test(String(x.obs || '')) ? n(x.desc) + '|' + mes(x) : ''), (x) => +x.valor || 0],
    ];
    REGRAS.forEach(([lista, ch, val]) => {
      const L = d[lista]; if (!Array.isArray(L)) return;
      const conta = (D) => { const m = new Map(); (Array.isArray(D[lista]) ? D[lista] : []).forEach((x) => { if (!ehObj(x)) return; const k = ch(x); if (k) m.set(k, (m.get(k) || 0) + 1); }); return m; };
      const cl = conta(loc), cr = conta(rem), cd = conta(d), fora = new Set();
      cd.forEach((q, k) => {
        if (q !== 2 || cl.get(k) !== 1 || cr.get(k) !== 1) return;
        const xs = L.filter((x) => ehObj(x) && ch(x) === k), daNuvem = xs.find((x) => rem[lista].some((y) => (x.uid && y.uid ? x.uid === y.uid : chave(x) === chave(y)))) || xs[0];
        if (Math.abs(val(xs[0]) - val(xs[1])) > 0.004) { conflitos.push(lista + ' ' + k.replace('|', ' ') + ' (valor diferente nos dois aparelhos)'); return; }
        xs.forEach((x) => { if (x !== daNuvem) fora.add(x); });
      });
      if (fora.size) d[lista] = L.filter((x) => !fora.has(x));
    });
  }
  let baseAtual = null; const base0 = () => (baseAtual && baseAtual.gastos) || [];
  // base, local, remoto = dados inteiros. Devolve { ok, dados, conflitos }. ok = nada em conflito (pode usar sem perguntar).
  function juntar(base, local, remoto) {
    if (!ehObj(base) || !ehObj(local) || !ehObj(remoto)) return { ok: false, dados: null, conflitos: ['sem base'] };
    const conflitos = [];
    const dados = juntarValor(base, local, remoto, [], conflitos);
    baseAtual = base; let renomeados = []; try { renomeados = repararIds(dados, local, remoto); } finally { baseAtual = null; }
    acertarCotacoes(dados, base, remoto, conflitos); acertarAportes(dados, conflitos); tirarRepetidos(dados, local, remoto, conflitos);
    const jaTinha = new Set(idsRepetidos(local).concat(idsRepetidos(remoto)));   // repetido de antes (de um lado só) não trava
    idsRepetidos(dados).filter((c) => !jaTinha.has(c)).forEach((c) => conflitos.push(c));
    return { ok: conflitos.length === 0, dados, conflitos, renomeados };
  }
  const api = { juntar, juntarLista, juntarValor, chave, igual, trechos, AUTO, garantirIds, repararIds, hash };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Juntar = api;
})(typeof window !== 'undefined' ? window : globalThis);
