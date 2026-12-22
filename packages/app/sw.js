/**
 * Service worker di Sala Operativa: tiene nel browser i file del gioco, per giocare senza rete.
 *
 * La build (vite.config.ts) mette al posto di ELENCO i file della versione: percorso, impronta
 * SHA-256 e se servono subito. Nella cache ogni file sta sotto percorso e impronta: una versione
 * nuova riscarica solo ciò che è cambiato, e due versioni non si mescolano mai. Un file che non ha
 * l'impronta attesa non entra nella cache.
 */
const ELENCO = [];                      // [percorso, impronta, 1 se serve subito]
const CACHE = "sala-operativa";
const BASE = new URL("./", self.location.href);
const IMPRONTE = new Map(ELENCO.map(([p, h]) => [p, h]));
const chiave = (p, h) => new URL(`${p}?h=${h}`, BASE).href;

async function impronta(dati) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", dati));
  return [...h.slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Scarica un file; lo mette nella cache solo se è quello di questa versione. */
async function scarica(p, h) {
  // il server ricontrolla: la cache del browser può avere ancora il file della versione prima
  const r = await fetch(new URL(p, BASE).href, { cache: "no-cache" });
  if (!r.ok) return { risposta: r, giusto: false };
  const dati = await r.arrayBuffer();
  const tipo = { headers: { "content-type": r.headers.get("content-type") ?? "application/octet-stream" } };
  const giusto = (await impronta(dati)) === h;
  if (giusto) {
    try {
      await (await caches.open(CACHE)).put(chiave(p, h), new Response(dati, tipo));
    } catch {
      // spazio finito: il file si usa lo stesso, ma non resta
      return { risposta: new Response(dati, tipo), giusto: false };
    }
  }
  return { risposta: new Response(dati, tipo), giusto };
}

async function mancanti(elenco) {
  const ci = new Set((await (await caches.open(CACHE)).keys()).map((r) => r.url));
  return elenco.filter(([p, h]) => !ci.has(chiave(p, h)));
}

/** Scarica i file mancanti, tre alla volta; si ferma al primo che non va. */
async function riempi(elenco, passo) {
  const coda = await mancanti(elenco);
  const fila = async () => {
    for (let f = coda.shift(); f; f = coda.shift()) {
      if (!(await scarica(f[0], f[1])).giusto) throw new Error(`file non scaricato: ${f[0]}`);
      await passo?.();
    }
  };
  await Promise.all([fila(), fila(), fila()]);
}

async function stato() {
  const m = { fatti: ELENCO.length - (await mancanti(ELENCO)).length, totale: ELENCO.length };
  for (const c of await self.clients.matchAll()) c.postMessage(m);
}

let completamento = null;

self.addEventListener("install", (e) => {
  e.waitUntil(riempi(ELENCO.filter((f) => f[2])));
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const buone = new Set(ELENCO.map(([p, h]) => chiave(p, h)));
    const cache = await caches.open(CACHE);
    for (const r of await cache.keys()) if (!buone.has(r.url)) await cache.delete(r);
    await self.clients.claim();
  })());
});

self.addEventListener("message", (e) => {
  if (e.data === "attiva") e.waitUntil(self.skipWaiting());
  else if (e.data === "stato") e.waitUntil(stato());
  else if (e.data === "completa") {
    completamento ??= stato().then(() => riempi(ELENCO, stato)).catch(() => undefined).then(stato).finally(() => { completamento = null; });
    e.waitUntil(completamento);
  }
});

self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== BASE.origin || !u.pathname.startsWith(BASE.pathname)) return;
  const p = decodeURIComponent(u.pathname.slice(BASE.pathname.length)) || "index.html";
  const h = IMPRONTE.get(p);
  if (!h) return;                       // version.json e il resto passano dalla rete
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    return (await c.match(chiave(p, h))) ?? (await scarica(p, h)).risposta;
  })());
});
