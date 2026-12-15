/**
 * Flusso della partita: nuova partita, caricamento, salvataggi, avanzamento del tempo, e il
 * passaggio dei comandi alla schermata in cima alla pila. Dopo ogni comando `sincronizza` apre la
 * finestra di scelta quando la simulazione la chiede e la schermata di fine a partita finita.
 */
import { COUNTER_INTEL_CHOICES, REACTIONS, Simulation, initialBudget, tileOwners, worldFromPack, type ScenarioPack } from "@melchior/core";
import { classicRules, generationRules } from "@melchior/data";
import type { Cmd } from "./input.js";
import { M, loadMap } from "./mappa.js";
import { aiActionName } from "./notizie.js";
import { carica as caricaRitratti } from "./ritratti.js";
import { R, apri, base, chiudi, cima, pila } from "./pila.js";
import {
  ErroreGioco, compatibile, giornoSalvato, leggiSalvataggio, scriviSalvataggio, type ErroreCaricamento,
} from "./salvataggi.js";
import { DRIFT_LEVELS, S, audio, computeNames, np, num, pct, setLingua, sortCountries, ui, type Setup } from "./stato.js";
import { fill } from "./testo.js";
import { Dialogo, Fine, Guida, Aiuto } from "./schermate.js";
import { Caricamento, Partita, Titolo } from "./partita.js";

export const partita = new Partita();

// ---- salvataggio ----
/** Data della partita salvata (in cache: rileggere il salvataggio costa mezzo megabyte). */
let savedDay: number | null | undefined;
export function savedGameDay(): number | null {
  if (savedDay === undefined) savedDay = giornoSalvato();
  return savedDay;
}

/** Salva; con `avviso` il risultato va nella barra in basso. Un fallimento resta segnalato in alto. */
export function salva(avviso: boolean): boolean {
  const { sim, pack } = S;
  if (!sim || !pack) return false;
  const ok = scriviSalvataggio(sim, S.setup, pack);
  S.saveFailed = !ok;
  if (ok) savedDay = sim.day;
  if (!ok || avviso) {
    S.notice = ok ? S.testi.salvato : S.testi.salvataggioFallito;
    R.annuncia(S.notice);
  }
  if (avviso) ui(ok ? "salvataggio" : "rifiuto");
  return ok;
}

// ---- caricamento ----
function messaggioErrore(tipo: ErroreCaricamento, anno?: number): string {
  return fill(S.testi.errori[tipo], { anno: String(anno ?? S.setup.year) });
}

/** Carica il pacchetto di un anno: nomi nella lingua scelta e collegamento della carta. */
async function preparePack(year: number): Promise<ScenarioPack> {
  let res: Response;
  try {
    res = await fetch(`${import.meta.env.BASE_URL}scenarios/${year}.json`);
  } catch {
    throw new ErroreGioco("rete");
  }
  if (res.status === 404) throw new ErroreGioco("scenario");
  if (!res.ok) throw new ErroreGioco("rete", String(res.status));
  // un server che non trova il file può rispondere con la pagina del sito
  if ((res.headers.get("content-type") ?? "").includes("text/html")) throw new ErroreGioco("scenario");
  let p: ScenarioPack;
  try {
    p = (await res.json()) as ScenarioPack;
  } catch {
    throw new ErroreGioco("scenario");
  }
  computeNames(p);
  try {
    if (!M.carta) await loadMap();
    await caricaRitratti();
  } catch {
    throw new ErroreGioco("rete");
  }
  M.owners = M.carta ? tileOwners(M.carta.tiles, p.countries.map((c) => c.code), p.lineage ?? [], year) : [];
  return p;
}

/** Dopo un errore si torna alla schermata iniziale, con il motivo nella barra in basso. */
function fallito(e: unknown, anno?: number): void {
  const tipo = e instanceof ErroreGioco ? e.tipo : "interno";
  if (!(e instanceof ErroreGioco)) console.error(e);
  S.pack = null;
  S.sim = null;
  base(new Titolo());
  S.notice = messaggioErrore(tipo, anno);
  R.annuncia(S.notice);
  ui("rifiuto");
}

