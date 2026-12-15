import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { classicRules as rules, generationRules, sceneggiature } from "@melchior/data";
import {
  agendaEnd, newsLevel, reactionOdds, resolveReaction, REACTIONS, Rng, Simulation, worldFromPack,
  type Report, type Rules, type ScenarioPack, type WorldState,
} from "../src/index.js";

/**
 * Profondità del gioco (audit di dicembre 2026, sezione 7): sceneggiature storiche, generatore di
 * crisi, livelli di difficoltà, notizie per importanza, posta diplomatica, probabilità delle
 * reazioni, annali e agenda presidenziale.
 */
const pack = (year: number) => resolve(import.meta.dirname, `../../app/public/scenarios/${year}.json`);
const world = (year: number, seed = year) => worldFromPack(JSON.parse(readFileSync(pack(year), "utf8")) as ScenarioPack, rules, generationRules, seed, { protect: ["US"] });
const idx = (w: WorldState, k: string) => w.countries.findIndex((c) => c.key === k);
const day = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86_400_000;
const withRules = <K extends keyof Rules>(k: K, part: Partial<Rules[K]>): Rules => ({ ...rules, [k]: { ...(rules[k] as object), ...part } });

/** Risponde alla scelta in attesa come il giocatore passivo del banco di taratura. */
function answer(sim: Simulation): void {
  const p = sim.pending;
  if (!p) return;
  if (p.kind === "reaction") sim.react("none");
  else if (p.kind === "decision") sim.decide(false);
  else if (p.kind === "surrender") sim.decideSurrender("troops");
  else if (p.kind === "counterIntel") sim.decideCounterIntel("none");
  else if (p.kind === "appeal") sim.decideAppeal("none");
  else sim.decideMailbag([]);
}

/** Gioca `days` giorni da giocatore passivo, raccogliendo le notizie. */
function play(sim: Simulation, days: number): Report[] {
  const out: Report[] = [];
  for (let g = 0; g < days && !sim.gameOver; g++) {
    sim.advanceDay();
    for (let k = 0; k < 20 && sim.pending; k++) answer(sim);
    out.push(...sim.reports.splice(0));
  }
  return out;
}

const sim = (year: number, extra: Partial<ConstructorParameters<typeof Simulation>[0]> = {}, r: Rules = rules) => {
  const w = world(year);
  return new Simulation({
    world: w, rules: r, seed: 7, start: new Date(Date.UTC(year, 0, 1)), player: idx(w, "US"), interactive: true,
    counterIntel: true, mailbag: true, appeals: true, ...extra,
  });
};

describe("notizie per importanza", () => {
  const r = (x: Partial<Report>): Report => ({ day: 0, key: "aiActionSucceeded", ...x }) as Report;
  it("tre livelli: crisi, mondo, rumore", () => {
    expect(newsLevel(r({ key: "endOfMonth" }), 5)).toBe("noise");
    expect(newsLevel(r({ key: "socialSuppressed", stage: 9 }), 5)).toBe("noise");
    expect(newsLevel(r({ key: "socialHappened", stage: 4, country: 1 }), 5)).toBe("noise");
    expect(newsLevel(r({ key: "socialHappened", stage: 6, country: 1 }), 5)).toBe("world");
    expect(newsLevel(r({ key: "socialHappened", stage: 9, country: 1 }), 5)).toBe("world");
    expect(newsLevel(r({ key: "regimeChange", country: 1 }), 5)).toBe("crisis");
    expect(newsLevel(r({ key: "socialHappened", stage: 2, country: 5 }), 5)).toBe("crisis");
    expect(newsLevel(r({ key: "warStarted", actor: 1, country: 2 }), 5)).toBe("crisis");
    expect(newsLevel(r({ action: 6, actor: 1, country: 2 }), 5)).toBe("world");
    expect(newsLevel(r({ action: 4, actor: 1, country: 2 }), 5)).toBe("noise");
    expect(newsLevel(r({ action: 4, actor: 1, country: 5 }), 5)).toBe("crisis");
    expect(newsLevel(r({ key: "proposalRefused", actor: 1, country: 5 }), 5)).toBe("noise");
    expect(newsLevel(r({ key: "disaster", country: 1, value: 3000 }), 5)).toBe("crisis");
    expect(newsLevel(r({ key: "disaster", country: 1, value: 30 }), 5)).toBe("world");
  });
});

