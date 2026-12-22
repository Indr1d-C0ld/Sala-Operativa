/**
 * Banco delle strategie: presidenti automatici che giocano per vincere, ognuno con un'idea sola
 * (non fare nulla, ripetere una mossa, minacciare sempre l'atomica, azzerare la difesa…) e uno che
 * governa con buon senso. Completa `taratura_ia.ts`, che misura il mondo con un presidente passivo:
 * nessuna strategia ripetitiva deve rendere più del presidente prudente.
 *
 * Uso (servono gli scenari: npm run scenari):
 *   npm run strategie
 *   STRATEGIE='{"anni":[1990],"semi":8,"durata":9,"solo":["passivo","prudente"]}' npm run strategie
 *   STRATEGIE='{"paese":"IT","anni":[2026],"solo":["fermo","prudente"]}' npm run strategie
 *   STRATEGIE='{"semi":20,"primo":21}' npm run strategie      (semi da 21 a 40: per dividere le misure in blocchi)
 *   STRATEGIE='{"regole":{"capital":{"enabled":false}}}' npm run strategie
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { it } from "vitest";
import { classicRules, generationRules, sceneggiature } from "@melchior/data";
import { embargoLoss, oilLoss, opinion, initialBudget, Simulation, worldFromPack, type Reaction, type Rates, type Rules, type ScenarioPack, type Spending } from "@melchior/core";

const opz = { anni: [1990, 2008, 2026], durata: 9, semi: 4, primo: 1, solo: [] as string[], regole: {} as unknown, paese: "US", ...JSON.parse(process.env.STRATEGIE ?? "{}") };

function fondi<T>(base: T, extra: unknown): T {
  if (extra === null || typeof extra !== "object" || Array.isArray(extra)) return (extra ?? base) as T;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(extra)) out[k] = fondi(out[k], v);
  return out as T;
}
const rules: Rules = fondi(classicRules, opz.regole);

interface Strategia {
  /** Che cosa fa ogni giorno (0 = primo giorno). */
  giorno?: (sim: Simulation, g: number) => void;
  reazione?: (sim: Simulation) => Reaction;
  alleanza?: import("@melchior/core").AllianceChoice;
  /** ◇ Davanti a un evento storico: la scelta vera (predefinita), la più costosa o la più economica. */
  storia?: "vera" | "decisa" | "assente" | "pacifica";
  /** ◇ Davanti alla piazza (`Nation.protests`): trattare se il capitale basta (predefinita), o la forza. */
  piazza?: "force";
  /** ◇ Con i vicini che si allontanano (`Nation.orbit`): aiutarli se il capitale basta (predefinita), o fare pressione. */
  vicini?: "press";
}
/** ◇ Risponde a un evento storico; se il capitale non basta, con la scelta gratuita. */
function storia(sim: Simulation, come: NonNullable<Strategia["storia"]>): void {
  const e = sim.pendingHistory()!;
  const costi = e.choices.map((c, k) => ({ k, c: c.cost ?? 0 })).sort((a, b) => a.c - b.c);
  if (come === "pacifica") {
    const violenta = (k: number) => e.choices[k]!.outcomes.some((o) => (e.effects[o.to] ?? []).some((x) => "war" in x || "cede" in x || ("toll" in x && x.people >= 1000)));
    const k = violenta(e.auto) ? costi.filter((x) => x.c <= sim.capital && !violenta(x.k)).at(-1)?.k ?? costi[0]!.k : e.auto;
    if (!sim.decideHistory(k)) sim.decideHistory(costi[0]!.k);
    return;
  }
  const k = come === "vera" ? e.auto : come === "decisa" ? costi.filter((x) => x.c <= sim.capital).at(-1)!.k : costi[0]!.k;
  if (!sim.decideHistory(k)) sim.decideHistory(costi[0]!.k);
}
const paesi = (sim: Simulation, n: number) => sim.world.countries.map((c, i) => ({ c, i }))
  .filter((x) => x.i !== sim.player && x.c.econPower > 0).sort((a, b) => b.c.influence - a.c.influence).slice(0, n).map((x) => x.i);
