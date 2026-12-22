import type { Deed } from "../simulation.js";
import { alliancesOf } from "./alliances.js";
import { embargoLoss, linkLoss, refugeesIn } from "./links.js";
import { opinion } from "./memory.js";
import type { Rules } from "../rules.js";
import type { WorldState } from "../types.js";
import { actionThreshold, affinity } from "./actions.js";
import { actionPopularity } from "./budget.js";
import { relationLevel } from "./relation.js";
import { warOf } from "./war.js";

/**
 * I consiglieri del presidente. L'originale ne ha sette, ciascuno con il suo rapporto sul paese
 * selezionato e un parere sulle azioni ("Cabinet Briefing"); qui ruoli e contenuti seguono il
 * manuale, ma nomi, testi e giudizi sono nostri. Il nucleo produce solo chiavi e numeri: i testi
 * sono nei cataloghi dell'interfaccia.
 */
export const ADVISORS = ["chief", "security", "state", "defense", "press", "intelligence", "economy"] as const;
export type AdvisorId = (typeof ADVISORS)[number];

/** Una riga di rapporto: chiave di testo e parametri (numeri o indici di paese). */
export interface AdvisorLine {
  key: string;
  country?: number;
  other?: number;
  value?: number;
  value2?: number;
  /** ◇ Alleanza di cui parla la riga, e giorno di un fatto ricordato. */
  alliance?: string;
  day?: number;
  /** Indice della notizia in `AdvisorContext.news` (per il portavoce). */
  ref?: number;
}

/** Quello che i consiglieri sanno della partita oltre al mondo. */
export interface AdvisorContext {
  world: WorldState;
  rules: Rules;
  player: number;
  popularity: number | null;
  daysToElection: number | null;
  /** ◇ Punti di popolarità passeggeri, da guerre ed eventi storici (rules.rally). */
  rally?: number;
  /** ◇ Dove non giudica il solo consenso: il giudizio 0–100, la crescita che si sente e quella attesa. */
  judgement?: number;
  growth?: number;
  expects?: number;
  /** ◇ L'avversario (`Nation.rival`): quanto stringe, 0–2, e quanto si fida di noi. */
  rival?: { country: number; stage: number; trust: number };
  /** ◇ I vicini (`Nation.orbit`): il meno fiducioso, e quanti se ne sono già andati. */
  orbit?: { weakest: number; trust: number; gone: number };
  /** Ultime notizie (come Report: key, country, actor, action). */
  news: { key: string; day: number; country?: number; actor?: number; action?: number; stage?: number; value?: number }[];
  /** Azioni IA in coda (la CIA le intercetta). */
  pending: { actor: number; target: number; code: number; day: number }[];
  /** ◇ Fatti che gli altri paesi ricordano del giocatore, e il giorno di oggi. */
  deeds?: Deed[];
  day?: number;
}

const active = (w: WorldState, i: number) => (w.countries[i]?.econPower ?? 0) > 0;

function top<T>(items: T[], by: (x: T) => number, n: number): T[] {
  return [...items].sort((a, b) => by(b) - by(a)).slice(0, n);
}

