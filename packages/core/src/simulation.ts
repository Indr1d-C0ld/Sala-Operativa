import { Rng } from "./rng.js";
import type { Difficulty, Rules } from "./rules.js";
import type { War, WarAim, WorldState } from "./types.js";
import { ACTIONS, actionRefusal, performAction, type ActionOutcome, type ActionRefusal } from "./systems/actions.js";
import { planAiTurn } from "./systems/ai.js";
import { joinAttack, cede, cededShare, chooseAim, endWar, mobilize, peaceThreshold, reinforce, sampleFront, spareTroops, startWar, warOf, warTick } from "./systems/war.js";
import { addTruce, armResistance, liberate, monthlyOccupations, occupationOf } from "./systems/occupation.js";
import { applyEffect, holds, indexOf, pickOutcome, planHistory, type Effect, reservedTo, type HistoryEvent, type HistoryHost, type HistoryState } from "./systems/history.js";
import { homeTroops, defaultContingent, deployTroops, growDeployments, hasForwardTroops } from "./systems/troops.js";
import { allied, relationLevel } from "./systems/relation.js";
import { DISASTER_TYPES, strikeDisaster } from "./systems/disasters.js";
import { deterrent, donorReactions, globalEffects, hasNukes, nuclearStrike, regionalFallout, warEscalation } from "./systems/nuclear.js";
import { actionPopularity, applyBudget, evaluateBudget, indexProposal, initialBudget, monthlyBudget, type BudgetProjection, type PlayerBudget, type Rates, type Spending } from "./systems/budget.js";
import { affinity } from "./systems/actions.js";
import { holdElection, lastVote, MAX_TERMS, nationOf, nextVote, unpopularityCheck, voteAnchor, type Nation, type ProtestAnswer } from "./systems/term.js";
import { ignoredCost, DECISION_CODES, REACTION_CODES, REACTIONS, reactionOdds, resolveReaction, stakeOf, threatRisk, type Reaction, type ReactionOdds, type ReactionOutcome, type ThreatContext } from "./systems/reaction.js";
import { capitalCost, defenseRatio, monthlyCapital, repeatChance, repeatPopularity, type RecentAction } from "./systems/capital.js";
import { addAid, distributeAid } from "./systems/aid.js";
import { covertPopularity, retaliation } from "./systems/retaliation.js";
import { computeAnxieties } from "./systems/anxiety.js";
import { computeBelligerence } from "./systems/belligerence.js";
import { computeBudgets } from "./systems/budgets.js";
import { computeWorldCoalition } from "./systems/coalition.js";
import { computeGrowth, computeMilitary, computeQualityOfLife, computeWorldMaxima } from "./systems/economy.js";
import { computeOrientation } from "./systems/orientation.js";
import { computeRegions } from "./systems/regions.js";
import { leadershipRecovery, planSocialEvents, resolveSocialEvent } from "./systems/social.js";
import { distributeSpies } from "./systems/spies.js";
import { computeTeamLeaders, teamLeader } from "./systems/teams.js";
import { alignTeams, alliancesOf, callAllies, leaveAlliance, reviewAlliances, sendAllies } from "./systems/alliances.js";
import { liftEmbargo, linkLoss, monthlyLinks, setEmbargo, UN } from "./systems/links.js";
import { actionMemory, fadeMemory, forgetRegime, opinion, shiftOpinion } from "./systems/memory.js";
import { computeTrade } from "./systems/trade.js";
import { computeOutcry } from "./systems/unrest.js";
import { computeInfluence, computeWorldShares, rankIdeologies } from "./systems/world.js";
import { newsLevel } from "./systems/news.js";
import { resolveScript, type Script } from "./systems/scripts.js";
import { crisisEvents, pickCrisisPair, shiftPeace, TENSION_KEYS } from "./systems/crises.js";
import { closeYear, emptyTally, openYear, summarize, type PopularityCause, type YearOpen, type YearReport, type YearTally } from "./systems/annals.js";
import { closeTerm, evaluate, startAgenda, type AgendaContext, type AgendaState, type ObjectiveResult } from "./systems/agenda.js";

const DAY_MS = 86_400_000;
/** `amount` di un'invasione IA già ritentata dopo lo schieramento delle truppe. */
const RETRY = -1;
/** Operazioni coperte del giocatore che la stampa può scoprire. */
const COVERT = new Set([12, 14, 15, 16]);
/** Notizie conservate in memoria e nei salvataggi. */
const MAX_REPORTS = 5000;

/** Copia profonda di dati semplici (lo stato non contiene funzioni né date). */
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/**
 * Evento in coda: evento sociale, azione di un paese IA, avviso CIA di un'operazione in
 * preparazione, effetto sulla popolarità del giocatore (una sua operazione scoperta).
 */
export type GameEvent =
  | { day: number; hour: number; kind: "social"; country: number; stage: number }
  | { day: number; hour: number; kind: "action"; actor: number; target: number; code: number; amount?: number; /** ◇ Risposta atomica: parte davvero, non diventa un'allerta. */ strike?: true }
  | { day: number; hour: number; kind: "nuclear"; phase: 0 | 1 | 2; actor: number; target: number }
  | { day: number; hour: number; kind: "cia"; actor: number; target: number; code: number }
  | { day: number; hour: number; kind: "popularity"; value: number }
  /** ◇ Notizia di una sceneggiatura o di una crisi generata: truppe al confine o manovre militari. */
  | { day: number; hour: number; kind: "news"; key: "troopsApproaching" | "militaryExercises"; actor: number; target: number }
  /** ◇ Il paese `target`, minacciato da `actor`, chiede aiuto al giocatore (`rules.crises.appealMinRelation`). */
  | { day: number; hour: number; kind: "appeal"; actor: number; target: number };

/**
 * Notizia prodotta dalla simulazione. Il nucleo non contiene testi: l'interfaccia traduce
 * `key` con i suoi cataloghi (in italiano) usando `params`.
 */
export interface Report {
  day: number;
  key:
    | "endOfMonth" | "endOfYear"
    | "socialSuppressed" | "socialHappened" | "regimeChange"
    | "playerKilled" | "playerOusted" | "playerConquered"
    | "actionSucceeded" | "actionFailed"
    | "aiActionSucceeded" | "aiActionFailed" | "ciaWarning" | "militaryExercises" | "covertExposed"
    | "reactionPrevented" | "reactionFailed" | "sanctionsVetoed" | "proposalAccepted" | "proposalRefused"
    | "warStarted" | "warWon" | "warRepelled" | "peaceNegotiated"
    | "nuclearStrike" | "nuclearFallout" | "nuclearWinter" | "nuclearAlert"
    | "electionWon" | "electionLost" | "termsCompleted"
    | "troopsApproaching" | "troopsDeployed" | "troopsIncreased" | "deployRefused" | "warJoined" | "troopsSurrendered"
    | "mobilization" | "surrenderDemandRefused" | "disaster" | "agendaComplete" | "popularityDanger" | "alliesLeft"
    | "coalitionAnswer" | "confidenceWon" | "earlyVote" | "snapVote" | "campaign"
    | "protestAnswer" | "rivalStep" | "orbitAnswer"
    | "allianceInvoked" | "allianceAnswer" | "allianceLeft" | "allianceEnded" | "oilShock" | "oilCalm" | "refugees"
    | "ceasefire" | "warTerritory" | "warRegime" | "liberated" | "withdrawalRefused" | "reinforcements" | "ceasefireRefused" | "history";
  /** ◇ Evento storico e suo esito (`rules.history`). */
  event?: string;
  branch?: string;
  /** ◇ Alleanza di cui parla la notizia (id delle regole di generazione). */
  alliance?: string;
  /** Indice in REACTIONS della reazione del giocatore. */
  reaction?: number;
  /** Paese che agisce, per le azioni IA (country è il bersaglio). */
  actor?: number;
  country?: number;
  stage?: number;
  /** Codice dell'azione, per actionSucceeded/actionFailed (country è il bersaglio). */
  action?: number;
  /**
   * Esito particolare, per le notizie che riguardano il giocatore: "crisis" su un golpe o un
   * assassinio riuscito contro di lui che non chiude la partita (◇ `rules.player.coupCrisis`;
   * `value` = punti di popolarità persi); "foiled" su un'operazione sventata dal controspionaggio.
   */
  outcome?: "crisis" | "foiled";
  /** Valori numerici della notizia (disastri: vittime, danni in $, magnitudo). */
  value?: number;
  value2?: number;
  value3?: number;
}

export type GameOver = null | "playerKilled" | "playerOusted" | "electionLost" | "termsCompleted" | "playerConquered" | "agendaComplete";

/** Scelta che ferma il tempo finché il giocatore non risponde. */
export type PendingChoice =
  | { kind: "reaction"; actor: number; target: number; code: number; amount?: number }
  | { kind: "decision"; actor: number; code: number }
  /** La difesa degli Stati Uniti cede: chiedere la resa, rinforzare o arrendersi (decide il giocatore). */
  | { kind: "surrender"; war: number; actor: number }
  /**
   * ◇ Avviso CIA: `actor` prepara contro il giocatore l'operazione `code` (14 sabotaggio, 15
   * colpo di stato, 16 assassinio), prevista per il giorno `due`. Si risponde con
   * `decideCounterIntel`. Compare solo con l'opzione `counterIntel` della simulazione.
   */
  | { kind: "counterIntel"; actor: number; code: number; due: number }
  /**
   * ◇ Posta diplomatica (`rules.player.mailbag`): le proposte minori del mese, tutte insieme.
   * Si risponde con `decideMailbag`. Compare solo con l'opzione `mailbag` della simulazione.
   */
  | { kind: "mailbag"; items: MailItem[] }
  /**
   * ◇ Richiesta d'aiuto di `target`, minacciato da `actor` (generatore di crisi). Si risponde con
   * `decideAppeal`. Compare solo con l'opzione `appeals` della simulazione.
   */
  | { kind: "appeal"; actor: number; target: number }
  /**
   * ◇ Difesa collettiva: `actor` ha invaso `target`, che il giocatore deve difendere secondo
   * `alliance`. Si risponde con `decideAlliance`. Compare solo con l'opzione `alliances`.
   */
  | { kind: "alliance"; actor: number; target: number; alliance: string; /** ◇ Chi guida l'alleanza attacca, e chiede di seguirlo. */ coalition?: boolean }
  /** ◇ Il parlamento vuole togliere la fiducia al governo (`Nation.confidence`): `decideConfidence`. */
  | { kind: "confidence" }
  /** ◇ La piazza protesta e il governo deve rispondere (`Nation.protests`): `decideProtest`. */
  | { kind: "protest" }
  /** ◇ Un vicino vuole andare per la sua strada (`Nation.orbit`): `decideOrbit`. */
  | { kind: "orbit"; actor: number }
  /** ◇ Un evento storico che il giocatore può cambiare: si risponde con `decideHistory`. */
  | { kind: "history"; event: string };

/** ◇ Obiettivi che il giocatore può dare a un'invasione (`act(21, bersaglio, k + 1)`; 0: conquista). */
export const WAR_AIMS = ["territory", "regime", "conquest"] as const satisfies readonly WarAim[];

/** ◇ Risposte alla chiamata di un alleato: truppe al fronte, solo sanzioni, nessun aiuto. */
export const ALLIANCE_CHOICES = ["honor", "support", "refuse"] as const;
/** ◇ Risposte a una crisi di governo: chiedere la fiducia, o andare subito al voto. */
export const CONFIDENCE_CHOICES = ["trust", "early"] as const;
export type ConfidenceChoice = (typeof CONFIDENCE_CHOICES)[number];
/** ◇ Risposte a una protesta di piazza: trattare, aspettare, usare la forza. */
export const PROTEST_CHOICES = ["talk", "wait", "force"] as const;
export type ProtestChoice = (typeof PROTEST_CHOICES)[number];
/** ◇ Risposte a un vicino che guarda altrove: aiutarlo, lasciarlo andare, fare pressione. */
export const ORBIT_CHOICES = ["gift", "release", "press"] as const;
export type OrbitChoice = (typeof ORBIT_CHOICES)[number];
/** ◇ Perché non si possono indire le elezioni: non tocca al governo, già fissate, troppo presto, ormai vicine, poco capitale. */
export type SnapRefusal = "never" | "called" | "tooSoon" | "tooLate" | "noCapital";
export type AllianceChoice = (typeof ALLIANCE_CHOICES)[number];

/**
 * ◇ Un fatto fra il giocatore e un altro paese che chi l'ha subito (`to`) ricorda di chi l'ha
 * compiuto (`from`): un'azione (`code`), uno scandalo o un evento della memoria.
 */
export interface Deed { from: number; to: number; day: number; delta: number; cause: "action" | "scandal" | keyof Rules["memory"]["events"]; code?: number }
/** Quanti fatti si conservano, e da quanti punti d'opinione in su. */
const MAX_DEEDS = 300;
const DEED_MIN = 5;

/** ◇ Risposte alla richiesta d'aiuto: nessun impegno, condanna dell'aggressore, truppe nel paese minacciato. */
export const APPEAL_CHOICES = ["none", "condemn", "troops"] as const;
export type AppealChoice = (typeof APPEAL_CHOICES)[number];

/** Una proposta minore nella posta diplomatica. */
export interface MailItem { actor: number; code: number; day: number }

/** Scelte quando cede la difesa degli Stati Uniti: chiedere la resa, rinforzare, arrendersi. */
export type SurrenderChoice = "demand" | "troops" | "surrender";

/** ◇ Risposte all'avviso CIA: nulla, stretta sulla sicurezza interna, denuncia pubblica. */
export const COUNTER_INTEL_CHOICES = ["none", "security", "expose"] as const;
export type CounterIntelChoice = (typeof COUNTER_INTEL_CHOICES)[number];

/** Esito del controspionaggio: soglia e tiro (null per "none"), operazione sventata. */
export interface CounterIntelOutcome {
  choice: CounterIntelChoice;
  foiled: boolean;
  threshold: number | null;
  roll: number | null;
}

/**
 * Passi del giorno corrente ancora da eseguire dopo una scelta del giocatore. `election` e
 * `disaster` mancano nei salvataggi più vecchi, dove quei passi venivano già fatti.
 */
interface DayRest { aiTurn: boolean; month: boolean; year: boolean; election?: boolean; disaster?: boolean }

export interface SimulationOptions {
  world: WorldState;
  rules: Rules;
  seed: number;
  /** Data di partenza (UTC). */
  start: Date;
  /** Indice del paese del giocatore, -1 se nessuno (simulazione pura). */
  player: number;
  /**
   * Partita con un giocatore che risponde: le azioni IA possono prenderlo di mira e, prima di
   * un'aggressione, il tempo si ferma finché non sceglie una reazione. Senza, nessuna attesa.
   */
  interactive?: boolean;
  /** Bilancio iniziale del giocatore (se manca, ricavato dal suo paese). */
  budget?: PlayerBudget;
  /** Elezioni ogni quattro anni (nell'originale si potevano disattivare). Predefinito: sì. */
  elections?: boolean;
  /** Disastri naturali e incidenti (disattivabili come nell'originale). Predefinito: sì. */
  disasters?: boolean;
  /**
   * L'interfaccia sa rispondere alla scelta di controspionaggio (`PendingChoice` "counterIntel"):
   * solo allora l'avviso CIA di un'operazione contro il giocatore ferma il tempo. Predefinito: no.
   */
  counterIntel?: boolean;
  /**
   * ◇ L'interfaccia sa rispondere alla posta diplomatica (`PendingChoice` "mailbag"): le proposte
   * minori si raccolgono e arrivano a fine mese. Predefinito: no (ogni proposta ferma il tempo).
   */
  mailbag?: boolean;
  /**
   * ◇ L'interfaccia sa rispondere alla richiesta d'aiuto (`PendingChoice` "appeal") dei paesi
   * minacciati nelle crisi generate. Predefinito: no.
   */
  appeals?: boolean;
  /** ◇ L'interfaccia sa rispondere alla chiamata di un alleato (`PendingChoice` "alliance"). Predefinito: no. */
  alliances?: boolean;
  /**
   * ◇ Livello di difficoltà: pace iniziale (applicata qui, al mondo appena generato) e ritmo del
   * generatore di crisi (`rules.crises`, `rules.difficulty`). Senza, niente crisi generate.
   */
  difficulty?: Difficulty;
  /** ◇ Sceneggiatura storica da applicare all'avvio (guerre in corso ed eventi in coda). */
  script?: Script | null;
  /** ◇ Storia con condizioni (`rules.history`): gli eventi storici dopo l'inizio della partita. */
  history?: boolean;
  /** ◇ Agenda presidenziale: obiettivi per mandato, punteggio e vittoria (`rules.agenda`). */
  agenda?: boolean;
  /** ◇ Tick di guerra settimanale, come nell'originale fuori dalla Sala della guerra. Predefinito: giornaliero. */
  classicWarTick?: boolean;
}

