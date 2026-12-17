// v0.69 · design: contraste derivado do tema, paleta única de categorias, marcas de eixo e tamanhos mínimos.
// Só dados sintéticos: os temas abaixo são gerados por fórmula (não são as cores de ninguém).
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const Temas = src('temas.js');
const C = Temas.contraste;

// ---------- lista de temas sintética: 10 claros, 10 pastéis, 10 escuros, nos 5 estilos ----------
function hsl2hex(H, S, L) {
  const c = (1 - Math.abs(2 * L - 1)) * S, x = c * (1 - Math.abs(((H / 60) % 2) - 1)), m = L - c / 2;
  const [r, g, b] = H < 60 ? [c, x, 0] : H < 120 ? [x, c, 0] : H < 180 ? [0, c, x] : H < 240 ? [0, x, c] : H < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
}
const NOMES = Object.keys({ Oliva: 1, 'Ardósia': 1, Areia: 1, Terracota: 1, Menta: 1, 'Pêssego': 1, Sakura: 1, Oceano: 1, 'Céu': 1, Jade: 1,
  Brasa: 1, Grafite: 1, 'Meia-noite': 1, 'Nórdico': 1, Malva: 1, Lavanda: 1, Ametista: 1, Aurora: 1, Floresta: 1, Vinho: 1,
  'Algodão-doce': 1, 'Lilás': 1, 'Hortênsia': 1, Brisa: 1, Pistache: 1, Baunilha: 1, Damasco: 1, Sorbet: 1, Macaron: 1, Nuvem: 1 });
