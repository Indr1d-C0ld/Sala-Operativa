import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { classicRules as rules, generationRules } from "@melchior/data";
import {
  actionRefusal, actionThreshold, annex, deployTroops, endWar, nuclearStrike, Rng, Simulation, startWar, warEscalation, worldFromPack,
  type Rules, type ScenarioPack, type WorldState,
} from "../src/index.js";

/**
 * Correzioni dell'audit del dicembre 2026 (docs/AUDIT-2026-12.md): morte improvvisa del
 * presidente, invasioni senza truppe, resa sul suolo USA, atomica del giocatore, annessioni,
 * reazione chiesta una volta sola, contingenti doppi, impopolarità, coda degli eventi.
 */
const PACK = resolve(import.meta.dirname, "../../app/public/scenarios/2026.json");
const fresh = () => worldFromPack(JSON.parse(readFileSync(PACK, "utf8")) as ScenarioPack, rules, generationRules, 2026);
const idx = (w: WorldState, k: string) => w.countries.findIndex((c) => c.key === k);
const START = new Date(Date.UTC(2026, 0, 1));
/** Regole con una parte cambiata (un livello di profondità). */
const withRules = <K extends keyof Rules>(k: K, part: Partial<Rules[K]>): Rules => ({ ...rules, [k]: { ...(rules[k] as object), ...part } });

/** Un mondo dove la Russia ha spie negli Stati Uniti e la repressione americana è 0 (etica 6). */
function plotWorld() {
  const w = fresh();
  const us = idx(w, "US");
  const rs = idx(w, "RS");
  if (!w.donors.includes(rs)) w.donors[w.donors.length - 1] = rs;
  w.countries[us]!.spiesReceived[w.donors.indexOf(rs)] = 500;
  w.countries[us]!.repression = 0;
  return { w, us, rs };
}

/** Mette in coda un'operazione di `actor` contro `target` per domani. */
const queueOp = (sim: Simulation, actor: number, target: number, code: number, days = 1) =>
  sim.queue.push({ kind: "action", actor, target, code, day: sim.day + days, hour: 3 });