/** Stato completo serializzabile: salvataggi e replay. */
export interface SimulationSnapshot {
  world: WorldState;
  day: number;
  rng: number;
  player: number;
  queue: GameEvent[];
  reports: Report[];
  gameOver: GameOver;
  interactive?: boolean;
  pending?: PendingChoice | null;
  rest?: DayRest | null;
  budget?: PlayerBudget | null;
  elections?: boolean;
  terms?: number;
  disasters?: boolean;
  counterIntel?: boolean;
  lastPopularity?: number;
  mailbagOn?: boolean;
  appealsOn?: boolean;
  alliancesOn?: boolean;
  deeds?: Deed[];
  mail?: MailItem[];
  difficulty?: Difficulty | null;
  rally?: { wars: number; crises: number };
  lastCrisisDay?: number;
  annals?: YearReport[];
  yearOpen?: YearOpen;
  tally?: YearTally;
  agenda?: AgendaState | null;
  warTickDays?: number;
  warsLost?: number;
  capital?: number;
  recent?: RecentAction[];
  threats?: Threat[];
  strikes?: Strike[];
  history?: Record<string, HistoryState> | null;
  /** Il paese guidato e l'ultimo voto vero prima della partita. */
  nation?: string;
  voteAnchor?: number | null;
  earlyVote?: number | null;
  snapVote?: boolean;
  lastConfidence?: number | null;
  lastProtest?: number | null;
  rivalStage?: number;
  lastRivalOffer?: number | null;
  lastOrbit?: number | null;
  orbitGone?: string[];
}

/** ◇ Una minaccia del giocatore, e un attacco nucleare che lo riguarda, con il giorno. */
interface Threat { reaction: "militaryThreat" | "nuclearThreat"; actor: number; day: number }
interface Strike { actor: number; target: number; day: number }
/** Per quanti giorni un attacco nucleare subito giustifica una risposta. */
const STRIKE_MEMORY = 60;

/**
 * Il ciclo di gioco. Il tempo avanza a giorni; ogni giorno si eseguono gli eventi in coda già
 * scaduti, a cavallo di un mese il ciclo di fine mese, a cavallo di un anno quello di fine anno
 * (i 15 passi dell'originale, nello stesso ordine).
 */
export class Simulation {
  readonly world: WorldState;
  readonly rules: Rules;
  readonly rng: Rng;
  /** ◇ Punti di popolarità ancora dovuti a guerre ed eventi storici (rules.rally). */
  rally = { wars: 0, crises: 0 };
  readonly player: number;
  /**
   * ◇ Codice del paese guidato (`rules.nations`), "" senza giocatore. Resta quello dell'inizio anche
   * se il paese cambia nome, e decide calendario del voto, giudizio ed eventi storici.
   */
  nation: string;
  /** ◇ L'ultimo voto vero prima dell'inizio, da cui si conta la cadenza (null: calendario americano). */
  voteAnchor: number | null;
  /** ◇ Giorno delle elezioni anticipate, se il governo è caduto in parlamento, e dell'ultima crisi. */
  earlyVote: number | null = null;
  /** ◇ Il voto anticipato l'ha indetto il governo (`Nation.snap`). */
  snapVote = false;
  lastConfidence: number | null = null;
  /** ◇ Giorno dell'ultima protesta a cui il governo ha risposto (`Nation.protests`). */
  lastProtest: number | null = null;
  /** ◇ Quanto stringe l'avversario (`Nation.rival`): 0 niente, 1 limiti al commercio, 2 anche gli alleati; e la sua ultima proposta. */
  rivalStage = 0;
  private lastRivalOffer: number | null = null;
  /** ◇ Giorno dell'ultima risposta a un vicino, e quelli che se ne sono andati (`Nation.orbit`). */
  lastOrbit: number | null = null;
  orbitGone: string[] = [];
  /** Giorni dall'1/1/1970 (UTC). */
  day: number;
  queue: GameEvent[] = [];
  reports: Report[] = [];
  gameOver: GameOver = null;
  readonly interactive: boolean;
  /** Scelta in attesa del giocatore: finché c'è, il tempo non avanza. */
  pending: PendingChoice | null = null;
  private rest: DayRest | null = null;
  /** Bilancio e popolarità del giocatore (null senza giocatore). */
  budget: PlayerBudget | null = null;
  /** Elezioni attive, e mandati vinti finora (il primo è quello in corso). */
  elections = true;
  terms = 1;
  disasters = true;
  /** L'avviso CIA contro il giocatore apre la scelta di controspionaggio (vedi le opzioni). */
  counterIntel = false;
  /** Popolarità al controllo di ieri: il calo sotto il 15% fa scattare quello dell'impopolarità. */
  private lastPopularity = 100;
  /** ◇ La posta diplomatica è attiva (l'interfaccia la sa mostrare), e le proposte del mese. */
  mailbagOn = false;
  mail: MailItem[] = [];
  /** ◇ Le richieste d'aiuto dei paesi minacciati arrivano al giocatore. */
  appealsOn = false;
  /** ◇ Le chiamate degli alleati arrivano al giocatore, e i fatti che gli altri ricordano di lui. */
  alliancesOn = false;
  deeds: Deed[] = [];
  /** ◇ Livello di difficoltà: null senza generatore di crisi. */
  difficulty: Difficulty | null = null;
  /** Giorno dell'ultima notizia di crisi (per il generatore di crisi). */
  lastCrisisDay: number;
  /** ◇ Rapporti degli anni chiusi, e l'anno in corso. */
  annals: YearReport[] = [];
  private yearOpen: YearOpen;
  private tally: YearTally = emptyTally();
  /** ◇ Agenda presidenziale, o null. */
  agenda: AgendaState | null = null;
  /** Ogni quanti giorni si combatte (◇ 7 con il tick classico). */
  warTickDays: number;
  /** Guerre perse dal giocatore. */
  warsLost = 0;
  /** ◇ Capitale politico del giocatore, e le sue azioni recenti (`rules.capital`). */
  capital: number;
  recent: RecentAction[] = [];
  /** ◇ Minacce recenti del giocatore e attacchi nucleari in cui è coinvolto. */
  private threats: Threat[] = [];
  private strikes: Strike[] = [];
  /** ◇ Eventi storici in programma e avvenuti, o null se la storia scritta è spenta. */
  history: Record<string, HistoryState> | null = null;

  constructor(o: SimulationOptions) {
    this.world = o.world;
    this.rules = o.rules;
    this.rng = new Rng(o.seed);
    this.player = o.player;
    this.interactive = (o.interactive ?? false) && o.player >= 0;
    this.day = Math.floor(o.start.getTime() / DAY_MS);
    this.nation = o.player >= 0 ? o.world.countries[o.player]!.key : "";
    this.voteAnchor = voteAnchor(this.card.vote, this.day);
    if (o.player >= 0) this.budget = o.budget ?? initialBudget(o.world.countries[o.player]!);
    if (this.budget && this.rules.budget.stable && this.budget.index === undefined) indexProposal(this.budget, o.world.countries[o.player]!.gdpGrowth);
    this.capital = this.rules.capital.start;
    this.elections = (o.elections ?? true) && o.player >= 0;
    this.disasters = o.disasters ?? true;
    this.counterIntel = (o.counterIntel ?? false) && this.interactive && this.rules.player.counterIntel.enabled;
    this.lastPopularity = this.budget?.popularity ?? 100;
    this.mailbagOn = (o.mailbag ?? false) && this.interactive && this.rules.player.mailbag.enabled;
    this.appealsOn = (o.appeals ?? false) && this.interactive;
    this.alliancesOn = (o.alliances ?? false) && this.interactive;
    this.warTickDays = o.classicWarTick ? 7 : this.rules.war.tickEveryDays;
    this.lastCrisisDay = this.day;
    if (o.difficulty) {
      this.difficulty = o.difficulty;
      shiftPeace(this.world, this.rules.difficulty[o.difficulty].peaceShift);
    }
    if (o.script) this.applyScript(o.script);
    this.rivalStage = this.rivalNow();
    if (o.history) this.startHistory();
    this.yearOpen = openYear(this.world, this.rules, this.player, this.budget?.popularity ?? 0, this.day);
    if (o.agenda && this.budget) this.agenda = startAgenda(this.agendaContext(), this.rng);
  }

  /**
   * ◇ Applica una sceneggiatura storica: le guerre in corso si aprono subito (con la notizia), gli
   * eventi vanno in coda. Restituisce il numero di eventi messi in coda.
   */
  applyScript(script: Script): number {
    // quello che il copione farebbe fare al nostro paese lo decide il giocatore
    const { events, wars } = resolveScript(this.world, this.rules, script, this.day, this.interactive ? this.player : -1);
    for (const war of wars) this.report({ key: "warStarted", actor: war.sides[0].countries[0]!, country: war.theater });
    this.queue.push(...events);
    return events.length;
  }

  /** ◇ La scheda del paese guidato. */
  get card(): Nation {
    return nationOf(this.rules.nations, this.nation);
  }

  /** ◇ Le regole del bilancio con la crescita che si aspettano gli elettori del nostro paese. */
  private budgetRules(): Rules["budget"] {
    const e = this.card.expects;
    const year = this.date.getUTCFullYear();
    const expects = typeof e === "object" ? (e.filter(([from]) => from <= year).at(-1) ?? e[0])?.[1] : e;
    return expects === undefined ? this.rules.budget : { ...this.rules.budget, expectedGrowth: expects };
  }

  /** ◇ Prossimo voto (o congresso) del nostro paese, a partire da `day` compreso. */
  nextVote(day = this.day): number {
    if (this.earlyVote !== null && day <= this.earlyVote) return this.earlyVote;
    return nextVote(this.card.vote, this.voteAnchor, day);
  }

  /** ◇ L'ultimo voto prima di oggi; null con il calendario americano. */
  private lastVote(): number | null {
    return this.voteAnchor === null ? null : lastVote(this.card.vote, this.voteAnchor, this.day);
  }

  /** ◇ Il punteggio del giorno del voto, 0–100: la popolarità, e dove la scheda lo dice anche il LER. */
  get judgement(): number {
    const pop = this.budget?.popularity ?? 0;
    const j = this.card.judge;
    if (!j) return pop;
    const growth = Math.min(100, Math.max(0, 50 + 2500 * (this.realGrowth - this.budgetRules().expectedGrowth)));
    return j.popularity * pop + j.ler * 100 * this.world.countries[this.player]!.ler + (j.growth ?? 0) * growth;
  }

  /** ◇ La crescita che si sente in casa: quella del paese meno il danno di embarghi e petrolio. */
  get realGrowth(): number {
    const w = this.world;
    return w.countries[this.player]!.gdpGrowth - (w.embargoes ? linkLoss(w, this.rules, this.player, this.day) : 0);
  }

  /** ◇ Su che cosa si misura la fiducia nel governo: la popolarità, o il giudizio intero (`confidence.judged`). */
  get trust(): number {
    return this.card.confidence?.judged ? this.judgement : this.budget?.popularity ?? 0;
  }

  /** ◇ L'evento storico riguarda il paese guidato: sceglie lui, e ne prende onori e conti. */
  private concerns(e: HistoryEvent): boolean {
    return (e.decides ?? "US") === this.nation;
  }

  /** ◇ Mette in programma gli eventi storici da oggi in poi (anche in una partita già cominciata). */
  startHistory(): void {
    if (this.rules.history.enabled) this.history = planHistory(this.rules.history.events, this.rng, this.day, this.nation);
    // ◇ i rancori di quello che è successo prima della partita
    const year = this.date.getUTCFullYear();
    for (const g of this.interactive ? this.card.grudges ?? [] : []) {
      if (year < g.from || (g.to !== undefined && year > g.to)) continue;
      for (const [code, v] of Object.entries(g.opinions)) if (indexOf(this.world, code) >= 0) shiftOpinion(this.world, indexOf(this.world, code), this.player, v);
    }
  }

  /** ◇ L'evento storico su cui il giocatore deve decidere, o undefined. */
  pendingHistory(): HistoryEvent | undefined {
    const p = this.pending;
    return p?.kind === "history" ? this.rules.history.events.find((e) => e.id === p.event) : undefined;
  }

  /** ◇ Gli eventi di oggi le cui condizioni valgono; quelli in ritardo oltre la loro finestra si perdono. */
  private historyCheck(): void {
    if (!this.history) return;
    for (const e of this.rules.history.events) {
      const s = this.history[e.id];
      if (!s || s.branch !== undefined || s.day > this.day) continue;
      if (this.day > s.day + (e.window ?? 120)) { delete this.history[e.id]; continue; }
      if (!e.when.every((c) => holds(this.world, this.history!, c))) continue;
      const mine = this.interactive && e.choices.length > 1 && this.concerns(e);
      if (mine) { this.pending = { kind: "history", event: e.id }; return; }
      this.runHistory(e, e.auto);
      if (this.pending || this.gameOver) return;
    }
  }

  /** ◇ Risponde a un evento storico; false se il capitale politico non basta. */
  decideHistory(k: number): boolean {
    const e = this.pendingHistory();
    const choice = e?.choices[k];
    if (!e || !choice) return false;
    const cost = this.rules.capital.enabled ? choice.cost ?? 0 : 0;
    if (cost > this.capital) return false;
    this.capital -= cost;
    this.pending = null;
    this.runHistory(e, k);
    this.continueDay();
    return true;
  }

  /** ◇ L'evento storico che si sta svolgendo. */
  private running: string | null = null;
  /** ◇ Un evento scritto per il paese guidato continua quello in corso: sarà lui a chiedere che cosa fare. */
  private ownSequel(): boolean {
    return this.rules.history.events.some((e) => reservedTo(e) === this.nation && e.when.some((c) => "happened" in c && c.happened === this.running));
  }

  private runHistory(e: HistoryEvent, k: number): void {
    this.running = e.id;
    const branch = pickOutcome(this.world, this.history!, this.rng, e.choices[k]!);
    this.history![e.id] = { day: this.day, branch };
    const country = e.country !== undefined ? indexOf(this.world, e.country) : -1;
    this.report({ key: "history", event: e.id, branch, ...(country >= 0 ? { country } : {}) });
    const ours = this.concerns(e);
    const pil = () => this.world.countries[this.player]?.econPower ?? 0;
    const prima = pil();
    for (const x of e.effects[branch] ?? []) {
      if (!ours && ("popularity" in x || "capital" in x || "debt" in x)) continue;
      applyEffect(this.world, this.rules, x as Effect, this.day, this.historyHost);
    }
    if (this.card.absorb && prima > 0) this.absorb(1 + this.card.absorb * (pil() / prima - 1));
  }

  /** ◇ Le spese in vigore e quelle proposte seguono un salto del PIL (`Nation.absorb`). */
  private absorb(f: number): void {
    const b = this.budget;
    if (!b || f === 1) return;
    for (const s of [b.spending, b.proposed.spending]) for (const k of ["defense", "social", "aid", "research"] as const) s[k] *= f;
  }

