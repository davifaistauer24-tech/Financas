// Fluxos (itens 20–42 da revisão de design): fatura do mês num toque, cartões vindos da configuração,
// renda com tipo, links da Virada, nomes novos e diálogos do app. Dados sintéticos.
// Rodar: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const Cartoes = src('cartoes.js');

// ---------- item 32: marcar a fatura do mês inteira ----------
function estadoCartao() {
  const dados = {
    gastos: [
      { data: '2026-11-20', desc: 'Mercado', valor: 100, forma: 'Cartão Azul', idCartao: 'C000001' },
      { data: '2026-11-25', desc: 'Farmácia', valor: 50.5, forma: 'Cartão Azul', idCartao: 'C000002' },
      { data: '2026-12-02', desc: 'Padaria', valor: 20, forma: 'Cartão Azul', idCartao: 'C000003' },
      { data: '2026-12-03', desc: 'Livro', valor: 80, forma: 'Cartão Azul', idCartao: 'C000004' },
      { data: '2026-12-04', desc: 'Estorno', valor: -10, forma: 'Cartão Azul', idCartao: 'C000005' },
      { data: '2026-12-05', desc: 'Cinema', valor: 30, forma: 'Cartão Verde', idCartao: 'C000006' },
    ],
    cartoesCfg: { cartoes: ['Azul', 'Verde'], debito: [] },
    cartoes: { pagamentos: [{ cod: 'P1', data: '2026-11-30', cartao: 'Azul', valor: 100 }], alocacoes: [{ pg: 'P1', id: 'C000001', valor: 100, snap: 100 }], conferencias: [] },
  };
  const S = Cartoes.carregar(dados, '2026-12-14');
  const L = Cartoes.listaCartao(S, 'Azul', { tudo: true });
  return { dados, S, L };
}

test('fatura do mês: conta só as compras em aberto do mês, com estorno', () => {
  const { L } = estadoCartao();
  const nov = Cartoes.abertosDoMes(L.itens, '2026-11', L.sel);
  assert.deepEqual(nov.ids, ['C000002']);
  assert.equal(nov.total, 50.5);
  const dez = Cartoes.abertosDoMes(L.itens, '2026-12', L.sel);
  assert.equal(dez.n, 3);
  assert.equal(dez.total, 90);
  assert.equal(dez.todas, false);
});

test('fatura do mês: um toque marca todas, o segundo desmarca, e o rodapé soma igual a marcar uma por uma', () => {
  const { S, L } = estadoCartao();
  const sel1 = Cartoes.marcarMes(L.itens, '2026-12', L.sel);
  assert.equal(Cartoes.abertosDoMes(L.itens, '2026-12', sel1).todas, true);
  assert.equal(sel1.C000002, false, 'outro mês não muda');
  assert.equal(sel1.C000001, true, 'a já paga continua marcada');
  const um = Object.assign({}, L.sel, { C000003: true, C000004: true, C000005: true });
  assert.deepEqual(Cartoes.totais(S, 'Azul', L.itens, sel1), Cartoes.totais(S, 'Azul', L.itens, um));
  assert.equal(Cartoes.totais(S, 'Azul', L.itens, sel1).novos, 90);
  const sel2 = Cartoes.marcarMes(L.itens, '2026-12', sel1);
  assert.equal(sel2.C000003, false);
  assert.equal(sel2.C000001, true);
  assert.notEqual(sel1, L.sel, 'não altera a seleção original');
});

test('fatura do mês: salvar depois de marcar tudo paga as compras e o desfazer devolve', () => {
  const { dados, S, L } = estadoCartao();
  const sel = Cartoes.marcarMes(L.itens, '2026-12', L.sel);
  const r = Cartoes.salvar(S, 'Azul', L.itens, sel, 90);
  assert.equal(r.ok, true);
  const S2 = Cartoes.carregar(dados, '2026-12-14');
  ['C000003', 'C000004', 'C000005'].forEach((id) => assert.ok(Cartoes.quitada(S2.compras[S2.idx[id]]), id));
  const cod = dados.cartoes.pagamentos[dados.cartoes.pagamentos.length - 1].cod;
  Cartoes.desfazerPagamento(S2, cod);
  const S3 = Cartoes.carregar(dados, '2026-12-14');
  assert.equal(Cartoes.quitada(S3.compras[S3.idx.C000004]), false);
});
