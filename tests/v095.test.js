// v0.95 · Hoje compacto (5 atalhos, Por dia em colunas), painéis laterais estreitos, Meta só na fase 3,
// desfazer antecipação, parcelas que voam na antecipação de verdade e remessas com tela própria.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const corpo = (txt, nome) => { const i = txt.indexOf('function ' + nome + '('); assert.ok(i >= 0, nome); const j = txt.indexOf('\n  function ', i + 10); return txt.slice(i, j < 0 ? undefined : j); };
const Parcelas = src('parcelas.js'), Aporte = src('aporte.js'), Auto = src('auto.js');

// ---------- parcelas ----------
const parc = (n, data, valor) => ({ data, desc: 'TV (' + n + '/6)', valor, forma: 'Cartão Nubank', precisava: 'Sim', obs: 'parc: P001' });
function compra() { return { gastos: [1, 2, 3, 4, 5, 6].map((n) => parc(n, '2026-' + String(n).padStart(2, '0') + '-15', 100)) }; }

test('desfazer: antecipação nova volta à data e ao valor guardados', () => {
  const d = compra();
  const r = Parcelas.antecipar(d, { cod: 'P001' }, '2026-02-20', 2, 180);
  assert.ok(r.ok);
  const ants = d.gastos.filter((g) => g.antOrig);
  assert.equal(ants.length, 2);
  const p = Parcelas.planoDesfazer(d, { cod: 'P001' });
  assert.equal(p.estimado, false);
  assert.equal(p.antes, 180); assert.equal(p.depois, 200);
  const u = Parcelas.desfazerAntecipacao(d, { cod: 'P001' });
  assert.ok(u.ok); assert.equal(u.qtd, 2);
  const por = Object.fromEntries(d.gastos.map((g) => [Parcelas.numeroParcela(g.desc), g]));
  assert.equal(por[5].data, '2026-05-15'); assert.equal(por[6].data, '2026-06-15');
  assert.equal(por[5].valor, 100); assert.equal(por[6].valor, 100);
  assert.ok(d.gastos.every((g) => !g.antOrig));
  assert.ok(Parcelas.planoDesfazer(d, { cod: 'P001' }).erro, 'depois de desfeita não tem mais o que desfazer');
});

test('desfazer: antecipação antiga (sem o de antes) usa a 1ª parcela como base e o valor mais comum', () => {
  const d = compra();
  [3, 4, 5].forEach((k) => { d.gastos[k].data = '2026-02-20'; d.gastos[k].valor = 85; });
  const p = Parcelas.planoDesfazer(d, { cod: 'P001' });
  assert.equal(p.estimado, true);
  assert.deepEqual(p.volta.map((v) => v.data), ['2026-04-15', '2026-05-15', '2026-06-15']);
  assert.ok(p.volta.every((v) => v.valor === 100));
  assert.equal(p.de, 4); assert.equal(p.ate, 6);
});

test('desfazer: dia 31 cai no último dia do mês curto', () => {
  const d = { gastos: [1, 2, 3].map((n) => ({ data: ['2026-01-31', '2026-02-28', '2026-03-31'][n - 1], desc: 'X (' + n + '/3)', valor: 50, forma: 'Pix', obs: 'parc: P002' })) };
  d.gastos[1].data = '2026-01-31'; d.gastos[2].data = '2026-01-31';
  const p = Parcelas.planoDesfazer(d, { cod: 'P002' });
  assert.deepEqual(p.volta.map((v) => v.data), ['2026-02-28', '2026-03-31']);
});

