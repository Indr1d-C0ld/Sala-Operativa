import type { Rng } from "../rng.js";
import type { Rules } from "../rules.js";
import type { Country, WorldState } from "../types.js";
import { relationLevel } from "./relation.js";

/**
 * Reazione del giocatore a un'aggressione IA (originale: FUN_a482_25e6, overlay 31), aperta
 * prima di un attacco chirurgico o di un'invasione. Una reazione riuscita impedisce l'azione
 * ("%-s has prevented %-s from %-s %-s."); una fallita la lascia procedere.
 *
 * Termini comuni (P = giocatore, A = aggressore):
 *  - k = 2 se P e A sono nella stessa squadra (anche nessuna), 0,5 se A non ha squadra, 0,25 altrimenti;
 *  - L = quota militare di A / (15 se ha una squadra, 20 altrimenti) / 20: l'intensità;
 *  - rel = livello di relazione P–A; r = rand(1,100); la reazione riesce se r ≤ S.
 */
export const REACTIONS = ["none", "protest", "sanctions", "tradeCut", "militaryThreat", "nuclearThreat"] as const;
export type Reaction = (typeof REACTIONS)[number];

export interface ReactionOutcome {
  reaction: Reaction;
  prevented: boolean;
  /** Sanzioni bloccate dal veto di un membro permanente. */
  vetoed: boolean;
  threshold: number | null;
  roll: number | null;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(Math.max(x, lo), hi);

/** ◇ Che cosa pesa sulla credibilità di una minaccia: chi è aggredito e le minacce recenti. */
export interface ThreatContext {
  target?: number;
  /** Minacce dello stesso tipo ancora in memoria. */
  military?: number;
  nuclear?: number;
  /** ◇ Quanto pesano sul giocatore le crisi degli altri (`Nation.burden`, predefinito 1). */
  burden?: number;
}

const armed = (c: Country): boolean => c.nucLevel >= 1 && c.warheads > 0;

/** ◇ La posta in gioco: il nostro paese, un amico o chiunque altro. */
export function stakeOf(w: WorldState, rules: Rules, player: number, target?: number): number {
  const s = rules.reaction.threats.stake;
  return target === undefined || target === player ? s.self : relationLevel(w, rules, player, target, 0) >= 5 ? s.friend : s.other;
}

/** ◇ Popolarità che si perde a lasciare solo `target` (0 se non è il nostro paese né un amico). */
export function ignoredCost(w: WorldState, rules: Rules, player: number, target: number, burden = 1): number {
  const th = rules.reaction.threats;
  const ours = target === player || relationLevel(w, rules, player, target, 0) >= 5;
  return th.enabled && ours ? th.ignored * stakeOf(w, rules, player, target) * (target === player ? 1 : burden) : 0;
}

/** ◇ Fattore di una minaccia: posta in gioco × credibilità (1 con le formule dell'originale). */
export function threatFactor(w: WorldState, rules: Rules, player: number, reaction: Reaction, ctx: ThreatContext = {}): number {
  const th = rules.reaction.threats;
  if (!th.enabled || (reaction !== "militaryThreat" && reaction !== "nuclearThreat")) return 1;
  return stakeOf(w, rules, player, ctx.target) * (reaction === "nuclearThreat" ? th.nuclear.credibility ** (ctx.nuclear ?? 0) : th.military.credibility ** (ctx.military ?? 0));
}

/** ◇ Soglia finale di una reazione: formula dell'originale, più il nostro peso, per la credibilità. */
function adjusted(w: WorldState, rules: Rules, player: number, aggressor: number, reaction: Reaction, S: number, ctx?: ThreatContext): number {
  const th = rules.reaction.threats;
  if (!th.enabled) return S;
  const P = w.countries[player]!;
  const A = w.countries[aggressor]!;
  const weight = (p: number, a: number) => Math.min(1, p / (a + 1));
  const bonus = reaction === "sanctions" ? th.bonus.sanctions * weight(P.influence, A.influence)
    : reaction === "tradeCut" ? th.bonus.tradeCut * weight(P.econShare, A.econShare)
    : reaction === "militaryThreat" ? th.bonus.militaryThreat * weight(P.milShare, A.milShare) : 0;
  const f = threatFactor(w, rules, player, reaction, ctx);
  return reaction === "militaryThreat" || reaction === "nuclearThreat" ? Math.min(S + bonus, th.cap) * f : S + bonus;
}

/** ◇ Probabilità % che dopo una minaccia l'aggressore risponda con l'atomica. */
export function threatRisk(rules: Rules, reaction: Reaction, ambition: number): number {
  if (reaction !== "militaryThreat" && reaction !== "nuclearThreat") return 0;
  const th = rules.reaction.threats;
  return Math.min(100, ambition * (th.enabled ? th.nuclearRisk[reaction] : 1));
}

export function resolveReaction(w: WorldState, rules: Rules, rng: Rng, player: number, aggressor: number, reaction: Reaction, ctx?: ThreatContext): ReactionOutcome {
  const P = w.countries[player]!;
  const A = w.countries[aggressor]!;
  const out: ReactionOutcome = { reaction, prevented: false, vetoed: false, threshold: null, roll: null };
  if (reaction === "none") return out;

  const k = P.team === A.team ? 2 : A.team === 0 ? 0.5 : 0.25;
  const L = A.milShare / (A.team ? 15 : 20) / 20;
  const adj = (S: number) => adjusted(w, rules, player, aggressor, reaction, S, ctx);
  const rel = relationLevel(w, rules, player, aggressor, rng.int(0, 3));
  const roll = rng.int(1, 100);
  out.roll = roll;
  const peaceShift = (world: number, aggressorPeace: number) => {
    w.worldPeace += world;
    A.peace += aggressorPeace;
  };

  switch (reaction) {
    case "protest": {
      const num = ((2 * rel * (P.influence / (A.milShare + 1)) * k) / (A.ambition + 0.01)) + P.influence * k;
      const S = num / (Math.abs(Math.trunc(A.ethic - P.ethic)) + 2) + 2 * rel;
      out.threshold = S;
      out.prevented = roll <= S;
      // protestare contro un compagno di squadra costa comunque
      P.ler *= out.prevented && k < 2 ? 1.01 : 0.95;
      break;
    }
    case "sanctions": {
      const veto = rules.reaction.vetoPowers;
      const isVeto = (c: Country) => veto.includes(c.key);
      const members = w.countries.map((c, i) => [c, i] as const).filter(([c, i]) => isVeto(c) && c.econPower > 0 && i !== player);
      let vetoes = isVeto(A) ? 1 : 0;
      if (A.team) vetoes += members.filter(([c, i]) => i !== aggressor && c.team === A.team).length;
      if (vetoes) {
        out.vetoed = true;
        P.ler *= 0.98 ** vetoes;
        break;
      }
      const sum = w.countries.filter(isVeto).reduce((s, c) => s + c.influence, 0);
      const S = adj((((sum - A.influence) / (A.influence + 1)) / (2 * A.ambition + 0.01) / (2 * A.ambition + 0.01)) * A.ethic ** 2 + sum / 10);
      out.threshold = S;
      out.prevented = roll <= S;
      if (out.prevented) { P.ler *= 1.02; peaceShift(0.1 * L, -0.3 * L); }
      else { P.ler *= 0.98; peaceShift(-0.1 * L, 0.3 * L); }
      break;
    }
    case "tradeCut": {
      const slot = w.donors.indexOf(player);
      A.ambition *= 1.045;
      if (slot >= 0) {
        const level = A.tradeLevel[slot] ?? 3;                       // 4 nazione più favorita … 1 bloccato
        const S = adj(rel + ((P.econShare / (A.econShare + 1)) * (1 - ((4 - level) * 25) / 100) / (A.ambition + 0.1))
          * ((k + 0.05) / 2) * ((9 - A.ethic) / 3));
        out.threshold = S;
        out.prevented = roll <= S;
      }
      if (out.prevented) { P.ler *= 1.1; peaceShift(-L / 4, -L / 2); }
      else { P.ler *= 0.98; peaceShift(-L / 2, -L); }
      break;
    }
    case "militaryThreat": {
      P.ambition *= 1.01;
      if (P.ethic > 2.7) P.ethic *= 0.95;
      const S = adj(((rel * (P.milShare / (A.milShare + 1)) * k) / (A.ambition ** 2 + 0.01)) + 3 + (A.milShare / 1.5) * ((7 - P.ethic) / 4));
      out.threshold = S;
      out.prevented = roll <= S;
      if (out.prevented) { P.ler *= 1.03; A.ambition *= 0.96; peaceShift(-L, -3 * L); }
      else { P.ler *= 0.97; A.ambition *= 1.04; peaceShift(-L / 2, -1.5 * L); }
      break;
    }
    case "nuclearThreat": {
      P.ambition *= 1.02;
      if (P.ethic > 1.5) P.ethic *= 0.75;
      const S = adj((P.nucShare * (P.ambition / (A.ambition + 1)) + 50 - A.nucShare * 0.02 + 2 * rel) * ((7 - P.ethic) / 3));
      // ◇ chi non ha testate non spaventa nessuno
      out.threshold = armed(P) ? S : 0;
      A.ambition += 1;                                    // a482:4771–4ae8, dopo la soglia
      out.prevented = roll <= out.threshold;
      if (out.prevented) { P.ler *= rules.reaction.threats.enabled ? rules.reaction.threats.nuclearLer : 1.1; w.worldPeace -= 0.5; A.peace -= 1; P.peace -= 1; }
      else { P.ler *= 0.9; w.worldPeace -= 1; A.peace -= 2; P.peace -= 1; }
      break;
    }
  }
  w.worldPeace = clamp(w.worldPeace, 1, 6);
  for (const c of [A, P]) {
    c.peace = clamp(c.peace, 1, 6);
    c.ethic = clamp(c.ethic, 1, 6);
    c.ambition = clamp(c.ambition, 1, 6);
  }
  P.ler = clamp(P.ler, 0, 1);
  return out;
}

/** Azioni IA contro il giocatore che il giocatore accetta o respinge (nell'originale S = 101 o 0). */
export const DECISION_CODES = new Set([0, 1, 2, 3, 4, 5, 7, 18, 19, 22, 23]);

/** Azioni IA prima delle quali il giocatore può reagire. */
export const REACTION_CODES = new Set([20, 21, 25]);   // 25 solo se le truppe si ammassano a un confine ostile

/**
 * ◇ Probabilità e costo di una reazione, per la finestra di scelta (audit di dicembre 2026,
 * sezione 7.5). Stesse formule di `resolveReaction`, senza toccare il mondo e senza dadi: la
 * probabilità è la media sui quattro tiri rand(0,3) del livello di relazione.
 */
export interface ReactionOdds {
  reaction: Reaction;
  /** Probabilità % di fermare l'aggressione (0 se non si può: veto, commercio senza essere donatori). */
  chance: number;
  /** Sanzioni bloccate in partenza dal veto dell'aggressore o di un suo compagno di squadra. */
  vetoed: boolean;
  /** Fattore del nostro LER se la reazione riesce e se fallisce (1: nessun effetto). */
  lerSuccess: number;
  lerFailure: number;
  /** Calo della pace mondiale se riesce e se fallisce (le minacce agitano il mondo). */
  peaceSuccess: number;
  peaceFailure: number;
  /** Probabilità % di una risposta atomica dell'aggressore (dopo le minacce). */
  nuclearRisk: number;
  /** Fattore della nostra etica (le minacce la abbassano). */
  ethic: number;
  /** ◇ Credibilità della minaccia, 0–1 (1 per le altre reazioni). */
  credibility: number;
  /** ◇ Punti di popolarità presi se la reazione ferma l'aggressione, e persi se non basta. */
  popularitySuccess: number;
  popularityFailure: number;
}

export function reactionOdds(w: WorldState, rules: Rules, player: number, aggressor: number, ctx?: ThreatContext): ReactionOdds[] {
  const P = w.countries[player]!;
  const A = w.countries[aggressor]!;
  const k = P.team === A.team ? 2 : A.team === 0 ? 0.5 : 0.25;
  const L = A.milShare / (A.team ? 15 : 20) / 20;
  const rels = [0, 1, 2, 3].map((r) => relationLevel(w, rules, player, aggressor, r));
  const chance = (reaction: Reaction, S: (rel: number) => number) =>
    rels.reduce((s, rel) => s + Math.min(Math.max(Math.floor(adjusted(w, rules, player, aggressor, reaction, S(rel), ctx)), 0), 100), 0) / rels.length;
  const th = rules.reaction.threats;
  const nukes = armed(A);
  const veto = rules.reaction.vetoPowers;
  const isVeto = (c: Country) => veto.includes(c.key);
  const members = w.countries.map((c, i) => [c, i] as const).filter(([c, i]) => isVeto(c) && c.econPower > 0 && i !== player);
  const vetoes = (isVeto(A) ? 1 : 0) + (A.team ? members.filter(([c, i]) => i !== aggressor && c.team === A.team).length : 0);
  const sum = w.countries.filter(isVeto).reduce((s, c) => s + c.influence, 0);
  const slot = w.donors.indexOf(player);
  const level = slot >= 0 ? A.tradeLevel[slot] ?? 3 : 3;
  const tradeAmb = A.ambition * 1.045;
  const milAmb = P.ambition * 1.01;
  const milEthic = P.ethic > 2.7 ? P.ethic * 0.95 : P.ethic;
  const nucAmb = P.ambition * 1.02;
  const nucEthic = P.ethic > 1.5 ? P.ethic * 0.75 : P.ethic;
  const none = { vetoed: false, lerSuccess: 1, lerFailure: 1, peaceSuccess: 0, peaceFailure: 0, nuclearRisk: 0, ethic: 1, credibility: 1, popularitySuccess: 0, popularityFailure: 0 };
  const alone = ctx?.target === undefined ? 0 : ignoredCost(w, rules, player, ctx.target, ctx.burden);
  const gain = th.enabled ? th.prevented * stakeOf(w, rules, player, ctx?.target) : 0;
  const odds: ReactionOdds[] = [
    { reaction: "none", chance: 0, ...none },
    {
      ...none, reaction: "protest", lerSuccess: k < 2 ? 1.01 : 0.95, lerFailure: 0.95,
      chance: chance("protest", (rel) => (((2 * rel * (P.influence / (A.milShare + 1)) * k) / (A.ambition + 0.01)) + P.influence * k)
        / (Math.abs(Math.trunc(A.ethic - P.ethic)) + 2) + 2 * rel),
    },
    vetoes
      ? { ...none, reaction: "sanctions", vetoed: true, chance: 0, lerSuccess: 0.98 ** vetoes, lerFailure: 0.98 ** vetoes }
      : {
        ...none, reaction: "sanctions", lerSuccess: 1.02, lerFailure: 0.98, peaceSuccess: -0.1 * L, peaceFailure: 0.1 * L,
        chance: chance("sanctions", () => (((sum - A.influence) / (A.influence + 1)) / (2 * A.ambition + 0.01) / (2 * A.ambition + 0.01)) * A.ethic ** 2 + sum / 10),
      },
    {
      ...none, reaction: "tradeCut", lerSuccess: 1.1, lerFailure: 0.98, peaceSuccess: L / 4, peaceFailure: L / 2,
      chance: slot < 0 ? 0 : chance("tradeCut", (rel) => rel + ((P.econShare / (A.econShare + 1)) * (1 - ((4 - level) * 25) / 100) / (tradeAmb + 0.1))
        * ((k + 0.05) / 2) * ((9 - A.ethic) / 3)),
    },
    {
      ...none, reaction: "militaryThreat", lerSuccess: 1.03, lerFailure: 0.97, peaceSuccess: L, peaceFailure: L / 2,
      ethic: milEthic / P.ethic, nuclearRisk: nukes ? threatRisk(rules, "militaryThreat", Math.min(6, A.ambition * 1.04)) : 0,
      credibility: threatFactor(w, rules, player, "militaryThreat", ctx), popularityFailure: th.enabled ? th.popularity.militaryThreat : 0,
      chance: chance("militaryThreat", (rel) => ((rel * (P.milShare / (A.milShare + 1)) * k) / (A.ambition ** 2 + 0.01)) + 3 + (A.milShare / 1.5) * ((7 - milEthic) / 4)),
    },
    {
      ...none, reaction: "nuclearThreat", lerSuccess: th.enabled ? th.nuclearLer : 1.1, lerFailure: 0.9, peaceSuccess: 0.5, peaceFailure: 1,
      ethic: nucEthic / P.ethic, nuclearRisk: nukes ? threatRisk(rules, "nuclearThreat", Math.min(6, A.ambition + 1)) : 0,
      credibility: threatFactor(w, rules, player, "nuclearThreat", ctx), popularityFailure: th.enabled ? th.popularity.nuclearThreat : 0,
      chance: !armed(P) ? 0 : chance("nuclearThreat", (rel) => (P.nucShare * (nucAmb / (A.ambition + 1)) + 50 - A.nucShare * 0.02 + 2 * rel) * ((7 - nucEthic) / 3)),
    },
  ];
  // gli elettori guardano il risultato: chi difende un amico senza riuscirci ne paga una parte
  for (const o of odds) {
    if (o.reaction === "none") continue;
    o.popularityFailure += alone * th.failed[o.reaction];
    if (o.reaction !== "nuclearThreat") o.popularitySuccess = gain;
  }
  return odds;
}
