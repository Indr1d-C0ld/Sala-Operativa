import type { Rng } from "../rng.js";
import type { GenerationRules, Rules } from "../rules.js";
import type { Alliance, War, WorldState } from "../types.js";
import { opinion } from "./memory.js";
import { ideologyRelation } from "./orientation.js";
import { relationLevel } from "./relation.js";
import { homeTroops } from "./troops.js";

/**
 * ◇ Alleanze storiche con difesa collettiva (`rules.alliances`, fase 2 della revisione del 22
 * dicembre 2026): NATO, Patto di Varsavia, OTSC e i trattati bilaterali. I membri stanno nella
 * squadra di chi guida; chi ne invade uno trova contro gli altri. In un trattato a raggiera
 * (`hub`) solo chi guida difende i membri, e i membri non si difendono fra loro.
 */
export const alliancesOf = (w: WorldState, i: number): Alliance[] => (w.alliances ?? []).filter((a) => a.members.includes(i));

/** Chi deve difendere `t` secondo quell'alleanza. */
export function guarantors(a: Alliance, t: number): number[] {
  if (!a.members.includes(t)) return [];
  if (a.hub) return t === a.leader ? [] : [a.leader];
  return a.members.filter((i) => i !== t);
}

/** Alleanze dell'anno, con i membri attivi. `strict`: fuori chi ha un'ideologia nemica di chi guida (storia alternativa). */
export function buildAlliances(w: WorldState, rules: Rules, gen: GenerationRules, year: number, strict: boolean): Alliance[] {
  const index = new Map(w.countries.map((c, i) => [c.key, i]));
  const out: Alliance[] = [];
  for (const def of gen.alliances) {
    const leader = index.get(def.leader);
    if (leader === undefined || !w.countries[leader]!.econPower || year < (def.from ?? 0) || year > (def.to ?? 9999)) continue;
    const members = [leader];
    for (const m of def.members) {
      const i = index.get(m.code);
      if (i === undefined || members.includes(i) || !w.countries[i]!.econPower || year < (m.from ?? 0) || year > (m.to ?? 9999)) continue;
      if (strict && ideologyRelation(rules, w.countries[leader]!.ideology, w.countries[i]!.ideology) === 1) continue;
      members.push(i);
    }
    if (members.length > 1) out.push({ id: def.id, leader, members, ideologies: members.map((i) => w.countries[i]!.ideology), ...(def.hub ? { hub: true } : {}) });
  }
  return out;
}

/** I membri stanno nella squadra di chi guida l'alleanza. */
export function alignTeams(w: WorldState): void {
  // le alleanze più grandi vincono: si applicano per ultime
  for (const a of [...(w.alliances ?? [])].sort((x, y) => x.members.length - y.members.length)) {
    const team = w.countries[a.leader]!.team;
    if (team) for (const i of a.members) w.countries[i]!.team = team;
  }
}

/** `i` esce dall'alleanza; se la guidava, la guida passa al più influente. */
export function leaveAlliance(w: WorldState, a: Alliance, i: number): void {
  const k = a.members.indexOf(i);
  if (k < 0) return;
  a.members.splice(k, 1);
  a.ideologies.splice(k, 1);
  const c = w.countries[i]!;
  if (i !== a.leader) {
    if (c.team === w.countries[a.leader]!.team) c.team = 0;
  } else if (a.hub) a.members = [];
  else if (a.members.length) a.leader = a.members.reduce((x, y) => (w.countries[y]!.influence > w.countries[x]!.influence ? y : x));
}

export type AllianceChange = { kind: "left"; alliance: string; country: number } | { kind: "ended"; alliance: string };

/**
 * Esame mensile: escono i paesi scomparsi, quelli passati a un'ideologia nemica di chi guida e
 * quelli che ne diffidano troppo; un'alleanza con meno di due membri finisce. Il giocatore non
 * esce mai da solo.
 */
