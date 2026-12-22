import type { Rng } from "../rng.js";
import type { Difficulty, Rules } from "../rules.js";
import type { WorldState } from "../types.js";
import type { GameEvent, Report } from "../simulation.js";
import { restrained } from "./ai.js";
import { deterrent } from "./nuclear.js";
import { relationLevel } from "./relation.js";
import { warOf } from "./war.js";
import { allianceDeterrence } from "./alliances.js";

/** ◇ I tre livelli di difficoltà, dal più calmo. */
export const DIFFICULTIES: readonly Difficulty[] = ["calm", "historical", "turbulent"];

/** Coppia ostile scelta dal generatore di crisi. */
export interface CrisisPair {
  actor: number;
  target: number;
}

/**
 * ◇ Sceglie la coppia di una crisi (vedi `Rules.crises`): chi agisce non è il giocatore, ha
 * ambizione alta, truppe e un esercito non troppo più debole del bersaglio; il bersaglio confina,
 * non è il giocatore né un territorio dipendente, ha relazione bassa con chi agisce e nessuno dei
 * due è già in guerra. Le regole dell'IA (pace democratica, amicizia, deterrenza nucleare)
 * escludono la coppia, e una potenza nucleare non minaccia gli alleati del giocatore (la crisi
 * resta regionale). Se non c'è nessuna coppia si scende di un punto d'ambizione, poi si sale di
 * un punto di relazione. Peso: ambizione² × (quanto la relazione è bassa). null se non c'è.
 */
export function pickCrisisPair(w: WorldState, rules: Rules, rng: Rng, player: number): CrisisPair | null {
  const cr = rules.crises;
  const cs = w.countries;
  const ok = (i: number) => i !== player && cs[i]!.econPower > 0 && cs[i]!.controlledBy === i && !warOf(w, i);
  const allies = player >= 0 ? cs[player]!.team : 0;
  // se non c'è nessuna coppia, si allargano un poco ambizione e relazione
  for (const [minAmbition, maxRelation] of [[cr.minAmbition, cr.maxRelation], [cr.minAmbition - 1, cr.maxRelation], [cr.minAmbition - 1, cr.maxRelation + 1]] as const) {
    const options: { pair: CrisisPair; weight: number }[] = [];
    cs.forEach((A, a) => {
      if (!ok(a) || A.ambition < minAmbition || A.troops < 1000) return;
      for (const t of w.neighbours[a] ?? []) {
        if (!ok(t)) continue;
        const T = cs[t]!;
        if (A.milPower < cr.minStrengthRatio * T.milPower) continue;
        if (rules.ai.nuclearDeterrence && deterrent(T)) continue;
        // una crisi generata resta regionale: una potenza nucleare non minaccia gli alleati del giocatore
        if (allies && T.team === allies && deterrent(A)) continue;
        if (restrained(w, rules, a, t)) continue;
        const rel = relationLevel(w, rules, a, t, 0);
        if (rel > maxRelation) continue;
        options.push({ pair: { actor: a, target: t }, weight: A.ambition ** 2 * (maxRelation + 2 - rel) * allianceDeterrence(w, rules, a, t) });
      }
    });
    if (!options.length) continue;
    let pick = rng.next() * options.reduce((s, o) => s + o.weight, 0);
    for (const o of options) {
      pick -= o.weight;
      if (pick <= 0) return o.pair;
    }
    return options.at(-1)!.pair;
  }
  return null;
}

/**
 * ◇ Gli eventi di una crisi, dal giorno `day`: condanna, una seconda condanna o armi ai ribelli,
 * avviso CIA di un attacco in preparazione (e il giorno dopo la richiesta d'aiuto al giocatore),
 * truppe al confine e infine l'invasione (con probabilità `invasionChance`), un attacco
 * chirurgico (`strikeChance` delle altre) o le manovre militari. Come nel 1990 dell'originale, l'invasione
 * passa dalla coda: tira i suoi controlli e il giocatore può reagire prima.
 */
export function crisisEvents(rules: Rules, rng: Rng, pair: CrisisPair, day: number, invasionChance: number): GameEvent[] {
  const s = rules.crises.steps;
  const at = (r: [number, number]) => ({ day: day + rng.int(r[0], r[1]), hour: rng.int(0, 23) });
  const { actor, target } = pair;
  const events: GameEvent[] = [
    { kind: "action", actor, target, code: 6, ...at(s.condemnation) },
    { kind: "action", actor, target, code: rng.int(1, 2) === 1 ? 6 : 12, ...at(s.second) },
    { kind: "cia", actor, target, code: 21, ...at(s.warning) },
    { kind: "news", key: "troopsApproaching", actor, target, ...at(s.troops) },
  ];
  // il giorno dopo l'avviso il paese minacciato può chiedere aiuto al giocatore
  const warning = events[2]!;
  events.push({ kind: "appeal", actor, target, day: warning.day + 1, hour: rng.int(0, 23) });
  const end = at(s.invasion);
  if (rng.next() < invasionChance) events.push({ kind: "action", actor, target, code: 21, ...end });
  else if (rng.next() < rules.crises.strikeChance) events.push({ kind: "action", actor, target, code: 20, ...end });
  else events.push({ kind: "news", key: "militaryExercises", actor, target, ...end });
  return events;
}

/**
 * Notizie di tensione: quelle che rompono la quiete del generatore di crisi. Non contano i
 * disastri, le elezioni e le notizie di routine sul giocatore, che pure sono significative.
 */
export const TENSION_KEYS = new Set<Report["key"]>([
  "warStarted", "warWon", "warRepelled", "peaceNegotiated", "warJoined", "troopsApproaching", "militaryExercises",
  "nuclearStrike", "nuclearAlert", "ciaWarning", "regimeChange", "covertExposed",
  "ceasefire", "warTerritory", "warRegime", "liberated", "history",
]);

/**
 * ◇ La pace iniziale del livello di difficoltà: ogni paese attivo si sposta di `shift` (in
 * [1, 6]), e la pace mondiale si ricalcola come nel ciclo annuale (Σ pace·influenza/100).
 */
export function shiftPeace(w: WorldState, shift: number): void {
  if (!shift) return;
  let peace = 0;
  for (const c of w.countries) {
    if (c.econPower > 0) c.peace = Math.min(6, Math.max(1, c.peace + shift));
    peace += (c.peace * c.influence) / 100;
  }
  w.worldPeace = Math.min(Math.max(peace, 1), 6);
}
