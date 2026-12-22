import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { classicRules as rules, generationRules, sceneggiature } from "@melchior/data";
import { lastVote, planHistory, reactionOdds, reservedTo, Rng, Simulation, worldFromPack, type ScenarioPack } from "../src/index.js";

/** ◇ Il Regno Unito giocabile, tappa 3 di docs/PIANO-PAESI.md: elezioni quando conviene, guerre solo se le sceglie, atomica. */
const file = (anno: number) => resolve(import.meta.dirname, `../../app/public/scenarios/${anno}.json`);
const giorno = (s: string) => Date.parse(`${s}T00:00:00Z`) / 86_400_000;

describe("l'ultimo voto", () => {
  it("è quello vero, o quello che viene dalla cadenza", () => {
    const v = rules.nations["UK"]!.vote as Exclude<(typeof rules.nations)[string]["vote"], "november">;
    const a = giorno("1987-06-11");
    expect(lastVote(v, a, giorno("1990-01-01"))).toBe(a);
    expect(lastVote(v, a, giorno("1993-01-01"))).toBe(giorno("1992-06-11"));
    expect(lastVote(v, a, giorno("1997-06-11"))).toBe(giorno("1992-06-11"));
  });
});

describe.skipIf(![1990, 2001].every((a) => existsSync(file(a))))("guidare il Regno Unito", () => {
  const partita = (paese = "UK", anno = 1990, opz = {}) => {
    const world = worldFromPack(JSON.parse(readFileSync(file(anno), "utf8")) as ScenarioPack, rules, generationRules, 5, { drift: 0, protect: [paese] });
    const idx = (k: string) => world.countries.findIndex((c) => c.key === k);
    const sim = new Simulation({ world, rules, seed: 5, start: new Date(Date.UTC(anno, 0, 1)), player: idx(paese), interactive: true, alliances: true, elections: true, disasters: false, ...opz });
    return { sim, w: world, idx, noi: idx(paese) };
  };
  const snap = rules.nations["UK"]!.snap!;

  describe("elezioni quando conviene", () => {
    it("solo da due anni dopo il voto, con il capitale che serve, e non a ridosso della scadenza", () => {
      const { sim } = partita();
      sim.capital = 100;
      expect(sim.snapRefusal()).toBeNull();                       // si è votato nel giugno 1987
      sim.capital = snap.cost - 1;
      expect(sim.snapRefusal()).toBe("noCapital");
      expect(sim.callSnap()).toBe(false);
      sim.capital = 100;
      sim.day = giorno("1992-05-01");
      expect(sim.snapRefusal()).toBe("tooLate");
      sim.day = giorno("1993-01-01");
      expect(sim.snapRefusal()).toBe("tooSoon");
      sim.day = giorno("1994-07-01");
      expect(sim.snapRefusal()).toBeNull();
      expect(partita("US").sim.snapRefusal()).toBe("never");
      expect(partita("IT").sim.snapRefusal()).toBe("never");
    });

    it("costano capitale, restano nel salvataggio, la campagna sposta i voti e la legislatura riparte", () => {
      const { sim } = partita();
      sim.capital = 50;
      const voto = sim.day + snap.days;
      expect(sim.callSnap()).toBe(true);
      expect(sim.capital).toBe(50 - snap.cost);
      expect(sim.snapRefusal()).toBe("called");
      const copia = Simulation.load(JSON.parse(JSON.stringify(sim.save())), rules);
      expect([copia.nextVote(), copia.snapVote]).toEqual([voto, true]);
      while (copia.day < voto && !copia.gameOver) {
        copia.pending = null;
        copia.budget!.popularity = 80;
        copia.advanceDay();
      }
      const campagna = copia.reports.find((r) => r.key === "campaign")!;
      expect(campagna.value).toBeGreaterThanOrEqual(-snap.swing);
      expect(campagna.value).toBeLessThanOrEqual(snap.swing / 2);
      expect([copia.gameOver, copia.terms, copia.earlyVote, copia.snapVote]).toEqual([null, 2, null, false]);
      copia.pending = null;
      copia.capital = 100;
      copia.advanceDay();
      expect(copia.snapRefusal()).toBe("tooSoon");
      expect(new Date(copia.nextVote() * 86_400_000).getUTCFullYear()).toBe(1995);
    });

    it("un programma chiuso prima vale in proporzione: votare spesso non fa punti", () => {
      const punti = (presto: boolean) => {
        const { sim } = partita("UK", 1990, { agenda: true });
        sim.capital = 100;
        if (presto) sim.callSnap();
        const voto = sim.nextVote();
        while (sim.day < voto && !sim.gameOver) {
          sim.pending = null;
          sim.budget!.popularity = 80;
          sim.advanceDay();
        }
        return sim.agenda!.history[0]!.points;
      };
      expect(punti(true)).toBeLessThan(30);
      expect(punti(false)).toBeGreaterThan(70);
    });
  });

  describe("le guerre di Washington", () => {
    const conStoria = (paese: string, anno: number, fino: string, risposta: "honor" | "refuse" = "refuse") => {
      const { sim, w, idx, noi } = partita(paese, anno, { history: true, script: sceneggiature[anno] ?? null });
      const chieste: string[] = [];
      while (sim.day < giorno(fino) && !sim.gameOver) {
        const p = sim.pending;
        if (!p) { sim.budget!.popularity = 60; sim.advanceDay(); continue; }
        if (p.kind === "alliance") {
          if (p.coalition) chieste.push(w.countries[p.target]!.key);
          sim.decideAlliance(risposta);
        } else if (p.kind === "history") {
          chieste.push(p.event);
          sim.decideHistory(sim.pendingHistory()!.choices.findIndex((c) => !c.cost));
        } else if (p.kind === "reaction") sim.react("none");
        else sim.pending = null;
      }
      return { sim, w, idx, noi, chieste };
    };

    it("in Afghanistan e nel Golfo il Regno Unito combatte solo se lo sceglie chi lo guida", () => {
      const a = conStoria("UK", 2001, "2001-09-20");
      expect(a.chieste).toContain("AF");
      expect(a.w.wars.some((x) => x.sides.some((s) => s.countries.includes(a.noi)))).toBe(false);
      const b = conStoria("UK", 2001, "2001-09-20", "honor");
      expect(b.w.wars.find((x) => x.theater === b.idx("AF"))!.sides[0].countries).toContain(b.noi);
      const g = conStoria("UK", 1990, "1991-01-15");
      expect(g.chieste).toContain("uk_golfo");
      expect(g.chieste).not.toContain("KU");                      // lo chiede l'evento suo, una volta sola
    });

    it("per chi guida un altro paese il Regno Unito va in guerra come sempre", () => {
      const us = conStoria("IT", 2001, "2001-09-20");
      expect(us.w.wars.find((x) => x.theater === us.idx("AF"))!.sides[0].countries).toContain(us.idx("UK"));
    });

    it("il copione non fa agire il paese guidato", () => {
      const azioni = (paese: string) => conStoria(paese, 1990, "1990-08-10").sim.reports
        .filter((r) => r.key.startsWith("aiAction") && r.actor !== undefined).map((r) => r.actor);
      const { idx } = partita();
      expect(azioni("IT")).toContain(idx("UK"));
      expect(azioni("UK")).not.toContain(idx("UK"));
    });
  });

  it("ha testate vere: può minacciarne l'uso", () => {
    const { w, noi, idx } = partita();
    expect(w.countries[noi]!.warheads).toBeGreaterThan(100);
    expect(reactionOdds(w, rules, noi, idx("IZ"), { target: idx("KU") }).find((o) => o.reaction === "nuclearThreat")!.chance).toBeGreaterThan(0);
  });

  it("dodici eventi suoi, che non toccano agli altri", () => {
    const suoi = rules.history.events.filter((e) => reservedTo(e) === "UK").map((e) => e.id);
    expect(suoi).toHaveLength(12);
    const piano = (paese: string) => Object.keys(planHistory(rules.history.events, new Rng(1), giorno("1990-01-01"), paese));
    expect(piano("UK")).toEqual(expect.arrayContaining(suoi));
    for (const p of ["US", "IT"]) expect(piano(p).filter((id) => suoi.includes(id))).toEqual([]);
  });
});
