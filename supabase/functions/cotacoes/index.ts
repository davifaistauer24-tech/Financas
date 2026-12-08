// Edge Function "cotacoes" (Supabase): busca cotações e histórico no Yahoo Finance e índices no Banco Central,
// para o app (o navegador não pode chamar o Yahoo direto). Exige login (JWT do Supabase).
// Corpo (POST JSON): { q: ["WEGE3.SA","VXUS","USDBRL=X",...], h: ["..."], bcb: { cdiDesde: "2024-10-01", ipcaDesde: "2024-10" } }
// Resposta: { cot: { SYM: { preco, moeda, em } }, hist: { SYM: { moeda, m: ["aaaa-mm"], c: [fech. ajustado] } }, cdi: [[iso, %dia]], ipca: [{mes, pct}], erros: [] }
const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36", "Accept": "application/json" };
const ok = (s: string) => /^[A-Za-z0-9.\-=^]{1,20}$/.test(s);

async function chart(sym: string, range: string, interval: string) {
  let ultimo = "";
  for (const host of ["query1", "query2"]) {
    try {
      const r = await fetch(`https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=${interval}&events=div%2Csplit`, { headers: UA });
      if (!r.ok) { ultimo = "HTTP " + r.status; continue; }
      const j = await r.json(), res = j?.chart?.result?.[0];
      if (!res) { ultimo = j?.chart?.error?.description || "sem dado"; continue; }
      return res;
    } catch (e) { ultimo = String(e); }
  }
  throw new Error(sym + ": " + ultimo);
}
async function emLotes<T>(itens: string[], n: number, f: (s: string) => Promise<T>) {
  const out: Record<string, T> = {}, erros: string[] = [];
  for (let i = 0; i < itens.length; i += n) {
    await Promise.all(itens.slice(i, i + n).map(async (s) => { try { out[s] = await f(s); } catch (e) { erros.push(String((e as Error).message || e)); } }));
  }
  return { out, erros };
}
const br = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4);
const iso = (b: string) => b.slice(6, 10) + "-" + b.slice(3, 5) + "-" + b.slice(0, 2);
async function sgs(serie: number, desde: string) {
  const hoje = new Date().toISOString().slice(0, 10);
  const r = await fetch(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.${serie}/dados?formato=json&dataInicial=${br(desde)}&dataFinal=${br(hoje)}`, { headers: UA });
  if (!r.ok) throw new Error("BCB " + serie + ": HTTP " + r.status);
  return (await r.json()) as { data: string; valor: string }[];
}

Deno.serve(async (req) => {
  // CORS: devolve os cabeçalhos que o navegador pedir (versões novas do supabase-js mandam cabeçalhos extras)
  const pedidos = req.headers.get("access-control-request-headers");
  if (pedidos) CORS["Access-Control-Allow-Headers"] = pedidos;
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const body = await req.json().catch(() => ({}));
    const q: string[] = (body.q || []).filter(ok).slice(0, 120), h: string[] = (body.h || []).filter(ok).slice(0, 120);
    const resp: Record<string, unknown> = { cot: {}, hist: {}, erros: [] as string[] };
    const erros = resp.erros as string[];
    const a = await emLotes(q, 8, async (s) => {
      const r = await chart(s, "5d", "1d"), m = r.meta || {};
      const fe = (r.indicators?.quote?.[0]?.close || []).filter((x: number | null) => x != null);
      const preco = m.regularMarketPrice ?? fe[fe.length - 1];
      if (preco == null) throw new Error(s + ": sem preço");
      return { preco, moeda: m.currency || "", em: m.regularMarketTime ? new Date(m.regularMarketTime * 1000).toISOString() : "" };
    });
    resp.cot = a.out; erros.push(...a.erros);
    const b = await emLotes(h, 8, async (s) => {
      const r = await chart(s, "6y", "1mo"), ts: number[] = r.timestamp || [];
      const adj: (number | null)[] = r.indicators?.adjclose?.[0]?.adjclose || r.indicators?.quote?.[0]?.close || [];
      const mm: Record<string, number> = {};
      ts.forEach((t, i) => { const v = adj[i]; if (v != null && isFinite(v)) mm[new Date((t + 43200) * 1000).toISOString().slice(0, 7)] = v; });
      const m = Object.keys(mm).sort();
      return { moeda: r.meta?.currency || "", m, c: m.map((k) => mm[k]) };
    });
    resp.hist = b.out; erros.push(...b.erros);
    if (body.bcb) {
      try { if (body.bcb.cdiDesde) resp.cdi = (await sgs(12, body.bcb.cdiDesde)).map((x) => [iso(x.data), +x.valor]); } catch (e) { erros.push(String(e)); }
      try { if (body.bcb.ipcaDesde) resp.ipca = (await sgs(433, body.bcb.ipcaDesde + "-01")).map((x) => ({ mes: iso(x.data).slice(0, 7), pct: +x.valor })); } catch (e) { erros.push(String(e)); }
    }
    return new Response(JSON.stringify(resp), { headers: { ...CORS, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ erro: String(e) }), { status: 500, headers: { ...CORS, "Content-Type": "application/json" } });
  }
});
