import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { classicRules as rules, generationRules, sceneggiature } from "@melchior/data";
import {
  Rng, initialBudget, Simulation, WAR_AIMS, actionRefusal, addTruce, annex, applyEffect, cede, endWar, holds, inTruce, liberate, monthlyOccupations, occupationOf, planHistory,
  startWar, tileOwners, warEscalation, warTick, worldFromPack, type Effect, type HistoryHost, type ScenarioPack, type War, type WorldState,
} from "../src/index.js";

const { events: storia, newborns: nascite } = rules.history;
const file = (anno: number) => resolve(import.meta.dirname, `../../app/public/scenarios/${anno}.json`);
const pack = (anno: number) => JSON.parse(readFileSync(file(anno), "utf8")) as ScenarioPack;
const mondo = (anno: number, seme = 1) => worldFromPack(pack(anno), rules, generationRules, seme);
const idx = (w: WorldState, k: string) => w.countries.findIndex((c) => c.key === k);
const partita = (anno: number, opz: object = {}, seme = 1) => {
  const world = mondo(anno, seme);
  return new Simulation({ world, rules, seed: seme, start: new Date(Date.UTC(anno, 0, 1)), player: idx(world, "US"), elections: false, disasters: false, ...opz });
};
const muto: HistoryHost = { popularity: () => {}, capital: () => {}, debt: () => {}, war: () => {}, regime: () => {}, calm: () => {}, reinforce: () => {}, schedule: () => {}, truce: () => {} };
const applica = (w: WorldState, xs: Effect[]) => { for (const e of xs) applyEffect(w, rules, e, 0, muto); };
const somma = (w: WorldState, k: "econPower" | "population" | "troops") => w.countries.reduce((s, c) => s + c[k], 0);

describe.skipIf(![1990, 2008, 2026].every((a) => existsSync(file(a))))("guerra con il fronte", () => {
  const combatti = (w: WorldState, war: War, giorni = 3000, seme = 3) => {
    const rng = new Rng(seme);
    for (let d = 0; d < giorni; d++) {
      const loser = warTick(w, rules, rng, war);
      if (loser !== null) return loser;
    }
    return null;
  };

  it("la guerra finisce quando il fronte arriva all'obiettivo: meno terreno per un territorio che per una conquista", () => {
    const fino = (aim: "territory" | "conquest") => {
      const w = mondo(2026);
      const war = startWar(w, rules, idx(w, "RS"), idx(w, "GG"), 0, aim);
      expect(war.front).toBe(rules.front.start);
      expect(combatti(w, war)).toBe(1);
      return war.front!;
    };
    const territorio = fino("territory");
    expect(territorio).toBeGreaterThanOrEqual(rules.front.aims.territory);
    expect(territorio).toBeLessThan(fino("conquest"));
  });

  it("un territorio ceduto sposta una parte del paese, senza creare né distruggere nulla", () => {
    const w = mondo(2026);
    const [a, t] = [idx(w, "RS"), idx(w, "UP")];
    const prima = { econ: somma(w, "econPower"), gente: somma(w, "population"), t: w.countries[t]!.econPower };
    cede(w, a, t, 0.2);
    expect(w.countries[t]!.econPower).toBeLessThan(prima.t);
    expect(w.countries[t]!.econPower).toBeGreaterThan(0);
    expect(somma(w, "econPower") / prima.econ).toBeCloseTo(1, 6);
    expect(somma(w, "population") / prima.gente).toBeCloseTo(1, 6);
  });

  it("chi libera un paese o segue in coalizione non usa l'atomica, chi guida un'invasione e perde sì", () => {
    const lancia = (aim: "liberation" | "conquest", capo: string, alleati: string[]) => {
      const w = mondo(2008);
      const war = startWar(w, rules, idx(w, capo), idx(w, "KU"), 0, aim);
      for (const k of alleati) war.sides[0].countries.push(idx(w, k));
      war.sides[0].strength = 30;
      for (const k of [capo, ...alleati]) Object.assign(w.countries[idx(w, k)]!, { nucLevel: 5, warheads: 50, ambition: 6, peace: 1 });
      const chi = new Set<string>();
      const rng = new Rng(5);
      for (let k = 0; k < 100; k++) { const e = warEscalation(w, rng, war); if (e) chi.add(w.countries[e.actor]!.key); }
      return [...chi];
    };
    expect(lancia("liberation", "UK", ["FR"])).toEqual([]);
    expect(lancia("conquest", "UK", ["FR"])).toEqual(["UK"]);
  });

  it("con il fronte spento la guerra resta quella dell'originale", () => {
    const w = mondo(2026);
    const senza = { ...rules, front: { ...rules.front, enabled: false } };
    expect(startWar(w, senza, idx(w, "RS"), idx(w, "GG"), 0).front).toBeUndefined();
  });

  it("il giocatore sceglie l'obiettivo, chiede una tregua e manda rinforzi", () => {
    const sim = partita(2026);
    sim.capital = 100;
    const w = sim.world;
    const ir = idx(w, "IR");
    sim.act(21, ir, WAR_AIMS.indexOf("regime") + 1);
    const war = w.wars.find((x) => x.theater === ir)!;
    expect(war.aim).toBe("regime");
    const capitale = sim.capital;
    expect(sim.sendReinforcements(war.id)).toBeGreaterThan(0);
    expect(sim.capital).toBe(capitale - rules.front.reinforceCost);
    expect(sim.offerTruce(war.id)).not.toBeNull();
    if (w.wars.includes(war)) expect(sim.warOrderRefusal(war.id, "truce")).toBe("tooSoon");
    else expect(inTruce(w, sim.player, ir)).toBe(true);
    // una guerra d'altri si può solo guardare
    const altra = startWar(w, rules, idx(w, "RS"), idx(w, "GG"), sim.day);
    expect(sim.warOrderRefusal(altra.id, "truce")).toBe("noWar");
    expect(sim.truceChance(altra.id)).toBeNull();
  });

  it("una vittoria per il regime lascia il paese indipendente, con un governo amico", () => {
    const w = mondo(2026);
    const [a, t] = [idx(w, "US"), idx(w, "IR")];
    const war = startWar(w, rules, a, t, 0, "regime");
    endWar(w, war, 1, [], rules, 10);
    expect(w.countries[t]!.econPower).toBeGreaterThan(0);
    expect(w.countries[t]!.controlledBy).toBe(t);
    expect(w.countries[t]!.ideology).toBe(w.countries[a]!.ideology);
    expect(occupationOf(w, t)).toBeUndefined();
  });
});

