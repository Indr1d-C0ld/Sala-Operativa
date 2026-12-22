import type { Rng } from "../rng.js";
import type { Rules } from "../rules.js";
import type { Deployment, War, WarSide, WorldState } from "../types.js";
import { allied, relationLevel } from "./relation.js";
import { teamLeader } from "./teams.js";
import { deploymentsIn, hasForwardTroops, homeTroops, releaseDeployments } from "./troops.js";

/**
 * Guerra (originale: FUN_5825_0000 overlay 46, resa FUN_5db5_3cd2, annessione FUN_5db5_2ef9).
 * Formule in re/FORMATS.md, "Guerra" e "Resa".
 *
 * Composizione dei lati (FUN_5178_3c7c), sulla zona del bersaglio e dei suoi confinanti: chi
 * attacca impegna tutto l'esercito in patria se confina, altrimenti solo i contingenti schierati
 * nella zona; chi difende tutto l'esercito in patria. Entrano i terzi con almeno 1000 soldati
 * nella zona, dalla parte del compagno di squadra, e il leader della squadra del bersaglio con i
 * suoi contingenti nella zona. Un paese può combattere su più fronti, e chi invade un paese già
 * in guerra si unisce agli attaccanti. Se chi attacca guida la squadra del bersaglio, questo ne
 * esce e chi attacca diventa spietato (etica 1, ambizione +2).
 *
 * Scelte nostre (◇), dove l'originale non è decifrato:
 *  - fattibilità dell'invasione: confine comune, truppe schierate presso il bersaglio (azione
 *    25), oppure una quota militare ≥ projectionShare (nei fatti solo gli Stati Uniti);
 *  - i terzi entrano senza il tiro dell'originale; i contingenti senza squadra già nel paese
 *    invaso lo difendono;
 *  - negoziato di pace: soglia min(100·LER, 10 + 10·relazione + (100 − forza minore)/2);
 *  - chi invade oltremare per proiezione, senza contingenti vicini, porta una quota
 *    (`projectionCommitment`) dell'esercito in patria; senza soldati l'invasione è rifiutata;
 *  - mobilitazione generale del giocatore difensore (`mobilization`) e resa automatica dopo
 *    `autoSurrenderAfter` cedimenti;
 *  - l'annessione (`annex`) azzera del tutto il paese annesso: forze, testate, contingenti e
 *    guerre in cui combatteva.
 */
const ROW_LIMITS = [0.86, 0.72, 0.58, 0.44, 0.3, 0.16, 0.02, 0.01, 0.005, 0.0025, 0.0012, 0.0006, 0.0003,
  0.00015, 8e-5, 4e-5, 2e-5, 1e-5, 5e-6, 2.5e-6];

const clamp = (x: number, lo: number, hi: number) => Math.min(Math.max(x, lo), hi);

/** Guerra in cui un paese combatte (o è il teatro), o undefined. */
export function warOf(w: WorldState, i: number): War | undefined {
  return w.wars.find((war) => war.theater === i || war.sides.some((s) => s.countries.includes(i)));
}

/** Tutte le guerre in cui un paese combatte o è il teatro. */
export function warsOf(w: WorldState, i: number): War[] {
  return w.wars.filter((war) => war.theater === i || war.sides.some((s) => s.countries.includes(i)));
}

/** L'invasione è fattibile? (◇ vedi sopra) `day` serve a contare solo i contingenti arrivati. */
export function canInvade(w: WorldState, rules: Rules, a: number, t: number, day = Infinity): boolean {
  const A = w.countries[a]!;
  const T = w.countries[t]!;
  if (a === t || !A.econPower || !T.econPower || A.troops < 1) return false;
  // chi già combatte contro il bersaglio non apre un secondo fronte contro di lui
  if (w.wars.some((war) => war.theater === t && war.sides[0].countries.includes(a))) return false;
  return (w.neighbours[a] ?? []).includes(t) || hasForwardTroops(w, a, t, day) || A.milShare >= rules.war.projectionShare;
}