function dopoIlCaricamento(): void {
  if (S.pack) computeNames(S.pack);
  sortCountries();
  S.selected = Math.max(0, S.order.indexOf(S.sim?.player ?? -1));
  S.saveFailed = false;
  M.zoom = 0;
  base(partita);
  ui("avvio");
  sincronizza();
}

/** Nuova partita: mondo generato dal Factbook dell'anno, con seme e deriva. */
export async function newGame(s0: Setup): Promise<void> {
  base(new Caricamento());
  R.ridisegna();
  try {
    const pack = await preparePack(s0.year);
    const world = worldFromPack(pack, classicRules, generationRules, s0.seed, { drift: DRIFT_LEVELS[s0.drift] ?? 0, protect: ["US"] });
    const player = world.countries.findIndex((c) => c.key === "US");
    const ind = pack.countries[player]?.indicators ?? {};
    const budget = player >= 0 ? initialBudget(world.countries[player]!, ind["budget_revenues_usd"]?.value, ind["budget_expenditures_usd"]?.value) : undefined;
    S.pack = pack;
    S.sim = new Simulation({
      world, rules: classicRules, seed: s0.seed, start: new Date(Date.UTC(s0.year, 0, 1)), player, interactive: true,
      counterIntel: true, elections: s0.elections, disasters: s0.disasters ?? true, ...(budget ? { budget } : {}),
    });
    S.setup = { ...s0 };
    dopoIlCaricamento();
    salva(false);
    if (!guidaVista()) apri(new Guida(true));
  } catch (e) {
    fallito(e, s0.year);
  }
  R.ridisegna();
}

export async function loadSaved(): Promise<void> {
  let g;
  try {
    g = leggiSalvataggio();
  } catch (e) {
    fallito(e);
    R.ridisegna();
    return;
  }
  if (!g) {
    S.notice = S.testi.errori.nessuno;
    ui("rifiuto");
    R.ridisegna();
    return;
  }
  base(new Caricamento());
  R.ridisegna();
  try {
    const pack = await preparePack(g.setup.year);
    if (!compatibile(g, pack)) throw new ErroreGioco("incompatibile");
    let sim: Simulation;
    try {
      sim = Simulation.load(g.snapshot, classicRules);
    } catch {
      throw new ErroreGioco("illeggibile");
    }
    // ◇ anche le partite salvate prima del controspionaggio lo ricevono: l'interfaccia lo sa gestire
    sim.counterIntel = sim.interactive && classicRules.player.counterIntel.enabled;
    S.pack = pack;
    S.sim = sim;
    S.setup = g.setup;
    dopoIlCaricamento();
  } catch (e) {
    fallito(e, g.setup.year);
  }
  R.ridisegna();
}

const GUIDA_KEY = "melchior-guida";
function guidaVista(): boolean {
  try {
    if (localStorage.getItem(GUIDA_KEY)) return true;
    localStorage.setItem(GUIDA_KEY, "1");
  } catch {
    // senza archivio la guida si mostra a ogni nuova partita
  }
  return false;
}

// ---- tempo ----
/** Dopo un passo del tempo: ordine per PIL, nomi del nuovo anno, salvataggio a ogni mese. */
function dopoIlTempo(month: number, year: number): void {
  const sim = S.sim!;
  sortCountries();
  if (sim.date.getUTCFullYear() !== year && S.pack) computeNames(S.pack);
  if (sim.date.getUTCMonth() !== month) salva(false);      // il mondo persiste: salvataggio a ogni mese
}

export function avanzaGiorno(): void {
  const sim = S.sim;
  if (!sim || sim.gameOver || sim.pending) return;
  const month = sim.date.getUTCMonth(), year = sim.date.getUTCFullYear();
  sim.advanceDay();
  dopoIlTempo(month, year);
}

