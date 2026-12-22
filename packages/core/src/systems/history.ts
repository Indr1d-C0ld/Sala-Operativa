import type { Rng } from "../rng.js";
import type { Rules } from "../rules.js";
import { AID_TYPES, type Country, type WarAim, type WorldState } from "../types.js";
import { alignTeams, leaveAlliance } from "./alliances.js";
import { setEmbargo } from "./links.js";
import { opinion, shiftOpinion } from "./memory.js";
import { liberate, occupationOf } from "./occupation.js";
import { annex, cede, warOf } from "./war.js";

/**
 * ◇ Storia con condizioni (`rules.history`, fase 3 della revisione del 22 dicembre 2026). Ogni
 * evento ha una data, ma avviene solo se il mondo della partita lo permette (`when`): se l'URSS
 * non c'è più non può finire, se il Kuwait è libero nessuno lo libera. Dove il giocatore può
 * cambiarne l'esito sceglie (`choices`), e ogni scelta ha i suoi esiti con un peso, a volte legato
 * allo stato del mondo; senza un giocatore vale la scelta storica (`auto`). Gli eventi sono dati
 * (`packages/data/src/storia.ts`), i testi stanno nell'interfaccia con lo stesso id.
 */
export type Cond =
  | { alive: string }                                     // esiste ed è attivo
  | { free: string }                                      // attivo, non occupato né amministrato
  | { occupied: string; by?: string }
  | { war: string }                                       // combatte o è un teatro di guerra
  | { happened: string; branch?: string }
  | { ideology: string; in: string }
  | { ler: string; below?: number; above?: number }
  | { opinion: [string, string]; below?: number; above?: number }
  | { member: string; of: string }                        // sta nell'alleanza
  | { not: Cond }
  | { any: Cond[] };

export type Effect =
  | { breakup: string; heir: string; parts: string[] }    // lo stato si scioglie; `heir` ne eredita posto e trattati
  | { secede: string; from: string }
  | { merge: string; into: string; as?: string }
  | { war: [string, string]; aim: WarAim; spending?: [number, number]; /** Chi combatte accanto a chi attacca. */ with?: string[]; /** Fronte di partenza, 0–100. */ front?: number }
  | { regime: string; ideology?: string; ethic?: number; ler?: number }
  | { unrest: string[]; outcry: number; ler?: number }
  | { economy: "world" | string[]; gdp?: number; growth?: number }
  | { popularity: number }
  | { capital: number }
  | { debt: number }                                      // quota del PIL del giocatore
  | { ler: string; by: number }
  | { opinion: [string, string, number] }
  | { peace: number }
  | { ally: string; join?: string[]; leave?: string[]; found?: string }
  | { endAlliance: string }
  | { embargo: [string, string]; days?: number }
  | { free: string }                                      // un paese occupato torna libero
  | { nukes: string; level: number; warheads: number }
  | { cede: [string, string]; share: number }
  | { controlled: string; by: string }
  | { toll: string; people: number }
  | { army: string; factor: number }
  | { reinforce: string; theater: string; share: number }  // manda una quota dell'esercito con chi attacca, se la guerra c'è
  | { calm: string }                                      // rinuncia agli attacchi già in programma
  | { truce: [string, string] }                           // la guerra del primo contro il secondo si ferma: chi attacca tiene quel che ha
  | { withdraw: [string, string] }                        // chi attacca si ritira: la guerra finisce senza nuovi confini
  | { schedule: string; days: number };