function temaSintetico(i) {
  const H = (i * 37) % 360, grupo = i < 10 ? 'claro' : i < 20 ? 'escuro' : 'pastel';
  if (grupo === 'escuro') return { modo: 'escuro', fundo: hsl2hex(H, 0.15, 0.08), campo: hsl2hex(H, 0.14, 0.13), texto: hsl2hex(H, 0.1, 0.92), suave: hsl2hex(H, 0.06, 0.52),
    destaque: hsl2hex(H, 0.7, 0.62), texto_botao: hsl2hex(H, 0.3, 0.07), receita: hsl2hex((H + 90) % 360, 0.5, 0.65), negativo: hsl2hex(2, 0.75, 0.62) };
  if (grupo === 'pastel') return { modo: 'pastel', fundo: hsl2hex(H, 0.5, 0.93), campo: hsl2hex(H, 0.6, 0.985), texto: hsl2hex(H, 0.25, 0.22), suave: hsl2hex(H, 0.1, 0.56),
    destaque: hsl2hex(H, 0.65, 0.74), texto_botao: '#FFFFFF', receita: hsl2hex((H + 140) % 360, 0.7, 0.72), negativo: hsl2hex(350, 0.6, 0.6) };
  return { modo: 'claro', fundo: hsl2hex(H, 0.2, 0.94), campo: '#FFFFFF', texto: hsl2hex(H, 0.3, 0.12), suave: hsl2hex(H, 0.08, 0.52),
    destaque: hsl2hex(H, 0.55, 0.5 + (i % 3) * 0.08), texto_botao: '#FFFFFF', receita: hsl2hex((H + 60) % 360, 0.55, 0.6), negativo: hsl2hex(4, 0.7, 0.42) };
}
const TEMAS = {}; NOMES.forEach((n, i) => { TEMAS[n] = temaSintetico(i); });
// casos de borda: sem os papéis opcionais, cor de "positivo" própria
TEMAS['Sem suave'] = { fundo: '#F4F0E8', campo: '#FFFDF8', texto: '#2A2520', destaque: '#E8B04A' };
TEMAS['Com positivo'] = { ...temaSintetico(3), positivo: '#7FD18A' };
TEMAS['Escuro sem modo'] = { fundo: '#101418', campo: '#181D23', texto: '#E8ECEF', suave: '#5D6670', destaque: '#3D6FA0', receita: '#3A8F5E' };
const hexes = (s) => (String(s).match(/#[0-9a-f]{6}/gi) || []);

test('lista sintética cobre os 3 grupos e os 5 estilos', () => {
  const g = new Set(), e = new Set();
  Object.keys(TEMAS).forEach((n) => { const d = Temas.derivar(n, TEMAS[n]); g.add(d.grupo); e.add(d.estilo); });
  assert.deepEqual([...g].sort(), ['claro', 'escuro', 'pastel']);
  assert.deepEqual([...e].sort(), ['bolha', 'contorno', 'neon', 'suave', 'vidro']);
});

for (const nome of Object.keys(TEMAS)) {
  test('contraste derivado do tema ' + nome, () => {
    const t = TEMAS[nome], antes = JSON.stringify(t);
    const d = Temas.derivar(nome, t), v = d.vars, S = d.superficies;
    assert.equal(JSON.stringify(t), antes, 'as cores salvas do tema não mudam');
    assert.ok(S.length >= 2);
    for (const k of ['--sub', '--bom', '--ruim', '--aviso']) {
      S.forEach((s) => assert.ok(C(v[k], s) >= 4.5, `${k} ${v[k]} sobre ${s}: ${C(v[k], s).toFixed(2)}`));
    }
    // texto do botão nas duas pontas do degradê (e na cor de destaque pura)
    const pontas = hexes(v['--btn-img']).concat([t.destaque]);
    assert.ok(pontas.length >= 2);
    pontas.forEach((p) => assert.ok(C(v['--acento-txt'], p) >= 4.5, `botão ${v['--acento-txt']} sobre ${p}: ${C(v['--acento-txt'], p).toFixed(2)}`));
    hexes(v['--hero-img']).forEach((p) => assert.ok(C(v['--acento-txt'], p) >= 4.5, `faixa ${p}`));
    for (const k of ['bom', 'ruim', 'aviso']) assert.ok(C(v['--sobre-' + k], v['--' + k]) >= 4.5, `texto sobre ${k}`);
    // tudo o que derivar() grava é limpo ao trocar de tema
    Object.keys(v).forEach((k) => assert.ok(Temas.CHAVES.includes(k), k + ' em CHAVES'));
  });
}

test('vidro: o cartão translúcido é medido já misturado ao fundo', () => {
  const t = { modo: 'claro', fundo: '#E8F0EC', campo: '#FFFFFF', texto: '#1A2420', suave: '#8A9A95', destaque: '#2F8A6A', texto_botao: '#FFFFFF', estilo: 'vidro' };
  const d = Temas.derivar('X', t);
  assert.equal(d.estilo, 'vidro');
  assert.ok(d.superficies.some((s) => s.toLowerCase() !== '#ffffff'), 'há superfície diferente do branco puro');
  d.superficies.forEach((s) => assert.ok(C(d.vars['--sub'], s) >= 4.5));
  assert.ok(C(t.suave, '#FFFFFF') < 4.5, 'o suave salvo falhava');
});

test('"bom" fica verde quando a cor de receita não é verde; usa a receita quando já é', () => {
  const hue = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), dd = mx - mn; if (!dd) return 0; let H = mx === r ? ((g - b) / dd) % 6 : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4; return (H * 60 + 360) % 360; };
  const base = { modo: 'claro', fundo: '#F0F1F3', campo: '#FFFFFF', texto: '#18212B', destaque: '#2F5D8A' };
  const laranja = Temas.derivar('A', { ...base, receita: '#E29E58' }).vars['--bom'];
  assert.ok(hue(laranja) > 100 && hue(laranja) < 180, 'laranja vira verde: ' + laranja);
  const verde = Temas.derivar('A', { ...base, receita: '#2E7D5B' }).vars['--bom'];
  assert.ok(Math.abs(hue(verde) - hue('#2E7D5B')) < 6, 'verde fica verde: ' + verde);
});

// ---------- bom × ruim também pela luminosidade (daltonismo) ----------
for (const nome of Object.keys(TEMAS)) {
  test('bom e ruim separados pela luminosidade no tema ' + nome, () => {
    const v = Temas.derivar(nome, TEMAS[nome]).vars;
    assert.ok(C(v['--bom'], v['--ruim']) >= Temas.MIN_BR - 1e-9, `${v['--bom']} × ${v['--ruim']}: ${C(v['--bom'], v['--ruim']).toFixed(2)}`);
  });
}