describe.skipIf(!existsSync(file(2026)))("occupazione e liberazione", () => {
  const occupato = () => {
    const w = mondo(2026);
    const [a, t] = [idx(w, "RS"), idx(w, "EN")];
    const prima = { ...w.countries[t]! };
    annex(w, a, t, [], rules, 0);
    return { w, a, t, prima };
  };

  it("un paese conquistato è ricordato, e liberato torna sé stesso", () => {
    const { w, a, t, prima } = occupato();
    expect(w.countries[t]!.econPower).toBe(0);
    expect(occupationOf(w, t)).toMatchObject({ occupier: a, resistance: rules.occupation.start });
    const gente = somma(w, "population");
    liberate(w, rules, t, 100);
    const T = w.countries[t]!;
    expect(occupationOf(w, t)).toBeUndefined();
    expect(T.ideology).toBe(prima.ideology);
    expect(T.controlledBy).toBe(t);
    expect(T.econPower).toBeGreaterThan(0);
    expect(Math.abs(somma(w, "population") - gente)).toBeLessThan(2);
    expect(inTruce(w, a, t)).toBe(true);
  });

  it("sotto occupazione si può solo armare la resistenza, trattare il ritiro o combattere per liberarlo", () => {
    const { w, t } = occupato();
    const us = idx(w, "US");
    expect(actionRefusal(w, rules, us, t, 12)).toBeNull();
    expect(actionRefusal(w, rules, us, t, 17)).toBeNull();
    expect(actionRefusal(w, rules, us, t, 5)).toBe("inactive");
    const war = startWar(w, rules, us, t, 0, "liberation");
    expect(war.sides[1].countries).toContain(idx(w, "RS"));
    endWar(w, war, 1, [], rules, 30);
    expect(w.countries[t]!.econPower).toBeGreaterThan(0);
  });

  it("senza presidio la resistenza cresce e alla fine può vincere; con un grande esercito si spegne", () => {
    const corri = (truppe: number) => {
      const { w, a, t } = occupato();
      const rng = new Rng(5);
      for (let m = 0; m < 120 && occupationOf(w, t); m++) {
        w.countries[a]!.troops = truppe;
        monthlyOccupations(w, rules, rng, m * 30);
      }
      return occupationOf(w, t)?.resistance ?? "libero";
    };
    expect(corri(0)).toBe("libero");
    expect(corri(3_000_000)).toBeLessThan(rules.occupation.start);
  });

  it("una tregua scade", () => {
    const w = mondo(2026);
    addTruce(w, 1, 2, 50);
    expect(inTruce(w, 2, 1)).toBe(true);
    monthlyOccupations(w, rules, new Rng(1), 60);
    expect(inTruce(w, 1, 2)).toBe(false);
  });
});