describe.skipIf(!existsSync(pack(1990)) || !existsSync(pack(2026)))("sceneggiature storiche", () => {
  it("1990: la guerra fra Somalia ed Etiopia è già in corso e l'Iraq invade il Kuwait il 3 agosto, dopo condanne e avvisi", () => {
    const s = sim(1990, { script: sceneggiature[1990]!, elections: false, disasters: false });
    const w = s.world;
    const [so, et, iz, ku] = ["SO", "ET", "IZ", "KU"].map((k) => idx(w, k));
    expect(w.wars.some((x) => x.theater === et && x.sides[0].countries.includes(so!))).toBe(true);
    expect(s.reports.some((r) => r.key === "warStarted" && r.actor === so && r.country === et)).toBe(true);
    const iraq = () => s.pending?.kind === "reaction" && s.pending.actor === iz && s.pending.target === ku && s.pending.code === 21;
    const news: Report[] = [];
    let asked = false;
    for (let g = 0; g < 250 && !asked; g++) {
      s.advanceDay();
      for (let k = 0; k < 20 && s.pending && !iraq(); k++) answer(s);
      news.push(...s.reports.splice(0));
      asked = iraq();
    }
    expect(asked).toBe(true);
    expect(s.day).toBe(day("1990-08-03"));
    expect(news.filter((r) => r.key === "ciaWarning" && r.actor === iz && r.country === ku)).toHaveLength(1);
    expect(news.some((r) => r.key === "troopsApproaching" && r.actor === iz && r.country === ku)).toBe(true);
    s.react("none");
    expect(w.wars.some((x) => x.theater === ku)).toBe(true);
  });

  it("2026: la guerra fra Russia e Ucraina è in corso dal 24 febbraio 2022", () => {
    const s = sim(2026, { script: sceneggiature[2026]! });
    const war = s.world.wars.find((x) => x.theater === idx(s.world, "UP"));
    expect(war?.sides[0].countries[0]).toBe(idx(s.world, "RS"));
    expect(war?.start).toBe(day("2022-02-24"));
  });

  it("2008: la Russia invade la Georgia l'8 agosto", () => {
    const s = sim(2008, { script: sceneggiature[2008]!, elections: false, disasters: false });
    const news = play(s, 222);
    expect(news.some((r) => r.key === "warStarted" && r.actor === idx(s.world, "RS") && r.country === idx(s.world, "GG"))).toBe(true);
  });
});

