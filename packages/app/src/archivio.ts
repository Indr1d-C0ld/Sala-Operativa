/**
 * Le partite conservate: otto posti in IndexedDB, che ha molto più spazio di localStorage (una
 * partita pesa mezzo megabyte). Le schede stanno a parte, così l'elenco si apre senza rileggere le
 * partite. Ogni errore dell'archivio diventa ErroreGioco("archivio").
 */
import { ErroreGioco, controlla, schedaDi, type SavedGame, type Scheda } from "./salvataggi.js";

export const POSTI = 8;
const PARTITE = "partite";
const SCHEDE = "schede";

let aperto: Promise<IDBDatabase> | null = null;
function apriArchivio(): Promise<IDBDatabase> {
  aperto ??= new Promise<IDBDatabase>((si, no) => {
    const r = indexedDB.open("sala-operativa", 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore(PARTITE);
      r.result.createObjectStore(SCHEDE);
    };
    r.onsuccess = () => {
      // un'altra scheda del browser con una versione più nuova del gioco deve poter aggiornare
      r.result.onversionchange = () => {
        r.result.close();
        aperto = null;
      };
      si(r.result);
    };
    r.onerror = () => no(r.error ?? new Error("archivio"));
    r.onblocked = () => no(new Error("archivio bloccato"));
  }).catch((e: unknown) => {
    aperto = null;
    throw e;
  });
  return aperto;
}

/** Una transazione: finisce bene solo quando i dati sono scritti davvero. */
async function transazione<T>(modo: IDBTransactionMode, fai: (t: IDBTransaction) => IDBRequest<T>): Promise<T> {
  try {
    const db = await apriArchivio();
    return await new Promise<T>((si, no) => {
      const t = db.transaction([PARTITE, SCHEDE], modo);
      const r = fai(t);
      t.oncomplete = () => si(r.result);
      t.onabort = t.onerror = () => no(t.error ?? r.error ?? new Error("archivio"));
    });
  } catch (e) {
    throw new ErroreGioco("archivio", String(e));
  }
}

/** Le schede dei posti, nell'ordine; `undefined` dove il posto è libero. */
export async function elencoPosti(): Promise<(Scheda | undefined)[]> {
  const out: (Scheda | undefined)[] = Array.from({ length: POSTI }, () => undefined);
  const chiavi: IDBValidKey[] = [];
  const schede = await transazione<Scheda[]>("readonly", (t) => {
    const s = t.objectStore(SCHEDE);
    s.getAllKeys().onsuccess = (e) => chiavi.push(...(e.target as IDBRequest<IDBValidKey[]>).result);
    return s.getAll() as IDBRequest<Scheda[]>;
  });
  chiavi.forEach((k, i) => {
    if (typeof k === "number" && k >= 0 && k < POSTI) out[k] = schede[i];
  });
  return out;
}

export async function leggiPosto(k: number): Promise<SavedGame> {
  const x = await transazione<unknown>("readonly", (t) => t.objectStore(PARTITE).get(k));
  if (x === undefined) throw new ErroreGioco("nessuno");
  try {
    return controlla(x);
  } catch {
    throw new ErroreGioco("illeggibile");
  }
}

export async function scriviPosto(k: number, g: SavedGame): Promise<void> {
  const scheda = schedaDi(g, Date.now());
  await transazione("readwrite", (t) => {
    t.objectStore(SCHEDE).put(scheda, k);
    return t.objectStore(PARTITE).put(g, k);
  });
}

export async function liberaPosto(k: number): Promise<void> {
  await transazione("readwrite", (t) => {
    t.objectStore(SCHEDE).delete(k);
    return t.objectStore(PARTITE).delete(k);
  });
}