describe.skipIf(![1990, 2008].every((a) => existsSync(file(a))))("storia con condizioni", () => {
  it("la fine dell'URSS crea gli stati veri, conserva economia e abitanti e sposta la carta", () => {
    const w = mondo(1990);
    const n = w.countries.length;
    const su = idx(w, "SUHH");
    const prima = { econ: w.countries[su]!.econPower, gente: w.countries[su]!.population };
    const fine = storia.find((e) => e.id === "urss")!.effects.fine![0]!;
    applica(w, [fine]);
    expect(idx(w, "SUHH")).toBe(-1);
    expect(idx(w, "RS")).toBe(su);                       // l'erede tiene il posto, gli altri vanno in fondo
    const nati = w.countries.slice(n);
    expect(nati).toHaveLength(14);
    const tutti = [w.countries[su]!, ...nati];
    expect(tutti.reduce((s, c) => s + c.econPower, 0) / prima.econ).toBeCloseTo(1, 6);
    expect(tutti.reduce((s, c) => s + c.population, 0) / prima.gente).toBeCloseTo(1, 4);
    expect(w.countries[idx(w, "UP")]!.population).toBeGreaterThan(40e6);
    expect(w.neighbours[idx(w, "UP")]).toContain(idx(w, "PL"));
    w.neighbours.forEach((xs, i) => { for (const j of xs) expect(w.neighbours[j]).toContain(i); });
    const [ucraina, russia] = tileOwners(["UP", "RS"], w.countries.map((c) => c.key), pack(1990).lineage ?? [], 1990);
    expect(ucraina).toBe(idx(w, "UP"));
    expect(russia).toBe(su);
  });

  it("ogni evento usa solo stati, alleanze ed esiti che esistono", () => {
    const codici = new Set([...[1990, 2008, 2026].flatMap((a) => pack(a).countries.map((c) => c.code)), ...nascite.map((n) => n.code)]);
    const testo = JSON.stringify(storia.map((e) => [e.when, e.effects]));
    for (const [, k] of testo.matchAll(/"(?:alive|free|merge|into|as|breakup|heir|secede|from|regime|nukes|toll|army|controlled|occupied)":"(\w+)"/g)) expect(codici, k).toContain(k);
    for (const e of storia) {
      expect(e.choices[e.auto], e.id).toBeDefined();
      expect(e.choices.some((c) => !c.cost), `${e.id}: una scelta gratuita`).toBe(true);
      for (const c of e.choices) for (const o of c.outcomes) expect(e.effects, `${e.id}.${c.id}`).toHaveProperty(o.to);
    }
  });

  it("la coalizione del Golfo ferma le altre invasioni irachene in programma", () => {
    const sim = partita(1990, { interactive: true, history: true, script: sceneggiature[1990] });
    for (let d = 0; d < 500 && sim.history!.golfo?.branch === undefined; d++) {
      const p = sim.pending;
      if (p?.kind === "history") { sim.capital = 100; sim.decideHistory(sim.pendingHistory()!.auto); }
      else if (p?.kind === "reaction") sim.react("none");
      else if (p?.kind === "decision") sim.decide(false);
      else if (p) throw new Error(p.kind);
      else sim.advanceDay();
    }
    expect(sim.history!.golfo?.branch).toBe("guerra");
    const iz = idx(sim.world, "IZ");
    expect(sim.advisorContext().pending?.some((x) => x.actor === iz && x.code === 21) ?? false).toBe(false);
    expect(sim.world.wars.some((x) => x.theater === idx(sim.world, "KU") && x.aim === "liberation")).toBe(true);
  });

  it("un evento le cui condizioni non valgono non avviene", () => {
    const w = mondo(2008);
    const plan = planHistory(storia, new Rng(1), Math.floor(Date.UTC(2008, 0, 1) / 86_400_000));
    expect(plan.urss).toBeUndefined();                    // passato
    expect(plan.crisi08).toBeDefined();
    expect(holds(w, plan, { alive: "SUHH" })).toBe(false);
    expect(holds(w, plan, { free: "UP" })).toBe(true);
    annex(w, idx(w, "RS"), idx(w, "UP"), [], rules, 0);
    expect(holds(w, plan, { free: "UP" })).toBe(false);
    expect(holds(w, plan, { occupied: "UP", by: "RS" })).toBe(true);
  });

  it("l'evento ferma il tempo, la scelta costa capitale e la partita salvata riprende uguale", () => {
    const sim = partita(2008, { interactive: true, history: true });
    const fino = (id: string) => {
      for (let d = 0; d < 400; d++) {
        const p = sim.pending;
        if (p?.kind === "history") {
          if (p.event === id) return;
          sim.capital = 100;
          sim.decideHistory(sim.pendingHistory()!.auto);
        } else if (p?.kind === "reaction") sim.react("none");
        else if (p?.kind === "decision") sim.decide(false);
        else sim.advanceDay();
      }
      throw new Error(`${id} non è mai arrivato`);
    };
    fino("crisi08");
    sim.capital = 0;
    expect(sim.decideHistory(0)).toBe(false);             // senza capitale l'evento aspetta ancora
    expect(sim.pending?.kind).toBe("history");
    sim.capital = 50;
    const copia = Simulation.load(JSON.parse(JSON.stringify(sim.save())), rules);
    for (const s of [sim, copia]) expect(s.decideHistory(1)).toBe(true);
    expect(sim.capital).toBeLessThanOrEqual(50 - 25 + 1);
    expect(copia.history).toEqual(sim.history);
    expect(copia.reports.at(-1)).toEqual(sim.reports.at(-1));
    expect(sim.reports.some((r) => r.key === "history" && r.event === "crisi08")).toBe(true);
  });

  it("dal 1990 la storia vera scioglie l'URSS, e il mondo nuovo va avanti senza valori rotti", () => {
    const sim = partita(1990, { history: true }, 4);
    sim.advanceDays(4 * 365);
    const k = sim.world.countries.map((c) => c.key);
    expect(k).toContain("RS");
    expect(k).toContain("YM");
    for (const c of sim.world.countries) {
      for (const v of [c.econPower, c.population, c.troops, c.milSpend, c.ler, c.outcry, c.influence]) expect(Number.isFinite(v), c.key).toBe(true);
      for (const v of [c.econPower, c.population, c.troops, c.milSpend]) expect(v, c.key).toBeGreaterThanOrEqual(0);
    }
  });

  it("una partita vecchia, salvata senza storia, la riceve da oggi in poi", () => {
    const sim = partita(2008);
    sim.advanceDays(300);
    const vecchia = Simulation.load(sim.save(), rules);
    expect(vecchia.history).toBeNull();
    vecchia.startHistory();
    expect(vecchia.history!.crisi08).toBeUndefined();      // già passata
    expect(vecchia.history!.primavera).toBeDefined();
  });
});