export function avanzaMese(): void {
  const sim = S.sim;
  if (!sim || sim.gameOver || sim.pending) return;
  const month = sim.date.getUTCMonth(), year = sim.date.getUTCFullYear();
  while (!sim.gameOver && !sim.pending && sim.date.getUTCMonth() === month) sim.advanceDay();
  dopoIlTempo(month, year);
}

// ---- finestre chieste dalla simulazione ----
let scelta: Dialogo | null = null;

/** Finestra che ferma il tempo: reazione a un'aggressione, proposta rivolta a noi o resa. */
function dialogoScelta(): Dialogo {
  const sim = S.sim!;
  const p = sim.pending!;
  const t = S.testi;
  return new Dialogo({
    titolo: () => (p.kind === "reaction" ? t.titoloReazione : p.kind === "surrender" ? t.titoloResa
      : p.kind === "counterIntel" ? t.titoloControspionaggio
      : fill(S.testi.titoloProposta, { ...np("attore", p.actor) })),
    righe: () => {
      const t = S.testi;
      if (p.kind === "reaction") {
        const us = sim.world.countries[sim.player]!;
        const them = sim.world.countries[p.actor]!;
        return [
          { t: fill(t.testoReazione, { ...np("attore", p.actor), azione: aiActionName(p.code) }), evidenza: true },
          { t: fill(t.bersaglio, { ...np("paese", p.target) }) },
          { t: fill(t.lerConfronto, { ...np("paese", sim.player), valore: pct(us.ler) }), tenue: true },
          { t: fill(t.lerConfronto, { ...np("paese", p.actor), valore: pct(them.ler) }), tenue: true },
        ];
      }
      if (p.kind === "counterIntel") {
        return [
          { t: fill(t.testoControspionaggio, { ...np("attore", p.actor), azione: aiActionName(p.code) }), evidenza: true },
          { t: fill(t.giorniControspionaggio, { n: num(Math.max(0, p.due - sim.day)) }), tenue: true },
        ];
      }
      if (p.kind === "surrender") {
        const war = sim.world.wars.find((x) => x.id === p.war);
        return [
          { t: fill(t.testoResa, { ...np("attore", p.actor) }), evidenza: true },
          ...(war ? [{ t: fill(t.testoResa2, { truppe: num(Math.round(war.sides[1].troops)), morti: num(Math.round(war.sides[1].totalDead)) }) }] : []),
        ];
      }
      return [{ t: fill(t.testoProposta, { ...np("attore", p.actor), azione: aiActionName(p.code) }), evidenza: true }];
    },
    scelte: () => (p.kind === "reaction" ? S.testi.reazioni : p.kind === "surrender" ? S.testi.scelteResa
      : p.kind === "counterIntel" ? sceltaControspionaggio(p.actor) : S.testi.scelteProposta),
    aiuto: () => S.testi.aiutoScelta,
    conferma: (k) => {
      ui("ordine");
      if (p.kind === "reaction") sim.react(REACTIONS[k]!);
      else if (p.kind === "surrender") sim.decideSurrender((["demand", "troops", "surrender"] as const)[k] ?? "troops");
      else if (p.kind === "counterIntel") {
        const out = sim.decideCounterIntel(COUNTER_INTEL_CHOICES[k] ?? "none");
        if (out && out.threshold !== null && !out.foiled) S.notice = S.testi.controspionaggioFallito;
      }
      else sim.decide(k === 0);
      sortCountries();
    },
  });
}

/**
 * Le tre risposte all'avviso CIA, con la probabilità di sventare l'operazione calcolata come nel
 * nucleo (`Simulation.decideCounterIntel`, regole ◇ `rules.player.counterIntel`).
 */
function sceltaControspionaggio(actor: number): string[] {
  const sim = S.sim!;
  const ci = classicRules.player.counterIntel;
  const P = sim.world.countries[sim.player]!;
  const A = sim.world.countries[actor]!;
  const sicurezza = Math.round(Math.min(100, ci.securityBase + ci.securityPerLer * P.ler));
  const denuncia = Math.round(Math.min(90, Math.max(5, ci.exposeBase + ci.exposePerInfluence * (P.influence - A.influence))));
  const [nulla, stretta, pubblica] = S.testi.scelteControspionaggio;
  return [
    nulla ?? "",
    fill(stretta ?? "", { p: String(sicurezza), costo: String(ci.securityCost) }),
    fill(pubblica ?? "", { p: String(denuncia) }),
  ];
}

