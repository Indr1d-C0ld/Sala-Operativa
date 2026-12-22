import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { classicRules as rules, generationRules, sceneggiature } from "@melchior/data";
import { advisorReport, applyEffect, opinion, planHistory, reservedTo, Rng, Simulation, startWar, warTick, worldFromPack, type HistoryHost, type ScenarioPack } from "../src/index.js";

/** ◇ La Russia giocabile, tappa 4 di docs/PIANO-PAESI.md: il voto che pesa anche la LER, i vicini che guardano a ovest, gli eventi visti dall'altra parte. */
const file = (anno: number) => resolve(import.meta.dirname, `../../app/public/scenarios/${anno}.json`);
const giorno = (s: string) => Date.parse(`${s}T00:00:00Z`) / 86_400_000;
const scheda = rules.nations["RS"]!;
const orbita = scheda.orbit!;
const eventi = rules.history.events;
const suoi = eventi.filter((e) => reservedTo(e) === "RS");

describe.skipIf(![1992, 2008, 2026].every((a) => existsSync(file(a))))("guidare la Russia", () => {
  const partita = (anno = 1992, opz = {}, regole = rules, paese = "RS") => {
    const world = worldFromPack(JSON.parse(readFileSync(file(anno), "utf8")) as ScenarioPack, rules, generationRules, 5, { drift: 0, protect: [paese] });
    const idx = (k: string) => world.countries.findIndex((c) => c.key === k);
    const sim = new Simulation({ world, rules: regole, seed: 5, start: new Date(Date.UTC(anno, 0, 1)), player: idx(paese), interactive: true, alliances: true, elections: true, disasters: false, ...opz });
    return { sim, w: world, idx, noi: idx(paese) };
  };
  /** Le stesse regole, con la scheda russa cambiata. */
  const con = (x: object) => ({ ...rules, nations: { ...rules.nations, RS: { ...scheda, ...x } } });
  const guerraCon = (p: ReturnType<typeof partita>, k: string) => p.w.wars.find((x) => x.theater === p.idx(k));

  it("al voto contano la popolarità e la presa sul paese", () => {
    const j = scheda.judge!;
    expect(j.popularity + j.ler).toBeCloseTo(1);
    const { sim, w, noi } = partita();
    sim.budget!.popularity = 50;
    w.countries[noi]!.ler = 0.6;
    expect(sim.judgement).toBeCloseTo(50 * j.popularity + 60 * j.ler);
    w.countries[noi]!.ler = 0.2;
    expect(sim.judgement).toBeCloseTo(50 * j.popularity + 20 * j.ler);
  });

  it("comincia nel 1992, e chi parte dopo eredita i rancori delle guerre già fatte", () => {
    expect(scheda.from).toBe(1992);
    const { w, idx, noi } = partita(2026, { history: true });
    const senza = partita(2026, { history: true }, con({ grudges: undefined }));
    const oggi = scheda.grudges!.filter((g) => g.from <= 2026 && (g.to ?? 9999) >= 2026);
    expect(oggi).toHaveLength(1);
    for (const k of Object.keys(oggi[0]!.opinions)) expect(opinion(w, idx(k), noi), k).toBeLessThan(opinion(senza.w, idx(k), noi));
    expect(scheda.grudges!.every((g) => g.from > 1992)).toBe(true);
  });

  describe("i vicini che guardano a ovest", () => {
    const svelta = (press = orbita.press) => con({ orbit: { ...orbita, chance: 1, press }, protests: undefined, rival: { ...scheda.rival!, chance: 0 } });
    const chiede = (press = orbita.press) => {
      const p = partita(1992, {}, svelta(press));
      p.w.memory![p.idx("UP") * 1000 + p.noi] = -60;
      while (p.sim.day < giorno("1992-02-03") && p.sim.pending?.kind !== "orbit") { p.sim.pending = null; p.sim.advanceDay(); }
      expect(p.sim.pending).toEqual({ kind: "orbit", actor: p.idx("UP") });
      return p;
    };
    const stato = (p: ReturnType<typeof partita>) => ({
      pop: p.sim.budget!.popularity, ler: p.w.countries[p.noi]!.ler, capitale: p.sim.capital, debito: p.sim.budget!.debt,
      up: opinion(p.w, p.idx("UP"), p.noi), gg: opinion(p.w, p.idx("GG"), p.noi), us: opinion(p.w, p.idx("US"), p.noi),
    });

    it("chi si fida non chiede nulla", () => {
      const p = partita(1992, {}, svelta());
      for (const k of Object.keys(orbita.pulls)) if (p.idx(k) >= 0) p.w.memory![p.idx(k) * 1000 + p.noi] = 80;
      while (p.sim.day < giorno("1992-02-03")) { expect(p.sim.pending?.kind).not.toBe("orbit"); p.sim.pending = null; p.sim.advanceDay(); }
    });

    it("gli sconti costano capitale e soldi, e lo trattengono; senza capitale non si può", () => {
      const p = chiede();
      p.sim.capital = orbita.gift.cost - 1;
      expect(p.sim.decideOrbit("gift")).toBe(false);
      expect(p.sim.pending?.kind).toBe("orbit");
      p.sim.capital = 50;
      const a = stato(p);
      expect(p.sim.decideOrbit("gift")).toBe(true);
      const b = stato(p);
      expect(b.capitale).toBe(50 - orbita.gift.cost);
      expect(b.debito).not.toBe(a.debito);
      expect(b.up).toBeGreaterThan(a.up);
      expect(p.sim.orbitGone).toEqual([]);
    });

    it("lasciarlo andare costa poco, e scalda lui e l'Occidente", () => {
      const p = chiede();
      const a = stato(p);
      p.sim.decideOrbit("release");
      const b = stato(p);
      expect(p.sim.orbitGone).toEqual(["UP"]);
      expect(b.pop).toBeLessThan(a.pop);
      expect(b.up).toBeGreaterThan(a.up);
      expect(b.us).toBeGreaterThan(a.us);
    });

    it.each([[100, 1, []], [0, 0, ["UP"]]] as const)("le minacce non convengono mai: con riuscita %i%% si perde fiducia ovunque", (hold, resta, andati) => {
      const p = chiede({ ...orbita.press, hold });
      const a = stato(p);
      p.sim.decideOrbit("press");
      const b = stato(p);
      expect(p.sim.orbitGone).toEqual(andati);
      expect(p.sim.reports.filter((r) => r.key === "orbitAnswer").at(-1)).toMatchObject({ stage: 2, value: resta });
      for (const k of ["pop", "up", "gg", "us"] as const) expect(b[k], k).toBeLessThan(a[k]);
    });

    it("la risposta resta nel salvataggio, e il ministro degli Esteri dice chi si allontana", () => {
      const p = chiede();
      p.sim.decideOrbit("release");
      const copia = Simulation.load(JSON.parse(JSON.stringify(p.sim.save())), svelta());
      expect([copia.lastOrbit, copia.orbitGone]).toEqual([p.sim.day, ["UP"]]);
      const chiavi = advisorReport(copia.advisorContext(), "state", copia.player).map((l) => l.key);
      expect(chiavi).toEqual(expect.arrayContaining(["stateOrbit", "stateOrbitGone"]));
      const us = partita(1992, {}, rules, "US");
      expect(advisorReport(us.sim.advisorContext(), "state", us.noi).map((l) => l.key)).not.toContain("stateOrbit");
    });

    it("chi invade un vicino spaventa gli altri, e Washington non allenta", () => {
      const p = partita();
      const prima = [p.sim.neighbourTrust(p.idx("MD"))!, p.sim.rivalTrust()!];
      startWar(p.w, rules, p.noi, p.idx("GG"), p.sim.day);
      expect(p.sim.invading).toBe(true);
      expect(p.sim.neighbourTrust(p.idx("MD"))!).toBeCloseTo(prima[0]! - orbita.war);
      expect(p.sim.rivalTrust()!).toBeCloseTo(prima[1]! - scheda.rival!.war!);
    });
  });

  it("vincere una guerra porta meno gloria che altrove", () => {
    expect(scheda.glory).toBeLessThan(0.5);
    expect(rules.nations["US"]!.glory).toBeUndefined();
  });

  describe("gli eventi", () => {
    it("sedici suoi, che non toccano agli altri; Crimea e Ucraina generali non toccano a lui", () => {
      expect(suoi).toHaveLength(16);
      const piano = (paese: string) => Object.keys(planHistory(eventi, new Rng(1), giorno("1992-01-01"), paese));
      expect(piano("RS")).toEqual(expect.arrayContaining(suoi.map((e) => e.id)));
      for (const g of ["crimea", "ucraina"]) { expect(piano("RS")).not.toContain(g); expect(piano("US")).toContain(g); }
      for (const p of ["US", "IT", "UK", "CH"]) expect(piano(p).filter((id) => id.startsWith("ru_")), p).toEqual([]);
    });

    it("la scelta già pronta non fa mai guerre né stragi, e la violenza non rende", () => {
      const violento = (e: (typeof suoi)[number], ramo: string) => e.effects[ramo]!.some((x) => "war" in x || "cede" in x || ("toll" in x && x.people >= 1000));
      const somma = (e: (typeof suoi)[number], ramo: string) => e.effects[ramo]!.reduce((t, x) => t
        + ("popularity" in x ? scheda.judge!.popularity * x.popularity : 0) + ("ler" in x && "by" in x && x.ler === "RS" ? 100 * scheda.judge!.ler * x.by : 0), 0);
      const occidente = (e: (typeof suoi)[number], ramo: string) => e.effects[ramo]!.reduce((t, x) => t + ("opinion" in x && x.opinion[0] === "US" ? x.opinion[2] : 0), 0);
      let quanti = 0;
      for (const e of suoi) {
        const gratis = e.choices.find((c) => !c.cost)!;
        for (const o of gratis.outcomes) expect(violento(e, o.to), `${e.id} ${o.to}`).toBe(false);
        for (const c of e.choices) for (const o of c.outcomes) {
          if (!violento(e, o.to) || o.to === "contenuta") continue;   // un confine difeso non è un'aggressione
          quanti++;
          expect(somma(e, o.to), `${e.id} ${o.to}`).toBeLessThan(4);
          if (!e.id.match(/mobilitazione|fronte/)) expect(occidente(e, o.to), `${e.id} ${o.to}`).toBeLessThan(0);
        }
      }
      expect(quanti).toBeGreaterThanOrEqual(7);
    });

    it("dal 2008 nessuna guerra parte senza che lo decida chi gioca", () => {
      const p = partita(2008, { history: true, difficulty: "historical", script: sceneggiature[2008] }, con({ protests: undefined, confidence: undefined }));
      while (p.sim.day < giorno("2008-12-01") && !p.sim.gameOver) {
        if (p.sim.pending?.kind === "history") p.sim.decideHistory(p.sim.pendingHistory()!.choices.findIndex((c) => !c.cost));
        else p.sim.pending = null;
        p.sim.advanceDay();
        p.sim.budget!.popularity = 60;
        expect(guerraCon(p, "GG")).toBeUndefined();
      }
      expect(p.sim.gameOver).toBeNull();
    });

    it("dal 2026 la guerra c'è già: si può finire con una tregua o con un ritiro", () => {
      const host = (p: ReturnType<typeof partita>): HistoryHost => (p.sim as unknown as { historyHost: HistoryHost }).historyHost;
      for (const [effetto, terre] of [["tregua", true], ["ritirata", false]] as const) {
        const p = partita(2026, { history: true, script: sceneggiature[2026] });
        expect(guerraCon(p, "UP")).toBeDefined();
        const e = suoi.find((x) => x.id === "ru_fronte")!;
        const prima = p.w.countries[p.idx("UP")]!.population;
        for (const x of e.effects[effetto]!) applyEffect(p.w, rules, x, p.sim.day, host(p));
        expect(guerraCon(p, "UP"), effetto).toBeUndefined();
        expect(p.w.countries[p.idx("UP")]!.population < prima, effetto).toBe(terre);
      }
    });
  });

  it("una guerra di anni non perde mai il conto del fronte", () => {
    for (const seme of [1, 2, 3, 4]) {
      const p = partita(2026, { history: true, script: sceneggiature[2026] });
      const war = guerraCon(p, "UP")!;
      for (const s of war.sides) s.ler = 0.012;
      const rng = new Rng(seme);
      for (let d = 0; d < 400; d++) {
        const fine = warTick(p.w, rules, rng, war);
        expect(Number.isFinite(war.front!)).toBe(true);
        expect(Math.min(war.sides[0].ler, war.sides[1].ler)).toBeGreaterThan(0);
        if (fine !== null) break;
      }
    }
  });
});
