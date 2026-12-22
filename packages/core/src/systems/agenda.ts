import type { Rng } from "../rng.js";
import type { Rules } from "../rules.js";
import type { WorldState } from "../types.js";
import { relationLevel } from "./relation.js";
import { nextElection, type Nation } from "./term.js";

/**
 * ◇ Agenda presidenziale (audit di dicembre 2026, sezione 7.8), modalità facoltativa: per ogni
 * mandato alcuni obiettivi misurabili, valutati il giorno delle elezioni, e un punteggio
 * storico. La partita finisce vinta alla fine dell'agenda (`Rules.agenda`).
 *
 * Obiettivi:
 *  - "growth": crescita media annua del nostro PIL nel mandato ≥ `rules.agenda.growth`;
 *  - "popularity": popolarità a fine mandato ≥ `rules.agenda.popularity`;
 *  - "peace": pace mondiale non più bassa dell'inizio del mandato, e nessuna guerra persa;
 *  - "allies": almeno `rules.agenda.allies` paesi in più nella nostra squadra;
 *  - "debt": debito in rapporto al PIL non più alto dell'inizio;
 *  - "rival": l'influenza del rivale (il paese ostile più influente) scende.
 */
export const OBJECTIVES = ["growth", "popularity", "peace", "allies", "debt", "rival"] as const;
export type ObjectiveId = (typeof OBJECTIVES)[number];

/** I valori all'inizio del mandato. */
export interface AgendaBaseline {
  day: number;
  gdp: number;
  worldPeace: number;
  allies: number;
  debtRatio: number;
  rival: number;
  rivalInfluence: number;
  warsLost: number;
}

export interface ObjectiveResult {
  id: ObjectiveId;
  achieved: boolean;
  /** Valore raggiunto e soglia, nelle unità dell'obiettivo (frazioni, punti, paesi). */
  value: number;
  target: number;
}

export interface TermResult {
  term: number;
  day: number;
  results: ObjectiveResult[];
  points: number;
}

export interface AgendaState {
  /** Mandato in corso (1 = quello all'avvio). */
  term: number;
  objectives: ObjectiveId[];
  baseline: AgendaBaseline;
  /** Giorno della fine dell'agenda (vittoria). */
  end: number;
  score: number;
  history: TermResult[];
}

/** Quello che serve all'agenda dello stato della partita. */
export interface AgendaContext {
  world: WorldState;
  rules: Rules;
  player: number;
  day: number;
  popularity: number;
  /** Debito del giocatore (negativo) in $. */
  debt: number;
  /** Guerre perse dal giocatore dall'inizio della partita. */
  warsLost: number;
  /** ◇ La scheda del paese e il suo prossimo voto; senza, valgono quelli degli Stati Uniti. */
  nation?: Nation;
  nextVote?: (day: number) => number;
}

const DAY_MS = 86_400_000;

/** Giorno della fine dell'agenda per una partita che comincia il giorno `start`; `vote`: il voto successivo, dal calendario del paese. */
export function agendaEnd(rules: Rules, start: number, vote: (day: number) => number = nextElection): number {
  const first = vote(start + 1);
  const second = vote(first + 1);
  const cap = Date.UTC(rules.agenda.endYear + 1, 0, 1) / DAY_MS;
  let end = rules.agenda.terms <= 1 ? first : second;
  if (cap < end) end = cap - start >= rules.agenda.minYears * 365 ? cap : first;
  return end;
}

const teamSize = (w: WorldState, player: number) => {
  const team = w.countries[player]!.team;
  return team ? w.countries.filter((c, i) => i !== player && c.econPower > 0 && c.team === team).length : 0;
};

/** Il rivale: il paese più influente fra quelli ostili (relazione ≤ 2), o fuori dalla nostra squadra. */
function rivalOf(w: WorldState, rules: Rules, player: number): number {
  const team = w.countries[player]!.team;
  let best = -1;
  let hostile = false;
  w.countries.forEach((c, i) => {
    if (i === player || !c.econPower || (team && c.team === team)) return;
    const h = relationLevel(w, rules, player, i, 0) <= 2;
    if (best < 0 || (h && !hostile) || (h === hostile && c.influence > w.countries[best]!.influence)) {
      best = i;
      hostile = h;
    }
  });
  return best;
}

