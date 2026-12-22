/**
 * Flusso della partita: nuova partita, caricamento, salvataggi, avanzamento del tempo, e il
 * passaggio dei comandi alla schermata in cima alla pila. Dopo ogni comando `sincronizza` apre la
 * finestra di scelta quando la simulazione la chiede e la schermata di fine a partita finita.
 */
import {
  ALLIANCE_CHOICES, APPEAL_CHOICES, CONFIDENCE_CHOICES, PROTEST_CHOICES, ORBIT_CHOICES, COUNTER_INTEL_CHOICES, REACTIONS, Simulation, initialBudget, linkWorld, reactionOdds, significant, tileOwners, worldFromPack,
  type Report, type ScenarioPack,
} from "@melchior/core";
import { classicRules, generationRules, sceneggiature } from "@melchior/data";
import { RAMP, textLength } from "@melchior/ui";
import type { Cmd } from "./input.js";
import { M, loadMap } from "./mappa.js";
import { aiActionName, nomeAlleanza, reportText } from "./notizie.js";
import { plurale } from "./i18n.js";
import { carica as caricaRitratti } from "./ritratti.js";
import { R, apri, base, chiudi, cima, pila, type Schermata } from "./pila.js";
import {
  ErroreGioco, compatibile, fotografa, giornoSalvato, leggiSalvataggio, schedaDi, scriviSalvataggio, type ErroreCaricamento, type SavedGame, type Scheda,
} from "./salvataggi.js";
import {
  DRIFT_LEVELS, S, audio, completaSetup, computeNames, nomeBreve, np, num, pct, setLingua, setPaese, sortCountries, ui, type Setup,
} from "./stato.js";
import { fill } from "./testo.js";
import { Dialogo, Fine, Guida, Aiuto } from "./schermate.js";
import { Posta, Rapporto } from "./finestre.js";
import { Caricamento, Partita, Titolo } from "./partita.js";
import { elencoPosti, leggiPosto, scriviPosto } from "./archivio.js";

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
  const ok = scriviSalvataggio(fotografa(sim, S.setupPartita ?? S.setup, pack));
  S.saveFailed = !ok;
  if (ok) savedDay = sim.day;
  if (!ok || avviso) {
    S.notice = ok ? S.testi.salvato : S.testi.salvataggioFallito;
    R.annuncia(S.notice);
  }
  if (avviso) ui(ok ? "salvataggio" : "rifiuto");
  return ok;
}

/** La partita in corso: quella in memoria o, se non c'è, quella salvata nel browser. */
export function partitaAttuale(): SavedGame | null {
  const { sim, pack } = S;
  if (sim && pack) return fotografa(sim, S.setupPartita ?? S.setup, pack);
  try {
    return leggiSalvataggio();
  } catch {
    return null;
  }
}

/** Mostra un errore nella barra in basso, senza cambiare schermata. */
export function avvisaErrore(e: unknown): void {
  if (!(e instanceof ErroreGioco)) console.error(e);
  S.notice = messaggioErrore(e instanceof ErroreGioco ? e.tipo : "interno");
  R.annuncia(S.notice);
  ui("rifiuto");
  R.ridisegna();
}

/**
 * Prima di prendere il posto della partita in corso (nuova partita, partita conservata): se non è
 * fra quelle conservate, si propone di conservarla nel primo posto libero.
 */
