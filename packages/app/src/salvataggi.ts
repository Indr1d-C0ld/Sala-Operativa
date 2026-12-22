/**
 * La partita in corso, salvata nel browser (localStorage), e il formato di tutte le partite salvate:
 * quelle conservate nei posti (archivio.ts) e quelle su file sono uguali a questa. Il salvataggio registra la versione degli scenari: i
 * codici dei paesi nell'ordine del pacchetto, perché la partita usa gli indici dei paesi e dopo un
 * aggiornamento del sito gli indici potrebbero non coincidere più. Gli errori sono distinti, così
 * il giocatore sa che cosa è successo.
 */
import { DIFFICULTIES, Simulation, type Difficulty, type Rules, type ScenarioPack } from "@melchior/core";
import { classicRules } from "@melchior/data";
import type { Setup } from "./stato.js";

const SAVE_KEY = "melchior-partita";

export interface SavedGame {
  version: 1 | 2;
  setup: Setup;
  /** Impronta degli scenari (versione 2): anno, numero e hash dei codici dei paesi. */
  scenario?: string;
  snapshot: ReturnType<Simulation["save"]>;
}

export type ErroreCaricamento =
  | "nessuno"          // nessuna partita salvata
  | "illeggibile"      // il salvataggio c'è ma non si legge
  | "scenario"         // lo scenario dell'anno non c'è sul server
  | "rete"             // rete o server non raggiungibili
  | "incompatibile"    // salvataggio fatto con un'altra versione degli scenari
  | "file"             // il file scelto non è una partita di Sala Operativa
  | "archivio"         // l'archivio delle partite conservate non è disponibile o è pieno
  | "interno";         // errore inatteso nel ricostruire la partita

export class ErroreGioco extends Error {
  constructor(readonly tipo: ErroreCaricamento, dettaglio?: string) {
    super(dettaglio ?? tipo);
  }
}

/** Impronta di un pacchetto: anno, numero di paesi e hash FNV-1a dei codici in ordine. */
export function impronta(p: Pick<ScenarioPack, "year" | "countries">): string {
  let h = 0x811c9dc5;
  for (const c of p.countries) {
    for (const ch of `${c.code},`) {
      h ^= ch.charCodeAt(0);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
  }
  return `${p.year}:${p.countries.length}:${h.toString(16)}`;
}

/** Il salvataggio si accorda con il pacchetto? Gli indici dei paesi devono avere gli stessi codici. */
export function compatibile(g: SavedGame, p: ScenarioPack): boolean {
  if (g.scenario) return g.scenario === impronta(p);
  const cs = g.snapshot.world.countries;
  return cs.length === p.countries.length && cs.every((c, i) => c.key === p.countries[i]?.code);
}

const oggetto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const intero = (x: unknown, da: number, a: number): x is number => Number.isInteger(x) && (x as number) >= da && (x as number) <= a;

/**
 * Controlla la forma di una partita letta dal browser o da un file e ne tiene solo i campi noti.
 * Lancia un errore se non è una partita di Sala Operativa.
 */
export function controlla(x: unknown): SavedGame {
  if (!oggetto(x) || (x["version"] !== 1 && x["version"] !== 2)) throw new Error("versione");
  const { setup: s, snapshot: n, scenario } = x;
  if (!oggetto(s) || !intero(s["year"], 1990, 2026) || !intero(s["seed"], 0, Number.MAX_SAFE_INTEGER) || !intero(s["drift"], 0, 4)) throw new Error("scelte");
  if (!oggetto(n) || !intero(n["day"], 7305, 200_000) || !Number.isFinite(n["rng"]) || !Array.isArray(n["reports"]) || !Array.isArray(n["queue"])) throw new Error("stato");
  const w = n["world"];
  if (!oggetto(w) || !["regions", "regionState", "neighbours", "donors", "teamLeaders"].every((k) => Array.isArray(w[k])) || !oggetto(w["totals"])) throw new Error("mondo");
  const paesi = w["countries"];
  if (!Array.isArray(paesi) || !paesi.length || !paesi.every((c) => oggetto(c) && typeof c["key"] === "string")) throw new Error("paesi");
  if (!intero(n["player"], -1, paesi.length - 1)) throw new Error("giocatore");
  const setup: Setup = { year: s["year"], seed: s["seed"], drift: s["drift"], elections: s["elections"] !== false };
  for (const k of ["disasters", "storia", "agenda", "classicWarTick"] as const) if (typeof s[k] === "boolean") setup[k] = s[k];
  if (DIFFICULTIES.includes(s["difficulty"] as Difficulty)) setup.difficulty = s["difficulty"] as Difficulty;
  // le partite di prima dei paesi giocabili non lo dicono: sono americane
  const paese = s["paese"];
  if (paese !== undefined) {
    if (typeof paese !== "string" || !Object.hasOwn(classicRules.nations, paese)) throw new Error("paese");
    setup.paese = paese;
  }
  if (n["nation"] !== undefined && typeof n["nation"] !== "string") throw new Error("paese");
  for (const k of ["voteAnchor", "earlyVote", "lastConfidence", "lastProtest", "lastRivalOffer", "lastOrbit"]) if (n[k] !== undefined && n[k] !== null && !intero(n[k], 0, 200_000)) throw new Error("voto");
  if (n["rivalStage"] !== undefined && !intero(n["rivalStage"], 0, 2)) throw new Error("avversario");
  const andati = n["orbitGone"];
  if (andati !== undefined && !(Array.isArray(andati) && andati.length < 50 && andati.every((c) => typeof c === "string"))) throw new Error("vicini");
  return { version: x["version"], setup, ...(typeof scenario === "string" ? { scenario } : {}), snapshot: n as unknown as SavedGame["snapshot"] };
}

/** Legge il salvataggio; null se non c'è, ErroreGioco("illeggibile") se è rovinato. */
export function leggiSalvataggio(): SavedGame | null {
  let raw: string | null;
  try {
    raw = localStorage.getItem(SAVE_KEY);
  } catch {
    throw new ErroreGioco("illeggibile");
  }
  if (!raw) return null;
  try {
    return controlla(JSON.parse(raw));
  } catch {
    throw new ErroreGioco("illeggibile");
  }
}

/** Data della partita salvata, o null; non lancia errori. */
export function giornoSalvato(): number | null {
  try {
    return leggiSalvataggio()?.snapshot.day ?? null;
  } catch {
    return null;
  }
}

/** La partita com'è adesso, pronta da salvare (le notizie più vecchie si scartano per stare nello spazio). */
export function fotografa(sim: Simulation, setup: Setup, pack: ScenarioPack): SavedGame {
  const snapshot = sim.save();
  snapshot.reports = snapshot.reports.filter((r) => r.key !== "endOfMonth").slice(-300);
  return { version: 2, setup, scenario: impronta(pack), snapshot };
}

/** Scrive la partita in corso nel browser. Restituisce l'esito. */
export function scriviSalvataggio(g: SavedGame): boolean {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(g));
    return true;
  } catch {
    return false;
  }
}