describe.skipIf(!existsSync(file(1990)))("memoria corta degli elettori", () => {
  const conBilancio = () => {
    const sim = partita(1990);
    sim.budget = initialBudget(sim.world.countries[sim.player]!);
    return sim;
  };

  it("i punti di guerre ed eventi sfumano di mese in mese, gli altri restano", () => {
    const [a, b] = [conBilancio(), conBilancio()];
    a.budget!.popularity += 10;
    a.rally.wars = 10;
    b.budget!.popularity += 10;
    // solo la dimenticanza: il resto del mese è uguale per tutte e due
    a.endOfMonth();
    b.endOfMonth();
    expect(b.budget!.popularity - a.budget!.popularity).toBeCloseTo(10 * rules.rally.fade, 1);
    for (let m = 1; m < 24; m++) a.endOfMonth();
    expect(a.rally.wars).toBeCloseTo(10 * (1 - rules.rally.fade) ** 24, 5);
  });

  it("si salva con la partita, e un salvataggio vecchio parte da zero", () => {
    const sim = conBilancio();
    sim.rally = { wars: 7, crises: -3 };
    const s = sim.save();
    expect(Simulation.load(s, rules).rally).toEqual({ wars: 7, crises: -3 });
    delete s.rally;
    expect(Simulation.load(s, rules).rally).toEqual({ wars: 0, crises: 0 });
  });

  it("in ogni evento con scelte ce n'è una gratuita: è quella già selezionata nella finestra", () => {
    for (const e of storia) if (e.choices.length > 1) expect(e.choices.some((c) => !c.cost), e.id).toBe(true);
  });
});