export async function lasciandoLaPartita(poi: () => void): Promise<void> {
  const g = partitaAttuale();
  if (!g || g.snapshot.gameOver) return poi();
  let posti: (Scheda | undefined)[] = [];
  try {
    posti = await elencoPosti();
  } catch {
    // senza archivio resta la scelta fra proseguire e annullare
  }
  const firma = schedaDi(g, 0).firma;
  if (posti.some((s) => s?.firma === firma)) return poi();
  const libero = posti.findIndex((s) => !s);
  const conserva = libero >= 0;
  ui("apri");
  apri(new Dialogo({
    titolo: () => S.testi.nuovaTitolo,
    righe: () => [
      { t: fill(S.testi.nuovaTesto, { data: S.f.dataBreve.format(new Date(g.snapshot.day * 86_400_000)) }) },
      ...(conserva ? [] : [{ t: S.testi.nuovaSenzaPosto, tenue: true }]),
    ],
    scelte: () => {
      const [si = "", no = "", annulla = ""] = S.testi.scelteNuova;
      return conserva ? [fill(si, { n: String(libero + 1) }), no, annulla] : [no, annulla];
    },
    scelta: conserva ? 0 : 1,
    conferma: (k) => {
      const scelta = conserva ? k : k + 1;
      if (scelta === 0) void scriviPosto(libero, g).then(poi, avvisaErrore);
      else if (scelta === 1) poi();
      else ui("chiudi");
    },
    annulla: () => ui("chiudi"),
  }));
  R.ridisegna();
}

// ---- caricamento ----
function messaggioErrore(tipo: ErroreCaricamento, anno?: number): string {
  return fill(S.testi.errori[tipo], { anno: String(anno ?? S.setup.year) });
}

/** Carica il pacchetto di un anno: nomi nella lingua scelta e collegamento della carta. */
async function preparePack(year: number, paese: string): Promise<ScenarioPack> {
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
    await caricaRitratti(paese);
  } catch {
    throw new ErroreGioco("rete");
  }
  M.owners = M.carta ? tileOwners(M.carta.tiles, p.countries.map((c) => c.code), p.lineage ?? [], year) : [];
  return p;
}