describe.skipIf(!existsSync(PACK))("audit di dicembre 2026: il presidente", () => {
  it("con repressione 0 il paese del giocatore ha comunque una difesa contro golpe e assassinio", () => {
    const { w, us, rs } = plotWorld();
    // senza la regola (o per un paese che non è del giocatore) la soglia va al tetto: 29% e 20,5%
    expect(actionThreshold(w, rules, rs, us, 15)).toBeCloseTo(29);
    expect(actionThreshold(w, rules, rs, us, 16)).toBeCloseTo(20.5);
    const off = withRules("player", { minDefenseRepression: 0 });
    expect(actionThreshold(w, off, rs, us, 15, 0, us)).toBeCloseTo(29);
    // con la regola la difesa del giocatore regge
    expect(actionThreshold(w, rules, rs, us, 15, 0, us)!).toBeLessThan(5);
    expect(actionThreshold(w, rules, rs, us, 16, 0, us)!).toBeLessThan(5);
  });

  it("un golpe riuscito contro il giocatore apre una crisi; con la regola classica chiude la partita", () => {
    for (const crisis of [true, false]) {
      const r = withRules("player", { minDefenseRepression: 0, coupCrisis: crisis });
      let verified = false;
      for (let seed = 1; seed < 200 && !verified; seed++) {
        const { w, us, rs } = plotWorld();
        const sim = new Simulation({ world: w, rules: r, seed, start: START, player: us, interactive: true, elections: false });
        const before = { pop: sim.budget!.popularity, ler: w.countries[us]!.ler, ideology: w.countries[us]!.ideology };
        queueOp(sim, rs, us, 15);
        sim.advanceDay();
        const hit = sim.reports.find((x) => x.key === "aiActionSucceeded" && x.action === 15 && x.country === us);
        if (!hit) continue;
        verified = true;
        if (crisis) {
          expect(sim.gameOver).toBeNull();
          expect(hit.outcome).toBe("crisis");
          expect(hit.value).toBe(15);
          expect(w.countries[us]!.ideology).toBe(before.ideology);          // il regime non cambia
          expect(sim.budget!.popularity).toBeLessThan(before.pop);
          expect(w.countries[us]!.ler).toBeLessThan(before.ler);
        } else expect(sim.gameOver).toBe("playerOusted");
      }
      expect(verified).toBe(true);
    }
  });

  it("l'avviso CIA apre la scelta di controspionaggio, che può sventare l'operazione", () => {
    let foiled = false;
    let missed = false;
    for (let seed = 1; seed < 60 && !(foiled && missed); seed++) {
      const { w, us, rs } = plotWorld();
      const sim = new Simulation({ world: w, rules, seed, start: START, player: us, interactive: true, elections: false, counterIntel: true });
      queueOp(sim, rs, us, 16, 12);
      sim.queue.push({ kind: "cia", actor: rs, target: us, code: 16, day: sim.day + 1, hour: 2 });
      sim.advanceDay();
      expect(sim.pending).toEqual({ kind: "counterIntel", actor: rs, code: 16, due: sim.day + 11 });
      expect(sim.act(6, rs)).toBe("inactive");                             // niente azioni con una scelta in attesa
      const day = sim.day;
      sim.advanceDays(5);
      expect(sim.day).toBe(day);                                           // il tempo è fermo
      expect(Simulation.load(sim.save(), rules).pending).toEqual(sim.pending);
      const out = sim.decideCounterIntel("security")!;
      expect(out.threshold).toBeCloseTo(30 + 50 * w.countries[us]!.ler);
      const queued = sim.queue.some((e) => e.kind === "action" && e.actor === rs && e.code === 16);
      expect(queued).toBe(!out.foiled);
      if (out.foiled) {
        foiled = true;
        expect(sim.reports.some((r) => r.key === "aiActionFailed" && r.outcome === "foiled" && r.actor === rs)).toBe(true);
      } else missed = true;
    }
    expect(foiled && missed).toBe(true);
  });

  it("senza l'opzione dell'interfaccia l'avviso CIA non ferma il tempo", () => {
    const { w, us, rs } = plotWorld();
    const sim = new Simulation({ world: w, rules, seed: 1, start: START, player: us, interactive: true, elections: false });
    queueOp(sim, rs, us, 16, 12);
    sim.queue.push({ kind: "cia", actor: rs, target: us, code: 16, day: sim.day + 1, hour: 2 });
    sim.advanceDay();
    expect(sim.pending).toBeNull();
    expect(sim.reports.some((r) => r.key === "ciaWarning" && r.action === 16)).toBe(true);
  });

  it("l'impopolarità si controlla quando si scende sotto il 15%, poi una volta al mese", () => {
    /** Quante partite cadono in 20 giorni al 10%, su quante (senza `crossing`: chi è già sotto il 15% da un giorno). */
    const fallen = (r: Rules, crossing: boolean) => {
      let n = 0;
      let games = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const w = fresh();
        const sim = new Simulation({ world: w, rules: r, seed, start: START, player: idx(w, "US"), elections: false, disasters: false });
        if (!crossing) {
          sim.budget!.popularity = 10;
          sim.advanceDay();                       // il primo giorno sotto il 15% conta come discesa
          if (sim.gameOver) continue;
        }
        games++;
        sim.budget!.popularity = 10;
        for (let d = 0; d < 20 && !sim.gameOver; d++) {
          sim.advanceDay();
          sim.budget!.popularity = 10;
        }
        if (sim.gameOver === "playerOusted" || sim.gameOver === "playerKilled") n++;
      }
      return [n, games];
    };
    // ogni giorno al 10% si cade al 70%: in 20 giorni cadono tutti
    const [daily, dailyGames] = fallen(withRules("player", { unpopularityCheck: "daily" }), false);
    expect(dailyGames).toBeGreaterThan(3);
    expect(daily).toBe(dailyGames);
    // già sotto il 15%, a gennaio inoltrato nessun nuovo controllo prima di febbraio
    const falling = withRules("player", { unpopularityCheck: "falling" });
    const [later, laterGames] = fallen(falling, false);
    expect(laterGames).toBeGreaterThan(3);
    expect(later).toBe(0);
    // la discesa sotto il 15% fa scattare il controllo (70%)
    const [crossed, games] = fallen(falling, true);
    expect(games).toBe(40);
    expect(crossed).toBeGreaterThan(15);
    expect(crossed).toBeLessThan(40);
    // ◇ con il preavviso ("warned", la regola attuale) la discesa porta solo la notizia: nessuno cade in gennaio
    const [warned, warnedGames] = fallen(rules, true);
    expect(warnedGames).toBe(40);
    expect(warned).toBe(0);
  });

  it("◇ con il preavviso la popolarità sotto il 15% dà la notizia, e il controllo arriva a fine mese", () => {
    let falls = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const w = fresh();
      const sim = new Simulation({ world: w, rules, seed, start: START, player: idx(w, "US"), elections: false, disasters: false });
      sim.budget!.popularity = 10;
      sim.advanceDay();
      expect(sim.gameOver).toBeNull();
      expect(sim.reports.some((r) => r.key === "popularityDanger" && r.value === 10)).toBe(true);
      for (let d = 0; d < 40 && !sim.gameOver; d++) {
        sim.budget!.popularity = 10;
        sim.advanceDay();
      }
      if (sim.gameOver) {
        falls++;
        expect(sim.date.getUTCDate()).toBe(1);             // al cambio di mese
      }
    }
    expect(falls).toBeGreaterThan(10);
  });
});

