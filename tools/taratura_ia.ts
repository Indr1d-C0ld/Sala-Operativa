/**
 * Banco di misura dell'IA: simula molte partite senza interfaccia e conta che cosa succede nel
 * mondo (azioni IA per tipo ed esito, guerre, annessioni, atomiche, cambi di regime, pace
 * mondiale, PIL mondiale, paesi rimasti). Serve a tarare `rules.ai` e i parametri vicini.
 *
 * Le partite sono "interattive" come quelle vere, con un giocatore automatico che non reagisce
 * alle aggressioni né agli avvisi CIA, respinge le proposte e alla resa ordina la mobilitazione.
 *
 * Misure del giocatore (audit del dicembre 2026, sezioni 3.20 e 7): notizie significative per
 * anno e quota dei mesi con almeno una (vedi `significativa`), crisi del presidente (golpe e
 * assassinii riusciti contro di lui, e quanti avevano avuto un avviso CIA nei 30 giorni prima),
 * fini della partita per causa.
 *
 * Profondità (audit del dicembre 2026, sezione 7): la partita si gioca con il livello di difficoltà
 * `difficolta` ("calm", "historical", "turbulent"; null: niente crisi generate, come prima), la
 * sceneggiatura storica dell'anno se `storia` (predefinita dal livello) e la posta diplomatica se
 * `posta` (con le richieste d'aiuto, a cui il giocatore automatico non risponde). Il banco conta
 * le decisioni vere (reazioni, proposte maggiori, controspionaggio, richieste d'aiuto, rese),
 * le poste del mese e le fini della partita senza preavviso (golpe e assassinii senza avviso CIA
 * nei 30 giorni prima, disordini, impopolarità senza la notizia del pericolo né 30 giorni sotto il 25%).
 *
 * Uso (servono gli scenari: npm run scenari):
 *   npm run taratura
 *   TARATURA='{"anni":[1990,2026],"durata":10,"semi":6,"deriva":0}' npm run taratura
 *   TARATURA='{"regole":{"ai":{"turnEveryDays":14}}}' npm run taratura
 *   TARATURA='{"difficolta":null,"storia":false}' npm run taratura   (come prima della profondità)
 * `regole` si fonde con le regole classiche; il riepilogo esce in tabella sul terminale e,
 * con "json":"file.json", anche in un file. Con DEBUG=1 stampa anche ogni guerra (con relazione,
 * squadre e ideologie), cambio di regime e disordine dal quarto stadio in su.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { it } from "vitest";
import { classicRules, generationRules, sceneggiature } from "@melchior/data";
import { linkLoss, opinion, relationLevel, significant, Simulation, worldFromPack, type Difficulty, type Report, type Rules, type ScenarioPack } from "@melchior/core";

interface Opzioni {
  anni: number[];
  durata: number;
  semi: number;
  deriva: number;
  regole?: Record<string, unknown>;
  json?: string;
  difficolta: Difficulty | null;
  /** Sceneggiatura storica; se manca, quella del livello di difficoltà. */
  storia?: boolean;
  posta: boolean;
}

const opz: Opzioni = { anni: [1990, 2008, 2026], durata: 10, semi: 5, deriva: 0, difficolta: "historical", posta: true, ...JSON.parse(process.env.TARATURA ?? "{}") };

function fondi<T>(base: T, extra: unknown): T {
  if (extra === null || typeof extra !== "object" || Array.isArray(extra)) return (extra ?? base) as T;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(extra)) out[k] = fondi(out[k], v);
  return out as T;
}
const rules: Rules = fondi(classicRules, opz.regole ?? {});

const NOMI_AZIONI = [
  "inviato di pace", "aiuti", "relazioni", "alleanza", "pressioni pace", "commercio",
  "condanna", "aiuti economici", "nazione favorita", "regolato", "limitato", "embargo",
  "armi ai ribelli", "spionaggio", "sabotaggio", "golpe", "assassinio", "negoziato",
  "spesa militare", "spesa nucleare", "attacco chirurgico", "invasione",
  "riduz. nucleare", "comm. nucleare", "attacco nucleare", "truppe", "aiuti emergenza",
];

/** Notizia significativa per il giocatore: il livello "crisi" del nucleo (`newsLevel`). */
const significativa = (r: Report, player: number): boolean => significant(r, player);