function baseline(x: AgendaContext): AgendaBaseline {
  const { world: w, player } = x;
  const P = w.countries[player]!;
  const rival = rivalOf(w, x.rules, player);
  return {
    day: x.day, gdp: P.econPower, worldPeace: w.worldPeace, allies: teamSize(w, player),
    debtRatio: P.econPower ? -x.debt / (P.econPower * 1e5) : 0,
    rival, rivalInfluence: rival >= 0 ? w.countries[rival]!.influence : 0, warsLost: x.warsLost,
  };
}

/** Sceglie gli obiettivi di un mandato (senza ripetere, a caso). */
function choose(rules: Rules, rng: Rng, nation?: Nation): ObjectiveId[] {
  const pool = [...(nation?.objectives ?? OBJECTIVES)];
  const out: ObjectiveId[] = [];
  while (out.length < Math.min(rules.agenda.perTerm, pool.length)) out.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]!);
  return out;
}

export function startAgenda(x: AgendaContext, rng: Rng): AgendaState {
  return { term: 1, objectives: choose(x.rules, rng, x.nation), baseline: baseline(x), end: agendaEnd(x.rules, x.day, x.nextVote), score: 0, history: [] };
}

/** Come stanno andando gli obiettivi del mandato in corso. */
export function evaluate(a: AgendaState, x: AgendaContext): ObjectiveResult[] {
  const { world: w, player, rules } = x;
  const b = a.baseline;
  const P = w.countries[player]!;
  return a.objectives.map((id): ObjectiveResult => {
    switch (id) {
      case "growth": {
        const years = Math.max((x.day - b.day) / 365.25, 0.25);
        const value = b.gdp > 0 && P.econPower > 0 ? (P.econPower / b.gdp) ** (1 / years) - 1 : -1;
        const target = x.nation?.growthGoal ?? rules.agenda.growth;
        return { id, value, target, achieved: value >= target };
      }
      case "popularity":
        return { id, value: x.popularity, target: rules.agenda.popularity, achieved: x.popularity >= rules.agenda.popularity };
      case "peace": {
        const lost = x.warsLost > b.warsLost;
        return { id, value: w.worldPeace, target: b.worldPeace, achieved: !lost && w.worldPeace >= b.worldPeace - 0.05 };
      }
      case "allies": {
        const value = teamSize(w, player) - b.allies;
        return { id, value, target: rules.agenda.allies, achieved: value >= rules.agenda.allies };
      }
      case "debt": {
        const value = P.econPower ? -x.debt / (P.econPower * 1e5) : 0;
        return { id, value, target: b.debtRatio, achieved: value <= b.debtRatio };
      }
      case "rival": {
        const value = b.rival >= 0 ? w.countries[b.rival]!.influence : 0;
        return { id, value, target: b.rivalInfluence, achieved: b.rival < 0 || value < b.rivalInfluence };
      }
    }
  });
}

/**
 * Chiude il mandato: obiettivi raggiunti × punti, più la popolarità; poi gli obiettivi del
 * mandato nuovo. `share`: ◇ la parte di mandato davvero svolta, se si è votato prima (altrimenti
 * votare spesso farebbe punti). Restituisce il risultato del mandato chiuso.
 */
export function closeTerm(a: AgendaState, x: AgendaContext, rng: Rng, share = 1): TermResult {
  const results = evaluate(a, x);
  const points = Math.round((results.filter((r) => r.achieved).length * x.rules.agenda.points + Math.round(x.popularity)) * share);
  const out: TermResult = { term: a.term, day: x.day, results, points };
  a.history.push(out);
  a.score += points;
  a.term += 1;
  a.objectives = choose(x.rules, rng, x.nation);
  a.baseline = baseline(x);
  return out;
}