  private historyHost: HistoryHost = {
    popularity: (d) => this.popularity(d, "crises", true),
    capital: (d) => { this.capital = Math.min(this.rules.capital.max, Math.max(0, this.capital + d)); },
    debt: (share) => { if (this.budget) this.budget.debt -= share * this.world.countries[this.player]!.econPower * 1e5; },
    war: (a, t, aim, spending, allies, front) => {
      if (this.world.countries[t]!.econPower <= 0 && !occupationOf(this.world, t)) return;
      const war = this.openWar(a, t, aim);
      // ◇ al nostro paese nessuno fa scegliere la guerra: lo chiede un evento suo, o chi guida l'alleanza
      const ask = this.interactive && a !== this.player && (allies ?? []).includes(this.player);
      for (const i of allies ?? []) if (!ask || i !== this.player) joinAttack(this.world, war, i, 0.25);
      if (front !== undefined && war.front !== undefined) war.front = front;
      spending?.forEach((f, k) => { war.sides[k as 0 | 1].spending *= f; });
      if (ask && !this.ownSequel()) this.callCoalition(a, t);
    },
    regime: (country) => {
      this.report({ key: "regimeChange", country });
      forgetRegime(this.world, this.rules, country);
    },
    truce: (a, t, keep) => {
      const war = this.world.wars.find((x) => x.theater === t && x.sides[0].countries[0] === a);
      if (!war) return;
      if (!keep && war.front !== undefined) war.front = 0;
      this.truce(war);
    },
    // via dalla coda attacchi chirurgici, invasioni, e gli avvisi che li annunciano
    calm: (i) => {
      this.queue = this.queue.filter((e) => !("actor" in e && e.actor === i
        && (e.kind === "news" || ((e.kind === "action" || e.kind === "cia") && (e.code === 20 || e.code === 21)))));
    },
    reinforce: (i, t, share) => {
      const war = this.world.wars.find((x) => x.theater === t);
      if (war) joinAttack(this.world, war, i, share);
    },
    schedule: (id, days) => { this.history![id] = { day: this.day + days }; },
  };

  /** Comincia una guerra, con la notizia e la chiamata degli alleati. */
  private openWar(actor: number, target: number, aim: WarAim): War {
    const running = this.world.wars.length;
    const war = startWar(this.world, this.rules, actor, target, this.day, aim);
    this.report({ key: "warStarted", actor, country: target });
    if (this.world.wars.length > running && war.aim !== "liberation") this.callToArms(war, actor);
    return war;
  }

  /** Lo stato della partita che serve all'agenda. */
  private agendaContext(): AgendaContext {
    return {
      world: this.world, rules: this.rules, player: this.player, day: this.day,
      popularity: this.budget?.popularity ?? 0, debt: this.budget?.debt ?? 0, warsLost: this.warsLost,
      nation: this.card, nextVote: (day) => this.nextVote(day),
    };
  }

  /** ◇ Come stanno andando gli obiettivi del mandato in corso (null senza agenda). */
  agendaProgress(): ObjectiveResult[] | null {
    return this.agenda && this.budget ? evaluate(this.agenda, this.agendaContext()) : null;
  }

  /** ◇ Il rapporto dell'anno in corso, fino a oggi. */
  currentYear(): YearReport {
    return closeYear(this.yearOpen, this.tally, this.world, this.rules, this.player, this.budget?.popularity ?? 0, this.day);
  }

  /** ◇ Consuntivo della partita: tutti gli anni chiusi più quello in corso. */
  summary(): YearReport | null {
    const cur = this.currentYear();
    return summarize(cur.to > cur.from ? [...this.annals, cur] : this.annals.length ? this.annals : [cur]);
  }

  /**
   * ◇ Chiude un mandato dell'agenda (il giorno delle elezioni) e, se l'agenda è finita, la
   * partita: vinta.
   */
  private agendaTerm(served = 1): void {
    if (!this.agenda || !this.budget) return;
    closeTerm(this.agenda, this.agendaContext(), this.rng, served);
  }

  private agendaDone(): void {
    if (!this.agenda || this.gameOver || this.day < this.agenda.end) return;
    // l'ultimo mandato si chiude anche se finisce prima delle elezioni
    if (this.agenda.baseline.day < this.day) this.agendaTerm();
    this.report({ key: "agendaComplete", country: this.player, value: this.agenda.score });
    this.gameOver = "agendaComplete";
  }

  /** Quello che i consiglieri sanno della partita (vedi systems/advisors.ts). */
  advisorContext(): import("./systems/advisors.js").AdvisorContext {
    return {
      world: this.world, rules: this.rules, player: this.player,
      popularity: this.budget?.popularity ?? null, daysToElection: this.daysToElection,
      rally: this.rally.wars + this.rally.crises,
      ...(this.budget && this.card.judge ? { judgement: this.judgement } : {}),
      ...(this.budget && this.card.judge?.growth ? { growth: this.realGrowth, expects: this.budgetRules().expectedGrowth } : {}),
      ...(this.rivalIndex() >= 0 ? { rival: { country: this.rivalIndex(), stage: this.rivalStage, trust: this.rivalTrust()! } } : {}),
      ...(this.weakestNeighbour() ? { orbit: { ...this.weakestNeighbour()!, gone: this.orbitGone.length } } : {}),
      news: this.reports.slice(-400).filter((r) => r.key !== "endOfMonth" && r.key !== "endOfYear"),
      deeds: this.deeds, day: this.day,
      pending: this.queue.flatMap((e) => (e.kind === "action" ? [{ actor: e.actor, target: e.target, code: e.code, day: e.day }] : [])),
    };
  }

  /** Giorni alle prossime elezioni, o null se disattivate. */
  get daysToElection(): number | null {
    return this.elections ? this.nextVote() - this.day : null;
  }

  /** Un disastro, con la probabilità giornaliera delle regole; i disastri vecchi di 60 giorni si scordano. */
  private disasterCheck(): void {
    this.world.disasters = this.world.disasters.filter((d) => this.day - d.day <= 60);
    if (!this.disasters || this.rng.next() >= this.rules.disasters.dailyChance) return;
    const d = strikeDisaster(this.world, this.rules, this.rng, this.player, this.day);
    if (!d) return;
    this.report({
      key: "disaster", country: d.country, stage: DISASTER_TYPES.indexOf(d.type), action: d.direction,
      value: d.casualties, value2: d.damage, ...(d.magnitude !== undefined ? { value3: d.magnitude } : {}),
      ...(d.culprit !== undefined ? { actor: d.culprit } : {}),
    });
  }

  /** Giorno di elezioni: rielezione o fine della partita. */
  private electionCheck(): void {
    if (!this.elections || !this.budget || this.nextVote() !== this.day) return;
    let served = 1;
    // ◇ dopo un voto anticipato la legislatura ricomincia da qui
    if (this.earlyVote === this.day) {
      if (this.snapVote) this.campaign();
      const due = nextVote(this.card.vote, this.voteAnchor, this.day);
      const from = Math.max(this.lastVote() ?? this.day, this.agenda?.baseline.day ?? 0);
      served = Math.min(1, (this.day - from) / Math.max(1, due - from));
      this.voteAnchor = this.day;
      this.earlyVote = null;
    }
    const score = this.judgement;
    // ◇ il giorno delle elezioni chiude il mandato dell'agenda, comunque vadano
    this.agendaTerm(served);
    if (!holdElection(this.rng, score)) {
      this.report({ key: "electionLost", country: this.player, stage: Math.round(score) });
      this.gameOver = "electionLost";
      return;
    }
    this.terms += 1;
    this.report({ key: "electionWon", country: this.player, stage: this.terms });
    if (this.terms > MAX_TERMS) {
      this.report({ key: "termsCompleted", country: this.player });
      this.gameOver = "termsCompleted";
    }
    if (this.agenda && this.day >= this.agenda.end && !this.gameOver) {
      this.report({ key: "agendaComplete", country: this.player, value: this.agenda.score });
      this.gameOver = "agendaComplete";
    }
  }

  /** ◇ Perché adesso non si possono indire le elezioni (`Nation.snap`), o null se si può. */
  snapRefusal(): SnapRefusal | null {
    const c = this.card.snap;
    if (!c || !this.interactive || !this.elections || !this.budget || this.gameOver) return "never";
    if (this.earlyVote !== null) return "called";
    if (this.day - (this.lastVote() ?? 0) < c.after) return "tooSoon";
    if (this.nextVote() - this.day <= c.days * 3) return "tooLate";
    return this.rules.capital.enabled && c.cost > this.capital ? "noCapital" : null;
  }

  /** ◇ Il governo indice le elezioni; false se non può. */
  callSnap(): boolean {
    const c = this.card.snap;
    if (!c || this.pending || this.snapRefusal()) return false;
    if (this.rules.capital.enabled) this.capital -= c.cost;
    this.earlyVote = this.day + c.days;
    this.snapVote = true;
    this.report({ key: "snapVote", country: this.player, value: c.days });
    return true;
  }

  /** ◇ La campagna di un voto indetto dal governo: quasi sempre si perde qualcosa, a volte si guadagna. */
  private campaign(): void {
    const s = this.card.snap?.swing ?? 0;
    const delta = this.rng.int(-s, Math.floor(s / 2));
    this.snapVote = false;
    this.popularity(delta, "crises", true);
    this.report({ key: "campaign", country: this.player, value: delta });
  }

  /** Proiezione del bilancio proposto (o di quello indicato), per la schermata del bilancio. */
  evaluateBudget(rates?: Rates, spending?: Spending): BudgetProjection | null {
    if (!this.budget) return null;
    return evaluateBudget(this.budget, this.world.countries[this.player]!, rates, spending, this.rules.budget);
  }

  /** Il giocatore propone il bilancio dell'anno prossimo: entra in vigore a fine anno. */
  proposeBudget(rates: Rates, spending: Spending): void {
    if (this.budget) this.budget.proposed = { rates: { ...rates }, spending: { ...spending } };
  }

  /** Sposta la popolarità; `rally`: ◇ i punti sono un'onda emotiva, che sfuma nei mesi. */
  private popularity(delta: number, cause: PopularityCause, rally = false): void {
    if (!this.budget) return;
    const before = this.budget.popularity;
    this.budget.popularity = Math.min(100, Math.max(0, before + delta));
    this.tally.causes[cause] += this.budget.popularity - before;
    if (rally) this.rally[cause === "wars" ? "wars" : "crises"] += this.budget.popularity - before;
  }

  /** ◇ Fine mese: gli elettori dimenticano una parte di vittorie, sconfitte ed eventi storici. */
  private fadeRally(): void {
    for (const cause of ["wars", "crises"] as const) {
      const d = this.rally[cause] * this.rules.rally.fade;
      this.rally[cause] -= d;
      this.popularity(-d, cause);
    }
  }

  get date(): Date {
    return new Date(this.day * DAY_MS);
  }

  private isPlayer = (i: number): boolean => i === this.player;

  /** Avanza di un giorno. */
  advanceDay(): void {
    if (this.gameOver || this.pending) return;
    const before = this.date;
    this.day += 1;
    const after = this.date;
    // elezioni e disastri stanno nel resto della giornata: se una guerra chiede una scelta al
    // giocatore, aspettano la sua risposta
    this.rest = {
      aiTurn: this.day % this.rules.ai.turnEveryDays === 0,
      month: after.getUTCMonth() !== before.getUTCMonth(),
      year: after.getUTCFullYear() !== before.getUTCFullYear(),
      election: true,
      disaster: true,
    };
    if (this.day % this.warTickDays === 0) this.warTicks();
    if (this.gameOver) return;
    this.continueDay();
  }

  /**
   * Un tick per ogni guerra in corso; le rese chiudono la guerra (annessione se perde chi
   * difende). Se cede la difesa del giocatore decide lui, ma le altre guerre continuano.
   */
  private warTicks(): void {
    // ◇ i rinforzi alleati partiti per una guerra già finita tornano indietro
    const w = this.world;
    w.deployments = w.deployments.filter((d) => !d.relief || w.wars.some((x) => x.theater === d.location));
    const F = this.rules.front;
    for (const war of [...this.world.wars]) {
      if (!this.world.wars.includes(war)) continue;          // chiusa da un'annessione in questo giro
      for (const j of reinforce(this.world, war, this.day)) this.report({ key: "warJoined", actor: j, country: war.theater });
      const loser = warTick(this.world, this.rules, this.rng, war);
      // ◇ un campione del fronte al mese; una guerra ferma può arrivare alla tregua
      if (loser === null && war.front !== undefined && (this.day - war.start) % F.sampleDays < this.warTickDays && sampleFront(this.rules, this.rng, war)
        && !war.sides.some((s) => s.countries[0] === this.player)) {
        this.truce(war);
        continue;
      }
      if (loser === null) {
        // chi sta perdendo e ha l'atomica può usarla, entro poche ore (mai il giocatore da solo)
        const esc = warEscalation(this.world, this.rng, war, this.player);
        if (esc) this.queueAction(esc.actor, esc.target, 24, 0, this.rng.int(1, 5), Math.trunc(this.world.countries[esc.actor]!.ambition));
        continue;
      }
      // ◇ chi aspetta i rinforzi degli alleati resiste finché non sono arrivati tutti
      if (loser === 1 && w.deployments.some((d) => d.relief && d.location === war.theater && !war.sides[0].countries.includes(d.owner))) {
        if (war.front !== undefined) war.front = Math.min(war.front, 95);
        continue;
      }
      // se cede la difesa degli Stati Uniti decide il giocatore (resa o mobilitazione), finché
      // (◇) non si arrende da solo dopo troppi cedimenti
      if (loser === 1 && war.theater === this.player && this.interactive) {
        const limit = this.rules.war.autoSurrenderAfter;
        if (!(limit > 0 && (war.refusals ?? 0) >= limit)) {
          this.pending ??= { kind: "surrender", war: war.id, actor: war.sides[0].countries[0]! };
          continue;
        }
      }
      this.finishWar(war, loser);
      if (this.gameOver) return;
    }
  }

  /**
   * Chiude una guerra con le sue notizie: vittoria o difesa riuscita, contingenti arresi,
   * annessione, e le guerre che l'annessione chiude (chi le aveva aperte non c'è più).
   */
  private finishWar(war: import("./types.js").War, loser: 0 | 1): void {
    const attacker = war.sides[0].countries[0]!;
    // un attaccante già annesso non vince: la guerra finisce senza annessione (◇)
    const won = loser === 1 && this.world.countries[attacker]!.econPower > 0;
    const aim = war.aim ?? "conquest";
    const news = aim === "territory" ? "warTerritory" : aim === "regime" ? "warRegime" : aim === "liberation" ? "liberated" : "warWon";
    this.report({
      key: won ? news : "warRepelled", actor: attacker, country: war.theater,
      ...(won && aim === "territory" ? { value: Math.round(100 * cededShare(this.rules, war)) } : {}),
    });
    if (won && aim === "liberation") this.tally.warsEnded += 1;
    // la vittoria porta 10 punti di popolarità (FUN_5db5_3cd2); la sconfitta li toglie (◇)
    // ◇ chi ha combattuto accanto al paese difeso lascia un buon ricordo
    if (loser === 0) for (const i of war.sides[1].countries) if (i !== war.theater) this.recall(war.theater, i, "fought");
    const playerSide = war.sides.findIndex((side) => side.countries.includes(this.player));
    if (playerSide >= 0 && (won || loser === 0)) {
      // ◇ in una guerra guidata da altri una media potenza rischia, e guadagna, di meno
      const led = war.sides[playerSide]!.countries[0] === this.player || war.theater === this.player;
      // ◇ vincere una guerra d'invasione, dove la scheda lo dice, non porta la stessa gloria
      const glory = playerSide !== loser && attacker === this.player && aim !== "liberation" ? this.card.glory ?? 1 : 1;
      this.popularity((playerSide === loser ? -10 : 10) * (led ? glory : this.card.burden ?? 1), "wars", true);
      if (playerSide === loser) {
        this.warsLost += 1;
        this.tally.warsLost += 1;
      } else this.tally.warsWon += 1;
    }
    const ended: import("./types.js").War[] = [];
    for (const d of endWar(this.world, war, won ? 1 : loser === 1 ? null : loser, ended, this.rules, this.day)) {
      this.report({ key: "troopsSurrendered", actor: d.owner, country: d.location });
    }
    for (const x of ended) this.report({ key: "warRepelled", actor: war.theater, country: x.theater });
    const w = this.world;
    if (war.front !== undefined) {
      const other = war.sides[1].countries[0] ?? war.theater;
      if (w.countries[other]!.econPower > 0 && w.countries[attacker]!.econPower > 0) addTruce(w, attacker, other, this.day + Math.round(this.rules.front.truceDays / 2));
      if (won && aim === "liberation") {
        for (const i of war.sides[0].countries) this.recall(war.theater, i, "saved");
        if (this.player === attacker) this.popularity(5, "wars", true);
      } else if (won && aim === "regime") {
        forgetRegime(w, this.rules, war.theater);
        this.recall(war.theater, attacker, "accepted");
      }
    }
    // il paese del giocatore annesso: fine della presidenza
    if (this.player >= 0 && !this.world.countries[this.player]!.econPower) this.endGame("playerConquered");
  }