/** Cause della fine della partita, nell'ordine della tabella ("nessuna": arrivata alla fine). */
const CAUSE = ["golpe IA", "assassinio IA", "disordini", "impopolarità", "elezioni", "conquista", "mandati", "nessuna"] as const;
type Causa = (typeof CAUSE)[number];

/** Conteggi di una partita, per anno di gioco. */
interface Misura {
  azioni: number[];            // azioni IA eseguite per codice
  riuscite: number[];          // di cui riuscite
  guerre: number;
  vittorie: number;            // annessioni
  respinte: number;
  paci: number;
  atomiche: number;
  allerte: number;
  esercitazioni: number;
  regimi: number;              // cambi di regime (golpe e disordini)
  disordini: number;
  truppe: number;
  pace: number;                // pace mondiale media
  pil: number;                 // PIL mondiale finale / iniziale
  paesi: number;               // paesi attivi finali / iniziali
  usaAnnessi: number;
  escalation: number;          // atomiche messe in coda dall'escalation in guerra
  etica: number[];             // distribuzione iniziale dell'etica (1–6)
  conquiste: Map<string, number>;
  lanci: Map<string, number>;  // attacchi nucleari "chi→contro chi"
  scelte: Record<string, number>; // pause per una scelta del giocatore, per tipo
  significative: number;       // notizie significative (vedi `significativa`)
  perTipo: Map<string, number>; // notizie significative per chiave
  mesi: number;                // mesi giocati
  mesiVivi: number;            // mesi con almeno una notizia significativa
  crisi: number;               // golpe e assassinii riusciti contro il giocatore senza fine della partita
  crisiAvvisate: number;       // di cui preceduti da un avviso CIA nei 30 giorni prima
  attentati: number;           // golpe e assassinii tentati contro il giocatore
  causa: Causa;
  anniGiocati: number;
  /** La fine della partita è arrivata senza preavviso. */
  senzaPreavviso: boolean;
  /** ◇ Un mondo che ricorda: chiamate degli alleati, uscite, crisi del petrolio, ondate di rifugiati. */
  chiamate: number; uscite: number; petrolio: number; rifugiati: number;
  mesiPetrolio: number;        // mesi con il prezzo del petrolio almeno a 1,1
  prezzoMax: number;
  embarghi: number;            // embarghi in vigore, media mensile
  profughi: number;            // rifugiati fuori casa, massimo (milioni)
  rancori: number; amicizie: number;   // a fine partita: opinioni oltre −36 e +36
  versoUsa: number;            // opinione media degli Stati Uniti, a fine partita
  /** ◇ Fase 3: vittorie con territorio o governo amico, tregue, paesi tornati liberi, durata delle guerre finite, esiti storici. */
  parziali: number; tregue: number; liberati: number; durate: number[]; occupati: number; storia: Map<string, number>;
  danno: number;               // danno medio annuo al PIL dei 40 paesi più colpiti, a fine partita (%)
}