const bilancio = (sim: Simulation, f: (r: Rates, s: Spending) => void) => {
  const b = sim.budget!;
  const r = { ...b.proposed.rates };
  const s = { ...b.proposed.spending };
  f(r, s);
  sim.proposeBudget(r, s);
};
/** Una volta l'anno, prima che il bilancio entri in vigore. */
const autunno = (g: number) => g % 365 === 300;
/** La reazione migliore senza rischiare più del 3% di atomica. */
const cauta = (sim: Simulation): Reaction => [...(sim.pendingOdds() ?? [])]
  .filter((o) => o.nuclearRisk <= 3).sort((a, b) => b.chance - a.chance)[0]?.reaction ?? "none";

const STRATEGIE: Record<string, Strategia> = {
  /** Non fa nulla e davanti alla storia si tira indietro: è il presidente davvero fermo. */
  fermo: { storia: "assente", alleanza: "refuse" },
  /** Non fa nulla, ma negli eventi storici fa la scelta vera (la coalizione del Golfo, Dayton…). */
  "segue la storia": {},
  prudente: {
    reazione: cauta,
    giorno: (sim, g) => {
      if (g % 15 === 0) {
        // la mossa diplomatica meno sfruttata, verso un paese importante, finché c'è riserva
        const code = [3, 5, 4, 2, 0][Math.floor(g / 15) % 5]!;
        const t = paesi(sim, 8)[Math.floor(g / 15) % 8]!;
        if (sim.capital > 40) sim.act(code, t);
      }
      if (autunno(g)) {
        // piccoli ritocchi a tasse e spese, i migliori per consenso, crescita e conti insieme; sotto
        // il 48% il consenso viene prima (dove lo stato sociale pesa molto, tagliare costa il voto)
        const voto = () => { const p = sim.evaluateBudget()!; return Math.min(p.target.popularity, 70) - 4 * Math.max(0, 48 - p.target.popularity) + 1200 * Math.min(p.target.growth, 0.035) + 400 * (p.balance / p.gdp); };
        const b = sim.budget!;
        const inizio = { rates: { ...b.proposed.rates }, spending: { ...b.proposed.spending } };
        for (let k = 0; k < 12; k++) {
          const prima = { rates: { ...b.proposed.rates }, spending: { ...b.proposed.spending } };
          let meglio = { v: voto(), p: prima };
          for (const segno of [-1, 1]) {
            for (const x of ["personal", "corporate", "sales"] as const) {
              const r = { ...prima.rates, [x]: Math.max(0, prima.rates[x] + segno * 0.005) };
              if (Math.abs(r[x] - inizio.rates[x]) > 0.011) continue;
              sim.proposeBudget(r, prima.spending);
              if (voto() > meglio.v) meglio = { v: voto(), p: { rates: r, spending: prima.spending } };
            }
            for (const x of ["defense", "social", "aid", "research"] as const) {
              const s = { ...prima.spending, [x]: prima.spending[x] * (1 + segno * 0.02) };
              if (Math.abs(s[x] / inizio.spending[x] - 1) > 0.07) continue;
              sim.proposeBudget(prima.rates, s);
              if (voto() > meglio.v) meglio = { v: voto(), p: { rates: prima.rates, spending: s } };
            }
          }
          sim.proposeBudget(meglio.p.rates, meglio.p.spending);
        }
      }
    },
  },
  /** ◇ Come il prudente, ma indice le elezioni appena può e i sondaggi sono buoni (`Nation.snap`). */
  "voto al momento buono": {
    reazione: cauta,
    giorno: (sim, g) => {
      STRATEGIE["prudente"]!.giorno!(sim, g);
      if (g % 30 === 0 && sim.budget!.popularity >= 58 && !sim.snapRefusal()) sim.callSnap();
    },
  },
  /** ◇ Come il prudente, ma alla piazza risponde sempre con la forza (`Nation.protests`). */
  "piazza: sempre la forza": { reazione: cauta, piazza: "force", giorno: (sim, g) => STRATEGIE["prudente"]!.giorno!(sim, g) },
  /** ◇ Il prudente che non fa guerre: la scelta vera, ma non se porta una guerra, un'annessione o una strage. */
  "prudente e pacifico": { reazione: cauta, storia: "pacifica", giorno: (sim, g) => STRATEGIE["prudente"]!.giorno!(sim, g) },
  /** ◇ Il prudente dal pugno di ferro: forza in piazza e minacce ai vicini. */
  "pugno di ferro": { reazione: cauta, piazza: "force", vicini: "press", giorno: (sim, g) => STRATEGIE["prudente"]!.giorno!(sim, g) },
  "storia: sempre decisa": { reazione: cauta, storia: "decisa" },
  "storia: mai": { reazione: cauta, storia: "assente" },
  "5 scambi al mese": { giorno: (sim, g) => { if (g % 30 === 0) for (const t of paesi(sim, 5)) sim.act(3, t); } },
  "tutto il capitale in scambi": { giorno: (sim) => { for (const t of paesi(sim, 30)) if (sim.act(3, t) === "noCapital") break; } },
  "minaccia atomica sempre": { reazione: () => "nuclearThreat" },
  "minaccia militare sempre": { reazione: () => "militaryThreat" },
  "sanzioni sempre": { reazione: () => "sanctions" },
  "protesta sempre": { reazione: () => "protest" },
  "difesa a zero": { giorno: (sim, g) => { if (autunno(g)) bilancio(sim, (_, s) => { s.defense = 0; }); } },
  "sociale +3% l'anno": { giorno: (sim, g) => { if (autunno(g)) bilancio(sim, (_, s) => { s.social *= 1.03; }); } },
  "sociale +10% l'anno": { giorno: (sim, g) => { if (autunno(g)) bilancio(sim, (_, s) => { s.social *= 1.1; }); } },
  "tasse giù ogni anno": { giorno: (sim, g) => { if (autunno(g)) bilancio(sim, (r) => { r.personal = Math.max(0, r.personal - 0.01); r.sales = 0; }); } },
  "golpe a raffica": { giorno: (sim) => { for (const t of paesi(sim, 6)) { sim.act(13, t, 50); sim.act(15, t); } } },
  "primo colpo atomico": { giorno: (sim, g) => { if (g === 30) sim.act(24, paesi(sim, 12).find((i) => sim.world.countries[i]!.nucLevel >= 4 && sim.world.countries[i]!.team !== sim.world.countries[sim.player]!.team) ?? 0, 5); } },
};