// ---------- paleta única de categorias ----------
const Graf = src('graf.js');
const P = Graf.Paleta;
// simulação de daltonismo (Machado et al. 2009, severidade 1) e distância de cor CIE76 em Lab
const lin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const MAT = { deut: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  prot: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]] };
function lab(h, m) {
  let c = [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255));
  if (m) c = m.map((r) => Math.min(1, Math.max(0, r[0] * c[0] + r[1] * c[1] + r[2] * c[2])));
  const [r, g, b] = c, f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
const dE = (a, b, m) => { const A = lab(a, m), B = lab(b, m); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
const VISOES = [['normal', null], ['deuteranopia', MAT.deut], ['protanopia', MAT.prot]];

for (const g of ['claro', 'pastel', 'escuro']) {
  test('Paleta.categorias: contraste e distância no grupo ' + g, () => {
    const p = P.categorias(g);
    assert.equal(p.length, 10);
    // contra os cartões sintéticos do grupo (3:1 para gráfico) e texto por cima (4,5:1)
    const cards = Object.keys(TEMAS).map((n) => Temas.derivar(n, TEMAS[n])).filter((d) => (g === 'escuro') === (d.grupo === 'escuro')).map((d) => d.superficies[0]);
    p.forEach((c) => {
      cards.forEach((s) => assert.ok(C(c, s) >= 3, `${c} sobre ${s}: ${C(c, s).toFixed(2)}`));
      assert.ok(C(c, P.sobre(c)) >= 4.5, `texto sobre ${c}`);
    });
    for (const [vis, m] of VISOES) {
      // as 6 primeiras distintas entre si; vizinhas (inclusive a 10ª com a 1ª) distintas em toda a lista
      for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) assert.ok(dE(p[i], p[j], m) >= 12, `${vis} ${p[i]}/${p[j]}: ${dE(p[i], p[j], m).toFixed(1)}`);
      for (let i = 0; i < 10; i++) assert.ok(dE(p[i], p[(i + 1) % 10], m) >= 14, `${vis} vizinhas ${p[i]}/${p[(i + 1) % 10]}`);
    }
  });
}

test('Paleta: grupo por nome, por objeto de tema e cor(i) circular', () => {
  assert.deepEqual(P.categorias('pastel'), P.categorias('claro'));
  assert.notDeepEqual(P.categorias('escuro'), P.categorias('claro'));
  assert.deepEqual(P.categorias(TEMAS.Brasa), P.categorias('escuro'));
  assert.deepEqual(P.categorias({ fundo: '#101418' }), P.categorias('escuro'));
  assert.equal(P.cor(10, 'claro'), P.cor(0, 'claro'));
  assert.equal(P.cor(-1, 'claro'), P.cor(9, 'claro'));
  const p = P.categorias('claro'); p[0] = '#000000'; assert.notEqual(P.cor(0, 'claro'), '#000000', 'devolve cópia');
});

test('CSS: --cat0..9 iguais à paleta de graf.js, nos claros e nos escuros', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'style.css'), 'utf8');
  const bloco = (sel) => { const i = css.indexOf(sel + ' {'); assert.ok(i >= 0, sel); return css.slice(i, css.indexOf('}', i)); };
  const raiz = bloco(':root'), esc = bloco('html[data-grupo=escuro]');
  P.categorias('claro').forEach((c, i) => assert.ok(new RegExp(`--cat${i}: ${c};`, 'i').test(raiz), `--cat${i} ${c}`));
  P.categorias('escuro').forEach((c, i) => assert.ok(new RegExp(`--cat${i}: ${c};`, 'i').test(esc), `escuro --cat${i} ${c}`));
  const sc = (b) => b.match(/--sobre-cat: (#[0-9a-f]{6})/i)[1];
  P.categorias('claro').forEach((c) => assert.ok(C(c, sc(raiz)) >= 4.5));
  P.categorias('escuro').forEach((c) => assert.ok(C(c, sc(esc)) >= 4.5));
});

