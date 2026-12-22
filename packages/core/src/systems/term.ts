import type { Rng } from "../rng.js";
import type { ObjectiveId } from "./agenda.js";

/**
 * Mandato del presidente: elezioni ogni quattro anni e destituzione per impopolarità (ciclo
 * principale dell'originale, overlay 44: FUN_5000_0c7f per i giorni alle elezioni, la sequenza
 * elettorale FUN_77a0_4918, il controllo "Popularity has just fallen below 15%").
 */

/** Giorno (dall'1/1/1970 UTC) delle elezioni presidenziali di un anno: primo martedì dopo il primo lunedì di novembre. */
export function electionDay(year: number): number {
  const nov1 = Date.UTC(year, 10, 1) / 86_400_000;
  const weekday = new Date(nov1 * 86_400_000).getUTCDay();   // 0 domenica
  const firstMonday = nov1 + ((8 - weekday) % 7);
  return firstMonday + 1;
}

/** Prossimo giorno di elezioni a partire da `day` compreso (anni multipli di 4, come dal 1988). */
export function nextElection(day: number): number {
  let year = new Date(day * 86_400_000).getUTCFullYear();
  year += (4 - (year % 4)) % 4;
  if (electionDay(year) < day) year += 4;
  return electionDay(year);
}

/**
 * ◇ Quando si vota, o si riunisce il congresso, in un paese giocabile: "november" è il calendario
 * americano; altrimenti le date vere e, da ognuna in poi, ogni quanti anni ([anno da cui vale, anni]).
 */
export type VoteCalendar = "november" | { dates: string[]; years: [number, number][] };

/** ◇ La scheda di un paese giocabile (`rules.nations`). */
export interface Nation {
  /** Codice del Factbook. */
  code: string;
  /** Il gioco la offre; altrimenti serve solo alle misure. */
  ready: boolean;
  /** Primo anno di partenza possibile. */
  from?: number;
  government: "elections" | "congress";
  vote: VoteCalendar;
  /**
   * Pesi del giudizio finale su popolarità, LER e crescita (0–100); senza, conta solo la popolarità.
   * La crescita vale 50 punti quando è quella attesa (`expects`), e 25 in più o in meno per ogni punto.
   */
  judge?: { popularity: number; ler: number; growth?: number };
  /** Obiettivi possibili dell'agenda (senza, tutti) e crescita annua chiesta (senza, `rules.agenda.growth`). */
  objectives?: ObjectiveId[];
  growthGoal?: number;
  /**
   * Crescita a cui gli elettori sono abituati: sotto, la popolarità cala (senza, `rules.budget.expectedGrowth`).
   * Un elenco [anno da cui vale, crescita] segue i tempi: dopo il 2008 ci si contenta di meno.
   */
  expects?: number | [number, number][];
  /**
   * Quanto pesano sul governo le crisi del mondo, 0–1 (senza, 1): a una media potenza gli elettori
   * chiedono meno di fermare le aggressioni altrui, e le guerre degli altri portano meno gloria.
   */
  burden?: number;
  /**
   * Quanto le spese dello stato seguono il PIL quando un evento lo sposta di colpo, 0–1 (senza, 0: restano
   * quelle di prima). Senza, dove lo stato pesa molto una recessione rompe i conti e la crescita per sempre.
   */
  absorb?: number;
  /** Quanta della popolarità di una vittoria tocca a chi ha cominciato la guerra da invasore, 0–1 (senza, 1). */
  glory?: number;
  /** Che cosa pensano di noi gli altri per fatti di prima della partita, secondo l'anno di partenza (compresi gli estremi). */
  grudges?: { from: number; to?: number; opinions: Record<string, number> }[];
  /**
   * Il governo deve avere la fiducia del parlamento: sotto `below` punti di popolarità ogni mese c'è
   * la probabilità `chance` di una crisi. Si supera con `cost` di capitale politico, o si vota dopo
   * `days` giorni; passata la crisi non se ne apre un'altra per `pause` giorni. Con `judged` conta il
   * giudizio intero (`judge`) e non la sola popolarità: è il partito, non il parlamento, a mormorare.
   */
  confidence?: { below: number; chance: number; cost: number; days: number; pause: number; judged?: boolean };
  /**
   * Il capo del governo può indire le elezioni quando vuole, da `after` giorni dopo l'ultimo voto fino
   * a `days` × 3 giorni dal prossimo: costa `cost` di capitale politico, si vota dopo `days` giorni e
   * la campagna sposta la popolarità di un numero a caso fra −`swing` e +`swing` / 2.
   */
  snap?: { after: number; cost: number; days: number; swing: number };
  /**
   * Dove il voto non dà voce al malcontento, la voce è la piazza: ogni mese, con malcontento da `outcry`
   * in su o popolarità sotto `popularity`, c'è la probabilità `chance` di una protesta che chiede una
   * risposta (`PROTEST_CHOICES`); poi `pause` giorni senza altre. Ogni risposta sposta popolarità, LER
   * e debito; la forza (`force`) fa anche morti, da `toll[0]` a `toll[1]`, e raffredda le democrazie.
   */
  protests?: {
    outcry: number; popularity: number; chance: number; pause: number;
    talk: ProtestAnswer & { cost: number };
    wait: ProtestAnswer;
    force: ProtestAnswer & { toll: [number, number]; opinion: number };
  };
  /**
   * L'avversario guidato dal computer. La sua diffidenza è l'opinione che ha di noi meno `fear` × il
   * rapporto fra la nostra influenza e la sua (al massimo 1): sotto `steps[0]` limita il commercio
   * (embargo di peso `weights[0]`), sotto `steps[1]` stringe con gli alleati (`weights[1]`). Un gradino
   * alla volta, ogni mese con probabilità `chance`; torna indietro quando la diffidenza cala di `ease`.
   * Le sue proposte arrivano al più ogni `pause` giorni.
   */
  rival?: {
    code: string; allies: string[]; fear: number; steps: [number, number]; ease: number;
    weights: [number, number]; chance: number; pause: number;
    /** Punti di fiducia persi finché stiamo invadendo un paese; e finché dura non allenta. */
    war?: number;
  };
  /**
   * I vicini che una volta stavano con noi. Ognuno sente il richiamo dell'Occidente (`pulls`, in punti
   * di fiducia): la sua fiducia è l'opinione che ha di noi meno quel richiamo, e meno `war` se stiamo
   * invadendo qualcuno. Ogni mese, con probabilità `chance`, il meno fiducioso sotto `below` chiede di
   * andare per la sua strada e il governo risponde (`ORBIT_CHOICES`); poi `pause` giorni senza altri.
   * `gift`: gas e crediti a buon prezzo. `release`: se ne va in buoni rapporti. `press`: minacce e
   * rubinetti chiusi, che riescono `hold` volte su 100, lasciano rancore e allarmano gli altri.
   */
  orbit?: {
    pulls: Record<string, number>; below: number; war: number; chance: number; pause: number;
    gift: { cost: number; debt: number; opinion: number };
    release: { popularity: number; ler: number; opinion: number; west: number };
    press: { hold: number; popularity: [number, number]; ler: number; opinion: number; others: number; west: number };
  };
}