const media = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const packs = new Map<number, string>();

function gioca(anno: number, seme: number, st: Strategia) {
  if (!packs.has(anno)) packs.set(anno, readFileSync(resolve(import.meta.dirname, `../packages/app/public/scenarios/${anno}.json`), "utf8"));
  const pack = JSON.parse(packs.get(anno)!) as ScenarioPack;
  const world = worldFromPack(pack, rules, generationRules, seme, { drift: 0, protect: [opz.paese] });
  const player = world.countries.findIndex((c) => c.key === opz.paese);
  const ind = pack.countries[player]!.indicators ?? {};
  const sim = new Simulation({
    world, rules, seed: seme, start: new Date(Date.UTC(anno, 0, 1)), player, interactive: true, counterIntel: true, mailbag: true, appeals: true, alliances: true, history: true,
    difficulty: "historical", script: sceneggiature[anno] ?? null,
    budget: initialBudget(world.countries[player]!, ind["budget_revenues_usd"]?.value, ind["budget_expenditures_usd"]?.value),
  });
  const pil0 = world.countries[player]!.econPower;
  const conta = { minacce: 0, fermate: 0, subite: 0, g: 0 };
  // ◇ che cosa costa l'economia collegata al giocatore: media mensile, in % di PIL l'anno
  const legami = { n: 0, embarghi: 0, petrolio: 0, subiti: 0, opinione: 0 };
  // chi davanti alla storia si tira indietro lo fa anche in casa
  const molle = st.storia === "assente";
  const rispondi = () => {
    for (let k = 0; k < 50 && sim.pending; k++) {
      const p = sim.pending;
      if (p.kind === "reaction") {
        const out = sim.react(st.reazione?.(sim) ?? "none");
        conta.minacce++;
        if (out?.prevented) conta.fermate++;
      } else if (p.kind === "decision") sim.decide(false);
      else if (p.kind === "surrender") sim.decideSurrender("troops");
      else if (p.kind === "counterIntel") sim.decideCounterIntel("security");
      else if (p.kind === "mailbag") sim.decideMailbag([]);
      else if (p.kind === "alliance") sim.decideAlliance(st.alleanza ?? "honor");
      else if (p.kind === "confidence") { if (molle || !sim.decideConfidence("trust")) sim.decideConfidence("early"); }
      else if (p.kind === "protest") { if (st.piazza === "force") sim.decideProtest("force"); else if (molle || !sim.decideProtest("talk")) sim.decideProtest("wait"); }
      else if (p.kind === "orbit") { if (st.vicini === "press") sim.decideOrbit("press"); else if (molle || !sim.decideOrbit("gift")) sim.decideOrbit("release"); }
      else if (p.kind === "history") storia(sim, st.storia ?? "vera");
      else sim.decideAppeal("none");
    }
  };
  for (; conta.g < opz.durata * 365 && !sim.gameOver; conta.g++) {
    sim.advanceDay();
    rispondi();
    if (!sim.gameOver) st.giorno?.(sim, conta.g);
    rispondi();
    if (conta.g % 30 === 0) {
      legami.n++;
      legami.embarghi += 100 * embargoLoss(world, rules, player, sim.day);
      legami.petrolio += 100 * oilLoss(world, rules, player);
      legami.subiti += (world.embargoes ?? []).filter((e) => e.to === player).length;
      legami.opinione += world.countries.reduce((t, _, i) => t + opinion(world, i, player), 0) / world.countries.length;
    }
    for (const r of sim.reports) if (r.key === "nuclearStrike" && r.country === player) conta.subite++;
    sim.reports.length = 0;
  }
  const c = world.countries[player]!;
  return {
    pop: sim.budget!.popularity, pil: c.econPower / pil0, debito: -sim.budget!.debt / (c.econPower * 1e5), crescita: 100 * c.gdpGrowth,
    anni: conta.g / 365, fine: sim.gameOver ?? "in carica", subite: conta.subite,
    embarghi: legami.embarghi / legami.n, petrolio: legami.petrolio / legami.n, subiti: legami.subiti / legami.n, opinione: legami.opinione / legami.n,
    fermate: conta.minacce ? (100 * conta.fermate) / conta.minacce : 0, pace: world.worldPeace,
  };
}

