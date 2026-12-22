import type { Rules } from "../rules.js";
import type { Embargo, WorldState } from "../types.js";

/**
 * ◇ Economia collegata (`rules.links`, fase 2 della revisione del 22 dicembre 2026): embarghi e
 * sanzioni che pesano su chi li subisce e su chi li impone, prezzo del petrolio, rifugiati delle
 * guerre. Tutto si applica a fine mese, in dodicesimi del danno annuo al PIL.
 */
export const UN = -1;

const clamp = (x: number, lo: number, hi: number) => Math.min(Math.max(x, lo), hi);

/** Impone (o rinnova) un embargo; `weight` 1 totale, meno per il commercio limitato. */
export function setEmbargo(w: WorldState, from: number, to: number, weight: number, day: number, until: number | null): void {
  if (!w.embargoes) return;
  const e = w.embargoes.find((x) => x.from === from && x.to === to);
  if (e) { e.weight = weight; e.until = until; }
  else w.embargoes.push({ from, to, weight, day, until });
}

export function liftEmbargo(w: WorldState, from: number, to: number): void {
  if (w.embargoes) w.embargoes = w.embargoes.filter((e) => e.from !== from || e.to !== to);
}

/** Danno annuo al PIL (frazione) di un embargo: per chi lo subisce e per chi lo impone. */
export function embargoCost(w: WorldState, rules: Rules, from: number, to: number, weight = 1, years = 0): { target: number; self: number } {
  const L = rules.links;
  // col tempo si trovano altri fornitori e altri mercati
  const habit = Math.max(L.embargoFloor, 1 - L.embargoHabit * years);
  const k = L.embargo * weight * habit;
  const T = w.countries[to]!;
  if (from === UN) return { target: L.unEmbargo * weight * habit, self: (k * L.embargoSelf * T.econShare) / 100 };
  const F = w.countries[from]!;
  return { target: (k * F.econShare) / 100, self: (k * L.embargoSelf * T.econShare) / 100 };
}

const yearsOf = (e: Embargo, day: number) => (day - e.day) / 365;

/** Danno annuo al PIL di `i` (frazione) per tutti gli embarghi in vigore, subiti e imposti. */
export function embargoLoss(w: WorldState, rules: Rules, i: number, day: number): number {
  let hit = 0;
  let self = 0;
  for (const e of w.embargoes ?? []) {
    const c = embargoCost(w, rules, e.from, e.to, e.weight, yearsOf(e, day));
    if (e.to === i) hit += c.target;
    else if (e.from === i || e.from === UN) self += c.self;
  }
  return Math.min(rules.links.embargoCap, hit) + Math.min(rules.links.embargoSelfCap, self);
}

/** Quota % della produzione mondiale di petrolio che manca al mercato: guerre sul posto ed embarghi. */
export function missingOil(w: WorldState, rules: Rules): number {
  const L = rules.links;
  let missing = 0;
  w.countries.forEach((c, i) => {
    if (!c.oil || !c.econPower) return;
    let f = w.wars.some((x) => x.theater === i) ? L.oilWar : 0;
    for (const e of w.embargoes ?? []) {
      if (e.to === i) f += e.weight * (e.from === UN ? L.oilUn : (L.oilEmbargo * w.countries[e.from]!.econShare) / 100);
    }
    missing += c.oil * Math.min(1, f);
  });
  return missing;
}

/** Danno annuo al PIL di `i` per il prezzo del petrolio (negativo: chi ne esporta ci guadagna). */
export function oilLoss(w: WorldState, rules: Rules, i: number): number {
  const c = w.countries[i]!;
  if (!w.oil || !c.econShare) return 0;
  const need = clamp(1 - (c.oil ?? 0) / c.econShare, -rules.links.oilGain, 1);
  return rules.links.oilLoss * (w.oil.price - 1) * need;
}

/** Rifugiati ospitati da un paese. */
export const refugeesIn = (w: WorldState, i: number): number => (w.refugees ?? []).reduce((s, r) => s + (r.to === i ? r.count : 0), 0);

/** Danno annuo al PIL di `i` per embarghi e petrolio. */
export const linkLoss = (w: WorldState, rules: Rules, i: number, day: number): number => embargoLoss(w, rules, i, day) + oilLoss(w, rules, i);

export type LinkEvent =
  | { kind: "oilShock" | "oilCalm"; price: number }
  | { kind: "refugees"; from: number; to: number; count: number };

