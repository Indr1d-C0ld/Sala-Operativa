import type { Rules } from "../rules.js";
import type { War, WarAim, WorldState } from "../types.js";
import type { GameEvent } from "../simulation.js";
import { startWar } from "./war.js";

/**
 * Sceneggiature storiche (audit di dicembre 2026, sezione 7.2). Sono il meccanismo
 * dell'originale: lo scenario del 1990 ha in QUEUE.0 31 eventi iracheni in 17 mesi (condanne,
 * avvisi CIA, invasioni del Kuwait, dell'Arabia Saudita, della Giordania e di Israele) e in
 * CONFLICT.0 la guerra fra Somalia ed Etiopia già in corso. Gli eventi passano dalla stessa coda
 * del turno IA: tirano i dadi, rispettano le regole (deterrenza, fattibilità, truppe vicine) e
 * prima di un'invasione il giocatore può reagire. Le sceneggiature sono dati
 * (`packages/data/src/sceneggiature.ts`), con i codici dei paesi del Factbook.
 */
export interface ScriptEvent {
  /** Data ISO, con l'ora facoltativa: "1990-08-03" o "1990-08-03T00". */
  date: string;
  /**
   * "action": un'azione (codice `code`) di `actor` contro `target`; "cia": avviso CIA di
   * un'operazione (`code` 14–16) o di un attacco in preparazione (altri codici); "troops": truppe
   * al confine; "exercises": manovre militari al confine.
   */
  kind: "action" | "cia" | "troops" | "exercises";
  actor: string;
  target: string;
  code?: number;
  /** ◇ È la risposta a quello che ha fatto questo paese: se lo guida il giocatore, non arriva. */
  because?: string;
}

/** Guerra già in corso all'avvio, con la forza dei due lati (%). */
export interface ScriptWar {
  attacker: string;
  defender: string;
  /** Inizio della guerra (anche prima della partita): conta per i giorni di guerra. */
  since: string;
  strength?: [number, number];
  /**
   * Fattori della spesa militare dei due lati nella guerra (non del paese): per esempio gli aiuti
   * militari esteri di chi difende, che il Factbook non conta.
   */
  spending?: [number, number];
  /** ◇ Avanzata di chi attacca all'avvio, 0–100, e il suo obiettivo (`rules.front`). */
  front?: number;
  aim?: WarAim;
}

export interface Script {
  /** Anno di partenza a cui si applica. */
  year: number;
  wars: ScriptWar[];
  events: ScriptEvent[];
}

const DAY_MS = 86_400_000;

/** Giorno (dal 1970) e ora di una data della sceneggiatura. */
export function scriptTime(date: string): { day: number; hour: number } {
  const [d, h] = date.split("T");
  const [y, m, g] = d!.split("-").map(Number);
  const t = Date.UTC(y!, (m ?? 1) - 1, g ?? 1, Number(h ?? 0));
  return { day: Math.floor(t / DAY_MS), hour: Number(h ?? 0) };
}

/**
 * Applica una sceneggiatura a un mondo appena generato: le guerre in corso si aprono subito,
 * gli eventi dal giorno `today` in poi tornano da mettere in coda. Paesi assenti o inattivi
 * nell'anno (o con la deriva) fanno saltare l'evento.
 */
export function resolveScript(w: WorldState, rules: Rules, script: Script, today: number, player = -1): { events: GameEvent[]; wars: War[] } {
  const index = new Map(w.countries.map((c, i) => [c.key, i]));
  const active = (k: string) => {
    const i = index.get(k);
    return i !== undefined && w.countries[i]!.econPower > 0 ? i : undefined;
  };
  const wars: War[] = [];
  for (const s of script.wars) {
    const a = active(s.attacker);
    const t = active(s.defender);
    if (a === undefined || t === undefined) continue;
    const war = startWar(w, rules, a, t, today, s.aim);
    war.start = Math.min(today, scriptTime(s.since).day);
    if (s.strength) [war.sides[0].strength, war.sides[1].strength] = s.strength;
    if (s.spending) s.spending.forEach((f, k) => { war.sides[k as 0 | 1].spending *= f; });
    if (s.front !== undefined && war.front !== undefined) {
      war.front = s.front;
      war.track = [s.front];
    }
    wars.push(war);
  }
  const events: GameEvent[] = [];
  for (const e of script.events) {
    const actor = active(e.actor);
    const target = active(e.target);
    const { day, hour } = scriptTime(e.date);
    if (actor === undefined || target === undefined || day < today) continue;
    if (player >= 0 && (actor === player || (e.because && active(e.because) === player))) continue;
    if (e.kind === "action") events.push({ kind: "action", actor, target, code: e.code ?? 6, day, hour });
    else if (e.kind === "cia") events.push({ kind: "cia", actor, target, code: e.code ?? 21, day, hour });
    else events.push({ kind: "news", key: e.kind === "troops" ? "troopsApproaching" : "militaryExercises", actor, target, day, hour });
  }
  return { events, wars };
}