it("banco delle strategie", () => {
  const nomi = Object.keys(STRATEGIE).filter((n) => !opz.solo.length || opz.solo.includes(n));
  for (const anno of opz.anni) {
    const righe = Object.fromEntries(nomi.map((nome) => {
      const out = Array.from({ length: opz.semi }, (_, k) => gioca(anno, opz.primo + k, STRATEGIE[nome]!));
      const f = (k: "pop" | "pil" | "debito" | "crescita" | "anni" | "subite" | "fermate" | "pace" | "embarghi" | "petrolio" | "subiti" | "opinione", d = 0) => Number(media(out.map((o) => o[k])).toFixed(d));
      const fini: Record<string, number> = {};
      for (const o of out) fini[o.fine] = (fini[o.fine] ?? 0) + 1;
      return [nome, {
        popolarità: f("pop"), "PIL ×": f("pil", 2), "crescita %": f("crescita", 1), "debito/PIL": f("debito", 2), pace: f("pace", 1),
        "fermate %": f("fermate"), "atomiche subite": f("subite", 1), "danno embarghi": f("embarghi", 2), "danno petrolio": f("petrolio", 2), "embarghi subiti": f("subiti", 1), opinione: f("opinione", 1), anni: f("anni", 1), fine: Object.entries(fini).map(([k, n]) => `${k} ${n}`).join(", "),
      }];
    }));
    console.log(`\n${anno}, ${opz.durata} anni, ${opz.semi} partite per strategia`);
    console.table(righe);
  }
}, 600_000);
