// Tela Planejados: mapa do ano, valor por mês, copiar ano. Sem design final.
(function (root) {
  'use strict';
  const PA = () => (typeof module !== 'undefined' && module.exports ? require('./planejados_ano.js') : root.PlanejadosAno);
  const Au = () => (typeof module !== 'undefined' && module.exports ? require('./auto.js') : root.Auto);
  const nf = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const st = { ano: 0, msg: '', edit: '', val: '', rej: '0', destino: 0, real: false };
  const ler = (s) => root.Motor.lerValor(s);
  function tela(C) {
    const E = C.E, esc = C.esc; if (!E.res) return '';
    if (!st.ano) { st.ano = +E.hoje.slice(0, 4); st.destino = st.ano + 1; }
    const M = PA().mapa(E.dados, st.ano);
    let h = `<div class="sl"><a href="#" class="so-mobile" data-ir="mais">‹ Mais</a><h1 class="sl-t">Planejados de ${st.ano}</h1><div class="filtros"><button class="${st.real ? '' : 'ativo'}" data-pa="ver:plan">Planejado</button><button class="${st.real ? 'ativo' : ''}" data-pa="ver:real" title="O que foi gasto de verdade em cada mês (aba Gastos, pela palavra do item)">Realizado</button> <button data-pa="ano:-1">‹</button><button data-pa="ano:1">›</button> <button data-pa="novo">+ Novo planejado</button></div>`;
    if (st.msg) h += `<div class="det">${esc(st.msg)}</div>`;
    if (st.real) {
      const its = PA().itensAtivos ? PA().itensAtivos(E.dados) : Au().lista(E.dados), R = Au().realizadoMeses(E.dados, its, st.ano + '-01', st.ano + '-12');
      const ms = Array.from({ length: 12 }, (_, k) => st.ano + '-' + String(k + 1).padStart(2, '0'));
      const lin = its.map((it) => ({ it, v: ms.map((m) => R[m + '|' + it.id] || 0) })).filter((x) => x.v.some((v) => Math.abs(v) >= 0.5));
      h += '<div class="rolagem"><table><tr><th>Item</th>' + MES.map((m) => `<th>${m}</th>`).join('') + '<th>Total</th></tr>' +
        lin.map((x) => `<tr><td>${esc(x.it.nome)}</td>${x.v.map((v) => `<td>${Math.abs(v) >= 0.5 ? nf.format(v) : ''}</td>`).join('')}<td><b>${nf.format(x.v.reduce((a, b) => a + b, 0))}</b></td></tr>`).join('') +
        `<tr><td><b>Total</b></td>${ms.map((m) => `<td>${nf.format(lin.reduce((a, x) => a + (R[m + '|' + x.it.id] || 0), 0))}</td>`).join('')}<td></td></tr></table></div><p class="peq">Gasto real de cada item, achado pela palavra do item na descrição ou nas observações (sem parcelas e sem as provisões).</p></div>`;
      return h;
    }
    h += '<div class="rolagem"><table><tr><th>Item</th>' + MES.map((m) => `<th>${m}</th>`).join('') + '<th>Total</th></tr>' +
      M.linhas.map((l) => `<tr><td><a href="#" data-plan="${l.id}">${esc(l.nome)}</a>${l.ativo ? '' : ' (inativo)'}</td>` + l.meses.map((x) => `<td${x.mudado ? ' style="font-weight:700"' : ''}><a href="#" data-pa="cel:${l.id}|${x.mes}|${x.valor}">${x.valor ? nf.format(x.valor) : '·'}</a></td>`).join('') + `<td>${nf.format(l.total)}</td></tr>`).join('') +
      `<tr><td><b>Total</b></td>${M.porMes.map((v) => `<td>${nf.format(v)}</td>`).join('')}<td><b>${nf.format(M.total)}</b></td></tr></table></div><p class="peq">Toque num valor para mudar só aquele mês (negrito = mudado à mão). Vazio volta à regra do item.</p>`;
    if (st.edit) { const [id, mes] = st.edit.split('|'); const it = E.dados.planejados.itens.find((x) => String(x.id) === id); h += `<div class="det"><b>${esc(it ? it.nome : '')} · ${mes}</b> <input size="9" inputmode="decimal" placeholder="valor (vazio = regra)" data-pain="val" value="${esc(st.val)}"> <button data-pa="celsalvar">Salvar</button> <button data-pa="celfechar">Cancelar</button></div>`; }
    h += `<div class="det"><b>Copiar ${st.ano} para</b> <input size="5" type="number" data-pain="destino" value="${st.destino}"> com reajuste <input size="4" inputmode="decimal" data-pain="rej" value="${esc(st.rej)}">% <button data-pa="copiar">Copiar</button><br><span class="peq">Provisões do ano viram provisões no destino; valores mudados à mão dos recorrentes são copiados. Não duplica.</span></div>`;
    const sg = PA().sugestoes(E.dados, E.hoje, 15);
    h += `<div class="det"><b>Sugestões do histórico</b>${sg.length ? '' : ' <span class="peq">nenhum gasto repetido sem planejado.</span>'}` + sg.map((s, i) => `<div>${esc(s.nome)} · R$ ${nf.format(s.valor)} a cada ${s.cada} m · ${s.vezes}× · próx. ${s.prox} <button data-pa="sug:${i}">Criar</button></div>`).join('') + '</div></div>';
    return h;
  }
  function entrada(C, el) { st[el.dataset.pain] = el.dataset.pain === 'destino' ? +el.value : el.value; }
  function acao(C, v) {
    const p = v.split(':'), a = p[0], r = p.slice(1).join(':'), E = C.E, D = E.dados;
    if (a === 'ver') { st.real = r === 'real'; C.render(); return true; }
    if (a === 'ano') { st.ano += +r; st.destino = st.ano + 1; st.edit = ''; C.render(); return true; }
    if (a === 'novo') { C.abrirPlanejado(null); return true; }
    if (a === 'cel') { const [id, mes, val] = r.split('|'); st.edit = id + '|' + mes; st.val = +val ? String(+val).replace('.', ',') : ''; C.render(); return true; }
    if (a === 'celfechar') { st.edit = ''; C.render(); return true; }
    if (a === 'celsalvar') {
      const [id, mes] = st.edit.split('|'), x = ler(st.val);
      Au().definirMes(D, +id, mes, isNaN(x) ? null : x); Au().sincronizarPlanejados(D, E.hoje, { soId: +id, refazer: true }); st.edit = ''; st.msg = 'Mês atualizado.'; C.mudou(); return true;
    }
    if (a === 'sug') { const s = PA().sugestoes(D, E.hoje, 15)[+r]; if (s) { const q = PA().aceitarSugestao(D, s); Au().sincronizarPlanejados(D, E.hoje, {}); st.msg = q && q.ok === false ? 'Não criou: ' + (q.erro || '') : 'Planejado criado: ' + s.nome; C.mudou(); } return true; }
    if (a === 'copiar') {
      const rej = (ler(st.rej) || 0) / 100;
      if (!(st.destino > 2000) || st.destino === st.ano) { st.msg = 'Escolha um ano de destino diferente.'; C.render(); return true; }
      const n = PA().copiarAno(D, st.ano, st.destino, rej); Au().sincronizarPlanejados(D, E.hoje, {}); st.msg = n + ' item(ns)/mês(es) copiado(s) para ' + st.destino + '.'; C.mudou(); return true;
    }
    return false;
  }
  const api = { tela, acao, entrada };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaPlanejados = api;
})(typeof window !== 'undefined' ? window : globalThis);