/** Codici dei paesi per cui carta e nomi sono già pronti. */
let codiciPronti = "";
/** ◇ Quando un paese nasce, si divide o cambia nome, la carta e i nomi seguono il mondo della partita. */
function allineaPaesi(): void {
  const { sim, pack } = S;
  if (!sim || !pack) return;
  const codici = sim.world.countries.map((c) => c.key);
  const firma = codici.join();
  if (firma === codiciPronti) return;
  codiciPronti = firma;
  if (M.carta) M.owners = tileOwners(M.carta.tiles, codici, pack.lineage ?? [], pack.year);
  computeNames(pack);
  sortCountries();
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
  setPaese(S.sim?.nation ?? "US");
  annaliVisti = S.sim?.annals.length ?? 0;
  codiciPronti = "";
  allineaPaesi();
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
export async function newGame(setup: Setup): Promise<void> {
  const s0 = completaSetup(setup);
  base(new Caricamento());
  R.ridisegna();
  try {
    const pack = await preparePack(s0.year, s0.paese);
    const world = worldFromPack(pack, classicRules, generationRules, s0.seed, { drift: DRIFT_LEVELS[s0.drift] ?? 0, protect: [s0.paese] });
    const player = world.countries.findIndex((c) => c.key === s0.paese);
    const ind = pack.countries[player]?.indicators ?? {};
    const budget = player >= 0 ? initialBudget(world.countries[player]!, ind["budget_revenues_usd"]?.value, ind["budget_expenditures_usd"]?.value) : undefined;
    S.pack = pack;
    S.sim = new Simulation({
      world, rules: classicRules, seed: s0.seed, start: new Date(Date.UTC(s0.year, 0, 1)), player, interactive: true,
      counterIntel: true, mailbag: true, appeals: true, alliances: true, elections: s0.elections, disasters: s0.disasters,
      difficulty: s0.difficulty, history: s0.storia, script: s0.storia ? sceneggiature[s0.year] ?? null : null,
      agenda: s0.agenda, classicWarTick: s0.classicWarTick, ...(budget ? { budget } : {}),
    });
    S.setup = { ...s0 };
    S.setupPartita = { ...s0 };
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
  await apriPartita(g);
}

/** Apre una partita conservata, che diventa quella in corso. */
export async function caricaPosto(k: number): Promise<void> {
  let g: SavedGame;
  try {
    g = await leggiPosto(k);
  } catch (e) {
    avvisaErrore(e);
    return;
  }
  if (await apriPartita(g)) salva(false);
}

async function apriPartita(g: SavedGame): Promise<boolean> {
  let aperta = false;
  base(new Caricamento());
  R.ridisegna();
  try {
    const pack = await preparePack(g.setup.year, g.setup.paese ?? "US");
    if (!compatibile(g, pack)) throw new ErroreGioco("incompatibile");
    let sim: Simulation;
    try {
      sim = Simulation.load(g.snapshot, classicRules);
    } catch {
      throw new ErroreGioco("illeggibile");
    }
    // ◇ anche le partite salvate prima del controspionaggio lo ricevono: l'interfaccia lo sa gestire
    sim.counterIntel = sim.interactive && classicRules.player.counterIntel.enabled;
    // ◇ lo stesso per la posta diplomatica, la richiesta d'aiuto e la difficoltà (crisi generate)
    sim.mailbagOn = sim.interactive && classicRules.player.mailbag.enabled;
    sim.appealsOn = sim.interactive;
    sim.alliancesOn = sim.interactive;
    // ◇ una partita nata prima della fase 2 riceve memoria, alleanze dell'anno e petrolio
    if (!sim.world.memory) linkWorld(sim.world, classicRules, generationRules, pack.year, true);
    const setup = completaSetup(g.setup);
    sim.difficulty ??= setup.difficulty;
    // ◇ e una nata prima della fase 3 la storia con condizioni, da oggi in poi
    if (setup.storia && !sim.history) sim.startHistory();
    S.pack = pack;
    S.sim = sim;
    S.setup = setup;
    S.setupPartita = { ...setup };
    dopoIlCaricamento();
    aperta = true;
  } catch (e) {
    fallito(e, g.setup.year);
  }
  R.ridisegna();
  return aperta;
}

const GUIDA_KEY = "melchior-guida";
/** La guida si apre da sola una volta per ogni paese: cambiano le regole del gioco che spiega. */
function guidaVista(): boolean {
  const chiave = S.paese === "US" ? GUIDA_KEY : `${GUIDA_KEY}-${S.paese}`;
  try {
    if (localStorage.getItem(chiave)) return true;
    localStorage.setItem(chiave, "1");
  } catch {
    // senza archivio la guida si mostra a ogni nuova partita
  }
  return false;
}

// ---- tempo ----
/** Dopo un passo del tempo: ordine per PIL, nomi del nuovo anno, salvataggio a ogni mese. */
function dopoIlTempo(month: number, year: number): void {
  const sim = S.sim!;
  allineaPaesi();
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

/** Le notizie arrivate dopo `ultima` (le più vecchie possono essere state scartate dal nucleo). */
function notizieDopo(reports: readonly Report[], ultima: Report | undefined): Report[] {
  if (!ultima) return reports.slice();
  const k = reports.lastIndexOf(ultima);
  return k >= 0 ? reports.slice(k + 1) : [];
}

/**
 * Fino alla fine del mese; ci si ferma prima, dopo almeno un giorno, al primo giorno con una
 * notizia di crisi (`significant` del nucleo), e lo si dice nella barra in basso.
 */
export function avanzaMese(): void {
  const sim = S.sim;
  if (!sim || sim.gameOver || sim.pending) return;
  const month = sim.date.getUTCMonth(), year = sim.date.getUTCFullYear();
  while (!sim.gameOver && !sim.pending && sim.date.getUTCMonth() === month) {
    const ultima = sim.reports.at(-1);
    sim.advanceDay();
    allineaPaesi();
    const crisi = notizieDopo(sim.reports, ultima).find((r) => significant(r, sim.player));
    if (crisi && !sim.gameOver && !sim.pending && sim.date.getUTCMonth() === month) {
      S.notice = fill(S.testi.meseFermato, { notizia: reportText(crisi) });
      break;
    }
  }
  dopoIlTempo(month, year);
}

/** Soglie della forza di un lato che fanno da svolta nella sala della guerra. */
const SOGLIE_FORZA = [75, 50, 25];
/** Al più un anno di gioco per ogni "avanza fino alla svolta". */
const GIORNI_SVOLTA = 365;

/**
 * Sala della guerra: avanza un giorno alla volta (con i salvataggi di `avanzaGiorno`) finché la
 * guerra `id` finisce, la forza di un lato scende sotto 75/50/25%, entra un nuovo paese, arriva
 * una notizia di crisi, una scelta o il rapporto di fine anno; al più un anno. Il motivo va nella
 * barra in basso.
 */
export function avanzaFinoAllaSvolta(id: number): void {
  const sim = S.sim;
  if (!sim || sim.gameOver) return;
  const t = S.testi;
  const sv = t.svolta;
  if (sim.pending) {
    S.notice = sv.ferma;
    ui("rifiuto");
    return;
  }
  const guerra = () => sim.world.wars.find((w) => w.id === id);
  const w0 = guerra();
  if (!w0) return;
  const sotto = (forza: number) => SOGLIE_FORZA.filter((x) => forza < x).length;
  const livelli = w0.sides.map((x) => sotto(x.strength));
  const paesi = new Set(w0.sides.flatMap((x) => x.countries));
  const annali = sim.annals.length;
  const giorno0 = sim.day;
  let messaggio = "";
  const dopo = (testo: string, p: Record<string, string> = {}) =>
    fill(plurale(testo, sim.day - giorno0), { n: num(sim.day - giorno0), ...p });
  ui("ordine");
  for (let d = 0; d < GIORNI_SVOLTA; d++) {
    if (sim.gameOver || sim.pending) break;
    const ultima = sim.reports.at(-1);
    avanzaGiorno();
    const w = guerra();
    if (!w) {
      messaggio = dopo(sv.finita);
      break;
    }
    const lato = w.sides.findIndex((x, k) => sotto(x.strength) > livelli[k]!);
    if (lato >= 0) {
      const soglia = SOGLIE_FORZA[sotto(w.sides[lato]!.strength) - 1] ?? 25;
      messaggio = dopo(sv.forza, { lato: t.latiGuerra[lato] ?? "", s: String(soglia) });
      break;
    }
    // i rinforzi della difesa collettiva sono annunciati una volta sola, alla chiamata
    const nuovo = notizieDopo(sim.reports, ultima).find((r) => r.key === "warJoined" && r.country === w.theater && !paesi.has(r.actor ?? -1))?.actor;
    if (nuovo !== undefined) {
      messaggio = dopo(sv.entrata, { paese: nomeBreve(nuovo) });
      break;
    }
    const crisi = notizieDopo(sim.reports, ultima).find((r) => significant(r, sim.player));
    if (crisi) {
      messaggio = dopo(sv.crisi, { notizia: reportText(crisi) });
      break;
    }
    if (sim.pending) {
      messaggio = dopo(sv.scelta);
      break;
    }
    if (sim.annals.length > annali) {
      messaggio = dopo(sv.anno);
      break;
    }
  }
  if (!messaggio && !sim.gameOver && !sim.pending) messaggio = dopo(sv.limite);
  if (messaggio) {
    S.notice = messaggio;
    R.annuncia(messaggio);
  }
}

// ---- finestre chieste dalla simulazione ----
let scelta: Schermata | null = null;
/** Rapporti di fine anno già mostrati (gli annali della partita in corso). */
let annaliVisti = 0;

/** Variazione con il segno, in %: "+3%", "-5%". */
const segnato = (v: number): string => `${v > 0 ? "+" : ""}${num(v)}%`;

/**
 * Le reazioni possibili, ciascuna con la probabilità di fermare l'aggressione (o "veto"), il LER
 * che si perde se fallisce e il rischio di una risposta atomica (`reactionOdds` del nucleo).
 */
function scelteReazione(): string[] {
  const sim = S.sim!;
  const t = S.testi;
  const odds = sim.pendingOdds() ?? [];
  const larga = Math.max(...t.reazioni.map(textLength));
  // ◇ chi non ha testate non può minacciare di usarle: l'ultima voce non c'è
  const voci = sim.world.countries[sim.player]!.warheads > 0 ? t.reazioni : t.reazioni.slice(0, REACTIONS.indexOf("nuclearThreat"));
  return voci.map((label, k) => {
    const o = odds[k];
    if (!o || o.reaction === "none") return label;
    const parti = [`${label}${" ".repeat(Math.max(0, larga - textLength(label)))} ${(o.vetoed ? t.vetoBreve : `${Math.round(o.chance)}%`).padStart(4)}`];
    const ler = Math.round((o.lerFailure - 1) * 100);
    if (ler) parti.push(`LER ${segnato(ler)}`);
    if (o.nuclearRisk > 0) parti.push(fill(t.rischioAtomico, { p: o.nuclearRisk < 1 ? "<1%" : `${Math.round(o.nuclearRisk)}%` }));
    return parti.join("  ");
  });
}

/** Che cosa succede se la reazione scelta riesce (o perché non può riuscire). */
function esitoReazione(k: number): string {
  const sim = S.sim!;
  const t = S.testi;
  const o = sim.pendingOdds()?.[k];
  if (!o || o.reaction === "none") {
    const costo = sim.pending?.kind === "reaction" ? sim.ignoredCost(sim.pending.target) : 0;
    return costo ? fill(t.reazioneIndifferenza, { v: S.f.dec.format(costo) }) : t.reazioneNessuna;
  }
  if (o.vetoed) return fill(t.reazioneVeto, { ler: segnato(Math.round((o.lerFailure - 1) * 100)) });
  // la pace mondiale cala di `peaceSuccess` (negativo: sale)
  const pace = Math.abs(o.peaceSuccess) >= 0.05
    ? fill(t.reazionePace, { v: `${o.peaceSuccess > 0 ? "-" : "+"}${S.f.dec.format(Math.abs(o.peaceSuccess))}` }) : "";
  const pop = o.popularitySuccess ? fill(t.reazionePopolarita, { v: S.f.dec.format(o.popularitySuccess) }) : "";
  return fill(t.reazioneSeRiesce, { ler: segnato(Math.round((o.lerSuccess - 1) * 100)), pop, pace });
}

/** ◇ Quanto costa in popolarità una reazione che non basta e, per le minacce, quanto sono credibili. */
function credibilita(k: number): { t: string; tenue: true }[] {
  const o = S.sim!.pendingOdds()?.[k];
  if (!o || !o.popularityFailure) return [];
  const minaccia = o.reaction === "militaryThreat" || o.reaction === "nuclearThreat";
  return [{ t: fill(minaccia ? S.testi.credibilita : S.testi.reazioneNonBasta, { c: `${Math.round(o.credibility * 100)}%`, v: S.f.dec.format(o.popularityFailure) }), tenue: true }];
}

/** Effetto atteso di una proposta accettata, per il nostro paese. */
export const effettoProposta = (code: number): string => (S.testi.effettiProposta as Record<string, string>)[String(code)] ?? "";

interface TestiEvento { titolo?: string; testo?: string; scelte?: Record<string, string> }
/** ◇ Un evento storico: che cosa succede, le scelte con il loro costo in capitale politico. */
function dialogoStoria(): Schermata {
  const sim = S.sim!;
  const e = sim.pendingHistory()!;
  const testi = () => (S.testi.storia as Record<string, TestiEvento>)[e.id] ?? {};
  const costo = (k: number) => (classicRules.capital.enabled ? e.choices[k]?.cost ?? 0 : 0);
  const d: Dialogo = new Dialogo({
    titolo: () => testi().titolo ?? S.testi.titoloStoria,
    righe: () => {
      const manca = costo(d.scelta) > sim.capital;
      return [
        { t: testi().testo ?? "", evidenza: true },
        { t: fill(S.testi.storiaCapitale, { v: num(Math.floor(sim.capital)) }), tenue: true },
        ...(manca ? [{ t: fill(S.testi.storiaPoco, { c: num(costo(d.scelta)) }), colore: RAMP.red + 13 }] : []),
      ];
    },
    scelte: () => e.choices.map((c, k) => {
      const scelta = testi().scelte?.[c.id] ?? c.id;
      return costo(k) ? fill(S.testi.storiaCosto, { scelta, c: num(costo(k)) }) : scelta;
    }),
    aiuto: () => S.testi.aiutoScelta,
    // la voce già selezionata è quella gratuita: un Invio distratto non guida una coalizione
    scelta: Math.max(0, e.choices.findIndex((c) => !c.cost)),
    conferma: (k) => {
      // senza capitale l'evento resta in attesa: `sincronizza` riapre la finestra
      if (!sim.decideHistory(k)) {
        S.notice = fill(S.testi.storiaPoco, { c: num(costo(k)) });
        ui("rifiuto");
        return;
      }
      ui("ordine");
      allineaPaesi();
      sortCountries();
    },
  });
  return d;
}

/** Finestra che ferma il tempo: reazione, proposta, resa, controspionaggio, richiesta d'aiuto, chiamata di un alleato, posta. */
function dialogoScelta(): Schermata {
  const sim = S.sim!;
  const p = sim.pending!;
  if (p.kind === "mailbag") return new Posta(p.items);
  if (p.kind === "history") return dialogoStoria();
  const t = S.testi;
  const d: Dialogo = new Dialogo({
    titolo: () => (p.kind === "reaction" ? t.titoloReazione : p.kind === "surrender" ? t.titoloResa
      : p.kind === "counterIntel" ? t.titoloControspionaggio
      : p.kind === "appeal" ? S.testi.titoloAppello
      : p.kind === "alliance" ? (p.coalition ? S.testi.titoloCoalizione : S.testi.titoloAlleanza)
      : p.kind === "confidence" ? S.testi.titoloFiducia
      : p.kind === "protest" ? S.testi.titoloProtesta
      : p.kind === "orbit" ? S.testi.titoloVicino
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
          { t: t.legendaReazione, tenue: true },
          { t: esitoReazione(d.scelta) },
          ...credibilita(d.scelta),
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
      if (p.kind === "appeal") {
        return [
          { t: fill(t.testoAppello, { ...np("paese", p.target), ...np("attore", p.actor) }), evidenza: true },
          { t: fill(t.spiegaAppello, { p: String(classicRules.crises.tripwire) }), tenue: true },
        ];
      }
      if (p.kind === "alliance") {
        const posta = sim.allianceStakes(p)!;
        const punti = posta[ALLIANCE_CHOICES[d.scelta] ?? "honor"];
        if (p.coalition) {
          return [
            { t: fill(t.testoCoalizione, { ...np("paese", p.target), ...np("attore", p.actor) }), evidenza: true },
            { t: fill(t.testoCoalizione2, { alleanza: nomeAlleanza(p.alliance) }) },
            { t: fill(t.spiegaCoalizione[d.scelta] ?? "", { ...np("paese", p.target), n: num(posta.troops), v: `${punti > 0 ? "+" : ""}${S.f.dec.format(punti)}` }), tenue: true },
          ];
        }
        const costi = { n: num(posta.troops), v: S.f.dec.format(Math.abs(punti)), ler: num(Math.round((1 - posta.refuseLer) * 100)) };
        return [
          { t: fill(t.testoAlleanza, { ...np("paese", p.target), ...np("attore", p.actor) }), evidenza: true },
          { t: fill(t.testoAlleanza2, { alleanza: nomeAlleanza(p.alliance) }) },
          { t: fill(t.spiegaAlleanza[d.scelta] ?? "", { ...np("attore", p.actor), ...costi }), tenue: true },
        ];
      }
      if (p.kind === "confidence") {
        const c = sim.card.confidence!;
        const manca = d.scelta === 0 && c.cost > sim.capital;
        return [
          { t: fill(t.testoFiducia, { v: num(sim.trust) }), evidenza: true },
          { t: fill(t.spiegaFiducia[d.scelta] ?? "", { c: num(c.cost), n: num(d.scelta ? c.days : Math.floor(sim.capital)) }), tenue: true },
          ...(manca ? [{ t: fill(t.storiaPoco, { c: num(c.cost) }), colore: RAMP.red + 13 }] : []),
        ];
      }
      if (p.kind === "protest") {
        const c = sim.card.protests!;
        const a = c[PROTEST_CHOICES[d.scelta] ?? "talk"];
        const segno = (x: number) => `${x > 0 ? "+" : ""}${num(x)}`;
        const manca = d.scelta === 0 && c.talk.cost > sim.capital;
        return [
          { t: t.testoProtesta, evidenza: true },
          { t: fill(t.spiegaProtesta[d.scelta] ?? "", { c: num(c.talk.cost), n: num(Math.floor(sim.capital)), v: segno(a.popularity), ler: segno(100 * a.ler) }), tenue: true },
          ...(manca ? [{ t: fill(t.storiaPoco, { c: num(c.talk.cost) }), colore: RAMP.red + 13 }] : []),
        ];
      }
      if (p.kind === "orbit") {
        const o = sim.card.orbit!;
        const manca = d.scelta === 0 && o.gift.cost > sim.capital;
        return [
          { t: fill(t.testoVicino, np("attore", p.actor)), evidenza: true },
          { t: fill(t.spiegaVicino[d.scelta] ?? "", { c: num(o.gift.cost), n: num(Math.floor(sim.capital)), v: num(o.release.popularity), ler: num(100 * o.release.ler), p: num(o.press.hold) }), tenue: true },
          ...(manca ? [{ t: fill(t.storiaPoco, { c: num(o.gift.cost) }), colore: RAMP.red + 13 }] : []),
        ];
      }
      return [
        { t: fill(t.testoProposta, { ...np("attore", p.actor), azione: aiActionName(p.code) }), evidenza: true },
        { t: fill(t.seAccetti, { effetto: effettoProposta(p.code) }) },
      ];
    },
    scelte: () => (p.kind === "reaction" ? scelteReazione() : p.kind === "surrender" ? S.testi.scelteResa
      : p.kind === "counterIntel" ? sceltaControspionaggio(p.actor)
      : p.kind === "appeal" ? S.testi.scelteAppello
      : p.kind === "alliance" ? (p.coalition ? S.testi.scelteCoalizione : S.testi.scelteAlleanza)
      : p.kind === "confidence" ? S.testi.scelteFiducia
      : p.kind === "protest" ? S.testi.scelteProtesta
      : p.kind === "orbit" ? S.testi.scelteVicino : S.testi.scelteProposta),
    aiuto: () => S.testi.aiutoScelta,
    // seguire un alleato in guerra non è mai la voce già scelta
    ...(p.kind === "alliance" && p.coalition ? { scelta: 2 } : {}),
    conferma: (k) => {
      ui("ordine");
      if (p.kind === "reaction") sim.react(REACTIONS[k]!);
      else if (p.kind === "surrender") sim.decideSurrender((["demand", "troops", "surrender"] as const)[k] ?? "troops");
      else if (p.kind === "counterIntel") {
        const out = sim.decideCounterIntel(COUNTER_INTEL_CHOICES[k] ?? "none");
        if (out && out.threshold !== null && !out.foiled) S.notice = S.testi.controspionaggioFallito;
      } else if (p.kind === "appeal") {
        const out = sim.decideAppeal(APPEAL_CHOICES[k] ?? "none");
        if (typeof out === "string") {
          S.notice = S.testi.rifiuti[out];
          ui("rifiuto");
        }
      }
      else if (p.kind === "confidence") {
        // senza capitale la crisi resta aperta: `sincronizza` riapre la finestra
        if (!sim.decideConfidence(CONFIDENCE_CHOICES[k] ?? "trust")) {
          S.notice = fill(S.testi.storiaPoco, { c: num(sim.card.confidence?.cost ?? 0) });
          ui("rifiuto");
        }
      }
      else if (p.kind === "protest") {
        if (!sim.decideProtest(PROTEST_CHOICES[k] ?? "wait")) {
          S.notice = fill(S.testi.storiaPoco, { c: num(sim.card.protests?.talk.cost ?? 0) });
          ui("rifiuto");
        }
      }
      else if (p.kind === "orbit") {
        if (!sim.decideOrbit(ORBIT_CHOICES[k] ?? "release")) {
          S.notice = fill(S.testi.storiaPoco, { c: num(sim.card.orbit?.gift.cost ?? 0) });
          ui("rifiuto");
        }
      }
      else if (p.kind === "alliance") sim.decideAlliance(ALLIANCE_CHOICES[k] ?? "honor");
      else sim.decide(k === 0);
      allineaPaesi();
      sortCountries();
    },
  });
  return d;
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
  allineaPaesi();
  if (scelta && (!sim.pending || !pila.includes(scelta))) {
    chiudi(scelta);
    scelta = null;
  }
  if (sim.gameOver) {
    if (!pila.some((s) => s instanceof Fine)) {
      base(partita);
      apri(new Fine());
    }
    annaliVisti = sim.annals.length;
    return;
  }
  // un anno si è chiuso: il rapporto, sotto un'eventuale scelta che ferma il tempo
  if (sim.annals.length > annaliVisti) {
    const rapporto = sim.annals.at(-1)!;
    annaliVisti = sim.annals.length;
    apri(new Rapporto(rapporto));
    ui("apri");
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
  if (S.setupPartita) S.setup = { ...S.setupPartita };
  base(new Titolo());
}

/** Riprende la partita in memoria. */
export function riprendi(): void {
  setPaese(S.sim?.nation ?? "US");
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
    else if (!(top instanceof Dialogo) && !(top instanceof Posta)) apri(new Aiuto());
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

/** ◇ Indire le elezioni (`Simulation.callSnap`): se si può, si conferma; altrimenti si dice perché no. */
export function chiediElezioni(): void {
  const sim = S.sim;
  const c = sim?.card.snap;
  if (!sim || !c) return;
  const no = sim.snapRefusal();
  if (no) {
    S.notice = fill(S.testi.rifiutiVoto[no], { c: num(c.cost) });
    ui("rifiuto");
    return;
  }
  ui("apri");
  const d: Dialogo = new Dialogo({
    titolo: () => S.testi.titoloVoto,
    righe: () => [
      { t: fill(S.testi.testoVoto, { n: num(c.days), v: num(sim.budget?.popularity ?? 0) }), evidenza: true },
      {
        t: fill(S.testi.spiegaVoto[d.scelta] ?? "", {
          c: num(c.cost), n: num(d.scelta ? sim.daysToElection ?? 0 : Math.floor(sim.capital)), giu: num(c.swing), su: num(Math.floor(c.swing / 2)),
        }), tenue: true,
      },
    ],
    scelte: () => S.testi.scelteVoto,
    aiuto: () => S.testi.aiutoScelta,
    scelta: 1,
    conferma: (k) => {
      if (k !== 0) return ui("chiudi");
      sim.callSnap();
      ui("ordine");
    },
    annulla: () => ui("chiudi"),
  });
  apri(d);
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