/** ◇ Che cosa costa, o frutta, una risposta alla piazza: punti di popolarità, LER (frazione), debito (quota del PIL). */
export interface ProtestAnswer { popularity: number; ler: number; debt?: number }

/** ◇ La scheda di un paese; quelli che non ne hanno una votano come gli Stati Uniti. */
export const nationOf = (nations: Record<string, Nation>, code: string): Nation =>
  nations[code] ?? { code, ready: false, government: "elections", vote: "november" };

const DAY_MS = 86_400_000;

/** ◇ L'ultimo voto vero prima di una partita che comincia il giorno `start`; null con il calendario americano. */
export function voteAnchor(v: VoteCalendar, start: number): number | null {
  if (v === "november") return null;
  const days = v.dates.map((d) => Date.parse(`${d}T00:00:00Z`) / DAY_MS);
  return days.filter((d) => d < start).at(-1) ?? days[0]!;
}

/** ◇ Il giorno dell'ultimo voto prima di `day`, contando la cadenza dall'ultimo voto vero. */
export function lastVote(v: VoteCalendar, anchor: number, day: number): number {
  let d = anchor;
  for (let n = nextVote(v, anchor, d + 1); n < day; n = nextVote(v, anchor, d + 1)) d = n;
  return d;
}

/** ◇ Prossimo voto a partire da `day` compreso, contando la cadenza dall'ultimo voto vero. */
export function nextVote(v: VoteCalendar, anchor: number | null, day: number): number {
  if (v === "november" || anchor === null) return nextElection(day);
  let d = anchor;
  while (d < day) {
    const t = new Date(d * DAY_MS);
    const year = t.getUTCFullYear();
    const step = v.years.filter(([from]) => from <= year).at(-1)?.[1] ?? 4;
    d = Date.UTC(year + step, t.getUTCMonth(), t.getUTCDate()) / DAY_MS;
  }
  return d;
}

/**
 * Esito delle elezioni (5000:0f76–1018): con popolarità ≥ 50 si vince, sotto 40 si perde, in
 * mezzo si perde se rand(1,100) > (popolarità − 40)·10.
 */
export function holdElection(rng: Rng, popularity: number): boolean {
  if (popularity >= 50) return true;
  if (popularity < 40) return false;
  return rng.int(1, 100) <= (popularity - 40) * 10;
}

/**
 * Controllo dell'impopolarità (FUN_5000_11cd, 5000:11fd–13f9), ogni giorno, quando la
 * popolarità è sotto il 15%: con probabilità (100 − 3·popolarità)% il presidente cade. Poi, se
 * rand(1,50) > 15·etica + popolarità + 5 (l'etica del paese del giocatore), viene assassinato
 * (FUN_77a0_2381), altrimenti destituito (FUN_77a0_2d83): con etica ≥ 3 sempre destituito.
 */
export function unpopularityCheck(rng: Rng, popularity: number, ethic: number): "killed" | "ousted" | null {
  if (popularity >= 15) return null;
  if (100 - popularity * 3 <= rng.int(1, 100)) return null;
  return rng.int(1, 50) > ethic * 15 + popularity + 5 ? "killed" : "ousted";
}

/** Mandati completi dopo i quali la partita è vinta ("You have served 25 full terms!"). */
export const MAX_TERMS = 25;