export interface HistoryOutcome { to: string; weight: number; if?: Cond[] }
export interface HistoryChoice { id: string; /** Capitale politico. */ cost?: number; outcomes: HistoryOutcome[] }
export interface HistoryEvent {
  id: string;
  /** Data storica (AAAA-MM-GG); senza, l'evento aspetta un effetto `schedule`. */
  date?: string;
  /** Giorni a caso dopo la data, e giorni in cui può ancora avvenire se le condizioni mancano. */
  jitter?: number;
  window?: number;
  when: Cond[];
  /** Una sola scelta: l'evento avviene senza chiedere nulla. */
  choices: HistoryChoice[];
  auto: number;
  /**
   * Il paese giocabile che sceglie, e a cui vanno popolarità, capitale politico e debito degli esiti.
   * Senza, gli Stati Uniti: per chi guida un altro paese l'evento segue la scelta storica. Un evento
   * di un altro paese invece avviene solo se lo si guida.
   */
  decides?: string;
  /** Chi guida questo paese ha un evento suo al posto di questo. */
  except?: string;
  /** Paese di cui parla l'evento, per la notizia e la carta. */
  country?: string;
  effects: Record<string, Effect[]>;
}

/** Uno stato che può nascere: quote rispetto allo stato da cui si stacca (tools/nascite.ts). */
export interface Newborn {
  code: string; name: string; parent: string;
  gdp: number; population: number; troops: number;
  ideology: string; ethic: number; ambition: number;
  neighbours: string[]; region: string; oil?: number;
}

export interface HistoryState { day: number; branch?: string }

const DAY_MS = 86_400_000;
const clamp = (x: number, lo: number, hi: number) => Math.min(Math.max(x, lo), hi);
export const indexOf = (w: WorldState, code: string): number => w.countries.findIndex((c) => c.key === code);
const alive = (w: WorldState, code: string): boolean => (w.countries[indexOf(w, code)]?.econPower ?? 0) > 0;

/** ◇ L'evento è scritto per chi guida un solo paese, e per gli altri non c'è. Quelli americani ci sono sempre. */
export const reservedTo = (e: HistoryEvent): string | null => (e.decides && e.decides !== "US" ? e.decides : null);

/** Il giorno di ogni evento ancora possibile da `today` in poi, per chi guida `nation`. */
export function planHistory(events: HistoryEvent[], rng: Rng, today: number, nation = ""): Record<string, HistoryState> {
  const plan: Record<string, HistoryState> = {};
  for (const e of events) {
    if (!e.date || (reservedTo(e) ?? nation) !== nation || (e.except && e.except === nation)) continue;
    const day = Math.floor(Date.parse(`${e.date}T00:00:00Z`) / DAY_MS) + (e.jitter ? rng.int(0, e.jitter) : 0);
    if (day >= today) plan[e.id] = { day };
  }
  return plan;
}

export function holds(w: WorldState, plan: Record<string, HistoryState>, c: Cond): boolean {
  const within = (x: number, r: { below?: number; above?: number }) => (r.below === undefined || x < r.below) && (r.above === undefined || x > r.above);
  if ("not" in c) return !holds(w, plan, c.not);
  if ("any" in c) return c.any.some((x) => holds(w, plan, x));
  if ("alive" in c) return alive(w, c.alive);
  if ("happened" in c) {
    const b = plan[c.happened]?.branch;
    return b !== undefined && (c.branch === undefined || c.branch === b);
  }
  if ("opinion" in c) {
    const [a, b] = c.opinion.map((k) => indexOf(w, k)) as [number, number];
    return a >= 0 && b >= 0 && within(opinion(w, a, b), c);
  }
  if ("member" in c) return (w.alliances ?? []).some((a) => a.id === c.of && a.members.includes(indexOf(w, c.member)));
  if ("occupied" in c) {
    const o = occupationOf(w, indexOf(w, c.occupied));
    return !!o && (c.by === undefined || w.countries[o.occupier]!.key === c.by);
  }
  if ("free" in c) {
    const i = indexOf(w, c.free);
    return alive(w, c.free) && w.countries[i]!.controlledBy === i;
  }
  if ("war" in c) {
    const i = indexOf(w, c.war);
    return i >= 0 && !!warOf(w, i);
  }
  if ("ideology" in c) return alive(w, c.ideology) && c.in.includes(w.countries[indexOf(w, c.ideology)]!.ideology);
  return alive(w, c.ler) && within(w.countries[indexOf(w, c.ler)]!.ler, c);
}