/** Soglie oltre le quali un flusso di rifugiati fa notizia. */
const REFUGEE_NEWS = [1e5, 1e6];

function moveRefugees(w: WorldState, rules: Rules, events: LinkEvent[]): void {
  const L = rules.links;
  const list = w.refugees!;
  const atWar = new Set(w.wars.map((x) => x.theater));
  for (const t of atWar) {
    const T = w.countries[t]!;
    const invaders = new Set(w.wars.filter((x) => x.theater === t).flatMap((x) => x.sides[0].countries));
    const hosts = (w.neighbours[t] ?? []).filter((i) => w.countries[i]!.econPower > 0 && !invaders.has(i) && !atWar.has(i));
    const away = list.reduce((s, r) => s + (r.from === t ? r.count : 0), 0);
    if (!hosts.length || away >= L.refugeeCap * (T.population + away)) continue;
    const each = Math.round((T.population * L.refugeeFlow) / hosts.length);
    if (each < 100) continue;
    for (const to of hosts) {
      let r = list.find((x) => x.from === t && x.to === to);
      if (!r) list.push(r = { from: t, to, count: 0 });
      const before = r.count;
      r.count += each;
      T.population -= each;
      w.countries[to]!.population += each;
      if (REFUGEE_NEWS.some((s) => before < s && r!.count >= s)) events.push({ kind: "refugees", from: t, to, count: r.count });
    }
  }
  for (const r of list) {
    if (atWar.has(r.from)) continue;
    const back = Math.min(r.count, Math.max(1000, Math.round(r.count * L.refugeeReturn)));
    r.count -= back;
    // chi non ha più un paese dove tornare resta, e col tempo non è più un rifugiato
    if (w.countries[r.from]!.econPower > 0 && w.countries[r.to]!.econPower > 0) {
      w.countries[r.to]!.population -= back;
      w.countries[r.from]!.population += back;
    }
  }
  w.refugees = list.filter((r) => r.count > 0 && w.countries[r.to]!.econPower > 0);
}

/** Fine mese: embarghi scaduti, prezzo del petrolio, danni al PIL, rifugiati e malcontento di chi li ospita. */
export function monthlyLinks(w: WorldState, rules: Rules, day: number): LinkEvent[] {
  const events: LinkEvent[] = [];
  if (!w.embargoes || !w.oil || !w.refugees) return events;
  const L = rules.links;
  w.embargoes = w.embargoes.filter((e) => (e.until === null || day < e.until) && w.countries[e.to]!.econPower > 0 && (e.from === UN || w.countries[e.from]!.econPower > 0));
  const missing = missingOil(w, rules);
  const target = clamp(1 + (L.oilPrice * (missing - w.oil.base)) / 100, 1, L.oilMax);
  w.oil.base += (missing - w.oil.base) * L.oilAdapt;   // altri produttori riempiono il vuoto
  w.oil.price += (target - w.oil.price) * L.oilSpeed;
  if (!w.oil.shock && w.oil.price >= L.oilShock) {
    w.oil.shock = true;
    events.push({ kind: "oilShock", price: w.oil.price });
  } else if (w.oil.shock && w.oil.price < 1 + (L.oilShock - 1) / 2) {
    w.oil.shock = false;
    events.push({ kind: "oilCalm", price: w.oil.price });
  }
  moveRefugees(w, rules, events);
  const losses = w.countries.map((c, i) => (c.econPower ? linkLoss(w, rules, i, day) : 0));
  w.countries.forEach((c, i) => { c.econPower *= 1 - losses[i]! / 12; });
  for (const i of new Set(w.refugees.map((r) => r.to))) {
    const c = w.countries[i]!;
    c.outcry = Math.min(100, c.outcry + Math.min(L.refugeeOutcryMax, (L.refugeeOutcry * refugeesIn(w, i)) / Math.max(1, c.population)));
  }
  return events;
}

/** Dopo il ricalcolo annuale del commercio gli embarghi restano in vigore. */
export function applyEmbargoes(w: WorldState): void {
  for (const e of w.embargoes ?? []) {
    const T = w.countries[e.to]!;
    const level = e.weight < 1 ? 2 : 1;
    if (e.from === UN) T.tradeLevel = T.tradeLevel.map((x) => Math.min(x, 2));
    else {
      const slot = w.donors.indexOf(e.from);
      if (slot >= 0) T.tradeLevel[slot] = Math.min(T.tradeLevel[slot]!, level);
    }
  }
}