function partita(anno: number, seme: number): Misura {
  const pack = JSON.parse(readFileSync(resolve(import.meta.dirname, `../packages/app/public/scenarios/${anno}.json`), "utf8")) as ScenarioPack;
  const world = worldFromPack(pack, rules, generationRules, seme, { drift: opz.deriva, protect: ["US"] });
  const player = world.countries.findIndex((c) => c.key === "US");
  const storia = opz.storia ?? (opz.difficolta ? rules.difficulty[opz.difficolta].script : false);
  const sim = new Simulation({
    world, rules, seed: seme, start: new Date(Date.UTC(anno, 0, 1)), player, interactive: true, counterIntel: true,
    mailbag: opz.posta, appeals: opz.posta, alliances: true, history: true, ...(opz.difficolta ? { difficulty: opz.difficolta } : {}), script: storia ? sceneggiature[anno] ?? null : null,
  });
  const m: Misura = {
    azioni: Array(27).fill(0), riuscite: Array(27).fill(0), guerre: 0, vittorie: 0, respinte: 0, paci: 0,
    atomiche: 0, allerte: 0, esercitazioni: 0, regimi: 0, disordini: 0, truppe: 0, pace: 0, pil: 0, paesi: 0,
    usaAnnessi: 0, escalation: 0, etica: Array(7).fill(0), conquiste: new Map(), lanci: new Map(), scelte: { reaction: 0, decision: 0, surrender: 0, counterIntel: 0, mailbag: 0, appeal: 0 },
    significative: 0, perTipo: new Map(), mesi: 0, mesiVivi: 0, crisi: 0, crisiAvvisate: 0, attentati: 0, causa: "nessuna", anniGiocati: 0,
    senzaPreavviso: false, chiamate: 0, uscite: 0, petrolio: 0, rifugiati: 0, mesiPetrolio: 0, prezzoMax: 1, embarghi: 0, profughi: 0,
    rancori: 0, amicizie: 0, versoUsa: 0, danno: 0,
    parziali: 0, tregue: 0, liberati: 0, durate: [], occupati: 0, storia: new Map(),
  };
  let sopra25 = sim.day;            // ultimo giorno con la popolarità almeno al 25%
  let pericolo = -1;                // giorno dell'ultima notizia "popolarità sotto il 15%"
  const avvisi = new Map<number, number>();   // ultimo avviso CIA contro il giocatore, per paese
  let mese = -1;
  let meseVivo = false;
  for (const c of world.countries) if (c.econPower > 0) m.etica[Math.round(c.ethic)]!++;
  // l'escalation passa da queueAction (privato) con il codice 24: la contiamo a parte
  const s = sim as unknown as { queueAction: (a: number, t: number, code: number, d: number, h?: number, amount?: number, strike?: boolean) => void };
  const originale = s.queueAction.bind(sim);
  s.queueAction = (a, t, code, d, h, amount, strike) => {
    if (code === 24) m.escalation++;
    originale(a, t, code, d, h, amount, strike);
  };
  const pil = () => sim.world.countries.reduce((s, c) => s + c.econPower, 0);
  const attivi = () => sim.world.countries.filter((c) => c.econPower > 0).length;
  const pil0 = pil();
  const paesi0 = attivi();
  const giorni = Math.round(opz.durata * 365.25);
  let campioni = 0;
  const vive = new Map<number, number>();
  let g = 0;
  for (; g < giorni && !sim.gameOver; g++) {
    sim.advanceDay();
    // giocatore automatico: nessuna reazione, proposte respinte, truppe al fronte quando cede la difesa
    for (let k = 0; k < 20 && sim.pending; k++) {
      const p = sim.pending;
      m.scelte[p.kind] = (m.scelte[p.kind] ?? 0) + 1;
      if (p.kind === "reaction") sim.react("none");
      else if (p.kind === "decision") sim.decide(false);
      else if (p.kind === "surrender") sim.decideSurrender("troops");
      else if (p.kind === "counterIntel") sim.decideCounterIntel("none");
      else if (p.kind === "mailbag") sim.decideMailbag([]);
      else if (p.kind === "appeal") sim.decideAppeal("none");
      else if (p.kind === "alliance") sim.decideAlliance("support");
      else if (p.kind === "history") {
        // la scelta storica, o quella gratuita se il capitale non basta
        const e = sim.pendingHistory()!;
        if (!sim.decideHistory(e.auto)) sim.decideHistory(e.choices.findIndex((c) => !c.cost));
      }
    }
    for (const [id, inizio] of vive) if (!sim.world.wars.some((x) => x.id === id && x.start === inizio)) { m.durate.push(sim.day - inizio); vive.delete(id); }
    for (const x of sim.world.wars) vive.set(x.id, x.start);
    if ((sim.budget?.popularity ?? 100) >= 25) sopra25 = sim.day;
    const ora = sim.date.getUTCFullYear() * 12 + sim.date.getUTCMonth();
    if (ora !== mese) {
      if (mese >= 0) { m.mesi++; if (meseVivo) m.mesiVivi++; }
      mese = ora;
      const w = sim.world;
      m.embarghi += w.embargoes?.length ?? 0;
      m.prezzoMax = Math.max(m.prezzoMax, w.oil?.price ?? 1);
      if ((w.oil?.price ?? 1) >= 1.1) m.mesiPetrolio++;
      m.profughi = Math.max(m.profughi, (w.refugees ?? []).reduce((t, x) => t + x.count, 0) / 1e6);
      meseVivo = false;
    }
    if (g % 7 === 0) {
      m.pace += sim.world.worldPeace;
      campioni++;
    }
    let colpo: Causa | null = null;
    let sociale = false;
    for (const r of sim.reports) {
      if (significativa(r, player)) {
        m.significative++;
        m.perTipo.set(r.key, (m.perTipo.get(r.key) ?? 0) + 1);
        meseVivo = true;
      }
      if (r.key === "ciaWarning" && r.country === player) avvisi.set(r.actor!, sim.day);
      if (r.key === "popularityDanger") pericolo = r.day;
      const controUsa = r.country === player && (r.action === 15 || r.action === 16);
      if (controUsa && (r.key === "aiActionSucceeded" || r.key === "aiActionFailed")) m.attentati++;
      if (controUsa && r.key === "aiActionSucceeded") {
        if (r.outcome === "crisis") {
          m.crisi++;
          if (sim.day - (avvisi.get(r.actor!) ?? -1e9) <= 30) m.crisiAvvisate++;
        } else colpo = r.action === 15 ? "golpe IA" : "assassinio IA";
      }
      if (r.key === "socialHappened" && r.country === player) sociale = true;
      switch (r.key) {
        case "aiActionSucceeded":
        case "aiActionFailed":
          m.azioni[r.action!]!++;
          if (r.key === "aiActionSucceeded") m.riuscite[r.action!]!++;
          break;
        case "warStarted":
          if (process.env.DEBUG) console.log("guerra", sim.date.toISOString().slice(0, 10), sim.world.countries[r.actor!]!.key, "→", sim.world.countries[r.country!]!.key, "relazione", relationLevel(sim.world, rules, r.actor!, r.country!, 0), "squadre", sim.world.countries[r.actor!]!.team, sim.world.countries[r.country!]!.team, sim.world.countries[r.actor!]!.ideology, sim.world.countries[r.country!]!.ideology);
          m.guerre++; m.azioni[21]!++; m.riuscite[21]!++; break;
        case "warWon": {
          m.vittorie++;
          const k = `${sim.world.countries[r.actor!]!.key}→${sim.world.countries[r.country!]!.key}`;
          m.conquiste.set(k, (m.conquiste.get(k) ?? 0) + 1);
          break;
        }
        case "warTerritory": case "warRegime": m.parziali++; break;
        case "ceasefire": m.tregue++; break;
        case "liberated": m.liberati++; break;
        case "history": m.storia.set(`${r.event}:${r.branch}`, (m.storia.get(`${r.event}:${r.branch}`) ?? 0) + 1); break;
        case "allianceInvoked": m.chiamate++; break;
        case "allianceLeft": m.uscite++; break;
        case "oilShock": m.petrolio++; break;
        case "refugees": m.rifugiati++; break;
        case "warRepelled": m.respinte++; break;
        case "peaceNegotiated": m.paci++; break;
        case "nuclearStrike": {
          const k = `${sim.world.countries[r.actor!]!.key}→${sim.world.countries[r.country!]!.key}`;
          m.lanci.set(k, (m.lanci.get(k) ?? 0) + 1);
        }
          m.atomiche++; m.azioni[24]!++; m.riuscite[24]!++; break;
        case "nuclearAlert": m.allerte++; m.azioni[24]!++; break;
        case "militaryExercises": m.esercitazioni++; m.azioni[21]!++; break;
        case "regimeChange":
          if (process.env.DEBUG) console.log("regime", sim.date.toISOString().slice(0, 10), sim.world.countries[r.country!]!.key, "→", sim.world.countries[r.country!]!.ideology, "LER", sim.world.countries[r.country!]!.ler.toFixed(2));
          m.regimi++;
          break;
        case "socialHappened":
          if (process.env.DEBUG && r.stage! >= 4) console.log("disordini", sim.date.toISOString().slice(0, 10), sim.world.countries[r.country!]!.key, "stadio", r.stage, "LER", sim.world.countries[r.country!]!.ler.toFixed(2));
          m.disordini++;
          break;
        case "troopsDeployed": m.truppe++; m.azioni[25]!++; m.riuscite[25]!++; break;
        case "deployRefused": m.azioni[25]!++; break;
      }
    }
    // fine nel giorno di un golpe, di un assassinio o di disordini: è la causa
    if (sim.gameOver === "playerKilled" || sim.gameOver === "playerOusted") {
      m.causa = colpo ?? (sociale ? "disordini" : "nessuna");
      const avviso = colpo !== null && sim.day - Math.max(-1e9, ...[...avvisi.values()]) <= 30;
      // senza preavviso: golpe e assassinii senza avviso CIA, disordini, impopolarità improvvisa
      m.senzaPreavviso = colpo !== null ? !avviso : sociale || (!(pericolo >= 0 && pericolo < sim.day) && sim.day - sopra25 < 30);
    }
    sim.reports.length = 0;
  }
  if (sim.gameOver === "playerConquered") m.usaAnnessi = 1;
  if (meseVivo) { m.mesi++; m.mesiVivi++; } else if (mese >= 0) m.mesi++;
  m.anniGiocati = g / 365.25;
  // la causa: già vista nelle notizie (golpe, assassinio, disordini dello stesso giorno), o dalla fine
  if (!sim.gameOver) m.causa = "nessuna";
  else if (sim.gameOver === "electionLost") m.causa = "elezioni";
  else if (sim.gameOver === "playerConquered") m.causa = "conquista";
  else if (sim.gameOver === "termsCompleted") m.causa = "mandati";
  else if (m.causa === "nessuna") m.causa = "impopolarità";
  m.pace /= Math.max(campioni, 1);
  const w = sim.world;
  const opinioni = Object.values(w.memory ?? {});
  m.rancori = opinioni.filter((x) => x <= -36).length;
  m.amicizie = opinioni.filter((x) => x >= 36).length;
  const suUsa = w.countries.map((c, i) => (c.econPower && i !== player ? opinion(w, i, player) : null)).filter((x) => x !== null);
  m.versoUsa = suUsa.reduce((a, b) => a + b, 0) / suUsa.length;
  m.danno = w.countries.map((c, i) => (c.econPower ? 100 * linkLoss(w, rules, i, sim.day) : 0)).sort((a, b) => b - a).slice(0, 40).reduce((a, b) => a + b, 0) / 40;
  m.embarghi /= Math.max(m.mesi, 1);
  m.occupati = w.occupations?.length ?? 0;
  m.pil = pil() / pil0;
  m.paesi = attivi() / paesi0;
  return m;
}

