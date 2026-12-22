import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { classicRules as rules, generationRules } from "@melchior/data";
import { nextElection, nextVote, Simulation, voteAnchor, worldFromPack, type ScenarioPack } from "../src/index.js";

/** ◇ Paesi giocabili, tappa 1 (docs/PIANO-PAESI.md): schede, calendario del voto, eventi al paese giusto. */
const giorno = (s: string) => Date.parse(`${s}T00:00:00Z`) / 86_400_000;
const data = (d: number) => new Date(d * 86_400_000).toISOString().slice(0, 10);
const file = (anno: number) => resolve(import.meta.dirname, `../../app/public/scenarios/${anno}.json`);

describe("calendario del voto", () => {
  const voti = (paese: string, da: string, n: number) => {
    const v = rules.nations[paese]!.vote;
    const a = voteAnchor(v, giorno(da));
    const out: string[] = [];
    for (let d = giorno(da); out.length < n; ) {
      d = nextVote(v, a, d);
      out.push(data(d++));
    }
    return out;
  };

  it("conta la cadenza dall'ultimo voto vero prima della partita", () => {
    expect(voti("IT", "1990-01-01", 2)).toEqual(["1992-06-14", "1997-06-14"]);
    expect(voti("IT", "2026-01-01", 1)).toEqual(["2027-09-25"]);
    expect(voti("UK", "2008-01-01", 2)).toEqual(["2010-05-05", "2015-05-05"]);
    expect(voti("CH", "1990-01-01", 1)).toEqual(["1992-10-25"]);
    // la Russia passa da cinque a quattro, e poi a sei anni
    expect(voti("RS", "1992-01-01", 3)).toEqual(["1996-06-12", "2000-06-12", "2004-06-12"]);
    expect(voti("RS", "2008-01-01", 3)).toEqual(["2008-03-14", "2012-03-14", "2018-03-14"]);
  });

  it("gli Stati Uniti tengono il loro, e un paese senza scheda lo prende", () => {
    for (const d of ["1990-01-01", "1992-11-03", "1992-11-04", "2026-01-01"]) {
      expect(nextVote("november", null, giorno(d))).toBe(nextElection(giorno(d)));
    }
  });

  it("le date delle schede sono valide e in ordine", () => {
    for (const [codice, n] of Object.entries(rules.nations)) {
      expect(n.code).toBe(codice);
      if (n.vote === "november") continue;
      expect(n.vote.dates.map(giorno).every(Number.isInteger)).toBe(true);
      expect([...n.vote.dates].sort()).toEqual(n.vote.dates);
      if (n.judge) expect(n.judge.popularity + n.judge.ler + (n.judge.growth ?? 0)).toBeCloseTo(1);
    }
  });
});

describe.skipIf(!existsSync(file(1990)))("guidare un altro paese", () => {
  const partita = (paese: string, anno = 1990, opz = {}) => {
    const world = worldFromPack(JSON.parse(readFileSync(file(anno), "utf8")) as ScenarioPack, rules, generationRules, 5, { drift: 0, protect: [paese] });
    const player = world.countries.findIndex((c) => c.key === paese);
    return new Simulation({ world, rules, seed: 5, start: new Date(Date.UTC(anno, 0, 1)), player, interactive: true, history: true, disasters: false, ...opz });
  };
  /** L'evento del Kuwait, con le condizioni già vere e il giorno arrivato. */
  const golfo = (paese: string) => {
    const evento = { ...rules.history.events.find((e) => e.id === "golfo")!, when: [] };
    const sim = partita(paese);
    Object.assign(sim, { rules: { ...rules, history: { ...rules.history, events: [evento] } } });
    sim.history = { golfo: { day: sim.day + 1 } };
    const prima = { rally: { ...sim.rally } };
    sim.advanceDay();
    return { sim, prima };
  };

  it("gli eventi americani non chiedono, non premiano e non fanno pagare chi guida un altro paese", () => {
    const usa = golfo("US").sim;
    expect(usa.pending).toEqual({ kind: "history", event: "golfo" });
    const { sim, prima } = golfo("IT");
    expect(sim.pending?.kind).not.toBe("history");
    expect(sim.history!["golfo"]!.branch).toBe("guerra");
    expect(sim.rally).toEqual(prima.rally);
    // la guerra però comincia, e la guidano gli Stati Uniti
    const us = sim.world.countries.findIndex((c) => c.key === "US");
    expect(sim.world.wars.some((g) => g.sides[0].countries[0] === us)).toBe(true);
  });

  it("si vota, e si finisce l'agenda, con il calendario del paese", () => {
    const sim = partita("IT", 2026, { agenda: true });
    expect(data(sim.day + sim.daysToElection!)).toBe("2027-09-25");
    expect(data(sim.agenda!.end)).toBe("2027-09-25");
  });

  it("dove la scheda lo dice, nel giudizio pesa anche il LER", () => {
    const russia = partita("RS", 2008);
    const { popularity, ler } = rules.nations["RS"]!.judge!;
    expect(russia.judgement).toBeCloseTo(popularity * russia.budget!.popularity + 100 * ler * russia.world.countries[russia.player]!.ler);
    const usa = partita("US");
    expect(usa.judgement).toBe(usa.budget!.popularity);
  });

  it("il salvataggio ricorda paese e calendario; quelli di prima restano americani", () => {
    const sim = partita("RS", 2008);
    for (let k = 0; k < 40 && !sim.pending; k++) sim.advanceDay();
    const ripresa = Simulation.load(sim.save(), rules);
    expect([ripresa.nation, ripresa.voteAnchor, ripresa.daysToElection]).toEqual([sim.nation, sim.voteAnchor, sim.daysToElection]);
    const vecchio = partita("US").save();
    delete vecchio.nation;
    delete vecchio.voteAnchor;
    const usa = Simulation.load(vecchio, rules);
    expect(usa.nation).toBe("US");
    expect(data(usa.day + usa.daysToElection!)).toBe("1992-11-03");
  });
});
