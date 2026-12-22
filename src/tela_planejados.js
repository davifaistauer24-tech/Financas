// Tela Planejados (porte da página "Gastos planejados" do gerenciador de Caixinhas): grade de calor itens × 12 meses, filtro por tipo, ano, Planejado | Realizado, total do item e do mês; clicar no nome edita o item, clicar num mês muda só aquele mês (valor, pular ou voltar à regra); Sugestões do histórico e Copiar ano abrem um painel embaixo.
(function (root) {
  'use strict';
  const PA = () => (typeof module !== 'undefined' && module.exports ? require('./planejados_ano.js') : root.PlanejadosAno);
  const Au = () => (typeof module !== 'undefined' && module.exports ? require('./auto.js') : root.Auto);
  const nf = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const st = { ano: 0, msg: '', edit: '', val: '', rej: '0', destino: 0, real: false, filtro: '', modo: '' };
  const ler = (s) => root.Motor.lerValor(s);
  const curto = (v) => (Math.abs(v) >= 10000 ? nf.format(Math.round(v / 1000)) + 'k' : nf.format(Math.round(v)));
  const TAG = { Recorrente: 'rec', Anual: 'anu', Provisão: 'prov' };
  const TIPO_ROT = { Recorrente: 'Recorrente', Anual: 'Anual', Provisão: 'Provisão' };
  const FILTROS = [['', 'Todos'], ['Recorrente', 'Recorrentes'], ['Anual', 'Anuais'], ['Provisão', 'Provisões']];

  // Entra na grade do ano? (EntraNaGrade da planilha)
  function entra(it, m, ano) {
    if (st.filtro && it.tipo !== st.filtro) return false;
    if (it.tipo === 'Provisão') return String(it.ini).slice(0, 4) === String(ano) || m.meses.some((x) => x.mudado);
    if (it.ini && +String(it.ini).slice(0, 4) > ano) return false;
    if (it.fim && +String(it.fim).slice(0, 4) < ano) return false;
    return true;
  }
  const regraTxt = (it) => (it.tipo === 'Provisão' ? 'provisão em ' + String(it.ini).slice(5, 7) + '/' + String(it.ini).slice(0, 4)
    : it.tipo === 'Anual' ? 'todo ano em ' + MES[+String(it.ini).slice(5, 7) - 1]
      : 'a cada ' + (it.cada || 1) + (it.cada === 1 ? ' mês' : ' meses') + ' desde ' + String(it.ini).slice(5, 7) + '/' + String(it.ini).slice(0, 4));

  function tela(C) {
    const E = C.E, esc = C.esc, D = E.dados; if (!E.res) return '';
    if (!st.ano) { st.ano = +E.hoje.slice(0, 4); st.destino = st.ano + 1; }
    const A = Au(), its = A.lista(D), mapa = PA().mapa(D, st.ano);
    const mapaPorId = {}; mapa.linhas.forEach((l) => { mapaPorId[l.id] = l; });
    const meses = Array.from({ length: 12 }, (_, k) => st.ano + '-' + String(k + 1).padStart(2, '0')), mesHoje = E.hoje.slice(0, 7);
    // linhas completas (inclui item sem valor no ano, como a planilha)
    const lin = its.map((it) => {
      const meta = mapaPorId[it.id] || { meses: meses.map((mm) => { const v = A.valorMes(D, it, mm); return { mes: mm, valor: v.valor, mudado: v.mudado }; }), total: 0 };
      return { it, m: meta };
    }).filter((x) => entra(x.it, x.m, st.ano));
    const R = st.real ? A.realizadoMeses(D, its.filter((i) => lin.some((x) => x.it.id === i.id)).concat(its.filter((i) => !lin.some((x) => x.it.id === i.id))), meses[0], meses[11]) : null;
    const val = (x, k) => (st.real ? (R[meses[k] + '|' + x.it.id] || 0) : x.m.meses[k].valor);
    const maxV = Math.max(1, ...lin.flatMap((x) => meses.map((_, k) => Math.max(val(x, k), st.real ? x.m.meses[k].valor : 0))));
    const totMes = meses.map((_, k) => lin.reduce((s, x) => s + val(x, k), 0)), totAno = totMes.reduce((a, b) => a + b, 0);
    const nSug = PA().sugestoes(D, E.hoje, 15).length;
    const cont = (t) => its.filter((i) => !t || i.tipo === t).length;
    let h = `<div class="sl pj">
      <div class="pj-cab"><h1 class="sl-t">Gastos programados</h1>
        <div class="pj-ctl"><div class="pj-ano"><button data-pa="ano:-1" aria-label="Ano anterior">‹</button><b>${st.ano}</b><button data-pa="ano:1" aria-label="Próximo ano">›</button></div>
        <div class="ex-vis" role="group" aria-label="Valores"><button class="${st.real ? '' : 'ativo'}" data-pa="ver:plan">Programado</button><button class="${st.real ? 'ativo' : ''}" data-pa="ver:real" data-tip="O que foi gasto de verdade em cada mês (aba Gastos, pela palavra do item)">Realizado</button></div></div></div>
      <div class="filtros pj-fil">${FILTROS.map(([k, t]) => `<button class="${st.filtro === k ? 'ativo' : ''}" data-pa="filtro:${k}">${t} <em>${cont(k)}</em></button>`).join('')}</div>`;
    if (st.msg) h += `<div class="pq-msg">${esc(st.msg)}</div>`;
    // v1.22 · criar um item é o que mais se faz aqui: os botões ficam em cima da grade, e não no fim dela
    h += `<div class="pj-acoes"><button class="btn pri" data-pa="novo">+ Novo item</button><button class="btn${st.modo === 'sug' ? ' sel' : ''}" data-pa="sug">Sugestões${nSug ? ` <em>${nSug}</em>` : ''}</button></div>`;
    if (st.modo === 'sug') h += painel(C, lin);
    const prox = meses.findIndex((x) => x >= mesHoje);
    h += `<div class="pj-res"><div><small>${st.real ? 'gasto no ano' : 'programado no ano'}</small><b>${C.brl(totAno)}</b></div><div><small>média por mês</small><b>${C.brl(totAno / 12)}</b></div>${prox >= 0 ? `<div><small>${C.mesCurto(meses[prox])}</small><b>${C.brl(totMes[prox])}</b></div>` : ''}<div><small>itens</small><b>${lin.length}</b></div></div>`;
    if (!lin.length) {
      h += `<div class="pj-vazio"><b>Nenhum item em ${st.ano}${st.filtro ? ' neste filtro' : ''}.</b><span>Crie um item ou veja as sugestões do histórico.</span></div>`;
    } else {
      h += `<div class="pj-rol"><div class="pj-g" role="table" data-mi="pj"><div class="pj-h"><span></span>${MES.map((m, k) => `<span class="${meses[k] === mesHoje ? 'hj' : ''}">${m}</span>`).join('')}<span>total</span></div>`;
      lin.forEach((x, r) => {
        const it = x.it, tot = meses.reduce((s, _, k) => s + val(x, k), 0);
        h += `<div class="pj-r${it.ativo ? '' : ' off'}${st.edit.startsWith(it.id + '|') ? ' sel' : ''}" style="--r:${r}">
          <a href="#" class="pj-n" data-plan="${it.id}" data-tip="${esc(`<strong>${esc(it.nome)}</strong><div>${esc(regraTxt(it))}</div>${it.caixinha ? `<div>paga pela caixinha<b>${esc(it.caixinha)}</b></div>` : ''}${it.lancar ? `<div>lança como<b>${esc(it.lancar)}</b></div>` : ''}<div class="gx-s">toque para editar o item</div>`)}"><span class="pj-t ${TAG[it.tipo]}">${TIPO_ROT[it.tipo].slice(0, 3)}</span><span class="pj-nome">${esc(it.nome)}</span>${it.ativo ? '' : '<em>pausado</em>'}</a>`;
        meses.forEach((mm, k) => {
          const cel = x.m.meses[k], v = val(x, k), plan = cel.valor, i = r * 12 + k;
          let cls = 'pj-c', sty = '', txt = v >= 0.5 ? curto(v) : '·', tip;
          if (st.real) {
            const passado = mm <= mesHoje;
            if (plan > 0.5 && v < 0.5) { txt = passado ? '?' : '·'; cls += passado ? ' nao' : ' vazio'; }
            else if (v >= 0.5) { cls += v <= plan + 0.5 ? ' ok' : plan > 0.5 ? ' mais' : ' extra'; sty = `--k:${(v / maxV).toFixed(3)}`; }
            else cls += ' vazio';
            tip = `<strong>${esc(it.nome)} · ${C.mesCurto(mm)}</strong><div>programado<b>${C.brl(plan)}</b></div><div>gasto<b>${v >= 0.5 ? C.brl(v) : '—'}</b></div>${plan > 0.5 && v >= 0.5 ? `<div class="gx-s">${v <= plan + 0.5 ? 'dentro do planejado' : 'passou ' + C.brl(v - plan)}</div>` : plan > 0.5 && passado ? '<div class="gx-s">não achei gasto com a palavra do item</div>' : ''}`;
          } else {
            if (v >= 0.5) sty = `--k:${(v / maxV).toFixed(3)}`; else cls += ' vazio';
            if (cel.mudado) cls += ' mu';
            tip = `<strong>${esc(it.nome)} · ${C.mesCurto(mm)}</strong><div>valor<b>${v >= 0.5 ? C.brl(v) : '—'}</b></div>${cel.mudado ? '<div class="gx-s">mudado à mão neste mês</div>' : '<div class="gx-s">toque para mudar só este mês</div>'}`;
          }
          if (mm === mesHoje) cls += ' hj';
          if (st.edit === it.id + '|' + mm) cls += ' pick';
          h += `<button class="${cls}" style="${sty};--i:${i};--k2:${k}" data-v="${v.toFixed(2)}" data-pa="cel:${it.id}|${mm}|${plan}" data-tip="${esc(tip)}">${txt}</button>`;
        });
        h += `<b class="pj-tt">${tot >= 0.5 ? C.brl(tot) : '·'}</b></div>`;
      });
      h += `<div class="pj-f"><span>Total</span>${totMes.map((v, k) => `<span class="${meses[k] === mesHoje ? 'hj' : ''}" data-v="${v.toFixed(2)}">${v >= 0.5 ? curto(v) : '·'}</span>`).join('')}<b>${C.brl(totAno)}</b></div></div></div>`;
      h += `<p class="pj-leg">${st.real ? '<i class="ok"></i>dentro do programado <i class="mais"></i>passou <i class="nao"></i>programado e não achado' : '<i class="k1"></i>menor <i class="k3"></i>maior <i class="mu"></i>mês mudado à mão'}</p>`;
    }
    h += `<div class="pj-acoes"><button class="btn${st.modo === 'copia' ? ' sel' : ''}" data-pa="copia">Copiar ${st.ano} para outro ano</button></div>`;
    if (st.modo !== 'sug') h += painel(C, lin);
    return h + '</div>';
  }

  function painel(C, lin) {
    const E = C.E, esc = C.esc, D = E.dados;
    if (st.edit) {
      const [id, mes] = st.edit.split('|'), it = Au().lista(D).find((x) => String(x.id) === id); if (!it) return '';
      const regra = Au().valorMes(D, it, mes, true).valor, atual = Au().valorMes(D, it, mes);
      return `<section class="pj-pn"><header><b>${esc(it.nome)} · ${C.mesCurto(mes)}</b><span>regra: ${regra >= 0.5 ? C.brl(regra) : 'sem valor neste mês'}${atual.mudado ? ' · mudado à mão' : ''}</span></header>
        <div class="pj-linha"><label>Valor só neste mês (R$)<input inputmode="decimal" data-moeda="sim" data-pain="val" value="${esc(st.val)}"></label>
        <button class="btn pri" data-pa="celsalvar">Salvar mês</button><button class="btn" data-pa="celpular">Pular o mês</button><button class="btn" data-pa="celregra">Voltar à regra</button><button class="btn" data-pa="celfechar">Fechar</button></div></section>`;
    }
    if (st.modo === 'sug') {
      const sg = PA().sugestoes(D, E.hoje, 15);
      return `<section class="pj-pn"><header><b>Sugestões do histórico</b><span>gastos que se repetem e ainda não têm item</span></header>${sg.length ? '<div class="pj-sug">' + sg.map((s, i) => `<button data-pa="sug:${i}" style="--i:${i}"><b>${esc(s.nome)}</b><span>R$ ${nf.format(s.valor)} a cada ${s.cada} ${s.cada === 1 ? 'mês' : 'meses'}</span><small>${s.vezes}× · próx. ${C.mesCurto(s.prox)}</small><em>+ criar</em></button>`).join('') + '</div>' : '<p class="pj-nada">Nenhum gasto repetido sem planejado.</p>'}</section>`;
    }
    if (st.modo === 'copia') {
      return `<section class="pj-pn"><header><b>Copiar ${st.ano} para outro ano</b><span>provisões viram provisões no destino; meses mudados à mão dos recorrentes também. Não duplica.</span></header>
        <div class="pj-linha"><label>Ano de destino<input type="number" data-pain="destino" value="${st.destino}"></label><label>Reajuste (% sobre os valores)<input inputmode="decimal" data-moeda="nao" data-pain="rej" value="${esc(st.rej)}"></label><button class="btn pri" data-pa="copiar">Copiar</button></div></section>`;
    }
    return '';
  }

  function entrada(C, el) { st[el.dataset.pain] = el.dataset.pain === 'destino' ? +el.value : el.value; }
  function acao(C, v) {
    const p = v.split(':'), a = p[0], r = p.slice(1).join(':'), E = C.E, D = E.dados;
    if (a === 'ver') { st.real = r === 'real'; st.edit = ''; C.render(); return true; }
    if (a === 'filtro') { st.filtro = r; C.render(); return true; }
    if (a === 'ano') { st.ano += +r; st.destino = st.ano + 1; st.edit = ''; C.render(); return true; }
    if (a === 'novo') { C.abrirPlanejado(null); return true; }
    if (a === 'sug') {
      if (r === '') { st.modo = st.modo === 'sug' ? '' : 'sug'; st.edit = ''; C.render(); return true; }
      const s = PA().sugestoes(D, E.hoje, 15)[+r];
      if (s) { const q = PA().aceitarSugestao(D, s); Au().sincronizarPlanejados(D, E.hoje, {}); st.msg = q && q.ok === false ? 'Não criou: ' + (q.erro || '') : 'Gasto programado criado: ' + s.nome + '.'; C.mudou(); }
      return true;
    }
    if (a === 'copia') { st.modo = st.modo === 'copia' ? '' : 'copia'; st.edit = ''; C.render(); return true; }
    if (a === 'cel') {
      const [id, mes, val] = r.split('|'); st.edit = id + '|' + mes; st.modo = ''; st.val = +val ? String(+val).replace('.', ',') : '';
      C.render(); setTimeout(() => { const el = document.querySelector('.pj-pn'); if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, 60); return true;
    }
    if (a === 'celfechar') { st.edit = ''; C.render(); return true; }
    if (a === 'celsalvar' || a === 'celpular' || a === 'celregra') {
      const [id, mes] = st.edit.split('|'), x = a === 'celpular' ? 0 : a === 'celregra' ? null : ler(st.val);
      if (x !== null && !(x >= 0)) { st.msg = 'Digite um valor de zero para cima, como 120,50. Para tirar a mudança, use Voltar à regra.'; C.render(); return true; }   // v1.21 · antes um texto voltava à regra e dizia "Mês atualizado."
      Au().definirMes(D, +id, mes, x); Au().sincronizarPlanejados(D, E.hoje, { soId: +id, refazer: true });
      st.edit = ''; st.msg = a === 'celpular' ? 'Mês pulado.' : a === 'celregra' ? 'Voltou à regra.' : 'Mês atualizado.'; C.mudou(); return true;
    }
    if (a === 'copiar') {
      const rej = (ler(st.rej) || 0) / 100;
      if (!(st.destino > 2000) || st.destino === st.ano) { st.msg = 'Escolha um ano de destino diferente.'; C.render(); return true; }
      const n = PA().copiarAno(D, st.ano, st.destino, rej); Au().sincronizarPlanejados(D, E.hoje, {}); st.msg = (n === 1 ? '1 valor copiado para ' : n + ' valores copiados para ') + st.destino + '.'; st.modo = ''; C.mudou(); return true;
    }
    return false;
  }
  const api = { tela, acao, entrada };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TelaPlanejados = api;
})(typeof window !== 'undefined' ? window : globalThis);