  /**
   * La difesa degli Stati Uniti cede (5825:433e e seguenti): la guerra non finisce e il gioco si
   * ferma. Il giocatore può chiedere la resa all'avversario (◇ con la soglia del negoziato di
   * pace), ordinare la mobilitazione generale (◇ `rules.war.mobilization`: nuove reclute dalla
   * popolazione, poche volte per guerra), o arrendersi (annessione, fine della partita). Ogni
   * risposta che non chiude la guerra conta per la resa automatica (`autoSurrenderAfter`).
   */
  decideSurrender(choice: SurrenderChoice): void {
    const p = this.pending;
    if (!p || p.kind !== "surrender") return;
    this.pending = null;
    const w = this.world;
    const war = w.wars.find((x) => x.id === p.war);
    if (war) {
      // ◇ chi non si arrende riprende un po' di terreno, il tempo di riorganizzarsi
      if (choice !== "surrender" && war.front !== undefined) war.front = Math.min(war.front, 90);
      if (choice === "surrender") this.finishWar(war, 1);
      else if (choice === "demand") {
        if (this.rng.int(1, 100) < peaceThreshold(w, this.rules, this.player, war, this.rng.int(0, 3))) {
          this.report({ key: "peaceNegotiated", actor: this.player, country: war.theater });
          if (war.front !== undefined) this.truce(war);
          else endWar(w, war, null);
        } else {
          war.refusals = (war.refusals ?? 0) + 1;
          this.report({ key: "surrenderDemandRefused", actor: p.actor, country: this.player });
        }
      } else {
        war.refusals = (war.refusals ?? 0) + 1;
        this.report({ key: "mobilization", country: this.player, value: mobilize(w, this.rules, war, this.player) });
      }
    }
    if (!this.gameOver) this.continueDay();
  }

  /** ◇ Tregua: chi attacca tiene la parte che ha preso, e i due non si combattono per qualche anno. */
  private truce(war: War): void {
    const w = this.world;
    const attacker = war.sides[0].countries[0]!;
    const share = cededShare(this.rules, war);
    const other = war.sides[1].countries[0] ?? war.theater;
    if (share) cede(w, attacker, war.theater, share);
    this.report({ key: "ceasefire", actor: attacker, country: war.theater, value: Math.round(100 * share) });
    endWar(w, war, null, [], this.rules, this.day);
    if (this.rules.front.enabled) addTruce(w, attacker, other, this.day + this.rules.front.truceDays);
  }

  private playerWar(id: number): { war: War; side: 0 | 1 } | undefined {
    const war = this.world.wars.find((x) => x.id === id);
    const side = war?.sides.findIndex((s) => s.countries.includes(this.player)) ?? -1;
    return war && side >= 0 ? { war, side: side as 0 | 1 } : undefined;
  }

  /** ◇ Probabilità che l'avversario accetti oggi una tregua in una guerra del giocatore (0–100), o null. */
  truceChance(id: number): number | null {
    const p = this.playerWar(id);
    if (!p || !this.rules.front.enabled) return null;
    const f = p.war.front ?? 50;
    // chi sta vincendo tratta meno volentieri
    const theirs = p.side === 0 ? 100 - f : f;
    return Math.round(Math.min(95, Math.max(2, peaceThreshold(this.world, this.rules, this.player, p.war) + (50 - theirs) * 0.8)));
  }

  /** ◇ Offerta di tregua e invio di rinforzi: perché non si può, o null. */
  warOrderRefusal(id: number, order: "truce" | "reinforce"): "noWar" | "noCapital" | "tooSoon" | "noTroops" | "inactive" | null {
    if (this.pending || this.gameOver) return "inactive";
    const p = this.playerWar(id);
    const F = this.rules.front;
    if (!p || !F.enabled) return "noWar";
    if (order === "truce" && p.war.lastOffer !== undefined && this.day - p.war.lastOffer < F.offerDays) return "tooSoon";
    if (order === "reinforce" && spareTroops(this.world, this.player) * F.reinforceShare < 1000) return "noTroops";
    if (this.rules.capital.enabled && this.capital < (order === "truce" ? F.offerCost : F.reinforceCost)) return "noCapital";
    return null;
  }

  /** ◇ Il giocatore offre una tregua: accettata, il fronte diventa il nuovo confine. */
  offerTruce(id: number): boolean | null {
    if (this.warOrderRefusal(id, "truce")) return null;
    const { war, side } = this.playerWar(id)!;
    const chance = this.truceChance(id)!;
    if (this.rules.capital.enabled) this.capital -= this.rules.front.offerCost;
    war.lastOffer = this.day;
    if (this.rng.int(1, 100) > chance) {
      this.report({ key: "ceasefireRefused", actor: war.sides[1 - side]!.countries[0]!, country: war.theater });
      return false;
    }
    this.truce(war);
    return true;
  }

  /** ◇ Il giocatore manda al fronte una parte dell'esercito rimasto in patria; restituisce i soldati. */
  sendReinforcements(id: number): number {
    if (this.warOrderRefusal(id, "reinforce")) return 0;
    const { war } = this.playerWar(id)!;
    const w = this.world;
    const F = this.rules.front;
    const troops = Math.round(spareTroops(w, this.player) * F.reinforceShare);
    if (this.rules.capital.enabled) this.capital -= F.reinforceCost;
    const near = war.theater === this.player || (w.neighbours[war.theater] ?? []).includes(this.player);
    const days = near ? this.rng.int(1, 3) : this.rng.int(5, 12);
    w.deployments.push({ owner: this.player, location: war.theater, troops, initial: troops, sent: this.day, arrive: this.day + days, relief: true });
    this.report({ key: "reinforcements", actor: this.player, country: war.theater, value: troops });
    return troops;
  }

  /** I due paesi combattono su lati opposti della stessa guerra? */
  private atWarWith(a: number, b: number): boolean {
    return this.world.wars.some((war) => {
      const side = (i: number) => (war.sides[0].countries.includes(i) ? 0 : war.sides[1].countries.includes(i) || war.theater === i ? 1 : -1);
      const sa = side(a);
      const sb = side(b);
      return sa >= 0 && sb >= 0 && sa !== sb;
    });
  }

  /** `a` combatte contro `b` e il suo lato sta perdendo (forza sotto il 50%)? */
  private losing(a: number, b: number): boolean {
    return this.world.wars.some((war) => {
      const side = (i: number) => (war.sides[0].countries.includes(i) ? 0 : war.sides[1].countries.includes(i) || war.theater === i ? 1 : -1);
      const sa = side(a);
      const sb = side(b);
      return sa >= 0 && sb >= 0 && sa !== sb && war.sides[sa === 0 ? 0 : 1].strength < 50;
    });
  }

  /** Mette in coda un'azione IA fra `days` giorni (ora `hour`). */
  /** `amount`: le testate per l'attacco nucleare, l'importo per lo spionaggio. */
  private queueAction(actor: number, target: number, code: number, days: number, hour = 0, amount?: number, strike = false): void {
    const day = this.day + days + Math.floor(hour / 24);
    this.queue.push({ kind: "action", actor, target, code, day, hour: hour % 24, ...(amount !== undefined ? { amount } : {}), ...(strike ? { strike: true as const } : {}) });
  }

  /** Una conseguenza nucleare in coda (fase 0 ricaduta, 1 reazioni dei donatori, 2 effetti mondiali). */
  private nuclearConsequence(phase: 0 | 1 | 2, actor: number, target: number): void {
    const w = this.world;
    if (phase === 0) this.report({ key: "nuclearFallout", country: target, stage: regionalFallout(w, target).length });
    else if (phase === 2) {
      globalEffects(w);
      this.report({ key: "nuclearWinter" });
    } else {
      for (const r of donorReactions(w, this.rng, actor, target, this.player)) this.queueAction(r.actor, r.target, r.code, 0, r.hours, r.warheads);
    }
  }

  /**
   * Esegue un'azione già ammessa: invasione e negoziato passano dal modulo guerra, le altre da
   * performAction. Restituisce l'esito, o null se l'azione non ha avuto luogo.
   */
  private execute(actor: number, target: number, code: number, funding: number, odds = 1, answer = false): ActionOutcome {
    const out = this.perform(actor, target, code, funding, odds, answer);
    this.remember(actor, target, code, out.success);
    // ◇ il commercio limitato e l'embargo durano finché non si tolgono (quelli dell'IA scadono)
    if (out.success && code >= 8 && code <= 11) {
      const L = this.rules.links;
      if (code <= 9) liftEmbargo(this.world, actor, target);
      else setEmbargo(this.world, actor, target, code === 11 ? 1 : L.limited, this.day, actor === this.player ? null : this.day + L.aiDays);
    }
    if (out.success && code === 15) forgetRegime(this.world, this.rules, target);
    return out;
  }

  /** ◇ `who` ricorda qualcosa di `whom`: l'opinione si sposta, e i fatti del giocatore restano nell'elenco. */
  private feel(who: number, whom: number, delta: number, cause: Deed["cause"], code?: number): void {
    if (!this.world.memory || who < 0 || whom < 0 || who === whom || !delta) return;
    shiftOpinion(this.world, who, whom, delta);
    if ((who !== this.player && whom !== this.player) || Math.abs(delta) < DEED_MIN) return;
    this.deeds.push({ from: whom, to: who, day: this.day, delta, cause, ...(code !== undefined ? { code } : {}) });
    if (this.deeds.length > MAX_DEEDS) this.deeds.splice(0, this.deeds.length - MAX_DEEDS);
  }

  private recall(who: number, whom: number, event: keyof Rules["memory"]["events"]): void {
    this.feel(who, whom, this.rules.memory.events[event], event);
  }

  /** ◇ Il bersaglio ricorda l'azione, e i suoi alleati una parte di quelle ostili più gravi. */
  private remember(actor: number, target: number, code: number, success: boolean): void {
    const w = this.world;
    if (!w.memory) return;
    const delta = actionMemory(this.rules, code, success);
    // ◇ chi libera un paese occupato colpisce l'occupante, non il paese
    if (!w.countries[target]!.econPower) {
      const o = occupationOf(w, target);
      if (o && code === 21) this.feel(o.occupier, actor, delta, "action", code);
      return;
    }
    this.feel(target, actor, delta, "action", code);
    if (delta > -10) return;
    w.countries.forEach((c, i) => {
      if (i !== actor && i !== target && c.econPower > 0 && allied(w, i, target)) this.feel(i, actor, delta * this.rules.memory.allyShare, "action", code);
    });
  }

  /** ◇ Difesa collettiva per la guerra appena cominciata; il giocatore, se tocca a lui, sceglie. */
  private callToArms(war: import("./types.js").War, actor: number): void {
    const w = this.world;
    const t = war.theater;
    if (!w.alliances?.length) return;
    for (const a of alliancesOf(w, t)) if (a.members.includes(actor)) this.report({ key: "allianceLeft", country: actor, alliance: a.id });
    const calls = callAllies(w, this.rules, this.rng, war, actor, this.day, this.interactive ? this.player : -1);
    for (const c of calls) {
      if (c.answered.length) this.report({ key: "allianceInvoked", actor, country: t, value: c.answered.length, alliance: c.alliance });
      for (const i of c.absent) this.recall(t, i, "halfHearted");
      if (c.playerCalled && this.alliancesOn) this.pending ??= { kind: "alliance", actor, target: t, alliance: c.alliance };
    }
  }

  /**
   * ◇ Risponde alla chiamata di un alleato invaso: "honor" manda truppe al fronte, "support"
   * impone solo un embargo all'aggressore, "refuse" non fa nulla e costa popolarità, LER e la
   * fiducia di tutti gli alleati, che possono andarsene.
   */
  decideAlliance(choice: AllianceChoice): void {
    const p = this.pending;
    if (!p || p.kind !== "alliance") return;
    this.pending = null;
    const w = this.world;
    const r = this.rules.alliances;
    if (p.coalition) return this.answerCoalition(p, choice);
    const pact = w.alliances?.find((a) => a.id === p.alliance);
    const stakes = this.allianceStakes(p)!;
    const others = (pact?.members ?? []).filter((i) => i !== this.player && i !== p.target);
    let troops = 0;
    if (choice === "honor") {
      troops = sendAllies(w, this.player, p.target, stakes.share, this.day, this.day + this.rng.int(2, 7));
      this.popularity(stakes.honor, "wars", true);
      this.recall(p.target, this.player, "honored");
      for (const i of others) this.recall(i, this.player, "honoredOthers");
    } else if (choice === "support") {
      setEmbargo(w, this.player, p.actor, 1, this.day, null);
      this.popularity(stakes.support, "crises");
      this.recall(p.target, this.player, "halfHearted");
    } else {
      const P = w.countries[this.player]!;
      this.popularity(stakes.refuse, "crises");
      P.ler = Math.max(0.01, P.ler * stakes.refuseLer);
      this.recall(p.target, this.player, "refused");
      for (const i of others) this.recall(i, this.player, "refusedOthers");
    }
    this.report({ key: "allianceAnswer", actor: this.player, country: p.target, stage: ALLIANCE_CHOICES.indexOf(choice), value: troops, alliance: p.alliance });
    if (choice === "refuse" && pact && pact.leader === this.player) {
      for (const i of [...others, p.target]) {
        if (this.rng.next() >= r.refusal.leaveChance) continue;
        leaveAlliance(w, pact, i);
        this.report({ key: "allianceLeft", country: i, alliance: pact.id });
      }
    }
    this.continueDay();
  }

  /**
   * ◇ Che cosa c'è in gioco nella chiamata di un alleato: quota dell'esercito, soldati, e punti di
   * popolarità (con il segno) di ogni risposta. Chi guida l'alleanza rischia più di un membro.
   */
  allianceStakes(p: PendingChoice | null = this.pending): { share: number; troops: number; honor: number; support: number; refuse: number; refuseLer: number } | null {
    if (!p || p.kind !== "alliance") return null;
    const r = this.rules.alliances;
    const w = this.world;
    const leads = w.alliances?.find((a) => a.id === p.alliance)?.leader === this.player;
    const near = (w.neighbours[p.target] ?? []).includes(this.player);
    const share = leads ? r.leaderShare : near ? r.neighbourShare : r.memberShare;
    const troops = Math.round(homeTroops(w, this.player) * share);
    if (p.coalition) return { share, troops, ...r.coalition.popularity, refuseLer: 1 };
    const k = leads ? 1 : r.member.popularity;
    return {
      share, troops, honor: r.honorPopularity * k, support: -r.support.popularity * k,
      refuse: -r.refusal.popularity * k, refuseLer: 1 - (1 - r.refusal.ler) * k,
    };
  }

  /** ◇ Chi guida un'alleanza del giocatore ha attaccato: chiede di seguirlo. */
  private callCoalition(actor: number, target: number): void {
    const w = this.world;
    if (!this.alliancesOn || !this.rules.alliances.coalition.enabled || actor === this.player || target === this.player || this.pending) return;
    const pact = alliancesOf(w, this.player).find((a) => a.leader === actor && !a.members.includes(target));
    const war = w.wars.find((x) => x.theater === target);
    if (!pact || !war || war.sides.some((s) => s.countries.includes(this.player))) return;
    this.pending = { kind: "alliance", actor, target, alliance: pact.id, coalition: true };
  }

  /** ◇ Risposta alla coalizione: truppe all'attacco, solo basi e un embargo, o nulla. */
  private answerCoalition(p: Extract<PendingChoice, { kind: "alliance" }>, choice: AllianceChoice): void {
    const w = this.world;
    const c = this.rules.alliances.coalition.popularity;
    let troops = 0;
    this.popularity(c[choice], "wars");
    if (choice === "honor") {
      const war = w.wars.find((x) => x.theater === p.target);
      troops = Math.round(homeTroops(w, this.player) * this.rules.alliances.memberShare);
      if (war) joinAttack(w, war, this.player, this.rules.alliances.memberShare);
      this.recall(p.actor, this.player, "honored");
      this.recall(p.target, this.player, "refused");
    } else if (choice === "support") {
      setEmbargo(w, this.player, p.target, 1, this.day, this.day + this.rules.links.cutDays);
      this.recall(p.actor, this.player, "accepted");
      this.recall(p.target, this.player, "opposed");
    } else this.recall(p.actor, this.player, "refusedOthers");
    this.report({ key: "coalitionAnswer", actor: p.actor, country: p.target, stage: ALLIANCE_CHOICES.indexOf(choice), value: troops, alliance: p.alliance });
    this.continueDay();
  }

