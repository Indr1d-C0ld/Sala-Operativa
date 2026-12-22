import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { afterAll, describe, expect, it } from "vitest";
import { elencoFile, serviceWorker } from "../vite.config.js";

const modello = readFileSync(resolve(import.meta.dirname, "../sw.js"), "utf8");
const BASE = "https://esempio.test/gioco/";
const hash = (t: string) => createHash("sha256").update(t).digest("hex").slice(0, 16);

/** Un browser finto quanto basta: una cache, un server e gli eventi del service worker. */
function browser(server: Map<string, string>, archivio: Map<string, Response>) {
  const stato = { rete: true, richieste: [] as string[], messaggi: [] as { fatti: number; totale: number }[] };
  const cache = {
    match: async (k: string) => archivio.get(k)?.clone(),
    put: async (k: string, r: Response) => void archivio.set(k, r),
    keys: async () => [...archivio.keys()].map((url) => ({ url })),
    delete: async (r: { url: string }) => archivio.delete(r.url),
  };
  const installa = (elenco: [string, string, 0 | 1][]) => {
    const gestori = new Map<string, (e: any) => void>();
    const self = {
      location: { href: `${BASE}sw.js` },
      addEventListener: (n: string, f: (e: any) => void) => gestori.set(n, f),
      clients: { matchAll: async () => [{ postMessage: (m: any) => stato.messaggi.push(m) }], claim: async () => undefined },
      skipWaiting: async () => undefined,
    };
    const fetch = async (url: string) => {
      if (!stato.rete) throw new TypeError("rete");
      const p = url.slice(BASE.length);
      stato.richieste.push(p);
      const t = server.get(p);
      return t === undefined ? new Response("", { status: 404 }) : new Response(t);
    };
    runInNewContext(serviceWorker(modello, elenco), { self, caches: { open: async () => cache }, fetch, crypto, URL, Response });
    const evento = async (n: string, extra: object = {}) => {
      let p: Promise<unknown> | undefined;
      gestori.get(n)!({ waitUntil: (x: Promise<unknown>) => { p = x; }, respondWith: (x: Promise<unknown>) => { p = x; }, ...extra });
      return p === undefined ? undefined : await p;
    };
    const chiedi = async (p: string) => (await evento("fetch", { request: { method: "GET", url: BASE + p } })) as Response | undefined;
    return { evento, chiedi };
  };
  return { stato, installa };
}

describe("gioco senza rete", () => {
  const dir = mkdtempSync(join(tmpdir(), "sala-operativa-"));
  afterAll(() => rmSync(dir, { recursive: true }));

  it("l'elenco ha tutti i file della build; scenari e musica vengono dopo", () => {
    mkdirSync(join(dir, "scenarios"));
    for (const [p, t] of [["index.html", "a"], ["sw.js", "b"], ["version.json", "c"], ["scenarios/1990.json", "d"]]) writeFileSync(join(dir, p!), t!);
    expect(elencoFile(dir)).toEqual([["index.html", hash("a"), 1], ["scenarios/1990.json", hash("d"), 0]]);
  });

  it("dopo l'installazione e il completamento si gioca senza rete", async () => {
    const server = new Map([["index.html", "pagina"], ["scenarios/1990.json", "mondo"]]);
    const b = browser(server, new Map());
    const sw = b.installa([["index.html", hash("pagina"), 1], ["scenarios/1990.json", hash("mondo"), 0]]);
    await sw.evento("install");
    expect(b.stato.richieste).toEqual(["index.html"]);
    await sw.evento("message", { data: "completa" });
    expect(b.stato.messaggi.at(-1)).toEqual({ fatti: 2, totale: 2 });
    b.stato.rete = false;
    expect(await (await sw.chiedi("?lang=en"))!.text()).toBe("pagina");
    expect(await (await sw.chiedi("scenarios/1990.json"))!.text()).toBe("mondo");
    expect(await sw.chiedi("version.json")).toBeUndefined();
  });

  it("una versione nuova scarica solo i file cambiati, e la vecchia resta intera finché non cede il posto", async () => {
    const server = new Map([["index.html", "uno"], ["carta.bin", "carta"]]);
    const b = browser(server, new Map());
    const v1 = b.installa([["carta.bin", hash("carta"), 1], ["index.html", hash("uno"), 1]]);
    await v1.evento("install");
    server.set("index.html", "due");
    b.stato.richieste.length = 0;
    const v2 = b.installa([["carta.bin", hash("carta"), 1], ["index.html", hash("due"), 1]]);
    await v2.evento("install");
    expect(b.stato.richieste).toEqual(["index.html"]);
    expect(await (await v1.chiedi(""))!.text()).toBe("uno");
    await v2.evento("activate");
    expect(await (await v2.chiedi(""))!.text()).toBe("due");
  });

  it("un file diverso da quello atteso non entra nella cache e l'installazione fallisce", async () => {
    const archivio = new Map<string, Response>();
    const b = browser(new Map([["index.html", "pagina di accesso del wifi"]]), archivio);
    const sw = b.installa([["index.html", hash("pagina"), 1]]);
    await expect(sw.evento("install")).rejects.toThrow();
    expect(archivio.size).toBe(0);
  });
});
