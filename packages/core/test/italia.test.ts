import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { classicRules as rules, generationRules } from "@melchior/data";
import { opinion, planHistory, reactionOdds, reservedTo, Rng, Simulation, worldFromPack, type ScenarioPack } from "../src/index.js";

/** ◇ L'Italia giocabile, tappa 2 di docs/PIANO-PAESI.md: alleata e non capofila, fiducia, scelte storiche. */
const file = (anno: number) => resolve(import.meta.dirname, `../../app/public/scenarios/${anno}.json`);
const giorno = (s: string) => Date.parse(`${s}T00:00:00Z`) / 86_400_000;

describe.skipIf(![1990, 2008].every((a) => existsSync(file(a))))("guidare l'Italia", () => {
  const partita = (paese = "IT", anno = 1990, opz = {}) => {
    const world = worldFromPack(JSON.parse(readFileSync(file(anno), "utf8")) as ScenarioPack, rules, generationRules, 5, { drift: 0, protect: [paese] });
    const idx = (k: string) => world.countries.findIndex((c) => c.key === k);
    const sim = new Simulation({ world, rules, seed: 5, start: new Date(Date.UTC(anno, 0, 1)), player: idx(paese), interactive: true, alliances: true, elections: true, disasters: false, ...opz });
    return { sim, w: world, idx, noi: idx(paese) };
  };
  /** Washington attacca Cuba, come farebbe l'IA. */
  const coalizione = (paese: string) => {
    const x = partita(paese);
    const [us, cu] = [x.idx("US"), x.idx("CU")];
    x.w.neighbours[us]!.push(cu);
    x.sim.pending = { kind: "reaction", actor: us, target: cu, code: 21 };
    x.sim.react("none");
    return { ...x, us, cu };
  };

  describe("alleata, non capofila", () => {
    it("se chi guida l'alleanza va in guerra si sceglie: truppe, solo basi, fuori", () => {
      for (const scelta of ["honor", "support", "refuse"] as const) {
        const { sim, w, noi, us, cu } = coalizione("IT");
        expect(sim.pending).toMatchObject({ kind: "alliance", actor: us, target: cu, alliance: "nato", coalition: true });
        const posta = sim.allianceStakes()!;
        const [pop, stima] = [sim.budget!.popularity, opinion(w, us, noi)];
        sim.decideAlliance(scelta);
        expect(sim.budget!.popularity).toBeCloseTo(pop + posta[scelta], 5);
        const guerra = w.wars.find((x) => x.theater === cu)!;
        expect(guerra.sides.some((s) => s.countries.includes(noi))).toBe(scelta === "honor");
        expect(w.embargoes?.some((e) => e.from === noi && e.to === cu) ?? false).toBe(scelta === "support");
        if (scelta === "refuse") expect(opinion(w, us, noi)).toBeLessThan(stima);
        else expect(opinion(w, us, noi)).toBeGreaterThan(stima);
        expect(sim.reports.some((r) => r.key === "coalitionAnswer")).toBe(true);
      }
    });

    it("la domanda non arriva a chi è fuori dall'alleanza, né a chi la guida", () => {
      expect(coalizione("SZ").sim.pending).toBeNull();
      const { sim, w, idx, noi } = partita("US");
      const cu = idx("CU");
      w.neighbours[noi]!.push(cu);
      (sim as unknown as { callCoalition(a: number, t: number): void }).callCoalition(noi, cu);
      expect(sim.pending).toBeNull();
    });

    it("onorare un patto impegna e costa meno a un membro che a chi lo guida", () => {
      const posta = (paese: string) => {
        const { sim, idx } = partita(paese);
        sim.pending = { kind: "alliance", actor: idx("RS"), target: idx("NO"), alliance: "nato" };
        return sim.allianceStakes()!;
      };
      const [it, us] = [posta("IT"), posta("US")];
      expect(it.troops).toBeLessThan(us.troops);
      expect(it.refuse).toBeLessThan(0);
      expect(it.refuse).toBeGreaterThan(us.refuse);
      expect(it.refuseLer).toBeGreaterThan(us.refuseLer);
    });

    it("chi non ha testate non può minacciarne l'uso, e le crisi altrui gli costano meno", () => {
      const costo = (paese: string) => { const { sim, idx } = partita(paese); return sim.ignoredCost(idx("FR")); };
      expect(costo("IT")).toBeGreaterThan(0);
      expect(costo("IT")).toBeLessThan(costo("US"));
      const { w, noi, idx } = partita();
      expect(w.countries[noi]!.warheads).toBe(0);
      expect(reactionOdds(w, rules, noi, idx("IZ"), { target: idx("KU") }).find((o) => o.reaction === "nuclearThreat")!.chance).toBe(0);
    });
  });

  describe("la fiducia del parlamento", () => {
    const crisi = () => {
      const x = partita();
      x.sim.budget!.popularity = 20;
      x.sim.pending = { kind: "confidence" };
      return x;
    };

    it("sotto la soglia, prima o poi, si apre una crisi di governo; sopra, mai", () => {
      const apre = (pop: number, paese = "IT") => {
        const { sim } = partita(paese);
        for (let k = 0; k < 60 && !sim.pending; k++) {
          sim.budget!.popularity = pop;
          (sim as unknown as { confidenceCheck(): void }).confidenceCheck();
        }
        return sim.pending?.kind;
      };
      expect(apre(30)).toBe("confidence");
      expect(apre(45)).toBeUndefined();
      expect(apre(20, "US")).toBeUndefined();
    });

    it("la posta diplomatica non copre la crisi: aspetta la fine del mese dopo", () => {
      for (let k = 0; k < 60; k++) {
        const { sim } = partita();
        for (let j = 0; j < k; j++) sim.rng.next();
        const lettera = { actor: 0, code: 1, day: sim.day };
        sim.mail = [lettera];
        sim.budget!.popularity = 20;
        sim.endOfMonth();
        if (sim.pending?.kind !== "confidence") { expect(sim.pending).toEqual({ kind: "mailbag", items: [lettera] }); continue; }
        expect(sim.mail).toEqual([lettera]);
        return;
      }
      expect.unreachable("nessuna crisi in 60 prove");
    });

    it("la fiducia costa capitale politico, e senza non si ottiene", () => {
      const { sim } = crisi();
      sim.capital = 10;
      expect(sim.decideConfidence("trust")).toBe(false);
      expect(sim.pending).toEqual({ kind: "confidence" });
      sim.capital = 40;
      expect(sim.decideConfidence("trust")).toBe(true);
      expect(sim.capital).toBe(40 - rules.nations["IT"]!.confidence!.cost);
      expect(sim.earlyVote).toBeNull();
    });

    it("il voto anticipato arriva dopo due mesi, resta nel salvataggio, e poi la legislatura riparte da lì", () => {
      const { sim } = crisi();
      const voto = sim.day + rules.nations["IT"]!.confidence!.days;
      sim.decideConfidence("early");
      const copia = Simulation.load(JSON.parse(JSON.stringify(sim.save())), rules);
      expect(copia.earlyVote).toBe(voto);
      expect(copia.nextVote()).toBe(voto);
      expect(copia.daysToElection).toBe(voto - copia.day);
      while (copia.day < voto && !copia.gameOver) {
        copia.pending = null;
        copia.budget!.popularity = 80;
        copia.advanceDay();
      }
      expect(copia.gameOver).toBeNull();
      expect(copia.terms).toBe(2);
      expect(copia.earlyVote).toBeNull();
      copia.pending = null;
      copia.advanceDay();
      const prossimo = new Date(copia.nextVote() * 86_400_000), questo = new Date(voto * 86_400_000);
      expect(prossimo.getUTCFullYear() - questo.getUTCFullYear()).toBe(5);
    });
  });

  describe("la storia vista da Roma", () => {
    const nostri = rules.history.events.filter((e) => reservedTo(e) === "IT");

    it("gli eventi italiani toccano solo a chi guida l'Italia, e quelli americani restano per tutti", () => {
      expect(nostri).toHaveLength(10);
      const piano = (paese: string) => Object.keys(planHistory(rules.history.events, new Rng(1), giorno("1990-01-01"), paese));
      for (const e of nostri) {
        expect(piano("IT"), e.id).toContain(e.id);
        expect(piano("US"), e.id).not.toContain(e.id);
      }
      expect(piano("IT")).toContain("golfo");
    });

    it("mandare le navi nel Golfo: soldati nostri in Kuwait, il conto e la gratitudine di Washington", () => {
      const { sim, w, idx, noi } = partita("IT", 1990, { history: true });
      sim.pending = { kind: "history", event: "it_golfo" };
      const [pop, stima] = [sim.budget!.popularity, opinion(w, idx("US"), noi)];
      expect(sim.decideHistory(0)).toBe(true);
      expect(sim.budget!.popularity).toBeLessThan(pop);
      expect(opinion(w, idx("US"), noi)).toBeGreaterThan(stima);
      expect(sim.reports.some((r) => r.key === "history" && r.event === "it_golfo" && r.branch === "partenza")).toBe(true);
    });

    it("una crisi che abbassa il PIL abbassa anche le spese in vigore e quelle proposte, nella stessa misura", () => {
      const { sim, w, noi } = partita("IT", 2008, { history: true });
      const b = sim.budget!;
      const [pil, spese, proposte] = [w.countries[noi]!.econPower, { ...b.spending }, { ...b.proposed.spending }];
      sim.pending = { kind: "history", event: "it_pandemia" };
      expect(sim.decideHistory(2)).toBe(true);
      const f = w.countries[noi]!.econPower / pil;
      expect(f).toBeLessThan(0.99);
      for (const k of ["defense", "social", "aid", "research"] as const) {
        expect(b.spending[k] / spese[k]).toBeCloseTo(f, 6);
        expect(b.proposed.spending[k] / proposte[k]).toBeCloseTo(f, 6);
      }
    });
  });
});