test('nenhuma tela guarda paleta de categorias própria', () => {
  const dir = path.join(__dirname, '..', 'src');
  fs.readdirSync(dir).filter((f) => f.endsWith('.js') && f !== 'graf.js' && f !== 'icones.js' && f !== 'temas.js').forEach((f) => {
    const s = fs.readFileSync(path.join(dir, f), 'utf8');
    const listas = s.match(/\[\s*'#[0-9a-f]{6}'\s*,\s*'#[0-9a-f]{6}'\s*,\s*'#[0-9a-f]{6}'/gi) || [];
    assert.equal(listas.length, 0, f + ' tem lista de cores fixa');
  });
});

test('CSS: sem branco fixo por cima das cores do tema', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'style.css'), 'utf8');
  const regras = css.split('}').map((r) => r.trim());
  const ruins = regras.filter((r) => /background(-color)?:\s*var\(--(acento|bom|ruim|aviso|c|tp)\b/.test(r) && /(^|[;{\s])color:\s*#fff\b/i.test(r));
  assert.deepEqual(ruins, []);
  assert.ok(!/color-scheme: dark"\]/.test(css), 'escuro por data-grupo, não pelo texto do style');
});

test('Extrato e Acertos usam a paleta (e o texto por cima vem de Paleta.sobre)', () => {
  const ex = fs.readFileSync(path.join(__dirname, '..', 'src', 'tela_extrato.js'), 'utf8');
  assert.match(ex, /--tp-txt:\$\{x\.sobre\}/);
  const ac = fs.readFileSync(path.join(__dirname, '..', 'src', 'tela_acertos.js'), 'utf8');
  assert.match(ac, /Pal_\(\)\.sobre/);
});

// ---------- achados da tela real ----------
test('Ritmo: rótulos do eixo em "mil" nunca se repetem (passo de 200 virava "1k" duas vezes)', () => {
  for (const passo of [100, 200, 250, 500, 1000, 2000, 5000]) {
    const rot = []; for (let v = passo; v <= passo * 12; v += passo) rot.push(Graf.rotuloK(v, passo));
    assert.equal(new Set(rot).size, rot.length, passo + ': ' + rot.join(' '));
  }
  assert.equal(Graf.rotuloK(1200, 200), '1,2k');
  assert.equal(Graf.rotuloK(1000, 200), '1k');
  assert.equal(Graf.rotuloK(800, 200), '800');
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');
  assert.match(app, /Graf\.rotuloK\(v, passo\)/);
});

test('Consumo: o cartão saiu do Hoje (v0.89) e não volta o rótulo antigo', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');
  assert.ok(!/chance de passar da meta/.test(app));
  assert.ok(!/'chance de estourar'/.test(app));
});

test('Previsão: eixo de "como a previsão foi mudando" segue os dados e mostra a meta', () => {
  const TP = src('tela_previsao.js');
  const e = TP.eixoFolgado(3100, 3900);
  assert.ok(e.min > 0 && e.min <= 3100 && e.max >= 3900, JSON.stringify(e));
  assert.ok((e.max - e.min) / e.passo >= 3 && (e.max - e.min) / e.passo <= 8, 'de 3 a 8 marcas');
  assert.ok(Math.abs(e.min / e.passo - Math.round(e.min / e.passo)) < 1e-9);
  const z = TP.eixoFolgado(20, 900); assert.equal(z.min, 0, 'perto do zero começa no zero');
  const prev = fs.readFileSync(path.join(__dirname, '..', 'src', 'tela_previsao.js'), 'utf8');
  // laranja/vermelho só condicionados a passar da meta
  assert.ok(!/stroke="var\(--aviso\)"/.test(prev) && !/fill="var\(--aviso\)"/.test(prev), 'aviso fixo no gráfico');
  assert.ok(!/stroke="var\(--ruim\)" stroke-width="2.6"/.test(prev), 'linha do gasto sempre vermelha');
});

test('barra "voltar" opaca e trilho do Plano do mês sem largura toda', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'style.css'), 'utf8');
  const r = css.match(/header\.topo\.com-voltar \{([^}]*)\}/);
  assert.ok(r, 'regra com-voltar');
  assert.match(r[1], /background-color: var\(--fundo\)/); assert.match(r[1], /backdrop-filter: none/); assert.match(r[1], /mask-image: none/);
  assert.match(css, /\.vr-pb \{[^}]*background: transparent/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8'), /topo\$\{raiz \|\| comAbas \? '' : ' com-voltar'\}/);
});

