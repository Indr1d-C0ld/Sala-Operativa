import type { Rng } from "../rng.js";
import type { Rules } from "../rules.js";
import type { Deployment, War, WarAim, WarSide, WorldState } from "../types.js";
import { allied, relationLevel } from "./relation.js";
import { liberate, occupationOf, occupiedBy } from "./occupation.js";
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
 *
 * ◇ Con `rules.front` la guerra ha un fronte, un obiettivo e rifornimenti (vedi `Rules.front`); con
 * `rules.occupation` chi è annesso può tornare libero (occupation.ts), e lo si può liberare con
 * un'invasione: allora chi difende il teatro è l'occupante.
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
  if (a === t || !A.econPower || A.troops < 1) return false;
  // ◇ un paese occupato si può liberare
  if (!T.econPower && (occupationOf(w, t)?.occupier ?? a) === a) return false;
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

/** ◇ `i` si unisce agli attaccanti con una quota dell'esercito in patria (le coalizioni della storia). */
export function joinAttack(w: WorldState, war: War, i: number, share: number): void {
  if (war.theater === i || war.sides.some((s) => s.countries.includes(i))) return;
  const troops = homeTroops(w, i) * share;
  if (troops >= 100) join(w, war.sides[0], i, troops);
}

/**
 * Apre una guerra: `a` invade `t`. Se `t` è già teatro di una guerra, `a` si unisce agli
 * attaccanti e restituisce quella guerra.
 */
