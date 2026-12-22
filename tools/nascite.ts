/**
 * Stati che possono nascere durante una partita (`rules.history.newborns`): quote di PIL,
 * popolazione e soldati rispetto allo stato da cui si staccano, confini, regione e governo, presi
 * dal primo scenario del Factbook in cui esistono con dati completi.
 *
 * Uso (servono gli scenari: npm run scenari): npm run nascite
 * Scrive packages/data/src/nascite.json.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { it } from "vitest";
import { classicRules, generationRules } from "@melchior/data";
import { worldFromPack, type Newborn, type ScenarioPack } from "@melchior/core";

const pack = (y: number) => JSON.parse(readFileSync(resolve(import.meta.dirname, `../packages/app/public/scenarios/${y}.json`), "utf8")) as ScenarioPack;
/** Gruppi: stato che si scioglie, eredi, anno dei dati, e se la quota è sull'insieme dei soli nati. */
const GRUPPI: { parent: string; codes: string[]; year: number; whole: boolean }[] = [
  { parent: "SUHH", codes: ["RS", "UP", "BO", "MD", "EN", "LG", "LH", "GG", "AM", "AJ", "KZ", "UZ", "TX", "KG", "TI"], year: 1993, whole: true },
  { parent: "YUCS", codes: ["YI", "HR", "SI", "BK", "MK"], year: 1993, whole: true },
  { parent: "CSHH", codes: ["EZ", "LO"], year: 1993, whole: true },
  { parent: "ET", codes: ["ER"], year: 1995, whole: false },
  { parent: "ID", codes: ["TT"], year: 2003, whole: false },
  { parent: "YI", codes: ["MJ"], year: 2007, whole: false },
  { parent: "RI", codes: ["KV"], year: 2010, whole: false },
  { parent: "SU", codes: ["OD"], year: 2012, whole: false },
];
/** Quote militari dove il Factbook tace: gran parte dell'esercito resta a chi eredita lo stato. */
const TRUPPE: Record<string, number> = { UP: 0.17, BO: 0.03, KZ: 0.03, HR: 0.2, SI: 0.08, BK: 0.18, MK: 0.05 };

it("stati che possono nascere", () => {
  const out: Newborn[] = [];
  for (const g of GRUPPI) {
    const p = pack(g.year);
    const w = worldFromPack(p, classicRules, generationRules, 1);
    const at = (k: string) => w.countries.findIndex((c) => c.key === k);
    // lo stato di partenza nell'anno dei dati: YI si chiama RI dal 2006
    const rest = g.whole ? [] : [g.parent === "YI" ? "RI" : g.parent];
    const all = [...g.codes, ...rest].map((k) => w.countries[at(k)]!);
    const sum = (f: (c: (typeof all)[number]) => number) => all.reduce((s, c) => s + f(c), 0);
    const oil = sum((c) => c.oil ?? 0);
    for (const code of g.codes) {
      const c = w.countries[at(code)]!;
      const near = new Set(w.neighbours[at(code)]!.map((j) => w.countries[j]!.key));
      const r = w.regions.find((x) => x.members.some((m) => m.core && m.country === at(code)));
      const q = (x: number) => Math.round(x * 1e4) / 1e4;
      const people = q(c.population / sum((x) => x.population));
      out.push({
        code, name: c.name, parent: g.parent, gdp: q(c.econPower / sum((x) => x.econPower)), population: people,
        troops: TRUPPE[code] ?? q(people * 0.4), ideology: c.ideology, ethic: c.ethic, ambition: c.ambition,
        neighbours: [...near], region: r?.name ?? "", ...(oil && c.oil ? { oil: q(c.oil / oil) } : {}),
      });
    }
  }
  writeFileSync(resolve(import.meta.dirname, "../packages/data/src/nascite.json"), `[\n${out.map((n) => `  ${JSON.stringify(n)}`).join(",\n")}\n]\n`);
  console.log(out.map((n) => `${n.code} ${n.gdp} ${n.population} ${n.troops} ${n.ideology}${n.ethic} ${n.region} ${n.neighbours.join(",")} ${n.oil ?? ""}`).join("\n"));
});
