// Recalibração do Modelo do Ritmo — porte de ModuloModeloRitmo.RecalibrarModeloRitmo (Virada do mês).
// Testa 7 modelos em cada mês fechado SEM ver o próprio mês, escolhe o vencedor por trecho do mês
// (dias 1-7, 8-14, 15-21, 22+), a faixa P10-P90 e a regressão ridge final. Devolve a mesma estrutura
// de dados.modeloRitmo que o importador lê da aba Aux_ModeloRitmo. Sem aleatoriedade.
// Fora do porte: PrevisaoCongelarHistorico (guarda o histórico da aba Previsão antes de trocar o modelo).
(function (root) {
  'use strict';
  const M = () => (typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Motor);
  const MOD_INICIO = '2026-09', MEIA_VIDA = 6, FAIXA_MIN = 0.03, MIN_MESES_SELECAO = 6, KZ_FIXO = 30;
  const FAIXA_REF = 0.15, FAIXA_REF_FIM = 0.08, FAIXA_N0 = 6, MAX_PONTOS = 2000;
  const NOMES = ['Projeção atual', 'Histórico', 'Real + resto típico', 'Mistura (histórico + ritmo)', 'Regressão', 'Meses parecidos', 'Combinação'];
  const trechoDoDia = (d) => (d <= 7 ? 1 : d <= 14 ? 2 : d <= 21 ? 3 : 4);
  const chaveDia = (mes, d) => mes + '-' + String(d).padStart(2, '0');
  const val = (o, k) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : 0);

  function quantil(v, q) {                 // QuantilRes: ordena uma cópia, interpolação linear
    const a = v.slice().sort((x, y) => x - y), n = a.length;
    if (n === 1) return a[0];
    const pos = 1 + (n - 1) * q, f = Math.floor(pos);
    if (f >= n) return a[n - 1];
    return a[f - 1] + (a[f] - a[f - 1]) * (pos - f);
  }

  // Gauss com pivô parcial (5 x 5, coluna 5 = lado direito); devolve b ou null
  function resolver5(a) {
    const b = [0, 0, 0, 0, 0];
    for (let i = 0; i <= 4; i++) {
      let p = i;
      for (let k = i + 1; k <= 4; k++) if (Math.abs(a[k][i]) > Math.abs(a[p][i])) p = k;
      if (Math.abs(a[p][i]) < 1e-9) return null;
      if (p !== i) { const t = a[i]; a[i] = a[p]; a[p] = t; }
      for (let k = i + 1; k <= 4; k++) {
        const f = a[k][i] / a[i][i];
        for (let j = i; j <= 5; j++) a[k][j] -= f * a[i][j];
      }
    }
    for (let i = 4; i >= 0; i--) {
      let t = a[i][5];
      for (let j = i + 1; j <= 4; j++) t -= a[i][j] * b[j];
      b[i] = t / a[i][i];
    }
    return b;
  }

  // dados: o objeto do app; hoje: "aaaa-mm-dd". Devolve { ok, modelo, motivo }
  function recalibrar(dados, hoje) {
    const Mo = M();
    const res = Mo.calcular(dados, hoje);
    const R = res.ritmo;
    if (!R || !R.varRitmo) return { ok: false, motivo: 'sem gastos para calibrar' };
    const consumo = R.varRitmo, mesMin = R.mesMin, taxa = Mo.taxaRitmo(dados, res, hoje);
    const mesHoje = hoje.slice(0, 7), somaMes = Mo.somaMes, diasNoMes = Mo.diasNoMes, roundXL = Mo.roundXL;
    const fora = ';' + String(dados.mesesForaModelo || '') + ';';
    const ipca = dados.ipca || [];
    const fatorIPCA = (ch) => ipca.reduce((f, x) => (x.mes > ch && x.mes < mesHoje ? f * (1 + x.pct / 100) : f), 1);
    const regua = (mes) => {                 // ReguaDoMesMod: menor entre a linha da fase e a Meta, no fim do mês
      const c = R.meses && R.meses[mes]; if (!c) return 0;
      const n = diasNoMes(mes), meta = c.refDiaria * n, fase = c.linhaFase[n] || 0;
      return fase > 0 && fase < meta ? fase : meta;
    };

    // ---- base: meses fechados desde MOD_INICIO até o passado, sem os marcados como fora ----
    const base = [];
    for (let m = MOD_INICIO; m < mesHoje; m = somaMes(m, 1)) {
      if (fora.includes(';' + m + ';')) continue;
      const n = diasNoMes(m), infl = fatorIPCA(m), C = new Array(32).fill(0), GD = new Array(32).fill(0), MX = new Array(32).fill(0);
      let ac = 0, gd = 0, mx = 0;
      for (let i = 1; i <= n; i++) {
        const v = val(consumo, chaveDia(m, i));
        ac += v; if (v > 0) gd++; if (v > mx) mx = v;
        C[i] = ac * infl; GD[i] = gd; MX[i] = mx * infl;
      }
      base.push({ mes: m, n, infl, C, GD, MX, F: C[n], regua: regua(m) });
    }
    const nM = base.length;
    if (nM < 2) return { ok: false, motivo: 'o modelo precisa de pelo menos 2 meses fechados desde ' + MOD_INICIO };
    const peso = (i, alvo) => Math.pow(0.5, Math.abs(difMeses(base[i].mes, alvo)) / MEIA_VIDA);
    const diaEq = (d, na, nb) => Math.min(Math.max(roundXL(d * nb / na), 1), nb - 1);
    const usa = (i, a, b) => i !== a && i !== b;      // índices 0..nM-1; -1 = nenhum

    function prevHist(cT, nt, d, alvo, sa, sb) {
      let s = 0, w = 0;
      for (let i = 0; i < nM; i++) if (usa(i, sa, sb)) { const p = peso(i, alvo); s += p * base[i].F * nt / base[i].n; w += p; }
      let r = w > 0 ? s / w : 0;
      if (r < cT[d]) r = cT[d];
      return r;
    }
    function restoTipico(nt, d, alvo, sa, sb) {
      let s = 0, w = 0;
      for (let i = 0; i < nM; i++) if (usa(i, sa, sb)) { const p = peso(i, alvo); s += p * (base[i].F - base[i].C[diaEq(d, nt, base[i].n)]); w += p; }
      return w > 0 ? s / w : 0;
    }
    function prevMistura(cT, nt, d, alvo, sa, sb, kz) {
      const z = d / (d + kz);
      return z * (cT[d] + restoTipico(nt, d, alvo, sa, sb)) + (1 - z) * prevHist(cT, nt, d, alvo, sa, sb);
    }
    function prevParecidos(cT, nt, d, alvo, sa, sb) {
      let w = 0, s = 0, ws = 0;
      for (let i = 0; i < nM; i++) if (usa(i, sa, sb)) {
        const de = diaEq(d, nt, base[i].n);
        w = peso(i, alvo) / (Math.abs(base[i].C[de] - cT[d]) + 20);
        s += w * (base[i].F - base[i].C[de]); ws += w;
      }
      return ws > 0 ? cT[d] + s / ws : cT[d];
    }
    function variaveis(cT, nt, gd, mX, d, alvo, sa, sb) {
      return [0, cT[d] / d, restoTipico(nt, d, alvo, sa, sb) / Math.max(1, nt - d), gd / d, cT[d] > 1 ? mX / cT[d] : 0];
    }
    // regressão ridge do trecho j com os meses da base menos skip; devolve {b, mu, sd} ou null
    function ajustarRidge(j, skip, lam) {
      const x = [], y = [];
      for (let i = 0; i < nM; i++) {
        if (i === skip) continue;
        const B = base[i];
        for (let dd = 1; dd <= B.n - 1; dd++) {
          if (trechoDoDia(dd) === j && x.length < MAX_PONTOS) {
            x.push(variaveis(B.C, B.n, B.GD[dd], B.MX[dd], dd, B.mes, i, skip));
            y.push((B.F - B.C[dd]) / (B.n - dd));
          }
        }
      }
      const n = x.length;
      if (n < 3) return null;
      const mu = [0, 0, 0, 0, 0], sd = [0, 0, 0, 0, 0];
      for (let c = 1; c <= 4; c++) {
        for (let r = 0; r < n; r++) mu[c] += x[r][c];
        mu[c] /= n;
        for (let r = 0; r < n; r++) sd[c] += Math.pow(x[r][c] - mu[c], 2);
        sd[c] = Math.sqrt(sd[c] / n);
        if (sd[c] < 1e-6) sd[c] = 1;
      }
      const a = [0, 1, 2, 3, 4].map(() => new Array(6).fill(0));
      for (let r = 0; r < n; r++) {
        const zz = [1, 0, 0, 0, 0];
        for (let c = 1; c <= 4; c++) zz[c] = (x[r][c] - mu[c]) / sd[c];
        for (let i = 0; i <= 4; i++) { for (let c = 0; c <= 4; c++) a[i][c] += zz[i] * zz[c]; a[i][5] += zz[i] * y[r]; }
      }
      for (let i = 1; i <= 4; i++) a[i][i] += lam;
      const b = resolver5(a);
      return b ? { b, mu: mu.slice(1), sd: sd.slice(1) } : null;
    }
    function prevRidge(cT, nt, gd, mX, d, alvo, sa, sb, f) {
      const x = variaveis(cT, nt, gd, mX, d, alvo, sa, sb);
      let r = f.b[0];
      for (let c = 1; c <= 4; c++) r += f.b[c] * (x[c] - f.mu[c - 1]) / f.sd[c - 1];
      if (r < 0) r = 0;
      return cT[d] + r * (nt - d);
    }

    // ---- pontos de teste: cada dia (1 até o penúltimo) de cada mês fechado ----
    const pts = [];
    for (let k = 0; k < nM; k++) for (let d = 1; d <= base[k].n - 1; d++) if (pts.length < MAX_PONTOS && base[k].F > 0) pts.push({ k, d, F: base[k].F, p: new Array(7).fill(0), ok: new Array(7).fill(false) });
    const nP = pts.length;
    const proj = (k, d) => {                 // Projeção atual no fim do dia d do mês k, só com o que tinha data até ele
      const B = base[k], dt = chaveDia(B.mes, d);
      const pr = Mo.projetarFimDoMes(consumo, taxa, mesMin, B.regua, dt, -1, true);
      return pr ? pr.proj[pr.proj.length - 1] * B.infl : null;
    };

    // 1. Projeção atual, Histórico, Real + resto, Meses parecidos
    pts.forEach((q) => {
      const B = base[q.k], cT = B.C, d = q.d, nt = B.n;
      const p0 = proj(q.k, d);
      if (p0 !== null) { q.p[0] = p0; q.ok[0] = true; }
      q.p[1] = prevHist(cT, nt, d, B.mes, q.k, q.k); q.ok[1] = true;
      q.p[2] = cT[d] + restoTipico(nt, d, B.mes, q.k, q.k); q.ok[2] = true;
      q.p[5] = prevParecidos(cT, nt, d, B.mes, q.k, q.k); q.ok[5] = true;
    });

    // 2. Mistura: o k da credibilidade que erra menos
    let kz = 0, melhor = -1;
    [3, 5, 10, 20, 30, 50, 80].forEach((kk) => {
      let e = 0;
      pts.forEach((q) => { const B = base[q.k]; e += Math.abs(prevMistura(B.C, B.n, q.d, B.mes, q.k, q.k, kk) / q.F - 1); });
      if (nP > 0) e /= nP;
      if (melhor < 0 || e < melhor - 0.0001) { melhor = e; kz = kk; }
    });
    if (nM < MIN_MESES_SELECAO) kz = KZ_FIXO;
    pts.forEach((q) => { const B = base[q.k]; q.p[3] = prevMistura(B.C, B.n, q.d, B.mes, q.k, q.k, kz); q.ok[3] = true; });

    // 3. Regressão: lambda por trecho, testando cada mês sem ele
    const lam = [0, 0, 0, 0, 0];
    for (let j = 1; j <= 4; j++) {
      melhor = -1;
      [0.3, 1, 3, 10, 30, 100].forEach((lg) => {
        let e = 0, cnt = 0;
        for (let k = 0; k < nM; k++) {
          const f = ajustarRidge(j, k, lg);
          if (!f) continue;
          const B = base[k];
          for (let d = 1; d <= B.n - 1; d++) if (trechoDoDia(d) === j) {
            e += Math.abs(prevRidge(B.C, B.n, B.GD[d], B.MX[d], d, B.mes, k, k, f) / B.F - 1); cnt++;
          }
        }
        if (cnt > 0) { e /= cnt; if (melhor < 0 || e < melhor - 0.0001) { melhor = e; lam[j] = lg; } }
      });
      if (lam[j] === 0) lam[j] = 10;
    }
    for (let k = 0; k < nM; k++) {
      for (let j = 1; j <= 4; j++) {
        const f = ajustarRidge(j, k, lam[j]);
        if (!f) continue;
        const B = base[k];
        pts.forEach((q) => { if (q.k === k && trechoDoDia(q.d) === j) { q.p[4] = prevRidge(B.C, B.n, B.GD[q.d], B.MX[q.d], q.d, B.mes, k, k, f); q.ok[4] = true; } });
      }
    }

    // 4. Erros por trecho dos modelos 0-5 e a combinação (pesos 1/erro²)
    const MAE = [0, 1, 2, 3, 4, 5, 6].map(() => [0, 0, 0, 0, 0]);
    const erros = (m1, m2) => {
      for (let m = m1; m <= m2; m++) for (let j = 1; j <= 4; j++) {
        let s = 0, c = 0;
        pts.forEach((q) => { if (trechoDoDia(q.d) === j && q.ok[m] && q.F > 0) { s += Math.abs(q.p[m] / q.F - 1); c++; } });
        MAE[m][j] = c > 0 ? s / c : 0;
      }
    };
    erros(0, 5);
    const PES = [0, 1, 2, 3, 4].map(() => [0, 0, 0, 0, 0, 0]);
    for (let j = 1; j <= 4; j++) {
      let s = 0;
      for (let m = 0; m <= 5; m++) { PES[j][m] = MAE[m][j] > 0 ? 1 / (MAE[m][j] * MAE[m][j]) : 0; s += PES[j][m]; }
      for (let m = 0; m <= 5; m++) if (s > 0) PES[j][m] /= s;
    }
    pts.forEach((q) => {
      const j = trechoDoDia(q.d); let s = 0, w = 0;
      for (let m = 0; m <= 5; m++) if (q.ok[m] && PES[j][m] > 0) { s += PES[j][m] * q.p[m]; w += PES[j][m]; }
      if (w > 0) { q.p[6] = s / w; q.ok[6] = true; }
    });
    erros(6, 6);

    // 5. Vencedor por trecho e a faixa (erros do vencedor fora da amostra)
    const venc = [0, 0, 0, 0, 0], erroV = [0, 0, 0, 0, 0], q10 = [0, 0, 0, 0, 0], q90 = [0, 0, 0, 0, 0];
    for (let j = 1; j <= 4; j++) {
      for (let m = 1; m <= 6; m++) if (MAE[m][j] > 0 && (MAE[m][j] < MAE[venc[j]][j] - 0.0001 || MAE[venc[j]][j] <= 0)) venc[j] = m;
      if (nM < MIN_MESES_SELECAO) venc[j] = 3;
      erroV[j] = MAE[venc[j]][j];
      const sm = new Array(nM).fill(0), cN = new Array(nM).fill(0);
      pts.forEach((q) => {
        if (trechoDoDia(q.d) === j && q.ok[venc[j]] && q.p[venc[j]] > 0) { sm[q.k] += q.F / q.p[venc[j]] - 1; cN[q.k]++; }
      });
      const res_ = [];
      for (let k = 0; k < nM; k++) if (cN[k] > 0) res_.push(sm[k] / cN[k]);
      const qr = j === 4 ? FAIXA_REF_FIM : FAIXA_REF, nr = res_.length;
      q10[j] = -qr; q90[j] = qr;
      if (nr > 0) {
        q10[j] = (nr * quantil(res_, 0.1) - FAIXA_N0 * qr) / (nr + FAIXA_N0);
        q90[j] = (nr * quantil(res_, 0.9) + FAIXA_N0 * qr) / (nr + FAIXA_N0);
      }
      q10[j] = Math.min(-FAIXA_MIN, q10[j]); q90[j] = Math.max(FAIXA_MIN, q90[j]);
    }

    // 6. Regressão final com todos os meses (para o mês atual)
    const B_ = [0, 1, 2, 3, 4].map(() => [0, 0, 0, 0, 0]), MU = [0, 1, 2, 3, 4].map(() => [0, 0, 0, 0]), SD = [0, 1, 2, 3, 4].map(() => [0, 0, 0, 0]);
    for (let j = 1; j <= 4; j++) {
      const f = ajustarRidge(j, -1, lam[j]);
      if (f) { B_[j] = f.b; MU[j] = f.mu; SD[j] = f.sd; }
    }

    const trechos = [];
    for (let j = 1; j <= 4; j++) {
      trechos.push({ venc: venc[j], erro: erroV[j], q10: q10[j], q90: q90[j], lam: lam[j], mae: [0, 1, 2, 3, 4, 5, 6].map((m) => MAE[m][j]),
        peso: PES[j].slice(), b: B_[j].slice(), mu: MU[j].slice(), sd: SD[j].map((x) => x || 1), sdGravado: SD[j].slice() });
    }
    const modelo = { versao: 1, calibradoEm: hoje, baseDe: base[0].mes, baseAte: base[nM - 1].mes, meses: nM, kz, trechos };
    // previsão de cada dia dos meses fechados SEM ver o próprio mês (vencedor do trecho), em R$ do mês (sem o IPCA)
    const fechados = {};
    pts.forEach((q) => { const j = trechoDoDia(q.d), B = base[q.k], v = venc[j]; if (!q.ok[v]) return; const p = q.p[v] / B.infl;
      (fechados[B.mes] = fechados[B.mes] || { F: B.F / B.infl, dias: {} }).dias[q.d] = { p, p10: p * (1 + q10[j]), p90: p * (1 + q90[j]), venc: v }; });
    return { ok: true, modelo, vencedores: venc.slice(1), pontos: nP, fechados };
  }

  // Precisa recalibrar? (nunca calibrou, ou a última calibração foi em mês anterior ao de hoje)
  function precisaRecalibrar(dados, hoje) {
    const m = dados && dados.modeloRitmo;
    if (!m || m.versao !== 1) return true;
    return String(m.calibradoEm || '').slice(0, 7) < hoje.slice(0, 7);
  }
  // Recalibra e grava em dados.modeloRitmo. Devolve {ok, feito, ...}
  function recalibrarSeMesNovo(dados, hoje, forcar) {
    if (!forcar && !precisaRecalibrar(dados, hoje)) return { ok: true, feito: false };
    const r = recalibrar(dados, hoje);
    if (!r.ok) return { ok: false, feito: false, motivo: r.motivo };
    dados.modeloRitmo = r.modelo;
    return { ok: true, feito: true, vencedores: r.vencedores, meses: r.modelo.meses };
  }

  const difMeses = (a, b) => (+b.slice(0, 4) * 12 + +b.slice(5, 7)) - (+a.slice(0, 4) * 12 + +a.slice(5, 7));
  const api = { recalibrar, precisaRecalibrar, recalibrarSeMesNovo, NOMES, trechoDoDia };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Modelo = api;
})(typeof window !== 'undefined' ? window : globalThis);
