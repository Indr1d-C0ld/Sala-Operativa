import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { classicRules as rules, generationRules } from "@melchior/data";
import { advisorReport, opinion, planHistory, reservedTo, Rng, Simulation, worldFromPack, type ScenarioPack } from "../src/index.js";

/** ◇ La Cina giocabile, tappa 4 di docs/PIANO-PAESI.md: il congresso al posto del voto, la piazza, Washington avversaria. */
const file = (anno: number) => resolve(import.meta.dirname, `../../app/public/scenarios/${anno}.json`);
const giorno = (s: string) => Date.parse(`${s}T00:00:00Z`) / 86_400_000;
const scheda = rules.nations["CH"]!;

describe.skipIf(![1990, 2026].every((a) => existsSync(file(a))))("guidare la Cina", () => {
  const partita = (paese = "CH", anno = 1990, opz = {}, regole = rules) => {
    const world = worldFromPack(JSON.parse(readFileSync(file(anno), "utf8")) as ScenarioPack, rules, generationRules, 5, { drift: 0, protect: [paese] });
    const idx = (k: string) => world.countries.findIndex((c) => c.key === k);
    const sim = new Simulation({ world, rules: regole, seed: 5, start: new Date(Date.UTC(anno, 0, 1)), player: idx(paese), interactive: true, alliances: true, elections: true, disasters: false, ...opz });
    return { sim, w: world, idx, noi: idx(paese) };
  };
  /** Le stesse regole, con la scheda cinese cambiata. */
  const con = (x: object) => ({ ...rules, nations: { ...rules.nations, CH: { ...scheda, ...x } } });
  /** Va avanti fino a una scelta del tipo dato (le altre si lasciano cadere), o fino al giorno dato. */
  const finoA = (sim: Simulation, kind: string, fine: number) => {
    while (sim.day < fine && !sim.gameOver && sim.pending?.kind !== kind) {
      sim.pending = null;
      sim.advanceDay();
    }
    return sim.pending?.kind === kind;
  };

  describe("il congresso", () => {
    it("pesa popolarità, LER e crescita; la crescita attesa vale metà dei suoi punti", () => {
      const j = scheda.judge!;
      expect(j.popularity + j.ler + j.growth!).toBeCloseTo(1);
      const { sim, w, noi } = partita();
      const P = w.countries[noi]!;
      const attesa = (scheda.expects as [number, number][])[0]![1];
      sim.budget!.popularity = 60;
      P.ler = 0.5;
      const danno = P.gdpGrowth - sim.realGrowth;
      P.gdpGrowth = attesa + danno;
      expect(sim.judgement).toBeCloseTo(60 * j.popularity + 50 * j.ler + 50 * j.growth!);
      P.gdpGrowth = attesa + danno - 0.05;
      expect(sim.judgement).toBeCloseTo(60 * j.popularity + 50 * j.ler);
      P.gdpGrowth = attesa + danno + 0.05;
      expect(sim.judgement).toBeCloseTo(60 * j.popularity + 50 * j.ler + 100 * j.growth!);
    });

    it("si riunisce alla data vera, e boccia chi ha consenso ma non crescita né presa sul paese", () => {
      const esito = (ler: number, crescita: number) => {
        const { sim, w, noi } = partita();
        const quando = giorno("1992-10-25");
        expect(sim.nextVote()).toBe(quando);
        while (sim.day < quando && !sim.gameOver) {
          sim.pending = null;
          sim.budget!.popularity = 62;
          w.countries[noi]!.ler = ler;
          w.countries[noi]!.gdpGrowth = crescita;
          sim.advanceDay();
        }
        return sim.gameOver;
      };
      expect(esito(0.55, 0.04)).toBeNull();
      expect(esito(0.3, 0)).toBe("electionLost");
    });

    it("fra un congresso e l'altro i dirigenti guardano il giudizio intero, non la sola popolarità", () => {
      const prova = (popolarita: number, ler: number, crescita: number) => {
        const { sim, w, noi } = partita("CH", 1990, {}, con({ confidence: { ...scheda.confidence!, chance: 1 }, protests: undefined }));
        sim.budget!.popularity = popolarita;
        w.countries[noi]!.ler = ler;
        w.countries[noi]!.gdpGrowth = crescita;
        return { sim, crisi: finoA(sim, "confidence", giorno("1990-02-02")) };
      };
      expect(prova(36, 0.8, 0.06).crisi).toBe(false);             // un parlamento lo sfiducerebbe
      const { sim, crisi } = prova(50, 0.35, -0.02);
      expect(crisi).toBe(true);
      expect(sim.trust).toBeLessThan(scheda.confidence!.below);
      expect(sim.decideConfidence("early")).toBe(true);
      expect(sim.nextVote()).toBe(sim.day + scheda.confidence!.days);
    });

    it("non si indice a piacere, e il capo di gabinetto dice giudizio e crescita attesa", () => {
      const { sim, noi } = partita();
      sim.capital = 100;
      expect(sim.snapRefusal()).toBe("never");
      const chiavi = (s: Simulation, i: number) => advisorReport(s.advisorContext(), "chief", i).map((l) => l.key);
      expect(chiavi(sim, noi)).toEqual(expect.arrayContaining(["chiefJudgement", "chiefGrowth"]));
      const us = partita("US");
      expect(chiavi(us.sim, us.noi)).not.toContain("chiefJudgement");
    });
  });

  describe("la piazza", () => {
    const sempre = con({ protests: { ...scheda.protests!, chance: 1 }, confidence: undefined });
    const inPiazza = () => {
      const p = partita("CH", 1990, {}, sempre);
      p.sim.budget!.popularity = 40;                             // sotto la soglia anche senza malcontento
      p.w.countries[p.noi]!.ler = 0.6;
      expect(finoA(p.sim, "protest", giorno("1990-02-02"))).toBe(true);
      return p;
    };
    const stato = (p: ReturnType<typeof partita>) => {
      const P = p.w.countries[p.noi]!;
      return { pop: p.sim.budget!.popularity, ler: P.ler, gente: P.population, capitale: p.sim.capital, us: opinion(p.w, p.idx("US"), p.noi) };
    };

    it("chi sta bene non scende in strada", () => {
      const { sim, w, noi } = partita("CH", 1990, {}, sempre);
      sim.budget!.popularity = 62;
      w.countries[noi]!.gdpGrowth = 0.05;
      expect(w.countries[noi]!.outcry).toBeLessThan(scheda.protests!.outcry);
      expect(finoA(sim, "protest", giorno("1990-02-02"))).toBe(false);
    });

    it("trattare costa capitale e un po' di presa, e guadagna consenso; senza capitale non si può", () => {
      const p = inPiazza();
      p.sim.capital = scheda.protests!.talk.cost - 1;
      expect(p.sim.decideProtest("talk")).toBe(false);
      expect(p.sim.pending?.kind).toBe("protest");
      p.sim.capital = 50;
      const a = stato(p);
      expect(p.sim.decideProtest("talk")).toBe(true);
      const b = stato(p);
      expect(b.pop).toBeGreaterThan(a.pop);
      expect(b.ler).toBeLessThan(a.ler);
      expect(b.capitale).toBe(50 - scheda.protests!.talk.cost);
      expect(b.gente).toBe(a.gente);
    });

    it("la forza fa morti, toglie consenso e raffredda le democrazie, e non conviene al giudizio", () => {
      const p = inPiazza();
      const a = stato(p);
      p.sim.decideProtest("force");
      const b = stato(p);
      const morti = p.sim.reports.filter((r) => r.key === "protestAnswer").at(-1)!.value!;
      const [da, fino] = scheda.protests!.force.toll;
      expect(morti).toBeGreaterThanOrEqual(da);
      expect(morti).toBeLessThanOrEqual(fino);
      expect(a.gente - b.gente).toBe(morti);
      expect(b.pop).toBeLessThan(a.pop);
      expect(b.us).toBeLessThan(a.us);
      const j = scheda.judge!, { talk, force } = scheda.protests!;
      const punti = (x: { popularity: number; ler: number }) => j.popularity * x.popularity + 100 * j.ler * x.ler;
      expect(punti(force)).toBeLessThan(punti(talk));
      expect(punti(force)).toBeLessThan(0);
    });

    it("poi c'è una pausa, che resta nel salvataggio", () => {
      const p = inPiazza();
      p.sim.decideProtest("wait");
      const copia = Simulation.load(JSON.parse(JSON.stringify(p.sim.save())), sempre);
      copia.budget!.popularity = 40;
      expect(copia.lastProtest).toBe(p.sim.day);
      expect(finoA(copia, "protest", p.sim.day + scheda.protests!.pause - 31)).toBe(false);
    });

    it("dove si vota non c'è", () => {
      for (const paese of ["US", "IT", "UK"]) expect(rules.nations[paese]!.protests, paese).toBeUndefined();
    });
  });

  describe("Washington avversaria", () => {
    const svelta = con({ rival: { ...scheda.rival!, chance: 1 }, protests: undefined, confidence: undefined });
    const chiave = (w: ReturnType<typeof partita>["w"], a: number, b: number) => w.embargoes!.find((e) => e.from === a && e.to === b);

    it("stringe un gradino alla volta quando si fida poco, con gli alleati al secondo, e poi allenta", () => {
      const { sim, w, idx, noi } = partita("CH", 1990, {}, svelta);
      const us = idx("US"), ja = idx("JA");
      const umore = (v: number) => { w.memory![us * 1000 + noi] = v; expect(opinion(w, us, noi)).toBe(v); };
      const mese = (v: number) => {
        const m = sim.date.getUTCMonth();
        while (sim.date.getUTCMonth() === m && !sim.gameOver) { sim.pending = null; umore(v); sim.budget!.popularity = 60; sim.advanceDay(); }
      };
      mese(0);
      expect(sim.rivalStage).toBe(0);
      mese(-90);
      expect([sim.rivalStage, chiave(w, us, noi)?.weight, chiave(w, ja, noi)]).toEqual([1, scheda.rival!.weights[0], undefined]);
      mese(-90);
      expect([sim.rivalStage, chiave(w, us, noi)?.weight, chiave(w, ja, noi)?.weight]).toEqual([2, scheda.rival!.weights[1], scheda.rival!.weights[1]]);
      const copia = Simulation.load(JSON.parse(JSON.stringify(sim.save())), svelta);
      expect(copia.rivalStage).toBe(2);
      mese(60);
      expect([sim.rivalStage, chiave(w, us, noi)?.weight, chiave(w, ja, noi)]).toEqual([1, scheda.rival!.weights[0], undefined]);
      mese(60);
      expect([sim.rivalStage, chiave(w, us, noi)]).toEqual([0, undefined]);
      expect(sim.reports.filter((r) => r.key === "rivalStep").map((r) => [r.stage, r.value])).toEqual([[1, 1], [2, 1], [1, -1], [0, -1]]);
    });

    it("diffida di più quanto più pesiamo", () => {
      const { sim, w, idx, noi } = partita();
      w.countries[noi]!.influence = 2;
      const prima = sim.rivalTrust()!;
      w.countries[noi]!.influence = w.countries[idx("US")]!.influence;
      expect(sim.rivalTrust()!).toBeLessThan(prima);
      expect(partita("US").sim.rivalTrust()).toBeNull();
    });

    it("mentre stringe non offre amicizia, e le sue proposte arrivano di rado", () => {
      const { sim, w, idx } = partita("CH", 2026, { mailbag: true });
      const us = idx("US");
      const giorni: number[] = [];
      const amiche: number[] = [];
      const fine = sim.day + 3 * 365;
      while (sim.day < fine && !sim.gameOver) {
        const p = sim.pending;
        const codici = p?.kind === "mailbag" ? p.items.filter((m) => m.actor === us) : [];
        for (const m of codici) {
          giorni.push(m.day);
          if ([0, 3, 5, 7].includes(m.code) && sim.rivalStage > 0) amiche.push(m.code);
        }
        if (p?.kind === "decision" && p.actor === us) giorni.push(sim.day);
        sim.pending = null;
        sim.budget!.popularity = 60;
        w.countries[sim.player]!.ler = 0.6;
        sim.advanceDay();
      }
      giorni.sort((a, b) => a - b);
      for (let k = 1; k < giorni.length; k++) expect(giorni[k]! - giorni[k - 1]!).toBeGreaterThanOrEqual(scheda.rival!.pause);
      expect(amiche.length).toBeLessThanOrEqual(1);               // al più quella già in viaggio
      expect(sim.reports.some((r) => r.key === "aiActionSucceeded" && r.actor === us && r.country === sim.player && r.action === 20)).toBe(false);
    });
  });

  it("quattordici eventi suoi, che non toccano agli altri", () => {
    const suoi = rules.history.events.filter((e) => reservedTo(e) === "CH").map((e) => e.id);
    expect(suoi).toHaveLength(14);
    const piano = (paese: string) => Object.keys(planHistory(rules.history.events, new Rng(1), giorno("1990-01-01"), paese));
    expect(piano("CH")).toEqual(expect.arrayContaining(suoi));
    for (const p of ["US", "IT", "UK"]) expect(piano(p).filter((id) => suoi.includes(id))).toEqual([]);
  });

  it("negli eventi la scelta che costa vite non premia: consenso, presa sul paese o fiducia calano", () => {
    const effetti = (id: string, ramo: string) => rules.history.events.find((e) => e.id === id)!.effects[ramo]!;
    for (const [id, ramo] of [["ch_piazza", "esercito"], ["ch_virus", "taciuto"], ["ch_sars", "negata"]] as const) {
      const e = effetti(id, ramo);
      const popolarita = e.reduce((t, x) => t + ("popularity" in x ? x.popularity : 0), 0);
      const ler = e.reduce((t, x) => t + ("ler" in x && "by" in x ? x.by : 0), 0);
      expect(popolarita, id).toBeLessThan(-5);
      expect(ler, id).toBeLessThan(0);
    }
  });
});
