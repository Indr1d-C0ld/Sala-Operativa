import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { classicRules as rules, generationRules } from "@melchior/data";
import { evaluateBudget, Simulation, worldFromPack, type Rules, type ScenarioPack } from "../src/index.js";

/** ◇ Fase 1 della revisione del 22 dicembre 2026: le scelte del giocatore hanno un peso. */
const PACK = resolve(import.meta.dirname, "../../app/public/scenarios/2026.json");

describe.skipIf(!existsSync(PACK))("scelte che pesano", () => {
  const partita = (r: Rules = rules, seed = 3) => {
    const w = worldFromPack(JSON.parse(readFileSync(PACK, "utf8")) as ScenarioPack, r, generationRules, 2026);
    const idx = (k: string) => w.countries.findIndex((c) => c.key === k);
    return { w, idx, sim: new Simulation({ world: w, rules: r, seed, start: new Date(Date.UTC(2026, 0, 1)), player: idx("US"), interactive: true }) };
  };
  const minaccia = (sim: Simulation, actor: number, target: number) => {
    sim.pending = { kind: "reaction", actor, target, code: 21 };
    return sim.pendingOdds()!.find((o) => o.reaction === "nuclearThreat")!;
  };

  it("il capitale politico limita le azioni di un giorno, e torna col tempo", () => {
    const { sim, idx } = partita();
    const pop = sim.budget!.popularity;
    let n = 0;
    while (n < 100 && typeof sim.act(3, idx("CH")) !== "string") n++;
    expect(n).toBeGreaterThan(1);
    expect(n).toBeLessThan(10);
    expect(sim.act(3, idx("CH"))).toBe("noCapital");
    expect(sim.budget!.popularity - pop).toBeLessThan(1.5);
    const left = sim.capital;
    sim.endOfMonth();
    expect(sim.capital).toBeGreaterThan(left);
    expect(sim.capital).toBeLessThanOrEqual(rules.capital.max);
  });

  it("ripetere un'azione sullo stesso paese costa di più e riesce meno; il ricordo svanisce", () => {
    const { sim, idx } = partita();
    const [cn, fr] = [idx("CH"), idx("FR")];
    const cost = sim.actionCost(6, cn);
    sim.act(6, cn);
    expect(sim.actionCost(6, cn)).toBeGreaterThan(cost);
    expect(sim.actionOdds(6, cn)).toBeCloseTo(rules.capital.repeatChance);
    expect(sim.actionOdds(6, fr)).toBe(1);
    sim.day += rules.capital.memoryDays;
    expect(sim.actionCost(6, cn)).toBe(cost);
    expect(sim.actionOdds(6, cn)).toBe(1);
  });

  it("i fondi dello spionaggio escono dal bilancio, e capitale e ricordi si salvano", () => {
    const { sim, idx } = partita();
    const debt = sim.budget!.debt;
    sim.act(13, idx("IR"), 50);
    expect(debt - sim.budget!.debt).toBeCloseTo(50e6, -3);
    const copy = Simulation.load(sim.save(), rules);
    expect(copy.capital).toBe(sim.capital);
    expect(copy.recent).toEqual(sim.recent);
    const old = sim.save();
    delete old.capital;
    expect(Simulation.load(old, rules).capital).toBe(rules.capital.start);
  });

  it("con la regola spenta le azioni restano libere", () => {
    const { sim, idx } = partita({ ...rules, capital: { ...rules.capital, enabled: false } });
    for (let k = 0; k < 40; k++) expect(typeof sim.act(3, idx("CH"))).toBe("object");
  });

  it("una potenza nucleare colpita risponde, e la popolarità crolla", () => {
    let answered = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const { sim, idx } = partita(rules, seed);
      const us = idx("US");
      sim.act(24, idx("RS"), 5);
      for (let g = 0; g < 3; g++) sim.advanceDay();
      if (sim.reports.some((r) => r.key === "nuclearStrike" && r.country === us)) {
        answered++;
        expect(sim.budget!.popularity).toBeLessThan(15);
        // rispondere a chi ci ha colpito non costa capitale né popolarità
        expect(sim.actionCost(24, idx("RS"))).toBe(0);
        expect(sim.actionPopularity(24, idx("RS"))).toBe(0);
      }
    }
    expect(answered).toBeGreaterThanOrEqual(6);
  });

  it("chi non ha testate non può rispondere con l'atomica", () => {
    const { sim, idx } = partita();
    sim.act(24, idx("IR"), 5);
    expect(sim.queue.some((e) => e.kind === "action" && e.code === 24)).toBe(false);
  });

  it("la minaccia nucleare perde credibilità, e vale meno per un paese lontano", () => {
    const { sim, w, idx } = partita();
    const [cn, us] = [idx("CH"), idx("US")];
    const lontano = w.countries.findIndex((c, i) => i !== cn && i !== us && c.econPower > 0 && c.team !== w.countries[us]!.team && c.ideology === "B");
    const nostro = minaccia(sim, cn, us);
    expect(minaccia(sim, cn, lontano).chance).toBeLessThan(nostro.chance);
    const prima = minaccia(sim, cn, us);
    sim.react("nuclearThreat");
    sim.pending = null;
    const dopo = minaccia(sim, cn, us);
    expect(dopo.credibility).toBeCloseTo(prima.credibility * rules.reaction.threats.nuclear.credibility);
    expect(dopo.chance).toBeLessThan(prima.chance);
    expect(dopo.nuclearRisk).toBeGreaterThan(0);
  });

  it("gli elettori guardano il risultato: la popolarità si muove come mostra la finestra", () => {
    const visti = new Set<string>();
    for (let seme = 1; seme <= 40; seme++) {
      const { w, sim, idx } = partita(rules, seme);
      const [ru, amico] = [idx("RS"), idx("PL")];
      const altro = w.countries.findIndex((c, i) => i !== ru && c.econPower > 0 && sim.ignoredCost(i) === 0);
      const costo = sim.ignoredCost(amico);
      expect(costo).toBeGreaterThan(0);
      expect(altro).toBeGreaterThanOrEqual(0);
      for (const target of [amico, altro]) {
        const reaction = (["protest", "sanctions", "tradeCut", "militaryThreat"] as const)[seme % 4]!;
        sim.pending = { kind: "reaction", actor: ru, target, code: 20 };
        const o = sim.pendingOdds()!.find((x) => x.reaction === reaction)!;
        // reagire e fallire costa meno che tacere, tranne la protesta, che vale come il silenzio
        if (target === amico) expect(o.popularityFailure).toBeGreaterThan(0);
        if (target === amico && reaction !== "militaryThreat") expect(o.popularityFailure).toBeLessThanOrEqual(costo);
        const prima = sim.budget!.popularity;
        const out = sim.react(reaction)!;
        expect(sim.budget!.popularity - prima, `${reaction} ${out.prevented}`).toBeCloseTo(out.prevented ? o.popularitySuccess : -o.popularityFailure, 5);
        visti.add(`${out.prevented}`);
        if (sim.pending) break;
      }
    }
    expect(visti.size).toBe(2);
  });

  it("le spese seguono il PIL e la crescita torna verso quella di fondo", () => {
    const { sim, w, idx } = partita();
    const c = w.countries[idx("US")]!;
    const b = sim.budget!;
    expect(b.proposed.spending.social).toBeGreaterThan(b.spending.social);
    // lasciare tutto com'è non è un taglio né un aumento
    expect(Math.abs(sim.evaluateBudget()!.target.popularity - b.popularity)).toBeLessThan(2);
    const boom = { ...c, gdpGrowth: 0.08 };
    expect(evaluateBudget(b, boom, b.rates, b.proposed.spending, rules.budget).target.growth).toBeLessThan(0.07);
  });

  it("il debito in più costa interessi, e una difesa smantellata allontana gli alleati", () => {
    const { sim, w, idx } = partita();
    const b = sim.budget!;
    const saldo = sim.evaluateBudget()!;
    b.debt *= 2;
    const dopo = sim.evaluateBudget()!;
    expect(dopo.interest).toBeGreaterThan(saldo.interest + 1e11);
    expect(dopo.balance).toBeLessThan(saldo.balance);
    b.debt /= 2;
    const us = w.countries[idx("US")]!;
    const troops = us.troops;
    const team = () => w.countries.filter((c) => c.econPower > 0 && c.team === us.team).length;
    const before = team();
    sim.proposeBudget(b.rates, { ...b.proposed.spending, defense: 0 });
    expect(sim.evaluateBudget()!.target.popularity).toBeLessThan(b.popularity - 10);
    sim.endOfYear();
    expect(us.troops).toBeLessThan(troops);
    expect(sim.reports.some((r) => r.key === "alliesLeft")).toBe(before > 1);
  });

  it("un salvataggio di prima della fase 1 continua senza valori rotti", () => {
    const { sim } = partita();
    const old = sim.save();
    for (const k of ["capital", "recent", "threats", "strikes"] as const) delete old[k];
    const b = old.budget!;
    delete b.index;
    b.reference = { aid: b.reference.aid, balanceShare: b.reference.balanceShare };
    b.proposed.spending = { ...b.spending };
    old.interactive = false;
    const copy = Simulation.load(old, rules);
    copy.advanceDays(800);
    const c = copy.world.countries[copy.player]!;
    for (const v of [copy.capital, copy.budget!.popularity, copy.budget!.debt, c.gdpGrowth, c.troops, c.econPower]) expect(Number.isFinite(v)).toBe(true);
    expect(c.troops).toBeGreaterThan(0);
    expect(copy.budget!.index).toBeDefined();
  });
});