describe.skipIf(!existsSync(pack(2026)))("generatore di crisi e difficoltà", () => {
  it("dopo settimane di quiete una coppia ostile segue condanne, avviso CIA, truppe al confine; spento non succede", () => {
    const on = sim(2026, { difficulty: "historical", elections: false, disasters: false });
    const news = play(on, 365);
    const cia = news.filter((r) => r.key === "ciaWarning" && r.action === undefined);
    expect(cia.length).toBeGreaterThan(0);
    const c = cia[0]!;
    expect(news.some((r) => r.key === "troopsApproaching" && r.actor === c.actor && r.country === c.country && r.day > c.day)).toBe(true);
    expect(news.some((r) => r.key === "aiActionSucceeded" || r.key === "aiActionFailed")).toBe(true);
    const off = sim(2026, { difficulty: "historical", elections: false, disasters: false }, withRules("crises", { enabled: false }));
    const quiet = play(off, 365);
    expect(quiet.filter((r) => r.key === "troopsApproaching").length).toBeLessThan(news.filter((r) => r.key === "troopsApproaching").length);
  });

  it("la coppia non comprende mai il giocatore", () => {
    const s = sim(2026, { difficulty: "turbulent", elections: false, disasters: false });
    const news = play(s, 730);
    for (const r of news.filter((x) => x.key === "troopsApproaching")) {
      expect(r.actor).not.toBe(s.player);
      expect(r.country).not.toBe(s.player);
    }
  });

  it("il paese minacciato chiede aiuto; le truppe del giocatore fanno da filo d'inciampo", () => {
    const s = sim(2026, { difficulty: "historical", elections: false, disasters: false });
    let appeal: { actor: number; target: number } | null = null;
    for (let g = 0; g < 1500 && !appeal; g++) {
      s.advanceDay();
      if (s.pending?.kind === "appeal") appeal = { actor: s.pending.actor, target: s.pending.target };
      else answer(s);
    }
    expect(appeal).not.toBeNull();
    const { actor, target } = appeal!;
    expect(s.reports.some((r) => r.key === "ciaWarning" && r.actor === actor && r.country === target)).toBe(true);
    const out = s.decideAppeal("troops");
    expect(out).not.toBeNull();
    expect(s.world.deployments.some((d) => d.owner === s.player && d.location === target)).toBe(true);
    // con le truppe sul posto (e il filo d'inciampo certo) l'invasione diventa manovre al confine
    const sure = new Simulation({ world: structuredClone(s.world), rules: withRules("crises", { tripwire: 100 }), seed: 1,
      start: s.date, player: s.player, interactive: true });
    sure.queue.push({ kind: "action", actor, target, code: 21, day: sure.day + 1, hour: 1 });
    sure.advanceDay();
    expect(sure.reports.some((r) => r.key === "militaryExercises" && r.actor === actor && r.country === target)).toBe(true);
    expect(sure.world.wars.some((w) => w.theater === target && w.sides[0].countries.includes(actor))).toBe(false);
  });

  it("la pace iniziale dipende dal livello", () => {
    const peace = (d: "calm" | "historical" | "turbulent") => sim(2026, { difficulty: d }).world.worldPeace;
    expect(peace("calm")).toBeGreaterThan(peace("historical"));
    expect(peace("turbulent")).toBeLessThan(peace("historical"));
  });

  it("tick di guerra classico ogni sette giorni", () => {
    const s = sim(2026, { script: sceneggiature[2026]!, classicWarTick: true });
    expect(s.warTickDays).toBe(7);
    expect(Simulation.load(s.save(), rules).warTickDays).toBe(7);
  });
});

describe.skipIf(!existsSync(pack(2026)))("posta diplomatica", () => {
  it("le proposte minori aspettano la fine del mese; le altre fermano il tempo", () => {
    const s = sim(2026, { elections: false, disasters: false });
    const fr = idx(s.world, "FR");
    s.queue.push({ kind: "action", actor: fr, target: s.player, code: 4, day: s.day + 1, hour: 2 });
    s.advanceDay();
    expect(s.pending).toBeNull();
    expect(s.mail).toHaveLength(1);
    s.advanceDays(40);
    expect(s.pending?.kind).toBe("mailbag");
    s.decideMailbag([true]);
    expect(s.reports.some((r) => r.key === "proposalAccepted" && r.actor === fr && r.action === 4)).toBe(true);
    // la proposta sulla spesa militare ferma il tempo
    s.queue.push({ kind: "action", actor: fr, target: s.player, code: 18, day: s.day + 1, hour: 2 });
    s.advanceDays(3);
    expect(s.pending?.kind).toBe("decision");
  });

  it("senza l'opzione dell'interfaccia ogni proposta ferma il tempo", () => {
    const s = sim(2026, { mailbag: false, elections: false, disasters: false });
    s.queue.push({ kind: "action", actor: idx(s.world, "FR"), target: s.player, code: 4, day: s.day + 1, hour: 2 });
    s.advanceDay();
    expect(s.pending?.kind).toBe("decision");
  });
});

