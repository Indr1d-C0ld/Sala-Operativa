/**
 * Lingua del gioco: italiano o inglese. Ha la precedenza ?lang=it|en nell'indirizzo, poi la scelta
 * salvata nel browser (tasto L), poi la lingua del browser: italiano se è italiano, altrimenti
 * inglese. Il catalogo inglese ha le stesse chiavi di quello italiano (il tipo lo controlla) e i
 * salvataggi non contengono testi, quindi si cambia lingua anche a partita iniziata.
 */
import testiIt from "./testi/it.json";
import testiEn from "./testi/en.json";

export type Testi = typeof testiIt;
export type Lingua = "it" | "en";
export const CATALOGHI: Record<Lingua, Testi> = { it: testiIt, en: testiEn };
const LINGUA_KEY = "melchior-lingua";

/** Formati di numeri e date nella lingua scelta (creati una volta per lingua). */
export interface Formati {
  num: Intl.NumberFormat;
  dec: Intl.NumberFormat;
  /** Sempre con una cifra decimale (spia della pace mondiale). */
  dec1: Intl.NumberFormat;
  data: Intl.DateTimeFormat;
  giornoMese: Intl.DateTimeFormat;
  dataBreve: Intl.DateTimeFormat;
  /** Data e ora vere, nel fuso di chi gioca (quando una partita è stata salvata). */
  dataOra: Intl.DateTimeFormat;
  regioni: Intl.DisplayNames;
}

function formati(l: Lingua): Formati {
  const loc = CATALOGHI[l].locale;
  return {
    num: new Intl.NumberFormat(loc, { maximumFractionDigits: 0 }),
    dec: new Intl.NumberFormat(loc, { maximumFractionDigits: 1 }),
    dec1: new Intl.NumberFormat(loc, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    data: new Intl.DateTimeFormat(loc, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }),
    giornoMese: new Intl.DateTimeFormat(loc, { day: "2-digit", month: "2-digit", timeZone: "UTC" }),
    dataBreve: new Intl.DateTimeFormat(loc, { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }),
    dataOra: new Intl.DateTimeFormat(loc, { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }),
    regioni: new Intl.DisplayNames([l], { type: "region" }),
  };
}

const cache: Partial<Record<Lingua, Formati>> = {};
export const formatiDi = (l: Lingua): Formati => (cache[l] ??= formati(l));

export function linguaIniziale(): Lingua {
  const q = new URLSearchParams(location.search).get("lang");
  if (q === "it" || q === "en") return q;
  try {
    const saved = localStorage.getItem(LINGUA_KEY);
    if (saved === "it" || saved === "en") return saved;
  } catch {
    // archivio del browser non disponibile
  }
  const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
  return langs[0]?.toLowerCase().startsWith("it") ? "it" : "en";
}

export function ricordaLingua(l: Lingua): void {
  try {
    localStorage.setItem(LINGUA_KEY, l);
  } catch {
    // archivio del browser non disponibile: la scelta vale fino alla chiusura della pagina
  }
}

/**
 * Somme in dollari. Inglese: "$1.2B", "$21.4T", "$50M". Italiano: "1,2 mld $", "21.400 mld $",
 * "50 mln $" (i miliardi restano miliardi anche oltre i mille: si leggono meglio dei "bilioni").
 */
export function formatMoney(x: number, l: Lingua): string {
  const f = formatiDi(l);
  const neg = x < 0 ? "-" : "";
  const a = Math.abs(x);
  const n = (v: number) => (v >= 100 ? f.num : f.dec).format(v);
  if (l === "en") {
    if (a >= 1e12) return `${neg}$${n(a / 1e12)}T`;
    if (a >= 1e9) return `${neg}$${n(a / 1e9)}B`;
    if (a >= 1e6) return `${neg}$${n(a / 1e6)}M`;
    return `${neg}$${f.num.format(a)}`;
  }
  if (a >= 1e9) return `${neg}${n(a / 1e9)} mld $`;
  if (a >= 1e6) return `${neg}${n(a / 1e6)} mln $`;
  return `${neg}${f.num.format(a)} $`;
}

/** Percentuale da una frazione (0,42 → "42%"). */
export const formatPct = (x: number, l: Lingua): string => `${formatiDi(l).dec.format(x * 100)}%`;

/**
 * Sceglie fra le forme di un testo al plurale: un elenco "singolare|plurale" (separate da "|").
 * Un testo senza "|" resta uguale.
 */
export function plurale(t: string, n: number): string {
  const [uno, molti] = t.split("|");
  return molti === undefined ? t : Math.abs(n) === 1 ? uno! : molti;
}