describe.skipIf(!existsSync(PACK))("audit di dicembre 2026: guerre e nucleare", () => {
  it("il giocatore invade oltremare con una quota dell'esercito, o non invade", () => {
    const w = fresh();
    const us = idx(w, "US");
    const target = idx(w, "MZ");                                          // Mozambico: lontano, senza truppe americane vicine
    const off = withRules("war", { projectionCommitment: 0 });
    expect(actionRefusal(w, off, us, target, 21)).toBe("noTroops");
    expect(actionRefusal(w, rules, us, target, 21)).toBeNull();
    const sim = new Simulation({ world: w, rules, seed: 1, start: START, player: us, elections: false });
    sim.act(21, target);
    const war = w.wars.find((x) => x.theater === target)!;
    expect(war.sides[0].troops).toBeGreaterThan(100_000);
  });

  it("la mobilizzazione porta reclute vere, e dopo troppi cedimenti il paese si arrende", () => {
    const w = fresh();
    const us = idx(w, "US");
    const sim = new Simulation({ world: w, rules, seed: 1, start: START, player: us, interactive: true, elections: false });
    const war = startWar(w, rules, idx(w, "MX"), us, sim.day);
    const collapse = () => {
      war.sides[1].troops = 0;
      war.sides[1].contributions = war.sides[1].contributions.map(() => 0);
    };
    collapse();
    sim.advanceDay();
    expect(sim.pending?.kind).toBe("surrender");
    const troops = w.countries[us]!.troops;
    sim.decideSurrender("troops");
    const recruits = sim.reports.filter((r) => r.key === "mobilization").at(-1)!.value!;
    expect(recruits).toBeCloseTo(w.countries[us]!.population * 0.01, -5);
    expect(w.countries[us]!.troops).toBeCloseTo(troops + recruits, 0);
    expect(war.sides[1].troops).toBe(recruits);
    // gli ordini finiscono: la terza mobilitazione è l'ultima
    for (let k = 0; k < 4; k++) {
      collapse();
      sim.advanceDay();
      if (sim.pending?.kind === "surrender") sim.decideSurrender("troops");
    }
    expect(war.mobilized).toBe(3);
    // al decimo cedimento senza resa il paese si arrende da solo
    war.refusals = rules.war.autoSurrenderAfter;
    collapse();
    sim.advanceDay();
    expect(sim.pending).toBeNull();
    expect(sim.gameOver).toBe("playerConquered");
  });

  it("mentre il giocatore decide la resa, le altre guerre combattono lo stesso", () => {
    const w = fresh();
    const us = idx(w, "US");
    const sim = new Simulation({ world: w, rules, seed: 3, start: START, player: us, interactive: true, elections: false });
    const home = startWar(w, rules, idx(w, "MX"), us, sim.day);
    const other = startWar(w, rules, idx(w, "IN"), idx(w, "PK"), sim.day);
    home.sides[1].troops = 0;
    home.sides[1].contributions = home.sides[1].contributions.map(() => 0);
    sim.advanceDay();
    expect(sim.pending?.kind).toBe("surrender");
    expect(other.sides[0].totalDead + other.sides[1].totalDead).toBeGreaterThan(0);
  });

  it("le elezioni aspettano la scelta della resa", () => {
    const w = fresh();
    const us = idx(w, "US");
    const sim = new Simulation({ world: w, rules, seed: 1, start: new Date(Date.UTC(2028, 10, 6)), player: us, interactive: true });
    expect(sim.daysToElection).toBe(1);
    const war = startWar(w, rules, idx(w, "MX"), us, sim.day);
    war.sides[1].troops = 0;
    war.sides[1].contributions = war.sides[1].contributions.map(() => 0);
    sim.advanceDay();
    expect(sim.pending?.kind).toBe("surrender");
    expect(sim.reports.some((r) => r.key === "electionWon" || r.key === "electionLost")).toBe(false);
    sim.decideSurrender("troops");
    expect(sim.reports.some((r) => r.key === "electionWon" || r.key === "electionLost")).toBe(true);
  });

  it("l'escalation nucleare non lancia mai per il giocatore", () => {
    const w = fresh();
    const us = idx(w, "US");
    const war = startWar(w, rules, us, idx(w, "CU"), 0);
    war.sides[0].strength = 10;                                           // gli Stati Uniti stanno perdendo
    Object.assign(w.countries[us]!, { ambition: 6, peace: 1 });
    const rng = new Rng(4);
    let ai = false;
    for (let k = 0; k < 50; k++) {
      expect(warEscalation(w, rng, war, us)).toBeUndefined();
      ai ||= warEscalation(w, rng, war)?.actor === us;                   // senza giocatore lancerebbe
    }
    expect(ai).toBe(true);
  });

  it("un attacco leggero non abbassa il livello nucleare, uno pesante di due", () => {
    const w = fresh();
    const [a, t] = [idx(w, "RS"), idx(w, "PK")];
    Object.assign(w.countries[t]!, { nucLevel: 3, warheads: 100 });
    nuclearStrike(w, new Rng(1), a, t, 1);
    expect(w.countries[t]!.nucLevel).toBe(3);
    nuclearStrike(w, new Rng(1), a, t, 9);
    expect(w.countries[t]!.nucLevel).toBe(1);
  });

  it("l'annessione azzera il paese, le sue truppe e le sue guerre", () => {
    const w = fresh();
    const [ir, iz, sy] = [idx(w, "IR"), idx(w, "IZ"), idx(w, "SY")];
    w.deployments.push({ owner: iz, location: sy, troops: 5000, initial: 5000, sent: 0, arrive: 0 });
    const other = startWar(w, rules, iz, idx(w, "KU"), 0);                // l'Iraq attacca il Kuwait
    const ended: ReturnType<typeof startWar>[] = [];
    const lost = annex(w, ir, iz, ended);
    const I = w.countries[iz]!;
    for (const k of ["econPower", "troops", "milPower", "nucPower", "warheads", "influence", "milShare"] as const) expect(I[k]).toBe(0);
    expect(lost.some((d) => d.owner === iz && d.location === sy)).toBe(true);
    expect(w.deployments.some((d) => d.owner === iz || d.location === iz)).toBe(false);
    expect(w.wars).not.toContain(other);                                  // la sua guerra finisce
    expect(ended).toContain(other);
  });

  it("un attaccante annesso che vince un'altra guerra non rinasce", () => {
    const w = fresh();
    const [ir, iz, ku] = [idx(w, "IR"), idx(w, "IZ"), idx(w, "KU")];
    const war = startWar(w, rules, iz, ku, 0);
    w.wars = w.wars.filter((x) => x !== war);                             // la guerra "sopravvive" all'annessione
    annex(w, ir, iz);
    w.wars.push(war);
    const kuGdp = w.countries[ku]!.econPower;
    endWar(w, war, 1);
    expect(w.countries[iz]!.econPower).toBe(0);
    expect(w.countries[ku]!.econPower).toBe(kuGdp);                       // nessuna annessione: pace
  });
});

