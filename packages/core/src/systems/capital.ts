import type { Rules } from "../rules.js";
import type { Country } from "../types.js";

/**
 * ◇ Capitale politico del presidente (revisione del 22 dicembre 2026, `rules.capital`): una
 * riserva 0–`max` che cresce ogni mese con la popolarità e il LER e che ogni azione consuma.
 * Ripetere la stessa azione rende sempre meno: sullo stesso paese costa di più e riesce meno, e
 * qualunque sia il paese porta meno popolarità. Tutto in funzioni pure; lo stato sta nella
 * simulazione.
 */

/** Un'azione recente del giocatore. */
export interface RecentAction { code: number; target: number; day: number }

const recentOnes = (rules: Rules, recent: RecentAction[], day: number, code: number) =>
  recent.filter((r) => r.code === code && day - r.day < rules.capital.memoryDays);

/** Quante volte l'azione è già stata ordinata di recente contro questo paese. */
export const repeats = (rules: Rules, recent: RecentAction[], day: number, code: number, target: number): number =>
  recentOnes(rules, recent, day, code).filter((r) => r.target === target).length;

/** Capitale che entra ogni mese. */
export function monthlyCapital(rules: Rules, popularity: number, ler: number): number {
  const c = rules.capital;
  return c.monthly + c.perPopularity * popularity + c.perLer * ler;
}

/** Costo in capitale di un'azione, che cresce se la si ripete sullo stesso paese. */
export function capitalCost(rules: Rules, recent: RecentAction[], day: number, code: number, target: number): number {
  const c = rules.capital;
  return Math.round((c.cost[code] ?? 0) * (1 + c.repeatCost * repeats(rules, recent, day, code, target)));
}

/** Fattore della probabilità di successo di un'azione ripetuta sullo stesso paese (1: nessun calo). */
export const repeatChance = (rules: Rules, recent: RecentAction[], day: number, code: number, target: number): number =>
  rules.capital.enabled ? rules.capital.repeatChance ** repeats(rules, recent, day, code, target) : 1;

/**
 * Popolarità di un'azione: i guadagni calano a ogni ripetizione, contro chiunque, e un'azione
 * fallita non ne porta. Le perdite restano intere.
 */
export function repeatPopularity(rules: Rules, recent: RecentAction[], day: number, code: number, value: number, success: boolean): number {
  if (!rules.capital.enabled || value <= 0) return value;
  return success ? value * rules.capital.repeatPopularity ** recentOnes(rules, recent, day, code).length : 0;
}

/**
 * ◇ Quota della difesa rispetto all'inizio della partita, in rapporto al PIL (1: invariata).
 * Serve alle conseguenze di una difesa smantellata.
 */
export function defenseRatio(P: Country, referenceShare: number | undefined): number {
  const gdp = P.econPower * 1e5;
  return referenceShare && gdp > 0 ? P.milSpend / gdp / referenceShare : 1;
}
