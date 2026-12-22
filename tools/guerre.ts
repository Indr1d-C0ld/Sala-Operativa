/**
 * Banco delle guerre: invasioni a comando, per vedere quanto durano e come finiscono (fronte,
 * tregue, rinforzi alleati). Il giocatore onora i patti o li tradisce (`patto`).
 *
 * Uso (servono gli scenari: npm run scenari):
 *   npm run guerre
 *   GUERRE='{"casi":[[2026,"RS","EN"]],"semi":12,"regole":{"front":{"enabled":false}}}' npm run guerre
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { it } from "vitest";
import { classicRules, generationRules, sceneggiature } from "@melchior/data";
import { Simulation, worldFromPack, type AllianceChoice, type Rules, type ScenarioPack } from "@melchior/core";

type Caso = [anno: number, attacca: string, difende: string];
const opz = {
  casi: [
    [1990, "IZ", "KU"], [1990, "SUHH", "GM"], [1990, "IZ", "IR"], [1990, "ET", "SO"], [2008, "RS", "GG"], [2008, "RS", "LG"], [2008, "US", "IZ"],
    [2026, "RS", "UP"], [2026, "RS", "EN"], [2026, "RS", "PL"], [2026, "KN", "KS"], [2026, "US", "IR"], [2026, "PK", "AF"], [2026, "BL", "PA"],
  ] as Caso[],
  semi: 10, anni: 6, patti: ["honor", "refuse"] as AllianceChoice[], regole: {} as Record<string, unknown>, ...JSON.parse(process.env.GUERRE ?? "{}"),
};
const fondi = <T>(base: T, extra: unknown): T => (extra === null || typeof extra !== "object" || Array.isArray(extra) ? (extra ?? base) as T
  : { ...base, ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, fondi((base as Record<string, unknown>)[k], v)])) } as T);
const rules: Rules = fondi(classicRules, opz.regole);

it("guerre a comando", () => {
  for (const [anno, a, d] of opz.casi) {
    const testo = readFileSync(resolve(import.meta.dirname, `../packages/app/public/scenarios/${anno}.json`), "utf8");
    for (const patto of opz.patti) {
      const fini: Record<string, number> = {};
      const durate: number[] = [];
      const fronti: number[] = [];
      for (let seme = 1; seme <= opz.semi; seme++) {
        const world = worldFromPack(JSON.parse(testo) as ScenarioPack, rules, generationRules, seme);
        const i = (k: string) => world.countries.findIndex((c) => c.key === k);
        const vera = sceneggiature[anno]?.wars.find((x) => x.attacker === a && x.defender === d);
        const sim = new Simulation({
          world, rules, seed: seme, start: new Date(Date.UTC(anno, 0, 1)), player: i("US"), interactive: true, alliances: true, elections: false, disasters: false,
          script: vera ? { year: anno, wars: [vera], events: [] } : null,
        });
        if (!vera) {
          if (a === "US") { sim.capital = 100; sim.act(21, i(d), 2); }
          else (sim as unknown as { execute: (a: number, t: number, c: number, f: number) => void }).execute(i(a), i(d), 21, 10);
        }
        const guerra = world.wars.find((x) => x.theater === i(d));
        let fine = guerra ? "in corso" : "nessuna guerra";
        let g = 0;
        let fronte = 0;
        for (; g < opz.anni * 365 && guerra && !sim.gameOver; g++) {
          fronte = Math.max(fronte, guerra.front ?? 0);
          const r0 = sim.reports.length;
          for (let k = 0; k < 20 && sim.pending; k++) {
            const p = sim.pending;
            if (p.kind === "reaction") sim.react("none");
            else if (p.kind === "alliance") sim.decideAlliance(patto);
            else if (p.kind === "decision") sim.decide(false);
            else if (p.kind === "surrender") sim.decideSurrender("troops");
            else break;
          }
          sim.advanceDay();
          if (!world.wars.includes(guerra)) {
            fine = sim.reports.slice(r0).find((r) => r.country === i(d) && ["warWon", "warTerritory", "warRegime", "warRepelled", "ceasefire", "peaceNegotiated", "liberated"].includes(r.key))?.key ?? "?";
            break;
          }
          if (g % 30 === 0) sim.reports.length = 0;
        }
        fini[fine] = (fini[fine] ?? 0) + 1;
        durate.push(g);
        fronti.push(fronte);
      }
      durate.sort((x, y) => x - y);
      console.log(`${anno} ${a}→${d} ${patto}: ${Object.entries(fini).map(([k, n]) => `${k} ${n}`).join(", ")}; giorni ${durate[0]}/${durate[durate.length >> 1]}/${durate.at(-1)}; fronte massimo medio ${(fronti.reduce((x, y) => x + y, 0) / fronti.length).toFixed(0)}`);
    }
  }
}, 600_000);