  /** ◇ Fine mese: con poca popolarità il parlamento può aprire una crisi di governo. */
  private confidenceCheck(): void {
    const c = this.card.confidence;
    if (!c || !this.interactive || !this.elections || !this.budget || this.pending || this.gameOver || this.earlyVote !== null) return;
    if (this.trust >= c.below || this.nextVote() - this.day <= c.days * 2) return;
    if (this.lastConfidence !== null && this.day - this.lastConfidence < c.pause) return;
    if (this.rng.next() < c.chance) this.pending = { kind: "confidence" };
  }

  /** ◇ Risponde alla crisi di governo; false se il capitale politico non basta per la fiducia. */
  decideConfidence(choice: ConfidenceChoice): boolean {
    const c = this.card.confidence;
    if (this.pending?.kind !== "confidence" || !c) return false;
    if (choice === "trust") {
      if (c.cost > this.capital) return false;
      this.capital -= c.cost;
      this.report({ key: "confidenceWon", country: this.player });
    } else {
      this.earlyVote = this.day + c.days;
      this.report({ key: "earlyVote", country: this.player, value: c.days });
    }
    this.lastConfidence = this.day;
    this.pending = null;
    this.continueDay();
    return true;
  }

  /** ◇ Fine mese: dove il voto non dà voce al malcontento, può scendere in piazza (`Nation.protests`). */
  private protestCheck(): void {
    const c = this.card.protests;
    if (!c || !this.interactive || !this.budget || this.pending || this.gameOver) return;
    if (this.lastProtest !== null && this.day - this.lastProtest < c.pause) return;
    if (this.world.countries[this.player]!.outcry < c.outcry && this.budget.popularity >= c.popularity) return;
    if (this.rng.next() < c.chance) this.pending = { kind: "protest" };
  }

  /** ◇ Risponde a una protesta; false se il capitale politico non basta per trattare. */
  decideProtest(choice: ProtestChoice): boolean {
    const c = this.card.protests;
    if (this.pending?.kind !== "protest" || !c || !this.budget) return false;
    if (choice === "talk") {
      if (this.rules.capital.enabled && c.talk.cost > this.capital) return false;
      if (this.rules.capital.enabled) this.capital -= c.talk.cost;
    }
    const w = this.world;
    const P = w.countries[this.player]!;
    const a: ProtestAnswer = c[choice];
    this.popularity(a.popularity, "crises", true);
    P.ler = Math.min(1, Math.max(0.05, P.ler + a.ler));
    this.budget.debt -= (a.debt ?? 0) * P.econPower * 1e5;
    let dead = 0;
    if (choice === "force") {
      dead = this.rng.int(...c.force.toll);
      P.population = Math.max(0, P.population - dead);
      w.countries.forEach((x, i) => {
        if (i !== this.player && x.econPower > 0 && this.rules.ai.democraticPeace.includes(x.ideology)) shiftOpinion(w, i, this.player, c.force.opinion);
      });
    }
    this.report({ key: "protestAnswer", country: this.player, stage: PROTEST_CHOICES.indexOf(choice), value: dead });
    this.lastProtest = this.day;
    this.pending = null;
    this.continueDay();
    return true;
  }

  /** ◇ Il paese avversario (`Nation.rival`), se esiste ancora e non è il nostro; altrimenti -1. */
  private rivalIndex(): number {
    const r = this.card.rival;
    const i = r ? indexOf(this.world, r.code) : -1;
    return i >= 0 && i !== this.player && this.world.countries[i]!.econPower > 0 ? i : -1;
  }

  /** ◇ Quanto l'avversario si fida di noi: la sua opinione meno il timore di essere superato. */
  rivalTrust(): number | null {
    const i = this.rivalIndex();
    if (i < 0) return null;
    const [P, R] = [this.world.countries[this.player]!, this.world.countries[i]!];
    return opinion(this.world, i, this.player) - this.card.rival!.fear * Math.min(1, P.influence / Math.max(R.influence, 0.1)) - (this.invading ? this.card.rival!.war ?? 0 : 0);
  }

  /** ◇ Stiamo invadendo qualcuno: una guerra cominciata da noi, e non per liberare un paese occupato. */
  get invading(): boolean {
    return this.world.wars.some((x) => x.sides[0].countries[0] === this.player && x.aim !== "liberation");
  }

  /** ◇ Quanto stringe già l'avversario, per embarghi nati fuori da qui (scenari ed eventi storici): 0–2. */
  private rivalNow(): number {
    const i = this.rivalIndex();
    const on = (a: number) => (this.world.embargoes ?? []).some((e) => e.from === a && e.to === this.player && e.until === null);
    if (i < 0 || !on(i)) return this.rivalStage;
    const allies = this.card.rival!.allies.map((c) => indexOf(this.world, c));
    return Math.max(this.rivalStage, 2 * allies.filter((a) => a >= 0 && on(a)).length >= allies.length ? 2 : 1);
  }

  /** ◇ Fine mese: l'avversario stringe o allenta di un gradino. */
  private rivalCheck(): void {
    const r = this.card.rival;
    const i = this.rivalIndex();
    if (!r || i < 0 || !this.interactive) return;
    this.rivalStage = this.rivalNow();
    if (this.rng.next() >= r.chance) return;
    const trust = this.rivalTrust()!;
    const s = this.rivalStage;
    const next = s < 2 && trust <= r.steps[s]! ? s + 1 : s > 0 && !this.invading && trust > r.steps[s - 1]! + r.ease ? s - 1 : s;
    if (next === s) return;
    this.rivalStage = next;
    const w = this.world;
    // stringendo non si addolcisce un embargo già più duro
    const limit = (a: number, k: number) => {
      const now = next > s ? w.embargoes?.find((e) => e.from === a && e.to === this.player)?.weight ?? 0 : 0;
      setEmbargo(w, a, this.player, Math.max(now, r.weights[k]!), this.day, null);
    };
    if (next) limit(i, next - 1);
    else liftEmbargo(w, i, this.player);
    for (const code of r.allies) {
      const a = indexOf(w, code);
      if (a < 0 || a === this.player || !w.countries[a]!.econPower) continue;
      // si muovono solo gli alleati rimasti con lui
      if (next === 2 && relationLevel(w, this.rules, i, a, 0) >= 5) limit(a, 1);
      else if (s === 2) liftEmbargo(w, a, this.player);
    }
    this.report({ key: "rivalStep", actor: i, country: this.player, stage: next, value: next > s ? 1 : -1 });
  }

  /** ◇ Quanto si fida di noi un vicino, tolto il richiamo dell'Occidente (`Nation.orbit`); null se non ne sente. */
  neighbourTrust(i: number): number | null {
    const o = this.card.orbit;
    const c = this.world.countries[i];
    const pull = c && o?.pulls[c.key];
    if (!o || !c || pull === undefined) return null;
    return opinion(this.world, i, this.player) - pull - (this.invading ? o.war : 0);
  }

  /** ◇ Il vicino meno fiducioso fra quelli rimasti, indipendenti e in pace con noi. */
  private weakestNeighbour(): { weakest: number; trust: number } | null {
    const w = this.world;
    let out: { weakest: number; trust: number } | null = null;
    for (const code of Object.keys(this.card.orbit?.pulls ?? {})) {
      const i = indexOf(w, code);
      if (i < 0 || i === this.player || this.orbitGone.includes(code) || !w.countries[i]!.econPower || w.countries[i]!.controlledBy !== i) continue;
      if (w.wars.some((x) => x.theater === i || (x.sides.some((s) => s.countries.includes(i)) && x.sides.some((s) => s.countries.includes(this.player))))) continue;
      const trust = this.neighbourTrust(i)!;
      if (!out || trust < out.trust) out = { weakest: i, trust };
    }
    return out;
  }

  /** ◇ Fine mese: un vicino può chiedere di andare per la sua strada. */
  private orbitCheck(): void {
    const o = this.card.orbit;
    if (!o || !this.interactive || !this.budget || this.pending || this.gameOver) return;
    if (this.lastOrbit !== null && this.day - this.lastOrbit < o.pause) return;
    const n = this.weakestNeighbour();
    if (n && n.trust <= o.below && this.rng.next() < o.chance) this.pending = { kind: "orbit", actor: n.weakest };
  }

  /** ◇ Risponde a un vicino che guarda altrove; false se il capitale politico non basta per aiutarlo. */
  decideOrbit(choice: OrbitChoice): boolean {
    const o = this.card.orbit;
    const p = this.pending;
    if (p?.kind !== "orbit" || !o || !this.budget) return false;
    if (choice === "gift" && this.rules.capital.enabled) {
      if (o.gift.cost > this.capital) return false;
      this.capital -= o.gift.cost;
    }
    const w = this.world;
    const P = w.countries[this.player]!;
    const west = (d: number) => {
      const r = this.card.rival;
      for (const code of r ? [r.code, ...r.allies] : []) if (indexOf(w, code) >= 0) shiftOpinion(w, indexOf(w, code), this.player, d);
    };
    const stays = choice === "gift" || (choice === "press" && this.rng.int(1, 100) <= o.press.hold);
    if (choice === "gift") {
      this.budget.debt -= o.gift.debt * P.econPower * 1e5;
      shiftOpinion(w, p.actor, this.player, o.gift.opinion);
    } else if (choice === "release") {
      shiftOpinion(w, p.actor, this.player, o.release.opinion);
      this.popularity(o.release.popularity, "crises", true);
      P.ler = Math.min(1, Math.max(0.05, P.ler + o.release.ler));
      west(o.release.west);
    } else {
      shiftOpinion(w, p.actor, this.player, o.press.opinion);
      for (const code of Object.keys(o.pulls)) {
        const i = indexOf(w, code);
        if (i >= 0 && i !== p.actor) shiftOpinion(w, i, this.player, o.press.others);
      }
      west(o.press.west);
      this.popularity(o.press.popularity[stays ? 0 : 1], "crises", true);
      if (!stays) P.ler = Math.min(1, Math.max(0.05, P.ler + o.press.ler));
    }
    if (!stays) {
      this.orbitGone.push(w.countries[p.actor]!.key);
      for (const a of alliancesOf(w, p.actor)) if (a.leader === this.player) leaveAlliance(w, a, p.actor);
    }
    this.report({ key: "orbitAnswer", actor: p.actor, country: this.player, stage: ORBIT_CHOICES.indexOf(choice), value: stays ? 1 : 0 });
    this.lastOrbit = this.day;
    this.pending = null;
    this.continueDay();
    return true;
  }

  /**
   * ◇ Quello che l'avversario propone davvero: niente profferte d'amicizia mentre stringe (a volte una
   * condanna al loro posto), pressioni sui diritti invece di riforme condivise, e non più di una
   * proposta ogni `pause` giorni. Restituisce il codice da usare, o null.
   */
  private rivalOffer(code: number): number | null {
    const r = this.card.rival!;
    if (this.rivalStage > 0 && (code === 0 || code === 3 || code === 5 || code === 7)) return this.rng.int(1, 100) <= 25 ? 6 : null;
    if (this.lastRivalOffer !== null && this.day - this.lastRivalOffer < r.pause) return null;
    this.lastRivalOffer = this.day;
    return code === 0 ? 1 : code;
  }

  private perform(actor: number, target: number, code: number, funding: number, odds: number, answer: boolean): ActionOutcome {
    const w = this.world;
    if (code === 21) {
      this.openWar(actor, target, actor === this.player ? WAR_AIMS[funding - 1] ?? "conquest" : chooseAim(w, this.rules, actor, target));
      this.callCoalition(actor, target);
      return { code, actor, target, threshold: null, roll: null, success: true };
    }
    if (code === 25) {
      const out = deployTroops(w, this.rules, this.rng, actor, target, defaultContingent(w, actor), this.day, this.player);
      if (out.kind === "refused") this.report({ key: "deployRefused", actor, country: target });
      else if (out.kind === "adjusted") this.report({ key: "troopsIncreased", actor, country: out.host });
      else {
        if (out.kind === "staged") this.report({ key: "troopsApproaching", actor, country: target });
        this.report({ key: "troopsDeployed", actor, country: out.host });
      }
      return { code, actor, target, threshold: null, roll: null, success: out.kind !== "refused" };
    }
    if (code === 24) {
      const strike = nuclearStrike(w, this.rng, actor, target, funding);
      this.nuclearAnswer(actor, target, strike.warheads, answer);
      this.report({ key: "nuclearStrike", actor, country: target, value: strike.warheads });
      for (const c of strike.consequences) {
        this.queue.push({ kind: "nuclear", phase: c.phase, actor, target, day: this.day + Math.floor(c.hours / 24), hour: c.hours % 24 });
      }
      // ritorsioni del bersaglio (il giocatore decide da sé come rispondere)
      if (target !== this.player) for (const [c, d] of strike.retaliation) this.queueAction(target, actor, c, d);
      return { code, actor, target, threshold: null, roll: null, success: true };
    }
    const held = w.countries[target]!.econPower ? undefined : occupationOf(w, target);
    if (held) return this.occupiedAction(held, actor, code, odds);
    const out = performAction(w, this.rules, this.rng, actor, target, code, funding, undefined, this.player, odds);
    if (code === 17 && out.success) {
      const war = warOf(w, target);
      if (war) {
        // ◇ con un fronte la mediazione porta a una tregua sulle posizioni raggiunte
        this.report({ key: "peaceNegotiated", actor, country: war.theater });
        if (war.front !== undefined) this.truce(war);
        else endWar(w, war, null);
      }
    }
    if (out.success && code === 15) this.report({ key: "regimeChange", country: target });
    return out;
  }

  /**
   * ◇ Azioni su un paese occupato: armi alla resistenza (sempre, e l'occupante lo viene a sapere
   * nella metà dei casi) e trattativa per il ritiro (17): chi occupa si ritira subito, gli altri
   * lo convincono tanto più facilmente quanto più la resistenza e gli embarghi pesano.
   */
  private occupiedAction(o: import("./types.js").Occupation, actor: number, code: number, odds: number): ActionOutcome {
    const w = this.world;
    const target = o.country;
    if (code === 12) {
      armResistance(w, this.rules, target);
      if (this.rng.int(1, 2) === 1) this.feel(o.occupier, actor, -25, "action", 12);
      return { code, actor, target, threshold: null, roll: null, success: true };
    }
    const threshold = o.occupier === actor ? 101 : this.withdrawalChance(target) * odds;
    const roll = this.rng.int(1, 100);
    const success = roll <= threshold;
    if (success) {
      liberate(w, this.rules, target, this.day);
      this.report({ key: "liberated", actor, country: target });
      if (o.occupier === actor) this.feel(target, actor, 60, "action", 17);
      else this.recall(target, actor, "saved");
    } else this.report({ key: "withdrawalRefused", actor: o.occupier, country: target });
    return { code, actor, target, threshold, roll, success };
  }

  /** ◇ Probabilità che l'occupante di `t` accetti di ritirarsi se il giocatore lo chiede (0–100). */
  withdrawalChance(t: number): number {
    const o = occupationOf(this.world, t);
    if (!o) return 0;
    if (o.occupier === this.player) return 100;
    const O = this.world.countries[o.occupier]!;
    const pressure = Math.max(0, linkLoss(this.world, this.rules, o.occupier, this.day)) * 400;
    return Math.round(Math.min(80, Math.max(1, o.resistance * 0.35 + pressure - 3 * O.ambition - 10 * O.ler)));
  }

