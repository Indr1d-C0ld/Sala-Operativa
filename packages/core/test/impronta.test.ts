import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { classicRules as rules, generationRules, sceneggiature } from "@melchior/data";
import { initialBudget, Simulation, worldFromPack, type ScenarioPack } from "../src/index.js";

/**
 * L'impronta delle partite americane: con lo stesso seme e le stesse risposte la partita deve finire
 * allo stesso modo. Il lavoro sugli altri paesi giocabili (docs/PIANO-PAESI.md) non deve spostarla.
 * Se una regola cambia di proposito l'impronta cambia: si aggiornano i valori con quelli del test.
 */
const file = (anno: number) => resolve(import.meta.dirname, `../../app/public/scenarios/${anno}.json`);

function impronta(anno: number, seme: number, giorni = 6 * 365): string {
  const pack = JSON.parse(readFileSync(file(anno), "utf8")) as ScenarioPack;
  const world = worldFromPack(pack, rules, generationRules, seme, { drift: 0, protect: ["US"] });
  const player = world.countries.findIndex((c) => c.key === "US");
  const ind = pack.countries[player]!.indicators ?? {};
  const sim = new Simulation({
    world, rules, seed: seme, start: new Date(Date.UTC(anno, 0, 1)), player, interactive: true, counterIntel: true, mailbag: true,
    appeals: true, alliances: true, history: true, agenda: true, difficulty: "historical", script: sceneggiature[anno] ?? null,
    budget: initialBudget(world.countries[player]!, ind["budget_revenues_usd"]?.value, ind["budget_expenditures_usd"]?.value),
  });
  let n = 0;
  for (let g = 0; g < giorni && !sim.gameOver; g++) {
    sim.advanceDay();
    for (let k = 0; k < 50 && sim.pending; k++, n++) {
      const p = sim.pending;
      if (p.kind === "reaction") sim.react((["sanctions", "protest", "militaryThreat", "none"] as const)[n % 4]!);
      else if (p.kind === "decision") sim.decide(n % 2 === 0);
      else if (p.kind === "surrender") sim.decideSurrender("troops");
      else if (p.kind === "counterIntel") sim.decideCounterIntel("security");
      else if (p.kind === "mailbag") sim.decideMailbag([]);
      else if (p.kind === "alliance") sim.decideAlliance("honor");
      else if (p.kind === "appeal") sim.decideAppeal("none");
      else if (!sim.decideHistory(n % sim.pendingHistory()!.choices.length)) sim.decideHistory(sim.pendingHistory()!.choices.findIndex((c) => !c.cost));
    }
  }
  const s = sim.save();
  const pil = s.world.countries.reduce((t, c) => t + c.econPower, 0);
  return [s.day, s.rng, s.gameOver ?? "in carica", s.budget!.popularity.toFixed(4), pil.toPrecision(8), s.reports.length, s.agenda?.score].join(" ");
}

const ATTESE: Record<string, string> = {
  "1990/1": "9465 3114408284 playerOusted 12.5602 2.1398637e+8 2636 52",
  "1990/3": "8342 1248569270 electionLost 41.1432 1.9927943e+8 1393 141",
  "2008/1": "15650 2452992843 electionLost 36.3016 7.1485243e+8 1633 187",
  "2008/3": "15650 3943953185 electionLost 43.4785 7.1871968e+8 1516 195",
  "2026/1": "21495 3912613375 agendaComplete 58.5885 1.8273960e+9 888 159",
  "2026/3": "21495 2597409322 agendaComplete 65.9490 1.8246147e+9 889 166",
};

it.skipIf(!existsSync(file(1990)))("le partite con gli Stati Uniti restano identiche a parità di seme", () => {
  for (const [caso, attesa] of Object.entries(ATTESE)) {
    const [anno, seme] = caso.split("/").map(Number) as [number, number];
    expect(impronta(anno, seme), caso).toBe(attesa);
  }
});