/** L'esito di una scelta, fra quelli le cui condizioni valgono. */
export function pickOutcome(w: WorldState, plan: Record<string, HistoryState>, rng: Rng, choice: HistoryChoice): string {
  const open = choice.outcomes.filter((o) => (o.if ?? []).every((c) => holds(w, plan, c)));
  const list = open.length ? open : choice.outcomes;
  let pick = rng.next() * list.reduce((s, o) => s + o.weight, 0);
  for (const o of list) {
    pick -= o.weight;
    if (pick <= 0) return o.to;
  }
  return list.at(-1)!.to;
}

/** Sostituisce i confinanti di `i` con i codici dati (quelli che esistono), nei due versi. */
function setNeighbours(w: WorldState, i: number, codes: string[], keep: boolean): void {
  if (!keep) {
    for (const j of w.neighbours[i] ?? []) w.neighbours[j] = w.neighbours[j]!.filter((x) => x !== i);
    w.neighbours[i] = [];
  }
  for (const code of codes) {
    const j = indexOf(w, code);
    if (j < 0 || j === i) continue;
    if (!w.neighbours[i]!.includes(j)) w.neighbours[i]!.push(j);
    if (!w.neighbours[j]!.includes(i)) w.neighbours[j]!.push(i);
  }
}

/** Nasce uno stato: in fondo all'elenco dei paesi, così gli indici degli altri non cambiano. */
export function birth(w: WorldState, rules: Rules, n: Newborn, parent: number): number {
  const P = w.countries[parent]!;
  const i = w.countries.length;
  const c = JSON.parse(JSON.stringify(P)) as Country;
  Object.assign(c, {
    key: n.code, name: n.name, ideology: n.ideology, ethic: n.ethic, ambition: n.ambition,
    econPower: P.econPower * n.gdp, population: Math.round(P.population * n.population), troops: Math.round(P.troops * n.troops),
    milSpend: P.milSpend * n.troops, socialSpending: P.socialSpending * n.gdp,
    nucSpend: 0, nucPower: 0, nucLevel: 0, warheads: 0, nucShare: 0, oilReserves: 0, strategicReserves: 1, flag144: 0,
    ler: 0.5, outcry: 25, repression: 2, peace: 4, team: 0, teamLeaderInCoalition: false, controlledBy: i,
    aidReceived: Object.fromEntries(AID_TYPES.map((t) => [t, new Array<number>(15).fill(0)])) as Country["aidReceived"],
    spiesReceived: new Array<number>(15).fill(0), tradeLevel: new Array<number>(15).fill(3),
  } satisfies Partial<Country>);
  const oil = (P.oil ?? 0) * (n.oil ?? 0);
  if (P.oil !== undefined) { c.oil = oil; P.oil -= oil; }
  for (const k of ["econPower", "population", "troops", "milSpend", "socialSpending"] as const) P[k] = Math.max(0, P[k] - c[k]);
  for (const k of ["milPower", "milShare", "econShare", "influence", "regInfluence", "regMilShare", "regEconShare"] as const) {
    c[k] = P[k] * (k.startsWith("mil") || k === "regMilShare" ? n.troops : n.gdp);
    P[k] -= c[k];
  }
  c.influencePrev = c.influence;
  c.pcGnp = c.population ? (c.econPower * 1e5) / c.population : 0;
  c.stratValue = 100 * (1 + c.influence / 10) - 100;
  const [lo, hi] = rules.social.ethicRange[c.ideology] ?? [1, 6];
  c.ethic = clamp(c.ethic, lo, hi);
  w.countries.push(c);
  w.neighbours.push([]);
  const region = w.regions.find((r) => r.name === n.region) ?? w.regions.find((r) => r.members.some((m) => m.core && m.country === parent));
  region?.members.push({ country: i, core: true });
  return i;
}