  /**
   * ◇ La seconda risposta (`rules.secondStrike`): chi è colpito e ha ancora testate risponde entro
   * poche ore. Il giocatore colpito decide da sé, ma ne paga il prezzo in popolarità: di più se il
   * colpo se l'è cercato, lanciando per primo o minacciando chi lo ha colpito.
   */
  private nuclearAnswer(actor: number, target: number, warheads: number, answer: boolean): void {
    const ss = this.rules.secondStrike;
    if (!ss.enabled) return;
    const w = this.world;
    const T = w.countries[target]!;
    if (target === this.player) {
      const provoked = this.struck(this.player, actor) || this.threats.some((t) => t.actor === actor && this.day - t.day <= STRIKE_MEMORY);
      this.popularity(-(provoked ? ss.playerProvoked : ss.playerHit), "wars");
    }
    if (actor === this.player || target === this.player) this.strikes.push({ actor, target, day: this.day });
    // ◇ ombrello nucleare: chi guida l'alleanza del paese colpito può rispondere al suo posto
    if (!answer) {
      for (const a of alliancesOf(w, target)) {
        const L = a.leader;
        if (L === target || L === actor || L === this.player || !deterrent(w.countries[L]!) || this.rng.next() >= this.rules.alliances.umbrella) continue;
        this.queueAction(L, actor, 24, 0, this.rng.int(1, 8), Math.min(Math.max(warheads, 1), ss.maxWarheads, w.countries[L]!.warheads), true);
        break;
      }
    }
    if (target === this.player || !hasNukes(T)) return;
    // una risposta chiude lo scambio, tranne contro il giocatore: lì può continuare
    if (answer && actor !== this.player) return;
    const chance = answer ? ss.exchangeChance : deterrent(T) ? ss.chance : ss.minorChance;
    if (this.rng.next() >= chance) return;
    const n = Math.min(Math.max(warheads, Math.trunc(T.ambition)), ss.maxWarheads, T.warheads);
    this.queueAction(target, actor, 24, 0, this.rng.int(1, 5), n, true);
  }

  /** `a` ha colpito `b` con l'atomica negli ultimi 60 giorni? (solo attacchi che riguardano il giocatore) */
  private struck(a: number, b: number): boolean {
    return this.strikes.some((s) => s.actor === a && s.target === b && this.day - s.day <= STRIKE_MEMORY);
  }

  /** ◇ Costo in capitale politico di un'azione del giocatore (0 con la regola spenta). */
  actionCost(code: number, target: number): number {
    if (!this.rules.capital.enabled) return 0;
    const group = ACTIONS.find((a) => a.code === code)?.group;
    if ((group === "military" || group === "nuclear") && (this.atWarWith(this.player, target) || this.struck(target, this.player))) return 0;
    return capitalCost(this.rules, this.recent, this.day, code, target);
  }

  /** ◇ Fattore di successo dell'azione se è già stata ripetuta su quel paese (1: nessun calo). */
  actionOdds(code: number, target: number): number {
    return repeatChance(this.rules, this.recent, this.day, code, target);
  }

  /** L'azione è ammessa per il giocatore, oggi? Le regole del mondo più il capitale politico. */
  playerRefusal(code: number, target: number): ActionRefusal | null {
    const refusal = actionRefusal(this.world, this.rules, this.player, target, code, this.day);
    return refusal ?? (this.actionCost(code, target) > this.capital ? "noCapital" : null);
  }

  /** Effetto atteso sulla popolarità di un'azione non coperta del giocatore, se riesce o fallisce. */
  actionPopularity(code: number, target: number, success = true): number {
    const P = this.world.countries[this.player]!;
    const T = this.world.countries[target]!;
    // rispondere a chi ci ha colpito non è un attacco: gli elettori lo capiscono
    if (code === 24 && this.rules.secondStrike.enabled && this.struck(target, this.player)) return 0;
    const v = actionPopularity(code, affinity(this.rules, P, T)[1], T.influence, this.world.worldPeace);
    return repeatPopularity(this.rules, this.recent, this.day, code, v, success);
  }

  /** ◇ Capitale politico che entra ogni mese. */
  get capitalIncome(): number {
    return this.budget && this.rules.capital.enabled
      ? monthlyCapital(this.rules, this.budget.popularity, this.world.countries[this.player]!.ler) : 0;
  }

  /** ◇ Difesa del giocatore rispetto all'inizio della partita, in quota di PIL (1: invariata). */
  private get defenseRatio(): number {
    if (!this.budget || !this.rules.budget.stable) return 1;
    return defenseRatio(this.world.countries[this.player]!, this.budget.reference.defenseShare);
  }

  /**
   * ◇ Fine anno con una difesa sotto `defenseFloor` volte quella iniziale: il LER cala e ogni
   * alleato può lasciare la squadra, tanto più facilmente quanto più la difesa è debole.
   */
  private weakDefense(): void {
    const floor = this.rules.budget.defenseFloor;
    const gap = this.budget && floor > 0 ? Math.max(0, 1 - this.defenseRatio / floor) : 0;
    if (!gap) return;
    const w = this.world;
    const P = w.countries[this.player]!;
    P.ler = Math.max(0.01, P.ler * (1 - 0.1 * gap));
    if (!P.team) return;
    let left = 0;
    w.countries.forEach((c, i) => {
      if (i === this.player || c.team !== P.team || !c.econPower || this.rng.next() >= 0.5 * gap) return;
      c.team = 0;
      for (const a of alliancesOf(w, i)) if (a.leader === this.player) leaveAlliance(w, a, i);
      left += 1;
    });
    if (!left) return;
    this.popularity(-Math.min(left, 5), "crises");
    this.report({ key: "alliesLeft", country: this.player, value: left });
  }

  /** ◇ Le minacce recenti e chi è aggredito, per la credibilità di una minaccia. */
  private threatContext(target: number): ThreatContext {
    const th = this.rules.reaction.threats;
    const n = (r: Threat["reaction"], days: number) => this.threats.filter((t) => t.reaction === r && this.day - t.day < days).length;
    return { target, burden: this.card.burden ?? 1, military: n("militaryThreat", th.military.days), nuclear: n("nuclearThreat", th.nuclear.days) };
  }

  /** ◇ Popolarità che si perde a non reagire quando è aggredito `target` (0 se non ci riguarda). */
  ignoredCost(target: number): number {
    return ignoredCost(this.world, this.rules, this.player, target, this.card.burden);
  }

  /** Probabilità e costi delle reazioni all'aggressione in attesa (null se non ce n'è una). */
  pendingOdds(): ReactionOdds[] | null {
    const p = this.pending;
    return p?.kind === "reaction" ? reactionOdds(this.world, this.rules, this.player, p.actor, this.threatContext(p.target)) : null;
  }

  /**
   * Esegue il resto del giorno (elezioni, disastri, eventi in coda, impopolarità, turno IA, fine
   * mese e anno); si ferma se un evento chiede una scelta al giocatore.
   */
  private continueDay(): void {
    // a partita finita il resto della giornata non avviene
    if (this.pending || this.gameOver) return;
    const day = this.rest;
    if (day?.election) {
      day.election = false;
      this.electionCheck();
      if (this.gameOver) return;
    }
    if (day?.disaster) {
      day.disaster = false;
      this.disasterCheck();
    }
    this.processEvents();
    if (!this.pending && !this.gameOver && this.rest) this.historyCheck();
    if (this.pending || !this.rest) return;
    const r = this.rest;
    this.rest = null;
    if (this.gameOver) return;
    // sotto il 15% di popolarità il presidente rischia la destituzione o l'assassinio: ogni giorno,
    // o (◇ "falling") quando la popolarità scende sotto il 15% e poi una volta al mese
    if (this.budget) {
      const pop = this.budget.popularity;
      const mode = this.rules.player.unpopularityCheck;
      const crossing = pop < 15 && this.lastPopularity >= 15;
      // ◇ "warned": prima la notizia, poi il controllo a fine mese
      if (crossing && mode === "warned") this.report({ key: "popularityDanger", country: this.player, value: Math.round(pop) });
      const due = pop < 15 && (mode === "daily" || (mode === "falling" && crossing) || (r.month && !(mode === "warned" && crossing)));
      this.lastPopularity = pop;
      const fall = due ? unpopularityCheck(this.rng, pop, this.world.countries[this.player]!.ethic) : null;
      if (fall) return this.endGame(fall === "killed" ? "playerKilled" : "playerOusted");
    }
    if (r.aiTurn) {
      growDeployments(this.world);                    // i contingenti crescono ogni settimana
      this.aiTurn();
    }
    if (r.month) this.endOfMonth();
    if (r.year && !this.gameOver) this.endOfYear();
    this.agendaDone();
  }

  /** Avanza di `n` giorni, fermandosi prima se serve una scelta del giocatore. */
  advanceDays(n: number): void {
    for (let k = 0; k < n && !this.gameOver && !this.pending; k++) this.advanceDay();
  }

  /** Risponde a un'aggressione in attesa: se la reazione riesce l'azione non avviene. */
  react(reaction: Reaction): ReactionOutcome | null {
    const p = this.pending;
    if (!p || p.kind !== "reaction") return null;
    this.pending = null;
    const out = resolveReaction(this.world, this.rules, this.rng, this.player, p.actor, reaction, this.threatContext(p.target));
    const th = this.rules.reaction.threats;
    const threat = reaction === "militaryThreat" || reaction === "nuclearThreat" ? reaction : null;
    if (threat && th.enabled) {
      this.threats = this.threats.filter((t) => this.day - t.day < Math.max(th.military.days, th.nuclear.days));
      this.threats.push({ reaction: threat, actor: p.actor, day: this.day });
      // ◇ una minaccia che cade nel vuoto si paga anche in casa
      if (!out.prevented) this.popularity(-th.popularity[threat], "crises");
    }
    // ◇ fermare un'aggressione piace, tranne se si è agitata l'atomica
    if (out.prevented && th.enabled && reaction !== "nuclearThreat") this.popularity(th.prevented * stakeOf(this.world, this.rules, this.player, p.target), "crises");
    // ◇ un amico lasciato solo costa; averlo difeso senza riuscirci, un po' meno
    if (reaction === "none") this.popularity(-this.ignoredCost(p.target), "crises");
    else if (!out.prevented) this.popularity(-this.ignoredCost(p.target) * th.failed[reaction], "crises");
    // ◇ chi è aggredito e chi aggredisce ricordano da che parte stava il presidente
    if (p.target !== this.player) {
      if (reaction === "none") { if (relationLevel(this.world, this.rules, this.player, p.target, 0) >= 5) this.recall(p.target, this.player, "ignored"); }
      else this.recall(p.target, this.player, out.prevented ? "saved" : "tried");
    }
    if (reaction !== "none") this.recall(p.actor, this.player, threat ? "threatened" : "opposed");
    // ◇ le sanzioni che non fermano l'aggressore restano, e pesano sulla sua economia
    if (!out.prevented && !out.vetoed) {
      if (reaction === "sanctions") setEmbargo(this.world, UN, p.actor, 1, this.day, this.day + this.rules.links.unDays);
      else if (reaction === "tradeCut") setEmbargo(this.world, this.player, p.actor, 1, this.day, this.day + this.rules.links.cutDays);
    }
    const r = REACTIONS.indexOf(reaction);
    if (out.vetoed) this.report({ key: "sanctionsVetoed", actor: p.actor, country: p.target, action: p.code, reaction: r });
    if (out.prevented) this.report({ key: "reactionPrevented", actor: p.actor, country: p.target, action: p.code, reaction: r });
    else {
      if (reaction !== "none" && !out.vetoed) this.report({ key: "reactionFailed", actor: p.actor, country: p.target, action: p.code, reaction: r });
      this.runAiAction(p.actor, p.target, p.code, true, p.amount);
    }
    // dopo una minaccia l'aggressore può rispondere con l'atomica (a482:4698, a482:4eb4)
    const A = this.world.countries[p.actor]!;
    // ◇ con le minacce credibili il rischio mostrato è vero: l'attacco parte, non è un'allerta
    if (threat && hasNukes(A) && this.rng.int(1, 100) <= threatRisk(this.rules, threat, A.ambition)) {
      this.queueAction(p.actor, this.player, 24, 0, this.rng.int(1, 2), Math.trunc(A.ambition), th.enabled);
    }
    this.continueDay();
    return out;
  }

  /** Accetta o respinge un'azione IA rivolta al giocatore (nell'originale S = 101 o 0). */
  decide(accept: boolean): void {
    const p = this.pending;
    if (!p || p.kind !== "decision") return;
    this.pending = null;
    this.applyProposal(p.actor, p.code, accept);
    this.continueDay();
  }

  /** Esito di una proposta rivolta al giocatore (nell'originale S = 101 o 0), con la notizia. */
  private applyProposal(actor: number, code: number, accept: boolean): void {
    if (!this.world.countries[actor]!.econPower) return;
    if (!actionRefusal(this.world, this.rules, actor, this.player, code)) {
      const P = this.world.countries[this.player]!;
      const before = P.milSpend;
      performAction(this.world, this.rules, this.rng, actor, this.player, code, 0, accept);
      if (accept) {
        this.recall(actor, this.player, "accepted");
        this.feel(this.player, actor, actionMemory(this.rules, code, true), "action", code);
      }
      // la spesa militare del giocatore è una voce del bilancio: la proposta accettata la cambia
      // lì, altrimenti il 1° gennaio applyBudget la riporterebbe al valore di prima
      if (this.budget && before > 0 && P.milSpend !== before) {
        const f = P.milSpend / before;
        this.budget.spending.defense *= f;
        this.budget.proposed.spending.defense *= f;
      }
    }
    this.report({ key: accept ? "proposalAccepted" : "proposalRefused", actor, country: this.player, action: code });
  }

  /**
   * Il giocatore tenta l'azione `code` contro `target` (subito, non in differita come
   * nell'originale). Se non è ammessa restituisce il motivo e non tira dadi.
   */
  act(code: number, target: number, funding = 0): ActionOutcome | ActionRefusal {
    return this.order(code, target, funding, false);
  }

  /** `free`: la risposta a una richiesta d'aiuto non costa capitale politico. */
  private order(code: number, target: number, funding: number, free: boolean): ActionOutcome | ActionRefusal {
    // a partita finita, o mentre una scelta aspetta risposta, il giocatore non agisce
    if (this.gameOver || this.pending) return "inactive";
    const refusal = free ? actionRefusal(this.world, this.rules, this.player, target, code, this.day) : this.playerRefusal(code, target);
    if (refusal) return refusal;
    const cost = free ? 0 : this.actionCost(code, target);
    const odds = this.actionOdds(code, target);
    const answer = code === 24 && this.struck(target, this.player);
    const gain = { success: this.actionPopularity(code, target), failure: this.actionPopularity(code, target, false) };
    if (this.rules.capital.enabled) {
      this.capital -= cost;
      this.recent = this.recent.filter((r) => this.day - r.day < this.rules.capital.memoryDays);
      this.recent.push({ code, target, day: this.day });
      // ◇ i fondi di spionaggio e aiuti escono dal bilancio
      if (this.budget && ACTIONS.some((a) => a.code === code && a.funded)) this.budget.debt -= Math.max(0, funding) * 1e6;
    }
    const before = { aff: affinity(this.rules, this.world.countries[this.player]!, this.world.countries[target]!)[1], infl: this.world.countries[target]!.influence };
    const rel = relationLevel(this.world, this.rules, this.player, target, 0);
    // ◇ l'atomica del giocatore: quante testate indica `funding`, almeno una
    const out = this.execute(this.player, target, code, code === 24 ? Math.max(1, funding) : funding, odds, answer);
    if (COVERT.has(code)) this.exposure(target, code, out.success, before.aff, before.infl, rel);
    else this.popularity(out.success ? gain.success : gain.failure, "actions");
    if (code !== 21 && code !== 24 && code !== 25) this.report({ key: out.success ? "actionSucceeded" : "actionFailed", country: target, action: code });
    this.retaliate(this.player, target, code, out.success);
    return out;
  }

