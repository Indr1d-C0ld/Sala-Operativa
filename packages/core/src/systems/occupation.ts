import type { Rng } from "../rng.js";
import type { Rules } from "../rules.js";
import type { Occupation, WorldState } from "../types.js";
import { shiftOpinion } from "./memory.js";

/**
 * ◇ Occupazione, resistenza e liberazione (`rules.occupation`, fase 3 della revisione del 22
 * dicembre 2026). Un paese conquistato resta inattivo come nell'annessione dell'originale, ma il
 * mondo ricorda che cos'era (`WorldState.occupations`): la resistenza cresce, logora chi occupa, e
 * può rifare lo stato. Lo stesso succede se una guerra di liberazione caccia l'occupante, se
 * l'occupante se ne va o se viene a sua volta conquistato.
 */
const clamp = (x: number, lo: number, hi: number) => Math.min(Math.max(x, lo), hi);

export const occupationOf = (w: WorldState, t: number): Occupation | undefined => w.occupations?.find((o) => o.country === t);

/** Paesi occupati da `i`. */
export const occupiedBy = (w: WorldState, i: number): Occupation[] => (w.occupations ?? []).filter((o) => o.occupier === i);

/** Una tregua fra due paesi, che li tiene lontani dalla guerra fino al giorno `until`. */
export function addTruce(w: WorldState, a: number, b: number, until: number): void {
  w.truces = [...(w.truces ?? []).filter((x) => !(x.a === a && x.b === b) && !(x.a === b && x.b === a)), { a, b, until }];
}

export const inTruce = (w: WorldState, a: number, b: number): boolean => (w.truces ?? []).some((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));

/** Il paese `t` torna indipendente: riprende abitanti, petrolio, parte dell'economia e un piccolo esercito. */
export function liberate(w: WorldState, rules: Rules, t: number, day: number): Occupation | undefined {
  const o = occupationOf(w, t);
  if (!o) return undefined;
  w.occupations = w.occupations!.filter((x) => x !== o);
  const T = w.countries[t]!;
  const O = w.countries[o.occupier]!;
  const k = o.keep;
  const econ = Math.min(k.econPower * rules.occupation.recover, Math.max(O.econPower * 0.6, 0));
  const people = Math.min(k.population, O.population * 0.8);
  const spend = Math.min(k.milSpend * 0.5, O.milSpend * 0.5);
  O.econPower -= econ;
  O.population -= people;
  O.milSpend -= spend;
  const oil = Math.min(k.oil, O.oil ?? 0);
  if (oil) { O.oil = (O.oil ?? 0) - oil; T.oil = oil; }
  T.econPower = Math.max(econ, 1);
  T.population = Math.round(people);
  T.milSpend = spend;
  T.troops = Math.round(Math.max(k.troops * 0.4, people * 0.001));
  T.ideology = k.ideology;
  T.ethic = k.ethic;
  T.ambition = k.ambition;
  T.controlledBy = t;
  T.team = 0;
  T.ler = 0.55;
  T.outcry = 15;
  T.repression = 2;
  T.peace = 3.5;
  T.gdpGrowth = 0.03;
  // finché il ciclo annuale non ricalcola tutto, le quote seguono l'economia e l'esercito
  T.pcGnp = T.population ? (T.econPower * 1e5) / T.population : 0;
  T.milCapital = O.milCapital * 0.8;
  T.milPower = Math.max(1, T.milCapital * T.troops);
  T.milShare = w.totals.milPower ? (100 * T.milPower) / w.totals.milPower : 0;
  T.econShare = w.totals.econPower ? (100 * T.econPower) / w.totals.econPower : 0;
  T.influence = (T.milShare + T.econShare) / 2;
  shiftOpinion(w, t, o.occupier, -80);
  addTruce(w, o.occupier, t, day + rules.front.truceDays);
  return o;
}

/** Le armi ai ribelli arrivano alla resistenza di `t`. */
export function armResistance(w: WorldState, rules: Rules, t: number): void {
  const o = occupationOf(w, t);
  if (o) o.resistance = Math.min(100, o.resistance + rules.occupation.arms);
}

/** Quanto bene l'occupante controlla il paese, 0–1: soldati in rapporto agli abitanti. */
export function garrison(w: WorldState, rules: Rules, o: Occupation): number {
  const people = occupiedBy(w, o.occupier).reduce((s, x) => s + x.keep.population, 0);
  // metà dell'esercito resta comunque a difesa del paese
  return clamp((w.countries[o.occupier]!.troops * 0.5) / Math.max(1, (people / 1000) * rules.occupation.garrison), 0, 1);
}

/** Fine mese: la resistenza si muove, logora l'occupante e qualche volta vince. Restituisce i paesi che si liberano. */
export function monthlyOccupations(w: WorldState, rules: Rules, rng: Rng, day: number): Occupation[] {
  const free: Occupation[] = [];
  const R = rules.occupation;
  if (w.truces) w.truces = w.truces.filter((x) => x.until > day);
  for (const o of [...(w.occupations ?? [])]) {
    const O = w.countries[o.occupier]!;
    if (!O.econPower) continue;
    const control = garrison(w, rules, o);
    const fighting = w.wars.some((x) => x.theater !== o.country && x.sides.some((s) => s.countries.includes(o.occupier)));
    const years = (day - o.since) / 365;
    const move = R.growth + (o.keep.ideology !== O.ideology ? R.ideology : 0) + (fighting ? R.war : 0) - R.suppress * control
      - (years > R.fadeYears ? R.fade : 0) + (rng.next() - 0.5);
    o.resistance = clamp(o.resistance + move, 0, 100);
    const heat = o.resistance / 100;
    const needed = Math.min(O.troops * 0.5, (o.keep.population / 1000) * R.garrison);
    O.troops = Math.max(0, O.troops - needed * heat * R.losses);
    // un paese grande e ribelle pesa di più su chi lo occupa
    const weight = heat * Math.min(1, (3 * o.keep.population) / Math.max(1, O.population));
    O.outcry = Math.min(100, O.outcry + R.outcry * weight);
    O.ler = Math.max(0.05, O.ler - R.ler * weight);
    if (w.wars.some((x) => x.theater === o.country)) continue;       // decide la guerra
    if (o.resistance < R.liberateAt) continue;
    const chance = R.liberateChance * ((o.resistance - R.liberateAt) / (100 - R.liberateAt)) * (1.5 - O.ler);
    if (rng.next() < chance && liberate(w, rules, o.country, day)) free.push(o);
  }
  return free;
}
