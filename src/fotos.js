// Fotos do Quadro: comprime no aparelho (JPEG, lado maior até 1600 px), guarda no IndexedDB deste aparelho
// e manda para o Supabase Storage (bucket privado "quadro", pasta = id do usuário) para aparecer nos outros aparelhos.
// Sem login ou sem o bucket criado, a foto fica só neste aparelho (item.fotos[i].nuvem = false) e sobe depois.
// SQL do bucket: supabase.sql (parte "Fotos do Quadro").
(function (root) {
  'use strict';
  const BUCKET = 'quadro', LADO = 1600, QUALI = 0.82;
  const urls = new Map();                      // nome -> objectURL (cache da sessão)
  let dbP = null;
  function db() {
    if (dbP) return dbP;
    dbP = new Promise((ok, erro) => {
      if (!root.indexedDB) { erro(new Error('sem IndexedDB')); return; }
      const r = root.indexedDB.open('financas-fotos', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('fotos');
      r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error);
    });
    return dbP;
  }
  async function idb(modo, f) {
    const d = await db();
    return new Promise((ok, erro) => { const t = d.transaction('fotos', modo), s = t.objectStore('fotos'), r = f(s); t.oncomplete = () => ok(r && r.result); t.onerror = () => erro(t.error); });
  }
  const lerLocal = (n) => idb('readonly', (s) => s.get(n));
  const gravarLocal = (n, b) => idb('readwrite', (s) => s.put(b, n));
  const apagarLocal = (n) => idb('readwrite', (s) => s.delete(n));

  const novoNome = () => 'q-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7) + '.jpg';
  // reduz e converte para JPEG (prints de celular continuam legíveis)
  async function comprimir(arq) {
    let img;
    if (root.createImageBitmap) { try { img = await createImageBitmap(arq, { imageOrientation: 'from-image' }); } catch (e) { img = null; } }
    if (!img) img = await new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => erro(new Error('imagem inválida')); i.src = URL.createObjectURL(arq); });
    const w0 = img.width, h0 = img.height, k = Math.min(1, LADO / Math.max(w0, h0));
    const w = Math.round(w0 * k), h = Math.round(h0 * k), c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
    return new Promise((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error('falha ao converter'))), 'image/jpeg', QUALI));
  }
  const caminho = (E, n) => E.usuario.id + '/' + n;
  const online = (E) => !!(E && E.supa && E.usuario);
  async function subir(E, n, blob) {
    if (!online(E)) return false;
    const r = await E.supa.storage.from(BUCKET).upload(caminho(E, n), blob, { contentType: 'image/jpeg', upsert: true });
    if (r.error) throw r.error;
    return true;
  }
  // arquivo escolhido/colado -> {n, nuvem} (já gravado neste aparelho; tenta subir)
  async function adicionar(E, arq) {
    const b = await comprimir(arq), n = novoNome();
    await gravarLocal(n, b); urls.set(n, URL.createObjectURL(b));
    let nuvem = false; try { nuvem = await subir(E, n, b); } catch (e) { console.warn('foto não subiu', e); }
    return { n, nuvem };
  }
  async function blob(E, n) {
    let b = null; try { b = await lerLocal(n); } catch (e) { b = null; }
    if (b) return b;
    if (!online(E)) return null;
    const r = await E.supa.storage.from(BUCKET).download(caminho(E, n));
    if (r.error || !r.data) return null;
    try { await gravarLocal(n, r.data); } catch (e) { /* sem espaço: segue sem cache */ }
    return r.data;
  }
  const urlPronta = (n) => urls.get(n) || '';
  async function url(E, n) {
    if (urls.has(n)) return urls.get(n);
    const b = await blob(E, n); if (!b) return '';
    const u = URL.createObjectURL(b); urls.set(n, u); return u;
  }
  async function apagar(E, nomes) {
    for (const n of nomes) { try { await apagarLocal(n); } catch (e) { /* */ } const u = urls.get(n); if (u) { URL.revokeObjectURL(u); urls.delete(n); } }
    if (online(E) && nomes.length) { try { await E.supa.storage.from(BUCKET).remove(nomes.map((n) => caminho(E, n))); } catch (e) { /* fica órfã na nuvem */ } }
  }
  // sobe as que ficaram só neste aparelho; devolve quantas subiram
  let subindo = false;
  async function pendentes(E, itens) {
    if (subindo || !online(E)) return 0;
    subindo = true; let n = 0;
    try {
      for (const it of itens) for (const f of it.fotos || []) {
        if (f.nuvem) continue;
        const b = await lerLocal(f.n).catch(() => null); if (!b) continue;
        try { if (await subir(E, f.n, b)) { f.nuvem = true; n++; } } catch (e) { return n; }   // bucket ausente: para e tenta outra hora
      }
    } finally { subindo = false; }
    return n;
  }
  const api = { adicionar, blob, url, urlPronta, apagar, pendentes, comprimir, BUCKET };
  root.Fotos = api;
})(typeof window !== 'undefined' ? window : globalThis);
