/**
 * Salvataggi nel browser (localStorage). Il salvataggio registra la versione degli scenari: i
 * codici dei paesi nell'ordine del pacchetto, perché la partita usa gli indici dei paesi e dopo un
 * aggiornamento del sito gli indici potrebbero non coincidere più. Gli errori sono distinti, così
 * il giocatore sa che cosa è successo.
 */
import type { ScenarioPack, Simulation } from "@melchior/core";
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
    const g = JSON.parse(raw) as SavedGame;
    if ((g?.version !== 1 && g?.version !== 2) || !g.snapshot?.world?.countries || !g.setup) throw new Error();
    return g;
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

/** Salva la partita (le notizie più vecchie si scartano per stare nello spazio). Restituisce l'esito. */
export function scriviSalvataggio(sim: Simulation, setup: Setup, pack: ScenarioPack): boolean {
  const snapshot = sim.save();
  snapshot.reports = snapshot.reports.filter((r) => r.key !== "endOfMonth").slice(-300);
  try {
    const g: SavedGame = { version: 2, setup, scenario: impronta(pack), snapshot };
    localStorage.setItem(SAVE_KEY, JSON.stringify(g));
    return true;
  } catch {
    return false;
  }
}