describe.skipIf(!existsSync(PACK))("audit di dicembre 2026: reazioni, truppe, coda", () => {
  it("la reazione si chiede una volta sola, e mai per un'invasione impossibile", () => {
    const prompts = (actor: string, target: string) => {
      const w = fresh();
      const sim = new Simulation({ world: w, rules, seed: 5, start: START, player: idx(w, "US"), interactive: true, elections: false });
      queueOp(sim, idx(w, actor), idx(w, target), 21);
      let n = 0;
      const keys: string[] = [];
      for (let d = 0; d < 30; d++) {
        sim.advanceDay();
        while (sim.pending) {
          const p = sim.pending;
          if (p.kind === "reaction" && p.actor === idx(w, actor)) n++;
          if (p.kind === "reaction") sim.react("none");
          else if (p.kind === "decision") sim.decide(false);
          else sim.decideSurrender("troops");
        }
        keys.push(...sim.reports.filter((r) => r.actor === idx(w, actor) && r.country === idx(w, target)).map((r) => r.key));
        sim.reports.length = 0;
      }
      return { n, keys };
    };
    // la Cina non confina con il Giappone: chiede una volta, schiera le truppe e ritenta
    expect(prompts("CH", "JA").n).toBe(1);
    // nessuno invade una potenza nucleare: solo manovre, senza disturbare il giocatore
    const nuclear = prompts("CH", "RS");
    expect(nuclear.n).toBe(0);
    expect(nuclear.keys).toContain("militaryExercises");
  });

  it("un contingente non si raddoppia nello stesso paese", () => {
    const w = fresh();
    const us = idx(w, "US");
    const ir = idx(w, "IR");
    for (let s = 1; s < 60; s++) deployTroops(w, rules, new Rng(s), us, ir, 20000, 0);
    const places = w.deployments.filter((d) => d.owner === us).map((d) => d.location);
    expect(new Set(places).size).toBe(places.length);
  });
});
