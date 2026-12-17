// Temas do app: a paleta vem da aba Temas da planilha (papéis de cor); aqui entram o que a planilha não tem:
// 3 grupos (claros, escuros, pastéis), ordem por gradiente (matiz do destaque) e 5 estilos visuais
// (suave, contorno, vidro, neon, bolha) com degradês próprios de fundo, cartões, destaque e barra lateral.
(function (root) {
  'use strict';
  const HEX = /^#[0-9a-f]{6}$/i;
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  function hsl(h) {
    const [r, g, b] = rgb(h).map((v) => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (!d) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1)); let H = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [((H * 60) + 360) % 360, s, l];
  }
  function fromHsl(H, S, L) {
    const c = (1 - Math.abs(2 * L - 1)) * S, x = c * (1 - Math.abs(((H / 60) % 2) - 1)), m = L - c / 2;
    const [r, g, b] = H < 60 ? [c, x, 0] : H < 120 ? [x, c, 0] : H < 180 ? [0, c, x] : H < 240 ? [0, x, c] : H < 300 ? [x, 0, c] : [c, 0, x];
    return hex((r + m) * 255, (g + m) * 255, (b + m) * 255);
  }
  const mix = (a, b, p) => { const A = rgb(a), B = rgb(b); return hex(A[0] + (B[0] - A[0]) * p, A[1] + (B[1] - A[1]) * p, A[2] + (B[2] - A[2]) * p); };
  const rgba = (h, a) => { const [r, g, b] = rgb(h); return `rgba(${r},${g},${b},${a})`; };
  const lum = (h) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  // contraste WCAG entre duas cores (1 a 21)
  const contraste = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const pior = (cor, fundos) => Math.min(...fundos.map((f) => contraste(cor, f)));
  // leva a cor em passos de 5% na direção de `alvo` até ter `min` de contraste contra todos os fundos
  function ajustar(cor, alvo, fundos, min) {
    for (let p = 0; p <= 1.0001; p += 0.05) { const c = p ? mix(cor, alvo, p) : cor; if (pior(c, fundos) >= min) return c; }
    const ext = lum(fundos[0]) > 0.18 ? '#000000' : '#ffffff';
    for (let p = 0.05; p <= 1.0001; p += 0.05) { const c = mix(alvo, ext, p); if (pior(c, fundos) >= min) return c; }
    return ext;
  }
  // entre as candidatas, a primeira que passa de `min` contra todos os fundos; senão a de maior contraste
  const melhor = (cands, fundos, min) => cands.find((c) => pior(c, fundos) >= min) || cands.slice().sort((a, b) => pior(b, fundos) - pior(a, fundos))[0];
  const MIN_TXT = 4.5, MIN_BR = 1.25;
  function separar(v, sup, esc) {
    const card = sup[0], b0 = v['--bom'], r0 = v['--ruim'];
    if (contraste(b0, r0) >= MIN_BR) return;
    const bLonge = contraste(b0, card) >= contraste(r0, card), longe0 = bLonge ? b0 : r0, perto0 = bLonge ? r0 : b0;
    const [H1, S1] = hsl(longe0), [H2, S2] = hsl(perto0), fora = fromHsl(H1, Math.min(1, S1), esc ? 0.94 : 0.1), dentro = fromHsl(H2, Math.min(1, S2), esc ? 0.2 : 0.8);
    let longe = longe0, perto = perto0;
    for (let p = 0.05; p <= 1.0001 && contraste(longe, perto) < MIN_BR; p += 0.05) {
      const q = mix(perto0, dentro, p);
      if (pior(q, sup) >= MIN_TXT) perto = q; else longe = mix(longe0, fora, p);
    }
    v[bLonge ? '--bom' : '--ruim'] = longe; v[bLonge ? '--ruim' : '--bom'] = perto;
  }

  // v0.92 · o Por dia tem de se destacar do fundo da página e dos outros cartões. Em alguns temas a tinta do destaque
  // deixava a superfície tonal quase igual ao fundo (o fundo também é tingido). A tinta sobe em passos de 3% até ter
  // MIN_SUP de contraste contra a cor do fundo, MIN_GRAD contra os outros pontos do degradê e MIN_CARD contra o cartão comum; se nenhuma passa, fica a melhor.
  const MIN_SUP = 1.12, MIN_GRAD = 1.03, MIN_CARD = 1.08;
  function tomHero(est, esc, fundo, campo, acc, seg) {
    const k = esc ? 0.1 : 0.13;
    const fundos = est === 'neon' ? [fundo, mix(fundo, acc, 0.24)] : est === 'bolha' ? [mix(fundo, acc, 0.2), mix(fundo, seg, 0.18)] : [fundo, mix(fundo, acc, k), mix(fundo, seg, k)];
    const a0 = est === 'neon' ? 0.22 : est === 'bolha' ? 0.24 : 0.14;
    const tons = (a) => (est === 'neon' ? [mix(campo, acc, a)] : [mix(campo, acc, a), mix(campo, seg, a * 0.88)]);
    // o primeiro ponto é a cor principal do fundo (pede MIN_SUP); os outros pontos do degradê pedem só MIN_GRAD, senão a tinta ficava pesada demais
    const nota = (a) => Math.min(...tons(a).map((t) => Math.min(contraste(t, fundos[0]) / MIN_SUP, pior(t, fundos.slice(1)) / MIN_GRAD, contraste(t, campo) / MIN_CARD)));
    let melhorA = a0, melhorN = -1;
    for (let a = a0; a <= 0.4501; a += 0.03) { const n = nota(a); if (n >= 1) { melhorA = a; break; } if (n > melhorN) { melhorN = n; melhorA = a; } }
    const t = tons(melhorA);
    return t.length > 1 ? t : [t[0], campo];
  }

  // estilo de cada tema da planilha (os temas novos caem no padrão do grupo)
  const ESTILO = {
    Oliva: 'contorno', 'Ardósia': 'contorno', Areia: 'contorno', Terracota: 'contorno',
    Menta: 'suave', 'Pêssego': 'suave', Sakura: 'suave', Oceano: 'vidro', 'Céu': 'vidro', Jade: 'vidro',
    Brasa: 'neon', Grafite: 'neon', 'Meia-noite': 'neon', 'Nórdico': 'neon',
    Malva: 'vidro', Lavanda: 'vidro', Ametista: 'vidro', Aurora: 'vidro', Floresta: 'suave', Vinho: 'suave',
    'Algodão-doce': 'bolha', 'Lilás': 'bolha', 'Hortênsia': 'bolha', Brisa: 'bolha', Pistache: 'bolha', Baunilha: 'bolha',
    Damasco: 'vidro', Sorbet: 'bolha', Macaron: 'vidro', Nuvem: 'vidro',
  };
  const ESTILOS = ['suave', 'contorno', 'vidro', 'neon', 'bolha'];
  const GRUPOS = [['claro', 'Claros'], ['escuro', 'Escuros'], ['pastel', 'Pastéis']];
  const grupo = (t) => (t && (t.modo === 'escuro' || t.modo === 'pastel' || t.modo === 'claro') ? t.modo : t && HEX.test(t.fundo || '') && lum(t.fundo) < 0.2 ? 'escuro' : 'claro');
  const estiloDe = (nome, t) => (t && ESTILOS.includes(t.estilo) ? t.estilo : ESTILO[nome] || (grupo(t) === 'escuro' ? 'neon' : grupo(t) === 'pastel' ? 'bolha' : 'suave'));

  // chaves que derivar() grava no :root (para limpar ao trocar de tema)
  const CHAVES = ['--bg-img', '--card-bg', '--card-img', '--blur', '--hero-img', '--btn-img', '--lat-img', '--sombra', '--r-l', '--r-xl', '--r-m', '--r-s', '--hero-sup', '--hero-cor',
    '--card-solido', '--sub', '--acento-txt', '--bom', '--ruim', '--aviso', '--sobre-bom', '--sobre-ruim', '--sobre-aviso'];

  // devolve { estilo, grupo, vars } a partir dos papéis de cor do tema
  function derivar(nome, t) {
    const g = grupo(t), est = estiloDe(nome, t), esc = g === 'escuro';
    const col = (k, d) => (HEX.test(t[k] || '') ? t[k] : d);
    const fundo = col('fundo', esc ? '#16181c' : '#f0f1f3'), campo = col('campo', esc ? '#20232a' : '#ffffff'), txt = col('texto', esc ? '#eee' : '#222'), acc = col('destaque', '#2F5D8A');
    const [h, s, l] = hsl(acc), seg = fromHsl((h + (esc ? 330 : 35)) % 360, s, l), ang = Math.round(120 + h / 360 * 100);
    const v = {}, heroT = tomHero(est, esc, fundo, campo, acc, seg);
    if (est === 'suave') {
      v['--bg-img'] = `linear-gradient(${ang}deg, ${fundo} 0%, ${mix(fundo, acc, esc ? 0.1 : 0.13)} 55%, ${mix(fundo, seg, esc ? 0.1 : 0.13)} 100%)`;
      v['--card-img'] = `linear-gradient(180deg, ${campo}, ${mix(campo, acc, esc ? 0.07 : 0.05)})`;
      v['--hero-img'] = `linear-gradient(${ang}deg, ${acc}, ${seg})`;
      v['--btn-img'] = `linear-gradient(135deg, ${acc}, ${seg})`;
      v['--lat-img'] = `linear-gradient(180deg, ${mix(campo, acc, 0.08)}, ${mix(campo, seg, 0.1)})`;
      v['--hero-sup'] = `linear-gradient(${ang}deg, ${heroT[0]}, ${heroT[1]})`;
    } else if (est === 'contorno') {
      const linha = mix(txt, campo, 0.72);
      v['--sombra'] = `0 0 0 1.5px ${mix(txt, campo, 0.6)}, 4px 4px 0 ${mix(acc, campo, 0.55)}`;
      v['--r-l'] = '8px'; v['--r-xl'] = '8px'; v['--r-m'] = '4px'; v['--r-s'] = '4px';
      v['--hero-sup'] = 'none';
      v['--hero-img'] = `linear-gradient(115deg, ${acc} 0 64%, ${seg} 64% 100%)`;
      v['--btn-img'] = `linear-gradient(115deg, ${acc} 0 70%, ${seg} 70% 100%)`;
      v['--lat-img'] = `linear-gradient(180deg, ${mix(campo, acc, 0.06)}, ${mix(campo, acc, 0.06)}), repeating-linear-gradient(135deg, transparent 0 9px, ${linha} 9px 10px)`;
    } else if (est === 'vidro') {
      const a1 = esc ? 0.55 : 0.3, a2 = esc ? 0.42 : 0.24, a3 = esc ? 0.32 : 0.18;
      v['--bg-img'] = `radial-gradient(60% 45% at 8% 0%, ${rgba(acc, a1)}, transparent 70%), radial-gradient(50% 40% at 100% 18%, ${rgba(seg, a2)}, transparent 70%), radial-gradient(70% 55% at 45% 108%, ${rgba(acc, a3)}, transparent 70%)`;
      v['--card-bg'] = rgba(campo, esc ? 0.58 : 0.62);
      v['--blur'] = 'blur(16px) saturate(1.3)';
      v['--sombra'] = `0 0 0 1px ${esc ? 'rgba(255,255,255,.12)' : rgba(txt, 0.09)}, 0 22px 44px -26px ${esc ? 'rgba(0,0,0,.7)' : rgba(acc, 0.5)}`;
      v['--r-l'] = '24px'; v['--r-xl'] = '32px'; v['--r-m'] = '16px';
      v['--hero-cor'] = rgba(campo, esc ? 0.58 : 0.62);
      v['--hero-sup'] = `linear-gradient(135deg, ${rgba(acc, 0.22)}, ${rgba(seg, 0.16)})`;
      v['--hero-img'] = `linear-gradient(135deg, ${acc}, ${seg})`;
      v['--btn-img'] = `linear-gradient(135deg, ${acc}, ${seg})`;
      v['--lat-img'] = `linear-gradient(180deg, ${rgba(campo, 0.5)}, ${rgba(campo, 0.3)})`;
    } else if (est === 'neon') {
      v['--bg-img'] = `radial-gradient(85% 45% at 50% -8%, ${rgba(acc, 0.24)}, transparent 70%), radial-gradient(50% 35% at 100% 100%, ${rgba(seg, 0.14)}, transparent 70%)`;
      v['--card-img'] = `linear-gradient(180deg, ${mix(campo, acc, 0.08)}, ${campo} 70%)`;
      v['--sombra'] = `0 0 0 1px ${rgba(acc, 0.42)}, 0 0 24px -8px ${rgba(acc, 0.45)}`;
      v['--r-l'] = '8px'; v['--r-xl'] = '16px'; v['--r-m'] = '8px';
      v['--hero-sup'] = `linear-gradient(160deg, ${heroT[0]}, ${campo} 80%)`;
      v['--hero-img'] = `linear-gradient(135deg, ${acc}, ${mix(acc, '#000000', 0.32)})`;
      v['--btn-img'] = `linear-gradient(135deg, ${acc}, ${mix(acc, '#000000', 0.28)})`;
      v['--lat-img'] = `linear-gradient(180deg, ${mix(campo, acc, 0.1)}, ${campo})`;
    } else { // bolha
      v['--bg-img'] = `linear-gradient(165deg, ${mix(fundo, acc, 0.2)} 0%, ${mix(fundo, seg, 0.18)} 100%)`;
      v['--card-img'] = `linear-gradient(180deg, ${campo}, ${mix(campo, seg, 0.1)})`;
      v['--sombra'] = `0 0 0 1px ${mix(acc, campo, 0.78)}, 0 16px 30px -16px ${rgba(acc, 0.5)}`;
      v['--r-l'] = '32px'; v['--r-xl'] = '40px'; v['--r-m'] = '16px';
      v['--hero-sup'] = `linear-gradient(150deg, ${heroT[0]}, ${heroT[1]})`;
      v['--hero-img'] = `linear-gradient(150deg, ${acc}, ${seg})`;
      v['--btn-img'] = `linear-gradient(150deg, ${acc}, ${seg})`;
      v['--lat-img'] = `linear-gradient(180deg, ${mix(campo, acc, 0.14)}, ${mix(campo, seg, 0.14)})`;
    }
    // v0.69 · contraste: as cores salvas do tema não mudam; só as variáveis derivadas abaixo são escurecidas
    // (ou clareadas, nos escuros) até 4,5:1 contra as superfícies de cartão do estilo
    // v0.91 · 60/30/10: o Por dia fica numa superfície tonal (não mais na cor de destaque), com texto normal por cima
    const sup = superficies(est, esc, fundo, campo, txt, acc, seg).concat(heroT);
    // v0.97 · cor opaca que imita o cartão (para colunas fixas e rodapés grudados dentro dele, sem faixa branca)
    v['--card-solido'] = est === 'vidro' ? sup[0] : est === 'suave' ? mix(campo, acc, esc ? 0.035 : 0.025) : est === 'neon' ? mix(campo, acc, 0.03) : est === 'bolha' ? mix(campo, seg, 0.05) : campo;
    v['--sub'] = ajustar(col('suave', mix(txt, campo, 0.45)), txt, sup, MIN_TXT);
    // "bom" = verde semântico: papel positivo, se houver; a cor de receita só quando já é verde; senão um verde padrão
    const rec = col('receita', ''), hr = rec ? hsl(rec) : null, verde = hr && hr[0] >= 75 && hr[0] <= 185 && hr[1] >= 0.2;
    // cores com sentido (bom, ruim, aviso) andam na direção de um tom bem escuro (ou bem claro) do próprio matiz, para não acinzentar
    const semantica = (c) => { const [H, S] = hsl(c); return ajustar(c, fromHsl(H, Math.min(1, S), esc ? 0.9 : 0.14), sup, MIN_TXT); };
    v['--bom'] = semantica(col('positivo', verde ? rec : (esc ? '#4CB782' : '#2E7D5B')));
    v['--ruim'] = semantica(col('negativo', esc ? '#F07167' : '#B3261E'));
    v['--aviso'] = semantica(col('aviso', esc ? '#E0A64B' : '#B7791F'));
    // daltonismo: "bom" e "ruim" com a mesma luminosidade ficam iguais para quem não distingue verde de vermelho.
    // Se a diferença for menor que MIN_BR, o que já está mais longe do cartão vai mais longe e o outro chega mais perto
    // (sem passar de 4,5:1), em passos de 5%, até separar.
    separar(v, sup, esc);
    const sobre = (c) => melhor(['#ffffff', campo, txt, '#000000'], [c], MIN_TXT);
    v['--sobre-bom'] = sobre(v['--bom']); v['--sobre-ruim'] = sobre(v['--ruim']); v['--sobre-aviso'] = sobre(v['--aviso']);
    // texto do botão: confere as duas pontas do degradê; se nenhuma cor passa nas duas, a ponta fraca chega perto do destaque
    let fim = est === 'neon' ? mix(acc, '#000000', 0.28) : seg;
    const cands = [col('texto_botao', '#ffffff'), '#ffffff', txt, mix(txt, esc ? '#ffffff' : '#000000', 0.5), campo, '#000000'];
    let at = melhor(cands, [acc, fim], MIN_TXT);
    if (pior(at, [acc, fim]) < MIN_TXT) {
      at = melhor(cands, [acc], MIN_TXT);
      for (let p = 0.1; p <= 1.0001 && contraste(at, fim) < MIN_TXT; p += 0.1) fim = mix(est === 'neon' ? mix(acc, '#000000', 0.28) : seg, acc, p);
      ['--btn-img', '--hero-img'].forEach((k) => { if (v[k]) v[k] = v[k].split(est === 'neon' ? mix(acc, '#000000', k === '--btn-img' ? 0.28 : 0.32) : seg).join(fim); });
    }
    v['--acento-txt'] = at;
    return { estilo: est, grupo: g, vars: v, seg, fim, superficies: sup };
  }

  // cores sobre as quais fica o texto dos cartões, por estilo (o "vidro" é o cartão translúcido já misturado ao fundo)
  function superficies(est, esc, fundo, campo, txt, acc, seg) {
    const base = esc ? mix(fundo, '#000000', 0.12) : mix(fundo, txt, 0.07);
    if (est === 'vidro') {
      const a = esc ? 0.58 : 0.62, a1 = esc ? 0.55 : 0.3, a2 = esc ? 0.42 : 0.24;
      return [base, mix(base, acc, a1), mix(base, seg, a2)].map((b) => mix(b, campo, a)).concat([base]);
    }
    if (est === 'suave') return [campo, mix(campo, acc, esc ? 0.07 : 0.05), base];
    if (est === 'neon') return [campo, mix(campo, acc, 0.08), base];
    if (est === 'bolha') return [campo, mix(campo, seg, 0.1), base];
    return [campo, base];
  }

  // ordem por gradiente: neutros primeiro (do mais claro ao mais escuro), depois pelo matiz do destaque (rosa → laranja → verde → azul → roxo)
  function ordenar(nomes, temas) {
    const chave = (n) => { const t = temas[n] || {}, a = HEX.test(t.destaque || '') ? hsl(t.destaque) : [0, 0, 0.5]; return a[1] < 0.28 ? [0, -a[2]] : [1, (a[0] + 25) % 360]; };
    return nomes.slice().sort((x, y) => { const a = chave(x), b = chave(y); return a[0] - b[0] || a[1] - b[1] || (x < y ? -1 : 1); });
  }
  function porGrupo(temas) {
    const nomes = Object.keys(temas || {});
    return GRUPOS.map(([k, tit]) => ({ k, tit, nomes: ordenar(nomes.filter((n) => grupo(temas[n]) === k), temas) })).filter((x) => x.nomes.length);
  }

  const api = { derivar, grupo, estiloDe, ordenar, porGrupo, contraste, CHAVES, ESTILOS, GRUPOS, MIN_TXT, MIN_BR };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Temas = api;
})(typeof window !== 'undefined' ? window : globalThis);