  /**
   * Un'operazione coperta del giocatore può finire sui giornali (c638:5676, dc78:4858): se
   * rand(1,100) > min(100·LER + 25, 90). Allora la pace scende, il malcontento sale, e la
   * popolarità cambia tre volte (subito, dopo 3–10 giorni e dopo 15–20); il bersaglio esce dalla
   * squadra guidata dagli Stati Uniti. Senza scandalo la popolarità non cambia.
   */
  private exposure(target: number, code: number, success: boolean, aff: number, infl: number, rel: number): void {
    const w = this.world;
    const P = w.countries[this.player]!;
    if (this.rng.int(1, 100) <= Math.min(100 * P.ler + 25, 90)) return;
    const D = Math.trunc((code - 12) ** 2 / 2);
    P.peace = Math.max(1, P.peace * 0.99);
    P.outcry = Math.min(100, P.outcry * (1 + D / 100));
    this.report({ key: "covertExposed", country: target, action: code });
    const value = covertPopularity(code, success, aff, infl, rel, w.worldPeace) ?? actionPopularity(code, aff, infl, w.worldPeace);
    const at = (days: number, hour: number) => this.queue.push({ kind: "popularity", value, day: this.day + days, hour });
    at(0, this.rng.int(1, 3));
    at(this.rng.int(3, 10), 0);
    at(this.rng.int(15, 20), 0);
    // ◇ ora il bersaglio sa chi è stato
    this.feel(target, this.player, actionMemory(this.rules, code, false) / 2, "scandal", code);
    const T = w.countries[target]!;
    if (T.team && teamLeader(w, T.team) === this.player) {
      T.team = 0;
      for (const a of alliancesOf(w, target)) {
        if (a.leader !== this.player) continue;
        leaveAlliance(w, a, target);
        this.report({ key: "allianceLeft", country: target, alliance: a.id });
      }
    }
  }

  /**
   * Ritorsioni (976b_0ef2): il bersaglio risponde a chi ha agito, sempre se l'azione è riuscita,
   * altrimenti con probabilità `failureChance`%, e con lui il leader della sua squadra. Non quando
   * il bersaglio è il giocatore (decide lui) né dopo un attacco nucleare.
   */
  private retaliate(actor: number, target: number, code: number, success: boolean): void {
    const w = this.world;
    const rt = this.rules.retaliation;
    if (target === this.player || code === 24 || !w.countries[target]!.econPower) return;
    // dopo uno schieramento fallito il bersaglio reagisce con rand(1,100) < 33 + 5·ambizione (5db5:05a8)
    const chance = code === 25 ? 33 + 5 * w.countries[target]!.ambition : rt.failureChance;
    if (!success && this.rng.int(1, 100) >= chance) return;
    // una risposta atomica lancia ambizione³ testate (976b_0ef2)
    const queue = (from: number, c: number, like = from) =>
      this.queueAction(from, actor, c, this.rng.int(0, 2), this.rng.int(0, 23), c === 24 ? Math.trunc(w.countries[like]!.ambition ** 3) : undefined);
    const r = retaliation(w, this.rules, this.rng, target, actor, code);
    if (r !== null) queue(target, r);
    const extra = rt.afterwards[code];
    if (success && extra !== undefined && (extra !== 11 || w.donors.includes(target))) queue(target, extra);
    const T = w.countries[target]!;
    const leader = teamLeader(w, T.team);
    if (leader !== undefined && leader !== actor && leader !== target && leader !== this.player && w.countries[leader]!.econPower) {
      const l = retaliation(w, this.rules, this.rng, leader, actor, code, target);
      if (l !== null) queue(leader, l, target);
    }
  }

  private report(r: Omit<Report, "day">): void {
    const full = { day: this.day, ...r };
    this.reports.push(full);
    // ◇ i conteggi dell'anno e la quiete per il generatore di crisi
    const t = this.tally;
    if (newsLevel(full, this.player) === "crisis") t.crises += 1;
    if (TENSION_KEYS.has(r.key)) this.lastCrisisDay = this.day;
    if (r.key === "warStarted") t.warsStarted += 1;
    else if (r.key === "warWon" || r.key === "warRepelled" || r.key === "warTerritory" || r.key === "warRegime") t.warsEnded += 1;
    // con un fronte la pace negoziata è anche una tregua: la guerra si conta una volta sola
    else if (r.key === "peaceNegotiated") t.warsEnded += 1;
    else if (r.key === "ceasefire") { if (this.reports.at(-2)?.key !== "peaceNegotiated") t.warsEnded += 1; }
    else if (r.key === "regimeChange" && r.country !== undefined) t.regimes.push(r.country);
    else if (r.key === "nuclearStrike") t.nuclear += 1;
    // in memoria restano le notizie più recenti: una partita di cent'anni ne produce centomila
    if (this.reports.length > MAX_REPORTS) this.reports.splice(0, this.reports.length - MAX_REPORTS);
  }

  /** Turno IA: le azioni scelte vanno in coda; gli attacchi chirurgici fanno scattare un avviso CIA. */
  private aiTurn(): void {
    for (const p of planAiTurn(this.world, this.rules, this.rng, this.player, this.interactive)) {
      // ◇ l'avversario non bombarda una potenza nucleare: mostra i muscoli con le manovre (vedi runAiAction)
      if (p.code === 20 && p.target === this.player && p.actor === this.rivalIndex() && deterrent(this.world.countries[p.target]!)) p.code = 21;
      if (p.code >= 14 && p.code <= 16) {
        this.covertCampaign(p.actor, p.target, p.code);
        continue;
      }
      const day = this.day + Math.floor(p.delayHours / 24);
      this.queue.push({ kind: "action", actor: p.actor, target: p.target, code: p.code, day, hour: p.delayHours % 24 });
      if (p.code === 20 && day > this.day) this.report({ key: "ciaWarning", actor: p.actor, country: p.target });
    }
    this.crisisCheck();
  }

  /**
   * ◇ Generatore di crisi (`rules.crises`): dopo `quietDays` senza notizie di crisi, con
   * probabilità `chance` a ogni turno IA, una coppia ostile comincia la sequenza dell'originale.
   */
  private crisisCheck(): void {
    if (!this.difficulty || !this.rules.crises.enabled) return;
    const level = this.rules.difficulty[this.difficulty];
    // in un mondo già agitato la quiete richiesta è più lunga
    // ◇ una difesa americana smantellata incoraggia chi cerca la crisi
    const floor = this.rules.budget.defenseFloor;
    const weak = floor > 0 ? Math.min(1, Math.max(0.4, this.defenseRatio / floor)) : 1;
    const quiet = level.quietDays * weak * (1 + Math.max(0, level.peacePivot - this.world.worldPeace));
    if (this.day - this.lastCrisisDay < quiet || this.rng.next() >= level.chance) return;
    const pair = pickCrisisPair(this.world, this.rules, this.rng, this.player);
    if (!pair) return;
    this.lastCrisisDay = this.day;
    this.queue.push(...crisisEvents(this.rules, this.rng, pair, this.day, level.invasionChance));
  }

  /**
   * Sabotaggio, colpo di stato e assassinio dell'IA sono una campagna (b442:21f6 e seguenti):
   * spionaggio (49%, solo i donatori), armi ai ribelli entro 4 giorni (40%), una condanna fra 3 e
   * 6 giorni (80%), un avviso CIA fra 7 e 14 giorni (40%; ◇ `rules.player.ciaWarningChance`
   * contro il giocatore), e l'operazione fra 15 e 25 giorni.
   * ◇ Per colpo di stato e assassinio l'originale segue lo stesso schema con piccole differenze
   * non trascritte.
   */
  private covertCampaign(actor: number, target: number, code: number): void {
    const rng = this.rng;
    const hour = () => rng.int(0, 23);
    const warning = target === this.player ? this.rules.player.ciaWarningChance : 40;
    if (this.world.donors.includes(actor) && rng.int(1, 100) <= 49) this.queueAction(actor, target, 13, 0, hour());
    if (rng.int(1, 100) <= 40) this.queueAction(actor, target, 12, rng.int(0, 4), hour());
    if (rng.int(1, 100) <= 80) this.queueAction(actor, target, 6, rng.int(3, 6), hour());
    if (rng.int(1, 100) <= warning) this.queue.push({ kind: "cia", actor, target, code, day: this.day + rng.int(7, 14), hour: hour() });
    this.queueAction(actor, target, code, rng.int(15, 25), hour());
  }

  /** L'operazione coperta `code` di `actor` contro il giocatore ancora in coda (la prima), o -1. */
  private queuedOperation(actor: number, code: number): number {
    let best = -1;
    this.queue.forEach((e, k) => {
      if (e.kind !== "action" || e.actor !== actor || e.target !== this.player || e.code !== code) return;
      const b = this.queue[best];
      if (!b || e.day < b.day || (e.day === b.day && e.hour < b.hour)) best = k;
    });
    return best;
  }

  /**
   * ◇ Risposta del giocatore all'avviso CIA di un'operazione contro di lui (`rules.player.
   * counterIntel`): con "security" o "expose" l'operazione in coda può essere sventata, e allora
   * esce dalla coda con la notizia `aiActionFailed` (outcome "foiled").
   */
  decideCounterIntel(choice: CounterIntelChoice): CounterIntelOutcome | null {
    const p = this.pending;
    if (!p || p.kind !== "counterIntel") return null;
    this.pending = null;
    const ci = this.rules.player.counterIntel;
    const P = this.world.countries[this.player]!;
    const A = this.world.countries[p.actor]!;
    const out: CounterIntelOutcome = { choice, foiled: false, threshold: null, roll: null };
    if (choice === "security") {
      out.threshold = ci.securityBase + ci.securityPerLer * P.ler;
      this.popularity(-ci.securityCost, "crises");
    } else if (choice === "expose") {
      out.threshold = Math.min(90, Math.max(5, ci.exposeBase + ci.exposePerInfluence * (P.influence - A.influence)));
    }
    if (out.threshold !== null) {
      out.roll = this.rng.int(1, 100);
      out.foiled = out.roll <= out.threshold;
      if (choice === "expose") {
        // la denuncia smaschera chi trama, o se cade nel vuoto indebolisce chi l'ha fatta
        if (out.foiled) A.ler = Math.max(0.01, A.ler * 0.95);
        else P.ler = Math.max(0.01, P.ler * 0.98);
      }
    }
    const k = out.foiled ? this.queuedOperation(p.actor, p.code) : -1;
    if (k >= 0) {
      this.queue.splice(k, 1);
      this.report({ key: "aiActionFailed", actor: p.actor, country: this.player, action: p.code, outcome: "foiled" });
    } else out.foiled = false;
    this.continueDay();
    return out;
  }

  /**
   * Esegue un'azione IA in coda. Quelle del modulo guerra non ancora portato non hanno effetto.
   * Prima i controlli, poi (una volta sola per aggressione) la reazione del giocatore: un'azione
   * che non può avvenire non lo disturba e non gli costa nulla. Un'invasione oltremare senza
   * truppe vicine chiede la reazione all'inizio; lo schieramento che la prepara e il nuovo
   * tentativo dopo 14 giorni (`amount` = RETRY) non la chiedono più.
   */
  private runAiAction(actor: number, target: number, code: number, reacted = false, amount?: number, strike = false): void {
    const w = this.world;
    // il giocatore non agisce mai da solo: le sue azioni passano da act()
    if (actor === this.player) return;
    if (!w.countries[actor]!.econPower || !w.countries[target]!.econPower) return;
    if (this.interactive && target === this.player && DECISION_CODES.has(code) && actor === this.rivalIndex()) {
      const offer = this.rivalOffer(code);
      if (offer === null) return;
      code = offer;
    }
    if (this.interactive && target === this.player && DECISION_CODES.has(code)) {
      // ◇ le proposte minori aspettano la posta diplomatica di fine mese
      if (this.mailbagOn && this.rules.player.mailbag.codes.includes(code)) this.mail.push({ actor, code, day: this.day });
      else this.pending = { kind: "decision", actor, code };
      return;
    }
    if (!ACTIONS.some((a) => a.code === code && !a.needsWar)) return;
    const internal = amount === RETRY;
    const ask = this.interactive && !reacted && !internal && REACTION_CODES.has(code)
      && (code !== 25 || relationLevel(w, this.rules, actor, target, 0) < 5);
    const askReaction = () => { this.pending = { kind: "reaction", actor, target, code, ...(amount !== undefined ? { amount } : {}) }; };
    if (code === 21) {
      const neighbour = (w.neighbours[actor] ?? []).includes(target);
      const near = neighbour || hasForwardTroops(w, actor, target, this.day);
      // invasione non fattibile: "%-s conducted military exercises near %-s."; nessuno invade
      // una potenza nucleare (◇), restano le manovre al confine
      const exercises = () => this.report({ key: "militaryExercises", actor, country: target });
      if (this.rules.ai.nuclearDeterrence && deterrent(w.countries[target]!)) return exercises();
      // ◇ filo d'inciampo: truppe del giocatore nel paese minacciato
      const tw = this.rules.crises.tripwire;
      if (tw > 0 && target !== this.player && this.playerTroopsIn(target) && this.rng.int(1, 100) <= tw) return exercises();
      if (!internal && !near) {
        // senza truppe vicine l'IA prima le schiera, poi ritenta l'invasione dopo 14 giorni (854f_246c)
        if (ask) return askReaction();
        this.queueAction(actor, target, 25, 0, this.rng.int(0, 23), RETRY);
        this.queueAction(actor, target, 21, 14, 0, RETRY);
        return;
      }
      const refusal = actionRefusal(w, this.rules, actor, target, code, this.day);
      // oltre i confini l'IA invade solo dove ha truppe schierate (◇ regola della taratura)
      const overseas = this.rules.ai.projectionNeedsTroops && !near;
      if (refusal === "cannotInvade" || refusal === "noTroops" || overseas) return exercises();
      if (refusal) return;
    } else if (actionRefusal(w, this.rules, actor, target, code, this.day)) return;
    const firstUse = this.rules.ai.nuclearOnlyWhenLosing && !this.losing(actor, target);
    if (code === 24 && !strike && ((this.rules.ai.nuclearOnlyAtWar && !this.atWarWith(actor, target)) || firstUse)) {
      // allerta nucleare: la minaccia scuote i due paesi ma nessuna testata parte; ◇ solo fra nemici
      if (relationLevel(w, this.rules, actor, target, 0) > this.rules.ai.nuclearAlertMaxRelation) return;
      for (const i of [actor, target]) w.countries[i]!.anxiety.nuclear = 100;
      this.report({ key: "nuclearAlert", actor, country: target });
      return;
    }
    if (ask) return askReaction();
    const out = this.execute(actor, target, code, internal ? 10 : amount ?? (code === 24 ? 0 : 10), 1, strike);
    // un colpo di stato o un assassinio riuscito contro gli Stati Uniti chiude la partita, o
    // (◇ rules.player.coupCrisis) apre una crisi: popolarità e LER giù, malcontento su
    const hit = out.success && target === this.player && (code === 15 || code === 16);
    const crisis = hit && this.rules.player.coupCrisis ? this.rules.player.crisis[code] : undefined;
    if (code !== 21 && code !== 24 && code !== 25) {
      this.report({
        key: out.success ? "aiActionSucceeded" : "aiActionFailed", actor, country: target, action: code,
        ...(crisis ? { outcome: "crisis" as const, value: crisis.popularity } : {}),
      });
    }
    if (hit && !this.rules.player.coupCrisis) {
      this.endGame(code === 16 ? "playerKilled" : "playerOusted");
      return;
    }
    if (crisis) {
      const P = w.countries[this.player]!;
      this.popularity(-crisis.popularity, "crises");
      P.ler = Math.min(1, Math.max(0.01, P.ler * crisis.ler));
      P.outcry = Math.min(100, P.outcry + crisis.outcry);
    }
    this.retaliate(actor, target, code, out.success);
  }

  /**
   * Esegue gli eventi scaduti, in ordine di giorno e ora. Gli eventi che nascono oggi con un
   * ritardo di qualche ora (le conseguenze nucleari, le campagne coperte) si eseguono oggi
   * stesso: si ripete finché ne restano (al più 100 giri, contro le catene infinite).
   */
  private processEvents(): void {
    for (let round = 0; round < 100 && !this.gameOver && !this.pending; round++) {
      if (!this.processDueEvents()) return;
    }
  }

