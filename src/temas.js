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
  const CHAVES = ['--bg-img', '--card-bg', '--card-img', '--blur', '--hero-img', '--btn-img', '--lat-img', '--sombra', '--r-l', '--r-xl', '--r-m'];

  // devolve { estilo, grupo, vars } a partir dos papéis de cor do tema
  function derivar(nome, t) {
    const g = grupo(t), est = estiloDe(nome, t), esc = g === 'escuro';
    const col = (k, d) => (HEX.test(t[k] || '') ? t[k] : d);
    const fundo = col('fundo', esc ? '#16181c' : '#f0f1f3'), campo = col('campo', esc ? '#20232a' : '#ffffff'), txt = col('texto', esc ? '#eee' : '#222'), acc = col('destaque', '#2F5D8A');
    const [h, s, l] = hsl(acc), seg = fromHsl((h + (esc ? 330 : 35)) % 360, s, l), ang = Math.round(120 + h / 360 * 100);
    const v = {};
    if (est === 'suave') {
      v['--bg-img'] = `linear-gradient(${ang}deg, ${fundo} 0%, ${mix(fundo, acc, esc ? 0.1 : 0.13)} 55%, ${mix(fundo, seg, esc ? 0.1 : 0.13)} 100%)`;
      v['--card-img'] = `linear-gradient(180deg, ${campo}, ${mix(campo, acc, esc ? 0.07 : 0.05)})`;
      v['--hero-img'] = `linear-gradient(${ang}deg, ${acc}, ${seg})`;
      v['--btn-img'] = `linear-gradient(135deg, ${acc}, ${seg})`;
      v['--lat-img'] = `linear-gradient(180deg, ${mix(campo, acc, 0.08)}, ${mix(campo, seg, 0.1)})`;
    } else if (est === 'contorno') {
      const linha = mix(txt, campo, 0.72);
      v['--sombra'] = `0 0 0 1.5px ${mix(txt, campo, 0.6)}, 4px 4px 0 ${mix(acc, campo, 0.55)}`;
      v['--r-l'] = '8px'; v['--r-xl'] = '12px'; v['--r-m'] = '6px';
      v['--hero-img'] = `linear-gradient(115deg, ${acc} 0 64%, ${seg} 64% 100%)`;
      v['--btn-img'] = `linear-gradient(115deg, ${acc} 0 70%, ${seg} 70% 100%)`;
      v['--lat-img'] = `linear-gradient(180deg, ${mix(campo, acc, 0.06)}, ${mix(campo, acc, 0.06)}), repeating-linear-gradient(135deg, transparent 0 9px, ${linha} 9px 10px)`;
    } else if (est === 'vidro') {
      const a1 = esc ? 0.55 : 0.3, a2 = esc ? 0.42 : 0.24, a3 = esc ? 0.32 : 0.18;
      v['--bg-img'] = `radial-gradient(60% 45% at 8% 0%, ${rgba(acc, a1)}, transparent 70%), radial-gradient(50% 40% at 100% 18%, ${rgba(seg, a2)}, transparent 70%), radial-gradient(70% 55% at 45% 108%, ${rgba(acc, a3)}, transparent 70%)`;
      v['--card-bg'] = rgba(campo, esc ? 0.58 : 0.62);
      v['--blur'] = 'blur(16px) saturate(1.3)';
      v['--sombra'] = `0 0 0 1px ${esc ? 'rgba(255,255,255,.12)' : rgba(txt, 0.09)}, 0 22px 44px -26px ${esc ? 'rgba(0,0,0,.7)' : rgba(acc, 0.5)}`;
      v['--r-l'] = '20px'; v['--r-xl'] = '28px'; v['--r-m'] = '14px';
      v['--hero-img'] = `linear-gradient(135deg, ${acc}, ${seg})`;
      v['--btn-img'] = `linear-gradient(135deg, ${acc}, ${seg})`;
      v['--lat-img'] = `linear-gradient(180deg, ${rgba(campo, 0.5)}, ${rgba(campo, 0.3)})`;
    } else if (est === 'neon') {
      v['--bg-img'] = `radial-gradient(85% 45% at 50% -8%, ${rgba(acc, 0.24)}, transparent 70%), radial-gradient(50% 35% at 100% 100%, ${rgba(seg, 0.14)}, transparent 70%)`;
      v['--card-img'] = `linear-gradient(180deg, ${mix(campo, acc, 0.08)}, ${campo} 70%)`;
      v['--sombra'] = `0 0 0 1px ${rgba(acc, 0.42)}, 0 0 24px -8px ${rgba(acc, 0.45)}`;
      v['--r-l'] = '12px'; v['--r-xl'] = '18px'; v['--r-m'] = '9px';
      v['--hero-img'] = `linear-gradient(135deg, ${acc}, ${mix(acc, '#000000', 0.32)})`;
      v['--btn-img'] = `linear-gradient(135deg, ${acc}, ${mix(acc, '#000000', 0.28)})`;
      v['--lat-img'] = `linear-gradient(180deg, ${mix(campo, acc, 0.1)}, ${campo})`;
    } else { // bolha
      v['--bg-img'] = `linear-gradient(165deg, ${mix(fundo, acc, 0.2)} 0%, ${mix(fundo, seg, 0.18)} 100%)`;
      v['--card-img'] = `linear-gradient(180deg, ${campo}, ${mix(campo, seg, 0.1)})`;
      v['--sombra'] = `0 0 0 1px ${mix(acc, campo, 0.78)}, 0 16px 30px -16px ${rgba(acc, 0.5)}`;
      v['--r-l'] = '26px'; v['--r-xl'] = '34px'; v['--r-m'] = '18px';
      v['--hero-img'] = `linear-gradient(150deg, ${acc}, ${seg})`;
      v['--btn-img'] = `linear-gradient(150deg, ${acc}, ${seg})`;
      v['--lat-img'] = `linear-gradient(180deg, ${mix(campo, acc, 0.14)}, ${mix(campo, seg, 0.14)})`;
    }
    return { estilo: est, grupo: g, vars: v, seg };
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

  const api = { derivar, grupo, estiloDe, ordenar, porGrupo, CHAVES, ESTILOS, GRUPOS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Temas = api;
})(typeof window !== 'undefined' ? window : globalThis);