/** Rapporto di un consigliere sul paese `t` (righe in ordine di importanza). */
export function advisorReport(ctx: AdvisorContext, who: AdvisorId, t: number): AdvisorLine[] {
  const { world: w, rules, player: p } = ctx;
  const T = w.countries[t]!;
  const P = w.countries[p];
  const all = w.countries.map((_, i) => i).filter((i) => active(w, i));
  const lines: AdvisorLine[] = [];
  switch (who) {
    case "chief": {
      if (ctx.popularity !== null) lines.push({ key: "chiefPopularity", value: ctx.popularity });
      if (ctx.judgement !== undefined) lines.push({ key: "chiefJudgement", value: ctx.judgement });
      if (ctx.growth !== undefined) lines.push({ key: "chiefGrowth", value: 100 * ctx.growth, value2: 100 * (ctx.expects ?? 0) });
      const onda = ctx.rally ?? 0;
      if (rules.rally.fade > 0 && Math.abs(onda) >= 1) lines.push({ key: onda > 0 ? "chiefRally" : "chiefBlame", value: Math.abs(onda) });
      if (ctx.daysToElection !== null) lines.push({ key: "chiefElection", value: ctx.daysToElection });
      for (const war of w.wars.slice(0, 3)) lines.push({ key: "chiefWar", country: war.sides[0].countries[0]!, other: war.theater });
      const allies = all.filter((i) => i !== p && P && w.countries[i]!.team === P.team && P.team !== 0 && w.countries[i]!.outcry > 60);
      for (const i of top(allies, (i) => w.countries[i]!.outcry, 2)) lines.push({ key: "chiefAllyCrisis", country: i, value: w.countries[i]!.outcry });
      // disastri recenti: le notizie dicono quanti morti
      for (const r of ctx.news.filter((r) => r.key === "disaster").slice(-2).reverse()) {
        lines.push({ key: "chiefDisaster", country: r.country ?? -1, value: r.value ?? 0, value2: r.stage ?? 0 });
      }
      for (const i of top(all, (i) => w.countries[i]!.outcry, 2)) lines.push({ key: "chiefHotSpot", country: i, value: w.countries[i]!.outcry });
      break;
    }
    case "security": {
      if (t !== p) lines.push({ key: "securityMood", country: t, value: 8 - relationLevel(w, rules, p, t, 0) });
      lines.push({ key: "securityAlignment", country: t, value: T.team, value2: T.influence });
      if (ctx.rival) lines.push({ key: `securityRival_${ctx.rival.stage}`, country: ctx.rival.country, value: ctx.rival.trust });
      const threats = all.filter((i) => i !== p).map((i) => ({ i, rel: relationLevel(w, rules, p, i, 0) }))
        .filter((x) => x.rel <= 2);
      for (const x of top(threats, (x) => w.countries[x.i]!.milShare + w.countries[x.i]!.nucShare, 3)) {
        lines.push({ key: w.countries[x.i]!.nucLevel >= 4 ? "securityNuclearThreat" : "securityThreat", country: x.i, value: w.countries[x.i]!.milShare });
      }
      lines.push({ key: "securityCoalition", value: w.coalition.length, country: w.coalition[0] ?? -1, other: w.coalition[1] ?? -1 });
      break;
    }
    case "state": {
      // ◇ che cosa pensa di noi, che cosa ricorda, e i patti che ci legano
      if (t !== p && P && w.memory) lines.push({ key: "stateOpinion", country: t, value: opinion(w, t, p) });
      const deeds = (ctx.deeds ?? []).filter((d) => d.from === p && d.to === t);
      for (const d of top(deeds, (d) => Math.abs(d.delta) - 0.03 * ((ctx.day ?? 0) - d.day), 2)) {
        lines.push({ key: `stateDeed_${d.cause}`, country: t, day: d.day, ...(d.code !== undefined ? { value: d.code } : {}) });
      }
      if (ctx.orbit) lines.push({ key: "stateOrbit", country: ctx.orbit.weakest, value: ctx.orbit.trust });
      if (ctx.orbit?.gone) lines.push({ key: "stateOrbitGone", value: ctx.orbit.gone });
      for (const a of alliancesOf(w, t)) lines.push({ key: a.hub ? "stateTreaty" : "stateAlliance", country: t, other: a.leader, value: a.members.length, alliance: a.id });
      const anx = Object.entries(T.anxiety).sort((a, b) => b[1] - a[1]);
      lines.push({ key: `stateAnxiety_${anx[0]![0]}`, country: t, value: anx[0]![1] });
      const hunger = Object.entries(T.hunger).sort((a, b) => b[1] - a[1]);
      if (hunger[0]![1] > 0) lines.push({ key: `stateHunger_${hunger[0]![0]}`, country: t, value: hunger[0]![1] });
      lines.push({ key: "stateStrategic", country: t, value: T.stratValue });
      const needy = all.filter((i) => i !== p && P && w.countries[i]!.team === P.team && P.team !== 0);
      for (const i of top(needy, (i) => w.countries[i]!.hunger.economic + w.countries[i]!.hunger.humanitarian, 2)) {
        lines.push({ key: "stateAllyNeeds", country: i });
      }
      break;
    }
    case "defense": {
      if (P && t !== p) lines.push({ key: "defenseCompare", country: t, value: T.troops, value2: P.troops ? T.milPower / Math.max(P.milPower, 1) : 0 });
      if (T.warheads) lines.push({ key: "defenseNukes", country: t, value: T.warheads });
      const war = warOf(w, t);
      if (war) lines.push({ key: "defenseAtWar", country: war.sides[0].countries[0]!, other: war.theater, value: Math.round(war.sides[0].totalDead + war.sides[1].totalDead) });
      const abroad = w.deployments.filter((d) => d.owner === t && d.troops >= 1);
      if (abroad.length) lines.push({ key: "defenseAbroad", country: t, value: Math.round(abroad.reduce((s, d) => s + d.troops, 0)), value2: abroad.length });
      for (const d of w.deployments.filter((d) => d.location === t && d.troops >= 1).slice(0, 3)) {
        lines.push({ key: "defenseForeign", country: d.owner, other: t, value: Math.round(d.troops) });
      }
      for (const i of top(all, (i) => w.countries[i]!.milShare, 3)) lines.push({ key: "defenseTopPower", country: i, value: w.countries[i]!.milShare });
      break;
    }
    case "press": {
      const about = ctx.news.filter((r) => r.country === t || r.actor === t).slice(-4).reverse();
      if (!about.length) lines.push({ key: "pressQuiet", country: t });
      for (const r of about) lines.push({ key: "pressNews", ref: ctx.news.indexOf(r) });
      break;
    }
    case "intelligence": {
      lines.push({ key: `intelAmbition_${Math.min(6, Math.max(1, Math.round(T.ambition)))}`, country: t, value: T.ambition });
      const r = t === p ? 7 : relationLevel(w, rules, p, t, 0);
      if (t !== p) lines.push({ key: T.ambition >= 4 && r <= 3 ? "intelConcern" : "intelNoConcern", country: t });
      const covert = ctx.pending.filter((e) => e.target === p && [12, 13, 14, 15, 16, 20, 21, 24].includes(e.code));
      for (const e of covert.slice(0, 3)) lines.push({ key: "intelPlot", country: e.actor, value: e.code });
      if (!covert.length) lines.push({ key: "intelNoPlots" });
      break;
    }
    case "economy": {
      lines.push({ key: "economyQol", country: t, value: T.qol, value2: T.pcGnp });
      lines.push({ key: "economyGrowth", country: t, value: T.gdpGrowth });
      if (P && t !== p) lines.push({ key: "economyCompare", country: t, value: T.econPower / Math.max(P.econPower, 1e-9) });
      // ◇ embarghi, petrolio, rifugiati
      if (w.embargoes && ctx.day !== undefined) {
        const hit = embargoLoss(w, rules, t, ctx.day);
        const by = w.embargoes.filter((e) => e.to === t).length;
        if (by) lines.push({ key: "economyEmbargo", country: t, value: by, value2: hit });
        const loss = t === p ? linkLoss(w, rules, t, ctx.day) : 0;
        if (loss >= 0.0005) lines.push({ key: "economyLinks", value: loss });
      }
      if (T.oil && T.oil >= 0.5) lines.push({ key: "economyOil", country: t, value: T.oil });
      if (w.oil && w.oil.price >= 1.05) lines.push({ key: "economyOilPrice", value: w.oil.price - 1 });
      const guests = refugeesIn(w, t);
      if (guests >= 1000) lines.push({ key: "economyRefugees", country: t, value: guests });
      for (const i of top(all, (i) => w.countries[i]!.qol, 3)) lines.push({ key: "economyTopQol", country: i, value: w.countries[i]!.qol });
      break;
    }
  }
  return lines;
}