  /** Un giro di `processEvents`; false se non c'era nulla da fare. */
  private processDueEvents(): boolean {
    const due = this.queue.filter((e) => e.day <= this.day).sort((a, b) => a.day - b.day || a.hour - b.hour);
    if (!due.length) return false;
    this.queue = this.queue.filter((e) => e.day > this.day);
    for (let k = 0; k < due.length; k++) {
      const e = due[k]!;
      if (this.gameOver) break;
      if (e.kind === "nuclear") {
        this.nuclearConsequence(e.phase, e.actor, e.target);
        continue;
      }
      if (e.kind === "action") {
        this.runAiAction(e.actor, e.target, e.code, false, e.amount, e.strike);
        if (this.pending) {
          // il resto degli eventi di oggi aspetta la scelta del giocatore
          this.queue.push(...due.slice(k + 1));
          return true;
        }
        continue;
      }
      if (e.kind === "news") {
        this.borderNews(e.key, e.actor, e.target);
        continue;
      }
      if (e.kind === "appeal") {
        if (!this.appealable(e.actor, e.target)) continue;
        this.pending = { kind: "appeal", actor: e.actor, target: e.target };
        this.queue.push(...due.slice(k + 1));
        return true;
      }
      if (e.kind === "cia") {
        if (!this.world.countries[e.actor]!.econPower || !this.world.countries[e.target]!.econPower) continue;
        // l'avviso nomina l'operazione coperta (sabotaggio, golpe, assassinio); per gli attacchi resta generico
        this.report({ key: "ciaWarning", actor: e.actor, country: e.target, ...(e.code >= 14 && e.code <= 16 ? { action: e.code } : {}) });
        // ◇ contro il giocatore l'avviso apre la scelta di controspionaggio, se l'operazione è ancora in coda
        const op = this.counterIntel && e.target === this.player ? this.queue[this.queuedOperation(e.actor, e.code)] : undefined;
        if (op) {
          this.pending = { kind: "counterIntel", actor: e.actor, code: e.code, due: op.day };
          this.queue.push(...due.slice(k + 1));
          return true;
        }
        continue;
      }
      if (e.kind === "popularity") {
        this.popularity(e.value, "scandals");
        continue;
      }
      if (e.kind === "social") {
        const out = resolveSocialEvent(this.world, this.rules, this.rng, e.country, e.stage, this.isPlayer(e.country));
        if (out.kind === "suppressed") {
          this.report({ key: "socialSuppressed", country: e.country, stage: e.stage });
          continue;
        }
        this.report({ key: "socialHappened", country: e.country, stage: e.stage });
        if (out.regimeChange) {
          this.report({ key: "regimeChange", country: e.country });
          forgetRegime(this.world, this.rules, e.country);
        }
        if (out.playerKilled) this.endGame("playerKilled");
        else if (out.playerOusted) this.endGame("playerOusted");
      }
    }
    return true;
  }

  /**
   * ◇ Truppe al confine o manovre militari di una sceneggiatura o di una crisi: la notizia, e la
   * tensione che sale (pace dei due paesi ×0,97, ansia militare del bersaglio +20). Niente se uno
   * dei due non c'è più o se sono già in guerra fra loro.
   */
  private borderNews(key: "troopsApproaching" | "militaryExercises", actor: number, target: number): void {
    const A = this.world.countries[actor]!;
    const T = this.world.countries[target]!;
    if (!A.econPower || !T.econPower || this.atWarWith(actor, target)) return;
    A.peace = Math.max(1, A.peace * 0.97);
    T.peace = Math.max(1, T.peace * 0.97);
    T.anxiety.military = Math.min(100, T.anxiety.military + 20);
    this.report({ key, actor, country: target });
  }

  /** ◇ La richiesta d'aiuto arriva al giocatore? Solo da un paese vicino a lui e non ancora in guerra con chi lo minaccia. */
  private appealable(actor: number, target: number): boolean {
    const w = this.world;
    if (!this.appealsOn || target === this.player || actor === this.player) return false;
    if (!w.countries[actor]!.econPower || !w.countries[target]!.econPower || this.atWarWith(actor, target)) return false;
    return relationLevel(w, this.rules, this.player, target, 0) >= this.rules.crises.appealMinRelation;
  }

  /**
   * ◇ Risponde alla richiesta d'aiuto: "condemn" è la condanna pubblica dell'aggressore (azione
   * 6), "troops" lo schieramento di truppe nel paese minacciato (azione 25), con i loro effetti e
   * la popolarità di `act`; le truppe arrivate fanno da filo d'inciampo (`rules.crises.tripwire`).
   * Restituisce l'esito dell'azione, o null.
   */
  decideAppeal(choice: AppealChoice): ActionOutcome | ActionRefusal | null {
    const p = this.pending;
    if (!p || p.kind !== "appeal") return null;
    this.pending = null;
    let out: ActionOutcome | ActionRefusal | null = null;
    if (choice === "none") this.recall(p.target, this.player, "appealIgnored");
    else if (choice === "condemn") this.recall(p.target, this.player, "condemned");
    if (choice === "condemn") out = this.order(6, p.actor, 0, true);
    else if (choice === "troops") {
      // il paese minacciato ha chiesto aiuto: accoglie le truppe senza tiro
      const w = this.world;
      out = actionRefusal(w, this.rules, this.player, p.target, 25, this.day);
      if (!out) {
        const d = deployTroops(w, this.rules, this.rng, this.player, p.target, defaultContingent(w, this.player), this.day, this.player, true);
        if (d.kind === "adjusted") this.report({ key: "troopsIncreased", actor: this.player, country: d.host });
        else if (d.kind !== "refused") this.report({ key: "troopsDeployed", actor: this.player, country: d.host });
        out = { code: 25, actor: this.player, target: p.target, threshold: null, roll: null, success: d.kind !== "refused" };
        if (d.kind !== "refused") this.recall(p.target, this.player, "troopsSent");
      }
    }
    this.continueDay();
    return out;
  }

  /** Il giocatore ha un contingente nel paese `i`? */
  private playerTroopsIn(i: number): boolean {
    return this.player >= 0 && this.world.deployments.some((d) => d.owner === this.player && d.location === i && d.arrive <= this.day);
  }

  /**
   * ◇ Risponde alla posta diplomatica: `accept[k]` per la proposta k (le mancanti si respingono).
   * Ogni proposta ha l'effetto di `decide`, senza fermare il tempo.
   */
  decideMailbag(accept: boolean[]): void {
    const p = this.pending;
    if (!p || p.kind !== "mailbag") return;
    this.pending = null;
    p.items.forEach((item, k) => this.applyProposal(item.actor, item.code, accept[k] ?? false));
    this.continueDay();
  }

  private endGame(reason: Exclude<GameOver, null>): void {
    this.gameOver = reason;
    this.report({ key: reason, country: this.player });
  }

  /** ◇ Fine mese del mondo che ricorda: opinioni che sfumano, embarghi, petrolio, rifugiati, alleanze. */
  private worldMemory(): void {
    const w = this.world;
    fadeMemory(w, this.rules);
    for (const e of monthlyLinks(w, this.rules, this.day)) {
      if (e.kind === "refugees") this.report({ key: "refugees", country: e.from, actor: e.to, value: e.count });
      else this.report({ key: e.kind, value: e.price - 1 });
    }
    for (const c of reviewAlliances(w, this.rules, this.interactive ? this.player : -1)) {
      this.report(c.kind === "left" ? { key: "allianceLeft", country: c.country, alliance: c.alliance } : { key: "allianceEnded", alliance: c.alliance });
    }
  }

  /** Fine mese: oscillazione del LER, malcontento, nuovi eventi sociali. */
  endOfMonth(): void {
    leadershipRecovery(this.world, this.rng);
    computeOutcry(this.world);
    this.worldMemory();
    for (const o of monthlyOccupations(this.world, this.rules, this.rng, this.day)) this.report({ key: "liberated", country: o.country, actor: o.country, value: 1 });
    const held = (this.world.occupations ?? []).filter((o) => o.occupier === this.player && o.resistance >= 40).length;
    this.fadeRally();
    if (held) this.popularity(-this.rules.occupation.popularity * held, "wars");
    for (const p of planSocialEvents(this.world, this.rules, this.rng)) {
      this.queue.push({ kind: "social", country: p.country, stage: p.stage, day: this.day + p.delayDays, hour: p.delayHours });
    }
    if (this.budget) {
      const P = this.world.countries[this.player]!;
      const before = this.budget.popularity;
      monthlyBudget(this.budget, P, this.budgetRules(), this.world.embargoes ? linkLoss(this.world, this.rules, this.player, this.day) : 0);
      this.tally.causes.economy += this.budget.popularity - before;
      this.capital = Math.min(this.rules.capital.max, this.capital + this.capitalIncome);
    }
    this.report({ key: "endOfMonth" });
    // ◇ prima la crisi di governo: la posta diplomatica, se c'è, aspetta la fine del mese dopo
    this.rivalCheck();
    this.confidenceCheck();
    this.protestCheck();
    this.orbitCheck();
    if (this.pending?.kind === "confidence" || this.pending?.kind === "protest" || this.pending?.kind === "orbit") return;
    // ◇ la posta diplomatica del mese: le proposte di paesi che esistono ancora
    const mail = this.mail.filter((m) => this.world.countries[m.actor]!.econPower > 0);
    this.mail = [];
    if (mail.length && !this.gameOver) this.pending ??= { kind: "mailbag", items: mail };
  }

  /** Fine anno: i passi del ciclo annuale nell'ordine dell'originale. */
  endOfYear(): void {
    const w = this.world;
    const r = this.rules;
    // ◇ il rapporto dell'anno che si chiude (prima dei ricalcoli di fine anno)
    this.annals.push(this.currentYear());
    if (this.budget) {
      const before = this.budget.popularity;
      applyBudget(this.budget, w.countries[this.player]!, r.budget);   // bilancio del giocatore
      this.budget.popularity = Math.min(100, Math.max(0, this.budget.popularity));
      this.tally = emptyTally();
      this.tally.causes.economy += this.budget.popularity - before;
      this.weakDefense();
    } else this.tally = emptyTally();
    computeGrowth(w);                                  // 1  crescita
    computeMilitary(w, this.isPlayer);                 // 2  informazioni mondiali
    computeWorldShares(w);
    computeInfluence(w, r);
    computeWorldMaxima(w);
    computeWorldCoalition(w, r);                       // 3  coalizione mondiale
    computeBelligerence(w, r);                         // 4  livelli di pace (belligeranza)
    rankIdeologies(w, r);                              // 5  orientamento e qualità della vita
    updateLeaderEthic(w);
    computeOrientation(w, r);
    computeQualityOfLife(w);
    computeRegions(w, r);                              // 6  regioni e coalizioni regionali
    computeTeamLeaders(w, r);                          // 7  World Team
    alignTeams(w);
    computeTrade(w);                                   // 8  commercio
    computeBudgets(w, this.isPlayer);                  // 9  bilanci
    distributeAid(w, r, this.isPlayer);                // 10 aiuti
    distributeSpies(w, this.isPlayer);                 // 11 spie
    addAid(w);                                         // 12 somma degli aiuti
    computeWorldMaxima(w);                             // 13 ansie e bisogni
    computeAnxieties(w, r);
    this.queue = this.queue.filter((e) => e.day >= this.day);  // 15 eventi scaduti
    this.report({ key: "endOfYear" });
    this.yearOpen = openYear(w, r, this.player, this.budget?.popularity ?? 0, this.day);
  }

  save(): SimulationSnapshot {
    return clone({
      world: this.world, day: this.day, rng: this.rng.save(), player: this.player,
      queue: this.queue, reports: this.reports, gameOver: this.gameOver,
      interactive: this.interactive, pending: this.pending, rest: this.rest, budget: this.budget,
      elections: this.elections, terms: this.terms, disasters: this.disasters,
      counterIntel: this.counterIntel, lastPopularity: this.lastPopularity,
      mailbagOn: this.mailbagOn, appealsOn: this.appealsOn, alliancesOn: this.alliancesOn, deeds: this.deeds, mail: this.mail, difficulty: this.difficulty, lastCrisisDay: this.lastCrisisDay,
      annals: this.annals, yearOpen: this.yearOpen, tally: this.tally, agenda: this.agenda,
      warTickDays: this.warTickDays, warsLost: this.warsLost,
      capital: this.capital, recent: this.recent, threats: this.threats, strikes: this.strikes, history: this.history, rally: this.rally,
      nation: this.nation, voteAnchor: this.voteAnchor, earlyVote: this.earlyVote, snapVote: this.snapVote, lastConfidence: this.lastConfidence,
      lastProtest: this.lastProtest, rivalStage: this.rivalStage, lastRivalOffer: this.lastRivalOffer,
      lastOrbit: this.lastOrbit, orbitGone: this.orbitGone,
    });
  }

  /**
   * Porta un salvataggio di una versione precedente al formato attuale: i campi aggiunti dopo
   * (guerre, contingenti, disastri, contributi dei partecipanti) prendono il valore iniziale.
   */
  static migrate(world: WorldState): WorldState {
    const w = world as Partial<WorldState> & WorldState;
    w.wars ??= [];
    w.deployments ??= [];
    w.disasters ??= [];
    // ◇ una partita con la memoria (fase 2) riceve anche l'occupazione
    if (w.memory) w.occupations ??= [];
    for (const war of w.wars) {
      for (const side of war.sides) {
        // vecchie guerre senza contributi: le truppe del lato divise in parti uguali
        side.contributions ??= side.countries.map(() => side.troops / Math.max(side.countries.length, 1));
      }
    }
    return w;
  }

  static load(s: SimulationSnapshot, rules: Rules): Simulation {
    const sim = new Simulation({
      world: Simulation.migrate(clone(s.world)), rules, seed: 0, start: new Date(s.day * DAY_MS), player: s.player, interactive: s.interactive ?? false,
    });
    // le partite di prima delle schede sono tutte americane: vale il paese del giocatore
    if (s.nation !== undefined) sim.nation = s.nation;
    if (s.voteAnchor !== undefined) sim.voteAnchor = s.voteAnchor;
    sim.earlyVote = s.earlyVote ?? null;
    sim.snapVote = s.snapVote ?? false;
    sim.lastConfidence = s.lastConfidence ?? null;
    sim.lastProtest = s.lastProtest ?? null;
    sim.rivalStage = s.rivalStage ?? 0;
    sim.lastRivalOffer = s.lastRivalOffer ?? null;
    sim.lastOrbit = s.lastOrbit ?? null;
    sim.orbitGone = [...(s.orbitGone ?? [])];
    sim.pending = clone(s.pending ?? null);
    sim.budget = clone(s.budget ?? null);
    sim.elections = s.elections ?? sim.elections;
    sim.terms = s.terms ?? 1;
    sim.disasters = s.disasters ?? true;
    sim.counterIntel = (s.counterIntel ?? false) && sim.interactive && rules.player.counterIntel.enabled;
    sim.lastPopularity = s.lastPopularity ?? sim.budget?.popularity ?? 100;
    sim.mailbagOn = (s.mailbagOn ?? false) && sim.interactive && rules.player.mailbag.enabled;
    sim.mail = clone(s.mail ?? []);
    sim.appealsOn = (s.appealsOn ?? false) && sim.interactive;
    sim.alliancesOn = (s.alliancesOn ?? false) && sim.interactive;
    sim.deeds = clone(s.deeds ?? []);
    sim.difficulty = s.difficulty ?? null;
    sim.lastCrisisDay = s.lastCrisisDay ?? s.day;
    sim.annals = clone(s.annals ?? []);
    // i salvataggi senza annali cominciano l'anno da qui, con la popolarità salvata
    sim.yearOpen = s.yearOpen ? clone(s.yearOpen) : openYear(sim.world, rules, sim.player, sim.budget?.popularity ?? 0, sim.day);
    sim.tally = clone(s.tally ?? emptyTally());
    sim.agenda = clone(s.agenda ?? null);
    sim.warTickDays = s.warTickDays ?? rules.war.tickEveryDays;
    sim.warsLost = s.warsLost ?? 0;
    sim.capital = s.capital ?? rules.capital.start;
    sim.recent = clone(s.recent ?? []);
    sim.threats = clone(s.threats ?? []);
    sim.strikes = clone(s.strikes ?? []);
    sim.history = clone(s.history ?? null);
    sim.rally = { ...(s.rally ?? { wars: 0, crises: 0 }) };
    sim.rest = clone(s.rest ?? null);
    sim.rng.restore(s.rng);
    sim.queue = clone(s.queue);
    sim.reports = clone(s.reports);
    sim.gameOver = s.gameOver;
    return sim;
  }
}

/** Etica del paese più influente dell'ideologia dominante (WORLD+0x48 nell'originale). */
export function updateLeaderEthic(w: WorldState): void {
  const dom = w.ideologyRanking[0];
  let best = -1;
  w.countries.forEach((c, i) => {
    if (c.ideology === dom && (best < 0 || c.influence > w.countries[best]!.influence)) best = i;
  });
  if (best >= 0) w.leaderEthic = w.countries[best]!.ethic;
}
