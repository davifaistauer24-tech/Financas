// v0.66 · Nada pode ficar mais largo que a tela (Davi: "cortou uma parte da direita, scroll fora da página").
// Sem um navegador de verdade aqui, o teste confere no CSS as causas que empurram uma tela ou um diálogo para fora:
//  1. coluna "1fr" solta num grid: o mínimo dela é o conteúdo mais largo (um select comprido, um número grande)
//     e a coluna cresce além do espaço. Tem que ser minmax(0, 1fr);
//  2. minmax(300px, 1fr) e parecidos: num celular de 360 px, 300 px + margens já passa. Tem que ser min(300px, 100%);
//  3. colunas fixas (px) somando mais que um celular, ou width/min-width fixos grandes, fora de uma rolagem própria;
//  4. campos (input, select, textarea) sem teto de largura, e rótulos de formulário sem min-width: 0.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'src');
const css = fs.readFileSync(path.join(SRC, 'style.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const CELULAR = 320;                         // largura útil de um celular pequeno (360 px menos as margens)

// regras do CSS com as @media em volta
function regras(txt) {
  const out = [], pilha = []; let buf = '', i = 0;
  while (i < txt.length) {
    const c = txt[i];
    if (c === '{') {
      const cab = buf.trim(); buf = '';
      if (cab.startsWith('@')) pilha.push(cab);
      else {
        let d = 0, j = i + 1;
        for (; j < txt.length; j++) { if (txt[j] === '{') d++; else if (txt[j] === '}') { if (d === 0) break; d--; } }
        out.push({ sel: cab, decl: txt.slice(i + 1, j), media: pilha.slice() }); i = j + 1; continue;
      }
    } else if (c === '}') { pilha.pop(); buf = ''; } else buf += c;
    i++;
  }
  return out;
}
const R = regras(css);
const decls = (r) => r.decl.split(';').map((d) => { const k = d.indexOf(':'); return k < 0 ? null : [d.slice(0, k).trim(), d.slice(k + 1).trim()]; }).filter(Boolean);
const soComputador = (r) => r.media.some((m) => { const x = m.match(/min-width:\s*(\d+)px/); return x && +x[1] >= 641; });
const semMinmax = (v) => v.replace(/minmax\((?:[^()]|\([^()]*\))*\)/g, 'M');
// rolagens próprias (overflow-x: auto): o que está dentro pode ser largo de propósito
const ROLAGEM = { '.pc-grade': '.pc-rol', '.pj-g': '.pj-rol' };
// trocadas por colunas de celular numa @media (max-width: 700px)
const TROCA_NO_CELULAR = ['.pq-l', '.pq-tot'];

test('grid: nenhuma coluna "fr" solta (tem que ser minmax(0, …fr))', () => {
  const ruins = [];
  for (const r of R) for (const [p, v] of decls(r)) if (p === 'grid-template-columns' && /\d*\.?\d+fr/.test(semMinmax(v))) ruins.push(r.sel + ' → ' + v);
  for (const f of fs.readdirSync(SRC).filter((x) => x.endsWith('.js'))) {
    const t = fs.readFileSync(path.join(SRC, f), 'utf8');
    for (const m of t.matchAll(/grid-template-columns:\s*([^;"'`]+)/g)) if (/\d*\.?\d+fr/.test(semMinmax(m[1]))) ruins.push(f + ' → ' + m[1]);
  }
  assert.deepEqual(ruins, []);
});

test('grid: mínimo de coluna grande usa min(…, 100%)', () => {
  const ruins = [];
  for (const r of R) for (const [p, v] of decls(r)) {
    if (p !== 'grid-template-columns') continue;
    for (const m of v.matchAll(/minmax\(\s*(\d+)px/g)) if (+m[1] > CELULAR * 0.6) ruins.push(r.sel + ' → ' + v);
  }
  assert.deepEqual(ruins, []);
});

test('grid: colunas fixas cabem num celular (ou ficam dentro de uma rolagem)', () => {
  const ruins = [];
  for (const r of R) {
    if (soComputador(r)) continue;
    for (const [p, v] of decls(r)) {
      if (p !== 'grid-template-columns') continue;
      let px = 0; for (const m of v.replace(/min\([^()]*\)/g, '0').replace(/minmax\(\s*([^,()]+),[^()]*\)/g, '$1').matchAll(/(\d+)px/g)) px += +m[1];   // conta só o mínimo de cada coluna
      if (px <= CELULAR) continue;
      const sels = r.sel.split(',').map((s) => s.trim());
      if (sels.every((s) => ROLAGEM[s] || TROCA_NO_CELULAR.includes(s))) continue;
      ruins.push(r.sel + ' → ' + v + ' (' + px + ' px)');
    }
  }
  assert.deepEqual(ruins, []);
  // as trocadas têm mesmo a versão de celular
  for (const s of TROCA_NO_CELULAR) assert.ok(R.some((r) => r.media.some((m) => /max-width:\s*(6[4-9]\d|7\d\d)px/.test(m)) && r.sel.split(',').map((x) => x.trim()).includes(s) && /grid-template-columns/.test(r.decl)), s + ' sem colunas de celular');
});

test('larguras fixas grandes só dentro de rolagem própria', () => {
  const ruins = [];
  for (const r of R) {
    if (soComputador(r)) continue;
    for (const [p, v] of decls(r)) {
      if (!/^(width|min-width|flex-basis)$/.test(p)) continue;
      const m = v.match(/^(\d+)px/); if (!m || +m[1] <= CELULAR) continue;
      if (/max-width/.test(r.decl)) continue;
      if (ROLAGEM[r.sel]) continue;
      ruins.push(r.sel + ' → ' + p + ': ' + v);
    }
  }
  assert.deepEqual(ruins, []);
  for (const rol of Object.values(ROLAGEM)) assert.ok(R.some((r) => r.sel === rol && /overflow-x:\s*auto/.test(r.decl)), rol + ' tem que rolar de lado');
});

test('campos nunca passam da largura de quem os contém; formulário não estica', () => {
  const tem = (sel, re) => R.some((r) => !r.media.length && r.sel.replace(/\s+/g, ' ') === sel && re.test(r.decl));
  assert.ok(tem('input:not([type=checkbox]):not([type=radio]), select, textarea', /max-width:\s*100%/), 'falta o teto de largura dos campos');
  assert.ok(tem('.form > *, .form label, .form .lado > *', /min-width:\s*0/), 'falta min-width: 0 no formulário');
  assert.ok(tem('.form label', /grid-template-columns:\s*minmax\(0, 1fr\)/), 'rótulo do formulário sem coluna limitada');
  assert.ok(tem('.form input:not([type=checkbox]):not([type=radio]), .form select, .form textarea', /width:\s*100%/), 'campo do formulário sem width: 100%');
  assert.ok(R.some((r) => /^\* *$/.test(r.sel) && /box-sizing:\s*border-box/.test(r.decl)), 'falta box-sizing: border-box');
});