/** Parere di un consigliere su un'azione: −2 contrario … +2 favorevole, con il motivo. */
export interface Opinion { advisor: AdvisorId; stance: number; reason: string }

/**
 * Riunione di gabinetto su un'azione del giocatore contro `t`: ciascun consigliere guarda il suo
 * campo (relazione e politica estera, forze, segretezza, opinione pubblica, economia).
 */
export function cabinetBriefing(ctx: AdvisorContext, t: number, code: number, odds = 1): { chance: number | null; opinions: Opinion[] } {
  const { world: w, rules, player: p } = ctx;
  const P = w.countries[p]!;
  const T = w.countries[t]!;
  const s = actionThreshold(w, rules, p, t, code);
  const chance = s === null ? null : Math.round(Math.min(Math.max(s * odds - 1, 0), 100));
  const [, aff] = affinity(rules, P, T);
  const rel = relationLevel(w, rules, p, t, 0);
  const hostile = [6, 10, 11, 12, 14, 15, 16, 19, 20, 21, 23, 24].includes(code);
  const friendly = rel >= 5 || aff >= 4;
  const opinions: Opinion[] = [];
  const say = (advisor: AdvisorId, stance: number, reason: string) => opinions.push({ advisor, stance: Math.max(-2, Math.min(2, stance)), reason });

  // Segretario di Stato: coerenza con la politica estera
  if (hostile && friendly) say("state", -2, "opinionInconsistent");
  else if (!hostile && friendly) say("state", 2, "opinionConsistent");
  else if (hostile) say("state", 0, "opinionRival");
  else say("state", 1, "opinionOpening");

  // Portavoce: opinione pubblica
  const pop = actionPopularity(code, aff, T.influence, w.worldPeace);
  say("press", pop <= -10 ? -2 : pop < 0 ? -1 : pop > 0 ? 1 : 0, pop < 0 ? "opinionUnpopular" : pop > 0 ? "opinionPopular" : "opinionNeutral");

  // Un parere per consigliere: chi è competente per l'azione ne valuta la riuscita
  if ([20, 21, 24].includes(code)) {
    // Difesa: rapporti di forza (e mai l'atomica)
    const stronger = P.milPower > T.milPower * 2;
    say("defense", code === 24 ? -2 : stronger ? 1 : -2, code === 24 ? "opinionNuclear" : stronger ? "opinionWeCanWin" : "opinionTooStrong");
  } else if (code >= 12 && code <= 16 && P.ler < 0.4) {
    // CIA: con una leadership debole la rete rischia di essere scoperta
    say("intelligence", -1, "opinionExposure");
  } else {
    const expert: AdvisorId = code >= 12 && code <= 16 ? "intelligence" : code >= 17 ? "defense" : code >= 7 ? "economy" : "security";
    if (chance === null) say(expert, 1, "opinionCertain");
    else say(expert, chance >= 60 ? 2 : chance >= 35 ? 1 : chance >= 15 ? -1 : -2, chance >= 35 ? "opinionLikely" : "opinionUnlikely");
  }
  // Capo di gabinetto: la presidenza
  if (ctx.popularity !== null && ctx.popularity < 40 && pop < 0) say("chief", -2, "opinionDanger");
  else say("chief", Math.sign(opinions.reduce((s, o) => s + o.stance, 0)), "opinionSummary");
  return { chance, opinions };
}