export function reviewAlliances(w: WorldState, rules: Rules, player: number): AllianceChange[] {
  const out: AllianceChange[] = [];
  if (!w.alliances) return out;
  for (const a of w.alliances) {
    for (const i of [...a.members]) {
      const c = w.countries[i]!;
      if (!c.econPower) { leaveAlliance(w, a, i); continue; }
      if (i === a.leader || i === player || !a.members.includes(a.leader)) continue;
      const L = w.countries[a.leader]!;
      const turned = c.ideology !== a.ideologies[a.members.indexOf(i)]
        && (ideologyRelation(rules, L.ideology, c.ideology) === 1 || ideologyRelation(rules, c.ideology, L.ideology) === 1);
      if (!turned && opinion(w, i, a.leader) > rules.alliances.leaveOpinion) continue;
      leaveAlliance(w, a, i);
      out.push({ kind: "left", alliance: a.id, country: i });
    }
    if (a.members.length < 2) out.push({ kind: "ended", alliance: a.id });
  }
  w.alliances = w.alliances.filter((a) => a.members.length >= 2);
  alignTeams(w);
  return out;
}

/**
 * Fattore di prudenza di `a` prima di attaccare `t`: `deterrence` se chi difende `t` per trattato
 * è nel complesso più forte di `a`, altrimenti 1.
 */
export function allianceDeterrence(w: WorldState, rules: Rules, a: number, t: number): number {
  const g = new Set(alliancesOf(w, t).flatMap((x) => guarantors(x, t)));
  g.delete(a);
  let power = 0;
  for (const i of g) power += w.countries[i]!.milPower;
  return power > w.countries[a]!.milPower ? rules.alliances.deterrence : 1;
}

export interface AllianceCall { alliance: string; answered: number[]; absent: number[]; playerCalled: boolean }

/** Un contingente alleato parte per il fronte (entra in guerra quando arriva, vedi `reinforce`). */
export function sendAllies(w: WorldState, i: number, theater: number, share: number, day: number, arrive: number): number {
  const troops = Math.round(homeTroops(w, i) * share);
  if (troops >= 100) w.deployments.push({ owner: i, location: theater, troops, initial: troops, sent: day, arrive, relief: true });
  return troops;
}

/**
 * Difesa collettiva: `attacker` ha invaso `war.theater`. Chi lo attacca da dentro l'alleanza ne
 * esce. Gli altri rispondono con probabilità `leaderHonor` (chi guida) o `honorBase +
 * honorPerRelation·relazione`, ridotta contro una potenza nucleare, e mandano una parte
 * dell'esercito. Il giocatore decide da sé.
 */
export function callAllies(w: WorldState, rules: Rules, rng: Rng, war: War, attacker: number, day: number, player: number): AllianceCall[] {
  const r = rules.alliances;
  const t = war.theater;
  const calls: AllianceCall[] = [];
  const asked = new Set([t, ...war.sides[0].countries]);
  for (const a of alliancesOf(w, t)) {
    if (a.members.includes(attacker)) leaveAlliance(w, a, attacker);
    const call: AllianceCall = { alliance: a.id, answered: [], absent: [], playerCalled: false };
    for (const i of guarantors(a, t)) {
      if (asked.has(i)) continue;
      asked.add(i);
      if (i === player) { call.playerCalled = true; continue; }
      const fear = w.countries[attacker]!.nucLevel >= 4 ? r.nuclearFear : 1;
      let chance = (i === a.leader ? r.leaderHonor : r.honorBase + r.honorPerRelation * relationLevel(w, rules, i, t, 0)) * fear;
      // ◇ se è invaso il giocatore, e non guida lui l'alleanza, conta come ha trattato gli alleati
      if (t === player && a.leader !== player) chance = Math.min(1, chance + (r.member.trust * Math.min(0, opinion(w, i, t))) / 100);
      if (rng.next() >= chance) { call.absent.push(i); continue; }
      const near = (w.neighbours[t] ?? []).includes(i);
      const share = i === a.leader ? r.leaderShare : near ? r.neighbourShare : r.memberShare;
      if (sendAllies(w, i, t, share, day, day + (near ? rng.int(1, 3) : rng.int(3, 12))) >= 100) call.answered.push(i);
    }
    calls.push(call);
  }
  return calls;
}