export function startWar(w: WorldState, rules: Rules, a: number, t: number, day = 0, aim?: WarAim): War {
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
  const occupier = T.econPower ? undefined : occupationOf(w, t)?.occupier;
  const attackers = [a];
  const attackTroops = [invasionTroops(w, rules, a, t, day)];
  const defenders = [occupier ?? t];
  // ◇ chi occupa un paese lo difende con metà dell'esercito, un quinto se è lontano
  const defendTroops = [occupier === undefined ? homeTroops(w, t) : homeTroops(w, occupier) * ((w.neighbours[occupier] ?? []).includes(t) ? 0.5 : 0.2)];
  const D = w.countries[defenders[0]!]!;
  const zone = new Set([t, ...(w.neighbours[t] ?? [])]);
  const inZone = new Map<number, number>();
  for (const d of w.deployments) {
    if (!zone.has(d.location) || d.arrive > day || d.owner === a || d.owner === defenders[0]) continue;
    inZone.set(d.owner, (inZone.get(d.owner) ?? 0) + d.troops);
  }
  const leader = teamLeader(w, D.team);
  for (const [owner, troops] of inZone) {
    const O = w.countries[owner]!;
    const guestInTheater = deploymentsIn(w, t, day).some((d) => d.owner === owner);
    // ◇ con le alleanze un contingente in un paese vicino non trascina in guerra un semplice compagno di squadra
    const bound = (i: number) => !w.alliances || guestInTheater || allied(w, owner, i);
    if (owner === leader || (O.team && O.team === D.team && troops >= 1000 && bound(defenders[0]!)) || (guestInTheater && !(O.team && O.team === A.team))) {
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
    ...(rules.front.enabled ? { front: rules.front.start, track: [rules.front.start], supply: 1 } : {}),
    ...(occupier !== undefined ? { aim: "liberation" as const } : aim ? { aim } : {}),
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

/**
 * ◇ Obiettivo di un'invasione dell'IA: i più ambiziosi e chi attacca un paese molto più piccolo lo
 * vogliono tutto, le democrazie un governo diverso, gli altri una parte del territorio.
 */
export function chooseAim(w: WorldState, rules: Rules, a: number, t: number): WarAim {
  const A = w.countries[a]!;
  const T = w.countries[t]!;
  if (!T.econPower) return "liberation";
  if (A.ethic >= 4 && rules.ai.democraticPeace.includes(A.ideology)) return "regime";
  return A.ambition >= 5 || T.population < 0.35 * A.population ? "conquest" : "territory";
}

/** ◇ Soldati che `i` ha ancora in patria e non impegnati in nessuna guerra. */
export function spareTroops(w: WorldState, i: number): number {
  const busy = w.wars.reduce((s, war) => s + war.sides.reduce((x, side) => {
    const k = side.countries.indexOf(i);
    return x + (k >= 0 ? side.contributions[k]! : 0);
  }, 0), 0);
  return Math.max(0, homeTroops(w, i) * 0.95 - busy);
}

/** ◇ Riserve e reclute del paese che guida ogni lato arrivano al fronte. */
function feedFront(w: WorldState, rules: Rules, war: War): void {
  const F = rules.front;
  war.drafted ??= [0, 0];
  for (const k of [0, 1] as const) {
    const side = war.sides[k];
    const i = side.countries[0];
    if (i === undefined || side.troops < 1) continue;            // un esercito in rotta non riceve più nessuno
    const C = w.countries[i]!;
    const home = i === war.theater || (w.neighbours[war.theater] ?? []).includes(i);
    const perSoldier = side.force ? side.spending / side.force : 0;
    // oltremare le riserve partono solo per ordine (l'invio di rinforzi)
    const flow = home ? spareTroops(w, i) * F.reserveFlow : 0;
    const rate = i === war.theater ? F.conscription[1] : F.conscription[0];
    const draft = home ? Math.max(0, Math.min(C.population * rate, C.population * F.conscriptionCap - war.drafted[k])) : 0;
    war.drafted[k] += draft;
    C.troops += draft;
    side.contributions[0]! += flow + draft;
    side.troops += flow + draft;
    side.force += draft;
    side.spending += draft * perSoldier * F.equipment;
    side.reserves = Math.max(0, side.force - side.troops);
  }
}

/** ◇ Rifornimenti di chi attacca: calano con la distanza dal confine, meno se la popolazione è dalla sua parte. */
export function supplyOf(w: WorldState, rules: Rules, war: War): number {
  const near = (w.neighbours[war.theater] ?? []).includes(war.sides[0].countries[0]!);
  const k = near ? rules.front.supplyNear : rules.front.supplyFar;
  return 1 - (k * (war.front ?? 0)) / 100 * (war.aim === "liberation" ? 0.4 : 1);
}

/** ◇ Il fronte si sposta con il logaritmo del rapporto di potenza, diviso per la grandezza del paese. */
function moveFront(w: WorldState, rules: Rules, rng: Rng, war: War, pa: number, pd: number): void {
  const F = rules.front;
  const L = Math.log((pa + 1e-9) / (pd + 1e-9));
  const people = Math.max(w.countries[war.theater]!.population, occupationOf(w, war.theater)?.keep.population ?? 0);
  const size = clamp((people / 1e7) ** F.sizeExponent, 0.5, 2.5);
  const move = clamp(F.speed * Math.sign(L) * Math.abs(L) ** F.exponent, -F.maxDaily, F.maxDaily) / size + (rng.next() * 2 - 1) * F.noise;
  war.front = clamp(war.front! + move, 0, 100);
}

/** ◇ Fine di un campione del fronte: true se una guerra ferma arriva alla tregua. */
export function sampleFront(rules: Rules, rng: Rng, war: War): boolean {
  if (war.front === undefined) return false;
  const F = rules.front;
  const track = war.track ??= [];
  track.push(Math.round(war.front * 10) / 10);
  if (track.length > 60) track.shift();
  const last = track.slice(-F.stallSamples - 1);
  if (last.length <= F.stallSamples || Math.max(...last) - Math.min(...last) >= F.stallMove) return false;
  return rng.next() < F.truceChance;
}

/** ◇ Quota del paese che chi attacca tiene se la guerra si ferma adesso. */
export const cededShare = (rules: Rules, war: War): number =>
  war.front === undefined || war.aim === "liberation" || war.front < rules.front.cessionMin ? 0 : (rules.front.cession * war.front) / 100;

/** ◇ `t` cede a `a` una quota di economia, abitanti e petrolio. */
export function cede(w: WorldState, a: number, t: number, share: number): void {
  const A = w.countries[a]!;
  const T = w.countries[t]!;
  for (const k of ["econPower", "population"] as const) {
    const x = T[k] * share;
    T[k] -= x;
    A[k] += x;
  }
  if (T.oil) { A.oil = (A.oil ?? 0) + T.oil * share; T.oil *= 1 - share; }
}

/** ◇ Chi vince mette al governo i suoi: il paese resta indipendente, nella sua orbita. */
export function installRegime(w: WorldState, a: number, t: number): void {
  const A = w.countries[a]!;
  const T = w.countries[t]!;
  T.ideology = A.ideology;
  T.ethic = clamp((A.ethic + T.ethic) / 2, 1, 6);
  T.ambition = Math.max(1, T.ambition - 2);
  T.team = A.team;
  T.ler = 0.4;
  T.outcry = Math.min(100, T.outcry + 20);
  if (w.alliances) for (const x of w.alliances) if (x.members.includes(t) && !x.members.includes(a) && x.leader !== t) {
    const k = x.members.indexOf(t);
    x.members.splice(k, 1);
    x.ideologies.splice(k, 1);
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
  const onFront = rules.front.enabled && war.front !== undefined;
  if (onFront) {
    feedFront(w, rules, war);
    war.supply = supplyOf(w, rules, war);
  }
  const pa = power(att, qa) * (onFront ? war.supply! : 1);
  const pd = power(def, qd) * 0.7 * (qd / (qa || 0.0001));
  // 0,01 di LER passa a caso da un lato all'altro
  if (rng.int(1, 2) === 1) { att.ler += 0.01; def.ler -= 0.01; } else { att.ler -= 0.01; def.ler += 0.01; }
  // ◇ in una guerra di anni un lato può restare senza guida, ma non averne una negativa: la forza non si calcolerebbe più
  att.ler = Math.max(0.01, att.ler);
  def.ler = Math.max(0.01, def.ler);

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

  if (onFront) {
    // ◇ decide il fronte: respinto, obiettivo raggiunto, o un lato che cede di schianto
    const push = (s: WarSide, q: number) => power(s, q ** rules.front.quality);
    moveFront(w, rules, rng, war, push(att, qa) * war.supply!, push(def, qd));
    const f = war.front!;
    const breaks = (s: WarSide) => s.strength < 60 && rng.int(1, 100) > s.strength + 2;
    if (att.troops < 1 || att.force < 1 || f <= 0 || (f < 100 - rules.front.collapse && breaks(att))) return 0;
    if (def.troops < 1 || def.force < 1 || f >= rules.front.aims[war.aim ?? "conquest"] || (f >= rules.front.collapse && breaks(def))) return 1;
    return null;
  }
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
export function endWar(w: WorldState, war: War, loser: 0 | 1 | null, ended: War[] = [], rules?: Rules, day = 0): Deployment[] {
  if (loser === 1 && !w.countries[war.sides[0].countries[0]!]?.econPower) loser = null;
  const winners = loser === null ? [] : war.sides[1 - loser]!.countries;
  const losers = loser === null ? [] : war.sides[loser]!.countries;
  // contingenti del fronte: chi ha perso si arrende, gli altri tornano a casa
  const surrendered = releaseDeployments(w, [war.theater, ...(w.neighbours[war.theater] ?? [])],
    [...war.sides[0].countries, ...war.sides[1].countries], losers);
  w.wars = w.wars.filter((x) => x !== war);
  // ◇ le reclute della guerra tornano quasi tutte a casa
  war.drafted?.forEach((n, k) => {
    const c = w.countries[war.sides[k as 0 | 1].countries[0] ?? -1];
    if (c) c.troops = Math.max(c.troops * 0.5, c.troops - 0.8 * n);
  });
  if (loser === 1) {
    const a = war.sides[0].countries[0]!;
    if (war.aim === "territory" && rules) cede(w, a, war.theater, cededShare(rules, war));
    else if (war.aim === "regime") installRegime(w, a, war.theater);
    else if (war.aim === "liberation" && rules) liberate(w, rules, war.theater, day);
    else surrendered.push(...annex(w, a, war.theater, ended, rules, day));
  }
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
export function annex(w: WorldState, conqueror: number, t: number, ended: War[] = [], rules?: Rules, day = 0): Deployment[] {
  const C = w.countries[conqueror]!;
  const T = w.countries[t]!;
  if (w.occupations && rules?.occupation.enabled) {
    // ◇ i paesi che `t` occupava tornano liberi, e `t` potrà tornarlo
    for (const o of occupiedBy(w, t)) liberate(w, rules, o.country, day);
    w.occupations.push({
      country: t, occupier: conqueror, since: day, resistance: rules.occupation.start,
      keep: {
        econPower: T.econPower, milSpend: T.milSpend, population: T.population, troops: T.troops,
        ideology: T.ideology, ethic: T.ethic, ambition: T.ambition, oil: T.oil ?? 0,
      },
    });
  }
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
    if (!other.sides[0].countries.length || !other.sides[1].countries.length) {
      endWar(w, other, null, ended, rules, day);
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
  // ◇ una guerra ferma da mesi, o che ha già preso quello che voleva, si chiude più volentieri
  const track = war.track ?? [];
  const last = track.slice(-3);
  const stall = rules.front.enabled && last.length === 3 ? Math.max(0, 25 - 2 * (Math.max(...last) - Math.min(...last))) : 0;
  return Math.min(100 * A.ler, 10 + 10 * rel + (100 - weakest) / 2 + stall);
}