const fmt = (x: number, d = 1) => x.toFixed(d).padStart(7);

it("taratura dell'IA", { timeout: 3_600_000 }, () => {
  const mancanti = opz.anni.filter((a) => !existsSync(resolve(import.meta.dirname, `../packages/app/public/scenarios/${a}.json`)));
  if (mancanti.length) throw new Error(`mancano gli scenari ${mancanti.join(", ")}: npm run scenari`);
  const riepilogo: Record<string, unknown> = { opzioni: opz };
  const righe: string[] = [];
  for (const anno of opz.anni) {
    const ms = Array.from({ length: opz.semi }, (_, s) => partita(anno, 1000 + s));
    const anniTot = opz.durata * ms.length;
    const somma = (f: (m: Misura) => number) => ms.reduce((s, m) => s + f(m), 0);
    const perAnno = (f: (m: Misura) => number) => somma(f) / anniTot;
    const media = (f: (m: Misura) => number) => somma(f) / ms.length;
    const conquiste = new Map<string, number>();
    const lanci = new Map<string, number>();
    for (const m of ms) for (const [k, v] of m.conquiste) conquiste.set(k, (conquiste.get(k) ?? 0) + v);
    for (const m of ms) for (const [k, v] of m.lanci) lanci.set(k, (lanci.get(k) ?? 0) + v);
    const r = {
      azioniAnno: perAnno((m) => m.azioni.reduce((a, b) => a + b, 0)),
      guerre: perAnno((m) => m.guerre), annessioni: perAnno((m) => m.vittorie), respinte: perAnno((m) => m.respinte),
      paci: perAnno((m) => m.paci), atomiche: perAnno((m) => m.atomiche), allerte: perAnno((m) => m.allerte),
      esercitazioni: perAnno((m) => m.esercitazioni), regimi: perAnno((m) => m.regimi), disordini: perAnno((m) => m.disordini),
      truppe: perAnno((m) => m.truppe), pace: media((m) => m.pace), pil: media((m) => m.pil), paesi: media((m) => m.paesi),
      usaAnnessi: somma((m) => m.usaAnnessi), escalation: perAnno((m) => m.escalation),
      etica: [1, 2, 3, 4, 5, 6].map((e) => somma((m) => m.etica[e]!) / ms.length),
      perPartita: ms.map((m) => [m.vittorie, m.atomiche, Number(m.pil.toFixed(2))]),
      scelte: ["reaction", "decision", "surrender", "counterIntel", "mailbag", "appeal"].map((k) => perAnno((m) => m.scelte[k] ?? 0)),
      // decisioni vere: tutte le pause tranne la posta diplomatica (divise per gli anni giocati)
      decisioni: somma((m) => m.scelte.reaction! + m.scelte.decision! + m.scelte.surrender! + m.scelte.counterIntel! + m.scelte.appeal!) / Math.max(somma((m) => m.anniGiocati), 1e-9),
      senzaPreavviso: ms.filter((m) => m.senzaPreavviso).length,
      // le misure del giocatore si dividono per gli anni giocati davvero (le partite possono finire prima)
      significative: somma((m) => m.significative) / Math.max(somma((m) => m.anniGiocati), 1e-9),
      mesiVivi: somma((m) => m.mesiVivi) / Math.max(somma((m) => m.mesi), 1),
      crisi: somma((m) => m.crisi), crisiAvvisate: somma((m) => m.crisiAvvisate), attentati: somma((m) => m.attentati),
      anniGiocati: media((m) => m.anniGiocati),
      perTipo: [...ms.reduce((t, m) => { for (const [k, v] of m.perTipo) t.set(k, (t.get(k) ?? 0) + v); return t; }, new Map<string, number>())]
        .sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, Number((v / Math.max(somma((m) => m.anniGiocati), 1e-9)).toFixed(2))] as const),
      fini: Object.fromEntries(CAUSE.map((c) => [c, ms.filter((m) => m.causa === c).length])),
      lanci: [...lanci].sort((a, b) => b[1] - a[1]).slice(0, 8),
      conquistatori: [...conquiste].sort((a, b) => b[1] - a[1]).slice(0, 25),
      perAzione: NOMI_AZIONI.map((nome, c) => ({ nome, anno: perAnno((m) => m.azioni[c]!), riuscita: somma((m) => m.azioni[c]!) ? somma((m) => m.riuscite[c]!) / somma((m) => m.azioni[c]!) : 0 })),
    };
    riepilogo[anno] = r;
    righe.push(`\n== ${anno}: ${opz.semi} partite di ${opz.durata} anni, deriva ${opz.deriva}, difficoltà ${opz.difficolta ?? "nessuna"}, storia ${opz.storia ?? (opz.difficolta ? rules.difficulty[opz.difficolta].script : false) ? "sì" : "no"}, posta ${opz.posta ? "sì" : "no"} ==`);
    righe.push(`azioni IA/anno ${fmt(r.azioniAnno)}   pace media ${fmt(r.pace, 2)}   PIL finale ×${r.pil.toFixed(2)}   paesi rimasti ${(r.paesi * 100).toFixed(0)}%   USA annessi ${r.usaAnnessi}`);
    righe.push(`per anno: guerre ${fmt(r.guerre, 2)}  annessioni ${fmt(r.annessioni, 2)}  respinte ${fmt(r.respinte, 2)}  paci ${fmt(r.paci, 2)}  esercitazioni ${fmt(r.esercitazioni, 2)}`);
    righe.push(`          atomiche ${fmt(r.atomiche, 2)}  allerte ${fmt(r.allerte, 2)}  regimi ${fmt(r.regimi, 2)}  disordini ${fmt(r.disordini, 1)}  truppe ${fmt(r.truppe, 2)}`);
    righe.push(`          escalation nucleare ${fmt(r.escalation, 2)}   etica iniziale (1…6): ${r.etica.map((x) => x.toFixed(0)).join(" ")}`);
    righe.push(`per partita [annessioni, atomiche, PIL]: ${r.perPartita.map((x) => `[${x.join(" ")}]`).join(" ")}`);
    const quota = (codici: number[]) => (codici.reduce((t, c) => t + r.perAzione[c]!.anno, 0) / r.azioniAnno * 100).toFixed(0).padStart(3);
    righe.push(`composizione %: diplomazia ${quota([0, 1, 2, 3, 4, 5, 6, 26])}  economia ${quota([7, 8, 9, 10, 11])}  coperte ${quota([12, 13, 14, 15, 16])}  militari ${quota([17, 18, 19, 20, 21, 25])}  nucleari ${quota([22, 23, 24])}`);
    righe.push(`pause per il giocatore/anno: allarmi ${fmt(r.scelte[0]!, 2)}  proposte ${fmt(r.scelte[1]!, 2)}  rese ${fmt(r.scelte[2]!, 2)}  controspionaggio ${fmt(r.scelte[3]!, 2)}  aiuto ${fmt(r.scelte[5]!, 2)}  posta ${fmt(r.scelte[4]!, 2)}`);
    righe.push(`decisioni vere/anno ${fmt(r.decisioni, 1)}   fini senza preavviso ${r.senzaPreavviso} su ${ms.length}`);
    righe.push(`notizie significative/anno ${fmt(r.significative, 1)}   mesi con almeno una ${(r.mesiVivi * 100).toFixed(0).padStart(3)}%   anni giocati in media ${r.anniGiocati.toFixed(1)}`);
    righe.push(`  di cui per anno: ${r.perTipo.slice(0, 10).map(([k, v]) => `${k} ${v}`).join(", ")}`);
    righe.push(`contro il presidente: attentati ${r.attentati}, crisi ${r.crisi} (con avviso CIA ${r.crisiAvvisate})`);
    righe.push(`alleanze/anno: chiamate ${fmt(perAnno((m) => m.chiamate), 2)}  uscite ${fmt(perAnno((m) => m.uscite), 2)}   ondate di rifugiati/anno ${fmt(perAnno((m) => m.rifugiati), 2)} (massimo ${media((m) => m.profughi).toFixed(1)} mln)`);
    const d = ms.flatMap((m) => m.durate).sort((a, b) => a - b);
    righe.push(`guerre finite: durata mediana ${d[Math.floor(d.length / 2)] ?? 0} giorni (dal 10% al 90%: ${d[Math.floor(d.length * 0.1)] ?? 0}–${d[Math.floor(d.length * 0.9)] ?? 0})  parziali/anno ${fmt(perAnno((m) => m.parziali), 2)}  tregue ${fmt(perAnno((m) => m.tregue), 2)}  liberazioni ${fmt(perAnno((m) => m.liberati), 2)}  occupati alla fine ${media((m) => m.occupati).toFixed(1)}`);
    const storia = new Map<string, number>();
    for (const m of ms) for (const [k, v] of m.storia) storia.set(k, (storia.get(k) ?? 0) + v);
    if (storia.size) righe.push(`storia: ${[...storia].map(([k, v]) => `${k} ${v}`).join(", ")}`);
    righe.push(`economia: embarghi in vigore ${media((m) => m.embarghi).toFixed(1)}  crisi del petrolio/anno ${fmt(perAnno((m) => m.petrolio), 2)}  mesi sopra 1,1 ${media((m) => m.mesiPetrolio).toFixed(1)}  prezzo massimo ${media((m) => m.prezzoMax).toFixed(2)}  danno medio ${media((m) => m.danno).toFixed(2)}%`);
    righe.push(`memoria a fine partita: rancori ${media((m) => m.rancori).toFixed(0)}  amicizie ${media((m) => m.amicizie).toFixed(0)}  opinione media degli USA ${media((m) => m.versoUsa).toFixed(1)}`);
    righe.push(`fini della partita: ${CAUSE.map((c) => `${c} ${r.fini[c]}`).join(", ")}`);
    righe.push(`attacchi nucleari: ${r.lanci.map(([k, v]) => `${k} ${v}`).join(", ") || "nessuno"}`);
    righe.push(`conquistatori: ${r.conquistatori.map(([k, v]) => `${k} ${v}`).join(", ") || "nessuno"}`);
    righe.push(r.perAzione.filter((a) => a.anno > 0).map((a) => `  ${a.nome.padEnd(18)}${fmt(a.anno, 2)}/anno  riuscita ${(a.riuscita * 100).toFixed(0).padStart(3)}%`).join("\n"));
  }
  console.log(righe.join("\n"));
  if (opz.json) writeFileSync(opz.json, JSON.stringify(riepilogo, null, 1));
});