/** Quello che l'elenco delle partite mostra senza rileggere tutto il salvataggio. */
export interface Scheda {
  /** Data di gioco (giorni dal 1970) e momento vero del salvataggio (ms). */
  giorno: number;
  salvata: number;
  anno: number;
  difficolta: Difficulty;
  /** ◇ Paese guidato; manca nelle schede più vecchie, tutte americane. */
  paese?: string;
  popolarita: number | null;
  finita: boolean;
  /** Impronta dello stato: due copie della stessa partita allo stesso punto hanno la stessa firma. */
  firma: string;
}

export function schedaDi(g: SavedGame, salvata: number): Scheda {
  const n = g.snapshot;
  let h = 0x811c9dc5;
  const testo = JSON.stringify([g.setup.year, g.setup.seed, n.day, n.rng, n.world, n.budget, n.capital, n.pending]);
  for (let k = 0; k < testo.length; k++) h = Math.imul(h ^ testo.charCodeAt(k), 0x01000193) >>> 0;
  return {
    giorno: n.day, salvata, anno: g.setup.year, difficolta: g.setup.difficulty ?? "historical", paese: g.setup.paese ?? "US",
    popolarita: n.budget ? Math.round(n.budget.popularity) : null, finita: !!n.gameOver, firma: h.toString(16),
  };
}

// ---- file ----
/** Oltre questa misura un file non è una partita (una vera pesa mezzo megabyte). */
export const FILE_MASSIMO = 20_000_000;
const FORMATO = "sala-operativa";

export const nomeFile = (g: SavedGame): string =>
  `sala-operativa-${g.setup.year}-${new Date(g.snapshot.day * 86_400_000).toISOString().slice(0, 10)}.json`;

export const inFile = (g: SavedGame): string => JSON.stringify({ formato: FORMATO, ...g });

/**
 * Legge una partita da un file. Un file può venire da chiunque: oltre alla forma si prova a
 * ricostruire la partita e a farla avanzare di un giorno, su una copia. ErroreGioco("file") se non va.
 */
export function daFile(testo: string, rules: Rules): SavedGame {
  try {
    const x: unknown = JSON.parse(testo);
    if (!oggetto(x) || x["formato"] !== FORMATO) throw new Error("formato");
    const g = controlla(x);
    const sim = Simulation.load(g.snapshot, rules);
    if (!sim.pending && !sim.gameOver) sim.advanceDay();
    if (!sim.world.countries.every((c) => Number.isFinite(c.econPower) && Number.isFinite(c.population))) throw new Error("valori");
    return g;
  } catch (e) {
    throw new ErroreGioco("file", String(e));
  }
}
