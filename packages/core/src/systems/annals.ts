import type { Rules } from "../rules.js";
import type { WorldState } from "../types.js";
import { relationLevel } from "./relation.js";

/**
 * ◇ Annali della presidenza (audit di dicembre 2026, sezione 7.6): un rapporto per ogni anno di
 * gioco e il consuntivo di fine partita. Il nucleo raccoglie i numeri; l'interfaccia li mette in
 * pagina con ▲▼.
 */

/** Cause dei cambi di popolarità del giocatore. */
export const POPULARITY_CAUSES = ["economy", "actions", "wars", "scandals", "crises"] as const;
export type PopularityCause = (typeof POPULARITY_CAUSES)[number];

/** Livelli di relazione con il giocatore: amici da 5 in su, nemici fino a 2. */
const FRIEND = 5;
const ENEMY = 2;

/** Lo stato all'apertura di un anno (o della partita). */
export interface YearOpen {
  day: number;
  popularity: number;
  /** PIL del giocatore in $. */
  gdp: number;
  worldGdp: number;
  worldPeace: number;
  friends: number[];
  enemies: number[];
}

/** I conteggi durante l'anno. */
export interface YearTally {
  causes: Record<PopularityCause, number>;
  warsStarted: number;
  warsEnded: number;
  /** Guerre vinte e perse dal giocatore. */
  warsWon: number;
  warsLost: number;
  regimes: number[];
  nuclear: number;
  /** Notizie di crisi. */
  crises: number;
}

export interface YearReport {
  /** Anno del calendario, o della frazione di anno se la partita finisce prima. */
  year: number;
  from: number;
  to: number;
  popularity: [number, number];
  causes: Record<PopularityCause, number>;
  gdp: [number, number];
  worldGdp: [number, number];
  worldPeace: [number, number];
  warsStarted: number;
  warsEnded: number;
  warsWon: number;
  warsLost: number;
  /** Guerre in corso alla chiusura. */
  warsActive: number;
  /** Paesi dove è caduto un regime (anche più volte). */
  regimes: number[];
  nuclear: number;
  crises: number;
  friends: [number, number];
  enemies: [number, number];
  /** I più influenti fra i nuovi amici, i nuovi nemici e gli amici perduti (al più 3 ciascuno). */
  newFriends: number[];
  newEnemies: number[];
  lostFriends: number[];
}

const worldGdp = (w: WorldState) => w.countries.reduce((s, c) => s + c.econPower, 0) * 1e5;

/** Amici e nemici del giocatore (indici dei paesi attivi). */
function relations(w: WorldState, rules: Rules, player: number): { friends: number[]; enemies: number[] } {
  const friends: number[] = [];
  const enemies: number[] = [];
  if (player < 0) return { friends, enemies };
  w.countries.forEach((c, i) => {
    if (i === player || !c.econPower || c.controlledBy !== i) return;
    const r = relationLevel(w, rules, player, i, 0);
    if (r >= FRIEND) friends.push(i);
    else if (r <= ENEMY) enemies.push(i);
  });
  return { friends, enemies };
}

export function openYear(w: WorldState, rules: Rules, player: number, popularity: number, day: number): YearOpen {
  return {
    day, popularity, gdp: player >= 0 ? w.countries[player]!.econPower * 1e5 : 0, worldGdp: worldGdp(w),
    worldPeace: w.worldPeace, ...relations(w, rules, player),
  };
}

export function emptyTally(): YearTally {
  return {
    causes: { economy: 0, actions: 0, wars: 0, scandals: 0, crises: 0 },
    warsStarted: 0, warsEnded: 0, warsWon: 0, warsLost: 0, regimes: [], nuclear: 0, crises: 0,
  };
}

/** I più influenti di `xs`, al più `n`. */
const top = (w: WorldState, xs: number[], n = 3) => [...xs].sort((a, b) => w.countries[b]!.influence - w.countries[a]!.influence).slice(0, n);

export function closeYear(o: YearOpen, t: YearTally, w: WorldState, rules: Rules, player: number, popularity: number, day: number): YearReport {
  const now = relations(w, rules, player);
  const was = { friends: new Set(o.friends), enemies: new Set(o.enemies) };
  const is = { friends: new Set(now.friends) };
  return {
    year: new Date(o.day * 86_400_000).getUTCFullYear(),
    from: o.day, to: day,
    popularity: [o.popularity, popularity],
    causes: { ...t.causes },
    gdp: [o.gdp, player >= 0 ? w.countries[player]!.econPower * 1e5 : 0],
    worldGdp: [o.worldGdp, worldGdp(w)],
    worldPeace: [o.worldPeace, w.worldPeace],
    warsStarted: t.warsStarted, warsEnded: t.warsEnded, warsWon: t.warsWon, warsLost: t.warsLost,
    warsActive: w.wars.length,
    regimes: [...t.regimes], nuclear: t.nuclear, crises: t.crises,
    friends: [o.friends.length, now.friends.length],
    enemies: [o.enemies.length, now.enemies.length],
    newFriends: top(w, now.friends.filter((i) => !was.friends.has(i))),
    newEnemies: top(w, now.enemies.filter((i) => !was.enemies.has(i))),
    lostFriends: top(w, o.friends.filter((i) => !is.friends.has(i) && w.countries[i]!.econPower > 0)),
  };
}

/** Consuntivo di più anni: dal primo all'ultimo, con le somme dei conteggi. */
export function summarize(reports: YearReport[]): YearReport | null {
  const first = reports[0];
  const last = reports.at(-1);
  if (!first || !last) return null;
  const sum = (f: (r: YearReport) => number) => reports.reduce((s, r) => s + f(r), 0);
  const causes = { economy: 0, actions: 0, wars: 0, scandals: 0, crises: 0 };
  for (const r of reports) for (const k of POPULARITY_CAUSES) causes[k] += r.causes[k];
  const regimes = reports.flatMap((r) => r.regimes);
  const uniq = (xs: number[]) => [...new Set(xs)];
  return {
    year: first.year, from: first.from, to: last.to,
    popularity: [first.popularity[0], last.popularity[1]], causes,
    gdp: [first.gdp[0], last.gdp[1]], worldGdp: [first.worldGdp[0], last.worldGdp[1]],
    worldPeace: [first.worldPeace[0], last.worldPeace[1]],
    warsStarted: sum((r) => r.warsStarted), warsEnded: sum((r) => r.warsEnded),
    warsWon: sum((r) => r.warsWon), warsLost: sum((r) => r.warsLost), warsActive: last.warsActive,
    regimes, nuclear: sum((r) => r.nuclear), crises: sum((r) => r.crises),
    friends: [first.friends[0], last.friends[1]], enemies: [first.enemies[0], last.enemies[1]],
    newFriends: uniq(reports.flatMap((r) => r.newFriends)).slice(0, 3),
    newEnemies: uniq(reports.flatMap((r) => r.newEnemies)).slice(0, 3),
    lostFriends: uniq(reports.flatMap((r) => r.lostFriends)).slice(0, 3),
  };
}