describe.skipIf(!existsSync(pack(2026)))("probabilità delle reazioni", () => {
  it("coincidono con le soglie della reazione vera", () => {
    const w0 = world(2026);
    const us = idx(w0, "US");
    for (const k of ["CH", "IR", "KN", "VE"]) {
      const a = idx(w0, k);
      const odds = reactionOdds(w0, rules, us, a);
      expect(odds.map((o) => o.reaction)).toEqual([...REACTIONS]);
      for (const o of odds) {
        expect(o.chance).toBeGreaterThanOrEqual(0);
        expect(o.chance).toBeLessThanOrEqual(100);
        if (o.reaction === "none" || o.vetoed) continue;
        // il livello di relazione degli Stati Uniti non dipende dal tiro: la soglia è una sola
        const w = structuredClone(w0);
        const out = resolveReaction(w, rules, new Rng(3), us, a, o.reaction);
        if (out.threshold === null) continue;
        expect(o.chance, `${k} ${o.reaction}`).toBe(Math.min(Math.max(Math.floor(out.threshold), 0), 100));
      }
    }
  });

  it("le sanzioni contro un membro permanente sono bloccate dal veto", () => {
    const w = world(2026);
    const odds = reactionOdds(w, rules, idx(w, "US"), idx(w, "RS"));
    expect(odds.find((o) => o.reaction === "sanctions")).toMatchObject({ vetoed: true, chance: 0 });
  });
});

describe.skipIf(!existsSync(pack(2026)) || !existsSync(pack(2025)))("annali e agenda", () => {
  it("un rapporto per anno, con le cause della popolarità", () => {
    const s = sim(2026, { script: sceneggiature[2026]!, difficulty: "historical", elections: false });
    play(s, 400);
    expect(s.annals).toHaveLength(1);
    const a = s.annals[0]!;
    expect(a.year).toBe(2026);
    expect(a.warsStarted).toBeGreaterThanOrEqual(1);
    expect(a.to - a.from).toBe(365);
    const causes = Object.values(a.causes).reduce((x, y) => x + y, 0);
    expect(a.popularity[1] - a.popularity[0]).toBeCloseTo(causes, 6);
    const sum = s.summary()!;
    expect(sum.from).toBe(a.from);
    expect(sum.to).toBe(s.day);
    // il salvataggio conserva gli annali
    expect(Simulation.load(s.save(), rules).annals).toEqual(s.annals);
  });

  it("fine dell'agenda: due mandati, o la fine del 2026 se lascia almeno due anni", () => {
    const start = (y: number) => Date.UTC(y, 0, 1) / 86_400_000;
    expect(agendaEnd(rules, start(1990))).toBe(day("1996-11-05"));
    expect(agendaEnd(rules, start(2025))).toBe(day("2027-01-01"));
    expect(agendaEnd(rules, start(2026))).toBe(day("2028-11-07"));
  });

  it("con l'agenda la partita finisce vinta, con il punteggio dei mandati", () => {
    const s = sim(2025, { agenda: true, difficulty: "calm", disasters: false });
    expect(s.agenda?.objectives).toHaveLength(rules.agenda.perTerm);
    expect(s.agendaProgress()).toHaveLength(rules.agenda.perTerm);
    const news: Report[] = [];
    for (let g = 0; g < 800 && !s.gameOver; g++) {
      s.budget!.popularity = 70;
      news.push(...play(s, 1));
    }
    expect(s.gameOver).toBe("agendaComplete");
    expect(s.day).toBe(day("2027-01-01"));
    expect(s.agenda!.history).toHaveLength(1);
    expect(s.agenda!.score).toBeGreaterThanOrEqual(70);
    expect(news.some((r) => r.key === "agendaComplete")).toBe(true);
  });

  it("salvataggio e ripresa con sceneggiatura, crisi, posta e agenda danno la stessa partita", () => {
    const a = sim(1990, { script: sceneggiature[1990]!, difficulty: "turbulent", agenda: true });
    play(a, 200);
    const b = Simulation.load(a.save(), rules);
    const ra = play(a, 200);
    const rb = play(b, 200);
    expect(rb).toEqual(ra);
    expect(b.save()).toEqual(a.save());
  });
});