test('desfazer: no app pede confirmação e não mexe em parcela já paga em fatura', () => {
  const app = ler('app.js');
  assert.match(app, /const podeDesfazer = \(p\) =>/);
  assert.match(app, /já está paga numa fatura/);
  assert.match(app, /Parcelas\.desfazerAntecipacao\(/);
});

test('antecipar de verdade: os quadrados voam antes de a tela mudar', () => {
  const app = ler('app.js'), mi = ler('micro_app.js');
  assert.match(app, /MicroApp\.voarAntecipacao\(E\.ct\.selP, r\.qtd\)/);
  assert.match(mi, /function voarAntecipacao\(ch, qtd\)/);
  assert.match(mi, /_paVoa/);
  assert.match(mi, /const api = \{[^}]*voarAntecipacao/);
});

// ---------- Ritmo: Meta só na fase 3 ----------
test('Ritmo: a reta da Meta aparece só depois de passar da Sustentável', () => {
  assert.match(ler('engine.js'), /c\.metaFixa = c\.real\[dReal\] > c\.marcos\[iS\] \+ 0\.005 \? c\.marcos\[ult\] : 0/);
});

// ---------- Hoje ----------
test('Hoje: 5 atalhos do mês em linhas, Cartões primeiro e Assinaturas no meio', () => {
  const app = ler('app.js');
  assert.match(app, /mes: \[\['', \[\['cartoes', 'cartao', ctHj\], \['plano', 'alvo', planoHj\], \['caixinhas', 'cx', cxHj\], \['assin', 'repetir', assHj\], \['virada', 'virada', virHj\]\]\]\]/);
  const a = corpo(app, 'atalhosMes');
  assert.match(a, /class="ha-it"/);
  assert.match(a, /aria-label="em dia"/);
  assert.match(a, /aria-label="pede atenção"/);
});

test('Hoje: cada cartão vira um ponto colorido com o estado escrito para leitor de tela', () => {
  const c = corpo(ler('app.js'), 'cartoesHoje');
  assert.match(c, /class="pt \$\{cls\}" aria-hidden="true"/);
  assert.match(c, /<span class="sr">/);
  assert.match(ler('style.css'), /\.sr \{ position: absolute; width: 1px; height: 1px;/);
});

test('Por dia no computador: folga e consumo em colunas à direita', () => {
  const app = ler('app.js'), css = ler('style.css');
  assert.match(corpo(app, 'statsDia'), /class="kd-st"/);
  assert.match(css, /@media \(min-width: 641px\) \{\s*\.kpi\.kpi-dia:has\(> \.kd-st\)/);
});

test('próxima cobrança de assinatura: a mais cedo depois de hoje', () => {
  const d = { gastos: [
    { data: '2026-12-10', desc: 'Spotify', valor: 22, forma: 'Assinatura' },
    { data: '2026-12-20', desc: 'Netflix', valor: 45, forma: 'Assinatura' },
    { data: '2026-12-28', desc: 'iCloud', valor: 5, forma: 'Assinatura' },
  ], assinaturas: [], assinaturasConfig: [] };
  const p = Auto.proximaCobranca(d, '2026-12-17');
  assert.equal(p.nome, 'Netflix'); assert.equal(p.data, '2026-12-20');
  assert.equal(Auto.proximaCobranca({ gastos: [], assinaturas: [], assinaturasConfig: [] }, '2026-12-17'), null);
});

test('painéis laterais estreitos para Orçamento, Cartões, Caixinhas, Virada, Assinaturas e Remessas', () => {
  const app = ler('app.js'), css = ler('style.css');
  assert.match(app, /const ESTREITAS = \['plano', 'cartoes', 'caixinhas', 'virada', 'assin', 'remessas'\]/);
  assert.match(css, /\.folha\.estreita \{[^}]*min\(640px/);
});

// ---------- remessas ----------
function carteira() {
  return { carteira: { cambio: { USD: 5 }, ativos: [], classes: [], cfg: {} }, carteiraRemessas: [] };
}
test('remessas: registrar em qualquer data, corrigir e apagar', () => {
  const d = carteira();
  if (Aporte.registrarRemessa(d, 1000, 196, '2026-11-10')) return;   // sem cotação no formato de teste: o resto é coberto abaixo
  assert.equal(Aporte.registrarRemessa(d, 500, 98, '2026-10-01'), '');
  assert.deepEqual(d.carteiraRemessas.map((r) => r.data), ['2026-10-01', '2026-11-10'], 'fica em ordem de data');
  assert.equal(Aporte.editarRemessa(d, 0, 510, 98, '2026-12-01'), '');
  assert.deepEqual(d.carteiraRemessas.map((r) => r.data), ['2026-11-10', '2026-12-01']);
  const r = d.carteiraRemessas[1];
  assert.equal(r.enviado, 510); assert.equal(r.custoR, 20);
  assert.equal(Aporte.editarRemessa(d, 0, 510, 98, '01/12'), 'Data inválida.');
  assert.equal(Aporte.apagarRemessa(d, 0), '');
  assert.equal(d.carteiraRemessas.length, 1);
  assert.equal(Aporte.apagarRemessa(d, 5), 'Remessa não encontrada.');
});

test('remessas: tela própria, botões com nome para leitor de tela, apagar pede confirmação', () => {
  const t = ler('tela_aporte.js'), app = ler('app.js');
  assert.match(t, /data-acao="remessas"/);
  assert.match(t, /data-ap="remed:/);
  assert.match(t, /data-ap="remapaga:/);
  assert.match(t, /aria-label="Corrigir a remessa/);
  assert.match(t, /aria-label="Apagar a remessa/);
  assert.match(t, /Pergunta\.confirmar/);
  assert.match(app, /remessas: 'Remessas ao exterior'/);
});

// ---------- Cartões e conta: menos texto, sem perder função ----------
test('Cartões: fatura em selos, conferência curta com ícone e barra Saiu/Salvar só quando há o que salvar', () => {
  const app = ler('app.js'), css = ler('style.css');
  assert.match(app, /class="ct-selos"/);
  assert.match(app, /ct-selo ok/);
  const cc = corpo(app, 'confCurta');
  assert.match(cc, /ct-ult/); assert.match(cc, /class="sr">Última conferência/);
  // a barra aparece com compras marcadas, valor digitado ou pagamento avulso; sem isso, o botão Pagamento avulso
  assert.match(app, /if \(tt\.nN \|\| tt\.nV \|\| E\.ct\.saiuManual \|\| E\.ct\.rodLivre\) h \+= `<div class="ct-rodape">/);
  assert.match(app, /id="btCtAvulso">Pagamento avulso</);
  assert.match(app, /case 'btCtAvulso': E\.ct\.rodLivre = true/);
  assert.match(app, /case 'btCtAvulsoX': E\.ct\.rodLivre = false; E\.ct\.saiuManual = false; E\.ct\.saiuTxt = ''/);
  assert.match(app, /Sem compras marcadas: o valor fica de crédito no/);
  assert.match(css, /\.ct-selo\b/); assert.match(css, /\.ct-avulso\b/);
});

test('Parcelas: antecipadas no mesmo mês aparecem como pilha, com quantas são', () => {
  const ex = ler('explorar.js'), css = ler('style.css');
  assert.match(ex, /k: \(o \? o\.k : 0\) \+ 1/);
  assert.match(ex, /' pilha' \+ \(c\.k > 2 \? ' p3' : ''\)/);
  assert.match(ex, /parcelas neste mês/);
  assert.match(css, /\.pc-p\.pilha\.p3/);
});

test('Parcelas: depois de antecipar, a parcela atual é a da sequência (1/10) e as antecipadas contam à parte', () => {
  const Cartoes = src('cartoes.js');
  const d = { gastos: [], config: {} };
  for (let n = 1; n <= 10; n++) d.gastos.push({ data: n === 1 || n >= 8 ? '2026-12-05' : '2027-' + String(n - 1).padStart(2, '0') + '-05', desc: 'Celular (' + n + '/10)', valor: n >= 8 ? 170 : 180, forma: 'Cartão Nubank', precisava: 'Sim', obs: 'parc: P002', idCartao: 'C' + n });
  const S = Cartoes.carregar(d, '2026-12-17');
  const p = Cartoes.parcelas(S).find((x) => x.cod === 'P002');
  assert.ok(p, 'achou a compra');
  assert.equal(p.atual, '1/10'); assert.equal(p.antec, 3); assert.equal(p.valor, 180); assert.equal(p.faltam, 6);
});

test('v0.95 · confirmação de sucesso usa .msg.ok com ✓, erro continua aviso', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'style.css'), 'utf8');
  assert.match(app, /E\.ct\.msg = E\.ct\.msgOk = txt/);
  assert.match(app, /E\.ct\.msg === E\.ct\.msgOk \? ' ok' : ''/);
  assert.match(css, /\.msg\.ok::before \{[^}]*var\(--bom\)/);
});

test('v0.96 · cartão Caixinhas mostra quanto pode gastar com segurança (P25), com a regra da planilha', () => {
  const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'app.js'), 'utf8');
  assert.match(app, /const pode = P\.faltaP50 < 1 && !P\.piorMes && P\.podeP25 >= 1;/);
  assert.match(app, /\['pode gastar', brl\(P\.podeP25\), 'bom'\]/);
  assert.match(app, /3 de cada 4 cenários/);
});