function makeSide(w: WorldState, countries: number[], contributions: number[], defending: boolean): WarSide {
  const cs = countries.map((i) => w.countries[i]!);
  const troops = contributions.reduce((s, x) => s + x, 0);
  const n = cs.length || 1;
  const force = cs.reduce((s, c) => s + c.troops, 0);
  const population = cs.reduce((s, c) => s + c.population, 0);
  return {
    countries,
    contributions,
    troops,
    reserves: Math.max(force - troops, 0),
    mobilizable: Math.min(population * 0.03, force),
    strength: 100,
    dead: 0,
    civilians: 0,
    force,
    population,
    spending: cs.reduce((s, c) => s + c.milSpend, 0),
    ler: cs.reduce((s, c) => s + c.ler, 0) / n + (defending ? 0.1 : 0),
    ambition: cs.reduce((s, c) => s + c.ambition, 0) / n + (defending ? 2 : 0),
    repression: cs.reduce((s, c) => s + c.repression, 0) / n,
    totalDead: 0,
    totalCivilians: 0,
  };
}

/** Contingenti di `a` schierati presso il teatro `t` (nel paese o nei vicini), già arrivati. */
function forwardOf(w: WorldState, a: number, t: number, day: number): Deployment[] {
  const near = new Set([t, ...(w.neighbours[t] ?? [])]);
  return w.deployments.filter((d) => d.owner === a && near.has(d.location) && d.arrive <= day);
}

/**
 * Truppe che `a` porta contro `t`: l'esercito in patria se confina, più i contingenti nella zona;
 * oltremare senza contingenti, con la quota di proiezione, una parte dell'esercito in patria (◇).
 */
export function invasionTroops(w: WorldState, rules: Rules, a: number, t: number, day: number): number {
  const forward = forwardOf(w, a, t, day).reduce((s, d) => s + d.troops, 0);
  if ((w.neighbours[a] ?? []).includes(t)) return homeTroops(w, a) + forward;
  if (forward >= 1) return forward;
  return w.countries[a]!.milShare >= rules.war.projectionShare ? homeTroops(w, a) * rules.war.projectionCommitment : 0;
}

/** Aggiunge un paese a un lato già formato. */
function join(w: WorldState, side: WarSide, i: number, troops: number): void {
  const c = w.countries[i]!;
  side.countries.push(i);
  side.contributions.push(troops);
  side.troops += troops;
  side.force += c.troops;
  side.spending += c.milSpend;
  side.population += c.population;
}

/**
 * Apre una guerra: `a` invade `t`. Se `t` è già teatro di una guerra, `a` si unisce agli
 * attaccanti e restituisce quella guerra.
 */
export function startWar(w: WorldState, rules: Rules, a: number, t: number, day = 0): War {
  const A = w.countries[a]!;
  const T = w.countries[t]!;
  const existing = w.wars.find((x) => x.theater === t);
  if (existing) {
    if (!existing.sides[0].countries.includes(a)) join(w, existing.sides[0], a, invasionTroops(w, rules, a, t, day));
    return existing;
  }
  // chi invade un paese della squadra che guida: il paese ne esce, e chi attacca si incattivisce
  if (T.team && teamLeader(w, T.team) === a) {
    T.team = 0;
    A.ethic = 1;
    A.ambition = Math.min(6, A.ambition + 2);
  }
  const id = w.wars.reduce((m, x) => Math.max(m, x.id), 0) + 1;
  const attackers = [a];
  const attackTroops = [invasionTroops(w, rules, a, t, day)];
  const defenders = [t];
  const defendTroops = [homeTroops(w, t)];
  const zone = new Set([t, ...(w.neighbours[t] ?? [])]);
  const inZone = new Map<number, number>();
  for (const d of w.deployments) {
    if (!zone.has(d.location) || d.arrive > day || d.owner === a || d.owner === t) continue;
    inZone.set(d.owner, (inZone.get(d.owner) ?? 0) + d.troops);
  }
  const leader = teamLeader(w, T.team);
  for (const [owner, troops] of inZone) {
    const O = w.countries[owner]!;
    const guestInTheater = deploymentsIn(w, t, day).some((d) => d.owner === owner);
    // ◇ con le alleanze un contingente in un paese vicino non trascina in guerra un semplice compagno di squadra
    const bound = (i: number) => !w.alliances || guestInTheater || allied(w, owner, i);
    if (owner === leader || (O.team && O.team === T.team && troops >= 1000 && bound(t)) || (guestInTheater && !(O.team && O.team === A.team))) {
      defenders.push(owner);
      defendTroops.push(troops);
    } else if (O.team && O.team === A.team && troops >= 1000 && bound(a)) {
      attackers.push(owner);
      attackTroops.push(troops);
    }
  }
  const war: War = {
    id, theater: t, start: day,
    sides: [makeSide(w, attackers, attackTroops, false), makeSide(w, defenders, defendTroops, true)],
  };
  w.wars.push(war);
  return war;
}