/** Allinea la pila allo stato della simulazione. */
export function sincronizza(): void {
  const sim = S.sim;
  if (!sim || !pila.includes(partita)) return;
  if (scelta && (!sim.pending || !pila.includes(scelta))) {
    chiudi(scelta);
    scelta = null;
  }
  if (sim.gameOver) {
    if (!pila.some((s) => s instanceof Fine)) {
      base(partita);
      apri(new Fine());
    }
    return;
  }
  if (sim.pending && !scelta) {
    // le finestre aperte dal giocatore restano sotto: la scelta le copre finché non è fatta
    scelta = dialogoScelta();
    apri(scelta);
  }
}

/** Torna alla schermata iniziale; la partita resta in memoria e si riprende da lì. */
export function tornaAlTitolo(): void {
  scelta = null;
  base(new Titolo());
}

/** Riprende la partita in memoria. */
export function riprendi(): void {
  base(partita);
  sincronizza();
}

// ---- comandi ----
/** Comandi validi ovunque; restituisce true se il comando è stato gestito. */
function globale(c: Cmd): boolean {
  if (c === "musica") {
    audio.toggleMusic();
    ui("clic");
    S.notice = fill(S.testi.musicaOnOff, { v: audio.musicOn ? S.testi.si : S.testi.no });
    return true;
  }
  if (c === "suoni") {
    audio.toggleSound();
    ui("clic");
    S.notice = fill(S.testi.suoniOnOff, { v: audio.soundOn ? S.testi.si : S.testi.no });
    return true;
  }
  if (c === "lingua") {
    setLingua(S.lingua === "it" ? "en" : "it");
    ui("clic");
    S.notice = S.testi.lingua;
    return true;
  }
  if (c === "aiuto") {
    const top = cima();
    if (top instanceof Aiuto) chiudi(top);
    else if (!(top instanceof Dialogo)) apri(new Aiuto());
    ui(top instanceof Aiuto ? "chiudi" : "apri");
    return true;
  }
  return false;
}

/** Suono predefinito di un comando; le schermate lo precisano (apri, chiudi, regola, ordine, rifiuto). */
function suonoDi(c: Cmd): void {
  if (c === "su" || c === "giu" || c === "sinistra" || c === "destra" || c === "pagSu" || c === "pagGiu") ui("cursore");
  else if (c === "indietro") ui("chiudi");
  else if (c === "vista" || c === "giorno" || c === "colori" || c === "rilievo" || c === "zoom") ui("clic");
}

/** Esegue un comando sulla schermata in cima, poi allinea e ridisegna. */
export function comando(c: Cmd): void {
  S.notice = "";
  suonoDi(c);
  if (!globale(c)) cima()?.cmd(c);
  sincronizza();
  R.ridisegna();
}

/** Un tocco: l'area cliccabile sotto il punto, o il gestore libero della schermata. */
export function dopoIlTocco(): void {
  sincronizza();
  R.ridisegna();
}

/** Ricarica la partita salvata, dopo una conferma se ce n'è una in corso. */
export function chiediRicarica(): void {
  const day = savedGameDay();
  if (day === null) {
    S.notice = S.testi.errori.nessuno;
    ui("rifiuto");
    return;
  }
  if (!S.sim) {
    void loadSaved();
    return;
  }
  ui("apri");
  apri(new Dialogo({
    titolo: () => S.testi.ricaricaTitolo,
    righe: () => [{ t: fill(S.testi.ricaricaTesto, { data: S.f.dataBreve.format(new Date(day * 86_400_000)) }) }],
    scelte: () => S.testi.scelteRicarica,
    scelta: 1,
    conferma: (k) => {
      if (k === 0) {
        ui("salvataggio");
        void loadSaved();
      }
    },
    annulla: () => undefined,
  }));
}