// ---------- tipografia ----------
function regrasCss() {
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'style.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [], pilha = []; let buf = '', i = 0;
  while (i < css.length) {
    const c = css[i];
    if (c === '{') {
      const cab = buf.trim(); buf = '';
      if (cab.startsWith('@')) pilha.push(cab);
      else { let d = 0, j = i + 1; for (; j < css.length; j++) { if (css[j] === '{') d++; else if (css[j] === '}') { if (d === 0) break; d--; } } out.push({ sel: cab, decl: css.slice(i + 1, j), media: pilha.slice() }); i = j + 1; continue; }
    } else if (c === '}') { pilha.pop(); buf = ''; } else buf += c;
    i++;
  }
  return out;
}
// números dentro de quadradinhos de tamanho fixo (calendários, mapas de calor, linha do tempo das parcelas, selos) e texto de SVG: piso de 11px
const DENSO = /(\.calor|\.cal7 \.dia|\.cal8 \.sem|\.mh-c|\.mh-md|\.mh-g > em|\.co-c|\.pc-p|\.pj-c|\.pj-t|nav\.abas \.nb|\.vr-ic em|\.sa-col|\.pf-col|\.pc-cab|\.as-dias em|\.ob-m small|\.lupa \.lp-tit|\.cs-n|\.cs-t em|\.pp-pc b|\.mh-m|\.cx-abc b|svg text|\.sh-ring text|\.fx-rl|\.info)(?![\w-])/;
test('escala tipográfica: tokens no :root e nada abaixo de 12px em HTML (11px em células densas e SVG)', () => {
  const R = regrasCss(), raiz = R.find((r) => r.sel === ':root').decl;
  for (const [k, v] of [['--fs-xs', '12px'], ['--fs-s', '13px'], ['--fs-m', '14.5px'], ['--fs-l', '17px'], ['--fs-xl', '22px']]) assert.match(raiz, new RegExp(k + ': ' + v.replace('.', '\\.')));
  const ruins = [];
  R.forEach((r) => {
    const re = /font(?:-size)?:[^;]*?(\d+(?:\.\d+)?)px/g; let m;
    while ((m = re.exec(r.decl))) {
      const v = +m[1]; if (v >= 12) continue;
      const denso = r.sel.split(',').every((p) => DENSO.test(p));
      if (!(denso && v >= 11)) ruins.push(r.sel + ' ' + v);
    }
  });
  assert.deepEqual(ruins, []);
});
test('SVG: nenhum font-size abaixo de 11 nos gráficos', () => {
  const dir = path.join(__dirname, '..', 'src');
  fs.readdirSync(dir).filter((f) => f.endsWith('.js')).forEach((f) => {
    const s = fs.readFileSync(path.join(dir, f), 'utf8');
    (s.match(/font-size="(\d+(?:\.\d+)?)"/g) || []).forEach((x) => assert.ok(+x.match(/[\d.]+/)[0] >= 11, f + ' ' + x));
    (s.match(/font-size: ?(\d+(?:\.\d+)?)px/g) || []).forEach((x) => assert.ok(+x.match(/[\d.]+/)[0] >= 11, f + ' ' + x));
  });
});
test('rótulos de eixo: passoRotulo afina as marcas em vez de encolher a letra', () => {
  assert.equal(Graf.passoRotulo(6, 600, 40), 1);
  assert.equal(Graf.passoRotulo(12, 280, 21), 2);
  assert.ok(Graf.passoRotulo(24, 280, 42) >= 4);
});
test('quebras: só 640, 999/1000 e 1400 (e as larguras do Hoje já redesenhado)', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'style.css'), 'utf8');
  const ok = new Set([640, 641, 999, 1000, 1400, 1300, 1650, 1800]);
  const ruins = [];
  for (const m of css.matchAll(/@media[^{]*/g)) for (const n of m[0].matchAll(/(?:min|max)-width:\s*(\d+)px/g)) if (!ok.has(+n[1])) ruins.push(m[0].trim());
  assert.deepEqual(ruins, []);
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');
  assert.match(app, /matchMedia\('\(max-width: 999px\)'\)/);
});
test('componentes: abas e filtro com uma regra só; raios por variável', () => {
  const R = regrasCss();
  const abas = R.find((r) => /\.ct-abas button\.ativo/.test(r.sel) && /\.duplo button\.ativo/.test(r.sel) && /\.qd-seg button\.ativo/.test(r.sel));
  assert.ok(abas && /background: var\(--card\)/.test(abas.decl));
  const fil = R.find((r) => /\.seg-dir button\.ativo/.test(r.sel) && /\.filtros button\.ativo/.test(r.sel) && /\.pp-meses button\.sel/.test(r.sel));
  assert.ok(fil && /background: var\(--txt\)/.test(fil.decl));
  // nenhum raio fixo entre 8 e 22px: usam --r-s/--r-m/--r-l, que cada estilo de tema muda
  const ruins = [];
  R.forEach((r) => { for (const m of r.decl.matchAll(/border-radius:\s*([^;]+)/g)) for (const n of m[1].matchAll(/(\d+)px/g)) if (+n[1] >= 8 && +n[1] <= 22) ruins.push(r.sel + ' ' + m[1]); });
  assert.deepEqual(ruins, []);
});
test('toque: alvos de 40px no celular e gráficos do Hoje numa linha que rola', () => {
  const R = regrasCss();
  const cel = R.filter((r) => r.media.some((m) => /max-width:\s*640px/.test(m)));
  for (const s of ['.btn.peq', '.duplo button', '.seg-dir button', '.filtros button', '.pilula', '.ex-vis button', '.ct-abas button', '.qd-seg button', '.pp-meses button', '.cv-seg button', '.ds-chips button', '.ex-ch'])
    assert.ok(cel.some((r) => r.sel.split(',').map((x) => x.trim()).includes(s) && /min-height: 40px/.test(r.decl)), s);
  assert.ok(cel.some((r) => r.sel === '.seletor button::before' && /inset: -4px/.test(r.decl)), 'setas do mês');   // 32 + 2×4
  assert.ok(cel.some((r) => r.sel === '.info::before' && /inset: -12px/.test(r.decl)), '(i)');                   // 17 + 2×12
  const g = cel.find((r) => r.sel === '.seg-dir.seg-graf');
  assert.ok(g && /flex-wrap: nowrap/.test(g.decl) && /overflow-x: auto/.test(g.decl));
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');
  assert.equal((app.match(/const GRAF = \[[\s\S]*?\];/) || [''])[0].match(/\['/g).length, 8, 'os 8 gráficos do Hoje (v0.89)');
});
test('dicas que só informam usam data-tip (aparecem também no toque)', () => {
  const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
  assert.match(ler('app.js'), /<td data-tip="Vem do painel Cartões e conta">/);
  assert.match(ler('app.js'), /<td data-tip="\$\{esc\(esc\(p\.cxLista/);   // nome de caixinha escapado duas vezes: a dica usa innerHTML
  assert.doesNotMatch(ler('tela_caixinhas.js'), /<title>/);
  assert.doesNotMatch(ler('tela_plano.js'), /<i style="flex[^>]*title=/);
});
test('"bom" e "ok" usam o verde derivado (--bom, que passa de 4,5:1), não o destaque do tema', () => {
  const R = regrasCss();
  assert.ok(R.some((r) => r.sel === '.bom' && /color: var\(--bom\)/.test(r.decl)));
  assert.ok(R.some((r) => r.sel === '.ok' && /color: var\(--bom\)/.test(r.decl)));
  const vr = R.filter((r) => r.sel === '.vr-anel b').map((r) => r.decl).join(';');
  assert.doesNotMatch(vr, /!important/);
});