/**
 * Contingenti arrivati sul teatro a guerra iniziata: si uniscono ai difensori. Restituisce chi
 * entra, tranne i rinforzi della difesa collettiva (◇ già annunciati tutti insieme).
 */
export function reinforce(w: WorldState, war: War, day: number): number[] {
  const def = war.sides[1];
  const joined: number[] = [];
  for (const d of deploymentsIn(w, war.theater, day)) {
    // ◇ i rinforzi di chi combatte già si aggiungono al suo lato
    const announced = d.relief;
    const own = d.relief ? war.sides.find((s) => s.countries.includes(d.owner)) : undefined;
    delete d.relief;
    if (own) {
      own.contributions[own.countries.indexOf(d.owner)]! += d.troops;
      own.troops += d.troops;
      own.reserves = Math.max(0, own.reserves - d.troops);
      continue;
    }
    if (war.sides.some((s) => s.countries.includes(d.owner))) continue;
    const c = w.countries[d.owner]!;
    def.countries.push(d.owner);
    def.contributions.push(d.troops);
    def.troops += d.troops;
    def.force += c.troops;
    def.spending += c.milSpend;
    if (!announced) joined.push(d.owner);
  }
  return joined;
}

/**
 * Riporta sui paesi le perdite di un lato, in proporzione alle truppe che ciascuno ha portato:
 * scendono l'esercito, la spesa, la popolazione e i contingenti schierati sul fronte.
 */
function applyLosses(w: WorldState, war: War, side: WarSide, civiliansOn: number[]): void {
  const total = side.contributions.reduce((s, x) => s + x, 0) || 1;
  const front = new Set([war.theater, ...(w.neighbours[war.theater] ?? [])]);
  side.countries.forEach((i, k) => {
    const c = w.countries[i]!;
    const share = side.contributions[k]! / total;
    const lost = Math.min(side.dead * share, c.troops, side.contributions[k]!);
    if (c.troops > 0) c.milSpend *= 1 - lost / c.troops;       // la spesa segue l'esercito
    // i contingenti al fronte perdono in proporzione a quanto il paese ha portato
    const ratio = side.contributions[k]! > 0 ? 1 - lost / side.contributions[k]! : 1;
    for (const d of w.deployments) if (d.owner === i && front.has(d.location)) d.troops *= ratio;
    side.contributions[k] = side.contributions[k]! - lost;
    c.troops -= lost;
    c.population = Math.max(0, c.population - lost);         // i caduti escono dalla popolazione
  });
  const pop = civiliansOn.reduce((s, i) => s + w.countries[i]!.population, 0) || 1;
  for (const i of civiliansOn) {
    const c = w.countries[i]!;
    c.population = Math.max(0, c.population - side.civilians * (c.population / pop));
  }
}

export type WarResult = { war: War; loser: 0 | 1 } | null;

