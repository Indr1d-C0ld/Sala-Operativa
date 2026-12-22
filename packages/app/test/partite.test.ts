import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { Simulation, worldFromPack, type ScenarioPack } from "@melchior/core";
import { classicRules as rules, generationRules } from "@melchior/data";
import { controlla, daFile, fotografa, inFile, nomeFile, schedaDi } from "../src/salvataggi.js";

const file = resolve(import.meta.dirname, "../public/scenarios/1990.json");

describe.skipIf(!existsSync(file))("partite su file", () => {
  const nuova = () => {
    const pack = JSON.parse(readFileSync(file, "utf8")) as ScenarioPack;
    const world = worldFromPack(pack, rules, generationRules, 7);
    const sim = new Simulation({ world, rules, seed: 7, start: new Date(Date.UTC(1990, 0, 1)), player: world.countries.findIndex((c) => c.key === "US"), history: true });
    for (let d = 0; d < 40; d++) sim.advanceDay();
    return { sim, g: fotografa(sim, { year: 1990, seed: 7, drift: 0, elections: true, storia: true, difficulty: "calm" }, pack) };
  };

  it("una partita esportata e importata continua uguale", () => {
    const { sim, g } = nuova();
    const h = daFile(inFile(g), rules);
    expect(h.setup).toEqual(g.setup);
    expect(h.scenario).toBe(g.scenario);
    expect(schedaDi(h, 0)).toEqual(schedaDi(g, 0));
    expect(nomeFile(h)).toBe("sala-operativa-1990-1990-02-10.json");
    const altra = Simulation.load(h.snapshot, rules);
    for (let d = 0; d < 60; d++) { sim.advanceDay(); altra.advanceDay(); }
    expect(altra.world).toEqual(sim.world);
  });

  it("un giorno in più cambia la firma", () => {
    const { sim, g } = nuova();
    sim.advanceDay();
    const dopo = { ...g, snapshot: sim.save() };
    expect(schedaDi(dopo, 0).firma).not.toBe(schedaDi(g, 0).firma);
  });

  it("rifiuta i file che non sono partite, o sono rovinati", () => {
    const { g } = nuova();
    const x = () => JSON.parse(inFile(g)) as Record<string, any>;
    const rovina = (f: (y: Record<string, any>) => void) => { const y = x(); f(y); return JSON.stringify(y); };
    const cattivi = [
      "", "ciao", "null", "[]", "{}", inFile(g).slice(0, 5000), JSON.stringify(g),
      rovina((y) => { y.version = 3; }),
      rovina((y) => { y.setup.year = "../../altro"; }),
      rovina((y) => { y.setup.year = 1812; }),
      rovina((y) => { y.setup.drift = 9; }),
      rovina((y) => { y.setup.paese = "XX"; }),
      rovina((y) => { y.setup.paese = "toString"; }),
      rovina((y) => { y.snapshot.nation = 7; }),
      rovina((y) => { y.snapshot.voteAnchor = "ieri"; }),
      rovina((y) => { y.snapshot.earlyVote = "domani"; }),
      rovina((y) => { y.snapshot.lastConfidence = -3; }),
      rovina((y) => { y.snapshot.player = 9999; }),
      rovina((y) => { y.snapshot.day = 1e15; }),
      rovina((y) => { y.snapshot.world.countries = []; }),
      rovina((y) => { delete y.snapshot.world.regions; }),
      rovina((y) => { y.snapshot.world.countries[3].econPower = "molto"; }),
    ];
    cattivi.forEach((t, k) => expect(() => daFile(t, rules), `caso ${k}`).toThrow());
  });

  it("tiene solo le scelte note, e apre i salvataggi vecchi senza quelle nuove", () => {
    const { g } = nuova();
    const y = controlla({ version: 1, setup: { year: 1990, seed: 1, drift: 0, elections: true, altro: "x", difficulty: "impossibile" }, snapshot: g.snapshot });
    expect(y.setup).toEqual({ year: 1990, seed: 1, drift: 0, elections: true });
    // il paese guidato, se c'è, si tiene
    expect(controlla({ version: 2, setup: { year: 1990, seed: 1, drift: 0, elections: true, paese: "IT" }, snapshot: g.snapshot }).setup.paese).toBe("IT");
  });
});