/** Quello che un effetto chiede alla partita e non al solo mondo. */
export interface HistoryHost {
  popularity(delta: number): void;
  capital(delta: number): void;
  debt(share: number): void;
  war(attacker: number, target: number, aim: WarAim, spending?: [number, number], allies?: number[], front?: number): void;
  regime(country: number): void;
  calm(country: number): void;
  truce(attacker: number, target: number, keep: boolean): void;
  reinforce(country: number, theater: number, share: number): void;
  schedule(id: string, days: number): void;
}

/** Applica un effetto. Quelli che parlano di paesi assenti o inattivi non fanno nulla. */
export function applyEffect(w: WorldState, rules: Rules, e: Effect, day: number, host: HistoryHost): void {
  const at = (code: string) => indexOf(w, code);
  const get = (code: string): Country | undefined => (alive(w, code) ? w.countries[at(code)] : undefined);
  const newborn = (code: string) => rules.history.newborns.find((n) => n.code === code);
  if ("breakup" in e) {
    const p = at(e.breakup);
    if (!get(e.breakup)) return;
    const base = { ...w.countries[p]! };
    const born: Newborn[] = [];
    for (const code of e.parts) {
      const n = newborn(code);
      if (!n || at(code) >= 0) continue;
      // le quote valgono sullo stato intero: si riportano a quel che ne resta
      const P = w.countries[p]!;
      const left = (k: "econPower" | "population" | "troops") => (P[k] > 0 ? base[k] / P[k] : 0);
      birth(w, rules, { ...n, gdp: Math.min(0.95, n.gdp * left("econPower")), population: Math.min(0.95, n.population * left("population")), troops: Math.min(0.95, n.troops * left("troops")) }, p);
      born.push(n);
    }
    const heir = newborn(e.heir);
    const H = w.countries[p]!;
    H.key = e.heir;
    if (heir) {
      H.name = heir.name;
      H.ideology = heir.ideology;
      H.ethic = heir.ethic;
      H.ambition = heir.ambition;
      setNeighbours(w, p, heir.neighbours, false);
    }
    for (const n of born) setNeighbours(w, at(n.code), n.neighbours, true);
    H.ler = 0.45;
    H.outcry = Math.min(100, H.outcry + 15);
  } else if ("secede" in e) {
    const n = newborn(e.secede);
    if (!n || at(e.secede) >= 0 || !get(e.from)) return;
    const i = birth(w, rules, n, at(e.from));
    setNeighbours(w, i, [...n.neighbours, e.from], true);
  } else if ("merge" in e) {
    const a = at(e.merge);
    const b = at(e.into);
    if (!get(e.merge) || !get(e.into)) return;
    const troops = w.countries[a]!.troops;
    const near = w.neighbours[a]!.map((j) => w.countries[j]!.key);
    annex(w, b, a);
    w.countries[b]!.troops += troops * 0.5;
    setNeighbours(w, b, near, true);
    if (e.as) w.countries[b]!.key = e.as;
  } else if ("war" in e) {
    const [a, t] = e.war.map(at) as [number, number];
    if (get(e.war[0]) && t >= 0) host.war(a, t, e.aim, e.spending, e.with?.filter((k) => get(k)).map(at), e.front);
  } else if ("regime" in e) {
    const c = get(e.regime);
    if (!c) return;
    if (e.ideology) c.ideology = e.ideology;
    if (e.ethic) c.ethic = e.ethic;
    c.ler = e.ler ?? 0.45;
    host.regime(at(e.regime));
  } else if ("unrest" in e) {
    for (const code of e.unrest) {
      const c = get(code);
      if (!c) continue;
      c.outcry = clamp(c.outcry + e.outcry, 0, 100);
      if (e.ler) c.ler = clamp(c.ler + e.ler, 0.05, 1);
    }
  } else if ("economy" in e) {
    const list = e.economy === "world" ? w.countries.filter((c) => c.econPower > 0) : e.economy.map(get).filter((c) => c !== undefined);
    for (const c of list) {
      c.econPower *= 1 + (e.gdp ?? 0);
      c.gdpGrowth = clamp(c.gdpGrowth + (e.growth ?? 0), -0.12, 0.2);
    }
  } else if ("reinforce" in e) {
    if (get(e.reinforce) && at(e.theater) >= 0) host.reinforce(at(e.reinforce), at(e.theater), e.share);
  } else if ("popularity" in e) host.popularity(e.popularity);
  else if ("capital" in e) host.capital(e.capital);
  else if ("debt" in e) host.debt(e.debt);
  else if ("ler" in e) {
    const c = get(e.ler);
    if (c) c.ler = clamp(c.ler + e.by, 0.05, 1);
  } else if ("opinion" in e) {
    if (get(e.opinion[0]) && get(e.opinion[1])) shiftOpinion(w, at(e.opinion[0]), at(e.opinion[1]), e.opinion[2]);
  } else if ("peace" in e) {
    for (const c of w.countries) if (c.econPower > 0) c.peace = clamp(c.peace + e.peace, 1, 6);
    w.worldPeace = clamp(w.worldPeace + e.peace, 1, 6);
  } else if ("ally" in e) {
    if (!w.alliances) return;
    let a = w.alliances.find((x) => x.id === e.ally);
    if (!a && e.found && get(e.found)) {
      a = { id: e.ally, leader: at(e.found), members: [at(e.found)], ideologies: [get(e.found)!.ideology] };
      w.alliances.push(a);
    }
    if (!a) return;
    for (const code of e.leave ?? []) leaveAlliance(w, a, at(code));
    for (const code of e.join ?? []) {
      const c = get(code);
      if (!c || a.members.includes(at(code)) || c.controlledBy !== at(code)) continue;
      a.members.push(at(code));
      a.ideologies.push(c.ideology);
    }
    alignTeams(w);
  } else if ("endAlliance" in e) {
    const a = w.alliances?.find((x) => x.id === e.endAlliance);
    if (!a) return;
    const team = w.countries[a.leader]!.team;
    for (const i of a.members) if (i !== a.leader && w.countries[i]!.team === team) w.countries[i]!.team = 0;
    w.alliances = w.alliances!.filter((x) => x !== a);
  } else if ("embargo" in e) {
    if (get(e.embargo[0]) && get(e.embargo[1])) setEmbargo(w, at(e.embargo[0]), at(e.embargo[1]), 1, day, e.days ? day + e.days : null);
  } else if ("free" in e) liberate(w, rules, at(e.free), day);
  else if ("nukes" in e) {
    const c = get(e.nukes);
    if (c) { c.nucLevel = Math.max(c.nucLevel, e.level); c.warheads = Math.max(c.warheads, e.warheads); }
  } else if ("cede" in e) {
    if (get(e.cede[0]) && get(e.cede[1])) cede(w, at(e.cede[1]), at(e.cede[0]), e.share);
  } else if ("controlled" in e) {
    if (get(e.controlled) && get(e.by)) w.countries[at(e.controlled)]!.controlledBy = at(e.by);
  } else if ("toll" in e) {
    const c = get(e.toll);
    if (c) c.population = Math.max(0, c.population - Math.min(e.people, c.population * 0.2));
  } else if ("army" in e) {
    const c = get(e.army);
    if (c) { c.troops *= e.factor; c.milSpend *= e.factor; }
  } else if ("calm" in e) {
    if (at(e.calm) >= 0) host.calm(at(e.calm));
  } else if ("truce" in e) host.truce(at(e.truce[0]), at(e.truce[1]), true);
  else if ("withdraw" in e) host.truce(at(e.withdraw[0]), at(e.withdraw[1]), false);
  else host.schedule(e.schedule, e.days);
}