/** Un tick di guerra. Restituisce il lato che si arrende, se c'è. */
export function warTick(w: WorldState, rules: Rules, rng: Rng, war: War): 0 | 1 | null {
  const [att, def] = war.sides;
  // potenza di combattimento (q = spesa per soldato)
  const qa = att.force ? att.spending / att.force : 0.001;
  const qd = (def.force ? def.spending / def.force : 0.001) || 0.0001;
  const power = (s: WarSide, q: number) => s.ler * (s.ambition / 20) * (q * s.troops) * (1 - (s.repression - 1) / 20);
  const pa = power(att, qa);
  const pd = power(def, qd) * 0.7 * (qd / (qa || 0.0001));
  // 0,01 di LER passa a caso da un lato all'altro
  if (rng.int(1, 2) === 1) { att.ler += 0.01; def.ler -= 0.01; } else { att.ler -= 0.01; def.ler += 0.01; }

  let r = pa ? pd / pa : 1;
  const noise = r <= 0.002 ? 0.001 : r <= 1 ? 0.14 : r > 2 ? 1 : 0.2;
  const sign = rng.int(0, 2);
  r = Math.max(0, r + (sign === 0 ? -noise : sign === 1 ? 0 : noise));
  let e = 0;
  for (const limit of ROW_LIMITS) if (r < limit) e++;
  const t1 = rules.war.defenderLosses[e]! / 6;
  const t2 = rules.war.attackerLosses[e]! / 6;

  def.dead = clamp(att.troops * t1 / 8, 0, def.troops);
  if (def.dead < 50) def.dead = Math.min(rng.int(0, 50), def.troops);
  att.dead = clamp(def.troops * t2 * 1.6 / 8, 0, att.troops);
  if (att.dead < 50) att.dead = Math.min(rng.int(0, 50), att.troops);

  for (const [s, civ] of [[def, 0.2], [att, 0.1]] as const) {
    s.troops = Math.max(0, s.troops - s.dead);
    s.spending = s.force ? s.spending * (1 - s.dead / s.force) : 0;
    s.force = Math.max(0, s.force - s.dead);
    s.strength = s.troops ? clamp(100 - (s.dead / s.troops) * 100 * 3 + s.ambition ** 2, 0, 100) : 0;
    s.mobilizable = Math.min(s.population * 0.03, s.force);
    s.civilians = Math.min(s.dead * civ, s.population);
    s.population = Math.max(0, s.population - s.civilians - s.dead);
    s.totalDead += s.dead;
    s.totalCivilians += s.civilians;
  }

  // perdite extra del lato con la leadership peggiore
  const weaker = att.ler < def.ler ? att : def;
  const stronger = weaker === att ? def : att;
  const dl = stronger.ler - weaker.ler;
  if (weaker.ler >= 0.5 && dl > 0) {
    const k = [5, 3, 2.5, 1.5];
    const f = [0.1, 0.1, 0.075, 0.025];
    for (let j = 0; j < 4; j++) {
      if (rng.int(1, 100) < (dl / k[j]!) * 100) {
        const extra = Math.min((stronger.troops / 8) * f[j]! * (100 * dl + 10) / 10, weaker.troops);
        weaker.troops -= extra;
        weaker.dead += extra;
        weaker.totalDead += extra;
        break;
      }
    }
  }

  applyLosses(w, war, def, [war.theater]);
  applyLosses(w, war, att, att.countries);
  // danni all'economia del paese teatro
  const theater = w.countries[war.theater]!;
  theater.econPower *= def.strength < 50 ? 0.98 : 0.9967;

  // resa: prima chi attacca, poi chi difende (◇ l'ordine)
  for (const side of [0, 1] as const) {
    const s = war.sides[side];
    if (s.troops < 1 || s.force < 1 || rng.int(1, 100) > s.strength + 2) return side;
  }
  return null;
}

/**
 * Chiude una guerra. `loser` = lato sconfitto, o null per una pace negoziata. Se perdono i
 * difensori il teatro è annesso dal primo attaccante (`annex`), a meno che questi non sia
 * stato a sua volta annesso: allora (◇) è una pace. Le altre guerre che l'annessione chiude
 * finiscono in `ended`.
 */
export function endWar(w: WorldState, war: War, loser: 0 | 1 | null, ended: War[] = []): Deployment[] {
  if (loser === 1 && !w.countries[war.sides[0].countries[0]!]?.econPower) loser = null;
  const winners = loser === null ? [] : war.sides[1 - loser]!.countries;
  const losers = loser === null ? [] : war.sides[loser]!.countries;
  // contingenti del fronte: chi ha perso si arrende, gli altri tornano a casa
  const surrendered = releaseDeployments(w, [war.theater, ...(w.neighbours[war.theater] ?? [])],
    [...war.sides[0].countries, ...war.sides[1].countries], losers);
  w.wars = w.wars.filter((x) => x !== war);
  if (loser === 1) surrendered.push(...annex(w, war.sides[0].countries[0]!, war.theater, ended));
  for (const i of [...war.sides[0].countries, ...war.sides[1].countries]) {
    const c = w.countries[i]!;
    if (losers.includes(i)) c.ler = Math.max(0, c.ler - 0.1);
    if (winners.includes(i)) c.ler = Math.min(1, c.ler + 0.1);
    w.worldPeace -= (c.peace * c.influence) / 100;
    c.peace = i === war.theater ? 2.5 : c.peace >= 6 ? 5.9 : c.peace * 1.2;
    c.peace = clamp(c.peace, 1, 6);
    w.worldPeace += (c.peace * c.influence) / 100;
  }
  w.worldPeace = clamp(w.worldPeace, 1, 6);
  return surrendered;
}

