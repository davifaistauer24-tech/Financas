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
