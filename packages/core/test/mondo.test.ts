import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { classicRules as rules, generationRules } from "@melchior/data";
import {
  actionRefusal, advisorReport, alliancesOf, allied, callAllies, embargoCost, embargoLoss, fadeMemory, linkWorld, memoryShift, missingOil, monthlyLinks,
  opinion, refugeesIn, relationLevel, restrained, reviewAlliances, Rng, setEmbargo, shiftOpinion, Simulation, startWar, teamLeader, worldFromPack,
  type Rules, type ScenarioPack, type WorldState,
} from "../src/index.js";

/** ◇ Fase 2 della revisione del 22 dicembre 2026: memoria, alleanze, economia collegata. */
const pack = (y: number) => resolve(import.meta.dirname, `../../app/public/scenarios/${y}.json`);
const ANNI = [1990, 1995, 2000, 2008, 2026];

describe.skipIf(!ANNI.every((y) => existsSync(pack(y))))("un mondo che ricorda", () => {
  const mondo = (anno = 2026, r: Rules = rules, drift = 0) => {
    const w = worldFromPack(JSON.parse(readFileSync(pack(anno), "utf8")) as ScenarioPack, r, generationRules, 7, { drift, protect: ["US"] });
    const idx = (k: string) => w.countries.findIndex((c) => c.key === k);
    return { w, idx };
  };
  const partita = (anno = 2026, r: Rules = rules, seed = 3) => {
    const m = mondo(anno, r);
    const sim = new Simulation({
      world: m.w, rules: r, seed, start: new Date(Date.UTC(anno, 0, 1)), player: m.idx("US"), interactive: true, alliances: true, elections: false, disasters: false,
    });
    return { ...m, sim, us: m.idx("US") };
  };
  const spente: Rules = { ...rules, memory: { ...rules.memory, enabled: false }, alliances: { ...rules.alliances, enabled: false }, links: { ...rules.links, enabled: false } };
  const gente = (w: WorldState) => w.countries.reduce((s, c) => s + c.population, 0);
  /** `actor` invade `target` come farebbe l'IA, dopo la reazione mancata del giocatore. */
  const invadi = (sim: Simulation, actor: number, target: number) => {
    sim.pending = { kind: "reaction", actor, target, code: 21 };
    // l'invasione parte solo se chi attacca è vicino: qui lo si garantisce
    sim.world.neighbours[actor]!.push(target);
    sim.world.countries[actor]!.troops = Math.max(sim.world.countries[actor]!.troops, 500_000);
    sim.world.countries[target]!.nucLevel = 0;
    sim.world.countries[target]!.warheads = 0;
    sim.react("none");
  };

  it("con le regole spente il mondo non ha memoria, alleanze né embarghi", () => {
    const { w } = mondo(2026, spente);
    expect(w.memory ?? w.alliances ?? w.embargoes ?? w.oil).toBeUndefined();
    expect(monthlyLinks(w, spente, 0)).toEqual([]);
    shiftOpinion(w, 0, 1, 50);
    expect(opinion(w, 0, 1)).toBe(0);
  });

  describe("memoria", () => {
    it("le opinioni saturano, spostano i rapporti nei due sensi e sfumano", () => {
      const { w, idx } = mondo();
      const [us, br] = [idx("US"), idx("BR")];
      const prima = relationLevel(w, rules, us, br, 0);
      shiftOpinion(w, br, us, 80);
      shiftOpinion(w, br, us, 80);
      expect(opinion(w, br, us)).toBeLessThan(100);
      shiftOpinion(w, us, br, 80);
      expect(memoryShift(w, rules, us, br)).toBe(rules.memory.maxShift);
      expect(relationLevel(w, rules, us, br, 0)).toBe(Math.min(7, prima + 3));
      for (let k = 0; k < 3; k++) { shiftOpinion(w, br, us, -90); shiftOpinion(w, us, br, -90); }
      expect(relationLevel(w, rules, us, br, 0)).toBeLessThan(prima);
      const rancore = opinion(w, br, us);
      for (let k = 0; k < 12; k++) fadeMemory(w, rules);
      expect(opinion(w, br, us)).toBeGreaterThan(rancore);
      for (let k = 0; k < 600; k++) fadeMemory(w, rules);
      expect(Object.keys(w.memory!)).toHaveLength(0);
    });

    it("le azioni del presidente restano nella memoria, e il segretario di Stato le racconta", () => {
      const { sim, idx, us } = partita();
      const cu = idx("CU");
      expect(typeof sim.act(20, cu)).toBe("object");
      expect(opinion(sim.world, cu, us)).toBeLessThan(-20);
      const righe = advisorReport(sim.advisorContext(), "state", cu);
      expect(righe.find((l) => l.key === "stateOpinion")!.value).toBeLessThan(-20);
      expect(righe.find((l) => l.key === "stateDeed_action")).toMatchObject({ value: 20, day: sim.day });
    });

    it("gli alleati di chi è colpito se ne risentono, gli altri no", () => {
      const { sim, w, idx, us } = partita();
      sim.act(20, idx("PL"));
      expect(opinion(w, idx("PL"), us)).toBeLessThan(opinion(w, idx("GM"), us));
      expect(opinion(w, idx("GM"), us)).toBeLessThan(0);
      expect(opinion(w, idx("BR"), us)).toBe(0);
    });
  });

  describe("alleanze", () => {
    const membri = (anno: number, id: string) => {
      const { w } = mondo(anno);
      return (w.alliances!.find((a) => a.id === id)?.members ?? []).map((i) => w.countries[i]!.key);
    };

    it("hanno i membri dell'anno", () => {
      expect(membri(1990, "nato")).toHaveLength(16);
      expect(membri(1990, "varsavia").sort()).toEqual(["BU", "CSHH", "DDDE", "HU", "PL", "RO", "SUHH"]);
      expect(membri(1995, "varsavia")).toEqual([]);
      expect(membri(2000, "nato")).toHaveLength(19);
      expect(membri(2008, "nato")).toHaveLength(26);
      expect(membri(2026, "nato")).toHaveLength(32);
      expect(membri(2026, "nato")).toEqual(expect.arrayContaining(["FI", "SW", "PL"]));
    });

    it("i membri stanno nella squadra di chi guida, sono amici e non si attaccano; in un trattato a raggiera solo chi guida difende", () => {
      const { w, idx } = mondo();
      const [us, fr, tu, gr, ja, ks] = ["US", "FR", "TU", "GR", "JA", "KS"].map(idx) as [number, number, number, number, number, number];
      expect(w.countries[fr]!.team).toBe(w.countries[us]!.team);
      expect(teamLeader(w, w.countries[us]!.team)).toBe(us);
      expect(restrained(w, rules, gr, tu)).toBe(true);
      expect(relationLevel(w, rules, us, fr, 0)).toBeGreaterThanOrEqual(5);
      expect(allied(w, us, ja)).toBe(true);
      expect(allied(w, ja, ks)).toBe(false);
    });

    it("chi invade un membro trova gli altri: i contingenti arrivano al fronte e combattono", () => {
      const { w, idx } = mondo();
      const [ru, en] = [idx("RS"), idx("EN")];
      const war = startWar(w, rules, ru, en, 0);
      const [nato] = callAllies(w, rules, new Rng(1), war, ru, 0, -1);
      expect(nato!.alliance).toBe("nato");
      expect(nato!.answered.length).toBeGreaterThan(10);
      expect(w.deployments.filter((d) => d.relief && d.location === en).length).toBe(nato!.answered.length);
      expect(nato!.answered.length + nato!.absent.length).toBe(31);
    });

    it("chi attacca un alleato esce dall'alleanza", () => {
      const { w, idx } = mondo();
      const [tu, gr] = [idx("TU"), idx("GR")];
      callAllies(w, rules, new Rng(1), startWar(w, rules, tu, gr, 0), tu, 0, -1);
      expect(alliancesOf(w, tu)).toEqual([]);
      expect(w.countries[tu]!.team).toBe(0);
      expect(alliancesOf(w, gr)).toHaveLength(1);
    });

    it("si esce per un rancore profondo verso chi guida o per un regime nemico, e un'alleanza vuota finisce", () => {
      const { w, idx } = mondo();
      const us = idx("US");
      for (let k = 0; k < 4; k++) shiftOpinion(w, idx("HU"), us, -60);
      w.countries[idx("PO")]!.ideology = "B";
      const usciti = reviewAlliances(w, rules, us).map((c) => (c.kind === "left" ? w.countries[c.country]!.key : c.alliance));
      expect(usciti.sort()).toEqual(["HU", "PO"]);
      w.countries[idx("KN")]!.econPower = 0;
      expect(reviewAlliances(w, rules, us)).toEqual([{ kind: "ended", alliance: "cinacorea" }]);
    });

    it("tocca al presidente: onorare il patto, un embargo, o tradirlo", () => {
      for (const scelta of ["honor", "support", "refuse"] as const) {
        const { sim, w, idx, us } = partita();
        const [ru, en, pl] = [idx("RS"), idx("EN"), idx("PL")];
        invadi(sim, ru, en);
        expect(sim.pending).toMatchObject({ kind: "alliance", actor: ru, target: en, alliance: "nato" });
        const [pop, ler, stima, terzo] = [sim.budget!.popularity, w.countries[us]!.ler, opinion(w, en, us), opinion(w, pl, us)];
        sim.decideAlliance(scelta);
        const nostre = w.deployments.filter((d) => d.owner === us && d.location === en && d.relief);
        if (scelta === "honor") {
          expect(nostre).toHaveLength(1);
          expect(sim.budget!.popularity).toBeGreaterThan(pop);
          expect(opinion(w, en, us)).toBeGreaterThan(stima);
          // il paese resiste finché i rinforzi non sono arrivati tutti
          for (let k = 0; k < 14 && w.deployments.some((d) => d.relief); k++) { sim.pending = null; sim.advanceDay(); }
          expect(w.countries[en]!.econPower).toBeGreaterThan(0);
          expect(w.wars.find((x) => x.theater === en)!.sides[1].countries).toContain(us);
          // un solo annuncio per tutti: le notizie d'entrata in guerra fermerebbero il mese ogni giorno
          expect(sim.reports.some((r) => r.key === "warJoined" && r.country === en)).toBe(false);
        } else {
          expect(nostre).toHaveLength(0);
          expect(sim.budget!.popularity).toBeLessThan(pop);
          expect(opinion(w, en, us)).toBeLessThan(stima);
        }
        if (scelta === "support") expect(w.embargoes!.some((e) => e.from === us && e.to === ru && e.weight === 1)).toBe(true);
        if (scelta === "refuse") {
          expect(w.countries[us]!.ler).toBeLessThan(ler);
          expect(opinion(w, pl, us)).toBeLessThan(terzo);
        }
      }
    });

    it("con la storia alternativa restano fuori i regimi nemici di chi guida", () => {
      const { w } = mondo(2026, rules, 1);
      for (const a of w.alliances!) {
        const L = w.countries[a.leader]!;
        for (const i of a.members) expect(rules.enemies[L.ideology]?.includes(w.countries[i]!.ideology) ?? false).toBe(false);
      }
    });
  });

  describe("economia collegata", () => {
    it("un embargo pesa su chi lo subisce e meno su chi lo impone, e col tempo di meno", () => {
      const { sim, w, idx, us } = partita();
      const ir = idx("VE");
      const prima = embargoLoss(w, rules, ir, sim.day);
      const atteso = embargoCost(w, rules, us, ir);
      sim.act(11, ir);
      expect(embargoLoss(w, rules, ir, sim.day) - prima).toBeCloseTo(atteso.target, 6);
      expect(atteso.self).toBeLessThan(atteso.target);
      expect(embargoCost(w, rules, us, ir, 1, 5).target).toBeLessThan(atteso.target);
      sim.endOfYear();
      expect(w.countries[ir]!.tradeLevel[w.donors.indexOf(us)]).toBe(1);
      sim.capital = 100;
      sim.act(9, ir);
      expect(w.embargoes!.some((e) => e.from === us && e.to === ir)).toBe(false);
    });

    it("il danno totale ha un tetto, e gli embarghi scadono", () => {
      const { w, idx } = mondo();
      const cu = idx("CU");
      w.countries.forEach((_, i) => { if (i !== cu) setEmbargo(w, i, cu, 1, 0, 100); });
      expect(embargoLoss(w, rules, cu, 0)).toBeLessThanOrEqual(rules.links.embargoCap + rules.links.embargoSelfCap);
      monthlyLinks(w, rules, 101);
      expect(w.embargoes!.some((e) => e.to === cu && e.until === 100)).toBe(false);
    });

    it("una guerra in un paese produttore alza il petrolio, poi il mercato si adatta", () => {
      const { w, idx } = mondo(1990);
      const [iz, sa, ja] = [idx("IZ"), idx("SA"), idx("JA")];
      startWar(w, rules, iz, sa, 0);
      expect(missingOil(w, rules)).toBeCloseTo(w.countries[sa]!.oil! * rules.links.oilWar, 5);
      const pil = w.countries[ja]!.econPower;
      const eventi = Array.from({ length: 8 }, (_, k) => monthlyLinks(w, rules, 30 * k)).flat();
      expect(eventi.some((e) => e.kind === "oilShock")).toBe(true);
      expect(w.countries[ja]!.econPower).toBeLessThan(pil);
      const picco = w.oil!.price;
      w.wars = [];
      for (let k = 0; k < 24; k++) eventi.push(...monthlyLinks(w, rules, 240 + 30 * k));
      expect(w.oil!.price).toBeLessThan(picco);
      expect(eventi.some((e) => e.kind === "oilCalm")).toBe(true);
    });

    it("i rifugiati passano ai vicini, tornano a guerra finita e nessuno si perde; gli aiuti sono ammessi", () => {
      const { w, idx } = mondo();
      const [ru, up, pl, us] = [idx("RS"), idx("UP"), idx("PL"), idx("US")];
      if (!w.wars.some((x) => x.theater === up)) startWar(w, rules, ru, up, 0);
      const tutti = gente(w);
      for (let k = 0; k < 12; k++) monthlyLinks(w, rules, 30 * k);
      const ospiti = refugeesIn(w, pl);
      expect(ospiti).toBeGreaterThan(100_000);
      expect(refugeesIn(w, ru)).toBe(0);
      expect(gente(w)).toBeCloseTo(tutti, 0);
      expect(actionRefusal(w, rules, us, pl, 26, 0)).toBeNull();
      w.wars = [];
      for (let k = 0; k < 12; k++) monthlyLinks(w, rules, 400 + 30 * k);
      expect(refugeesIn(w, pl)).toBeLessThan(ospiti / 2);
      expect(gente(w)).toBeCloseTo(tutti, 0);
    });
  });

  it("salvare e ricaricare non cambia nulla", () => {
    const { sim } = partita(2008);
    const passa = (s: Simulation, n: number) => {
      for (let k = 0; k < n && !s.gameOver; k++) {
        s.advanceDay();
        for (let j = 0; j < 20 && s.pending; j++) {
          if (s.pending.kind === "reaction") s.react("tradeCut");
          else if (s.pending.kind === "alliance") s.decideAlliance("honor");
          else if (s.pending.kind === "surrender") s.decideSurrender("troops");
          else s.decide(true);
        }
      }
    };
    passa(sim, 400);
    const copia = Simulation.load(sim.save(), rules);
    expect(copia.deeds).toEqual(sim.deeds);
    expect(copia.alliancesOn).toBe(true);
    passa(sim, 200);
    passa(copia, 200);
    expect(copia.save()).toEqual(sim.save());
  });

  it("una partita salvata prima della fase 2 si carica, e linkWorld le dà il mondo nuovo", () => {
    const { sim, w } = partita(2026, spente);
    sim.advanceDays(20);
    const vecchia = Simulation.load(sim.save(), rules);
    expect(vecchia.world.memory).toBeUndefined();
    linkWorld(vecchia.world, rules, generationRules, 2026, true);
    expect(vecchia.world.alliances!.length).toBeGreaterThan(0);
    vecchia.pending = null;
    vecchia.endOfMonth();
    expect(w.alliances).toBeUndefined();
  });
});