/**
 * Annessione (FUN_5db5_2ef9, ◇ completata): chi conquista prende PIL, spesa militare e
 * popolazione del paese `t`, che si azzera del tutto: esercito, potere militare e nucleare,
 * testate, quote e influenza. I suoi contingenti all'estero si arrendono, quelli stranieri sul
 * suo suolo tornano a casa; esce da ogni altra guerra, e quelle rimaste senza attaccanti
 * finiscono in pace (in `ended`). Restituisce i contingenti arresi.
 */
export function annex(w: WorldState, conqueror: number, t: number, ended: War[] = []): Deployment[] {
  const C = w.countries[conqueror]!;
  const T = w.countries[t]!;
  C.econPower += T.econPower;
  C.milSpend += T.milSpend;
  C.population += T.population;
  T.ambition = C.ambition;
  T.ethic = C.ethic;
  for (const k of ["econPower", "milSpend", "population", "troops", "milPower", "nucSpend", "nucPower", "nucLevel", "warheads",
    "milShare", "econShare", "nucShare", "influence", "regInfluence", "regMilShare", "regEconShare", "socialSpending"] as const) T[k] = 0;
  if (T.oil) { C.oil = (C.oil ?? 0) + T.oil; T.oil = 0; }
  T.team = 0;
  T.controlledBy = conqueror;
  const surrendered = w.deployments.filter((d) => d.owner === t);
  w.deployments = w.deployments.filter((d) => d.owner !== t && d.location !== t);
  for (const other of [...w.wars]) {
    if (other.theater === t) {
      w.wars = w.wars.filter((x) => x !== other);
      ended.push(other);
      continue;
    }
    for (const side of other.sides) {
      const k = side.countries.indexOf(t);
      if (k < 0) continue;
      side.troops = Math.max(0, side.troops - side.contributions[k]!);
      side.countries.splice(k, 1);
      side.contributions.splice(k, 1);
    }
    if (!other.sides[0].countries.length) {
      endWar(w, other, null, ended);
      ended.push(other);
    }
  }
  return surrendered;
}

/**
 * Mobilitazione generale (◇ `rules.war.mobilization`) del paese `i` in guerra: nuove reclute
 * dalla popolazione entrano nell'esercito e al fronte. Restituisce quante, 0 se gli ordini
 * possibili sono finiti.
 */
export function mobilize(w: WorldState, rules: Rules, war: War, i: number): number {
  const m = rules.war.mobilization;
  const done = war.mobilized ?? 0;
  const side = war.sides.find((s) => s.countries.includes(i));
  if (!side || done >= m.times || m.times <= 0) return 0;
  const C = w.countries[i]!;
  const extra = Math.round((C.population * m.populationShare) / m.times);
  war.mobilized = done + 1;
  if (extra < 1) return 0;
  const perSoldier = side.force ? side.spending / side.force : 0;
  C.troops += extra;
  side.contributions[side.countries.indexOf(i)]! += extra;
  side.troops += extra;
  side.force += extra;
  side.spending += extra * perSoldier * m.equipment;
  side.reserves = Math.max(side.force - side.troops, 0);
  return extra;
}

/** Soglia del negoziato di pace (◇ l'originale, FUN_6318_278b, non è decifrato). */
export function peaceThreshold(w: WorldState, rules: Rules, a: number, war: War, roll = 0): number {
  const A = w.countries[a]!;
  const other = war.sides[0].countries.includes(a) ? war.sides[1].countries[0]! : war.sides[0].countries[0]!;
  const rel = relationLevel(w, rules, a, other, roll);
  const weakest = Math.min(war.sides[0].strength, war.sides[1].strength);
  return Math.min(100 * A.ler, 10 + 10 * rel + (100 - weakest) / 2);
}
